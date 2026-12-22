/* ============================================================
   MUSIC
   Every tune is made from the short note rows below. There are no sound
   files, so the game stays small and plays with no internet.

   How to read a tune. One letter is half a beat, and '|' is only there to
   help you count: eight letters make one bar.
     0 to 9 = a note of the scale, 0 is the home note
     -      = hold the note before it
     .      = no new note
   'low' is the bass note for each bar, counted from the home note.
   Each tune plays part a, a, b, a and then starts again.
   ============================================================ */

(function (root) {
  'use strict';

  var MINOR5 = [0, 3, 5, 7, 10];
  var MAJOR5 = [0, 2, 4, 7, 9];
  var MINOR = [0, 2, 3, 5, 7, 8, 10];
  var DESERT = [0, 1, 4, 5, 7, 8, 10];
  var NIGHT = [0, 2, 3, 7, 8];

  var SONGS = {
    menu: { bpm: 92, home: 57, scale: MINOR5, wave: 'triangle', bass: 'x...5...', drum: '....h...',
      a: { tune: '0-2-3---|4-3-2---|3-2-0-2-|0-------', low: [0, 0, -4, -2] },
      b: { tune: '5-4-3---|4-3-2---|3-4-5-4-|3-------', low: [-4, -2, 0, 0] } },
    boss: { bpm: 150, home: 52, scale: MINOR, wave: 'square', bass: 'xxoxxxox', drum: 'khshkhsh',
      a: { tune: '0.2.4.2.|0.2.5.4.|0.2.4.7.|6-5-4---', low: [0, 0, 0, -4] },
      b: { tune: '7.7.6.6.|5.5.4.4.|5.5.6.6.|7-------', low: [0, -4, -2, 0] } },
    woods: { bpm: 118, home: 60, scale: MAJOR5, wave: 'square', bass: 'x..x5...', drum: 'k.h.s.h.',
      a: { tune: '0.2.4.2.|3.2.0.2.|4.5.4.2.|3---2---', low: [0, -3, 5, -5] },
      b: { tune: '5.4.5.4.|3---2.3.|4.3.2.1.|0-------', low: [5, 0, -5, 0] } },
    frost: { bpm: 100, home: 62, scale: MINOR5, wave: 'triangle', bass: 'x...o...', drum: 'h...h...',
      a: { tune: '5--4--3-|2--3--0-|5--4--7-|5-------', low: [0, -4, -2, 0] },
      b: { tune: '7--5--4-|5--4--3-|4--3--2-|0-------', low: [-4, -2, 0, 0] } },
    sand: { bpm: 108, home: 57, scale: DESERT, wave: 'square', bass: 'x..x.x..', drum: 'k..hs.h.',
      a: { tune: '0.121.0.|2.343.2.|4.543.2.|1-0-----', low: [0, 0, 1, 0] },
      b: { tune: '7.654.5.|4.323.4.|2.3210..|1-0-----', low: [5, 0, 1, 0] } },
    fire: { bpm: 138, home: 52, scale: MINOR, wave: 'square', bass: 'x.xxo.x.', drum: 'k.h.s.hh',
      a: { tune: '7.7.6.7.|5.5.4.5.|6.6.5.6.|4---2---', low: [0, -4, -2, -5] },
      b: { tune: '2.4.7.4.|2.5.7.5.|1.3.6.3.|4-3-2-1-', low: [0, -4, -2, -5] } },
    dark: { bpm: 112, home: 55, scale: NIGHT, wave: 'square', bass: 'x..x..o.', drum: 'k...s..h',
      a: { tune: '0..2..1.|0..4..3.|5..4..3.|2-1-0---', low: [0, 0, -4, 0] },
      b: { tune: '5.5.4.3.|4.4.3.2.|3.3.2.1.|0-------', low: [0, -4, -5, 0] } },
    sky: { bpm: 126, home: 65, scale: MAJOR5, wave: 'triangle', bass: 'x...5.o.', drum: 'h.h.h.h.',
      a: { tune: '0.2.4.5.|7.5.4.2.|3.5.7.5.|4---3---', low: [0, -3, -7, -5] },
      b: { tune: '7---5.4.|5---4.3.|4---3.2.|1---3---', low: [-7, -5, -3, -5] } },
    cave: { bpm: 92, home: 57, scale: MINOR5, wave: 'sine', bass: 'x.....o.', drum: '...h...h',
      a: { tune: '0...4...|3.2.....|0...5...|4-3-2---', low: [0, -4, -2, 0] },
      b: { tune: '7...5...|4.3.....|2...3...|0-------', low: [-4, -2, 0, 0] } },
    iron: { bpm: 130, home: 50, scale: MINOR, wave: 'square', bass: 'x.x.x.xo', drum: 'k.hks.h.',
      a: { tune: '0.0.4.0.|0.0.5.4.|0.0.6.5.|4-3-2---', low: [0, 0, -4, -2] },
      b: { tune: '7.7.6.5.|4.4.5.4.|3.3.4.3.|2-1-0---', low: [-4, 0, -7, 0] } }
  };
  /* The same order as WORLDS in game.js. */
  var WORLD_SONGS = ['woods', 'frost', 'sand', 'fire', 'dark', 'sky', 'cave', 'iron'];

  var BAR = 8, BARS = 4;
  var LEAD_VOL = 0.034, BASS_VOL = 0.05, HAT_VOL = 0.012, SNARE_VOL = 0.03, KICK_VOL = 0.07;
  var AHEAD = 0.3;

  function pitch(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  /* Turns the rows of one tune into a list of notes for each half beat. */
  function score(name) {
    var s = SONGS[name], steps = [];
    ['a', 'a', 'b', 'a'].forEach(function (part) {
      var tune = s[part].tune.replace(/\|/g, '');
      for (var i = 0; i < BAR * BARS; i++) {
        var notes = [], ch = tune[i], low = s.home - 12 + s[part].low[Math.floor(i / BAR)];
        /* A tablet speaker cannot play the very low notes. */
        if (low < 40) { low += 12; }
        if (ch >= '0' && ch <= '9') {
          var hold = 1;
          while (tune[i + hold] === '-') { hold++; }
          notes.push({ kind: 'lead', len: hold,
            midi: s.home + 12 + s.scale[ch % s.scale.length] + 12 * Math.floor(ch / s.scale.length) });
        }
        var b = s.bass[i % BAR];
        if (b !== '.') { notes.push({ kind: 'bass', len: 1.6, midi: low + (b === 'o' ? 12 : b === '5' ? 7 : 0) }); }
        var d = s.drum[i % BAR];
        if (d !== '.') { notes.push({ kind: d, len: 1 }); }
        steps.push(notes);
      }
    });
    return steps;
  }

  /* The player books notes a moment ahead on the sound clock, so the beat
     stays steady when a frame is late. The game calls tick on every frame. */
  function player() {
    var song = '', steps = [], step = 0, next = 0, bus = null, noise = null;

    function stop(ac) {
      if (bus) {
        var old = bus, t = ac.currentTime;
        old.gain.setValueAtTime(1, t);
        old.gain.linearRampToValueAtTime(0, t + 0.12);
        setTimeout(function () { old.disconnect(); }, 400);
      }
      bus = null;
      song = '';
    }

    function voice(ac, source, vol, t, dur) {
      var g = ac.createGain();
      /* Start quiet. A gain begins at full volume, and a note can start a
         hair before time t, which made a loud click. */
      g.gain.value = 0.0001;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      source.connect(g);
      g.connect(bus);
      source.start(t);
      source.stop(t + dur + 0.02);
    }

    function hiss(ac) {
      if (!noise) {
        noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
        var data = noise.getChannelData(0);
        for (var i = 0; i < data.length; i++) { data[i] = Math.random() * 2 - 1; }
      }
      var src = ac.createBufferSource();
      src.buffer = noise;
      return src;
    }

    function play(ac, note, t, beat) {
      if (note.kind === 'h') { voice(ac, hiss(ac), HAT_VOL, t, 0.04); return; }
      if (note.kind === 's') { voice(ac, hiss(ac), SNARE_VOL, t, 0.12); return; }
      var osc = ac.createOscillator();
      if (note.kind === 'k') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(130, t);
        osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        voice(ac, osc, KICK_VOL, t, 0.14);
        return;
      }
      osc.type = note.kind === 'bass' ? 'triangle' : SONGS[song].wave;
      osc.frequency.setValueAtTime(pitch(note.midi), t);
      /* A square wave sounds much louder than a round one. */
      var vol = note.kind === 'bass' ? BASS_VOL : LEAD_VOL * (osc.type === 'square' ? 0.6 : 1.3);
      voice(ac, osc, vol, t, Math.max(0.09, beat * note.len * 0.95));
    }

    return {
      get song() { return song; },
      /* name '' means silence. */
      tick: function (ac, name) {
        if (!ac) { return; }
        if (name !== song) {
          stop(ac);
          if (!name) { return; }
          song = name;
          steps = score(name);
          step = 0;
          bus = ac.createGain();
          bus.gain.setValueAtTime(1, ac.currentTime);
          bus.connect(ac.destination);
          next = ac.currentTime + 0.05;
        }
        if (!song) { return; }
        var beat = 30 / SONGS[song].bpm;
        /* After a long gap, carry on from here. Never rush to catch up. */
        if (next < ac.currentTime) { next = ac.currentTime + 0.02; }
        while (next < ac.currentTime + AHEAD) {
          for (var i = 0; i < steps[step].length; i++) { play(ac, steps[step][i], next, beat); }
          step = (step + 1) % steps.length;
          next += beat;
        }
      }
    };
  }

  var api = { songs: SONGS, worldSongs: WORLD_SONGS, score: score, player: player };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  else { root.NinjaMusic = api; }
})(typeof window !== 'undefined' ? window : this);
