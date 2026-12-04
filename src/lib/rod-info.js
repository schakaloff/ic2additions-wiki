/* The "About" panel on the item pages of fuel rods, depleted rods, breeder rods and RTG pellets.
 * Sentences about each fuel come from data/rod-text.json; numbers come from the simulator and the game data. */
import source from '../../data/rod-text.json';
import { tr, trn, trx, trDeep } from './i18n.js';
import { PARTS, FUELS, EU_PER_PULSE, rodStats, heatFactor } from '../reactor/sim.js';
import { el, link, itemInfo, itemHref, machineHref, byId, usedIn, producedBy, fmt, fmtTime } from './wiki.js';

const RODS = PARTS.filter((p) => p.kind === 'rod');
const text = trDeep(source);
const SIZE = { 1: tr('This is the single rod, with {n} fuel cell.'), 2: tr('This is the dual rod, with {n} fuel cells.'), 4: tr('This is the quad rod, with {n} fuel cells.') };
const num = (v) => fmt(Math.round(v * 100) / 100);
const itemLink = (key) => link(itemHref(key), itemInfo(key).name);
const duration = (seconds) => (seconds >= 172800 ? tr('{n} days', { n: fmt(Math.round(seconds / 8640) / 10) }) : fmtTime(seconds * 20));
const perTick = (v) => tr('{n} EU/t', { n: v });

/* nodes and strings into one line, with commas and "and" between the items of an array */
function phrase(...bits) {
  const out = el('span');
  bits.forEach((b) => {
    if (!Array.isArray(b)) { out.append(b); return; }
    b.forEach((x, i) => { if (i) out.append(i === b.length - 1 ? tr(' and ') : ', '); out.append(x); });
  });
  return out;
}

function panel(paragraphs, rows) {
  const s = el('section', 'panel'); s.id = 'about'; s.append(el('h2', null, tr('About')));
  paragraphs.forEach((p) => { const e = el('p', 'about-text'); e.append(p); s.append(e); });
  if (rows.length) {
    const dl = el('dl', 'rod-facts');
    rows.forEach(([label, value]) => { const d = el('div'); const dd = el('dd'); dd.append(value); d.append(el('dt', null, label), dd); dl.append(d); });
    s.append(dl);
  }
  return s;
}

/* what the Advanced Centrifuge gets out of an item */
function centrifugeRow(key) {
  const found = (usedIn[key] || []).filter(({ m }) => m.id === 'advanced_centrifuge');
  return found.map(({ m, r }) => [tr('In the {machine}', { machine: m.title }), phrase(r.outputs.map((o) => phrase(`${o.count} × `, itemLink(o.key))))]);
}

function fuelRod(rod) {
  const fuel = FUELS.find((f) => f.id === rod.fuel);
  const twin = RODS.find((p) => p.fuel === rod.fuel && p.cells === rod.cells && p.gold !== rod.gold);
  const stats = rodStats(rod, 0);
  const hot = fuel.slope > 0;
  const about = [text.fuels[fuel.id]];
  about.push(rod.gold
    ? tr('Gold-250 has been added to this rod. Each pulse is worth 25% more and the rod lasts 25% longer than the normal one. It makes the same heat.')
    : `${SIZE[rod.cells].replace('{n}', rod.cells)} ${tr('Neighbouring fuel rods and reflectors add pulses, which raises output and raises heat faster.')}`);
  about.push(tr('A fuel rod is radioactive: carrying it without a full hazmat suit gives you radiation.'));

  const eu = (fill) => perTick(num(stats.coldEU * heatFactor(rod, fill)));
  const rows = [
    [tr('Fuel cells'), String(rod.cells)],
    [tr('Lasts'), duration(rod.life)],
    [tr('One pulse'), hot ? tr('{cold} EU/t cold, {hot} EU/t at the heat limit', { cold: num(rod.pulse(0) * EU_PER_PULSE), hot: num(rod.pulse(1) * EU_PER_PULSE) }) : perTick(num(rod.pulse(0) * EU_PER_PULSE))],
    [hot ? tr('Output alone, cold hull') : tr('Output alone'), eu(0)],
    ...(hot ? [[tr('Output alone, 50% hull heat'), eu(0.5)], [tr('Output alone, 99% hull heat'), eu(0.99)]] : []),
    [tr('Heat alone'), tr('{n} per second', { n: fmt(stats.heat) })],
    [hot ? tr('EU per rod alone, cold hull') : tr('EU per rod alone'), tr('{n} EU', { n: fmt(Math.round(stats.coldEU * 20 * rod.life)) })],
    [tr('When used up'), itemLink(rod.depleted)],
    [rod.gold ? tr('Normal version') : tr('Gold-250 version'), itemLink(twin.key)],
  ];
  const s = panel(about, rows);
  const go = el('p', 'about-text');
  go.append(link(`reactor.html#${fuel.id}`, tr('Try {fuel} in the Reactor Planner', { fuel: tr(fuel.name) })), tr('. “Alone” means no neighbouring fuel rods or reflectors.'));
  s.append(go);
  return s;
}

function depletedRod(key) {
  const sources = RODS.filter((p) => p.depleted === key);
  const about = [phrase(tr('What is left in the reactor when one of these runs out: '), sources.map((p) => itemLink(p.key)), tr('. It gives no power.'))];
  /* the mod's own depleted rods are DepletedRod items; IC2's uranium ones are set alight by IC2Effects.java */
  about.push(key.startsWith('ic2additions:')
    ? tr('It is radioactive and hot: without a full hazmat suit it gives you radiation, and carrying it in your inventory sets you on fire (not in creative mode).')
    : tr('It is an IndustrialCraft 2 item, and this mod makes it hot: carrying it in your inventory sets you on fire.'));
  return panel(about, centrifugeRow(key));
}

function breederRod(key, name) {
  const radioactive = name !== 'lithium_rod';
  const about = [text.breeders[name]];
  if (radioactive) about.push(tr('It is radioactive: carrying it without a full hazmat suit gives you radiation.'));
  const breeding = (entry, other) => phrase(itemLink(other), tr(' ({eu} EU, {time})', { eu: fmt(entry.r.params.totalEU), time: fmtTime(entry.r.params.totalTime) }));
  const into = (usedIn[key] || []).filter(({ m }) => m.id === 'breeding_reactor');
  const from = (producedBy[key] || []).filter(({ m }) => m.id === 'breeding_reactor');
  const rows = [
    ...into.map((e) => [tr('Breeds into'), breeding(e, e.r.outputs[0].key)]),
    ...from.map((e) => [tr('Bred from'), breeding(e, e.r.inputs[0].key)]),
    ...centrifugeRow(key),
  ];
  if (!(usedIn[key] || []).length && !rows.length) about.push(tr('No recipe on this wiki uses it yet.'));
  return panel(about, rows);
}

function pelletInfo({ eu, ticks }) {
  const rtg = byId.rt_gen;
  return panel([
    phrase(...trx('Fuel for the {machine}, which takes up to six pellets and adds up their output. A pellet burns the whole time it sits in a slot, even when the generator’s buffer is full, and it disappears once its time runs out.', { machine: link(machineHref(rtg), rtg.title) })),
    tr('It is radioactive: carrying it without a full hazmat suit gives you radiation. Pellets do not stack.'),
  ], [
    [tr('Output'), perTick(num(eu))],
    [tr('Lasts'), duration(ticks / 20)],
    [tr('Total energy'), tr('{n} EU', { n: fmt(eu * ticks) })],
  ]);
}

/* the panel for `key`, or null if it is not a rod or pellet */
export function aboutRod(key) {
  const info = itemInfo(key);
  const rod = RODS.find((p) => p.key === key);
  if (rod) return fuelRod(rod);
  if (RODS.some((p) => p.depleted === key)) return depletedRod(key);
  const name = key.split(':')[1];
  if (info.cat === 'breeder' && text.breeders[name]) return breederRod(key, name);
  if (info.pellet) return pelletInfo(info.pellet);
  return null;
}
