import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';

// Dev only: lets the page save a picture of itself into game/.shots, which git ignores
const saveShot = {
  name: 'save-shot',
  configureServer(server) {
    server.middlewares.use('/__save', (req, res) => {
      const name = new URL(req.url, 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+\.(png|jpg)$/.test(name)) { res.statusCode = 400; return res.end('bad name'); }
      const chunks = [];
      req.on('data', c => chunks.push(c)).on('end', () => {
        const dir = path.resolve(import.meta.dirname, '.shots');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name), Buffer.concat(chunks));
        res.end('saved');
      });
    });
  },
};

// On Vercel api/valley.js runs by itself. Here the dev server and the preview run the same file.
const serve = load => async (req, res, next) => {
  try {
    const chunks = []; for await (const c of req) chunks.push(c);
    const handler = (await load())[req.method]; if (!handler) { res.statusCode = 405; return res.end(); }
    const r = await handler(new Request(`http://${req.headers.host}${req.originalUrl}`, { method: req.method, headers: Object.entries(req.headers).filter(([k]) => !k.startsWith(':')), body: chunks.length ? Buffer.concat(chunks) : undefined }));
    res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { next(e); } // for example, the dev server restarted halfway because .env.local changed
};
const api = {
  name: 'api',
  configureServer(server) { server.middlewares.use('/api/valley', serve(() => server.ssrLoadModule('/api/valley.js'))); },
  configurePreviewServer(server) { server.middlewares.use('/api/valley', serve(() => import('./api/valley.js'))); },
};

// What a shared link shows. Whoever makes that little card wants the picture's whole address, and Vercel says at build time where the site will be. No og:url: some apps would open that one, and lose whose light it was that somebody sent.
const home = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'warmer-brown-iota.vercel.app'}`, meta = (property, content) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' });
const card = {
  name: 'card', apply: 'build',
  transformIndexHtml: () => [meta('og:image', `${home}/card.jpg`), meta('og:image:width', '1200'), meta('og:image:height', '630'), meta('og:image:alt', 'A small yeti stands in a frozen valley at night, before a snowflake as tall as a house.'), { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' }, injectTo: 'head' }],
};

export default ({ mode }) => {
  // Which valley, and the key that may write to it, from .env.local. Only the server piece sees these. Forget the last ones first: this runs again whenever that file changes.
  const ours = globalThis.warmerEnv ??= []; for (const k of ours.splice(0)) delete process.env[k];
  for (const [k, v] of Object.entries(loadEnv(mode, import.meta.dirname, 'WARMER_'))) if (!(k in process.env)) { process.env[k] = v; ours.push(k); }
  return { plugins: [saveShot, api, card], server: { host: '127.0.0.1', watch: { ignored: ['**/.shots/**'] } }, build: { target: 'es2022' } };
};
