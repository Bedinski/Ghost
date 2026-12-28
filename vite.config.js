import { defineConfig } from 'vite'; import { writeFileSync, mkdirSync } from 'node:fs';
// development only: the page can hand over a picture of the game, kept in art/work/shots
const shots = { name: 'shots', apply: 'serve', configureServer(s) { s.middlewares.use('/__shot', (q, r) => { const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => { const n = (q.url || '').replace(/[^a-z0-9_]/gi, '') || 'shot'; mkdirSync('art/work/shots', { recursive: true }); writeFileSync(`art/work/shots/${n}.png`, Buffer.concat(b)); r.end('ok'); }); }); } };
export default defineConfig({ base: './', plugins: [shots], build: { target: 'es2022', chunkSizeWarningLimit: 3000, assetsInlineLimit: 0 }, server: { port: 5190, watch: { ignored: ['**/art/**'] } } });
