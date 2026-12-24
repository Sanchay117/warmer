// GET /api/valley?me=12 is the newest valley, and how number 12 is doing. GET /api/valley?from=12 is number 12 and some of those below it.
// POST /api/valley keeps a new one, or brings summer to one that was kept before.
import { newest, down, keep, thaw, Refused } from '../server/valley.js';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const fail = e => { if (e instanceof Refused) return say(e.status, { error: e.message }); console.error('[valley]', e.message); return say(503, { error: 'Sui is out of reach.' }); };
const count = s => /^\d{1,9}$/.test(s ?? '') ? +s : 0;

// One address can send a dozen things in ten minutes. A game takes four and sends two at most, so nobody playing it will notice.
const seen = new Map(), often = who => { const now = Date.now(), t = (seen.get(who) ?? []).filter(v => now - v < 6e5); if (seen.size > 5000) seen.clear(); if (t.length >= 12) return true; seen.set(who, [...t, now]); return false; };

export const GET = async req => { const q = new URL(req.url).searchParams; try { return say(200, await (q.has('from') ? down(count(q.get('from'))) : newest(count(q.get('me'))))); } catch (e) { return fail(e); } };
export const POST = async req => {
  try {
    if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Refused(415, 'Send JSON.'); // so another website can't send valleys from its visitors' browsers
    const text = await req.text(); if (text.length > 800) throw new Refused(413, 'That is too long for a valley.');
    let body; try { body = JSON.parse(text); } catch { throw new Refused(400, 'That is not a valley.'); }
    if (often(req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'here')) throw new Refused(429, 'That is a lot of valleys. Rest a while.');
    return say(200, await (body?.summer ? thaw : keep)(body));
  } catch (e) { return fail(e); }
};
