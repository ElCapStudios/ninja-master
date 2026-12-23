# How Ninja Master works

GitHub Pages sends files to the browser. The browser runs the game and draws it on a canvas, the drawing area in [`index.html`](../index.html). There is no game server, account service or AI service.

```mermaid
flowchart TD
    gen["tools/genlevels.cjs (local)"] -->|writes| maps["Local levels.js"]
    maps -->|review and merge with the game files| main["main: root with .nojekyll"]
    main -->|publish| pages["GitHub Pages"]
    pages --> page["index.html in the browser"]
    pages --> old["v1/index.html and its own files"]
    page --> css["style.css and level-editor.css"]
    page --> inputs["levels.js, terrain.js, hazards.js"]
    inputs -->|maps and rules| game["game.js"]
    page --> game
    page --> editor["level-editor.js"]
    page --> look["customizer.js"]
    page --> music["music.js"]
    music -->|tunes| game
    page --> worker["sw.js"]
    worker -->|keeps a copy of the files| copy["Browser cache"]
    editor -->|uses| data["level-data.js"]
    data -->|checks routes with| rules["level-rules.js"]
    game -->|campaign and sound choice| save["Browser storage"]
    data -->|drafts| save
    look -->|look| save
```

## Find the code

| If you need to change | Start here |
| --- | --- |
| A button or the screen layout | [`index.html`](../index.html) defines the controls. [`style.css`](../style.css) and [`level-editor.css`](../level-editor.css) set their size and position. |
| Movement, menus, sound effects or drawing | In [`game.js`](../game.js), `loadLevel` reads a map. `frame` calls `update` in fixed time steps, then calls `render` to draw the result. |
| Cages, ninjas, power moves or two players | In [`game.js`](../game.js), `openCage` swaps the ninja, `doPow` runs the power move and `asP2` runs the same player code for the second ninja. |
| Digging, barrels or falling blocks | [`terrain.js`](../terrain.js) decides which tiles can break. [`hazards.js`](../hazards.js) uses those rules for blasts and falling blocks. The game and map checks use the same files. |
| A campaign level | Edit [`tools/genlevels.cjs`](../tools/genlevels.cjs), not [`levels.js`](../levels.js). The browser reads the generated maps. It does not run the generator. |
| A level in the editor | [`level-editor.js`](../level-editor.js) handles paint and test controls. [`level-data.js`](../level-data.js) checks and saves the draft. It uses [`level-rules.js`](../level-rules.js) to look for routes. `game.js` plays a copy of the draft without changing campaign progress. |
| The ninja look | [`customizer.js`](../customizer.js) handles the preview and saves the chosen look. |
| The music | [`music.js`](../music.js) holds the tunes as rows of note numbers and plays them. `songNow` in `game.js` picks the tune. |
| Offline play or the home screen icon | [`sw.js`](../sw.js) keeps the copy. [`manifest.webmanifest`](../manifest.webmanifest) names the icons. |
| The first version | [`v1/index.html`](../v1/index.html) loads its own scripts and style sheet. |

Keep the script order in `index.html`: `levels.js`, `terrain.js`, `hazards.js`, `level-rules.js`, `level-data.js`, `customizer.js`, `music.js`, `game.js`, then `level-editor.js`. For example, `game.js` starts the look picker through `NinjaLooks`. The editor needs the `NINJA` interface from `game.js`.

## Design decisions

- [0001: Record architecture decisions](decisions/0001-record-architecture-decisions.md)
- [0002: Publish static files from main](decisions/0002-publish-static-files.md)
- [0003: Keep saves in the browser](decisions/0003-keep-saves-in-the-browser.md)
- [0004: Generate campaign maps before play](decisions/0004-generate-campaign-maps.md)
- [0005: Keep the first game at v1/](decisions/0005-keep-the-first-game.md)
- [0006: Keep a copy for offline play](decisions/0006-keep-a-copy-for-offline-play.md)
- [0007: Let run levels break above the floor](decisions/0007-break-runs-above-the-floor.md)
- [0008: Give run levels hills, caves and forts](decisions/0008-give-run-levels-hills.md)
