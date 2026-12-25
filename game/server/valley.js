// The one small server piece. The page asks it which valley is in Lofi's hands, and gives it a new one to keep.
// It holds the keeper's key and pays the fee, so nobody needs a wallet to play. The rules are in the contract, not here.
import { createHash } from 'node:crypto';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Transaction } from '@mysten/sui/transactions';
import { bcs } from '@mysten/sui/bcs';
import { deriveDynamicFieldID, deriveObjectID, fromBase64, toBase64 } from '@mysten/sui/utils';
import { nets } from './nets.js';

const env = process.env, net = env.WARMER_NET || 'testnet';
const at = env.WARMER_SKY ? { url: env.WARMER_URL, package: env.WARMER_PACKAGE, sky: env.WARMER_SKY, see: null } : nets[net];
const client = new SuiGrpcClient({ network: net, baseUrl: at.url });
// The key is typed in by hand somewhere, so a space, a line break or its own name around it does no harm. Without a good one this copy can read, but not write.
const keeper = (() => { if (!env.WARMER_KEY) return null; try { return Ed25519Keypair.fromSecretKey(env.WARMER_KEY.match(/suiprivkey1[a-z0-9]+/)[0]); } catch { console.error('[valley] What is in WARMER_KEY is not a key.'); return null; } })();

// The contract's records as bytes, and its names for the lanterns, which the game knows by number (contract/sources/valley.move)
const Maybe = bcs.option, Names = bcs.vector(bcs.string()), Valley = bcs.struct('Valley', { id: bcs.Address, number: bcs.u64(), lanterns: Names, x: bcs.u8(), z: bcs.u8(), path: bcs.byteVector(), warm_since: bcs.u64(), ours: bcs.bool(), holds: Maybe(bcs.Address), held_by: Maybe(bcs.Address), held_since: Maybe(bcs.u64()) }), Summer = bcs.struct('Summer', { id: bcs.Address, valley: bcs.u64(), lanterns: Names, since: bcs.u64() });
const Sky = bcs.struct('Sky', { id: bcs.Address, keeper: bcs.Address, count: bcs.u64(), tickets: bcs.struct('Table', { id: bcs.Address, size: bcs.u64() }) }), Clock = bcs.struct('Clock', { id: bcs.Address, now: bcs.u64() }), Ticket = bcs.struct('Field', { id: bcs.Address, name: bcs.byteVector(), play: bcs.struct('Play', { number: bcs.u64(), lit: bcs.u16() }) });
export const LANTERNS = ['whale', 'lighthouse', 'ship', 'door', 'tree', 'snow yetis', 'carousel', 'waterfall', 'town', 'telephone'];
const MIDDLE = 128, STEPS = 120, PAGE = 16, num = v => v == null ? null : Number(v);

export class Refused extends Error { constructor(status, message) { super(message); this.status = status; } }

const read = async ids => ids.length ? (await client.getObjects({ objectIds: ids, include: { content: true }, signal: AbortSignal.timeout(4000) })).objects.map(o => o instanceof Error ? null : o.content) : [];
// Where a valley is, and its summer if it has one, follows from its number. So nothing has to be looked up.
const key = n => bcs.u64().serialize(n).toBytes(), place = n => deriveObjectID(at.sky, 'u64', key(n)), summer = n => deriveObjectID(at.sky, `${at.package}::valley::SummerOf`, key(n));
// lanterns: all that burn there now. The first `early` of them burned when the hands closed. path: two bytes a step, x and z, from 128
const tell = (b, s) => { if (!b) return null; const v = Valley.parse(b), late = s && Summer.parse(s); return { number: num(v.number), id: v.id, see: at.see && at.see + v.id, lanterns: [...v.lanterns, ...(late?.lanterns ?? [])].map(n => LANTERNS.indexOf(n)), early: v.lanterns.length, x: v.x - MIDDLE, z: v.z - MIDDLE, path: toBase64(v.path), since: num(v.warm_since), summer: num(late?.since), ours: v.ours, heldSince: num(v.held_since) }; };
const valleys = async numbers => { const all = await read([...numbers.map(place), ...numbers.map(summer)]); return numbers.map((_, k) => tell(all[k], all[k + numbers.length])); };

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

const send = async (fn, make) => {
  const tx = new Transaction(); tx.setSender(keeper.toSuiAddress()); tx.moveCall({ target: `${at.package}::valley::${fn}`, arguments: [tx.object(at.sky), ...make(tx.pure)] });
  const result = await client.signAndExecuteTransaction({ transaction: tx, signer: keeper }), done = result.Transaction ?? result.FailedTransaction;
  if (!done.status.success) throw Error(done.status.error?.message ?? 'The transaction failed');
  await client.waitForTransaction({ result, timeout: 8000 });
};
// Send something, then look whether it is there. That also covers an answer that got lost, and something that was sent twice. found: asks Sui, and says null while there is nothing.
const insist = async (fn, make, found) => {
  let why = null;
  for (let k = 0; k < 3; k++) {
    try { await send(fn, make); } catch (e) { why = e; }
    recent = null; const it = await found().catch(() => null); if (it) return it;
    const no = why?.message.match(/MoveAbort.*?'(E\w+)': (.*?),? in '/s); if (no) throw new Refused(422, no[2]); // the contract said no, and it will again
    await new Promise(r => setTimeout(r, 300 * (k + 1)));
  }
  throw why ?? Error('It was sent, but it is not there');
};
const lamps = l => Array.isArray(l) && l.length <= LANTERNS.length && l.every(n => Number.isInteger(n) && n >= 0 && n < 256), bytes = s => { try { return fromBase64(s); } catch { return null; } };
// Anyone can read what is on Sui, so what goes there is only a fingerprint of the ticket. The ticket itself stays in the player's browser, and so nobody else can bring summer to their valley.
const opened = ({ ticket } = {}) => { if (!keeper || !at.sky) throw new Refused(501, 'This copy of the game cannot write to Sui.'); const t = bytes(ticket); return t?.length === 16 ? new Uint8Array(createHash('sha256').update(t).digest().subarray(0, 16)) : null; };
const played = async ticket => { const { tickets } = await above(), [b] = await read([deriveDynamicFieldID(tickets, 'vector<u8>', bcs.byteVector().serialize(ticket).toBytes())]); return b ? num(Ticket.parse(b).play.number) : null; };

// A player's hands close. path: where they walked, in base64, two bytes a step
export const keep = async body => {
  const ticket = opened(body ?? {}), { lanterns, x, z } = body ?? {}, path = bytes(body?.path ?? ''), spot = v => Number.isInteger(v) && v >= -MIDDLE && v < 256 - MIDDLE;
  if (!ticket || !lamps(lanterns) || !spot(x) || !spot(z) || !path || path.length > 2 * STEPS) throw new Refused(400, 'That is not a valley.');
  const n = await insist('close_hands', pure => [pure.vector('u8', ticket), pure.vector('u8', lanterns), pure.u8(x + MIDDLE), pure.u8(z + MIDDLE), pure.vector('u8', path)], () => played(ticket));
  const [{ total, now }, [me, below]] = await Promise.all([above(), valleys(n > 1 ? [n, n - 1] : [n])]); return { net, sky: at.sky, now, total, me, below: below ?? null };
};
// The same player has lit the last lantern. summer: the ones lit since their hands closed, in order
export const thaw = async body => {
  const ticket = opened(body), late = body.summer; if (!ticket || !lamps(late)) throw new Refused(400, 'That is not a summer.');
  const n = await played(ticket); if (!n) throw new Refused(422, 'No valley came from this ticket.');
  const me = await insist('bring_summer', pure => [pure.vector('u8', ticket), pure.vector('u8', late)], async () => { const [v] = await valleys([n]); return v?.summer ? v : null; }), { total, now } = await above(); return { net, sky: at.sky, now, total, me };
};
