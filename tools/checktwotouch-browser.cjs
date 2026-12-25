'use strict';

/* Two children on one tablet: ninja 2 has its own touch buttons.
   Real Chromium, real multi-touch (CDP Input.dispatchTouchEvent).
   Set GAME_DIR to test another copy of the game. Set BROWSER_CHECK_OUTPUT to
   a folder outside the repository to save screenshots. */

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = pathToFileURL(path.join(process.env.GAME_DIR || path.resolve(__dirname, '..'), 'index.html')).href;

const TABLETS = [[1024, 768], [1180, 820], [1280, 800]];
const SET1 = ['btn-left', 'btn-down', 'btn-right', 'btn-dig', 'btn-pow', 'btn-throw', 'btn-jump'];
const SET2 = ['p2-left', 'p2-down', 'p2-right', 'p2-dig', 'p2-pow', 'p2-throw', 'p2-jump'];

async function frames(page, n = 3) {
  await page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
}

async function open(browser, width, height, touch) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await frames(page);
  return { context, page, errors, cdp: touch ? await context.newCDPSession(page) : null };
}

/* Taps the 2 NINJAS button on the canvas the way a child would, or reports it is not there. */
async function twoButton(page) {
  return page.evaluate(() => {
    const h = NINJA.menuHits.find(h => h.act === 'twoP');
    if (!h) return null;
    const r = document.getElementById('game').getBoundingClientRect();
    return { x: r.left + (h.x + h.w / 2) * r.width / 384, y: r.top + (h.y + h.h / 2) * r.height / 272 };
  });
}

async function tapTwo(page) {
  const p = await twoButton(page);
  assert.ok(p, 'the 2 NINJAS button is shown');
  await page.touchscreen.tap(p.x, p.y);
  await frames(page, 4);
  assert.equal(await page.evaluate(() => NINJA.game.twoP), true, 'a tap turns on two ninjas');
}

async function startPlay(page) {
  await page.evaluate(() => NINJA.goTo(0));
  await page.waitForFunction(() => NINJA.game.mode === 'play');
  await frames(page, 4);
}

async function center(page, id) {
  return page.evaluate(id => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, id);
}

/* A set of fingers. Each finger has an id, so two can be down together. */
function fingers(cdp) {
  const down = new Map();
  const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const all = () => [...down].map(([id, p]) => ({ x: p.x, y: p.y, id }));
  return {
    async start(id, p) { down.set(id, p); await send('touchStart', all()); },
    async move(id, p) { down.set(id, p); await send('touchMove', all()); },
    async end(id) {
      const p = down.get(id); down.delete(id);
      await send('touchEnd', [{ x: p.x, y: p.y, id }].concat([]));
    },
    async endAll() { down.clear(); await send('touchEnd', []); }
  };
}

const state = page => page.evaluate(() => ({ p1: Object.assign({}, NINJA.input), p2: Object.assign({}, NINJA.input2) }));

async function layout(page, width, height) {
  const boxes = await page.evaluate(ids => ids.map(id => {
    const el = document.getElementById(id), r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return { id, x: r.x, y: r.y, w: r.width, h: r.height, shown: r.width > 0 && cs.visibility !== 'hidden', bg: cs.backgroundColor };
  }), SET1.concat(SET2));
  for (const b of boxes) {
    assert.ok(b.shown, 'visible ' + b.id);
    assert.ok(b.w >= 56 && b.h >= 56, 'big enough for a child (56 px) ' + b.id + ' ' + b.w + 'x' + b.h);
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= width && b.y + b.h <= height, 'on screen ' + b.id);
    for (const o of boxes.filter(o => o !== b)) {
      assert.ok(!(b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y), 'overlap ' + b.id + '/' + o.id);
    }
  }
  const one = boxes.filter(b => SET1.includes(b.id)), two = boxes.filter(b => SET2.includes(b.id));
  assert.ok(Math.max(...one.map(b => b.x + b.w)) < width / 2, 'ninja 1 on the left half');
  assert.ok(Math.min(...two.map(b => b.x)) > width / 2, 'ninja 2 on the right half');
  assert.equal(new Set(one.map(b => b.bg)).size, 1, 'one colour for set 1');
  assert.equal(new Set(two.map(b => b.bg)).size, 1, 'one colour for set 2');
  assert.notEqual(one[0].bg, two[0].bg, 'the two sets differ in colour');
  const top = Math.min(...boxes.map(b => b.y));
  assert.ok(top > height * 0.6, 'buttons stay in the lower part of the screen, top at ' + top);
  const bar = await page.evaluate(() => [...document.querySelectorAll('#topbar button, #topbar a')]
    .filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().bottom));
  assert.ok(Math.max(0, ...bar) < top, 'buttons do not touch the top bar');
}

async function tablet(browser, width, height) {
  const tag = width + 'x' + height;
  const { context, page, errors, cdp } = await open(browser, width, height, true);
  try {
    /* Title screen: the button is back on a touch screen with no key. */
    assert.ok(await twoButton(page), tag + ': 2 NINJAS shown on a tablet');
    await tapTwo(page);
    await startPlay(page);
    assert.equal(await page.evaluate(() => document.body.classList.contains('two-touch')), true, 'two-touch mode');
    assert.ok(await page.evaluate(() => !!NINJA.player2), 'ninja 2 exists');
    await layout(page, width, height);
    if (process.env.BROWSER_CHECK_OUTPUT) {
      await fs.mkdir(process.env.BROWSER_CHECK_OUTPUT, { recursive: true });
      await page.screenshot({ path: path.join(process.env.BROWSER_CHECK_OUTPUT, 'two-ninjas-' + tag + '.png') });
    }

    /* Two children press at the same time. */
    const f = fingers(cdp);
    const right1 = await center(page, 'btn-right'), left2 = await center(page, 'p2-left');
    await f.start(1, right1);
    await f.start(2, left2);
    await frames(page);
    let s = await state(page);
    assert.equal(s.p1.right, true, 'ninja 1 moves right');
    assert.equal(s.p2.left, true, 'ninja 2 moves left, at the same time');
    assert.equal(s.p1.left, false); assert.equal(s.p2.right, false);
    assert.equal(await page.locator('#btn-right').evaluate(e => e.classList.contains('held')), true);
    assert.equal(await page.locator('#p2-left').evaluate(e => e.classList.contains('held')), true);

    /* One finger up, the other stays down. */
    await f.end(1);
    await frames(page);
    s = await state(page);
    assert.equal(s.p1.right, false, 'ninja 1 stops');
    assert.equal(s.p2.left, true, 'ninja 2 keeps going');
    await f.end(2);
    await frames(page);
    s = await state(page);
    assert.equal(s.p2.left, false);

    /* The other order: child 2 lifts first. */
    await f.start(1, right1); await f.start(2, left2);
    await f.end(2); await frames(page);
    s = await state(page);
    assert.equal(s.p2.left, false, 'ninja 2 stops'); assert.equal(s.p1.right, true, 'ninja 1 keeps going');
    await f.end(1); await frames(page);

    /* Jump and star at the same time: each ninja acts. */
    const jump1 = await center(page, 'btn-jump'), throw2 = await center(page, 'p2-throw'), jump2 = await center(page, 'p2-jump');
    await f.start(1, jump1); await f.start(2, jump2);
    await frames(page);
    s = await state(page);
    assert.equal(s.p1.jumpHeld, true); assert.equal(s.p2.jumpHeld, true);
    const air = await page.evaluate(() => NINJA.player.vy < 0 || !NINJA.player.onGround);
    const air2 = await page.evaluate(() => NINJA.player2.vy < 0 || !NINJA.player2.onGround);
    assert.ok(air && air2, 'both ninjas jump');
    await f.end(1); await f.end(2);
    await frames(page, 90);
    const before = await page.evaluate(() => NINJA.shurikens.length);
    await f.start(2, throw2); await frames(page, 2);
    assert.equal((await state(page)).p2.throwHeld, true);
    assert.ok(await page.evaluate(b => NINJA.shurikens.length > b, before), 'ninja 2 throws a star');
    await f.end(2);

    /* Slide off a button: it lets go while the finger is still down. */
    for (const [id, key, who] of [['btn-jump', 'jumpHeld', 'p1'], ['p2-jump', 'jumpHeld', 'p2'], ['p2-right', 'right', 'p2'], ['btn-left', 'left', 'p1'], ['p2-dig', 'digHeld', 'p2']]) {
      const c = await center(page, id);
      await f.start(7, c);
      await frames(page);
      assert.equal((await state(page))[who][key], true, id + ' pressed');
      await f.move(7, { x: c.x, y: c.y - 300 });
      await frames(page);
      assert.equal((await state(page))[who][key], false, id + ' released after a slide off');
      assert.equal(await page.locator('#' + id).evaluate(e => e.classList.contains('held')), false);
      await f.end(7);
      await frames(page);
      assert.equal((await state(page))[who][key], false, id + ' still released after lift');
    }
    /* A second finger on a held button must not let go of the first one. */
    const jc = await center(page, 'p2-jump');
    await f.start(5, jc); await f.start(6, jc); await frames(page);
    await f.end(6); await frames(page);
    assert.equal((await state(page)).p2.jumpHeld, true, 'a stray finger lifting does not release the held button');
    await f.end(5); await frames(page);
    assert.equal((await state(page)).p2.jumpHeld, false);
    /* Left and right still work as one thumb pad: sliding between them keeps steering. */
    const l2 = await center(page, 'p2-left'), r2 = await center(page, 'p2-right');
    await f.start(8, l2); await frames(page);
    await f.move(8, r2); await frames(page);
    s = await state(page);
    assert.equal(s.p2.right, true, 'slide from left to right on one thumb'); assert.equal(s.p2.left, false);
    await f.end(8); await frames(page);

    /* No zoom, no scroll, no selection, no long-press menu. */
    const guard = await page.evaluate(() => {
      const b = document.getElementById('p2-jump');
      const ev = new Event('contextmenu', { cancelable: true, bubbles: true });
      b.dispatchEvent(ev);
      return {
        touchAction: getComputedStyle(document.body).touchAction,
        buttonTouchAction: getComputedStyle(b).touchAction,
        select: getComputedStyle(b).userSelect,
        menuBlocked: ev.defaultPrevented,
        scrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight ||
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
        viewport: document.querySelector('meta[name=viewport]').content
      };
    });
    assert.equal(guard.touchAction, 'none'); assert.equal(guard.buttonTouchAction, 'none');
    assert.equal(guard.select, 'none'); assert.equal(guard.menuBlocked, true);
    assert.equal(guard.scrollable, false); assert.match(guard.viewport, /user-scalable=no/);
    assert.equal(await page.evaluate(() => String(getSelection())), '');

    /* Pause lets go of every button. */
    await f.start(1, right1); await f.start(2, left2); await frames(page);
    await page.evaluate(() => document.getElementById('btn-pause').click());
    await frames(page);
    s = await state(page);
    assert.ok(!s.p1.right && !s.p2.left, 'pause releases both sets');
    await f.endAll();

    /* Back to one ninja: the old pad, and the old behaviour. */
    await page.evaluate(() => { NINJA.setTwo(false); NINJA.goTo(0); });
    await page.waitForFunction(() => NINJA.game.mode === 'play'); await frames(page, 4);
    assert.equal(await page.evaluate(() => document.body.classList.contains('two-touch')), false);
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('pad2')).display), 'none');
    const j = await page.locator('#btn-jump').boundingBox();
    assert.equal(j.width, 74, 'single player keeps its 74 px buttons');
    const c = await center(page, 'btn-jump');
    await f.start(9, c); await frames(page);
    await f.move(9, { x: c.x, y: c.y - 300 }); await frames(page);
    assert.equal((await state(page)).p1.jumpHeld, true, 'single player keeps its old hold while sliding');
    await f.end(9); await frames(page);
    assert.equal((await state(page)).p1.jumpHeld, false);
    assert.deepEqual(errors, [], tag + ': no page errors');
  } finally { await context.close(); }
}

/* A small screen keeps the button away: a phone, upright or on its side, and a tablet upright. */
async function small(browser, width, height) {
  const { context, page, errors } = await open(browser, width, height, true);
  try {
    assert.equal(await twoButton(page), null, width + 'x' + height + ': no 2 NINJAS button on a small screen');
    await page.evaluate(() => NINJA.setTwo(true));
    await startPlay(page);
    assert.equal(await page.evaluate(() => NINJA.game.twoP), false, 'a small screen plays with one ninja');
    assert.equal(await page.evaluate(() => document.body.classList.contains('two-touch')), false);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

/* A keyboard: everything works as before, with or without a mouse. */
async function keyboard(browser) {
  const { context, page, errors } = await open(browser, 1280, 800, false);
  try {
    assert.equal(await twoButton(page), null, 'no button before a key on a computer');
    await page.keyboard.press('ArrowRight'); await frames(page);
    assert.ok(await twoButton(page), 'button after a key');
    await page.keyboard.press('Digit2'); await frames(page);
    assert.equal(await page.evaluate(() => NINJA.game.twoP), true);
    await startPlay(page);
    assert.equal(await page.evaluate(() => document.body.classList.contains('two-touch')), false);
    await page.keyboard.down('KeyD'); await page.keyboard.down('ArrowLeft'); await frames(page);
    const s = await state(page);
    assert.equal(s.p1.right, true, 'D moves ninja 1'); assert.equal(s.p2.left, true, 'left arrow moves ninja 2');
    assert.equal(s.p1.left, false); assert.equal(s.p2.right, false);
    await page.keyboard.up('KeyD'); await frames(page);
    const t = await state(page);
    assert.equal(t.p1.right, false); assert.equal(t.p2.left, true);
    await page.keyboard.up('ArrowLeft');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}

(async () => {
  const browser = await playwright.chromium.launch();
  try {
    for (const [w, h] of TABLETS) { await tablet(browser, w, h); console.log('PASS tablet ' + w + 'x' + h); }
    for (const [w, h] of [[390, 844], [844, 390], [768, 1024]]) { await small(browser, w, h); console.log('PASS small ' + w + 'x' + h); }
    await keyboard(browser); console.log('PASS keyboard two-player');
    console.log('two-touch checks pass');
  } finally { await browser.close(); }
})().catch(e => { console.error('FAIL', e); process.exit(1); });
