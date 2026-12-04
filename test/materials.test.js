import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { breakDown } from '../src/lib/breakdown.js';

const recipe = (key, count, inputs) => [key, { output: { key, count }, inputs: Object.entries(inputs).map(([k, c]) => ({ key: k, count: c })) }];

test('a batch recipe shared by two parts is rounded up once', () => {
  const ways = Object.fromEntries([recipe('a', 1, { plate: 1 }), recipe('b', 1, { plate: 1 }), recipe('plate', 4, { ingot: 3 })]);
  const { raw, steps } = breakDown({ a: 1, b: 1 }, (k) => ways[k]);
  assert.deepEqual(raw, { ingot: 3 });
  assert.equal(steps.find((s) => s.key === 'plate').made, 4);
});

const { structures } = JSON.parse(readFileSync(new URL('../src/generated/bundle.json', import.meta.url)));
const blocksOf = ({ layers, legend }) => {
  const wanted = {};
  layers.flat().join('').split('').filter((c) => c !== 's').forEach((c) => { wanted[legend[c].key] = (wanted[legend[c].key] || 0) + 1; });
  return wanted;
};

test('every multiblock has the block counts of the mod’s structure', () => {
  const total = Object.fromEntries(Object.entries(structures).map(([id, s]) => [id, Object.values(blocksOf(s)).reduce((a, b) => a + b, 0)]));
  assert.deepEqual(total, { steam_turbine: 45, boiler_hatch: 123, deuterium_hatch: 86, plasma_heater_hatch: 193, pe_forge: 153, fusion_reactor_hatch: 333 });
});

test('multiblock materials lead only to raw materials, with either way of making Advanced Alloy', () => {
  for (const [id, structure] of Object.entries(structures)) {
    const ways = Object.fromEntries(structure.recipes.map((r) => [r.output.key, r]));
    const wanted = blocksOf(structure);
    for (const block of Object.keys(wanted)) assert.ok(ways[block], `${id}: ${block} has no recipe`);
    for (const alloy of [ways['ic2:crafting:3'], structure.alloyMelter]) {
      const { raw } = breakDown(wanted, (k) => (k === 'ic2:crafting:3' ? alloy : ways[k]));
      for (const key of Object.keys(raw)) assert.ok(structure.raw.includes(key), `${id}: ${key} is not a raw material`);
    }
  }
});

test('the Alloy Melter needs fewer plates for the turbine than the Compressor', () => {
  const s = structures.steam_turbine;
  const ways = Object.fromEntries(s.recipes.map((r) => [r.output.key, r]));
  const iron = (alloy) => breakDown(blocksOf(s), (k) => (k === 'ic2:crafting:3' ? alloy : ways[k])).raw['minecraft:iron_ingot:0']
    ?? breakDown(blocksOf(s), (k) => (k === 'ic2:crafting:3' ? alloy : ways[k])).raw['ic2:ingot:3'];
  assert.ok(iron(s.alloyMelter) < iron(ways['ic2:crafting:3']));
});
