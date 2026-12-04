import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Reactor, simulate, PARTS, FUELS, rodStats, heatFactor, BY_CODE } from '../src/reactor/sim.js';

test('lone rods match IC2: EU/t and heat per second', () => {
  assert.deepEqual(rodStats(BY_CODE.U1, 0), { pulses: 1, coldEU: 5, heat: 4 });
  assert.deepEqual(rodStats(BY_CODE.U2, 0), { pulses: 2, coldEU: 20, heat: 24 });
  assert.deepEqual(rodStats(BY_CODE.U4, 0), { pulses: 3, coldEU: 60, heat: 96 });
});

test('MOX bonus follows hull heat', () => {
  assert.equal(heatFactor(BY_CODE.M1, 0), 1);
  assert.equal(heatFactor(BY_CODE.M1, 0.5), 2.25);
});

test('every fuel has normal and Gold-250 rods in three sizes, with codes no other part uses', () => {
  assert.equal(PARTS.filter((p) => p.kind === 'rod').length, FUELS.length * 6);
  assert.equal(new Set(PARTS.map((p) => p.code)).size, PARTS.length);
});

/* per pulse [cold, hull at 50%] and lifetime in seconds, read off each rod class in the mod */
const FROM_JAVA = {
  T1: [0.65, 0.65, 35000], U1: [1, 1, 20000], M1: [1, 2.25, 10000], N1: [1.25, 3.75, 24000], P1: [1, 3, 16000],
  A1: [1.2, 3.6, 30000], R1: [1.8, 5.4, 39600], B1: [3.06, 9.18, 54000], F1: [16, 32, 80000],
  GT1: [0.8125, 0.8125, 43750], GU1: [1.25, 1.25, 25000], GM1: [1.25, 2.8125, 12500], GN1: [1.5625, 4.6875, 30000],
  GP1: [1.25, 3.75, 20000], GA1: [1.5, 4.5, 37500], GR1: [2.25, 6.75, 49500], GB1: [3.825, 11.475, 67500], GF1: [20, 40, 100000],
};
test('rod output and lifetime match the mod', () => {
  for (const [code, [cold, half, life]] of Object.entries(FROM_JAVA)) {
    const p = BY_CODE[code];
    assert.ok(Math.abs(p.pulse(0) - cold) < 1e-9 && Math.abs(p.pulse(0.5) - half) < 1e-9, `${code} output ${p.pulse(0)} ${p.pulse(0.5)}`);
    assert.equal(p.life, life, `${code} lifetime`);
  }
});

test('every rod and its used-up form exists in the game export', () => {
  const { items } = JSON.parse(readFileSync(new URL('../data/export.json', import.meta.url)));
  for (const p of PARTS.filter((x) => x.kind === 'rod')) assert.ok(items[p.key] && items[p.depleted], `${p.code}: ${p.key} / ${p.depleted}`);
});

test('a quad rod with no cooling explodes', () => {
  const grid = Array.from({ length: 6 }, () => [null, null, null]);
  grid[2][1] = 'U4';
  assert.equal(simulate(grid).verdict.type, 'explosion');
});

/* one tick of a lone component heat exchanger (no hull transfer) beside one other part.
 * Expected numbers follow ic2's ItemReactorHeatSwitch,
 * which adds back to itself whatever the neighbour's alterHeat returns */
function exchange(myHeat, code, theirHeat) {
  const layout = Array.from({ length: 6 }, () => [null, null, null]);
  layout[0] = ['CX', code, null];
  const r = new Reactor(layout);
  const mine = r.at(0, 0), theirs = r.at(1, 0);
  mine.wear = myHeat;
  theirs.wear = theirHeat;
  r.process(mine, 0, 0, true);
  return [mine.wear, theirs.wear];
}

test('heat exchanger gets only the heat its neighbour really had', () => {
  // asks for 12, the vent holds 10 and returns -2
  assert.deepEqual(exchange(20, 'HV', 10), [30, 0]);
});

test('heat exchanger keeps the heat its neighbour could not take', () => {
  // sends 36, the condensator has room for 1 and returns 35
  assert.deepEqual(exchange(1000, 'RC', 19999), [999, 20000]);
});
