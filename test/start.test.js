import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const bundle = read('../src/generated/bundle.json');
const guide = read('../data/getting-started.json');
const machine = Object.fromEntries(bundle.machines.map((m) => [m.id, m]));

/* every way to make each item or fluid: what goes in, and the mod machine that does it */
const ways = {};
const add = (out, inputs, by) => (ways[out] ||= []).push({ inputs, by });
bundle.crafting.forEach((c) => add(c.output.key, c.cells.filter(Boolean).map((x) => x.key)));
bundle.ic2Recipes.forEach((r) => r.outputs.forEach((o) => add(o.key, r.inputs.map((i) => i.key))));
bundle.machines.forEach((m) => m.recipes.forEach((r) => {
  const inputs = [...r.inputs.map((i) => i.key), ...r.fluidInputs.map((f) => f.fluid)];
  [...r.outputs.map((o) => o.key), ...r.fluidOutputs.map((f) => f.fluid)].forEach((out) => add(out, inputs, m.id));
}));
const raw = (k) => k.startsWith('minecraft:') || k === 'water' || !ways[k] || (k.startsWith('ic2:ingot:') && k !== 'ic2:ingot:0');

/* everything that can be made when only these mod machines may be built */
function makeable(allowed) {
  const made = new Set(), built = new Set();
  const have = (k) => raw(k) || made.has(k);
  for (let changed = true; changed;) {
    changed = false;
    for (const [out, list] of Object.entries(ways)) {
      if (made.has(out) || !list.some((w) => (!w.by || built.has(w.by)) && w.inputs.every(have))) continue;
      made.add(out); changed = true;
    }
    for (const id of allowed) if (!built.has(id) && have(machine[id].block)) { built.add(id); changed = true; }
  }
  return { made, built, have };
}

test('each Getting Started step can be built with what the steps up to it unlock', () => {
  const unlocked = [];
  for (const stage of guide.stages) {
    for (const id of stage.machines) assert.ok(machine[id], `${stage.id}: no machine ${id}`);
    unlocked.push(...stage.machines);
    const { built, have } = makeable(unlocked);
    for (const id of stage.machines) assert.ok(built.has(id), `${stage.id}: ${id} needs a machine from a later step`);
    for (const key of stage.items) {
      assert.ok(bundle.items[key], `${stage.id}: no item ${key}`);
      assert.ok(have(key), `${stage.id}: ${bundle.items[key].name} needs a machine from a later step`);
    }
  }
});
