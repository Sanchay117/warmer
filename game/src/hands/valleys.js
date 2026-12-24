// The valleys of everyone who has finished the game: the one in his hands, the ones below it, and yours.
// The page never talks to Sui. It asks the small server piece at /api/valley, and if there is no answer the game plays on without one.

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const lanterns = n => `${WORDS[n] ?? n} lantern${n === 1 ? '' : 's'}`;
export const ago = ms => {
  const say = (n, word) => `${n === 1 ? (word === 'hour' ? 'an' : 'a') : n} ${word}${n === 1 ? '' : 's'} ago`;
  return ms < 0.5 * MIN ? 'a moment ago' : ms < 59.5 * MIN ? say(Math.max(1, Math.round(ms / MIN)), 'minute') : ms < 23.5 * HOUR ? say(Math.round(ms / HOUR), 'hour') : say(Math.round(ms / DAY), 'day');
};

const box = { get: () => { try { return JSON.parse(localStorage.getItem('warmer')) ?? {}; } catch { return {}; } }, set: v => { try { localStorage.setItem('warmer', JSON.stringify(v)); } catch { /* a private window keeps nothing, and that is all right */ } } };
const FINAL = [400, 413, 415, 422, 501]; // asking again would not change these. 501: this copy of the game is not on Sui

export const makeValleys = ({ url = '/api/valley', ask = (...a) => fetch(...a), store = box, pause = s => new Promise(r => setTimeout(r, s * 1000)), clock = Date.now } = {}) => {
  const call = async (q, opt) => { const r = await ask(url + q, { signal: AbortSignal.timeout(12000), ...opt }), body = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(body.error ?? `${r.status}`), { status: r.status, final: FINAL.includes(r.status) }); v.net = body.net; v.total = body.total; v.ahead = body.now - clock(); return body; };
  const keep = async play => {
    for (const s of [1, 2, 4, 8, 15, 0]) try { const a = await call('', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(play) }); store.set({ sky: a.sky, number: a.me.number }); return a; }
      catch (e) { if (e.final) { const { waiting, ...rest } = store.get(); store.set(rest); } if (e.final || !s) throw e; await pause(s); }
  };
  const v = {
    net: null, total: 0, ahead: 0, below: null, before: null, me: null, was: 0, state: '', heard: null, // ahead: Sui's clock against this one. before: your valley from another visit. state: '', busy, kept, later, refused, off
    now: () => clock() + v.ahead,
    // Who came before you, and how your own is doing. One that could not be sent last time goes now.
    async start() {
      const { sky, number, waiting } = store.get(); v.was = number ?? 0;
      for (const s of [1, 3, 8, 0]) try { const a = await call(number ? `?me=${number}` : ''); if (!v.state) v.below = a.newest; if (number && a.sky === sky) v.before = a.me; else if (number) { store.set({ waiting }); v.was = 0; } break; } catch (e) { if (e.final) { if (!v.state && e.status === 501) v.state = 'off'; break; } if (!s || v.state) break; await pause(s); }
      if (waiting) await keep(waiting).then(a => { v.was = a.me.number; v.before = { ...a.me, holder: null }; }, () => { }); v.heard?.();
    },
    // Your hands close. spot: where you stood, in metres from the middle.
    async keep(lit, x, z) {
      if (v.state) return; v.state = 'busy'; const play = { ticket: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))), lanterns: lit, x: Math.round(x), z: Math.round(z) }; store.set({ ...store.get(), waiting: play });
      try { const a = await keep(play); v.me = a.me; v.below = a.below; v.state = 'kept'; } catch (e) { v.state = e.status === 501 ? 'off' : e.final ? 'refused' : 'later'; } v.heard?.();
    },
    // The way down, from the one in your hands to the very first. When there are a great many, he falls past most of them: after the first sixteen or so come the last twelve.
    list: [], get bottom() { return !v.list.length || v.list.at(-1).number <= 1; },
    async more() { if (v.asking) return; if (!v.list.length && v.below) v.list.push(v.below); if (v.bottom) return; v.asking = true; const at = v.list.at(-1).number - 1; try { v.list.push(...(await call(`?from=${v.list.length > 12 && at > 12 ? 12 : at}`)).valleys.filter(Boolean)); } catch { /* then it ends sooner */ } v.asking = false; },

    // ---------- words ----------
    // Before the hands open, for somebody who has been here before
    get welcome() { const b = v.before; return !b ? '' : b.holder ? `Somebody is holding your valley now. They lit ${lanterns(b.holder.lanterns.length)} of their own, ${ago(v.now() - b.holder.since)}.` : 'Your valley is still here. The next one to play will hold it.'; },
    // After the last picture. It says only what Sui has said.
    get ending() {
      const { me, below: b, state } = v; if (state === 'busy') return 'Your valley is being kept.'; if (state === 'later') return 'Your valley could not be kept just now. This browser will send it the next time you open the game.'; if (state === 'refused') return 'Your valley could not be kept.'; if (state !== 'kept') return '';
      const what = !b ? '' : b.ours ? `In your hands is number ${b.number}. We lit that one ourselves, so that nobody starts with empty hands.` : b.number === v.was ? `In your hands is number ${b.number}, your own, from ${ago(v.now() - b.since)}.` : `In your hands is number ${b.number}. Somebody lit ${lanterns(b.lanterns.length)} there, ${ago(v.now() - b.since)}.`;
      return `Your valley is number ${me.number}. ${what} Whoever plays next will hold yours.`;
    },
    get where() { return v.state !== 'kept' ? '' : `Every valley is kept on ${{ mainnet: 'Sui', testnet: 'Sui, on its test network' }[v.net] ?? 'a private Sui network on this computer, for testing'}, and belongs to the one that came after it.`; },
    about: b => `${b.lanterns.length === 8 ? 'All eight lanterns' : lanterns(b.lanterns.length).replace(/^./, c => c.toUpperCase())}, ${ago(v.now() - b.since)}`,
  };
  return v;
};
