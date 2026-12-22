# Check and repair the game

## Check the live site

1. Open [Actions](https://github.com/ElCapStudios/ninja-master/actions). Find **pages build and deployment** for the `main` commit you expect. Check that the deployment job succeeded.
2. Open <https://elcapstudios.github.io/ninja-master/> in a fresh test browser profile. Leave any tab with a player draft open. Look for **NINJA MASTER** on the game screen, not just the tab title.
3. Press **Space**. At **GREEN WOODS**, press **Enter**. At **Green Start**, press **Enter** again. Move right and jump. Press **P**. Check that the game stops and shows **PAUSED**. Press **P** again to resume.

These steps use the screens in [`game.js`](../game.js) and the first map in [`levels.js`](../levels.js). To check just the page response from a terminal, use:

```sh
curl -fsS -o /dev/null -w '%{http_code}\n' https://elcapstudios.github.io/ninja-master/
```

Expect `200`. This response does not show that JavaScript works. Use the play check above for that.

### Check the publishing source

In **Settings > Pages**, expect **Deploy from a branch**, `main`, and `/(root)`. If you have the GitHub CLI (`gh`) and access to those settings, these commands only read them:

```sh
gh api repos/ElCapStudios/ninja-master --jq '.visibility'
gh api repos/ElCapStudios/ninja-master/pages --jq '{html_url,build_type,source}'
gh api repos/ElCapStudios/ninja-master/pages/builds/latest --jq '{status,commit}'
gh api repos/ElCapStudios/ninja-master/commits/main --jq '.sha'
```

Expect `public`, the live URL above, `legacy` (branch publishing), and source path `/`. The last command prints the current `main` commit ID. Compare it with the build's `commit` and the commit in Actions. For a successful build, expect `built`. See the [Pages run for `64426a1`](https://github.com/ElCapStudios/ninja-master/actions/runs/41103741280) as an example.

## Find and fix a fault

| What you see | What to do |
| --- | --- |
| The address does not open | Check the spelling and the `/ninja-master/` path. If the browser cannot find the host, try another network before changing the game. For a `404` (page not found), check the publishing source and the root [`index.html`](../index.html). |
| The old page still appears | Check the commit ID in the Pages run. If the run failed, open the failed job and read its first error. If it succeeded for the right commit, check the page in a new private window. Do not reload a draft tab or clear site data. |
| The game does not open offline | Open the live game once with the internet on and wait a few seconds. In the browser developer tools, look for `sw.js` under **Application > Service workers**, and for the files under **Cache storage > ninja-master-files**. One missing file stops the whole copy. Run `node tools/checkoffline-browser.cjs`. |
| The page opens but the game is blank | Open **Network** and **Console** in the browser developer tools. Reload. For a missing file, match its name, case and path to `index.html`. Use `game.js`, not `/game.js`: the latter skips the project folder. If the files load, use the first script error and the [script order](ARCHITECTURE.md#find-the-code) to locate the fault. |
| A level or control fails | Try the same step in a [local copy](../README.md#run-locally). Run the [editor and game checks](../README.md#editor-and-game-checks). For a bad campaign map, fix the generator, not its output. See [the map decision](decisions/0004-generate-campaign-maps.md). |
| A draft or save is missing | Use the original browser profile and site address. Check the slot name. Do not load a slot over an unsaved draft. To read a saved draft, select its slot and use **Load slot**. There is no server copy. See [save keys](decisions/0003-keep-saves-in-the-browser.md). |
| **Save draft** fails | Keep the tab open. Check that the browser has space and permits site storage. Before you save again, check the selected slot. Saving replaces its contents. |

Make a repair on a branch. Repeat the failing step locally. Open a pull request with the error and the check result. After the owner merges the repair, repeat the [live check](#check-the-live-site).

### Test helpers

| To check | Use |
| --- | --- |
| A game revision | `GAME_SOURCE_REF=HEAD node tools/checkgame.cjs` uses the last commit. Replace `HEAD` with an earlier local commit to compare versions. A missing feature can fail a newer check. |
| Jump input only | `node tools/checkeditor-browser.cjs --jump-only` uses the [editor browser check](../tools/checkeditor-browser.cjs). |
| The running game | Read `NINJA.game.mode` or `NINJA.level.name` in the browser console. Do not use `goTo` or `unlockAll` on a player's save. `NINJA.wipeSave()` erases campaign progress. See [`game.js`](../game.js). |

## Roll back a bad change

1. Compare the last working deployment with the first bad one. If you do not know which commit worked, test earlier commits in separate local folders. Identify the change that caused the fault.
2. Open the merged pull request on GitHub. Select **Revert** and open the new pull request against `main`. This adds a commit instead of erasing history.
3. If **Revert** is not available, start a branch from current `main`. For a single-parent commit, use `git revert <bad-commit>`. For a merge commit, use `git revert -m 1 <bad-merge>` only if its first parent is the previous `main`. Replace the placeholder with the commit ID. Review any conflicts before opening the pull request.
4. If save code changes, test with a disposable profile, never a player's save. Make a test save in the current game with coins, gems, medals and a shop item. Run the revert at the same local address. Finish a level, reload and check that those rewards remain. If any disappear, keep the compatible save code in the repair. An [older writer](https://github.com/ElCapStudios/ninja-master/blob/c7824a2e086c26e4549290ab38bb1e606b477c79/game.js#L422-L444) used the same key but omitted fields.
5. Run the local checks and repeat the step that failed. After the owner reviews and merges the revert, check the new Pages run and repeat the [live check](#check-the-live-site).

If the change to undo added or changed [`sw.js`](../sw.js), remember that browsers keep the installed service worker after its file is gone. Online players still get the files from `main`. Offline players keep the last full copy. To remove it, publish a `sw.js` that deletes the `ninja-master-files` cache and calls `self.registration.unregister()`.

Do not force-push or overwrite `main`. The old game in [`v1/`](../v1/) is not a backup of the current release. See [GitHub's revert guide](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/reverting-a-pull-request).

## Keep the repository public

Anyone must be able to play the game and read its source without a sign-in. Making the repository private would hide the source and build history from visitors. On GitHub Free, it would also [unpublish the Pages site](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility#making-a-repository-private). Do not change visibility to fix a deployment. Keep personal information and secrets out of files, issues and pull requests.
