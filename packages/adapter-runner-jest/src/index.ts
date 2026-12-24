import { createRequire } from 'node:module';
import {
  extractTestCases,
  loadConfig,
  toArray,
  type LoadConfigOptions,
  type NetworkPolicy,
  type ResolvedConfig,
  type RunnerAdapter,
} from '@test-strategy-guard/core';

export function jest(): RunnerAdapter {
  return {
    name: 'jest',
    listTests: ({ file, source }) =>
      extractTestCases(file, source, {
        testFunctions: ['it', 'test', 'fit', 'xit', 'xtest'],
        describeFunctions: ['describe', 'fdescribe', 'xdescribe'],
      }),
  };
}

export default jest;

export interface JestProjectsOptions extends LoadConfigOptions {
  config?: ResolvedConfig;
  /** Environment used for `env: 'dom'` levels. Default: `jsdom`. */
  domEnvironment?: string;
  /** Options merged into every project (preset, transform, moduleNameMapper, …). */
  base?: Record<string, unknown>;
  /** Extra options per level name. */
  perLevel?: Record<string, Record<string, unknown>>;
}

const require = createRequire(import.meta.url);

function guardSetup(policy: NetworkPolicy | undefined): string[] {
  if (policy !== 'deny' && policy !== 'mock-only') return [];
  return [require.resolve(`@test-strategy-guard/runtime/setup/${policy}`)];
}

/** Jest `projects` generated from the Test Strategy Guard levels that use the `jest` runner. */
export async function jestProjects(options: JestProjectsOptions = {}): Promise<Record<string, unknown>[]> {
  const config = options.config ?? (await loadConfig(options));
  return Object.entries(config.levels)
    .filter(([, level]) => level.runner === 'jest')
    .map(([name, level]) => {
      const base = { ...options.base, ...options.perLevel?.[name] };
      const extraSetup = Array.isArray(base.setupFilesAfterEnv) ? (base.setupFilesAfterEnv as string[]) : [];
      return {
        ...base,
        displayName: name,
        testMatch: toArray(level.match).map((p) => `<rootDir>/${p}`),
        testEnvironment: level.env === 'dom' ? (options.domEnvironment ?? 'jsdom') : 'node',
        setupFilesAfterEnv: [...guardSetup(level.network), ...extraSetup],
      };
    });
}
