import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const russian = read('../data/ru/text.json');
const english = JSON.parse(execFileSync('python3', [new URL('../scripts/i18n-strings.py', import.meta.url).pathname, '--json']));
const places = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort();

test('every English sentence has a Russian one (python3 scripts/i18n-strings.py lists missing ones)', () => {
  assert.deepEqual(english.filter((s) => !russian[s]), []);
});

test('Russian sentences keep the same {places}, and counted words have three forms', () => {
  for (const s of english) {
    assert.deepEqual(places(russian[s]), places(s), s);
    if (s.includes('|')) assert.equal(russian[s].split('|').length, 3, s);
  }
});

test('items and fluids have Russian names', () => {
  const bundle = read('../src/generated/bundle.json'), names = read('../src/generated/names-ru.json');
  assert.deepEqual(Object.keys(bundle.items).filter((k) => !names.items[k]), []);
  assert.deepEqual(Object.keys(bundle.fluids).filter((k) => !names.fluids[k]), []);
});
