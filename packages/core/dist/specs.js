import path from 'node:path';
import { toArray } from './util.js';
/** File-name segments that mark a test file rather than naming its subject. */
export const DEFAULT_SUFFIX_TOKENS = ['spec', 'test', 'unit', 'cmp', 'int', 'integration', 'component', 'e2e'];
/** `user.service.ts` → `user.service`. */
export function artifactStem(file) {
    const base = path.basename(file);
    return base.slice(0, base.length - path.extname(base).length);
}
/**
 * True when the spec's name is the stem plus test tokens only:
 * `user.service.unit.spec.ts` matches `user.service`, `user.spec.ts` does not match `user.service`.
 */
export function specMatchesStem(specFile, stem, tokens) {
    const parts = path.basename(specFile).split('.');
    parts.pop();
    while (parts.length > 0) {
        if (parts.join('.') === stem)
            return true;
        const last = parts[parts.length - 1];
        if (parts.length === 1 || !tokens.has(last))
            return false;
        parts.pop();
    }
    return false;
}
/** Tests for an artifact: same directory or a sibling `__tests__` directory, same stem. */
export function findSpecsFor(artifact, testFiles, tokens, level) {
    const dir = path.dirname(artifact.file);
    const stem = artifactStem(artifact.file);
    const dirs = new Set([dir, path.join(dir, '__tests__')]);
    return testFiles.filter((t) => (level === undefined || t.level === level) &&
        dirs.has(path.dirname(t.file)) &&
        specMatchesStem(t.file, stem, tokens));
}
/** Suggested spec path for an artifact, derived from the level's first pattern. */
export function suggestSpecName(artifactFile, level) {
    const pattern = toArray(level.match)[0];
    if (!pattern)
        return undefined;
    if (pattern.includes('/') && !pattern.startsWith('**/'))
        return undefined; // directory-bound level
    const segment = pattern.split('/').pop();
    if (!segment.startsWith('*') || segment.startsWith('**'))
        return undefined;
    const ext = path.extname(artifactFile).slice(1);
    const rest = segment.slice(1).replace(/\{([^}]+)\}/g, (_match, alternatives) => {
        const options = alternatives.split(',');
        return options.includes(ext) ? ext : options[0];
    });
    return path.join(path.dirname(artifactFile), artifactStem(artifactFile) + rest);
}
//# sourceMappingURL=specs.js.map