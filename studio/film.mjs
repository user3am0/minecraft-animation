// Renders one shard of the film. MODE=full: every frame at 1080x1920. MODE=preview: every 6th frame at 540x960.
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const SHARD = +(process.env.SHARD ?? 0), SHARDS = +(process.env.SHARDS ?? 20), MODE = process.env.MODE || 'full';
const FPS = 30, DURATION = 48, STEP = MODE === 'preview' ? 6 : 1;
const W = MODE === 'full' || MODE === 'frames' ? 720 : 540, H = MODE === 'full' || MODE === 'frames' ? 1280 : 960;
const CUTS = [0, 1.5, 3.5, 5.5, 8, 10, 12, 15, 17, 18.5, 20, 21, 24, 26.5, 28.5, 31, 34, 37, 40, 44, 48];
const all = [];
if (MODE === 'frames') { (process.env.FRAMES || '').split(',').filter(Boolean).forEach(t => all.push(Math.round(+t * FPS))); }
else if (MODE === 'keys') { for (let i = 0; i < CUTS.length - 1; i++) { const a = CUTS[i], b = CUTS[i + 1]; [a + 0.15, (a + b) / 2, b - 0.15].forEach(t => all.push(Math.round(t * FPS))); } }
else for (let f = 0; f < FPS * DURATION; f += STEP) all.push(f);
const per = Math.ceil(all.length / SHARDS); const mine = all.slice(SHARD * per, SHARD * per + per);
const types = { '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.html': 'text/html' };
const srv = http.createServer((q, res) => { if (q.url.startsWith('/favicon')) { res.statusCode = 204; return res.end(); } const f = '.' + decodeURIComponent(q.url.split('?')[0]); if (!fs.existsSync(f)) { res.statusCode = 404; console.log('404', f); return res.end(); } res.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)); }).listen(8092);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
let errors = 0;
p.on('console', m => { if (m.type() === 'error') { errors++; console.log('console:', m.text()); } }); p.on('pageerror', e => { errors++; console.log('PAGEERROR', e.message, e.stack); process.exit(2); });
await p.goto(`http://localhost:8092/film.html?w=${W}&h=${H}`); await p.waitForFunction(() => window.READY, null, { timeout: 300000 });
fs.mkdirSync('frames', { recursive: true });
console.log(`shard ${SHARD + 1}/${SHARDS}: ${mine.length} frames (${MODE})`);
for (let i = 0; i < mine.length; i++) {
  const t0 = Date.now(); await p.evaluate(t => window.renderFrame(t), mine[i] / FPS);
  await p.screenshot({ timeout: 300000, path: path.join('frames', `f_${String(mine[i]).padStart(5, '0')}.png`) });
  if (i < 3 || i % 10 === 0) console.log(`frame ${mine[i]} in ${Date.now() - t0} ms`);
}
await b.close(); srv.close();
if (errors) { console.log('errors:', errors); process.exit(1); }
