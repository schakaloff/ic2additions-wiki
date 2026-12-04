# When the mod gets new content

## New item (usual case)

Register it in the mod, then:

```sh
npm run export
```

This starts Minecraft from the mod repo (the window closes by itself), writes `data/export.json` and the icons, and
rebuilds `src/generated/bundle.json`. It moves `run/config/ic2a.cfg` aside and restores it, so the site shows the
recipe defaults from code. A recipe that exists only in a local config does not appear.

Automatic: name, icon, item page, crafting recipes of the mod's items, recipes of machines already listed.
If you serve `dist/`, run `npm run build` too.

## After exporting

Look for `not in data/... (listed last)` in the output. Fix the named file, then `npm run data` (no game needed).

| Case | Change |
|---|---|
| Wrong section | `data/item-category-overrides.json`, e.g. `"ic2additions:my_item:0": "components"` |
| Wrong order | the matching `data/*-order.json` |
| New fuel element | `data/fuel-order.json` |
| IC2 or Minecraft item no exported recipe uses | add `modid:name:meta` to `data/extra-items.txt`, then export again |
| New wind rotor | needs its `...RotorEfficiency` value in the mod's `IC2AConfig.java`, or the data build fails |

## New machine

1. Add its block key (like `ic2additions:te:70`) to `data/extra-items.txt`.
2. Add an entry to `data/machines.json`: `id`, `block`, `title`, `summary`, `description`, `stats`, `params`,
   `category`. Copy a similar machine. Category ids are in `data/categories.json`. Text and stats are hand-written,
   so check the numbers against the Java code.
3. If it has its own recipes, add a `HANDLERS.put("<id>", ...)` line in the mod's
   `src/main/java/com/ic2additions/client/WikiExporter.java`. The handler needs a static `getAllRecipes()`.
4. `npm run export`.

## Where items come from

The export holds the mod's crafting and machine recipes, plus `needed`: every crafting, IC2 machine and furnace recipe
behind what the mod uses (each non-Minecraft item is followed back until nothing makes it). So a new ingredient needs a
new export. `build-data.py` reads the IC2 machine recipes in `Recipes.java` to mark which ones the mod adds (it stops with an error if it meets a line it cannot read; a new helper method needs a line in
`IC2_HELPERS`, and a new machine a line in `IC2_MACHINES`) and ore heights from `WorldOreGen.java`. Items the mod gives no way to get are explained in
`data/obtain-notes.json`; remove a line there once the mod adds a source.

## Multiblock build guides

The Steam Turbine page has a 3D model (`src/lib/build-guide.js`, `structure-view.js`, three.js). `build-data.py` reads the
shape from `STRUCTURE` in `TileEntitySteamTurbineHatch.java` and the textures from the block models; the build steps are
hand-written there. Another multiblock needs its own entry in `structures`, its blocks in `BLOCKS` and
`JAVA_BLOCKS`, and a "Fuel and power" kind in `src/lib/structure-power.js`. Where a hatch accepts either of two blocks
(letter `F`), the entry says which one the guide uses.

The raw material totals use one recipe per item, picked by `material_tree()` in `build-data.py`; the totalling is
`src/lib/breakdown.js`, shared with the reactor planner. Ingots, Minecraft items and `data/reactor-base.txt` are raw.

## Armor

Item pages get an About panel. Charge, tier, protection and set-bonus settings are read from `IC2AConfig.java` by
`build-data.py`; abilities, mode costs and wording are hand-written in `data/armor-text.json`, so check them against the
armor class (and `IC2Effects.java`) when the Java changes. A new set also needs its name prefix in `build-data.py`; the
build prints `armor without stats` if one is missing.

## Weapons

Same as armor: numbers are read from `IC2AConfig.java`; words and the saber costs fixed in the Java classes are in
`data/weapon-text.json`. A new weapon needs a line in `build-data.py` (`GUNS` or `SABERS`); the build prints
`weapon without stats` if one is missing.

## Tools

Same pattern. Numbers come from `IC2AConfig.java` and the tool classes; drill modes and their fixed costs are hand-written
in `data/tool-text.json`. A new tool needs a line in `build-data.py`; the build prints `tool without stats` if one is
missing.

## Energy crystals and wind rotors

Crystal numbers are read from `ItemInit.java`, rotor numbers from `IC2AConfig.java`. Wording, and the figures that come
from IC2 itself (wind range, output multiplier, wear rate), are in `data/power-text.json`.

## Reactor Planner

Recipes and icons update with the export. Simulator numbers are copied by hand and do not.

| Change | What to edit |
|---|---|
| Rod numbers changed | `src/reactor/sim.js` |
| New cooling part | `PARTS` in `sim.js`, `REACTOR_PARTS` in `WikiExporter.java`; new behaviour also needs new simulator code |
| New fuel type | one line in `FUELS` (`sim.js`) with a free letter, the numbers in `test/sim.test.js`, and a sentence in `data/rod-text.json`; tabs, cost and item pages follow |
| Cost breakdown goes too deep | add the item to `data/reactor-base.txt`, export again |

Then `npm test`. It checks basic numbers and two heat exchanger cases, not full agreement with the Java code, so compare new
rod numbers with the Java yourself.

## Russian

After adding anything: `npm run data` lists items without a Russian name (add them to `data/ru/names.json`);
`python3 scripts/i18n-strings.py` lists sentences without Russian (add them to `data/ru/text.json`).
