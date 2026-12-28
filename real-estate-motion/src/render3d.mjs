// node src/render3d.mjs <outDir> <samples> <scale> all [worker] [workers]  |  ... 1.2,3.4 (times)
import { createRequire } from 'module'; import fs from 'fs'; import { build } from 'esbuild';
const { chromium } = createRequire('/')('playwright');
const [out, n, s, what, w = 0, ws = 1] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync('build', { recursive: true });
const js = (await build({ entryPoints: ['src/scene.js'], bundle: true, write: false, format: 'iife' })).outputFiles[0].text;
const html = `build/scene${w}.html`; fs.writeFileSync(html, `<body style="margin:0"><script>${js.replaceAll('</script', '<\\/script')}</script>`);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await br.newPage(); pg.on('console', m => ['error'].includes(m.type()) && console.log(m.text())); pg.on('pageerror', e => console.log(e.message));
await pg.goto(`file://${process.cwd()}/${html}?n=${n}&s=${s}`); await pg.waitForFunction('window.ready');
const FPS = 30, END = 24.6 * FPS;
const list = what === 'all' ? Array.from({ length: END }, (_, i) => i).filter(i => i % ws == w) : what.split(',').map(t => Math.round(t * FPS));
for (const f of list) { const p = `${out}/${String(f).padStart(4, '0')}.jpg`; if (what === 'all' && fs.existsSync(p)) continue; const t0 = Date.now();
  const d = await pg.evaluate(([t, f]) => renderAt(t, f), [f / FPS, f]); fs.writeFileSync(p, Buffer.from(d, 'base64')); console.log(f, Date.now() - t0); }
if (w == 0) fs.writeFileSync('build/anchors.json', JSON.stringify(await pg.evaluate(() => Array.from({ length: 738 }, (_, i) => anchors(i / 30)))));
await br.close();
