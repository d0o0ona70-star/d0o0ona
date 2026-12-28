import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const W = 1080, H = 1920;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t, a, d) => clamp((t - a) / d);
const outC = u => 1 - Math.pow(1 - u, 3), outE = u => u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
const io = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
const back = u => 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const scale = +(new URLSearchParams(location.search).get('s') || 1);
const N = +(new URLSearchParams(location.search).get('n') || 12);
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W * scale, H * scale);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const BG = new THREE.Color('#1C1A18');
scene.background = BG.clone().multiplyScalar(.75);
scene.fog = new THREE.Fog(scene.background, 70, 150);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, ...o });
const shiny = (c, o) => std(c, { envMap: env, envMapIntensity: .6, ...o });
const M = {
  board: std('#262320', { roughness: .95 }),
  grid: new THREE.MeshBasicMaterial({ color: new THREE.Color('#B8784A').multiplyScalar(.22) }),
  line: new THREE.MeshBasicMaterial({ color: new THREE.Color('#D9A37A').multiplyScalar(1.5) }),
  plaster: std('#EBDCC8'), slab: std('#F3E7D7'), stone: std('#8E7C6A'),
  inner: std('#E4CDB0', { emissive: '#FFB066', emissiveIntensity: 0 }),
  wood: std('#8A5A38', { roughness: .6, emissive: '#FF9A4A', emissiveIntensity: 0 }),
  copper: shiny('#C07E4E', { metalness: .85, roughness: .34, envMapIntensity: 1.1 }),
  steel: shiny('#26221F', { metalness: .4, roughness: .5, envMapIntensity: .4 }),
  glass: shiny('#5d5248', { transparent: true, opacity: .3, roughness: .06, metalness: .3, depthWrite: false }),
  water: shiny('#12494D', { roughness: .2, metalness: .15, envMapIntensity: .5, emissive: '#1FB5B0', emissiveIntensity: .05 }),
  deck: std('#A8744C', { roughness: .7 }), linen: std('#FFF4E6'), throwC: std('#B8784A'),
  leaf: std('#77784F'), leaf2: std('#94905F'), trunk: std('#4A3527'), lawn: std('#5F6142'),
};
{ const n = 128, d = new Uint8Array(n * n * 4), T = 6.28318 / n; // tileable ripples
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 0, b = 0; for (const [i, j, p, w] of [[2, 1, 0, .3], [-1, 3, 1, .28], [4, 3, 2, .2], [-5, 2, 4, .18], [7, -4, 3, .12], [3, 8, 5, .1]]) { const c = Math.cos((i * x + j * y) * T + p) * w; a += c * i / 4; b += c * j / 4; }
    const l = Math.hypot(a, b, 1), k = (y * n + x) * 4; d[k] = 127 + a / l * 127; d[k + 1] = 127 + b / l * 127; d[k + 2] = 127 + 127 / l; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.4, 1.25); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; M.water.normalMap = t; M.water.normalScale.set(.2, .2); }
const rooms = [0, 1, 2, 3, 4].map(() => std('#C39A74', { roughness: .7, emissive: '#FF9A4A', emissiveIntensity: 0 }));

class Part {
  constructor() { this.m = new Map(); }
  add(g, mat) { if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(g.index ? g.toNonIndexed() : g); return this; }
  box(x0, x1, y0, y1, z0, z1, mat) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return this.add(g, mat);
  }
  // wall along x (ax='x', c = z) or z (ax='z', c = x); openings {a,b,s,t,m}
  wall(ax, p0, p1, c, y, h, ops = [], th = .28, mat = M.plaster) {
    const B = (a, b, lo, hi, d, m) => ax === 'x' ? this.box(a, b, y + lo, y + hi, c - d / 2, c + d / 2, m) : this.box(c - d / 2, c + d / 2, y + lo, y + hi, a, b, m);
    let cur = p0;
    for (const o of [...ops].sort((a, b) => a.a - b.a)) {
      if (o.a > cur) B(cur, o.a, 0, h, th, mat);
      if (o.s > 0) B(o.a, o.b, 0, o.s, th, mat);
      if (o.t < h) B(o.a, o.b, o.t, h, th, mat);
      if (o.m !== 0) {
        B(o.a, o.b, o.s, o.t, .04, M.glass);
        const f = .07, n = o.m || 1;
        B(o.a, o.b, o.s, o.s + f, .14, M.steel); B(o.a, o.b, o.t - f, o.t, .14, M.steel);
        for (let i = 0; i <= n; i++) { const q = o.a + (o.b - o.a - f) * i / n; B(q, q + f, o.s, o.t, .14, M.steel); }
      }
      cur = o.b;
    }
    if (cur < p1) B(cur, p1, 0, h, th, mat);
    return this;
  }
  build(parent = scene) {
    const g = new THREE.Group();
    for (const [mat, gs] of this.m) {
      const me = new THREE.Mesh(mergeGeometries(gs), mat);
      me.castShadow = mat !== M.glass && mat !== M.grid && mat !== M.line; me.receiveShadow = true; if (mat === M.glass) me.renderOrder = 2;
      g.add(me);
    }
    parent.add(g); return g;
  }
}
const P = () => new Part();

/* ---------- board + drafting grid ---------- */
{ const b = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M.board); b.rotation.x = -Math.PI / 2; b.receiveShadow = true; scene.add(b);
  const g = P(); for (let i = -30; i <= 30; i++) { const w = i % 5 ? .012 : .03; g.box(i * 2 - w, i * 2 + w, 0, .006, -60, 60, M.grid); g.box(-60, 60, 0, .006, i * 2 - w, i * 2 + w, M.grid); } g.build(); }

/* ---------- blueprint strokes ---------- */
const strokes = [];
function stroke(pts, t0, dur, w = .09) {
  const seg = []; let L = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push({ a, b, l, s: L }); L += l; }
  for (const s of seg) {
    const g = new THREE.BoxGeometry(1, .02, w); g.translate(.5, 0, 0);
    s.m = new THREE.Mesh(g, M.line); s.m.position.set(s.a[0], .02, s.a[1]); s.m.rotation.y = -Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]); scene.add(s.m);
  }
  strokes.push({ seg, L, t0, dur });
}
const R = (x0, x1, z0, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0], [x0, z1]];
stroke(R(-7, 7, -6, 6), .15, 2.3, .16);
stroke([[-7, 0], [1.6, 0]], 1.7, .6); stroke([[1.6, 6], [1.6, -6]], 1.8, .7); stroke([[1.6, -1.5], [7, -1.5]], 2.0, .5); stroke([[-3, 0], [-3, -6]], 2.1, .5);
stroke(R(-7, 2, 10.4, 15), 2.2, 1.1); stroke(R(-10.5, 10.5, -9, 18), 2.3, 1.6, .07);
{ const arc = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; arc.push([3.4 + 1.8 * Math.cos(a), 6 + 1.8 * Math.sin(a)]); } stroke([[3.4, 6], ...arc.reverse()], 2.5, .6, .06); }
stroke([[-7, 7.6], [7, 7.6]], 2.7, .7, .04); stroke([[-7, 7.3], [-7, 7.9]], 2.7, .2, .04); stroke([[7, 7.3], [7, 7.9]], 3.2, .2, .04);
stroke([[8.4, 6], [8.4, -6]], 2.8, .7, .04); stroke([[8.1, 6], [8.7, 6]], 2.8, .2, .04); stroke([[8.1, -6], [8.7, -6]], 3.3, .2, .04);
for (const [x, z, r, d] of [[-8.9, 8, 1.1, 2.9], [8.6, 10.5, 1.3, 3.0], [8.8, 15.4, 1, 3.1], [-8.9, 16.4, 1, 3.2], [-9, -5, 1.2, 3.15]]) {
  const c = []; for (let i = 0; i <= 28; i++) c.push([x + r * Math.cos(i / 28 * 6.2832), z + r * Math.sin(i / 28 * 6.2832)]); stroke(c, d, .6, .05); }
const pen = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#F6D9BD').multiplyScalar(5) })); scene.add(pen);
const penL = new THREE.PointLight('#FFB37A', 0, 9, 2); scene.add(penL);

/* ---------- villa ---------- */
const anim = []; // {g, kind, t0, dur, h}
const put = (part, kind, t0, dur, h = 14, parent) => { const g = part.build(parent); anim.push({ g, kind, t0, dur, h }); return g; };
const Hf = 3.3, Y1 = 3.6, Y2 = 7.2; const b0 = 4.8, beat = .6;

// ground floor
put(P().box(-7.3, 7.3, 0, .12, -6.3, 6.3, M.slab).box(-6.9, 6.9, .12, .14, -5.9, 5.9, M.inner), 'rise', b0 - .1, .4, .3);
put(P().wall('x', -7, 7, 6, .12, Hf + .1, [{ a: -6.4, b: 1.4, s: 0, t: 2.9, m: 5 }, { a: 3.2, b: 5.2, s: 0, t: 2.9, m: 0 }]), 'rise', b0, .9, 3.8);
put(P().wall('z', -6, 6, -7, .12, Hf + .1, [{ a: 1, b: 5.2, s: 0, t: 2.9, m: 3 }, { a: -4.5, b: -2, s: 1, t: 2.6 }]), 'rise', b0 + .15, .9, 3.8);
put(P().wall('z', -6, 6, 7, .12, Hf + .1, [{ a: -.5, b: 4.6, s: .5, t: 2.7, m: 3 }, { a: -4.8, b: -2.6, s: 1, t: 2.6 }]), 'rise', b0 + .3, .9, 3.8);
put(P().wall('x', -7, 7, -6, .12, Hf + .1), 'rise', b0 + .4, .9, 3.8);
put(P().wall('x', -6.8, 1.6, 0, .12, Hf, [{ a: -1, b: .4, s: 0, t: 2.5, m: 0 }], .16, M.inner).wall('z', -5.8, 5.8, 1.6, .12, Hf, [{ a: 1.4, b: 3.2, s: 0, t: 2.5, m: 0 }], .16, M.inner).wall('x', 1.6, 6.9, -1.5, .12, Hf, [], .16, M.inner)
  .box(-5.6, -2.2, .14, .55, 1.0, 2.1, M.linen).box(-5.6, -2.2, .55, 1, .7, 1.05, M.linen).box(-5.9, -5.3, .14, .8, 1.2, 3.6, M.linen).box(-4.4, -3, .14, .5, 2.7, 3.6, M.wood)
  .box(-1.2, 1, .8, .9, 2, 3.4, M.wood).box(-.2, 0, .14, .8, 2.6, 2.8, M.steel), 'rise', b0 + .5, .9, 3.8);
// door + entry steps + portal
put(P().box(3.25, 5.15, .12, 3.0, 5.95, 6.05, M.copper).box(4.85, 4.93, .9, 2.1, 6.05, 6.14, M.steel).box(2.8, 5.6, 0, .12, 6.3, 8.6, M.slab).box(3.1, 5.3, .0, .06, 8.6, 9.4, M.stone), 'rise', b0 + .8, .6, 3.2);
put(P().box(6.2, 6.5, .02, Y1, 6.4, 6.7, M.copper).box(-6.6, -6.3, .02, Y1, 6.4, 6.7, M.copper), 'rise', b0 + .9, .6, 3.8);

// upper floor
const cY = b0 + 2 * beat;
put(P().box(-7.4, 7.4, Hf + .2, Y1 - .02, -6.4, 7.4, M.slab).box(-7.43, 7.43, Hf + .06 + .06, Hf + .19, -6.43, 7.43, M.copper), 'drop', cY - .5, .5, 16);
{ const fl = P(); const c = .1;
  fl.box(-7, -2.33 - c, Y1 - .02, Y1 + .03, -5, .2, rooms[0]).box(-2.33 + c, 2.33 - c, Y1 - .02, Y1 + .03, -5, .2, rooms[1]).box(2.33 + c, 7, Y1 - .02, Y1 + .03, -5, .2, rooms[2])
    .box(-7, -c, Y1 - .02, Y1 + .03, 1.8, 7, rooms[3]).box(c, 7, Y1 - .02, Y1 + .03, 1.8, 7, rooms[4]).box(-7, 7, Y1 - .02, Y1 + .02, .2, 1.8, M.inner);
  const d = (a) => ({ a, b: a + 1, s: 0, t: 2.5, m: 0 });
  fl.wall('x', -7, 7, .2, Y1, Hf, [d(-3.8), d(-.5), d(2.9)], .16, M.inner).wall('x', -7, 7, 1.8, Y1, Hf, [d(-1.6), d(.6)], .16, M.inner)
    .wall('z', -5, .2, -2.33, Y1, Hf, [], .16, M.inner).wall('z', -5, .2, 2.33, Y1, Hf, [], .16, M.inner).wall('z', 1.8, 7, 0, Y1, Hf, [], .16, M.inner);
  const bed = (x, z, dir, w = 1.9) => { const y = Y1 + .03, s = dir; const zb = z, L = 2.2;
    const zz = (a, b) => s > 0 ? [zb + a, zb + b] : [zb - b, zb - a];
    fl.box(x - w / 2 - .1, x + w / 2 + .1, y, y + 1.15, ...zz(0, .14), M.wood).box(x - w / 2, x + w / 2, y, y + .28, ...zz(.14, L), M.wood)
      .box(x - w / 2 + .03, x + w / 2 - .03, y + .28, y + .52, ...zz(.14, L - .04), M.linen).box(x - w / 2, x + w / 2, y + .3, y + .57, ...zz(1.25, L - .15), M.throwC)
      .box(x - w / 2 + .15, x - .08, y + .52, y + .68, ...zz(.22, .62), M.linen).box(x + .08, x + w / 2 - .15, y + .52, y + .68, ...zz(.22, .62), M.linen)
      .box(x - w / 2 - .65, x - w / 2 - .18, y, y + .45, ...zz(.05, .5), M.wood).box(x + w / 2 + .18, x + w / 2 + .65, y, y + .45, ...zz(.05, .5), M.wood)
      .box(x - w / 2 - .5, x + w / 2 + .5, y, y + .03, ...zz(1.1, 3), M.linen); };
  bed(-4.7, -4.8, 1); bed(0, -4.8, 1); bed(4.7, -4.8, 1); bed(-3.9, 1.95, 1, 2.1); bed(3.9, 1.95, 1, 2.1);
  fl.box(-6.8, -6.2, Y1, Y1 + 2.4, 2.2, 4.4, M.wood).box(6.2, 6.8, Y1, Y1 + 2.4, 2.2, 4.4, M.wood).box(-6.8, -6.3, Y1, Y1 + 2.2, -2.4, 0, M.wood).box(6.3, 6.8, Y1, Y1 + 2.2, -2.4, 0, M.wood).box(1.6, 2.2, Y1, Y1 + 2.2, -2.4, -.2, M.wood);
  put(fl, 'drop', cY, .6, 16); }
put(P().wall('x', -7, 7, 7, Y1, Hf, [{ a: -6.4, b: -.6, s: .35, t: 2.9, m: 4 }, { a: .6, b: 6.4, s: .35, t: 2.9, m: 4 }]), 'drop', cY + beat - .5, .5, 14);
put(P().wall('z', -5, 7, -7, Y1, Hf, [{ a: 4.6, b: 6.6, s: .35, t: 2.9 }, { a: -4, b: -1.8, s: 1, t: 2.6 }]), 'drop', cY + beat - .35, .5, 14);
put(P().wall('z', -5, 7, 7, Y1, Hf, [{ a: 4.6, b: 6.6, s: .35, t: 2.9 }, { a: -4, b: -1.8, s: 1, t: 2.6 }]), 'drop', cY + beat - .2, .5, 14);
put(P().wall('x', -7, 7, -5, Y1, Hf, [{ a: -5.6, b: -3.8, s: 1.1, t: 2.6 }, { a: -.9, b: .9, s: 1.1, t: 2.6 }, { a: 3.8, b: 5.6, s: 1.1, t: 2.6 }]), 'drop', cY + beat - .05, .5, 14);

// roof + penthouse (lifts for the bedroom shot)
const roof = new THREE.Group(); scene.add(roof);
const rT = cY + 2 * beat;
put(P().box(-7.4, 7.4, Y2 - .3, Y2, -5.4, 7.8, M.slab).box(-7.43, 7.43, Y2 - .2, Y2 - .14, -5.43, 7.83, M.copper)
  .box(-7.2, 7.2, Y2, Y2 + .5, 7.35, 7.5, M.glass).box(-7.2, 7.2, Y2 + .5, Y2 + .56, 7.32, 7.52, M.copper).box(7.05, 7.2, Y2, Y2 + .5, 3, 7.4, M.glass).box(7.03, 7.22, Y2 + .5, Y2 + .56, 3, 7.4, M.copper), 'drop', rT - .5, .5, 14, roof);
put(P().wall('x', -7, 3, 3.4, Y2, 3, [{ a: -6.4, b: -.4, s: 0, t: 2.6, m: 4 }], .28).wall('z', -5, 3.4, -7, Y2, 3).wall('z', -5, 3.4, 3, Y2, 3, [{ a: -.5, b: 2.6, s: 0, t: 2.6, m: 2 }]).wall('x', -7, 3, -5, Y2, 3).box(-6.8, 2.8, Y2, Y2 + .04, -4.8, 3.2, M.inner).wall('x', -6.8, 2.8, -.4, Y2, 2.9, [], .16, M.inner)
  .box(-5, -2, Y2 + .04, Y2 + .5, .4, 1.4, M.linen), 'drop', rT + .1, .5, 12, roof);
put(P().box(-7.4, 3.9, Y2 + 3, Y2 + 3.28, -5.3, 4.9, M.slab).box(-7.43, 3.93, Y2 + 3.08, Y2 + 3.14, -5.33, 4.93, M.copper).box(3.5, 3.7, Y2, Y2 + 3, 4.5, 4.7, M.copper)
  .box(4.4, 6.2, Y2, Y2 + .4, 4.4, 5.4, M.linen).box(4.4, 6.2, Y2 + .4, Y2 + .8, 4.1, 4.45, M.linen).box(4.8, 5.8, Y2, Y2 + .3, 6, 6.6, M.wood), 'drop', rT + beat - .5, .5, 12, roof);

// copper fins across the right bay
for (let i = 0; i < 17; i++) { const x = .5 + i * .37; put(P().box(x, x + .09, Y1 - .02, Y2 - .3, 7.16, 7.4, M.copper), 'drop', rT + beat * .9 + i * .03, .35, 5); }

// landscape
const lT = rT + beat * 1.4;
put(P().box(-10.5, 10.5, 0, .05, -9, 18, M.stone), 'spread', lT - .5, .6);
put(P().box(-10.2, 2.4, .05, .22, 9.4, 10.4, M.deck).box(-10.2, -7, .05, .22, 10.4, 15, M.deck).box(2, 2.9, .05, .22, 9.4, 15.9, M.deck).box(-10.2, 2.9, .05, .22, 15, 15.9, M.deck), 'spread', lT, .5);
const water = put(P().box(-7, 2, .05, .13, 10.4, 15, M.water), 'spread', lT + .2, .5);
put(P().box(4, 10.2, .05, .1, 9.8, 17.6, M.lawn).box(-10.2, -7.7, .05, .1, -8.7, 8.6, M.lawn).box(7.8, 10.2, .05, .1, -8.7, 8.4, M.lawn), 'spread', lT + .1, .5);
{ const p = P(); for (const x of [-9.6, -8.3]) p.box(x, x + .8, .3, .42, 11.3, 13.4, M.linen).box(x, x + .8, .42, .95, 11.0, 11.35, M.linen).box(x + .05, x + .75, .2, .3, 11.4, 13.3, M.wood);
  put(p, 'drop', lT + .45, .4, 6); }
put(P().box(-10.6, 10.6, 0, 1.5, -9.2, -9, M.plaster).box(-10.7, -10.5, 0, 1.5, -9, 17, M.plaster).box(10.5, 10.7, 0, 1.5, -9, 17, M.plaster), 'rise', lT + .1, .6, 1.6);
function tree(x, z, h, r, t0) {
  const p = P(); const tr = new THREE.CylinderGeometry(.07, .13, h, 8); tr.translate(0, h / 2, 0); p.add(tr, M.trunk);
  for (let i = 0; i < 190; i++) { const a = rnd() * 6.283, u = rnd() * 2 - 1, q = r * (.6 + .4 * Math.cbrt(rnd())); const s = r * (.12 + rnd() * .11), k = Math.sqrt(1 - u * u);
    const g = new THREE.IcosahedronGeometry(s, 1); g.rotateX(rnd() * 3); g.translate(Math.cos(a) * k * q, h + r * .5 + u * q * .85, Math.sin(a) * k * q); p.add(g, rnd() > .45 ? M.leaf : M.leaf2); }
  const g = put(p, 'pop', t0, .55); g.position.set(x, .08, z); g.rotation.y = rnd() * 6;
}
[[-8.9, 7.2, 2.5, 1.25, .2], [8.9, 11, 3.1, 1.5, .28], [8.6, 16, 2.3, 1.1, .36], [5.2, 16.4, 1.7, .9, .42], [-9.1, -4.6, 3.6, 1.6, .3], [9, -3, 3.8, 1.6, .34], [9.2, 5, 2.2, 1, .46], [-9.2, 1.4, 2.2, 1, .5]].forEach(a => tree(a[0], a[1], a[2], a[3], lT + a[4]));
{ const p = P(); for (let i = 0; i < 46; i++) { const s = .28 + rnd() * .12; const g = new THREE.IcosahedronGeometry(s, 1); g.translate(5.9 + (i % 2) * .3 + rnd() * .15, s * .8, 8.9 + (i >> 1) * .36 * .98); p.add(g, rnd() > .5 ? M.leaf : M.leaf2); } put(p, 'pop', lT + .5, .5); }

/* ---------- lights ---------- */
const key = new THREE.DirectionalLight('#FFE7CC', 3), sky = new THREE.DirectionalLight('#CFC8D6', 1.4);
for (const [l, s] of [[key, 2048], [sky, 1024]]) { l.castShadow = true; l.shadow.mapSize.set(s, s); const c = l.shadow.camera; c.left = c.bottom = -24; c.right = c.top = 24; c.near = 10; c.far = 140; l.shadow.bias = -.0006; l.shadow.normalBias = .04; l.target.position.set(0, 2, 4); scene.add(l, l.target); }
const pts = [[-3, 2.6, 4, 26, 9], [4.2, 2.7, 7.4, 9, 4.6], [-3, 2.4, 8.2, 16, 10], [-3.5, 5.9, 3.8, 13, 7], [3.5, 5.9, 3.6, 12, 6], [-3, 9.3, 2.2, 12, 8]].map(([x, y, z, i, d], k) => { const l = new THREE.PointLight('#FFA45C', 0, d, 1.8); l.position.set(x, y, z); l.userData = { i, k }; scene.add(l); return l; });
const poolL = new THREE.PointLight('#4FE0D6', 0, 9, 1.8); poolL.position.set(-2.5, .9, 12.7); scene.add(poolL);

/* ---------- camera ---------- */
const S = {
  draw: { a: 0, b: 9.6, k: [
    [0, [-9.5, 7, 14], [-5, 0, 4.4], 30], [1.2, [6, 17, 19], [3.6, 0, -.8], 32], [2.6, [3, 46, 36], [0, 0, -4.5], 32], [4.4, [0, 72, 32], [0, 0, -3.5], 32],
    [6.2, [-22, 34, 58], [0, 3, 3], 32], [9.7, [23, 21, 66], [0, 4.6, 3], 32]] },
  face: { a: 9.6, b: 12, k: [[9.6, [-30, 5, 44], [-.5, 6.6, 4], 30], [12.05, [-20, 8, 50], [.2, 6.8, 4], 30]] },
  beds: { a: 12, b: 16.8, k: [[12, [20, 30, 46], [0, 5.5, 2.5], 32], [13.6, [10, 49, 38], [0, 5, .2], 32], [16.9, [-6, 53, 32], [0, 4.5, -.2], 31.5]] },
  pool: { a: 16.8, b: 19.2, k: [[16.8, [5, 31, -1], [-3.4, 0, 16.2], 33], [19.25, [-5, 36, 0], [-3.8, 0, 16.6], 33]] },
  night: { a: 19.2, b: 25, k: [[19.2, [15, 9, 60], [-.8, 5.8, 3], 32], [24.9, [26, 16, 64], [-.6, 6, 3], 32]] },
};
const cam = new THREE.PerspectiveCamera(32, W / H, 1, 300);
function camAt(t) {
  const s = Object.values(S).find(s => t < s.b) || S.night; const k = s.k; let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++;
  const flat = q => [...q[1], ...q[2], q[3]], A = flat(k[i]), B = flat(k[i + 1]), h = k[i + 1][0] - k[i][0], u = clamp((t - k[i][0]) / h);
  const single = k.length === 2; const tan = (j, c) => { const f = x => flat(k[x])[c]; if (single) return (f(1) - f(0)) / h * (j ? .35 : 1.25); return j === 0 || j === k.length - 1 ? (j ? 0 : 0) : (f(j + 1) - f(j - 1)) / (k[j + 1][0] - k[j - 1][0]); };
  const v = A.map((a, c) => { const b = B[c], u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * tan(i, c) + (-2 * u3 + 3 * u2) * b + (u3 - u2) * h * tan(i + 1, c); });
  return { p: new THREE.Vector3(...v.slice(0, 3)), t: new THREE.Vector3(...v.slice(3, 6)), f: v[6] };
}

/* ---------- state at time t ---------- */
export const NIGHT = 19.8;
let nightNow = 0;
function setState(t) {
  for (const s of strokes) { const d = io(prog(t, s.t0, s.dur)) * s.L; for (const g of s.seg) { const l = clamp(d - g.s, 0, g.l); g.m.visible = l > .001; g.m.scale.x = Math.max(l, .001); } }
  { const s = strokes[0], d = io(prog(t, s.t0, s.dur)) * s.L; const g = s.seg.find(g => d <= g.s + g.l) || s.seg.at(-1); const u = (d - g.s) / g.l;
    pen.position.set(g.a[0] + (g.b[0] - g.a[0]) * u, .1, g.a[1] + (g.b[1] - g.a[1]) * u); const on = 1 - prog(t, 2.5, .3); pen.visible = on > 0; pen.scale.setScalar(Math.max(.01, on)); penL.position.copy(pen.position); penL.position.y = 1; penL.intensity = 14 * on; }
  for (const { g, kind, t0, dur, h } of anim) {
    const u = prog(t, t0, dur); g.visible = u > 0; if (!g.visible) continue;
    if (kind === 'rise') g.position.y = -h * (1 - outE(u));
    else if (kind === 'drop') g.position.y = h * Math.pow(1 - u, 2.6);
    else if (kind === 'spread') { const e = Math.max(.001, outE(u)); g.scale.set(e, 1, e); g.position.set(0, 0, 0); }
    else g.scale.setScalar(Math.max(.001, back(u)));
  }
  // roof lifts away for the bedroom shot only
  const lift = t >= 12 && t < 16.8 ? io(prog(t, 12.1, 1.3)) : 0; roof.position.y = lift * 34; roof.visible = lift < .98;
  const lamp = (d) => { const u = t - NIGHT - d; return u <= 0 ? 0 : u < .06 ? .7 : u < .12 ? .25 : outC(prog(u, .12, .5)) * .9 + .1; };
  const day = 1 - io(prog(t, 19.2, 1.0)); nightNow = 1 - day;
  const intro = t < 4.8 ? .28 + .72 * io(prog(t, 3.8, 1.6)) : .28 + .72 * io(prog(t, 3.8, 1.6));
  key.userData.i = 3.3 * intro * (.05 + .95 * day); sky.userData.i = 1.9 * (.4 + .6 * intro) * (.24 + .76 * day);
  sky.color.set('#D8D0D8').lerp(new THREE.Color('#8FA4D8'), nightNow);
  pts.forEach(l => { l.intensity = l.userData.i * lamp(l.userData.k * .3 * 1); });
  M.water.normalMap.offset.set(t * .06, t * .035);
  poolL.intensity = 26 * lamp(1.2); M.water.emissiveIntensity = .05 + .55 * lamp(1.2);
  M.inner.emissiveIntensity = Math.max(.1, .55 * lamp(.0)); M.wood.emissiveIntensity = .12 * lamp(0);
  for (const m of [M.copper, M.glass, M.steel, M.water]) m.envMapIntensity = (m === M.copper ? 1.1 : .5) * (.22 + .78 * day) * (.3 + .7 * intro);
  for (const l of [...pts, poolL, penL]) l.visible = l.intensity > 0;
  const bedsOn = t >= 12 && t < 16.8; rooms.forEach((m, i) => { const u = t - (13.8 + i * beat * .75); m.emissiveIntensity = bedsOn ? (u > 0 ? .95 * outC(clamp(u / .25)) : 0) : .5 * lamp(.9); });
}

/* ---------- accumulate: AA + soft shadows + sky occlusion + DOF + motion blur ---------- */
const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const RW = W * scale, RH = H * scale;
const rtS = new THREE.WebGLRenderTarget(RW, RH, hf), rtA = new THREE.WebGLRenderTarget(RW, RH, { ...hf, type: THREE.FloatType, depthBuffer: false });
const b1 = new THREE.WebGLRenderTarget(RW / 4, RH / 4, { ...hf, depthBuffer: false }), b2 = b1.clone();
const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const sh = (u, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 v;' + fs, depthTest: false, depthWrite: false, ...o });
const mAdd = sh({ a: { value: rtS.texture }, w: { value: 1 / N } }, 'uniform sampler2D a;uniform float w;void main(){gl_FragColor=vec4(min(texture2D(a,v).rgb,vec3(12.))*w,1.);}', { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
const mBlur = sh({ a: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } }, 'uniform sampler2D a;uniform vec2 d;uniform float th;void main(){vec3 s=vec3(0.);float W=0.;for(int i=-14;i<=14;i++){float w=exp(-float(i*i)/70.);vec3 c=texture2D(a,v+d*float(i)).rgb;float l=max(dot(c,vec3(.35,.5,.15)),1e-4);s+=c*max(l-th,0.)/l*w;W+=w;}gl_FragColor=vec4(s/W,1.);}');
const mOut = sh({ a: { value: rtA.texture }, b: { value: b1.texture }, f: { value: 0 }, ex: { value: 1 } }, `uniform sampler2D a,b;uniform float f,ex;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture2D(a,v).rgb+texture2D(b,v).rgb*.55; vec2 q=(v-.5)*vec2(.85,1.);c*=1.-smoothstep(.3,.75,length(q))*.55;c=aces(c*ex*.84);
c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.08);c=mix(c,c*vec3(1.03,1.,.95),.6);c+=(h(gl_FragCoord.xy+f*17.)-.5)*.022;gl_FragColor=vec4(c,1.);}`);
const pass = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(qs, qc); };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
renderer.autoClear = true;

function anchors(t) {
  const c = camAt(t); cam.position.copy(c.p); cam.fov = c.f; cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.lookAt(c.t); cam.updateMatrixWorld();
  const q = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  return { rooms: [[-4.7, -3.15], [0, -3.15], [4.7, -3.15], [-3.9, 3.6], [3.9, 3.6]].map(([x, z]) => q(x, Y1 + .6, z)), pool: q(-2.5, .1, 12.7) };
}
window.anchors = anchors;
window.renderAt = (t, frame = 0) => {
  renderer.setRenderTarget(rtA); renderer.setClearColor(0, 1); renderer.clear();
  const shut = 1 / 30 * .5;
  for (let i = 0; i < N; i++) {
    let ti = t + shut * (i / N); const sh = Object.values(S).find(s => t < s.b); if (sh) ti = Math.min(ti, sh.b - 1e-4);
    setState(ti); const c = camAt(ti);
    const u1 = halton(i + 1, 2), u2 = halton(i + 1, 3), u3 = halton(i + 1, 5), u4 = halton(i + 1, 7);
    const kr = Math.sqrt(u1) * 5, ka = u2 * 6.283; key.position.set(-34 + Math.cos(ka) * kr, 44 + Math.sin(ka) * kr, 34 + Math.cos(ka) * kr); key.intensity = key.userData.i;
    const r = Math.sqrt((i + .5) / N * .93), a = i * 2.39996; sky.position.set(Math.cos(a) * r * 70, Math.sqrt(1 - r * r) * 70, Math.sin(a) * r * 70 + 4); sky.intensity = sky.userData.i;
    const D = c.p.distanceTo(c.t), ap = D < 45 ? .06 : .09; cam.position.copy(c.p); cam.fov = c.f; cam.lookAt(c.t);
    const ex = (Math.sqrt(u3) * Math.cos(u4 * 6.283)) * ap, ey = (Math.sqrt(u3) * Math.sin(u4 * 6.283)) * ap;
    cam.setViewOffset(RW, RH, u1 - .5, u2 - .5, RW, RH); cam.updateProjectionMatrix();
    // lens offset with focal plane fixed at target distance
    cam.translateX(ex); cam.translateY(ey); const n = cam.near; cam.projectionMatrix.elements[8] -= ex / D * cam.projectionMatrix.elements[0]; cam.projectionMatrix.elements[9] -= ey / D * cam.projectionMatrix.elements[5]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    renderer.setRenderTarget(rtS); renderer.render(scene, cam);
    renderer.autoClear = false; pass(mAdd, rtA); renderer.autoClear = true;
  }
  mBlur.uniforms.a.value = rtA.texture; mBlur.uniforms.th.value = .7; mBlur.uniforms.d.value.set(1.6 / (RW / 4), 0); pass(mBlur, b2);
  mBlur.uniforms.a.value = b2.texture; mBlur.uniforms.th.value = 0; mBlur.uniforms.d.value.set(0, 1.6 / (RH / 4)); pass(mBlur, b1);
  mOut.uniforms.f.value = frame % 97; mOut.uniforms.ex.value = 1 + .35 * nightNow; pass(mOut, null);
  return renderer.domElement.toDataURL('image/jpeg', .95).slice(23);
};
window.ready = true;
