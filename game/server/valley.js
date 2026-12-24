// The one small server piece. The page asks it which valley is in Lofi's hands, and gives it a new one to keep.
// It holds the keeper's key and pays the fee, so nobody needs a wallet to play. The rules are in the contract, not here.
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { deriveDynamicFieldID, deriveObjectID, fromBase64 } from '@mysten/sui/utils';
import { nets } from './nets.js';

const env = process.env, net = env.WARMER_NET || 'testnet';
const at = env.WARMER_SKY ? { url: env.WARMER_URL, package: env.WARMER_PACKAGE, sky: env.WARMER_SKY, see: null } : nets[net];
const client = new SuiGrpcClient({ network: net, baseUrl: at.url }), keeper = env.WARMER_KEY ? Ed25519Keypair.fromSecretKey(env.WARMER_KEY) : null;

// The contract's records as bytes, and its names for the lanterns, which the game knows by number (contract/sources/valley.move)
const Maybe = bcs.option, Valley = bcs.struct('Valley', { id: bcs.Address, number: bcs.u64(), lanterns: bcs.vector(bcs.string()), x: bcs.u8(), z: bcs.u8(), warm_since: bcs.u64(), ours: bcs.bool(), holds: Maybe(bcs.Address), held_by: Maybe(bcs.Address), held_since: Maybe(bcs.u64()) });
const Sky = bcs.struct('Sky', { id: bcs.Address, keeper: bcs.Address, count: bcs.u64(), tickets: bcs.struct('Table', { id: bcs.Address, size: bcs.u64() }) }), Clock = bcs.struct('Clock', { id: bcs.Address, now: bcs.u64() }), Ticket = bcs.struct('Field', { id: bcs.Address, name: bcs.byteVector(), number: bcs.u64() });
export const LANTERNS = ['whale', 'lighthouse', 'ship', 'door', 'tree', 'snow yetis', 'carousel', 'waterfall'];
const MIDDLE = 128, PAGE = 16, num = v => v == null ? null : Number(v);

export class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

const read = async ids => ids.length ? (await client.getObjects({ objectIds: ids, include: { content: true }, signal: AbortSignal.timeout(4000) })).objects.map(o => o instanceof Error ? null : o.content) : [];
const place = n => deriveObjectID(at.sky, 'u64', bcs.u64().serialize(n).toBytes()); // where a valley is follows from its number, so nothing has to be looked up
const tell = b => { if (!b) return null; const v = Valley.parse(b); return { number: num(v.number), id: v.id, see: at.see && at.see + v.id, lanterns: v.lanterns.map(n => LANTERNS.indexOf(n)), x: v.x - MIDDLE, z: v.z - MIDDLE, since: num(v.warm_since), ours: v.ours, heldSince: num(v.held_since) }; };
const valleys = async numbers => (await read(numbers.map(place))).map(tell);

// The sky as it is now. Many players at once share one look at Sui.
let recent = null;
const look = async () => { const [s, c] = await read([at.sky, '0x6']); if (!s || !c) throw Error(`No sky at ${at.sky} on ${net}`); const { count, keeper, tickets } = Sky.parse(s); return { total: num(count), now: num(Clock.parse(c).now), keeper, tickets: tickets.id }; };
const above = () => { if (!at.sky) throw new Refused(501, `This copy of the game is not on ${net}.`); if (!recent || performance.now() - recent.t > 1000) { const p = look(); recent = { t: performance.now(), p }; p.catch(() => { recent = null; }); } return recent.p; };

// The newest valley, which nobody holds yet, and how the player's own is doing
export const newest = async me => {
  const { total, now } = await above(), mine = me > 0 && me <= total, [top, own, holder] = await valleys([...(total ? [total] : []), ...(mine ? [me] : []), ...(mine && me < total ? [me + 1] : [])]);
  return { net, sky: at.sky, now, total, newest: top ?? null, me: mine && own ? { ...own, holder: holder ?? null } : null };
};
// Some valleys, from one number down
export const down = async from => { const { total, now } = await above(), top = Math.min(from, total); return { net, sky: at.sky, now, total, valleys: await valleys(Array.from({ length: Math.min(PAGE, Math.max(0, top)) }, (_, k) => top - k)) }; };
// What the keeper has left to pay with, in SUI
export const purse = async () => { const { keeper: owner } = await above(); return { owner, sui: Number((await client.getBalance({ owner })).balance.balance) / 1e9 }; };

const send = async ({ ticket, lanterns, x, z }) => {
  const tx = new Transaction(); tx.setSender(keeper.toSuiAddress());
  tx.moveCall({ target: `${at.package}::valley::close_hands`, arguments: [tx.object(at.sky), tx.pure.vector('u8', ticket), tx.pure.vector('u8', lanterns), tx.pure.u8(x + MIDDLE), tx.pure.u8(z + MIDDLE)] });
  const result = await client.signAndExecuteTransaction({ transaction: tx, signer: keeper }), done = result.Transaction ?? result.FailedTransaction;
  if (!done.status.success) throw Error(done.status.error?.message ?? 'The transaction failed');
  await client.waitForTransaction({ result, timeout: 8000 });
};

export const keep = async body => {
  if (!keeper || !at.sky) throw new Refused(501, 'This copy of the game cannot write to Sui.');
  let ticket; try { ticket = fromBase64(body.ticket); } catch { /* not one */ }
  const { lanterns, x, z } = body ?? {}, spot = v => Number.isInteger(v) && v >= -MIDDLE && v < 256 - MIDDLE;
  if (ticket?.length !== 16 || !Array.isArray(lanterns) || lanterns.length > LANTERNS.length || !lanterns.every(n => Number.isInteger(n) && n >= 0 && n < 256) || !spot(x) || !spot(z)) throw new Refused(400, 'That is not a valley.');

  // Send it, then look whether it is there. That also covers an answer that got lost, and a valley that was sent twice.
  const { tickets } = await above(), stub = deriveDynamicFieldID(tickets, 'vector<u8>', bcs.byteVector().serialize(ticket).toBytes()); let why = null;
  for (let k = 0; k < 3; k++) {
    try { await send({ ticket, lanterns, x, z }); } catch (e) { why = e; }
    recent = null; const [kept] = await read([stub]).catch(() => []);
    if (kept) { const n = num(Ticket.parse(kept).number), [{ total, now }, [me, below]] = await Promise.all([above(), valleys(n > 1 ? [n, n - 1] : [n])]); return { net, sky: at.sky, now, total, me, below: below ?? null }; }
    const no = why?.message.match(/MoveAbort.*?'(E\w+)': (.*?),? in '/s); if (no) throw new Refused(422, no[2]); // the contract said no, and it will again
    await new Promise(r => setTimeout(r, 300 * (k + 1)));
  }
  throw why ?? Error('The valley was sent, but it is not there');
};
