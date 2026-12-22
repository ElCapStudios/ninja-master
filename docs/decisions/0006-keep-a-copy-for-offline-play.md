# 0006: Keep a copy for offline play

Players use tablets that can lose the internet. The browser must open the game without it, and must still load a new version when the internet is there.

[`sw.js`](../../sw.js) is a service worker, a script that the browser runs between the page and the network. It keeps one full copy of the game. It asks the site first. It uses the copy when the site does not answer in four seconds, or answers with a server error. It then uses the copy for ten seconds, so that a page and its scripts come from the same version.

[`manifest.webmanifest`](../../manifest.webmanifest) and `icons/` give the game a name and a picture on the home screen.

The cost is a second list of files. Add each new game file to `FILES` in `sw.js`. The [game check](../../tools/checkgame.cjs) fails if a file that a page loads is missing from that list. A service worker also stays in the browser after its file is removed from the site. See [Roll back a bad change](../RUNBOOK.md#roll-back-a-bad-change).

On an iPad, the home screen icon and Safari each have their own browser storage. A player who moves to the icon starts with an empty save. This was seen on a simulated iPad with iOS 27.

A copy opened from a folder does not use the service worker. This keeps [0002](0002-publish-static-files.md) true.
