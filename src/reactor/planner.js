import '../lib/lang-menu.js';
import { el, link, slot, itemInfo, fluidInfo, itemHref, byId, fmt, fmtTime, initTooltip, reactor } from '../lib/wiki.js';
import { ROWS, MIN_COLS, MAX_COLS, EU_PER_PULSE, PARTS, BY_CODE, FUELS, heatFactor, rodStats, rodReport, heatBudget } from './sim.js';
import { lineChart } from './charts.js';
import { tr, trn, locale } from '../lib/i18n.js';
import { breakDown } from '../lib/breakdown.js';

/* Reactor Planner page: grid builder, simulation report and material cost. */
const $ = (id) => document.getElementById(id);
initTooltip();

const GROUPS = [
  ['fuel', tr('Fuel rods')], ['vent', tr('Heat vents')], ['exchanger', tr('Heat exchangers')], ['coolant', tr('Coolant cells')],
  ['plating', tr('Plating')], ['reflector', tr('Reflectors')], ['condensator', tr('Condensators')],
];
const REACTOR = 'ic2:te:22', CHAMBER = 'ic2:te:24';
const STORE = 'ic2a-reactor-planner';

const times = (v) => fmt(Math.round(v * 100) / 100);
const name = (code) => itemInfo(BY_CODE[code].key).name;
const icon = (key, size = 36) => {
  const img = el('img'); img.src = itemInfo(key).icon || ''; img.alt = ''; img.width = size; img.height = size; return img;
};

function describe(p) {
  switch (p.kind) {
    case 'rod': {
      const most = heatFactor(p, 1);
      const worth = one(p.pulse(0) * EU_PER_PULSE);
      return `${trn(p.cells, '{n} fuel cell, lasts {time}.|{n} fuel cells, lasts {time}.', { time: fmtTime(p.life * 20) })} ` +
        (most > 1 ? tr('Each pulse is worth {eu} EU/t on a cold hull and rises with hull heat, up to {most} times as much.', { eu: worth, most: one(most) }) : tr('Each pulse is worth {eu} EU/t.', { eu: worth })) +
        ` ${tr('Neighbouring rods and reflectors add pulses, and heat grows faster than output.')}`;
    }
    case 'vent': return tr('Holds {max} heat and vents {self} per second.', { max: fmt(p.max), self: p.self }) + (p.hull ? ` ${tr('Draws up to {n} per second from the hull.', { n: p.hull })}` : '');
    case 'spread': return tr('Cools each neighbouring heat-holding part by {n} per second. Holds no heat itself.', { n: p.side });
    case 'exchanger': return tr('Holds {max} heat. Balances heat', { max: fmt(p.max) }) +
      [p.side ? ` ${tr('with neighbouring parts ({n} per second)', { n: p.side })}` : '', p.hull ? ` ${tr('with the hull ({n} per second)', { n: p.hull })}` : ''].filter(Boolean).join(tr(' and')) + '.';
    case 'storage': return tr('Holds {max} heat. Does not cool itself.', { max: fmt(p.max) });
    case 'plating': return tr('Raises the hull\'s heat limit by {n} and softens heat damage and explosions around the reactor.', { n: fmt(p.addHeat) });
    case 'reflector': return `${tr('Bounces pulses back into neighbouring rods.')} ${p.life === Infinity ? tr('Never wears out.') : tr('Wears out after {n} pulses.', { n: fmt(p.life) })}`;
    case 'condensator': return tr('Absorbs {n} heat and cannot be cooled. Once full it stops working until repaired in a crafting grid.', { n: fmt(p.max) });
    default: return '';
  }
}

/* ---------- state: the grid is always 9 wide so removing a chamber and adding it back keeps its parts ---------- */
const emptyGrid = () => Array.from({ length: ROWS }, () => Array(MAX_COLS).fill(null));

/* one tab per fuel; `hot` fuels give more on a hot hull */
const MODES = Object.fromEntries(FUELS.map((f) => [f.id, { label: tr(f.name), letter: f.letter, brush: `${f.letter}1`, hot: f.slope > 0 }]));
/* the two groups of fuel tabs; fuels keep the order of FUELS */
const GROUP_TABS = [{ hot: false, label: tr('No heat isotopes'), note: tr('Steady output, run them cold') }, { hot: true, label: tr('Heat isotopes'), note: tr('More output on a hotter hull') }];
const fuelsIn = (hot) => Object.keys(MODES).filter((m) => MODES[m].hot === hot);
/* what hull heat does to the open tab's rods, 1 for fuels it does nothing for; normal and Gold-250 rods grow alike */
const fuelFactor = (fill) => heatFactor(BY_CODE[MODES[app.mode].brush], fill);
const isRod = (code) => !!code && BY_CODE[code].kind === 'rod';
const fitsMode = (code, mode) => !!BY_CODE[code] && (!isRod(code) || BY_CODE[code].fuel === mode);
/* same layout with another fuel: U4 -> M4, GU4 -> GM4 */
const swapFuel = (code, mode) => (isRod(code) ? `${BY_CODE[code].gold ? 'G' : ''}${MODES[mode].letter}${BY_CODE[code].cells}` : code);

const newDesign = (mode) => ({ grid: emptyGrid(), cols: MAX_COLS, startHeat: 0, brush: MODES[mode].brush });
const readDesign = (saved, mode) => {
  const d = newDesign(mode);
  if (saved && saved.grid && saved.grid.length === ROWS) {
    d.grid = saved.grid.map((r) => Array.from({ length: MAX_COLS }, (_, x) => (BY_CODE[r[x]] ? swapFuel(r[x], mode) : null)));
    d.cols = Math.min(MAX_COLS, Math.max(MIN_COLS, saved.cols | 0));
    d.startHeat = Math.max(0, saved.startHeat | 0);
    if (saved.brush && fitsMode(saved.brush, mode)) d.brush = saved.brush;
  }
  return d;
};

const app = { mode: 'thorium', lastIn: {}, designs: Object.fromEntries(Object.keys(MODES).map((m) => [m, newDesign(m)])), withHull: true, variants: {} };
try {
  const saved = JSON.parse(localStorage.getItem(STORE));
  if (saved) {
    if (saved.designs) {
      app.mode = MODES[saved.mode] ? saved.mode : 'thorium';
      Object.keys(MODES).forEach((m) => { app.designs[m] = readDesign(saved.designs[m], m); });
    } else if (saved.grid) {                 // a design saved before the planner had two tabs
      app.mode = saved.grid.flat().some((c) => c && c[0] === 'M') ? 'mox' : 'uranium';
      app.designs[app.mode] = readDesign(saved, app.mode);
    }
    app.withHull = saved.withHull !== false;
    app.variants = saved.variants || {};
    app.lastIn = saved.lastIn || {};
  }
} catch (e) { /* no saved design */ }
const linked = location.hash.slice(1);                 // item pages link to reactor.html#<fuel>
if (Object.hasOwn(MODES, linked)) app.mode = linked;
let state = app.designs[app.mode];
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(app)); } catch (e) { /* storage blocked */ } };
const layout = () => state.grid.map((r) => r.slice(0, state.cols));
const hasRods = () => layout().flat().some(isRod);

const history = Object.fromEntries(Object.keys(MODES).map((m) => [m, []]));
const remember = () => {
  const h = history[app.mode];
  h.push(JSON.stringify({ grid: state.grid, cols: state.cols, startHeat: state.startHeat }));
  if (h.length > 100) h.shift();
};

/* ---------- simulation workers ---------- */
const newWorker = () => new Worker(new URL('./sim.worker.js', import.meta.url), { type: 'module' });

/* only the newest layout matters, so a run that is still going is thrown away with its worker */
let designWorker = null, designBusy = false;
function simulateDesign(job, done, failed) {
  if (designBusy) { designWorker.terminate(); designWorker = null; }
  designWorker ||= newWorker();
  designBusy = true;
  designWorker.onmessage = ({ data }) => { designBusy = false; done(data); };
  designWorker.onerror = () => { designWorker.terminate(); designWorker = null; designBusy = false; failed(); };
  designWorker.postMessage(job);
}

/* ---------- palette and grid ---------- */
function palette() {
  $('palette').replaceChildren();
  GROUPS.forEach(([group, title]) => {
    const box = el('div', 'pal-group'); box.append(el('h3', null, title));
    const row = el('div', 'row');
    PARTS.filter((p) => p.group === group && fitsMode(p.code, app.mode)).forEach((p) => {
      const b = el('button', 'slot'); b.type = 'button'; b.dataset.code = p.code; b.dataset.name = name(p.code);
      b.setAttribute('aria-label', name(p.code));
      b.append(icon(p.key));
      b.addEventListener('click', () => { state.brush = p.code; save(); showBrush(); });
      row.append(b);
    });
    box.append(row); $('palette').append(box);
  });
}

function showBrush() {
  document.querySelectorAll('#palette .slot').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.code === state.brush)));
  const info = $('part-info'); info.replaceChildren();
  const p = BY_CODE[state.brush];
  info.append(link(itemHref(p.key), name(state.brush)), document.createTextNode(`: ${describe(p)}`));
}

const cells = [];
function buildCore() {
  const core = $('core');
  for (let y = 0; y < ROWS; y++) {
    cells.push([]);
    for (let x = 0; x < MAX_COLS; x++) {
      const b = el('button', 'slot'); b.type = 'button';
      const set = (code) => { if (state.grid[y][x] === code) return; remember(); state.grid[y][x] = code; update(); };
      b.addEventListener('click', () => set(state.grid[y][x] === state.brush ? null : state.brush));
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); set(null); });
      b.addEventListener('keydown', (e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); set(null); } });
      cells[y].push(b); core.append(b);
    }
  }
}

/* `moment` is a replay snapshot; without it the bars show each part's peak over the whole cycle */
function drawCore(sim, moment = null) {
  $('core').style.setProperty('--cols', state.cols);
  $('core').classList.toggle('replaying', !!moment);
  cells.forEach((row, y) => row.forEach((b, x) => {
    b.hidden = x >= state.cols;
    const code = state.grid[y][x];
    b.replaceChildren();
    b.className = 'slot';
    delete b.dataset.name; delete b.dataset.mod;
    b.setAttribute('aria-label', tr('Row {row}, column {column}: {part}', { row: y + 1, column: x + 1, part: code ? name(code) : tr('empty') }));
    if (!code) { b.classList.add('empty-slot'); return; }
    b.dataset.name = name(code);
    b.append(icon(BY_CODE[code].key));
    if (b.hidden) return;
    const now = moment && moment.cells[y][x];
    let level = now ? now.fill : sim.peaks[y][x] || null;
    let note = level != null ? (now ? tr('Heat now {n}% of its limit', { n: Math.round(level * 100) }) : tr('Peak heat {n}% of its limit', { n: Math.round(level * 100) })) : '';
    if (now && level == null && now.used != null) {        // rods and reflectors: how much is used up
      level = null; note = tr('{n}% used up', { n: Math.round(now.used * 100) });
      const bar = el('span', 'wear used'); const fill = el('i'); fill.style.width = `${Math.round((1 - now.used) * 100)}%`; bar.append(fill); b.append(bar);
    }
    if (level != null && (now || level > 0)) {
      const bar = el('span', 'wear'); const fill = el('i');
      fill.style.width = `${level > 0 ? Math.max(4, Math.round(level * 100)) : 0}%`;
      fill.className = level >= 0.85 ? 'bad' : level >= 0.5 ? 'warn' : '';
      bar.append(fill); b.append(bar);
    }
    if (note) b.dataset.mod = note;
    if (now && now.spent) { b.classList.add('spent'); b.dataset.mod = tr('Spent'); }
    if (now && now.gone) { b.classList.add('broken', 'gone'); b.dataset.mod = tr('Gone'); }
    if (!now && sim.events.some((e) => e.type === 'melted' && e.x === x && e.y === y)) b.classList.add('broken');
  }));
}

/* ---------- results ---------- */
const secs = (s) => fmtTime(s * 20);
const where = (e) => tr('{part} (row {row}, column {column})', { part: name(e.code), row: e.y + 1, column: e.x + 1 });

function verdict(sim) {
  const v = sim.verdict, e = v.event;
  const failure = (ev) => ev.type === 'explosion' ? tr('the reactor explodes after {time}', { time: secs(ev.time) })
    : ev.type === 'melted' ? tr('{part} melts after {time}', { part: where(ev), time: secs(ev.time) })
      : tr('{part} is full after {time}', { part: where(ev), time: secs(ev.time) });
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  if (v.type === 'stable') return { level: 'ok', title: tr('Safe to run'), text: tr('Nothing breaks and heat does not build up from one fuel cycle to the next, even when you refuel straight away.') };
  if (v.type === 'buildup') return { level: 'warn', title: tr('Heat slowly builds up'), text: tr('Nothing breaks in {n} back-to-back fuel cycles, but more heat is left over after each one. Let it cool between cycles.', { n: v.cycle }) };
  if (v.type === 'later') return { level: 'warn', title: trn(v.cycle - 1, 'Safe for {n} full cycle|Safe for {n} full cycles'), text: tr('If you refuel without cooling down, in cycle {n} {failure}.', { n: v.cycle, failure: failure(e) }) };
  const boom = sim.events.find((x) => x.type === 'explosion');
  if (v.type === 'explosion') return { level: 'bad', title: tr('Explodes'), text: `${cap(failure(e))}.` };
  const then = boom ? ` ${tr('If it keeps running, the reactor explodes after {time}.', { time: secs(boom.time) })}` : '';
  if (v.type === 'full') return { level: boom ? 'bad' : 'warn', title: tr('Needs attention during a cycle'), text: `${cap(failure(e))}. ${tr('Shut down and repair it before then.')}${then}` };
  return { level: 'bad', title: tr('Parts break'), text: `${cap(failure(e))}.${then}` };
}

/* what ic2 does around the reactor once the hull holds at least 4,000 heat */
function surroundings(sim) {
  if (sim.peakHeat < 4000) return null;
  const f = sim.peakFill;
  if (f >= 0.85) return tr('Above 85% hull heat, nearby blocks catch fire or turn to lava.');
  if (f >= 0.7) return tr('Above 70% hull heat, creatures nearby take radiation damage, water evaporates and flammable blocks burn.');
  if (f >= 0.5) return tr('Above 50% hull heat, nearby water evaporates and flammable blocks catch fire.');
  if (f >= 0.4) return tr('Above 40% hull heat, flammable blocks nearby catch fire.');
  return null;
}

function drawResults(sim) {
  const box = $('results'); box.replaceChildren();
  if (!sim.hasFuel) {
    box.append(el('p', 'none', tr('Add a fuel rod to run the simulation.')), el('p', 'none', tr('Hull heat limit: {n}.', { n: fmt(sim.maxHeat) })));
    return;
  }
  const v = verdict(sim);
  const head = el('div', `verdict ${v.level}`); head.append(el('b', null, v.title), el('p', null, v.text)); box.append(head);

  const failed = sim.verdict.cycle === 1 && sim.verdict.event;
  const big = el('p', 'big-eu');
  big.append(el('b', null, power(sim.startEU)), document.createTextNode(tr(' EU/t at the start')));
  box.append(big);

  const dl = el('dl', 'stats');
  const stat = (k, val) => { const d = el('div'); d.append(el('dt', null, k), el('dd', null, val)); dl.append(d); };
  const perTick = (v) => tr('{n} EU/t', { n: v });
  stat(tr('Average output'), perTick(power(sim.avgEU)));
  stat(tr('Highest output'), perTick(power(sim.peakEU)));
  if (failed) {
    stat(tr('Safe run time'), secs(sim.safeSeconds));
    stat(tr('EU before trouble'), tr('{n} EU', { n: fmt(Math.round(sim.safeEU)) }));
  } else {
    stat(tr('One fuel cycle'), secs(sim.seconds));
    stat(tr('EU per fuel cycle'), tr('{n} EU', { n: fmt(Math.round(sim.totalEU)) }));
  }
  stat(tr('Highest hull heat'), tr('{heat} of {max}', { heat: fmt(sim.peakHeat), max: fmt(sim.maxHeat) }));
  stat(sim.verdict.type === 'explosion' || sim.events.some((e) => e.type === 'explosion') ? tr('Hull heat at explosion') : tr('Hull heat after cycle'), fmt(sim.endHeat));
  box.append(dl);

  const notes = [];
  const around = surroundings(sim); if (around) notes.push(around);
  const worn = sim.events.filter((e) => e.type === 'reflector');
  if (worn.length) notes.push(trn(worn.length, '{n} reflector wears out during the cycle, the first after {time}. Output drops from then on.|{n} reflectors wear out during the cycle, the first after {time}. Output drops from then on.', { time: secs(worn[0].time) }));
  if (MODES[app.mode].hot && sim.peakHeat === 0) notes.push(tr('The hull stays cold, so {fuel} gets no heat bonus here. Raise the hull heat on the heat bar.', { fuel: MODES[app.mode].label }));
  if (notes.length) { const ul = el('ul', 'notes'); notes.forEach((n) => ul.append(el('li', null, n))); box.append(ul); }
}

/* ---------- cost ---------- */
const waysTo = {};
reactor.recipes.forEach((r) => (waysTo[r.output.key] ||= []).push(r));
const recipeFor = (k) => (waysTo[k] ? waysTo[k][app.variants[k] || 0] || waysTo[k][0] : null);

const MACHINES = {
  shaped: tr('Crafting table'), shapeless: tr('Crafting table'), macerator: tr('Macerator'), extractor: tr('Extractor'), compressor: tr('Compressor'),
  canner: tr('Canning Machine'), metal_former_rolling: tr('Metal Former (rolling)'), metal_former_cutting: tr('Metal Former (cutting)'),
  metal_former_extruding: tr('Metal Former (extruding)'),
};
const madeIn = (type) => MACHINES[type] || (byId[type] ? byId[type].title : type);

function amountList(entries, fluidEntries = []) {
  const ul = el('ul', 'amounts');
  const add = (key, label, count, isFluid) => {
    const li = el('li');
    li.append(isFluid ? slot({ key, fluid: count }) : slot({ key, count }));
    const t = el('span');
    t.append(el('b', null, isFluid ? tr('{n} mB', { n: fmt(count) }) : `${fmt(count)} ×`), document.createTextNode(' '),
      isFluid ? el('span', null, label) : link(itemHref(key), label));
    li.append(t); ul.append(li);
  };
  entries.sort((a, b) => b[1] - a[1]).forEach(([k, c]) => add(k, itemInfo(k).name, c, false));
  fluidEntries.forEach(([k, c]) => add(k, fluidInfo(k).name, c, true));
  return ul;
}

function drawVariants(used) {
  const box = $('variants'); box.replaceChildren();
  used.filter((k) => waysTo[k] && waysTo[k].length > 1).forEach((k) => {
    const label = el('label', null, `${tr('{item} recipe', { item: itemInfo(k).name })} `); const sel = el('select');
    waysTo[k].forEach((r, i) => {
      const sum = {};
      r.inputs.forEach((x) => { if (x) sum[x.key] = (sum[x.key] || 0) + x.count; });
      const o = el('option', null, Object.entries(sum).map(([key, c]) => `${c} ${itemInfo(key).name.replace('Tiny Pile of', 'tiny')}`).join(' + '));
      o.value = i; sel.append(o);
    });
    sel.value = app.variants[k] || 0;
    sel.addEventListener('change', () => { app.variants[k] = Number(sel.value); save(); drawCost(); });
    label.append(sel); box.append(label);
  });
}

function drawCost() {
  const wanted = {};
  const want = (k, n) => { wanted[k] = (wanted[k] || 0) + n; };
  layout().flat().forEach((c) => c && want(BY_CODE[c].key, 1));
  if (app.withHull) {
    want(REACTOR, 1);
    if (state.cols > MIN_COLS) want(CHAMBER, state.cols - MIN_COLS);
  }
  const box = $('cost'); box.replaceChildren();
  if (!Object.keys(wanted).length) { drawVariants([]); box.append(el('p', 'none', tr('Place some parts to see what they cost.'))); return; }
  const { raw, fluids, steps } = breakDown(wanted, recipeFor);
  drawVariants(steps.map((s) => s.key));

  const cols = el('div', 'cost-cols');
  const left = el('div'); left.append(el('h3', null, tr('Parts in the reactor')), amountList(Object.entries(wanted)));
  const right = el('div'); right.append(el('h3', null, tr('Raw materials in total')), amountList(Object.entries(raw), Object.entries(fluids)));
  cols.append(left, right); box.append(cols);

  const more = el('details', 'steps'); more.open = stepsOpen;
  more.addEventListener('toggle', () => { stepsOpen = more.open; });
  more.append(el('summary', null, tr('Crafting steps ({n})', { n: steps.length })),
    el('p', 'none', tr('In order, simplest first. Counts cover the whole reactor and one load of fuel. Spare items from batch recipes and machine by-products are not subtracted.')));
  const ol = el('ol');
  steps.forEach((s) => {
    const li = el('li', 'step');
    const out = el('div', 'step-out');
    out.append(slot({ key: s.key, count: s.made }));
    const t = el('span'); t.append(link(itemHref(s.key), itemInfo(s.key).name), el('small', null, madeIn(s.recipe.type)));
    out.append(t);
    const ins = el('div', 'row');
    Object.entries(s.uses).forEach(([k, c]) => ins.append(slot({ key: k, count: c })));
    (s.recipe.fluidInputs || []).forEach((f) => ins.append(slot({ key: f.fluid, fluid: f.amount * s.crafts })));
    li.append(out, el('span', 'from', tr('from')), ins);
    ol.append(li);
  });
  more.append(ol); box.append(more);
}
let stepsOpen = false;

/* ---------- shared bits for the data panels ---------- */
const COLOR = { cold: '#3987e5', hot: '#c98500' };
const whole = (v) => fmt(Math.round(v));
const fixed2 = (v) => v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const one = (v) => fmt(Math.round(v * 10) / 10);
const power = (v) => (v < 100 ? one(v) : whole(v));    // thorium and Gold-250 rods give fractions of an EU/t
const signed = (v) => `${v > 0.05 ? '+' : ''}${one(Math.abs(v) < 0.05 ? 0 : v)}`;

function tiles(box, list) {
  box.replaceChildren();
  list.forEach(([label, value, note, tone]) => {
    const d = el('div', tone || null); d.append(el('dt', null, label), el('dd', null, value));
    if (note) d.append(el('small', null, note));
    box.append(d);
  });
}

function table(box, head, rows, current = -1) {
  const t = el('table', 'data'); const thead = el('thead'); const hr = el('tr');
  head.forEach((h) => { const th = el('th', null, h); th.scope = 'col'; hr.append(th); });
  thead.append(hr);
  const body = el('tbody');
  rows.forEach((r, i) => {
    const tr = el('tr', i === current ? 'current' : null);
    r.forEach((c, j) => { const cell = el(j ? 'td' : 'th'); if (!j) cell.scope = 'row'; cell.append(c instanceof Node ? c : document.createTextNode(String(c))); tr.append(cell); });
    body.append(tr);
  });
  t.append(thead, body); box.replaceChildren(t);
}

/* what the current layout does, independent of hull heat */
let facts = { rods: [], coldEU: 0, cells: 0, pulses: 0, made: 0, life: 0 };
function readFacts() {
  const rods = rodReport(layout());
  facts = {
    rods,
    coldEU: rods.reduce((a, r) => a + r.coldEU, 0),
    cells: rods.reduce((a, r) => a + r.cells, 0),
    pulses: rods.reduce((a, r) => a + r.cells * r.pulses, 0),
    made: rods.reduce((a, r) => a + r.heat, 0),
    life: rods.length ? Math.max(...rods.map((r) => BY_CODE[r.code].life)) : 0,
  };
}

/* ---------- heat bar (fuels that gain from hull heat) ---------- */
const ZONES = [
  [0, 0.4, 'z0', tr('No effect on the surroundings.')],
  [0.4, 0.5, 'z1', tr('Flammable blocks nearby catch fire.')],
  [0.5, 0.7, 'z2', tr('Water nearby evaporates and flammable blocks catch fire.')],
  [0.7, 0.85, 'z3', tr('Radiation hurts creatures nearby; water evaporates and flammable blocks burn.')],
  [0.85, 1, 'z4', tr('Nearby blocks catch fire or turn to lava. At 100% the reactor explodes.')],
];
const PRESETS = [0, 0.4, 0.5, 0.69, 0.84, 0.95];
let maxHeat = 10000, curve = null;

/* the game only does any of this once the hull holds 4,000 heat */
const zoneAt = (heat) => (heat < 4000 ? ZONES[0] : ZONES.find((z) => heat / maxHeat < z[1]) || ZONES[4]);
const clampHeat = (v) => Math.min(maxHeat - 100, Math.max(0, Math.round(v)));

function buildHeatBar() {
  ZONES.forEach(([from, to, cls]) => { const z = el('span', cls); z.style.width = `${(to - from) * 100}%`; $('zones').append(z); });
  [0, 0.4, 0.5, 0.7, 0.85, 1].forEach((f) => { const t = el('span', null, `${f * 100}%`); t.style.left = `${f * 100}%`; $('ticks').append(t); });
  const button = (label, title, run) => { const b = el('button', 'btn small', label); b.type = 'button'; b.title = title; b.addEventListener('click', run); $('heat-steps').append(b); return b; };
  const set = (v) => { const heat = clampHeat(v); if (heat === state.startHeat) return; remember(); state.startHeat = heat; update(); };
  [-1000, -100].forEach((d) => button(`${d}`, tr('Lower the hull heat'), () => set(state.startHeat + d)));
  [100, 1000].forEach((d) => button(`+${d}`, tr('Raise the hull heat'), () => set(state.startHeat + d)));
  $('heat-steps').append(el('span', 'row-break'));
  PRESETS.forEach((f) => { button(`${Math.round(f * 100)}%`, tr('Set hull heat to {n}% of the limit', { n: Math.round(f * 100) }), () => set(f * maxHeat)).dataset.preset = f; });
  $('heat-range').addEventListener('input', (e) => showHeat(Number(e.target.value)));
  $('heat-range').addEventListener('change', (e) => set(Number(e.target.value)));
}

/* cheap numbers that follow the slider while it is dragged; the full simulation runs when it is released */
function showHeat(heat) {
  const fill = heat / maxHeat, factor = fuelFactor(fill), eu = facts.coldEU * factor;
  $('heat-range').value = heat;
  $('heat-range').setAttribute('aria-valuetext', tr('{heat} heat, {percent}%', { heat: fmt(heat), percent: Math.round(fill * 100) }));
  const zone = zoneAt(heat);
  const now = $('zone-now'); now.className = `zone-now ${zone[2]}`; now.replaceChildren(el('b', null, `${tr('{heat} of {max} heat ({percent}%).', { heat: fmt(heat), max: fmt(maxHeat), percent: Math.round(fill * 100) })} `), document.createTextNode(zone[3]));
  const cycle = eu * 20 * facts.life;
  tiles($('heat-tiles'), [
    [tr('Output bonus'), `×${fixed2(factor)}`, tr('compared with a cold hull')],
    [tr('Output now'), tr('{n} EU/t', { n: whole(eu) }), facts.coldEU ? tr('cold: {n} EU/t', { n: whole(facts.coldEU) }) : tr('add {fuel} rods', { fuel: MODES[app.mode].label }), 'eu'],
    [tr('Gained from heat'), `+${tr('{n} EU/t', { n: whole(eu - facts.coldEU) })}`, tr('over the same rods cold')],
    [tr('EU per fuel cycle'), `${whole(cycle)}`, tr('if the hull stays at this heat')],
    [tr('EU per fuel cell'), facts.cells ? whole(cycle / facts.cells) : '0', tr('one cell = one single rod of fuel')],
    [tr('+1,000 heat adds'), tr('{n} EU/t', { n: whole(facts.coldEU * (fuelFactor(1000 / maxHeat) - 1)) }), tr('output rises in a straight line')],
  ]);
  document.querySelectorAll('#heat-steps [data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(clampHeat(Number(b.dataset.preset) * maxHeat) === heat)));
  if (curve) curve.mark(fill * 100);
}

function drawHeatLab() {
  const { hot, label } = MODES[app.mode];
  if (!hot) return;
  $('heat-h').textContent = tr('{fuel} heat bar', { fuel: label });
  $('heat-intro').textContent = tr('{fuel} output grows with how full the hull\'s heat limit is: ×1 when cold, ×{half} at 50%, close to ×{full} near the limit. The heat the rods make stays the same. Drag to set the hull heat your reactor runs at.', { fuel: label, half: times(fuelFactor(0.5)), full: times(fuelFactor(1)) });
  $('heat-range').max = maxHeat - 100;
  const points = (fn) => Array.from({ length: 101 }, (_, p) => [p, fn(p / 100)]);
  curve = lineChart($('chart-curve'), {
    label: tr('Output at each hull heat (EU/t)'),
    series: [
      { name: tr('Hot hull'), color: COLOR.hot, values: points((f) => facts.coldEU * fuelFactor(f)) },
      { name: tr('Same rods, cold hull'), color: COLOR.cold, values: points(() => facts.coldEU) },
    ],
    xMax: 100, xTitle: tr('Hull heat, % of its limit'), xFmt: (v) => `${Math.round(v)}%`, yFmt: (v) => tr('{n} EU/t', { n: whole(v) }),
    onPick: (p) => { const heat = clampHeat((p / 100) * maxHeat); remember(); state.startHeat = heat; update(); },
  });
  showHeat(clampHeat(state.startHeat));
  const steps = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99];
  table($('heat-table'), [tr('Hull heat'), tr('Heat'), tr('Bonus'), tr('EU/t'), tr('EU per fuel cycle'), tr('Around the reactor')], steps.map((p) => {
    const f = p / 100, eu = facts.coldEU * fuelFactor(f);
    return [`${p}%`, whole(f * maxHeat), `×${fixed2(fuelFactor(f))}`, whole(eu), whole(eu * 20 * facts.life), zoneAt(f * maxHeat)[3]];
  }));
}

function drawDrain(sim) {
  const lost = state.startHeat - sim.endHeat;
  $('heat-drain').hidden = !(sim.hasFuel && lost > 100);
  $('heat-drain').textContent = `${tr('This layout does not keep its heat: the hull goes from {from} to {to} during the cycle, so the bonus fades (average {eu} EU/t).', { from: fmt(state.startHeat), to: fmt(sim.endHeat), eu: whole(sim.avgEU) })} ` +
    tr('Reactor Heat Vents, Overclocked Heat Vents and exchangers that touch the hull pull heat out of it. Use Heat Vents, Advanced Heat Vents and Component Heat Vents to keep it hot.');
}

/* ---------- data panels ---------- */
let snaps = [], moment = null, charts = [], lastSim = null, timer = null;

function stop() { clearInterval(timer); timer = null; $('play').textContent = tr('▶ Play'); }

function showMoment(i) {
  if (i == null) {
    moment = null;
    $('time-now').textContent = tr('Grid shows the peak of each part');
    charts.forEach((c) => c.mark(null));
  } else {
    moment = i;
    const s = snaps[i];
    $('time-range').value = i;
    $('time-now').textContent = tr('{time} · {eu} EU/t · hull {heat}', { time: fmtTime(s.t * 20), eu: whole(s.eu), heat: fmt(s.heat) });
    charts.forEach((c) => c.mark(s.t));
  }
  drawCore(lastSim, moment == null ? null : snaps[moment]);
}

const snapAt = (t) => { const i = snaps.findIndex((s) => s.t >= t); return i < 0 ? snaps.length - 1 : i; };
const firstTrouble = (sim) => sim.events.find((e) => e.type === 'melted' || e.type === 'full' || e.type === 'explosion' || e.type === 'reflector');

function drawData(sim, replay) {
  stop(); lastSim = sim; moment = null; snaps = replay;
  if (!sim.hasFuel) { charts = []; return; }

  const budget = heatBudget(layout(), state.startHeat);
  const list = layout().flat().filter(Boolean);
  const coolingParts = list.filter((c) => ['vent', 'spread', 'exchanger', 'coolant', 'condensator'].includes(BY_CODE[c].group)).length;
  const rodsUsed = list.filter(isRod).length;
  const share = budget.made ? Math.min(100, Math.max(0, (budget.removed / budget.made) * 100)) : 100;
  const perCell = facts.cells ? (sim.verdict.cycle === 1 ? sim.safeEU : sim.totalEU) / facts.cells : 0;
  const drift = budget.hullDrift;
  const driftNote = Math.abs(drift) < 0.5 ? tr('hull heat holds steady') : drift > 0 ? tr('+1,000 hull heat every {time}', { time: fmtTime((1000 / drift) * 20) }) : tr('loses 1,000 hull heat every {time}', { time: fmtTime((1000 / -drift) * 20) });
  const perSecond = (v) => tr('{n} /s', { n: v });
  tiles($('data-tiles'), [
    [tr('Heat made'), perSecond(whole(budget.made)), tr('by all fuel rods')],
    [tr('Heat removed'), perSecond(one(budget.removed)), tr('{n}% of what is made, while parts warm up', { n: whole(share) }), sim.verdict.type === 'stable' || share >= 97 ? 'ok' : share >= 70 ? 'warn' : 'bad'],
    [tr('Heat piling up'), perSecond(signed(budget.kept)), tr('average over the first {time}', { time: fmtTime(Math.max(1, budget.seconds) * 20) })],
    [tr('Hull heat change'), perSecond(signed(drift)), driftNote, MODES[app.mode].hot && drift < -0.5 ? 'warn' : null],
    [tr('Pulses per fuel cell'), one(facts.pulses / facts.cells), tr('more pulses: more EU per fuel, much more heat')],
    [tr('EU per heat'), one((facts.coldEU * fuelFactor(state.startHeat / sim.maxHeat) * 20) / facts.made), tr('EU made for each point of heat')],
    [tr('EU per fuel cell'), whole(perCell), sim.verdict.cycle === 1 ? tr('before the first failure') : tr('over one fuel cycle'), 'eu'],
    [tr('Fuel per cycle'), trn(facts.cells, '{n} cell|{n} cells'), trn(rodsUsed, '{n} rod item|{n} rod items')],
    [tr('Cooling parts'), `${coolingParts}`, tr('{filled} of {all} slots filled', { filled: list.length, all: state.cols * ROWS })],
    [tr('Hull heat limit'), fmt(sim.maxHeat), sim.maxHeat > 10000 ? tr('raised by plating') : tr('plating raises it')],
  ]);

  $('time-range').max = snaps.length - 1; $('time-range').value = 0;
  $('jump-trouble').disabled = !firstTrouble(sim);
  const end = snaps[snaps.length - 1].t;
  const base = { xMax: end, xTitle: tr('Time since start'), xFmt: (v) => fmtTime(Math.round(v) * 20), onPick: (t) => { stop(); showMoment(snapAt(t)); } };
  const color = COLOR[MODES[app.mode].hot ? 'hot' : 'cold'];
  charts = [
    lineChart($('chart-eu'), { ...base, label: tr('Output over time (EU/t)'), yFmt: (v) => tr('{n} EU/t', { n: whole(v) }), series: [{ name: tr('Output'), color, values: snaps.map((s) => [s.t, s.eu]) }] }),
    lineChart($('chart-hull'), { ...base, label: tr('Hull heat over time'), yFmt: (v) => tr('{n} heat', { n: whole(v) }), series: [{ name: tr('Hull heat'), color, values: snaps.map((s) => [s.t, s.heat]) }], limit: { value: sim.maxHeat, label: tr('Explodes') } }),
  ];
  showMoment(null);

  table($('rod-table'), [tr('Rod'), tr('Row, column'), tr('Pulses per cell'), tr('EU/t'), tr('Heat per second'), tr('Sides that take heat')], facts.rods.map((r) => {
    const factor = fuelFactor(state.startHeat / sim.maxHeat);
    return [name(r.code), `${r.y + 1}, ${r.x + 1}`, r.pulses, power(r.coldEU * factor), whole(r.heat), r.coolers || el('span', 'bad-text', tr('0: all heat goes into the hull'))];
  }));
}

function drawReference() {
  const mode = app.mode, factor = fuelFactor(state.startHeat / maxHeat);
  $('ref-h').textContent = tr('What one {fuel} rod gives', { fuel: MODES[mode].label });
  $('ref-note').textContent = tr('EU/t and heat per second for one rod item, by how many of its four sides touch another fuel rod or a reflector.') +
    (MODES[mode].hot ? ` ${tr('EU/t is at {n}% hull heat; move the heat bar to change it.', { n: Math.round((state.startHeat / maxHeat) * 100) })}` : '');
  const rods = PARTS.filter((p) => p.kind === 'rod' && fitsMode(p.code, mode));
  table($('ref-table'), [tr('Rod'), tr('Alone'), tr('1 side'), tr('2 sides'), tr('3 sides'), tr('4 sides')], rods.map((p) => [name(p.code), ...[0, 1, 2, 3, 4].map((n) => {
    const st = rodStats(p, n); const box = el('span', 'pair');
    box.append(el('b', null, tr('{n} EU/t', { n: power(st.coldEU * factor) })), el('small', null, tr('{n} heat/s', { n: whole(st.heat) })));
    return box;
  })]));
}

function wireReplay() {
  $('time-range').addEventListener('input', (e) => { stop(); showMoment(Number(e.target.value)); });
  $('peak-view').addEventListener('click', () => { stop(); showMoment(null); });
  document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
    stop();
    if (b.dataset.jump === 'start') showMoment(0);
    else if (b.dataset.jump === 'end') showMoment(snaps.length - 1);
    else showMoment(snapAt(firstTrouble(lastSim).time));
  }));
  $('play').addEventListener('click', () => {
    if (timer) { stop(); return; }
    showMoment(moment == null || moment >= snaps.length - 1 ? 0 : moment);
    $('play').textContent = tr('❚❚ Pause');
    timer = setInterval(() => { if (moment >= snaps.length - 1) stop(); else showMoment(moment + 1); }, 60);
  });
}

/* ---------- wiring ---------- */
/* results, data and replay describe the last finished run: dim and lock them until the new one arrives */
function setStale(on) {
  ['results', 'data-body', 'heat-drain'].forEach((id) => { $(id).classList.toggle('stale', on); $(id).inert = on; });
  $('results').setAttribute('aria-busy', String(on));
}

/* everything cheap is drawn at once; the rest follows when the worker answers */
function update() {
  save();
  showScheme();
  $('chambers').value = state.cols - MIN_COLS;
  if (document.activeElement !== $('start-heat')) $('start-heat').value = state.startHeat;
  $('undo').disabled = !history[app.mode].length;
  readFacts();
  /* plating never breaks, so the hull's limit is known without simulating */
  maxHeat = layout().flat().reduce((a, c) => a + ((c && BY_CODE[c].addHeat) || 0), 10000);
  const fuelled = hasRods();
  $('data-empty').hidden = fuelled; $('data-body').hidden = !fuelled;

  stop(); moment = null; setStale(true);
  drawCore({ peaks: state.grid.map(() => []), events: [] });
  if (!$('results').children.length) $('results').append(el('p', 'none', tr('Simulating…')));
  drawHeatLab(); drawReference(); drawCost();

  simulateDesign({ layout: layout(), startHeat: state.startHeat }, ({ sim, snaps: replay }) => {
    setStale(false);
    drawResults(sim); drawDrain(sim); drawData(sim, replay);
    if (!sim.hasFuel) drawCore(sim);
  }, () => {
    $('results').classList.remove('stale');
    $('results').replaceChildren(el('p', 'none', tr('The simulation could not run. Reload the page to try again.')));
  });
}

function setMode(mode) {
  app.mode = mode; state = app.designs[mode];
  app.lastIn[MODES[mode].hot] = mode;                         // each group reopens on the fuel you left it on
  document.querySelectorAll('#groups button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hot === String(MODES[mode].hot))));
  document.querySelectorAll('#modes button').forEach((b) => { b.hidden = b.dataset.hot !== String(MODES[mode].hot); });
  document.body.dataset.hot = MODES[mode].hot;
  document.querySelectorAll('.modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('results').replaceChildren();                              // the other tab's results would only mislead
  palette(); showBrush(); update();
}

for (let n = 0; n <= MAX_COLS - MIN_COLS; n++) {
  const o = el('option', null, `${n} (${n + MIN_COLS} × ${ROWS})`); o.value = n; $('chambers').append(o);
}
$('chambers').addEventListener('change', (e) => { remember(); state.cols = MIN_COLS + Number(e.target.value); update(); });
$('start-heat').addEventListener('change', (e) => { remember(); state.startHeat = Math.min(50000, Math.max(0, Math.round(Number(e.target.value) || 0))); e.target.value = state.startHeat; update(); });
$('clear').addEventListener('click', () => { remember(); state.grid = emptyGrid(); state.startHeat = 0; update(); });
$('undo').addEventListener('click', () => { const last = history[app.mode].pop(); if (last) { Object.assign(state, JSON.parse(last)); update(); } });
/* ---------- ready schemas (data/reactor-schemes.json: one list per fuel) ---------- */
const schemeRows = (scheme) => scheme.rows.map((r) => r.split(' ').map((c) => (c === '..' ? null : c)));
/* the schema that is on the grid unchanged, if any */
function loadedScheme() {
  const now = JSON.stringify(layout());
  return (reactor.schemes[app.mode] || []).find((s) => JSON.stringify(schemeRows(s)) === now);
}
function showScheme() {
  const found = loadedScheme(), note = $('scheme-note');
  $('schema').value = found ? `${app.mode}:${found.id}` : '';
  note.hidden = !found;
  if (found) note.replaceChildren(el('b', null, `${tr('Schema {fuel}', { fuel: MODES[app.mode].label })}: ${found.name}. `), `${found.tag}. ${found.text}`, el('small', null, found.source));
}
{
  const first = el('option', null, tr('Choose…')); first.value = ''; $('schema').append(first);
  Object.keys(MODES).forEach((mode) => {
    const group = el('optgroup'); group.label = tr('Schema {fuel}', { fuel: MODES[mode].label });
    (reactor.schemes[mode] || []).forEach((s) => { const o = el('option', null, s.name); o.value = `${mode}:${s.id}`; group.append(o); });
    if (group.children.length) $('schema').append(group);
  });
}
/* loading one switches to its fuel; Undo brings back what that fuel's grid held before */
$('schema').addEventListener('change', (e) => {
  const [mode, id] = e.target.value.split(':');
  const scheme = (reactor.schemes[mode] || []).find((s) => s.id === id);
  if (!scheme) return;
  if (mode !== app.mode) setMode(mode);
  remember();
  const rows = schemeRows(scheme);
  state.grid = emptyGrid(); rows.forEach((r, y) => r.forEach((c, x) => { state.grid[y][x] = c; }));
  state.cols = rows[0].length; state.startHeat = scheme.startHeat;
  update();
});

GROUP_TABS.forEach(({ hot, label, note }) => {
  const b = el('button'); b.type = 'button'; b.dataset.hot = hot;
  b.append(el('b', null, label), el('small', null, note));
  b.addEventListener('click', () => {
    if (MODES[app.mode].hot === hot) return;
    const last = app.lastIn[hot];
    setMode(fuelsIn(hot).includes(last) ? last : fuelsIn(hot)[0]);
  });
  $('groups').append(b);
});
Object.entries(MODES).forEach(([id, m]) => {
  const b = el('button'); b.type = 'button'; b.dataset.mode = id; b.dataset.hot = m.hot;
  b.append(el('b', null, m.label), el('small', null, m.hot ? tr('Heat: up to ×{n}', { n: times(heatFactor(BY_CODE[m.brush], 1)) }) : tr('Steady output')));
  b.addEventListener('click', () => { if (id !== app.mode) setMode(id); });
  $('modes').append(b);
});
$('with-hull').checked = app.withHull;
$('with-hull').addEventListener('change', (e) => { app.withHull = e.target.checked; save(); drawCost(); });

buildCore(); buildHeatBar(); wireReplay(); setMode(app.mode);
