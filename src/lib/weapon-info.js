/* The "About" panel on gun, magazine and saber pages. Words, and the saber costs that are fixed in the Java classes,
 * come from data/weapon-text.json; the other numbers come from the game data (read from IC2AConfig.java). */
import source from '../../data/weapon-text.json';
import { tr, trDeep } from './i18n.js';
import { items, el, link, itemInfo, itemHref, fmt, fmtTime } from './wiki.js';

const text = trDeep(source);
const num = (v) => fmt(Math.round(v * 100) / 100);
const eu = (v) => tr('{n} EU', { n: fmt(v) });

function panel(intro, rows, sections) {
  const s = el('section', 'panel'); s.id = 'about'; s.append(el('h2', null, tr('About')), el('p', 'about-text', intro));
  const dl = el('dl', 'rod-facts');
  rows.forEach(([label, value]) => { const d = el('div'); const dd = el('dd'); dd.append(value); d.append(el('dt', null, label), dd); dl.append(d); });
  s.append(dl);
  sections.forEach(([title, lines]) => {
    const ul = el('ul', 'about-list'); lines.forEach((line) => ul.append(el('li', null, line)));
    s.append(el('h3', null, title), ul);
  });
  return s;
}

const energyRows = (w) => [
  [tr('Energy storage'), eu(w.charge)],
  [tr('Charging speed'), tr('{n} EU/t, empty to full in at least {time}', { n: fmt(w.transfer), time: fmtTime(Math.ceil(w.charge / w.transfer)) })],
  [tr('Energy tier'), String(w.tier)],
];
/* the other weapon of a gun and magazine pair */
const partner = (w, kind) => Object.entries(items).find(([, i]) => i.weapon && i.weapon.gun === w.gun && i.weapon.kind === kind)[0];
const itemLink = (k) => link(itemHref(k), itemInfo(k).name);

function gun(name, w) {
  const g = text.guns[name];
  const shot = w.damage * (w.pellets || 1);
  const rows = [
    [tr('Damage per shot'), w.pellets ? tr('Up to {total} ({count} pellets of {each})', { total: num(shot), count: w.pellets, each: num(w.damage) }) : num(shot)],
    [tr('Range'), tr('{n} blocks', { n: num(w.range) })],
    ...(w.spread != null ? [[tr('Spread'), tr('Up to {n}° sideways and up or down', { n: num(w.spread) })]] : []),
    [tr('Time between shots'), w.delay ? fmtTime(w.delay) : tr('No set delay')],
    [tr('Energy per shot'), eu(w.perShot)],
    [tr('Shots on a full charge'), fmt(Math.floor(w.charge / w.perShot))],
    ...energyRows(w),
    [tr('Magazine'), itemLink(partner(w, 'mag'))],
  ];
  return panel(g.text, rows, [[tr('How it works'), [g.fire, ...(w.delay ? [] : [text.autoRule]), ...text.gunRules]]]);
}

function magazine(w) {
  const gunKey = partner(w, 'gun');
  const rows = [[tr('Fits'), itemLink(gunKey)], [tr('Shots it holds'), fmt(Math.floor(w.charge / w.perShot))], ...energyRows(w), [tr('Stack size'), '16']];
  return panel(text.magText, rows, [[tr('How to use it'), text.magRules]]);
}

function saber(name, w) {
  const c = text.saberCosts;
  const rows = [
    [tr('Damage, switched on'), tr('{n}, added to your own attack damage', { n: w.damage })],
    [tr('Damage, switched off'), tr('{n}, added to your own attack damage', { n: w.offDamage })],
    [tr('Energy per hit'), eu(c.hit)],
    [tr('Energy per block broken'), eu(c.block)],
    [tr('Left on in the hotbar'), tr('{n} EU every tick, so a full charge lasts about {time}', { n: c.heldPerTick, time: fmtTime(w.charge / c.heldPerTick) })],
    [tr('Left on elsewhere in the inventory'), tr('{n} EU every tick', { n: c.carriedPerTick })],
    ...energyRows(w),
  ];
  return panel(text.sabers[name], rows, [
    [tr('How it works'), [
      tr('Right-click switches it on or off. It needs at least {n} EU to switch on, and switches off when it runs out of power.', { n: c.turnOn }),
      tr('The higher damage needs at least {n} EU in the saber.', { n: c.hit }),
      tr('While on, it cuts cobwebs very quickly.'),
    ]],
    [tr('Draining armor'), [
      tr('A hit while on also drains electric armor with “nano” in its item ID by {nano} EU a piece, and “quantum” armor by {quantum} EU a piece. The saber spends {own} EU for each of those pieces.', { nano: fmt(c.nanoDrain), quantum: fmt(c.quantumDrain), own: fmt(c.armorDrain) }),
      tr('Armor of a higher energy tier than the saber (tier {tier}) loses no charge.', { tier: w.tier }),
      tr('Among this mod’s sets, Nano and Advanced Nano armor can be drained. Prototype Quantum, Advanced Quantum, Seraphim MK2 and Molecular armor lose nothing.'),
    ]],
  ]);
}

export function aboutWeapon(key) {
  const w = itemInfo(key).weapon;
  if (!w) return null;
  const name = key.split(':')[1];
  if (w.kind === 'gun') return gun(name, w);
  if (w.kind === 'mag') return magazine(w);
  return saber(name, w);
}
