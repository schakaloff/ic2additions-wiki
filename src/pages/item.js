import '../lib/lang-menu.js';
import { aboutRod } from '../lib/rod-info.js';
import { aboutArmor } from '../lib/armor-info.js';
import { aboutWeapon } from '../lib/weapon-info.js';
import { aboutTool } from '../lib/tool-info.js';
import { aboutPower } from '../lib/power-info.js';
import { PARTS } from '../reactor/sim.js';
import { tr, trn, trx } from '../lib/i18n.js';
import { el, link, craftingIcon, ic2Pages, oreGen, obtainNotes, itemHref, itemInfo, itemCategories, fluidInfo, modOf, ticket, craftBoard, producedBy, usedIn, craftsOf, craftsUsing, fmt, machineHref, machines, items, initTooltip } from '../lib/wiki.js';

const page = document.getElementById('page');
initTooltip();

const RARITY = { Common: '#eaf3ff', Uncommon: '#ffe566', Rare: '#6fe3ff', Epic: '#ff8cff' };
const recipes = (n) => trn(n, '{n} recipe|{n} recipes');
const list = (a) => (a.length < 2 ? a.join('') : tr('{some} or {last}', { some: a.slice(0, -1).join(', '), last: a[a.length - 1] }));
const RARITY_NAME = { Common: tr('Common'), Uncommon: tr('Uncommon'), Rare: tr('Rare'), Epic: tr('Epic') };

function groupByMachine(entries) {
  const g = new Map();
  entries.forEach(({ m, r }) => { if (!g.has(m.id)) g.set(m.id, { m, rs: [] }); g.get(m.id).rs.push(r); });
  return [...g.values()];
}

/* ways to get an item that are not recipes, or why there is none */
function otherSources(key) {
  const out = [];
  const spentFrom = PARTS.filter((p) => p.depleted === key);
  if (spentFrom.length) {
    const p = el('p', 'about-text');
    p.append(tr('Left in the reactor when one of these fuel rods is used up: '));
    spentFrom.forEach((rod, n) => p.append(...(n ? [n === spentFrom.length - 1 ? tr(' or ') : ', '] : []), link(itemHref(rod.key), itemInfo(rod.key).name)));
    p.append('.');
    out.push({ title: link('reactor.html', tr('Nuclear reactor')), icon: itemInfo('ic2:te:22').icon, body: p });
  }
  const ore = oreGen[key];
  if (ore) out.push({ title: tr('Mining'), icon: itemInfo(key).icon, body: el('p', 'about-text', tr('Generates in the Overworld between Y {minY} and {maxY}, in small veins. The game makes {tries} attempts to place a vein in each chunk.', ore)) });
  return out;
}

/* a heading for one way of getting or using an item, with that way's icon */
function wayHeading(icon, ...title) {
  const h = el('h3', 'mh');
  if (icon) { const img = el('img'); img.src = icon; img.alt = ''; img.width = 24; img.height = 24; h.append(img); }
  h.append(...title);
  return h;
}

/* crafting grids + one recipe list per machine */
function recipeBlock(id, title, crafts, entries, key) {
  const s = el('section', 'panel'); s.id = id; s.append(el('h2', null, title));
  if (!crafts.length && !entries.length) return { s, n: 0 };
  if (crafts.length) {
    s.append(wayHeading(craftingIcon, tr('Crafting')));
    const wrap = el('div', 'craft-list');
    crafts.forEach((c) => { const box = el('div', 'craft-inline'); box.append(craftBoard(c, key)); wrap.append(box); });
    s.append(wrap);
  }
  groupByMachine(entries).forEach(({ m, rs }) => {
    const h = wayHeading(null, link(machineHref(m), m.title), el('span', null, ` · ${recipes(rs.length)}`));
    const ic = itemInfo(m.block).icon;
    if (ic) { const a = link(machineHref(m), ''); a.title = m.title; a.setAttribute('aria-hidden', 'true'); a.tabIndex = -1; const img = el('img'); img.src = ic; img.alt = ''; img.width = 24; img.height = 24; a.append(img); h.prepend(a); }
    s.append(h);
    const ol = el('ol', 'tickets'); rs.forEach((r) => ol.append(ticket(r, m, { showMachine: true, hit: key }))); s.append(ol);
  });
  return { s, n: crafts.length + entries.length };
}

function render() {
  const key = decodeURIComponent(location.hash.slice(1));
  const info = items[key];
  page.replaceChildren();
  if (!info) {
    document.title = `${tr('Item not found')} · IC2Additions Wiki`;
    const box = el('section', 'notfound');
    box.append(el('h1', null, tr('Item not found')), el('p', null, key ? tr('No page exists for “{key}”.', { key }) : tr('No item was selected.')));
    const p = el('p'); p.append(...trx('Browse {link} to find it.', { link: link('items.html', tr('all items')) })); box.append(p);
    page.append(box); return;
  }
  document.title = `${info.name} · IC2Additions Wiki`;

  const about = aboutRod(key) || aboutArmor(key) || aboutWeapon(key) || aboutTool(key) || aboutPower(key);
  const made = producedBy[key] || [], crafts = craftsOf(key);
  /* some recipes make only a fluid */
  const resultName = ({ r }) => (r.outputs[0] ? itemInfo(r.outputs[0].key).name : fluidInfo((r.fluidOutputs[0] || {}).fluid).name);
  const used = (usedIn[key] || []).slice().sort((a, b) => resultName(a).localeCompare(resultName(b)));
  const craftsU = craftsUsing(key).filter((c) => c.output.key !== key);
  const obtain = recipeBlock('obtain', tr('How to get'), crafts, made, key);
  const usedBlock = recipeBlock('used', tr('Used as an ingredient'), craftsU, used, key);
  const extra = otherSources(key);
  extra.forEach(({ title, icon, body }) => obtain.s.append(wayHeading(icon, title), body));
  const nObtain = obtain.n + extra.length, nUsed = usedBlock.n;
  if (!nObtain) obtain.s.append(el('p', 'none', obtainNotes[key] || tr('This wiki has no recipe for this item. It may come from IndustrialCraft 2 or Minecraft, or be a base material.')));
  if (!nUsed) usedBlock.s.append(el('p', 'none', tr('No recipe on this wiki uses this item.')));

  /* ---- main column ---- */
  const main = el('div', 'item-main');
  const cat = itemCategories.find((c) => c.id === info.cat);
  const crumb = el('p', 'crumb'); crumb.append(link('items.html', tr('Items')));
  if (cat) crumb.append(' / ', link('items.html#' + cat.id, cat.title));
  crumb.append(' / ' + info.name);
  main.append(crumb, el('h1', null, info.name));

  /* wherever the ways of making an item are listed, the crafting table comes first, then the machines */
  const makers = [...(crafts.length ? [tr('the crafting table')] : []), ...groupByMachine(made).map(({ m }) => tr('the {machine}', { machine: m.title }))];
  let s = tr('{name} is an item from {mod}.', { name: info.name, mod: modOf(key) });
  if (makers.length) s += ` ${tr('It is made in {places}.', { places: list(makers) })}`;
  s += ` ${nUsed ? trn(nUsed, 'It is an ingredient in {n} recipe.|It is an ingredient in {n} recipes.') : tr('No recipe on this wiki uses it yet.')}`;
  const intro = el('p', 'intro', s);
  const asMachine = machines.find((x) => x.block === key) || ic2Pages.find((x) => x.block === key);
  if (asMachine) { intro.append(' ', ...trx('See the {page} for its recipe list and specs.', { page: link(machineHref(asMachine), tr('machine page')) })); }
  main.append(intro);

  const toc = el('nav', 'toc'); toc.setAttribute('aria-label', tr('Contents')); toc.append(el('b', null, tr('Contents')));
  const ul = el('ul');
  [...(about ? [['about', tr('About')]] : []), ['obtain', tr('How to get'), nObtain], ['used', tr('Used as an ingredient'), nUsed]].forEach(([id, label, n]) => {
    const li = el('li'); const a = link('#' + id, label);
    a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
    li.append(a); if (n != null) li.append(el('span', null, ` ${n}`)); ul.append(li);
  });
  toc.append(ul); main.append(toc, ...(about ? [about] : []), obtain.s, usedBlock.s);

  /* ---- infobox ---- */
  const box = el('aside', 'infobox'); box.setAttribute('aria-label', tr('{name} details', { name: info.name }));
  const title = el('h2', 'ib-title', info.name); title.style.setProperty('--rar', RARITY[info.rarity] || RARITY.Common);
  const art = el('div', 'ib-art');
  if (info.icon) { const img = el('img'); img.src = info.icon; img.alt = ''; img.width = 128; img.height = 128; art.append(img); }
  const dl = el('dl');
  const row = (k, v) => { const d = el('div'); d.append(el('dt', null, k)); const dd = el('dd'); if (v instanceof Node) dd.append(v); else dd.textContent = v; d.append(dd); dl.append(d); };
  row(tr('Mod'), modOf(key));
  if (cat) row(tr('Type'), cat.title);
  row('ID', el('code', null, key));
  if (info.rarity) { const r = el('span', 'rar'); const sw = el('i'); sw.style.background = RARITY[info.rarity] || RARITY.Common; r.append(sw, RARITY_NAME[info.rarity] || info.rarity); row(tr('Rarity'), r); }
  if (info.maxStack != null) row(tr('Stack size'), fmt(info.maxStack));
  if (info.maxDamage != null && !(info.armor && info.armor.charge) && !info.weapon && !info.tool && !info.battery) row(tr('Durability'), info.maxDamage > 0 ? fmt(info.maxDamage) : tr('None'));
  if (makers.length) {
    const ml = el('span', 'made');
    const places = [...(crafts.length ? [tr('Crafting table')] : []), ...groupByMachine(made).map(({ m }) => link(machineHref(m), m.title))];
    places.forEach((p, n) => ml.append(...(n ? [', ', p] : [p])));
    row(tr('Made in'), ml);
  }
  row(tr('Used in'), nUsed ? recipes(nUsed) : tr('Nothing yet'));
  box.append(title, art, dl);
  page.append(main, box);
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
