/* The pellet list on the Radioisotope Thermoelectric Generator page: every RTG pellet with what it generates.
 * Numbers come from the game data (read from ItemInit.java); six slots is TileEntityCustomRTGen. */
import { tr } from './i18n.js';
import { items, el, link, slot, itemHref, fmt, fmtTime } from './wiki.js';

const SLOTS = 6;
const num = (v) => fmt(Math.round(v * 100) / 100);
export const pelletLife = (ticks) => (ticks >= 20 * 172800 ? tr('{n} days', { n: num(Math.round(ticks / 20 / 8640) / 10) }) : fmtTime(ticks));

export function pelletList() {
  const pellets = Object.entries(items).filter(([, i]) => i.pellet).sort(([, a], [, b]) => a.pellet.eu - b.pellet.eu);
  const s = el('section', 'panel'); s.id = 'pellets';
  s.append(el('h2', null, tr('Pellets it uses')),
    el('p', 'about-text', tr('The generator has {slots} slots, takes any mix of these pellets and adds up their output. A pellet burns the whole time it sits in a slot, even when the energy buffer is full and the extra EU is lost. When its time runs out it disappears and leaves nothing behind.', { slots: SLOTS })));
  const list = el('ol', 'gear-list');
  pellets.forEach(([key, { name, pellet }]) => {
    const li = el('li', 'gear-card');
    const head = el('div', 'gear-name'); head.append(slot({ key }), link(itemHref(key), name));
    const dl = el('dl');
    [[tr('One pellet'), tr('{n} EU/t', { n: num(pellet.eu) })], [tr('{slots} pellets', { slots: SLOTS }), tr('{n} EU/t', { n: num(pellet.eu * SLOTS) })],
      [tr('Lasts'), pelletLife(pellet.ticks)], [tr('Total from one'), tr('{n} EU', { n: fmt(pellet.eu * pellet.ticks) })]]
      .forEach(([label, value]) => { const d = el('div'); d.append(el('dt', null, label), el('dd', null, value)); dl.append(d); });
    li.append(head, dl); list.append(li);
  });
  s.append(list);
  return s;
}
