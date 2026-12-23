// Puts the valley on Sui, looks after it, and shows who is sitting in it. In game/: node tools/valley.mjs <command>
//   local [walk.json]    a throwaway valley on a private network, for testing. First, in another window:
//                        sui start --with-faucet --force-regenesis
//                        The game finds it through .env.local. The tests put theirs elsewhere, with WARMER_FILE.
//   keys                 makes the two testnet keys, in .env.testnet.local, which git ignores
//   testnet [walk.json]  the public valley, with those keys. Once is enough: a new valley starts empty.
//   feed                 asks the testnet faucet for more SUI, to pay players' fees with
//   show [local]         everyone in it, in the order they sat down
//   save [local]         the same, and writes each walk to .walks/<valley>/<number>.json
// walk.json is the walk to lay first, a list of [x, z, yaw, side, long], such as a saved one. Without one it is the walk that comes with the game.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { getFaucetHost, requestSuiFromFaucetV2, requestSuiFromFaucetV3 } from '@mysten/sui/faucet';
import { nets } from '../server/nets.js';
import { fromText, ourWalk, pack, tidy, unpack } from '../src/footprints.js';

const game = path.resolve(import.meta.dirname, '..'), file = n => path.join(game, n), [, , cmd, arg] = process.argv, SUI = 1_000_000_000n, coins = v => (Number(v) / 1e9).toFixed(3);
process.on('uncaughtException', e => { console.error(e.message); process.exit(1); });
if (!['local', 'keys', 'testnet', 'feed', 'show', 'save'].includes(cmd)) { console.log(fs.readFileSync(import.meta.filename, 'utf8').split('\nimport')[0]); process.exit(1); }
const net = cmd === 'local' || arg === 'local' ? 'local' : 'testnet', local = net === 'local', url = local ? 'http://127.0.0.1:9000' : nets[net].url, env = process.env, envFile = local && env.WARMER_FILE || file(`.env.${local ? '' : net + '.'}local`);

if (cmd === 'keys') {
  if (fs.existsSync(envFile)) throw Error(`${path.basename(envFile)} is already there. Whoever loses those keys loses the valley, so move it away yourself if you mean it.`);
  const owner = new Ed25519Keypair(), keeper = new Ed25519Keypair();
  fs.writeFileSync(envFile, `# For playing against the public valley from here: pnpm dev --mode ${net}. No valley named means the one in server/nets.js.\nWARMER_NET=${net}\nWARMER_VALLEY=\n# The owner's key can name a new keeper and upgrade the contract. It never leaves this computer.\nWARMER_OWNER_KEY=${owner.getSecretKey()}\n# The keeper's key can add walks and nothing else. The server needs this one.\nWARMER_KEY=${keeper.getSecretKey()}\n`, { mode: 0o600 });
  console.log(`Owner  ${owner.toSuiAddress()}\nKeeper ${keeper.toSuiAddress()}\nTheir keys are in ${path.basename(envFile)}.`); process.exit(0);
}

if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const client = new SuiGrpcClient({ network: local ? 'localnet' : net, baseUrl: url }), balance = async owner => BigInt((await client.getBalance({ owner })).balance.balance);
const key = (name, fresh = local) => { if (fresh) return new Ed25519Keypair(); if (!env[name]) throw Error(`${name} is missing. Run: node tools/valley.mjs keys`); return Ed25519Keypair.fromSecretKey(env[name]); };
// The public faucet wants a little work done first, and pays into the address's balance
const askFaucet = async who => { const had = await balance(who); if (local) await requestSuiFromFaucetV2({ host: getFaucetHost('localnet'), recipient: who }); else console.log(`The faucet gave ${coins((await requestSuiFromFaucetV3({ host: getFaucetHost(net), recipient: who })).amountMist)} SUI`); for (let k = 0; k < 40 && await balance(who) === had; k++) await new Promise(r => setTimeout(r, 250)); };

if (cmd === 'feed') { const who = key('WARMER_KEY', false).toSuiAddress(); await askFaucet(who); console.log(`The keeper has ${coins(await balance(who))} SUI`); process.exit(0); }

if (cmd === 'show' || cmd === 'save') {
  env.WARMER_NET = local ? 'localnet' : net; const save = cmd === 'save';
  const { find, purse } = await import('../server/valley.js'), v = await find(null), p = await purse(), ago = ms => ms < 36e5 ? `${Math.round(ms / 6e4)} min` : `${(ms / 36e5).toFixed(1)} h`;
  console.log(`${v.total} ${v.total === 1 ? 'walk' : 'walks'} in ${v.valley} on ${v.net}. ${v.total - v.first} still waiting.\nThe keeper ${p.owner.slice(0, 10)}... has ${p.sui.toFixed(2)} SUI, enough for about ${Math.floor(p.sui / 0.02)} more.`);
  const to = `.walks/${v.valley.slice(2, 10)}`; if (save) fs.mkdirSync(file(to), { recursive: true });
  for (let n = 0; n < v.total; n++) { const { me: w } = await find(n, save); if (save) fs.writeFileSync(file(`${to}/${n}.json`), JSON.stringify(unpack(fromText(w.footprints)))); console.log(`${String(n).padStart(4)}  ${new Date(w.satDown).toISOString()}  ${w.foundBy == null ? 'waiting for' : 'waited'} ${ago((w.foundAt ?? v.now) - w.satDown)}${w.foundBy == null ? '' : `, found by ${w.foundBy}`}${w.found == null ? '' : `, found ${w.found}`}${w.ours ? ', ours' : ''}  "${w.words}"`); }
  if (save) console.log(`Saved in ${to}`); process.exit(0);
}

// It has already gone through by then. This only waits until it can be read back, and asks again if an answer gets lost.
const settle = async result => { for (let k = 1; ; k++) try { return await client.waitForTransaction({ result, timeout: 8000 }); } catch (e) { if (k === 5) throw e; } };
const go = async (tx, signer, name) => { const result = await client.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, objectTypes: true } }), t = result.Transaction ?? result.FailedTransaction; if (!t.status.success) throw Error(`${name}: ${t.status.error?.message}`); await settle(result); const g = t.effects.gasUsed; console.log(`${name}: ${t.digest}, cost ${coins(BigInt(g.computationCost) + BigInt(g.storageCost) - BigInt(g.storageRebate))} SUI`); return t; };
const owner = key('WARMER_OWNER_KEY'), keeper = key('WARMER_KEY'), me = owner.toSuiAddress(); if (!local && nets[net].valley) throw Error(`There is already a valley on ${net}: ${nets[net].valley}. A new one would leave everyone in it behind. If you mean it, set it to null in server/nets.js first.`);
if (await balance(me) < 2n * SUI) await askFaucet(me); const have = await balance(me);
if (have < 2n * SUI) throw Error(`${me} has ${coins(have)} SUI on ${net}. It needs 2: about 1.1 to publish, and the rest pays for players' walks at about 0.02 each. Try again later, or ask at faucet.sui.io.`);

// Sui's own tool wants a settings folder with a key in it, and makes one if there is none. It gets a temporary one, so nothing lands in
// anybody's home folder. The last option keeps the build on this computer: without it, it asks a public server about the libraries.
const build = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-sui-')); try { const said = execFileSync('sui', ['move', 'build', '--path', path.resolve(game, '../contract'), '--dump-bytecode-as-base64', '--no-tree-shaking'], { env: { ...env, SUI_CONFIG_DIR: dir }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return JSON.parse(said.slice(said.indexOf('{'))); } finally { fs.rmSync(dir, { recursive: true, force: true }); } };
const built = build(), tx = new Transaction(); tx.transferObjects([tx.publish(built)], me);
const up = await go(tx, owner, 'Published'), made = end => Object.entries(up.objectTypes).find(([, t]) => t.endsWith(end))?.[0], pkg = up.effects.changedObjects.find(o => o.outputState === 'PackageWrite').objectId, valley = made('::valley::Valley'), cap = made('::valley::Owner');

// The server gets its own key, which can add walks and nothing else. Its money sits in its balance, so players who finish together don't get in each other's way.
const give = local ? 50n * SUI : (await balance(me)) * 8n / 10n, walk = arg ? tidy(JSON.parse(fs.readFileSync(arg, 'utf8'))) : ourWalk(), tx2 = new Transaction();
tx2.moveCall({ target: `${pkg}::valley::set_keeper`, arguments: [tx2.object(valley), tx2.object(cap), tx2.pure.address(keeper.toSuiAddress())] });
tx2.moveCall({ target: `${pkg}::valley::stay_first`, arguments: [tx2.object(valley), tx2.object(cap), tx2.pure.vector('u8', crypto.getRandomValues(new Uint8Array(16))), tx2.pure.vector('u8', pack(walk)), tx2.pure.u8(0)] });
tx2.moveCall({ target: '0x2::balance::send_funds', typeArguments: ['0x2::sui::SUI'], arguments: [tx2.balance({ balance: give }), tx2.pure.address(keeper.toSuiAddress())] });
await go(tx2, owner, 'First walk laid, keeper named and funded');

if (local) fs.writeFileSync(envFile, `# Made by tools/valley.mjs for the private network. The key is a throwaway.\nWARMER_NET=localnet\nWARMER_URL=${url}\nWARMER_PACKAGE=${pkg}\nWARMER_VALLEY=${valley}\nWARMER_KEY=${keeper.getSecretKey()}\n`, { mode: 0o600 });
else fs.writeFileSync(file('server/nets.js'), fs.readFileSync(file('server/nets.js'), 'utf8').replace(new RegExp(`(${net}: \\{.*?package: )[^,]+(, valley: )[^,]+`), `$1'${pkg}'$2'${valley}'`));
console.log(`Package ${pkg}\nValley  ${valley}`);
