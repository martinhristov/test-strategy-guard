import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCheck } from '@test-strategy-guard/core';
import { describe, expect, it } from 'vitest';
import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';
import { playwrightTests } from '@test-strategy-guard/adapter-runner-playwright';
import { createConfig } from '@test-strategy-guard/eslint-plugin';

const examples = path.resolve(fileURLToPath(import.meta.url), '../../../../examples');

describe('examples', () => {
  it('angular-app conforms to the strategy', async () => {
    const result = await runCheck({ cwd: path.join(examples, 'angular-app'), baseline: 'ignore' });
    expect(result.analysis.workspace).toBe('angular-cli');
    const [project] = result.analysis.projects;
    expect(project!.project.type).toBe('app');
    expect(project!.artifacts.map((a) => `${a.kind}:${path.basename(a.file)}`).sort()).toEqual([
      'logic:auth.guard.ts',
      'logic:user.service.ts',
      'ui:user-card.component.ts',
      'ui:user-list.component.ts',
      'util:format-name.ts',
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('react-lib conforms to the strategy', async () => {
    const result = await runCheck({ cwd: path.join(examples, 'react-lib'), baseline: 'ignore' });
    const [project] = result.analysis.projects;
    expect(project!.project.type).toBe('lib');
    expect(project!.artifacts.map((a) => `${a.kind}:${path.basename(a.file)}`).sort()).toEqual([
      'logic:useToggle.ts',
      'ui:Button.tsx',
      'ui:Toggle.tsx',
      'util:clamp.ts',
    ]);
    expect(result.diagnostics).toEqual([]);
  });

  it('generates runner and lint config from the same levels', async () => {
    const cwd = path.join(examples, 'angular-app');
    const projects = await vitestProjects({ cwd });
    expect(projects.map((p) => [p.test.name, p.test.environment, p.test.setupFiles.length])).toEqual([
      ['unit', 'jsdom', 1],
      ['component', 'jsdom', 1],
      ['integration', 'jsdom', 1],
    ]);

    const pw = await playwrightTests({ cwd });
    expect(pw.testMatch).toEqual(['**/e2e/**/*.e2e.{ts,js}']);
    expect(pw.grep?.source).toBe('@critical');

    const eslint = await createConfig({ cwd });
    const unit = eslint.find((c) => c.name === 'tsg/unit')!;
    expect(Object.keys(unit.rules!)).toContain('tsg/no-restricted-test-apis');
    const e2e = eslint.find((c) => c.name === 'tsg/e2e')!;
    expect(Object.keys(e2e.rules!)).toEqual(['tsg/no-focused-tests', 'tsg/no-network-mocking', 'tsg/require-test-tag']);
  });
});
