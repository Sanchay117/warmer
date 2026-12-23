// Whose footprints to follow, and what becomes of yours. The page never talks to Sui itself: /api/valley does (server/valley.js).
import { WORDS, pack, unpack, toText, fromText, tidy, ourWalk } from './footprints.js';

const ME = 'warmer.me', LEFT = 'warmer.left', KNOWS = 'warmer.knows'; // the last walk this browser left, one Sui doesn't have yet, and whether he has been told that someone came
const recall = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const keep = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* a private window */ } };
const ask = async (query, ms, body) => {
  const r = await fetch('/api/valley' + query, { signal: AbortSignal.timeout(ms), ...(body && { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  if (r.ok) return r.json(); throw Object.assign(Error(`The valley said ${r.status}`), { no: r.status >= 400 && r.status < 500 && r.status !== 429 });
};
// A ticket works once, so sending the same walk again can't leave two people in the snow
const send = async (left, ms) => { try { const r = await ask('', ms, left); keep(ME, { valley: r.valley, number: r.number }); keep(LEFT); return r; } catch (e) { if (e.no) keep(LEFT); throw e; } };

// Whoever has waited longest. If Sui can't be reached in time, one of our own walks, so the game always plays.
export const meet = async () => {
  try {
    const left = recall(LEFT); if (left) await send(left, 5000).catch(() => {}); // the page was closed before Sui had it
    const mine = recall(ME), v = await ask(mine ? `?me=${mine.number}` : '', 4000), t = performance.now(), now = () => v.now + performance.now() - t; // Sui's time, not this computer's
    if (!v.walk) throw Error('Nobody is waiting'); const hours = w => ((w.foundAt ?? now()) - w.satDown) / 36e5, known = mine?.valley === v.valley;
    return { ...v.walk, sui: true, valley: v.valley, steps: unpack(fromText(v.walk.footprints)), get hours() { return hours(v.walk); }, own: known && v.walk.number === mine.number, me: known && v.me ? { ...v.me, hours: hours(v.me), since: v.me.foundAt == null ? 0 : (now() - v.me.foundAt) / 36e5, stillThere: v.me.foundBy >= v.first } : null };
  } catch (e) { console.info('Playing with one of our own walks:', e.message); return { sui: false, steps: ourWalk(), words: WORDS[0], hours: 0, me: null }; }
};

// Save his walk back. It keeps trying while the last scene plays. If the page closes first, the next visit sends it.
// valley says where the person he reached was sitting, in case the game has moved to a new one since.
export const leave = ({ steps, words, reached, valley }) => {
  const out = { state: 'sending' }; if (steps.length < 60) return { state: 'short' }; // he started partway down
  const left = { ticket: toText(crypto.getRandomValues(new Uint8Array(16))), valley, reached, footprints: toText(pack(tidy(steps))), words }; keep(LEFT, left); keep(KNOWS);
  out.done = (async () => { for (const wait of [1, 2, 4, 8, 15]) { try { out.walk = await send(left, 12000); out.state = 'kept'; return; } catch (e) { if (e.no) { out.state = 'refused'; return; } await new Promise(r => setTimeout(r, wait * 1000)); } } out.state = 'later'; })();
  return out;
};

// Someone who comes back sees their own mound first, unless they have just pressed "Wake up as them". That someone came for them is news once.
export const again = () => { try { sessionStorage.setItem('warmer.again', '1'); } catch { /* a private window */ } location.assign(location.pathname); };
export const visiting = me => { let just = false; try { just = !!sessionStorage.getItem('warmer.again'); sessionStorage.removeItem('warmer.again'); } catch { /* a private window */ } if (!me) return false; if (me.foundBy == null) return !just; if (recall(KNOWS) === me.number) return false; keep(KNOWS, me.number); return true; };

export const long = h => { const m = Math.floor(h * 60), n = (k, u) => `${k} ${u}${k === 1 ? '' : 's'}`; return m < 1 ? 'less than a minute' : m < 60 ? n(m, 'minute') : m < 2880 ? n(Math.round(m / 60), 'hour') : n(Math.round(m / 1440), 'day'); };
