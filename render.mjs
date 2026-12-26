// Renders a slice of the animation to PNG frames with headless Chromium.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHARD = Number(process.env.SHARD ?? 0);
const SHARDS = Number(process.env.SHARDS ?? 20);
const FPS = Number(process.env.FPS ?? 30);
const SECONDS = Number(process.env.SECONDS ?? 30);
const W = 1280, H = 720;
const total = FPS * SECONDS;
const per = Math.ceil(total / SHARDS);
const start = SHARD * per, end = Math.min(total, start + per);

const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.end(fs.readFileSync('index.html'));
}).listen(8080);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto('http://localhost:8080/?render=1');
await page.waitForFunction(() => window.RENDER_READY === true, null, { timeout: 120000 });

fs.mkdirSync('frames', { recursive: true });
console.log(`Machine ${SHARD + 1}/${SHARDS}: frames ${start}..${end - 1}`);
for (let f = start; f < end; f++) {
  await page.evaluate(t => window.renderFrame(t), f / FPS);
  await page.locator('canvas').screenshot({ path: path.join('frames', `f_${String(f - start).padStart(5, '0')}.png`) });
}
await browser.close();
server.close();
