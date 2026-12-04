/* The "About" panel on armor, energy pack and jetpack pages. Words and abilities come from data/armor-text.json;
 * charge, tier, protection and configurable set bonuses come from the game data (read from IC2AConfig.java). */
import source from '../../data/armor-text.json';
import { tr, trDeep } from './i18n.js';
import { items, el, link, itemInfo, itemHref, fmt, fmtTime } from './wiki.js';

const text = trDeep(source);
const SLOT = { head: tr('Helmet'), chest: tr('Chest'), legs: tr('Leggings'), feet: tr('Boots') };
const SLOTS = Object.keys(SLOT);
const pct = (v) => `${fmt(Math.round(v * 1000) / 10)}%`;
const roman = (amplifier) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][amplifier];

function bullets(lines) {
  const ul = el('ul', 'about-list');
  lines.forEach((line) => ul.append(line instanceof Node ? line : el('li', null, line)));
  return ul;
}
const entry = (name, description) => { const li = el('li'); li.append(el('b', null, `${name}: `), description); return li; };

/* what wearing all four pieces adds */
function setBonuses(a, set) {
  const out = [];
  const fireproof = tr('Fireproof: fire, lava and hot floors do no damage.'), noFall = tr('No fall damage.');
  if (a.set === 'fireProx') out.push(fireproof);
  if (a.set === 'thermoHazmat') out.push(text.shared.radiation, fireproof, noFall);
  if (set.hazmat) out.push(`${text.shared.radiation} ${tr('Every piece needs charge.')}`);
  if (a.fireImmune && !set.powered) out.push(fireproof);
  if (a.fallCancel) out.push(noFall);
  if (a.strength != null) out.push(tr('Strength {level}.', { level: roman(a.strength) }));
  if (a.haste != null) out.push(tr('Haste {level}.', { level: roman(a.haste) }));
  return out;
}

export function aboutArmor(key) {
  const a = itemInfo(key).armor;
  if (!a) return null;
  const set = text.sets[a.set];
  const mates = Object.entries(items).filter(([, i]) => i.armor && i.armor.set === a.set)
    .sort(([, x], [, y]) => SLOTS.indexOf(x.armor.slot) - SLOTS.indexOf(y.armor.slot));
  const full = mates.length === 4;

  const s = el('section', 'panel'); s.id = 'about'; s.append(el('h2', null, tr('About')));
  s.append(el('p', 'about-text', set.text));

  const rows = [[tr('Slot'), SLOT[a.slot]]];
  if (a.charge) {
    rows.push([tr('Energy storage'), tr('{n} EU', { n: fmt(a.charge) })]);
    if (full) rows.push([tr('Storage, full set'), tr('{n} EU', { n: fmt(a.charge * 4) })]);
    rows.push([tr('Charging speed'), tr('{n} EU/t, empty to full in at least {time}', { n: fmt(a.transfer), time: fmtTime(Math.ceil(a.charge / a.transfer)) })], [tr('Energy tier'), String(a.tier)]);
    if (a.blocks) {
      rows.push([tr('Damage blocked by this piece'), tr('{share} while charged', { share: pct(a.blocks) })]);
      rows.push([tr('Damage blocked, full set'), a.setBlocks > 1 ? tr('All of it (the pieces add up to {share})', { share: pct(a.setBlocks) }) : pct(a.setBlocks)]);
      rows.push([tr('Energy used when hit'), tr('{n} EU per damage point', { n: fmt(a.perDamage) })]);
    } else rows.push([tr('Armor protection'), tr('None')]);
  } else {
    rows.push([tr('Armor points'), tr('{n} (full set: {set})', { n: a.points, set: a.setPoints })], [tr('Durability'), fmt(itemInfo(key).maxDamage)]);
  }
  const dl = el('dl', 'rod-facts');
  rows.forEach(([label, value]) => { const d = el('div'); d.append(el('dt', null, label), el('dd', null, value)); dl.append(d); });
  s.append(dl);

  /* abilities of this piece; `everyPiece` ones are listed once even if the piece also names them */
  const own = [...new Set([...(set.pieces[a.slot] || []), ...(set.everyPiece || [])])].flatMap((x) => text.shared[x] || x);
  if (own.length) s.append(el('h3', null, tr('What this piece does')), bullets(own));

  if (full) {
    const bonuses = setBonuses(a, set);
    if (bonuses.length) s.append(el('h3', null, tr('Full set bonus')), bullets(bonuses));
    if (set.powered) s.append(el('h3', null, tr('Full set with every piece charged')), bullets(set.powered));
    if (set.modes) {
      s.append(el('h3', null, tr('Suit modes')), el('p', 'about-text', tr('With the full set on, C steps through the modes and back to none. Taking a piece off turns the mode off.')));
      s.append(bullets(set.modes.map(([name, description]) => entry(name, description))));
    }
    s.append(el('h3', null, tr('The {set} set', { set: set.name })), bullets(mates.map(([k, i]) => {
      const li = el('li'); li.append(k === key ? el('b', null, i.name) : link(itemHref(k), i.name)); return li;
    })));
  }
  if (a.charge && own.some((line) => /Alt \+|F turns|boost key| C\b|клавиш[аиуе] (ускорения|[CF]\b)| F | C /.test(line))) s.append(el('p', 'about-text keys', text.keys));
  return s;
}
