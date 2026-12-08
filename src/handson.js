// ================= FARM BUDDY HANDS-ON =================
// Build 7a: do garden and coop jobs yourself. Pick only the ripe ones, pull weeds and not
// seedlings, water every dry patch, plant at the marked spacing, find every egg (even under the
// broody hen). Relaxed: no timers. Doing it by hand is a little faster, picks better produce
// and builds more skill. "Quick" works exactly like before. A one-button mode does the next
// right thing with a single press, for anyone who can't or doesn't want to aim.
var Hands = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var H = {}, _ = L._;
  H.TYPES = ["harvest", "weed", "water", "plant", "eggs"];
  H.handles = function (type) { return H.TYPES.indexOf(type) >= 0; };
  var WEEDS = ["crabgrass", "dandelion", "lamb's quarters", "pigweed", "bindweed", "purslane"];
  function shuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // ---------- build the little scene for a job ----------
  H.make = function (st, t, rng) {
    var r = rng || function () { return _.rng(st); }, o = S.getObj(st, t.objId), c = o && o.crop && D.crops[o.crop], cells = [], g = { type: t.type };
    var cn = c ? c.name.toLowerCase() : "plant";
    if (t.type === "harvest") {
      var dig = c && (c.pick !== "multi"), n = 12, good = dig ? 10 : 6 + Math.floor(r() * 4);
      for (var i = 0; i < n; i++) {
        var ok = i < good;
        cells.push(dig ? { kind: ok ? "ready" : "spoiled", good: ok, label: ok ? "A good " + cn : "A " + cn + " that's split or rotten (leave it)", color: ok ? (c.color || "#d94a36") : "#7a6a4a" }
          : { kind: ok ? "ripe" : "green", good: ok, label: ok ? "Ripe " + cn : cn.charAt(0).toUpperCase() + cn.slice(1) + ", not ripe yet", color: ok ? (c.color || "#d94a36") : "#9bc46a" });
      }
      g.title = (dig ? "Dig the " : "Pick the ") + cn; g.goal = dig ? "Take every good one. Leave the split and rotten ones in the ground." : "Pick only the ripe ones. Green ones need a few more days.";
      g.verb = dig ? "Dig" : "Pick";
    } else if (t.type === "weed") {
      var w = 4 + Math.floor(r() * 3);
      for (var k = 0; k < 12; k++) { var wd = k < w; cells.push({ kind: wd ? "weed" : "seedling", good: wd, label: wd ? "Weed (" + WEEDS[Math.floor(r() * WEEDS.length)] + ")" : cn.charAt(0).toUpperCase() + cn.slice(1) + " plant (keep it)", color: wd ? "#5a8a2a" : "#8fd06a" }); }
      g.title = "Weed the " + cn; g.goal = "Pull the weeds. Leave the " + cn + " plants."; g.verb = "Pull";
    } else if (t.type === "water") {
      for (var q = 0; q < 8; q++) { var need = Math.floor(r() * 3) + (q < 5 ? 1 : 0); cells.push({ kind: "soil", good: need > 0, need: need, label: "", color: "#8a6a4a" }); }
      g.title = "Water the " + cn; g.goal = "Soak every dry patch until it's dark and damp. Don't drown the wet ones."; g.verb = "Water";
    } else if (t.type === "plant") {
      for (var p = 0; p < 12; p++) { var mk = p % 2 === 0; cells.push({ kind: mk ? "mark" : "gap", good: mk, label: mk ? "Marked spot, right spacing" : "Too close to the next plant", color: mk ? "#c9a36b" : "#7a5a3a" }); }
      g.title = "Plant the " + cn; g.goal = "Plant at the marked spots. Crowded plants grow small."; g.verb = "Plant";
    } else if (t.type === "eggs") {
      var broody = r() < 0.35 ? Math.floor(r() * 6) : -1;
      for (var e = 0; e < 6; e++) { var has = e === broody || r() < 0.7; cells.push({ kind: e === broody ? "broody" : has ? "eggs" : "empty", good: has, hen: e === broody, label: e === broody ? "Nest box with a broody hen sitting tight" : has ? "Nest box with eggs" : "Empty nest box", color: e === broody ? "#c8553a" : has ? "#f3ead8" : "#b8a283" }); }
      if (!cells.some(function (x) { return x.good; })) { cells[0].good = true; cells[0].kind = "eggs"; cells[0].label = "Nest box with eggs"; cells[0].color = "#f3ead8"; }
      g.title = "Collect the eggs"; g.goal = "Check every nest box. Gently lift a broody hen to find the eggs under her."; g.verb = "Check";
    }
    cells.forEach(function (x, i) { x.id = i; x.done = false; });
    g.cells = t.type === "harvest" || t.type === "weed" ? shuffle(cells, r) : cells;
    g.cells.forEach(function (x, i) { x.id = i; });
    g.wrong = 0; return g;
  };
  // tapping a cell: returns what happened
  H.tap = function (g, id) {
    var x = g.cells[id]; if (!x || x.done) return { msg: "Already done" };
    if (g.type === "water") {
      if (x.need > 0) { x.need--; if (x.need === 0) x.done = true; return { ok: true, msg: x.need ? "Still dry underneath" : "Soaked" }; }
      g.wrong++; x.done = true; return { ok: false, msg: "That patch was already wet" };
    }
    if (g.type === "eggs" && x.hen && !x.lifted) { x.lifted = true; x.label = "Broody hen lifted: eggs underneath"; return { ok: true, msg: "You slide a hand under her. She grumbles." }; }
    x.done = true;
    if (!x.good) { g.wrong++; return { ok: false, msg: g.type === "eggs" ? "Nothing in that one" : g.type === "weed" ? "Oops, that was a keeper" : g.type === "plant" ? "That one's crowded" : "That wasn't ready" }; }
    return { ok: true, msg: g.verb === "Check" ? "Got the eggs" : "Good" };
  };
  // the next right move (one-button mode and hints)
  H.next = function (g) { var x = g.cells.find(function (c) { return c.good && !c.done; }); return x ? x.id : -1; };
  H.left = function (g) { return g.cells.filter(function (c) { return c.good && !c.done; }).length; };
  H.score = function (g) {
    var good = g.cells.filter(function (c) { return c.good; }).length, got = g.cells.filter(function (c) { return c.good && c.done; }).length;
    var tot = Math.max(1, good); return Math.max(0, Math.min(1, (got - (g.type === "eggs" ? 0 : g.wrong) * 0.5) / tot));
  };
  // finish: do the job (a bit faster by hand) and add the better quality and extra skill
  H.finish = function (st, m, t, g) {
    var acc = H.score(g), before = {}; st.pantry.forEach(function (p) { before[p.id] = p.qty; });
    var r = L.doTask(st, m, t, 1 - (0.1 + 0.1 * acc)); if (!r.ok) return r;
    var bonus = 0;
    if (t.type === "harvest") {
      bonus = Math.round(5 + 12 * acc - 8 * Math.min(1, g.wrong / 4));
      st.pantry.forEach(function (p) { var add = p.qty - (before[p.id] || 0); if (add <= 1e-6 || !p.crop) return; var oldQ = p.quality || 80, oldN = p.qty - add; p.quality = Math.min(100, Math.round((oldQ * oldN + (oldQ + bonus) * add) / p.qty)); });
    }
    var sk = D.taskSkill[t.type] || "gardening"; m.xp[sk] = (m.xp[sk] || 0) + r.mins * 0.5 * (0.5 + acc);
    _.mood(st, m, "handsOn");
    return { ok: true, evs: r.evs, mins: r.mins, acc: acc, bonus: bonus };
  };
  if (isNode) { module.exports = H; return H; }

  // ---------- browser: the offer and the little scene ----------
  var App = window.App, Cmd = App.Cmd, cur = null;
  function esc(s) { return App.esc(s); }
  function st() { return App.st; }
  function pref(type) { var s = st(); s.handsPref = s.handsPref || {}; return Prefs.handsMode === "hand" ? "hand" : Prefs.handsMode === "quick" ? "quick" : s.handsPref[type]; }
  // called from first person "Do job": true when hands-on took over
  H.offer = function (t, m) {
    if (!H.handles(t.type) || Prefs.handsMode === "quick") return false;
    var p = pref(t.type); if (p === "quick") return false;
    if (p === "hand") { H.start(t, m); return true; }
    var nm = D.taskNames[t.type];
    App.modal("<h2>" + esc(nm) + "</h2><p>Do it yourself by hand (a little faster, better results, more skill), or quick like always?</p>" +
      '<div class="row"><button class="btn pri" data-cmd="handsGo" data-arg="hand:' + t.id + '">By hand</button><button class="btn" data-cmd="handsGo" data-arg="quick:' + t.id + '">Quick</button></div>' +
      '<label class="row"><input type="checkbox" id="handsRemember"> Remember this for ' + esc(nm.toLowerCase()) + "</label>" +
      '<p class="muted">Change this any time in Settings → Hands-on jobs.</p>');
    cur = { offer: t.id, m: m.id }; return true;
  };
  H.start = function (t, m) { cur = { t: t.id, m: m.id, g: H.make(st(), t), msg: "" }; render(); };
  function render() {
    var g = cur.g, one = !!Prefs.oneButton, left = H.left(g);
    var cells = g.cells.map(function (x) {
      var lab = g.type === "water" ? (x.done ? (x.good ? "Soaked patch" : "Wet patch") : x.need > 0 ? "Dry patch: needs " + x.need + " more" : "Damp patch, already wet") : x.label + (x.done ? " (done)" : "");
      var col = g.type === "water" ? (x.done ? "#4a3626" : x.need > 1 ? "#c8a878" : x.need === 1 ? "#a8845a" : "#5a4230") : x.color;
      var sym = g.type === "eggs" ? (x.hen && !x.lifted ? "🐔" : x.done && x.good ? "✓" : x.good || x.lifted ? "🥚" : "") : g.type === "weed" ? (x.good ? "✶" : "❦") : g.type === "plant" ? (x.good ? "◎" : "·") : g.type === "water" ? (x.done ? "≈" : "") : (x.done ? "✓" : x.good ? "" : x.kind === "spoiled" ? "✗" : "🌱");
      return '<button class="hcell' + (x.done ? " done" : "") + '" data-cmd="handsTap" data-arg="' + x.id + '" aria-label="' + esc(lab) + '" aria-pressed="' + x.done + '"' + (x.done && g.type !== "water" ? " disabled" : "") + ' style="--c:' + col + '"><span aria-hidden="true">' + sym + "</span></button>";
    }).join("");
    App.modal("<h2>" + esc(g.title) + '</h2><p class="muted">' + esc(g.goal) + "</p>" +
      (one ? '<div class="row"><button class="btn pri" data-cmd="handsNext">' + esc(g.verb) + " the next one</button></div>" : "") +
      '<div class="hgrid" role="group" aria-label="' + esc(g.title) + '">' + cells + "</div>" +
      '<p role="status" aria-live="polite" class="note">' + esc(cur.msg || "") + " " + (left ? left + " to go." : "All done!") + "</p>" +
      '<div class="row"><button class="btn ' + (left ? "" : "pri") + '" data-cmd="handsDone">' + (left ? "Finish now" : "Done") + '</button><button class="btn" data-cmd="handsQuick">Let me do it quick instead</button></div>');
  }
  function done() {
    var s = st(), t = s.tasks.find(function (x) { return x.id === cur.t; }), m = Life.person(s, cur.m), g = cur.g; cur = null; App.closeModal();
    if (!t || !m) return;
    var r = H.finish(s, m, t, g); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "hands" }); return; }
    if (App.Career) App.Career.handle(r.evs);
    App.Toast.show(D.taskNames[t.type] + " done by hand in " + r.mins + " min" + (r.acc >= 0.95 ? ". Nice work!" : r.acc >= 0.7 ? "." : ". A bit rough, but done.") + (r.bonus > 0 ? " Quality +" + r.bonus + "." : ""), { type: "good", key: "hands" });
    if (window.Audio2) Audio2.play("place"); App.changed({});
  }
  Object.assign(Cmd, {
    handsGo: function (a) {
      var p = a.split(":"), s = st(), t = s.tasks.find(function (x) { return x.id === p[1]; }), m = Life.person(s, cur && cur.m) || Life.person(s, s.controlled), rem = document.getElementById("handsRemember");
      if (rem && rem.checked && t) { s.handsPref = s.handsPref || {}; s.handsPref[t.type] = p[0]; }
      App.closeModal(); if (!t || !m) return;
      if (p[0] === "hand") H.start(t, m); else { cur = null; App.Career.quickJob(t, m); }
    },
    handsTap: function (id) { if (!cur || !cur.g) return; var r = H.tap(cur.g, +id); cur.msg = r.msg; if (window.Audio2) Audio2.play(r.ok ? "ui_tap" : "error"); if (!H.left(cur.g)) { render(); return; } render(); var b = document.querySelector('.hcell[data-arg="' + id + '"]'); if (b && !b.disabled) b.focus(); else { var n = document.querySelector(".hcell:not([disabled])"); if (n) n.focus(); } },
    handsNext: function () { if (!cur || !cur.g) return; var id = H.next(cur.g); if (id < 0) { done(); return; } Cmd.handsTap(id); var b = document.querySelector('[data-cmd="handsNext"]'); if (b) b.focus(); },
    handsDone: function () { if (cur && cur.g) done(); },
    handsQuick: function () { var s = st(), t = cur && s.tasks.find(function (x) { return x.id === cur.t; }), m = cur && Life.person(s, cur.m); cur = null; App.closeModal(); if (t && m) App.Career.quickJob(t, m); },
    handsMode: function (v) { Prefs.handsMode = v; Prefs.save(); if (App.st) App.st.handsPref = {}; App.renderSheet && App.renderSheet(); },
    oneButton: function () { Prefs.oneButton = !Prefs.oneButton; Prefs.save(); App.renderSheet && App.renderSheet(); },
    handsHere: function () { // from a bed or coop panel: go do it yourself
      var s = st(), o = Sim.getObj(s, App.sel), m = Life.person(s, s.controlled), t = o && s.tasks.find(function (x) { return x.objId === o.id && !x.done && H.handles(x.type) && Life.taskAllowed(s, m, x); });
      if (!t) { App.Toast.show("Nothing here to do by hand right now", { type: "info", key: "hands" }); return; } App.closeSheet(); H.start(t, m);
    }
  });
  (App.objExtras = App.objExtras || []).push(function (s, o) {
    if (s.mode !== "career") return ""; var m = Life.person(s, s.controlled); if (!m) return "";
    var t = s.tasks.find(function (x) { return x.objId === o.id && !x.done && H.handles(x.type); }); if (!t) return "";
    return '<div class="row"><button class="btn sm" data-cmd="handsHere">' + esc(m.name) + ": " + esc(D.taskNames[t.type].toLowerCase()) + " by hand</button></div>";
  });
  return H;
})();
