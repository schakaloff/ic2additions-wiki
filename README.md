# IC2Additions Wiki

Local website for the IC2 Additions mod: machines, items, recipes and a nuclear Reactor Planner.
Built with Vite, plain JavaScript and Tailwind CSS 4.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173, reloads as you edit
```

| Command | What it does |
|---|---|
| `npm run build` | writes the finished site to `dist/` |
| `npm run preview` | serves `dist/` locally |
| `npm test` | runs the tests in `test/` |
| `npm run data` | rebuilds `src/generated/bundle.json` from `data/` (needs Python 3 and Pillow) |
| `npm run export` | re-reads recipes and icons from the game, then runs `data` |

To open the site from another device on your network, use `npm run dev -- --host`.

`export` needs Java 8; the script uses `/usr/lib/jvm/java-8-openjdk` unless `JAVA_HOME` is set. Never add a Gradle clean task to it:
`cleanRunClient` deletes the mod's whole `run/` folder (test worlds, configs, options).

`data` and `export` read the mod's repo, by default `~/IdeaProjects/IC2Additions`; set `IC2A_MOD` if it lives elsewhere.
Running the site itself does not need the mod.

## Layout

| Path | Contents |
|---|---|
| `*.html` | the pages: `index` (Getting Started, the home page), `machines`, `machine.html#<id>`, `items`, `item.html#<item id>`, `reactor` |
| `src/lib/wiki.js` | shared helpers: item slots, recipe rows, tooltip |
| `src/pages/` | one script per wiki page |
| `src/reactor/` | `sim.js` (simulator, no DOM), `sim.worker.js` (runs it in the background), `charts.js`, `planner.js` (the page) |
| `src/styles/` | Tailwind theme and component classes (`main.css`), planner styles (`reactor.css`) |
| `data/` | game export plus hand-written content: `machines.json`, ordering lists |
| `data/ru/` | Russian: `text.json` (English sentence to Russian), `names.json` (item names the game files lack) |
| `src/lib/i18n.js` | the two languages; `lang-menu.js` is the header dropdown (pixel flags in `src/flags/`) |
| `public/assets/` | item and fluid icons |
| `public/logo.png`, `public/logo-wide.png` | the logo: square for the tab icon, trimmed for the header and home page |

Class names must not be Tailwind utility names (`block`, `grid`, `table`, ...): the utility would override them.

## Reactor Planner

- `src/reactor/sim.js` is a hand port of IndustrialCraft 2 2.8.221's reactor code plus this mod's fuel rods. EU mode only.
  Rod numbers are not exported: if you change them in Java, change them here too.
- Cost lists come from the game export. `data/reactor-base.txt` lists what counts as a raw material.

## Languages

The site is in English and Russian. First visit follows the browser; the dropdown in the header changes it and is
remembered. Item and fluid names come from the game's own Russian files (mod, IC2, Minecraft) when `npm run data`
runs; Minecraft's file is read from the Gradle or PrismLauncher asset store.

New English text in code goes through `tr('...')` (`trn` for counted words, `trx` for sentences with links; always a
literal string, so it can be found). Then run `python3 scripts/i18n-strings.py`, add the Russian for what it lists to
`data/ru/text.json`, and `npm test`.

## Font

All text uses the game's own bitmap font, Latin and Russian (`src/fonts/`, committed). It is made from the textures
in an official Minecraft client jar, 1.20 or newer, by `python3 scripts/build-font.py client.jar` (needs Pillow,
fontTools, brotli). The glyphs are Mojang's: check Minecraft's usage rules before publishing the site.
