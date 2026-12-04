import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the Digital Miner lists every drill in DigitalMinerDrills.java', () => {
  const { digitalMiner, items } = JSON.parse(readFileSync(new URL('../src/generated/bundle.json', import.meta.url)));
  assert.deepEqual(digitalMiner.drills.map((d) => [d.name, d.radius, d.speed, d.eu]), [
    ['Mining Drill', 2, 1, 128], ['Diamond Drill', 4, 1.2, 128], ['Iridium Drill', 6, 1.75, 128],
    ['Advanced Drill', 8, 2.25, 512], ['Nano Drill', 16, 3.75, 4096], ['Quantum Drill', 64, 7.25, 8192],
  ]);
  for (const d of digitalMiner.drills) if (d.key) assert.ok(items[d.key], d.key);
});
