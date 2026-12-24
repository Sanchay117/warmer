// A private Sui network on this computer, with the game's contract on it, our first valley, and a few made-up ones to fall through.
// For playing and testing here only: nobody else can see it, and all of it is deleted when it stops.
//   pnpm sky [hours]     runs until Ctrl+C, or for four hours. It writes about a gigabyte an hour.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const hours = +(process.argv[2] ?? 4), wait = ms => new Promise(r => setTimeout(r, ms)), answers = port => new Promise(ok => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); });
const give = why => { console.error(why); process.exit(1); };
if (!(hours > 0)) give('How many hours? For example: pnpm sky 2');
if (await answers(9000)) give('Something already answers on port 9000, most likely a private network from before. Stop that one first.');
if (spawnSync('sui', ['--version']).error) give("This needs Sui's own tool: brew install sui");

// Its settings and everything it writes go into one folder of its own, so nothing lands in anybody's home folder and nothing is left over
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-sky-')), log = path.join(dir, 'sui.log'), settings = path.join(dir, 'settings'), out = fs.openSync(log, 'w'); fs.mkdirSync(settings);
const sui = spawn('sui', ['start', '--with-faucet', '--force-regenesis'], { cwd: dir, env: { ...process.env, SUI_CONFIG_DIR: settings, TMPDIR: dir + path.sep }, stdio: ['ignore', out, out] });
let over = false; const stop = async (why, code = 0) => {
  if (over) return; over = true; console.log(why); const last = code ? fs.readFileSync(log, 'utf8').split('\n').slice(-12).join('\n') : '';
  if (sui.exitCode === null && !sui.signalCode) { const gone = new Promise(r => sui.once('exit', r)); sui.kill('SIGINT'); if (!await Promise.race([gone.then(() => true), wait(5000)])) { sui.kill('SIGKILL'); await gone; } }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); if (last) console.error(last); process.exit(code);
};
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => stop('\nStopped. Everything on it is gone.')); // Ctrl+C, or somebody closing the window
sui.on('exit', () => stop('The network stopped by itself. The end of its log:', 1));

for (let k = 0; !(await answers(9000) && await answers(9123)); k++) { if (k > 120) await stop('The network did not start. The end of its log:', 1); await wait(500); }
for (let k = 0; ; k++) { await wait(1500); const r = spawnSync(process.execPath, [path.join(import.meta.dirname, 'valley.mjs'), 'local'], { encoding: 'utf8' }); if (!r.status) break; if (k > 8) await stop(`The contract could not be put on it: ${r.stderr}`, 1); } // it answers a little before it can take anything

process.loadEnvFile(path.join(import.meta.dirname, '../.env.local')); const { keep } = await import('../server/valley.js'), { wayThrough } = await import('./ways.mjs');
const MADE_UP = [[[4, 0, 2, 1], 66, 42], [[7, 5, 9, 6, 3], -14, -70], [[2, 7, 4, 0, 6], 52, -28], [[3, 1, 5, 0], -52, 48], [[4, 9, 2, 7, 6, 5, 1, 3, 8, 0], 20, 8], [[6, 4, 7, 5], 36, -4], [[8, 3, 0, 1], -62, -12], [[5, 6, 7, 2, 4, 0], -20, 4]]; // the lanterns in the order they were lit, and where he stood
for (const [lanterns, x, z] of MADE_UP) await keep({ ticket: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64'), lanterns, x, z, path: wayThrough(lanterns, x, z) });

console.log(`Ready. Run pnpm dev if it isn't running, and play at http://127.0.0.1:5199.\nThere are ${MADE_UP.length + 1} valleys: our first one, and ${MADE_UP.length} made-up ones. It stops after ${hours} ${hours === 1 ? 'hour' : 'hours'}, or with Ctrl+C.`);
setTimeout(() => stop(`${hours} ${hours === 1 ? 'hour is' : 'hours are'} up. Everything on it is gone.`), hours * 36e5);
