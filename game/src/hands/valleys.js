// The valleys of everyone who has finished the game: the one in his hands, the ones below it, and yours.
// The page never talks to Sui. It asks the small server piece at /api/valley, and if there is no answer the game plays on without one.

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR, ALL = 10;
export const lanterns = n => `${n === ALL ? 'all ' : ''}${WORDS[n] ?? n} lantern${n === 1 ? '' : 's'}`;
export const ago = ms => {
  const say = (n, word) => `${n === 1 ? (word === 'hour' ? 'an' : 'a') : n} ${word}${n === 1 ? '' : 's'} ago`;
  return ms < 0.5 * MIN ? 'a moment ago' : ms < 59.5 * MIN ? say(Math.max(1, Math.round(ms / MIN)), 'minute') : ms < 23.5 * HOUR ? say(Math.round(ms / HOUR), 'hour') : say(Math.round(ms / DAY), 'day');
};

const box = { get: () => { try { return JSON.parse(localStorage.getItem('warmer')) ?? {}; } catch { return {}; } }, set: v => { try { localStorage.setItem('warmer', JSON.stringify(v)); } catch { /* a private window keeps nothing, and that is all right */ } } };
const FINAL = [400, 413, 415, 422, 501]; // asking again would not change these. 501: this copy of the game is not on Sui

// light: the number in the link somebody sent, if the player came by one
export const makeValleys = ({ url = '/api/valley', light = 0, ask = (...a) => fetch(...a), store = box, pause = s => new Promise(r => setTimeout(r, s * 1000)), clock = Date.now } = {}) => {
  const call = async (q, opt) => { const r = await ask(url + q, { signal: AbortSignal.timeout(12000), ...opt }), body = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(body.error ?? `${r.status}`), { status: r.status, final: FINAL.includes(r.status) }); v.net = body.net; v.total = body.total; v.ahead = body.now - clock(); return body; };
  // waiting: what this browser still has to send. A valley, its summer, or first one and then the other.
  const wait = (waiting, more = {}) => { const { waiting: _, ...rest } = store.get(); store.set({ ...rest, ...more, ...(waiting && { waiting }) }); };
  const post = async body => { for (const s of [1, 2, 4, 8, 15, 0]) try { return await call('', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { if (e.final) wait(null); if (e.final || !s) throw e; await pause(s); } };
  const send = async ({ ticket, summer, ...play }) => {
    let a = null; if (play.lanterns) { a = await post({ ticket, ...play }); store.set({ sky: a.sky, number: a.me.number, ...(summer && { waiting: { ticket, summer } }) }); }
    if (summer) { const b = await post({ ticket, summer }); wait(null); a = { ...a, ...b }; } return a;
  };
  const v = {
    net: null, total: 0, ahead: 0, below: null, before: null, me: null, was: 0, state: '', heard: null, light: 0, // ahead: Sui's clock against this one. before: your valley from another visit. light: whoever sent you here, once Sui knows them. state: '', busy, kept, later, refused, off
    now: () => clock() + v.ahead,
    // Who came before you, and how your own is doing. What could not be sent last time goes now.
    async start() {
      const { sky, number, waiting } = store.get(); v.was = number ?? 0;
      for (const s of [1, 3, 8, 0]) try { const a = await call(number ? `?me=${number}` : ''); if (light > 0 && light <= a.total) v.light = light; if (!v.state) v.below = a.newest; if (number && a.sky === sky) v.before = a.me; else if (number) { store.set({ waiting }); v.was = 0; } break; } catch (e) { if (e.final) { if (!v.state && e.status === 501) v.state = 'off'; break; } if (!s || v.state) break; await pause(s); }
      if (waiting) await send(waiting).then(a => { v.was = a.me.number; if (waiting.lanterns) v.before = { ...a.me, holder: null }; }, () => { }); v.heard?.();
    },
    // Your hands close. x, z: where you stood, in metres from the middle. path: the way you walked, packed (path.js).
    keep(lit, x, z, path = '') {
      if (v.state) return; v.state = 'busy'; const play = v.play = { ticket: btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))), lanterns: [...lit], x: Math.round(x), z: Math.round(z), path }; wait(play);
      return v.sent = send(play).then(a => { v.me = a.me; v.below = a.below; v.state = 'kept'; }, e => { v.state = e.status === 501 ? 'off' : e.final ? 'refused' : 'later'; }).then(() => v.heard?.());
    },
    // All ten burn, and it is summer. late: the ones lit after your hands had closed, in order.
    async thaw(late) {
      if (!v.play || !late.length) return; await v.sent; const { ticket } = v.play;
      if (v.state === 'later') return wait({ ...v.play, summer: late }); if (v.state !== 'kept') return;
      wait({ ticket, summer: late }); await post({ ticket, summer: late }).then(a => { wait(null); v.me = a.me; }, () => { }); v.heard?.();
    },
    // The way down, from the one in your hands to the very first. When there are a great many, he falls past most of them: after the first sixteen or so come the last twelve.
    list: [], get bottom() { return !v.list.length || v.list.at(-1).number <= 1; },
    async more() { if (v.asking) return; if (!v.list.length && v.below) v.list.push(v.below); if (v.bottom) return; v.asking = true; const at = v.list.at(-1).number - 1; try { v.list.push(...(await call(`?from=${v.list.length > 12 && at > 12 ? 12 : at}`)).valleys.filter(Boolean)); } catch { /* then it ends sooner */ } v.asking = false; },

    // ---------- words ----------
    // Before the hands open, for somebody who was sent here, or has been here before
    get welcome() { const b = v.before; return v.light ? 'Somebody left a light on for you.' : !b ? '' : b.holder ? `Somebody is holding your valley now. They lit ${lanterns(b.holder.lanterns.length)} of their own, ${ago(v.now() - b.holder.since)}.` : 'Your valley is still here. The next one to play will hold it.'; },
    // After the last picture. It says only what Sui has said.
    get ending() {
      const { me, below: b, state } = v; if (state === 'busy') return 'Your valley is being kept.'; if (state === 'later') return 'Your valley could not be kept just now. This browser will send it the next time you open the game.'; if (state === 'refused') return 'Your valley could not be kept.'; if (state !== 'kept') return '';
      const when = b && ago(v.now() - b.since), deep = b && v.light ? b.number - v.light : 0;
      const what = !b ? '' : b.ours ? ` In your hands is number ${b.number}. We lit that one ourselves, so that nobody starts with empty hands.` : b.number === v.light ? ` In your hands is number ${b.number}, the light somebody left on for you.` : b.number === v.was ? ` In your hands is number ${b.number}, your own, from ${when}.` : ` In your hands is number ${b.number}. Somebody lit ${lanterns(b.lanterns.length)} there, ${when}${b.summer ? ', and then summer came' : ''}.`; // he has just seen it in the snow, because there the sky opens
      return `Your valley is number ${me.number}${me.summer ? ', and it is summer there now' : ''}.${what}${deep > 0 ? ` The light somebody left on for you is number ${v.light}, ${WORDS[deep] ?? deep} ${deep === 1 ? 'valley' : 'valleys'} further down.` : ''} Whoever plays next will hold yours.`;
    },
    get where() { return v.state !== 'kept' ? '' : `Every valley is kept on ${{ mainnet: 'Sui', testnet: 'Sui, on its test network' }[v.net] ?? 'a private Sui network on this computer, for testing'}, and belongs to the one that came after it.`; },
    about: b => `${lanterns(b.lanterns.length).replace(/^./, c => c.toUpperCase())}, ${ago(v.now() - b.since)}${b.number === v.light ? '. The light somebody left on for you.' : b.number === v.was ? '. Your own.' : ''}`,
    // What to send to somebody: the number of your valley, if it has one
    link: from => { const u = new URL(from); u.search = v.state === 'kept' ? `?light=${v.me.number}` : ''; u.hash = ''; return u.href; },
  };
  return v;
};
