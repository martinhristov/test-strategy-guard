import fs from 'node:fs/promises';
import path from 'node:path';
import { glob } from 'tinyglobby';
import { ConfigError } from './config.js';
import type {
  Artifact,
  FrameworkAdapter,
  PackageJson,
  Project,
  ProjectInfo,
  ProjectType,
  ResolvedConfig,
  TestFile,
} from './types.js';
import { createMatcher, isInside, readJson, relPosix, toArray, unique } from './util.js';
import { resolveWorkspaceAdapter } from './workspace.js';

export interface ProjectAnalysis {
  project: Project;
  frameworks: FrameworkAdapter[];
  artifacts: Artifact[];
  testFiles: TestFile[];
}

export interface WorkspaceAnalysis {
  workspace: string;
  projects: ProjectAnalysis[];
}

const PRAGMA_KIND = /\/[/*]\s*tsg-kind:\s*([\w-]+)/;
const PRAGMA_IGNORE = /\/[/*]\s*tsg-ignore-file\b/;

export async function analyzeWorkspace(config: ResolvedConfig): Promise<WorkspaceAnalysis> {
  const adapter = await resolveWorkspaceAdapter(config);
  const infos = await adapter.discover(config.rootDir);
  if (infos.length === 0) {
    throw new ConfigError(`Workspace adapter "${adapter.name}" found no projects in ${config.rootDir}.`);
  }
  const roots = infos.map((info) => path.resolve(config.rootDir, info.root));
  const rootPkg = await readJson<PackageJson>(path.join(config.rootDir, 'package.json'));
  const projects: ProjectAnalysis[] = [];
  for (const info of infos) projects.push(await analyzeProject(config, info, roots, rootPkg));
  return { workspace: adapter.name, projects };
}

export function levelPatterns(config: ResolvedConfig): string[] {
  return Object.values(config.levels).flatMap((level) => toArray(level.match));
}

function dependenciesOf(pkg: PackageJson | undefined): Record<string, string> {
  return { ...pkg?.peerDependencies, ...pkg?.devDependencies, ...pkg?.dependencies };
}

function inferFromPackage(pkg: PackageJson | undefined): ProjectType {
  if (pkg && (pkg.exports !== undefined || pkg.main || pkg.module)) return 'lib';
  return 'app';
}

async function analyzeProject(
  config: ResolvedConfig,
  info: ProjectInfo,
  allRoots: string[],
  rootPkg: PackageJson | undefined,
): Promise<ProjectAnalysis> {
  const root = path.resolve(config.rootDir, info.root);
  const pkg = await readJson<PackageJson>(path.join(root, 'package.json'));
  const override = config.projects[info.name] ?? {};
  const nested = allRoots.filter((r) => r !== root && isInside(r, root)).map((r) => `${relPosix(root, r)}/**`);

  const project: Project = {
    name: info.name,
    root,
    type: 'app',
    tags: unique([...(info.tags ?? []), ...(pkg?.tsg?.tags ?? []), ...(override.tags ?? [])]),
    packageJson: pkg,
    dependencies: { ...dependenciesOf(rootPkg), ...dependenciesOf(pkg) },
  };

  const detected = config.frameworks.filter((f) => f.detect?.(project) ?? true);
  const frameworks = detected.length > 0 ? detected : config.frameworks;

  project.type =
    override.type ??
    pkg?.tsg?.type ??
    info.type ??
    frameworks.map((f) => f.inferProjectType?.(project)).find((t) => t !== undefined) ??
    inferFromPackage(pkg);

  const artifacts = await classifyProject(config, project, frameworks, nested);
  const testFiles = await discoverTestFiles(config, project, nested);
  return { project, frameworks, artifacts, testFiles };
}

async function classifyProject(
  config: ResolvedConfig,
  project: Project,
  frameworks: FrameworkAdapter[],
  nestedIgnores: string[],
): Promise<Artifact[]> {
  const files = await glob(config.sources.include, {
    cwd: project.root,
    absolute: true,
    ignore: [...config.sources.exclude, ...config.tests.include, ...levelPatterns(config), ...nestedIgnores],
  });
  const overrides = Object.entries(config.classify).map(([pattern, kind]) => ({
    pattern,
    kind,
    match: createMatcher(pattern),
  }));
  const ignores = new Map(frameworks.map((f) => [f, createMatcher(f.ignore)] as const));
  const artifacts: Artifact[] = [];

  for (const file of files.map((f) => path.resolve(f)).sort()) {
    const rel = relPosix(project.root, file);
    const base = { file, project: project.name, name: path.basename(file) };

    const override = overrides.find((o) => o.match(rel));
    if (override) {
      if (override.kind !== 'none') {
        artifacts.push({ ...base, kind: override.kind, reason: `matches classify override "${override.pattern}"` });
      }
      continue;
    }

    const source = await fs.readFile(file, 'utf8');
    if (PRAGMA_IGNORE.test(source)) continue;
    const pragma = source.match(PRAGMA_KIND);
    if (pragma) {
      if (pragma[1] !== 'none') {
        artifacts.push({ ...base, kind: pragma[1]!, reason: `inline "tsg-kind: ${pragma[1]}" comment` });
      }
      continue;
    }

    const ext = path.extname(file).slice(1);
    const seen = new Set<string>();
    for (const framework of frameworks) {
      if (!framework.extensions.includes(ext) || ignores.get(framework)!(rel)) continue;
      for (const c of framework.classify({ file, source, project })) {
        if (seen.has(c.kind)) continue;
        seen.add(c.kind);
        artifacts.push({ ...base, ...c, framework: framework.name });
      }
    }
  }
  return artifacts;
}

async function discoverTestFiles(
  config: ResolvedConfig,
  project: Project,
  nestedIgnores: string[],
): Promise<TestFile[]> {
  const levels = Object.entries(config.levels).map(([name, level]) => ({
    name,
    match: createMatcher(toArray(level.match)),
  }));
  const files = await glob([...config.tests.include, ...levelPatterns(config)], {
    cwd: project.root,
    absolute: true,
    ignore: [...config.tests.exclude, ...nestedIgnores],
  });
  return unique(files.map((f) => path.resolve(f)))
    .sort()
    .map((file) => {
      const rel = relPosix(project.root, file);
      const matched = levels.filter((l) => l.match(rel)).map((l) => l.name);
      return { file, project: project.name, levels: matched, level: matched.length === 1 ? matched[0] : undefined };
    });
}
