const D = __DATA__;
const P = D.P;
const BELLOWS = D.bellows;
const bellowsSvg = __BELLOWS__;
const KIT = { solidSvg, cylinder };
const MODULES = D.modules;
const DRAWINGS = D.drawings;
const MOD = Object.fromEntries(MODULES.map((mod, index) => [mod.id, { ...mod, num: String(index + 1).padStart(2, "0") }]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (v) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 1 }) : v ?? "—");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const store = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
};

// ---------------- model: motion ----------------
const stage = $(".bd-stage");
const svg = $("svg", stage);
const layer = $(".bd-stand", svg);
const bellowsEl = $('[data-part="bellows"]', layer);
const readout = $("[data-readout]");
const figTitle = $("[data-fig-title]");
const gapInput = $("[data-gap]");
const gapOut = $("[data-gap-out]");
const tourBtn = $("[data-tour]");
const soloBtn = $("[data-solo]");
const TRAVEL = D.hi - D.lo;
const gapOf = (zt) => zt - D.rollR - D.crown;
const ztOfGap = (gap) => gap + D.rollR + D.crown;
const ramOf = (zt) => 550 - (D.hi - zt);

const nodes = $$(":scope > .it", layer).map((el) => ({
  el,
  mod: el.dataset.mod,
  key: Number(el.dataset.k),
  m: el.dataset.m.split(",").map(Number),
  sl: Number(el.dataset.sl),
  hold: Boolean(el.querySelector("[data-hold]")),
  shown: "",
}));
let order = nodes.map((_, index) => index);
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
  const gap = Math.round(gapOf(roll.x));
  const text = `gap ${gap} mm · ram ${Math.round(ramOf(roll.x))} mm out${Math.abs(roll.x - D.w24) < 1.5 ? " · W24×12" : ""}`;
  if (readout.textContent !== text) readout.textContent = text;
}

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

const STOPS = D.tour.map(ztOfGap);
const DWELL = 2.4;
let touring = !still.matches;
let clock = 0;
let frame = 0;
let last = 0;
let visible = false;
const tourAt = (t) => STOPS[Math.floor(t / DWELL) % STOPS.length];

function syncGapControl() {
  if (sceneName === "rig") {
    gapInput.value = String(Math.round(seqTarget * 100));
    gapOut.textContent = ["parked", "lowered", "ears in", "lifted"][Math.round(seqTarget)] ?? "";
    gapInput.setAttribute("aria-valuetext", rigText(seqTarget));
    return;
  }
  const gap = Math.round(gapOf(target));
  gapInput.value = String(gap);
  gapOut.textContent = `${gap} mm`;
  gapInput.setAttribute("aria-valuetext", `${gap} millimetres, ram ${Math.round(ramOf(target))} millimetres out`);
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (touring) {
    clock += dt;
    if (sceneName === "rig") {
      const next = SEQ_STOPS[Math.floor(clock / SEQ_DWELL) % SEQ_STOPS.length];
      if (next !== seqTarget) {
        seqTarget = next;
        syncGapControl();
      }
    } else {
      const next = tourAt(clock);
      if (next !== target) {
        target = next;
        syncGapControl();
      }
    }
  }
  let moving = settleRoll(dt, still.matches);
  moving = settleSeq(dt, still.matches) || moving;
  if (viewMode === "figure") place();
  else writeReadout();
  frame = visible && (moving || touring) ? requestAnimationFrame(tick) : 0;
}

// ---------------- lifting-rig sequence: 0 parked up, 1 lowered, 2 ears in, 3 lifted ----------------
const RIG = D.scene3d.rig;
const SEQ_STOPS = [0, 1, 2, 3, 3, 0];
const SEQ_DWELL = 2.6;
const seq = { x: 0, v: 0 };
let seqTarget = 0;
function settleSeq(dt, calm) {
  if (calm) {
    seq.x = seqTarget;
    seq.v = 0;
    return false;
  }
  const w = 1 / 0.5;
  for (let i = 0; i < 4; i++) {
    const h = dt / 4;
    seq.v += (w * w * (seqTarget - seq.x) - 2 * w * seq.v) * h;
    seq.x += seq.v * h;
  }
  if (Math.abs(seqTarget - seq.x) < 0.002 && Math.abs(seq.v) < 0.002) {
    seq.x = seqTarget;
    seq.v = 0;
    return false;
  }
  return true;
}
function steerSeq(q) {
  setTour(false);
  seqTarget = clamp(q, 0, 3);
  syncGapControl();
  run();
}
function rigPose(q) {
  const lower = clamp(q, 0, 1);
  const swing = clamp(q - 1, 0, 1);
  const lift = clamp(q - 2, 0, 1);
  return { rigZ: RIG.EAR_Z + RIG.open * (1 - lower) + RIG.lift * lift, setZ: RIG.lift * lift, ear: 1 - swing };
}
function rigText(q) {
  if (q < 0.995) return `lowering · ears up · ${Math.round(RIG.open * (1 - q))} mm to go`;
  if (q < 1.995) return `ears swinging into the chock holes · ${Math.round((q - 1) * 90)}°`;
  if (q < 2.005) return "ears engaged · 4 × Ø5.71 in holes";
  return `lifting ${Math.round(RIG.lift * (q - 2))} mm · roll set ≈ ${RIG.weight.short[0]} short tons on a 50 t rig`;
}
function writeReadout() {
  const text = sceneName === "rig" ? rigText(seq.x) : `gap ${Math.round(gapOf(roll.x))} mm · ram ${Math.round(ramOf(roll.x))} mm out${Math.abs(roll.x - D.w24) < 1.5 ? " · W24×12" : ""}`;
  if (readout.textContent !== text) readout.textContent = text;
}
const run = () => {
  if (!frame && visible) {
    last = 0;
    frame = requestAnimationFrame(tick);
  }
};
function setTour(on) {
  touring = on && !still.matches;
  clock = 0;
  tourBtn.setAttribute("aria-pressed", String(touring));
  run();
}
function steer(zt) {
  setTour(false);
  target = clamp(zt, D.lo, D.hi);
  syncGapControl();
  run();
}
new IntersectionObserver((entries) => {
  visible = entries[entries.length - 1].isIntersecting;
  if (visible) run();
}, { rootMargin: "120px 0px" }).observe($(".bd-plate"));
gapInput.addEventListener("input", () => {
  if (sceneName === "rig") steerSeq(Number(gapInput.value) / 100);
  else steer(ztOfGap(Number(gapInput.value)));
});
tourBtn.addEventListener("click", () => setTour(!touring));

// ---------------- selection ----------------
let selected = null;
let hovered = null;
let solo = false;
const modButtons = $$(".bd-mod");

function applyFocus() {
  const on = hovered ?? selected;
  for (const node of nodes) node.el.toggleAttribute("data-on", node.mod === on);
  layer.toggleAttribute("data-solo", solo);
  for (const button of modButtons) {
    button.toggleAttribute("data-on", button.dataset.mod === on);
    button.setAttribute("aria-pressed", String(button.dataset.mod === selected));
  }
  for (const rect of $$("rect[data-mod]", marksEl)) rect.toggleAttribute("data-on", rect.dataset.mod === on);
  figTitle.textContent = on ? `${MOD[on].num} · ${MOD[on].name}` : "BD2 · top roll balance";
  three.highlight(on, solo);
}
function hover(mod) {
  if (mod && !MOD[mod]) mod = null;
  if (mod === hovered) return;
  hovered = mod;
  applyFocus();
}
stage.addEventListener("pointerover", (event) => {
  const item = event.target.closest?.(".it");
  hover(item ? item.dataset.mod : null);
});
stage.addEventListener("pointerleave", () => hover(null));
stage.addEventListener("click", (event) => {
  const item = event.target.closest?.(".it");
  if (item) select(item.dataset.mod);
});
stage.addEventListener("keydown", (event) => {
  const ids = MODULES.map((mod) => mod.id);
  const here = ids.indexOf(selected);
  if (event.key === "ArrowRight") select(ids[(here + 1) % ids.length]);
  else if (event.key === "ArrowLeft") select(ids[(here - 1 + ids.length) % ids.length]);
  else if (event.key === "ArrowUp") sceneName === "rig" ? steerSeq(Math.round(seqTarget) + 1) : steer(target + (event.shiftKey ? 50 : 10));
  else if (event.key === "ArrowDown") sceneName === "rig" ? steerSeq(Math.round(seqTarget) - 1) : steer(target - (event.shiftKey ? 50 : 10));
  else if (event.key === "Escape") setSolo(false);
  else return;
  event.preventDefault();
});
for (const button of modButtons) {
  button.addEventListener("click", () => select(button.dataset.mod));
  button.addEventListener("pointerenter", () => hover(button.dataset.mod));
  button.addEventListener("pointerleave", () => hover(null));
}
function setSolo(on) {
  solo = on;
  soloBtn.setAttribute("aria-pressed", String(solo));
  applyFocus();
}
soloBtn.addEventListener("click", () => setSolo(!solo));

// ---------------- comparison ----------------
// TODO (parked, open for later): decide when a drawing value and a model value count as a match.
function statusOf(row) {
  if (row.kind === "assumed" || row.dwg == null) return "assumed";
  if (row.kind === "info" || row.model == null) return "info";
  return "unrated";
}
const STATUS_LABEL = { match: "match", differs: "differs", assumed: "assumed", info: "drawing only", unrated: "not rated" };
const unitOf = (row) => (typeof row.dwg === "number" || typeof row.model === "number" ? row.unit ?? "mm" : "");

// ---------------- panel ----------------
const panel = $("[data-panel]");
const notesEl = $("[data-p-notes]", panel);
const savedEl = $("[data-p-saved]", panel);
const noteKey = (id) => `bd2-balance-notes:${id}`;

function renderPanel(id) {
  const mod = MOD[id];
  $("[data-p-num]", panel).textContent = mod.num;
  $("[data-p-name]", panel).textContent = mod.name;
  $("[data-p-dwg]", panel).textContent = mod.dwg === "—" ? "No drawing" : `Drawing ${mod.dwg}`;
  $("[data-p-summary]", panel).textContent = mod.summary;
  $("[data-p-facts]", panel).innerHTML = mod.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  const rows = mod.rows.map((row) => ({ row, status: statusOf(row) }));
  $("[data-p-rows]", panel).innerHTML = rows
    .map(({ row, status }) => {
      const unit = unitOf(row);
      return `<tr><td>${esc(row.what)}${row.src ? `<span class="bd-src">${esc(row.src)}</span>` : ""}${row.note ? `<span class="bd-note">${esc(row.note)}</span>` : ""}</td><td class="bd-num-cell">${esc(fmt(row.dwg))}${row.dwg != null && unit && typeof row.dwg === "number" ? ` <span class="bd-unit">${unit}</span>` : ""}</td><td class="bd-num-cell">${esc(fmt(row.model))}${row.model != null && unit && typeof row.model === "number" ? ` <span class="bd-unit">${unit}</span>` : ""}</td><td><span class="bd-chip" data-status="${status}">${STATUS_LABEL[status]}</span></td></tr>`;
    })
    .join("");
  const counts = rows.reduce((acc, { status }) => ((acc[status] = (acc[status] ?? 0) + 1), acc), {});
  $("[data-p-count]", panel).textContent = Object.entries(counts).map(([status, n]) => `${n} ${STATUS_LABEL[status]}`).join(" · ");
  $("[data-p-reading]", panel).textContent = mod.reading;
  notesEl.value = store.get(noteKey(id)) ?? "";
  savedEl.textContent = notesEl.value ? "Saved in this browser" : "";
  notesEl.setAttribute("aria-label", `Your notes on ${mod.name}`);
}

let saveTimer = 0;
notesEl.addEventListener("input", () => {
  const id = selected;
  savedEl.textContent = "Saving…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    savedEl.textContent = store.set(noteKey(id), notesEl.value) ? "Saved in this browser" : "Could not save here; use Export notes to keep them";
  }, 400);
});

function select(id, { drawing } = {}) {
  if (!MOD[id]) return;
  const same = id === selected;
  selected = id;
  setScene(MOD[id].scene ?? "stand");
  if (!same) renderPanel(id);
  const wanted = drawing ?? (MOD[id].drawings.includes(dv.id) ? dv.id : MOD[id].drawings[0]);
  renderTabs(id, wanted);
  if (wanted !== dv.id) showDrawing(wanted);
  else renderMarks();
  applyFocus();
  try {
    history.replaceState(null, "", `#${id}`);
  } catch {}
}

// ---------------- drawing viewer ----------------
const port = $("[data-dv-port]");
const sheet = $("[data-dv-sheet]");
const img = $("[data-dv-img]");
const marksEl = $("[data-dv-marks]");
const tabsEl = $("[data-dv-tabs]");
const viewsEl = $("[data-dv-views]");
const openLink = $("[data-dv-open]");
const caption = $("[data-dv-caption]");
const dv = { id: null, s: 1, tx: 0, ty: 0, w: 1, h: 1, fit: 1 };

function renderTabs(modId, active) {
  tabsEl.innerHTML = MOD[modId].drawings
    .map((id) => `<button type="button" role="tab" class="dv-tab" data-dwg="${id}" aria-selected="${id === active}"><span class="dv-tab-no">${id}</span><span class="dv-tab-title">${esc(DRAWINGS[id].title.split(" · ").pop())}</span></button>`)
    .join("");
}
tabsEl.addEventListener("click", (event) => {
  const tab = event.target.closest(".dv-tab");
  if (!tab) return;
  $$(".dv-tab", tabsEl).forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
  showDrawing(tab.dataset.dwg);
});

function setTransform(animate) {
  sheet.style.transition = animate && !still.matches ? "transform 480ms cubic-bezier(.32,.72,0,1)" : "none";
  sheet.style.transform = `translate(${dv.tx}px, ${dv.ty}px) scale(${dv.s})`;
  marksEl.style.setProperty("--k", String(1 / dv.s));
}
function fitRect([x0, y0, x1, y1], animate = true) {
  const pw = port.clientWidth;
  const ph = port.clientHeight;
  const rw = (x1 - x0) * dv.w;
  const rh = (y1 - y0) * dv.h;
  dv.s = Math.min(pw / rw, ph / rh) * 0.94;
  dv.tx = pw / 2 - ((x0 + x1) / 2) * dv.w * dv.s;
  dv.ty = ph / 2 - ((y0 + y1) / 2) * dv.h * dv.s;
  setTransform(animate);
}
function showDrawing(id) {
  const d = DRAWINGS[id];
  dv.id = id;
  dv.w = d.w;
  dv.h = d.h;
  sheet.style.width = `${d.w}px`;
  sheet.style.height = `${d.h}px`;
  img.src = d.file;
  img.alt = `Drawing ${id} ${d.rev}, ${d.title}`;
  marksEl.setAttribute("viewBox", `0 0 ${d.w} ${d.h}`);
  openLink.href = d.file;
  caption.textContent = `${id} ${d.rev} · ${d.title} · click, then scroll to zoom`;
  const views = [{ name: "Full sheet", r: [0, 0, 1, 1] }, ...d.views];
  viewsEl.innerHTML = views.map((view, index) => `<button type="button" class="dv-view" data-view="${index}">${esc(view.name)}</button>`).join("");
  viewsEl.views = views;
  renderMarks();
  const first = d.marks.find((mark) => mark.mod === selected);
  fitRect(first ? pad(first.r, 0.25) : [0, 0, 1, 1], false);
}
const pad = ([x0, y0, x1, y1], by) => {
  const w = x1 - x0;
  const h = y1 - y0;
  return [clamp(x0 - w * by, 0, 1), clamp(y0 - h * by, 0, 1), clamp(x1 + w * by, 0, 1), clamp(y1 + h * by, 0, 1)];
};
function renderMarks() {
  if (!dv.id) return;
  const d = DRAWINGS[dv.id];
  marksEl.innerHTML = d.marks
    .map(({ mod, r: [x0, y0, x1, y1] }) => `<rect data-mod="${mod}" x="${x0 * d.w}" y="${y0 * d.h}" width="${(x1 - x0) * d.w}" height="${(y1 - y0) * d.h}" rx="${12}"><title>${esc(MOD[mod]?.name ?? mod)}</title></rect>`)
    .join("");
  applyFocus();
}
viewsEl.addEventListener("click", (event) => {
  const button = event.target.closest(".dv-view");
  if (button) fitRect(viewsEl.views[Number(button.dataset.view)].r);
});
marksEl.addEventListener("pointerover", (event) => {
  const rect = event.target.closest("rect[data-mod]");
  hover(rect ? rect.dataset.mod : null);
});
marksEl.addEventListener("pointerleave", () => hover(null));
let dragged = false;
marksEl.addEventListener("click", (event) => {
  const rect = event.target.closest("rect[data-mod]");
  if (rect && !dragged && rect.dataset.mod !== selected) select(rect.dataset.mod, { drawing: dv.id });
});

function zoomAt(px, py, factor, animate = false) {
  const fit = Math.min(port.clientWidth / dv.w, port.clientHeight / dv.h);
  const s = clamp(dv.s * factor, fit * 0.6, 3);
  dv.tx = px - ((px - dv.tx) * s) / dv.s;
  dv.ty = py - ((py - dv.ty) * s) / dv.s;
  dv.s = s;
  setTransform(animate);
}
// plain scroll zooms only once the viewer has been clicked; ctrl/cmd + scroll and pinch always zoom
port.addEventListener("wheel", (event) => {
  if (!(event.ctrlKey || event.metaKey || document.activeElement === port)) return;
  event.preventDefault();
  const box = port.getBoundingClientRect();
  zoomAt(event.clientX - box.left, event.clientY - box.top, Math.exp(-event.deltaY * 0.0015));
}, { passive: false });
let drag = null;
port.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  drag = { x: event.clientX, y: event.clientY, tx: dv.tx, ty: dv.ty, id: event.pointerId };
  dragged = false;
});
port.addEventListener("pointermove", (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!dragged && Math.hypot(dx, dy) < 4) return;
  if (!dragged) port.setPointerCapture(event.pointerId);
  dragged = true;
  port.dataset.dragging = "";
  dv.tx = drag.tx + dx;
  dv.ty = drag.ty + dy;
  setTransform(false);
});
const endDrag = () => {
  drag = null;
  delete port.dataset.dragging;
  setTimeout(() => (dragged = false), 0);
};
port.addEventListener("pointerup", endDrag);
port.addEventListener("pointercancel", endDrag);
port.addEventListener("dblclick", () => fitRect([0, 0, 1, 1]));
port.addEventListener("keydown", (event) => {
  const step = 60;
  if (event.key === "+" || event.key === "=") zoomAt(port.clientWidth / 2, port.clientHeight / 2, 1.3, true);
  else if (event.key === "-") zoomAt(port.clientWidth / 2, port.clientHeight / 2, 1 / 1.3, true);
  else if (event.key === "0") fitRect([0, 0, 1, 1]);
  else if (event.key.startsWith("Arrow")) {
    dv.tx += event.key === "ArrowLeft" ? step : event.key === "ArrowRight" ? -step : 0;
    dv.ty += event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0;
    setTransform(true);
  } else return;
  event.preventDefault();
});
$("[data-dv-in]").addEventListener("click", () => zoomAt(port.clientWidth / 2, port.clientHeight / 2, 1.4, true));
$("[data-dv-out]").addEventListener("click", () => zoomAt(port.clientWidth / 2, port.clientHeight / 2, 1 / 1.4, true));
$("[data-dv-fit]").addEventListener("click", () => fitRect([0, 0, 1, 1]));
new ResizeObserver(() => dv.id && fitRect([0, 0, 1, 1], false)).observe(port);

// ---------------- views: isometric figure or orbitable 3D ----------------
let viewMode = "figure";
let sceneName = "stand";
const viewTabs = $$("[data-view-tab]");
const box3d = $("[data-3d]");
const hintEl = $("[data-hint]");
const gapLabel = $("[data-gap-label]");
function setView(mode) {
  viewMode = mode;
  for (const tab of viewTabs) tab.setAttribute("aria-selected", String(tab.dataset.viewTab === mode));
  stage.hidden = mode !== "figure";
  box3d.hidden = mode !== "3d";
  hintEl.textContent = mode === "3d" ? "Drag to orbit · right-drag to pan" : "Hover or tap a part";
  if (mode === "3d") three.start();
  else {
    three.stop();
    place();
  }
  store.set("bd2-balance-view", mode);
  run();
}
for (const tab of viewTabs) tab.addEventListener("click", () => setView(tab.dataset.viewTab));
function setScene(name) {
  if (name === sceneName) return;
  sceneName = name;
  const rig = name === "rig";
  if (rig && viewMode !== "3d") setView("3d");
  gapLabel.textContent = rig ? "Lift sequence" : "Roll gap";
  gapInput.min = rig ? "0" : "20";
  gapInput.max = rig ? "300" : "259";
  three.setScene(name);
  clock = 0;
  syncGapControl();
  writeReadout();
  run();
}

const three = (() => {
  const S3 = D.scene3d;
  const canvas = $("[data-3d-canvas]");
  const status = $("[data-3d-status]");
  const PAL = {
    light: { bg: 0xfbfbfa, lo: 0xdcdcd7, mid: 0xebebe7, hi: 0xf7f7f4, lit: 0xffffff, edge: 0x3a3a3e, edgeLit: 0x000000, void: 0x5a5a5e, cut: 0xe2e2dd, nut: 0xd9cdb2, sel: 0x2f5fd8, ghost: 0xd0d0cc },
    dark: { bg: 0x131313, lo: 0x242424, mid: 0x303030, hi: 0x434343, lit: 0x5a5a5a, edge: 0xb4b4b4, edgeLit: 0xffffff, void: 0x050505, cut: 0x2a2a2a, nut: 0x3b352b, sel: 0x7aa2ff, ghost: 0x3a3a3a },
  };
  let T = null;
  let loading = null;
  let active = false;
  let frame3 = 0;
  let theme = document.body.dataset.theme === "dark" ? "dark" : "light";
  let renderer, scene, camOrtho, camPersp, cam, controls, hemi, sun, head;
  const roots = {};
  const groups = {};
  const ears = [];
  let bellows = null;
  const meshes = [];
  const mats = {};
  let focusMod = null;
  let soloOn = false;
  let camAnim = null;
  let preset = "iso";

  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function material(key) {
    if (mats[key]) return mats[key];
    const [kind, tone] = key.split(":");
    const P = PAL[theme];
    let m;
    if (kind === "line") m = new T.LineBasicMaterial({ color: P[tone] });
    else if (kind === "lineghost") m = new T.LineBasicMaterial({ color: P.edge, transparent: true, opacity: 0.07, depthWrite: false });
    else if (kind === "flat") m = new T.MeshBasicMaterial({ color: P[tone], side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    else if (kind === "ghost") m = new T.MeshLambertMaterial({ color: P.ghost, transparent: true, opacity: 0.07, depthWrite: false });
    else if (kind === "sel") m = new T.MeshLambertMaterial({ color: new T.Color(P[tone]).lerp(new T.Color(P.sel), 0.28), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    else m = new T.MeshLambertMaterial({ color: P[tone], polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    m.userData.key = key;
    mats[key] = m;
    return m;
  }
  function recolor() {
    const P = PAL[theme];
    for (const [key, m] of Object.entries(mats)) {
      const [kind, tone] = key.split(":");
      if (kind === "line") m.color.set(P[tone]);
      else if (kind === "lineghost") m.color.set(P.edge);
      else if (kind === "ghost") m.color.set(P.ghost);
      else if (kind === "sel") m.color.set(new T.Color(P[tone]).lerp(new T.Color(P.sel), 0.28));
      else m.color.set(P[tone]);
    }
    renderer.setClearColor(P.bg, 1);
    hemi.groundColor.set(theme === "dark" ? 0x101010 : 0x8d8d88);
  }

  function frameMatrix(u, v, a, origin) {
    const M = new T.Matrix4().makeBasis(new T.Vector3(...u), new T.Vector3(...v), new T.Vector3(...a));
    M.setPosition(...origin);
    return M;
  }
  function prismGeo(rec) {
    let { u, v, a } = rec.F;
    let poly = rec.poly;
    if (dot(cross(u, v), a) < 0) {
      [u, v] = [v, u];
      poly = poly.map(([p, q]) => [q, p]);
    }
    const shape = new T.Shape(poly.map(([p, q]) => new T.Vector2(p, q)));
    const geo = new T.ExtrudeGeometry(shape, { depth: rec.s1 - rec.s0, bevelEnabled: false, curveSegments: 4 });
    const o = rec.o ?? rec.F.o;
    geo.applyMatrix4(frameMatrix(u, v, a, [o[0] + a[0] * rec.s0, o[1] + a[1] * rec.s0, o[2] + a[2] * rec.s0]));
    return geo;
  }
  function cylGeo(rec) {
    const { a, u } = rec.F;
    const w = cross(u, a);
    const len = rec.s1 - rec.s0;
    const geo = new T.CylinderGeometry(rec.r, rec.r, len, rec.sides ?? Math.max(24, Math.min(64, Math.round(rec.r / 6))), 1);
    const o = rec.o ?? rec.F.o;
    const mid = (rec.s0 + rec.s1) / 2;
    geo.applyMatrix4(frameMatrix(u, a, w, [o[0] + a[0] * mid, o[1] + a[1] * mid, o[2] + a[2] * mid]));
    return geo;
  }
  function solid(rec, geo, parent) {
    const tone = rec.lit ? "lit" : rec.tone ?? "mid";
    const mesh = new T.Mesh(geo, material(`solid:${tone}`));
    mesh.userData = { mod: rec.mod, tone, name: rec.name };
    const edges = new T.LineSegments(new T.EdgesGeometry(geo, 24), material(`line:${rec.lit ? "edgeLit" : "edge"}`));
    edges.userData = { lit: Boolean(rec.lit) };
    mesh.add(edges);
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  function flat(rec, geo, colorKey, parent) {
    const mesh = new T.Mesh(geo, material(`flat:${colorKey}`));
    mesh.userData = { mod: rec.mod, flat: colorKey, name: rec.name };
    mesh.renderOrder = 2;
    const edges = new T.LineSegments(new T.EdgesGeometry(geo, 24), material("line:edge"));
    mesh.add(edges);
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  function add(rec, parent) {
    if (rec.t === "box") {
      const geo = new T.BoxGeometry(rec.max[0] - rec.min[0], rec.max[1] - rec.min[1], rec.max[2] - rec.min[2]);
      geo.translate((rec.min[0] + rec.max[0]) / 2, (rec.min[1] + rec.max[1]) / 2, (rec.min[2] + rec.max[2]) / 2);
      return solid(rec, geo, parent);
    }
    if (rec.t === "prism") return solid(rec, prismGeo(rec), parent);
    if (rec.t === "cyl") return solid(rec, cylGeo(rec), parent);
    if (rec.t === "void") {
      const w = rec.x1 - rec.x0;
      const h = rec.y1 - rec.y0;
      const r = Math.min(rec.r, w / 2, h / 2);
      const s = new T.Shape();
      s.moveTo(rec.x0 + r, rec.y0);
      s.lineTo(rec.x1 - r, rec.y0);
      s.quadraticCurveTo(rec.x1, rec.y0, rec.x1, rec.y0 + r);
      s.lineTo(rec.x1, rec.y1 - r);
      s.quadraticCurveTo(rec.x1, rec.y1, rec.x1 - r, rec.y1);
      s.lineTo(rec.x0 + r, rec.y1);
      s.quadraticCurveTo(rec.x0, rec.y1, rec.x0, rec.y1 - r);
      s.lineTo(rec.x0, rec.y0 + r);
      s.quadraticCurveTo(rec.x0, rec.y0, rec.x0 + r, rec.y0);
      const geo = new T.ShapeGeometry(s, 4);
      geo.translate(0, 0, rec.z + 1.5);
      return flat(rec, geo, "void", parent);
    }
    if (rec.t === "cut") {
      const off = 1.5 + (rec.over ?? 0) * 1.5;
      const pts = rec.quad.map((p) => new T.Vector3(p[0] + rec.n[0] * off, p[1] + rec.n[1] * off, p[2] + rec.n[2] * off));
      const geo = new T.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]);
      geo.computeVertexNormals();
      return flat(rec, geo, rec.color, parent);
    }
    if (rec.t === "hole") {
      const geo = new T.CircleGeometry(rec.r, 40);
      const n = rec.n;
      const u = Math.abs(n[2]) < 0.9 ? cross([0, 0, 1], n) : [1, 0, 0];
      const v = cross(n, u);
      geo.applyMatrix4(frameMatrix(u, v, n, [rec.o[0] + n[0] * 1.5, rec.o[1] + n[1] * 1.5, rec.o[2] + n[2] * 1.5]));
      return flat(rec, geo, "void", parent);
    }
    if (rec.t === "hook") {
      const geo = new T.TorusGeometry(rec.R, rec.r, 18, 56, Math.PI * 1.72);
      geo.rotateZ(Math.PI * 0.39);
      geo.applyMatrix4(frameMatrix([0, 1, 0], [0, 0, 1], [1, 0, 0], rec.o));
      return solid(rec, geo, parent);
    }
    if (rec.t === "bellows") {
      const g = new T.Group();
      const n = rec.folds * 2;
      for (let k = 0; k < n; k++) {
        const geo = new T.CylinderGeometry(k % 2 ? rec.rIn : rec.rOut, k % 2 ? rec.rIn : rec.rOut, 1 / n, 40, 1);
        geo.rotateX(Math.PI / 2);
        geo.translate(0, 0, (k + 0.5) / n);
        solid({ ...rec, tone: "mid" }, geo, g);
      }
      g.position.z = rec.z0;
      g.userData = { z0: rec.z0, top: rec.top };
      parent.add(g);
      bellows = g;
      return g;
    }
    return null;
  }

  function build(OrbitControls) {
    renderer = new T.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    scene = new T.Scene();
    hemi = new T.HemisphereLight(0xffffff, 0x8d8d88, 0.95);
    hemi.position.set(0, 0, 1);
    sun = new T.DirectionalLight(0xffffff, 1.35);
    sun.position.set(-0.55, 0.35, 1);
    head = new T.DirectionalLight(0xffffff, 0.55);
    scene.add(hemi, sun, head, head.target);
    // stand: static and lifting groups
    roots.stand = new T.Group();
    groups.static = new T.Group();
    groups.lift = new T.Group();
    roots.stand.add(groups.static, groups.lift);
    for (const rec of S3.stand) {
      if (rec.t === "bellows") add(rec, groups.static);
      else add(rec, rec.lift ? groups.lift : groups.static);
    }
    // rig scene: bay, roll set and rig with pivoting ears
    roots.rig = new T.Group();
    groups.bay = new T.Group();
    groups.set = new T.Group();
    groups.rig = new T.Group();
    roots.rig.add(groups.bay, groups.set, groups.rig);
    for (const e of S3.rig.ears) {
      const pivot = new T.Group();
      pivot.position.set(...e.o);
      pivot.userData = { open: e.open };
      groups.rig.add(pivot);
      ears.push(pivot);
    }
    for (const rec of S3.rig.parts) {
      if (rec.ear !== undefined) {
        const pivot = ears[rec.ear];
        const local = { ...rec, F: { ...rec.F, o: [rec.F.o[0] - pivot.position.x, rec.F.o[1] - pivot.position.y, rec.F.o[2] - pivot.position.z] } };
        add(local, pivot);
      } else add(rec, groups[rec.group] ?? groups.bay);
    }
    // the isometric kit draws a mirror image of a right-handed world; mirror y so both views agree
    const world = new T.Group();
    world.scale.y = -1;
    world.add(roots.stand, roots.rig);
    scene.add(world);
    roots.rig.visible = sceneName === "rig";
    roots.stand.visible = sceneName !== "rig";
    camOrtho = new T.OrthographicCamera(-1, 1, 1, -1, 10, 200000);
    camPersp = new T.PerspectiveCamera(28, 1, 50, 200000);
    for (const c of [camOrtho, camPersp]) c.up.set(0, 0, 1);
    cam = camOrtho;
    controls = new OrbitControls(cam, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.14;
    controls.enableZoom = false;
    controls.zoomSpeed = 1.1;
    controls.screenSpacePanning = true;
    controls.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
    canvas.addEventListener("focus", () => (controls.enableZoom = true));
    canvas.addEventListener("blur", () => (controls.enableZoom = false));
    box3d.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.metaKey) {
        controls.enableZoom = true;
        setTimeout(() => (controls.enableZoom = document.activeElement === canvas), 0);
      }
    }, { capture: true });
    canvas.addEventListener("pointerdown", (event) => {
      if (event.shiftKey) controls.mouseButtons.LEFT = T.MOUSE.PAN;
      else controls.mouseButtons.LEFT = T.MOUSE.ROTATE;
    }, { capture: true });
    new ResizeObserver(resize).observe(box3d);
    resize();
    recolor();
    highlight(focusMod, soloOn);
    fit(preset, false);
    setupPicking();
  }

  function resize() {
    if (!renderer) return;
    const w = Math.max(1, box3d.clientWidth);
    const h = Math.max(1, box3d.clientHeight);
    renderer.setSize(w, h, false);
    camOrtho.left = -w / 2;
    camOrtho.right = w / 2;
    camOrtho.top = h / 2;
    camOrtho.bottom = -h / 2;
    camOrtho.updateProjectionMatrix();
    camPersp.aspect = w / h;
    camPersp.updateProjectionMatrix();
  }

  const PRESETS = {
    iso: { az: 115, el: 30 },
    isods: { az: 62, el: 28 },
    front: { dir: [0, -1, 0] },
    side: { dir: [1, 0, 0] },
    plan: { dir: [0, -0.0005, 1] },
  };
  const dirOf = (name) => {
    const p = PRESETS[name];
    if (p.dir) return new T.Vector3(...p.dir).normalize();
    const az = (p.az * Math.PI) / 180;
    const el = (p.el * Math.PI) / 180;
    return new T.Vector3(Math.cos(el) * Math.cos(az), -Math.cos(el) * Math.sin(az), Math.sin(el));
  };
  function framing(dir) {
    const root = roots[sceneName === "rig" ? "rig" : "stand"];
    root.updateMatrixWorld(true);
    const bb = new T.Box3().setFromObject(root);
    const centre = bb.getCenter(new T.Vector3());
    const fwd = dir.clone().negate();
    const right = new T.Vector3().crossVectors(fwd, new T.Vector3(0, 0, 1));
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = new T.Vector3().crossVectors(right, fwd).normalize();
    let w = 0;
    let h = 0;
    let depth = 0;
    for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
      const p = new T.Vector3(x, y, z).sub(centre);
      w = Math.max(w, Math.abs(p.dot(right)) * 2);
      h = Math.max(h, Math.abs(p.dot(up)) * 2);
      depth = Math.max(depth, Math.abs(p.dot(fwd)) * 2);
    }
    const cw = box3d.clientWidth;
    const ch = box3d.clientHeight;
    const zoom = 0.93 * Math.min(cw / w, ch / h);
    const fov = (camPersp.fov * Math.PI) / 180;
    const dist = (0.55 * Math.max(h, w / camPersp.aspect)) / Math.tan(fov / 2) + depth / 2;
    return { centre, zoom, dist };
  }
  function fit(name = preset, animate = true) {
    if (!T) return;
    preset = name;
    for (const button of $$("[data-preset]")) button.setAttribute("aria-pressed", String(button.dataset.preset === name));
    const dir = dirOf(name);
    const f = framing(dir);
    const to = { target: f.centre, dir, zoom: f.zoom, dist: cam === camPersp ? f.dist : 60000 };
    const from = { target: controls.target.clone(), dir: cam.position.clone().sub(controls.target).normalize(), zoom: camOrtho.zoom, dist: cam.position.distanceTo(controls.target) };
    if (!animate || still.matches || !from.dist) applyCam(to);
    else camAnim = { from, to, t0: performance.now(), ms: 520 };
  }
  function applyCam({ target, dir, zoom, dist }) {
    controls.target.copy(target);
    cam.position.copy(target).addScaledVector(dir, dist);
    if (cam === camOrtho) {
      camOrtho.zoom = zoom;
      camOrtho.updateProjectionMatrix();
    }
    cam.lookAt(target);
  }
  function stepCam(now) {
    const { from, to, t0, ms } = camAnim;
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    const dir = from.dir.clone().lerp(to.dir, e);
    if (dir.lengthSq() < 1e-6) dir.copy(to.dir);
    applyCam({ target: from.target.clone().lerp(to.target, e), dir: dir.normalize(), zoom: from.zoom + (to.zoom - from.zoom) * e, dist: from.dist + (to.dist - from.dist) * e });
    if (k >= 1) camAnim = null;
  }
  function zoomBy(factor) {
    if (!T) return;
    if (cam === camOrtho) {
      camOrtho.zoom *= factor;
      camOrtho.updateProjectionMatrix();
    } else {
      const offset = cam.position.clone().sub(controls.target).multiplyScalar(1 / factor);
      cam.position.copy(controls.target).add(offset);
    }
  }
  function setProjection(persp) {
    const target = controls.target.clone();
    const dir = cam.position.clone().sub(target).normalize();
    cam = persp ? camPersp : camOrtho;
    controls.object = cam;
    const f = framing(dir);
    applyCam({ target, dir, zoom: camOrtho.zoom, dist: persp ? f.dist : 60000 });
    controls.update();
  }

  function setupPicking() {
    const ray = new T.Raycaster();
    const ndc = new T.Vector2();
    let down = null;
    let pending = null;
    const pick = (event) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, cam);
      const root = roots[sceneName === "rig" ? "rig" : "stand"];
      const hit = ray.intersectObject(root, true).find((h) => h.object.isMesh && !h.object.userData.ghost && h.object.userData.mod);
      return hit ? hit.object.userData.mod : null;
    };
    canvas.addEventListener("pointerdown", (event) => (down = { x: event.clientX, y: event.clientY, b: event.button }));
    canvas.addEventListener("pointerup", (event) => {
      if (down && down.b === 0 && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 5) {
        const mod = pick(event);
        if (mod) select(mod);
      }
      down = null;
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.buttons) return;
      pending = event;
      requestAnimationFrame(() => {
        if (!pending) return;
        const e = pending;
        pending = null;
        hover(pick(e));
      });
    });
    canvas.addEventListener("pointerleave", () => hover(null));
  }

  function highlight(on, solo) {
    focusMod = on;
    soloOn = solo;
    if (!T) return;
    for (const mesh of meshes) {
      const mine = mesh.userData.mod === on;
      const ghost = solo && !mine;
      mesh.userData.ghost = ghost;
      if (mesh.userData.flat) mesh.material = ghost ? material("ghost:") : material(`flat:${mesh.userData.flat}`);
      else mesh.material = ghost ? material("ghost:") : material(`${mine ? "sel" : "solid"}:${mesh.userData.tone}`);
      for (const child of mesh.children) child.material = ghost ? material("lineghost:") : mine ? material("line:sel") : material(`line:${child.userData.lit ? "edgeLit" : "edge"}`);
    }
  }

  function pose() {
    groups.lift.position.z = -(S3.hi - roll.x);
    if (bellows) bellows.scale.z = Math.max(1, bellows.userData.top - (S3.hi - roll.x) - bellows.userData.z0);
    const p = rigPose(seq.x);
    groups.rig.position.z = p.rigZ;
    groups.set.position.z = p.setZ;
    for (const pivot of ears) pivot.rotation.x = pivot.userData.open * p.ear;
  }
  function loop(now) {
    frame3 = active ? requestAnimationFrame(loop) : 0;
    if (camAnim) stepCam(now);
    controls.update();
    pose();
    head.position.copy(cam.position);
    head.target.position.copy(controls.target);
    renderer.render(scene, cam);
  }
  return {
    async start() {
      active = true;
      try {
        if (!T) {
          status.textContent = "Loading the 3D view…";
          loading ??= (async () => {
            T = await import("three");
            const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
            build(OrbitControls);
          })();
          await loading;
          status.textContent = "";
        }
      } catch (error) {
        console.error(error);
        status.textContent = "The 3D view loads three.js from cdn.jsdelivr.net; check the connection and reopen this tab.";
        loading = null;
        return;
      }
      if (active && !frame3) frame3 = requestAnimationFrame(loop);
    },
    stop() {
      active = false;
      if (frame3) cancelAnimationFrame(frame3);
      frame3 = 0;
    },
    setScene(name) {
      if (!T) return;
      roots.stand.visible = name !== "rig";
      roots.rig.visible = name === "rig";
      fit(preset, false);
    },
    highlight,
    theme(next) {
      theme = next === "dark" ? "dark" : "light";
      if (T) recolor();
    },
    fit,
    zoomBy,
    setProjection,
  };
})();
for (const button of $$("[data-preset]")) button.addEventListener("click", () => three.fit(button.dataset.preset));
$("[data-zoom-in]").addEventListener("click", () => three.zoomBy(1.25));
$("[data-zoom-out]").addEventListener("click", () => three.zoomBy(1 / 1.25));
const projBtn = $("[data-proj]");
projBtn.addEventListener("click", () => {
  const persp = projBtn.getAttribute("aria-pressed") !== "true";
  projBtn.setAttribute("aria-pressed", String(persp));
  projBtn.textContent = persp ? "Perspective" : "Orthographic";
  three.setProjection(persp);
});

// ---------------- export, theme ----------------
function exportNotes() {
  const lines = [`# BD2 top roll balance: model vs drawings`, ``, `Exported ${new Date().toISOString().slice(0, 10)} · Nucor-Yamato NYS1 BD2 mill`, ``];
  for (const mod of MODULES) {
    const m = MOD[mod.id];
    lines.push(`## ${m.num} ${m.name} (${m.dwg})`, ``);
    lines.push(`Drawings: ${m.drawings.map((id) => `${id} ${DRAWINGS[id].rev}`).join(", ")}`, ``);
    lines.push(`| Dimension | Drawing | Model | Status | Note |`, `|---|---|---|---|---|`);
    for (const row of m.rows) lines.push(`| ${row.what} | ${fmt(row.dwg)} | ${fmt(row.model)} | ${STATUS_LABEL[statusOf(row)]} | ${row.note ?? ""} |`);
    lines.push(``, `How the model reads it: ${m.reading}`, ``);
    const notes = (store.get(noteKey(mod.id)) ?? "").trim();
    lines.push(`Your notes:`, ``, notes || "_none_", ``);
  }
  const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "BD2-roll-balance-notes.md";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 0);
}
$("[data-export]").addEventListener("click", exportNotes);
const themeBtn = $("[data-theme-toggle]");
function setTheme(theme) {
  document.body.dataset.theme = theme;
  themeBtn.textContent = theme === "dark" ? "Light" : "Dark";
  themeBtn.setAttribute("aria-label", `Switch to ${theme === "dark" ? "light" : "dark"} theme`);
  store.set("bd2-balance-theme", theme);
  three.theme(theme);
}
themeBtn.addEventListener("click", () => setTheme(document.body.dataset.theme === "dark" ? "light" : "dark"));
setTheme(store.get("bd2-balance-theme") ?? document.body.dataset.theme);

// ---------------- start ----------------
syncGapControl();
place();
const start = location.hash.slice(1);
select(MOD[start] ? start : "beam");
if (store.get("bd2-balance-view") === "3d" && viewMode !== "3d") setView("3d");
if (still.matches) setTour(false);
