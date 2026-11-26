const D = __DATA__;
const P = D.P;
const BELLOWS = D.bellows;
const bellowsSvg = __BELLOWS__;
const KIT = { solidSvg, cylinder };
const stage = document.querySelector(".bd-stage");
const svg = stage.querySelector("svg");
const layer = svg.querySelector(".bd-stand");
const bellowsEl = layer.querySelector('[data-part="bellows"]');
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const TRAVEL = D.hi - D.lo;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const gapOf = (zt) => zt - D.rollR - D.crown;
const ztOfGap = (gap) => gap + D.rollR + D.crown;
const ramOf = (zt) => 550 - (D.hi - zt);

const nodes = [...layer.querySelectorAll(":scope > .it")].map((el) => ({
  el,
  key: Number(el.dataset.k),
  m: el.dataset.m.split(",").map(Number),
  sl: Number(el.dataset.sl),
  hold: Boolean(el.querySelector("[data-hold]")),
  shown: "",
}));
let order = nodes.map((_, index) => index);

// state: top roll centreline (mm above the pass line), eased toward the screws' target
const roll = { x: D.hi, v: 0 };
let target = D.hi;
let lastBellows = NaN;

function place() {
  const s = (D.hi - roll.x) / TRAVEL;
  for (const node of nodes) {
    const [mx, my, mz] = node.m;
    const tx = (D.EX[0] * mx + D.EY[0] * my + D.EZ[0] * mz) * s;
    const ty = (D.EX[1] * mx + D.EY[1] * my + D.EZ[1] * mz) * s;
    const moving = Math.abs(tx) > 0.004 || Math.abs(ty) > 0.004;
    const text = moving ? `translate(${tx.toFixed(2)} ${ty.toFixed(2)})` : "";
    if (text === node.shown) continue;
    node.shown = text;
    if (text) node.el.setAttribute("transform", text);
    else node.el.removeAttribute("transform");
    if (node.hold) holdStill(node.el, moving ? [tx, ty] : [0, 0]);
  }
  const next = nodes.map((_, index) => index).sort((a, b) => nodes[a].key + nodes[a].sl * s - (nodes[b].key + nodes[b].sl * s));
  if (next.some((index, i) => index !== order[i])) {
    const fragment = document.createDocumentFragment();
    for (const index of next) fragment.appendChild(nodes[index].el);
    layer.appendChild(fragment);
    order = next;
  }
  const top = BELLOWS.top - (D.hi - roll.x);
  if (Math.abs(top - lastBellows) > 0.2) {
    bellowsEl.innerHTML = bellowsSvg(top, KIT);
    lastBellows = top;
  }
  const gap = gapOf(roll.x);
  const text = `gap ${Math.round(gap)} mm · ram ${Math.round(ramOf(roll.x))} mm out${Math.abs(roll.x - D.w24) < 1.5 ? " · W24×12" : ""}`;
  if (readout.textContent !== text) readout.textContent = text;
}

function describe() {
  stage.setAttribute("aria-valuenow", String(Math.round(gapOf(target))));
  stage.setAttribute("aria-valuetext", `Roll gap ${Math.round(gapOf(target))} millimetres, ram ${Math.round(ramOf(target))} millimetres out`);
}

// heavy machine: critically damped, about half a second
function settleRoll(dt, calm) {
  if (calm) {
    roll.x = target;
    roll.v = 0;
    return false;
  }
  const w = 1 / 0.42;
  for (let i = 0; i < 4; i++) {
    const h = dt / 4;
    roll.v += (w * w * (target - roll.x) - 2 * w * roll.v) * h;
    roll.x += roll.v * h;
  }
  if (Math.abs(target - roll.x) < 0.05 && Math.abs(roll.v) < 0.05) {
    roll.x = target;
    roll.v = 0;
    return false;
  }
  return true;
}

// idle tour: a reversing pass schedule closing the gap, then roll-back for the next bloom
const STOPS = D.tour.map(ztOfGap);
const DWELL = 2.4;
let touring = !still.matches;
let clock = 0;
let frame = 0;
let last = 0;
let visible = false;
let idleTimer = 0;
const tourAt = (t) => STOPS[Math.floor(t / DWELL) % STOPS.length];

function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) {
    clock += dt;
    const next = tourAt(clock);
    if (next !== target) {
      target = next;
      describe();
    }
  }
  const moving = settleRoll(dt, calm);
  place();
  frame = visible && (moving || touring) ? requestAnimationFrame(tick) : 0;
}
const run = () => {
  if (!frame && visible) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
};
function steer(zt) {
  touring = false;
  target = clamp(zt, D.lo, D.hi);
  describe();
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    touring = !still.matches;
    clock = 0;
    run();
  }, 3600);
  run();
}

new IntersectionObserver((entries) => {
  visible = entries[entries.length - 1].isIntersecting;
  if (visible) run();
}, { rootMargin: "120px 0px" }).observe(stage);

// hover: the pointer's height over the middle of the figure sets the screws
stage.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const box = svg.getBoundingClientRect();
  const share = clamp(((event.clientY - box.top) / box.height - 0.3) / 0.4, 0, 1);
  steer(D.hi - share * TRAVEL);
});
// tap or click: step to the next pass in the schedule
stage.addEventListener("click", () => {
  const here = STOPS.reduce((best, stop, index) => (Math.abs(stop - target) < Math.abs(STOPS[best] - target) ? index : best), 0);
  steer(STOPS[(here + 1) % STOPS.length]);
});
stage.addEventListener("keydown", (event) => {
  const step = event.shiftKey ? 50 : 10;
  let to = null;
  if (event.key === "ArrowUp" || event.key === "ArrowRight") to = target + step;
  if (event.key === "ArrowDown" || event.key === "ArrowLeft") to = target - step;
  if (event.key === "Home") to = D.hi;
  if (event.key === "End") to = D.lo;
  if (to === null) return;
  event.preventDefault();
  steer(to);
});
if (still.matches) touring = false;
describe();
place();
