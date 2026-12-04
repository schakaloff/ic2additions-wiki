/* Puts the game data into Russian, in place: item and fluid names from the game's own Russian files
 * (src/generated/names-ru.json), every other sentence from data/ru/text.json. */
import names from '../generated/names-ru.json';
import { tr } from './i18n.js';

const fields = (o, ...keys) => keys.forEach((k) => { if (o[k]) o[k] = tr(o[k]); });

export function localize(data) {
  Object.entries(data.items).forEach(([key, i]) => { i.name = names.items[key] || tr(i.name); });
  Object.entries(data.fluids).forEach(([id, f]) => { f.name = names.fluids[id] || tr(f.name); });
  [...data.categories, ...data.itemCategories].forEach((c) => fields(c, 'title', 'blurb'));
  [...data.machines, ...data.ic2Machines].forEach((m) => {
    m.title = names.items[m.block] || tr(m.title);
    fields(m, 'summary', 'description');
    (m.stats || []).forEach((s) => fields(s, 'label', 'value'));
  });
  Object.values(data.structures).forEach((s) => { s.steps = s.steps.map((x) => tr(x)); });
  Object.keys(data.obtainNotes).forEach((k) => fields(data.obtainNotes, k));
  Object.values(data.reactor.schemes).flat().forEach((s) => fields(s, 'name', 'tag', 'text', 'source'));
  data.digitalMiner.drills.forEach((d) => { d.name = names.items[d.key] || tr(d.name); });
}
