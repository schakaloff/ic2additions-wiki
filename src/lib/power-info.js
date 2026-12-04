/* The "About" panel on energy crystal and wind rotor pages. Words and IC2's wind figures come from
 * data/power-text.json; item numbers come from the game data (read from ItemInit.java and IC2AConfig.java). */
import source from '../../data/power-text.json';
import { tr, trn, trDeep } from './i18n.js';
import { itemInfo, el, fmt, fmtTime } from './wiki.js';

const text = trDeep(source);
const num = (v) => fmt(Math.round(v * 100) / 100);
const lasting = (seconds) => (seconds >= 172800 ? tr('{n} days', { n: num(Math.round(seconds / 8640) / 10) }) : fmtTime(seconds * 20));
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

function battery(name, b) {
  return panel(text.batteries[name], [
    [tr('Energy storage'), eu(b.charge)],
    [tr('Charging speed'), tr('{n} EU/t, empty to full in at least {time}', { n: fmt(b.transfer), time: fmtTime(Math.ceil(b.charge / b.transfer)) })],
    [tr('Energy tier'), String(b.tier)],
    [tr('A stack of 16 holds'), eu(b.charge * 16)],
  ], [[tr('How it works'), text.batteryRules]]);
}

function rotor(name, r) {
  const w = text.wind;
  const output = (wind) => (wind >= r.minWind ? tr('{n} KU/t', { n: fmt(Math.floor(wind * w.outputModifier * r.efficiency)) }) : tr('None: below its minimum'));
  /* IC2 clears a square of half the width, rounded down, on each side of the generator */
  const side = Math.floor(r.size / 2) * 2 + 1;
  const wideSide = Math.floor(r.size / 2) * 4 + 1;
  return panel(text.rotors[name], [
    [tr('Rotor width'), trn(r.size, '{n} block|{n} blocks')],
    [tr('Efficiency'), num(r.efficiency)],
    [tr('Wind it works in'), tr('{min} to {max}', { min: r.minWind, max: r.maxWind })],
    [tr('Output at its minimum wind'), output(r.minWind)],
    [tr('Output at wind {n} (the most in clear weather)', { n: w.clearMax }), output(w.clearMax)],
    [tr('Output at wind {n} (the most in a thunderstorm)', { n: w.stormMax }), output(w.stormMax)],
    [tr('Durability'), fmt(r.durability)],
    [tr('Lasts while turning'), lasting(r.durability * w.secondsPerWear)],
  ], [
    [tr('How it works'), [...text.rotorRules,
      r.maxWind > w.stormMax ? tr('IC2\'s wind never goes above {n}, so wind alone cannot overload this rotor.', { n: w.stormMax }) : tr('Above its maximum wind it wears four times as fast.')]],
    [tr('Space it needs'), [
      tr('The {side}×{side} square of blocks directly in front of the generator must be empty, apart from the generator itself.', { side }),
      tr('Blocks up to {reach} blocks ahead or behind, within a {wide}×{wide} cross-section, reduce the wind. A few are ignored. Another wind generator in that space stops this one.', { reach: r.size * 3, wide: wideSide }),
    ]],
  ]);
}

export function aboutPower(key) {
  const info = itemInfo(key);
  const name = key.split(':')[1];
  if (info.battery) return battery(name, info.battery);
  if (info.rotor) return rotor(name, info.rotor);
  return null;
}
