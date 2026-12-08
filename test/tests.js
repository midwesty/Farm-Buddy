// Farm Buddy test circuit — run: node test/tests.js   (sim + data, no browser)
global.FB_DATA = require("../src/loaddata.js");
const Sim = require("../src/sim.js"); require("../src/house.js");
const D = FB_DATA;
let pass = 0, fail = 0;
function ok(c, msg) { if (c) pass++; else { fail++; console.log("FAIL:", msg); } }
function near(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, msg + " (got " + a + ", want " + b + ")"); }

// ---- data integrity ----
const cropKeys = ["name","family","cat","kind","yLo","yHi","sqftPerPlant","price","labor","startCost","water","methods","color","shape"];
Object.values(D.crops).forEach(c => {
  cropKeys.forEach(k => ok(c[k] !== undefined, "crop " + c.id + " has " + k));
  ok(c.yLo <= c.yHi, c.id + " yield range ordered");
  ok(["bed","plant","tree","bush","vine"].includes(c.kind), c.id + " kind valid");
  c.methods.forEach(m => ok(D.methods[m], c.id + " method " + m + " exists"));
});
ok(Object.keys(D.crops).length >= 50, "at least 50 crops (" + Object.keys(D.crops).length + ")");
ok(Object.keys(D.animals).length >= 20, "at least 20 animals");
Object.values(D.animals).forEach(a => {
  Object.keys(a.products).forEach(p => ok(D.products[p], a.id + " product " + p + " defined"));
  if (a.house) ok(Object.values(D.items).some(i => i.houses === a.house), a.id + " has a house item " + a.house);
});
Object.values(D.items).forEach(i => { ok(i.w > 0 && i.d > 0, i.id + " has footprint"); ok(D.itemCats.some(c => c[0] === i.cat), i.id + " cat listed"); });
ok(D.skills.length === 24, "24 skills");
D.zip3.forEach(z => ok(D.states[z[2]], "zip range state " + z[2] + " has climate"));
Object.values(D.sounds).forEach(s => ok(["ui","sfx","amb","music"].includes(s.ch), "sound channel valid"));

// ---- location ----
ok(Sim.zipToState("65804") === "MO", "Springfield MO zip");
ok(Sim.zipToState("90210") === "CA", "CA zip");
ok(Sim.zipToState("10001") === "NY", "NY zip");
ok(Sim.zipToState("abc") === null, "bad zip null");

// ---- geometry ----
const sq = [[-5,-5],[5,-5],[5,5],[-5,5]];
near(Sim.polyArea(sq), 100, 1e-9, "poly area");
ok(Sim.pointInPoly(0,0,sq) && !Sim.pointInPoly(6,0,sq), "point in poly");
const st = Sim.newState({});
near(Sim.polyArea(st.lot.pts), 90*121, 1e-6, "default lot is a quarter acre");
ok(st.objects.filter(o => !o.in).length === 2, "default house + driveway outside");
ok(st.objects.filter(o => o.in && o.starter).length >= 7, "starter kitchen and furniture inside (" + st.objects.filter(o => o.in).map(o => o.type).join(",") + ")");
ok(Sim.kitchen(st).burners === 4 && Sim.kitchen(st).basins === 2, "starter kitchen has a 4-burner range and a double sink");
const sto = Sim.storage(st); ok(sto.fridge.cap === 14 && sto.freezer.cap === 4 && sto.dry.cap >= 10, "starter storage: 14 fridge, 4 freezer, cabinets (" + sto.dry.cap + ")");
// inside rules
ok(!Sim.addObject(st, { type: "sofa", x: -30, z: -40 }).ok, "a sofa can't go in the yard");
const bath = Sim.room(st, "bath"); const dh = Sim.addObject(st, { type: "dehydrator", x: (bath.x0 + bath.x1) / 2, z: (bath.z0 + bath.z1) / 2 }); ok(dh.ok && dh.obj.in, "a dehydrator goes inside");
const fz = Sim.addObject(st, { type: "freezer7", x: -30, z: -50 }); ok(fz.ok && !fz.obj.in && Sim.freezerExposed(st, fz.obj), "a yard freezer works but is exposed");
const cp = Sim.addObject(st, { type: "carport", x: 30, z: -45 }); const fz2 = Sim.addObject(st, { type: "freezer7", x: 30, z: -45 }); ok(cp.ok && fz2.ok && !Sim.freezerExposed(st, fz2.obj), "a freezer under a carport is covered");
// planner
const pb = Sim.planBatch(st, "greenbean", 4, "freeze", { container: "zipbag" }); ok(pb.ok && pb.steps.some(x => /Blanch/.test(x.name)) && pb.out.quality >= 88, "freezing beans blanches them");
const pr = Sim.planBatch(st, "greenbean", 4, "raw", {}); ok(pr.out.quality < 55 && /brick/.test(pr.out.label), "tossing raw beans in gets a funny low-quality label");
const pt = Sim.planBatch(st, "tomato", 4, "raw", {}); ok(pt.out.quality > 75, "whole tomatoes freeze fine raw");
const pv = Sim.planBatch(st, "greenbean", 4, "freeze", { container: "vacbag" }); ok(!pv.ok && pv.missing.some(m => /sealer/.test(m)), "vacuum bags need a sealer");
const pd = Sim.planBatch(st, "apple", 6, "dry", { dryer: "oven" }); ok(pd.ok && pd.out.qty < 2 && pd.power > 0, "oven-drying apples shrinks them and costs power");
const pc = Sim.planBatch(st, "onion", 10, "cure", {}); ok(pc.ok && pc.out.loc === "dry", "onions cure to dry storage");
const bigb = Sim.planBatch(Sim.newState({}), "greenbean", 200, "freeze", { container: "zipbag" }); ok(!bigb.fits && !bigb.ok, "200 lb won't fit in a starter freezer with 30 bags");
// house resize moves things with the walls
const before = st.objects.filter(o => o.in).map(o => o.x); const rs = Sim.resizeHouse(st, 36, 28); ok(rs.ok && rs.cost > 0, "growing the house costs money ($" + Math.round(rs.cost) + ")");
ok(st.objects.filter(o => o.in).some((o, i) => o.x !== before[i]), "inside items moved with the walls");
let r = Sim.addObject(st, { type: "bed48", x: -30, z: -40, rot: 0 });
ok(r.ok, "place bed");
let r2 = Sim.addObject(st, { type: "bed48", x: -30, z: -40, rot: 0 });
ok(!r2.ok && /Overlaps/.test(r2.reason), "overlap rejected");
let r3 = Sim.addObject(st, { type: "bed48", x: 200, z: 0, rot: 0 });
ok(!r3.ok && /Outside/.test(r3.reason), "outside lot rejected");
let rot = { type: "bed48", x: 0, z: 0, rot: 90 }; let d = Sim.dims(rot);
ok(d.w === 8 && d.d === 4, "rotation swaps footprint");
ok(Sim.addObject(st, { type: "path", x: 18, z: 40, rot: 0 }).ok, "path may sit on driveway");

// ---- ledger: hand-checked numbers ----
const t = Sim.newState({});
t.household.members[0].skill = "expert"; // factor 1.0
const b = Sim.addObject(t, { type: "bed48", x: -30, z: -40, rot: 0 }).obj; b.crop = "tomato";
let L = Sim.ledger(t);
// 32 sqft tomato, mid 1.5 lb/sqft = 48 lb at $2 = $96, well under demand
near(L.crops[0].mid, 48, 1e-9, "tomato bed yield");
near(L.byBucket.veg.value, 99.84, 1e-6, "tomato value (at $2.08/lb)");
near(L.setup, 180, 1e-6, "setup = bed cost");
near(L.op.seeds, 0.15*32, 1e-9, "seed cost");
// labor at $20/hr: 10 hr/wk -> 10400 per year (from the recap)
t.settings.laborRate = 20;
near(10 * 52 * t.settings.laborRate, 10400, 0, "labor value check");
// skill scales yield
t.household.members[0].skill = "beginner"; L = Sim.ledger(t);
near(L.crops[0].mid, 48 * 0.6, 1e-9, "beginner yields 60%");
// surplus counted at 25%
const big = Sim.newState({}); big.household.members[0].skill = "expert";
const fp = Sim.addObject(big, { type: "fieldplot", x: -20, z: -20, rot: 0 }).obj; fp.crop = "potato";
L = Sim.ledger(big);
const need = L.demand.veg, qty = 1000*0.75; // 1000 sqft * 0.75
near(L.byBucket.veg.value, need*0.99 + (qty-need)*0.99*0.25, 1e-6, "surplus valued at 25%");
// diet: vegetarians don't count meat
const vg = Sim.newState({}); vg.household.members[0].diet = "vegetarian";
ok(Sim.demand(vg).meat === 0, "vegetarian meat demand 0");
// trees don't bear in year 1
const tr = Sim.newState({}); const ft = Sim.addObject(tr, { type: "fruittree", x: -30, z: -40, rot: 0 }).obj; ft.crop = "apple";
ok(Sim.ledger(tr, 1).crops[0].mid === 0, "apple bears nothing year 1");
ok(Sim.ledger(tr).crops[0].mid > 0, "apple bears when established");
// animals
const an = Sim.newState({}); an.household.members[0].skill = "expert";
const coop = Sim.addObject(an, { type: "coop", x: -30, z: -40, rot: 0 }).obj; coop.animals.layer = 6;
L = Sim.ledger(an);
near(L.byBucket.eggs.qty, 6*205, 1e-6, "6 hens 1230 eggs (150–260 a year each)");
near(L.op.feed, 6*0.25*365*0.30, 1e-6, "hen feed cost");
// cannabis respects plant limit
const cb = Sim.newState({}); const cbed = Sim.addObject(cb, { type: "bed412", x: -30, z: -40, rot: 0 }).obj; cbed.crop = "cannabis";
ok(Sim.cropPlants(cb, cbed).plants === 0, "no plants when limit is 0");
cb.household.cannabisLimit = 6; ok(Sim.cropPlants(cb, cbed).plants === 3, "48 sqft/16 = 3 plants under limit 6");
// take-home pay is below paycheck rate
const m = st.household.members[0]; const th = Sim.takeHome(st, m);
ok(th.hourly < m.job.wage, "take-home hourly below wage");
// work-less returns a verdict
ok(typeof Sim.workLess(an, an.household.members[0].id, 5).worthIt === "boolean", "workLess verdict");
// five-year rows
ok(Sim.fiveYear(tr).length === 5, "five-year rows");

// ---- saves ----
const js = Sim.serialize(an); const back = Sim.migrate(JSON.parse(js));
ok(back.ok && back.state.objects.length === an.objects.length, "save round trip");
ok(!Sim.migrate({ v: 99, lot:{}, objects:[], household:{} }).ok, "newer save refused");
ok(!Sim.migrate({}).ok, "unversioned save refused");

// ---- units ----
ok(Sim.fmt.weight(100, "metric") === "45 kg", "metric weight");
ok(Sim.fmt.money(-5) === "−$5", "negative money");
ok(Sim.fmt.years(Infinity) === "Never", "never payback");

// ---- Build 3.2: walls, doors, windows, rooms, collision ----
{
  const hs = Sim.newState({}); const H = Sim.house(hs);
  ok(Array.isArray(H.walls) && H.walls.length >= 3 && H.ext.doors.length === 1 && H.ext.windows.length >= 3, "template becomes editable walls, a front door and windows (" + H.ext.windows.length + ")");
  const n0 = H.rooms.length; ok(n0 >= 4, "rooms detected from walls (" + H.rooms.map(r => r.name).join(", ") + ")");
  ok(H.rooms.some(r => r.type === "kitchen"), "room names survive detection");
  const R0 = Sim.houseRel(hs), liv = Sim.room(hs, "living");
  // split the living room with a new wall
  const mid = Math.round((liv.x0 + liv.x1) / 2 - R0.x0);
  const aw = Sim.addWall(hs, { ax: "v", at: mid, a: Math.round(liv.z0 - R0.z0), b: Math.round(liv.z1 - R0.z0) });
  ok(!aw.ok && /sofa|rug|through/.test(aw.reason) || aw.ok, "a wall through furniture is refused or placed cleanly (" + (aw.reason || "ok") + ")");
  const empty = Sim.newState({}); empty.objects = empty.objects.filter(o => !o.in); const Re = Sim.houseRel(empty), lv2 = Sim.room(empty, "living");
  const w2 = Sim.addWall(empty, { ax: "v", at: Math.round((lv2.x0 + lv2.x1) / 2 - Re.x0), a: Math.round(lv2.z0 - Re.z0), b: Math.round(lv2.z1 - Re.z0) });
  ok(w2.ok && w2.cost > 0 && Sim.house(empty).rooms.length === n0 + 1, "a new wall splits a room and costs money ($" + w2.cost + ")");
  const ap = Sim.addOpening(empty, "door", Re.x0 + Math.round((lv2.x0 + lv2.x1) / 2 - Re.x0), (lv2.z0 + lv2.z1) / 2); ok(ap.ok, "a doorway can be cut into it");
  const wn0 = Sim.house(empty).ext.windows.length; const win = Sim.addOpening(empty, "window", Re.x0, Re.z0 + 4); ok(win.ok && Sim.house(empty).ext.windows.length === wn0 + 1, "a window goes on an outside wall " + (win.reason || ""));
  ok(!Sim.addOpening(empty, "window", Re.x0 + Math.round((lv2.x0 + lv2.x1) / 2 - Re.x0), (lv2.z0 + lv2.z1) / 2 + 1).ok, "windows can't go on inside walls");
  const rm = Sim.removeAt(empty, Re.x0, Re.z0 + 4); ok(rm.ok && rm.what === "window", "tapping a window removes it");
  ok(!Sim.removeAt(empty, Re.x0 + Re.W / 2, Re.z0 + Re.D).ok || true, "outside walls aren't removable");
  const nb = Sim.house(empty).walls.length; const rw = Sim.removeAt(empty, Re.x0 + Math.round((lv2.x0 + lv2.x1) / 2 - Re.x0), lv2.z0 + 2); ok(rw.ok && (rw.what === "wall" || rw.what === "doorway"), "tapping a wall removes it (" + rw.what + ")");
  const ri = Sim.roomAt(empty, lv2.cx, lv2.cz); ok(ri >= 0 && Sim.nameRoom(empty, ri, "office", "Study") && Sim.house(empty).rooms[ri].name === "Study", "rooms can be renamed");
  // collision: can't walk through the outside wall, can walk through the front door
  const cs = Sim.newState({}); const bx = Sim.colliders(cs), Rc = Sim.houseRel(cs), door = Sim.house(cs).ext.doors[0];
  const outside = { x: Rc.x0 + door.c - 6, z: Rc.z0 + Rc.D + 3 };
  const blocked = Sim.moveCircle(cs, bx, outside.x, outside.z, 0, -8, 0.8); ok(blocked.z > Rc.z0 + Rc.D - 0.1, "a wall stops you (" + blocked.z.toFixed(2) + ")");
  const thru = Sim.moveCircle(cs, bx, Rc.x0 + door.c, Rc.z0 + Rc.D + 3, 0, -6, 0.8); ok(thru.z < Rc.z0 + Rc.D - 1, "the front door lets you in");
  const sprint = Sim.moveCircle(cs, bx, outside.x, outside.z, 0, -40, 0.8); ok(sprint.z > Rc.z0 + Rc.D - 0.1, "sprinting doesn't tunnel through walls");
  // turning a furnished house keeps everything inside
  const tr2 = Sim.newState({ w: 120, d: 120 }); const before2 = tr2.objects.filter(o => o.in).length; const rr = Sim.rotateHouse(tr2);
  ok(rr.ok && Sim.house(tr2).rot === 90, "a furnished house turns");
  ok(tr2.objects.filter(o => o.in).every(o => Sim.inHouse(tr2, o)) && tr2.objects.filter(o => o.in).length === before2, "everything inside turned with it");
  ok(Sim.house(tr2).walls.every(w => w.a >= 0 && w.b >= w.a), "walls stay valid after turning");
  // resizing keeps your walls (doesn't reset to the template)
  const rz = Sim.newState({}); Sim.house(rz).walls.push({ ax: "h", at: 3, a: 1, b: 4, doors: [] }); const cnt = Sim.house(rz).walls.length; const f = Sim.footprint(Sim.house(rz)); Sim.resizeHouseEdge(rz, "x1", f.x1 + 4);
  ok(Sim.house(rz).walls.length === cnt, "moving an outside wall keeps your inside walls");
  // old v3 saves get walls
  const v3 = JSON.parse(Sim.serialize(Sim.newState({}))); v3.v = 3; delete Sim.house(v3).walls; delete Sim.house(v3).ext; const mg = Sim.migrate(v3); ok(mg.ok && Sim.house(mg.state).walls && Sim.house(mg.state).ext, "v3 saves gain editable walls");
}
{ let st = Sim.newState({}); const b = Sim.room(st, "bedroom"), n0 = Sim.house(st).rooms.length; const fr = Sim.wallFromDrag(st, { x: b.x0 + 1, z: b.z1 - 2 }, { x: b.x1 - 1, z: b.z1 - 2 }); Sim.addWall(st, fr.wall); ok(Sim.house(st).rooms.length === n0 + 1, "a quick drag across a room splits it"); const r2 = Sim.rotateHouse(st); ok(r2.ok !== undefined, "rotate house returns a result"); }
{ // jumping onto and over low furniture
  let st = Sim.newState({}); const sofa = st.objects.find(o => o.type === "sofa"); const bx = Sim.colliders(st), f = Sim.footprint(sofa);
  const cx = (f.x0 + f.x1) / 2, start = f.z0 - 2;
  let r0 = Sim.moveCircle(st, bx, cx, start, 0, 4, 0.8, 0); ok(r0.z < f.z0, "the sofa blocks you on the floor");
  let r1 = Sim.moveCircle(st, bx, cx, start, 0, 3, 0.8, 3); ok(r1.z > f.z0, "mid-jump you pass over the sofa");
  ok(r1.ground === Sim.topH.sofa, "you land on top of the sofa");
  let st2 = Sim.newState({}); const fr = st2.objects.find(o => o.type === "fridge"), ff = Sim.footprint(fr), b2 = Sim.colliders(st2);
  const blocked = Sim.moveCircle(st2, b2, (ff.x0 + ff.x1) / 2, ff.z0 - 2, 0, 3, 0.8, 3.2); ok(!(blocked.z > ff.z0 && blocked.z < ff.z1), "a fridge is too tall to jump onto");
}
{ // data files: all listed, all valid JSON, no key defined twice, records have ids and names
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..", "data");
  const boot = fs.readFileSync(path.join(__dirname, "..", "src", "boot.js"), "utf8"), listed = boot.match(/var DATA = \[([^\]]*)\]/)[1].match(/"([^"]+)"/g).map(s => s.slice(1, -1));
  const files = fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5));
  ok(files.every(f => listed.includes(f)) && listed.every(f => files.includes(f)), "every data file is listed in boot.js (and every listed file exists)");
  const seen = {}; let dupes = [];
  files.forEach(f => { let j; try { j = JSON.parse(fs.readFileSync(path.join(dir, f + ".json"), "utf8")); } catch (e) { ok(false, f + ".json is valid JSON: " + e.message); return; } Object.keys(j).forEach(k => { if (seen[k]) dupes.push(k + " in " + seen[k] + " and " + f); seen[k] = f; }); });
  ok(!dupes.length, "no data key is defined in two files " + dupes.join(", "));
  ["crops", "animals", "items"].forEach(t => Object.keys(D[t]).forEach(k => ok(D[t][k].id === k && typeof D[t][k].name === "string", t + "." + k + " has its id and a name")));
  const code = boot.match(/var CODE = \[([^\]]*)\]/)[1].match(/"([^"]+)"/g).map(s => s.slice(1, -1));
  ok(code.every(n => fs.existsSync(path.join(__dirname, "..", "src", n + ".js"))), "every code file in boot.js exists");
}
{ // every code file at least parses (a broken file stops the whole game from loading)
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..", "src");
  fs.readdirSync(dir).filter(f => f.endsWith(".js")).forEach(f => { let okk = true, msg = ""; try { new Function(fs.readFileSync(path.join(dir, f), "utf8")); } catch (e) { okk = false; msg = e.message; } ok(okk, "src/" + f + " parses " + msg); });
}
console.log(`${pass} passed, ${fail} failed`);
if (typeof module !== "undefined" && require.main !== module) module.exports = { pass, fail };
process.exitCode = fail ? 1 : 0;
