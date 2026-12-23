// The one small server piece. The page asks it whose footprints to follow, and hands it a walk to keep.
// It holds the keeper's key and pays the fee, so nobody needs a wallet to play. The rules are in the contract, not here.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { deriveObjectID, fromBase64, toBase64 } from '@mysten/sui/utils';
import { nets } from './nets.js';
import { WORDS, MOST, BYTES } from '../src/footprints.js';

const env = process.env, net = env.WARMER_NET || 'testnet';
const at = env.WARMER_VALLEY ? { url: env.WARMER_URL, package: env.WARMER_PACKAGE, valley: env.WARMER_VALLEY, see: null } : nets[net];
const client = new SuiGrpcClient({ network: net, baseUrl: at.url }), keeper = env.WARMER_KEY ? Ed25519Keypair.fromSecretKey(env.WARMER_KEY) : null;

// What the contract's records look like as bytes (contract/sources/valley.move)
const Maybe = bcs.option(bcs.u64()), Walk = bcs.struct('Walk', { id: bcs.Address, number: bcs.u64(), footprints: bcs.byteVector(), words: bcs.string(), sat_down: bcs.u64(), ours: bcs.bool(), found: Maybe, found_by: Maybe, found_at: Maybe });
const Valley = bcs.struct('Valley', { id: bcs.Address, keeper: bcs.Address, first: bcs.u64(), walks: bcs.struct('ObjectTable', { id: bcs.Address, size: bcs.u64() }) }), Clock = bcs.struct('Clock', { id: bcs.Address, now: bcs.u64() });
const num = v => v == null ? null : Number(v);

export class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

const read = async ids => (await client.getObjects({ objectIds: ids, include: { content: true }, signal: AbortSignal.timeout(4000) })).objects.map(o => o instanceof Error ? null : o.content);
const valleyNow = async () => { const [v, c] = await read([at.valley, '0x6']); if (!v || !c) throw Error(`No valley at ${at.valley} on ${net}`); const { first, walks } = Valley.parse(v); return { first: num(first), total: num(walks.size), table: walks.id, now: num(Clock.parse(c).now) }; };
const walkAt = async (table, n) => Walk.parse((await client.getDynamicObjectField({ parentId: table, name: { type: 'u64', bcs: bcs.u64().serialize(n).toBytes() }, include: { content: true }, signal: AbortSignal.timeout(4000) })).object.content);
const tell = (w, prints) => ({ number: num(w.number), id: w.id, see: at.see && at.see + w.id, words: w.words, satDown: num(w.sat_down), ours: w.ours, found: num(w.found), foundBy: num(w.found_by), foundAt: num(w.found_at), ...(prints && { footprints: toBase64(w.footprints) }) });

// Who has waited longest, and how the player's own last walk is doing. Many players at once share one look at Sui.
let recent = null;
const front = () => { if (!recent || performance.now() - recent.t > 1000) { const p = valleyNow().then(async v => ({ ...v, walk: v.first < v.total ? await walkAt(v.table, v.first) : null })); recent = { t: performance.now(), p }; p.catch(() => { recent = null; }); } return recent.p; };
export const find = async (me, prints = false) => {
  if (!at.valley) throw Error(`There is no valley on ${net} yet`);
  const v = await front(), mine = me != null && me < v.total ? await walkAt(v.table, me) : null;
  return { net, valley: at.valley, now: v.now, total: v.total, first: v.first, walk: v.walk && tell(v.walk, true), me: mine && tell(mine, prints) };
};
// What the keeper has left to pay with, in SUI
export const purse = async () => { const [v] = await read([at.valley]), owner = Valley.parse(v).keeper; return { owner, sui: Number((await client.getBalance({ owner })).balance.balance) / 1e9 }; };

const send = async ({ ticket, reached, footprints, words }) => {
  const tx = new Transaction(); tx.setSender(keeper.toSuiAddress());
  tx.moveCall({ target: `${at.package}::valley::stay`, arguments: [tx.object(at.valley), tx.pure.vector('u8', ticket), tx.pure.option('u64', reached), tx.pure.vector('u8', footprints), tx.pure.u8(words)] });
  const result = await client.signAndExecuteTransaction({ transaction: tx, signer: keeper }), done = result.Transaction ?? result.FailedTransaction;
  if (!done.status.success) throw Error(done.status.error?.message ?? 'The transaction failed');
  await client.waitForTransaction({ result, timeout: 8000 });
};

export const leave = async body => {
  if (!keeper || !at.valley) throw new Refused(503, 'This copy of the game cannot write to the valley.');
  const bytes = (v, ok) => { try { const b = fromBase64(v); return ok(b.length) ? b : null; } catch { return null; } };
  const ticket = bytes(body?.ticket, n => n === 16), footprints = bytes(body?.footprints, n => n > 0 && n % BYTES === 0 && n <= MOST * BYTES), { words } = body ?? {};
  const reached = body?.valley === at.valley ? body.reached ?? null : null; // somebody in another valley is nobody here
  if (!ticket || !footprints || !Number.isInteger(words) || !WORDS[words] || (reached !== null && !(Number.isSafeInteger(reached) && reached >= 0))) throw new Refused(400, 'That is not a walk.');

  // Send it, then look whether it is there. That also covers an answer that got lost, and a walk that was sent twice.
  const id = deriveObjectID(at.valley, 'vector<u8>', bcs.byteVector().serialize(ticket).toBytes()); let why = null;
  for (let k = 0; k < 3; k++) {
    try { await send({ ticket, reached, footprints, words }); } catch (e) { why = e; }
    recent = null; const [kept, v] = await Promise.all([read([id]).then(([b]) => b && Walk.parse(b)), valleyNow()]).catch(() => []);
    if (kept) return { ...tell(kept), net, valley: at.valley, now: v.now, ahead: Math.max(0, num(kept.number) - v.first) };
    const no = why?.message.match(/MoveAbort.*?'(E\w+)': (.*?),? in '/s); if (no && no[1] !== 'EObjectAlreadyExists') throw new Refused(422, no[2]); // the contract said no, and it will again
    await new Promise(r => setTimeout(r, 300 * (k + 1)));
  }
  throw why ?? Error('The walk was sent, but it is not there');
};
