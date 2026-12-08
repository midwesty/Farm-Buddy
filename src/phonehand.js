// ================= FARM BUDDY PHONE IN HAND (option) =================
// In first person, the farm phone can come up in your hand like a real phone: the panel turns
// into a phone screen (with app icons for its tabs), your hand raises a phone, and the world
// stays visible around it. Off by default; Settings → Hands-on jobs → "Hold the phone up".
(function () {
  var App = window.App, R = window.R, F = App.fp, phone = null, raise = 0, lastT = 0;
  function want() { return !!Prefs.phoneInHand && R.view === "fp" && App.sheet === "phone" && document.body.classList.contains("sheetopen"); }
  function build() {
    if (!F || !F.parts || !F.parts.arm || phone) return; var P = R.P, G = R.G, ink = R.inkScale; R.inkScale = ink * 0.35;
    phone = new THREE.Group(); P(phone, G.box(0.36, 0.7, 0.05, 0.05), 0x1d1b1a, 0, 0.35, -0.3); P(phone, G.box(0.31, 0.6, 0.01, 0), 0xfbf4e4, 0, 0.36, -0.27, { ol: false, glow: true });
    P(phone, G.box(0.2, 0.05, 0.012, 0), 0x5d8a3a, 0, 0.55, -0.265, { ol: false, glow: true }); R.inkScale = ink;
    phone.visible = false; F.parts.arm.add(phone);
  }
  function frame(now) {
    requestAnimationFrame(frame); var dt = Math.min(0.05, (now - lastT) / 1000) || 0.016; lastT = now;
    var on = want(); document.body.classList.toggle("phonehand", on);
    if (!F || !F.vm) { phone = null; return; } if (!phone || phone.parent !== F.parts.arm) { phone = null; build(); } if (!phone) return;
    raise += ((on ? 1 : 0) - raise) * Math.min(1, dt * 8); phone.visible = raise > 0.02;
    if (F.parts.tools) Object.keys(F.parts.tools).forEach(function (k) { if (raise > 0.5) F.parts.tools[k].visible = false; else if (k === F.TOOLS[F.tool].id && !(App.carry && App.carry.kind)) F.parts.tools[k].visible = true; });
    F.parts.arm.position.y = raise * 0.55; F.parts.arm.position.x = -raise * 0.35; F.parts.arm.rotation.x = raise * 0.35;
  }
  requestAnimationFrame(frame);
  window.App.Cmd.phoneHandToggle = function () { Prefs.phoneInHand = !Prefs.phoneInHand; Prefs.save(); App.renderSheet && App.renderSheet(); };
})();
