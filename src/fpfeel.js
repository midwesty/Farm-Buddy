// ================= FARM BUDDY FIRST-PERSON FEEL =================
// Your hands and the tool you're holding, a hotbar (1–8, mouse wheel, D-pad left/right, or tap),
// a crosshair that picks what you're looking at, a floating prompt ("F: Water the beans"),
// a gold ring around the target, footsteps, a little head bob, and a swing and a sound when you
// work. The right tool comes out on its own when you start a job (can be turned off).
// Reduce motion turns off the bob and sway; the prompt is read out by screen readers.
(function () {
  var App = window.App, D = window.FB_DATA, Cmd = App.Cmd, R = window.R;
  var TOOLS = [
    { id: "hands", name: "Hands", icon: "✋", jobs: [] },
    { id: "basket", name: "Harvest basket", icon: "🧺", jobs: ["harvest", "eggs", "honey"], snd: "pluck" },
    { id: "can", name: "Watering can", icon: "🚿", jobs: ["water"], snd: "pour" },
    { id: "hoe", name: "Hoe", icon: "⛏️", jobs: ["weed", "cover"], snd: "chop" },
    { id: "trowel", name: "Trowel and seed packet", icon: "🌱", jobs: ["plant", "startseeds", "pests"], snd: "plant" },
    { id: "pail", name: "Pail and feed scoop", icon: "🪣", jobs: ["feed", "milk", "ice", "bedding", "lockup", "treat", "shade", "batten", "shear", "move"], snd: "plant" },
    { id: "rod", name: "Fishing rod", icon: "🎣", jobs: ["fish"], snd: "ui_tap" },
    { id: "maul", name: "Splitting maul", icon: "🪓", jobs: ["splitwood", "project"], snd: "chop" }
  ];
  var F = App.fp = { tool: 0, swing: 0, autoTool: true, target: null, promptText: "", ring: null, vm: null, parts: {}, stepT: 0, lastPos: null, bobT: 0 };
  function prefsOn(k, def) { return Prefs[k] == null ? def : Prefs[k]; }
  function inFp() { return R.view === "fp" && App.st && !document.body.classList.contains("sheetopen") && !document.body.classList.contains("modalopen"); }
  function hex(c) { return parseInt(String(c).replace("#", ""), 16); }

  // ---------- the view model: an arm, a hand and the tool ----------
  function build() {
    var inkWas = R.inkScale; R.inkScale = inkWas * 0.35; // thin ink lines this close to the eye
    var P = R.P, G = R.G, vm = new THREE.Group(), s = App.st, me = s && Life.person(s, s.controlled), lk = (me && me.look) || {};
    var skin = hex(D.looks.skin[lk.skin || 1] || "#e8b892"), sleeve = hex(D.looks.shirt[lk.shirt || 0] || "#b8453a");
    var arm = new THREE.Group(); vm.add(arm); F.parts.arm = arm;
    P(arm, G.cyl(0.13, 0.15, 1.1, 8), sleeve, 0, 0, 0.45, { rx: Math.PI / 2 + 0.25 });
    P(arm, G.box(0.26, 0.2, 0.3, 0.08), skin, 0, 0.1, -0.12);
    for (var i = 0; i < 4; i++) P(arm, G.box(0.05, 0.06, 0.16, 0.02), skin, -0.09 + i * 0.06, 0.13, -0.3, { ol: false });
    P(arm, G.box(0.07, 0.07, 0.14, 0.02), skin, -0.15, 0.06, -0.22, { ol: false, ry: 0.5 });
    var tools = {};
    TOOLS.forEach(function (t) { var g = new THREE.Group(); g.visible = false; arm.add(g); tools[t.id] = g; });
    // basket
    var b = tools.basket; P(b, G.cyl(0.32, 0.24, 0.32, 10), 0xb08655, 0, -0.05, -0.32); P(b, G.tor(0.3, 0.035), 0x8a6a48, 0, 0.2, -0.32, { ol: false });
    F.parts.fill = new THREE.Group(); b.add(F.parts.fill); [0xd94a36, 0x6fae3e, 0xf2b632, 0xd94a36, 0x8e4fa3].forEach(function (c, k) { P(F.parts.fill, G.sph(0.09, 6), c, -0.12 + (k % 3) * 0.12, 0.13, -0.38 + Math.floor(k / 3) * 0.12, { ol: false }); });
    // watering can
    var c = tools.can; P(c, G.cyl(0.22, 0.24, 0.42, 12), 0x4f8a5a, 0, -0.08, -0.42); P(c, G.cyl(0.03, 0.045, 0.62, 6), 0x3f7a4a, 0.28, 0.02, -0.42, { rz: -0.9 }); P(c, G.cyl(0.07, 0.04, 0.08, 8), 0x3f7a4a, 0.52, 0.2, -0.42, { rz: -0.9 });
    P(c, G.tor(0.16, 0.03), 0x3f7a4a, -0.1, 0.2, -0.42, { ol: false }); F.parts.drops = new THREE.Group(); c.add(F.parts.drops);
    for (var d = 0; d < 6; d++) { var dr = R.P(F.parts.drops, G.sph(0.025, 5), 0x7ec4f0, 0.56, 0.1, -0.42, { ol: false }); dr.userData.k = d; }
    F.parts.drops.visible = false;
    // hoe
    var h = tools.hoe; P(h, G.cyl(0.03, 0.03, 2.4, 6), 0xb08655, 0, 0.3, -0.2, { rx: 0.35 }); P(h, G.box(0.36, 0.05, 0.2, 0.01), 0x6a6f72, 0, 1.38, 0.18, { rx: 1.2 });
    // trowel + seed packet
    var tr = tools.trowel; P(tr, G.cyl(0.035, 0.035, 0.3, 6), 0xb8453a, 0, 0, -0.32, { rx: Math.PI / 2 }); P(tr, G.box(0.13, 0.02, 0.28, 0.01), 0x9aa0a4, 0, 0, -0.6); P(tr, G.box(0.2, 0.28, 0.02, 0.01), 0xf2d27a, -0.35, 0.05, -0.3, { rz: 0.2 });
    // pail
    var pl = tools.pail; P(pl, G.cyl(0.26, 0.2, 0.36, 12), 0x9aa0a4, 0, -0.25, -0.3); P(pl, G.tor(0.22, 0.02), 0x6a6f72, 0, 0.05, -0.3, { ol: false, rx: 0.2 }); P(pl, G.cyl(0.24, 0.24, 0.03, 12), 0xd9c06a, 0, -0.08, -0.3, { ol: false });
    // fishing rod
    var rd = tools.rod; P(rd, G.cyl(0.015, 0.03, 3.2, 6), 0x3a3a3a, 0, 1.2, -1.1, { rx: -0.7 }); P(rd, G.cyl(0.07, 0.07, 0.08, 10), 0x6a6f72, 0.08, 0.05, -0.2, { rz: Math.PI / 2 });
    // maul
    var mu = tools.maul; P(mu, G.cyl(0.04, 0.04, 1.6, 6), 0xb08655, 0, 0.45, -0.25, { rx: 0.3 }); P(mu, G.box(0.18, 0.18, 0.42, 0.03), 0xb8453a, 0, 1.2, 0.0, { rx: 0.3 });
    F.parts.tools = tools;
    vm.scale.set(0.72, 0.72, 0.72); vm.position.set(0.95, -0.95, -1.5); vm.rotation.set(0.05, 0.25, 0);
    vm.traverse(function (n) { n.castShadow = false; n.renderOrder = 10; });
    R.inkScale = inkWas; R.fpAttach(vm); F.vm = vm; setTool(F.tool, true);
    // the gold ring that marks your target
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40), new THREE.MeshBasicMaterial({ color: 0xe8b83a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15; ring.visible = false; R.scene.add(ring); F.ring = ring;
  }
  function setTool(i, quiet) {
    F.tool = (i + TOOLS.length) % TOOLS.length; var t = TOOLS[F.tool];
    if (F.parts.tools) Object.keys(F.parts.tools).forEach(function (k) { F.parts.tools[k].visible = k === t.id && !(App.carry && App.carry.kind); });
    var hb = document.getElementById("hotbar"); if (hb) Array.prototype.forEach.call(hb.children, function (b, k) { b.classList.toggle("on", k === F.tool); b.setAttribute("aria-pressed", k === F.tool); });
    if (!quiet) { Audio2.play("swap"); F.swing = -0.4; }
  }
  F.toolFor = function (type) { var k = TOOLS.findIndex(function (t) { return t.jobs.indexOf(type) >= 0; }); return k < 0 ? 0 : k; };

  // ---------- HUD: hotbar, crosshair, prompt ----------
  var hud = document.createElement("div"); hud.id = "fphud"; hud.className = "hud";
  hud.innerHTML = '<div id="xhair" aria-hidden="true"></div><div id="fpPrompt" role="status" aria-live="polite"></div><div id="hotbar" role="toolbar" aria-label="Tools">' +
    TOOLS.map(function (t, i) { return '<button class="hb" data-cmd="fpTool" data-arg="' + i + '" aria-label="' + t.name + " (" + (i + 1) + ')" aria-pressed="' + (i === 0) + '"><span aria-hidden="true">' + t.icon + "</span><small>" + (i + 1) + "</small></button>"; }).join("") + "</div>";
  document.body.appendChild(hud);
  Cmd.fpTool = function (i) { setTool(+i); };
  function keyName() { if (document.body.classList.contains("padmode")) return "A"; if (matchMedia && matchMedia("(pointer: coarse)").matches) return "Tap Do job"; var k = Prefs.keys.act || "f"; return k.length === 1 ? k.toUpperCase() : k; }
  // what's under the crosshair: a job you can do, something to use in the house, or a pet
  function findTarget() {
    var s = App.st, m = Life.person(s, s.controlled); if (!m || s.mode !== "career") return null;
    var w = R.cam.walk, id = R.pickObject(innerWidth / 2, innerHeight / 2), o = id && Sim.getObj(s, id);
    var ct = App.carryTarget && o ? App.carryTarget(s, m, o) : null;
    if (App.carry && App.carry.kind) return ct || { look: true, text: "Carrying a load · press again to put it back" };
    if (o) { var p = Life.taskPoint(s, o), d = Math.hypot(p.x - w.x, p.z - w.z), f = Sim.footprint(o), dd = Math.hypot(Math.max(f.x0 - w.x, 0, w.x - f.x1), Math.max(f.z0 - w.z, 0, w.z - f.z1));
      if (Math.min(d, dd) < 16) { var t = s.tasks.find(function (x) { return x.objId === o.id && !x.done && Life.taskAllowed(s, m, x) && (!x.assignTo || x.assignTo === m.id) && x.type !== "market" && x.type !== "deliver"; }); if (t) return { task: t, obj: o, text: D.taskNames[t.type] + (o.crop && D.crops[o.crop] ? ": " + D.crops[o.crop].name.toLowerCase() : "") }; } }
    if (ct) return ct;
    var near = App.Career && App.Career.nearAction(s, Object.assign({}, m, { pos: { x: w.x, z: w.z } }));
    if (near && near.home) return { home: near.home, text: Life.actionLabel(s, near.home.kind), obj: near.home.obj };
    if (o && D.items[o.type]) return { look: true, obj: o, text: D.items[o.type].name };
    return null;
  }
  var lastScan = 0;
  function scan(now) {
    if (now - lastScan < 150) return; lastScan = now;
    var tg = findTarget(); F.target = tg; App.fpTargetTask = tg && tg.task || null;
    var txt = tg ? (tg.look ? tg.text : keyName() + ": " + tg.text) : "";
    if (txt !== F.promptText) { F.promptText = txt; var el = document.getElementById("fpPrompt"); el.textContent = txt; el.classList.toggle("on", !!txt); el.classList.toggle("look", !!(tg && tg.look)); }
    var ring = F.ring; if (ring) { if (tg && tg.obj && !tg.look) { var dm = Sim.dims(tg.obj), r = Math.max(dm.w, dm.d) * 0.62 + 0.6; ring.position.x = tg.obj.x; ring.position.z = tg.obj.z; ring.scale.set(r, r, r); ring.visible = true; } else ring.visible = false; }
  }
  // the right tool comes out when you start a job, and the tool swings
  var origAct = Cmd.fpAct;
  Cmd.fpAct = function () {
    var tg = F.target, t = tg && tg.task;
    if (R.view === "fp" && App.carry) { if (tg && tg.carry) { F.swing = 0.6; App.carryAct(tg); F.target = null; lastScan = 0; return; } if (App.carry.kind) { Cmd.carryDrop(); return; } }
    if (t && prefsOn("autoTool", true)) { var k = F.toolFor(t.type); if (k !== F.tool) setTool(k); }
    F.swing = 1; var tool = TOOLS[F.tool]; if (t && tool.snd) Audio2.play(tool.snd);
    if (tool.id === "can" && t && t.type === "water") F.pour = 1.2;
    return origAct.apply(this, arguments);
  };
  // ---------- every frame: sway, bob, swing, footsteps ----------
  function frame(now) {
    requestAnimationFrame(frame);
    var fp = R.view === "fp" && App.st; hud.style.display = fp ? "" : "none"; document.body.classList.toggle("fpfeel", !!fp);
    if (!fp) { if (F.ring) F.ring.visible = false; Rn0(); return; }
    if (!F.vm) build();
    var dt = Math.min(0.05, (now - (F.lastT || now)) / 1000); F.lastT = now;
    var w = R.cam.walk, moved = F.lastPos ? Math.hypot(w.x - F.lastPos.x, w.z - F.lastPos.z) : 0; F.lastPos = { x: w.x, z: w.z };
    var speed = dt > 0 ? moved / dt : 0, walking = speed > 1, rm = Prefs.reduceMotion;
    if (walking) F.bobT += dt * (speed > 16 ? 13 : 9);
    R.bobY = rm || !walking ? (R.bobY || 0) * 0.8 : Math.sin(F.bobT * 2) * 0.12;
    // footsteps
    if (walking && R.jumpY < 0.05) { F.stepT -= dt * (speed > 16 ? 1.5 : 1); if (F.stepT <= 0) { F.stepT = 0.42; Audio2.play(R.groundH > 0.2 || insideHouse(w) ? "stepwood" : "step"); } } else F.stepT = 0.05;
    // hand sway, swing and pour
    var vm = F.vm, sw = F.swing; F.swing = Math.max(0, sw - dt * 3.2);
    var swayX = rm ? 0 : Math.sin(F.bobT) * 0.04, swayY = rm ? 0 : Math.abs(Math.cos(F.bobT)) * 0.04 + Math.sin(now / 900) * 0.01;
    var tool = TOOLS[F.tool].id, k = Math.sin(Math.min(1, sw) * Math.PI);
    vm.position.set(0.95 + swayX, -0.95 + swayY - (tool === "can" && F.pour > 0 ? 0.05 : 0), -1.5);
    vm.rotation.x = 0.05 - (tool === "hoe" || tool === "maul" ? k * 1.1 : tool === "basket" ? k * 0.4 : k * 0.5);
    vm.rotation.z = tool === "can" && F.pour > 0 ? -0.5 : 0;
    if (F.pour > 0) { F.pour -= dt; F.parts.drops.visible = true; F.parts.drops.children.forEach(function (dr) { var ph = ((now / 400) + dr.userData.k / 6) % 1; dr.position.set(0.56 + ph * 0.15, 0.1 - ph * 0.9, -0.42 + (dr.userData.k % 2 ? 0.03 : -0.03)); }); } else if (F.parts.drops) F.parts.drops.visible = false;
    if (F.parts.fill) F.parts.fill.visible = !!(App.st.pantry && App.st.pantry.length);
    if (inFp()) scan(now); else if (F.ring) F.ring.visible = false;
  }
  function Rn0() { if (R.bobY) R.bobY = 0; }
  function insideHouse(w) { var h = App.st.objects.find(function (o) { return o.type === "house"; }); if (!h) return false; var f = Sim.footprint(h); return w.x > f.x0 && w.x < f.x1 && w.z > f.z0 && w.z < f.z1; }
  requestAnimationFrame(frame);
  // rebuild the hands when someone else takes control or the look changes
  var lastCtl = null; setInterval(function () { var s = App.st; if (s && F.vm && s.controlled !== lastCtl) { lastCtl = s.controlled; F.vm.parent && F.vm.parent.remove(F.vm); F.vm = null; if (F.ring) { R.scene.remove(F.ring); F.ring = null; } } }, 1000);

  // ---------- keys: 1–8 pick a tool in first person, the wheel cycles, V changes view ----------
  document.addEventListener("keydown", function (e) {
    if (e.target.matches && e.target.matches("input,textarea,select")) return; if (document.body.classList.contains("modalopen")) return;
    if (R.view === "fp" && /^[1-8]$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); setTool(+e.key - 1); return; }
    if (e.key === "v" || e.key === "V") { var order = ["blueprint", "diorama", "fp"]; App.setView(order[(order.indexOf(R.view) + 1) % 3]); }
  }, true);
  window.addEventListener("wheel", function (e) { if (R.view === "fp" && !document.body.classList.contains("sheetopen") && !document.body.classList.contains("modalopen")) { setTool(F.tool + (e.deltaY > 0 ? 1 : -1)); } }, { passive: true });
  F.setTool = setTool; F.TOOLS = TOOLS;
})();
