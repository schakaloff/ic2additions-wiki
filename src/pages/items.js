import '../lib/lang-menu.js';
import { tr, trn } from '../lib/i18n.js';
import { items, itemCategories, el, link, itemHref, usedIn, craftsUsing } from '../lib/wiki.js';

const $ = (id) => document.getElementById(id);
const root = $('sections'), jump = $('jump'), q = $('q'), empty = $('empty'), count = $('count');

// Only this mod's items are listed (machines live on the Machines page). IC2 / Minecraft items still have
// pages, reached by clicking them in a recipe.
const all = Object.entries(items).filter(([, i]) => i.cat).map(([key, i]) => ({ key, ...i }))
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));   // `order` = armor tier + slot

function card(i) {
  const li = el('li'); const a = el('a', 'card'); a.href = itemHref(i.key); a.title = i.name;
  const art = el('span', 'art');
  if (i.icon) { const img = el('img'); img.src = i.icon; img.alt = ''; img.width = 48; img.height = 48; art.append(img); }
  const txt = el('span', 'txt');
  const used = (usedIn[i.key] || []).length + craftsUsing(i.key).length;
  txt.append(el('b', null, i.name)); if (used) txt.append(el('small', null, tr('Ingredient in {n}', { n: used })));
  a.append(art, txt); li.append(a); return li;
}

function render() {
  const needle = q.value.trim().toLowerCase();
  root.replaceChildren(); jump.replaceChildren();
  let shown = 0;
  itemCategories.forEach((c) => {
    const list = all.filter((i) => i.cat === c.id && (!needle || i.name.toLowerCase().includes(needle)));
    if (!list.length) return;
    shown += list.length;
    const sec = el('section', 'cat'); sec.id = c.id;
    const h = el('div', 'cat-head');
    h.append(el('h2', null, c.title), el('p', null, `${c.blurb} ${trn(list.length, '{n} item|{n} items')}.`));
    // an item with `under` (a magazine) stacks below its parent in the same grid cell; alone if the search hid the parent
    const ul = el('ul', 'cards'), cells = new Map();
    list.filter((i) => !i.under || !list.some((p) => p.key === i.under)).forEach((i) => { const li = card(i); if (i.rowStart) li.style.gridColumnStart = '1'; cells.set(i.key, li); ul.append(li); });
    list.filter((i) => i.under && cells.has(i.under)).forEach((i) => cells.get(i.under).append(...card(i).childNodes));
    sec.append(h, ul); root.append(sec);
    const a = link('#' + c.id, c.title);
    a.addEventListener('click', (e) => { e.preventDefault(); sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
    jump.append(a);
  });
  empty.hidden = shown > 0;
  count.textContent = shown === all.length ? trn(all.length, '{n} item|{n} items') : tr('{shown} of {all} items', { shown, all: all.length });
}
q.addEventListener('input', render); render();
