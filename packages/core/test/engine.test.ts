import { describe, expect, it } from 'vitest';
import { extractTestCases } from '../src/ast.js';
import { resolveConfig } from '../src/config.js';
import { runCheck } from '../src/engine.js';
import { recommended } from '../src/recommended.js';
import type { FrameworkAdapter, TestStrategyGuardConfig } from '../src/types.js';
import { parsePnpmWorkspace } from '../src/workspace.js';
import { fixture } from './helpers.js';

/** Classifies by file name, so the engine can be tested without a real framework. */
const byName: FrameworkAdapter = {
  name: 'by-name',
  extensions: ['ts'],
  classify: ({ file }) => {
    if (file.includes('.service.')) return [{ kind: 'logic', name: 'Service', reason: 'name contains .service.' }];
    if (file.includes('.component.')) return [{ kind: 'ui', name: 'Component', reason: 'name contains .component.' }];
    return [{ kind: 'util', name: 'util', reason: 'exports a function' }];
  },
};

const baseConfig: TestStrategyGuardConfig = {
  extends: [recommended],
  frameworks: [byName],
  runners: [{ name: 'playwright', listTests: ({ file, source }) => extractTestCases(file, source) }],
};

async function check(files: Record<string, string | undefined>, extra: TestStrategyGuardConfig = {}, today?: string) {
  const rootDir = await fixture(files);
  const config = resolveConfig({ extends: [baseConfig], ...extra }, { rootDir });
  return runCheck({ config, today });
}

const ids = (result: Awaited<ReturnType<typeof check>>) => result.diagnostics.map((d) => d.ruleId).sort();

const app = {
  'package.json': JSON.stringify({ name: 'demo-app', private: true }),
  'src/user.service.ts': 'export class UserService {}',
  'src/user.service.unit.spec.ts': "it('works', () => {})",
  'src/card.component.ts': 'export class CardComponent {}',
  'src/card.component.cmp.spec.ts': "it('renders', () => {})",
  'src/__integration__/flow.int.spec.ts': "it('flows', () => {})",
  'e2e/login.e2e.ts': "test('login', { tag: '@critical' }, async () => {})",
};

describe('runCheck', () => {
  it('passes a conforming app', async () => {
    const result = await check(app);
    expect(result.diagnostics).toEqual([]);
    expect(result.analysis.projects[0]!.project.type).toBe('app');
  });

  it('reports missing specs, unknown levels, missing levels and untagged e2e tests', async () => {
    const result = await check({
      ...app,
      'src/card.component.cmp.spec.ts': undefined,
      'src/format.ts': 'export const format = () => {}',
      'src/format.spec.ts': "it('formats', () => {})",
      'src/__integration__/flow.int.spec.ts': undefined,
      'e2e/login.e2e.ts': "test('login', async () => {})",
    });
    expect(ids(result)).toEqual(['artifact-spec', 'artifact-spec', 'level-budget', 'required-level', 'test-file-level']);
    const missing = result.diagnostics.find((d) => d.ruleId === 'artifact-spec' && d.file?.endsWith('card.component.ts'));
    expect(missing?.hint).toContain('card.component.cmp.spec.ts');
  });

  it('forbids e2e tests and does not require integration tests in libraries', async () => {
    const result = await check({
      'package.json': JSON.stringify({ name: 'lib', exports: './dist/index.js' }),
      'src/clamp.ts': 'export const clamp = () => {}',
      'src/clamp.unit.spec.ts': "it('clamps', () => {})",
      'e2e/x.e2e.ts': "test('x @critical', async () => {})",
    });
    expect(result.analysis.projects[0]!.project.type).toBe('lib');
    expect(ids(result)).toEqual(['forbidden-level']);
  });

  it('does not require component tests when the app has no components of its own', async () => {
    const { 'src/card.component.ts': _c, 'src/card.component.cmp.spec.ts': _s, ...noComponents } = app;
    const result = await check(noComponents);
    expect(result.diagnostics).toEqual([]);
  });

  it('enforces the e2e budget', async () => {
    const result = await check(app, { levels: { e2e: { budget: { maxTests: 0, requireTag: '@critical' } } } });
    expect(ids(result)).toEqual(['level-budget']);
  });

  it('applies exemptions until they expire', async () => {
    const files = { ...app, 'src/legacy.service.ts': 'export class Legacy {}' };
    const exemptions = [{ path: 'src/legacy.*', reason: 'TICKET-1', expires: '2030-01-01' }];
    const active = await check(files, { exemptions }, '2029-12-31');
    expect(active.diagnostics).toEqual([]);
    expect(active.suppressed.exempted).toBe(1);

    const expired = await check(files, { exemptions }, '2030-01-02');
    expect(ids(expired)).toEqual(['artifact-spec', 'exemption-expired']);
  });

  it('honours inline kind pragmas and classify overrides', async () => {
    const result = await check(
      {
        ...app,
        'src/generated.ts': '// tsg-kind: none\nexport const x = () => {}',
        'src/shell.component.ts': 'export class Shell {}',
      },
      { classify: { '**/shell.component.ts': 'none' } },
    );
    expect(result.diagnostics).toEqual([]);
  });

  it('discovers npm workspaces and checks each package', async () => {
    const result = await check({
      'package.json': JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*'] }),
      'packages/a/package.json': JSON.stringify({ name: 'a', main: 'index.js' }),
      'packages/a/src/x.ts': 'export const x = () => {}',
      'packages/b/package.json': JSON.stringify({ name: 'b', main: 'index.js' }),
      'packages/b/src/y.ts': 'export const y = () => {}',
      'packages/b/src/y.unit.spec.ts': "it('y', () => {})",
    });
    expect(result.analysis.workspace).toBe('node-workspaces');
    expect(result.diagnostics.map((d) => d.project)).toEqual(['a']);
  });

  it('records a baseline and hides recorded violations afterwards', async () => {
    const rootDir = await fixture({ ...app, 'src/old.service.ts': 'export class Old {}' });
    const config = resolveConfig(baseConfig, { rootDir });
    const recorded = await runCheck({ config, baseline: 'update' });
    expect(recorded.suppressed.baselined).toBe(1);
    const after = await runCheck({ config });
    expect(after.diagnostics).toEqual([]);
    expect(after.suppressed.baselined).toBe(1);
  });
});

describe('parsePnpmWorkspace', () => {
  it('reads the packages list', () => {
    expect(parsePnpmWorkspace("packages:\n  - 'apps/*'\n  - \"libs/**\"\n  - '!**/test/**'\ncatalog:\n  x: 1\n")).toEqual([
      'apps/*',
      'libs/**',
      '!**/test/**',
    ]);
  });
});
