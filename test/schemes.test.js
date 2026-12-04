import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FUELS, BY_CODE, ROWS, simulate } from '../src/reactor/sim.js';

const schemes = JSON.parse(readFileSync(new URL('../data/reactor-schemes.json', import.meta.url)));
const toLayout = (s) => s.rows.map((r) => r.split(' ').map((c) => (c === '..' ? null : c)));

test('every fuel has its own schemas, made of known parts and its own rods', () => {
  assert.deepEqual(Object.keys(schemes), FUELS.map((f) => f.id));
  for (const [fuel, list] of Object.entries(schemes)) {
    for (const s of list) {
      const layout = toLayout(s);
      assert.equal(layout.length, ROWS, `${fuel} ${s.id}`);
      assert.equal(new Set(layout.map((r) => r.length)).size, 1, `${fuel} ${s.id}`);
      for (const code of layout.flat().filter(Boolean)) {
        assert.ok(BY_CODE[code], `${fuel} ${s.id}: ${code}`);
        if (BY_CODE[code].kind === 'rod') assert.equal(BY_CODE[code].fuel, fuel, `${fuel} ${s.id}: ${code}`);
      }
    }
  }
});

/* if a fuel's heat changes, this names the schemas that need a new layout */
test('every schema runs its whole fuel cycle without losing a part', () => {
  for (const [fuel, list] of Object.entries(schemes)) {
    for (const s of list) {
      const sim = simulate(toLayout(s), s.startHeat);
      assert.deepEqual(sim.events.filter((e) => e.type !== 'spent'), [], `${fuel} ${s.id}`);
      assert.equal(sim.safeSeconds, sim.cycleLength, `${fuel} ${s.id}`);
    }
  }
});
