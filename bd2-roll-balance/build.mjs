// BD2 mill · top roll balance (Nucor-Yamato NYS1, Kawasaki 1987).
// Beam to dwg 107-410A rev 3; arrangement to 107-400A; housing to 107-110A; chocks to 107-201A.
// All dimensions in mm with the pass line at z = 0; world units are cm (m()).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "/Users/andersonchen/.claude/skills/anatomy/kit/iso-kit.mjs";
import * as G from "/Users/andersonchen/.claude/skills/anatomy/kit/lathe.mjs";
import * as A from "/Users/andersonchen/.claude/skills/anatomy/kit/audit.mjs";
import { kitScript } from "/Users/andersonchen/.claude/skills/anatomy/scripts/inline-kit.mjs";
import { DRAWINGS, MODULES, moduleOf } from "./modules.mjs";
import { rigScene } from "./rig.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const THEME = process.argv.includes("--light") ? "light" : "dark";

// ---------- truth ----------
const ROLL_R = 660.5; // 52 in roll, 1321 mm
const CROWN = 100.5; // bottom roll crown above the pass line, no shims
const BOT_Z = CROWN - ROLL_R;
const ZT_HI = 1020; // top roll centreline at rail + 2535, top of the screw range
const ZT_LO = 781; // lowest shown: 20 mm collar gap
const TRAVEL = ZT_HI - ZT_LO;
const ZT_W24 = 2401.94 - 1515; // W24x12 setting from the balance-height sheet
const gapOf = (zt) => zt - ROLL_R - CROWN;
const ramOf = (zt) => 550 - (ZT_HI - zt);

const C = 1640; // chock and housing centreline either side of the mill centre
const ZT = ZT_HI; // everything that moves is built at the top of its travel
const ZB = ZT + 745; // beam underside sits on the chock tops (1765 above the pass line)
const DECK_END = ZB + 450;
const DECK_C = ZB + 520;
const PAD_TOP = DECK_C + 40;
const PIN = PAD_TOP + 165;
const LUG_R = 170;
const LINK = 2295;
const ZY = PIN + LINK; // yoke pins
const XM = { z0: ZY - 1190 - 670, z1: ZY - 1190 }; // crossmember 107-113A-1
const HEAD = { z0: XM.z1, z1: XM.z1 + 80 };
const GLAND = { z0: HEAD.z1, z1: HEAD.z1 + 40 };
const BELLOWS_TOP = ZY - 380;
const WIN_TOP = 2500;
const HOUSE_TOP = 3700;
const STEP_Z = 1450; // housing window widens from 1750 to 1940 above this
const CUT_Y = 520; // housings are sectioned on this plane, entry side removed
const NUT = { z0: 2420, z1: WIN_TOP };
const SECT_Y = -120; // behind the screw axis, so the screw's whole visible limb is in front of the cut
const SECT_Z = 3400; // work-side section steps from the screw axis out to the entry plane here
const SCREW_R = 240;

// ---------- camera ----------
const W = 600;
const H = 700;
const m = (v) => v / 10;
const W3 = (p) => [m(p[0]), m(p[1]), m(p[2])];
const P = k.fitProjection(
  [
    ...[[-3100, -2050], [2700, -2050], [2700, 1700], [-3100, 1700]].map(([x, y]) => W3([x, y, -1800])),
    W3([0, 0, ZY + 270]),
    W3([-2165, -1480, HOUSE_TOP + 600]),
    W3([2165, -1480, HOUSE_TOP + 600]),
    W3([-2625, 300, ZB + 700]),
  ],
  W,
  H,
  { pad: 46, azimuth: 115, elevation: 30 },
);
const V = G.viewOf(P);
const KS = G.scaleOf(P);
const at = (p) => k.iso(W3(p), P);
const S = (paths, style) => k.solidSvg(paths, style);
const Ln = (d, style) => k.lineSvg(d, style);
const Dots = (pts, style) => k.dotsSvg(pts, style);
const path3 = (pts, closed = false) => k.pathOf(pts.map(at), closed);
const f2 = (v) => Math.round(v * 100) / 100;

// ---------- recorder ----------
const SPRING = { stagger: 0.035, stiffness: 64, damping: 14.2, substeps: 4 };
const R = A.recorder(P, { order: ["lift"], spring: SPRING });
const LIFT = [0, 0, -m(TRAVEL)];
const BEAM = { tone: "hi", lit: true };
// 3D scene records (mm), one per drawn part, for the page's orbit view
const SCENE = [];
const F3 = (F) => ({ o: F.o.map((v) => v * 10), a: F.a, u: F.u, v: F.v });
function put(name, ref, svg, shapes = [], { lift = false, move, bias = 0, rebuild = false } = {}) {
  return R.put({ name, piece: lift ? "lift" : "stand", at: W3(ref), bias, svg, shapes, move: move ?? (lift ? LIFT : [0, 0, 0]), rebuild });
}

// Axis-aligned block (mm). Drawn with slabOf, recorded with A.slab.
function box(name, [x0, y0, z0], [x1, y1, z1], style = {}, { lift = false, r = 0.6, steps = 2, bevel = 0, extra = "", inner = "", bias = 0, meta = {}, shapes = [] } = {}) {
  const plan = { x: m(x0), y: m(y0), w: m(x1 - x0), d: m(y1 - y0), r };
  const shape = R.solid(A.slab(plan, m(z0), m(z1 - z0), { name, ...meta }, steps));
  SCENE.push({ t: "box", name, min: [x0, y0, z0], max: [x1, y1, z1], lift, tone: style.tone ?? "mid", lit: Boolean(style.lit) });
  put(name, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], S(k.slabOf(plan, m(z0), m(z1 - z0), P, steps, bevel), { tone: "mid", ...style, inner }) + extra, [shape, ...shapes], { lift, bias });
  return shape;
}

// Frames: along y (u = x, v = z) and along x (u = y, v = z) and vertical (u = x, v = y).
const FY = (y0) => G.frameOf([0, m(y0), 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
const FX = (x0) => G.frameOf([m(x0), 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
const FZ = (x, y) => G.frameOf([m(x), m(y), 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
const FROLL = (z) => G.frameOf([0, 0, m(z)], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
const mmPoly = (poly) => poly.map(([u, v]) => [m(u), m(v)]);

// Convex prism (mm polygon in the frame's u, v plane, s in mm).
function prism(name, F, poly, s0, s1, style = {}, { lift = false, extra = "", inner = "", bias = 0, ref } = {}) {
  const shape = R.solid(A.prism(F, mmPoly(poly), m(s0), m(s1), { name }));
  SCENE.push({ t: "prism", name, F: F3(F), poly, s0, s1, lift, tone: style.tone ?? "mid", lit: Boolean(style.lit) });
  const cu = poly.reduce((a, p) => a + p[0], 0) / poly.length;
  const cv = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  const centre = G.add3(G.add3(G.add3(F.o, G.mul3(F.a, m((s0 + s1) / 2))), G.mul3(F.u, m(cu))), G.mul3(F.v, m(cv)));
  R.put({ name, piece: lift ? "lift" : "stand", at: ref ? W3(ref) : centre, bias, svg: S(G.prismOf(F, mmPoly(poly), m(s0), m(s1), P), { tone: "mid", ...style, inner }) + extra, shapes: [shape], move: lift ? LIFT : [0, 0, 0] });
  return shape;
}

// Concave prism, for the links (after examples/arcade-cabinet).
const signed = (poly) => poly.reduce((a, [x, y], i) => {
  const [x2, y2] = poly[(i + 1) % poly.length];
  return a + x * y2 - x2 * y;
}, 0);
const screenOriented = (pts) => (signed(pts) < 0 ? [...pts].reverse() : pts);
function runsOfFlags(flags, want) {
  const count = flags.length;
  const runs = [];
  const start = flags.findIndex((flag, index) => flag !== flags[(index + count - 1) % count]);
  if (start < 0) return flags[0] === want ? [Array.from({ length: count + 1 }, (_, index) => index % count)] : [];
  let run = null;
  for (let step = 0; step < count; step++) {
    const index = (start + step) % count;
    if (flags[index] === want) {
      if (!run) run = [index];
      run.push((index + 1) % count);
    } else if (run) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs;
}
function prismPaths(F, poly, s0, s1) {
  const ring = signed(poly) > 0 ? poly : [...poly].reverse();
  const n = ring.length;
  const P3 = (s, [x, y]) => [F.o[0] + F.a[0] * s + F.u[0] * x + F.v[0] * y, F.o[1] + F.a[1] * s + F.u[1] * x + F.v[1] * y, F.o[2] + F.a[2] * s + F.u[2] * x + F.v[2] * y];
  const capNear = G.dot3(F.a, V) > 0;
  const [nearS, farS] = capNear ? [s1, s0] : [s0, s1];
  const near = ring.map((p) => k.iso(P3(nearS, p), P));
  const far = ring.map((p) => k.iso(P3(farS, p), P));
  const normals = ring.map(([x0, y0], i) => {
    const [x1, y1] = ring[(i + 1) % n];
    return G.unit3(G.add3(G.mul3(F.u, y1 - y0), G.mul3(F.v, -(x1 - x0))));
  });
  const facing = normals.map((nn) => G.dot3(nn, V) > 1e-9);
  const outline = [];
  const crease = [];
  for (const run of runsOfFlags(facing, false)) outline.push(k.pathOf(run.map((i) => near[i])));
  for (const run of runsOfFlags(facing, true)) {
    crease.push(k.pathOf(run.map((i) => near[i])));
    outline.push(k.pathOf(run.map((i) => far[i])));
  }
  for (let i = 0; i < n; i++) if (facing[(i + n - 1) % n] !== facing[i]) outline.push(k.pathOf([near[i], far[i]]));
  const parts = [k.pathOf(screenOriented(near), true), k.pathOf(screenOriented(far), true)];
  const buckets = [[], [], [], [], []];
  for (let i = 0; i < n; i++) {
    if (!facing[i]) continue;
    const quad = screenOriented([near[i], near[(i + 1) % n], far[(i + 1) % n], far[i]]);
    parts.push(k.pathOf(quad, true));
    buckets[G.toneOf(normals[i], P)].push(k.pathOf(quad, true));
  }
  buckets[G.toneOf(capNear ? F.a : G.mul3(F.a, -1), P)].push(k.pathOf(screenOriented(near), true));
  return { fill: parts.join(""), outline: outline.join(""), crease: crease.join(""), top: buckets[4].join(""), shades: buckets.slice(0, 4).map((b) => b.join("")) };
}

// Turned part along a frame (s, r in mm).
function disc(name, F, s0, s1, r, style = {}, { lift = false, extra = "", inner = "", bias = 0, owner, move, ref } = {}) {
  const shape = R.solid(A.disc(F, m(s0), m(s1), m(r), { name, owner }));
  SCENE.push({ t: "cyl", name, F: F3(F), s0, s1, r, lift: Boolean(lift || move), tone: style.tone ?? "mid", lit: Boolean(style.lit) });
  R.put({ name, piece: lift || move ? "lift" : "stand", at: ref ? W3(ref) : G.add3(F.o, G.mul3(F.a, m((s0 + s1) / 2))), bias, svg: S(G.disc(m(s0), m(s1), m(r), F, P), { tone: "mid", ...style, inner }) + extra, shapes: [shape], move: move ?? (lift ? LIFT : [0, 0, 0]) });
  return shape;
}
const seam = (F, s, r, tone = "faint") => Ln(G.arcOf(F, m(s), m(r), P), { tone });
const bolts = (F, s, r, count, { size = 0.42, tone = "mid", phase = 0, fade } = {}) => Dots(G.dotsOf(F, m(s), m(r), count, P, { all: !fade, phase, ...(fade ? { fade } : {}) }), { size, tone });
const grid = (xs, zs, y) => Dots(xs.flatMap((x) => zs.map((z) => at([x, y, z]))), { size: 0.42, tone: "mid" });
const gridX = (ys, zs, x) => Dots(ys.flatMap((y) => zs.map((z) => at([x, y, z]))), { size: 0.42, tone: "mid" });
const gridTop = (xs, ys, z, style = {}) => Dots(xs.flatMap((x) => ys.map((y) => at([x, y, z]))), { size: 0.42, tone: "mid", ...style });
const span = (from, to, count) => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));
const rrect = (x0, x1, y0, y1, r, z) => path3(k.roundedPlan({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, r }, 5).map(([x, y]) => [x, y, z]), true);
const voidTop = (x0, x1, y0, y1, r, z, owner = "") => {
  if (owner) SCENE.push({ t: "void", name: owner, x0, x1, y0, y1, r, z, lift: owner.startsWith("beam") });
  return `<path class="bd-void" d="${rrect(x0, x1, y0, y1, r, z)}"/>`;
};
const hullBox = (x0, x1, y0, y1, z0, z1) => k.pathOf(G.hullOf([x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => at([x, y, z]))))), true);
let clipCount = 0;
const clipped = (clipD, inner) => {
  const id = `bd-clip-${++clipCount}`;
  return `<clipPath id="${id}"><path data-hold d="${clipD}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
};

// ================= the stand (static) =================
const FOUND = { x0: -3100, x1: 2700, y0: -2050, y1: 1700, z0: -1800, z1: -1560 };
const back = [`<path class="iso-halo" d="${k.haloOf({ x: m(FOUND.x0), y: m(FOUND.y0), w: m(FOUND.x1 - FOUND.x0), d: m(FOUND.y1 - FOUND.y0), r: 2 }, m(FOUND.z0), m(FOUND.z1 - FOUND.z0), P)}"/>`];
box("stand.foundation", [FOUND.x0, FOUND.y0, FOUND.z0], [FOUND.x1, FOUND.y1, FOUND.z1], { tone: "lo" }, {
  r: 2,
  steps: 6,
  bevel: 1,
  meta: { ground: true },
  bias: -400,
  extra:
    Ln(rrect(FOUND.x0 + 160, FOUND.x1 - 160, FOUND.y0 + 160, FOUND.y1 - 160, 120, FOUND.z1), { tone: "faint" }) +
    // trench cover plates along the entry edge, each with four screws
    span(-2500, 1900, 6).map((x) => Ln(rrect(x - 330, x + 330, 1150, 1480, 30, FOUND.z1), { tone: "lo" }) + gridTop([x - 270, x + 270], [1200, 1430], FOUND.z1, { tone: "lo" })).join(""),
});

for (const side of [-1, 1]) {
  const c = side * C;
  const tag = side < 0 ? "ws" : "ds";
  // feet: sole plates with anchor nuts either side of the far post
  for (const dx of [-410, 410]) {
    const nuts = [-1330, -1025].map((y) => [c + dx, y]);
    const nutShapes = nuts.map(([x, y]) => R.solid(A.cylinder(m(x), m(y), m(48), m(-1520), m(70), { name: `housing.${tag}.anchor` })));
    for (const [x, y] of nuts) SCENE.push({ t: "cyl", name: `housing.${tag}.anchor`, F: { o: [x, y, 0], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, s0: -1520, s1: -1450, r: 48, lift: false, tone: "mid", sides: 6 });
    box(`housing.${tag}.sole${dx < 0 ? "a" : "b"}`, [c + dx - 110, -1480, -1560], [c + dx + 110, -875, -1520], { tone: "lo" }, {
      bevel: 0.4,
      shapes: nutShapes,
      extra: nuts.map(([x, y]) => S(k.cylinder(m(x), m(y), m(70), m(-1520), m(12), P, 20), { tone: "mid" }) + S(k.cylinder(m(x), m(y), m(48), m(-1508), m(58), P, 6), { tone: "mid" }) + S(k.cylinder(m(x), m(y), m(22), m(-1450), m(30), P, 14), { tone: "lo" })).join(""),
    });
  }
  // far post (exit side), stepped where the window widens for the beam's guide shoes.
  // The work-side housing is sectioned on the entry plane; the drive-side one stays whole.
  const whole = side > 0;
  box(`housing.${tag}.post`, [c - 300, -1480, -1560], [c + 300, -875, STEP_Z], { tone: "mid" }, { bevel: 0.8, inner: Ln(k.sideSeam({ x: m(c - 300), y: m(-1480), w: m(600), d: m(605), r: 0.6 }, m(-1200), P, 2), { tone: "faint" }) });
  box(`housing.${tag}.postup`, [c - 300, -1480, STEP_Z], [c + 300, -970, WIN_TOP], { tone: "mid" }, { bevel: 0.8 });
  // chock liners and beam liners on the post's window face
  box(`housing.${tag}.liner`, [c - 260, -875, -1350], [c + 260, -850, 1300], { tone: "mid" }, { extra: grid([c - 170, c + 170], span(-1200, 1150, 7), -850) });
  box(`housing.${tag}.linerup`, [c - 240, -970, 1500], [c + 240, -955, WIN_TOP - 50], { tone: "mid" }, { extra: grid([c - 160, c + 160], span(1600, 2350, 4), -955) });
  if (whole) {
    // near post (entry side) and its feet
    box(`housing.${tag}.postnear`, [c - 300, 875, -1560], [c + 300, 1480, STEP_Z], { tone: "mid" }, { bevel: 0.8, inner: Ln(k.sideSeam({ x: m(c - 300), y: m(875), w: m(600), d: m(605), r: 0.6 }, m(-1200), P, 2), { tone: "faint" }) });
    box(`housing.${tag}.postnearup`, [c - 300, 970, STEP_Z], [c + 300, 1480, WIN_TOP], { tone: "mid" }, { bevel: 0.8 });
    for (const dx of [-410, 410]) {
      const nuts = [1025, 1330].map((y) => [c + dx, y]);
      const nutShapes = nuts.map(([x, y]) => R.solid(A.cylinder(m(x), m(y), m(48), m(-1520), m(70), { name: `housing.${tag}.anchor` })));
    for (const [x, y] of nuts) SCENE.push({ t: "cyl", name: `housing.${tag}.anchor`, F: { o: [x, y, 0], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, s0: -1520, s1: -1450, r: 48, lift: false, tone: "mid", sides: 6 });
      box(`housing.${tag}.solenear`, [c + dx - 110, 875, -1560], [c + dx + 110, 1480, -1520], { tone: "lo" }, {
        bevel: 0.4,
        shapes: nutShapes,
        extra: nuts.map(([x, y]) => S(k.cylinder(m(x), m(y), m(70), m(-1520), m(12), P, 20), { tone: "mid" }) + S(k.cylinder(m(x), m(y), m(48), m(-1508), m(58), P, 6), { tone: "mid" }) + S(k.cylinder(m(x), m(y), m(22), m(-1450), m(30), P, 14), { tone: "lo" })).join(""),
      });
    }
    const top = [[-1480, WIN_TOP], [1480, WIN_TOP], [1480, HOUSE_TOP - 480], [1000, HOUSE_TOP], [-1000, HOUSE_TOP], [-1480, HOUSE_TOP - 480]];
    prism(`housing.${tag}.top`, FX(c - 525), top, 0, 1050, { tone: "mid" });
    // keeper plates on the window side hold both drive-side chocks axially
    for (const [z0, z1] of [[-900, -420], [ZT - 260, ZT + 220]]) {
      box(`housing.${tag}.keeper`, [c - 340, 900, z0], [c - 300, 1200, z1], { tone: "mid" }, { extra: gridX([960, 1140], [z0 + 60, z1 - 60], c - 340) });
    }
    // cast label plate on the entry face
    const plate = { x: m(c - 210), y: m(1480), w: m(420), d: m(12), r: 0.3 };
    box(`housing.${tag}.label`, [c - 210, 1480, 300], [c + 210, 1492, 560], { tone: "mid" }, {
      extra:
        Ln(path3([[c - 175, 1492, 330], [c + 175, 1492, 330], [c + 175, 1492, 530], [c - 175, 1492, 530]], true), { tone: "faint" }) +
        Ln(path3([[c - 140, 1492, 480], [c + 120, 1492, 480]]) + path3([[c - 140, 1492, 430], [c + 60, 1492, 430]]) + path3([[c - 140, 1492, 380], [c + 140, 1492, 380]]), { tone: "lo", free: true }) +
        Dots([at([c - 190, 1492, 430]), at([c + 190, 1492, 430])], { size: 0.45 }),
    });
  } else {
    // top crosspiece in a stepped section: cut through the screw axis below the top slab,
    // so the screwdown screw shows running out of its nut
    const lower = [[-1480, WIN_TOP], [SECT_Y, WIN_TOP], [SECT_Y, SECT_Z], [-1180, SECT_Z], [-1480, HOUSE_TOP - 480]];
    const upper = [[-1180, SECT_Z], [CUT_Y, SECT_Z], [CUT_Y, HOUSE_TOP], [-1000, HOUSE_TOP]];
    const cutLow = [[c - 525, SECT_Y, WIN_TOP], [c + 525, SECT_Y, WIN_TOP], [c + 525, SECT_Y, SECT_Z], [c - 525, SECT_Y, SECT_Z]];
    const cutHigh = [[c - 525, CUT_Y, SECT_Z], [c + 525, CUT_Y, SECT_Z], [c + 525, CUT_Y, HOUSE_TOP], [c - 525, CUT_Y, HOUSE_TOP]];
    const nutHalf = Math.sqrt(380 ** 2 - SECT_Y ** 2);
    const nut = [[c - nutHalf, SECT_Y, WIN_TOP], [c + nutHalf, SECT_Y, WIN_TOP], [c + nutHalf, SECT_Y, SECT_Z], [c - nutHalf, SECT_Y, SECT_Z]];
    const bore = A.disc(FZ(c, 0), m(WIN_TOP - 1), m(SECT_Z + 1), m(SCREW_R), { name: `housing.${tag}.bore` });
    const F = FX(c - 525);
    const lowShape = R.solid(A.prism(F, mmPoly(lower), 0, m(1050), { name: `housing.${tag}.top`, cut: [bore] }));
    SCENE.push({ t: "prism", name: `housing.${tag}.top`, F: F3(F), poly: lower, s0: 0, s1: 1050, lift: false, tone: "mid" });
    SCENE.push({ t: "cut", name: `housing.${tag}.top`, quad: cutLow, n: [0, 1, 0], color: "cut" }, { t: "cut", name: `housing.${tag}.top`, quad: nut, n: [0, 1, 0], color: "nut", over: 1 }, { t: "cut", name: `housing.${tag}.topslab`, quad: cutHigh, n: [0, 1, 0], color: "cut" });
    R.put({ name: `housing.${tag}.top`, piece: "stand", at: W3([c, -700, 2950]), svg: S(G.prismOf(F, mmPoly(lower), 0, m(1050), P), { tone: "mid" }) + `<path class="bd-cut" d="${path3(cutLow, true)}"/><path class="bd-nut" d="${path3(nut, true)}"/>` + Ln(path3(cutLow, true), { tone: "mid" }) + Ln(path3(nut, true), { tone: "lo" }), shapes: [lowShape], move: [0, 0, 0] });
    prism(`housing.${tag}.topslab`, F, upper, 0, 1050, { tone: "mid" }, { extra: `<path class="bd-cut" d="${path3(cutHigh, true)}"/>` + Ln(path3(cutHigh, true), { tone: "mid" }) });
  }
  // screwdown nut retainer under the crosspiece (drive side; the work side shows the nut in section)
  if (whole) disc(`housing.${tag}.nut`, FZ(c, 0), NUT.z0, NUT.z1, 380, { tone: "mid" }, { inner: seam(FZ(c, 0), NUT.z0 + 40, 380) });
  // screwdown worm-wheel case on top, worm on the exit side
  box(`housing.${tag}.wormbase`, [c - 450, -980, HOUSE_TOP], [c + 450, 420, HOUSE_TOP + 80], { tone: "mid" }, { bevel: 0.4, extra: gridTop([c - 400, c + 400], [-930, 370], HOUSE_TOP + 80) });
  const FW = FZ(c, 0);
  disc(`housing.${tag}.wheelcase`, FW, HOUSE_TOP + 80, HOUSE_TOP + 540, 540, { tone: "mid" }, { inner: seam(FW, HOUSE_TOP + 300, 540) });
  disc(`housing.${tag}.wheelcover`, FW, HOUSE_TOP + 540, HOUSE_TOP + 590, 420, { tone: "mid" }, { extra: bolts(FW, HOUSE_TOP + 590, 370, 12) });
  box(`housing.${tag}.wormfoot`, [c - 300, -960, HOUSE_TOP + 80], [c + 300, -560, HOUSE_TOP + 110], { tone: "mid" });
  const FWORM = FX(c - 450);
  const wormAt = { y: -760, z: HOUSE_TOP + 310 };
  const FWO = G.frameOf([m(c - 450), m(wormAt.y), m(wormAt.z)], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  disc(`housing.${tag}.worm`, FWO, 0, 900, 200, { tone: "mid" }, { inner: seam(FWO, 120, 200) + seam(FWO, 780, 200), extra: side < 0 ? bolts(FWO, 0, 160, 8, { fade: [0.04, 0.42] }) : "" });
}
// screwdown cross shaft with its clutch between the two worms
{
  const FS = G.frameOf([0, m(-760), m(HOUSE_TOP + 310)], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  disc("shaft.ws", FS, -(C - 450), -140, 80, { tone: "mid" });
  disc("shaft.ds", FS, 140, C - 450, 80, { tone: "mid" });
  disc("shaft.clutch", FS, -140, 140, 190, { tone: "mid" }, { inner: seam(FS, 0, 190), extra: bolts(FS, -140, 150, 8, { fade: [0.04, 0.42] }) });
}

// crossmember 107-113A-1 between the housing tops, carrying the ram cylinder
{
  const ribs = [-800, -250, 250, 800];
  box("xm.body", [-1075, -450, XM.z0], [1075, 450, XM.z1], { tone: "mid" }, {
    bevel: 0.8,
    extra:
      [480, -480].map((x) => voidTop(x - 170, x + 170, -125, 125, 40, XM.z1, "xm.body")).join("") +
      Ln(path3([[-1075, 0, XM.z1], [-330, 0, XM.z1]]) + path3([[330, 0, XM.z1], [1075, 0, XM.z1]]), { tone: "faint" }),
  });
  for (const x of ribs) box("xm.rib", [x - 20, 450, XM.z0 + 40], [x + 20, 500, XM.z1 - 40], { tone: "mid" });
  for (const s of [-1, 1]) {
    box("xm.flange", [s < 0 ? -1115 : 1075, -520, XM.z0 - 50], [s < 0 ? -1075 : 1115, 520, XM.z1 + 50], { tone: "mid" }, {
      extra: gridX([485], span(XM.z0, XM.z1, 4), s < 0 ? -1075 : 1075) + gridX([-485], span(XM.z0, XM.z1, 4), s < 0 ? -1075 : 1075),
    });
  }
}
// proximity switch (107-401A): angle bracket on the crossmember, switch looking up at a dog on the yoke
box("px.bracket", [235, 215, XM.z1], [335, 235, XM.z1 + 650], { tone: "mid" });
box("px.leg", [235, 235, XM.z1], [255, 285, XM.z1 + 650], { tone: "mid" });
disc("px.switch", FZ(285, 225), XM.z1 + 650, XM.z1 + 730, 16, { tone: "mid" }, { extra: S(k.cylinder(m(285), m(225), m(26), m(XM.z1 + 670), m(10), P, 6), { tone: "mid" }) });

// ram cylinder 107-483A-1: Ø300 ram, 690 stroke, in the crossmember
{
  const F0 = FZ(0, 0);
  disc("cyl.head", F0, HEAD.z0, HEAD.z1, 310, { tone: "mid" }, { extra: bolts(F0, HEAD.z1, 265, 12) });
  disc("cyl.gland", F0, GLAND.z0, GLAND.z1, 200, { tone: "mid" }, { extra: Ln(G.circleOf(F0, m(GLAND.z1), m(160), P), { tone: "faint" }) });
  disc("cyl.barrel", F0, 2340, XM.z0, 205, { tone: "mid" }, { inner: seam(F0, 2600, 205) });
  disc("cyl.cap", F0, 2300, 2340, 185, { tone: "mid" });
}

// bottom roll and its chocks (static)
const PASSES = [[-1250, -1080, 660.5], [-1080, -820, 540], [-820, -720, 660.5], [-720, -400, 520], [-400, -330, 660.5], [-330, 330, 494.6], [330, 400, 660.5], [400, 720, 520], [720, 820, 660.5], [820, 1080, 540], [1080, 1250, 660.5]];
function rollAt(tag, z, lift) {
  const F = FROLL(z);
  for (const [x0, x1, r] of PASSES) disc(`${tag}.barrel`, F, x0, x1, r, { tone: "mid" }, { lift });
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-1270, -1250] : [1250, 1270];
    disc(`${tag}.neck`, F, a, b, 400, { tone: "mid" }, { lift });
  }
}
function chockAt(tag, c, z0, z1, { lift, top }) {
  const side = Math.sign(c);
  const plan = { x: m(c - 350), y: m(-825), w: m(700), d: m(1650), r: 1.2 };
  const bands = Ln(k.sideSeam(plan, m(z0 + 60), P, 3) + k.sideSeam(plan, m(z1 - 60), P, 3), { tone: "faint" });
  box(`${tag}.body`, [c - 350, -825, z0], [c + 350, 825, z1], { tone: "mid" }, { lift, bevel: 0.8, r: 1.2, steps: 3, inner: bands });
  box(`${tag}.liner`, [c - 300, 825, z0 + (top ? 40 : 290)], [c + 300, 850, z1 - 40], { tone: "mid" }, { lift, extra: grid([c - 200, c + 200], span(z0 + (top ? 110 : 360), z1 - 110, 4), 850) });
  // seal cover on the inboard face
  const F = FROLL(top ? ZT : BOT_Z);
  const [s0, s1] = side < 0 ? [-1290 - 0, -1270] : [1270, 1290];
  disc(`${tag}.seal`, F, Math.min(s0, s1), Math.max(s0, s1), 520, { tone: "mid" }, { lift, extra: bolts(F, side < 0 ? -1270 : 1270, 470, 12) });
  // outboard: work side carries the axial adjust housing, drive side the coupling hub
  if (side < 0) {
    disc(`${tag}.axial`, F, -2190, -1990, 450, { tone: "mid" }, { lift, extra: bolts(F, -2190, 400, 12) + Ln(G.circleOf(F, m(-2190), m(330), P), { tone: "faint" }) });
    disc(`${tag}.axialcap`, F, -2250, -2190, 320, { tone: "mid" }, { lift, extra: bolts(F, -2250, 270, 8) });
  } else {
    disc(`${tag}.hub`, F, 1990, 2240, 360, { tone: "mid" }, { lift });
  }
}
rollAt("roll.bottom", BOT_Z, false);
for (const c of [-C, C]) {
  const tag = c < 0 ? "ws" : "ds";
  box(`chockb.${tag}.screwup`, [c - 300, -650, -1560], [c + 300, 650, -1260], { tone: "mid" }, { bevel: 0.6, extra: gridTop([c - 250, c + 250], [-600, 600], -1260) });
  chockAt(`chockb.${tag}`, c, -1260, -100, { lift: false, top: false });
  // roll-change wheels on a carrier under the outboard end of the bottom chock (107-215A)
  const out = Math.sign(c);
  const [cx0, cx1] = out < 0 ? [c - 610, c - 350] : [c + 350, c + 610];
  box(`chockb.${tag}.carrier`, [cx0, -560, -1180], [cx1, 560, -1060], { tone: "mid" }, { bevel: 0.4 });
  for (const sy of [-1, 1]) {
    const FWH = G.frameOf([m(c + out * 480), m(sy * 560), m(-1135)], [0, sy, 0], [1, 0, 0], [0, 0, 1]);
    disc(`chockb.${tag}.wheel`, FWH, 0, 80, 125, { tone: "mid" }, { extra: sy > 0 ? Ln(G.circleOf(FWH, m(80), m(95), P), { tone: "faint" }) : "" });
    if (sy > 0) disc(`chockb.${tag}.axle`, FWH, 80, 100, 50, { tone: "mid" });
  }
}

// ================= the balance (moves with the top roll) =================
rollAt("roll.top", ZT, true);
for (const c of [-C, C]) {
  const tag = c < 0 ? "ws" : "ds";
  chockAt(`chock.${tag}`, c, ZT - 425, ZB, { lift: true, top: true });
  // stool pins under the top chock
  for (const dx of [-250, 250]) disc(`chock.${tag}.stool`, FZ(c + dx, 650), ZT - 545, ZT - 425, 70, { tone: "mid" }, { lift: true });
}

// balance beam 107-410A-1 · 5,693 kg
{
  const SP = [[-2090, ZB], [2090, ZB], [2090, ZB + 425], [1340, ZB + 425], [1040, ZB + 495], [-1040, ZB + 495], [-1340, ZB + 425], [-2090, ZB + 425]];
  const lift = { lift: true };
  prism("beam.web.far", FY(-745), SP, 0, 30, BEAM, lift);
  const lifting = [-600, 600].map((x) => `<path class="bd-void" d="${k.sideRing([m(x), m(745), m(ZB + 190)], m(30), "y", P, 20)}"/>`).join("");
  const welds = Ln([-1340, -1040, 1040, 1340].map((x) => path3([[x, 745, ZB], [x, 745, x === -1340 || x === 1340 ? ZB + 425 : ZB + 495]])).join(""), { tone: "faint" });
  prism("beam.web.near", FY(715), SP, 0, 30, BEAM, { ...lift, extra: lifting, inner: welds });
  const deck = (name, poly, extra = "") => prism(name, FY(-745), poly, 0, 1490, BEAM, { ...lift, extra });
  const endOpen = (c) => voidTop(c - 310, c + 310, -410, 410, 60, DECK_END, "beam.deck");
  const wear = (c) => [-1, 1].map((s) => Ln(rrect(c - 135, c + 135, s < 0 ? -700 : 450, s < 0 ? -450 : 700, 15, DECK_END), { tone: "lo" }) + gridTop([c - 90, c, c + 90], [s * 575], DECK_END)).join("");
  deck("beam.deck.ws", [[-2090, ZB + 425], [-1340, ZB + 425], [-1340, ZB + 450], [-2090, ZB + 450]], endOpen(-C) + wear(-C));
  deck("beam.deck.wsr", [[-1340, ZB + 425], [-1040, ZB + 495], [-1040, ZB + 520], [-1340, ZB + 450]]);
  deck("beam.deck.c", [[-1040, ZB + 495], [1040, ZB + 495], [1040, ZB + 520], [-1040, ZB + 520]],
    voidTop(-215, 215, -350, 350, 50, DECK_C, "beam.deck") + [-760, 760].flatMap((x) => [-470, 470].map((y) => voidTop(x - 100, x + 100, y - 100, y + 100, 30, DECK_C, "beam.deck"))).join(""));
  deck("beam.deck.dsr", [[1040, ZB + 495], [1340, ZB + 425], [1340, ZB + 450], [1040, ZB + 520]]);
  deck("beam.deck.ds", [[1340, ZB + 425], [2090, ZB + 425], [2090, ZB + 450], [1340, ZB + 450]], endOpen(C) + wear(C));
  box("beam.end.ws", [-2115, -745, ZB], [-2090, 745, DECK_END], BEAM, { ...lift });
  box("beam.end.ds", [2090, -745, ZB], [2115, 745, DECK_END], BEAM, { ...lift });
  // guide shoes with wear liners at each chock centreline
  for (const c of [-C, C]) {
    for (const s of [-1, 1]) {
      const [y0, y1, l0, l1] = s > 0 ? [745, 885, 885, 955] : [-885, -745, -955, -885];
      box("beam.shoe", [c - 225, y0, ZB], [c + 225, y1, DECK_END], BEAM, { ...lift, bevel: 0.5 });
      box("beam.shoeliner", [c - 200, l0, ZB + 25], [c + 200, l1, DECK_END - 25], BEAM, { ...lift, extra: s > 0 ? grid([c - 130, c, c + 130], [ZB + 110, ZB + 225, ZB + 340], 955) : "" });
    }
  }
  // clevis lugs at ±480 for the balance links
  for (const x of [-480, 480]) {
    box("beam.lugpad", [x - 240, -280, DECK_C], [x + 240, 280, PAD_TOP], BEAM, { ...lift, bevel: 0.4, extra: gridTop([x - 200, x + 200], [-240, 240], PAD_TOP) });
    const lug = G.hullOf([[-180, 0], [180, 0], ...Array.from({ length: 24 }, (_, i) => [LUG_R * Math.cos((i / 24) * Math.PI * 2), PIN - PAD_TOP + LUG_R * Math.sin((i / 24) * Math.PI * 2)])]).map(([u, v]) => [x + u, PAD_TOP + v]);
    prism("beam.lug.far", FY(-180), lug, 0, 80, BEAM, lift);
    prism("beam.lug.near", FY(100), lug, 0, 80, BEAM, lift);
    const FP = G.frameOf([m(x), m(180), m(PIN)], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    disc("beam.pin", FP, 0, 45, 95, BEAM, { lift: true, extra: Ln(G.circleOf(FP, m(45), m(60), P), { tone: "lo" }) });
    box("beam.keeper", [x + 95, 180, PIN - 35], [x + 175, 200, PIN + 35], BEAM, { ...lift, extra: Dots([at([x + 135, 200, PIN - 18]), at([x + 135, 200, PIN + 18])], { size: 0.4 }) });
  }
  // work-side bracket 107-410A-2 for the position transmitter
  box("beam.bracket", [-2600, -300, ZB + 255], [-2115, 300, ZB + 345], BEAM, { ...lift, bevel: 0.5, extra: gridTop([-2560, -2160], [-260, 260], ZB + 345) });
  for (const y of [-215, 190]) prism("beam.gusset", FY(y), [[-2115, ZB + 20], [-2115, ZB + 255], [-2560, ZB + 255]], 0, 25, BEAM, lift);
  const FT = FZ(-2360, 0);
  disc("tx.flange", FT, ZB + 345, ZB + 375, 170, { tone: "mid" }, { lift: true, extra: bolts(FT, ZB + 375, 140, 4, { phase: Math.PI / 4 }) });
  disc("tx.body", FT, ZB + 375, ZB + 640, 130, { tone: "mid" }, { lift: true, inner: seam(FT, ZB + 600, 130) });
  disc("tx.cap", FT, ZB + 640, ZB + 670, 145, { tone: "mid" }, { lift: true, extra: Ln(G.circleOf(FT, m(ZB + 670), m(110), P), { tone: "faint" }) });
}

// links 107-412A-2: eyes Ø300, shank 200, pins 2295 apart. Each link is drawn twice,
// below and above the crossmember it passes through, each copy clipped where it shows.
function linkOutline() {
  const a0 = Math.acos(100 / 150); // shank meets the eye here
  const sweep = 2 * Math.PI - 2 * (Math.PI / 2 - a0);
  const bottom = Array.from({ length: 25 }, (_, i) => {
    const t = Math.PI / 2 - (Math.PI / 2 - a0) - (i / 24) * sweep;
    return [150 * Math.cos(t), 150 * Math.sin(t)];
  });
  const topEye = Array.from({ length: 25 }, (_, i) => {
    const t = -Math.PI / 2 - (Math.PI / 2 - a0) - (i / 24) * sweep;
    return [150 * Math.cos(t), LINK + 150 * Math.sin(t)];
  });
  return [...bottom, ...topEye];
}
for (const x of [-480, 480]) {
  const poly = linkOutline().map(([u, v]) => [m(x + u), m(PIN + v)]);
  SCENE.push({ t: "prism", name: "link", F: F3(FY(-100)), poly: linkOutline().map(([u, v]) => [x + u, PIN + v]), s0: 0, s1: 200, lift: true, tone: "hi" });
  const F = FY(-100);
  const paths = S(prismPaths(F, poly, 0, m(200)), { tone: "hi" });
  const marks = Ln(G.circleOf(G.frameOf([m(x), m(100), m(PIN)], [0, 1, 0], [1, 0, 0], [0, 0, 1]), 0, m(60), P), { tone: "lo" });
  const FA = G.frameOf([m(x), 0, m(XM.z0)], [0, 0, -1], [1, 0, 0], [0, 1, 0]);
  const FB = G.frameOf([m(x), 0, m(XM.z1)], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const eye = (z, name, owner) => R.solid(A.disc(G.frameOf([m(x), m(-100), m(z)], [0, 1, 0], [1, 0, 0], [0, 0, 1]), 0, m(200), m(150), { name, owner }));
  const own = `link.${x < 0 ? "ws" : "ds"}`;
  const below = [R.solid(A.slide(FA, 0, m(XM.z0 - (PIN + 150)), m(100), { name: "link.below", owner: own })), eye(PIN, "link.below.eye", own)];
  const above = [R.solid(A.slide(FB, 0, m(ZY - 150 - XM.z1), m(100), { name: "link.above", owner: own })), eye(ZY, "link.above.eye", own)];
  put("link.below", [x, 0, (PIN + XM.z0) / 2], clipped(hullBox(x - 170, x + 170, -110, 110, PIN - 450, XM.z0), paths + marks), below, { lift: true });
  put("link.above", [x, 0, (ZY + XM.z1) / 2], clipped(hullBox(x - 170, x + 170, -110, 110, XM.z1, ZY + 400), paths), above, { lift: true });
}

// yoke 107-412A-1: three-eye crosshead on the ram
{
  const lift = { lift: true };
  box("yoke.head", [-260, -200, ZY - 380], [260, 200, ZY - 330], { tone: "hi" }, { ...lift, bevel: 0.4, extra: gridTop([-220, 220], [-160, 160], ZY - 330) });
  const ped = G.hullOf([[-150, -330], [150, -330], ...Array.from({ length: 24 }, (_, i) => [150 * Math.cos((i / 24) * Math.PI * 2), 150 * Math.sin((i / 24) * Math.PI * 2)])]).map(([u, v]) => [u, ZY + v]);
  prism("yoke.ram", FY(-100), ped, 0, 200, { tone: "hi" }, lift);
  const plate = G.hullOf([[0, 270], ...[-480, 0, 480].flatMap((cx) => Array.from({ length: 28 }, (_, i) => [cx + 165 * Math.cos((i / 28) * Math.PI * 2), 165 * Math.sin((i / 28) * Math.PI * 2)]))]).map(([u, v]) => [u, ZY + v]);
  prism("yoke.far", FY(-170), plate, 0, 70, { tone: "hi" }, lift);
  prism("yoke.near", FY(100), plate, 0, 70, { tone: "hi" }, { ...lift, inner: Ln(path3([[-480, 170, ZY + 165], [0, 170, ZY + 270], [480, 170, ZY + 165]]), { tone: "faint" }) });
  for (const x of [-480, 0, 480]) {
    const FP = G.frameOf([m(x), m(170), m(ZY)], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
    disc("yoke.pin", FP, 0, 40, 95, { tone: "hi" }, { lift: true, extra: Ln(G.circleOf(FP, m(40), m(60), P), { tone: "lo" }) });
    box("yoke.keeper", [x + 95, 170, ZY - 35], [x + 175, 190, ZY + 35], { tone: "hi" }, { ...lift, extra: Dots([at([x + 135, 190, ZY - 18]), at([x + 135, 190, ZY + 18])], { size: 0.4 }) });
  }
  box("yoke.dog", [235, 170, ZY - 200], [335, 250, ZY - 150], { tone: "hi" }, lift);
}

// screwdown screws: one rod each, sliding out of the nut as the roll goes down
for (const c of [-C, C]) {
  const gland = c < 0 ? SECT_Z : NUT.z0;
  const F = G.frameOf([m(c), 0, m(gland)], [0, 0, -1], [1, 0, 0], [0, 1, 0]);
  const reach = gland - DECK_END;
  const rod = G.rodOut(F, 0, m(reach), m(SCREW_R), P, { stroke: m(TRAVEL) });
  const pitch = 60;
  const count = Math.floor((reach + TRAVEL) / pitch);
  const threads = Array.from({ length: count }, (_, i) => -m(TRAVEL) + m((i + 0.5) * pitch)).map((s) => G.arcOf(F, s, m(SCREW_R), P)).join("");
  const shape = R.solid(A.slide(F, 0, m(reach), m(SCREW_R), { name: "screw" }));
  SCENE.push({ t: "cyl", name: "screw", F: { o: [c, 0, 0], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, s0: DECK_END, s1: gland + TRAVEL, r: SCREW_R, lift: true, tone: "mid", threads: 60 });
  put("screw", [c, 0, (gland + DECK_END) / 2], clipped(rod.clip, S(rod.paths, { tone: "mid", inner: Ln(threads, { tone: "faint" }) })), [shape], { lift: true });
}

// bellows boot over the ram: rebuilt each frame in the page
const BELLOWS = { z0: GLAND.z1, rOut: 235, rIn: 200, folds: 9 };
function bellowsSvg(top, kit) {
  const out = [];
  const len = top - BELLOWS.z0;
  const h = len / (BELLOWS.folds * 2);
  for (let i = 0; i < BELLOWS.folds * 2; i++) {
    const r = i % 2 ? BELLOWS.rIn : BELLOWS.rOut;
    out.push(kit.solidSvg(kit.cylinder(0, 0, (r / 10), (BELLOWS.z0 + i * h) / 10, h / 10, P, 40), { tone: "mid", crease: "none" }));
  }
  return out.join("");
}
{
  const F = G.frameOf([0, 0, m(BELLOWS.z0)], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const shape = R.solid(A.slide(F, 0, m(BELLOWS_TOP - BELLOWS.z0), m(BELLOWS.rOut), { name: "bellows" }));
  SCENE.push({ t: "bellows", name: "bellows", z0: BELLOWS.z0, top: BELLOWS_TOP, rOut: BELLOWS.rOut, rIn: BELLOWS.rIn, folds: BELLOWS.folds });
  put("bellows", [0, 0, (BELLOWS.z0 + BELLOWS_TOP) / 2], `<g data-part="bellows">${bellowsSvg(BELLOWS_TOP, k)}</g>`, [shape], { lift: true, rebuild: true });
}

// ================= order, page =================
A.settle(R, P);
R.items.sort((a, b) => a.key - b.key);
const groups = R.items.map((item, index) => {
  const [mx, my, mz] = item.move;
  const sl = G.dot3(item.move, V);
  const moveAttr = item.rebuild ? "0,0,0" : `${mx.toFixed(2)},${my.toFixed(2)},${mz.toFixed(2)}`;
  return `<g class="it" data-name="${item.name}" data-mod="${moduleOf(item.name)}" data-k="${item.key.toFixed(3)}" data-m="${moveAttr}" data-sl="${sl.toFixed(3)}" data-i="${index}">${item.svg}</g>`;
});

const LABEL =
  "The top-roll balance of Nucor-Yamato's BD2 breakdown mill, with the work-side housing cut away at its entry face. A Ø300 ram in the crossmember between the housing tops pushes a three-eye yoke; two links hang from it to the clevis lugs of the 4.7 m balance beam, whose ends ride in the housing windows on guide shoes and carry the two top chocks of the 52-inch top roll. The screwdowns push the chocks down to set the roll gap and the beam follows, holding the chocks up against the screws.";
const svg = k.figureSvg({ width: W, height: H, label: LABEL, body: [...back, `<g class="bd-stand">${groups.join("")}</g>`] });

const unit = (vector) => {
  const o = k.iso([0, 0, 0], P);
  const p = k.iso(vector, P);
  return [p[0] - o[0], p[1] - o[1]];
};
const DATA = {
  P,
  EX: unit([1, 0, 0]),
  EY: unit([0, 1, 0]),
  EZ: unit([0, 0, 1]),
  hi: ZT_HI,
  lo: ZT_LO,
  w24: ZT_W24,
  rollR: ROLL_R,
  crown: CROWN,
  bellows: { ...BELLOWS, top: BELLOWS_TOP },
  tour: [259, 230, 196, 164, 140, 126, 126, 259],
};
const LIVE = readFileSync(join(HERE, "live.js"), "utf8").replace("__DATA__", JSON.stringify(DATA)).replace("__BELLOWS__", bellowsSvg.toString());
const CSS = readFileSync(join(HERE, "bd2.css"), "utf8");

const body =
  `<style>${CSS}</style>` +
  k.plateHtml({
    fig: "Fig 1",
    title: "BD2 · top roll balance",
    hint: "Hover up or down · click to step · ↑ ↓",
    readout: `gap ${gapOf(ZT_HI).toFixed(0)} mm · ram ${ramOf(ZT_HI).toFixed(0)} mm out`,
    keys: [
      { mark: "lit", label: "Balance beam 107-410A · 5,693 kg · 4,740 long" },
      { mark: "raised", label: "Links and yoke 107-412A on a Ø300 × 690 ram" },
      { mark: "flat", label: "Work-side housing sectioned at the entry face" },
    ],
    caption:
      "The screwdowns set the gap by pushing the top chocks down; nothing pulls them back up but the balance. A Ø300 ram in the crossmember pushes the yoke, the two links lift the beam by its lugs, and the beam's ends hold the chocks against the screws, so the 52-inch top roll, its two chocks (7.4 t work side, 6.3 t drive side) and the 5.7 t beam, about 51 t in all, follow the screws up and down without play. The beam's guide shoes ride liners in the upper part of each housing window, which is 1,910 mm wide there against 1,750 mm for the chocks. Shown over its rolling range, from a 259 mm collar gap with the ram 550 mm out down to 20 mm; the W24×12 setting is 126 mm.",
    body: `<div class="iso-stage bd-stage" tabindex="0" role="slider" aria-label="BD2 top roll balance. Hover up or down, click to step through a pass schedule, or use the arrow keys to move the screwdowns; the beam, links and yoke follow the top roll." aria-valuemin="20" aria-valuemax="259" aria-valuenow="259" aria-valuetext="Roll gap 259 millimetres">${svg}</div>`,
  });
const page = k.pageHtml({ title: "BD2 top roll balance", theme: THEME, body, script: kitScript() + LIVE, width: 680 });
const name = THEME === "light" ? "bd2-roll-balance-light.html" : "bd2-roll-balance.html";
writeFileSync(join(HERE, name), page);
console.log("wrote", name, `${(page.length / 1024).toFixed(0)} KB`, `${R.items.length} items`, `${R.solids.length} solids`, `scale ${KS.toFixed(3)}`);

// ================= app page: model, modules and drawings =================
const pngSize = (file) => {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
const drawings = Object.fromEntries(Object.entries(DRAWINGS).map(([id, d]) => {
  const [w, h] = pngSize(join(HERE, "drawings", `${id}.png`));
  return [id, { ...d, w, h, file: `drawings/${id}.png` }];
}));
const unknown = R.items.filter((item) => moduleOf(item.name) === "other").map((item) => item.name);
if (unknown.length) console.warn("items with no module:", unknown.join(", "));
const RIG = rigScene({ C, passes: PASSES, rollR: ROLL_R });
const tagged = (list) => list.map((part) => ({ ...part, mod: moduleOf(part.name) }));
const scene3d = { stand: tagged(SCENE), rig: { ...RIG, parts: tagged(RIG.parts) }, travel: TRAVEL, hi: ZT_HI };
const APP = readFileSync(join(HERE, "app.js"), "utf8")
  .replace("__DATA__", JSON.stringify({ ...DATA, modules: MODULES, drawings, scene3d }))
  .replace("__BELLOWS__", bellowsSvg.toString());
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const modButtons = MODULES.map((mod, i) => `<button type="button" class="bd-mod" data-mod="${mod.id}" aria-pressed="false"><span class="bd-mod-num">${String(i + 1).padStart(2, "0")}</span><span class="bd-mod-name">${esc(mod.name)}</span><span class="bd-mod-dwg">${esc(mod.dwg)}</span></button>`).join("");
const appBody = `
<header class="bd-head">
  <div><p class="bd-kicker">Nucor-Yamato NYS1 · BD2 breakdown mill · Kawasaki 1987</p><h1>Top roll balance: model and drawings</h1></div>
  <div class="bd-actions"><button type="button" class="bd-btn" data-theme-toggle>Dark</button><button type="button" class="bd-btn bd-btn-strong" data-export>Export notes</button></div>
</header>
<main class="bd-app">
  <section class="bd-left" aria-label="Model">
    <div class="iso-plate bd-plate">
      <div class="bd-viewtabs" role="tablist" aria-label="View"><button type="button" role="tab" data-view-tab="figure" aria-selected="true">Figure</button><button type="button" role="tab" data-view-tab="3d" aria-selected="false">3D</button></div>
      <div class="iso-plate-corners" aria-hidden="true"><span class="iso-plate-corner" data-corner="title" data-fig-title>BD2 · top roll balance</span><span class="iso-plate-corner" data-corner="hint" data-hint>Hover or tap a part</span><span class="iso-plate-corner" data-corner="readout" data-readout>gap ${gapOf(ZT_HI).toFixed(0)} mm · ram ${ramOf(ZT_HI).toFixed(0)} mm out</span></div>
      <div class="iso-stage bd-stage" tabindex="0" role="group" aria-label="BD2 top roll balance model. Hover or click a part to open its module; left and right arrows step through the modules, up and down arrows move the screwdowns.">${svg}</div>
      <div class="bd-3d" data-3d hidden>
        <canvas data-3d-canvas tabindex="0" aria-label="3D model. Drag to orbit, right-drag or shift-drag to pan, click then scroll or pinch to zoom. Click a part to open its module."></canvas>
        <div class="bd-3d-bar" role="group" aria-label="Camera views"><button type="button" data-preset="iso" aria-pressed="true">Iso</button><button type="button" data-preset="front" aria-pressed="false" title="Looking along the rolling direction, work side left (as 107-400A)">Front</button><button type="button" data-preset="side" aria-pressed="false" title="From the drive side (as View B)">Side</button><button type="button" data-preset="plan" aria-pressed="false">Plan</button><button type="button" data-preset="isods" aria-pressed="false">Iso DS</button><button type="button" data-proj aria-pressed="false">Orthographic</button><button type="button" data-zoom-out aria-label="Zoom out">−</button><button type="button" data-zoom-in aria-label="Zoom in">+</button></div>
        <p class="bd-3d-status" data-3d-status aria-live="polite"></p>
      </div>
    </div>
    <div class="bd-controls">
      <label class="bd-gap"><span data-gap-label>Roll gap</span><input type="range" min="20" max="259" step="1" value="259" data-gap><output data-gap-out>259 mm</output></label>
      <button type="button" class="bd-btn" data-tour aria-pressed="true">Pass schedule</button>
      <button type="button" class="bd-btn" data-solo aria-pressed="false">Solo</button>
    </div>
    <nav class="bd-mods" aria-label="Modules">${modButtons}</nav>
  </section>
  <section class="bd-right" aria-label="Module and drawings" data-panel>
    <div class="bd-modhead"><span class="bd-num" data-p-num></span><div><h2 data-p-name></h2><p class="bd-dwgno" data-p-dwg></p></div></div>
    <p class="bd-summary" data-p-summary></p>
    <dl class="bd-facts" data-p-facts></dl>
    <div class="dv">
      <div class="dv-bar"><div class="dv-tabs" role="tablist" aria-label="Drawings for this module" data-dv-tabs></div><div class="dv-zoom"><button type="button" data-dv-fit>Fit</button><button type="button" data-dv-out aria-label="Zoom out">−</button><button type="button" data-dv-in aria-label="Zoom in">+</button><a data-dv-open target="_blank" rel="noopener">Sheet ↗</a></div></div>
      <div class="dv-views" data-dv-views></div>
      <div class="dv-port" data-dv-port tabindex="0" aria-label="Drawing viewer. Drag to pan, scroll or use plus and minus to zoom, 0 or double-click to fit."><div class="dv-sheet" data-dv-sheet><img alt="" draggable="false" data-dv-img><svg class="dv-marks" data-dv-marks preserveAspectRatio="none"></svg></div><div class="dv-caption" data-dv-caption></div></div>
    </div>
    <h3>Model vs drawing <span class="bd-count" data-p-count></span></h3>
    <div class="bd-tablewrap"><table class="bd-cmp"><thead><tr><th>Dimension</th><th>Drawing</th><th>Model</th><th>Status</th></tr></thead><tbody data-p-rows></tbody></table></div>
    <h3>How the model reads it</h3>
    <p class="bd-reading" data-p-reading></p>
    <h3>Your notes</h3>
    <textarea class="bd-notes" data-p-notes placeholder="What you see on the drawing, questions for maintenance, measurements from the mill…"></textarea>
    <p class="bd-saved" data-p-saved aria-live="polite"></p>
  </section>
</main>`;
const appCss = readFileSync(join(HERE, "app.css"), "utf8");
const appPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BD2 roll balance · model and drawings</title><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script><style>${k.ISO_CSS}${appCss}</style></head><body class="iso" data-theme="light">${appBody}<script type="module">${(kitScript() + APP).replace(/<\/(script)/gi, "<\\/$1")}</script></body></html>`;
writeFileSync(join(HERE, "index.html"), appPage);
console.log("wrote index.html", `${(appPage.length / 1024).toFixed(0)} KB`);

A.auditOrExit(R, P, {});
