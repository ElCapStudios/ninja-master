'use strict';

/* Keeps one full copy of the game, so it opens with no internet.
   With internet, the newest files from the site always win. */

const CACHE = 'ninja-master-files';
const FILES = [
  './', 'index.html', 'style.css', 'level-editor.css', 'manifest.webmanifest',
  'levels.js', 'terrain.js', 'hazards.js', 'level-rules.js', 'level-data.js',
  'customizer.js', 'music.js', 'game.js', 'level-editor.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'v1/', 'v1/index.html', 'v1/style.css', 'v1/levels.js', 'v1/game.js'
];
/* A bad connection can hang for minutes. Use the kept copy after this. */
const PATIENCE = 4000;
let useKeptUntil = 0;

/* addAll keeps every file or none, so the copy never mixes two versions. */
async function keepCopy() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(file => new Request(file, { cache: 'no-cache' })));
}

/* The site lets a browser reuse a file for ten minutes without asking. Then a
   new page could run with an old script, so tell the browser to ask each time. */
function askAgain(response) {
  if (response.type === 'opaqueredirect' || !response.body) { return response; }
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-cache');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: headers });
}

async function answer(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request, { ignoreSearch: true });
  if (kept && Date.now() < useKeptUntil) { return kept; }
  const online = fetch(request.url, { cache: 'no-cache', redirect: request.redirect });
  if (!kept) { return online; }
  try {
    const late = new Promise((resolve, reject) => { setTimeout(() => reject(Error('slow')), PATIENCE); });
    const fresh = await Promise.race([online, late]);
    if (fresh.status >= 500) { throw Error('site error'); }
    return fresh;
  } catch (e) {
    /* The page and its scripts must match, so take them all from the copy. */
    online.catch(() => {});
    useKeptUntil = Date.now() + 10000;
    return kept;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(keepCopy().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) { return; }
  const reply = answer(request).then(askAgain);
  event.respondWith(reply);
  if (request.mode === 'navigate') {
    event.waitUntil(reply.then(() => (Date.now() < useKeptUntil ? null : keepCopy())).catch(() => {}));
  }
});
