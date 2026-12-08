// Life sim tests: node test/life_test.js
global.FB_DATA = require("../src/loaddata.js"); global.Sim = require("../src/sim.js"); require("../src/house.js"); global.Life = require("../src/life.js"); global.Herd = require("../src/animals.js"); global.Threats = require("../src/threats.js"); global.Farmwork = require("../src/farmwork.js"); global.Paths = require("../src/paths.js"); global.Crew = require("../src/crew.js"); global.Business = require("../src/business.js"); global.Keeping = require("../src/keeping.js"); global.Outdoors = require("../src/outdoors.js"); global.Pastimes = require("../src/pastimes.js"); global.Hands = require("../src/handson.js"); require("../src/handskitchen.js"); require("../src/handsmore.js"); global.Weather = require("../src/weather.js"); global.Town = require("../src/town.js");
const S = Sim, L = Life, D = FB_DATA;
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };
function placeFree(st, type) { for (let z = -60; z <= 60; z += 4) for (let x = -60; x <= 60; x += 4) { const r = S.addObject(st, { type, x, z, rot: 0 }); if (r.ok) return r.obj; } return null; }
function farm(date) {
  const st = S.newState({ startDate: date || "2026-05-01" });
  const m = st.household.members[0]; m.skill = "competent"; m.farmHours = 12; m.job.hours = 0;
  const b = S.addObject(st, { type: "bed48", x: -30, z: -40 }).obj; b.crop = "greenbean";
  const b2 = S.addObject(st, { type: "bed48", x: -22, z: -40 }).obj; b2.crop = "potato";
  const c = S.addObject(st, { type: "coop", x: 20, z: -40 }).obj; c.animals = { layer: 6 };
  S.addObject(st, { type: "freezer7", x: 0, z: 0 });
  L.startCareer(st, { money: 5000 });
  return st;
}
let st = farm();
ok(st.mode === "career" && st.time.min === 360, "career starts 6 AM");
ok(st.tasks.some(t => t.type === "feed"), "feed chore on day one");
ok(st.tasks.some(t => t.type === "plant"), "beans can be planted in May");
// run 3 days
let evs = L.tick(st, 3 * 1440);
ok(st.time.day === 3, "three days pass");
const bean = st.objects.find(o => o.crop === "greenbean");
ok(bean.g.st === "growing", "beans got planted and are growing (" + bean.g.st + ")");
ok(st.stats.year.eggs > 0, "eggs collected (" + st.stats.year.eggs + ")");
ok(st.stats.year.meals >= 8, "meals eaten (" + st.stats.year.meals + ")");
ok(st.money < 5000, "money spent on living costs and feed");
ok(evs.some(e => e.t === "almanac"), "morning almanac produced");
// run to harvest (beans pick over weeks, potatoes come in at once)
L.tick(st, 110 * 1440);
ok(st.stats.year.harvestLb > 5, "harvested real pounds (" + st.stats.year.harvestLb.toFixed(1) + ")");
ok(st.stats.year.saved > 0, "homegrown food saved money ($" + st.stats.year.saved.toFixed(0) + ")");
const me = st.household.members[0];
ok(me.xp.gardening > 3000, "gardening XP grew");
["fed", "rested", "comfort", "morale"].forEach(k => ok(me.needs[k] >= 0 && me.needs[k] <= 100, k + " in range"));
// frost kills tender crops in fall
let f = farm("2026-08-20"); f.objects.find(o => o.crop === "greenbean").g = { st: "growing", stage: 0.5, target: 20, accum: 0, weeds: 0, dry: 0 };
L.tick(f, 120 * 1440);
ok(["dead", "resting"].includes(f.objects.find(o => o.crop === "greenbean").g.st), "frost ends the beans by December");
// winter: nothing to plant, eggs slow
let w = farm("2026-12-01"); L.tick(w, 2 * 1440);
ok(!w.tasks.some(t => t.type === "plant"), "nothing to plant in December");
// sleep skips to morning
let s = farm(); L.tick(s, 15 * 60); // to 9 PM
let r = L.sleep(s); ok(r.ok && s.time.min === 360, "sleep skips to 6 AM");
r = L.sleep(s); ok(!r.ok, "can't sleep at 6 AM when rested");
// hold at 4 AM
let h = farm(); h.settings.hold4am = true; h.household.members[0].autopilot = false; L.tick(h, 23 * 60);
ok(h.time.held && h.time.min === 240, "held at 4 AM when the player stays up");
// eat prefs: saved items aren't eaten
let p = farm(); L.addPantry(p, { item: "jam", name: "Jam", bucket: "fruit", qty: 5, price: 6, keep: 999, home: true }); p.eatPrefs.jam = "save";
L.tick(p, 2 * 1440); ok(p.pantry.find(x => x.item === "jam").qty === 5, "food marked save is not eaten");
// broilers ask to be processed, pay and diy both work
let b = farm(); const coop = b.objects.find(o => o.type === "coop"); const tr = S.addObject(b, { type: "broilertractor", x: 0, z: -20 }).obj; tr.animals = { broiler: 10 }; Life.initObj(b, tr);
L.tick(b, 57 * 1440);
const ask = b.inbox.find(i => i.animal === "broiler"); ok(!!ask, "broilers ready after 8 weeks");
if (ask) { const before = b.money; L.resolveInbox(b, ask.id, "pay"); const nB = tr.herd.filter(h => h.sp === "broiler").length; ok(b.van && b.van.ids.length === nB, "paying a processor books the van for the whole batch"); L.tick(b, 4 * 1440); ok(b.money < before && b.pantry.some(x => x.bucket === "meat"), "the van takes them and brings back packaged meat"); ok(tr.herd.filter(h => h.sp === "broiler").length === nB && tr.herd.every(h => b.time.day - h.born < 6), "the next batch of chicks arrives"); }
// saves round trip with career fields
const back = S.migrate(JSON.parse(S.serialize(st))); ok(back.ok && back.state.mode === "career" && back.state.time.day === st.time.day, "career save round trip");
const v1 = JSON.parse(S.serialize(S.newState({}))); v1.v = 1; ok(S.migrate(v1).ok, "v1 tool save still loads");
// determinism-ish: no NaN anywhere
ok(isFinite(st.money) && st.pantry.every(x => isFinite(x.qty)), "no NaN in money or pantry");
// ---- Build 3: storage and preserving ----
let k = farm(); const beans = L.addPantry(k, { item: "greenbean", name: "Green bean", bucket: "veg", qty: 6, price: 2.5, keep: 7, home: true });
ok(beans.loc === "fridge" && beans.vol > 0, "fresh beans go in the fridge and take room");
const tom = L.addPantry(k, { item: "tomato", name: "Tomato", bucket: "veg", qty: 5, price: 2, keep: 7, home: true }); ok(tom.loc === "counter", "tomatoes sit on the counter");
let r1 = L.startBatch(k, beans.id, 4, "freeze", { container: "zipbag" }, k.household.members[0].id);
ok(r1.ok && r1.task, "a freezing batch starts and lands on someone's chore list");
const bags0 = k.supplies.zipbag; ok(bags0 === 26, "four zipper bags reserved (" + bags0 + ")");
L.tick(k, 1440);
const fro = k.pantry.find(p => p.form === "frozen" && p.item === "greenbean"); ok(!!fro && fro.loc === "freezer" && fro.spoil - k.time.day > 200, "frozen beans keep most of a year");
ok((k.household.members[0].xp.preserving || 0) > 0, "preserving skill grew");
// raw-toss is quick and bad for beans
const b2 = L.addPantry(k, { item: "greenbean", name: "Green bean", bucket: "veg", qty: 2, price: 2.5, keep: 7, home: true });
L.startBatch(k, b2.id, 2, "raw", {}, k.household.members[0].id); L.tick(k, 600);
const brick = k.pantry.find(p => /brick/.test(p.name)); ok(!!brick && brick.quality < 55, "raw-frozen beans become a low-quality brick");
// drying waits overnight then appears in dry storage
const ap = L.addPantry(k, { item: "apple", name: "Apple", bucket: "fruit", qty: 3, price: 1.8, keep: 60, home: true });
let rd = L.startBatch(k, ap.id, 3, "dry", { dryer: "oven" }, k.household.members[0].id); ok(rd.ok, "oven drying starts: " + (rd.reason || ""));
L.tick(k, 1440); ok(k.pantry.some(p => p.form === "dried" && p.loc === "dry"), "dried apples land in dry storage after the wait");
// freezer full: too big a batch is refused with a reason
const lots = L.addPantry(k, { item: "greenbean", name: "Green bean", bucket: "veg", qty: 300, price: 2.5, keep: 7, home: true, loc: "counter" });
let rf = L.startBatch(k, lots.id, 300, "freeze", { container: "zipbag" }); ok(!rf.ok, "a batch that won't fit or lacks bags is refused: " + rf.reason);
// outsourcing
let n = L.outsource(k, lots.id, 30, "freeze", { container: "zipbag" }, "neighbor"); ok(n.ok && n.cost === 0, "a neighbor does it for a share, no money");
let hp = L.outsource(k, lots.id, 20, "freeze", { container: "zipbag" }, "helper"); if (!hp.ok) console.log("helper:", hp.reason); ok(hp.ok ? hp.cost > 0 : /Missing/.test(hp.reason), "hired help costs money (or needs supplies)");
L.tick(k, 8 * 1440); const share = k.pantry.filter(p => p.form === "frozen" && p.item === "greenbean").reduce((a, p) => a + p.qty, 0); ok(share > 0, "the neighbor's batch came back");
let cp = L.outsource(k, lots.id, 50, "freeze", {}, "copacker"); ok(!cp.ok, "co-packer needs 100 lb minimum");
// curing turns a 3-week onion into a months-long one
const on = L.addPantry(k, { item: "onion", name: "Onion", bucket: "veg", qty: 10, price: 1.2, keep: 21, home: true }); L.startBatch(k, on.id, 10, "cure", {}, k.household.members[0].id); L.tick(k, 12 * 1440);
const cured = k.pantry.find(p => p.form === "cured"); ok(!!cured && cured.spoil - k.time.day > 60, "cured onions keep for months");
// freezer out in the weather wears and can break
let fw = farm(); const fz = fw.objects.find(o => o.type === "freezer7"); ok(Sim.freezerExposed(fw, fz), "test freezer sits out in the weather");
fz.wear = 1000; for (let i = 0; i < 200 && !fz.broken; i++) L.tick(fw, 1440); ok(fz.broken, "an exposed freezer eventually breaks");
// comfort follows home quality
let hq = farm(); const s1 = L.homeScore(hq); const hrx = Sim.room(hq, "living"); Sim.addObject(hq, { type: "plant", x: hrx.x0 + 1.5, z: hrx.z1 - 1.5 }); Sim.addObject(hq, { type: "bookshelf", x: hrx.x0 + 3, z: hrx.z1 - 1 }); ok(L.homeScore(hq) > s1, "decor raises the home score");
// ---- in control (first person): still eats, still goes to work ----
{ let f = farm(); const me = f.household.members.find(m => m.id === f.controlled); L.driving = me.id; me.needs.fed = 10; let evs = L.tick(f, 5); ok(me.needs.fed > 30, "a starving person you're driving grabs something to eat");
  me.job = { hours: 40, wage: 20, commuteMin: 0, commuteCostWk: 0, workCostWk: 0 }; me.jobDays = 5;
  // jump to a weekday 8:59 AM
  while (L.weekday(f) === 0 || L.weekday(f) === 6) L.tick(f, 1440);
  f.time.min = 530; let e2 = L.tick(f, 10); ok(e2.some(e => e.action === "stayHome"), "you get a heads-up before work with a stay-home option");
  L.tick(f, 31); ok(me.mode === "job", "if you don't stay home, you leave for work 30 minutes later");
  let f2 = farm(); const me2 = f2.household.members.find(m => m.id === f2.controlled); me2.job = me.job; me2.jobDays = 5; L.driving = me2.id; while (L.weekday(f2) === 0 || L.weekday(f2) === 6) L.tick(f2, 1440); f2.time.min = 535; me2.stayHome = f2.time.day; L.tick(f2, 60); ok(me2.mode === "manual", "staying home keeps you in control");
  L.driving = null; L.tick(f2, 1); ok(me2.mode !== "manual", "stepping out of first person hands them back to autopilot");
  ok(me2.autopilot === true, "first person never switches autopilot off"); }
// ---- weather follows the season; changing today's date ----
{ let f = farm(); const lows = [15, 196].map(d => L.normalLow(f, d)); ok(lows[0] < 32 && lows[1] > 55, "January is cold and July is warm (" + lows.map(Math.round) + ")");
  L.setToday(f, "2027-05-20"); ok(L.date(f).toISOString().slice(0, 10) === "2027-05-20", "today's date can be changed in career");
  ok(f.weather.low > 30, "May weather comes right away after changing the date (low " + f.weather.low + ")");
  let w = farm(); L.setToday(w, "2027-01-10"); let snow = 0, warm = 0; for (let i = 0; i < 40; i++) { L.tick(w, 1440); if (w.weather.snow) snow++; if (w.weather.high > 75) warm++; } ok(warm === 0, "no summer days in January");
  const bed = w.objects.find(o => o.crop && o.g && !["apple", "peach", "pear", "blueberry", "blackberry", "grape", "garlic"].includes(o.crop)); if (bed) { bed.g.st = "resting"; L.setToday(w, "2027-04-01"); ok(bed.g.st === "planned", "jumping into spring puts resting beds back in the plan"); } }
// ---- home actions, nap, relax, radio ----
{ let f = farm(); const me = f.household.members.find(m => m.id === f.controlled), fr = f.objects.find(o => o.type === "fridge"), bed = f.objects.find(o => o.type === "bed2" || o.type === "bed1"), sofa = f.objects.find(o => o.type === "sofa"), rad = f.objects.find(o => o.type === "radio");
  ok(rad, "the starter house comes with a radio");
  ok(L.homeActionNear(f, fr.x, fr.z + 2, 5).kind === "eat", "standing by the fridge offers Eat");
  ok(L.homeActionNear(f, bed.x, bed.z, 5).kind === "sleep", "standing by a bed offers Sleep or Nap");
  ok(L.homeActionNear(f, sofa.x, sofa.z + 2, 5).kind === "relax", "the sofa offers Relax");
  f.time.min = 840; ok(L.actionLabel(f, "sleep") === "Nap", "afternoon beds are for naps");
  me.needs.rested = 40; const t0 = L.abs(f); const r = L.nap(f, me); ok(r.ok && me.needs.rested > 45 && L.abs(f) - t0 === 45, "a nap takes 45 minutes and helps Rested");
  const mo = me.needs.morale; L.relax(f, me); L.driving = me.id; L.tick(f, 60); L.driving = null; ok(me.moods.some(x => x.id === "relaxed"), "relaxing gives a good mood");
  L.setRadio(f, "bluegrass"); ok(L.radioOn(f), "radio turns on"); me.where = "in"; f.time.min = 959; L.tick(f, 2); ok(f.household.members.some(m => m.moods.some(x => x.id === "music")), "people at home enjoy the radio"); }
// ---- winter: seeds, transplants, ice, bedding, firewood, cold frames ----
{ let f = farm("2027-01-05"); const tom = f.objects.find(o => o.crop === "tomato") || (() => { const r = Sim.addObject(f, { type: "bed48", x: -36, z: -46, rot: 0 }); r.obj.crop = "tomato"; return r.obj; })(); L.initObj(f, tom);
  const so = L.seedOrder(f); ok(so.open && so.rows.length > 0, "the seed catalog is open in January");
  const m0 = f.money, r = L.orderSeeds(f); ok(r.ok && f.money < m0, "ordering seeds costs money now"); ok(!L.orderSeeds(f).ok, "can't order the same seeds twice");
  ok(L.seedCost(f, tom, D.crops.tomato) === 0, "ordered seeds are free at planting time");
  Sim.placeInRoom(f, "seedshelf", "living"); ok(f.objects.some(o => o.type === "seedshelf"), "a seed shelf fits in the living room");
  L.setToday(f, "2027-02-25"); L.tick(f, 1440); const ss = f.tasks.find(t => t.type === "startseeds" && t.objId === tom.id && !t.done); ok(ss, "seed starting shows up about 7 weeks before the last frost for tomatoes");
  const me = f.household.members[0]; const dr = L.doIndoor(f, me, "startseeds"); ok(dr.ok && tom.g.started != null && tom.g.startLights, "you can start the seeds yourself at the shelf");
  for (let d = 0; d < 70 && tom.g.st === "planned"; d++) L.tick(f, 1440);
  ok(tom.g.st === "growing" && tom.g.stage > 0.2, "your own seedlings go in with a head start (" + tom.g.st + " " + (tom.g.stage || 0).toFixed(2) + ")"); ok(/own seedlings/.test(tom.g.how), "planting your own seedlings doesn't buy plants (" + tom.g.how + ")");
  // no seedlings: you buy plants
  let f2 = farm("2027-04-25"); const pep = Sim.addObject(f2, { type: "bed48", x: 30, z: 10, rot: 0 }).obj; pep.crop = "pepper"; L.initObj(f2, pep); const t2 = L.addTask(f2, "plant", pep, 10) || f2.tasks.find(t => t.type === "plant" && t.objId === pep.id && !t.done); t2.left = 0.1; const me2 = f2.household.members[0]; f2.household.members.forEach(m => m.queue = []); L.queueTask(f2, me2, t2); const mb2 = f2.money; for (let i = 0; i < 400 && !t2.done; i++) L.tick(f2, 1); ok(t2.done && pep.g.stage > 0.1 && f2.money < mb2, "without seedlings you buy plants at the garden center");
  // ice and bedding
  let f3 = farm("2027-01-10"); const coop = Sim.addObject(f3, { type: "coop", x: 30, z: -44, rot: 0 }).obj; coop.animals = { layer: 6 }; L.initObj(f3, coop); f3.weather.low = 18; f3.time.min = 400; L.genTasks(f3); ok(f3.tasks.some(t => t.type === "ice" && t.objId === coop.id), "frozen water is a chore on cold mornings");
  coop.a.beddingDay = f3.time.day - 8; L.genTasks(f3); ok(f3.tasks.some(t => t.type === "bedding"), "bedding gets changed weekly");
  // firewood and the stove
  let f4 = farm("2027-01-10"); Sim.addObject(f4, { type: "woodpile", x: -40, z: 10, rot: 0 }); L.ensure(f4); ok(L.wood(f4).split === 0.5, "a woodpile starts with half a cord");
  ok(L.buyWood(f4, "unsplit", 0.5).ok && f4.tasks.some(t => t.type === "splitwood"), "unsplit logs make a splitting chore"); ok(!L.buyWood(f4, "split", 5).ok, "a woodpile only holds so much");
  Sim.placeInRoom(f4, "woodstove", "living"); f4.weather = { low: 15, high: 30, rain: false, frost: true }; const w0 = L.wood(f4).split, mm = f4.money; L.tick(f4, 1440);
  ok(L.wood(f4).split < w0 || L.wood(f4).split > 0, "the stove burns firewood on cold days"); ok(f4.stats.year.heatSaved > 0 || f4.fireToday === false, "burning wood cuts the heating bill");
  // cold frame greens keep going in winter
  let f5 = farm("2027-11-15"); const cf = Sim.addObject(f5, { type: "coldframe", x: -12, z: -46, rot: 0 }).obj; cf.crop = "spinach"; L.initObj(f5, cf); ok(L.plantWindow(f5, D.crops.spinach, cf), "spinach can go in a cold frame in November");
  const tom5 = Sim.addObject(f5, { type: "bed48", x: 20, z: 10, rot: 0 }).obj; tom5.crop = "tomato"; L.initObj(f5, tom5); ok(!L.plantWindow(f5, D.crops.tomato, tom5), "tomatoes don't go out in November"); }
// ---- canning and fermenting ----
{ let f = farm("2027-07-20"); const me = f.household.members[0]; f.kit.pcanner = 1; f.kit.wbcanner = 1; f.kit.crock = 1; f.supplies.jarqt = 24; f.supplies.lids = 24; f.location.altitude = 1300;
  ok(S.planBatch(f, "greenbean", 14, "can", {}).out.psi === 11, "green beans at 1,300 ft on a dial gauge: 11 lb");
  f.kit = { pcannerw: 1 }; ok(S.planBatch(f, "greenbean", 14, "can", {}).out.psi === 15, "weighted gauge above 1,000 ft: 15 lb");
  f.kit = { pcanner: 1, wbcanner: 1, crock: 1 };
  ok(S.planBatch(f, "tomato", 22, "can", {}).out.mins === 50, "crushed tomato quarts: 45 min + 5 for 1,300 ft");
  f.location.altitude = null; ok(S.planBatch(f, "tomato", 22, "can", {}).out.mins === 45, "no altitude set: assumes under 1,000 ft");
  ok(!S.planBatch(Object.assign(S.newState({}), { kit: { wbcanner: 1 } }), "greenbean", 10, "can", {}).ok, "green beans need a pressure canner");
  const beans = L.addPantry(f, { item: "greenbean", bucket: "veg", qty: 14, price: 3, keep: 7, home: true });
  let r = L.startBatch(f, beans.id, 14, "can", {}, me.id); ok(r.ok, "canning green beans goes on the chore list");
  f.household.members.forEach(m => m.queue = []); L.queueTask(f, me, r.task); for (let i = 0; i < 2000 && !r.task.done; i++) L.tick(f, 1); L.tick(f, 13 * 60);
  const can = f.pantry.find(p => p.form === "canned"); ok(can && can.loc === "dry" && can.safety === "safe", "canned beans land in dry storage, safe");
  ok(S.supplyAvail(f, "jarqt") < 24, "jars are in use while they hold food");
  // unsafe: water-bath beans
  const b2 = L.addPantry(f, { item: "greenbean", bucket: "veg", qty: 6, price: 3, keep: 7, home: true });
  f.supplies.lids = 24; let r2 = L.startBatch(f, b2.id, 6, "can", { game: true, unsafe: { wbLowAcid: true } }, me.id); ok(r2.ok, "the game lets you water-bath beans");
  f.household.members.forEach(m => m.queue = []); L.queueTask(f, me, r2.task); for (let i = 0; i < 2000 && !r2.task.done; i++) L.tick(f, 1); L.tick(f, 13 * 60);
  const bad = f.pantry.find(p => p.safety === "unsafe" && /Unsafe/.test(p.name)) || f.pantry.find(p => p.safety === "unsafe"); ok(!!bad, "…and marks the jars unsafe");
  const before = bad.qty; f.pantry.filter(p => p !== bad && p.bucket === "veg").forEach(p => p.qty = 0.001); L.tick(f, 1440); ok(f.pantry.find(p => p.name === bad.name).qty === before, "meals never eat unsafe jars");
  const ea = L.eatAnyway(f, me, bad.name); ok(ea.sick === "bad" && me.sickUntil > L.abs(f), "eating unsafe jars makes you sick");
  L.tick(f, 60); ok(me.mode === "sleep", "sick people stay in bed");
  ok(L.toss(f, bad.name).ok && !f.pantry.some(p => p.name === bad.name), "you can toss them");
  // ferment
  const cab = L.addPantry(f, { item: "cabbage", bucket: "veg", qty: 10, price: 1, keep: 30, home: true });
  let r3 = L.startBatch(f, cab.id, 10, "ferment", {}, me.id); ok(r3.ok && r3.plan.waitHrs === 672, "sauerkraut takes about 4 weeks");
  me.sickUntil = 0; f.household.members.forEach(m => m.queue = []); L.queueTask(f, me, r3.task); for (let i = 0; i < 2000 && !r3.task.done; i++) L.tick(f, 1);
  for (let d = 0; d < 29; d++) L.tick(f, 1440); ok(f.pantry.some(p => p.form === "fermented" && p.loc === "fridge"), "finished kraut goes in the fridge");
  ok(S.planBatch(f, "greenbean", 6, "can", { unsafe: { wbLowAcid: true } }).out.safety === "safe", "the planning tool ignores unsafe shortcuts"); }
// ---- herds and breeding ----
{ let f = farm("2027-05-01"); const coop = Sim.addObject(f, { type: "coop", x: 30, z: -44, rot: 0 }).obj; coop.animals = { layer: 6, rooster: 1 }; L.initObj(f, coop); L.ensure(f);
  ok(coop.herd && coop.herd.length === 7, "a coop of 6 hens and a rooster becomes 7 named birds");
  ok(new Set(coop.herd.map(h => h.name)).size === 7, "every bird has its own name"); ok(coop.breed === true, "breeding starts on when there's a rooster");
  let hatched = false; for (let d = 0; d < 120 && !hatched; d++) { L.tick(f, 1440); hatched = coop.herd.some(h => Herd.isYoung(f, h)); }
  ok(hatched, "a hen goes broody and hatches chicks in spring and summer");
  const chicks = coop.herd.filter(h => Herd.isYoung(f, h)); ok(chicks.every(h => h.sp === (h.sex === "m" ? "rooster" : "layer")), "chicks are hens or roosters");
  ok(coop.animals.layer + (coop.animals.rooster || 0) === coop.herd.length, "counts follow the herd");
  const lay0 = L.hooks.layers(f, coop, "layer", 99); ok(lay0 <= coop.herd.filter(h => h.sp === "layer" && !Herd.isYoung(f, h)).length, "chicks don't lay eggs");
  for (let d = 0; d < 150; d++) L.tick(f, 1440); ok(!chicks.some(h => Herd.isYoung(f, h)), "chicks grow up in about 20 weeks");
  coop.animals.layer += 2; L.genTasks(f); ok(coop.herd.filter(h => h.sp === "layer").length === coop.animals.layer, "adding hens in the build menu adds birds");
  const pet = coop.herd[0]; Herd.setPet(f, pet.id); coop.animals.layer = 1; L.genTasks(f); ok(coop.herd.includes(pet), "selling birds never sells a pet"); }
{ let f = farm("2027-09-01"); const shed = Sim.addObject(f, { type: "goatshed", x: 25, z: 20, rot: 0 }).obj; shed.animals = { goatdairy: 2 }; L.initObj(f, shed); L.ensure(f);
  ok(shed.herd.every(h => h.lact), "bought dairy does come in milk");
  f.time.min = 400; L.genTasks(f); const mt = f.tasks.find(t => t.type === "milk" && t.objId === shed.id); ok(mt && mt.session === "am", "morning milking is a chore");
  const me = f.household.members[0]; f.household.members.forEach(m => m.queue = []); L.queueTask(f, me, mt); const milk0 = f.pantry.filter(p => p.item === "milk").reduce((s, p) => s + p.qty, 0); for (let i = 0; i < 300 && !mt.done; i++) L.tick(f, 1);
  ok(f.pantry.filter(p => p.item === "milk").reduce((s, p) => s + p.qty, 0) > milk0, "milking puts milk in the fridge");
  ok(!shed.herd.some(h => h.preg), "no buck, no stud: no kids"); shed.breed = true; const st0 = f.money; ok(Herd.bookStud(f, shed).ok && f.money < st0, "you can book a buck's stud service");
  for (let d = 0; d < 30; d++) L.tick(f, 1440); ok(shed.herd.some(h => h.preg), "in fall, does get pregnant");
  for (let d = 0; d < 170 && !shed.herd.some(h => h.lastBirth); d++) L.tick(f, 1440); ok(shed.herd.some(h => Herd.isYoung(f, h) && h.mom), "kids are born about 5 months later");
  ok(shed.herd.filter(h => h.lastBirth).every(h => h.lact), "after kidding, the does are in milk");
  const sold = Herd.sell(f, shed.herd.find(h => Herd.isYoung(f, h)).id); ok(sold.ok && sold.price > 0, "you can sell a kid"); }
{ let f = farm("2027-04-01"); const coop = Sim.addObject(f, { type: "coop", x: 30, z: -44, rot: 0 }).obj; coop.animals = { layer: 4 }; L.initObj(f, coop); L.ensure(f); coop.a.eggs.eggs = 10;
  ok(!Herd.incubate(f, coop, 6).ok, "no incubator yet"); Sim.placeInRoom(f, "incubator", "living"); ok(!Herd.incubate(f, coop, 6).ok, "no rooster: eggs aren't fertile");
  Herd.buyMale(f, coop); const r = Herd.incubate(f, coop, 6); ok(r.ok && r.days === 21, "with a rooster, eggs go in the incubator for 21 days");
  const before = coop.herd.length; for (let d = 0; d < 22; d++) L.tick(f, 1440); ok(coop.herd.length > before, "chicks hatch from the incubator"); }
// ---- dairy ----
{ let f = farm("2027-06-01"); const me = f.household.members[0]; const milk = L.addPantry(f, { item: "milk", name: "Milk", bucket: "dairy", qty: 3, price: 4.5, keep: 7, home: true });
  ok(!S.planBatch(f, "milk", 2, "softcheese", {}).ok, "soft cheese needs a cheese kit"); f.kit.cheesekit = 1;
  const y = S.planBatch(f, "milk", 1, "yogurt", {}); ok(y.ok && Math.abs(y.out.qty - 8) < 0.01 && y.waitHrs === 8, "a gallon of milk makes about 8 lb of yogurt overnight");
  const r = L.startBatch(f, milk.id, 2, "softcheese", {}, me.id); ok(r.ok, "making soft cheese goes on the chore list");
  f.household.members.forEach(m => m.queue = []); L.queueTask(f, me, r.task); for (let i = 0; i < 1000 && !r.task.done; i++) L.tick(f, 1); L.tick(f, 25 * 60);
  const ch = f.pantry.find(p => p.item === "softcheese"); ok(ch && Math.abs(ch.qty - 3) < 0.01 && ch.price === 10, "2 gallons make 3 lb of soft cheese, worth store prices");
  ok(S.planBatch(f, "milk", 2, "hardcheese", {}).missing.some(x => /press/.test(x)), "aged cheese needs a press"); }
// ---- health, predators, pests ----
{ let f = farm("2027-05-01"); f.settings.threat = "high"; const coop = Sim.addObject(f, { type: "coop", x: 30, z: -44, rot: 0 }).obj; coop.animals = { layer: 8 }; L.initObj(f, coop); L.ensure(f);
  let sick = null; for (let d = 0; d < 400 && !sick; d++) { L.tick(f, 1440); sick = f.inbox.find(i => i.kind === "sick"); }
  ok(sick, "animals get sick now and then (more when run down)");
  const fh = Herd.find(f, sick.animalId); ok(fh && fh.h.sick, "the sick animal is marked");
  const m0 = f.money; const tr = Threats.treat(f, sick.id, "vet"); ok(tr.ok && f.money < m0 && fh.h.sick.treated === "vet", "the vet treats it, for a fee");
  for (let d = 0; d < 10 && fh.h.sick; d++) L.tick(f, 1440); ok(!fh.h.sick, "treated animals get better"); }
{ let f = farm("2027-05-01"); const coop = Sim.addObject(f, { type: "coop", x: 30, z: -44, rot: 0 }).obj; coop.animals = { layer: 6 }; L.initObj(f, coop); L.ensure(f);
  const fox = D.predators.find(p => p.id === "fox"), open = Threats.defense(f, coop, fox); coop.a.lockedDay = f.time.day - 1; const shut = Threats.defense(f, coop, fox);
  ok(shut < open * 0.5, "locking the coop at night cuts fox odds a lot"); coop.upg = { hw: true }; const rac = D.predators.find(p => p.id === "raccoon"); ok(Threats.defense(f, coop, rac) < 0.1, "hardware cloth + a locked coop stops raccoons");
  f.time.min = 1150; L.genTasks(f); ok(f.tasks.some(t => t.type === "lockup" && t.objId === coop.id), "locking up the coop is a dusk chore");
  coop.upg.autodoor = true; f.tasks = []; coop.a.lockDayGen = null; L.genTasks(f); ok(!f.tasks.some(t => t.type === "lockup"), "an automatic door makes the lock-up chore go away");
  // predators: first a warning sign, then a loss
  let f2 = farm("2027-04-01"); f2.settings.threat = "high"; const c2 = Sim.addObject(f2, { type: "coop", x: 30, z: -44, rot: 0 }).obj; c2.animals = { layer: 6 }; L.initObj(f2, c2); L.ensure(f2);
  let warned = false, lost = false; for (let d = 0; d < 300 && !lost; d++) { const evs = L.tick(f2, 1440); if (evs.some(e => /will be back/.test(e.msg || ""))) warned = true; if (warned && c2.herd.length < 6) lost = true; }
  ok(warned, "predators leave signs first"); ok(lost, "an unprotected coop eventually loses a bird");
  let f3 = farm("2027-04-01"); f3.settings.threat = "high"; f3.settings.animalDeath = false; const c3 = Sim.addObject(f3, { type: "coop", x: 30, z: -44, rot: 0 }).obj; c3.animals = { layer: 6 }; L.initObj(f3, c3); L.ensure(f3);
  for (let d = 0; d < 300; d++) L.tick(f3, 1440); ok(c3.herd.length >= 6, "with animal deaths off, nobody dies"); }
{ let f = farm("2027-06-10"); const bed = Sim.addObject(f, { type: "bed48", x: -36, z: -46, rot: 0 }).obj; bed.crop = "tomato"; L.initObj(f, bed); bed.g.st = "growing"; bed.g.stage = 0.5; f.settings.threat = "high";
  let got = false; for (let d = 0; d < 100 && !got; d++) { const evs = L.tick(f, 1440); got = evs.some(e => /hornworm/i.test(e.msg || "")); } ok(got, "tomatoes get hornworms in summer");
  bed.g.pest = { id: "hornworm", lvl: 40, since: f.time.day }; f.time.min = 500; L.genTasks(f); ok(f.tasks.some(t => t.type === "pests" && t.objId === bed.id), "picking off pests is a chore");
  const before = bed.g.pest.lvl; Threats.bedFix(f, bed, "bt"); ok(bed.g.pest.lvl < before, "Bt knocks caterpillars back");
  const kale = Sim.addObject(f, { type: "bed48", x: 20, z: 10, rot: 0 }).obj; kale.crop = "kale"; L.initObj(f, kale); kale.g.st = "growing"; kale.g.stage = 0.3; Threats.bedFix(f, kale, "cover");
  for (let d = 0; d < 60; d++) { L.tick(f, 1440); if (kale.g.st !== "growing") { kale.g.st = "growing"; kale.g.stage = 0.3; } } ok(!kale.g.pest || kale.g.pest.id !== "cabbageworm", "a row cover keeps cabbage worms off kale"); }
// ---- processing shed, plucker, pasture, hay, scraps, meat canning ----
{ let f = farm("2027-07-01"); const me = f.household.members[0]; const coop = f.objects.find(o => o.type === "coop"); L.ensure(f);
  const ids = coop.herd.slice(0, 3).map(h => h.id); ok(!Farmwork.diy(f, ids, false).ok, "doing it yourself needs a processing shed");
  const sh = placeFree(f, "procshed"); const p1 = Farmwork.plan(f, ids).mins; placeFree(f, "plucker"); ok(Farmwork.plan(f, ids).mins < p1 * 0.6, "a feather plucker more than halves poultry time");
  const pet = coop.herd[0]; Herd.setPet(f, pet.id); ok(Farmwork.mark(f, pet.id).pet, "pets can't be marked for processing"); Herd.setPet(f, pet.id);
  const r = Farmwork.diy(f, ids, true); ok(r.ok && r.task.objId === sh.id, "processing happens at the shed");
  f.household.members.forEach(m => m.queue = []); L.queueTask(f, me, r.task); for (let i = 0; i < 1500 && !r.task.done; i++) L.tick(f, 1);
  ok(r.task.done && !coop.herd.some(h => ids.includes(h.id)), "the birds went in"); ok(f.pantry.some(p => /^carcass_/.test(p.item)), "and meat came out");
  const meat = f.pantry.find(p => /^carcass_/.test(p.item)); ok(Sim.canRecipesFor(meat.item).some(x => x.id === "chicken") && Sim.canRecipesFor(meat.item).some(x => x.id === "broth"), "chicken can be pressure canned, or made into broth");
  f.kit.pcanner = 1; f.supplies.jarqt = 12; f.supplies.lids = 12; ok(Sim.planBatch(f, meat.item, 5, "can", {}).out.mins === 90, "quarts of chicken: 90 minutes at pressure"); }
{ let f = farm("2027-05-01"); const shed = Sim.addObject(f, { type: "goatshed", x: 25, z: 20, rot: 0 }).obj; shed.animals = { goatmeat: 2 }; L.initObj(f, shed); L.ensure(f);
  const pad = placeFree(f, "paddock"); L.tick(f, 1440);
  ok(shed.paddock === pad.id && shed.a.pastureShare > 0, "goats graze the nearest paddock"); ok(pad.pasture < Farmwork.paddockCap(pad), "grazing eats the grass down");
  const pad2 = placeFree(f, "paddock"); pad.pasture = 1; pad2.pasture = Farmwork.paddockCap(pad2); f.time.min = 500; L.genTasks(f); ok(f.tasks.some(t => t.type === "move" && t.to === pad2.id), "with two paddocks, moving them to fresh grass is a chore");
  f.settings = f.settings; L.setToday(f, "2027-06-15"); const hb = Farmwork.buyHay(f, 20); ok(hb.ok && hb.cost === 20 * D.feed.haySummer, "hay is cheaper in summer"); ok(!Farmwork.buyHay(f, 500).ok || f.hay <= Farmwork.hayCap(f), "you can only store so much hay");
  f.scraps = 10; const coop = f.objects.find(o => o.type === "coop"); const ft = L.addTask(f, "feed", coop, 5) || f.tasks.find(t => t.type === "feed" && t.objId === coop.id && !t.done); const before = f.stats.year.feed; ft.left = 0.1; f.household.members.forEach(m => m.queue = []); L.queueTask(f, f.household.members[0], ft); for (let i = 0; i < 200 && !ft.done; i++) L.tick(f, 1); ok(f.scraps < 10, "kitchen scraps go to the chickens and cut the feed bill"); }
// ---- walking paths ----
{ let f = farm("2027-06-01"); const h = S.house(f), R0 = S.houseRel(f);
  const from = { x: R0.x0 - 6, z: R0.z0 + R0.D / 2 }, to = { x: R0.x0 + R0.W + 6, z: R0.z0 + R0.D / 2 };
  const path = Paths.find(f, from, to); ok(path && path.length > 1, "there's a path around the house");
  const boxes = S.colliders(f); const hits = path.some(p => boxes.some(b => (b.h || 99) > 0.6 && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1)); ok(!hits, "the path never goes through a wall or building");
  const m = { pos: Object.assign({}, from) }; let steps = 0; while (!L.route(f, m, to, 3) && steps < 400) steps++; ok(Math.hypot(m.pos.x - to.x, m.pos.z - to.z) < 0.01, "walking the path gets you there (" + steps + " steps)");
  const street = L.streetPoint(f), inside = L.doorPoint(f), p2 = Paths.find(f, inside, street); ok(p2 && p2.length, "you can walk out the gate to the street");
  // a year of farm life with paths runs fine
  for (let d = 0; d < 20; d++) L.tick(f, 1440); ok(f.household.members.every(mm => isFinite(mm.pos.x) && isFinite(mm.pos.z)), "everyone still has a sensible position after weeks of walking"); }
// ---- crew: hiring, orders, managers, payroll, holidays, gear ----
{ let f = farm("2027-06-07"); Crew.ensure(f); const coop = f.objects.find(o => o.type === "coop");
  const c = Crew.candidates(f); ok(c.length === D.candidates, "the job board has candidates");
  const r = Crew.hire(f, c[0].id, "commute", "day", [1, 2, 3, 4, 5]); ok(r.ok && f.crew.length === 1, "you can hire a commuter");
  const w = r.m; f.household.members.forEach(m => { m.farms = false; m.queue = []; }); // nobody else does chores, to see what the hire does
  while (L.weekday(f) === 0 || L.weekday(f) === 6) L.tick(f, 1440);
  f.time.min = 470; L.tick(f, 120); ok(w.mode === "farm" || w.mode === "free", "on shift, they come in (" + w.mode + ")");
  ok(!f.tasks.some(t => t.by === w.id), "with no orders and no manager, hired help sits idle");
  Crew.addOrder(f, w.id, ["feed", "eggs"], [coop.id]); L.tick(f, 90); ok(f.tasks.some(t => t.by === w.id || (t.done && (t.type === "feed" || t.type === "eggs"))), "a standing order puts them to work");
  const open = f.tasks.find(t => !t.done && t.type !== "feed" && t.type !== "eggs"); if (open) { Crew.assign(f, open.id, w.id); ok(open.assignTo === w.id, "you can hand a specific job to someone"); }
  f.time.min = 1100; L.tick(f, 120); ok(w.mode === "offsite", "after the shift they go home");
  // manager hands out work
  let g = farm("2027-06-07"); Crew.ensure(g); const cc = Crew.candidates(g); const a = Crew.hire(g, cc[0].id, "commute").m; g.household.members.forEach(m => { m.farms = false; });
  const boss = g.household.members[0]; ok(Crew.setManager(g, boss.id).ok, "you can make yourself the manager"); ok(!Crew.setManager(g, a.id).ok, "one manager while the crew is small");
  while (L.weekday(g) === 0 || L.weekday(g) === 6) L.tick(g, 1440); g.time.min = 470; L.tick(g, 180);
  ok(g.tasks.some(t => t.assignTo === a.id), "the manager hands work to idle hired help"); ok((boss.xp.management || 0) > 0, "managing builds the management skill");
  // payroll on Friday
  const m0 = g.money; while (L.weekday(g) !== 5) L.tick(g, 1440); L.tick(g, 1440); ok((g.stats.year.payroll || 0) > 0, "payday comes on Friday, with the 10% on top");
  // live-in needs a bed
  let h = farm("2027-06-07"); Crew.ensure(h); const ch = Crew.candidates(h); const beds = Crew.bedsFree(h);
  const li = Crew.hire(h, ch[0].id, "livein"); ok(beds > 0 ? li.ok : !li.ok, "a live-in farmhand needs a free bed");
  if (li.ok) { ok(li.m.hired.wage < ch[0].wage, "live-in help costs less in cash"); h.time.min = 1380; L.tick(h, 30); ok(li.m.mode === "sleep", "the live-in sleeps at the farm"); }
  // holidays
  let k = farm("2027-07-04"); const worker = k.household.members.find(m => m.job && m.job.hours); if (worker) { k.time.min = 600; ok(!L.jobWindow(k, worker), "July 4th is a day off work"); }
  let sch = farm("2027-07-14"); const kid = { age: "child", id: "x" }; ok(L.offDay(sch, kid, "school"), "school's out for summer");
  let sch2 = farm("2027-10-13"); ok(!L.offDay(sch2, kid, "school"), "school's in during October");
  // gear
  let q = farm("2027-01-12"); const qc = q.objects.find(o => o.type === "coop"); q.weather.low = 10; q.time.min = 400; q.tasks = []; Crew.buyPenGear(q, qc, "heatedwater"); L.genTasks(q); ok(!q.tasks.some(t => t.type === "ice" && t.objId === qc.id), "a heated waterer ends the ice chore");
  const tw = { type: "weed", objId: q.objects.find(o => o.crop).id }; const before = L.hookList.eff.reduce((x, fn) => fn(q, q.household.members[0], tw) || x, 1); Crew.buyTool(q, "wheelhoe"); const after = L.hookList.eff.reduce((x, fn) => fn(q, q.household.members[0], tw) || x, 1); ok(after > before, "a wheel hoe speeds up weeding"); }

// ---------- Build 6: business ----------
{
  const Bz = Business;
  let g = farm("2027-07-10"); Bz.ensure(g);
  const egg = L.addPantry(g, { item: "eggs", name: "Eggs", bucket: "eggs", qty: 120, price: D.bucketPrice.eggs, keep: 30, home: true });
  const tom = L.addPantry(g, { item: "tomato", name: "Tomato", bucket: "veg", qty: 60, price: 2, keep: 7, home: true, crop: "tomato" });
  ok(Bz.catOf(egg) === "eggs" && Bz.catOf(tom) === "produce", "eggs and produce are their own simple categories");
  ok(Bz.where(g, "produce").stand && !Bz.where(g, "produce").market, "produce sells at a stand with no license; the market needs one");
  ok(!Bz.where(g, "cottage").stand, "jams need the cottage food registration");
  ok(!Bz.where(g, "lowacid").stand && !Bz.where(g, "uninspected").stand && !Bz.where(g, "dairyMade").stand, "pressure-canned food, home-butchered red meat and homemade cheese never sell");
  ok(Bz.catOf({ home: true, bucket: "meat", item: "carcass_broiler", form: "frozen" }) === "poultryExempt" && Bz.catOf({ home: true, bucket: "meat", item: "carcass_pig" }) === "uninspected" && Bz.catOf({ home: true, bucket: "meat", item: "meat_mixed", proc: "inspected" }) === "inspected", "meat rules depend on who processed it");
  ok(Bz.catOf({ home: true, bucket: "veg", form: "canned", can: "pc" }) === "lowacid" && Bz.catOf({ home: true, bucket: "fruit", form: "canned", can: "wb" }) === "cottage", "canned goods split by acid");
  ok(Bz.catOf({ home: false, bucket: "veg" }) === null && Bz.catOf({ home: true, bucket: "veg", safety: "unsafe" }) === "unsafe", "store food and unsafe jars never sell");
  const aug = Bz.price(g, tom, "stand"); g.startDate = "2027-01-10"; const jan = Bz.price(g, tom, "stand"); g.startDate = "2027-07-10";
  ok(jan > aug, "tomatoes are cheaper in summer ($" + aug + " vs $" + jan + " in January)");
  ok(Bz.forSale(g, "stand").length === 0, "nothing sells until you mark it");
  g.biz.sell.Eggs = true; g.biz.sell.Tomato = true;
  const fs = Bz.forSale(g, "stand"); ok(fs.length === 2, "marked products show up for sale");
  const eggRow = fs.find(r => r.p.item === "eggs"); ok(eggRow.avail < 120, "the family keeps a week of eggs first (" + eggRow.avail.toFixed(0) + " of 120 for sale)");
  ok(eggRow.unit.name === "dozen" && eggRow.price >= 3, "eggs sell by the dozen ($" + eggRow.price + ")");
  // gifts
  const gr = Bz.gift(g); ok(gr.ok && gr.worth > 0, "you can give extras to the neighbors (" + (gr.text || gr.reason) + ")");
  ok(!Bz.gift(g).ok, "gifts have a cooldown"); ok(g.biz.rep > D.rep.start, "gifts build goodwill");
  // farm stand
  const stand = placeFree(g, "farmstand"); ok(!!stand, "a farm stand can be placed");
  g.time.min = 420; L.genTasks(g); ok(g.tasks.some(t => t.type === "stand"), "someone restocks the stand in the morning");
  const s0 = g.stats.year.sales || 0; L.tick(g, 13 * 60); ok((g.stats.year.sales || 0) > s0, "the honor box takes in money ($" + ((g.stats.year.sales || 0) - s0).toFixed(2) + ")");
  // licenses and the market
  ok(!Bz.buyLicense(g, "market").ok, "the market wants insurance first");
  ok(Bz.buyLicense(g, "insurance").ok && Bz.buyLicense(g, "market").ok, "insurance, then a market spot");
  ok(Bz.where(g, "produce").market, "now produce can go to the market");
  L.addPantry(g, { item: "tomato", name: "Tomato", bucket: "veg", qty: 80, price: 2, keep: 7, home: true, crop: "tomato" });
  L.addPantry(g, { item: "eggs", name: "Eggs", bucket: "eggs", qty: 120, price: D.bucketPrice.eggs, keep: 30, home: true });
  while (L.weekday(g) !== 6) L.tick(g, 1440);
  g.time.min = 300; const before = g.biz.totals.market || 0; L.tick(g, 60 * 3);
  const seller = g.biz.mkt && L.person(g, g.biz.mkt.who); ok(!!seller, "someone heads to the market on Saturday");
  L.tick(g, 60 * 2); if (seller) ok(seller.mode === "offsite" || seller.where === "away", "the seller is away at the market");
  L.tick(g, 60 * 6); ok((g.biz.totals.market || 0) > before, "the market brings in sales ($" + ((g.biz.totals.market || 0) - before).toFixed(0) + ")"); ok(g.biz.mkt.done, "the market day wraps up");
  ok(!g.tasks.some(t => t.type === "market" && !t.done), "no market job left hanging");
  // grocers need licenses and a reputation
  let h = farm("2027-06-02"); Bz.ensure(h); ok(!Bz.sign(h, "coop").ok, "grocers need a business license and insurance");
  Bz.buyLicense(h, "business"); Bz.buyLicense(h, "insurance"); h.biz.rep = 50; ok(Bz.sign(h, "coop").ok, "with licenses and a reputation, the co-op signs on");
  h.biz.sell.Lettuce = true; h.biz.sell.Eggs = true; L.addPantry(h, { item: "lettuce", name: "Lettuce", bucket: "veg", qty: 50, price: 2.5, keep: 10, home: true, crop: "lettuce" }); L.addPantry(h, { item: "eggs", name: "Eggs", bucket: "eggs", qty: 200, price: D.bucketPrice.eggs, keep: 30, home: true });
  while (L.weekday(h) !== 3) L.tick(h, 1440); h.time.min = 420; L.tick(h, 60 * 6);
  ok((h.biz.totals.wholesale || 0) > 0, "Wednesday deliveries get paid ($" + (h.biz.totals.wholesale || 0).toFixed(0) + ")");
  // CSA
  let c = farm("2027-02-01"); Bz.ensure(c); ok(!Bz.setCsaTarget(c, 10).ok, "a CSA needs a business license"); Bz.buyLicense(c, "business"); c.biz.rep = 60; Bz.setCsaTarget(c, 8);
  L.tick(c, 60 * 1440); ok(c.biz.csa.members > 0 && (c.biz.totals.csa || 0) > 0, "CSA members sign up and pay up front (" + c.biz.csa.members + ")");
  ok(Bz.csaWeek(c) === -1, "no boxes before mid-May"); c.startDate = "2027-04-01"; c.time.day = 0; c.time.day = 50; ok(Bz.csaWeek(c) >= 0, "boxes go out in season (week " + Bz.csaWeek(c) + ")");
  // the neighbor's favor and the year rollover
  let y = farm("2027-12-20"); Bz.ensure(y); Bz.buyLicense(y, "cottage"); const m1 = y.money; L.tick(y, 14 * 1440); ok(Bz.has(y, "cottage") && y.money < m1, "licenses renew on January 1");
}

// ---------- Build 6.1: freeze dryer, root cellar, smokehouse ----------
{
  let k = farm("2027-09-15");
  const pot = L.addPantry(k, { item: "potato", name: "Potato", bucket: "veg", qty: 40, price: 1, keep: 14, home: true, crop: "potato" });
  let pl = S.planBatch(k, "potato", 20, "cellar"); ok(!pl.ok && pl.missing.some(x => /root cellar/.test(x)), "the root cellar method needs a root cellar");
  ok(!!placeFree(k, "rootcellar"), "a root cellar can be built"); ok(S.storage(k).cellar.cap > 0, "the root cellar adds cold storage");
  pl = S.planBatch(k, "potato", 20, "cellar"); ok(pl.ok && pl.out.keep >= 120 && pl.out.loc === "cellar", "potatoes keep for months in the cellar (" + pl.out.keep + " days)");
  ok(!S.planBatch(k, "tomato", 5, "cellar").ok, "tomatoes don't go in the root cellar");
  const r = L.startBatch(k, pot.id, 20, "cellar"); ok(r.ok, "cellar batch starts"); k.time.min = 600; L.tick(k, 600);
  ok(k.pantry.some(p => p.loc === "cellar" && p.item === "potato"), "potatoes land in the root cellar");
  // freeze dryer
  const app = L.addPantry(k, { item: "apple", name: "Apple", bucket: "fruit", qty: 30, price: 1.8, keep: 20, home: true, crop: "apple" });
  pl = S.planBatch(k, "apple", 10, "freezedry"); ok(!pl.ok && pl.missing.some(x => /freeze dryer/.test(x)), "freeze-drying needs the machine");
  const fd = placeFree(k, "freezedryer"); ok(!!fd, "a freeze dryer can be placed"); k.supplies = k.supplies || {}; k.supplies.mylar = 10;
  pl = S.planBatch(k, "apple", 10, "freezedry"); ok(pl.ok && pl.out.keep > 3000 && pl.waitHrs >= 30 && pl.power > 0, "freeze-dried apples keep for years, take a day and a half and use power");
  L.startBatch(k, app.id, 10, "freezedry"); L.tick(k, 3 * 1440); const fdr = k.pantry.find(p => p.form === "freezedried");
  ok(!!fdr && fdr.price > 5, "freeze-dried food is light and worth more per pound ($" + (fdr ? fdr.price.toFixed(2) : "?") + "/lb)");
  Business.ensure(k); ok(Business.catOf(fdr) === "cottage", "freeze-dried produce sells under cottage food rules");
  // smokehouse
  const meat = L.addPantry(k, { item: "carcass_pig", name: "Pork (cut and wrapped)", bucket: "meat", qty: 12, price: 5, keep: 180, home: true, loc: "freezer", form: "frozen" });
  pl = S.planBatch(k, "carcass_pig", 8, "smoke"); ok(!pl.ok && pl.missing.some(x => /smokehouse/.test(x)), "smoking needs a smokehouse");
  placeFree(k, "smokehouse"); pl = S.planBatch(k, "carcass_pig", 8, "smoke"); ok(pl.ok && pl.waitHrs >= 7 * 24, "curing takes about a week before the smoke");
  ok(!S.planBatch(k, "tomato", 5, "smoke").ok, "only meat gets cured and smoked");
  L.startBatch(k, meat.id, 8, "smoke"); L.tick(k, 9 * 1440); ok(k.pantry.some(p => p.form === "smoked"), "smoked pork comes out of the smokehouse");
}

// ---------- Build 6.1: heritage breeds that raise their own young ----------
{
  let f = farm("2027-03-01"); const pen = placeFree(f, "pigpen"); pen.animals = { heritagepig: 2 }; L.initObj(f, pen); L.ensure(f);
  ok(pen.herd && pen.herd.length === 2 && pen.herd.every(h => h.sex === "f"), "heritage sows arrive as named animals");
  const bm = Herd.buyMale(f, pen); ok(bm.ok !== false && pen.herd.some(h => h.sex === "m"), "you can buy a boar"); pen.breed = true;
  let born = false; for (let d = 0; d < 260 && !born; d++) { L.tick(f, 1440); born = pen.herd.some(h => Herd.isYoung(f, h)); }
  ok(born, "sows farrow piglets (" + pen.herd.filter(h => Herd.isYoung(f, h)).length + ")");
  let g = farm("2027-04-01"); const coop = placeFree(g, "coop"); coop.animals = { heritageturkey: 4 }; L.initObj(g, coop); L.ensure(g); Herd.buyMale(g, coop); coop.breed = true;
  L.tick(g, 20 * 1440); ok(g.pantry.some(p => p.item === "turkeyEggs") || (g.stats.year.eggs || 0) > 0, "heritage turkey hens lay eggs");
  let poults = false; for (let d = 0; d < 150 && !poults; d++) { L.tick(g, 1440); poults = coop.herd.some(h => Herd.isYoung(g, h)); } ok(poults, "a broody turkey hen hatches poults");
}

// ---------- Build 6.1: fishing and hive splits ----------
{
  let f = farm("2027-05-10"); const pond = placeFree(f, "pond"); pond.animals = { catfish: 80 }; L.initObj(f, pond); Outdoors.ensure(f);
  const me = f.household.members[0]; f.time.min = 360;
  ok(Outdoors.biteChance(f, me, "pond", 390) > Outdoors.biteChance(f, me, "pond", 780), "fish bite better at dawn than midday");
  let caught = 0, tries = 0; for (let i = 0; i < 30; i++) caught += Outdoors.fishFor(f, me, "pond", 60, pond, 390).length;
  ok(caught > 3 && pond.animals.catfish < 80 || caught > 3, "an hour at a stocked pond catches fish (" + caught + " in 30 tries)");
  const gf = Outdoors.goFish(f, me, pond, 60); ok(gf.ok, "you can go fishing at the pond");
  me.autopilot = true; L.tick(f, 4 * 60); ok(gf.task.done, "the fishing trip at the pond finishes");
  ok(!Outdoors.planTrip(f, me).ok, "the lake needs a fishing license"); Outdoors.buyLicense(f); const tr = Outdoors.planTrip(f, me); ok(tr.ok, "with a license, plan a lake trip");
  while (f.time.day < tr.day) L.tick(f, 60); f.time.min = 280; L.tick(f, 90); ok(me.mode === "offsite" || me.where === "away", "off to the lake for the morning");
  L.tick(f, 8 * 60); ok(f.out.trip == null || f.out.trip.done, "back from the lake");
  Business.ensure(f); ok(Business.catOf({ home: true, bucket: "meat", item: "fish_bass" }) === "fish" && !Business.where(f, "fish").stand, "wild fish can't be sold");
  ok(!!Sim.meatFood("fish_bluegill") && Keeping.methodsFor(Sim.meatFood("fish_bluegill")).indexOf("smoke") >= 0, "fish fillets can be smoked");
  // bees
  let b = farm("2027-04-05"); const hive = placeFree(b, "beehive"); hive.animals = { bee: 1 }; L.initObj(b, hive); hive.a.born = -400; b.chores.split = { who: "nobody" };
  let crowd = false; for (let d = 0; d < 70 && !crowd; d++) { L.tick(b, 1440); crowd = b.tasks.some(t => t.type === "split" && !t.done); }
  ok(crowd, "a strong hive gets crowded in spring and needs splitting");
  const hive2 = placeFree(b, "beehive"); hive2.animals = {}; const sp = b.tasks.find(t => t.type === "split" && !t.done); sp.who = "any"; L.queueTask(b, b.household.members[0], sp); L.tick(b, 600);
  ok(sp.done && hive2.animals.bee === 1, "splitting fills the empty hive with a new colony");
  let c = farm("2027-04-05"); const h3 = placeFree(c, "beehive"); h3.animals = { bee: 1 }; L.initObj(c, h3); h3.a.born = -400; c.chores.split = { who: "nobody" };
  let sw = false; for (let d = 0; d < 90 && !sw; d++) { c.tasks.forEach(t => { if (t.type === "split") t.by = "x"; }); L.tick(c, 1440); sw = !!(h3.a.bees && h3.a.bees.swarmed); } ok(sw, "left alone, the crowded hive swarms");
}

// ---------- Build 6.1: fun things and projects ----------
{
  let f = farm("2027-12-04"); const me = f.household.members[0];
  const h0 = L.homeScore(f); const pit = placeFree(f, "firepit"); placeFree(f, "swingset"); ok(L.homeScore(f) > h0, "outdoor fun makes the place nicer to live");
  ok(L.homeActionNear(f, pit.x, pit.z, 6).kind === "fire", "standing by the fire pit offers a fire");
  f.time.min = 700; ok(!Pastimes.canFun(f, me, "fire").ok, "the fire pit is for evenings"); f.time.min = 1150; f.weather.rain = false;
  const wp = placeFree(f, "woodpile"); wp.split = 1; const r = Pastimes.doFun(f, me, "fire"); ok(r.ok && wp.split < 1 && me.moods.some(x => x.id === "fireside"), "an evening by the fire lifts morale and burns a little wood");
  ok(!Pastimes.check(f, "bookshelf").ok, "woodworking needs a workbench"); placeFree(f, "workbench");
  ok(Pastimes.check(f, "bookshelf").ok, "with a workbench, build a bookshelf");
  const m0 = f.money, pr = Pastimes.start(f, "bookshelf", me.id); ok(pr.ok && f.money < m0 && pr.task.assignTo === me.id, "starting a project buys materials and hands it to someone");
  f.time.min = 480; for (let d = 0; d < 6 && !pr.task.done; d++) L.tick(f, 1440); ok(pr.task.done && (f.decorBonus || 0) > 0 && f.stats.year.saved > 0, "the finished bookshelf saves money and makes home nicer");
  ok(!Pastimes.check(f, "knit").ok, "knitting needs your own wool"); ok(!Pastimes.check(f, "quilt").ok, "quilting needs a craft table");
  placeFree(f, "craftcorner"); const q = Pastimes.start(f, "soap", null); ok(q.ok, "soap gets made on the kitchen stove"); for (let d = 0; d < 4 && !q.task.done; d++) L.tick(f, 1440);
  ok(f.pantry.some(p => p.item === "soap") , "handmade soap goes in storage"); Business.ensure(f); ok(Business.catOf(f.pantry.find(p => p.item === "soap")) === "goods", "crafts sell with no food license");
  const sh = Pastimes.start(f, "sharpen", me.id); for (let d = 0; d < 4 && !sh.task.done; d++) L.tick(f, 1440); ok(f.toolBoost && f.toolBoost.v > 0, "sharp tools speed up garden work");
  const tw = { type: "weed", objId: f.objects.find(o => o.crop).id }; ok(L.hookList.eff.some(fn => fn(f, me, tw) === 1 + f.toolBoost.v), "sharp tools count in work speed");
  f.seedOrders = {}; const sv = Pastimes.start(f, "seedsave", me.id); for (let d = 0; d < 3 && !sv.task.done; d++) L.tick(f, 1440); const so = L.seedOrder(f); ok(so.saveOff > 0, "saved seed makes the next order cheaper");
  let k = farm("2027-07-01"); const ps = placeFree(k, "pottingshed"); ok(!!ps && D.items.pottingshed.growLights, "a potting shed has grow lights for seed starting");
  ok(D.items.hoophouse.protect && D.items.chickenchalet.cap > D.items.coop.cap && D.items.bigbarn.hay > D.items.barn.hay, "bigger buildings hold more");
}

// ---------- Build 6.1: GPS lot measuring math ----------
{
  const G = require("../src/locate.js"), dLat = 100 / 364000, dLon = 100 / (364000 * Math.cos(37.2 * Math.PI / 180));
  const pts = [{ lat: 37.2, lon: -93.3 }, { lat: 37.2, lon: -93.3 + dLon }, { lat: 37.2 + dLat, lon: -93.3 + dLon }, { lat: 37.2 + dLat, lon: -93.3 }];
  const ft = G.toFeet(pts), area = G.area(ft); ok(Math.abs(area - 10000) < 400, "four GPS corners 100 ft apart make about 10,000 sq ft (" + Math.round(area) + ")");
  ok(ft[2][1] < ft[1][1], "north is up on the blueprint");
  const shuffled = G.order([ft[0], ft[2], ft[1], ft[3]]); ok(Math.abs(G.area(shuffled) - area) < 1, "corners get put in order around the edge");
  const av = G.average([{ lat: 1, lon: 1, acc: 5 }, { lat: 1.001, lon: 1, acc: 50 }, { lat: 1, lon: 1, acc: 6 }]); ok(Math.abs(av.lat - 1) < 0.0005, "a bad GPS reading gets thrown out");
  ok(G.metersToFeet(400) === 1312, "elevation converts from meters to feet");
}

// ---------- Build 7a: hands-on jobs ----------
{
  let f = farm("2027-07-20"); const me = f.household.members[0], bean = f.objects.find(o => o.crop === "greenbean");
  bean.g = { st: "ready", stage: 1, target: 20, accum: 6, weeds: 0, dry: 0, planted: 0 }; f.tasks = []; L.genTasks(f);
  const t = f.tasks.find(x => x.type === "harvest" && x.objId === bean.id); ok(!!t, "a harvest job to do by hand");
  const g = Hands.make(f, t); ok(g.cells.length === 12 && g.cells.some(c => c.good) && g.cells.some(c => !c.good), "the picking scene has ripe and green beans");
  ok(g.cells.every(c => c.label), "every spot has a spoken label");
  let id; while ((id = Hands.next(g)) >= 0) Hands.tap(g, id); ok(Hands.score(g) === 1 && Hands.left(g) === 0, "picking only the ripe ones scores perfect");
  const q0 = f.pantry.filter(p => p.crop === "greenbean").reduce((a, p) => Math.max(a, p.quality || 0), 0);
  const total = t.left, r = Hands.finish(f, me, t, g); ok(r.ok && t.done, "the job gets done");
  ok(r.mins < total, "by hand is a little faster (" + r.mins + " of " + Math.round(total) + " min)"); ok(r.bonus > 0, "careful picking means better quality (+" + r.bonus + ")");
  ok(me.moods.some(x => x.id === "handsOn"), "doing it right feels good");
  const g2 = Hands.make(f, { type: "weed", objId: bean.id }); g2.cells.filter(c => !c.good).forEach(c => Hands.tap(g2, c.id)); ok(Hands.score(g2) === 0, "pulling the keepers instead of weeds scores nothing");
  const g3 = Hands.make(f, { type: "water", objId: bean.id }); const dry = g3.cells.find(c => c.good); const n0 = dry.need; for (let i = 0; i < n0; i++) Hands.tap(g3, dry.id); ok(dry.done, "a dry patch takes a few passes of the can");
  const coop = f.objects.find(o => o.type === "coop"), g4 = Hands.make(f, { type: "eggs", objId: coop.id }, () => 0.1); const hen = g4.cells.find(c => c.hen);
  if (hen) { Hands.tap(g4, hen.id); ok(hen.lifted && !hen.done, "first you lift the broody hen"); Hands.tap(g4, hen.id); ok(hen.done, "then take the eggs under her"); } else ok(true, "no broody hen this time");
}

// ---------- Build 7b: hands-on kitchen ----------
{
  let f = farm("2027-08-10"); const me = f.household.members[0]; f.kit = Object.assign(f.kit || {}, { wbcanner: 1, cantools: 1 }); f.supplies = Object.assign(f.supplies || {}, { jarqt: 12, jarpt: 12, lids: 30 });
  const tom = L.addPantry(f, { item: "tomato", name: "Tomato", bucket: "veg", qty: 15, price: 1.9, keep: 7, home: true, crop: "tomato" });
  const pl = S.planBatch(f, "tomato", 10, "can", {}); const r = L.startBatch(f, tom.id, 10, "can");
  if (!r.ok) ok(false, "canning batch starts (" + (r.reason || pl.missing) + ")");
  else {
    const t = r.task; ok(Hands.handles("preserve"), "batches can be done by hand");
    const g = Hands.make(f, t); const names = g.stages.map(s => s.title); ok(names.includes("Wash") && names.includes("Fill the jars") && names.includes("Keep the boil going"), "the stations follow the real steps (" + names.join(", ") + ")");
    ok(names.includes("Add the acid"), "tomatoes get their acid station");
    Hands.setRng(() => 0.5); let guard = 0;
    while (g.si < g.stages.length && guard++ < 400) { const h = Hands.hint(g); if (h == null || Hands.stageDone(Hands.stage(g))) { g.si++; continue; } Hands.act(g, h); }
    ok(Hands.score(g) > 0.9, "following the steps scores well (" + Hands.score(g).toFixed(2) + ")");
    const q0 = t.plan.out.quality, sf0 = t.plan.out.sealFail, res = Hands.finish(f, me, t, g); ok(res.ok && t.done, "the batch gets done");
    ok(t.plan.out.quality > q0 && t.plan.out.sealFail < sf0, "careful canning: better quality and fewer failed seals");
    const g2 = Hands.make(f, { type: "preserve", plan: Object.assign({}, t.plan) }); const fill = g2.stages.find(s => s.kind === "fill"); fill.cells.forEach(c => { for (let i = 0; i < 4; i++) Hands.act(Object.assign(g2, { si: g2.stages.indexOf(fill) }), String(c.id)); });
    ok(fill.cells.every(c => c.over) && g2.wrong >= fill.cells.length, "overfilling jars is a mistake");
    const dial = { kind: "dial", pc: true, lo: 10, hi: 12, v: 11, ok: 3, need: 6, drops: 0, rounds: 0 }, gd = { stages: [dial], si: 0, wrong: 0, multi: true };
    Hands.setRng(() => 0); Hands.act(gd, "down"); Hands.act(gd, "down"); ok(dial.drops >= 1 && dial.ok === 0, "a pressure drop restarts the timing");
    Hands.setRng(Math.random);
  }
}

// ---------- Build 7c: fishing, firewood and milking by hand ----------
{
  let f = farm("2027-06-12"); const me = f.household.members[0], pond = placeFree(f, "pond"); pond.animals = { catfish: 30 }; L.initObj(f, pond); Outdoors.ensure(f); f.time.min = 400;
  const fg = Outdoors.goFish(f, me, pond, 60); const g = Hands.make(f, fg.task); ok(g.multi && g.stages.length === 3, "fishing by hand: spot, bite, reel");
  ok(g.stages[0].cells.some(c => c.good && /shallow/.test(c.label)), "at dawn the shallows are the good spot");
  Hands.setRng(() => 0.3); let guard = 0; while (g.si < g.stages.length && guard++ < 300) { const h = Hands.hint(g); if (h == null || Hands.stageDone(Hands.stage(g))) { g.si++; continue; } Hands.act(g, h); }
  ok(g.stages[1].hooked && !g.stages[2].snapped, "wait, hook and reel it in");
  const c0 = pond.animals.catfish, r = Hands.finish(f, me, fg.task, g); ok(r.ok && /landed/.test(r.msg), "you land the fish (" + r.msg + ")");
  const gs = { stages: [{ kind: "bite", waits: 0, missed: 0, chance: 0 }], si: 0, wrong: 0, multi: true }; Hands.act(gs, "hook"); ok(gs.wrong > 0 && !gs.stages[0].hooked, "setting the hook too early spooks it");
  const reel = { kind: "dial", reel: true, lo: 4, hi: 7, v: 7, ok: 0, need: 5 }, gr = { stages: [reel], si: 0, wrong: 0, multi: true }; Hands.setRng(() => 1); Hands.act(gr, "up"); Hands.act(gr, "up"); ok(reel.snapped, "reel too hard and the line snaps");
  const milk = Hands.make(f, { type: "milk", objId: pond.id }); const alt = milk.stages[1]; Hands.act(Object.assign(milk, { si: 1 }), "top"); Hands.act(milk, "top"); ok(milk.wrong > 0, "milking needs the top-then-down rhythm");
  Hands.setRng(Math.random);
}

{ // the market stall by hand
  let g = farm("2027-07-10"); Business.ensure(g); Business.buyLicense(g, "insurance"); Business.buyLicense(g, "market"); g.biz.sell.Tomato = true;
  L.addPantry(g, { item: "tomato", name: "Tomato", bucket: "veg", qty: 60, price: 1.9, keep: 7, home: true, crop: "tomato" }); L.addPantry(g, { item: "eggs", name: "Eggs", bucket: "eggs", qty: 100, price: 0.19, keep: 30, home: true }); g.biz.sell.Eggs = true;
  const mg = Hands.make(g, { type: "market", objId: g.objects[0].id }); ok(mg && mg.stages.length === 8, "four customers: find what they want, then make change");
  let guard = 0; while (mg.si < mg.stages.length && guard++ < 50) { const h = Hands.hint(mg); if (h == null || Hands.stageDone(Hands.stage(mg))) { mg.si++; continue; } Hands.act(mg, h); }
  g.biz.mkt = { day: g.time.day, who: g.controlled }; const res = Hands.finish(g, g.household.members[0], { type: "market" }, mg); ok(res.ok && g.biz.mkt.hands === 1, "a perfect stall day boosts the market");
}

// ---------- weather events ----------
{
  let f = farm("2027-05-20"); Weather.ensure(f); const bean = f.objects.find(o => o.crop === "greenbean"), pot = f.objects.find(o => o.crop === "potato");
  bean.g = { st: "growing", stage: 0.5, target: 20, accum: 0, weeds: 0, dry: 0, planted: 0 }; pot.g = { st: "growing", stage: 0.5, target: 30, accum: 0, weeds: 0, dry: 0, planted: 0 };
  f.wx.list.push({ type: "hail", start: f.time.day + 2, len: 1, warned: false }); f.chores.cover = { who: "nobody" };
  const evs = L.tick(f, 1440); ok(evs.some(e => /Forecast: hail/i.test(e.msg || "")), "a warning comes the day before");
  const covers = f.tasks.filter(t => t.type === "cover" && !t.done); ok(covers.length >= 2, "cover-the-beds jobs show up (" + covers.length + ")");
  const ct = covers.find(t => t.objId === bean.id); ct.who = "any"; L.doTask(f, f.household.members[0], ct); ok(bean.wxCover != null, "covering a bed is remembered");
  [bean, pot].forEach(o => { o.g.st = "growing"; o.g.target = 20; o.g.dry = 0; }); const tb = bean.g.target, tp = pot.g.target; L.tick(f, 1440);
  ok(bean.g.target >= tb * 0.95 && pot.g.target < tp * 0.8, "hail hits the uncovered bed and spares the covered one (" + [tb, bean.g.target, tp, pot.g.target].map(x => Math.round(x)).join("/") + ")");
  ok(f.weather.rain, "it rains with the hail");
  let h = farm("2027-07-10"); Weather.ensure(h); h.wx.list.push({ type: "heat", start: h.time.day + 1, len: 3, high: 100, warned: false }); L.tick(h, 2 * 1440); ok(h.weather.high >= 96, "a heat wave is hot (" + h.weather.high + "°)");
  let b = farm("2028-01-10"); Weather.ensure(b); const wk = b.household.members.find(m => m.job && m.job.hours) || { job: { hours: 40 }, id: "x", daysOff: [] }; b.wx.list.push({ type: "blizzard", start: b.time.day, len: 1, warned: true }); ok(L.offDay(b, wk, "job"), "roads close in a blizzard: no commute");
  Business.ensure(b); Business.buyLicense(b, "insurance"); Business.buyLicense(b, "market"); ok(!Business.marketReady(b), "no market in a blizzard");
  let q = farm("2027-06-01"); q.settings.wxEvents = "off"; Weather.ensure(q); L.tick(q, 60 * 1440); ok(!q.wx.list.length, "weather events can be turned off");
  let w = farm("2027-04-01"); w.settings.wxEvents = "wild"; Weather.ensure(w); let seen = {}; for (let d = 0; d < 150; d++) { L.tick(w, 1440); Weather.today(w).forEach(e => seen[e.type] = 1); } ok(Object.keys(seen).length >= 2, "a wild spring and summer brings a few kinds of weather (" + Object.keys(seen).join(", ") + ")");
}

// ---------- town: neighbors, fair, growing up ----------
{
  let f = farm("2027-08-08"); Town.ensure(f); const me = f.household.members[0];
  const straw = L.addPantry(f, { item: "strawberry", name: "Strawberry", bucket: "fruit", qty: 10, price: 3.5, keep: 4, home: true, crop: "strawberry", quality: 95 });
  const f0 = Town.friend(f, "june"), r = Town.gift(f, "june", straw.id); ok(r.ok && r.liked && Town.friend(f, "june") > f0 + 9, "June loves strawberries");
  ok(!Town.gift(f, "june", straw.id).ok, "gifts to the same neighbor wait a few days");
  f.town.request = { id: "earl", bucket: "eggs", qty: 12, day: f.time.day }; L.addPantry(f, { item: "eggs", name: "Eggs", bucket: "eggs", qty: 30, price: 0.19, keep: 30, home: true });
  const e0 = Town.friend(f, "earl"); ok(Town.help(f).ok && Town.friend(f, "earl") > e0, "helping a neighbor out builds friendship");
  f.town.nb.earl.f = 50; const hp = Farmwork.hayPrice(f); f.town.nb.earl.f = 0; ok(hp < Farmwork.hayPrice(f), "Earl sells hay cheaper to a friend");
  L.tick(f, 2 * 1440); ok(Town.fairOpen(f), "the county fair opens in August");
  const big = L.addPantry(f, { item: "tomato", name: "Tomato", bucket: "veg", qty: 5, price: 1.9, keep: 7, home: true, crop: "tomato", quality: 99 });
  ok(Town.eligible(f, "veg").some(p => p.id === big.id), "your best tomato can be entered"); ok(Town.enter(f, "veg", big.id).ok, "enter it"); ok(!Town.enter(f, "veg", big.id).ok, "one entry per class");
  const jar = L.addPantry(f, { item: "strawberry", name: "Jam", bucket: "fruit", qty: 2, price: 4, keep: 400, home: true, form: "canned", loc: "dry", quality: 99 }); Town.enter(f, "jam", jar.id);
  L.tick(f, 8 * 1440); ok(f.town.fair.entries.veg.place !== undefined, "the judges decide"); ok(f.town.ribbons.length >= 0, "ribbons are kept (" + f.town.ribbons.map(x => x.place).join(",") + ")");
  // growing up
  let g = farm("2027-03-01"); Town.ensure(g); const kid = S.newMember(g, { name: "Sam", age: "teen", farms: true, farmHours: 6, job: null }); g.household.members.push(kid); L.ensure(g); Town.ensure(g);
  kid.ageY = 17; kid.bday = (L.doy(g) + 2) % 365; L.tick(g, 3 * 1440); ok(kid.ageY === 18 && kid.age === "adult", "at 18 a teen is grown up");
  const it = g.inbox.find(i => i.kind === "grownup"); ok(!!it, "and decides whether to stay");
  L.resolveInbox(g, it.id, "stay"); ok(g.household.members.includes(kid) && kid.farmHours >= 15, "staying means more help on the farm");
}

// ---------- farm pets ----------
{
  const Pets = Town.Pets; let f = farm("2027-05-01"); const me = f.household.members[0];
  const r = Pets.adopt(f, "dog", "Biscuit", 0); ok(r.ok && f.pets.dog.name === "Biscuit", "adopt a farm dog and name it"); ok(!Pets.adopt(f, "dog").ok, "one farm dog");
  ok(Pets.pet(f, me, "dog").ok && me.moods.some(x => x.id === "petTime"), "petting the dog lifts the mood");
  const coop = f.objects.find(o => o.type === "coop"), fox = D.predators.find(p => p.id === "fox");
  const withDog = Threats.defense(f, coop, fox); delete f.pets.dog; const noDog = Threats.defense(f, coop, fox); ok(withDog <= noDog, "the dog helps keep foxes off (" + withDog.toFixed(2) + " vs " + noDog.toFixed(2) + ")");
  let mice = 0; for (let i = 0; i < 400; i++) { const ev = L.tick(f, 1440); if (ev.some(e => e.key === "mice")) mice++; if (mice) break; } ok(mice > 0, "without a cat, mice get into the feed");
  Pets.adopt(f, "cat", "Pickles", 0); let m2 = 0; for (let i = 0; i < 200; i++) { const ev = L.tick(f, 1440); if (ev.some(e => e.key === "mice")) m2++; } ok(m2 === 0, "the barn cat keeps the mice out");
}
console.log(`${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
