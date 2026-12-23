// A new valley on the private network for one run of the tests. The one in .env.local, where you play, stays as it is.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const running = () => fetch('http://127.0.0.1:9000').then(() => true, () => false);
export const ownValley = () => {
  for (const k of Object.keys(process.env)) if (k.startsWith('WARMER_')) delete process.env[k]; // whatever the shell says, never a public one
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-')), file = path.join(dir, 'valley.env');
  execFileSync('node', ['tools/valley.mjs', 'local'], { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, WARMER_FILE: file }, stdio: ['ignore', 'ignore', 'inherit'] });
  process.loadEnvFile(file); return dir;
};
