/* "Fuel and power" on the multiblock pages. Rates come from the game data (read from the hatches' Java and the mod's
 * recipes); the sentences are here. */
import { tr, trx } from './i18n.js';
import { el, link, slot, byId, machineHref, itemHref, itemInfo, fluidInfo, arrowSvg, fmt, fmtTime } from './wiki.js';

const num = (v) => fmt(Math.round(v * 100) / 100);
const secs = (ticks) => fmtTime(Math.round(ticks));
const days = (seconds) => tr('{n} days', { n: num(Math.round(seconds / 8640) / 10) });
const fluid = (id) => fluidInfo(id).name;
const machine = (id) => link(machineHref(byId[id]), byId[id].title);
const item = (key) => link(itemHref(key), itemInfo(key).name);
const eu = (v) => tr('{n} EU', { n: fmt(v) });
const pe = (v) => tr('{n} PE', { n: fmt(v) });
const mb = (v) => tr('{n} mB', { n: fmt(v) });

/* a sentence made of text and links */
function say(...parts) { const p = el('p', 'about-text'); p.append(...parts.flat()); return p; }

/* what goes in, an arrow, what comes out */
function flow(label, inputs, outputs, after) {
  const box = el('div', 'power-flow'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
  const add = (part) => {
    if (part.fluid) box.append(slot({ key: part.fluid, fluid: part.amount }), el('span', null, tr('{n} mB of {fluid}', { n: fmt(part.amount), fluid: fluid(part.fluid) })));
    else if (part.big) box.append(el('b', 'power-eu', part.big));
    else box.append(el('span', null, part.text));
  };
  inputs.forEach(add); box.append(arrowSvg('craft-arrow')); outputs.forEach(add);
  if (after) box.append(el('span', null, after));
  return box;
}

function facts(rows) {
  const dl = el('dl', 'rod-facts');
  rows.forEach(([label, value]) => { const d = el('div'); const dd = el('dd'); dd.append(...[value].flat()); d.append(el('dt', null, label), dd); dl.append(d); });
  return dl;
}

const section = (title, ...children) => [el('h3', null, title), ...children];

const KINDS = {
  turbine(p) {
    const name = fluid(p.fluid), boilerSteam = p.reactorPe / p.boiler.pe * p.boiler.steam;
    const everyTick = { fluid: name, n: p.steamPerTick, eu: fmt(p.euPerTick) };
    return [
      say(tr('The turbine runs only on {fluid}.', { fluid: name })),
      flow(tr('{n} mB of {fluid} gives {eu} EU every tick', everyTick), [{ fluid: p.fluid, amount: p.steamPerTick }], [{ big: eu(p.euPerTick) }], tr('every tick')),
      facts([[tr('Per second'), tr('{steam} mB of steam → {eu} EU', { steam: fmt(p.steamPerTick * 20), eu: fmt(p.euPerTick * 20) })],
        [tr('Per 1 mB of steam'), tr('{n} EU', { n: num(p.euPerTick / p.steamPerTick) })],
        [tr('Per bucket (1,000 mB)'), eu(Math.round(p.euPerTick / p.steamPerTick * 1000))],
        [tr('A full steam tank ({n} mB)', { n: fmt(p.tank) }), tr('Runs {time} and makes {eu} EU', { time: secs(p.tank / p.steamPerTick), eu: fmt(Math.round(p.tank / p.steamPerTick * p.euPerTick)) })],
        [tr('Energy storage'), tr('{n} EU. When there is no room for another tick of output, it stops and uses no steam.', { n: fmt(p.buffer) })],
        [tr('Power out'), tr('Through the Universal Energy Channel, at energy tier {tier}. Cables and machines that receive it must handle that tier.', { tier: p.outputTier })]]),
      ...section(tr('Where the steam comes from'), say(trx('{steam} comes from the multiblock {boiler}: it turns {water} mB of water into {out} mB of steam per tick while it has {pe} PE per tick, enough for {turbines} turbines. One {reactor} gives {reactorPe} PE per tick, which averages {average} mB of steam per tick: about {fed} turbines.', {
        steam: name, boiler: machine('boiler_hatch'), water: fmt(p.boiler.water), out: fmt(p.boiler.steam), pe: fmt(p.boiler.pe), turbines: fmt(Math.floor(p.boiler.steam / p.steamPerTick)),
        reactor: machine('fusion_reactor_hatch'), reactorPe: fmt(p.reactorPe), average: num(boilerSteam), fed: fmt(Math.floor(boilerSteam / p.steamPerTick)) }))),
    ];
  },
  boiler(p) {
    const share = Math.min(1, p.reactorPe / p.pe), steam = share * p.steam;
    return [
      say(tr('The boiler is powered by PE from a fusion reactor, not by EU.')),
      flow(tr('{water} mB of water gives {steam} mB of steam, using {pe} PE', p), [{ fluid: 'water', amount: p.water }, { text: `+ ${pe(p.pe)}` }], [{ fluid: 'ultraheated_steam', amount: p.steam }], tr('every working tick')),
      facts([[tr('At full power'), tr('{water} mB of water → {steam} mB of steam per second', { water: fmt(p.water * 20), steam: fmt(p.steam * 20) })],
        [tr('PE for full power'), tr('{n} PE/t, the output of {reactors} fusion reactors', { n: fmt(p.pe), reactors: num(p.pe / p.reactorPe) })],
        [tr('On one fusion reactor ({n} PE/t)', { n: fmt(p.reactorPe) }), tr('It works part of the time and averages {n} mB of steam per tick', { n: num(steam) })],
        [tr('Turbines it can feed'), tr('{full} at full power, about {one} on one reactor', { full: fmt(Math.floor(p.steam / p.turbineSteam)), one: fmt(Math.floor(steam / p.turbineSteam)) })],
        [tr('Storage'), tr('{pe} PE, {water} mB of water, {steam} mB of steam', { pe: fmt(p.peStore), water: fmt(p.tank), steam: fmt(p.tank) })]]),
      ...section(tr('Where it connects'), say(trx('PE comes from a {reactor} along {cable}. The steam feeds the {turbine}.', { reactor: machine('fusion_reactor_hatch'), cable: machine('fusion_reactor_pe_cable'), turbine: machine('steam_turbine') }))),
    ];
  },
  tower(p) {
    const cost = p.euPerTick * p.ticks;
    const station = byId.chemistry_station.recipes.find((r) => r.fluidOutputs.some((f) => f.fluid === 'deuterium_fluid'));
    return [
      say(tr('The tower turns water into {fluid}, the first step to fusion fuel.', { fluid: fluid('ic2heavy_water') })),
      flow(tr('{water} mB of water gives {heavy} mB of heavy water', p), [{ fluid: 'water', amount: p.water }, { text: `+ ${eu(cost)}` }], [{ fluid: 'ic2heavy_water', amount: p.heavy }], tr('every {time}', { time: secs(p.ticks) })),
      facts([[tr('Power'), tr('{n} EU/t through the Universal Energy Channel. It takes IndustrialCraft 2 upgrades.', { n: fmt(p.euPerTick) })],
        [tr('Per minute'), tr('{water} mB of water → {heavy} mB of heavy water', { water: fmt(p.water * 1200 / p.ticks), heavy: fmt(p.heavy * 1200 / p.ticks) })],
        [tr('Tanks'), tr('{water} mB of water, {heavy} mB of heavy water', { water: fmt(p.tank), heavy: fmt(p.tank) })]]),
      ...section(tr('What comes next'), say(trx('A {station} turns {heavy} mB of heavy water into {out} mB of {fluid}, which goes into the {heater}.', {
        station: machine('chemistry_station'), heavy: fmt(station.fluidInputs[0].amount), out: fmt(station.fluidOutputs[0].amount), fluid: fluid('deuterium_fluid'), heater: machine('plasma_heater_hatch') }))),
    ];
  },
  heater(p) {
    const cost = p.euPerTick * p.ticks, perTick = p.output.amount / p.ticks;
    return [
      say(tr('The heater mixes two gases into the fusion reactor’s fuel.')),
      flow(tr('{inputs} give {n} mB of plasma', { inputs: p.inputs.map((f) => tr('{n} mB of {fluid}', { n: f.amount, fluid: fluid(f.fluid) })).join(tr(' and ')), n: p.output.amount }), [...p.inputs, { text: `+ ${eu(cost)}` }], [p.output], tr('every {time}', { time: secs(p.ticks) })),
      facts([[tr('Power'), tr('{n} EU/t through the Universal Energy Channels. It takes IndustrialCraft 2 upgrades.', { n: fmt(p.euPerTick) })],
        [tr('Plasma made'), tr('{n} mB per tick on average, enough fuel for {reactors} fusion reactors', { n: num(perTick), reactors: fmt(Math.floor(perTick / p.reactorPlasma)) })],
        [tr('Tanks'), tr('Two inputs and one output, {n} mB each', { n: fmt(p.tank) })]]),
      ...section(tr('Where the gases come from'),
        say(trx('{fluid}: heavy water from the {tower}, then a {station}.', { fluid: fluid('deuterium_fluid'), tower: machine('deuterium_hatch'), station: machine('chemistry_station') })),
        say(trx('{fluid}: a {breeder} makes {rod} from a Lithium Rod, but this wiki has no recipe that turns anything into the Tritium fluid.', { fluid: fluid('tritium_fluid'), breeder: machine('breeding_reactor'), rod: item('ic2additions:tritium_rod:0') }))),
    ];
  },
  forge(p) {
    const forge = byId.pe_forge;
    return [
      say(tr('The forge is powered by PE from a fusion reactor, not by EU. It pauses when PE runs short and carries on when more arrives.')),
      facts([[tr('Storage'), tr('{pe} PE, {fluid} mB of fluid', { pe: fmt(p.peStore), fluid: fmt(p.tank) })],
        ...forge.recipes.map((r) => {
          const total = r.params.duration * r.params.pePerTick;
          return [itemInfo(r.outputs[0].key).name, tr('{total} PE. {time} at {rate} PE/t; {slow} on one fusion reactor ({reactor} PE/t)', { total: fmt(total), time: secs(r.params.duration), rate: fmt(r.params.pePerTick), slow: secs(Math.max(r.params.duration, total / p.reactorPe)), reactor: fmt(p.reactorPe) })];
        })]),
      ...section(tr('Where the PE comes from'), say(trx('A {reactor} sends it along {cable}.', { reactor: machine('fusion_reactor_hatch'), cable: machine('fusion_reactor_pe_cable') }))),
    ];
  },
  fusion(p) {
    const burn = p.tank / p.plasmaPerTick, overheat = (p.maxTemp - p.baseCoreTemp) / p.tempRisePerTick;
    return [
      say(tr('The reactor burns plasma and gives PE, the power for the Boiler and the Plasma Forge. It needs a large ignition charge once at each start.')),
      flow(tr('{plasma} mB of plasma gives {pe} PE every tick', { plasma: p.plasmaPerTick, pe: p.peOutputPerTick }), [{ fluid: 'plasma_fluid', amount: p.plasmaPerTick }], [{ big: pe(p.peOutputPerTick) }], tr('every tick')),
      facts([[tr('Ignition'), tr('{n} EU through the Universal Energy Channel', { n: fmt(p.ignition) })],
        [tr('Sheathing'), [item(p.sheathing), tr('. It loses 1 durability every {time} of running: {total} in total.', { time: secs(p.wearEvery), total: days(p.sheathingDurability * p.wearEvery / 20) })]],
        [tr('Coolant'), tr('{cold} mB of Coolant per tick comes out as {hot} mB of Hot Coolant', { cold: fmt(p.coolantPerTick), hot: fmt(p.hotCoolantPerTick) })],
        [tr('Without coolant'), tr('The core heats from {from} to {to} °C in {time}, then explodes', { from: fmt(p.baseCoreTemp), to: fmt(p.maxTemp), time: secs(overheat) })],
        [tr('Plasma'), tr('{n} mB per second. A full tank of {tank} mB lasts {time}.', { n: fmt(p.plasmaPerTick * 20), tank: fmt(p.tank), time: secs(burn) })],
        [tr('PE per bucket of plasma'), pe(p.peOutputPerTick / p.plasmaPerTick * 1000)],
        [tr('Boilers'), tr('A boiler at full power takes {pe} PE/t, so it needs {n} reactors. On one reactor it runs part of the time.', { pe: fmt(p.boilerPe), n: num(p.boilerPe / p.peOutputPerTick) })]]),
      ...section(tr('Fuel and users'), say(trx('Plasma comes from the {heater}. PE goes along {cable} to the {boiler} and the {forge}.', { heater: machine('plasma_heater_hatch'), cable: machine('fusion_reactor_pe_cable'), boiler: machine('boiler_hatch'), forge: machine('pe_forge') }))),
    ];
  },
};

export function structurePower(power) {
  const s = el('section', 'panel'); s.id = 'power'; s.append(el('h2', null, tr('Fuel and power')), ...KINDS[power.kind](power));
  return s;
}
