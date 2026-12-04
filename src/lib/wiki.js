/* Shared helpers for every wiki page. */
import data from '../generated/bundle.json';
import { lang, locale, tr, trn } from './i18n.js';
import { localize } from './localize.js';

if (lang !== 'en') localize(data);

export const { machines, items, fluids, crafting, categories, itemCategories, reactor, ic2Recipes, ic2Machines, craftingIcon, oreGen, obtainNotes, structures, digitalMiner } = data;
export const byId = Object.fromEntries(machines.map((m) => [m.id, m]));
export const MODS = { ic2additions: 'IC2 Additions', ic2: 'IndustrialCraft 2', minecraft: 'Minecraft' };

export const fmt = (n) => n.toLocaleString(locale);
export const itemInfo = (k) => items[k] || { name: k, icon: null };
export const fluidInfo = (k) => fluids[k] || { name: k, icon: null };
export const modOf = (k) => MODS[k.split(':')[0]] || k.split(':')[0];
export const itemHref = (k) => `item.html#${encodeURIComponent(k)}`;
export const machineHref = (m) => `machine.html#${m.id}`;
const shortFluid = (mb) => (mb >= 1000 ? tr('{n}B', { n: fmt(+(mb / 1000).toFixed(1)) }) : `${mb}`);
export const fmtTime = (ticks) => {
  const s = ticks / 20;
  if (s >= 3600) return tr('{n} h', { n: fmt(+(s / 3600).toFixed(1)) });
  if (s >= 120) return tr('{n} min', { n: Math.round(s / 60) });
  return tr('{n} s', { n: fmt(+s.toFixed(1)) });
};

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
export const link = (href, text) => { const a = el('a', null, text); a.href = href; return a; };

/* One inventory slot. Items link to their page; fluids, blanks and tooltips-only cells do not. */
export function slot({ key, count = 1, fluid = null, chance = null, alts = null, blank = false, index = 0, hit = false }) {
  if (blank) { const b = el('div', 'slot blank'); b.setAttribute('aria-hidden', 'true'); return b; }
  const info = fluid != null ? fluidInfo(key) : itemInfo(key);
  const b = fluid != null ? el('div', 'slot fluid') : el('a', 'slot' + (hit ? ' hit' : '') + (alts ? ' any' : ''));
  if (fluid == null) b.href = itemHref(key);
  b.style.setProperty('--i', index);
  b.dataset.name = info.name;
  b.dataset.mod = fluid != null ? tr('Fluid') : modOf(key);
  b.dataset.count = fluid != null ? tr('{n} mB', { n: fmt(fluid) }) : count;
  if (chance != null && chance < 100) b.dataset.chance = chance;
  if (alts) b.dataset.alts = alts.map((k) => itemInfo(k).name).join(', ');
  if (fluid != null) { b.tabIndex = 0; b.setAttribute('role', 'img'); }
  const bits = [];
  if (fluid != null) bits.push(tr('{n} mB', { n: fmt(fluid) })); else if (count > 1) bits.push(`${count}×`);
  bits.push(info.name);
  if (chance != null && chance < 100) bits.push(tr('{n}% chance', { n: chance }));
  b.setAttribute('aria-label', bits.join(' ') + (fluid == null ? tr('. Open item page') : ''));

  if (info.icon) {
    const img = el('img'); img.src = info.icon; img.alt = ''; img.width = 36; img.height = 36; b.append(img);
  } else b.append(el('span', 'ph', '?'));
  if (fluid != null) b.append(el('span', 'n', shortFluid(fluid)));
  else if (count > 1) b.append(el('span', 'n', String(count)));
  if (chance != null && chance < 100) b.append(el('span', 'pct', `${chance}%`));
  return b;
}

export function arrowSvg(cls) {
  const a = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  a.setAttribute('viewBox', '0 0 48 24'); a.setAttribute('class', cls); a.setAttribute('aria-hidden', 'true');
  a.innerHTML = '<path d="M0 12h38M30 4l10 8-10 8"/>';
  return a;
}

/* per-recipe numbers a machine displays (its `params` list in machines.json) */
const KINDS = {
  eu: (v) => ({ text: tr('{n} EU', { n: fmt(v) }), cls: 'eu' }),
  ticks: (v) => ({ text: fmtTime(v), cls: 'time' }),
  heat: (v) => (v > 0 ? { text: tr('{n} heat', { n: fmt(v) }), cls: 'heat' } : null),
  water: (v) => (v > 0 ? { text: tr('{n} mB/t water', { n: fmt(v) }), cls: 'fluid' } : null),
  pe: (v) => ({ text: tr('{n} PE/t', { n: fmt(v) }), cls: 'pe' }),
};
function chips(m, r) {
  const box = el('div', 'chips');
  (m.params || []).forEach((p) => {
    const v = r.params[p.field]; if (v == null) return;
    const c = KINDS[p.kind] && KINDS[p.kind](v); if (!c) return;
    box.append(el('span', `chip ${c.cls}`, c.text));
  });
  if (r.added) box.append(el('span', 'chip by-mod', 'IC2 Additions'));
  return box;
}

/* inputs -> (machine) -> outputs. `hit` marks the item the page is about. */
export function ticket(r, m, { showMachine = false, hit = null } = {}) {
  const li = el('li', 'ticket');
  const ins = el('div', 'row in'); ins.setAttribute('role', 'group'); ins.setAttribute('aria-label', tr('Inputs'));
  r.inputs.forEach((i) => ins.append(slot({ key: i.key, count: i.count, hit: i.key === hit })));
  r.fluidInputs.forEach((f) => ins.append(slot({ key: f.fluid, fluid: f.amount })));

  const mid = el('div', 'mid');
  if (showMachine) {
    const a = link(machineHref(m), ''); a.className = 'machine'; a.title = m.title;
    a.setAttribute('aria-label', tr('Made in the {machine}', { machine: m.title }));
    const img = el('img'); img.src = itemInfo(m.block).icon; img.alt = ''; img.width = 28; img.height = 28; a.append(img); mid.append(a);
  }
  mid.append(arrowSvg('flow'), chips(m, r));

  const outs = el('div', 'row out'); outs.setAttribute('role', 'group'); outs.setAttribute('aria-label', tr('Outputs'));
  r.outputs.forEach((o, n) => {
    const chance = n === 0 ? r.params.chanceOutput : n === 1 ? r.params.chanceOutput2 : null;
    outs.append(slot({ key: o.key, count: o.count, hit: o.key === hit, chance }));
  });
  r.fluidOutputs.forEach((f) => outs.append(slot({ key: f.fluid, fluid: f.amount })));
  li.append(ins, mid, outs);
  return li;
}

/* shaped or shapeless crafting recipe */
export function craftBoard(c, hit = null) {
  const wrap = el('div', 'craft-board');
  const shaped = c.type === 'shaped';
  const cols = shaped ? c.width : Math.min(3, Math.max(2, c.cells.length));
  const grid = el('div', 'craft-grid'); grid.style.setProperty('--cols', cols);
  grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', shaped ? tr('Crafting grid') : tr('Shapeless crafting'));
  c.cells.forEach((cell, n) => {
    if (!cell) { grid.append(slot({ blank: true })); return; }
    const hitCell = hit && (cell.key === hit || (cell.alts || []).includes(hit));
    grid.append(slot({ key: cell.key, alts: cell.alts, index: n, hit: hitCell }));
  });
  const out = el('div', 'craft-grid one'); out.append(slot({ key: c.output.key, count: c.output.count, index: 3, hit: c.output.key === hit }));
  wrap.append(grid, arrowSvg('craft-arrow'), out);
  if (!shaped) wrap.append(el('span', 'tag', tr('Shapeless')));
  return wrap;
}

/* IC2's machines (and the furnace), shaped like the mod's own so recipe rows and machine pages work for both. They list
 * the recipes behind what the mod uses, those the mod adds first. They are not on the Machines page. */
export const ic2Pages = ic2Machines.map((m) => {
  const recipes = ic2Recipes.filter((r) => r.machine === m.id).sort((a, b) => !!b.added - !!a.added).map((r) => ({
    inputs: r.inputs, outputs: r.outputs, fluidOutputs: [], added: !!r.added,
    fluidInputs: r.amount ? [{ fluid: 'water', amount: r.amount }] : [], params: r.minHeat ? { minHeat: r.minHeat } : {},
  }));
  return { ...m, id: `ic2-${m.id}`, ic2: true, recipes, params: [{ field: 'minHeat', kind: 'heat' }] };
});
ic2Pages.forEach((m) => { byId[m.id] = m; });

/* ---------- lookups ---------- */
export const producedBy = {}, usedIn = {};
[...machines, ...ic2Pages].forEach((m) => m.recipes.forEach((r) => {
  new Set(r.outputs.map((o) => o.key)).forEach((k) => (producedBy[k] ||= []).push({ m, r }));
  new Set(r.inputs.map((i) => i.key)).forEach((k) => (usedIn[k] ||= []).push({ m, r }));
}));
export const craftsOf = (k) => crafting.filter((c) => c.output.key === k);
export const craftsUsing = (k) => crafting.filter((c) => c.cells.some((cl) => cl && (cl.key === k || (cl.alts || []).includes(k))));

/* ---------- tooltip (Minecraft-style) ---------- */
export function initTooltip() {
  const tip = el('div', 'tip'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.append(tip);
  function show(target) {
    const b = target.closest && target.closest('.slot');
    if (!b || b.classList.contains('blank')) { tip.hidden = true; return null; }
    tip.replaceChildren();
    const c = b.dataset.count;
    tip.append(el('b', null, (c && c !== '1' ? `${c} × ` : '') + b.dataset.name));
    if (b.dataset.chance) tip.append(el('span', null, tr('{n}% chance', { n: b.dataset.chance })));
    if (b.dataset.alts) tip.append(el('span', null, tr('Any of: {list}', { list: b.dataset.alts })));
    if (b.dataset.mod) tip.append(el('small', null, b.dataset.mod));
    tip.hidden = false;
    return b;
  }
  function place(x, y) {
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(x + pad, innerWidth - w - 6) + 'px';
    tip.style.top = Math.min(y + pad, innerHeight - h - 6) + 'px';
  }
  const hide = () => { tip.hidden = true; };
  document.addEventListener('pointermove', (e) => { if (show(e.target)) place(e.clientX, e.clientY); });
  document.addEventListener('focusin', (e) => { const b = show(e.target); if (b) { const r = b.getBoundingClientRect(); place(r.left, r.bottom); } });
  document.addEventListener('focusout', hide);
  document.addEventListener('scroll', hide, { passive: true });
}
