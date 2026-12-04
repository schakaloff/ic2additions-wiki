/* The "About" panel on drill, Vajra and MultiTool pages. Words, drill modes and the mode costs fixed in the Java classes
 * come from data/tool-text.json; the other numbers come from the game data (read from the mod's Java). */
import source from '../../data/tool-text.json';
import { tr, trn, trDeep } from './i18n.js';
import { itemInfo, el, fmt, fmtTime } from './wiki.js';

const text = trDeep(source);
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const LEVEL = { Wood: tr('Wood'), Stone: tr('Stone'), Iron: tr('Iron'), Diamond: tr('Diamond'), Iridium: tr('Iridium') };
const eu = (v) => tr('{n} EU', { n: fmt(v) });

function panel(intro, rows, sections) {
  const s = el('section', 'panel'); s.id = 'about'; s.append(el('h2', null, tr('About')), el('p', 'about-text', intro));
  const dl = el('dl', 'rod-facts');
  rows.forEach(([label, value]) => { const d = el('div'); d.append(el('dt', null, label), el('dd', null, value)); dl.append(d); });
  s.append(dl);
  sections.forEach(([title, lines]) => {
    const ul = el('ul', 'about-list'); lines.forEach((line) => ul.append(el('li', null, line)));
    s.append(el('h3', null, title), ul);
  });
  return s;
}

const energyRows = (t) => [
  [tr('Energy storage'), eu(t.charge)],
  [tr('Charging speed'), tr('{n} EU/t, empty to full in at least {time}', { n: fmt(t.transfer), time: fmtTime(Math.ceil(t.charge / t.transfer)) })],
  [tr('Energy tier'), String(t.tier)],
];
/* speed and per-block energy, for the tools that mine */
const miningRows = (t) => [
  [tr('Mining level'), LEVEL[t.level] || t.level],
  [tr('Mining speed'), tr('{n} (a diamond pickaxe is 8)', { n: fmt(t.speed) })],
  [tr('Energy per block'), eu(t.perBlock)],
  [tr('Blocks on a full charge'), tr('{n} with no mode that uses extra energy', { n: fmt(Math.floor(t.charge / t.perBlock)) })],
];

function drill(name, t) {
  const modes = text.drills[name].modes.map(([kind, a, b, c, d]) => {
    if (kind === 'silk') return tr('Silk Touch.');
    if (kind === 'fortune') return tr('Fortune {level}.', { level: ROMAN[a] });
    if (kind === 'area') return tr('{side}×{side} area: {n} EU for each extra block.', { side: a, n: fmt(b === 'config' ? t.areaCost : b) });
    return tr('Vein Miner {level}: up to {count} blocks including the first, no farther than {reach} blocks from it in any direction. {n} EU for each extra block.', { level: a, count: b, reach: c, n: fmt(d) });
  });
  return panel(text.drills[name].text, [...miningRows(t), ...energyRows(t)],
    [[tr('How it works'), [...text.drillRules, text.areaRule, ...(text.drills[name].modes.some(([k]) => k === 'vein') ? [text.veinRule] : [])]], [tr('Modes'), modes]]);
}

function vajra(name, t) {
  const rows = [...miningRows(t), [tr('Attacking'), tr('{damage} damage for {n} EU a hit; 1 damage without enough energy', { damage: t.damage, n: fmt(t.perBlock * 2) })], ...energyRows(t)];
  return panel(text.vajras[name], rows,
    [[tr('How it works'), text.vajraRules], [tr('Modes'), [text.vajraModes.silk, ...(name === 'advanced_vajra' ? [text.vajraModes.area] : [])]]]);
}

function multiTool(t) {
  const modes = source.gravitool.modes.map(([label, cost, description]) => tr('{tool} ({n} EU a use): {what}', { tool: tr(label), n: fmt(t.costs[cost]), what: tr(description) }));
  return panel(text.gravitool.text, energyRows(t), [[tr('How it works'), text.gravitool.rules], [tr('Tools'), modes]]);
}

export function aboutTool(key) {
  const t = itemInfo(key).tool;
  if (!t) return null;
  const name = key.split(':')[1];
  if (t.kind === 'drill') return drill(name, t);
  if (t.kind === 'vajra') return vajra(name, t);
  return multiTool(t);
}
