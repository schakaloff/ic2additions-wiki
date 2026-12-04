# IC2 Additions Wiki

Local website for **IC2 Additions**, a Minecraft 1.12.2 addon for IndustrialCraft 2. Pages: machines, items,
recipes, and a nuclear **Reactor Planner**. Stack: Vite (multi-page), plain JavaScript, HTML, Tailwind CSS 4.
No framework.

## Read first

| File | When |
|---|---|
| `README.md` | commands and folder layout |
| `docs/HISTORY.md` | what was built, what the user decided and why, what is still open |
| `docs/REACTOR.md` | before touching anything in `src/reactor/` |
| `docs/ADDING-CONTENT.md` | when the mod gets new items, machines or reactor parts |

## Two folders

- This folder: the website. Active copy. All site work goes here.
- `~/IdeaProjects/IC2Additions`: the mod (Java). Source of truth for game behaviour.

## Working with the user

- For a new feature or an open design choice, ask questions before building.
- When game behaviour is in doubt, read the code (mod Java, or decompile the IC2 jar). Online wikis mix old and new
  IC2 versions. If mod code looks wrong, report it and ask before changing it.
- Do not commit unless asked.
- Say plainly what was tested and what was not.

## Rules

- `src/generated/bundle.json`, `data/export.json` and `public/assets/` are generated. Do not hand-edit them.
- Never name a class of your own after a Tailwind utility (`block`, `grid`, `table`, `hidden`...). The utility
  layer beats component classes. A class called `block` once made the MOX heat bar show on the Uranium tab.
- Styles: theme tokens and `@apply` component classes in `src/styles/`. `reactor.css` needs its
  `@reference "./main.css"` line.
- `src/reactor/sim.js` has no DOM code, so Node tests can import it. Keep it that way.
- `sim.js` copies the game's odd behaviour on purpose. Do not "clean up" its logic.

## Verify a change

1. `npm test`
2. `npm run build`
3. For visible changes, open the pages in a browser at desktop and phone width (about 390 px): no console errors,
   no sideways scroll. There are no automated browser tests in this repo.

`npm run export` starts Minecraft from the mod repo. Use it only when game data must be refreshed. Never add a Gradle
clean task to it: `cleanRunClient` deletes the mod's whole `run/` folder.
