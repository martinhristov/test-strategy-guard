import fs from 'node:fs/promises';
import { analyzeWorkspace, type ProjectAnalysis, type WorkspaceAnalysis } from './analyze.js';
import { loadConfig, type LoadConfigOptions } from './config.js';
import { builtinRules } from './rules.js';
import { findSpecsFor } from './specs.js';
import type {
  Diagnostic,
  Exemption,
  ProjectContext,
  ResolvedConfig,
  RunnerAdapter,
  TestCase,
} from './types.js';
import { createMatcher, readJson, relPosix, type Matcher } from './util.js';

export type BaselineMode = 'use' | 'ignore' | 'update';

export interface CheckOptions extends LoadConfigOptions {
  /** Use an already resolved config instead of loading one. */
  config?: ResolvedConfig;
  /** `use` (default): hide violations recorded in the baseline. `update`: record all current violations. */
  baseline?: BaselineMode;
  /** Override today's date (YYYY-MM-DD) when checking exemption expiry. */
  today?: string;
}

export interface CheckResult {
  config: ResolvedConfig;
  analysis: WorkspaceAnalysis;
  diagnostics: Diagnostic[];
  suppressed: { exempted: number; baselined: number };
  baselineWritten?: string;
}

export function createProjectContext(config: ResolvedConfig, analysis: ProjectAnalysis): ProjectContext {
  const tokens = new Set(config.tests.suffixTokens);
  const runners = new Map(config.runners.map((r) => [r.name, r] as const));
  const cache = new Map<string, Promise<TestCase[]>>();
  const runnerFor = (level: string): RunnerAdapter | undefined => {
    const name = config.levels[level]?.runner;
    return name ? runners.get(name) : undefined;
  };
  return {
    config,
    project: analysis.project,
    artifacts: analysis.artifacts,
    testFiles: analysis.testFiles,
    artifactsOf: (...kinds) => analysis.artifacts.filter((a) => kinds.includes(a.kind)),
    testFilesOf: (level) => analysis.testFiles.filter((t) => t.level === level),
    findSpecs: (artifact, level) => findSpecsFor(artifact, analysis.testFiles, tokens, level),
    runnerFor,
    listTests(file) {
      let pending = cache.get(file.file);
      if (!pending) {
        const runner = file.level ? runnerFor(file.level) : undefined;
        const list = runner?.listTests?.bind(runner);
        pending = list
          ? fs.readFile(file.file, 'utf8').then((source) => list({ file: file.file, source }))
          : Promise.resolve([]);
        cache.set(file.file, pending);
      }
      return pending;
    },
    relative: (file) => relPosix(config.rootDir, file),
  };
}

export async function runCheck(options: CheckOptions = {}): Promise<CheckResult> {
  const config = options.config ?? (await loadConfig(options));
  const analysis = await analyzeWorkspace(config);
  const rules = [...builtinRules, ...config.plugins];

  const raw: Diagnostic[] = [];
  for (const projectAnalysis of analysis.projects) {
    const ctx = createProjectContext(config, projectAnalysis);
    for (const rule of rules) {
      const severity = config.rules[rule.id] ?? rule.meta.defaultSeverity;
      if (severity === 'off') continue;
      await rule.check({
        ...ctx,
        report: (d) => raw.push({ ...d, ruleId: rule.id, severity, project: projectAnalysis.project.name }),
      });
    }
  }

  // Exemptions
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const expiredSeverity = config.rules['exemption-expired'] ?? 'error';
  const active: Array<{ exemption: Exemption; match?: Matcher }> = [];
  for (const exemption of config.exemptions) {
    if (exemption.expires && exemption.expires < today) {
      if (expiredSeverity !== 'off') {
        raw.push({
          ruleId: 'exemption-expired',
          severity: expiredSeverity,
          file: config.configFile,
          message: `Exemption for ${exemption.path ?? `project ${exemption.project}`} expired on ${exemption.expires} (${exemption.reason}).`,
          hint: 'Fix the underlying violations, or extend the exemption with a new date.',
        });
      }
      continue;
    }
    active.push({ exemption, match: exemption.path ? createMatcher(exemption.path) : undefined });
  }

  let exempted = 0;
  let diagnostics = raw.filter((d) => {
    if (d.ruleId === 'exemption-expired') return true;
    const hit = active.some(
      ({ exemption, match }) =>
        (!exemption.rules || exemption.rules.includes(d.ruleId)) &&
        (!exemption.project || exemption.project === d.project) &&
        (!match || (d.file !== undefined && match(relPosix(config.rootDir, d.file)))),
    );
    if (hit) exempted++;
    return !hit;
  });

  // Baseline
  const mode = options.baseline ?? 'use';
  let baselined = 0;
  let baselineWritten: string | undefined;
  if (mode === 'update') {
    await writeBaseline(config, diagnostics);
    baselineWritten = config.baseline;
    baselined = diagnostics.length;
    diagnostics = [];
  } else if (mode === 'use') {
    const known = await readBaseline(config.baseline);
    if (known.size > 0) {
      diagnostics = diagnostics.filter((d) => {
        const hit = known.has(fingerprint(config, d));
        if (hit) baselined++;
        return !hit;
      });
    }
  }

  diagnostics.sort(compareDiagnostics);
  return { config, analysis, diagnostics, suppressed: { exempted, baselined }, baselineWritten };
}

export function fingerprint(config: ResolvedConfig, d: Diagnostic): string {
  return [d.ruleId, d.project ?? '', d.file ? relPosix(config.rootDir, d.file) : '', d.message].join('|');
}

interface BaselineFile {
  version: 1;
  fingerprints: string[];
}

export async function readBaseline(file: string): Promise<Set<string>> {
  const data = await readJson<BaselineFile>(file);
  return new Set(data?.fingerprints ?? []);
}

export async function writeBaseline(config: ResolvedConfig, diagnostics: Diagnostic[]): Promise<void> {
  const data: BaselineFile = {
    version: 1,
    fingerprints: [...new Set(diagnostics.map((d) => fingerprint(config, d)))].sort(),
  };
  await fs.writeFile(config.baseline, `${JSON.stringify(data, null, 2)}\n`);
}

function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return (
    (a.project ?? '').localeCompare(b.project ?? '') ||
    (a.file ?? '').localeCompare(b.file ?? '') ||
    (a.line ?? 0) - (b.line ?? 0) ||
    a.ruleId.localeCompare(b.ruleId)
  );
}
