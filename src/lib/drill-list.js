/* "Drills it uses" on the Digital Miner page. The numbers come from the game data (read from DigitalMinerDrills.java
 * and TileEntityDigitalMiner.java); speed per ore and totals are worked out here the way the Java counts ticks. */
import { tr, trn } from './i18n.js';
import { digitalMiner as miner, el, link, slot, itemHref, itemInfo, fmt, fmtTime } from './wiki.js';

const num = (v) => fmt(Math.round(v * 100) / 100);
const EXAMPLE_Y = 64;                                  // scan example: a miner standing at this height
const SOURCE = 2048;                                   // EU/t from one tier-4 source

export function drillStats(drill) {
  const wait = Math.max(1, Math.round(miner.ticksPerOre / drill.speed));
  const ticks = wait + 1;                              // the waiting ticks, then the tick that mines
  const side = drill.radius * 2 + 1;
  return { side, ticks, perMinute: 1200 / ticks, euPerOre: ticks * drill.eu, scanTicks: Math.ceil((side * side * EXAMPLE_Y) / miner.scanPerTick) };
}

function icon(drill) {
  if (drill.key) return slot({ key: drill.key });
  const box = el('span', 'slot'); const img = el('img'); img.src = drill.icon; img.alt = drill.name; img.width = 40; img.height = 40;
  box.append(img); return box;
}

export function drillList() {
  const s = el('section', 'panel'); s.id = 'drills';
  s.append(el('h2', null, tr('Drills it uses')),
    el('p', 'about-text', tr('The drill in the drill slot sets how far the miner scans, how fast it mines and how much power it draws. The drill is not worn down and its own charge is not used. Changing the drill cancels the current scan or job.')));
  const list = el('ol', 'gear-list');
  miner.drills.forEach((drill) => {
    const st = drillStats(drill);
    const li = el('li', 'gear-card');
    const head = el('div', 'gear-name'); head.append(icon(drill), drill.key ? link(itemHref(drill.key), itemInfo(drill.key).name) : el('span', null, drill.name));
    const dl = el('dl');
    [[tr('Scan radius'), trn(drill.radius, '{n} block|{n} blocks')], [tr('Area'), `${st.side} × ${st.side}`], [tr('Mining speed'), `${num(drill.speed)}×`],
      [tr('One ore every'), tr('{s} s ({ticks} ticks)', { s: num(st.ticks / 20), ticks: st.ticks })], [tr('Ores per minute'), num(st.perMinute)],
      [tr('Power while mining'), tr('{n} EU/t', { n: fmt(drill.eu) })], [tr('EU per ore'), fmt(st.euPerOre)],
      [tr('Scan at height {y}', { y: EXAMPLE_Y }), st.scanTicks < 20 ? tr('under 1 s') : fmtTime(st.scanTicks)]]
      .forEach(([label, value]) => { const d = el('div'); d.append(el('dt', null, label), el('dd', null, value)); dl.append(d); });
    li.append(head, dl);
    if (drill.eu > SOURCE) li.append(el('p', 'gear-note', tr('Draws more than one {source} EU/t source gives. A full buffer covers it for about {time}; then it mines only as fast as power arrives.', { source: fmt(SOURCE), time: fmtTime(Math.floor(miner.buffer / drill.eu)) })));
    list.append(li);
  });
  const rules = el('ul', 'about-list');
  [tr('A scan costs {n} EU with any drill. It covers the square around the miner, from the layer below it down to the bottom of the world.', { n: fmt(miner.scanCost) }),
    tr('It mines only blocks listed as ores. Any of these drills can mine any of them, and drops come without Fortune or Silk Touch.'),
    tr('It needs Mining Pipes: one for each block of depth under the miner, used up as the pipe goes down. Ores are collected into the miner’s output slots.'),
    tr('Times and EU per ore do not count placing the pipe (one piece per tick).')].forEach((line) => rules.append(el('li', null, line)));
  s.append(list, el('h3', null, tr('How mining works')), rules);
  return s;
}
