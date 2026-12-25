# Ninja Master

[Play Ninja Master](https://elcapstudios.github.io/ninja-master/). Run, jump, dig and blast through eight worlds with a keyboard or a touch screen. Break the cages to free new ninjas. Reach the red flag to finish a level. In the last level of each world, defeat the boss instead. The [first version](https://elcapstudios.github.io/ninja-master/v1/) is also available.

## How to play

1. Press **Space** or tap the title screen to open **WORLD MAP**.
2. On your first visit, **GREEN WOODS** is selected. Tap **EXPLORE** or press **Enter**. On the next screen, tap **PLAY** or press **Enter** to start **Green Start**. To select a different open world or level, use the map dots or the Left and Right arrows.
3. Use these controls from [`game.js`](game.js) and [`index.html`](index.html):

| Action | Keyboard | Touch screen |
| --- | --- | --- |
| Move | Left and Right arrows, or A and D | Left and right buttons |
| Jump | Space. Hold for a higher jump. | JUMP |
| Climb a ladder | Up or Down arrow | JUMP or down button |
| Throw a star | X or Enter | STAR |
| Sword | X or Enter when a foe is next to you | STAR when a foe is next to you |
| Dig | Hold C. Use Up or Down to aim. | Hold DIG. Use JUMP or the down button to aim. |
| Power move | V | POW |
| Climb a wall | Hold toward the wall and hold jump | Hold toward the wall and hold JUMP |
| Pause or resume | P or Escape | PAUSE or RESUME |

Two people can play on one keyboard, or on one big touch screen. Press **2** on the title screen, or tap **2 NINJAS**. On a tablet held sideways, ninja 1 gets red buttons on the left and ninja 2 gets blue buttons on the right, and both can be pressed at the same time. On a phone or an upright tablet the screen is too small, so **2 NINJAS** shows only after you press a key on a keyboard. Ninja 1 uses A and D, Space, X, C and V. Ninja 2 uses the arrow keys, K to shoot, L to dig and O for the power move. The two ninjas share the hearts.

The game tells a short story. The Iron Clan put the ninjas of the Moon Dojo in cages, and Tomo, the last ninja, goes to free them. A scene plays before the first level, before each world and at the end. Press Space or tap for the next page. Press Escape to skip. Press **3** on the title screen, or tap **STORY**, to see the start again.

The sound button has three settings: **SOUND ON**, **NO MUSIC** (effects only) and **SOUND OFF**. The browser remembers your choice.

Open the live game once with the internet on. After that, it also opens with no internet. To put it on a tablet, use **Add to Home Screen** in the browser menu. On an iPad, the icon keeps its own save. It does not see the progress from Safari. Use a [world code](docs/GAME-REFERENCE.md#find-a-world) to open the worlds again. Coins, gems and medals do not move.

Select **MAKE LEVEL** on the title or map screen to make your own level. Use **Save draft** before you close it. Your progress and drafts stay in this browser. See the [game reference](docs/GAME-REFERENCE.md) for world codes, items and level tiles.

## Run locally

Download and extract the repository, or clone it with Git. Open [`index.html`](index.html) from the extracted folder in a browser. Keep the files together. You do not need an account, a build step or a network connection to play this copy.

For a local web address, run this command from the folder that contains `index.html`. It needs Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open <http://localhost:8000/>. Use the same address and port each time to keep your local saves. The local site does not use your live game save. Press Ctrl+C in the terminal to stop the server.

## Publish and check the live game

GitHub Pages publishes the **root of `main`**, not `docs/`. The empty [`.nojekyll`](.nojekyll) file tells Pages to skip Jekyll. A merge to `main` starts **pages build and deployment** in [Actions](https://github.com/ElCapStudios/ninja-master/actions). A direct push to `main` can also publish the game. Use a pull request for review. Opening it does not change the live site.

After that run succeeds, open the [live game](https://elcapstudios.github.io/ninja-master/). Start **Green Start**. Move, jump, then pause. Look for **PAUSED**. Resume play. A successful deployment alone does not test the controls. If a step fails, use the [runbook](docs/RUNBOOK.md).

## Editor and game checks

Run these commands from the repository root with Node.js. They need no package install and do not write game files. Leave `GAME_SOURCE_REF` unset: the game check should start with `Game source: worktree`.

```sh
node tools/checkgame.cjs
node tools/checklevels.cjs
node tools/checkeditor.cjs
```

The [game check](tools/checkgame.cjs) tests controls, saves and game rules. The [level check](tools/checklevels.cjs) tests routes in the 48 campaign maps. The [editor check](tools/checkeditor.cjs) tests draft data, save errors and movement rules. Look for `game checks pass`, `48/48 levels pass` and `editor checks pass`.

Do not use [`tools/genlevels.cjs`](tools/genlevels.cjs) as a check: it **rewrites `levels.js`**.

For changes to the controls or screens, use the matching browser check if Playwright, Chromium and WebKit are installed:

| What changed | Command |
| --- | --- |
| Ninja look picker | `node tools/checkcustomizer-browser.cjs` |
| Level editor | `node tools/checkeditor-browser.cjs` |
| Editor, look picker and pause together | `node tools/checkintegration-browser.cjs` |
| Offline play, or the list of game files | `node tools/checkoffline-browser.cjs` |
| Two ninjas on a touch screen | `node tools/checktwotouch-browser.cjs` |

These checks use local files, not the live site. The offline check serves them from a temporary local address. If needed, set `PLAYWRIGHT_MODULE` to an installed Playwright module. The editor check writes results to a temporary folder unless `EDITOR_ARTIFACTS` names one. The other checks save images only if `BROWSER_CHECK_OUTPUT` names a folder. Use a folder outside the repository.

For the file map and the reasons behind the design, see [Architecture](docs/ARCHITECTURE.md).
