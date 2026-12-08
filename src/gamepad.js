// ================= FARM BUDDY GAMEPAD =================
// Play the whole game with a controller (Xbox, PlayStation, Switch Pro and most others in the
// browser's "standard" layout). First person: walk, look, act, jump, sprint. Overhead: pan,
// rotate, zoom and pick with a center reticle. Menus: the D-pad or left stick moves between
// buttons, A presses, B goes back, LB/RB switch tabs. Dead zone, look speed and invert are in
// Settings, along with the hands-on job options.
(function () {
  var App = window.App, Cmd = App.Cmd, R = window.R || window.Render;
  Prefs.pad = Prefs.pad || { dead: 0.2, look: 1, invert: false };
  var prev = {}, active = false, lastUse = 0, navHold = { dir: null, t: 0 }, padJoy = false, hadSprint = false;
  var BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  var ret = document.createElement("div"); ret.id = "padReticle"; ret.setAttribute("aria-hidden", "true"); document.body.appendChild(ret);
  function key(k) { document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); setTimeout(function () { document.dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true })); }, 60); }
  function dz(v) { var d = Prefs.pad.dead || 0.2; return Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d); }
  function modalOpen() { return document.getElementById("modal").classList.contains("open"); }
  function sheetOpen() { return document.body.classList.contains("sheetopen"); }
  function scope() { return modalOpen() ? document.getElementById("modalCard") : sheetOpen() ? document.getElementById("sheet") : null; }
  function focusables(root) {
    return Array.prototype.slice.call(root.querySelectorAll('button,select,input,textarea,a[href],[data-cmd],[tabindex]:not([tabindex="-1"])')).filter(function (el) {
      if (el.disabled) return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    });
  }
  // move focus to the nearest control in a direction
  function nav(dir) {
    var root = scope() || document.getElementById("rail"); if (!root) return;
    var list = focusables(root), cur = document.activeElement; if (!list.length) return;
    if (list.indexOf(cur) < 0) { list[0].focus(); list[0].scrollIntoView({ block: "nearest" }); return; }
    if (cur.tagName === "SELECT" && (dir === "left" || dir === "right")) { var i = cur.selectedIndex + (dir === "right" ? 1 : -1); if (i >= 0 && i < cur.options.length) { cur.selectedIndex = i; cur.dispatchEvent(new Event("change", { bubbles: true })); } return; }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bs = 1e9;
    list.forEach(function (el) {
      if (el === cur) return; var b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, dx = bx - ax, dy = by - ay;
      var ok = dir === "up" ? dy < -4 : dir === "down" ? dy > 4 : dir === "left" ? dx < -4 : dx > 4; if (!ok) return;
      var along = dir === "up" || dir === "down" ? Math.abs(dy) : Math.abs(dx), across = dir === "up" || dir === "down" ? Math.abs(dx) : Math.abs(dy), sc = along + across * 2.5;
      if (sc < bs) { bs = sc; best = el; }
    });
    if (best) { best.focus(); best.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  }
  function press(el) { if (!el) return; if (el.tagName === "SELECT" || el.tagName === "INPUT" && el.type !== "checkbox") { el.focus(); return; } el.click(); }
  function back() { if (modalOpen()) App.closeModal(); else if (App.placing) Cmd.placeCancel(); else if (sheetOpen()) Cmd.closeSheet(); }
  function tabs(step) {
    var root = scope(); if (!root) return; var chips = Array.prototype.slice.call(root.querySelectorAll(".tabs .chip")); if (!chips.length) return;
    var i = chips.findIndex(function (c) { return c.classList.contains("on"); }), n = chips[(i + step + chips.length) % chips.length]; n.click();
    setTimeout(function () { var c = (scope() || document).querySelector(".tabs .chip.on"); if (c) c.focus(); }, 30);
  }
  function setActive(on) { if (on === active) return; active = on; document.body.classList.toggle("padmode", on); if (on) App.Toast.show("Controller ready. A to act, B to go back, Y for the phone. Full list in Settings.", { type: "info", key: "pad" }); }
  ["mousemove", "touchstart"].forEach(function (ev) { window.addEventListener(ev, function () { if (active && performance.now() - lastUse > 1500) setActive(false); }, { passive: true }); });
  window.addEventListener("gamepadconnected", function () { setActive(true); lastUse = performance.now(); });
  window.addEventListener("gamepaddisconnected", function () { setActive(false); if (padJoy) { App.joy = null; padJoy = false; } });
  function poll(now) {
    var pads = navigator.getGamepads ? navigator.getGamepads() : [], p = null;
    for (var i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { p = pads[i]; break; }
    if (p) step(p, now);
    requestAnimationFrame(poll);
  }
  function step(p, now) {
    var b = function (i) { return !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5)); };
    var hit = function (i) { return b(i) && !prev[i]; };
    var lx = dz(p.axes[0] || 0), ly = dz(p.axes[1] || 0), rx = dz(p.axes[2] || 0), ry = dz(p.axes[3] || 0), anyUse = lx || ly || rx || ry;
    for (var k = 0; k < p.buttons.length; k++) if (b(k)) anyUse = true;
    if (anyUse) { lastUse = now; setActive(true); }
    var view = window.R ? R.view : "diorama", menu = !!scope(), inv = Prefs.pad.invert ? -1 : 1, look = Prefs.pad.look || 1;
    document.body.classList.toggle("overhead", view !== "fp");
    if (menu) {
      // menus: D-pad or a flick of the left stick, held to repeat
      var dir = b(BTN.UP) || ly < -0.6 ? "up" : b(BTN.DOWN) || ly > 0.6 ? "down" : b(BTN.LEFT) || lx < -0.6 ? "left" : b(BTN.RIGHT) || lx > 0.6 ? "right" : null;
      if (dir && (dir !== navHold.dir || now - navHold.t > (navHold.rep ? 120 : 380))) { navHold.rep = dir === navHold.dir; navHold.dir = dir; navHold.t = now; nav(dir); }
      if (!dir) { navHold.dir = null; navHold.rep = false; }
      if (hit(BTN.A)) press(document.activeElement && scope().contains(document.activeElement) ? document.activeElement : focusables(scope())[0]);
      if (hit(BTN.B)) back();
      if (hit(BTN.LB)) tabs(-1); if (hit(BTN.RB)) tabs(1);
      if (ry) { var sc = scope(); sc.scrollTop += ry * 14; var inner = sc.querySelector(".body,.sheetBody"); if (inner) inner.scrollTop += ry * 14; }
      if (padJoy) { App.joy = null; padJoy = false; }
    } else if (App.placing) {
      if (lx || ly) { if (!navHold.t || now - navHold.t > 90) { navHold.t = now; key(Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? "ArrowRight" : "ArrowLeft") : (ly > 0 ? "ArrowDown" : "ArrowUp")); } } else navHold.t = 0;
      if (hit(BTN.A)) Cmd.placeConfirm(); if (hit(BTN.B)) Cmd.placeCancel(); if (hit(BTN.Y) || hit(BTN.X)) Cmd.placeRotate();
    } else if (view === "fp") {
      if (lx || ly) { App.joy = { x: lx, y: ly }; padJoy = true; } else if (padJoy) { App.joy = null; padJoy = false; }
      if (rx || ry) R.lookBy(rx * 14 * look, ry * 10 * look * inv);
      var sprintKey = Prefs.keys.sprint; if (b(BTN.RT) || b(BTN.LS)) { App.keys[sprintKey] = true; hadSprint = true; } else if (hadSprint) { App.keys[sprintKey] = false; hadSprint = false; }
      if (hit(BTN.A)) Cmd.fpAct(); if (hit(BTN.X)) key(Prefs.keys.jump === " " ? " " : Prefs.keys.jump);
      if (App.fp && App.fp.setTool) { if (hit(BTN.LEFT)) App.fp.setTool(App.fp.tool - 1); if (hit(BTN.RIGHT)) App.fp.setTool(App.fp.tool + 1); }
    } else {
      if (lx || ly) R.panBy(-lx * 14, -ly * 14);
      if (rx) R.rotateBy(rx * 0.04); if (ry) R.zoomBy(1 - ry * 0.03);
      if (b(BTN.RT)) R.zoomBy(1.025); if (b(BTN.LT)) R.zoomBy(1 / 1.025);
      if (hit(BTN.A) && App.st) { var id = R.pickObject(innerWidth / 2, innerHeight / 2); if (id) App.select(id); else App.Toast.show("Nothing under the circle. Move it over a bed, pen or building.", { type: "info", key: "padpick" }); }
      if (hit(BTN.X)) Cmd.rail("build");
    }
    if (!menu) {
      if (hit(BTN.Y) && App.st && App.st.mode === "career" && Cmd.phoneOpen) Cmd.phoneOpen();
      if (hit(BTN.B) && sheetOpen()) back();
      if (hit(BTN.LB)) key("["); if (hit(BTN.RB)) key("]");
    }
    if (hit(BTN.START)) { if (App.st && App.st.mode === "career") key("p"); else Cmd.rail("settings"); }
    if (hit(BTN.VIEW)) { var order = ["blueprint", "diorama", "fp"], vi = order.indexOf(view); App.setView(order[(vi + 1) % 3]); }
    if (hit(BTN.RS) && !menu) Cmd.rail(App.st && App.st.mode === "career" ? "attention" : "build");
    prev = {}; for (var j = 0; j < p.buttons.length; j++) prev[j] = b(j);
  }
  requestAnimationFrame(poll);

  // ---------- settings: controller and hands-on jobs ----------
  var origSettings = App.SHEETS.settings;
  App.SHEETS.settings = function () {
    var r = origSettings(), h = r.html, P = Prefs.pad, hm = Prefs.handsMode || "ask";
    var add = "<h3>Hands-on jobs</h3>" +
      '<div class="row"><label>In first person<select data-pick="handsModeSel" aria-label="Hands-on jobs"><option value="ask"' + (hm === "ask" ? " selected" : "") + '>Ask each time (or remember per job)</option><option value="hand"' + (hm === "hand" ? " selected" : "") + '>Always by hand</option><option value="quick"' + (hm === "quick" ? " selected" : "") + ">Always quick</option></select></label></div>" +
      '<div class="row"><button class="chip ' + (Prefs.oneButton ? "on" : "") + '" data-cmd="oneButton" aria-pressed="' + !!Prefs.oneButton + '">One-button mode (one press does the next right thing)</button></div>' +
      '<div class="row"><button class="chip ' + (Prefs.autoTool !== false ? "on" : "") + '" data-cmd="autoToolToggle" aria-pressed="' + (Prefs.autoTool !== false) + '">Take out the right tool automatically</button></div>' +
      '<div class="row"><button class="chip ' + (Prefs.phoneInHand ? "on" : "") + '" data-cmd="phoneHandToggle" aria-pressed="' + !!Prefs.phoneInHand + '">Hold the phone up in your hand (first person)</button></div>' +
      '<p class="muted">In first person, keys 1–8 (or the mouse wheel, or D-pad left/right) switch tools; V changes the view.</p>' +
      '<p class="muted">Hands-on jobs never have timers. By hand is a little faster, picks better produce and builds more skill; quick works like it always has.</p>' +
      "<h3>Weather events</h3>" + '<div class="row"><label>Storms, hail, heat waves, blizzards<select data-pick="wxMode" aria-label="Weather events">' + [["normal", "Normal"], ["wild", "Wild (twice as often)"], ["off", "Off"]].map(function (o) { var cur = (App.st && App.st.settings.wxEvents) || "normal"; return '<option value="' + o[0] + '"' + (cur === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label></div>" +
      "<h3>Controller</h3>" +
      '<div class="row"><label>Stick dead zone<select data-pick="padDead">' + [0.1, 0.15, 0.2, 0.3, 0.4].map(function (v) { return '<option value="' + v + '"' + (P.dead === v ? " selected" : "") + ">" + Math.round(v * 100) + "%</option>"; }).join("") + '</select></label><label>Look speed<select data-pick="padLook">' + [0.5, 0.75, 1, 1.5, 2].map(function (v) { return '<option value="' + v + '"' + (P.look === v ? " selected" : "") + ">" + v + "×</option>"; }).join("") + "</select></label></div>" +
      '<div class="row"><button class="chip ' + (P.invert ? "on" : "") + '" data-cmd="padInvert" aria-pressed="' + !!P.invert + '">Invert look up/down</button></div>' +
      '<table class="small"><tr><th>Button</th><th>First person</th><th>Overhead</th><th>Menus</th></tr>' +
      [["Left stick", "Walk", "Pan the map", "Move between buttons"], ["Right stick", "Look around", "Rotate and zoom", "Scroll"], ["A / ✕", "Do the job, use things", "Pick what's under the circle", "Press"], ["B / ○", "Close a panel", "Close a panel", "Back"], ["X / □", "Jump", "Build menu", "—"], ["D-pad left / right", "Switch tools", "—", "Move between buttons"], ["Y / △", "Phone", "Phone", "—"], ["LB / RB", "Slower / faster time", "Slower / faster time", "Switch tabs"], ["RT (or click left stick)", "Sprint", "Zoom in (LT zooms out)", "—"], ["Start", "Pause", "Pause", "Pause"], ["View / Select", "Change view", "Change view", "Change view"], ["Click right stick", "Needs attention", "Needs attention", "—"]].map(function (row) { return "<tr>" + row.map(function (c, i) { return (i ? "<td>" : "<th scope=\"row\">") + c + (i ? "</td>" : "</th>"); }).join("") + "</tr>"; }).join("") + "</table>";
    r.html = h.indexOf("<h3>Keys</h3>") >= 0 ? h.replace("<h3>Keys</h3>", add + "<h3>Keys</h3>") : h + add; return r;
  };
  Cmd.autoToolToggle = function () { Prefs.autoTool = Prefs.autoTool === false; Prefs.save(); App.renderSheet(); };
  Cmd.padInvert = function () { Prefs.pad.invert = !Prefs.pad.invert; Prefs.save(); App.renderSheet(); };
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el.dataset) return;
    if (el.dataset.pick === "padDead") { Prefs.pad.dead = +el.value; Prefs.save(); }
    if (el.dataset.pick === "padLook") { Prefs.pad.look = +el.value; Prefs.save(); }
    if (el.dataset.pick === "handsModeSel") Cmd.handsMode(el.value);
    if (el.dataset.pick === "wxMode" && App.st) { App.st.settings.wxEvents = el.value; App.changed({}); }
  });
})();
