// node src/compose.mjs <framesDir> <outDir> all [w] [ws] | times
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire('/')('playwright');
const [dir, out, what, w = 0, ws = 1] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const an = JSON.parse(fs.readFileSync('build/anchors.json')); const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1080, height: 1920 } });
pg.on('pageerror', e => console.log(e.message)); await pg.goto(`file://${process.cwd()}/src/overlay.html`);
await pg.evaluate(() => Promise.all([document.fonts.load('800 50px Cairo', 'بيت'), document.fonts.load('800 50px Cairo', 'a'), document.fonts.ready, logo.decode()]));
const list = what === 'all' ? Array.from({ length: 864 }, (_, i) => i).filter(i => i % ws == w) : what.split(',').map(t => Math.round(t * 30));
for (const f of list) { const p = path.resolve(dir, String(f).padStart(4, '0') + '.jpg');
  await pg.evaluate(([t, s, a]) => draw(t, s, a), [f / 30, fs.existsSync(p) ? 'file://' + p : null, an[f]?.rooms]);
  await pg.screenshot({ path: `${out}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 96 }); }
await br.close();
