'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const ref = process.env.GAME_SOURCE_REF;
const newHeadwear = {
  'cat-ears': 'Cat ears', horns: 'Horns', viking: 'Viking helmet', centurion: 'Centurion helmet'
};
const allHeadwear = ['none', 'sprout', 'cap', 'crest', ...Object.keys(newHeadwear)];
function source(file) {
  return ref ? execFileSync('git', ['show', ref + ':' + file], { cwd: root, encoding: 'utf8' }) :
    fs.readFileSync(path.join(root, file), 'utf8');
}

function game(save, options = {}) {
  const nodes = {};
  const draws = [];
  const previewDraws = [];
  let serial = 0;
  function node(id) {
    if (nodes[id]) return nodes[id];
    const events = {};
    const classes = new Set();
    return (nodes[id] = {
      hidden: false, textContent: '', attributes: {}, events: events,
      children: [], style: {}, open: false, width: 72, height: 64,
      appendChild: function (child) { this.children.push(child); },
      classList: {
        add: function (c) { classes.add(c); },
        remove: function (c) { classes.delete(c); },
        toggle: function (c, on) { if (on) classes.add(c); else classes.delete(c); }
      },
      addEventListener: function (type, fn) { (events[type] || (events[type] = [])).push(fn); },
      fire: function (type, data) {
        (events[type] || []).forEach(function (fn) { fn(Object.assign({ preventDefault: function () {} }, data)); });
      },
      setAttribute: function (key, value) { this.attributes[key] = value; },
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 384, height: 272 }; },
      blur: function () {},
      focus: function () { doc.activeElement = this; },
      showModal: function () { this.open = true; },
      close: function () { this.open = false; this.fire('close'); }
    });
  }
  function drawingFor(log) { return new Proxy({
    createLinearGradient: function () { return { addColorStop: function () {} }; },
    measureText: function (text) { return { width: text.length * 5 }; },
    fillText: function (...args) { log.push(['text', ...args]); },
    fillRect: function (...args) { log.push(['rect', this.fillStyle, ...args]); },
    save: function () { log.push(['save']); },
    restore: function () { log.push(['restore']); },
    translate: function (...args) { log.push(['translate', ...args]); },
    scale: function (...args) { log.push(['scale', ...args]); }
  }, { get: function (obj, key) { return key in obj ? obj[key] : function () {}; } }); }
  const drawing = drawingFor(draws);
  node('game').getContext = function () { return drawing; };
  const previewDrawing = drawingFor(previewDraws);
  node('customizer-preview').getContext = function () { return previewDrawing; };
  const win = node('window');
  const doc = node('document');
  doc.getElementById = node;
  doc.createElement = function (tag) { const el = node('new-' + serial++); el.tagName = tag; return el; };
  doc.querySelectorAll = function () { return []; };
  doc.body = node('body');
  doc.documentElement = node('html');
  const storage = options.storage || new Map(save ? [['ninjaMasterSaveV2', JSON.stringify(save)]] : []);
  if (options.lookRaw !== undefined) storage.set('ninjaMasterLookV1', options.lookRaw);
  if (options.audio) win.AudioContext = function () { return options.audio; };
  const sandbox = {
    window: win, document: doc, console: console,
    localStorage: {
      getItem: function (k) {
        if (options.failRead) throw Error('Storage blocked');
        return storage.has(k) ? storage.get(k) : null;
      },
      setItem: function (k, v) {
        if (options.failWrite) throw Error('Storage full');
        storage.set(k, v);
      }
    },
    requestAnimationFrame: function () {}, setTimeout: function () {},
    Uint8Array: Uint8Array, Int32Array: Int32Array, Math: Math
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(source('levels.js'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'terrain.js'), 'utf8'), context);
  sandbox.NinjaTerrain = win.NinjaTerrain;
  const customizerLoaded = source('index.html').includes('<script src="customizer.js"></script>');
  if (customizerLoaded) vm.runInContext(source('customizer.js'), context);
  if (!options.noMusic && source('index.html').includes('<script src="music.js"></script>')) vm.runInContext(source('music.js'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'hazards.js'), 'utf8'), context);
  sandbox.NinjaHazards = win.NinjaHazards;
  for (const file of ['level-rules.js', 'level-data.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
  }
  const exports = `window.CHECK = {
    update: update, render: render, goMode: goMode, startLevel: startLevel,
    updatePlayer: updatePlayer, doJump: doJump, resolveY: resolveY, drawNinja: drawNinja,
    songNow: typeof songNow === 'function' ? songNow : null, frame: frame,
    updateCoins: updateCoins, get coins() { return coins; },
    get toasts() { return typeof toasts === 'undefined' ? [] : toasts; },
    breakBlock: breakBlock, chipBlock: typeof chipBlock === 'function' ? chipBlock : null,
    doBlast: doBlast, damageEnemy: damageEnemy, enemyShoot: enemyShoot,
    updateEnemies: updateEnemies, respawn: respawnAtSafeSpot,
    doThrow: doThrow, updateShurikens: updateShurikens,
    makeShot: makeShot, spotIsSafe: spotIsSafe,
    hitByBlock: typeof hitByBlock === 'function' ? hitByBlock : null,
    crumbleBlock: typeof crumbleBlock === 'function' ? crumbleBlock : null,
    killPlayer: killPlayer, gameOver: gameOver, bankRun: bankRun, saveBest: saveBest, saveProgress: saveProgress,
    markGem: markGem, awardMedals: awardMedals, unlockUpTo: unlockUpTo,
    get safeSpot() { return safeSpot; }, get spawn() { return spawn; },
    get bones() { return bones; }, get particles() { return particles; }
  };`;
  const code = source('game.js').replace('  loadProgress();\n', exports + '\n  loadProgress();\n');
  assert.ok(code.includes(exports), 'test hook must attach to the actual boot path');
  vm.runInContext(code, context);
  const n = win.NINJA, t = win.CHECK;
  function tick(count = 1) { for (let i = 0; i < count; i++) { t.update(); draws.length = 0; t.render(); } }
  function key(code) { win.fire('keydown', { code: code }); tick(); win.fire('keyup', { code: code }); }
  function tap(action, i) {
    t.render();
    const target = n.menuHits.find(function (h) { return h.act === action && (i === undefined || h.i === i); });
    assert.ok(target, 'missing touch target: ' + action + ' ' + i);
    node('game').fire('pointerdown', { clientX: target.x + target.w / 2, clientY: target.y + target.h / 2 });
    tick();
  }
  return { n, t, tick, key, tap, node, win, doc, storage, draws, previewDraws, looks: win.NinjaLooks, options };
}


/* A floor tile in a run level that may break, with clear air around it. */
function softFloor(g) {
  const grid = g.n.level.grid, T = g.win.NinjaTerrain;
  for (let x = 12; x < grid[0].length - 12; x++) {
    let clear = true;
    for (let dx = -3; dx <= 3; dx++) if (grid[13][x + dx] !== '.' || grid[12][x + dx] !== '.') clear = false;
    const foe = g.n.enemies.some(function (e) { return Math.abs(e.x - x * 16) < 80; });
    if (clear && !foe && grid[16][x] === '#' && T.canBreak(grid, g.n.level.protected, x, 14)) return x;
  }
  assert.fail('level has no breakable floor tile to test with');
}

function customizer(g = game()) {
  assert.ok(g.looks, 'the running game must load the character customizer');
  g.node('btn-customizer').fire('click');
  assert.equal(g.node('customizer').open, true, 'MY NINJA must open the look picker');
  g.choose = function (key, value) {
    const radio = g.node('customizer-' + key).children.flatMap(function (label) { return label.children; })
      .find(function (el) { return el.tagName === 'input' && el.value === value; });
    assert.ok(radio, 'missing named option: ' + key + ' ' + value);
    assert.equal(radio.disabled, false, 'option must be usable');
    radio.checked = true; radio.fire('change');
  };
  g.apply = function () { g.node('customizer-apply').fire('click'); };
  g.close = function () { g.node('customizer-back').fire('click'); };
  return g;
}

/* A sound clock that logs each note, so the music can be checked in silence. */
function fakeAudio() {
  const notes = [], silent = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  function source() {
    return { frequency: silent, connect() {}, start(t) { notes.push({ from: t }); }, stop(t) { notes[notes.length - 1].to = t; } };
  }
  return { notes, currentTime: 0, sampleRate: 8000, state: 'running', destination: {},
    createGain: () => ({ gain: silent, connect() {}, disconnect() {} }),
    createOscillator: source, createBufferSource: source,
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
    resume() { this.state = 'running'; }, suspend() { this.state = 'suspended'; } };
}

function arena() {
  const g = game();
  g.n.goTo(0);
  const l = g.n.level;
  l.w = 32; l.h = 48; l.pxW = l.w * 16; l.pxH = l.h * 16;
  l.grid = Array.from({ length: l.h }, function () { return Array(l.w).fill('.'); });
  g.n.enemies.length = 0;
  Object.assign(g.n.player, {
    x: 120, y: 400, vx: 0, vy: 0, onGround: false,
    jumpsLeft: 0, coyote: 0, invuln: 9999
  });
  g.jump = function (touch = false) {
    if (touch) g.node('btn-jump').fire('pointerdown');
    else g.win.fire('keydown', { code: 'Space' });
    g.t.updatePlayer();
    if (touch) g.node('btn-jump').fire('pointerup');
    else g.win.fire('keyup', { code: 'Space' });
  };
  return g;
}

function oldFlight(speed, held) {
  let y = 0, vy = speed, rise = 0, frames = 0, apexFrames = 0;
  do {
    if (Math.abs(vy) < 0.7) apexFrames++;
    if (!held && vy < -2) vy += 0.35;
    vy = Math.min(8, vy + 0.45);
    y += vy;
    rise = Math.max(rise, -y);
    frames++;
  } while (y < 0 && frames < 120);
  return { rise, frames, apexFrames };
}

const tests = {
  'customizer applies independent colours and headwear and reloads without changing old saves': function () {
    const save = { v: 4, max: 19, best: 700, gems: { 0: 7 }, coins: 230,
      spentGems: 4, buys: { ice: 1, heart: 2 }, medals: { 0: 5 } };
    const g = customizer(game(save));
    const original = g.storage.get('ninjaMasterSaveV2');
    g.choose('suit', 'ocean'); g.choose('headband', 'sky');
    g.choose('belt', 'sun'); g.choose('headwear', 'sprout');
    assert.equal(g.looks.current().suit, 'midnight', 'preview is not applied yet');
    g.apply();
    const wanted = { suit: 'ocean', headband: 'sky', belt: 'sun', headwear: 'sprout' };
    assert.equal(JSON.stringify(g.looks.current()), JSON.stringify(wanted));
    assert.equal(g.storage.get('ninjaMasterSaveV2'), original);
    assert.equal(JSON.stringify(game(null, { storage: g.storage }).looks.current()), JSON.stringify(wanted));
    assert.match(g.node('customizer-status').textContent, /applied and saved/);
    g.close();
    assert.equal(g.doc.activeElement, g.node('btn-customizer'));
  },
  'customizer rejects broken JSON, unknown values and old schemas with visible recovery': function () {
    for (const raw of ['{', '', 'null', '[]', '{}',
      '{"v":1,"suit":"not-a-colour","headband":"red","belt":"red","headwear":"none"}',
      '{"v":2,"suit":"ocean","headband":"red","belt":"red","headwear":"none"}',
      '{"v":1,"suit":"ocean","headband":"red","belt":"red","headwear":{}}']) {
      const g = customizer(game(null, { lookRaw: raw }));
      assert.equal(g.looks.current().suit, 'midnight');
      assert.equal(g.looks.current().headwear, 'none');
      assert.match(g.node('customizer-status').textContent, /saved look/);
      assert.match(g.node('btn-customizer').textContent, /!/);
      g.choose('headwear', 'cap'); g.apply();
      assert.equal(JSON.parse(g.storage.get('ninjaMasterLookV1')).headwear, 'cap');
      assert.equal(g.node('btn-customizer').textContent, 'MY NINJA');
    }
  },
  'customizer storage failures give explicit visit-only feedback and allow a retry': function () {
    const g = customizer(game(null, { failRead: true, failWrite: true }));
    assert.match(g.node('customizer-status').textContent, /could not load/);
    g.choose('suit', 'moss'); g.apply();
    assert.equal(g.looks.current().suit, 'moss', 'the game can still use the look this visit');
    assert.equal(g.storage.has('ninjaMasterLookV1'), false);
    assert.match(g.node('customizer-status').textContent, /visit only.*could not save.*Try Apply look/);
    g.options.failWrite = false; g.apply();
    assert.equal(JSON.parse(g.storage.get('ninjaMasterLookV1')).suit, 'moss');
    assert.match(g.node('customizer-status').textContent, /applied and saved/);
  },
  'customizer defaults reset only the look, and Back or Escape discards a draft': function () {
    const g = customizer();
    g.choose('suit', 'plum'); g.choose('headwear', 'crest'); g.apply();
    g.choose('suit', 'ice'); g.close();
    g.node('btn-customizer').fire('click');
    assert.match(g.node('customizer-preview').attributes['aria-label'], /Plum suit/);
    g.choose('suit', 'ember'); g.node('customizer').fire('cancel');
    assert.equal(g.node('customizer').open, false);
    assert.equal(g.looks.current().suit, 'plum');
    g.node('btn-customizer').fire('click');
    g.node('customizer-default').fire('click');
    assert.equal(g.looks.current().suit, 'plum', 'reset waits for Apply look');
    g.apply();
    const reloaded = game(null, { storage: g.storage });
    assert.equal(JSON.stringify(reloaded.looks.current()),
      JSON.stringify({ suit: 'midnight', headband: 'red', belt: 'red', headwear: 'none' }));
  },
  'customizer uses the same colours in its preview, title, both maps and play': function () {
    const g = customizer();
    g.choose('suit', 'ocean'); g.choose('headband', 'sky'); g.choose('belt', 'sun'); g.choose('headwear', 'crest');
    g.apply();
    assert.match(g.node('customizer-preview').attributes['aria-label'], /Ocean.*Sky.*Sun.*Star crest/);
    const wanted = ['#3284ad', '#225674', '#5aa8cb', '#5ad2ff', '#ffd93d'];
    function check(log, label) {
      for (const color of wanted) assert.ok(log.some(function (d) { return d[0] === 'rect' && d[1] === color; }), label + ' ' + color);
      assert.ok(log.some(function (d) { return d[0] === 'rect' && d[4] === 2 && d[5] === 7; }), label + ' crest');
    }
    check(g.previewDraws, 'preview'); g.close();
    for (const mode of ['title', 'worlds', 'levels', 'play']) {
      if (mode === 'play') { g.n.goTo(0); g.n.player.invuln = 0; }
      else g.t.goMode(mode);
      g.draws.length = 0; g.t.render(); check(g.draws, mode);
    }
  },
  'customizer keeps Gold Ninja colours, ownership and double coins after apply and reset': function () {
    const g = customizer(game({ buys: { gold: 1 }, coins: 30, gems: { 0: 7 }, spentGems: 1 }));
    assert.match(g.node('customizer-gold-note').textContent, /gold colours.*coins still count double/);
    for (const key of ['suit', 'headband', 'belt']) {
      assert.ok(g.node('customizer-' + key).children.every(function (label) { return label.children[0].disabled; }));
    }
    const save = g.storage.get('ninjaMasterSaveV2');
    g.choose('headwear', 'cap'); g.apply(); g.close(); g.n.goTo(0);
    assert.equal(g.n.owns('gold'), 1);
    g.n.player.invuln = 0;
    g.draws.length = 0; g.t.drawNinja(g.n.player);
    for (const color of ['#d9a521', '#9c7212', '#f0cf6a', '#fff3b0']) {
      assert.ok(g.draws.some(function (d) { return d[0] === 'rect' && d[1] === color; }), color);
    }
    const coin = g.t.coins[0]; g.n.player.x = coin.x; g.n.player.y = coin.y;
    const bank = g.n.game.runCoins; g.t.updateCoins();
    assert.equal(g.n.game.runCoins - bank, 2);
    g.node('btn-customizer').fire('click'); g.node('customizer-default').fire('click'); g.apply();
    assert.equal(g.n.owns('gold'), 1);
    assert.equal(g.storage.get('ninjaMasterSaveV2'), save);
    assert.match(g.node('customizer-preview').attributes['aria-label'], /Gold Ninja/);
    assert.equal(game(null, { storage: g.storage }).n.owns('gold'), 1);
  },
  'native toolbar buttons keep Enter and Space out of the game': function () {
    const g = game();
    for (const id of ['btn-customizer', 'btn-editor', 'custom-retry', 'custom-edit',
      'btn-pause', 'btn-menu', 'btn-sound', 'btn-full']) {
      for (const code of ['Space', 'Enter']) {
        g.win.fire('keydown', { code, target: g.node(id),
          preventDefault: function () { assert.fail('native button activation must not be blocked: ' + id); } });
        g.tick();
        assert.equal(g.n.game.mode, 'title', 'native activation cannot also select a game menu: ' + id);
      }
    }
  },
  'customizer blocks game keys and ticks while open, and leaves a paused run paused': function () {
    const g = game();
    assert.ok(g.looks, 'the running game must load the character customizer');
    g.n.goTo(0); g.n.input.right = true;
    g.node('btn-pause').fire('click'); g.tick();
    customizer(g);
    const snapshot = JSON.stringify([g.n.game, g.n.player, g.n.enemies]);
    for (const key of ['Space', 'ArrowRight', 'Enter', 'KeyC', 'KeyX', 'Escape', 'KeyP']) g.key(key);
    assert.equal(JSON.stringify([g.n.game, g.n.player, g.n.enemies]), snapshot);
    assert.ok(Object.values(g.n.input).every(function (v) { return v === false; }));
    g.close(); g.tick(30);
    assert.equal(g.n.game.mode, 'paused');
    g.key('Escape'); assert.equal(g.n.game.mode, 'play');
    assert.equal(g.node('btn-customizer').hidden, true);
  },
  'every suit and headwear draws without changing movement or collision': function () {
    for (const suit of ['midnight', 'ocean', 'moss', 'plum', 'ember', 'ice']) {
      for (const headwear of allHeadwear) {
        const g = arena(), control = arena();
        customizer(g); g.choose('suit', suit); g.choose('headwear', headwear); g.apply(); g.close(); g.key('Escape');
        for (const h of [g, control]) {
          h.n.level.grid[26].fill('#'); h.n.player.y = 401; h.n.player.vy = 3; h.n.player.invuln = 0;
        }
        for (let i = 0; i < 30; i++) {
          for (const h of [g, control]) {
            h.n.input.right = i < 10; h.n.input.jumpHeld = i >= 10;
            if (i === 10) h.jump();
            h.t.updatePlayer();
          }
          assert.equal(JSON.stringify(g.n.player), JSON.stringify(control.n.player), suit + ' ' + headwear + ' frame ' + i);
          const before = JSON.stringify(g.n.player);
          g.t.drawNinja(g.n.player);
          assert.equal(JSON.stringify(g.n.player), before);
          assert.equal(g.n.player.w, 10); assert.equal(g.n.player.h, 15);
        }
      }
    }
  },
  'only marked unsupported blocks fall after at least 60 warning ticks, for keyboard and touch': function () {
    for (const touch of [false, true]) {
      const g = game(), data = g.win.NinjaLevelData, draft = data.template();
      data.paint(draft, 8, 11, 'v'); data.paint(draft, 8, 12, '/');
      g.n.openEditor(); g.n.playCustom(draft);
      assert.ok(g.n.hazards && g.n.hazards.blocks, 'falling blocks must be loaded into live state');
      const b = g.n.hazards.blocks[0], p = g.n.player;
      g.tick(80);
      assert.equal(b.phase, 'idle', 'solid support keeps a marked block still');
      assert.equal(g.n.level.grid[11][8], 'v');
      p.x = 8 * 16 + 3; p.y = 13 * 16 + 1; p.vx = p.vy = 0;
      if (touch) {
        g.n.input.up = true; g.node('btn-dig').fire('pointerdown'); g.tick();
        g.node('btn-dig').fire('pointerup'); g.n.input.up = false;
      } else {
        g.win.fire('keydown', { code: 'ArrowUp' }); g.win.fire('keydown', { code: 'KeyC' });
        g.tick();
        g.win.fire('keyup', { code: 'KeyC' }); g.win.fire('keyup', { code: 'ArrowUp' });
      }
      assert.equal(g.n.level.grid[12][8], '.', 'actual DIG removes the support');
      assert.equal(b.phase, 'idle', 'dig starts a fresh warning on the next play tick');
      p.x = 2 * 16 + 3;
      g.tick(); assert.equal(b.phase, 'warning'); assert.equal(b.warning, 60);
      assert.equal(g.t.spotIsSafe(8 * 16 + 3, 13 * 16 + 1), false, 'no checkpoint below a possible fall');
      g.tick(59);
      assert.equal(b.phase, 'warning'); assert.equal(b.warning, 1); assert.equal(b.y, 176);
      assert.equal(g.n.level.grid[11][8], 'v', 'warning block stays solid');
      g.tick(); assert.equal(b.phase, 'fall'); assert.equal(b.y, 176);
      assert.equal(g.n.level.grid[11][8], '.');
      g.tick(30);
      assert.equal(b.phase, 'spent'); assert.equal(b.y + b.h, 14 * 16, 'swept floor collision, not tunnelling');
      assert.equal(g.n.level.grid[14][8], '#', 'no impact carving or permanent rubble');
      assert.equal(g.n.level.grid[14][7], '#', 'old earth never falls');
      assert.equal(draft.rows[11][8], 'v', 'draft is not changed by test physics');
    }
  },
  'falling warnings and motion freeze on pause and hit-stop, and reset safely on death and retry': function () {
    const g = game(), data = g.win.NinjaLevelData, draft = data.template();
    data.paint(draft, 8, 11, 'v'); data.paint(draft, 8, 12, '/'); data.paint(draft, 11, 13, 'e');
    g.n.openEditor(); g.n.playCustom(draft);
    assert.ok(g.n.hazards && g.n.hazards.blocks, 'falling state must exist');
    g.t.breakBlock(8, 12); g.tick();
    const b = g.n.hazards.blocks[0], barrel = g.n.hazards.barrels[0];
    g.win.NinjaHazards.arm(barrel);
    g.key('KeyP'); const snapshot = JSON.stringify(g.n.hazards);
    g.tick(100); assert.equal(JSON.stringify(g.n.hazards), snapshot);
    g.key('Escape');
    g.n.game.hitStop = 5; g.tick(5); assert.equal(JSON.stringify(g.n.hazards), snapshot);
    for (let i = 0; i < 100 && b.phase !== 'fall'; i++) g.tick();
    assert.equal(b.phase, 'fall', 'warning finishes after play ticks, not hit-stop ticks');
    g.n.game.hitStop = 0; g.key('KeyP'); const y = b.y;
    g.tick(60); assert.equal(b.y, y, 'pause stops moving blocks too');
    g.key('Escape');
    g.t.killPlayer(); g.tick(56);
    assert.equal(b.phase, 'spent', 'death clears an active fall rather than restoring it on the ninja');
    assert.equal(g.n.game.mode, 'play');
    g.n.restartCustom();
    assert.equal(g.n.hazards.blocks[0].phase, 'idle');
    assert.equal(g.n.hazards.barrels[0].fuse, -1);
    assert.equal(g.n.level.grid[12][8], '/');
    g.t.breakBlock(8, 12); g.tick(); g.t.killPlayer(); g.tick(25);
    assert.equal(g.n.hazards.blocks[0].phase, 'idle', 'death resets a pending warning');
    g.tick(); assert.equal(g.n.hazards.blocks[0].warning, 60, 'surviving unsupported tiles give a fresh full warning');
  },
  'falling impacts use shared enemy damage and safely bounce the ninja, with no solid deposits': function () {
    for (const target of ['foe', 'ninja', 'barrel', 'ledge', 'door', 'earth', 'falling', 'cracked', 'spring']) {
      const g = game(), data = g.win.NinjaLevelData, draft = data.template();
      data.paint(draft, 8, 8, 'v'); data.paint(draft, 8, 9, '/');
      if (target === 'barrel') data.paint(draft, 8, 13, 'e');
      g.n.openEditor(); g.n.playCustom(draft);
      assert.ok(g.n.hazards && g.n.hazards.blocks, 'falling state must exist');
      const h = g.win.NinjaHazards, state = g.n.hazards, b = state.blocks[0], grid = g.n.level.grid;
      const player = g.n.player, hearts = g.n.game.hearts;
      let foe;
      if (target === 'foe') {
        foe = { x: 8 * 16, y: 13 * 16, w: 14, h: 16, hp: 2, maxHp: 2, alive: true };
        g.n.enemies.push(foe);
      } else if (target === 'ninja') {
        player.x = 8 * 16 + 3; player.y = 13 * 16 + 1;
      } else if (target !== 'barrel') {
        grid[12][8] = ({ ledge: '=', door: '+', earth: '#', falling: 'v', cracked: '/', spring: 'T' })[target];
      }
      g.t.breakBlock(8, 9);
      for (let i = 0; i < 160 && b.phase !== 'spent'; i++) h.fall(state, grid, g.t.hitByBlock, g.t.crumbleBlock);
      assert.equal(b.phase, 'spent', target + ': crumbles at first contact');
      assert.equal(grid[8][8], '.');
      if (target === 'foe') assert.equal(foe.alive, false, 'actual damageEnemy path');
      if (target === 'ninja') assert.ok(player.vy < 0, 'safe bounce, not crushing');
      if (target === 'barrel') assert.equal(state.barrels[0].fuse, 48, 'impact arms a full fuse');
      if (['ledge', 'door', 'earth', 'falling', 'cracked', 'spring'].includes(target)) {
        assert.equal(b.y + 16, 12 * 16, target + ': lands exactly on solid top');
        assert.notEqual(grid[12][8], '.', 'impact does not change the solid');
      }
      assert.equal(g.n.game.hearts, hearts);
    }
  },
  'barrel blasts remove supports, protected falling blocks stay fixed, and chains settle within bounds': function () {
    const g = game(), data = g.win.NinjaLevelData, draft = data.template();
    data.paint(draft, 8, 11, 'v'); data.paint(draft, 8, 12, '/'); data.paint(draft, 7, 13, 'e');
    data.paint(draft, 2, 14, 'v');
    g.n.openEditor(); g.n.playCustom(draft);
    assert.ok(g.n.hazards && g.n.hazards.blocks, 'falling state must exist');
    const h = g.win.NinjaHazards, state = g.n.hazards, block = state.blocks[0], anchored = state.blocks[1];
    assert.ok(anchored.anchored, 'spawn footing is protected even when marked');
    g.t.breakBlock(2, 15);
    h.arm(state.barrels[0]);
    for (let i = 0; i < 48; i++) h.tick(state, g.t.doBlast);
    assert.equal(g.n.level.grid[12][8], '.', 'real barrel blast carves support');
    h.fall(state, g.n.level.grid);
    assert.equal(block.warning, 60, 'blast cannot skip the fall warning');
    for (let i = 0; i < 120; i++) h.fall(state, g.n.level.grid);
    assert.equal(anchored.phase, 'idle'); assert.equal(g.n.level.grid[14][2], 'v');
    assert.equal(block.phase, 'spent');
    const rows = draft.rows.map(row => row.replace('P', '.'));
    const simulation = h.simulate(rows, g.n.level.protected, 1);
    assert.equal(simulation.detonations, 1); assert.ok(simulation.ticks < 4096);
    assert.equal(simulation.rows[11][8], '.');
    assert.ok(simulation.snapshots.some(rows => rows[11][8] === 'v' && rows[12][8] === '.'),
      'checker sees the warning geometry before the block is removed');
    assert.equal(h.create(['v'.repeat(24)]).blocks.length, 24, 'clean engine limit control');
    assert.throws(() => h.create(['v'.repeat(25)]), /at most 24 falling/);
  },
  'all eight weapons light barrels, with a full fuse and no touch trigger': function () {
    for (const weapon of ['star', 'shotgun', 'rocket', 'flame', 'laser', 'boomerang', 'bombs', 'ice']) {
      const g = game({ v: 4, buys: { ice: 1 } }), data = g.win.NinjaLevelData;
      const draft = data.template(); data.paint(draft, 8, 13, 'e');
      g.n.openEditor(); assert.equal(g.n.playCustom(draft).error, undefined);
      assert.ok(g.n.hazards, 'hazard state must be loaded from the map');
      const b = g.n.hazards.barrels[0], p = g.n.player;
      p.x = b.x; p.y = b.y - 1; g.tick(3);
      assert.equal(b.fuse, -1, weapon + ': walking through is safe');
      p.x = 2 * 16 + 3;
      g.n.shurikens.push(g.t.makeShot(weapon, b.x - 3, b.y + 3, 3, 0));
      g.t.updateShurikens();
      assert.equal(b.fuse, 48, weapon + ': real shot arms the barrel');
      const enemy = g.n.enemies[0] || { x: b.x + 14, y: b.y, w: 12, h: 14,
        alive: true, hp: 3, maxHp: 3, color: '#ffffff' };
      g.n.enemies.push(enemy);
      g.n.game.hitStop = 0;
      for (let i = 0; i < 47; i++) g.win.NinjaHazards.tick(g.n.hazards, g.t.doBlast);
      assert.equal(b.spent, false, 'no early detonation');
      assert.equal(enemy.hp, 3);
      g.win.NinjaHazards.tick(g.n.hazards, g.t.doBlast);
      assert.equal(b.spent, true);
      assert.equal(enemy.alive, false, 'real shared blast kills a nearby foe');
      const score = g.n.game.score;
      for (let i = 0; i < 100; i++) g.win.NinjaHazards.tick(g.n.hazards, g.t.doBlast);
      assert.equal(g.n.game.score, score, 'spent barrels cannot detonate twice');
    }
  },
  'expired bombs and rockets and enemy-hit blasts also arm nearby barrels': function () {
    for (const weapon of ['bombs', 'rocket']) for (const path of ['expiry', 'enemy']) {
      const g = game(), data = g.win.NinjaLevelData, draft = data.template();
      data.paint(draft, 10, 13, 'e'); data.paint(draft, 9, 13, 'Z');
      g.n.openEditor(); g.n.playCustom(draft);
      assert.ok(g.n.hazards, 'barrel state must exist');
      const shot = g.t.makeShot(weapon, 9 * 16, 13 * 16 + 4, 0, 0);
      if (path === 'expiry') shot.life = 1;
      g.n.shurikens.push(shot); g.t.updateShurikens();
      assert.equal(g.n.hazards.barrels[0].fuse, 48, weapon + ' ' + path + ' blast arms the barrel without a direct hit');
      assert.equal(g.n.shurikens.length, 0);
    }
  },
  'real custom hazard chains, falls, death and retry leave campaign bytes and memory unchanged': function () {
    const g = game({ v: 4, max: 19, best: 700, coins: 230, buys: { ice: 1 }, gems: { 0: 7 }, medals: { 0: 5 } });
    const data = g.win.NinjaLevelData, draft = data.template();
    data.paint(draft, 8, 11, 'v'); data.paint(draft, 8, 12, '/'); data.paint(draft, 7, 13, 'e');
    data.paint(draft, 9, 13, 'e'); data.paint(draft, 10, 13, 'Z');
    const progress = JSON.stringify(g.n.progress), bytes = g.storage.get('ninjaMasterSaveV2');
    g.n.openEditor(); g.n.playCustom(draft);
    assert.ok(g.n.hazards && g.n.hazards.blocks, 'mixed hazards must exist');
    g.n.shurikens.push(g.t.makeShot('star', 7 * 16, 13 * 16 + 4, 0, 0));
    g.t.updateShurikens(); g.tick(250);
    assert.ok(g.n.hazards.barrels.every(b => b.spent));
    assert.equal(g.n.hazards.blocks[0].phase, 'spent');
    assert.equal(g.n.enemies[0].alive, false); assert.ok(g.n.game.score > 0);
    g.t.killPlayer(); g.tick(56); g.n.restartCustom(); g.n.returnToEditor(); g.n.closeEditor();
    assert.equal(JSON.stringify(g.n.progress), progress);
    assert.equal(g.storage.get('ninjaMasterSaveV2'), bytes);
    assert.equal(draft.rows[11][8], 'v');
  },
  'barrel chains are bounded, ordered by full fuses, and use protected terrain': function () {
    const g = game(), data = g.win.NinjaLevelData, h = g.win.NinjaHazards;
    const draft = data.template();
    for (const x of [6, 8, 10]) data.paint(draft, x, 13, 'e');
    g.n.openEditor(); g.n.playCustom(draft);
    assert.ok(g.n.hazards, 'barrels must be present in game state');
    const state = g.n.hazards, grid = g.n.level.grid;
    const mask = g.n.level.protected, before = grid.map(row => row.slice());
    const b = state.barrels[2], p = g.n.player;
    p.x = b.x + 15; p.y = b.y; p.vx = 0; p.vy = 0;
    const hearts = g.n.game.hearts;
    h.arm(b);
    for (let i = 0; i < 48; i++) h.tick(state, g.t.doBlast);
    assert.equal(state.barrels[1].fuse, 48, 'new chain link gets the full fuse in either list order');
    assert.equal(state.barrels[1].spent, false);
    assert.equal(g.n.game.hearts, hearts, 'blast pushes, never takes hearts');
    assert.ok(p.vx > 0 && p.vy < 0);
    assert.equal(grid[14][11], '.', 'unprotected earth is removed by real barrel blast');
    for (let i = 0; i < 96; i++) h.tick(state, g.t.doBlast);
    assert.ok(state.barrels.every(b => b.spent), 'chain completes');
    for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
      if (mask[y][x]) assert.equal(grid[y][x], before[y][x], 'protected ' + x + ',' + y);
    }
    const rows = ['e'.repeat(h.barrelLimit)];
    const full = h.create(rows); let depth = 0, maximum = 0, count = 0;
    const blast = (x, y, radius) => { depth++; maximum = Math.max(maximum, depth); count++; h.ignite(full, x, y, radius); depth--; };
    h.arm(full.barrels[0]);
    for (let i = 0; i < 48 * 25; i++) h.tick(full, blast);
    assert.equal(count, 24); assert.equal(maximum, 1, 'no recursive explosions');
    assert.throws(() => h.create(['e'.repeat(25)]), /at most 24/);
  },
  'barrel fuse freezes during pause and hit-stop, and retry restores the draft': function () {
    const g = game(), data = g.win.NinjaLevelData, draft = data.template();
    data.paint(draft, 8, 13, 'e');
    g.n.openEditor(); g.n.playCustom(draft);
    assert.ok(g.n.hazards, 'barrels must exist');
    const h = g.win.NinjaHazards, b = g.n.hazards.barrels[0];
    h.arm(b);
    g.n.game.hitStop = 4; g.tick(4); assert.equal(b.fuse, 48);
    g.key('KeyP'); assert.equal(g.n.game.mode, 'paused');
    g.tick(90); assert.equal(b.fuse, 48);
    g.key('Escape'); g.tick();
    assert.ok(b.fuse < 48);
    g.n.restartCustom();
    assert.equal(g.n.hazards.barrels[0].fuse, -1);
    assert.equal(g.n.hazards.barrels[0].spent, false);
    assert.equal(draft.rows[13][8], 'e');
  },
  'old saves keep progress, shop items, gems and medals': function () {
    const save = { v: 4, max: 19, best: 700, gems: { 0: 7, 2: 3 }, coins: 230, spentGems: 4, buys: { ice: 1, heart: 2 }, medals: { 0: 5 } };
    const g = game(save);
    for (const k of Object.keys(save).filter(function (k) { return k !== 'v'; })) {
      assert.equal(JSON.stringify(g.n.progress[k]), JSON.stringify(save[k]), k);
    }
  },
  'custom maps validate before loading and never replace the campaign': function () {
    const g = game(), data = g.win.NinjaLevelData;
    const originalWidth = g.n.level.w;
    assert.equal(typeof g.n.openEditor, 'function', 'level editor entry must exist in the game');
    assert.ok(g.n.openEditor());
    const invalid = data.template(); invalid.rows.pop();
    assert.ok(g.n.playCustom(invalid).error);
    assert.equal(g.n.game.mode, 'editor');
    for (let world = 0; world < 8; world++) {
      const draft = data.template(); draft.world = world;
      assert.equal(g.n.playCustom(draft).error, undefined);
      assert.equal(g.n.level.w, 24); assert.equal(g.n.level.h, 17);
      assert.equal(g.n.level.world, world);
      assert.equal(g.n.level.pal, g.n.editorPalette(world));
      g.n.level.grid[14][6] = '.';
      g.n.restartCustom();
      assert.equal(g.n.level.grid[14][6], '#', 'retry restores the draft tiles');
      assert.equal(draft.rows[14][6], '#', 'play never digs into the draft');
      g.n.returnToEditor();
      assert.equal(g.n.game.mode, 'editor');
    }
    g.n.closeEditor();
    assert.equal(g.n.game.mode, 'title');
    assert.equal(g.n.level.w, originalWidth, 'original campaign level stays intact');
  },
  'custom gems, coins, medals, unlocks, shop and best scores never write campaign data': function () {
    const save = { v: 4, max: 19, best: 700, gems: { 0: 7 }, coins: 230, spentGems: 0,
      buys: { ice: 1 }, medals: { 0: 5 } };
    const g = game(save), data = g.win.NinjaLevelData;
    assert.equal(typeof g.n.playCustom, 'function', 'custom play must exist');
    const draft = data.template();
    data.paint(draft, 3, 13, 'g'); data.paint(draft, 4, 13, 'o');
    const raw = g.storage.get('ninjaMasterSaveV2'), progress = JSON.stringify(g.n.progress);
    g.n.openEditor(); g.n.playCustom(draft);
    function unchanged(label) {
      assert.equal(g.storage.get('ninjaMasterSaveV2'), raw, label + ': stored save is byte-for-byte unchanged');
      assert.equal(JSON.stringify(g.n.progress), progress, label + ': no in-memory rewards');
    }
    g.n.player.x = 3 * 16 + 3; g.n.player.y = 13 * 16 + 1; g.tick();
    assert.equal(g.n.gems[0].taken, true, 'collect a real custom gem');
    unchanged('gem');
    g.n.player.x = 4 * 16 + 3; g.n.player.y = 13 * 16 + 1; g.tick();
    assert.ok(g.n.game.runCoins > 0, 'collect a real custom coin'); unchanged('coin');
    g.n.game.score = 99999;
    g.n.game.best = 99999; g.t.saveProgress(); unchanged('save guard'); g.n.game.best = 700;
    g.t.markGem(1, 1); g.t.awardMedals(0, 7); g.t.unlockUpTo(48);
    g.t.bankRun(); g.t.saveBest();
    assert.equal(g.n.game.best, 700, 'custom scores do not change best score in memory');
    assert.equal(g.n.buy('heart'), false);
    g.n.giveCoins(500); g.n.unlockAll(); g.n.wipeSave(); g.n.openShop();
    g.n.goTo(47);
    assert.equal(g.n.game.score, 99999, 'debug goTo cannot reset the custom run');
    assert.equal(g.n.customPlaying, true, 'debug goTo cannot bypass the custom boundary');
    assert.equal(g.n.game.mode, 'play');
    unchanged('direct reward and debug paths');
    g.n.player.x = g.n.flag.x; g.n.player.y = g.n.flag.y + 32;
    g.n.player.vx = 0; g.n.player.vy = 0; g.tick();
    assert.equal(g.n.game.mode, 'clear', 'real flag completion');
    g.tick(150); assert.equal(g.n.game.mode, 'clear', 'never advance into campaign'); unchanged('clear');
    g.key('Space'); assert.equal(g.n.game.mode, 'play'); unchanged('completion replay');
    for (const mode of ['gameover', 'win']) {
      g.t.goMode(mode); g.tick(150); unchanged(mode);
      g.key('Space'); assert.equal(g.n.game.mode, 'play'); unchanged(mode + ' replay');
    }
    g.n.game.hearts = 1; g.t.killPlayer(); g.tick(60);
    assert.equal(g.n.game.mode, 'gameover'); unchanged('death');
    g.key('Escape'); assert.equal(g.n.game.mode, 'editor'); unchanged('exit after death');
    g.n.closeEditor(); unchanged('back to game');
  },
  'custom pause, retry and all exits return to the same campaign selection': function () {
    const g = game({ v: 4, max: 19, best: 700, coins: 230, buys: { heart: 2 } });
    assert.equal(typeof g.n.openEditor, 'function', 'editor entry must exist');
    g.n.goTo(8); g.t.goMode('levels');
    const snapshot = JSON.stringify([g.n.game.level, g.n.game.score, g.n.game.hearts, g.n.game.maxHearts, g.n.game.best, g.n.menu.world, g.n.menu.level]);
    const raw = g.storage.get('ninjaMasterSaveV2'), progress = JSON.stringify(g.n.progress);
    const draft = g.win.NinjaLevelData.template();
    for (const exit of ['direct', 'pause', 'menu', 'clear-back', 'gameover-back', 'win-back']) {
      assert.ok(g.n.openEditor());
      g.n.playCustom(draft);
      assert.equal(g.n.game.maxHearts, 5);
      assert.equal(g.n.openEditor(), false, 'cannot open a nested editor from play');
      if (exit === 'direct') { g.n.returnToEditor(); }
      else if (exit === 'pause' || exit === 'menu') {
        g.node('btn-pause').fire('click'); g.tick();
        g.tap('pause', 1); assert.equal(g.n.game.mode, 'play');
        assert.equal(g.n.game.maxHearts, 5, 'pause restart stays in custom play');
        g.node('btn-pause').fire('click'); g.tick();
        if (exit === 'pause') { g.tap('pause', 2); }
        else { g.node('btn-menu').fire('click'); }
      } else {
        g.t.goMode(exit.split('-')[0]); g.key('Escape');
      }
      assert.equal(g.n.game.mode, 'editor', exit);
      g.n.closeEditor(); assert.equal(g.n.game.mode, 'levels', exit);
      assert.equal(JSON.stringify([g.n.game.level, g.n.game.score, g.n.game.hearts, g.n.game.maxHearts, g.n.game.best, g.n.menu.world, g.n.menu.level]), snapshot, exit + ': resume state');
      assert.equal(JSON.stringify(g.n.progress), progress);
      assert.equal(g.storage.get('ninjaMasterSaveV2'), raw);
    }
    g.t.startLevel(8);
    assert.equal(g.n.level.world, 1); assert.equal(g.n.customPlaying, false);
    g.t.markGem(8, 0);
    assert.ok(g.n.progress.gems[8] & 1, 'campaign saving still works after leaving custom play');
    assert.notEqual(g.storage.get('ninjaMasterSaveV2'), raw);
  },
  'keyboard pause freezes the whole run and clears held input': function () {
    const g = game(); g.n.goTo(0); g.tick();
    g.n.input.right = true;
    g.key('KeyP');
    assert.equal(g.n.game.mode, 'paused');
    const snapshot = JSON.stringify([g.n.game, g.n.player, g.n.enemies, g.n.shurikens]);
    g.tick(120);
    assert.equal(JSON.stringify([g.n.game, g.n.player, g.n.enemies, g.n.shurikens]), snapshot);
    g.key('Escape');
    assert.equal(g.n.game.mode, 'play');
    assert.equal(g.n.input.right, false);
    g.key('Escape'); assert.equal(g.n.game.mode, 'paused');
    g.key('ArrowDown'); assert.equal(g.n.menu.pause, 1);
    g.key('ArrowUp'); assert.equal(g.n.menu.pause, 0);
    assert.equal(g.n.game.mode, 'paused');
  },
  'touch pause offers resume, restart and map with no input bleed': function () {
    const g = game(); g.n.goTo(0); g.tick();
    const vy = g.n.player.vy;
    g.node('btn-pause').fire('click'); g.tick();
    assert.equal(g.n.game.mode, 'paused');
    g.tap('pause', 0); assert.equal(g.n.game.mode, 'play');
    assert.equal(g.n.player.vy, vy);
    assert.equal(g.n.input.jumpHeld, false);
    g.node('btn-menu').fire('click'); g.tick();
    assert.equal(g.n.game.mode, 'paused');
    g.tap('pause', 1); assert.equal(g.n.game.mode, 'play');
    g.node('btn-pause').fire('click'); g.tick();
    g.tap('pause', 2); assert.equal(g.n.game.mode, 'levels');
  },
  'losing focus or hiding the page pauses without auto-resume': function () {
    const g = game(); g.n.goTo(0);
    g.win.fire('blur'); assert.equal(g.n.game.mode, 'paused');
    g.win.fire('focus'); g.tick(10); assert.equal(g.n.game.mode, 'paused');
    g.key('KeyP'); g.doc.hidden = true; g.doc.fire('visibilitychange');
    assert.equal(g.n.game.mode, 'paused');
  },
  'the flag stays shut until each of the eight bosses is beaten': function () {
    for (let world = 0; world < 8; world++) {
      const g = game(); g.n.goTo(world, 5);
      const flag = g.n.flag, boss = g.n.boss;
      function touchFlag() {
        Object.assign(g.n.player, { x: flag.x, y: flag.y + 32, vx: 0, vy: 0, invuln: 999 });
        g.tick();
      }
      touchFlag();
      assert.equal(g.n.game.mode, 'play', boss.bossName + ' cannot be skipped');
      assert.ok(g.draws.some(d => d[0] === 'text' && d[1] === 'BEAT THE BOSS FIRST'), 'say why');
      g.t.damageEnemy(boss, boss.hp, 'stomp');
      for (let i = 0; i < 200 && g.n.game.mode === 'play'; i++) g.tick();
      assert.equal(g.n.game.mode, 'clear', boss.bossName + ' beaten ends the level');
    }
  },
  'a shot still in the air cannot undo a boss win': function () {
    const g = game(); g.n.goTo(5); g.n.game.hearts = 1;
    g.t.damageEnemy(g.n.boss, 99, 'stomp');
    for (let i = 0; i < 200 && g.n.game.mode === 'play'; i++) {
      const p = g.n.player; p.invuln = 0;
      g.t.bones.push({ kind: 'bone', x: p.x, y: p.y, w: 6, h: 6, vx: 0, vy: 0, g: 0, rot: 0 });
      g.tick();
    }
    assert.equal(g.n.game.mode, 'clear');
    assert.equal(g.n.game.hearts, 1);
    assert.equal(g.n.game.noHit, true, 'the NO HIT medal is safe too');
  },
  'closing the page on LEVEL CLEAR keeps the unlock with the coins': function () {
    const g = game(); g.n.goTo(0); g.n.game.runCoins = 7;
    g.t.goMode('clear'); g.tick();
    const saved = game(null, { storage: g.storage }).n.progress;
    assert.equal(saved.coins, 7);
    assert.equal(saved.max, 1, 'the next level is open');
  },
  'game over and win screens save once, not every frame': function () {
    for (const mode of ['gameover', 'win']) {
      const g = game(); g.n.goTo(0); g.n.game.score = 40;
      let writes = 0;
      const set = g.storage.set;
      g.storage.set = function (k, v) { writes++; return set.call(this, k, v); };
      g.t.goMode(mode); g.tick(120);
      assert.ok(writes <= 1, mode + ' wrote the save ' + writes + ' times in two seconds');
      if (mode === 'gameover') assert.equal(JSON.parse(g.storage.get('ninjaMasterSaveV2')).best, 40);
    }
  },
  'the BOSS code opens levels but never takes a finished game back': function () {
    for (const [before, after] of [[0, 47], [48, 48]]) {
      const g = game({ v: 4, max: before }); g.t.goMode('code');
      for (const c of 'BOSS') g.key('Key' + c);
      g.key('Enter');
      assert.equal(g.n.game.mode, 'worlds');
      assert.equal(g.n.progress.max, after);
    }
  },
  'P is a letter on the code screen': function () {
    const g = game(); g.t.goMode('code'); g.key('KeyP');
    assert.equal(g.n.game.mode, 'code');
    assert.equal(g.n.menu.code[0], 'P');
    g.key('Escape'); assert.equal(g.n.game.mode, 'worlds');
  },
  'browser shortcuts do not leave a key held down': function () {
    const g = game(); g.n.goTo(0);
    g.win.fire('keydown', { code: 'ArrowRight' }); assert.equal(g.n.input.right, true);
    g.win.fire('keydown', { code: 'MetaLeft', metaKey: true });
    g.win.fire('keydown', { code: 'KeyA', metaKey: true });
    g.win.fire('keydown', { code: 'KeyC', ctrlKey: true });
    assert.ok(Object.values(g.n.input).every(v => v === false));
    g.win.fire('keydown', { code: 'ArrowRight', ctrlKey: true });
    assert.equal(g.n.input.right, true, 'a finger resting on Ctrl does not stop play');
  },
  'mouse clicks let go of toolbar buttons, key presses keep their place': function () {
    const g = game(); g.n.goTo(0);
    let blurred;
    for (const id of ['btn-sound', 'btn-full', 'custom-retry', 'btn-menu', 'btn-customizer']) {
      g.node(id).blur = function () { blurred = id; };
    }
    g.doc.documentElement.requestFullscreen = function () {};
    for (const id of ['btn-sound', 'btn-full', 'custom-retry']) {
      blurred = ''; g.node(id).fire('click', { detail: 0 }); assert.equal(blurred, '', id + ' by key');
      g.node(id).fire('click', { detail: 1 }); assert.equal(blurred, id, id + ' by mouse');
    }
    blurred = ''; g.node('btn-menu').fire('click');
    assert.equal(blurred, 'btn-menu', 'Enter on RESUME must not press MENU again');
    assert.equal(g.n.game.mode, 'paused');
    g.key('Enter'); assert.equal(g.n.game.mode, 'play');
    g.node('btn-customizer').fire('click'); blurred = '';
    g.node('customizer-back').fire('click', { detail: 1 });
    assert.equal(blurred, 'btn-customizer');
  },
  'one thumb slides between left and right without lifting': function () {
    const g = game(); g.n.goTo(0);
    const left = g.node('btn-left'), right = g.node('btn-right');
    left.getBoundingClientRect = () => ({ left: 10, right: 80 });
    right.getBoundingClientRect = () => ({ left: 160, right: 230 });
    const held = () => [g.n.input.left, g.n.input.right].map(Number).join('');
    left.fire('pointerdown', { pointerId: 1, clientX: 40 }); assert.equal(held(), '10');
    left.fire('pointermove', { pointerId: 1, clientX: 190 }); assert.equal(held(), '01');
    left.fire('pointermove', { pointerId: 1, clientX: 50 }); assert.equal(held(), '10');
    left.fire('pointerup', { pointerId: 1 }); assert.equal(held(), '00');
    left.fire('pointermove', { pointerId: 1, clientX: 190 }); assert.equal(held(), '00');
    right.fire('pointerdown', { pointerId: 2, clientX: 190 }); assert.equal(held(), '01');
    g.node('btn-pause').fire('click'); g.tick(); g.node('btn-pause').fire('click'); g.tick();
    right.fire('pointermove', { pointerId: 2, clientX: 40 });
    assert.equal(held(), '00', 'a thumb held through a pause must press again');
  },
  'the old game link is hidden during a run': function () {
    const g = game(), link = g.node('link-v1');
    g.t.goMode('title'); assert.equal(link.hidden, false);
    g.n.goTo(0); assert.equal(link.hidden, true);
    g.key('KeyP'); assert.equal(link.hidden, true, 'a paused run is still a run');
    g.t.goMode('levels'); assert.equal(link.hidden, false);
  },
  'weapon and ammo stay clear of the bottom thumb buttons': function () {
    const g = game(); g.n.goTo(0); g.n.giveWeapon('rocket');
    g.n.player.y = 0; g.n.player.x = 300; g.tick(90);
    const name = g.draws.filter(d => d[0] === 'text' && (d[1] === 'ROCKET' || d[1] === 'x6'));
    assert.ok(name.length >= 2, 'weapon name and ammo are drawn');
    assert.ok(name.every(d => d[3] < 80), 'drawn at the top of the picture');
  },
  'the sound button steps through three choices and is remembered': function () {
    const storage = new Map();
    let g = game(null, { storage });
    const button = () => g.node('btn-sound').textContent;
    assert.equal(button(), 'SOUND ON');
    for (const [label, saved] of [['NO MUSIC', 'effects'], ['SOUND OFF', 'off'], ['SOUND ON', 'all'], ['NO MUSIC', 'effects']]) {
      g.node('btn-sound').fire('click');
      assert.equal(button(), label);
      assert.equal(storage.get('ninjaMasterSoundV1'), saved);
      g = game(null, { storage });
      assert.equal(button(), label, 'remembered after a reload');
      assert.match(g.node('btn-sound').attributes['aria-label'], new RegExp('^' + label));
    }
    storage.set('ninjaMasterSoundV1', 'junk'); g = game(null, { storage }); assert.equal(button(), 'SOUND ON');
    g = game(null, { failRead: true, failWrite: true });
    g.node('btn-sound').fire('click'); assert.equal(button(), 'NO MUSIC', 'works with storage blocked');
  },
  'each tune has whole bars and its notes stay in a comfortable range': function () {
    const tunes = game().win.NinjaMusic;
    assert.equal(tunes.worldSongs.length, 8);
    for (const name of ['menu', 'boss', ...tunes.worldSongs]) {
      const song = tunes.songs[name];
      assert.ok(song, 'missing tune ' + name);
      for (const part of ['a', 'b']) {
        assert.match(song[part].tune, /^[0-9.-]{8}(\|[0-9.-]{8}){3}$/, name + ' ' + part);
        assert.notEqual(song[part].tune[0], '-', 'nothing to hold yet');
        assert.equal(song[part].low.length, 4);
      }
      assert.match(song.bass, /^[xo5.]{8}$/); assert.match(song.drum, /^[khs.]{8}$/);
      const notes = tunes.score(name).flat();
      for (const n of notes.filter(n => n.midi !== undefined)) {
        assert.ok(n.midi >= 40 && n.midi <= 96, name + ' note ' + n.midi);
      }
    }
  },
  'music follows the screen, the world and the boss': function () {
    const g = game(), song = () => { g.t.frame(0); return g.t.songNow(); };
    const worlds = ['woods', 'frost', 'sand', 'fire', 'dark', 'sky', 'cave', 'iron'];
    assert.equal(song(), 'menu');
    for (let w = 0; w < 8; w++) {
      g.n.goTo(w, 0); assert.equal(song(), worlds[w]);
      g.n.goTo(w, 5); assert.equal(song(), worlds[w], 'the boss is still far away');
      g.n.player.x = g.n.boss.x - 200; assert.equal(song(), 'boss');
      g.n.player.x = g.n.boss.x - 900; assert.equal(song(), 'boss', 'the fight has started');
      g.t.damageEnemy(g.n.boss, 99, 'stomp'); assert.equal(song(), '', 'leave room for the win jingle');
    }
    for (const mode of ['clear', 'gameover', 'editor']) { g.t.goMode(mode); assert.equal(song(), ''); }
    for (const mode of ['worlds', 'levels', 'shop', 'code', 'win']) { g.t.goMode(mode); assert.equal(song(), 'menu'); }
  },
  'music keeps time, never rushes after a gap, and stops when it is switched off': function () {
    const audio = fakeAudio(), g = game(null, { audio });
    let now = 0;
    function run(seconds) { for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; audio.currentTime += 1 / 60; g.t.frame(now); } }
    run(1); assert.equal(audio.notes.length, 0, 'no sound before the first tap');
    g.node('game').fire('pointerdown', { clientX: 5, clientY: 5 }); run(4);
    assert.equal(g.n.song, 'menu');
    assert.ok(audio.notes.length > 10);
    assert.ok(audio.notes.every(n => n.to > n.from));
    const playing = t => audio.notes.filter(n => n.from <= t && n.to > t).length;
    for (let t = 1; t < 5; t += 0.05) assert.ok(playing(t) <= 6, 'too many notes at once');
    let count = audio.notes.length;
    audio.currentTime += 600; g.t.frame(now += 16);
    assert.ok(audio.notes.length - count < 8, 'a ten minute gap must not play ten minutes of notes at once');
    g.n.goTo(0); g.n.enemies.length = 0; run(1); assert.equal(g.n.song, 'woods');
    g.key('KeyP'); assert.equal(audio.state, 'suspended');
    g.key('KeyP'); assert.equal(audio.state, 'running'); assert.equal(g.n.song, 'woods', 'the tune carries on');
    audio.state = 'interrupted'; g.key('ArrowRight'); assert.equal(audio.state, 'running', 'sound returns after an iPad call');
    g.node('btn-sound').fire('click'); run(0.5); assert.equal(g.n.song, '');
    count = audio.notes.length; run(2); assert.equal(audio.notes.length, count, 'NO MUSIC is silent when nothing happens');
    g.node('btn-sound').fire('click'); g.t.killPlayer(); run(1);
    assert.equal(audio.notes.length, count, 'SOUND OFF stops effects too');
  },
  'the game still runs when an older cached page has no music file': function () {
    const g = game(); assert.ok(g.win.NinjaMusic);
    const old = game(null, { noMusic: true });
    old.n.goTo(0); old.t.frame(0); old.t.frame(200);
    assert.equal(old.n.game.mode, 'play'); assert.equal(old.n.song, '');
  },
  'the offline copy lists every file that the page loads': function () {
    const sw = source('sw.js');
    const listed = [...sw.match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
    const manifest = JSON.parse(source('manifest.webmanifest'));
    const wanted = manifest.icons.map(i => i.src);
    for (const [page, dir] of [['index.html', ''], ['v1/index.html', 'v1/']]) {
      const html = source(page);
      for (const m of html.matchAll(/<(?:script|link)[^>]*\b(?:src|href)="(?!data:|http)([^"]+)"/g)) wanted.push(dir + m[1]);
      wanted.push(page);
    }
    assert.ok(wanted.length > 15);
    for (const file of wanted) assert.ok(listed.includes(file), 'sw.js must keep ' + file);
    for (const file of listed.filter(f => !f.endsWith('/'))) assert.ok(fs.existsSync(path.join(root, file)), 'sw.js lists a missing file: ' + file);
  },
  'big hits freeze simulation briefly, and pause still works': function () {
    const g = game(); g.n.goTo(5);
    g.t.damageEnemy(g.n.boss, 2, 'shot');
    assert.ok(g.n.game.hitStop >= 3);
    const frame = g.n.game.frame, hp = g.n.player.invuln;
    g.tick(3); assert.equal(g.n.game.frame, frame); assert.equal(g.n.player.invuln, hp);
    g.tick(); assert.ok(g.n.game.frame > frame);
    g.t.doBlast(700, 200, 30, 3); g.key('KeyP');
    assert.equal(g.n.game.mode, 'paused');
  },
  'ranged foes warn before firing and frozen foes cannot fire': function () {
    const g = game(); g.n.goTo(0);
    const e = g.n.enemies.find(function (e) { return e.shot; });
    g.n.enemies.forEach(function (it) { it.alive = it === e; });
    g.n.player.x = e.x - 80; g.n.player.y = e.y; e.cd = 0;
    g.t.enemyShoot(e);
    assert.ok(e.windups.shot > 0); assert.equal(g.t.bones.length, 0);
    for (let i = 0; i < 22; i++) g.t.enemyShoot(e);
    assert.equal(g.t.bones.length, 0);
    g.t.enemyShoot(e); assert.equal(g.t.bones.length, 1);
    e.cd = 0; e.frozen = 100; g.t.bones.length = 0;
    for (let i = 0; i < 30; i++) g.t.updateEnemies();
    assert.equal(g.t.bones.length, 0);
  },
  'all eight bosses warn before their main attack': function () {
    for (let world = 0; world < 8; world++) {
      const g = game(); g.n.goTo(world * 6 + 5);
      const b = g.n.boss;
      g.n.enemies.forEach(function (e) { e.alive = e === b; });
      b.cd = 0; b.jumpCd = 999; b.warpCd = 999; b.phase = 1;
      g.n.player.x = b.x - 80; g.n.player.y = b.y;
      g.t.updateEnemies();
      assert.ok(b.windups.shot > 0, b.bossName);
      assert.equal(g.t.bones.length, 0, b.bossName);
      for (let i = 0; i < 23; i++) g.t.updateEnemies();
      assert.ok(g.t.bones.length > 0, b.bossName);
    }
  },
  'keyboard and touch dig open real maze walls': function () {
    for (const touch of [false, true]) {
      const g = game(); g.n.goTo(2);
      g.n.player.x = 15 * 16 - 11; g.n.player.y = 20 * 16 + 1;
      g.n.player.facing = 1; g.n.player.invuln = 999;
      assert.equal(g.n.level.grid[20][15], '#');
      if (touch) g.node('btn-dig').fire('pointerdown');
      else g.win.fire('keydown', { code: 'KeyC' });
      g.tick();
      assert.equal(g.n.level.grid[20][15], '.');
      assert.ok(g.n.hint.dist, 'maze hints rebuild after digging');
      if (touch) g.node('btn-dig').fire('pointerup');
      else g.win.fire('keyup', { code: 'KeyC' });
      assert.equal(g.n.input.digHeld, false);
    }
  },
  'a quick touch dig tap is not lost between frames': function () {
    const g = game(); g.n.goTo(2);
    g.n.player.x = 15 * 16 - 11; g.n.player.y = 20 * 16 + 1;
    g.n.player.facing = 1; g.n.player.invuln = 999;
    g.node('btn-dig').fire('pointerdown'); g.node('btn-dig').fire('pointerup');
    g.tick();
    assert.equal(g.n.level.grid[20][15], '.');
    assert.equal(g.n.input.digHeld, false);
  },
  'fired stars, lasers and rockets use the terrain rules': function () {
    for (const weapon of ['star', 'laser', 'rocket']) {
      const g = game(); g.n.goTo(0); const X = softFloor(g); g.n.giveWeapon(weapon);
      g.n.player.x = X * 16 - 11; g.n.player.y = 14 * 16 - 6;
      g.n.player.facing = 1;
      g.t.doThrow(); g.t.updateShurikens();
      if (weapon === 'star') {
        assert.equal(g.n.level.grid[14][X], '#');
        g.n.player.throwCd = 0; g.t.doThrow(); g.t.updateShurikens();
      }
      assert.equal(g.n.level.grid[14][X], '.', weapon);
      assert.equal(g.n.level.grid[16][X], '#', weapon + ' must leave bedrock');
      if (weapon === 'laser') assert.ok(g.n.shurikens.length, 'laser must pass through broken earth');
    }
  },
  'up and down aim dig without changing world boundaries': function () {
    const g = game(); g.n.goTo(0); const X = softFloor(g);
    g.n.player.x = X * 16 + 3; g.n.player.y = 14 * 16 - 15;
    g.n.input.down = true; g.n.input.digHeld = true; g.tick();
    assert.equal(g.n.level.grid[14][X], '.');
    g.n.input.down = false; g.n.input.up = true;
    g.n.goTo(2);
    g.t.breakBlock(15, 20);
    g.n.player.x = 15 * 16 + 3; g.n.player.y = 20 * 16;
    g.n.input.up = true; g.n.input.digHeld = true; g.tick();
    assert.equal(g.n.level.grid[19][15], '.');
    assert.equal(g.t.breakBlock(15, 0), false);
  },
  'stars chip earth, blasts carve holes and protected blocks survive': function () {
    const g = game(); g.n.goTo(0); const X = softFloor(g);
    assert.equal(g.t.chipBlock(X, 14, 1), false);
    assert.equal(g.n.level.grid[14][X], '#');
    assert.equal(g.t.chipBlock(X, 14, 1), true);
    g.n.goTo(0);
    g.t.doBlast(X * 16 + 8, 14 * 16 + 8, 30, 4);
    assert.equal(g.n.level.grid[14][X], '.');
    assert.equal(g.n.level.grid[17][X], '#', 'hard rock under the earth stays');
    assert.equal(g.t.breakBlock(X, 17), false);
    assert.equal(g.t.breakBlock(0, 14), false);
    g.n.goTo(5);
    const original = g.n.level.grid.map(function (r) { return r.join(''); }).join('\n');
    g.t.doBlast(g.n.boss.x, g.n.boss.y + 30, 60, 4);
    assert.equal(g.n.level.grid.map(function (r) { return r.join(''); }).join('\n'), original);
  },
  'removed checkpoint footing cannot cause a death loop': function () {
    const g = game(); g.n.goTo(0); const X = softFloor(g);
    g.t.safeSpot.x = X * 16 + 3; g.t.safeSpot.y = 14 * 16 - 15;
    g.t.breakBlock(X, 14);
    g.t.respawn();
    assert.equal(g.n.player.x, g.t.spawn.x);
    assert.equal(g.n.player.y, g.t.spawn.y);
  },
  'effects have a fixed particle cap': function () {
    const g = game(); g.n.goTo(0);
    for (let i = 0; i < 50; i++) g.t.doBlast(500, 500, 30, 4);
    assert.ok(g.t.particles.length <= 180);
  },
  'map touch targets and keyboard routes reach levels, code and shop': function () {
    const g = game(); g.key('Space');
    assert.equal(g.n.game.mode, 'worlds');
    assert.equal(g.n.menuHits.filter(function (h) { return h.act === 'world'; }).length, 8);
    g.tap('world', 0); assert.equal(g.n.game.mode, 'levels');
    assert.equal(g.n.menuHits.filter(function (h) { return h.act === 'level'; }).length, 6);
    g.tap('play'); assert.equal(g.n.game.mode, 'story', 'the first level tells the story first');
    g.key('Escape'); g.key('Escape'); assert.equal(g.n.game.mode, 'play');
    g.key('Escape'); g.tap('pause', 2); g.key('Escape');
    assert.equal(g.n.game.mode, 'worlds');
    g.n.menu.wsel = 7; g.key('ArrowRight'); g.key('Enter');
    assert.equal(g.n.game.mode, 'code');
    g.key('Escape'); g.n.menu.wsel = 8; g.key('ArrowRight'); g.key('Enter');
    assert.equal(g.n.game.mode, 'shop');
  },
  'rising head corners nudge by exactly 1-4 px on both sides': function () {
    for (const side of [-1, 1]) {
      for (let clip = 1; clip <= 4; clip++) {
        const g = arena(), p = g.n.player;
        g.n.level.grid[9][10] = '#';
        p.x = side < 0 ? 160 - p.w + clip : 176 - clip;
        p.y = 160; p.vy = -3;
        const x = p.x;
        g.n.input.jumpHeld = true;
        g.t.updatePlayer();
        assert.equal(p.x, x + side * clip, 'side ' + side + ', clip ' + clip);
        assert.ok(p.y < 160 && p.vy < 0, 'the jump must keep rising');
        assert.equal(g.n.level.grid[9][10], '#', 'no terrain is removed');
      }
    }
  },
  'corner nudges cannot pass wide ceilings, walls, floors or world edges': function () {
    for (const side of [-1, 1]) {
      const g = arena(), p = g.n.player;
      g.n.level.grid[9][10] = '#';
      p.x = side < 0 ? 155 : 171; p.y = 160; p.vy = -3;
      const x = p.x;
      g.t.updatePlayer();
      assert.equal(p.x, x, 'a 5 px clip must stop the jump');
      assert.equal(p.y, 160); assert.equal(p.vy, 0);
    }
    for (const setup of ['ceiling', 'edge', 'sidewall', 'fall']) {
      const g = arena(), p = g.n.player;
      p.y = 160; p.vy = -3;
      if (setup === 'edge') {
        g.n.level.grid[9][0] = '#'; p.x = 0;
      } else {
        g.n.level.grid[9][10] = '#'; p.x = 153;
        if (setup === 'ceiling') g.n.level.grid[9][9] = '#';
        if (setup === 'sidewall') g.n.level.grid[10][10] = '#';
        if (setup === 'fall') { p.y = 128; p.vy = 3; }
      }
      const x = p.x;
      g.t.updatePlayer();
      assert.equal(p.x, x, setup);
      assert.equal(p.vy, 0, setup);
    }
    const g = arena();
    g.n.level.grid[9][10] = '#';
    const enemy = { x: 153, y: 158, w: 10, h: 15, vy: -3 };
    g.t.resolveY(enemy);
    assert.equal(enemy.x, 153); assert.equal(enemy.vy, 0, 'enemy physics stay unchanged');
  },
  'held jump uses half gravity only in the narrow apex band': function () {
    for (const held of [false, true]) {
      for (const speed of [-4, -0.8, -0.4, 0.4, 0.8, 7.9]) {
        const g = arena(), p = g.n.player;
        p.vy = speed; g.n.input.jumpHeld = held;
        g.t.updatePlayer();
        const cut = !held && speed < -2 ? 0.35 : 0;
        const gravity = held && Math.abs(speed) < 0.7 ? 0.225 : 0.45;
        assert.ok(Math.abs(p.vy - Math.min(8, speed + cut + gravity)) < 1e-9,
          'held ' + held + ', speed ' + speed + ', got ' + p.vy);
      }
    }
  },
  'floaty top adds time but keeps jump height within 1 px and tap hops unchanged': function () {
    for (const boots of [false, true]) {
      for (const air of [false, true]) {
        for (const held of [false, true]) {
          const g = arena(), p = g.n.player;
          p.onGround = !air; p.jumpsLeft = air ? 1 : 2;
          p.bootT = boots ? 999 : 0;
          g.n.input.jumpHeld = held;
          g.t.doJump();
          const speed = -7.6 * (air ? 0.92 : 1) * (boots ? 1.16 : 1);
          assert.equal(p.vy, speed, 'take-off speed must not change');
          const old = oldFlight(speed, held);
          let rise = 0, frames = 0, apexFrames = 0;
          do {
            if (Math.abs(p.vy) < 0.7) apexFrames++;
            g.t.updatePlayer();
            rise = Math.max(rise, 400 - p.y);
            frames++;
          } while (p.y < 400 && frames < 120);
          assert.ok(Math.abs(rise - old.rise) < 1, JSON.stringify({ boots, air, held, rise, old }));
          if (held) {
            assert.ok(apexFrames >= old.apexFrames + 2, 'held jump must linger at the top');
            assert.ok(frames >= old.frames + 2, 'held jump must stay in the air longer');
          } else {
            assert.equal(frames, old.frames, 'tap timing must stay unchanged');
            assert.ok(Math.abs(rise - old.rise) < 1e-9, 'tap height must stay unchanged');
          }
        }
      }
    }
    const g = arena(), p = g.n.player;
    p.coyote = 6;
    for (let i = 0; i < 5; i++) g.t.updatePlayer();
    assert.equal(p.coyote, 1);
    g.jump();
    assert.ok(p.vy < -7, 'last coyote frame still allows a ground jump');
    const h = arena();
    h.n.player.coyote = 6;
    for (let i = 0; i < 6; i++) h.t.updatePlayer();
    assert.equal(h.n.player.coyote, 0, 'coyote time still expires after six frames');
    h.jump(); assert.ok(h.n.player.vy > 0, 'expired coyote time must not allow a jump');
  },
  'wall kicks reach 3 px on either side by keyboard and touch, but not 4 px': function () {
    for (const touch of [false, true]) {
      for (const side of [-1, 1]) {
        for (const gap of [0, 1, 2, 3, 4]) {
          const g = arena(), p = g.n.player;
          for (const row of g.n.level.grid) row[10] = '#';
          p.x = side > 0 ? 160 - p.w - gap : 176 + gap;
          p.vy = 1; p.facing = side;
          g.n.input[side > 0 ? 'right' : 'left'] = true;
          g.jump(touch);
          if (gap <= 3) {
            assert.ok(p.vy < -6, 'side ' + side + ', gap ' + gap + ', touch ' + touch);
            assert.equal(p.vx, -side * 3);
          } else {
            assert.ok(p.vy > 0, '4 px is out of reach');
          }
        }
      }
    }
    for (const rising of [false, true]) {
      const g = arena(), p = g.n.player;
      for (const row of g.n.level.grid) row[10] = '#';
      p.x = 147; p.vy = rising ? -1 : 1;
      g.n.input.right = rising;
      g.jump();
      assert.ok(p.vy > -2, 'still requires falling and holding towards the wall');
    }
  },
  'wall slides refill an air jump and same-wall kicks remain repeatable': function () {
    for (const touch of [false, true]) {
      for (const side of [-1, 1]) {
        const g = arena(), p = g.n.player;
        for (const row of g.n.level.grid) row[10] = '#';
        g.n.input[side > 0 ? 'right' : 'left'] = true;
        for (let i = 0; i < 4; i++) {
          Object.assign(p, {
            x: side > 0 ? 150 : 176, y: 400, vy: 1, vx: 0,
            wallLock: 0, jumpsLeft: 0
          });
          g.t.updatePlayer();
          assert.equal(p.jumpsLeft, 1, 'every wall slide refills one air jump');
          g.jump(touch);
          assert.ok(p.vy < -6, 'the same wall must allow another kick');
          assert.equal(p.vx, -side * 3);
          assert.equal(p.wallLock, 9);
          assert.equal(p.jumpsLeft, 1, 'wall kicks keep the old spare air jump');
        }
      }
    }
  },
  'lone walls and shafts remain climbable with the old wall-jump rules': function () {
    for (const shaft of [false, true]) {
      const g = arena(), p = g.n.player;
      for (const row of g.n.level.grid) {
        row[10] = '#';
        if (shaft) row[6] = '#';
      }
      p.x = 150; p.y = 600; p.vy = 1;
      let side = 1, kicks = 0, best = p.y;
      for (let frame = 0; frame < 1500 && p.y < 720 && p.y > 100; frame++) {
        g.n.input.right = side > 0; g.n.input.left = side < 0;
        g.n.input.jumpHeld = true;
        const near = side > 0 ? p.x + p.w >= 159 : p.x <= 113;
        if (near && p.vy > 0) {
          g.win.fire('keydown', { code: 'Space' });
        }
        g.t.updatePlayer();
        if (p.wallLock === 9) { kicks++; side = shaft ? -side : 1; }
        best = Math.min(best, p.y);
      }
      assert.ok(kicks >= 6 && best < 300, JSON.stringify({ shaft, kicks, best }));
    }
  },
  'both level solvers keep the old wall-kick and landing model': function () {
    for (const file of ['tools/checklevels.cjs', 'tools/genlevels.cjs']) {
      const code = source(file);
      const solverCode = code.slice(code.indexOf('function makeSolver('), code.indexOf('function analyse('));
      const makeSolver = file === 'tools/checklevels.cjs' && !code.includes('function makeSolver(') ?
        require('../level-rules.js').makeSolver :
        new Function('MAXDX_UP', 'MAXDX_WALL', 'SPRING_RISE', 'SPRING_DX',
          solverCode + '\nreturn makeSolver;')([4, 3, 3, 2], [0, 3, 3, 2], 6, 2);
      const rows = Array.from({ length: 48 }, function () {
        const row = Array(32).fill('.'); row[6] = '#'; row[10] = '#'; return row;
      });
      const solver = makeSolver(rows);
      for (const side of [-1, 1]) {
        const x = side < 0 ? 7 : 9;
        const moves = [];
        solver.moves(x, 30, 1, false, function (nx, ny, next) { moves.push({ nx, ny, next }); });
        const rising = moves.filter(function (m) { return m.ny < 30; });
        assert.ok(rising.length > 0, file + ': wall kicks are available on both sides');
        assert.ok(rising.every(function (m) { return m.next === 1; }),
          file + ': wall landings allow another kick without a side lock');
        assert.ok(moves.some(function (m) { return m.ny > 30 && m.next === 1; }),
          file + ': falling along a wall keeps wall kicks available');
      }
      rows[28][7] = '#';
      const landings = [];
      solver.moves(9, 30, 1, false, function (nx, ny, next) { landings.push({ nx, ny, next }); });
      assert.ok(landings.some(function (m) { return m.nx === 7 && m.ny === 27 && m.next === 0; }),
        file + ': a solid landing returns to ground mode');
    }
  },
  'take-off stretch and speed-scaled landing squash only change drawing': function () {
    for (const touch of [false, true]) {
      const g = arena(), p = g.n.player;
      p.onGround = true; p.jumpsLeft = 2;
      g.jump(touch);
      assert.ok(p.drawScaleX < 1 && p.drawScaleY > 1, 'take-off stretches');
      p.invuln = 0;
      const before = JSON.stringify(p);
      g.draws.length = 0; g.t.drawNinja(p);
      assert.ok(g.draws.some(function (d) { return d[0] === 'scale' && d[1] === p.drawScaleX && d[2] === p.drawScaleY; }),
        'the sprite must use the scale values');
      assert.equal(JSON.stringify(p), before, 'drawing cannot change physics');
      assert.deepEqual(g.draws.filter(function (d) { return d[0] === 'translate'; }), [
        ['translate', Math.round(p.x) + p.w / 2, Math.round(p.y) + p.h],
        ['translate', -Math.round(p.x) - p.w / 2, -Math.round(p.y) - p.h]
      ], 'scale around the feet');
      assert.equal(g.draws[0][0], 'save'); assert.equal(g.draws.at(-1)[0], 'restore');
      for (let i = 0; i < 20; i++) g.t.updatePlayer();
      assert.equal(p.drawScaleX, 1); assert.equal(p.drawScaleY, 1, 'stretch settles quickly');
      assert.equal(p.w, 10); assert.equal(p.h, 15);
    }
    const widths = [];
    for (const impact of [1, 8]) {
      const g = arena(), p = g.n.player;
      g.n.level.grid[26].fill('#');
      p.y = 401; p.vy = impact;
      g.t.updatePlayer();
      assert.ok(p.onGround); assert.equal(p.y, 401); assert.equal(p.vy, 0);
      assert.ok(p.drawScaleX > 1 && p.drawScaleY < 1, 'landing squashes');
      widths.push(p.drawScaleX);
      for (let i = 0; i < 20; i++) g.t.updatePlayer();
      assert.equal(p.drawScaleX, 1); assert.equal(p.drawScaleY, 1);
      assert.equal(p.w, 10); assert.equal(p.h, 15);
    }
    assert.ok(widths[1] > widths[0], 'hard landings squash more');
    for (const kind of ['air', 'wall', 'spring', 'ice']) {
      const g = arena(), p = g.n.player;
      if (kind === 'air') {
        p.jumpsLeft = 1; g.jump();
      } else if (kind === 'wall') {
        for (const row of g.n.level.grid) row[10] = '#';
        p.x = 147; p.vy = 1; g.n.input.right = true; g.jump();
      } else if (kind === 'spring') {
        g.n.level.grid[26].fill('T'); p.y = 401; p.vy = 3; g.t.updatePlayer();
      } else {
        g.n.enemies.push({ x: 112, y: 416, w: 24, h: 16, frozen: 99, alive: true });
        p.y = 400; p.vy = 3; g.t.updatePlayer();
      }
      if (kind === 'ice') {
        assert.ok(p.onGround && p.drawScaleX > 1 && p.drawScaleY < 1, 'ice landing squashes too');
      } else {
        assert.ok(p.vy < 0 && p.drawScaleX < 1 && p.drawScaleY > 1, kind + ' take-off stretches too');
      }
      assert.equal(p.w, 10); assert.equal(p.h, 15, kind + ' keeps its hitbox');
    }
    const g = arena(), p = g.n.player;
    p.drawScaleX = 1.3; p.drawScaleY = 0.7;
    g.t.respawn();
    assert.equal(p.drawScaleX, 1); assert.equal(p.drawScaleY, 1, 'respawn clears the effect');
  },
  'title explains dig and pause for keyboard and touch without clipped text': function () {
    const g = game(); g.tick();
    const texts = g.draws.filter(function (d) { return d[0] === 'text'; });
    const strings = texts.map(function (d) { return d[1]; });
    assert.ok(strings.some(function (s) { return /hold c.*dig.*p or escape.*pause/i.test(s); }), 'keyboard dig and pause');
    assert.ok(strings.some(function (s) { return /hold dig.*dig.*tap pause.*pause/i.test(s); }), 'touch dig and pause');
    for (const d of texts) {
      assert.ok(d[1].length * 5 <= 376, 'hint fits within the canvas: ' + d[1]);
      assert.ok(d[3] >= 0 && d[3] <= 272, 'hint stays on screen');
    }
  }
};

for (const [id, name] of Object.entries(newHeadwear)) {
  tests[name + ' persists, draws in every ninja view and keeps Gold Ninja and its hitbox'] = function () {
    for (const gold of [false, true]) {
      const save = { v: 4, max: 19, best: 700, coins: 230, gems: { 0: 7 }, spentGems: 1,
        buys: { ice: 1, gold: gold ? 1 : 0 }, medals: { 0: 5 } };
      const g = customizer(game(save));
      const progress = g.storage.get('ninjaMasterSaveV2');
      g.previewDraws.length = 0;
      g.choose('headwear', id);
      assert.ok(g.node('customizer-preview').attributes['aria-label'].includes(name));
      assert.equal(g.looks.current().headwear, 'none', 'choosing only changes the draft');
      g.apply();
      const stored = JSON.parse(g.storage.get('ninjaMasterLookV1'));
      assert.deepEqual(stored, { v: 1, suit: 'midnight', headband: 'red', belt: 'red', headwear: id });
      assert.equal(g.storage.get('ninjaMasterSaveV2'), progress);
      const restored = customizer(game(null, { storage: g.storage }));
      assert.equal(restored.looks.current().headwear, id, 'reload accepts the new ID');
      assert.ok(restored.node('customizer-preview').attributes['aria-label'].includes(name));

      const palette = gold ? ['#d9a521', '#9c7212', '#fff3b0'] : ['#3b4570', '#2a3155', '#e8483a'];
      const parts = g.looks.headwear(g.looks.current(), 0, 0, ...palette);
      assert.ok(parts.length >= 4, 'headwear must have its own pixel art');
      const shape = JSON.stringify(parts);
      for (const other of allHeadwear.filter(value => value !== id)) {
        const look = Object.assign({}, g.looks.current(), { headwear: other });
        assert.notEqual(shape, JSON.stringify(g.looks.headwear(look, 0, 0, ...palette)), 'distinct from ' + other);
      }
      function checkDraw(log, dx, dy, view) {
        for (const [x, y, w, h, color] of parts) {
          assert.ok(log.some(d => d[0] === 'rect' && d[1] === color &&
            d[2] === x + dx && d[3] === y + dy && d[4] === w && d[5] === h), view + ' missing headwear part');
        }
      }
      checkDraw(g.previewDraws, 0, 0, 'preview');
      g.close();
      for (const mode of ['title', 'worlds', 'levels', 'play']) {
        if (mode === 'play') { g.n.goTo(0); g.n.player.invuln = 0; }
        else g.t.goMode(mode);
        g.draws.length = 0;
        g.t.render();
        if (mode === 'title') { checkDraw(g.draws, 0, 0, mode); }
        else {
          const origin = g.draws.find((d, i, log) => d[0] === 'translate' &&
            log[i + 1]?.[0] === 'scale' && log[i + 2]?.[0] === 'translate' &&
            log[i + 2][1] === -d[1] && log[i + 2][2] === -d[2]);
          assert.ok(origin, 'ninja scaling uses a foot origin');
          checkDraw(g.draws, origin[1] - 6, origin[2] - 16, mode);
        }
      }
      for (const facing of [-1, 1]) {
        g.n.player.facing = facing;
        const playerBefore = JSON.stringify(g.n.player);
        g.t.drawNinja(g.n.player);
        assert.equal(JSON.stringify(g.n.player), playerBefore);
        assert.equal(g.n.player.w, 10); assert.equal(g.n.player.h, 15);
      }
      if (gold) {
        for (const color of ['#d9a521', '#9c7212', '#f0cf6a', '#fff3b0']) {
          assert.ok(g.draws.some(d => d[0] === 'rect' && d[1] === color), 'keeps gold colour ' + color);
        }
        assert.equal(g.n.owns('gold'), 1);
        const coin = g.t.coins[0]; g.n.player.x = coin.x; g.n.player.y = coin.y;
        const before = g.n.game.runCoins; g.t.updateCoins();
        assert.equal(g.n.game.runCoins - before, 2, 'new headwear keeps double coins');
      }
      assert.equal(g.storage.get('ninjaMasterSaveV2'), progress);
    }
  };
}

/* ---- rescue, power, destruction and two-player checks ---- */
Object.assign(tests, {
  'a cage frees a new ninja with endless shots, full power and a heart': function () {
    const g = game(); g.n.goTo(0);
    assert.ok(g.n.cages.length >= 2, 'a run level holds cages');
    g.n.game.hearts = 3;
    const c = g.n.cages[0]; g.n.player.x = c.x; g.n.player.y = c.y; g.n.player.pow = 0;
    g.n.player.vx = 0; g.n.input.left = g.n.input.right = false;
    g.tick();
    assert.equal(c.open, true);
    assert.notEqual(g.n.player.ninja, 'star');
    assert.equal(g.n.player.weapon, g.n.player.ninja);
    assert.equal(g.n.player.ammo, -1, 'a freed ninja never runs out');
    assert.equal(g.n.player.pow, 3);
    assert.equal(g.n.game.hearts, 4);
    const kind = g.n.player.ninja; g.n.openCage(c);
    assert.equal(g.n.player.ninja, kind, 'an open cage does nothing more');
  },
  'a box weapon runs out and hands back the ninja own weapon': function () {
    const g = game(); g.n.goTo(0); g.n.becomeNinja('laser');
    g.n.giveWeapon('rocket'); g.n.player.ammo = 1; g.n.player.y = 40;
    g.t.doThrow();
    assert.equal(g.n.player.weapon, 'laser');
    assert.equal(g.n.player.ammo, -1);
  },
  'the power move costs one charge and stops at zero': function () {
    const g = game(); g.n.goTo(0); const X = softFloor(g);
    g.n.player.x = X * 16; g.n.player.y = 13 * 16 + 1; g.n.player.facing = 1;
    const x0 = g.n.player.x;
    g.n.pow(); g.tick(4);
    assert.equal(g.n.player.pow, 2);
    assert.ok(g.n.player.x > x0 + 12, 'the star ninja dashes');
    assert.ok(g.n.player.invuln > 0, 'a dash cannot be hurt');
    g.n.player.pow = 0; g.n.player.powCd = 0; g.n.pow(); g.tick();
    assert.equal(g.n.player.pow, 0);
    for (const kind of ['shotgun', 'rocket', 'flame', 'laser', 'boomerang', 'bombs']) {
      const h = game(); h.n.goTo(0); h.n.becomeNinja(kind); h.n.player.y = 40;
      h.n.pow(); h.t.updatePlayer();
      assert.ok(h.n.shurikens.length >= 3, kind + ' power fires many shots');
      assert.equal(h.n.player.pow, 2);
    }
    const f = game({ v: 4, max: 3, best: 0, gems: {}, coins: 0, spentGems: 0, buys: { ice: 1 }, medals: {} });
    f.n.goTo(0); f.n.becomeNinja('ice');
    const foe = f.n.enemies.find(function (e) { return e.alive && e.kind !== 'boss'; });
    f.n.player.x = foe.x - 60; f.n.player.y = foe.y; f.n.cam.x = Math.max(0, foe.x - 150); f.n.cam.y = 0;
    f.n.pow(); f.t.updatePlayer();
    assert.ok(foe.frozen > 0, 'the ice power freezes what is on the screen');
  },
  'a foe in reach gets the sword, not a shot': function () {
    const g = game(); g.n.goTo(0);
    const foe = g.n.enemies.find(function (e) { return e.alive && e.kind === 'zombie'; });
    g.n.player.x = foe.x - 12; g.n.player.y = foe.y; g.n.player.facing = 1;
    const hp = foe.hp; g.t.doThrow();
    assert.equal(g.n.shurikens.length, 0);
    assert.ok(!foe.alive || foe.hp < hp);
    assert.ok(g.n.player.slashT > 0);
    assert.ok(g.n.corpses.length === (foe.alive ? 0 : 1), 'a beaten foe flies off as a body');
  },
  'a checkpoint saves your place for respawn and for a retry': function () {
    const g = game(); g.n.goTo(0);
    const cp = g.n.checkpoints.slice().sort(function (a, b) { return a.sx - b.sx; })[0];
    g.n.game.hearts = 2; g.n.player.pow = 0;
    g.n.player.x = cp.sx; g.n.player.y = cp.sy; g.n.player.vx = 0; g.tick();
    assert.equal(cp.on, true);
    assert.equal(g.n.level.checkpoint.x, cp.sx);
    assert.equal(g.n.game.hearts, 3);
    assert.equal(g.n.player.pow, 3);
    g.t.gameOver(); g.tick(45); g.key('Space');
    assert.equal(g.n.game.mode, 'play');
    assert.equal(g.t.spawn.x, cp.sx, 'a retry starts at the banner');
    assert.equal(g.n.player.ninja, 'star');
    assert.ok(g.n.checkpoints.find(function (c) { return c.sx === cp.sx; }).on);
  },
  'death is quick: back in play in under half a second': function () {
    const g = game(); g.n.goTo(0);
    g.t.killPlayer(); assert.equal(g.n.game.mode, 'dead');
    g.tick(25); assert.equal(g.n.game.mode, 'play');
    assert.equal(g.n.game.hearts, g.n.game.maxHearts - 1);
  },
  'hold jump on a wall to climb it, let go to slide': function () {
    const g = game(); g.n.goTo(0);
    const p = g.n.player; p.x = 0; p.y = 60; p.vy = 2; p.onGround = false;
    g.n.input.left = true; g.n.input.jumpHeld = true; g.t.updatePlayer();
    assert.ok(p.vy < 0, 'the ninja scrambles up');
    const y = p.y; g.t.updatePlayer(); assert.ok(p.y < y);
    g.n.input.jumpHeld = false; p.vy = 2; g.t.updatePlayer();
    assert.ok(p.vy > 0 && p.vy <= 2, 'and slides when jump is let go');
  },
  'a rope bridge holds you up and burns away plank by plank': function () {
    const g = game(); g.n.goTo(0); const grid = g.n.level.grid;
    for (let x = 20; x <= 24; x++) { grid[5][x] = 'w'; }
    assert.equal(g.win.NinjaTerrain.solid('w'), true);
    const s = g.t.makeShot('flame', 22 * 16 + 4, 5 * 16 + 4, 0, 0); g.n.shurikens.push(s);
    g.t.updateShurikens();
    assert.equal(grid[5][22], '.', 'fire burns a plank');
    g.tick(40);
    for (let x = 20; x <= 24; x++) { assert.equal(grid[5][x], '.', 'the fire spreads to plank ' + x); }
  },
  'a fuel tank is a barrel with a bigger bang': function () {
    const H = require('../hazards.js');
    const state = H.create(['.t.', '###'], null);
    assert.equal(state.barrels.length, 1);
    const seen = []; H.arm(state.barrels[0]);
    for (let i = 0; i < 60; i++) H.tick(state, function (x, y, r, d) { seen.push([r, d]); });
    assert.deepEqual(seen, [[H.tankRadius, 5]]);
    assert.ok(H.tankRadius > H.blastRadius);
  },
  'foot soldiers charge when they see you and run from a bang': function () {
    const g = game(); g.n.goTo(0);
    const e = g.n.enemies.find(function (m) { return m.alive && m.kind === 'grunt'; });
    assert.ok(e, 'a run level has foot soldiers');
    assert.equal(e.hp, 1);
    e.dir = -1; g.n.player.x = e.x - 50; g.n.player.y = e.y; g.n.player.invuln = 999;
    g.t.updateEnemies();
    assert.equal(e.alert, true);
    for (let i = 0; i < 30; i++) g.t.updateEnemies();
    assert.ok(Math.abs(e.vx) > 1 || e.x < g.n.player.x + 40, 'it charges after the warning');
    g.t.doBlast(e.x + 60, e.y, 30, 1);
    assert.ok(e.panic > 0);
    assert.equal(e.dir, -1, 'it runs away from the bang');
  },
  'a long drop hurts a walking foe': function () {
    const g = game(); g.n.goTo(0); const X = softFloor(g);
    const e = g.n.enemies.find(function (m) { return m.alive && m.kind === 'zombie'; });
    e.x = X * 16; e.y = 4 * 16; e.vy = 0; e.dir = 1; e.speed = 0; g.n.player.x = 40;
    for (let i = 0; i < 90 && e.alive; i++) g.t.updateEnemies();
    assert.equal(e.alive, false, 'nine tiles is too far for a two-heart foe');
  },
  'the flag starts a kite escape before the next level': function () {
    const g = game(); g.n.goTo(0);
    g.n.player.x = g.n.flag.x; g.n.player.y = g.n.flag.y + 20; g.n.player.vx = 0; g.tick();
    assert.equal(g.n.game.mode, 'clear');
    assert.equal(g.n.game.finale, true);
    const y = g.n.player.y; g.tick(20);
    assert.ok(g.n.player.y < y, 'the ninja flies up');
    assert.equal(g.n.progress.max, 1, 'the win is banked on the first frame');
    g.tick(140);
    assert.equal(g.n.game.mode, 'play');
    assert.equal(g.n.game.level, 1);
  },
  'two ninjas share the level, each with its own keys': function () {
    const g = game(); g.n.setTwo(true); g.n.goTo(0);
    const a = g.n.player, b = g.n.player2;
    assert.ok(b && b !== a && b.two);
    g.tick(20);
    const ax = a.x, bx = b.x;
    g.win.fire('keydown', { code: 'ArrowRight' }); g.tick(10);
    assert.equal(a.x, ax, 'the arrows do not move ninja one');
    assert.ok(b.x > bx + 5, 'the arrows move ninja two');
    g.win.fire('keyup', { code: 'ArrowRight' });
    g.win.fire('keydown', { code: 'KeyD' }); g.tick(10); g.win.fire('keyup', { code: 'KeyD' });
    assert.ok(a.x > ax + 5);
    g.win.fire('keydown', { code: 'KeyK' }); g.tick(); g.win.fire('keyup', { code: 'KeyK' });
    assert.equal(g.n.shurikens.length, 1, 'K is the shoot key of ninja two');
    const hearts = g.n.game.hearts; b.y = g.n.level.pxH + 40; g.tick();
    assert.equal(g.n.game.mode, 'play', 'a fall does not stop a two-ninja game');
    assert.equal(g.n.game.hearts, hearts - 1);
    assert.ok(Math.abs(b.x - a.x) < 20 && b.y < g.n.level.pxH, 'the ninja comes back beside its friend');
    const coin = g.t.coins.find(function (c) { return !c.taken; });
    a.x = 40; a.vx = 0; b.x = coin.x; b.y = coin.y; b.vx = b.vy = 0; b.invuln = 0;
    const got = g.n.game.coinsGot; g.tick();
    assert.ok(g.n.game.coinsGot > got, 'ninja two picks things up');
    const one = game(); one.n.goTo(0);
    assert.equal(one.n.player2, null, 'one ninja by default');
  },
  'the 2 NINJAS button stays hidden on a touch screen until a key is pressed': function () {
    const g = game();
    g.t.render();
    assert.ok(!g.n.menuHits.some(function (h) { return h.act === 'twoP'; }), 'no 2 NINJAS target before a key');
    g.node('game').fire('pointerdown', { clientX: 400, clientY: 262 });
    g.tick();
    assert.ok(!g.n.game.twoP, 'a touch cannot turn on a ninja that has no touch controls');
    g.t.goMode('title');
    g.win.fire('keydown', { code: 'ArrowRight' }); g.tick(); g.win.fire('keyup', { code: 'ArrowRight' });
    g.t.render();
    assert.ok(g.n.menuHits.some(function (h) { return h.act === 'twoP'; }), '2 NINJAS target after a key');
  },
  'key 2 on the title screen turns two ninjas on and off': function () {
    const g = game();
    g.key('Digit2'); assert.equal(g.n.game.twoP, true);
    assert.equal(g.n.game.mode, 'title');
    g.key('Digit2'); assert.equal(g.n.game.twoP, false);
    g.tap('twoP', 0); assert.equal(g.n.game.twoP, true);
    assert.equal(g.n.game.mode, 'title', 'the tap does not start the game');
  },
  'every map letter in the campaign is one the game knows': function () {
    const g = game();
    const known = '.#=^~T%+|/PFoHM*BRkgevcxtwm1234567ZSWVUCIGNYAELOfjKJQDXb89';
    const levels = vm.runInNewContext(source('levels.js') + '; LEVELS');
    levels.forEach(function (l, i) {
      l.rows.join('').split('').forEach(function (ch) { assert.ok(known.indexOf(ch) >= 0, 'level ' + i + ' has ' + ch); });
      g.n.goTo(i);
      assert.equal(g.n.level.grid.some(function (r) { return r.some(function (ch) { return 'cxtmeP'.indexOf(ch) >= 0; }); }),
        false, 'level ' + i + ' turns its things into live objects');
    });
  }
});

Object.assign(tests, {
  'the story plays once before the first level, page by page': function () {
    const g = game(); g.key('Space'); g.tap('world', 0); g.tap('play');
    assert.equal(g.n.game.mode, 'story');
    assert.equal(g.n.story.id, 'intro');
    assert.equal(g.n.story.pages.length, 3);
    g.key('Space'); assert.equal(g.n.story.page, 0, 'a press in the first frames does not skip a page');
    g.tick(14); g.key('Space'); assert.equal(g.n.story.page, 1);
    g.tick(14); g.key('Space'); g.tick(14); g.key('Space');
    assert.equal(g.n.story.id, 'w0', 'the world scene comes next');
    assert.equal(g.n.story.pages[0].who, 'SKULL KING');
    g.tick(14); g.key('Space');
    assert.equal(g.n.game.mode, 'play');
    assert.equal(g.n.game.level, 0);
    assert.deepEqual(JSON.parse(g.storage.get('ninjaMasterStoryV1')), { intro: 1, w0: 1 });
    g.key('Escape'); g.tap('pause', 2); g.tap('play');
    assert.equal(g.n.game.mode, 'play', 'a seen scene does not play again');
  },
  'each world has its own scene, and other levels have none': function () {
    const g = game({ v: 4, max: 47, best: 0, gems: {}, coins: 0, spentGems: 0, buys: {}, medals: {} });
    const bosses = ['SKULL KING', 'FROST GIANT', 'MUMMY LORD', 'FIRE DRAGON', 'SHADOW MASTER', 'STORM BIRD', 'CRYSTAL QUEEN', 'IRON TITAN'];
    g.key('Space');
    for (let w = 1; w < 8; w++) {
      g.tap('world', w); if (g.n.game.mode === 'worlds') g.tap('world', w);
      g.n.menu.level = 0; g.tap('play');
      assert.equal(g.n.game.mode, 'story', 'world ' + (w + 1));
      assert.equal(g.n.story.pages[0].who, bosses[w]);
      g.tick(60);
      g.key('Escape'); assert.equal(g.n.game.mode, 'play');
      assert.equal(g.n.game.level, w * 6);
      g.key('Escape'); g.tap('pause', 2); g.key('Escape');
    }
    g.tap('world', 2); if (g.n.game.mode === 'worlds') g.tap('world', 2);
    g.tap('level', 3); g.tap('play');
    assert.equal(g.n.game.mode, 'play', 'only the first level of a world has a scene');
  },
  'key 3 or a tap on the title screen replays the story': function () {
    const g = game(); g.key('Digit3');
    assert.equal(g.n.game.mode, 'story');
    g.key('Escape'); assert.equal(g.n.game.mode, 'title');
    g.tap('story', 0); assert.equal(g.n.game.mode, 'story');
    for (let i = 0; i < 3; i++) { g.tick(14); g.key('Space'); }
    assert.equal(g.n.game.mode, 'title');
  },
  'the last boss level ends with the story, then the win screen': function () {
    const g = game({ v: 4, max: 47, best: 0, gems: {}, coins: 0, spentGems: 0, buys: {}, medals: {} });
    g.n.goTo(47); g.n.enemies.forEach(function (e) { e.alive = false; });
    g.n.player.x = g.n.flag.x; g.n.player.y = g.n.flag.y + 20; g.tick(); 
    assert.equal(g.n.game.mode, 'clear');
    g.tick(160);
    assert.equal(g.n.game.mode, 'story');
    assert.equal(g.n.story.id, 'end');
    g.tick(14); g.key('Space'); g.tick(14); g.key('Space');
    assert.equal(g.n.game.mode, 'win');
  },
  'a freed ninja has a name and something to say': function () {
    const g = game(); g.n.goTo(0);
    const names = Object.keys(g.n.ninjas).map(function (k) { return g.n.ninjas[k].who; });
    assert.equal(new Set(names).size, 8);
    g.n.openCage(g.n.cages[0]);
    const n = g.n.ninjas[g.n.player.ninja];
    assert.ok(g.t.toasts.some(function (t) { return t.t.indexOf(n.who + ' THE ' + n.name) === 0; }));
    assert.ok(g.t.toasts.some(function (t) { return t.t === '"' + n.says + '"'; }));
  }
});

Object.assign(tests, {
  'the ground has its own look: holes stay dark, plants are only pictures': function () {
    const g = game(); g.n.goTo(0); const X = softFloor(g);
    assert.deepEqual(Object.keys(g.n.level.holes), []);
    const before = JSON.stringify(g.n.level.grid);
    g.n.cam.x = Math.max(0, X * 16 - 150); g.tick();
    assert.equal(JSON.stringify(g.n.level.grid), before, 'drawing does not change the map');
    assert.equal(g.t.breakBlock(X, 14), true);
    assert.equal(g.n.level.holes[X + ':14'], 1, 'a broken block leaves a hole');
    g.n.player.x = 40; g.n.cam.x = Math.max(0, X * 16 - 150); g.t.render();
    const back = g.n.level.pal.fx.back;
    assert.ok(g.draws.some(function (d) { return d[0] === 'rect' && d[1] === back && d[2] === X * 16 && d[3] === 14 * 16; }),
      'the hole shows the dark inside of the hill');
    g.n.goTo(0);
    assert.deepEqual(Object.keys(g.n.level.holes), [], 'a restart mends the ground');
    for (let lv = 0; lv < 48; lv += 6) { g.n.goTo(lv); g.tick(3); }
  }
});

Object.assign(tests, {
  'a ninja climbs a tall wall and gets on top of it': function () {
    for (const side of [1, -1]) {
      const g = arena(), p = g.n.player, grid = g.n.level.grid;
      for (let x = 0; x < 32; x++) grid[30][x] = '#';
      const wx = side > 0 ? 12 : 4;
      for (let y = 21; y < 30; y++) grid[y][wx] = '#';
      p.x = wx * 16 - side * 13 + (side > 0 ? 0 : 6); p.y = 30 * 16 - p.h; p.vx = 0; p.vy = 0; p.onGround = true;
      g.n.input[side > 0 ? 'right' : 'left'] = true;
      g.win.fire('keydown', { code: 'Space' });
      for (let i = 0; i < 260 && !(p.onGround && p.y < 21 * 16); i++) g.t.updatePlayer();
      assert.ok(p.onGround && p.y + p.h <= 21 * 16 + 1, 'on top of a nine-tile wall, side ' + side + ', y ' + p.y);
    }
  }
});

Object.assign(tests, {
  'run levels have hills: the ground is not one flat line': function () {
    const T = require('../terrain.js');
    const levels = vm.runInNewContext(source('levels.js') + '; LEVELS');
    levels.forEach(function (l, i) {
      if (l.kind === 'maze') {
        /* a maze room is a cave now, not a box: rock hangs from its roof */
        let hang = 0;
        for (let x = 1; x < l.rows[0].length - 1; x++) if (x % 15 !== 0 && l.rows[1][x] === '#') hang++;
        assert.ok(hang >= 12, 'maze ' + i + ' has rock on ' + hang + ' roof tiles');
        return;
      }
      assert.equal(l.rows.length, 26, 'level ' + i + ' is taller than one screen');
      if (l.boss) {
        /* the road comes down to the boss, which waits on the low ground */
        const col = l.rows.map(function (r) { return r.search(/[KJQDXb89]/); });
        const by = col.findIndex(function (c) { return c >= 0; });
        const py = l.rows.findIndex(function (r) { return r.indexOf('P') >= 0; });
        assert.equal(by, 22, 'boss ' + i + ' stands on the low ground');
        assert.ok(py < by, 'boss ' + i + ': the start is above the pit');
        return;
      }
      const tops = new Set();
      for (let x = 1; x < l.rows[0].length - 1; x++) {
        let y = l.rows.length;
        while (y > 0 && l.rows[y - 1][x] === '#') y--;
        if (y < l.rows.length) tops.add(y);
      }
      assert.ok(tops.size >= 4, 'level ' + i + ' has ' + tops.size + ' ground heights');
      const all = l.rows.join('');
      assert.ok(all.indexOf('|') >= 0, 'level ' + i + ' has a ladder to a roof');
    });
  },
  'earth is three tiles deep, with hard rock under it': function () {
    const T = require('../terrain.js');
    const rows = ['........', '........', '..##....', '.###....', '####.###', '####.###', '####.###', '####.###', '########'];
    const mask = T.protection(rows, false, 'run');
    const grid = rows.map(function (r) { return r.split(''); });
    assert.equal(T.canBreak(grid, mask, 2, 2), true, 'the top of a hill');
    assert.equal(T.canBreak(grid, mask, 2, 4), true, 'three deep');
    assert.equal(T.canBreak(grid, mask, 2, 5), false, 'four deep is hard rock');
    assert.equal(T.canBreak(grid, mask, 5, 4), true, 'low ground beside the hill');
    assert.equal(T.canBreak(grid, mask, 5, 7), false);
    const hut = ['.....', '.###.', '.#.#.', '.#.#.', '#####', '#####', '#####', '#####', '#####'];
    const hm = T.protection(hut, false, 'run'), hg = hut.map(function (r) { return r.split(''); });
    assert.equal(T.canBreak(hg, hm, 2, 1), true, 'a roof can always break');
    assert.equal(T.canBreak(hg, hm, 2, 4), true);
    assert.equal(T.canBreak(hg, hm, 2, 7), false);
  }
});

let failures = 0;
console.log('Game source: ' + (ref || 'worktree') + ', Node ' + process.version);
for (const [name, test] of Object.entries(tests)) {
  try { test(); console.log('PASS ' + name); }
  catch (err) { failures++; console.error('FAIL ' + name + '\n  ' + err.message); }
}
if (failures) process.exitCode = 1;
else console.log(Object.keys(tests).length + ' game checks pass');
