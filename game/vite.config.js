import fs from 'node:fs';
import path from 'node:path';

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
export default { plugins: [saveShot], server: { host: '127.0.0.1', watch: { ignored: ['**/.shots/**'] } }, build: { target: 'es2022' } };
