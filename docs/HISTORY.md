# History and decisions

State as of 2026-11-25.

## What was built, in order

1. **Static wiki** (`wiki/` in the mod repo): machine and item pages fed by `WikiExporter.java`, which dumps recipes
   and icons from the running game. This existed before the planner work.
2. **Reactor Planner**: grid builder, simulator, ready schemes, material cost.
3. **Uranium and MOX tabs**: MOX heat bar, data panels, replay, charts, more MOX schemes.
4. **Move to this folder**: Vite, ES modules, styles rewritten in Tailwind 4, fonts served locally.

Ready schemes (6 built-in layouts with their data and tests) were removed later at the user's request. Entries below
that mention them are history.

## User decisions

| Topic | Decision |
|---|---|
| Fuels in the planner | Uranium and MOX only for now. No Gold-250 rods, no other isotopes yet. |
| Which MOX | The mod's MOX, `2.5 × hull + 1` per pulse (IC2's own is `4 × hull + 1`). |
| Features | Full simulation. Builder plus ready schemes. Fluid-cooled mode and share links were not chosen. |
| Ready schemes | Rebuild known community layouts, keep only those the simulator confirms. |
| Cost view | Both the parts list and a full breakdown to raw materials. |
| MOX and uranium | Split into two tabs, with lots of useful data, sliders and buttons. |

## Later work: all fuels and rod descriptions

- User decisions: keep the planner as it was and fill it out with every fuel and its Gold-250 version; item pages get
  text plus stats for every rod, depleted rod and pellet.
- **`npm run export` deleted the mod's `run/` folder** (through `cleanRunClient`), then failed under Java 21. The user
  said nothing in it was needed. The delete step was then removed from the script. The changed script has only been
  checked with a Gradle dry run, not by a real export.
- User decision: take recipes and numbers from the mod's Java (`Recipes.java`, `IC2AConfig.java`, `ItemInit.java`) and
  from the IC2 jar instead of exporting. `data/export.json` is unchanged.
- `WikiExporter.java` now lists all fuel rods as planner parts (not committed, not yet run).
- Seen in the data: no recipe consumes the Neptunium-239 Rod. The lang file says "Fuel Road" for the neptunium and
  californium single rods.

## Later work: armor stats

- User decisions: stats on item pages only; text, numbers and abilities; all 36 armor items.
- Seen in the mod code, reported to the user, not changed: `ItemThermohazmatArmor.hasFullSet` counts Advanced Quantum
  pieces (the Thermo-Hazmat bonus still works through `IC2Effects.java`, which also cancels fall damage, not mentioned
  in the tooltip); Molecular silk mining charges its 4,000,000 EU twice; `PUNCH_COST_TOTAL` is unused (a punch costs
  1,000,000 EU); Molecular fire immunity on attacks ignores `molecularFireImmune`.

## Later work: weapon stats

- Same decisions as armor: item pages, text, numbers and behaviour.
- Seen in the mod code, reported to the user, not changed: nothing updates the sabers' `ticker`, so a switched-on saber
  drains every tick instead of every 16th; saber armor drain matches only `nano` and `quantum` IDs and respects the
  saber's tier, so Prototype and Advanced Quantum armor are never drained (the saber still pays for the latter); the
  code removes a drained-out piece with `setItemStackToSlot(slot, null)`, which may crash in 1.12 (not tested).

## Later work: tool stats

- Same decisions as armor, for the six items in the Tools section. The Mob Extractor is filed under Misc and was left out.
- Seen in the mod code, reported to the user, not changed: the drills pass `*DrillAttackDamage` as IC2's miner energy use,
  so it does not change attack damage; Vajra silk mining pays the block cost twice; `advVajraAttackDamage` is not read by
  `hitEntity`.

## Later work: energy crystals and wind rotors

- Same decisions as armor. Rotor output assumes IC2's default wind multipliers (1.0).
- IC2 facts used: `WindSim` wind tops out at 108 (72 in clear weather), a wind generator wears the rotor once per 32
  ticks, and the config's rotor "radius" is used as the full width. So the rotors' maximum wind cannot be reached.

## Later work: items with no recipe

- `build-data.py` now reads all of the mod's IC2 machine recipes, ore heights, and `data/obtain-notes.json`.
- No source in the mod, reported to the user: Crystalized Iridium, Radioactive Waste, Thorium-232 Nugget, Power Saver
  Upgrade (also has no display name), the music disc and Bottle of Perepelka. Crystalized Silver needs another mod's
  silver ore.

## Later work: IC2's own recipes

- The user chose a real export, limited to what the mod's items need. `WikiExporter.java` gained `dumpNeeded()` (not
  committed). The export ran on Java 8 with the fixed script, which now picks Java 8 itself; `run/` was backed up to
  `~/ic2a-run-backup/` first. The earlier note that the changed script was only dry-run tested is out of date.
- Confirmed in the export: IC2's own crafting recipes for uranium fuel (6 refined uranium + 3 tiny U-235) and MOX fuel
  (6 refined uranium + 3 plutonium) are still registered. No exported recipe makes refined uranium.

## Later work: RTG pellet list

- The RTG page lists every pellet with its output. `TileEntityCustomRTGen.gainEnergy` runs every tick and does not
  check the buffer, so pellets burn even when it is full (reported to the user, not changed).

## Later work: Steam Turbine 3D build guide

- User decisions: three.js; layer buttons, block names on hover or click, and a block list. Turbine only.

## Facts found along the way

- The mod removes IC2's MOX canner recipe, so IC2's own MOX rod cannot be made in this pack.
- The mod removes the IC2 crafting recipes of the reactor and chamber. Both are made in the Advanced Assembler.
- The mod has 3 uranium fuel recipes and 2 MOX fuel recipes. The planner lets the player pick one.
- IC2 cables share one registry name and meta, so the exporter keys them by NBT type and insulation too.
- Uranium rods last 20,000 s, MOX rods 10,000 s.
- Schemes came from screenshots on
  [ru.minecraft.wiki](https://ru.minecraft.wiki/w/IndustrialCraft_2/%D0%AF%D0%B4%D0%B5%D1%80%D0%BD%D1%8B%D0%B9_%D1%80%D0%B5%D0%B0%D0%BA%D1%82%D0%BE%D1%80)
  (CC BY-NC-SA 3.0).
  - Its "four reflectors" designs use neutron reflectors, which wear out at 7,500 s, so ours uses thick ones.
  - Its 60 EU/t design explodes in the simulator and was dropped.
  - Its breeder designs need depleted isotope rods, which the planner does not have.
- The wiki has no MOX layout. All 3 MOX schemes were made for this site. They are not community designs.

## Mod changes made during this work (not committed)

Mod repo, branch `wiki-design`:

- `ItemInit.java`: fixed Gold-250 MOX and Gold-250 Plutonium, whose two output numbers were swapped. Now MOX is
  `3.125 × hull + 1.25` and Plutonium `5 × hull + 1.25`. The user chose this fix.
- `ItemReactorMox.java`: corrected a wrong comment only.
- `WikiExporter.java` (untracked file): exports the reactor recipe tree, separates cable types, and writes icons to
  `public/assets/` when the target folder has `public/`.

`git status` there also shows `ClientProxy.java` and both `.lang` files as changed. Those changes were already there
before the planner work began.

## Open items

- **Recipe bug, reported to the user, not fixed.** `Ic2RecipeRemoval.removeCraftingRecipe` removes only the first
  matching recipe. IC2 recipes for uranium fuel (6 refined uranium + 3 tiny U-235) and MOX fuel (6 refined uranium
  + 3 plutonium) were still registered at export time, so players can likely skip the Pu-239 nugget recipes.
  The planner's cost list hides them. Ask before changing it.
- The simulator and the Gold-250 fix have not been checked in game. A quick check: fill the bare reactor's six rows with Advanced Heat Vent, MOX rod, Advanced Heat Vent, heat
  the hull to about 50%, expect about 180 EU/t.
- The planner does not simulate how to preheat a MOX reactor.
- This folder is not a git repository yet.
- The old static site (`wiki/` in the mod repo) was deleted on 2026-11-25 at the user's request. It was never
  committed. This folder is the only copy of the site.

## How it was verified

- Simulator: lone-rod EU and heat match the IC2 tables, three wiki schemes reproduced their stated EU/t.
- Tailwind rewrite: screenshots compared against the old site at 1280 px and 390 px, plus scripted clicks through
  the planner on both the dev and preview servers. Those scripts were temporary and are not in this repo.
- `npm run export` was run once from here and produced the same data as before.

## Later work: Steam Turbine page extras

- Build animation on the 3D model, with pause and continue.
- "Fuel and power" section; rates are read from the turbine, boiler and energy channel Java.
- Raw material totals and crafting steps under the block list. One recipe per item; ingots count as raw; the Forge
  Hammer is left out. Advanced Alloy goes through the Compressor, although the mod's Alloy Melter needs fewer plates.

## Later work: guides for the other multiblocks

- Boiler, Deuterium Tower, Plasma Heater, Plasma Forge and Fusion Reactor got the same page sections as the turbine.
  The Sphere Core was left out on purpose: the user says it is not used yet.
- Where either of two blocks fits, the guide shows one working setup (user's choice).
- The material totals have a Compressor / Alloy Melter switch for Advanced Alloy (user wanted both).
- The Deuterium Hatch page said heavy water in, deuterium out. The Java turns water into heavy water; text fixed.
- The user says the Fusion Reactor works as it should. The mod was not changed.

## Later work: Digital Miner drills

- "Drills it uses" on the Digital Miner page, read from `DigitalMinerDrills.java`. The Iridium Drill has no item page
  (nothing on the site is made from it), so only its name and texture are taken from the IC2 jar.

## Later work: ready schemas are back

- "Load a schema" in the planner: one list per fuel. The user wants them per isotope because their heat will differ
  later. The six old layouts were recovered from the earlier session; the thorium reflector layout uses iridium
  reflectors, because thorium rods outlast thick ones.
- The "Copy layout from" box was removed afterwards: the user does not need it now that there are schemas.

## Later work: Getting Started and logo

- Getting Started is the home page (`index.html`); the machine list moved to `machines.html`. The user asked for an
  overview of the mod plus a step by step progression. Text and the machines/items per step are in
  `data/getting-started.json`. The order was worked out from the recipes; `test/start.test.js` fails if a step needs a
  machine from a later step. The wording and grouping of steps have not been checked by playing.
- Logo: first the user's 64×64 `~/Desktop/logo.png`, then replaced by `IC2A Logo.png` (1024 px, white background) from
  `~/Downloads/IC2A Logo-png.zip`. The white background was cut out (white inside the art kept, the holes in the "A" and
  "2" cleared), the light rim removed and the empty space trimmed: `public/logo-wide.png` (950×411), and
  `public/logo.png` (256×256) for the tab icon.
- The grey drop shadow under the items in the logo is removed too (the user did not want it).
- The header shows only the logo, linking to Getting Started; the user did not want the name beside it. The name
  "IC2Additions Wiki" stays in tab titles and as the logo's alt text.

## Later work: Russian

- Header dropdown with flags (flag-icons library): English (US flag, the user's choice) and Russian. First visit
  follows the browser language.
- Names come from the game files; mod files were not changed. Found in the mod's `ru_ru.lang`: some MOX lines hold only
  U+FFFD characters (the letters are lost), 4 keys of `en_us.lang` are missing, and a few names have typos
  ("Дейтеррия", "Стеклянная Санель", "Квантавого", "Фотонный Кристал"). Reported to the user.
- All other Russian text was written by Claude and has not been reviewed by a native speaker.
- The user then asked for a flags-only dropdown (no text, no background, level with the menu links) and for the
  Minecraft font on all text in both languages. Pixelify Sans and IBM Plex were removed; the font is built from the
  26.3 client jar, because 1.12.2 has no Minecraft-style Russian letters.
- Then: a dropdown arrow and pixel-art flags. flag-icons has none, so two were drawn and the library removed.
