# Reactor Planner

## Files

| File | Role |
|---|---|
| `src/reactor/sim.js` | simulator and layout analysis, no DOM |
| `src/reactor/sim.worker.js` | runs `simulate()` and `timeline()` off the main thread, so the page does not freeze |
| `src/reactor/planner.js` | page: tabs, builder, results, heat bar, data panels, replay, cost |
| `src/reactor/charts.js` | SVG line charts with crosshair, tooltip and marker |
| `src/styles/reactor.css` | planner styles |
| `data/reactor-base.txt` | items the cost breakdown treats as raw materials |
| `test/sim.test.js` | simulator tests |

## Where the rules come from

IC2 `2.8.221-ex112`: the jar is in the mod repo. The simulator was ported from decompiled
`TileEntityNuclearReactorElectric` and `ic2.core.item.reactor.*`. Part stats come from `ic2.core.init.BlocksItems`.
The mod's fuels come from `ItemReactor*.java` (thorium to californium and MOX) and, for Gold-250 rods, the two classes in
`gold250fuel/` with the numbers in `ItemInit.java`. They are one table, `FUELS`, in `sim.js`. To decompile again, use the `fernflower` jar in the Gradle cache or
IntelliJ's Java decompiler, and write output to a temporary folder.

## Model

- Grid: 6 rows, 3 columns plus 1 per chamber, up to 9.
- One `step()` is one second. Parts run left to right, top to bottom, in two passes: heat first, then output.
- EU/t = output × 5. EU mode only, redstone always on, default IC2 generator config.
- A rod cell has `1 + floor(cells / 2) + neighbours` pulses. A neighbour is a rod or a reflector.
- Heat per cell per second is `2 × pulses × (pulses + 1)`, shared among neighbours that can hold heat. With no such
  neighbour it goes into the hull.
- A pulse is worth `base + slope × (hull heat / max heat)`. Thorium (0.65) and uranium (1) have no slope. MOX is
  `2.5h + 1`, plutonium `4h + 1`, neptunium `5h + 1.25`, americium `4.8h + 1.2`, curium `7.2h + 1.8`, berkelium
  `12.24h + 3.06`, californium `32h + 16`. Gold-250 rods give 25% more per pulse and last 25% longer. In EU mode every
  fuel makes the same heat.
- Plating raises max heat (base 10,000). Reaching it explodes the reactor.

### Odd behaviour copied on purpose

- Heat exchangers read a condensator's stored heat as 0.
- The exchanger's hull branch uses its side rate for the low-load steps.
- A part pushed over its limit is destroyed, and the returned remainder can be negative.
- In a cycle's last second, rods run out one by one. `timeline()` reports the previous second's output instead.

## Verdicts from `simulate()`

It runs one fuel cycle, then refuels without a cool-down for up to 10 cycles. Rods and reflectors are replaced;
other parts keep their heat.

`stable` (stored heat stops growing), `buildup`, `later` (fails after cycle 1), `melted`, `full` (condensator),
`explosion`.

## MOX notes

- To keep a preheated hull hot, use parts that never draw hull heat: heat vent, advanced vent, component vent,
  component heat exchanger. Reactor and overclocked vents, and hull-touching exchangers, drain it.
- At a fixed hull heat, `EU/t = cold EU/t × moxFactor(fill)`. The heat bar relies on this to update while dragged.
- Effects on the surroundings start at 4,000 stored heat: 40% fire, 50% water evaporates, 70% radiation,
  85% blocks melt, 100% explosion.

## Part codes

Codes that `sim.js` and saved designs use for parts. A fuel rod is its fuel's letter and its cell count (1, 2 or 4):
T thorium, U uranium, M MOX, N neptunium, P plutonium, A americium, R curium, B berkelium, F californium. Gold-250 rods
add a leading G, such as `GP4`.

## Ready schemas

`data/reactor-schemes.json` holds one list per fuel; the planner's "Load a schema" box shows them grouped by fuel.
Today every fuel makes the same heat, so the lists share their layouts. They are separate on purpose: when a fuel's
heat changes, edit only that fuel's list. `test/schemes.test.js` fails and names each schema that no longer survives
a fuel cycle. EU figures are never stored; the planner simulates what is loaded. Run `npm run data` after editing.

| Code | Part | Code | Part |
|---|---|---|---|
| U1 U2 U4 | uranium single, dual, quad | M1 M2 M4 | MOX single, dual, quad |
| HV | heat vent | RV | reactor heat vent |
| AV | advanced heat vent | OV | overclocked heat vent |
| CV | component heat vent | HX | heat exchanger |
| RX | reactor heat exchanger | CX | component heat exchanger |
| AX | advanced heat exchanger | C1 C3 C6 | 10k, 30k, 60k coolant cell |
| PL | reactor plating | PH | heat-capacity plating |
| PC | containment plating | NR | neutron reflector |
| TR | thick reflector | IR | iridium reflector |
| RC | RSH condensator | LC | LZH condensator |

## Workers

`planner.js` runs `sim.worker.js`. The worker is terminated and replaced when the layout changes
during a run, so old answers never arrive.
While a run is going, `update()` draws everything that needs no simulation and marks results and data `.stale` (dimmed
and `inert`).

## Planner tabs

Two group tabs, no-heat (Thorium, Uranium) and heat (MOX to Californium), each with a button per fuel. On wide screens the parts list is to the right of the grid;
then come the heat bar, the controls and the results. Each fuel has its own layout; the palette shows that fuel's normal and Gold-250 rods. Fuels with a slope
get the heat bar. `reactor.html#<fuel id>` opens a tab.

## Rod recipes in the cost view

`build-data.py` adds, to the recipe tree in the export, whatever the fuel and breeder rods still lack: the mod's
crafting and machine recipes from the export, and its canner and macerator recipes read from `Recipes.java`. Nuggets
listed in `data/reactor-base.txt` end the walk. Where a fuel has several recipes, the first is used.

## Page state

Saved in `localStorage` under `ic2a-reactor-planner`: one design per fuel tab, chosen fuel recipes and options.
`readDesign()` and the load block also accept the older single-design format.

## Charts

Dark surface `#0b2444`. Heat-based fuels are `#c98500`, steady ones `#3987e5`; this pair passed a colour-blindness palette check.
One y axis per chart.
