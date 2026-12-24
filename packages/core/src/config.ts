import path from 'node:path';
import { createJiti } from 'jiti';
import { DEFAULT_SUFFIX_TOKENS } from './specs.js';
import type {
  LevelConfig,
  Requirement,
  ResolvedConfig,
  TestStrategyGuardConfig,
  TestStrategyGuardPreset,
} from './types.js';
import { fileExists, toArray, unique } from './util.js';

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export const CONFIG_FILES = [
  'tsg.config.ts',
  'tsg.config.mts',
  'tsg.config.js',
  'tsg.config.mjs',
  'tsg.config.cjs',
];

export const DEFAULT_IGNORES = [
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/.angular/**',
  '**/.next/**',
  '**/.nuxt/**',
  '**/.svelte-kit/**',
  '**/out-tsc/**',
];

export const DEFAULT_SOURCES = ['src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs,vue,svelte}'];

export const DEFAULT_SOURCE_EXCLUDES = [
  '**/*.d.ts',
  '**/*.stories.*',
  '**/__mocks__/**',
  '**/__fixtures__/**',
  '**/__tests__/**',
  '**/__integration__/**',
  '**/test/**',
  '**/tests/**',
  '**/testing/**',
  '**/test-setup.*',
  '**/setup-tests.*',
  '**/setupTests.*',
];

export const DEFAULT_TESTS = [
  '**/*.{spec,test}.{ts,tsx,js,jsx,mts,cts,mjs,cjs}',
  '**/*.e2e.{ts,js,mts,mjs}',
];

export function defineConfig(config: TestStrategyGuardConfig): TestStrategyGuardConfig {
  return config;
}

export function definePreset(preset: TestStrategyGuardPreset): TestStrategyGuardPreset {
  return preset;
}

export async function findConfigFile(cwd: string): Promise<string | undefined> {
  let dir = path.resolve(cwd);
  for (;;) {
    for (const name of CONFIG_FILES) {
      const candidate = path.join(dir, name);
      if (await fileExists(candidate)) return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export interface LoadConfigOptions {
  cwd?: string;
  configFile?: string;
}

export async function loadConfig(options: LoadConfigOptions = {}): Promise<ResolvedConfig> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const file = options.configFile ? path.resolve(cwd, options.configFile) : await findConfigFile(cwd);
  if (!file) {
    throw new ConfigError(`No test-strategy-guard config found in ${cwd} or its parents. Run "npx test-strategy-guard init" to create one.`);
  }
  if (!(await fileExists(file))) throw new ConfigError(`Config file not found: ${file}`);
  const jiti = createJiti(import.meta.url, { interopDefault: true });
  let loaded: unknown;
  try {
    loaded = await jiti.import(file, { default: true });
  } catch (error) {
    throw new ConfigError(`Failed to load ${file}: ${(error as Error).message}`);
  }
  if (!loaded || typeof loaded !== 'object') {
    throw new ConfigError(`${file} must export a config object as its default export.`);
  }
  return resolveConfig(loaded as TestStrategyGuardConfig, { rootDir: path.dirname(file), configFile: file });
}

function byKey<T>(items: readonly T[], key: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    const k = key(item);
    map.delete(k);
    map.set(k, item);
  }
  return [...map.values()];
}

/** Merge two configs; `override` wins. Lists of adapters, rules and requirements are keyed by name/id/level. */
export function mergeConfigs(base: TestStrategyGuardConfig, override: TestStrategyGuardConfig): TestStrategyGuardConfig {
  const levels: Record<string, Partial<LevelConfig>> = { ...base.levels };
  for (const [name, level] of Object.entries(override.levels ?? {})) {
    levels[name] = { ...levels[name], ...level };
  }
  return {
    workspace: override.workspace ?? base.workspace,
    frameworks: byKey([...(base.frameworks ?? []), ...(override.frameworks ?? [])], (f) => f.name),
    runners: byKey([...(base.runners ?? []), ...(override.runners ?? [])], (r) => r.name),
    plugins: byKey([...(base.plugins ?? []), ...(override.plugins ?? [])], (r) => r.id),
    levels,
    requirements: byKey([...(base.requirements ?? []), ...(override.requirements ?? [])], (r) => r.level),
    rules: { ...base.rules, ...override.rules },
    sources: { ...base.sources, ...override.sources },
    tests: { ...base.tests, ...override.tests },
    classify: { ...base.classify, ...override.classify },
    projects: { ...base.projects, ...override.projects },
    exemptions: [...(base.exemptions ?? []), ...(override.exemptions ?? [])],
    coverage: {
      ...base.coverage,
      ...override.coverage,
      thresholds: { ...base.coverage?.thresholds, ...override.coverage?.thresholds },
    },
    baseline: override.baseline ?? base.baseline,
  };
}

/** Resolve `extends` depth-first: parents in order, then the config itself. */
export function flattenConfig(config: TestStrategyGuardConfig): TestStrategyGuardConfig {
  const { extends: parents = [], ...own } = config;
  return [...parents.map(flattenConfig), own].reduce<TestStrategyGuardConfig>(mergeConfigs, {});
}

export function resolveConfig(
  input: TestStrategyGuardConfig,
  location: { rootDir: string; configFile?: string },
): ResolvedConfig {
  const config = flattenConfig(input);
  const where = location.configFile ?? location.rootDir;

  const levels: Record<string, LevelConfig> = {};
  for (const [name, level] of Object.entries(config.levels ?? {})) {
    if (toArray(level.match).length === 0) {
      throw new ConfigError(`Test level "${name}" has no "match" pattern (${where}).`);
    }
    levels[name] = level as LevelConfig;
  }

  const requirements: Requirement[] = config.requirements ?? [];
  for (const req of requirements) {
    if (!levels[req.level]) {
      throw new ConfigError(`A requirement references unknown test level "${req.level}" (${where}).`);
    }
  }

  for (const ex of config.exemptions ?? []) {
    if (!ex.path && !ex.project) throw new ConfigError(`Every exemption needs a "path" or "project" (${where}).`);
    if (!ex.reason) throw new ConfigError(`Exemption for "${ex.path ?? ex.project}" needs a "reason" (${where}).`);
    if (ex.expires && !/^\d{4}-\d{2}-\d{2}$/.test(ex.expires)) {
      throw new ConfigError(`Exemption for "${ex.path ?? ex.project}" has an invalid "expires" date; use YYYY-MM-DD.`);
    }
  }

  return {
    rootDir: path.resolve(location.rootDir),
    configFile: location.configFile,
    workspace: config.workspace ?? 'auto',
    frameworks: config.frameworks ?? [],
    runners: config.runners ?? [],
    plugins: config.plugins ?? [],
    levels,
    requirements,
    rules: config.rules ?? {},
    sources: {
      include: config.sources?.include ?? DEFAULT_SOURCES,
      exclude: [...DEFAULT_IGNORES, ...DEFAULT_SOURCE_EXCLUDES, ...(config.sources?.exclude ?? [])],
    },
    tests: {
      include: config.tests?.include ?? DEFAULT_TESTS,
      exclude: [...DEFAULT_IGNORES, ...(config.tests?.exclude ?? [])],
      suffixTokens: unique([...DEFAULT_SUFFIX_TOKENS, ...Object.keys(levels), ...(config.tests?.suffixTokens ?? [])]),
    },
    classify: config.classify ?? {},
    projects: config.projects ?? {},
    exemptions: config.exemptions ?? [],
    coverage: {
      input: config.coverage?.input ?? ['coverage/**/coverage-final.json'],
      thresholds: config.coverage?.thresholds ?? {},
    },
    baseline: path.resolve(location.rootDir, config.baseline ?? '.tsg-baseline.json'),
  };
}
