# 0002: Publish static files from main

The same game must open from a local folder and from the public site. [`index.html`](../../index.html) loads JavaScript and CSS with relative paths. There is no application build or game server to run.

Use the repository root on `main` as the Pages source. Keep [`.nojekyll`](../../.nojekyll) there to skip Jekyll. This publishes the files that a maintainer can test locally. A bad change on `main` can reach every player, so test it on a branch first.

The [first game commit](https://github.com/ElCapStudios/ninja-master/commit/ba8526e30da90b57519bb977a479b648cabcbba0) contains the page and the Pages marker. Use the [read-only settings check](../RUNBOOK.md#check-the-publishing-source) to confirm the live source.
