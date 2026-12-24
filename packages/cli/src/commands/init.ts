import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileExists, nodeWorkspaces, readJson, type PackageJson } from '@test-strategy-guard/core';
import pc from 'picocolors';

type PresetName = 'angular' | 'react' | 'none';
const PRESETS: PresetName[] = ['angular', 'react', 'none'];

async function collectDependencies(cwd: string): Promise<Set<string>> {
  const files = [path.join(cwd, 'package.json')];
  const workspaces = nodeWorkspaces();
  if (await workspaces.detect(cwd)) {
    for (const project of await workspaces.discover(cwd)) files.push(path.join(project.root, 'package.json'));
  }
  const deps = new Set<string>();
  for (const file of files) {
    const pkg = await readJson<PackageJson>(file);
    for (const name of Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies, ...pkg?.peerDependencies })) {
      deps.add(name);
    }
  }
  return deps;
}

export function configTemplate(preset: PresetName): string {
  if (preset === 'none') {
    return `import { defineConfig, recommended } from 'test-strategy-guard';

export default defineConfig({
  extends: [recommended],
  // Add a framework adapter so Test Strategy Guard can tell components, services and utilities apart:
  // frameworks: [myFrameworkAdapter()],
  // runners: [vitest(), playwright()],
});
`;
  }
  return `import { defineConfig } from 'test-strategy-guard';
import ${preset} from '@test-strategy-guard/preset-${preset}';

export default defineConfig({
  extends: [${preset}],

  // Combined coverage of unit + component + integration tests:
  // coverage: { thresholds: { lines: 80, branches: 75, functions: 80, statements: 80 } },

  // Temporary exemptions; they stop applying after "expires":
  // exemptions: [{ path: 'src/legacy/**', reason: 'TICKET-123', expires: '2027-03-01' }],
});
`;
}

export async function init(argv: string[]): Promise<number> {
  const { values } = parseArgs({
    args: argv,
    options: { cwd: { type: 'string' }, preset: { type: 'string' }, force: { type: 'boolean', default: false } },
  });
  const cwd = path.resolve(values.cwd ?? process.cwd());
  const target = path.join(cwd, 'tsg.config.ts');
  if ((await fileExists(target)) && !values.force) {
    process.stderr.write(`tsg: ${target} already exists. Use --force to overwrite it.\n`);
    return 1;
  }

  let preset = values.preset as PresetName | undefined;
  if (preset && !PRESETS.includes(preset)) {
    process.stderr.write(`tsg: unknown preset "${preset}". Use one of: ${PRESETS.join(', ')}.\n`);
    return 2;
  }
  if (!preset) {
    const deps = await collectDependencies(cwd);
    preset = deps.has('@angular/core') ? 'angular' : deps.has('react') ? 'react' : 'none';
  }

  await fs.writeFile(target, configTemplate(preset));
  const pkgs = preset === 'none' ? 'test-strategy-guard' : `test-strategy-guard @test-strategy-guard/preset-${preset}`;
  process.stdout.write(
    [
      `${pc.green('✔')} Created ${path.relative(process.cwd(), target) || target} (preset: ${preset})`,
      '',
      'Next steps:',
      `  1. npm install -D ${pkgs} @test-strategy-guard/eslint-plugin`,
      '  2. Generate Vitest projects from your levels in vitest.config.ts:',
      "       import { vitestProjects } from '@test-strategy-guard/adapter-runner-vitest';",
      '       test: { projects: await vitestProjects() }',
      '  3. Add the lint rules in eslint.config.js:',
      "       import { createConfig } from '@test-strategy-guard/eslint-plugin';",
      '       export default [...yourConfig, ...(await createConfig())];',
      '  4. Run: npx tsg check   (on an existing codebase: npx tsg check --update-baseline)',
      '',
    ].join('\n'),
  );
  return 0;
}
