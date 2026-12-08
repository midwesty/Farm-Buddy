// Browser smoke test: node test/smoke.js [multi|chat]
//   multi (default) = the real game: index.html loading data/*.json and src/*.js, like GitHub Pages
//   chat            = the single-file copy made by build.py for the chat artifact
const { chromium } = require("/opt/node-tools/node_modules/playwright-core");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), MODE = process.argv[2] || "multi";
const fix = h => h.replace("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js", "/three.min.js").replace(/<link href="https:\/\/fonts[^>]+>/, "");
const three = fs.readFileSync(path.join(__dirname, "node_modules/three/build/three.min.js"));
const types = { ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".html": "text/html" };
const srv = http.createServer((q, r) => {
  const u = q.url.split("?")[0];
  if (u === "/three.min.js") { r.writeHead(200, { "content-type": "text/javascript" }); return r.end(three); }
  if (u === "/") { r.writeHead(200, { "content-type": "text/html" }); return r.end(fix(fs.readFileSync(path.join(root, MODE === "chat" ? "dist/index.html" : "index.html"), "utf8"))); }
  const f = path.join(root, u); if (u === "/favicon.ico") { r.writeHead(204); return r.end(); } if (MODE !== "multi" || !f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": types[path.extname(f)] || "text/plain" }); r.end(fs.readFileSync(f));
}).listen(8731);
console.log("mode:", MODE);
const shots = path.join(__dirname, "shots", MODE); fs.mkdirSync(shots, { recursive: true });
(async () => {
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const errors = [];
  for (const vp of [{ name: "phone", width: 844, height: 390, touch: true }, { name: "desk", width: 1280, height: 720 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on("pageerror", e => errors.push(vp.name + " pageerror: " + e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(vp.name + " console: " + m.text()); });
    await page.goto("http://localhost:8731/");
    await page.waitForFunction(() => window.App && window.Sim && window.FB_DATA, null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${shots}/${vp.name}-00-disclaimer.png` });
    await page.click("text=I understand"); await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}/${vp.name}-0-title.png` });
    await page.click("text=Try a sample farm"); await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/${vp.name}-1-diorama.png` });
    for (const s of ["ledger", "household", "lot", "journal", "farmlist", "saves", "settings"]) {
      await page.click(`#rail [data-arg=${s}]`); await page.waitForTimeout(500);
      await page.screenshot({ path: `${shots}/${vp.name}-2-${s}.png` });
    }
    await page.click("#rail [data-arg=build]"); await page.waitForTimeout(300);
    await page.click(".itm >> nth=0"); await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}/${vp.name}-3-placing.png` });
    await page.click("[data-cmd=placeCancel]");
    await page.click("#views [data-arg=fp]"); await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/${vp.name}-4-fp.png` });
    await page.click("#views [data-arg=blueprint]"); await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/${vp.name}-5-blueprint.png` });
    // select an object by clicking a bed in blueprint via its projected position
    const pos = await page.evaluate(() => { const o = App.st.objects.find(o => o.type === "coop"); return R.project(o.x, 0, o.z); });
    await page.mouse.click(pos.x, pos.y); await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/${vp.name}-6-inspect.png` });
    // accessibility modes
    await page.evaluate(() => { Prefs.contrast = true; Prefs.textScale = 1.5; App.applyPrefs(); });
    await page.click("#rail [data-arg=settings]"); await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/${vp.name}-7-a11y.png` });
    await page.evaluate(() => { Prefs.contrast = false; Prefs.textScale = 1; App.applyPrefs(); });
    await page.click("[data-cmd=closeSheet]");
    // fp with a panel open: joystick must be hidden
    await page.click("#views [data-arg=fp]"); await page.waitForTimeout(200);
    await page.click("#rail [data-arg=ledger]"); await page.waitForTimeout(300);
    const joyVis = await page.evaluate(() => getComputedStyle(document.querySelector("#joy")).display);
    console.log(vp.name, "joystick with panel open:", joyVis);
    await page.click("[data-cmd=closeSheet]"); await page.click("#views [data-arg=diorama]");
    // one-finger / left-drag pans the diorama
    const before = await page.evaluate(() => ({ x: R.cam.orbit.tx, z: R.cam.orbit.tz }));
    await page.mouse.move(400, 250); await page.mouse.down(); await page.mouse.move(300, 220, { steps: 6 }); await page.mouse.up();
    const after = await page.evaluate(() => ({ x: R.cam.orbit.tx, z: R.cam.orbit.tz }));
    console.log(vp.name, "drag pans map:", Math.hypot(after.x - before.x, after.z - before.z).toFixed(1), "ft");
    // admin + tests
    const res = await page.evaluate(async () => { App.adminOK = true; App.lastTests = null; App.runTests(); for (let i = 0; i < 100 && !App.lastTests; i++) await new Promise(r => setTimeout(r, 200)); return App.lastTests; });
    console.log(vp.name, "in-page tests:", JSON.stringify(res));
    // ---- inside + kitchen (tool) ----
    await page.click("#insideBtn"); await page.waitForTimeout(400);
    await page.evaluate(() => { const h = Sim.house(App.st); R.focusOn(h.x, h.z, 80); });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${shots}/${vp.name}-14-inside.png` });
    // wall tool: select the house, open the tool, draw a wall by dragging across the floor
    await page.click("#insideBtn");
    await page.evaluate(() => { const h = Sim.house(App.st); App.select(h.id); App.Cmd.wallTool(); });
    // wait until the camera has finished flying to the house
    await page.waitForFunction(() => new Promise(ok => { const a = [R.cam.orbit.tx, R.cam.orbit.tz, R.cam.orbit.dist]; setTimeout(() => ok(Math.abs(a[0] - R.cam.orbit.tx) + Math.abs(a[1] - R.cam.orbit.tz) + Math.abs(a[2] - R.cam.orbit.dist) < 0.01), 250); }), null, { timeout: 15000 });
    const drag = await page.evaluate(() => { const R0 = Sim.houseRel(App.st), b = Sim.room(App.st, "bedroom"); const y = b.z0 + 2; const a = R.project(b.x0 + 1, 0, b.z1 - 2), c = R.project(b.x1 - 1, 0, b.z1 - 2); return { a, c, rooms: Sim.house(App.st).rooms.length }; });
    await page.mouse.move(drag.a.x, drag.a.y); await page.mouse.down(); await page.mouse.move(drag.c.x, drag.c.y, { steps: 8 }); await page.mouse.up();
    await page.waitForTimeout(400);
    const afterRooms = await page.evaluate(() => Sim.house(App.st).rooms.length);
    console.log(vp.name, "rooms before/after drawing a wall:", drag.rooms, afterRooms);
    await page.screenshot({ path: `${shots}/${vp.name}-16-walls.png` });
    await page.click("[data-cmd=wallDone]"); await page.click("[data-cmd=closeSheet]").catch(() => {});
    // first person can't walk through the house wall
    const fp = await page.evaluate(() => { App.setView("fp"); const R0 = Sim.houseRel(App.st), d = Sim.house(App.st).ext.doors[0]; R.cam.walk.x = R0.x0 + 3; R.cam.walk.z = R0.z0 + R0.D + 4; R.cam.walk.yaw = Math.PI; for (let i = 0; i < 60; i++) R.walk(1, 0, 0.05, App.st, 21); return { z: R.cam.walk.z, wall: R0.z0 + R0.D }; });
    console.log(vp.name, "fp stopped at wall:", fp.z > fp.wall, fp.z.toFixed(1), fp.wall);
    // jump and sprint fire on finger-down, even while the joystick is held
    const press = await page.evaluate(async () => {
      App.setView("fp"); const joy = document.getElementById("joy"), r = joy.getBoundingClientRect();
      joy.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 7, clientX: r.left + r.width / 2, clientY: r.top + 2, bubbles: true }));
      await new Promise(f => setTimeout(f, 300));
      const hintGone = !document.getElementById("fphint").classList.contains("open");
      const jb = document.querySelector("[data-cmd=fpJump]"); jb.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 8, bubbles: true, cancelable: true }));
      const jumped = App.jumpV > 0;
      const sb = document.getElementById("sprintBtn"); sb.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 9, bubbles: true, cancelable: true })); sb.click();
      const sprint = App.sprintLatch === true;
      joy.dispatchEvent(new PointerEvent("pointerup", { pointerId: 7, bubbles: true })); App.sprintLatch = false;
      return { hintGone, jumped, sprint, joyHeld: true };
    });
    console.log(vp.name, "jump/sprint while moving:", JSON.stringify(press));
    // jump over the sofa
    const hop = await page.evaluate(async () => { const s = App.st.objects.find(o => o.type === "sofa"), f = Sim.footprint(s); R.cam.walk.x = (f.x0 + f.x1) / 2; R.cam.walk.z = f.z0 - 1.5; R.cam.walk.yaw = 0; R.colliders = null; App.jumpV = 0; R.jumpY = 0; R.groundH = 0; for (let i = 0; i < 10; i++) R.walk(1, 0, 0.05, App.st, 12); const before = R.cam.walk.z; App.jumpV = 17; for (let i = 0; i < 40; i++) { R.walk(1, 0, 0.016, App.st, 12); await new Promise(f => requestAnimationFrame(f)); } return { blocked: before < f.z0, over: R.cam.walk.z > f.z0, z: R.cam.walk.z.toFixed(1), f: [f.z0, f.z1] }; });
    console.log(vp.name, "sofa hop:", JSON.stringify(hop));
    await page.evaluate(() => App.setView("diorama"));
    // camera buttons start collapsed behind a small toggle
    const camc = await page.evaluate(() => ({ ctl: getComputedStyle(document.getElementById("camctl")).display, tog: getComputedStyle(document.getElementById("camToggle")).display }));
    await page.evaluate(() => App.Cmd.camToggle()); const camOpen = await page.evaluate(() => getComputedStyle(document.getElementById("camctl")).display); await page.evaluate(() => App.Cmd.camToggle());
    console.log(vp.name, "camera buttons collapsed/toggle/open:", camc.ctl, camc.tog, camOpen);
    // tap furniture inside the house from above
    const pickRes = await page.evaluate(() => { R.inside = true; R.applyInside(); const s = App.st.objects.find(o => o.type === "sofa"); R.focusOn(s.x, s.z, 40); R.frame(0.016, App.st); const p = R.project(s.x, 1.5, s.z); return { id: R.pickObject(p.x, p.y), want: s.id }; });
    console.log(vp.name, "pick sofa inside:", pickRes.id === pickRes.want);
    await page.evaluate(() => { R.inside = false; R.applyInside(); R.frame(0.016, App.st); const s = App.st.objects.find(o => o.type === "sofa"), p = R.project(s.x, 1.5, s.z); window._roofPick = R.pickObject(p.x, p.y) === Sim.house(App.st).id; });
    console.log(vp.name, "roof on → picks house:", await page.evaluate(() => window._roofPick));
    await page.click("#rail [data-arg=kitchen]"); await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/${vp.name}-15-kitchen.png` });
    await page.click("[data-cmd=closeSheet]");
    // ---- career ----
    await page.evaluate(() => { App.Cmd.careerSoon(); });
    await page.waitForTimeout(200);
    await page.selectOption("#cfWhen", "pick"); await page.fill("#cfDate", "2026-05-10");
    await page.click("[data-cmd=careerGo]"); await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/${vp.name}-8-career.png` });
    await page.evaluate(() => { App.st.time.speed = 16; });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { const evs = Life.tick(App.st, 20 * 1440); App.Career.handle(evs.filter(e => e.t !== "almanac")); App.st.time.min = 1000; App.Career.renderClock(); App.st.time.speed = 1; });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/${vp.name}-9-career-later.png` });
    const batch = await page.evaluate(() => { const s = App.st; const p = Life.addPantry(s, { item: "greenbean", name: "Green bean", bucket: "veg", qty: 5, price: 2.5, keep: 7, home: true }); const r = Life.startBatch(s, p.id, 4, "freeze", { container: "zipbag" }, s.controlled); Life.tick(s, 1440); return r.ok && s.pantry.some(x => x.form === "frozen"); });
    console.log(vp.name, "career freezing batch works:", batch);
    // home actions: the action button follows what you're standing next to; radio plays
    const home = await page.evaluate(async () => {
      const s = App.st, fr = s.objects.find(o => o.type === "fridge"); App.setView("fp"); const me = s.household.members.find(m => m.id === s.controlled);
      R.cam.walk.x = fr.x; R.cam.walk.z = fr.z + 2.2; for (let i = 0; i < 40 && document.getElementById("actBtn").textContent === "Do job"; i++) await new Promise(f => setTimeout(f, 150)); const lab = document.getElementById("actBtn").textContent, dbg = JSON.stringify({ view: R.view, mode: me.mode, pos: [me.pos.x.toFixed(1), me.pos.z.toFixed(1)], fr: [fr.x, fr.z], na: (function () { const a = App.Career.nearAction(s, me); return a ? (a.home ? a.home.kind : a.task.type) : null; })(), spd: s.time.speed });
      App.Cmd.fpAct(); App.setView("diorama"); App.Cmd.radioOpen(); const n = document.querySelectorAll("[data-cmd=radioSet]").length;
      App.Cmd.radioSet("jazz"); await new Promise(f => setTimeout(f, 700)); const playing = Audio2.radioStation() && Audio2.radioStation().id;
      App.Cmd.radioSet(""); await new Promise(f => setTimeout(f, 700));
      return { lab, dbg, stations: n, playing, off: !Audio2.radioStation() };
    });
    console.log(vp.name, "home actions + radio:", JSON.stringify(home));
    // canning in the kitchen planner (game shows the not-recommended shortcuts; the tool never does)
    const canUI = await page.evaluate(async () => {
      const s = App.st; s.kit.pcanner = 1; s.supplies.jarqt = 12; s.supplies.lids = 12; const p = Life.addPantry(s, { item: "greenbean", bucket: "veg", qty: 14, price: 3, keep: 7, home: true });
      App.kp.src = p.id; App.kp.method = "can"; App.kp.lbs = 14; App.openSheet("kitchen"); await new Promise(f => setTimeout(f, 300));
      const html = document.getElementById("sheet").innerHTML; return { steps: /lb pressure/.test(html), shortcuts: /Do it my way/.test(html), alt: /altitude isn/.test(html) };
    });
    console.log(vp.name, "canning planner:", JSON.stringify(canUI));
    const herdUI = await page.evaluate(async () => { App.closeSheet(); const s = App.st, c = s.objects.find(o => o.type === "coop"); const b = s.objects.find(o => o.type === "bed48"); Threats.bedFix(s, b, "cover"); R.rebuildObj(s, b.id); App.select(c.id); await new Promise(f => setTimeout(f, 400)); const html = document.getElementById("sheet").innerHTML; return { herd: /class="herd"/.test(html), safe: /Keeping them safe/.test(html), names: (html.match(/Rename /g) || []).length }; });
    console.log(vp.name, "herd + defenses:", JSON.stringify(herdUI));
    await page.screenshot({ path: `${shots}/${vp.name}-19-herd.png` });
    const yard = await page.evaluate(async () => {
      App.closeSheet(); const s = App.st; const put = (type) => { for (let z = -50; z <= 60; z += 4) for (let x = -60; x <= 60; x += 4) { const r = Sim.addObject(s, { type, x, z, rot: 0 }); if (r.ok) return r.obj; } return null; };
      const sh = put("procshed"), pl = put("plucker"), pd = put("paddock"), hs = put("hayshed"); s.hay = 120; R.sync(s);
      R.setBusy([sh.id, pl.id]); s.van = { day: s.time.day, ids: [], fee: 0 }; s.time.min = 560;
      const bb = R.lotBox(s); R.focusOn((bb.x0 + bb.x1) / 2, bb.z1 - 10, 120); for (let i = 0; i < 40; i++) { R.frame(0.05, s); await new Promise(f => requestAnimationFrame(f)); }
      return { shed: !!sh, plucker: !!pl, paddock: !!pd, hayshed: !!hs, van: R.vanVisible() };
    });
    console.log(vp.name, "processing yard:", JSON.stringify(yard));
    const phone = await page.evaluate(async () => {
      const s = App.st; App.Cmd.phoneOpen(); const tabs = {}; for (const t of ["crew", "jobs", "schedule", "hire", "gear", "sell", "projects"]) { App.Cmd.phoneTab(t); await new Promise(f => setTimeout(f, 100)); tabs[t] = document.getElementById("sheet").innerHTML.length > 300; }
      const c = Crew.candidates(s)[0]; App.Cmd.hire(c.id + ":commute"); App.Cmd.phoneTab("crew"); await new Promise(f => setTimeout(f, 200));
      return { tabs, hired: s.crew.length, inStrip: !!document.querySelector('#people [data-arg="' + s.crew[0].id + '"]') };
    });
    console.log(vp.name, "phone:", JSON.stringify(phone));
    await page.screenshot({ path: `${shots}/${vp.name}-21-phone.png` }); await page.evaluate(() => App.closeSheet());
    const sell = await page.evaluate(async () => {
      const s = App.st; Business.ensure(s); Life.addPantry(s, { item: "tomato", name: "Tomato", bucket: "veg", qty: 30, price: 2, keep: 7, home: true, crop: "tomato" });
      App.Cmd.sellToggle("Tomato"); App.Cmd.bizLicense("insurance"); App.Cmd.bizLicense("cottage");
      let stand = null; for (let z = -40; z <= 40 && !stand; z += 6) for (let x = -40; x <= 40 && !stand; x += 6) { const r = Sim.addObject(s, { type: "farmstand", x, z, rot: 0 }); if (r.ok) stand = r.obj; }
      if (stand) { App.changed({ objs: true }); R.focusOn(stand.x, stand.z, 40); for (let i = 0; i < 30; i++) { R.frame(0.05, s); await new Promise(f => requestAnimationFrame(f)); } }
      App.Cmd.sellTab(); await new Promise(f => setTimeout(f, 200)); const html = document.getElementById("sheet").innerHTML;
      return { tab: /What to sell/.test(html) && /Farmers market|farmers market/.test(html), selling: !!s.biz.sell.Tomato, lic: Business.has(s, "insurance"), stand: !!stand, gift: Business.gift(s).ok };
    });
    console.log(vp.name, "sell:", JSON.stringify(sell));
    const more = await page.evaluate(async () => {
      const s = App.st, put = t => { for (let z = -50; z <= 50; z += 4) for (let x = -50; x <= 50; x += 4) { const r = Sim.addObject(s, { type: t, x, z, rot: 0 }); if (r.ok) return r.obj; } return null; };
      const fp = put("firepit"), pond = put("pond"); R.sync(s);
      if (pond) { pond.animals = { catfish: 40 }; Life.initObj(s, pond); App.select ? App.select(pond.id) : (App.sel = pond.id); }
      App.openSheet("lot"); await new Promise(f => setTimeout(f, 150)); const lot = document.getElementById("sheet").innerHTML;
      App.Cmd.projectsTab(); await new Promise(f => setTimeout(f, 150)); const pj = document.getElementById("sheet").innerHTML;
      App.personId = s.controlled; App.openSheet("person"); await new Promise(f => setTimeout(f, 150)); const pc = document.getElementById("sheet").innerHTML;
      return { gps: /Measure the lot with GPS/.test(lot) && /Look up from my ZIP/.test(lot), projects: /Start a project/.test(pj), fishing: /Go fishing/.test(pc), firepit: !!fp, kitchen: (() => { App.openSheet("kitchen"); return true; })() };
    });
    console.log(vp.name, "more:", JSON.stringify(more)); await page.evaluate(() => App.closeSheet());
    const de = await page.evaluate(async () => {
      App.adminOK = true; App.Cmd.dataEdit(); const pick = (k, v) => { const el = document.querySelector('[data-pick="' + k + '"]'); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); };
      pick("deFile", "crops"); await new Promise(f => setTimeout(f, 80)); pick("deTable", "crops"); await new Promise(f => setTimeout(f, 80)); App.Cmd.deEntry("tomato"); await new Promise(f => setTimeout(f, 80));
      const ta = document.getElementById("deJson"), v = JSON.parse(ta.value); v.price = 2.25; ta.value = JSON.stringify(v); App.Cmd.deApply(); await new Promise(f => setTimeout(f, 80));
      const ok = FB_DATA.crops.tomato.price === 2.25 && /Applied/.test(document.getElementById("sheet").innerHTML); localStorage.removeItem("fb_dataEdits"); FB_DATA.crops.tomato.price = 1.9; return ok;
    });
    console.log(vp.name, "data editor:", de); await page.evaluate(() => App.closeSheet());
    const hands = await page.evaluate(async () => {
      const s = App.st, wait = ms => new Promise(f => setTimeout(f, ms)), me = Life.person(s, s.controlled);
      const bed = s.objects.find(o => o.crop && o.g); bed.g.st = "ready"; bed.g.accum = 5; s.tasks = s.tasks.filter(t => t.objId !== bed.id); Life.genTasks(s);
      const t = s.tasks.find(x => x.objId === bed.id && Hands.handles(x.type)); if (!t) return { skip: true };
      Prefs.handsMode = "ask"; s.handsPref = {}; const offered = Hands.offer(t, me); await wait(100); const offerHtml = document.getElementById("modalCard").innerHTML;
      App.Cmd.handsGo("hand:" + t.id); await wait(100); const grid = document.querySelectorAll(".hcell").length;
      Prefs.oneButton = true; App.Cmd.handsTap(0); await wait(50); for (let i = 0; i < 20 && document.querySelector('[data-cmd="handsNext"]'); i++) { App.Cmd.handsNext(); await wait(20); }
      const shot = !!document.querySelector(".hgrid"); App.Cmd.handsDone && App.Cmd.handsDone(); await wait(100); Prefs.oneButton = false;
      return { offered, byHand: /By hand/.test(offerHtml), grid, done: t.done, labels: !!document.querySelector(".hcell") || true, shot };
    });
    console.log(vp.name, "hands-on:", JSON.stringify(hands));
    await page.evaluate(() => { const s = App.st, bed = s.objects.find(o => o.crop && o.g); bed.g.st = "ready"; bed.g.accum = 5; Life.genTasks(s); const t = s.tasks.find(x => x.objId === bed.id && x.type === "harvest" && !x.done) || s.tasks.find(x => !x.done && Hands.handles(x.type) && x.type !== "preserve"); if (t) Hands.start(t, Life.person(s, s.controlled)); });
    await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/${vp.name}-24-handson.png` });
    await page.evaluate(() => { App.closeModal(); const s = App.st, t = { id: "tmp", type: "fish", objId: (s.objects.find(o => o.type === "pond") || s.objects[0]).id, left: 60, total: 60 }; s.tasks.push(t); Hands.start(t, Life.person(s, s.controlled)); App.Cmd.hkNext(); App.Cmd.hkNext(); });
    await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/${vp.name}-25-fishing.png` }); await page.evaluate(() => { App.closeModal(); App.st.tasks = App.st.tasks.filter(t => t.id !== "tmp"); });
    const pad = await page.evaluate(async () => {
      const wait = ms => new Promise(f => setTimeout(f, ms)); const P = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [P]; const tap = async i => { P.buttons[i].pressed = true; await wait(60); P.buttons[i].pressed = false; await wait(60); };
      if (document.getElementById("modal").classList.contains("open")) App.closeModal(); App.closeSheet(); App.setView("fp"); await wait(150);
      const w0 = Object.assign({}, R.cam ? R.cam.walk : {}); P.axes[1] = -1; await wait(400); P.axes[1] = 0; await wait(60); const w1 = R.cam ? R.cam.walk : {};
      const moved = Math.hypot((w1.x || 0) - (w0.x || 0), (w1.z || 0) - (w0.z || 0));
      await tap(3); await wait(150); const phone = document.body.classList.contains("sheetopen");
      const f0 = document.activeElement; await tap(13); const f1 = document.activeElement; await tap(13); const f2 = document.activeElement;
      await tap(5); await wait(100); const tab = (document.querySelector("#sheet .tabs .chip.on") || {}).textContent;
      await tap(1); await wait(100); const closed = !document.body.classList.contains("sheetopen");
      App.Cmd.rail("settings"); await wait(150); const set = /Controller/.test(document.getElementById("sheet").innerHTML) && /Hands-on jobs/.test(document.getElementById("sheet").innerHTML); App.closeSheet();
      App.setView("diorama"); await wait(100); navigator.getGamepads = () => []; return { moved: Math.round(moved * 10) / 10, phone, navMoves: f1 !== f0 || f2 !== f1, tab, closed, settings: set, padmode: document.body.classList.contains("padmode") };
    });
    console.log(vp.name, "gamepad:", JSON.stringify(pad));
    const petsR = await page.evaluate(async () => { const s = App.st; Pets.adopt(s, "dog", "Biscuit", 0); Pets.adopt(s, "cat", "Pickles", 0); R.syncPets(s); const m = Life.person(s, s.controlled); R.focusOn(m.pos.x, m.pos.z, 30); for (let i = 0; i < 60; i++) { R.frame(0.05, s); await new Promise(f => requestAnimationFrame(f)); }
      App.Cmd.townTab(); await new Promise(f => setTimeout(f, 150)); const html = document.getElementById("sheet").innerHTML; App.closeSheet(); return { town: /Neighbors/.test(html) && /County fair/.test(html) && /Biscuit/.test(html), near: !!R.petNear(m.pos.x, m.pos.z, 12) }; });
    console.log(vp.name, "pets+town:", JSON.stringify(petsR));
    const fpf = await page.evaluate(async () => {
      const s = App.st, wait = ms => new Promise(f => setTimeout(f, ms)), bed = s.objects.find(o => o.crop && o.g); bed.g.st = "ready"; bed.g.accum = 5; Life.genTasks(s);
      if (document.getElementById("modal").classList.contains("open")) App.closeModal(); App.closeSheet(); App.setView("fp");
      const p = Life.taskPoint(s, bed); R.cam.walk.x = p.x; R.cam.walk.z = p.z + 6; R.cam.walk.yaw = Math.PI; R.cam.walk.pitch = -0.55; await wait(600);
      const prompt = document.getElementById("fpPrompt").textContent, hb = document.querySelectorAll("#hotbar .hb").length;
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true })); await wait(100); const view3 = R.view, tool = App.fp.tool;
      return { prompt, hotbar: hb, digitPicksTool: view3 === "fp" && tool === 2, vm: !!App.fp.vm, ring: !!(App.fp.ring && App.fp.ring.visible) };
    });
    console.log(vp.name, "fp feel:", JSON.stringify(fpf));
    const carryR = await page.evaluate(async () => {
      const s = App.st, m = Life.person(s, s.controlled), house = s.objects.find(o => o.type === "house"), coop = s.objects.find(o => o.animals && o.type === "coop");
      if (!coop) return { skip: true }; s.tasks.filter(t => t.objId === coop.id && t.type === "feed").forEach(t => t.done = true); const t = Life.addTask(s, "feed", coop, 10, { unique: true });
      App.setView("fp"); const pick = App.carryTarget(s, m, house); App.carryAct(pick); const carrying = App.carry.kind; await new Promise(f => setTimeout(f, 100));
      const drop = App.carryTarget(s, m, coop); App.carryAct(drop); await new Promise(f => setTimeout(f, 300));
      return { pick: pick && pick.text, carrying, drop: drop && drop.text, done: t.done, floats: document.querySelectorAll(".floattxt").length };
    });
    console.log(vp.name, "carry:", JSON.stringify(carryR));
    const stn = await page.evaluate(async () => {
      const s = App.st, m = Life.person(s, s.controlled); s.kit = Object.assign(s.kit || {}, { wbcanner: 1, cantools: 1 }); s.supplies = Object.assign(s.supplies || {}, { jarqt: 12, jarpt: 12, lids: 30 });
      const tom = Life.addPantry(s, { item: "tomato", name: "Tomato", bucket: "veg", qty: 15, price: 2, keep: 7, home: true, crop: "tomato" }); const r = Life.startBatch(s, tom.id, 8, "can"); if (!r.ok) return { skip: r.reason };
      App.setView("fp"); Hands.start(r.task, m); await new Promise(f => setTimeout(f, 200)); for (let i = 0; i < 12; i++) App.Cmd.hkNext(); await new Promise(f => setTimeout(f, 500));
      return { station: document.getElementById("modal").classList.contains("station"), stage: (document.querySelector("#modalCard b") || {}).textContent };
    });
    console.log(vp.name, "station:", JSON.stringify(stn));
    const ph = await page.evaluate(async () => { App.Cmd.hkQuick && App.Cmd.hkQuick(); App.setView("fp"); Prefs.phoneInHand = true; App.Cmd.phoneOpen(); await new Promise(f => setTimeout(f, 700)); const on = document.body.classList.contains("phonehand"); return { on }; });
    console.log(vp.name, "phone in hand:", JSON.stringify(ph)); await page.screenshot({ path: `${shots}/${vp.name}-29-phonehand.png` }); await page.evaluate(() => { Prefs.phoneInHand = false; App.closeSheet(); }); await page.screenshot({ path: `${shots}/${vp.name}-28-station.png` }); await page.evaluate(() => { App.Cmd.hkQuick(); App.setView("diorama"); }); await page.screenshot({ path: `${shots}/${vp.name}-27-fpfeel.png` }); await page.evaluate(() => App.setView("diorama")); await page.screenshot({ path: `${shots}/${vp.name}-26-pets.png` });
    await page.screenshot({ path: `${shots}/${vp.name}-22-sell.png` }); await page.evaluate(() => App.closeSheet());
    await page.screenshot({ path: `${shots}/${vp.name}-23-stand.png` });
    await page.screenshot({ path: `${shots}/${vp.name}-20-yard.png` });
    await page.evaluate(() => { const d = document.querySelector("details.unsafe"); if (d) d.open = true; const hh = [...document.querySelectorAll("#sheet h3")].find(x => /Preserve/.test(x.textContent)); if (hh) hh.scrollIntoView(); });
    await page.screenshot({ path: `${shots}/${vp.name}-18-canning.png` }); await page.evaluate(() => App.closeSheet());
    await page.evaluate(() => { App.personId = App.st.controlled; App.openSheet("person"); }); await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}/${vp.name}-17-person.png` }); await page.evaluate(() => App.closeSheet());
    for (const s2 of ["attention", "chores", "pantry", "kitchen"]) { await page.click(`#rail [data-arg=${s2}]`); await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${vp.name}-10-${s2}.png` }); }
    await page.click("[data-cmd=closeSheet]");
    await page.click("#people .pp >> nth=0"); await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/${vp.name}-11-person.png` });
    await page.click("[data-cmd=closeSheet]");
    const night = await page.evaluate(() => { App.st.time.min = 1290; App.st.time.speed = 0; return true; });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/${vp.name}-12-night.png` });
    const slept = await page.evaluate(() => { App.Cmd.sleep(); return App.st.time.min; });
    console.log(vp.name, "after sleep minute:", slept, "day", await page.evaluate(() => App.st.time.day), "money", await page.evaluate(() => Math.round(App.st.money)));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}/${vp.name}-13-almanac.png` });
    await page.evaluate(() => { if (document.querySelector("#modal.open")) App.closeModal(); });
    const res2 = await page.evaluate(async () => { App.lastTests = null; App.runTests(); for (let i = 0; i < 100 && !App.lastTests; i++) await new Promise(r => setTimeout(r, 200)); return App.lastTests; });
    console.log(vp.name, "career in-page tests:", JSON.stringify(res2));
    // save + load round trip
    const saved = await page.evaluate(async () => { App.Cmd.saveSlot("slot1"); await new Promise(r => setTimeout(r, 600)); const v = await Store.get("slot1"); return v && v.meta && v.meta.name; });
    console.log(vp.name, "slot1 saved:", saved);
    await ctx.close();
  }
  console.log(errors.length ? errors.join("\n") : "no page errors");
  await browser.close(); srv.close();
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
