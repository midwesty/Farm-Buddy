// ================= AUDIO (all synthesized; any sound id can be replaced by a file later) =================
var Audio2 = (function () {
  var A = {}, ctx = null, master, ch = {}, vol = { master: 0.8, music: 0.35, sfx: 0.8, amb: 0.5, ui: 0.6 };
  var ambTimer = null, musicTimer = null, windNode = null, started = false;
  A.files = {}; // id -> AudioBuffer (drop-in replacements, Builder later)
  A.unlock = function () {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); master.connect(ctx.destination);
    ["music", "sfx", "amb", "ui"].forEach(function (k) { ch[k] = ctx.createGain(); ch[k].connect(master); });
    A.setVolumes(vol);
    if (!started) { started = true; startAmbient(); startMusic(); }
  };
  A.setVolumes = function (v) {
    vol = Object.assign(vol, v || {}); if (!ctx) return;
    master.gain.value = vol.master; Object.keys(ch).forEach(function (k) { ch[k].gain.value = vol[k]; });
  };
  function env(g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function osc(type, f, f2, d, peak, dest, t) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); env(g, t, 0.005, d, peak); o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.05);
  }
  function noise(d, dest, t, freq, peak) {
    var len = Math.floor(ctx.sampleRate * d), buf = ctx.createBuffer(1, len, ctx.sampleRate), x = buf.getChannelData(0);
    for (var i = 0; i < len; i++) x[i] = Math.random() * 2 - 1;
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; f.type = "bandpass"; f.frequency.value = freq || 1200; f.Q.value = 0.8;
    env(g, t, 0.01, d, peak || 0.3); s.connect(f); f.connect(g); g.connect(dest); s.start(t);
  }
  A.play = function (id) {
    var s = FB_DATA.sounds[id]; if (!s) return; if (A.onPlay) A.onPlay(id, s);
    if (!ctx) return; var dest = ch[s.ch] || ch.sfx, t = ctx.currentTime;
    if (A.files[id]) { var b = ctx.createBufferSource(); b.buffer = A.files[id]; b.connect(dest); b.start(t); return; }
    switch (s.synth) {
      case "blip": osc("triangle", s.f, s.f2, s.d, 0.25, dest, t); break;
      case "chime": osc("sine", s.f, null, s.d, 0.22, dest, t); if (s.f2) osc("sine", s.f2, null, s.d, 0.16, dest, t + 0.08); break;
      case "thunk": osc("sine", s.f * 2, s.f, s.d, 0.5, dest, t); noise(0.06, dest, t, 600, 0.2); break;
      case "buzz": osc("sawtooth", s.f, s.f * 0.8, s.d, 0.12, dest, t); break;
      case "cluck": for (var i = 0; i < 3; i++) osc("square", s.f * (1 - i * 0.08), s.f * 0.7, 0.06, 0.06, dest, t + i * 0.09); break;
      case "rustle": noise(s.d, dest, t, 3000, 0.15); break;
      case "step": noise(s.d, dest, t, s.f || 900, s.peak || 0.1); break;
      case "pour": noise(s.d, dest, t, 1800, 0.08); noise(s.d * 0.8, dest, t + 0.1, 2600, 0.05); break;
    }
  };
  function startAmbient() {
    // soft wind bed
    var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), x = buf.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; x[i] = last * 3; }
    windNode = ctx.createBufferSource(); windNode.buffer = buf; windNode.loop = true;
    var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500; var g = ctx.createGain(); g.gain.value = 0.25;
    windNode.connect(f); f.connect(g); g.connect(ch.amb); windNode.start();
    (function bird() {
      var t = ctx.currentTime, base = 2200 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4);
      for (var k = 0; k < n; k++) osc("sine", base * (1 + Math.random() * 0.2), base * (0.75 + Math.random() * 0.5), 0.07 + Math.random() * 0.06, 0.05, ch.amb, t + k * 0.13);
      if (A.onPlay && vol.amb > 0 && vol.master > 0) A.onPlay("bird", FB_DATA.sounds.bird);
      ambTimer = setTimeout(bird, 2500 + Math.random() * 6000);
    })();
  }
  function startMusic() {
    // gentle generative pluck: pentatonic, slow, sparse
    var scale = [0, 2, 4, 7, 9, 12, 14, 16], root = 196, step = 0, chord = 0, chords = [0, 5, 3, 4];
    (function tick() {
      var t = ctx.currentTime;
      if (step % 8 === 0) { chord = (chord + 1) % chords.length; var cr = root * Math.pow(2, chords[chord] / 12); osc("triangle", cr / 2, null, 2.4, 0.06, ch.music, t); osc("sine", cr * 0.75, null, 2.4, 0.03, ch.music, t); }
      if (Math.random() < 0.6) { var n = scale[Math.floor(Math.random() * scale.length)] + chords[chord]; osc("triangle", root * 2 * Math.pow(2, n / 12), null, 0.6, 0.05, ch.music, t); }
      step++; musicTimer = setTimeout(tick, 420 + (Math.random() < 0.2 ? 420 : 0));
    })();
  }
  A.loadFile = function (id, arrayBuffer) { if (!ctx) A.unlock(); return ctx.decodeAudioData(arrayBuffer).then(function (b) { A.files[id] = b; }); };
  A.ready = function () { return !!ctx; };
  // ---------- radio: little synthesized stations (swap in real music files later) ----------
  var radio = { st: null, timer: null, next: 0, step: 0, bus: null, level: 1, chord: 0 };
  function mtof(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function note(stn, deg, oct) { var sc = stn.scale, n = sc.length; var o = Math.floor(deg / n); return stn.root + 12 * (oct + o) + sc[((deg % n) + n) % n]; }
  function voice(type, midi, t, d, peak) { var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(mtof(midi), t); env(g, t, 0.01, d, peak); o.connect(g); g.connect(radio.bus); o.start(t); o.stop(t + d + 0.05); }
  function hat(t, peak) { var len = Math.floor(ctx.sampleRate * 0.05), b = ctx.createBuffer(1, len, ctx.sampleRate), x = b.getChannelData(0); for (var i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / len); var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = "highpass"; f.frequency.value = 6000; g.gain.value = peak; s.connect(f); f.connect(g); g.connect(radio.bus); s.start(t); }
  function syllable(t) { var d = 0.08 + Math.random() * 0.12, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(110 + Math.random() * 40, t); f.type = "bandpass"; f.frequency.setValueAtTime(500 + Math.random() * 1500, t); f.Q.value = 4; env(g, t, 0.02, d, 0.05); o.connect(f); f.connect(g); g.connect(radio.bus); o.start(t); o.stop(t + d + 0.05); return d; }
  function radioStep(t) {
    var stn = radio.st, i = radio.step++, beat = 60 / (stn.tempo || 100), p = stn.pattern, r = Math.random;
    if (p === "talk") { var d = syllable(t); radio.next = t + d + (r() < 0.15 ? 0.45 : 0.04); return; }
    var bar = p === "waltz" ? 3 : 4, sub = p === "pluck" || p === "arp" ? 2 : 1, len = beat / sub;
    if (i % (bar * sub * 2) === 0) radio.chord = [0, 3, 4, 0, 5, 3, 4, 4][(i / (bar * sub * 2)) % 8 | 0];
    var c = radio.chord, posInBar = i % (bar * sub);
    if (posInBar % sub === 0) { var b = posInBar / sub; if (b === 0) voice("sine", note(stn, c, -1), t, beat * 0.9, 0.14); else if (p === "swing") voice("sine", note(stn, c + b, -1), t, beat * 0.8, 0.1); }
    if (p === "pluck") voice(stn.wave, note(stn, c + [0, 2, 4, 2, 5, 4, 2, 1][i % 8] + (r() < 0.2 ? 1 : 0), 1), t, len * 1.6, 0.06);
    if (p === "waltz" && posInBar > 0) { voice("triangle", note(stn, c + 2, 0), t, beat * 0.5, 0.04); voice("triangle", note(stn, c + 4, 0), t, beat * 0.5, 0.04); if (r() < 0.5) voice("triangle", note(stn, c + 4 + Math.floor(r() * 3), 1), t, beat, 0.05); }
    if (p === "doo") { if (posInBar === 1 || posInBar === 3) { [0, 2, 4].forEach(function (k) { voice("square", note(stn, c + k, 0), t, beat * 0.4, 0.015); }); } if (r() < 0.6) voice("triangle", note(stn, c + Math.floor(r() * 5), 1), t, beat * 0.9, 0.05); }
    if (p === "swing") { if (r() < 0.45) voice("sine", note(stn, c + Math.floor(r() * 6), 1), t + (posInBar % 2 ? beat * 0.16 : 0), beat * 0.7, 0.05); if (posInBar === 0) [0, 2, 4, 6].forEach(function (k) { voice("sine", note(stn, c + k, 0), t, beat * 3, 0.02); }); }
    if (p === "arp") voice(stn.wave, note(stn, c + [0, 2, 4, 7, 4, 2][i % 6], 1), t, len * 2, 0.05);
    if (p === "lofi") { if (posInBar === 0) [0, 2, 4, 6].forEach(function (k) { voice("sine", note(stn, c + k, 0), t, beat * 3.6, 0.03); }); hat(t + (posInBar % 2 ? beat * 0.12 : 0), 0.05); if (r() < 0.3) voice("sine", note(stn, c + Math.floor(r() * 5), 1), t, beat, 0.04); }
    radio.next = t + len;
  }
  A.radio = function (station) {
    if (radio.timer) { clearInterval(radio.timer); radio.timer = null; }
    if (radio.bus) { try { radio.bus.disconnect(); } catch (e) {} radio.bus = null; }
    radio.st = station || null; if (!station || !ctx) return;
    radio.bus = ctx.createGain(); radio.bus.gain.value = radio.level; radio.bus.connect(ch.music);
    radio.next = ctx.currentTime + 0.1; radio.step = 0;
    radio.timer = setInterval(function () { if (!radio.st || !ctx) return; while (radio.next < ctx.currentTime + 0.3) radioStep(radio.next); }, 100);
    if (A.onPlay) A.onPlay("radio", { cap: "Radio: " + station.name + ", " + station.genre });
  };
  A.radioLevel = function (v) { radio.level = v; if (radio.bus && ctx) radio.bus.gain.setTargetAtTime(v, ctx.currentTime, 0.3); };
  A.radioStation = function () { return radio.st; };
  A.onPlay = null;
  return A;
})();

// ================= STORE (IndexedDB first, localStorage fallback) =================
var Store = (function () {
  var S = {}, dbp = null, DB = "farmbuddy", OS = "saves";
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      try {
        var rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore(OS); };
        rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { rej(rq.error); };
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  function tx(mode, fn) {
    return open().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction(OS, mode), os = t.objectStore(OS), r = fn(os); t.oncomplete = function () { res(r && r.result); }; t.onerror = function () { rej(t.error); }; }); });
  }
  S.mode = "indexeddb";
  S.put = function (key, val) {
    return tx("readwrite", function (os) { return os.put(val, key); }).catch(function () { S.mode = "localstorage"; localStorage.setItem("fb_" + key, JSON.stringify(val)); });
  };
  S.get = function (key) {
    return tx("readonly", function (os) { return os.get(key); }).catch(function () { S.mode = "localstorage"; var v = localStorage.getItem("fb_" + key); return v ? JSON.parse(v) : undefined; });
  };
  S.del = function (key) { return tx("readwrite", function (os) { return os.delete(key); }).catch(function () { localStorage.removeItem("fb_" + key); }); };
  S.keys = function () { return tx("readonly", function (os) { return os.getAllKeys(); }).catch(function () { return Object.keys(localStorage).filter(function (k) { return k.indexOf("fb_") === 0; }).map(function (k) { return k.slice(3); }); }); };
  S.estimate = function () { return (navigator.storage && navigator.storage.estimate) ? navigator.storage.estimate() : Promise.resolve(null); };
  S.persist = function () { return (navigator.storage && navigator.storage.persist) ? navigator.storage.persist() : Promise.resolve(false); };
  S.persisted = function () { return (navigator.storage && navigator.storage.persisted) ? navigator.storage.persisted() : Promise.resolve(false); };
  return S;
})();

// ================= PREFS (per device, not per save: accessibility and layout) =================
var Prefs = (function () {
  var rm = false; try { rm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { }
  var P = {
    textScale: 1, contrast: false, reduceMotion: rm, ink: 1, captions: false, simple: false, camButtons: true, camOpen: false,
    mirror: false, fov: 64, sheetMax: (typeof innerHeight !== "undefined" && innerHeight < 520), collapsed: {}, keys: {}, disclaimerSeen: false
  };
  FB_DATA.keyActions.forEach(function (k) { P.keys[k[0]] = k[2]; });
  P.load = function () {
    return Store.get("prefs").then(function (v) { if (v) Object.keys(v).forEach(function (k) { if (typeof P[k] !== "function") P[k] = v[k]; }); FB_DATA.keyActions.forEach(function (k) { if (!P.keys[k[0]]) P.keys[k[0]] = k[2]; }); }).catch(function () { });
  };
  P.save = function () { var o = {}; Object.keys(P).forEach(function (k) { if (typeof P[k] !== "function") o[k] = P[k]; }); return Store.put("prefs", o).catch(function () { }); };
  return P;
})();
