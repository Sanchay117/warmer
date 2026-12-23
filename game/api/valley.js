// GET /api/valley?me=12 says whose footprints to follow. POST /api/valley keeps a walk.
import { find, leave, Refused } from '../server/valley.js';

const say = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const fail = e => { if (e instanceof Refused) return say(e.status, { error: e.message }); console.error('[valley]', e.message); return say(503, { error: 'The valley is out of reach.' }); };

// One address can leave a dozen walks in ten minutes. A game takes six, so nobody playing it will notice.
const seen = new Map(), often = who => { const now = Date.now(), t = (seen.get(who) ?? []).filter(v => now - v < 6e5); if (seen.size > 5000) seen.clear(); if (t.length >= 12) return true; seen.set(who, [...t, now]); return false; };

export const GET = async req => { const me = new URL(req.url).searchParams.get('me') ?? ''; try { return say(200, await find(/^\d{1,9}$/.test(me) ? +me : null)); } catch (e) { return fail(e); } };
export const POST = async req => {
  try {
    if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Refused(415, 'Send JSON.'); // so another website can't send walks from its visitors' browsers
    const text = await req.text(); if (text.length > 6000) throw new Refused(413, 'That is too long for a walk.');
    let body; try { body = JSON.parse(text); } catch { throw new Refused(400, 'That is not a walk.'); }
    if (often(req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'here')) throw new Refused(429, 'That is a lot of walks. Rest a while.');
    return say(200, await leave(body));
  } catch (e) { return fail(e); }
};
