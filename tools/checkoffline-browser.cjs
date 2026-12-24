'use strict';

/* Serves the game from this computer, then takes the server away. Checks that
   the kept copy plays with no internet and that a new version still wins. */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* Acts like GitHub Pages: a file may be reused for ten minutes. */
function site() {
  const sockets = new Set();
  const s = { mode: 'ok', version: '', port: 0 };
  const server = http.createServer((req, res) => {
    if (s.mode === 'hang') return;
    if (s.mode === 'broken') { res.writeHead(503); res.end('no'); return; }
    let file = req.url.split('?')[0].replace(/^\/ninja-master\//, '');
    if (file === 'v1') { res.writeHead(301, { location: '/ninja-master/v1/' }); res.end(); return; }
    if (file === '' || file.endsWith('/')) file += 'index.html';
    const full = path.join(root, file);
    if (!full.startsWith(root + path.sep) || !fs.existsSync(full)) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(full);
    if (file === 'game.js') body = Buffer.concat([body, Buffer.from('\nwindow.VERSION = "' + s.version + '";')]);
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'text/plain', 'cache-control': 'max-age=600' });
    res.end(body);
  });
  server.on('connection', c => { sockets.add(c); c.on('close', () => sockets.delete(c)); });
  s.start = () => new Promise(resolve => server.listen(s.port, '127.0.0.1', () => { s.port = server.address().port; resolve(); }));
  s.stop = () => new Promise(resolve => { for (const c of sockets) c.destroy(); server.close(resolve); });
  return s;
}

async function run(engine) {
  const server = site();
  server.version = 'one';
  await server.start();
  let browser = null;
  try {
    /* Start the browser here, so the finally below always stops the server.
       A browser that would not start left it running, and the check never ended. */
    browser = await playwright[engine].launch({ headless: true });
    const page = await (await browser.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const home = 'http://localhost:' + server.port + '/ninja-master/';
    const version = () => page.evaluate(() => window.VERSION);
    const kept = () => page.evaluate(async () => {
      const copy = await (await caches.open('ninja-master-files')).match('game.js');
      return copy ? (await copy.text()).match(/VERSION = "(\w+)"/)[1] : 'none';
    });
    const keeps = async name => {
      for (let i = 0; i < 50 && await kept() !== name; i++) await wait(100);
      assert.equal(await kept(), name, 'the kept copy is the new version');
    };

    await page.goto(home);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await keeps('one');
    await page.evaluate(() => NINJA.goTo(1));

    await server.stop();
    await page.reload();
    assert.equal(await version(), 'one');
    assert.equal(await page.evaluate(() => NINJA.progress.max), 1, 'progress is still there');
    for (const key of ['Space', 'Enter', 'Enter']) { await page.keyboard.press(key); await wait(150); }
    assert.equal(await page.evaluate(() => NINJA.game.mode), 'play', 'plays with no internet');
    await page.goto(home + 'v1/');
    assert.equal(await page.title(), 'Ninja Master V1');

    /* After a failure the worker uses the kept copy for ten seconds. */
    server.version = 'two';
    await server.start();
    await wait(10500);
    await page.goto(home);
    assert.equal(await version(), 'two', 'a new version wins when the internet is back');
    await keeps('two');

    server.mode = 'hang';
    const from = Date.now();
    await page.goto(home);
    assert.equal(await version(), 'two');
    assert.ok(Date.now() - from < 8000, 'a dead connection must not block the game');

    server.mode = 'broken';
    await wait(10500);
    await page.goto(home);
    assert.equal(await version(), 'two', 'a site error uses the kept copy');

    server.mode = 'ok';
    await wait(10500);
    await page.goto(home + 'v1');
    assert.equal(page.url(), home + 'v1/', 'the old game link still redirects');
    assert.deepEqual(errors, []);
    console.log('PASS ' + engine + ': plays offline, keeps progress, updates, survives a slow or broken site.');
  } finally { if (browser) await browser.close(); await server.stop(); }
}

async function main() {
  for (const engine of ['chromium', 'webkit']) await run(engine);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
