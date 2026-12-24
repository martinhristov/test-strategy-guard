import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** Creates a temporary directory tree from a `{ relativePath: contents }` map. `undefined` entries are skipped. */
export async function fixture(files: Record<string, string | undefined>): Promise<string> {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'tsg-')));
  for (const [rel, contents] of Object.entries(files)) {
    if (contents === undefined) continue;
    const file = path.join(root, rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents);
  }
  return root;
}
