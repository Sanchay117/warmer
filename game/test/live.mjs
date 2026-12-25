// Looks at the public site the way a stranger's browser does, and asks whether it could save a valley, without saving one.
//   node test/live.mjs https://the-address/
import { nets } from '../server/nets.js';

const url = new URL(process.argv[2]), bad = [], say = (ok, what) => { console.log(`${ok ? 'good' : 'BAD '}  ${what}`); if (!ok) bad.push(what); };
const get = async (p, opt) => { const t = performance.now(), r = await fetch(new URL(p, url), { redirect: 'manual', signal: AbortSignal.timeout(20000), ...opt }), text = await r.arrayBuffer(); return { status: r.status, ms: Math.round(performance.now() - t), size: text.byteLength, sent: r.headers.get('content-encoding') ?? 'as it is', type: r.headers.get('content-type'), keep: r.headers.get('cache-control'), text: () => Buffer.from(text).toString(), json: () => { try { return JSON.parse(Buffer.from(text)); } catch { return {}; } }, headers: r.headers }; };
const line = r => `${r.status}, ${(r.size / 1000).toFixed(0)} KB, ${r.sent}, ${r.ms} ms, ${r.type}, ${r.keep}`;

const page = await get('/'); say(page.status === 200 && /<title>Warmer/.test(page.text()), `the page: ${line(page)}`); if (page.headers.get('x-robots-tag')) say(false, `search engines are told to stay away: ${page.headers.get('x-robots-tag')}`);
const code = page.text().match(/assets\/[\w.-]+\.js/)?.[0], js = await get('/' + code); say(js.status === 200, `the code: ${line(js)}`);
for (const m of ['head', 'headlow', 'trunk', 'mitt', 'snowman', 'horse']) { const r = await get(`/m/${m}.bin`); say(r.status === 200 && r.size > 20000, `the model ${m}: ${line(r)}`); }

const shown = page.text().match(/og:image" content="([^"]+)/)?.[1]; say(shown === new URL('/card.jpg', url).href, `a shared link shows ${shown ?? 'no picture'}`); for (const p of ['/card.jpg', '/valley.jpg']) { const r = await get(p); say(r.status === 200 && r.type === 'image/jpeg', `the picture ${p}: ${line(r)}`); } // the second one is for the explorer

const asked = []; for (let k = 0; k < 5; k++) asked.push(await get('/api/valley')); const a = asked[0].json(), net = nets[a.net];
say(asked.every(r => r.status === 200) && net?.sky === a.sky, `Sui: ${a.net}, ${a.total} valleys, ${a.sky === net?.sky ? 'the real sky' : 'NOT the sky in nets.js'}, answers in ${asked.map(r => r.ms).join(', ')} ms`); if (a.newest) console.log(`      the one in his hands is number ${a.newest.number}, ${a.newest.lanterns.length} lanterns${a.newest.ours ? ', ours' : ''}`);
const way = await get(`/api/valley?from=${a.total}`); say(way.status === 200 && way.json().valleys?.every(Boolean), `the way down: ${way.json().valleys?.length} valleys, ${way.ms} ms`);
const empty = await get('/api/valley', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); say(empty.status === 400, `saving: ${empty.status === 400 ? 'the key is there' : empty.status === 501 ? 'NO KEY, so nothing can be saved' : `answered ${empty.status} ${empty.json().error}`} (sent an empty one, which it has to refuse)`);
const odd = await get('/api/valley', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' }); say(odd.status === 415, `another website can't send valleys: ${odd.status}`);
for (const p of ['/server/valley.js', '/server/nets.js', '/package.json', '/.env', '/.env.local', '/.git/config', '/src/hands/main.js']) { const r = await get(p); say(r.status === 404, `nothing to see at ${p}: ${r.status}`); }
console.log(bad.length ? `\n${bad.length} to look at.` : '\nAll good, and no valley was left there.'); process.exit(bad.length ? 1 : 0);
