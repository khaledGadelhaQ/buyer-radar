import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Run } from './types';

// shortcut: runs are JSON files on local disk, fine for one machine; move to a database or blob store to host it.
const DIR = path.join(process.cwd(), 'runs');
const ID = /^[a-z0-9]{6,16}$/; // also blocks path traversal

export async function saveRun(run: Run): Promise<void> {
  await mkdir(DIR, { recursive: true });
  await writeFile(path.join(DIR, `${run.id}.json`), JSON.stringify(run, null, 1));
}

export async function loadRun(id: string): Promise<Run | null> {
  if (!ID.test(id)) return null;
  try {
    return JSON.parse(await readFile(path.join(DIR, `${id}.json`), 'utf8')) as Run;
  } catch {
    return null;
  }
}
