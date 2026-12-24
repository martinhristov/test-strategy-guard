import fs from 'node:fs/promises';
import path from 'node:path';
import { glob } from 'tinyglobby';
import { readJson, relPosix } from './util.js';
/** The directory itself is the only project. Always applies. */
export function singleProject() {
    return {
        name: 'single',
        detect: () => true,
        async discover(rootDir) {
            const pkg = await readJson(path.join(rootDir, 'package.json'));
            return [{ name: pkg?.name ?? path.basename(rootDir), root: rootDir }];
        },
    };
}
/** npm, yarn and pnpm workspaces (`package.json#workspaces` or `pnpm-workspace.yaml`). */
export function nodeWorkspaces() {
    return {
        name: 'node-workspaces',
        async detect(rootDir) {
            return (await workspacePatterns(rootDir)).length > 0;
        },
        async discover(rootDir) {
            const patterns = await workspacePatterns(rootDir);
            const include = patterns.filter((p) => !p.startsWith('!')).map((p) => path.posix.join(p, 'package.json'));
            const ignore = [
                '**/node_modules/**',
                ...patterns.filter((p) => p.startsWith('!')).map((p) => path.posix.join(p.slice(1), 'package.json')),
            ];
            const files = await glob(include, { cwd: rootDir, ignore, absolute: true });
            const projects = [];
            for (const file of files.sort()) {
                const dir = path.resolve(path.dirname(file));
                const pkg = await readJson(file);
                projects.push({ name: pkg?.name ?? relPosix(rootDir, dir), root: dir });
            }
            return projects;
        },
    };
}
async function workspacePatterns(rootDir) {
    const pkg = await readJson(path.join(rootDir, 'package.json'));
    const fromPkg = Array.isArray(pkg?.workspaces) ? pkg.workspaces : pkg?.workspaces?.packages;
    if (fromPkg?.length)
        return fromPkg;
    const yaml = await fs.readFile(path.join(rootDir, 'pnpm-workspace.yaml'), 'utf8').catch(() => undefined);
    return yaml ? parsePnpmWorkspace(yaml) : [];
}
/** Minimal reader for the `packages:` list of pnpm-workspace.yaml. */
export function parsePnpmWorkspace(yaml) {
    const patterns = [];
    let inPackages = false;
    for (const raw of yaml.split(/\r?\n/)) {
        const line = raw.replace(/\s+#.*$/, '');
        if (/^packages\s*:/.test(line)) {
            inPackages = true;
            continue;
        }
        if (!inPackages)
            continue;
        const item = line.match(/^\s+-\s*['"]?([^'"]+?)['"]?\s*$/);
        if (item)
            patterns.push(item[1]);
        else if (/^\S/.test(line))
            inPackages = false;
    }
    return patterns;
}
export function builtinWorkspaces() {
    return [nodeWorkspaces(), singleProject()];
}
export async function resolveWorkspaceAdapter(config) {
    const setting = Array.isArray(config.workspace) ? config.workspace : [config.workspace];
    const candidates = setting.flatMap((w) => (w === 'auto' ? builtinWorkspaces() : [w]));
    for (const candidate of candidates) {
        if (await candidate.detect(config.rootDir))
            return candidate;
    }
    return singleProject();
}
//# sourceMappingURL=workspace.js.map