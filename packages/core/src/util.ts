import fs from 'node:fs/promises';
import path from 'node:path';
import picomatch from 'picomatch';

export function toArray<T>(value: T | readonly T[] | undefined): T[] {
  if (value === undefined) return [];
  return (Array.isArray(value) ? [...value] : [value]) as T[];
}

export function unique<T>(items: Iterable<T>): T[] {
  return [...new Set(items)];
}

export function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

/** Relative path with forward slashes. */
export function relPosix(from: string, to: string): string {
  return toPosix(path.relative(from, to));
}

/** True when `child` is `parent` or inside it. */
export function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

export async function fileExists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export type Matcher = (relPath: string) => boolean;

export function createMatcher(globs: string | readonly string[] | undefined): Matcher {
  const list = toArray(globs);
  if (list.length === 0) return () => false;
  const isMatch = picomatch([...list], { dot: true });
  return (p) => isMatch(p);
}
