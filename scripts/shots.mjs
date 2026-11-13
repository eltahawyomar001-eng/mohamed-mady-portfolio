// Headless screenshots at scroll positions, plus console errors.
//   node scripts/shots.mjs [baseUrl] [outDir] [width] [height]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || '/tmp/shots';
const w = +(process.argv[4] || 1440), h = +(process.argv[5] || 900);
const points = (process.env.POINTS || '0,0.02,0.06,0.12,0.2,0.3,0.36,0.45').split(',').map(Number);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 600, hasTouch: w < 600 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForTimeout(4200);
for (const sel of (process.env.SELECTORS || '').split(',').filter(Boolean)) {
  await page.evaluate((s) => {
    const [q, f] = s.split('@'); const el = document.querySelector(q); if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY;
    window.scrollTo(0, top + (f ? (el.offsetHeight - innerHeight) * +f : 0));
  }, sel);
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `${out}/sel-${sel.replace(/[^a-z]/gi, '')}.png` });
}
for (const p of points) {
  await page.evaluate((p) => {
    const st = document.querySelector('.stage');
    const max = st ? st.offsetHeight - innerHeight : document.body.scrollHeight;
    window.scrollTo(0, Math.round(max * p * 1.0 / 1.0));
  }, p / 1);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${out}/stage-${String(p).replace('.', '_')}.png` });
}
console.log(errors.slice(0, 20).join('\n') || 'no console errors');
await browser.close();
