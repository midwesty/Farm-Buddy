// ================= FARM BUDDY CARRYING + FEEDBACK =================
// Build 7.4. In first person you can pick things up and carry them where they're needed:
// a hay bale to the goats, a feed sack to the coop, a crate of produce to the farm stand,
// an armload of firewood to the house, a bucket of water to a pen or a bed. Carrying does the
// job a bit faster, and heavy things slow your walk. Plus feedback where you work: "+3.2 lb"
// floats up from the bed, leaves and splashes fly. Reduce motion keeps it to the text.
(function () {
  var App = window.App, D = window.FB_DATA, Cmd = App.Cmd, R = window.R, F = App.fp;
  function st() { return App.st; }
  function it(o) { return D.items[o.type] || {}; }
  function hasAnimals(o) { return o.animals && Object.keys(o.animals).some(function (k) { return o.animals[k]; }); }
  function grazers(o) { return hasAnimals(o) && Object.keys(o.animals).some(function (k) { return o.animals[k] && (D.feed.grazers || []).indexOf(k) >= 0; }); }
  function openTask(s, o, types, m) { return s.tasks.find(function (t) { return t.objId === o.id && !t.done && types.indexOf(t.type) >= 0 && Life.taskAllowed(s, m, t) && (!t.assignTo || t.assignTo === m.id); }); }
  // what can be carried, where from, and what it does when it gets there
  var KINDS = {
    hay: { name: "hay bale", slow: 0.7, from: function (s, o) { return it(o).hay > 0 && (s.hay || 0) >= 1; }, to: function (s, o, m) { return grazers(o) && openTask(s, o, ["feed"], m); }, verb: "Feed the animals hay", take: function (s) { s.hay = Math.max(0, (s.hay || 0) - 1); } },
    feed: { name: "feed sack", slow: 0.8, from: function (s, o) { return ["house", "shed", "garage", "pottingshed", "workshop", "barn", "bigbarn", "polebarn"].indexOf(o.type) >= 0; }, to: function (s, o, m) { return hasAnimals(o) && !grazers(o) && openTask(s, o, ["feed"], m); }, verb: "Fill the feeders" },
    crate: { name: "crate of produce", slow: 0.85, from: function (s, o) { return o.type === "house" && window.Business && Business.forSale(s, "stand").length > 0; }, to: function (s, o, m) { return o.type === "farmstand" && openTask(s, o, ["stand"], m); }, verb: "Stock the stand" },
    wood: { name: "armload of firewood", slow: 0.85, from: function (s, o) { return o.type === "woodpile" && (o.split || 0) > 0.05; }, to: function (s, o) { return o.type === "house" && s.objects.some(function (q) { return q.type === "woodstove"; }) && s.weather && s.weather.high < 60 && s.woodIn !== s.time.day ? { type: "woodin" } : null; }, verb: "Stack wood by the stove" },
    water: { name: "bucket of water", slow: 0.8, from: function (s, o) { return ["rainbarrel", "ibc", "cistern"].indexOf(o.type) >= 0 || o.type === "house"; }, to: function (s, o, m) { return openTask(s, o, ["ice", "water"], m); }, verb: "Water them" }
  };
  var C = App.carry = { kind: null };
  // ---------- what you're aiming at, when carrying or ready to pick something up ----------
  App.carryTarget = function (s, m, o) {
    if (!o || s.mode !== "career") return null;
    if (C.kind) { var K = KINDS[C.kind], t = K.to(s, o, m); return t ? { carry: "drop", task: t.id ? t : null, special: !t.id ? t.type : null, obj: o, text: K.verb + " (" + K.name + ")" } : null; }
    // a source: only offer it when there's somewhere it's needed
    var keys = Object.keys(KINDS).filter(function (k) { return KINDS[k].from(s, o) && s.objects.some(function (q) { return KINDS[k].to(s, q, m); }); });
    if (!keys.length) return null; var k = keys[0];
    return { carry: "pick", kind: k, obj: o, text: "Pick up a " + KINDS[k].name };
  };
  App.carryAct = function (tg) {
    var s = st(), m = Life.person(s, s.controlled); if (!tg || !m) return false;
    if (tg.carry === "pick") { C.kind = tg.kind; App.carrySlow = KINDS[tg.kind].slow; if (KINDS[tg.kind].take) KINDS[tg.kind].take(s); show(); Audio2.play("place"); App.Toast.show("Carrying a " + KINDS[tg.kind].name + ". Take it where it's needed (press again there), or press with nothing in sight to put it back.", { type: "info", key: "carry", quiet: true }); return true; }
    if (tg.carry === "drop") {
      var K = KINDS[C.kind];
      if (tg.special === "woodin") { s.woodIn = s.time.day; var piles = s.objects.filter(function (o) { return o.type === "woodpile" && o.split > 0; }); if (piles[0]) piles[0].split = Math.max(0, piles[0].split - 0.02); s.household.members.forEach(function (p) { Life._.mood(s, p, "cozyFire"); }); App.Toast.show("Wood stacked by the stove. Cozy night ahead.", { type: "good", key: "carry" }); }
      else if (tg.task) { var r = Life.doTask(s, m, tg.task, 0.6); if (r.ok && App.Career) App.Career.handle(r.evs); App.Toast.show(K.verb + ": done in " + (r.mins || 1) + " min.", { type: "good", key: "carry" }); }
      var col = C.kind === "water" ? 0x7ec4f0 : C.kind === "wood" ? 0x9c6b45 : 0xd9c06a; C.kind = null; App.carrySlow = 0; show(); Audio2.play("place"); burst(tg.obj, col); App.changed({}); return true;
    }
    return false;
  };
  Cmd.carryDrop = function () { if (!C.kind) return; if (C.kind === "hay") st().hay = (st().hay || 0) + 1; C.kind = null; App.carrySlow = 0; show(); App.Toast.show("Put it back.", { type: "info", key: "carry", quiet: true }); };
  // ---------- what's in your hands ----------
  var held = null;
  function show() {
    if (!F.vm) return; if (held) { held.parent && held.parent.remove(held); held = null; }
    var arm = F.parts.arm; if (F.parts.tools) Object.keys(F.parts.tools).forEach(function (k) { F.parts.tools[k].visible = !C.kind && k === F.TOOLS[F.tool].id; });
    if (!C.kind) return; var P = R.P, G = R.G, g = new THREE.Group(), ink = R.inkScale; R.inkScale = ink * 0.35;
    if (C.kind === "hay") { P(g, G.box(1.1, 0.55, 0.7, 0.05), 0xd9c06a, -0.3, 0.1, -0.6); P(g, G.box(1.12, 0.04, 0.05, 0), 0x8a6a40, -0.3, 0.1, -0.24, { ol: false }); }
    if (C.kind === "feed") { P(g, G.box(0.7, 0.9, 0.35, 0.15), 0xe8dcc0, -0.25, 0.1, -0.55); P(g, G.box(0.5, 0.25, 0.02, 0), 0xb8453a, -0.25, 0.2, -0.37, { ol: false }); }
    if (C.kind === "crate") { P(g, G.box(0.9, 0.4, 0.6, 0.04), 0xb08655, -0.3, 0.05, -0.6); [0xd94a36, 0x6fae3e, 0xf2b632, 0x8e4fa3].forEach(function (c, i) { P(g, G.sph(0.12, 6), c, -0.6 + i * 0.2, 0.3, -0.6, { ol: false }); }); }
    if (C.kind === "wood") for (var i = 0; i < 4; i++) P(g, G.cyl(0.12, 0.12, 0.9, 7), [0x8a5a3a, 0x9c6b45][i % 2], -0.3 + (i % 2) * 0.22, -0.05 + Math.floor(i / 2) * 0.2, -0.55, { rz: Math.PI / 2 });
    if (C.kind === "water") { P(g, G.cyl(0.24, 0.2, 0.4, 12), 0x9aa0a4, -0.15, -0.2, -0.45); P(g, G.cyl(0.22, 0.22, 0.02, 12), 0x7ec4f0, -0.15, -0.02, -0.45, { ol: false }); }
    R.inkScale = ink; arm.add(g); held = g;
  }
  // ---------- feedback where you work ----------
  var floats = [], parts = [];
  function screenOf(x, y, z) { var v = new THREE.Vector3(x, y, z).project(R.activeCam()); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
  function floatText(o, text) {
    var el = document.createElement("div"); el.className = "floattxt"; el.textContent = text; el.setAttribute("aria-hidden", "true"); document.body.appendChild(el);
    floats.push({ el: el, x: o.x, z: o.z, y: 3, t: 0 });
  }
  function burst(o, color) {
    if (!o || Prefs.reduceMotion || R.view !== "fp") return;
    for (var i = 0; i < 14; i++) { var m = new THREE.Mesh(R.G.sph(0.12, 5), new THREE.MeshBasicMaterial({ color: color, transparent: true })); m.position.set(o.x + (Math.random() - 0.5) * 3, 1.5, o.z + (Math.random() - 0.5) * 3); m.userData.v = { x: (Math.random() - 0.5) * 6, y: 5 + Math.random() * 5, z: (Math.random() - 0.5) * 6 }; m.userData.t = 0; R.scene.add(m); parts.push(m); }
  }
  App.fpBurst = burst;
  var COLORS = { water: 0x7ec4f0, ice: 0xbfe3ee, weed: 0x5a8a2a, harvest: 0x6fae3e, plant: 0x6e4a32, eggs: 0xf3ead8, feed: 0xd9c06a, splitwood: 0xb08655, milk: 0xffffff, honey: 0xf2b632 };
  Life.on("done", function (s, t, m, o) {
    if (!m || m.id !== s.controlled || R.view !== "fp" || !o) return;
    var txt = t.type === "harvest" && t.gotLb ? "+" + (Math.round(t.gotLb * 10) / 10) + " lb " + (D.crops[o.crop] ? D.crops[o.crop].name.toLowerCase() : "") : t.type === "eggs" && t.gotN ? "+" + t.gotN + " eggs" : ({ water: "Watered ✓", weed: "Weeded ✓", plant: "Planted ✓", feed: "Fed ✓", ice: "Fresh water ✓", milk: "Milked ✓", splitwood: "Split ✓", stand: "Stocked ✓", cover: "Covered ✓" })[t.type];
    if (txt) setTimeout(function () { floatText(o, txt); }, 0);
    if (COLORS[t.type]) setTimeout(function () { burst(o, COLORS[t.type]); }, 0);
  });
  function frame(now) {
    requestAnimationFrame(frame); var dt = 1 / 60;
    floats = floats.filter(function (f) { f.t += dt; f.y += dt * 2.2; var p = screenOf(f.x, f.y, f.z); if (!p || f.t > 1.6) { f.el.remove(); return false; } f.el.style.transform = "translate(" + Math.round(p.x) + "px," + Math.round(p.y) + "px) translate(-50%,-50%)"; f.el.style.opacity = String(Math.min(1, 2 - f.t * 1.2)); return true; });
    parts = parts.filter(function (m) { var u = m.userData; u.t += dt; u.v.y -= 18 * dt; m.position.x += u.v.x * dt; m.position.y += u.v.y * dt; m.position.z += u.v.z * dt; m.material.opacity = Math.max(0, 1 - u.t * 1.4); if (u.t > 0.8 || m.position.y < 0) { R.scene.remove(m); return false; } return true; });
    if (C.kind && R.view !== "fp") Cmd.carryDrop(); // leaving first person puts things back
    if (F.vm && held === null && C.kind) show();
  }
  requestAnimationFrame(frame);
  App.carryShow = show;
})();
