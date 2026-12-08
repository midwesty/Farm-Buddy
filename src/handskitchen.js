// ================= FARM BUDDY HANDS-ON KITCHEN =================
// Build 7b: put up a batch yourself, one station at a time. The stations come from the batch's
// real steps: wash, prep (shuck corn, shell peas, snap beans, peel, cut), blanch and count the
// minutes, fill jars to the headspace line, wipe rims and set lids, then keep the canner at a
// rolling boil or the right pressure. No timers: every step is turn by turn. If the pressure drops
// you bring it back up and restart the timing, just like the tested guides say.
(function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var H = isNode ? require("./handson.js") : window.Hands, L = isNode ? require("./life.js") : window.Life;
  var D = isNode ? global.FB_DATA : window.FB_DATA, S = isNode ? require("./sim.js") : window.Sim, _ = L._;
  var baseHandles = H.handles, baseMake = H.make, baseFinish = H.finish; H._baseFinish = baseFinish;
  H.handles = function (type) { return type === "preserve" || type === "fish" || type === "splitwood" || type === "milk" || baseHandles(type); };
  function prepVerb(crop) { return { corn: "Shuck", sweetcorn: "Shuck", peas: "Shell", greenbean: "Snap", tomato: "Peel and cut", apple: "Core and slice", peach: "Peel and slice" }[crop] || "Cut"; }
  function cellsN(n, label, kind) { var out = []; for (var i = 0; i < n; i++) out.push({ id: i, good: true, done: false, label: label + " " + (i + 1), kind: kind || "tap", color: "#d9c4a0" }); return out; }
  H.make = function (st, t, rng) {
    if (t.type !== "preserve") return (H.makeMore && H.makeMore(st, t, rng)) || baseMake(st, t, rng);
    var r = rng || function () { return _.rng(st); }, p = t.plan || {}, o = p.out || {}, c = D.crops[p.crop] || { name: p.label || "food" }, cn = (c.name || "food").toLowerCase(), stages = [];
    var steps = (p.steps && p.steps.length ? p.steps : null) || (S.planBatch(st, p.crop, p.lbs, p.method, {}).steps) || [];
    var head = ""; steps.forEach(function (x) { var mm = /leaving (.+?) headspace/.exec(x.name); if (mm) head = mm[1]; });
    var jars = Math.min(8, o.jars || 0), bags = Math.min(8, o.contN || 0);
    steps.forEach(function (s) {
      var n = s.name;
      if (/^\(No jar lifter/.test(n)) return;
      if (/^Wash|Rinse|Brush/.test(n)) stages.push({ kind: "tap", title: "Wash", goal: "Rinse each one clean. Dirt carries the bacteria you're trying to keep out.", verb: "Rinse", cells: cellsN(6, "Rinse " + cn) });
      else if (/Blanch/.test(n)) stages.push({ kind: "count", title: "Blanch", goal: "Count the minutes in boiling water, then lift them out. The tested time for " + cn + " is " + (c.blanch || 3) + " minutes.", target: c.blanch || 3, at: 0 });
      else if (/^Fill .* jars/.test(n)) { if (/add acid/.test(n)) stages.push({ kind: "tap", title: "Add the acid", goal: "Add bottled lemon juice or citric acid to each jar. It's part of the tested recipe, not optional.", verb: "Add acid to", cells: cellsN(Math.max(1, jars), "Jar") });
        stages.push({ kind: "fill", title: "Fill the jars", goal: "Fill each jar to the headspace line (" + (head || "the line") + "), no higher.", cells: cellsN(Math.max(1, jars), "Jar", "jar").map(function (x) { x.need = 3; return x; }) }); }
      else if (/Wipe the rims/.test(n)) stages.push({ kind: "tap", title: "Rims and lids", goal: "Wipe each rim clean, center the lid, ring on fingertip-tight.", verb: "Lid", cells: cellsN(Math.max(1, jars), "Jar") });
      else if (/^Process/.test(n)) { var pc = !!(o.psi); stages.push({ kind: "dial", title: pc ? "Hold the pressure" : "Keep the boil going", goal: pc ? "Keep the gauge between " + o.psi + " and " + (o.psi + 2) + " lb. If it drops below, bring it back up and restart the timing." : "Keep a full rolling boil over the jars the whole time. If it stops boiling, bring it back and restart the timing.", pc: pc, lo: pc ? o.psi : 8, hi: pc ? o.psi + 2 : 10, v: pc ? o.psi - 1 : 7, ok: 0, need: 6, drops: 0, rounds: 0, log: [] }); }
      else if (/Pack, press out air|seal .* bag/.test(n)) stages.push({ kind: "tap", title: "Pack it", goal: "Press the air out, seal and label each one.", verb: "Pack", cells: cellsN(Math.max(1, bags || 3), "Package") });
      else if (/Trim|cut|Slice|Quarter|Dip|Peel|Core|Shuck|Shell|Snap|Sort|Cook|Mix|Rub/i.test(n) && !/Heat the jars|Bring water/.test(n)) {
        if (!stages.some(function (x) { return x.prep; })) stages.push({ kind: "tap", prep: true, title: prepVerb(p.crop), goal: n + ".", verb: prepVerb(p.crop), cells: cellsN(8, prepVerb(p.crop) + " " + cn) });
      }
    });
    if (!stages.length) stages.push({ kind: "tap", title: "Get it ready", goal: "Prep and put it away.", verb: "Prep", cells: cellsN(6, "Prep " + cn) });
    return { type: "preserve", multi: true, title: "Put up " + (p.label || cn).toLowerCase(), stages: stages, si: 0, wrong: 0 };
  };
  // ---------- one stage at a time ----------
  H.stage = function (g) { return g.stages[g.si]; };
  H.stageDone = function (s) {
    if (s.kind === "tap" || s.kind === "fill") return s.cells.every(function (c) { return c.done; });
    if (s.kind === "count") return !!s.lifted;
    if (s.kind === "pick") return s.cells.some(function (c) { return c.done; });
    if (s.kind === "alt") return s.got >= s.need;
    if (s.kind === "bite") return !!s.hooked;
    return s.ok >= s.need || s.rounds >= 24;
  };
  H.act = function (g, a) {
    var s = H.stage(g); if (!s) return { msg: "" };
    if (s.kind === "pick") { var pc0 = s.cells[+a]; if (!pc0 || s.cells.some(function (x) { return x.done; })) return { msg: "" }; pc0.done = true; s.choice = pc0; if (!pc0.good) g.wrong++; return { ok: pc0.good, msg: pc0.good ? "Good spot" : "Not the best spot right now" }; }
    if (s.kind === "alt") { if (a === s.last) { g.wrong += 0.5; return { ok: false, msg: s.wrongMsg || "Same move twice: find the rhythm" }; } s.last = a; s.got++; return { ok: true, msg: s.got + " of " + s.need }; }
    if (s.kind === "bite") {
      if (a === "wait") { s.waits++; if (!s.biting && _r() < (s.chance || 0.3) + s.waits * 0.04) { s.biting = true; return { ok: true, msg: "The bobber dips! Set the hook now." }; } if (s.biting) { s.biting = false; s.missed++; return { ok: false, msg: "Too slow, it let go. Wait for the next one." }; } return { ok: true, msg: "Waiting… the bobber sits still" }; }
      if (s.biting) { s.hooked = true; return { ok: true, msg: "Hooked!" }; } g.wrong += 0.5; s.waits = Math.max(0, s.waits - 2); return { ok: false, msg: "Too early: you pulled it out of the water. Cast again and wait." };
    }
    if (s.kind === "tap") { var c = s.cells[+a]; if (!c || c.done) return { msg: "Already done" }; c.done = true; return { ok: true, msg: s.verb + ": done" }; }
    if (s.kind === "fill") {
      var j = s.cells[+a]; if (!j) return { msg: "" };
      if (j.done) { j.over = true; g.wrong++; return { ok: false, msg: "Too full: not enough headspace, it may not seal" }; }
      j.need--; if (j.need <= 0) { j.done = true; return { ok: true, msg: "Right at the line" }; } return { ok: true, msg: "Keep going" };
    }
    if (s.kind === "count") {
      if (a === "wait") { s.at++; return { ok: true, msg: s.at + " minute" + (s.at > 1 ? "s" : "") + " in the pot" }; }
      s.lifted = true; var off = Math.abs(s.at - s.target); if (off) g.wrong += Math.min(2, off);
      return { ok: !off, msg: off ? (s.at < s.target ? "A little early: the enzymes aren't fully stopped" : "A little long: they'll be softer") : "Right on time. Into the ice water." };
    }
    if (s.kind === "dial") {
      s.rounds++; var drift = (_r() - 0.5) * 1.2, d = a === "up" ? 1.4 : a === "down" ? -1.4 : 0; s.v = Math.round((s.v + d + drift) * 10) / 10;
      if (s.reel) { if (s.v > s.hi + 2) { s.snapped = true; s.ok = s.need; g.wrong += 2; return { ok: false, msg: "Snap! Too much pull and the line broke." }; } if (s.v < s.lo - 2) { s.ok = Math.max(0, s.ok - 1); return { ok: false, msg: "Slack line: it's shaking the hook. Reel in." }; } if (s.v >= s.lo) s.ok++; return { ok: true, msg: "Line tension " + s.v + ". " + Math.min(s.ok, s.need) + " of " + s.need + " turns in" }; }
      if (s.v < s.lo) { if (s.ok > 0) { s.drops++; g.wrong++; } s.ok = 0; return { ok: false, msg: (s.pc ? "Gauge at " + s.v + " lb: below " + s.lo + ". Bring it back up; the timing starts over." : "The boil stopped. Bring it back; the timing starts over.") }; }
      if (s.v > s.hi + 3) { g.wrong++; s.v = s.hi + 1; return { ok: false, msg: s.pc ? "Way too high: jars can lose liquid. Ease off the heat." : "Boiling over. Ease off a little." }; }
      if (s.v <= s.hi + 0.5) s.ok++; return { ok: true, msg: (s.pc ? "Gauge at " + s.v + " lb. " : (s.v >= s.lo ? "Rolling boil. " : "")) + Math.min(s.ok, s.need) + " of " + s.need + " steady" };
    }
    return { msg: "" };
  };
  var _rng = Math.random; function _r() { return _rng(); }
  H.setRng = function (f) { _rng = f; };
  H.hint = function (g) {
    var s = H.stage(g); if (!s) return null;
    if (s.kind === "tap") { var c = s.cells.find(function (x) { return !x.done; }); return c ? String(c.id) : null; }
    if (s.kind === "fill") { var j = s.cells.find(function (x) { return !x.done; }); return j ? String(j.id) : null; }
    if (s.kind === "count") return s.at < s.target ? "wait" : "lift";
    if (s.kind === "pick") { var gc = s.cells.find(function (x) { return x.good; }) || s.cells[0]; return String(gc.id); }
    if (s.kind === "alt") return s.last === s.opts[0][0] ? s.opts[1][0] : s.opts[0][0];
    if (s.kind === "bite") return s.biting ? "hook" : "wait";
    if (s.kind === "dial") return s.v < s.lo + 0.4 ? "up" : s.v > s.hi - 0.4 ? "down" : "hold";
    return null;
  };
  H.nextStage = function (g) { if (H.stageDone(H.stage(g))) g.si++; return g.si >= g.stages.length; };
  var baseScore = H.score;
  H.score = function (g) {
    if (!g.multi) return baseScore(g);
    var drops = g.stages.reduce(function (a, s) { return a + (s.drops || 0); }, 0), skipped = g.stages.slice(g.si).length;
    return Math.max(0, Math.min(1, 1 - g.wrong * 0.08 - skipped * 0.15 - drops * 0.05));
  };
  H.finish = function (st, m, t, g) {
    if (t.type !== "preserve") return (H.finishMore || baseFinish)(st, m, t, g);
    var acc = H.score(g), o = t.plan && t.plan.out, drops = g.stages.reduce(function (a, s) { return a + (s.drops || 0); }, 0), bonus = Math.round(3 + 7 * acc);
    if (o) { o.quality = Math.min(100, (o.quality || 85) + bonus); if (o.sealFail != null) o.sealFail = o.sealFail * (1 - 0.6 * acc) + (g.stages.some(function (s) { return s.cells && s.cells.some(function (c) { return c.over; }); }) ? 0.05 : 0); }
    var r = L.doTask(st, m, t, 1 - (0.05 + 0.1 * acc) + 0.05 * drops); if (!r.ok) return r;
    m.xp.preserving = (m.xp.preserving || 0) + r.mins * 0.5 * (0.5 + acc); _.mood(st, m, "handsOn");
    return { ok: true, evs: r.evs, mins: r.mins, acc: acc, bonus: bonus, drops: drops };
  };
  if (isNode) { module.exports = H; return; }

  // ---------- browser: the stations ----------
  var App = window.App, Cmd = App.Cmd, cur = null;
  function esc(s) { return App.esc(s); }
  var baseStart = H.start;
  H.start = function (t, m) {
    var g = H.make(App.st, t); if (!g.multi) return baseStart(t, m);
    cur = { t: t.id, m: m.id, g: g, msg: "", cropId: t.plan && t.plan.crop }; render();
  };
  function render() {
    var g = cur.g, s = H.stage(g), one = !!Prefs.oneButton, n = g.stages.length, h = "<h2>" + esc(g.title) + "</h2>";
    h += '<p class="muted">Station ' + (g.si + 1) + " of " + n + ": <b>" + esc(s.title) + "</b>. " + esc(s.goal) + "</p>";
    if (one) h += '<div class="row"><button class="btn pri" data-cmd="hkNext">Do the next right thing</button></div>';
    if (s.kind === "pick") h += '<div class="hgrid" role="group" aria-label="' + esc(s.title) + '">' + s.cells.map(function (c) { return '<button class="hcell' + (c.done ? " done" : "") + '" data-cmd="hkAct" data-arg="' + c.id + '" aria-label="' + esc(c.label) + '" style="--c:' + (c.color || "#5f9ac0") + '"><span aria-hidden="true">' + (c.sym || "◎") + "</span></button>"; }).join("") + "</div>";
    if (s.kind === "alt") h += '<div class="bar" role="meter" aria-label="Progress" aria-valuemin="0" aria-valuemax="' + s.need + '" aria-valuenow="' + s.got + '"><i style="width:' + Math.round(s.got / s.need * 100) + '%;background:var(--green)"></i></div><div class="row">' + s.opts.map(function (o) { return '<button class="btn" data-cmd="hkAct" data-arg="' + o[0] + '">' + esc(o[1]) + "</button>"; }).join("") + "</div>";
    if (s.kind === "bite") h += '<p class="note">' + (s.biting ? "🎣 The bobber is dipping!" : "The bobber floats.") + '</p><div class="row"><button class="btn" data-cmd="hkAct" data-arg="wait"' + (s.hooked ? " disabled" : "") + '>Wait</button><button class="btn pri" data-cmd="hkAct" data-arg="hook"' + (s.hooked ? " disabled" : "") + ">Set the hook</button></div>";
    if (s.kind === "tap" || s.kind === "fill") h += '<div class="hgrid" role="group" aria-label="' + esc(s.title) + '">' + s.cells.map(function (c) {
      var lab = s.kind === "fill" ? c.label + (c.over ? ": overfilled" : c.done ? ": filled to the line" : ": needs " + c.need + " more scoops") : c.label + (c.done ? " (done)" : "");
      var sym = s.kind === "fill" ? (c.over ? "⚠" : c.done ? "✓" : "◌") : c.done ? "✓" : "•";
      return '<button class="hcell' + (c.done && s.kind !== "fill" ? " done" : "") + '" data-cmd="hkAct" data-arg="' + c.id + '" aria-label="' + esc(lab) + '"' + (c.done && s.kind === "tap" ? " disabled" : "") + ' style="--c:' + (s.kind === "fill" ? (c.done ? "#d94a36" : ["#f3ead8", "#f0c8b8", "#e8907a"][3 - Math.max(1, c.need)] || "#f3ead8") : "#d9c4a0") + '"><span aria-hidden="true">' + sym + "</span></button>";
    }).join("") + "</div>";
    if (s.kind === "count") h += '<p class="note" role="status">' + s.at + " minute" + (s.at === 1 ? "" : "s") + ' in the boiling water.</p><div class="row"><button class="btn" data-cmd="hkAct" data-arg="wait"' + (s.lifted ? " disabled" : "") + '>Wait another minute</button><button class="btn pri" data-cmd="hkAct" data-arg="lift"' + (s.lifted ? " disabled" : "") + ">Lift them out now</button></div>";
    if (s.kind === "dial") { var pct = Math.max(0, Math.min(100, (s.v - (s.lo - 4)) / ((s.hi + 4) - (s.lo - 4)) * 100));
      if (s.reel) { h += '<div class="bar" role="meter" aria-label="Line tension" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><i style="width:' + pct + "%;background:" + (s.v > s.hi ? "var(--red)" : s.v < s.lo ? "var(--sky)" : "var(--green)") + '"></i></div><p class="note">Tension ' + s.v + " (keep it " + s.lo + "–" + s.hi + ") · " + Math.min(s.ok, s.need) + " of " + s.need + ' turns</p><div class="row"><button class="btn" data-cmd="hkAct" data-arg="up">Reel hard</button><button class="btn" data-cmd="hkAct" data-arg="hold">Reel steady</button><button class="btn" data-cmd="hkAct" data-arg="down">Let line out</button></div>'; } else
      h += '<div class="bar" role="meter" aria-label="' + (s.pc ? "Pressure gauge" : "Boil") + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><i style="width:' + pct + "%;background:" + (s.v < s.lo ? "var(--sky)" : s.v > s.hi + 0.5 ? "var(--red)" : "var(--green)") + '"></i></div>' +
        '<p class="note">' + (s.pc ? "Gauge: " + s.v + " lb (aim for " + s.lo + "–" + s.hi + ")" : s.v < s.lo ? "Simmering, not boiling" : s.v > s.hi + 0.5 ? "Boiling hard" : "Rolling boil") + " · steady " + Math.min(s.ok, s.need) + " of " + s.need + "</p>" +
        '<div class="row"><button class="btn" data-cmd="hkAct" data-arg="up">Heat up</button><button class="btn" data-cmd="hkAct" data-arg="hold">Hold steady</button><button class="btn" data-cmd="hkAct" data-arg="down">Heat down</button></div>'; }
    var fin = H.stageDone(s);
    h += '<p role="status" aria-live="polite" class="note">' + esc(cur.msg || "") + "</p>";
    h += '<div class="row">' + (fin ? '<button class="btn pri" data-cmd="hkStage">' + (g.si + 1 >= n ? "Finish the batch" : "Next station") + "</button>" : '<button class="btn" data-cmd="hkStage">Skip ahead</button>') + '<button class="btn" data-cmd="hkQuick">Let me do it quick instead</button></div>';
    App.modal(h); station(g);
    var f = document.querySelector(fin ? '[data-cmd="hkStage"]' : one ? '[data-cmd="hkNext"]' : '.hcell:not([disabled]),[data-cmd="hkAct"]:not([disabled])'); if (f) setTimeout(function () { f.focus(); }, 30);
  }
  // ---------- station mode: in first person the batch happens at your real sink, counter and stove ----------
  var props = null, saved = null, steamT = 0;
  function appliance(st, kinds) { return st.objects.find(function (o) { return o.in && kinds.indexOf(o.type) >= 0; }); }
  function station(g) {
    var fp = window.R && R.view === "fp" && g.type === "preserve", modal = document.getElementById("modal");
    modal.classList.toggle("station", !!fp); if (!fp) return;
    var s = App.st, sg = H.stage(g), kind = sg.kind === "dial" || sg.kind === "count" ? "stove" : /Wash/.test(sg.title) ? "sink" : "counter";
    var o = kind === "stove" ? appliance(s, ["range"]) : kind === "sink" ? appliance(s, ["sink2", "sink1", "utilsink"]) : appliance(s, ["counter", "island"]) || appliance(s, ["range"]);
    if (!o) return; var w = R.cam.walk; if (!saved) saved = { x: w.x, z: w.z, yaw: w.yaw, pitch: w.pitch };
    var r = -(o.rot || 0) * Math.PI / 180, fx = Math.sin(r), fz = Math.cos(r), d = Sim.dims(o);
    cur.aim = { x: o.x + fx * (d.d / 2 + 4.2), z: o.z + fz * (d.d / 2 + 4.2), yaw: Math.atan2(-fx, -fz), pitch: -0.28 };
    // props on the counter: produce waiting, jars filling, a pot on the stove
    var counter = appliance(s, ["counter", "island"]) || o, range = appliance(s, ["range"]);
    if (!props) { props = new THREE.Group(); R.scene.add(props); }
    while (props.children.length) props.remove(props.children[0]);
    var P = R.P, G2 = R.G, crop = D.crops[cur.cropId] || {}, col = parseInt(String(crop.color || "#d94a36").replace("#", ""), 16);
    var cr = -(counter.rot || 0) * Math.PI / 180, cx = Math.sin(cr), cz = Math.cos(cr), side = { x: Math.cos(cr), z: -Math.sin(cr) };
    var pg = new THREE.Group(); pg.position.set(counter.x + cx * 0.2, 3.05, counter.z + cz * 0.2); props.add(pg);
    var prep = g.stages.find(function (x) { return x.prep; }), left = prep ? prep.cells.filter(function (c) { return !c.done; }).length : 0;
    for (var i = 0; i < left; i++) P(pg, G2.sph(0.17, 6), col, side.x * (-0.9 + (i % 4) * 0.25), 0.17 + Math.floor(i / 4) * 0.2, side.z * (-0.9 + (i % 4) * 0.25), { ol: false });
    var fill = g.stages.find(function (x) { return x.kind === "fill"; });
    if (fill) fill.cells.forEach(function (c, k) {
      var jx = side.x * (0.3 + k * 0.32), jz = side.z * (0.3 + k * 0.32), lvl = c.done ? 1 : (3 - c.need) / 3;
      var glass = new THREE.Mesh(G2.cyl(0.13, 0.13, 0.5, 10), new THREE.MeshBasicMaterial({ color: 0xdff0f0, transparent: true, opacity: 0.35, depthWrite: false })); glass.position.set(jx, 0.25, jz); pg.add(glass);
      if (lvl > 0) P(pg, G2.cyl(0.12, 0.12, 0.46 * lvl, 10), c.over ? 0xd94a36 : col, jx, 0.02 + 0.23 * lvl, jz, { ol: false });
      if (g.stages.find(function (x) { return /Rims/.test(x.title); }) && H.stageDone(g.stages.find(function (x) { return /Rims/.test(x.title); }))) P(pg, G2.cyl(0.14, 0.14, 0.05, 10), 0xc9a36b, jx, 0.52, jz, { ol: false });
    });
    if (range) { var rr = -(range.rot || 0) * Math.PI / 180, pot = new THREE.Group(); pot.position.set(range.x + Math.sin(rr) * 0.1, 3.0, range.z + Math.cos(rr) * 0.1); props.add(pot);
      var big = !!g.stages.find(function (x) { return x.kind === "dial"; }); P(pot, G2.cyl(big ? 0.6 : 0.45, big ? 0.55 : 0.42, big ? 1.0 : 0.6, 14), big && g.stages.find(function (x) { return x.pc; }) ? 0x9aa0a4 : 0x3a3a3a, 0, big ? 0.5 : 0.3, 0);
      if (g.stages.find(function (x) { return x.pc; })) { P(pot, G2.cyl(0.12, 0.12, 0.05, 12), 0xf7f7f2, 0.25, 1.05, 0.2, { rx: -0.6 }); }
      pot.userData.steam = sg.kind === "dial" || sg.kind === "count"; props.userData.pot = pot; }
  }
  App._hkCur = function () { return cur; };
  var camT = 0;
  (function camLoop(now) {
    requestAnimationFrame(camLoop); var cdt = Math.min(0.25, ((now || 0) - camT) / 1000) || 0.016; camT = now || 0;
    if (!cur || !cur.aim || !document.getElementById("modal").classList.contains("station")) return;
    var w = R.cam.walk, a = cur.aim, k = 1 - Math.exp(-cdt * 5); w.x += (a.x - w.x) * k; w.z += (a.z - w.z) * k; var dy = a.yaw - w.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; w.yaw += dy * k; w.pitch += (a.pitch - w.pitch) * k;
    var pot = props && props.userData.pot; steamT -= 1 / 60;
    if (pot && pot.userData.steam && steamT <= 0 && !Prefs.reduceMotion) { steamT = 0.25; var pf = new THREE.Mesh(R.G.sph(0.18, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false })); pf.position.set(pot.position.x + (Math.random() - 0.5) * 0.3, pot.position.y + 1.1, pot.position.z); pf.userData.t = 0; R.scene.add(pf); (function rise() { pf.userData.t += 1 / 60; pf.position.y += 0.03; pf.scale.multiplyScalar(1.01); pf.material.opacity = Math.max(0, 0.7 - pf.userData.t * 0.6); if (pf.userData.t < 1.2) requestAnimationFrame(rise); else R.scene.remove(pf); })(); }
  })();
  new MutationObserver(function () { var md = document.getElementById("modal"); if (!md.classList.contains("open") && (props || saved)) stationEnd(); }).observe(document.getElementById("modal"), { attributes: true, attributeFilter: ["class"] });
  function stationEnd() { document.getElementById("modal").classList.remove("station"); if (props) { R.scene.remove(props); props = null; } if (saved && window.R) { var w = R.cam.walk; w.x = saved.x; w.z = saved.z; w.yaw = saved.yaw; w.pitch = saved.pitch; } saved = null; }
  function finish() {
    var s = App.st, t = s.tasks.find(function (x) { return x.id === cur.t; }), m = Life.person(s, cur.m), g = cur.g; cur = null; stationEnd(); App.closeModal(); if (!t || !m) return;
    var r = H.finish(s, m, t, g); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "hk" }); return; }
    if (App.Career) App.Career.handle(r.evs);
    if (r.msg) { App.Toast.show(r.msg, { type: "good", key: "hk" }); App.changed({}); return; }
    App.Toast.show("Batch done by hand in " + r.mins + " min. Quality +" + r.bonus + (r.drops ? ". You restarted the timing " + r.drops + " time" + (r.drops > 1 ? "s" : "") + ", which is exactly right when it drops." : ".") + (r.acc >= 0.9 ? " Textbook." : ""), { type: "good", key: "hk" }); App.changed({});
  }
  Object.assign(Cmd, {
    hkAct: function (a) { if (!cur) return; var r = H.act(cur.g, a); cur.msg = r.msg; if (window.Audio2) Audio2.play(r.ok === false ? "error" : "ui_tap"); render(); },
    hkNext: function () { if (!cur) return; var h = H.hint(cur.g); if (h == null || H.stageDone(H.stage(cur.g))) { Cmd.hkStage(); return; } Cmd.hkAct(h); },
    hkStage: function () { if (!cur) return; var g = cur.g, s = H.stage(g); if (!H.stageDone(s)) { g.si++; } else g.si++; cur.msg = ""; if (g.si >= g.stages.length) finish(); else render(); },
    hkQuick: function () { var s = App.st, t = cur && s.tasks.find(function (x) { return x.id === cur.t; }), m = cur && Life.person(s, cur.m); cur = null; stationEnd(); App.closeModal(); if (t && m) App.Career.quickJob(t, m); }
  });
  // the Kitchen panel: batches waiting, done by hand
  var origK = App.SHEETS.kitchen;
  App.SHEETS.kitchen = function () {
    var r = origK(), s = App.st; if (!s || s.mode !== "career") return r;
    var wait = s.tasks.filter(function (t) { return t.type === "preserve" && !t.done; }), me = Life.person(s, s.controlled);
    if (!wait.length || !me) return r;
    var add = "<h3>Batches waiting</h3>" + wait.map(function (t) { return '<div class="row"><span style="flex:1">' + esc(t.plan.label || "Batch") + " · " + Math.round(t.left) + ' min</span><button class="btn sm pri" data-cmd="hkStart" data-arg="' + t.id + '">' + esc(me.name) + " does it by hand</button></div>"; }).join("");
    r.html = add + r.html; return r;
  };
  Cmd.hkStart = function (id) { var s = App.st, t = s.tasks.find(function (x) { return x.id === id; }), m = Life.person(s, s.controlled); if (!t || !m) return; App.closeSheet(); H.start(t, m); };
})();
