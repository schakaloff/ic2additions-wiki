/* "How to build it" for a multiblock: steps, a block list and a 3D model. The shape comes from the game data (read from
 * the hatch's Java). The model and three.js are loaded only on a page that has one. */
import { tr, trn } from './i18n.js';
import { el, link, slot, byId, itemInfo, fluidInfo, itemHref, fmt } from './wiki.js';
import { breakDown } from './breakdown.js';

/* "Bottom layer", "Middle layer", "Top layer", or numbered from the bottom when there are more than three */
const layerNames = (n) => (n === 3 ? [tr('Bottom layer'), tr('Middle layer'), tr('Top layer')]
  : Array.from({ length: n }, (_, y) => (y === 0 ? tr('Layer {n} (bottom)', { n: y + 1 }) : y === n - 1 ? tr('Layer {n} (top)', { n: y + 1 }) : tr('Layer {n}', { n: y + 1 }))));
/* milliseconds between two blocks while building: 300 for a small structure, faster for a big one */
const delayFor = (blocks) => Math.max(60, Math.min(300, Math.round(30000 / blocks)));
const ALLOY = 'ic2:crafting:3';

/* a list of "1,234 × thing" rows, most first */
function amounts(entries, fluidEntries = []) {
  const ul = el('ul', 'block-needs');
  const add = (key, count, fluid) => {
    const li = el('li'); const text = el('span');
    const label = fluid ? el('span', null, fluidInfo(key).name) : link(itemHref(key), itemInfo(key).name);
    text.append(el('b', null, fluid ? tr('{n} mB', { n: fmt(count) }) : `${fmt(count)} ×`), label);
    li.append(fluid ? slot({ key, fluid: count }) : slot({ key }), text); ul.append(li);
  };
  entries.sort((a, b) => b[1] - a[1]).forEach(([k, c]) => add(k, c, false));
  fluidEntries.forEach(([k, c]) => add(k, c, true));
  return ul;
}

/* crafting table, or the machine a recipe is for */
const madeIn = (type) => (type === 'shaped' || type === 'shapeless' ? tr('Crafting table') : (byId[`ic2-${type}`] || byId[type] || { title: type }).title);

export function buildGuide({ layers, legend, steps, recipes, alloyMelter }) {
  const ways = Object.fromEntries(recipes.map((r) => [r.output.key, r]));
  const compressed = ways[ALLOY];
  const LAYERS = layerNames(layers.length);
  const s = el('section', 'panel'); s.id = 'build'; s.append(el('h2', null, tr('How to build it')));
  const ol = el('ol', 'build-steps'); steps.forEach((step) => ol.append(el('li', null, step))); s.append(ol);

  const buttons = el('div', 'layer-buttons'); buttons.setAttribute('role', 'group'); buttons.setAttribute('aria-label', tr('Layers to show'));
  const stage = el('div', 'stage3d'); const note = el('p', 'stage-note', tr('Loading the 3D model…')); stage.append(note);
  const info = el('p', 'pick-info', tr('Drag to rotate, scroll or pinch to zoom. Click a block to see what it is.')); info.setAttribute('aria-live', 'polite');
  /* plays the build block by block; it can be paused and continued */
  const play = el('button', null, tr('▶ Build')), reset = el('button', null, tr('Show all')), progress = el('span', 'build-count');
  play.type = reset.type = 'button'; play.disabled = reset.disabled = true;     // until the model is there
  const player = el('div', 'layer-buttons build-play'); player.setAttribute('role', 'group'); player.setAttribute('aria-label', tr('Build animation'));
  player.append(play, reset, progress);
  const viewer = el('div'); viewer.append(buttons, player, stage, info);

  const needs = el('div'); const title = el('h3'); const list = el('div'); needs.append(title, list);
  const materials = el('div', 'materials'); needs.append(materials);
  let stepsOpen = false;
  /* everything it takes to craft `wanted` from raw materials */
  function showMaterials(wanted, what) {
    const { raw, fluids, steps: order } = breakDown(wanted, (k) => ways[k]);
    const more = el('details', 'build-crafts'); more.open = stepsOpen;
    more.addEventListener('toggle', () => { stepsOpen = more.open; });
    const ol = el('ol');
    order.forEach((s) => {
      const li = el('li'); const head = el('div', 'craft-made'); const text = el('span');
      text.append(el('b', null, `${fmt(s.made)} × `), link(itemHref(s.key), itemInfo(s.key).name), el('small', null, madeIn(s.recipe.type)));
      head.append(slot({ key: s.key }), text);
      const from = el('div', 'row'); from.setAttribute('aria-label', tr('Made from'));
      Object.entries(s.uses).forEach(([k, c]) => from.append(slot({ key: k, count: c })));
      (s.recipe.fluidInputs || []).forEach((f) => from.append(slot({ key: f.fluid, fluid: f.amount * s.crafts })));
      li.append(head, from); ol.append(li);
    });
    more.append(el('summary', null, tr('Crafting steps ({n})', { n: order.length })), ol);
    materials.replaceChildren(el('h3', null, tr('Raw materials in total')),
      el('p', 'materials-note', tr('To make {what} from scratch. Ingots and Minecraft items count as raw. One recipe per item is used, without the Forge Hammer, and whole crafts are rounded up.', { what })),
      ...(alloyMelter ? alloyChoice(wanted, what) : []),
      amounts(Object.entries(raw), Object.entries(fluids)), more);
  }
  /* two buttons: which machine makes the Advanced Alloy in the totals */
  function alloyChoice(wanted, what) {
    const box = el('div', 'layer-buttons alloy-choice'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', tr('How Advanced Alloy is made'));
    [[tr('Compressor'), compressed], [tr('Alloy Melter'), alloyMelter]].forEach(([label, way]) => {
      const b = el('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', String(ways[ALLOY] === way));
      b.addEventListener('click', () => {
        ways[ALLOY] = way; showMaterials(wanted, what);
        [...materials.querySelectorAll('.alloy-choice button')].find((x) => x.textContent === label).focus();
      });
      box.append(b);
    });
    return [el('p', 'materials-note', tr('Make {item} with:', { item: itemInfo(ALLOY).name })), box];
  }
  /* the blocks of the layers on show, most numerous first */
  function showNeeds(layer) {
    const count = {};
    layers.forEach((rows, y) => { if (layer == null || layer === y) rows.join('').split('').forEach((c) => { if (c !== 's') count[c] = (count[c] || 0) + 1; }); });
    const total = Object.values(count).reduce((a, b) => a + b, 0);
    title.textContent = `${layer == null ? tr('Blocks needed') : LAYERS[layer]}: ${trn(total, '{n} block|{n} blocks')}`;
    const wanted = {};
    Object.entries(count).forEach(([c, n]) => { wanted[legend[c].key] = (wanted[legend[c].key] || 0) + n; });
    list.replaceChildren(amounts(Object.entries(wanted)));
    showMaterials(wanted, layer == null ? tr('all {n} blocks', { n: total }) : tr('the {n} blocks of the {layer}', { n: total, layer: LAYERS[layer].toLowerCase() }));
  }

  let view = null, placed = 0, timer = null;
  const press = (index) => [...buttons.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
  const halt = () => { clearInterval(timer); timer = null; };
  /* leaves the animation, so the next press of Build starts from nothing */
  function endBuild() { halt(); placed = 0; play.textContent = tr('▶ Build'); progress.textContent = ''; reset.disabled = true; }
  function placeNext() {
    placed += 1;
    const { letter, y } = view.order[placed - 1];
    view.showPlaced(placed);
    progress.textContent = tr('Block {n} of {all}: {name}, {layer}', { n: placed, all: view.order.length, name: itemInfo(legend[letter].key).name, layer: LAYERS[y].toLowerCase() });
    if (placed === view.order.length) { halt(); play.textContent = tr('▶ Build again'); progress.textContent = tr('All {n} blocks placed.', { n: placed }); }
  }
  play.addEventListener('click', () => {
    if (timer) { halt(); play.textContent = tr('▶ Continue'); return; }
    if (placed === view.order.length) placed = 0;
    if (!placed) { press(0); showNeeds(null); }
    play.textContent = tr('❚❚ Pause'); reset.disabled = false;
    placeNext();
    if (placed < view.order.length) timer = setInterval(placeNext, delayFor(view.order.length));
  });
  reset.addEventListener('click', () => { endBuild(); press(0); showNeeds(null); view.showLayer(null); });
  [[tr('All'), null], ...layers.map((_, y) => [LAYERS[y], y])].forEach(([label, layer]) => {
    const b = el('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', String(layer == null));
    b.addEventListener('click', () => {
      endBuild(); press(layer == null ? 0 : layer + 1);
      showNeeds(layer); if (view) view.showLayer(layer);
    });
    buttons.append(b);
  });
  showNeeds(null);

  /* a block under the pointer is named on the model; a clicked one stays named below it, with a link */
  const describe = (letter) => {
    const { key, or } = legend[letter];
    info.replaceChildren(el('b', null, itemInfo(key).name), document.createTextNode(' · '), link(itemHref(key), tr('Open item page')),
      ...(or ? [document.createTextNode(tr(' · This spot also takes a ')), link(itemHref(or), itemInfo(or).name), document.createTextNode('.')] : []));
  };
  import('./structure-view.js')
    .then(({ structureView }) => {
      view = structureView(stage, { layers, legend, name: (c) => itemInfo(legend[c].key).name, picked: describe });
      note.remove(); play.disabled = false;
      const pressed = [...buttons.children].findIndex((b) => b.getAttribute('aria-pressed') === 'true');
      if (pressed > 0) view.showLayer(pressed - 1);
    })
    .catch((error) => { console.warn(error); player.hidden = true; note.textContent = tr('The 3D model could not start in this browser. The steps and block list still apply.'); });

  const cols = el('div', 'build-cols'); cols.append(viewer, needs); s.append(cols);
  return s;
}
