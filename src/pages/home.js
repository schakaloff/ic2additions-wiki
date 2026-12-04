import '../lib/lang-menu.js';
import { trn } from '../lib/i18n.js';
import { machines, categories, el, link, itemInfo, machineHref } from '../lib/wiki.js';

const root = document.getElementById('sections'), jump = document.getElementById('jump');
document.getElementById('count').textContent = trn(machines.length, '{n} machine|{n} machines');

function card(m) {
  const li = el('li'); const a = el('a', 'card'); a.href = machineHref(m); a.title = m.title;
  const art = el('span', 'art'); const ic = itemInfo(m.block).icon;
  if (ic) { const img = el('img'); img.src = ic; img.alt = ''; img.width = 64; img.height = 64; art.append(img); }
  const txt = el('span', 'txt');
  txt.append(el('b', null, m.title), el('span', 'sum', m.summary));
  if (m.recipes.length) txt.append(el('small', null, trn(m.recipes.length, '{n} recipe|{n} recipes')));
  a.append(art, txt); li.append(a); return li;
}

categories.forEach((c) => {
  const list = machines.filter((m) => m.category === c.id);
  if (!list.length) return;
  const sec = el('section', 'cat'); sec.id = c.id;
  const h = el('div', 'cat-head');
  h.append(el('h2', null, c.title), el('p', null, `${c.blurb} ${trn(list.length, '{n} machine|{n} machines')}.`));
  const ul = el('ul', 'cards big'); list.forEach((m) => ul.append(card(m)));
  sec.append(h, ul); root.append(sec);
  jump.append(link('#' + c.id, c.title));
});
