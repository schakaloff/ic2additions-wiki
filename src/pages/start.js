import '../lib/lang-menu.js';
/* Getting Started, the home page: what the mod adds and the order to build it in. The words, and which machines and
 * items each step shows, are in data/getting-started.json; test/start.test.js checks the order against the recipes. */
import guide from '../../data/getting-started.json';
import { tr, trn } from '../lib/i18n.js';
import { machines, categories, items, itemCategories, byId, el, link, slot, itemInfo, machineHref, initTooltip } from '../lib/wiki.js';

initTooltip();
const page = document.getElementById('start');
document.getElementById('intro').textContent = tr(guide.intro);

const section = (id, title) => { const s = el('section', 'cat'); s.id = id; const h = el('div', 'cat-head'); h.append(el('h2', null, title)); s.append(h); return s; };

/* ---------- overview ---------- */
const adds = section('overview', tr('What the mod adds'));
function tile(href, title, text, count) {
  const li = el('li'); const a = el('a', 'tile-link'); a.href = href;
  a.append(el('b', null, title), el('span', null, text), el('small', null, count)); li.append(a); return li;
}
const machineTiles = el('ul', 'overview');
categories.forEach((c) => {
  const n = machines.filter((m) => m.category === c.id).length;
  if (n) machineTiles.append(tile(`machines.html#${c.id}`, c.title, c.blurb, trn(n, '{n} machine|{n} machines')));
});
const itemTiles = el('ul', 'overview');
['tools', 'armor', 'weapons', 'batteries', 'fuel', 'ores', 'components'].forEach((id) => {
  const c = itemCategories.find((x) => x.id === id), n = Object.values(items).filter((i) => i.cat === id).length;
  if (c && n) itemTiles.append(tile(`items.html#${id}`, c.title, c.blurb, trn(n, '{n} item|{n} items')));
});
itemTiles.append(tile('reactor.html', tr('Reactor Planner'), tr('Design a nuclear reactor, test its heat and see what it costs.'), tr('Tool')));
adds.append(el('h3', null, tr('Machines')), machineTiles, el('h3', null, tr('Items and tools')), itemTiles);

/* ---------- step by step ---------- */
const path = section('steps', tr('Step by step'));
path.append(el('p', 'about-text', tr(guide.before)));
const list = el('ol', 'stages');
guide.stages.forEach((stage, i) => {
  const li = el('li', 'stage'); li.id = `step-${stage.id}`;   /* prefixed: ids like "power" are styled elsewhere */
  const head = el('div', 'stage-head'); head.append(el('span', 'stage-num', String(i + 1)), el('h3', null, tr(stage.title)));
  li.append(head, ...stage.text.map((x) => el('p', 'about-text', tr(x))));
  if (stage.machines.length) {
    const ul = el('ul', 'stage-machines');
    stage.machines.forEach((id) => {
      const m = byId[id]; const row = el('li'); const a = link(machineHref(m), '');
      const ic = itemInfo(m.block).icon;
      if (ic) { const img = el('img'); img.src = ic; img.alt = ''; img.width = 32; img.height = 32; a.append(img); }
      a.append(el('span', null, m.title)); row.append(a); ul.append(row);
    });
    li.append(el('h4', null, tr('Machines')), ul);
  }
  if (stage.items.length) {
    const row = el('div', 'row'); stage.items.forEach((key) => row.append(slot({ key })));
    li.append(el('h4', null, tr('Key items')), row);
  }
  list.append(li);
});
path.append(list, el('p', 'about-text', tr(guide.gear)));
page.append(adds, path);

const jump = document.getElementById('jump');
jump.append(link('#overview', tr('What the mod adds')), link('#steps', tr('Step by step')));
/* the sections are built here, so a link to one has to be followed once they exist */
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
