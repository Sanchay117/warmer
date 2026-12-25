// The server's key is pasted by hand into a form somewhere, and this looks at what people paste. No network needed: a valley with nothing in it is refused before anything is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const answer = key => { // 400: it could write, but this isn't a valley. 501: it can't write.
  const code = "const { POST } = await import('./api/valley.js'); const r = await POST(new Request('http://x/api/valley', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })); console.log(r.status); process.exit(0);";
  const env = { PATH: process.env.PATH, WARMER_NET: 'testnet', ...(key != null && { WARMER_KEY: key }) }; return spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url), env, encoding: 'utf8' });
};

test('a key works with a space, a line break, quotes or its name around it', () => {
  const key = new Ed25519Keypair().getSecretKey(); for (const k of [key, `${key}\n`, `  ${key} `, `"${key}"`, `WARMER_KEY=${key}`]) assert.equal(answer(k).stdout.trim(), '400', JSON.stringify(k.replace(key, '...')));
});
test('without a good key it can still read, says so in the log, and never shows what was there', () => {
  assert.equal(answer(null).stdout.trim(), '501'); const r = answer('suiprivkey1notakey'); assert.equal(r.stdout.trim(), '501'); assert.match(r.stderr, /not a key/); assert.doesNotMatch(r.stderr, /notakey/);
});
