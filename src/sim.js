// ================= FARM BUDDY SIM CORE (no DOM, no THREE) =================
var Sim = (function () {
  var D = (typeof FB_DATA !== "undefined") ? FB_DATA : require("./loaddata.js");
  var S = {};
  S.SAVE_VERSION = 4;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function r2(n) { return Math.round(n * 100) / 100; }
  S.clone = clone;

  // ---------- location ----------
  S.zipToState = function (zip) {
    var p = parseInt(String(zip || "").replace(/\D/g, "").slice(0, 3), 10);
    if (isNaN(p)) return null;
    for (var i = 0; i < D.zip3.length; i++) { var z = D.zip3[i]; if (p >= z[0] && p <= z[1]) return z[2]; }
    return null;
  };
  S.climate = function (st) {
    var loc = st.location, base = D.states[loc.state] || D.states.MO;
    var c = clone(base); var o = loc.overrides || {};
    Object.keys(o).forEach(function (k) { if (o[k] !== "" && o[k] != null) c[k] = o[k]; });
    c.seasonDays = Math.max(30, c.firstFrost - c.lastFrost);
    c.seasonWeeks = c.seasonDays / 7;
    return c;
  };

  // ---------- geometry (feet; x east, z south; north is -z before lot rotation) ----------
  S.polyArea = function (pts) { var a = 0; for (var i = 0; i < pts.length; i++) { var p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  S.pointInPoly = function (x, z, pts) {
    var ins = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) ins = !ins;
    }
    return ins;
  };
  S.dims = function (o) { var it = D.items[o.type]; var w = o.w || it.w, d = o.d || it.d; return (o.rot % 180 === 90) ? { w: d, d: w } : { w: w, d: d }; };
  S.footprint = function (o) { var m = S.dims(o); return { x0: o.x - m.w / 2, x1: o.x + m.w / 2, z0: o.z - m.d / 2, z1: o.z + m.d / 2 }; };
  S.boxesOverlap = function (a, b) { var e = 0.01; return a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.z0 < b.z1 - e && a.z1 > b.z0 + e; };
  S.house = function (st) { return st.objects.find(function (x) { return x.type === "house"; }); };
  S.inHouse = function (st, o) { var h = S.house(st); if (!h) return false; var f = S.footprint(h); return o.x > f.x0 && o.x < f.x1 && o.z > f.z0 && o.z < f.z1; };
  S.isInside = function (st, o) { var it = D.items[o.type]; return !!(it.inside || (it.canInside && S.inHouse(st, o))); };
  S.validatePlacement = function (st, o, ignoreId) {
    var f = S.footprint(o), pts = st.lot.pts, itm = D.items[o.type];
    if (itm.inside || (itm.canInside && S.inHouse(st, o))) {
      var h = S.house(st); if (!h) return { ok: false, reason: "There's no house to put it in" };
      var hf = S.footprint(h), e = 0.45;
      if (f.x0 < hf.x0 + e - 1e-6 || f.x1 > hf.x1 - e + 1e-6 || f.z0 < hf.z0 + e - 1e-6 || f.z1 > hf.z1 - e + 1e-6) return { ok: false, reason: itm.inside ? "Goes inside the house" : "Doesn't fit inside the house walls" };
      for (var q = 0; q < st.objects.length; q++) { var b2 = st.objects[q]; if (b2.id === ignoreId || !b2.in) continue; var bi2 = D.items[b2.type]; if (itm.flat || bi2.flat) continue; if (S.boxesOverlap(f, S.footprint(b2))) return { ok: false, reason: "Bumps into the " + bi2.name.toLowerCase() }; }
      return { ok: true, inside: true };
    }
    var corners = [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]];
    for (var i = 0; i < corners.length; i++) if (!S.pointInPoly(corners[i][0], corners[i][1], pts)) return { ok: false, reason: "Outside your lot" };
    var it = D.items[o.type];
    for (var k = 0; k < st.objects.length; k++) {
      var b = st.objects[k]; if (b.id === ignoreId || b.in) continue;
      var bi = D.items[b.type];
      if ((itm.cat === "storage" || itm.needsRoof) && bi.shelter) continue; // freezers and storage can go inside a garage, shed or under a carport
      if (itm.shelter && (bi.cat === "storage" || bi.needsRoof)) continue;
      if (it.flat && bi.flat) continue;               // ground layers can touch/overlap each other
      if (it.flat !== bi.flat && (it.cat === "ground" || bi.cat === "ground")) continue; // things can sit on paths/patio
      if (S.boxesOverlap(f, S.footprint(b))) return { ok: false, reason: "Overlaps " + bi.name.toLowerCase() };
    }
    return { ok: true };
  };
  S.snap = function (v, step) { step = step || 1; return Math.round(v / step) * step; };
  S.edgeLengths = function (pts) { return pts.map(function (p, i) { var q = pts[(i + 1) % pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }); };

  // ---------- new state ----------
  S.newMember = function (st, over) {
    var id = "m" + (st.nextId++);
    var m = { id: id, name: "Me", age: "adult", diet: "omnivore", appetite: "normal", farms: true, farmHours: 8,
      job: { hours: 40, wage: 22, commuteMin: 25, commuteCostWk: 40, workCostWk: 25 },
      skill: "beginner", skills: {}, traits: [],
      look: { skin: 1, hair: 1, shirt: 0, pants: 0, hat: "straw" } };
    D.skills.forEach(function (s) { m.skills[s.id] = 0; });
    if (over) Object.keys(over).forEach(function (k) { m[k] = over[k]; });
    return m;
  };
  S.newState = function (opts) {
    opts = opts || {};
    var W = opts.w || 90, Dp = opts.d || 121;
    var st = {
      v: S.SAVE_VERSION, mode: opts.mode || "tool", name: opts.name || "My farm", created: Date.now(), cheats: false,
      startDate: opts.startDate || new Date().toISOString().slice(0, 10),
      settings: { units: "imperial", laborRate: D.meta.laborRateDefault, tips: "new", processing: "pay", animalDeath: true, predators: true, pests: true, threat: "normal",
        vol: { master: 0.8, music: 0.35, sfx: 0.8, amb: 0.5, ui: 0.6 }, toasts: true, autosave: true, showFootprints: false },
      location: { zip: opts.zip || "658", state: S.zipToState(opts.zip || "658") || "MO", overrides: {} },
      lot: { pts: [[-W / 2, -Dp / 2], [W / 2, -Dp / 2], [W / 2, Dp / 2], [-W / 2, Dp / 2]], north: 0 },
      objects: [],
      household: { members: [], taxRate: D.meta.taxRateDefault, cannabisLimit: 0, special: { cannabisOzMonth: 0, hopsLbYr: 0 }, budgetOverrides: {} },
      journal: [], tipsSeen: {}, log: [], nextId: 1
    };
    st.household.members.push(S.newMember(st, { name: opts.player || "Me" }));
    // a believable suburban quarter acre: house near the street (south), driveway to the street
    S.addObject(st, { type: "house", x: -8, z: Dp / 2 - 30, rot: 0 }, true);
    S.addObject(st, { type: "driveway", x: 18, z: Dp / 2 - 20, rot: 0 }, true);
    S.ensureKitchen(st);
    return st;
  };
  S.addObject = function (st, o, force) {
    var it = D.items[o.type]; if (!it) return { ok: false, reason: "Unknown item" };
    var obj = { id: "o" + (st.nextId++), type: o.type, x: o.x, z: o.z, rot: o.rot || 0 };
    if (o.w) obj.w = o.w; if (o.d) obj.d = o.d;
    if (it.holds) { obj.crop = o.crop || null; }
    if (it.houses) obj.animals = o.animals || {};
    if (it.cordCap) { obj.split = o.split != null ? o.split : 0.5; obj.unsplit = o.unsplit || 0; } // a new woodpile comes with half a cord
    if (!force) { var v = S.validatePlacement(st, obj); if (!v.ok) return v; }
    if (S.isInside(st, obj)) obj.in = true;
    if (o.starter) obj.starter = true;
    st.objects.push(obj);
    if (it.wall && obj.in) S.snapToWall(st, obj);
    return { ok: true, obj: obj };
  };
  S.removeObject = function (st, id) { var i = st.objects.findIndex(function (o) { return o.id === id; }); if (i < 0) return false; st.objects.splice(i, 1); return true; };
  S.getObj = function (st, id) { return st.objects.find(function (o) { return o.id === id; }); };

  // ---------- household ----------
  S.dietAllows = function (m, bucket) {
    var no = D.diets[m.diet].no;
    if (bucket === "meat") return no.indexOf("meat") < 0;
    if (bucket === "eggs") return no.indexOf("eggs") < 0;
    if (bucket === "dairy") return no.indexOf("dairy") < 0;
    if (bucket === "sweet") return no.indexOf("sweetHoney") < 0;
    return true;
  };
  S.eatFactor = function (m) {
    var f = D.ageGroups[m.age].eat * D.appetites[m.appetite];
    if (m.traits.indexOf("bigeater") >= 0) f *= 1.25;
    return f;
  };
  S.demand = function (st) {
    var out = {}, sp = st.household.special;
    Object.keys(D.demand).forEach(function (b) { out[b] = 0; });
    st.household.members.forEach(function (m) {
      var f = S.eatFactor(m), picky = m.traits.indexOf("picky") >= 0 ? 0.8 : 1;
      Object.keys(D.demand).forEach(function (b) {
        var d = D.demand[b], amt = d.lb != null ? d.lb : (d.n != null ? d.n : d.gal);
        if (!S.dietAllows(m, b)) return;
        if (m.diet === "pescatarian" && b === "meat") amt *= 0.3; // fish only
        out[b] += amt * f * ((b === "veg" || b === "fruit") ? picky : 1);
      });
    });
    out.cannabis = (sp.cannabisOzMonth || 0) * 12 / 16;
    out.hops = sp.hopsLbYr || 0;
    return out;
  };
  S.takeHome = function (st, m) {
    var j = m.job; if (!j || !j.hours) return { hourly: 0, yr: 0, gross: 0, hoursAll: 0 };
    var t = st.household.taxRate;
    var grossYr = j.wage * j.hours * 52, netPay = grossYr * (1 - t);
    var costs = ((j.commuteCostWk || 0) + (j.workCostWk || 0)) * 52;
    var commuteHrsYr = (j.commuteMin || 0) / 60 * 2 * Math.min(5, Math.ceil(j.hours / 8)) * 52;
    var hoursAll = j.hours * 52 + commuteHrsYr;
    var yr = netPay - costs;
    return { gross: grossYr, yr: yr, hourly: hoursAll ? yr / hoursAll : 0, grossHourly: j.wage, hoursAll: hoursAll, commuteHrsYr: commuteHrsYr };
  };
  S.farmSkill = function (st) {
    var lv = D.skillLevels, best = 0;
    st.household.members.forEach(function (m) { if (m.farms && m.farmHours > 0) best = Math.max(best, lv.indexOf(m.skill)); });
    return lv[best];
  };
  S.farmHoursAvail = function (st) {
    return st.household.members.reduce(function (s, m) {
      if (!m.farms) return s; return s + (m.farmHours || 0) + (m.traits.indexOf("earlyriser") >= 0 ? 2 : 0);
    }, 0);
  };

  // ---------- production ----------
  // yearIndex: 1 = first year; 0 or undefined = established (mature) year
  function bearFactor(yearsToBear, yearIndex) {
    if (!yearIndex || !yearsToBear) return 1;
    if (yearIndex < yearsToBear) return yearIndex === yearsToBear - 1 ? 0.25 : 0;
    if (yearIndex === yearsToBear) return 0.6;
    return 1;
  }
  S.cropPlants = function (st, o) {
    var c = D.crops[o.crop], m = S.dims(o), area = m.w * m.d, it = D.items[o.type];
    if (c.kind === "bed") return { area: area, plants: Math.floor(area / c.sqftPerPlant) };
    if (c.kind === "plant") {
      var n = Math.floor(area / c.sqftPerPlant);
      if (o.crop === "cannabis") n = Math.min(n, Math.max(0, st.household.cannabisLimit - S.cannabisUsedBy(st, o.id)));
      return { area: area, plants: n };
    }
    if (c.kind === "vine") return { area: area, plants: it.capPlants || 1 };
    return { area: area, plants: 1 };
  };
  S.cannabisUsedBy = function (st, exceptId) {
    var n = 0; st.objects.forEach(function (o) { if (o.id !== exceptId && o.crop === "cannabis") { var c = D.crops.cannabis, m = S.dims(o); n += Math.floor(m.w * m.d / c.sqftPerPlant); } });
    return n;
  };
  S.cropLine = function (st, o, yearIndex, clim) {
    var c = D.crops[o.crop]; if (!c) return null;
    clim = clim || S.climate(st);
    var p = S.cropPlants(st, o), sk = S.farmSkill(st);
    var yf = D.meta.skillYieldFactor[sk], lf = D.meta.skillLaborFactor[sk];
    var bf = bearFactor(c.yearsToBear, yearIndex);
    var lo, hi, labor, start;
    if (c.kind === "bed") { lo = c.yLo * p.area; hi = c.yHi * p.area; labor = c.labor * p.area / 100; start = c.startCost * p.area; }
    else { lo = c.yLo * p.plants; hi = c.yHi * p.plants; labor = c.labor * p.plants; start = c.startCost * p.plants; }
    var mid = (lo + hi) / 2;
    if (o.drip) labor = Math.max(0, labor - 0.3 * clim.seasonWeeks);
    var waterNeedIn = Math.max(0, c.water - clim.rainIn / 52);
    var weeks = (c.kind === "bed") ? Math.min(clim.seasonWeeks, Math.max(4, (c.dtm || 120) / 7)) : clim.seasonWeeks;
    var gal = waterNeedIn * 0.623 * p.area * weeks;
    var perennial = c.kind !== "bed" || c.yearsToBear > 0;
    return { id: o.id, crop: c.id, name: c.name, bucket: c.cat, plants: p.plants, area: p.area,
      lo: lo * yf * bf, mid: mid * yf * bf, hi: hi * yf * bf, price: c.price, laborHrs: labor * lf,
      seedCostYr: perennial ? 0 : start, setupCost: perennial ? start : 0, waterGal: gal, yearsToBear: c.yearsToBear, bearing: bf };
  };
  S.animalLines = function (st, o, yearIndex) {
    var out = [];
    Object.keys(o.animals || {}).forEach(function (k) {
      var n = o.animals[k] || 0; if (!n) return;
      var a = D.animals[k], sk = S.farmSkill(st), yf = D.meta.skillYieldFactor[sk], lf = D.meta.skillLaborFactor[sk];
      var batches = a.batchWeeks ? (o.batches && o.batches[k] ? o.batches[k] : (k === "broiler" ? 2 : 1)) : 1;
      var head = n * batches;
      var feedLb = a.batchWeeks ? a.feedLbTotal * head : a.feedLbDay * n * 365;
      var laborHrs = a.batchWeeks ? a.laborHrsTotal * head : (a.laborMin * n) * 365 / 60;
      var products = {};
      Object.keys(a.products).forEach(function (p) {
        var r = a.products[p]; if (!Array.isArray(r)) r = [r, r];
        var mult = a.batchWeeks ? head : n;
        products[p] = { lo: r[0] * mult * yf, hi: r[1] * mult * yf, mid: (r[0] + r[1]) / 2 * mult * yf };
      });
      var proc = { hrs: 0, fee: 0 };
      if (a.process) { if (st.settings.processing === "diy") proc.hrs = (a.processHrs || 0) * head; else proc.fee = (a.processFee || 0) * head; }
      var PER_HEAD = { rabbit: 2.5, goatmeat: 35, sheep: 35, heritagepig: 120, heritageturkey: 12 };
      if (PER_HEAD[k]) { // per breeding animal the offspring are processed; scale by meat lbs
        var meatMid = products.meatLb ? products.meatLb.mid : 0, perHead = PER_HEAD[k];
        var heads = meatMid / perHead;
        if (st.settings.processing === "diy") proc.hrs = heads * (a.processHrs || 0); else proc = { hrs: 0, fee: heads * (a.processFee || 0) };
      }
      out.push({ id: o.id, animal: k, name: a.name, count: n, batches: batches, feedLb: feedLb, feedCost: feedLb * a.feedPrice,
        laborHrs: laborHrs * lf + proc.hrs, procFee: proc.fee, procHrs: proc.hrs, buyCostYr: a.batchWeeks ? a.cost * head : 0,
        setupCost: a.batchWeeks ? 0 : a.cost * n, products: products, group: a.group, baseMin: a.baseMin || 0 });
    });
    return out;
  };

  // ---------- the ledger ----------
  S.ledger = function (st, yearIndex, pick) {
    pick = pick || "mid";
    var clim = S.climate(st), L = { setup: 0, op: { seeds: 0, feed: 0, power: 0, water: 0, animals: 0, processing: 0 },
      byBucket: {}, crops: [], animals: [], laborHrs: 0, notes: [] };
    var demand = S.demand(st), produced = {}, rawValue = {};
    function addProd(bucket, qty, price, key) {
      key = key || bucket; produced[key] = (produced[key] || 0) + qty;
      rawValue[key] = rawValue[key] || { qty: 0, value: 0, bucket: bucket };
      rawValue[key].qty += qty; rawValue[key].value += qty * price;
    }
    var roofSqft = 0, storeGal = 0, kwhUse = 0, kwhMake = 0, groupsBase = {};
    st.objects.forEach(function (o) {
      var it = D.items[o.type];
      if (!it.existing && !o.starter) L.setup += it.cost;
      if (o.drip) L.setup += 40;
      if (it.h && it.cat === "structure") { var m = S.dims(o); roofSqft += m.w * m.d; }
      if (it.storeGal) storeGal += it.storeGal;
      if (it.kwhYr && !o.starter) kwhUse += it.kwhYr;
      if (it.kwhYrMake) kwhMake += it.kwhYrMake / 5000 * 4 * clim.solar;
      if (o.crop) {
        var cl = S.cropLine(st, o, yearIndex, clim); L.crops.push(cl);
        L.setup += cl.setupCost; L.op.seeds += cl.seedCostYr; L.laborHrs += cl.laborHrs; L.op.water += 0;
        L._gal = (L._gal || 0) + cl.waterGal;
        var key = (cl.bucket === "special") ? cl.crop : cl.bucket;
        addProd(cl.bucket, cl[pick], cl.price, key);
      }
      if (o.animals) S.animalLines(st, o, yearIndex).forEach(function (al) {
        L.animals.push(al); L.setup += al.setupCost; L.op.feed += al.feedCost; L.op.animals += al.buyCostYr; L.op.processing += al.procFee;
        L.laborHrs += al.laborHrs; groupsBase[al.group] = Math.max(groupsBase[al.group] || 0, al.baseMin);
        Object.keys(al.products).forEach(function (p) {
          var pr = D.products[p], q = al.products[p][pick];
          var eq = pr.eggEq || 1;
          if (pr.bucket === "eggs") addProd("eggs", q * eq, pr.price / eq, "eggs");
          else addProd(pr.bucket, q, pr.price, pr.bucket === "goods" || pr.bucket === "soil" ? p : pr.bucket);
        });
      });
    });
    Object.keys(groupsBase).forEach(function (g) { L.laborHrs += groupsBase[g] * 365 / 60; });
    L.setup += st.kitSpent || 0;
    // water: rain caught off roofs (80% efficient, limited by how much you can store between rains)
    var gal = L._gal || 0; delete L._gal;
    var caught = Math.min(roofSqft * clim.rainIn * 0.623 * 0.8 * (clim.seasonWeeks / 52), storeGal * 20);
    L.water = { needGal: gal, rainCaughtGal: caught, boughtGal: Math.max(0, gal - caught) };
    L.op.water = L.water.boughtGal * D.waterRate;
    L.power = { useKwh: kwhUse, makeKwh: kwhMake, rate: clim.elec };
    L.op.power = kwhUse * clim.elec;
    var solarSave = Math.min(kwhMake, 10000) * clim.elec;
    // feed grown on the farm offsets bought feed
    var grain = produced.grain || 0, feedLbNeeded = L.animals.reduce(function (s, a) { return s + a.feedLb; }, 0);
    var feedOffsetLb = Math.min(grain, feedLbNeeded);
    var avgFeedPrice = feedLbNeeded ? L.op.feed / feedLbNeeded : 0;
    var feedOffset = feedOffsetLb * avgFeedPrice;
    // value: counted fully up to household demand, surplus at a fraction
    var gross = 0, surplusValue = 0, sf = D.meta.surplusValueFactor;
    Object.keys(rawValue).forEach(function (k) {
      var rv = rawValue[k], b = rv.bucket;
      if (b === "grain") { L.byBucket.grain = { qty: rv.qty, need: feedLbNeeded, value: feedOffset, surplus: Math.max(0, rv.qty - feedLbNeeded) }; gross += feedOffset; return; }
      if (b === "soil") return;
      var need = (b === "special") ? (demand[k] || 0) : (b === "goods" ? 0 : demand[b]);
      var unit = rv.qty ? rv.value / rv.qty : 0;
      var used = Math.min(rv.qty, need), extra = rv.qty - used;
      var v = used * unit + extra * unit * sf;
      L.byBucket[k] = { qty: rv.qty, need: need, value: v, surplus: extra, unit: unit };
      gross += v; surplusValue += extra * unit * sf;
    });
    // preserving the surplus (optional): what fits in your freezer and dry storage counts at near full value
    L.preserve = null;
    if (st.settings.preserveSurplus) {
      var cap = S.storage(st), vegFruit = ["veg", "fruit"], lbs = 0, val = 0;
      var freezeRoom = cap.freezer.cap / D.supplies.zipbag.cuftPerLb * 1.5, dryRoom = cap.dry.cap / D.vol.cured * 1.2;
      L.crops.forEach(function (c) {
        var cr = D.crops[c.crop], b = L.byBucket[cr.cat]; if (vegFruit.indexOf(cr.cat) < 0 || !b || b.surplus <= 0) return;
        var share = b.surplus * (c[pick] / Math.max(1e-6, b.qty));
        var room = cr.cures ? dryRoom : freezeRoom, take = Math.min(share, room); if (take <= 0) return;
        if (cr.cures) dryRoom -= take; else freezeRoom -= take;
        lbs += take; val += take * cr.price * (0.85 - D.meta.surplusValueFactor);
      });
      var hrs = lbs * 4 / 60, supplies = lbs * 0.15;
      L.preserve = { lbs: lbs, value: val, hrs: hrs, supplies: supplies, freezerCuft: cap.freezer.cap, dryCuft: cap.dry.cap };
      gross += val; L.laborHrs += hrs; L.op.supplies = supplies;
    }
    gross += solarSave;
    L.solarSave = solarSave;
    L.gross = gross; L.surplusValue = surplusValue;
    L.opTotal = Object.keys(L.op).reduce(function (s, k) { return s + (L.op[k] || 0); }, 0);
    L.netCash = gross - L.opTotal;
    L.hrsWk = L.laborHrs / 52;
    L.laborValue = L.laborHrs * st.settings.laborRate;
    L.econProfit = L.netCash - L.laborValue;
    L.paybackCash = L.netCash > 0 ? L.setup / L.netCash : Infinity;
    L.paybackEcon = L.econProfit > 0 ? L.setup / L.econProfit : Infinity;
    L.perHour = L.laborHrs > 0 ? L.netCash / L.laborHrs : 0;
    L.hoursAvailWk = S.farmHoursAvail(st);
    L.overHours = L.hrsWk > L.hoursAvailWk;
    L.demand = demand; L.climate = clim; L.skill = S.farmSkill(st);
    // pantry runway: storable veg/fruit/meat stock divided by what the household eats per day
    var people = st.household.members.reduce(function (s, m) { return s + S.eatFactor(m); }, 0);
    var storable = 0;
    L.crops.forEach(function (c) { var cr = D.crops[c.crop]; if (cr.methods.some(function (x) { return x !== "fresh"; }) && (cr.cat === "veg" || cr.cat === "fruit")) storable += c[pick]; });
    var meat = (L.byBucket.meat && L.byBucket.meat.qty) || 0;
    var dailyProduce = people * (D.demand.veg.lb + D.demand.fruit.lb + D.demand.meat.lb) / 365;
    L.pantryDays = dailyProduce ? Math.round((storable + meat) / dailyProduce) : 0;
    L.people = people;
    return L;
  };
  S.ledgerRange = function (st, yearIndex) { return { lo: S.ledger(st, yearIndex, "lo"), mid: S.ledger(st, yearIndex, "mid"), hi: S.ledger(st, yearIndex, "hi") }; };

  // five-year view: does the plan pay off once trees bear?
  S.fiveYear = function (st) {
    var cum = 0, rows = [], L0 = S.ledger(st, 1);
    cum = -L0.setup;
    for (var y = 1; y <= 5; y++) { var L = S.ledger(st, y); cum += L.netCash; rows.push({ year: y, netCash: L.netCash, econ: L.econProfit, cum: cum }); }
    return rows;
  };

  // "if I work fewer job hours and farm more"
  S.workLess = function (st, memberId, cutHrsWk) {
    var m = st.household.members.find(function (x) { return x.id === memberId; }); if (!m) return null;
    var th = S.takeHome(st, m), L = S.ledger(st);
    var lostIncome = cutHrsWk * 52 * (m.job.wage * (1 - st.household.taxRate));
    var farmHourValue = L.perHour;
    var gainIfFarmed = cutHrsWk * 52 * farmHourValue;
    return { lostIncome: lostIncome, takeHomeHourly: th.hourly, farmPerHour: farmHourValue,
      gainIfFarmed: gainIfFarmed, net: gainIfFarmed - lostIncome, worthIt: farmHourValue > m.job.wage * (1 - st.household.taxRate) };
  };

  // ---------- living budget ----------
  S.budget = function (st) {
    var n = st.household.members.length, ppl = st.household.members.reduce(function (s, m) { return s + S.eatFactor(m); }, 0);
    var b = D.budget, o = st.household.budgetOverrides || {}, out = {};
    Object.keys(b).forEach(function (k) {
      var x = b[k], v = (x.perHouse || 0) + (x.perPerson || 0) * (k === "groceriesFood" ? ppl : n);
      out[k] = { label: x.label, value: o[k] != null && o[k] !== "" ? +o[k] : v };
    });
    var income = st.household.members.reduce(function (s, m) { return s + S.takeHome(st, m).yr; }, 0);
    var spend = Object.keys(out).reduce(function (s, k) { return s + out[k].value; }, 0);
    return { lines: out, income: income, spend: spend };
  };

  // ---------- journal (track real results) ----------
  S.addJournal = function (st, e) {
    var row = { id: "j" + (st.nextId++), date: e.date || new Date().toISOString().slice(0, 10), type: e.type, item: e.item || "", qty: +e.qty || 0, amount: +e.amount || 0, hours: +e.hours || 0, note: e.note || "" };
    st.journal.push(row); return row;
  };
  S.journalSummary = function (st) {
    var t = { harvestLb: 0, spent: 0, hours: 0, byItem: {} };
    st.journal.forEach(function (j) {
      if (j.type === "harvest") { t.harvestLb += j.qty; t.byItem[j.item] = (t.byItem[j.item] || 0) + j.qty; }
      if (j.type === "expense") t.spent += j.amount;
      if (j.type === "hours") t.hours += j.hours;
    });
    var L = S.ledger(st);
    var projLb = L.crops.reduce(function (s, c) { return s + c.mid; }, 0);
    var start = new Date(st.startDate), now = new Date();
    var frac = Math.min(1, Math.max(0.01, (now - start) / (365 * 864e5)));
    t.projLbSoFar = projLb * frac; t.projHoursSoFar = L.laborHrs * frac; t.projSpentSoFar = L.opTotal * frac; t.yearFrac = frac;
    return t;
  };

  // ---------- units ----------
  S.fmt = {
    money: function (v) { if (!isFinite(v)) return "—"; var s = Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en-US") : (Math.round(v * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 }); return (v < 0 ? "−$" : "$") + s.replace("-", ""); },
    weight: function (lb, u) { return u === "metric" ? (Math.round(lb * 0.4536)).toLocaleString() + " kg" : Math.round(lb).toLocaleString() + " lb"; },
    len: function (ft, u) { return u === "metric" ? (Math.round(ft * 0.3048 * 10) / 10) + " m" : (Math.round(ft * 10) / 10) + " ft"; },
    area: function (sf, u) { return u === "metric" ? Math.round(sf * 0.0929).toLocaleString() + " m²" : Math.round(sf).toLocaleString() + " sq ft"; },
    vol: function (gal, u) { return u === "metric" ? Math.round(gal * 3.785).toLocaleString() + " L" : Math.round(gal).toLocaleString() + " gal"; },
    years: function (y) { return isFinite(y) ? (y < 1 ? Math.max(1, Math.round(y * 12)) + " mo" : (Math.round(y * 10) / 10) + " yr") : "Never"; }
  };
  S.qtyFmt = function (bucket, q, u) {
    if (bucket === "eggs") return Math.round(q).toLocaleString() + " eggs";
    if (bucket === "dairy") return S.fmt.vol(q, u);
    return S.fmt.weight(q, u);
  };

  // ---------- interior: rooms, walls, starter kitchen ----------
  S.houseRect = function (st) { var h = S.house(st); if (!h) return null; var f = S.footprint(h); return { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1, w: f.x1 - f.x0, d: f.z1 - f.z0, h: h }; };
  // a template floor plan: living room and kitchen at the front (street side), bedrooms and bath at the back
  S.makeRooms = function (st) {
    var r = S.houseRect(st); if (!r) return [];
    var h = r.h, ppl = st.household.members.length, kids = st.household.members.filter(function (m) { return m.age === "child" || m.age === "teen"; }).length;
    var beds = h.bedrooms || Math.max(1, Math.min(4, 1 + Math.ceil(kids / 2) + (ppl - kids > 2 ? 1 : 0)));
    h.bedrooms = beds;
    var front = r.d * 0.52, back = r.d - front, rooms = [];
    var kitW = Math.max(14, r.w * 0.5), livW = r.w - kitW;
    rooms.push({ type: "living", name: "Living room", x0: r.x0, x1: r.x0 + livW, z0: r.z1 - front, z1: r.z1 });
    rooms.push({ type: "kitchen", name: "Kitchen", x0: r.x0 + livW, x1: r.x1, z0: r.z1 - front, z1: r.z1 });
    var bathW = Math.min(8, r.w * 0.22), bw = (r.w - bathW) / beds;
    for (var i = 0; i < beds; i++) rooms.push({ type: "bedroom", name: "Bedroom " + (i + 1), x0: r.x0 + i * bw, x1: r.x0 + (i + 1) * bw, z0: r.z0, z1: r.z0 + back });
    rooms.push({ type: "bath", name: "Bathroom", x0: r.x1 - bathW, x1: r.x1, z0: r.z0, z1: r.z0 + back });
    h.rooms = rooms; return rooms;
  };
  S.room = function (st, type) { var h = S.house(st); return h && h.rooms ? h.rooms.find(function (r) { return r.type === type; }) : null; };
  // all wall lines (exterior + room edges) as axis-aligned segments
  S.walls = function (st) {
    var r = S.houseRect(st); if (!r) return [];
    var w = [{ ax: "z", v: r.z0, a: r.x0, b: r.x1 }, { ax: "z", v: r.z1, a: r.x0, b: r.x1 }, { ax: "x", v: r.x0, a: r.z0, b: r.z1 }, { ax: "x", v: r.x1, a: r.z0, b: r.z1 }];
    (r.h.rooms || []).forEach(function (rm) { w.push({ ax: "z", v: rm.z0, a: rm.x0, b: rm.x1 }, { ax: "z", v: rm.z1, a: rm.x0, b: rm.x1 }, { ax: "x", v: rm.x0, a: rm.z0, b: rm.z1 }, { ax: "x", v: rm.x1, a: rm.z0, b: rm.z1 }); });
    return w;
  };
  // wall-mounted items slide back against the nearest wall within 3 ft and face into the room
  S.snapToWall = function (st, o) {
    var walls = S.walls(st), best = null, bd = 3.01, m = S.dims(o), it = D.items[o.type];
    walls.forEach(function (w) {
      if (w.ax === "z") { if (o.x < w.a || o.x > w.b) return; var d1 = Math.abs((o.z - m.d / 2) - w.v), d2 = Math.abs((o.z + m.d / 2) - w.v); if (d1 < bd) { bd = d1; best = { ax: "z", v: w.v, side: 1 }; } if (d2 < bd) { bd = d2; best = { ax: "z", v: w.v, side: -1 }; } }
      else { if (o.z < w.a || o.z > w.b) return; var d3 = Math.abs((o.x - m.w / 2) - w.v), d4 = Math.abs((o.x + m.w / 2) - w.v); if (d3 < bd) { bd = d3; best = { ax: "x", v: w.v, side: 1 }; } if (d4 < bd) { bd = d4; best = { ax: "x", v: w.v, side: -1 }; } }
    });
    if (!best) return false;
    var old = { x: o.x, z: o.z, rot: o.rot };
    if (best.ax === "z") { o.rot = best.side === 1 ? 0 : 180; var mm = S.dims(o); o.z = best.v + best.side * (mm.d / 2 + 0.3); }
    else { o.rot = best.side === 1 ? 270 : 90; var mx = S.dims(o); o.x = best.v + best.side * (mx.w / 2 + 0.3); }
    var v = S.validatePlacement(st, o, o.id); if (!v.ok) { o.x = old.x; o.z = old.z; o.rot = old.rot; return false; }
    return true;
  };
  function place(st, type, x, z, rot) { var r = S.addObject(st, { type: type, x: x, z: z, rot: rot || 0, starter: true }); return r.ok ? r.obj : null; }
  // find a free spot for something in a room (scans a 1 ft grid, rooms named by type)
  S.placeInRoom = function (st, type, roomType) {
    var rm = S.room(st, roomType); if (!rm) return null; var it = D.items[type];
    for (var z = rm.z0 + it.d / 2 + 0.3; z <= rm.z1 - it.d / 2 - 0.3; z += 1) for (var x = rm.x0 + it.w / 2 + 0.3; x <= rm.x1 - it.w / 2 - 0.3; x += 1) {
      var r = S.addObject(st, { type: type, x: x, z: z, rot: 0 }); if (r.ok) return r.obj;
    }
    return null;
  };
  S.furnishStarter = function (st) {
    var rooms = S.makeRooms(st); if (!rooms.length) return;
    var k = S.room(st, "kitchen"), L2 = S.room(st, "living");
    if (k) { // along the kitchen's back wall: fridge, sink, range, counter; then more counter down the side wall if it fits
      var y = k.z0 + 1.45, x = k.x0 + 0.6;
      [["fridge", 3], ["sink2", 3], ["range", 2.5], ["counter", 4]].forEach(function (p) { if (x + p[1] > k.x1 - 0.4) return; place(st, p[0], x + p[1] / 2, y, 0); x += p[1] + 0.15; });
      place(st, "counter", k.x1 - 1.45, k.z0 + 6.5, 90);
      place(st, "table", (k.x0 + k.x1) / 2 - 1, k.z1 - 4.5, 0);
    }
    if (L2) { place(st, "sofa", (L2.x0 + L2.x1) / 2, L2.z0 + 2, 0); place(st, "rug", (L2.x0 + L2.x1) / 2, (L2.z0 + L2.z1) / 2 + 1, 0); place(st, "radio", L2.x0 + 1.2, L2.z0 + 0.8, 0); }
    var bedsLeft = st.household.members.length;
    rooms.filter(function (r) { return r.type === "bedroom"; }).forEach(function (r, i) { if (bedsLeft <= 0) return; var dbl = i === 0 && bedsLeft >= 2; if (place(st, dbl ? "bed2" : "bed1", (r.x0 + r.x1) / 2, r.z0 + 4, 0)) bedsLeft -= dbl ? 2 : 1; });
  };
  S.refurnish = function (st) { st.objects = st.objects.filter(function (o) { return !(o.in && o.starter); }); var h = S.house(st); if (h) { h.rooms = null; h.bedrooms = null; h.walls = null; h.ext = null; } S.furnishStarter(st); };
  S.ensureKitchen = function (st) {
    if (!st.kit) { st.kit = {}; Object.keys(D.kit).forEach(function (k) { if (D.kit[k].starter) st.kit[k] = D.kit[k].starter; }); }
    if (!st.supplies) { st.supplies = {}; Object.keys(D.supplies).forEach(function (k) { if (D.supplies[k].starter) st.supplies[k] = D.supplies[k].starter; }); }
    var h = S.house(st); if (h && !h.rooms) S.furnishStarter(st);
    if (S.ensureWalls) S.ensureWalls(st);
  };
  // resizing the house moves walls; things inside slide with their walls (scaled with the house)
  S.resizeHouse = function (st, w, d) {
    var h = S.house(st); if (!h) return { ok: false };
    var old = S.dims(h), oldArea = old.w * old.d, ow = h.w, od = h.d, inside = st.objects.filter(function (o) { return o.in; });
    var swap = h.rot % 180 === 90; h.w = swap ? d : w; h.d = swap ? w : d;
    var v = S.validatePlacement(st, h, h.id);
    if (!v.ok) { h.w = ow; h.d = od; return { ok: false, reason: v.reason }; }
    var nw = S.dims(h), sx = nw.w / old.w, sz = nw.d / old.d;
    inside.forEach(function (o) { o.x = h.x + (o.x - h.x) * sx; o.z = h.z + (o.z - h.z) * sz; });
    if (S.reshapeWalls) S.reshapeWalls(st, { scale: [sx, sz] }); else S.makeRooms(st);
    inside.forEach(function (o) { if (D.items[o.type].wall) S.snapToWall(st, o); if (!S.validatePlacement(st, o, o.id).ok) o.misplaced = true; else delete o.misplaced; });
    var added = nw.w * nw.d - oldArea;
    return { ok: true, added: added, cost: Math.max(0, added) * D.houseCostSqft };
  };
  // drag one outside wall: things against that wall slide with it, everything else stays put
  S.resizeHouseEdge = function (st, edge, pos) {
    var h = S.house(st); if (!h) return { ok: false };
    var f = S.footprint(h), nf = { x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1 }, oldArea = (f.x1 - f.x0) * (f.z1 - f.z0);
    nf[edge] = Math.round(pos);
    if (nf.x1 - nf.x0 < 16 || nf.z1 - nf.z0 < 16) return { ok: false, reason: "A house needs to be at least 16 ft across" };
    var save = { x: h.x, z: h.z, w: h.w, d: h.d }, moved = [];
    h.x = (nf.x0 + nf.x1) / 2; h.z = (nf.z0 + nf.z1) / 2;
    var W = nf.x1 - nf.x0, Dd = nf.z1 - nf.z0, swap = h.rot % 180 === 90; h.w = swap ? Dd : W; h.d = swap ? W : Dd;
    var v = S.validatePlacement(st, h, h.id);
    if (!v.ok) { Object.assign(h, save); return { ok: false, reason: v.reason }; }
    var delta = nf[edge] - f[edge], ax = edge[0];
    if (S.reshapeWalls) S.reshapeWalls(st, { edge: edge, delta: delta });
    st.objects.forEach(function (o) {
      if (!o.in) return; var of = S.footprint(o), side = edge === "x0" ? of.x0 : edge === "x1" ? of.x1 : edge === "z0" ? of.z0 : of.z1;
      if (Math.abs(side - f[edge]) < 1.2) { if (ax === "x") o.x += delta; else o.z += delta; moved.push(o); }
      var m = S.dims(o); o.x = Math.max(nf.x0 + m.w / 2 + 0.5, Math.min(nf.x1 - m.w / 2 - 0.5, o.x)); o.z = Math.max(nf.z0 + m.d / 2 + 0.5, Math.min(nf.z1 - m.d / 2 - 0.5, o.z));
    });
    if (S.detectRooms) S.detectRooms(st); else S.makeRooms(st);
    st.objects.forEach(function (o) { if (!o.in) return; if (!S.validatePlacement(st, o, o.id).ok) o.misplaced = true; else delete o.misplaced; });
    var added = W * Dd - oldArea;
    return { ok: true, added: added, cost: Math.max(0, added) * D.houseCostSqft, moved: moved.length };
  };
  S.moveHouseContents = function (st, dx, dz) { st.objects.forEach(function (o) { if (o.in) { o.x += dx; o.z += dz; } }); var h = S.house(st); if (h && h.rooms) h.rooms.forEach(function (r) { r.x0 += dx; r.x1 += dx; r.z0 += dz; r.z1 += dz; if (r.cx != null) { r.cx += dx; r.cz += dz; } }); };

  // ---------- kitchen stations and storage ----------
  S.kitchen = function (st) {
    var k = { basins: 0, burners: 0, oven: false, counterSqft: 0, dish: false, sealer: 0, dehydrators: 0, deep: false };
    st.objects.forEach(function (o) {
      var it = D.items[o.type]; if (!o.in) return;
      k.basins += it.basins || 0; k.burners += it.burners || 0; if (it.oven) k.oven = true; k.counterSqft += it.counterSqft || 0;
      if (it.dish) k.dish = true; if (it.sealer) k.sealer++; if (it.dryLoadLb) k.dehydrators++; if (it.deep) k.deep = true;
    });
    return k;
  };
  S.storage = function (st) {
    var cap = { fridge: { cap: 0, used: 0 }, freezer: { cap: 0, used: 0 }, dry: { cap: D.cabinetCuft, used: 0 } };
    st.objects.forEach(function (o) {
      var it = D.items[o.type]; if (o.broken) return;
      if (it.fridgeCuft) cap.fridge.cap += it.fridgeCuft;
      if (it.cuft) cap.freezer.cap += it.cuft;
      if (it.dryCuft) cap.dry.cap += it.dryCuft;
    });
    (st.pantry || []).forEach(function (p) { if (cap[p.loc]) cap[p.loc].used += p.vol || 0; });
    return cap;
  };
  S.freezerExposed = function (st, o) {
    var it = D.items[o.type]; if (!it.needsRoof || o.in) return false;
    return !st.objects.some(function (b) { var bi = D.items[b.type]; return bi.shelter && S.boxesOverlap(S.footprint(o), S.footprint(b)); });
  };
  S.reusableInUse = function (st) { var u = {}; (st.pantry || []).forEach(function (p) { if (p.cont && D.supplies[p.cont].reuse) u[p.cont] = (u[p.cont] || 0) + (p.contN || 0); }); return u; };
  S.supplyAvail = function (st, k) { var own = (st.supplies || {})[k] || 0; if (D.supplies[k].reuse) own -= (S.reusableInUse(st)[k] || 0); return Math.max(0, Math.floor(own)); };

  // ---------- canning helpers ----------
  S.canRecipesFor = function (crop) { return Object.keys(D.canRecipes || {}).map(function (k) { return Object.assign({ id: k }, D.canRecipes[k]); }).filter(function (r) { return r.crops.indexOf(crop) >= 0; }); };
  S.fermentRecipesFor = function (crop) { return Object.keys(D.fermentRecipes || {}).map(function (k) { return Object.assign({ id: k }, D.fermentRecipes[k]); }).filter(function (r) { return r.crops.indexOf(crop) >= 0; }); };
  S.altitude = function (st) { var a = st.location && st.location.altitude; return a == null || a === "" ? 0 : +a; };
  S.altitudeKnown = function (st) { var a = st.location && st.location.altitude; return !(a == null || a === ""); };

  // ---------- planning one preserving batch ----------
  // method: freeze | raw | dry | cure | fridge ; opts: { tray, container, dryer: "dehydrator"|"oven", skill }
  S.planBatch = function (st, crop, lbs, method, opts) {
    opts = opts || {}; var c = D.crops[crop] || (D.dairyFoods && D.dairyFoods[crop]) || (S.meatFood && S.meatFood(crop)); if (!c) return { ok: false, reason: "Unknown food" };
    var K = S.kitchen(st), kit = st.kit || {}, steps = [], missing = [], supplies = {}, power = 0, waitHrs = 0;
    var lvl = opts.skill || "beginner", sf = { beginner: 1.4, novice: 1.2, competent: 1.05, expert: 0.9 }[lvl];
    var prepF = 1; Object.keys(kit).forEach(function (k) { if (kit[k] && D.kit[k].prep) prepF = Math.min(prepF, D.kit[k].prep); });
    var counterF = K.counterSqft < 12 ? 1.2 : K.counterSqft > 24 ? 0.85 : 1;
    var washF = K.basins >= 2 ? 1 : K.basins === 1 ? 1.25 : 1.6; if (K.deep) washF *= 0.85;
    var prep = c.prepMin != null ? c.prepMin : 2;
    function step(name, min, why) { steps.push({ name: name, min: Math.max(1, Math.round(min * sf)), why: why }); }
    if (!K.basins) missing.push("a sink");
    var out = { form: "fresh", loc: "fridge", keep: c.keep, quality: 85, qty: lbs };
    if (method === "fridge") { step("Rinse and bag for the fridge", lbs * 0.4 * washF, "Dry produce keeps longer in the crisper."); }
    else if (method === "cure") {
      if (!c.cures) return { ok: false, reason: c.name + " doesn't cure for storage" };
      step("Brush off soil (don't wash) and spread out to cure", lbs * 0.4, "Curing toughens skins and heals nicks so " + c.name.toLowerCase() + " keep for months.");
      waitHrs = 24 * 10; out = { form: "cured", loc: "dry", keep: c.keep, quality: 90, qty: lbs };
    }
    else if (method === "raw") {
      step("Toss it in a bag and into the freezer", lbs * 0.3, "Fast, but most vegetables keep their enzymes working without blanching: color, flavor and texture fade within weeks.");
      var good = !c.needsBlanch;
      out = { form: "frozen", loc: "freezer", keep: Math.round((good ? D.freezeMonths.rawFruit : D.freezeMonths.raw) * 30), quality: good ? 82 : 45, qty: lbs, raw: true };
    }
    else if (method === "freeze") {
      step("Wash", lbs * 1.0 * washF, "Dirt and bugs out before anything else.");
      step("Trim and cut", lbs * prep * prepF * counterF, "Even pieces blanch and freeze evenly.");
      if (c.needsBlanch) {
        var pots = []; Object.keys(kit).forEach(function (k) { if (D.kit[k].potLb) for (var i = 0; i < kit[k]; i++) pots.push(D.kit[k]); });
        pots.sort(function (a, b) { return b.potLb - a.potLb; }); pots = pots.slice(0, Math.max(1, K.burners));
        var capLb = pots.reduce(function (a, p) { return a + p.potLb; }, 0);
        if (!K.burners) missing.push("a stove");
        if (!capLb) missing.push("a pot big enough to blanch in");
        var fast = pots.some(function (p) { return p.fastBlanch; }) ? 0.8 : 1;
        var batches = Math.ceil(lbs / Math.max(1, capLb));
        step("Bring water to a boil", 15, "One pound of vegetables per gallon of water keeps the boil going.");
        step("Blanch " + batches + " batch" + (batches > 1 ? "es" : "") + " for " + c.blanch + " min each", batches * (c.blanch + 3) * fast, "Blanching stops the enzymes that would ruin flavor and color in the freezer.");
        step("Cool in ice water", batches * c.blanch * 0.6, "Stops the cooking right away so it doesn't go mushy.");
        step("Drain and dry", lbs * (kit.spinner ? 0.25 : 0.5), "Water left on the food turns into ice crystals and freezer burn.");
      }
      if (opts.tray) { step("Spread on sheet pans to tray-freeze", lbs * 0.3, "Frozen separately, pieces pour out loose instead of a solid brick."); waitHrs = 2; if (!kit.sheetpan) missing.push("a sheet pan"); }
      out = { form: "frozen", loc: "freezer", keep: Math.round(D.freezeMonths.proper * 30), quality: 90 + (opts.tray ? 3 : 0), qty: lbs };
    }
    else if (method === "dry") {
      var useDehy = opts.dryer !== "oven" && K.dehydrators > 0;
      if (opts.dryer === "dehydrator" && !K.dehydrators) missing.push("a dehydrator");
      if (!useDehy && !K.oven) missing.push("an oven");
      step("Wash", lbs * 1.0 * washF, "Clean before slicing.");
      step("Slice thin and even", lbs * prep * prepF * counterF * 1.2, "Thin, even slices dry at the same speed.");
      var perLoad = useDehy ? D.items.dehydrator.dryLoadLb * K.dehydrators : 1.5 * Math.max(1, kit.sheetpan || 0), loads = Math.ceil(lbs / perLoad);
      step("Load " + loads + " batch" + (loads > 1 ? "es" : ""), lbs * 0.5, useDehy ? "The dehydrator runs on its own once it's loaded." : "Oven at its lowest setting, door cracked open.");
      waitHrs = loads * (useDehy ? 10 : 8);
      power = loads * (useDehy ? D.items.dehydrator.kwh : 20) * S.climate(st).elec;
      var yf = D.dryYield[c.cat] || 0.12;
      out = { form: "dried", loc: "dry", keep: 330, quality: useDehy ? 88 : 76, qty: lbs * yf, dryer: useDehy ? "dehydrator" : "oven" };
    }
    else if (method === "can") {
      var cr = S.canRecipesFor(crop), rec = D.canRecipes[opts.recipe] || cr[0]; if (!rec) return { ok: false, reason: c.name + " has no tested canning recipe in the game yet" };
      var U = (opts.unsafe && opts.game) ? opts.unsafe : {}, size = rec.jars[opts.jar] ? opts.jar : Object.keys(rec.jars)[rec.jars.quart ? Object.keys(rec.jars).indexOf("quart") : 0];
      var alt = S.altitude(st), lowAcid = rec.method === "pc", useWB = rec.method === "wb" || U.wbLowAcid;
      var owned = function (f) { return Object.keys(kit).some(function (k) { return kit[k] && f(D.kit[k]); }); };
      var pcs = Object.keys(kit).filter(function (k) { return kit[k] && D.kit[k].canner === "pc"; }), gauge = opts.gauge || (pcs.length ? D.kit[pcs[0]].gauge : "dial");
      if (useWB && !owned(function (k) { return k.canner; })) missing.push("a water-bath canner (or a pressure canner used with the lid loose)");
      if (!useWB && !pcs.length) missing.push("a pressure canner");
      if (!K.burners) missing.push("a stove");
      var jarsPerQt = size === "quart" ? 1 : size === "pint" ? 2 : 4, jars = Math.max(1, Math.ceil(lbs / rec.lbPerQuart * jarsPerQt)), load = D.canLoad[size], loads = Math.ceil(jars / load);
      var js = D.jarSupply[size], haveJ = S.supplyAvail(st, js), haveL = S.supplyAvail(st, "lids");
      if (haveJ < jars) missing.push((jars - haveJ) + " more " + D.supplies[js].name.toLowerCase());
      if (!U.reuseLids && haveL < jars) missing.push((jars - haveL) + " more canning lids");
      supplies[js] = jars; if (!U.reuseLids) supplies.lids = jars;
      var base = rec.jars[size], mins = base, psi = 0, timeNote = "";
      if (useWB) { var add = 0; D.canAltitude.wbAdd.forEach(function (r, i) { if (alt > (i ? D.canAltitude.wbAdd[i - 1][0] : -1) && alt <= r[0]) add = r[1]; }); if (alt > 10000) add = 20; mins = base + add; timeNote = add ? " (" + base + " + " + add + " for your altitude)" : ""; }
      else { var tbl = D.canAltitude[gauge] || D.canAltitude.dial; psi = tbl[tbl.length - 1][1]; for (var i = 0; i < tbl.length; i++) if (alt <= tbl[i][0]) { psi = tbl[i][1]; break; } }
      if (U.shortTime) mins = Math.round(mins / 2);
      step("Wash", lbs * 0.8 * washF, "Clean produce, then check jars for nicks and cracks. Wash jars, lids and rings in hot soapy water.");
      step("Heat the jars", 10, "Keep jars hot (in the canner water or dishwasher) so they don't crack when hot food goes in.");
      (rec.steps || []).forEach(function (t, i) { step(t, i === 0 ? lbs * (rec.prepMin || 1.5) * prepF * counterF : lbs * 0.4 + 10, i === 0 ? "Prep is most of the work." : rec.pack === "hot" ? "Hot pack: heating first drives air out of the food so it packs better and floats less." : "Raw pack: quicker, but pack tightly because food shrinks."); });
      var acidStep = rec.acid && !U.skipAcid;
      step("Fill " + jars + " " + size + " jars, leaving " + rec.head + " headspace" + (acidStep ? " · add acid: " + rec.acid : ""), jars * 1.5, (rec.acid ? (U.skipAcid ? "⚠ You're skipping the acid. " : "The acid is part of the tested recipe, not optional. ") : "") + "Headspace leaves room for the food to expand and lets a vacuum form as the jars cool. Run a spatula around the inside to free air bubbles.");
      step("Wipe the rims, center the lids, screw rings on fingertip-tight", jars * 0.5, "A clean rim is what seals. Too tight and air can't escape; the lids may buckle.");
      if (useWB) { step("Process " + loads + " canner load" + (loads > 1 ? "s" : "") + ": " + mins + " minutes at a full rolling boil" + timeNote, loads * (mins + 25), (lowAcid ? "⚠ Boiling water only reaches 212°F. Low-acid food needs 240°F to kill botulism spores. " : "Start timing once the water is boiling hard over the jars by 1 inch. ") + "Afterwards turn off the heat and let jars rest 5 minutes in the canner."); }
      else { step("Process " + loads + " canner load" + (loads > 1 ? "s" : "") + ": vent 10 min, then " + mins + " minutes at " + psi + " lb pressure (" + gauge + " gauge)", loads * (mins + 50), "Venting pushes out air so the canner reaches the right temperature. Start timing at pressure, keep it steady, then let the canner cool to zero on its own before opening."); }
      if (!pcs.length || useWB) {} 
      waitHrs = 12;
      var safety = "safe", worry = [];
      if (U.wbLowAcid && lowAcid) { safety = "unsafe"; worry.push("low-acid food in a water bath can grow botulism"); }
      if (U.shortTime) { if (lowAcid) safety = "unsafe"; else if (safety === "safe") safety = "questionable"; worry.push("half the tested time"); }
      if (U.skipAcid && rec.acid) { if (safety === "safe") safety = "questionable"; worry.push("no added acid"); }
      if (U.reuseLids && safety === "safe") worry.push("reused lids often don't seal");
      var jc = D.jarCuft[size];
      out = { form: "canned", lowAcid: !!lowAcid, loc: "dry", keep: D.canKeepDays, quality: 90, qty: lbs * 0.95, cont: js, contN: jars, jars: jars, jar: size, safety: safety, worry: worry, sealFail: U.reuseLids ? D.reusedLidFail : D.sealFail, recipe: rec.name, psi: psi, mins: mins, method: useWB ? "wb" : "pc" };
      out.cuft = jars * jc; power = loads * (useWB ? 1.5 : 2) * S.climate(st).elec * 1.5;
      if (!kit.cantools) step("(No jar lifter: grabbing hot jars with tongs and a towel)", jars * 0.3, "It works, but a jar lifter is safer and cheap.");
    }
    else if (D.dairyRecipes && D.dairyRecipes[method]) { // milk into yogurt, cheese, butter
      var dr = D.dairyRecipes[method];
      dr.kit.forEach(function (k) { if (!kit[k]) missing.push(D.kit[k].name.toLowerCase()); }); if (!K.burners) missing.push("a stove");
      dr.steps.forEach(function (x, i) { step(x[0], x[1] * (i === 0 ? Math.max(1, lbs / 2) : 1), x[2]); });
      waitHrs = dr.waitHrs;
      out = { form: method, item: dr.item, price: dr.price, loc: dr.loc, keep: dr.keep, quality: 90, qty: lbs * dr.yield, recipe: dr.name, label: dr.name.replace(/ \(.*\)$/, "") + " (homemade)" };
      out.cuft = out.qty * D.vol.fresh;
    }
    else if (method === "ferment") {
      var fr = S.fermentRecipesFor(crop), fe = D.fermentRecipes[opts.recipe] || fr[0]; if (!fe) return { ok: false, reason: c.name + " has no fermenting recipe in the game yet" };
      var U2 = (opts.unsafe && opts.game) ? opts.unsafe : {};
      if (!kit.crock) missing.push("a fermenting crock (or jars with weights)");
      step("Wash and trim", lbs * 0.6 * washF, "Use the freshest produce you have. Soft or bruised pieces spoil the batch.");
      fe.steps.forEach(function (t, i) { step(t, i === 0 ? lbs * prep * prepF * counterF : 8 + lbs * 0.2, i === 1 ? (U2.lowSalt ? "⚠ Less salt than the recipe: " : "") + "Salt: " + fe.salt + "." : fe.why); });
      waitHrs = fe.weeks * 7 * 24;
      out = { form: "fermented", loc: "fridge", keep: fe.keepDays, quality: U2.lowSalt ? 60 : 92, qty: lbs * 0.9, safety: U2.lowSalt ? "questionable" : "safe", worry: U2.lowSalt ? ["too little salt, may go soft or spoil"] : [], recipe: fe.name };
      out.cuft = out.qty * D.vol.fresh * 0.8;
    }
    else return { ok: false, reason: "Unknown method" };
    // containers for frozen food
    if (out.form === "frozen") {
      var ck = opts.container || "zipbag", sp = D.supplies[ck], need = Math.ceil(lbs / sp.holdLb);
      if (sp.needs === "sealer" && !K.sealer) missing.push("a vacuum sealer");
      var have = S.supplyAvail(st, ck); if (have < need) missing.push((need - have) + " more " + sp.name.toLowerCase());
      supplies[ck] = need; out.cont = ck; out.contN = need;
      if (!out.raw) { step("Pack, press out air, label", lbs * (ck === "vacbag" ? 0.9 : ck === "jar" ? 0.8 : 0.6), ck === "jar" ? "Leave about an inch of headspace: food expands as it freezes and a full jar cracks." : "Air left in the package causes freezer burn."); }
      out.quality = Math.min(98, out.quality + sp.quality); out.keep = Math.round(out.keep * sp.life);
      if (sp.reuse) { var washMin = need * (K.dish ? 0.1 : 0.6); step("Wash reused containers", washMin, K.dish ? "The dishwasher handles it." : "Reusable containers save money but need washing."); }
      out.cuft = lbs * sp.cuftPerLb * (out.raw ? 1.3 : 1);
    } else out.cuft = out.qty * (out.form === "dried" ? D.vol.dried : out.form === "cured" ? D.vol.cured : D.vol.fresh);
    var active = steps.reduce(function (a, x) { return a + x.min; }, 0);
    var cap = S.storage(st), room = cap[out.loc] ? cap[out.loc].cap - cap[out.loc].used : Infinity;
    out.label = S.batchLabel(c, method, out, opts);
    return { ok: !missing.length, missing: missing, steps: steps, activeMin: active, waitHrs: waitHrs, supplies: supplies, power: power, out: out, roomLeft: room, fits: out.cuft <= room + 1e-6, method: method, crop: crop, lbs: lbs };
  };
  S.batchLabel = function (c, method, out, opts) {
    var n = c.name.toLowerCase();
    if (D.dairyRecipes && D.dairyRecipes[method]) return out.label;
    if (method === "can" || method === "ferment") return (out.safety === "unsafe" ? "⚠ Unsafe " : out.safety === "questionable" ? "⚠ Questionable " : method === "can" ? "Canned " : "") + (out.recipe || n).toLowerCase().replace(/^./, function (x) { return out.safety === "safe" && method === "ferment" ? x.toUpperCase() : x; }) + (method === "can" ? " (" + out.jars + " " + out.jar + "s)" : "");
    if (method === "raw") return out.quality < 55 ? "Freezer-burn-in-waiting " + n + " brick" : "Frozen " + n + " (tossed in whole)";
    if (method === "freeze") return (opts.container === "vacbag" ? "Vacuum-sealed " : opts.tray ? "Loose-pack frozen " : "Frozen ") + n;
    if (method === "dry") return (out.dryer === "oven" ? "Oven-dried " : "Dried ") + n + (out.quality < 80 ? " (a little leathery)" : "");
    if (method === "cure") return "Cured " + n;
    return c.name;
  };
  // best method for a crop, for the tool's preserving plan
  S.bestMethod = function (c) { if (c.cures) return "cure"; if (c.cat === "herb") return "dry"; if (c.prepMin != null && c.methods.indexOf("freeze") >= 0) return "freeze"; if (c.methods.indexOf("dehydrate") >= 0) return "dry"; return null; };

  // ---------- saves ----------
  S.serialize = function (st) { return JSON.stringify(st); };
  S.migrate = function (obj) {
    if (!obj || typeof obj !== "object") return { ok: false, reason: "Not a Farm Buddy save" };
    if (obj.v == null) return { ok: false, reason: "Save has no version stamp" };
    if (obj.v > S.SAVE_VERSION) return { ok: false, reason: "Save is from a newer build (v" + obj.v + ")" };
    if (!obj.lot || !obj.objects || !obj.household) return { ok: false, reason: "Save is missing required parts" };
    if (obj.v === 1) { obj.v = 2; } // v1 tool saves need nothing new; career fields are added when a career starts
    if (obj.v === 2) { obj.v = 3; } // v3 adds the interior, kitchen kit and supplies
    if (obj.v === 3) { obj.v = 4; } // v4 turns template rooms into editable walls, doors and windows
    if (obj.settings && obj.settings.preserveSurplus == null) obj.settings.preserveSurplus = false;
    S.ensureKitchen(obj);
    if (obj.mode === "career" && typeof Life !== "undefined") Life.ensure(obj);
    return { ok: true, state: obj };
  };
  S.summary = function (st) {
    var L = S.ledger(st);
    return { name: st.name, mode: st.mode, saved: Date.now(), day: st.time ? st.time.day : null, money: st.money != null ? Math.round(st.money) : null, objects: st.objects.length, people: st.household.members.length,
      lotSqft: Math.round(S.polyArea(st.lot.pts)), setup: Math.round(L.setup), netCash: Math.round(L.netCash), hrsWk: r2(L.hrsWk), state: st.location.state, cheats: st.cheats };
  };

  return S;
})();
if (typeof module !== "undefined") module.exports = Sim;
