# Check and repair the game

## Check the live site

1. Open [Actions](https://github.com/ElCapStudios/ninja-master/actions). Find **pages build and deployment** for the `main` commit you expect. Check that the deployment job succeeded.
2. Open <https://elcapstudios.github.io/ninja-master/> in a browser. Look for **NINJA MASTER** on the game screen, not just the page title in the tab.
3. Press **Space**. Select **GREEN WOODS** and press **Enter**. Select **Green Start** and press **Enter** again. Move right and jump. Press **P**. Check that the game stops and shows **PAUSED**. Press **P** again and check that play resumes.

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
| The old page still appears | Check the commit ID in the Pages run. If the run failed, open the failed job and read its first error. If it succeeded for the right commit, save any open draft. Reload with the browser cache disabled. Do not clear site data. |
| The page opens but the game is blank | Open **Network** and **Console** in the browser developer tools. Reload. For a missing file, match its name, case and path to `index.html`. Use `game.js`, not `/game.js`: the latter skips the project folder. If the files load, use the first script error and the [script order](ARCHITECTURE.md#find-the-code) to locate the fault. |
| A level or control fails | Try the same step in a [local copy](../README.md#run-locally). Run the [editor and game checks](../README.md#editor-and-game-checks). For a bad campaign map, fix the generator, not its output. See [the map decision](decisions/0004-generate-campaign-maps.md). |
| A draft or save is missing | Use the same browser profile and site address. To read a previously saved draft, select its slot and use **Load slot**. If the current draft did not save, keep its tab open. Do not load another draft over it. Check that the browser permits site storage, then try **Save draft** again. There is no server copy to restore. See [save keys](decisions/0003-keep-saves-in-the-browser.md). |

Make a repair on a branch. Repeat the failing step locally. Open a pull request with the error and the result of the check. Leave the merge to the owner.

## Roll back a bad change

1. Find the last deployment that passed the live play check. Compare its commit with the first bad deployment. Identify the change that caused the fault.
2. Open the merged pull request on GitHub. Select **Revert** and open the new pull request against `main`. This adds a commit instead of erasing history.
3. If **Revert** is not available, start a branch from current `main`. For a single-parent commit, use `git revert <bad-commit>`. For a merge commit, use `git revert -m 1 <bad-merge>` only if its first parent is the previous `main`. Replace the placeholder with the commit ID. Review any conflicts before opening the pull request.
4. Run the local checks. Repeat the step that failed. After the owner reviews and merges the revert, check the new Pages run and repeat the [live check](#check-the-live-site). A rollback changes site files, not player saves.

Do not force-push or overwrite `main`. The old game in [`v1/`](../v1/) is not a backup of the current release. See [GitHub's revert guide](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/reverting-a-pull-request).

## Keep the repository public

Public access is a project requirement. Anyone must be able to play the published game and read its source without a sign-in. Do not change visibility to fix a page or a deployment. Keep personal information and secrets out of files, issues and pull requests.
