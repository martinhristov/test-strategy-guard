import fs from 'node:fs/promises';
import path from 'node:path';
import picomatch from 'picomatch';
export function toArray(value) {
    if (value === undefined)
        return [];
    return (Array.isArray(value) ? [...value] : [value]);
}
export function unique(items) {
    return [...new Set(items)];
}
export function toPosix(p) {
    return p.split(path.sep).join('/');
}
/** Relative path with forward slashes. */
export function relPosix(from, to) {
    return toPosix(path.relative(from, to));
}
/** True when `child` is `parent` or inside it. */
export function isInside(child, parent) {
    const rel = path.relative(parent, child);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
export async function readJson(file) {
    try {
        return JSON.parse(await fs.readFile(file, 'utf8'));
    }
    catch {
        return undefined;
    }
}
export async function fileExists(file) {
    try {
        await fs.access(file);
        return true;
    }
    catch {
        return false;
    }
}
export function createMatcher(globs) {
    const list = toArray(globs);
    if (list.length === 0)
        return () => false;
    const isMatch = picomatch([...list], { dot: true });
    return (p) => isMatch(p);
}
//# sourceMappingURL=util.js.map