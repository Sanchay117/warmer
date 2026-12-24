// The page's own files only run in a browser, so nothing here loads them. This at least catches a file that can't be read at all.
import test from 'node:test';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

test('every file the page loads can be read', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of fs.readdirSync(dir, { recursive: true })) if (f.endsWith('.js')) execFileSync(process.execPath, ['--check', new URL(f, dir).pathname], { stdio: 'pipe' });
});
