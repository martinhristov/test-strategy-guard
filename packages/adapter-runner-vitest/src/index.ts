import { fileURLToPath } from 'node:url';
import {
  extractTestCases,
  loadConfig,
  toArray,
  type LoadConfigOptions,
  type NetworkPolicy,
  type ResolvedConfig,
  type RunnerAdapter,
} from '@test-strategy-guard/core';

export function vitest(): RunnerAdapter {
  return {
    name: 'vitest',
    listTests: ({ file, source }) =>
      extractTestCases(file, source, { testFunctions: ['it', 'test'], describeFunctions: ['describe', 'suite'] }),
  };
}

export default vitest;

export interface VitestProjectsOptions extends LoadConfigOptions {
  config?: ResolvedConfig;
  /** Environment used for `env: 'dom'` levels. Default: `jsdom`. */
  domEnvironment?: string;
  /** Extra setup files: one list for every level, or a list per level name. They run after the network guard. */
  setupFiles?: string[] | Record<string, string[]>;
  /** Extra Vitest `test` options per level name. */
  test?: Record<string, Record<string, unknown>>;
}

export interface VitestProject {
  extends: true;
  test: {
    name: string;
    include: string[];
    environment: string;
    setupFiles: string[];
    [option: string]: unknown;
  };
}

function guardSetup(policy: NetworkPolicy | undefined): string[] {
  if (policy !== 'deny' && policy !== 'mock-only') return [];
  return [fileURLToPath(new URL(`./setup/${policy}.js`, import.meta.url))];
}

/**
 * Vitest `test.projects` entries generated from the Test Strategy Guard levels that use the
 * `vitest` runner. One source of truth: the level patterns, environments and
 * network policies in tsg.config are what Vitest runs. Requires Vitest ≥ 3.2.
 */
export async function vitestProjects(options: VitestProjectsOptions = {}): Promise<VitestProject[]> {
  const config = options.config ?? (await loadConfig(options));
  return Object.entries(config.levels)
    .filter(([, level]) => level.runner === 'vitest')
    .map(([name, level]) => {
      const extra = Array.isArray(options.setupFiles) ? options.setupFiles : (options.setupFiles?.[name] ?? []);
      return {
        extends: true as const,
        test: {
          ...options.test?.[name],
          name,
          include: toArray(level.match),
          environment: level.env === 'dom' ? (options.domEnvironment ?? 'jsdom') : 'node',
          setupFiles: [...guardSetup(level.network), ...extra],
        },
      };
    });
}
