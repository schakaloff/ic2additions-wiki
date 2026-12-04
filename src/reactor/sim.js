/* Reactor simulator: a port of IndustrialCraft 2 2.8.221 (TileEntityNuclearReactorElectric and ic2.core.item.reactor.*),
 * plus this mod's fuel rods (ItemReactor*, IsotropeBaseReactorRod, IsotropeBaseReactorMOX). EU mode only. Keep the odd corners: they are what the game does.
 * One step() is one reactor tick = 1 second of game time. No DOM: also runs in Node tests. */
const ROWS = 6, MIN_COLS = 3, MAX_COLS = 9;
const EU_PER_PULSE = 5;           // EU/t per pulse of output, with IC2's default balance/energy/generator/nuclear = 1.0

/* One line per fuel, copied from the mod's Java (uranium: IC2's ItemReactorUranium). A pulse is worth
 * `base + slope × hull`, hull = heat / max heat; `life` is in seconds. Every fuel makes the same heat.
 * `letter` starts the rod codes. Gold-250 rods (isotope classes in ItemInit) give 25% more per pulse and last 25% longer. */
const FUELS = [
  { id: 'thorium', name: 'Thorium', letter: 'T', base: 0.65, slope: 0, life: 35000 },
  { id: 'uranium', name: 'Uranium', letter: 'U', base: 1, slope: 0, life: 20000 },
  { id: 'mox', name: 'MOX', letter: 'M', base: 1, slope: 2.5, life: 10000 },
  { id: 'plutonium', name: 'Plutonium', letter: 'P', base: 1, slope: 4, life: 16000 },
  { id: 'neptunium', name: 'Neptunium', letter: 'N', base: 1.25, slope: 5, life: 24000 },
  { id: 'americium', name: 'Americium', letter: 'A', base: 1.2, slope: 4.8, life: 30000 },
  { id: 'curium', name: 'Curium', letter: 'R', base: 1.8, slope: 7.2, life: 39600 },
  { id: 'berkelium', name: 'Berkelium', letter: 'B', base: 3.06, slope: 12.24, life: 54000 },
  { id: 'californium', name: 'Californium', letter: 'F', base: 16, slope: 32, life: 80000 },
];
const GOLD_BONUS = 1.25;
const SIZES = [1, 2, 4];

/* registry names, by cell count */
function rodKey(fuel, cells, gold) {
  const size = SIZES.indexOf(cells);
  if (gold) return `ic2additions:gold250_${fuel}_${['', 'dual_', 'quad_'][size]}rod:0`;
  if (fuel === 'uranium') return `ic2:${['', 'dual_', 'quad_'][size]}uranium_fuel_rod:0`;
  return `ic2additions:${fuel}_${['', 'double_', 'quad_'][size]}fuel_rod:0`;
}
/* what is left in the slot once a rod is spent; uranium uses IC2's own depleted rods */
function depletedKey(fuel, cells) {
  const size = SIZES.indexOf(cells);
  return fuel === 'uranium' ? `ic2:nuclear:${11 + size}` : `ic2additions:depleted_${['', 'dual_', 'quad_'][size]}${fuel}:0`;
}

const RODS = FUELS.flatMap((f) => [false, true].flatMap((gold) => SIZES.map((cells) => {
  const boost = gold ? GOLD_BONUS : 1;
  return {
    id: `${gold ? 'gold250_' : ''}${f.id}_${cells}`, key: rodKey(f.id, cells, gold), depleted: depletedKey(f.id, cells),
    code: `${gold ? 'G' : ''}${f.letter}${cells}`, group: 'fuel', kind: 'rod', fuel: f.id, gold, cells, life: f.life * boost,
    pulse: (hull) => f.slope * boost * hull + f.base * boost,
  };
})));
const vent = (id, code, max, self, hull) => ({ id, key: `ic2:${id}:0`, code, group: 'vent', kind: 'vent', max, self, hull });
const exch = (id, code, max, side, hull) => ({ id, key: `ic2:${id}:0`, code, group: 'exchanger', kind: 'exchanger', max, side, hull });
const cell = (id, code, max) => ({ id, key: `ic2:${id}:0`, code, group: 'coolant', kind: 'storage', max });
const plate = (id, code, addHeat, effect) => ({ id, key: `ic2:${id}:0`, code, group: 'plating', kind: 'plating', addHeat, effect });
const reflector = (id, code, life) => ({ id, key: `ic2:${id}:0`, code, group: 'reflector', kind: 'reflector', life });
const condensator = (id, code, max) => ({ id, key: `ic2:${id}:0`, code, group: 'condensator', kind: 'condensator', max });

/* `code` is the short name used in saved layouts (two letters, three for Gold-250 rods). Numbers come from ic2.core.init.BlocksItems. */
const PARTS = [
  ...RODS,
  vent('heat_vent', 'HV', 1000, 6, 0),
  vent('reactor_heat_vent', 'RV', 1000, 5, 5),
  vent('advanced_heat_vent', 'AV', 1000, 12, 0),
  vent('overclocked_heat_vent', 'OV', 1000, 20, 36),
  { id: 'component_heat_vent', key: 'ic2:component_heat_vent:0', code: 'CV', group: 'vent', kind: 'spread', side: 4 },
  exch('heat_exchanger', 'HX', 2500, 12, 4),
  exch('reactor_heat_exchanger', 'RX', 5000, 0, 72),
  exch('component_heat_exchanger', 'CX', 5000, 36, 0),
  exch('advanced_heat_exchanger', 'AX', 10000, 24, 8),
  cell('heat_storage', 'C1', 10000),
  cell('tri_heat_storage', 'C3', 30000),
  cell('hex_heat_storage', 'C6', 60000),
  plate('plating', 'PL', 1000, 0.95),
  plate('heat_plating', 'PH', 2000, 0.99),
  plate('containment_plating', 'PC', 500, 0.9),
  reflector('neutron_reflector', 'NR', 30000),
  reflector('thick_neutron_reflector', 'TR', 120000),
  reflector('iridium_reflector', 'IR', Infinity),
  condensator('rsh_condensator', 'RC', 20000),
  condensator('lzh_condensator', 'LC', 100000),
];
const BY_CODE = Object.fromEntries(PARTS.map((p) => [p.code, p]));

const holdsHeat = (p) => p.kind === 'vent' || p.kind === 'exchanger' || p.kind === 'storage';

class Reactor {
  /* layout: array of 6 rows, each an array of `cols` part codes or null */
  constructor(layout, startHeat = 0) {
    this.cols = layout[0].length;
    this.layout = layout;
    this.grid = layout.map((row) => row.map((code) => (code ? this.fresh(code) : null)));
    this.heat = startHeat;
    this.maxHeat = 10000;
    this.output = 0;
    this.time = 0;
    this.exploded = false;
    this.events = [];             // {time, type, x, y, code}
  }

  /* `wear` is stored heat for heat parts and condensators, used durability for rods and reflectors */
  fresh(code) { return { part: BY_CODE[code], wear: 0, peak: 0, spent: false }; }

  at(x, y) { return x >= 0 && x < this.cols && y >= 0 && y < ROWS ? this.grid[y][x] : null; }
  neighbours(x, y) { return [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]; }

  log(type, x, y, code) { this.events.push({ time: this.time, type, x, y, code }); }

  step() {
    if (this.exploded) return;
    this.time += 1;
    this.output = 0;
    this.maxHeat = 10000;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < this.cols; x++) {
          const s = this.grid[y][x];
          if (s && !s.spent) this.process(s, x, y, pass === 0);
        }
      }
    }
    for (const row of this.grid) for (const s of row) if (s && s.wear > s.peak) s.peak = s.wear;
    if (this.heat >= 4000 && this.heat >= this.maxHeat) { this.exploded = true; this.log('explosion'); }
  }

  process(s, x, y, heatRun) {
    const p = s.part;
    if (p.kind === 'rod') this.processRod(s, x, y, heatRun);
    else if (!heatRun) return;
    else if (p.kind === 'vent') this.processVent(s, x, y);
    else if (p.kind === 'spread') this.processSpread(x, y);
    else if (p.kind === 'exchanger') this.processExchanger(s, x, y);
    else if (p.kind === 'plating') this.maxHeat += p.addHeat;
  }

  /* does the part at (x, y) take a neutron pulse from `source`? */
  pulse(x, y, source, sx, sy, heatRun) {
    const t = this.at(x, y);
    if (!t || t.spent) return 0;
    const p = t.part;
    if (p.kind === 'rod') {
      if (!heatRun) this.output += p.pulse(this.heat / this.maxHeat);
      return 1;
    }
    if (p.kind === 'reflector') {
      if (!heatRun) this.pulse(sx, sy, t, x, y, heatRun);        // bounce it back to the rod
      else if (t.wear + 1 >= p.life) { this.grid[y][x] = null; this.log('reflector', x, y, p.code); }
      else t.wear += 1;
      return 1;
    }
    return 0;
  }

  processRod(s, x, y, heatRun) {
    const p = s.part, base = 1 + Math.floor(p.cells / 2);
    for (let i = 0; i < p.cells; i++) {
      if (!heatRun) {
        for (let n = 0; n < base; n++) this.output += p.pulse(this.heat / this.maxHeat);
        for (const [nx, ny] of this.neighbours(x, y)) this.pulse(nx, ny, s, x, y, heatRun);
        continue;
      }
      let pulses = base;
      for (const [nx, ny] of this.neighbours(x, y)) pulses += this.pulse(nx, ny, s, x, y, heatRun);
      let heat = ((pulses * pulses + pulses) / 2) * 4;
      const takers = [];
      for (const [nx, ny] of this.neighbours(x, y)) if (this.canStore(this.at(nx, ny))) takers.push([this.at(nx, ny), nx, ny]);
      while (takers.length && heat > 0) {
        let share = Math.trunc(heat / takers.length);
        heat -= share;
        const [t, tx, ty] = takers.shift();
        heat += this.alterHeat(t, tx, ty, share);
      }
      if (heat > 0) this.heat += heat;
    }
    if (heatRun) return;
    if (s.wear >= p.life - 1) { s.spent = true; this.log('spent', x, y, p.code); } else s.wear += 1;
  }

  canStore(s) {
    if (!s) return false;
    if (holdsHeat(s.part)) return true;
    return s.part.kind === 'condensator' && s.wear < s.part.max;
  }

  /* returns the heat that did not fit (or, when cooling, could not be removed) */
  alterHeat(s, x, y, amount) {
    const p = s.part;
    if (p.kind === 'condensator') {
      if (amount < 0) return amount;
      const taken = Math.min(amount, p.max - s.wear);
      s.wear += taken;
      if (taken > 0 && s.wear >= p.max) this.log('full', x, y, p.code);
      return amount - taken;
    }
    let heat = s.wear + amount;
    if (heat > p.max) {
      if (this.grid[y][x] === s) { this.grid[y][x] = null; this.log('melted', x, y, p.code); }
      return p.max - heat + 1;
    }
    let rest = 0;
    if (heat < 0) { rest = heat; heat = 0; }
    s.wear = heat;
    return rest;
  }

  processVent(s, x, y) {
    const p = s.part;
    if (p.hull > 0) {
      const drain = Math.min(this.heat, p.hull);
      const left = this.heat - drain;
      if (this.alterHeat(s, x, y, drain) > 0) return;
      this.heat = left;
    }
    this.alterHeat(s, x, y, -p.self);
  }

  processSpread(x, y) {
    for (const [nx, ny] of this.neighbours(x, y)) {
      const t = this.at(nx, ny);
      if (this.canStore(t)) this.alterHeat(t, nx, ny, -4);
    }
  }

  processExchanger(s, x, y) {
    const p = s.part;
    const round1 = (v) => Math.round(v * 10) / 10;
    /* how much to move, given the other side's fill % and ours; negative pulls heat toward the other side */
    const transfer = (limit, other, mine, estimate) => {
      const load = other + mine / 2;
      let add = Math.min(estimate, limit);
      if (load < 1) add = Math.trunc(p.side / 2);
      if (load < 0.75) add = Math.trunc(p.side / 4);
      if (load < 0.5) add = Math.trunc(p.side / 8);
      if (load < 0.25) add = 1;
      if (round1(other) > round1(mine)) add -= 2 * add;
      else if (round1(other) === round1(mine)) add = 0;
      return add;
    };
    let mine = 0;
    if (p.side > 0) {
      const takers = [];
      for (const [nx, ny] of this.neighbours(x, y)) if (this.canStore(this.at(nx, ny))) takers.push([this.at(nx, ny), nx, ny]);
      for (const [t, tx, ty] of takers) {
        const myFill = (s.wear * 100) / p.max;
        const theirHeat = t.part.kind === 'condensator' ? 0 : t.wear;   // IC2 condensators report 0 heat here
        const theirFill = (theirHeat * 100) / t.part.max;
        const add = transfer(p.side, theirFill, myFill, Math.trunc((t.part.max / 100) * (theirFill + myFill / 2)));
        mine -= add;
        mine += this.alterHeat(t, tx, ty, add);   // what the neighbour could not take or give comes back
      }
    }
    if (p.hull > 0) {
      const myFill = (s.wear * 100) / p.max;
      const hullFill = (this.heat * 100) / this.maxHeat;
      const add = transfer(p.hull, hullFill, myFill, Math.round((this.maxHeat / 100) * (hullFill + myFill / 2)));
      mine -= add;
      this.heat += add;
    }
    this.alterHeat(s, x, y, mine);
  }

  get euPerTick() { return this.output * EU_PER_PULSE; }
  get fuelLeft() { return this.grid.some((row) => row.some((s) => s && s.part.kind === 'rod' && !s.spent)); }
  /* heat parked in the hull and in parts; if this keeps growing between refuels the design will fail */
  get storedHeat() {
    return this.heat + this.grid.reduce((a, row) => a + row.reduce((b, s) =>
      b + (s && (holdsHeat(s.part) || s.part.kind === 'condensator') ? s.wear : 0), 0), 0);
  }

  /* what a player swaps between cycles: fresh rods and reflectors; every other part keeps its heat and wear */
  refuel() {
    this.layout.forEach((row, y) => row.forEach((code, x) => {
      const kind = code && BY_CODE[code].kind;
      if (kind === 'rod' || kind === 'reflector') this.grid[y][x] = this.fresh(code);
    }));
  }
}

const FAILURES = new Set(['explosion', 'melted', 'full']);
const MAX_CYCLES = 10;

/* Runs one full fuel cycle (until every rod is spent or the reactor explodes), then keeps refuelling, with no
 * cool-down pause, to see whether heat builds up from cycle to cycle. */
function simulate(layout, startHeat = 0) {
  const r = new Reactor(layout, startHeat);
  const rods = r.grid.flat().filter((s) => s && s.part.kind === 'rod');
  const cycleLength = rods.reduce((a, s) => Math.max(a, s.part.life), 0);
  const result = {
    hasFuel: rods.length > 0, cycleLength, seconds: 0, totalEU: 0, startEU: 0, peakEU: 0, avgEU: 0,
    peakHeat: startHeat, endHeat: startHeat, maxHeat: 10000, peakFill: startHeat / 10000,
    safeSeconds: 0, safeEU: 0, events: [], peaks: layout.map((row) => row.map(() => 0)), verdict: null,
  };
  // without fuel, one tick still tells us the hull's heat capacity
  if (!rods.length) { r.step(); result.maxHeat = r.maxHeat; return result; }

  while (r.fuelLeft && !r.exploded) {
    r.step();
    const eu = r.euPerTick;
    if (r.time === 1) result.startEU = eu;
    result.totalEU += eu * 20;
    if (!r.events.some((e) => FAILURES.has(e.type))) { result.safeSeconds = r.time; result.safeEU = result.totalEU; }
    result.peakEU = Math.max(result.peakEU, eu);
    result.peakHeat = Math.max(result.peakHeat, r.heat);
    result.peakFill = Math.max(result.peakFill, r.heat / r.maxHeat);
    result.maxHeat = r.maxHeat;
    r.grid.forEach((row, y) => row.forEach((s, x) => {
      if (s && s.part.max) result.peaks[y][x] = Math.max(result.peaks[y][x], s.peak / s.part.max);
    }));
  }
  result.seconds = r.time;
  result.endHeat = r.heat;
  result.avgEU = result.totalEU / (r.time * 20);
  result.events = r.events.slice();
  result.events.filter((e) => e.type === 'melted').forEach((e) => { result.peaks[e.y][e.x] = 1; });

  const failure = r.events.find((e) => FAILURES.has(e.type));
  if (failure) { result.verdict = { type: failure.type, cycle: 1, event: failure }; return result; }

  let stored = r.storedHeat;
  for (let cycle = 2; cycle <= MAX_CYCLES; cycle++) {
    r.refuel();
    const seen = r.events.length, start = r.time;
    while (r.fuelLeft && !r.exploded) {
      r.step();
      const bad = r.events.slice(seen).find((e) => FAILURES.has(e.type));
      if (bad) {
        result.verdict = { type: 'later', cycle, event: { ...bad, time: bad.time - start } };
        return result;
      }
    }
    if (r.storedHeat <= stored) { result.verdict = { type: 'stable' }; return result; }
    stored = r.storedHeat;
  }
  result.verdict = { type: 'buildup', cycle: MAX_CYCLES };
  return result;
}

/* how much a rod's output grows with hull heat (fraction 0..1 of the limit); normal and Gold-250 grow alike */
const heatFactor = (rod, fill) => rod.pulse(fill) / rod.pulse(0);

/* pulses, cold output and heat of one rod item with `n` neighbouring rods or reflectors */
function rodStats(part, n) {
  const pulses = 1 + Math.floor(part.cells / 2) + n;
  return { pulses, coldEU: part.cells * pulses * EU_PER_PULSE * part.pulse(0), heat: part.cells * 2 * pulses * (pulses + 1) };
}

/* every rod of a fresh layout, with what it makes and how many neighbours can take its heat */
function rodReport(layout) {
  const r = new Reactor(layout);
  const out = [];
  r.grid.forEach((row, y) => row.forEach((s, x) => {
    if (!s || s.part.kind !== 'rod') return;
    const around = r.neighbours(x, y).map(([nx, ny]) => r.at(nx, ny));
    const n = around.filter((t) => t && (t.part.kind === 'rod' || t.part.kind === 'reflector')).length;
    out.push({ x, y, code: s.part.code, cells: s.part.cells, coolers: around.filter((t) => r.canStore(t)).length, ...rodStats(s.part, n) });
  }));
  return out;
}

/* average heat per second over the first minute (shorter if something breaks): what the rods make, how much of it
 * stays in the reactor, how much is removed, and how fast the hull itself warms or cools */
function heatBudget(layout, startHeat = 0, window = 60) {
  const made = rodReport(layout).reduce((a, x) => a + x.heat, 0);
  const r = new Reactor(layout, startHeat);
  const before = r.storedHeat;
  let seconds = 0, stored = before, hull = startHeat;
  while (seconds < window) {
    r.step();
    if (r.events.some((e) => FAILURES.has(e.type))) break;
    seconds += 1; stored = r.storedHeat; hull = r.heat;
  }
  if (!seconds) return { made, kept: made, removed: 0, hullDrift: 0, seconds };
  const kept = (stored - before) / seconds;
  return { made, kept, removed: made - kept, hullDrift: (hull - startHeat) / seconds, seconds };
}

/* snapshots of one fuel cycle for the replay: about `count` of them, evenly spaced, plus the first and last second */
function timeline(layout, startHeat, seconds, count = 300) {
  const r = new Reactor(layout, startHeat);
  const every = Math.max(1, Math.ceil(seconds / count));
  const snap = () => ({
    t: r.time, eu: r.euPerTick, heat: r.heat, maxHeat: r.maxHeat,
    cells: r.grid.map((row, y) => row.map((s, x) => ({
      gone: !s && !!layout[y][x], spent: !!(s && s.spent),
      fill: s && s.part.max ? s.wear / s.part.max : null,
      used: s && (s.part.life > 0) && Number.isFinite(s.part.life) ? s.wear / s.part.life : null,
    }))),
  });
  const out = [];
  let lastFull = 0;
  while (r.time < seconds && !r.exploded) {
    if (r.time) lastFull = r.euPerTick;
    r.step();
    if (r.time === 1 || r.time % every === 0 || r.time === seconds || r.exploded) out.push(snap());
    // in the very last second rods run out one after another, so report the output of the second before
    if (r.time === seconds && !r.fuelLeft && r.time > 1) out[out.length - 1].eu = lastFull;
  }
  return out;
}

export { ROWS, MIN_COLS, MAX_COLS, EU_PER_PULSE, PARTS, BY_CODE, FUELS, Reactor, simulate, heatFactor, rodStats, rodReport, heatBudget, timeline };
