// SES 20247A-1000 roll-set lifting rig ("50 ton backup roll lifting rig"), with a BD2 top
// roll set on saddles under it. Drawn in inches by SES; everything here is mm (IN = 25.4).
// Scene frame: floor at z = 0, x along the roll axis, y across the chocks.
// Parts are scene records for the 3D view: box, prism (any simple polygon), cyl, hole, hook.

const IN = 25.4;
const i = (v) => v * IN;

export function rigScene({ C = 1640, chock = { half: 825, below: 425, above: 745, axial: 350 }, passes, rollR = 660.5 } = {}) {
  const parts = [];
  const add = (part) => (parts.push(part), part);
  const SADDLE = 400;
  const AXIS = SADDLE + chock.below; // roll centreline
  const CHOCK_TOP = AXIS + chock.above;
  const HOLE_Z = SADDLE + 663; // lift hole above chock bottom, scaled from the 1000 end view
  const FINGER = (0.83 + 2.83) / 2; // finger centre above the ear pivot, in
  const EAR_Z = HOLE_Z - i(FINGER); // ear pivots when engaged
  const fy = (y0) => ({ o: [0, y0, 0], a: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1] });
  const fx = (x0) => ({ o: [x0, 0, 0], a: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] });

  // ---- bay: floor and saddles (static)
  add({ t: "box", name: "bay.floor", min: [-2900, -1900, -150], max: [2900, 1900, 0], tone: "lo" });
  for (const c of [-C, C]) add({ t: "box", name: "bay.saddle", min: [c - 300, -600, 0], max: [c + 300, 600, SADDLE], tone: "lo" });

  // ---- roll set (group "set"): two chocks and the 52 in roll
  const set = { group: "set" };
  for (const c of [-C, C]) {
    add({ t: "box", name: "rigset.chock", min: [c - chock.axial, -chock.half, SADDLE], max: [c + chock.axial, chock.half, CHOCK_TOP], tone: "mid", ...set });
    for (const s of [-1, 1]) add({ t: "hole", name: "rigset.hole", o: [c, s * chock.half, HOLE_Z], n: [0, s, 0], r: i(5.71) / 2, ...set });
    const side = Math.sign(c);
    add({ t: "cyl", name: "rigset.seal", F: fx(0), o: [0, 0, AXIS], s0: side < 0 ? -1290 : 1270, s1: side < 0 ? -1270 : 1290, r: 520, tone: "mid", ...set });
    add({ t: "cyl", name: "rigset.neck", F: fx(0), o: [0, 0, AXIS], s0: side < 0 ? -1270 : 1250, s1: side < 0 ? -1250 : 1270, r: 400, tone: "mid", ...set });
  }
  for (const [x0, x1, r] of passes) add({ t: "cyl", name: "rigset.barrel", F: fx(0), o: [0, 0, AXIS], s0: x0, s1: x1, r, tone: "mid", ...set });

  // ---- rig (group "rig"), built with the ear pivots at z = 0 and lifted to EAR_Z
  const rig = { group: "rig" };
  const XP = i(129.13) / 2; // lifting-ear centreline, = 1640
  const PL = i(2.5);
  // end frames: arch plates at the chock centrelines
  const arch = [[-45.95, 11.13], [-45.95, 33.0], [-28.5, 66.5], [-25.5, 69.13], [25.5, 69.13], [28.5, 66.5], [45.95, 33.0], [45.95, 11.13], [33.95, 11.13], [33.95, 34.4], [24.0, 55.3], [21.0, 57.13], [-21.0, 57.13], [-24.0, 55.3], [-33.95, 34.4], [-33.95, 11.13]].map(([y, z]) => [i(y), i(z)]);
  for (const s of [-1, 1]) add({ t: "prism", name: "rig.frame", F: fx(s * XP - PL / 2), poly: arch, s0: 0, s1: PL, tone: "hi", ...rig });
  // W14x74 beams under the arch tops
  const W = { d: 14.17, bf: 10.07, tf: 0.785, tw: 0.45 };
  const L = i(135.63) / 2;
  for (const s of [-1, 1]) {
    const yc = i(s * 12.56);
    const top = i(57.13);
    const bot = top - i(W.d);
    add({ t: "box", name: "rig.beam", min: [-L, yc - i(W.bf / 2), top - i(W.tf)], max: [L, yc + i(W.bf / 2), top], tone: "hi", ...rig });
    add({ t: "box", name: "rig.beam", min: [-L, yc - i(W.tw / 2), bot + i(W.tf)], max: [L, yc + i(W.tw / 2), top - i(W.tf)], tone: "hi", ...rig });
    add({ t: "box", name: "rig.beam", min: [-L, yc - i(W.bf / 2), bot], max: [L, yc + i(W.bf / 2), bot + i(W.tf)], tone: "hi", ...rig });
    // Ø4.50 round ties along the legs
    add({ t: "cyl", name: "rig.tie", F: fx(0), o: [0, i(s * 39.45), i(57.13 - 25.06)], s0: -(XP - PL / 2), s1: XP - PL / 2, r: i(2.25), tone: "hi", ...rig });
  }
  // lift lugs and the Ø5 lift pin
  const lug = [];
  lug.push([i(-6), i(43.0)], [i(6), i(43.0)]);
  for (let k = 0; k <= 16; k++) {
    const a = (k / 16) * Math.PI;
    lug.push([i(6 * Math.cos(a)), i(83.62 + 6 * Math.sin(a))]);
  }
  for (const s of [-1, 1]) add({ t: "prism", name: "rig.lug", F: fx(s > 0 ? i(4.25) : i(-6.75)), poly: lug, s0: 0, s1: i(2.5), tone: "hi", ...rig });
  add({ t: "cyl", name: "rig.liftpin", F: fx(0), o: [0, 0, i(83.62)], s0: i(-7.75), s1: i(7.75), r: i(2.5), tone: "hi", ...rig });
  add({ t: "box", name: "rig.keeper", min: [i(6.75), i(-2.75), i(83.62 - 3.4)], max: [i(7.25), i(2.75), i(83.62 - 2.6)], tone: "mid", ...rig });

  // clevises, pins and lifting ears at the four leg feet
  const ear = [];
  {
    // ear outline about its pivot: s along the finger, t up (20247A-4000)
    const pts = [[5.25, 3.13], [6.0, 2.83], [10.0, 2.83], [10.0, 0.83], [4.48, -1.83], [4.48, -3.12], [1.0, -3.12], [1.0, -2.9]];
    for (let k = 0; k <= 20; k++) {
      const a = -Math.PI / 2 - (k / 20) * Math.PI;
      pts.push([3.13 * Math.cos(a), 3.13 * Math.sin(a)]);
    }
    pts.push([0, 3.13]);
    ear.push(...pts.map(([s, t]) => [i(s), i(t)]));
  }
  const ears = [];
  let n = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx * XP;
      const yc = sy * i(39.95);
      const clevis = [];
      clevis.push([yc - i(6), i(-10)], [yc + i(6), i(-10)]);
      for (let k = 0; k <= 12; k++) {
        const a = (k / 12) * Math.PI;
        clevis.push([yc + i(6 * Math.cos(a)), i(20 + 6 * Math.sin(a))]);
      }
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? x - i(1.5 + 1.75) : x + i(1.5);
        add({ t: "prism", name: "rig.clevis", F: fx(x0), poly: clevis, s0: 0, s1: i(1.75), tone: "hi", ...rig });
      }
      add({ t: "box", name: "rig.stop", min: [x - i(1.5), yc + sy * i(2.0) - (sy > 0 ? 0 : i(3.95)), i(-10)], max: [x + i(1.5), yc + sy * i(2.0) + (sy > 0 ? i(3.95) : 0), i(-8.5)], tone: "mid", ...rig });
      add({ t: "cyl", name: "rig.earpin", F: fx(0), o: [0, yc, 0], s0: x - i(3.25 + 0.6), s1: x + i(3.25 + 0.6), r: i(1.75), tone: "mid", ...rig });
      add({ t: "box", name: "rig.keeper", min: [sx > 0 ? x + i(3.25) : x - i(3.25 + 0.4), yc - i(2.2), i(-2.6)], max: [sx > 0 ? x + i(3.25 + 0.4) : x - i(3.25), yc + i(2.2), i(-1.8)], tone: "mid", ...rig });
      // the ear: finger points at the chock (s = -sy·y), t up; it turns about +x through the pivot
      const index = n++;
      ears.push({ o: [x, yc, 0], open: sy > 0 ? -Math.PI / 2 : Math.PI / 2 });
      add({ t: "prism", name: "rig.ear", ear: index, F: { o: [x - i(1.44), yc, 0], a: [1, 0, 0], u: [0, -sy, 0], v: [0, 0, 1] }, poly: ear, s0: 0, s1: i(2.88), tone: "hi", lit: true, ...rig });
    }
  }
  // crane hook through the lift pin, block and falls
  add({ t: "hook", name: "rig.hook", o: [0, 0, i(84.12)], R: i(5.0), r: i(2.0), tone: "mid", ...rig });
  add({ t: "cyl", name: "rig.hookshank", F: { o: [0, 0, 0], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, o: [0, 0, 0], s0: i(84.12 + 5.0 + 1.5), s1: i(84.12 + 5 + 16), r: i(1.6), tone: "mid", ...rig });
  add({ t: "box", name: "rig.hookblock", min: [i(-9), i(-6), i(84.12 + 5 + 16)], max: [i(9), i(6), i(84.12 + 5 + 40)], tone: "mid", ...rig });
  for (const s of [-1, 1]) add({ t: "cyl", name: "rig.rope", F: { o: [0, 0, 0], a: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, o: [i(s * 5), 0, 0], s0: i(84.12 + 5 + 40), s1: i(84.12 + 5 + 40) + 1100, r: i(0.6), tone: "lo", ...rig });

  const bounds = { min: [-2900, -1900, -150], max: [2900, 1900, EAR_Z + i(84.12 + 45) + 1100] };
  return { parts, ears, EAR_Z, HOLE_Z, open: 700, lift: 300, bounds, weight: { short: [43.46, 43.63] } };
}
