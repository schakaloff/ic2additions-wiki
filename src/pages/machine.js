import '../lib/lang-menu.js';
import { tr, trn, trx } from '../lib/i18n.js';
import { pelletList } from '../lib/pellet-list.js';
import { drillList } from '../lib/drill-list.js';
import { buildGuide } from '../lib/build-guide.js';
import { structurePower } from '../lib/structure-power.js';
import { structures, byId, categories, el, link, itemInfo, fluidInfo, ticket, craftBoard, craftsOf, producedBy, initTooltip } from '../lib/wiki.js';

function showMachine() {
  const page = document.getElementById('page');
  initTooltip();

  const id = decodeURIComponent(location.hash.slice(1));
  const m = byId[id];
  if (!m) {
    document.title = `${tr('Machine not found')} · IC2Additions Wiki`;
    const box = el('section', 'notfound'); box.append(el('h1', null, tr('Machine not found')));
    const p = el('p'); p.append(...trx('Pick one from the {list}.', { list: link('machines.html', tr('machine list')) })); box.append(p);
    page.append(box); return;
  }
  document.title = `${m.title} · IC2Additions Wiki`;
  const self = itemInfo(m.block);

  /* hero */
  const hero = el('section', 'hero');
  const copy = el('div', 'hero-copy');
  const portrait = el('div', 'portrait'); portrait.setAttribute('aria-hidden', 'true');
  if (self.icon) { const img = el('img'); img.src = self.icon; img.alt = ''; img.width = 128; img.height = 128; portrait.append(img); }
  const text = el('div');
  const h1 = el('h1', m.title.length > 18 ? 'long' : null, m.title);
  const cat = categories.find((c) => c.id === m.category);
  const crumb = el('p', 'crumb'); crumb.append(link('machines.html', tr('Machines')), ' / ', ...(m.ic2 ? ['IndustrialCraft 2'] : [link('machines.html#' + m.category, cat ? cat.title : '')]));
  text.append(crumb, h1, el('p', 'summary', m.summary), el('p', 'description', m.ic2 ? tr('This page lists the recipes needed to make what IC2 Additions uses. The ones marked “IC2 Additions” are added by this mod and come first.') : m.description));
  { const itemLink = el('p', 'description'); itemLink.append(tr('Item page: '), link(`item.html#${encodeURIComponent(m.block)}`, self.name)); text.append(itemLink); }
  copy.append(portrait, text); hero.append(copy);

  const crafts = craftsOf(m.block);
  if (crafts.length) {
    const craft = el('div', 'craft');
    craft.append(el('h2', null, tr('Crafting recipe')));
    crafts.forEach((c) => { const box = el('div', 'craft-one'); box.append(craftBoard(c)); craft.append(box); });
    hero.append(craft);
  }
  page.append(hero);

  /* stats */
  const specs = el('section', 'specs'); specs.setAttribute('aria-label', tr('Specifications'));
  const dl = el('dl');
  const stats = m.stats || [];
  const rows = Math.ceil(stats.length / 5), cols = Math.ceil(stats.length / rows);   // balanced rows, no lone orphan
  dl.style.setProperty('--cols', cols);
  stats.forEach((s, n) => {
    const d = el('div', (n % cols === 0 ? 'first-col ' : '') + (n < cols ? 'first-row' : '')); d.append(el('dt', null, s.label), el('dd', null, s.value)); dl.append(d);
  });
  specs.append(dl); if (!m.ic2) page.append(specs);
  if (m.id === 'rt_gen') page.append(pelletList());
  if (m.id === 'digital_miner') page.append(drillList());
  if (structures[m.id]?.power) page.append(structurePower(structures[m.id].power));
  if (structures[m.id]) page.append(buildGuide(structures[m.id]));

  /* how to get: crafting is shown in the hero; other machines that make this one are grouped by machine */
  const made = producedBy[m.block] || [];
  const page2 = () => {
    const s = el('section', 'panel made-in');
    s.append(el('h2', null, crafts.length ? tr('Also made in') : tr('How to get')));
    if (!made.length) { s.append(el('p', 'none', tr('No recipe for this machine is registered in the mod.'))); return s; }
    const groups = new Map();
    made.forEach(({ m: mm, r }) => { if (!groups.has(mm.id)) groups.set(mm.id, { mm, rs: [] }); groups.get(mm.id).rs.push(r); });
    groups.forEach(({ mm, rs }) => {
      const h = el('h3', 'mh'); const ic = itemInfo(mm.block).icon;
      if (ic) { const img = el('img'); img.src = ic; img.alt = ''; img.width = 24; img.height = 24; h.append(img); }
      h.append(link(`machine.html#${mm.id}`, mm.title), el('span', null, ` · ${trn(rs.length, '{n} recipe|{n} recipes')}`));
      const ol = el('ol', 'tickets'); rs.forEach((r) => ol.append(ticket(r, mm, { showMachine: false, hit: m.block })));
      s.append(h, ol);
    });
    return s;
  };

  if (made.length || (!crafts.length && !m.ic2)) page.append(page2());

  /* recipes */
  const sec = el('section', 'recipes');
  const head = el('div', 'recipes-head');
  const left = el('div'); left.append(el('h2', null, tr('What it can make')));
  const count = el('p', 'count'); count.setAttribute('aria-live', 'polite'); left.append(count);
  const tools = el('div', 'tools');
  const q = el('input'); q.type = 'search'; q.placeholder = tr('Search by item or fluid'); q.autocomplete = 'off'; q.setAttribute('aria-label', tr('Search recipes'));
  const sort = el('select'); sort.setAttribute('aria-label', tr('Sort recipes'));
  [['default', tr('Default order')], ['name', tr('Result name')]].forEach(([v, label]) => { const o = el('option', null, label); o.value = v; sort.append(o); });
  /* on an IC2 machine, one click leaves just the recipes this mod adds */
  const mine = el('input'); mine.type = 'checkbox';
  const modRecipes = m.recipes.filter((r) => r.added).length;
  if (m.ic2 && modRecipes && modRecipes < m.recipes.length) {
    const label = el('label', 'only-mod'); label.append(mine, tr('Only IC2 Additions ({n})', { n: modRecipes })); tools.append(label);
  }
  tools.append(q, sort); head.append(left, tools);
  const list = el('ol', 'tickets');
  const empty = el('p', 'empty', tr('No recipe uses that item or fluid. Clear the search to see all recipes.')); empty.hidden = true;
  sec.append(head, list, empty);
  if (!m.recipes.length) { count.textContent = tr('No recipes yet'); tools.hidden = true; } else page.append(sec);

  const model = m.recipes.map((r, idx) => {
    const names = [...r.inputs, ...r.outputs].map((i) => itemInfo(i.key).name).concat([...r.fluidInputs, ...r.fluidOutputs].map((f) => fluidInfo(f.fluid).name));
    const first = r.outputs[0] ? itemInfo(r.outputs[0].key).name : (r.fluidOutputs[0] ? fluidInfo(r.fluidOutputs[0].fluid).name : '');
    return { r, idx, haystack: names.join('\n').toLowerCase(), sortName: first };
  });
  function render() {
    const needle = q.value.trim().toLowerCase();
    const rows = model.filter((x) => (!mine.checked || x.r.added) && (!needle || x.haystack.includes(needle)));
    if (sort.value === 'name') rows.sort((a, b) => a.sortName.localeCompare(b.sortName));
    list.replaceChildren(...rows.map((x) => ticket(x.r, m)));
    empty.hidden = rows.length > 0;
    count.textContent = needle ? tr('{shown} of {all} recipes match “{search}”', { shown: rows.length, all: m.recipes.length, search: q.value.trim() }) : trn(m.recipes.length, '{n} recipe|{n} recipes');
  }
  q.addEventListener('input', render); sort.addEventListener('change', render); mine.addEventListener('change', render); render();
  window.addEventListener('hashchange', () => location.reload());
}

showMachine();
