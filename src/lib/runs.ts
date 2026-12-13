import { mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sampleTea from './samples/sampletea.json';
import sampleTowel from './samples/sampletowel.json';
import type { Run } from './types';

// Finished runs that ship with the app, so a hosted demo can show results without spending credits.
const SAMPLES: Record<string, Run> = { sampletowel: sampleTowel as unknown as Run, sampletea: sampleTea as unknown as Run };

// shortcut: runs are JSON files on disk. On Vercel only the temp folder is writable and it is not
// shared between instances, so a link to a new run can stop working; move to a blob store to keep them.
const DIR = process.env.VERCEL ? path.join(os.tmpdir(), 'runs') : path.join(process.cwd(), 'runs');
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
    return SAMPLES[id] ?? null;
  }
}
