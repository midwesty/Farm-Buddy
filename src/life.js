// ================= FARM BUDDY LIFE (Career clock; no DOM, no THREE) =================
// One game minute per call to minute(). Everything time-based runs on game minutes, never real seconds.
var Life = (function () {
  var D = (typeof FB_DATA !== "undefined") ? FB_DATA : require("./loaddata.js");
  var S = (typeof Sim !== "undefined") ? Sim : require("./sim.js");
  var L = {};
  var DAY = 1440;
  var TASK_PRI = { feed: 1, ice: 1, treat: 1, milk: 2, eggs: 2, lockup: 2, pests: 5, process: 3, water: 4, harvest: 5, preserve: 5, startseeds: 6, honey: 6, shear: 6, bedding: 7, plant: 7, weed: 8, splitwood: 9 };

  // ---------- helpers ----------
  function rng(st) { st.seed = (st.seed * 16807) % 2147483647; return st.seed / 2147483647; }
  L.abs = function (st) { return st.time.day * DAY + st.time.min; };
  L.date = function (st, day) { var d = new Date(st.startDate + "T12:00:00"); d.setDate(d.getDate() + (day == null ? st.time.day : day)); return d; };
  L.doy = function (st, day) { var d = L.date(st, day), s = new Date(d.getFullYear(), 0, 0); return Math.floor((d - s) / 864e5); };
  L.weekday = function (st) { return L.date(st).getDay(); };
  L.clock = function (min) { var h = Math.floor(min / 60), m = min % 60, ap = h >= 12 ? "PM" : "AM", hh = h % 12 || 12; return hh + ":" + (m < 10 ? "0" : "") + m + " " + ap; };
  L.dateLabel = function (st, day) { var d = L.date(st); if (day != null) d.setDate(d.getDate() + (day - st.time.day)); return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
  L.dayLength = function (doy) { return 12 + 3 * Math.sin(2 * Math.PI * (doy - 80) / 365); };
  function blankStats() { return { harvestLb: 0, eggs: 0, saved: 0, groceries: 0, feed: 0, income: 0, living: 0, spoiledLb: 0, fees: 0, tasksDone: 0, homeMeals: 0, meals: 0, seeds: 0, heatSaved: 0 }; }
  function addStat(st, k, v) { st.stats.today[k] = (st.stats.today[k] || 0) + v; st.stats.year[k] = (st.stats.year[k] || 0) + v; }
  function ev(evs, o) { evs.push(o); }
  function mood(st, m, id) {
    var md = D.moods[id]; if (!md) return;
    var until = L.abs(st) + md.hrs * 60, ex = m.moods.find(function (x) { return x.id === id; });
    if (ex) ex.until = until; else m.moods.push({ id: id, until: until });
  }
  L.moodSum = function (st, m) { var now = L.abs(st), s = 0; m.moods = m.moods.filter(function (x) { return x.until > now; }); m.moods.forEach(function (x) { s += D.moods[x.id].val; }); return s; };
  L.allPeople = function (st) { return st.household.members.concat(st.crew || []); };
  L.person = function (st, id) { return L.allPeople(st).find(function (m) { return m.id === id; }) || null; };
  function houseObj(st) { return st.objects.find(function (o) { return o.type === "house"; }); }
  L.doorPoint = function (st) { var h = houseObj(st); if (!h) return { x: 0, z: 0 }; var m = S.dims(h); return { x: h.x, z: h.z + m.d / 2 + 4 }; };
  L.streetPoint = function (st) { var d = st.objects.find(function (o) { return o.type === "driveway"; }); if (d) { var m = S.dims(d); return { x: d.x, z: d.z + m.d / 2 - 2 }; } var bb = lotBox(st); return { x: (bb.x0 + bb.x1) / 2, z: bb.z1 - 2 }; };
  function lotBox(st) { var b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; st.lot.pts.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.z0 = Math.min(b.z0, p[1]); b.z1 = Math.max(b.z1, p[1]); }); return b; }
  L.taskPoint = function (st, o) { var m = S.dims(o); return { x: o.x, z: o.z + m.d / 2 + 1.5 }; };
  function isPerennial(c) { return c.kind === "tree" || c.kind === "bush" || c.kind === "vine" || c.yearsToBear > 0; }
  L.isPerennial = isPerennial;
  function levelOf(xp) { var lv = "beginner"; D.skillLevels.forEach(function (k) { if (xp >= D.xpLevels[k]) lv = k; }); return lv; }
  L.levelOf = levelOf;
  function hasFreezer(st) { var c = S.storage(st).freezer; return c.cap - c.used > 0.5; }

  // ---------- setup ----------
  L.ensurePerson = function (st, m) {
    if (!m.needs) m.needs = { fed: 80, rested: 85, comfort: 70, morale: 70 };
    if (!m.moods) m.moods = [];
    if (!m.xp) { m.xp = {}; var base = D.xpLevels[m.skill] || 0; m.xp.gardening = base; m.xp.animalcare = base; }
    if (!m.pos) { var d = L.doorPoint(st); m.pos = { x: d.x + (Math.random() - 0.5) * 6, z: d.z + Math.random() * 3 }; }
    if (m.autopilot == null) m.autopilot = true;
    m.where = m.where || "out"; m.mode = m.mode || "free"; m.farmUsed = m.farmUsed || 0; m.freeMin = m.freeMin || 0;
    m.queue = m.queue || [];
  };
  L.startCareer = function (st, opts) {
    opts = opts || {};
    st.mode = "career";
    st.time = { day: 0, min: 360, speed: 1, held: false };
    if (opts.startDate) st.startDate = opts.startDate;
    st.money = opts.money != null ? opts.money : 5000;
    st.seed = 12345;
    st.pantry = []; st.tasks = []; st.inbox = []; st.almanacs = []; st.eatPrefs = {};
    st.stats = { today: blankStats(), year: blankStats(), yesterday: null };
    st.chores = {}; Object.keys(TASK_PRI).forEach(function (k) { st.chores[k] = { who: "any" }; });
    st.settings.almanac = st.settings.almanac || "popup"; st.settings.hold4am = !!st.settings.hold4am;
    st.settings.autoGroceries = st.settings.autoGroceries !== false; st.settings.autoPause = st.settings.autoPause !== false;
    S.ensureKitchen(st);
    st.controlled = st.household.members[0].id;
    st.household.members.forEach(function (m) { L.ensurePerson(st, m); });
    st.objects.forEach(function (o) { initObj(st, o); });
    // a few staples to start, so the first days aren't all store-bought
    addPantry(st, { item: "eggs", name: "Eggs (store)", bucket: "eggs", qty: 12, price: D.bucketPrice.eggs, keep: 30, home: false });
    var evs = [];
    rollWeather(st, evs); genTasks(st);
    return st;
  };
  function initObj(st, o) {
    var c = o.crop && D.crops[o.crop];
    if (c && !o.g) o.g = isPerennial(c) ? { st: "establishing", planted: st.time.day, accum: 0, year: -1, weeds: 0 } : { st: "planned", stage: 0, accum: 0, weeds: 0, dry: 0 };
    if (o.animals && !o.a) o.a = { fed: true, eggs: {}, batch: {}, born: st.time.day };
  }
  L.initObj = initObj;
  // ---------- firewood and the wood stove ----------
  function fmtCord(c) { var q = Math.round(c * 4) / 4; return (q === 0.25 ? "a quarter" : q === 0.5 ? "half a" : q === 0.75 ? "three quarters of a" : q === 1 ? "a" : q + "") + " cord"; }
  L.fmtCord = fmtCord;
  function woodpiles(st) { return st.objects.filter(function (o) { return o.type === "woodpile"; }); }
  L.wood = function (st) { var s = 0, u = 0, cap = 0; woodpiles(st).forEach(function (o) { s += o.split || 0; u += o.unsplit || 0; cap += D.items.woodpile.cordCap; }); return { split: s, unsplit: u, cap: cap }; };
  L.buyWood = function (st, kind, cords) {
    var w = L.wood(st); if (!w.cap) return { ok: false, reason: "Put down a woodpile first (Build, Misc)" };
    if (w.split + w.unsplit + cords > w.cap + 1e-6) return { ok: false, reason: "Your woodpile is full. Add another woodpile for more room." };
    var cost = cords * (kind === "split" ? D.winter.cordSplit : D.winter.cordUnsplit), o = woodpiles(st).find(function (q) { return (q.split || 0) + (q.unsplit || 0) + cords <= D.items.woodpile.cordCap + 1e-6; }) || woodpiles(st)[0];
    if (kind === "split") o.split = (o.split || 0) + cords; else { o.unsplit = (o.unsplit || 0) + cords; addTask(st, "splitwood", o, cords * D.winter.splitHrsPerCord * 60, { unique: true }); }
    st.money -= cost; addStat(st, "living", cost); return { ok: true, cost: cost, obj: o };
  };
  function woodStove(st, evs) {
    st.fireToday = false; if (!st.objects.some(function (o) { return o.type === "woodstove"; }) || !st.weather) return;
    var avg = (st.weather.low + st.weather.high) / 2, hdd = Math.max(0, 65 - avg); if (hdd < 3) return;
    var h = houseObj(st), sqft = h ? S.dims(h).w * S.dims(h).d : 1500, sc = sqft / D.winter.houseSqftRef, W = D.winter;
    var burn = hdd * W.cordsPerHDD * sc, piles = woodpiles(st).filter(function (o) { return (o.split || 0) > 0; }), have = piles.reduce(function (a, o) { return a + o.split; }, 0);
    if (have < burn) { ev(evs, { t: "toast", type: "warn", msg: "Out of split firewood, so the furnace is doing all the heating. Buy or split more.", key: "nowood" }); return; }
    piles.forEach(function (o) { var t = Math.min(o.split, burn); o.split -= t; burn -= t; });
    var saved = hdd * W.heatPerHDD * W.stoveShare * sc; st.money += saved; addStat(st, "saved", saved); addStat(st, "heatSaved", saved); st.fireToday = true;
    if (have - hdd * W.cordsPerHDD * sc < 0.15) ev(evs, { t: "toast", type: "warn", msg: "Firewood is running low", key: "lowwood" });
  }
  L.onCropChanged = function (st, o) { o.g = null; if (o.crop) initObj(st, o); };

  // ---------- weather ----------
  // typical overnight low for a day of the year (°F)
  L.normalLow = function (st, doy) {
    var cl = S.climate(st), z = String(cl.zone || "6b"), zn = parseInt(z, 10) || 6, zoneMin = -60 + (zn - 1) * 10 + (/b/.test(z) ? 5 : 0);
    var jan = zoneMin + 27, coldDay = 20;                                   // average January low is roughly 27°F above the zone's extreme
    var curve = function (d) { return (1 - Math.cos(2 * Math.PI * (d - coldDay) / 365)) / 2; }; // 0 in mid-January, 1 in mid-July
    // the average low is about 40°F on the frost dates (cold snaps around it still bring frost)
    var amp = ((40 - jan) / Math.max(0.15, curve(cl.lastFrost)) + (40 - jan) / Math.max(0.15, curve(cl.firstFrost))) / 2;
    amp = Math.max(15, Math.min(60, amp));
    return jan + amp * curve(doy);
  };
  function rollWeather(st, evs) {
    var cl = S.climate(st), doy = L.doy(st), lf = cl.lastFrost, ff = cl.firstFrost;
    var pRain = Math.max(0.08, Math.min(0.45, cl.rainIn / 45 * 0.3));
    var pFrost = 0;
    if (doy < lf) pFrost = Math.min(0.95, 0.15 + (lf - doy) / 25 * 0.5);
    else if (doy > ff) pFrost = Math.min(0.95, 0.15 + (doy - ff) / 20 * 0.5);
    else if (doy - lf < 10) pFrost = 0.08; else if (ff - doy < 10) pFrost = 0.08;
    // temperatures follow the year: normal lows come from the hardiness zone (coldest) and frost dates (spring/fall),
    // and each day wanders around normal, carrying some of yesterday's warm or cold spell
    var nl = L.normalLow(st, doy), wiggle = (st._wxAnom || 0) * 0.6 + (rng(st) + rng(st) - 1) * 9; st._wxAnom = wiggle;
    var rain = rng(st) < pRain, low = Math.round(nl + wiggle), high = Math.round(low + 17 + rng(st) * 8 - (rain ? 5 : 0));
    var frost = low <= 32, snow = rain && high <= 36, ice = rain && !snow && low <= 30;
    st.weather = { rain: rain, frost: frost, low: low, high: high, snow: snow, ice: ice, label: snow ? "Snow" : ice ? "Freezing rain" : rain ? "Rain" : frost ? "Frost" : (high > 88 ? "Hot" : high < 40 ? "Cold" : "Clear") };
    if (frost && doy > lf - 20 && doy < ff + 20) ev(evs, { t: "toast", type: "warn", msg: "Frost tonight. Tender crops are at risk.", key: "frost" });
  }

  // ---------- pantry ----------
  // where fresh food goes by default, and how much room it takes
  function freshLoc(it) {
    if (it.loc) return it.loc;
    if (it.bucket === "eggs" || it.bucket === "dairy" || it.bucket === "meat") return "fridge";
    if (it.bucket === "grain" || it.bucket === "goods" || it.bucket === "sweet" || it.bucket === "special") return "dry";
    var c = D.crops[it.item]; if (c && c.counter) return "counter";
    return "fridge";
  }
  function volOf(it, loc) {
    if (it.cuft != null) return it.cuft;
    if (it.bucket === "eggs") return it.qty * D.vol.eggs;
    if (it.bucket === "dairy") return it.qty * D.vol.dairy;
    if (it.bucket === "meat") return it.qty * D.vol.meat;
    if (it.form === "dried") return it.qty * D.vol.dried;
    if (it.form === "cured") return it.qty * D.vol.cured;
    return loc === "counter" ? 0 : it.qty * D.vol.fresh;
  }
  function addPantry(st, it, evs) {
    var loc = freshLoc(it), keep = it.keep || 7, cap = S.storage(st);
    var vol = volOf(it, loc);
    if (cap[loc] && cap[loc].used + vol > cap[loc].cap + 1e-6) {
      var was = loc;
      if (loc === "freezer") { loc = "fridge"; keep = it.bucket === "meat" ? D.keepProducts.meat : 3; }
      if (loc === "fridge" && cap.fridge.used + volOf(it, "fridge") > cap.fridge.cap + 1e-6) { loc = "counter"; keep = Math.max(1, Math.round(keep * 0.4)); }
      else if (loc === "dry" || loc === "cellar") { loc = "counter"; keep = Math.max(2, Math.round(keep * 0.5)); }
      vol = volOf(it, loc);
      if (evs) ev(evs, { t: "toast", type: "warn", msg: ({ freezer: "Freezer", fridge: "Fridge", dry: "Dry storage" }[was]) + " is full, so " + it.name.toLowerCase() + " went to the " + (loc === "counter" ? "counter" : loc) + ". It won't keep as long.", key: "full" + was });
    }
    var spoil = st.time.day + keep, form = it.form || "fresh", label = it.label || it.name || (D.crops[it.item] ? D.crops[it.item].name : it.item);
    var ex = st.pantry.find(function (p) { return p.item === it.item && p.spoil === spoil && p.home === it.home && p.loc === loc && p.form === form && p.label === label; });
    if (ex) { ex.qty += it.qty; ex.vol = (ex.vol || 0) + vol; if (it.contN) ex.contN = (ex.contN || 0) + it.contN; return ex; }
    var row = { id: "p" + (st.nextId++), item: it.item, name: label, bucket: it.bucket, qty: it.qty, price: it.price, spoil: spoil, quality: it.quality || 80, home: it.home !== false,
      unit: it.bucket === "eggs" ? "each" : it.bucket === "dairy" ? "gal" : "lb", loc: loc, form: form, vol: vol, cont: it.cont || null, contN: it.contN || 0, crop: it.crop || (D.crops[it.item] ? it.item : null), safety: it.safety || "safe", worry: it.worry || null, can: it.can || null, proc: it.proc || null };
    st.pantry.push(row); return row;
  }
  L.addPantry = addPantry;
  L.pantryTotals = function (st) { var t = {}; st.pantry.forEach(function (p) { t[p.bucket] = (t[p.bucket] || 0) + p.qty; }); return t; };
  function takeFromPantry(st, bucket, want) {
    // meals never pick food marked unsafe or questionable: you decide what happens to it
    var pref = st.eatPrefs, list = st.pantry.filter(function (p) { return p.bucket === bucket && p.qty > 0 && pref[p.item] !== "save" && (!p.safety || p.safety === "safe"); });
    list.sort(function (a, b) { var fa = pref[a.item] === "first" ? 0 : 1, fb = pref[b.item] === "first" ? 0 : 1; return fa - fb || a.spoil - b.spoil; });
    var got = 0, homeGot = 0, value = 0;
    for (var i = 0; i < list.length && got < want - 1e-9; i++) {
      var p = list[i], t = Math.min(p.qty, want - got), f = p.qty > 0 ? (p.qty - t) / p.qty : 0;
      p.qty -= t; got += t; p.vol = (p.vol || 0) * f; if (p.contN) p.contN = Math.ceil(p.contN * f - 1e-9);
      var q = (p.quality || 80) / 90; if (p.home) { homeGot += t; value += t * p.price * Math.min(1, q); }
    }
    st.pantry = st.pantry.filter(function (p) { return p.qty > 1e-6; });
    return { got: got, home: homeGot, value: value };
  }

  // ---------- meals ----------
  function personDemand(m) {
    var f = S.eatFactor(m), out = {};
    ["veg", "fruit", "eggs", "meat", "dairy", "sweet"].forEach(function (b) {
      if (!S.dietAllows(m, b)) return; var d = D.demand[b], amt = d.lb != null ? d.lb : (d.n != null ? d.n : d.gal);
      if (m.diet === "pescatarian" && b === "meat") amt *= 0.3;
      out[b] = amt * f / 365 / 3;
    });
    return out;
  }
  function min0(st) { return st.time.min; }
  function eatSnack(st, m, evs) { eat(st, m, evs); ev(evs, { t: "toast", type: "info", msg: m.name + " was starving and grabbed something to eat", key: "snack" + m.id }); }
  L.eatNow = function (st, m) { var evs = []; if (m.needs.fed > 90) return { ok: false, reason: m.name + " isn't hungry" }; eat(st, m, evs); return { ok: true, evs: evs }; };
  function eat(st, m, evs) {
    var need = personDemand(m), cost = 0, homeVal = 0, total = 0, home = 0;
    Object.keys(need).forEach(function (b) {
      var r = takeFromPantry(st, b, need[b]); total += need[b]; home += r.home; homeVal += r.value;
      var short = need[b] - r.got; if (short > 1e-6) cost += short * D.bucketPrice[b];
    });
    if (cost > 0) {
      if (st.settings.autoGroceries) { st.money -= cost; addStat(st, "groceries", cost); }
      else { m.needs.fed = Math.min(100, m.needs.fed + 25); mood(st, m, "hungry"); addStat(st, "meals", 1); return; }
    }
    addStat(st, "saved", homeVal); addStat(st, "meals", 1);
    m.needs.fed = Math.min(100, m.needs.fed + 40);
    var frac = total ? home / total : 0;
    if (frac >= 0.5) { mood(st, m, "homegrown"); addStat(st, "homeMeals", 1); } else if (frac < 0.1) mood(st, m, "storeFood");
  }

  // ---------- tasks ----------
  function cropMinutes(st, o) { var cl = S.cropLine(st, o, undefined, S.climate(st)); return Math.max(10, cl.laborHrs * 60); }
  function addTask(st, type, o, minutes, extra) {
    if (hook("skipTask", st, type, o) === true) return null; // gear like auto feeders can make a chore unnecessary
    var daily = type === "water" || type === "feed" || type === "weed" || type === "plant" || type === "ice" || type === "startseeds" || type === "bedding";
    if (!(extra && extra.unique) && st.tasks.some(function (t) { return t.type === type && t.objId === o.id && (!t.done || (daily && t.day === st.time.day)); })) return null;
    var who = (st.chores[type] && st.chores[type].who) || "any";
    var t = { id: "t" + (st.nextId++), type: type, objId: o.id, left: Math.max(1, minutes), total: Math.max(1, minutes), who: who, by: null, day: st.time.day, done: false };
    if (extra) Object.keys(extra).forEach(function (k) { t[k] = extra[k]; });
    st.tasks.push(t); return t;
  }
  L.addTask = addTask;
  L.TASK_PRI = TASK_PRI;
  function genTasks(st) {
    var cl = S.climate(st), doy = L.doy(st), rain = st.weather && st.weather.rain, inSeason = doy >= cl.lastFrost - 14 && doy <= cl.firstFrost;
    st.objects.forEach(function (o) {
      var c = o.crop && D.crops[o.crop], g = o.g;
      if (c && g) {
        var M = cropMinutes(st, o), m = S.dims(o), area = m.w * m.d;
        var seasonDays = Math.max(30, cl.firstFrost - cl.lastFrost), waterDays = seasonDays * 0.7;
        var growingBed = (g.st === "growing" || g.st === "ready") && !isPerennial(c);
        var bedPerennial = isPerennial(c) && c.kind !== "tree" && c.kind !== "bush" && c.kind !== "vine" && inSeason && g.st !== "establishing";
        if ((growingBed || bedPerennial) && !rain && !o.drip && c.water > 0) addTask(st, "water", o, M * 0.3 / waterDays);
        if (growingBed && g.weeds >= 7) addTask(st, "weed", o, M * 0.25 / (seasonDays / 7));
        if (g.st === "ready" && g.accum >= (c.pick === "multi" ? 0.75 : 0.01)) addTask(st, "harvest", o, Math.min(120, 3 + g.accum * Math.max(0.6, M * 0.3 / Math.max(1, S.cropLine(st, o).mid))));
        if (g.st === "planned" && plantWindow(st, c, o)) addTask(st, "plant", o, Math.min(240, M * 0.15));
        // start transplants indoors a few weeks before the last frost
        if (c.indoorWeeks && (g.st === "planned" || g.st === "resting") && !g.started && !protectedBed(o)) {
          var sw = cl.lastFrost - c.indoorWeeks * 7; if (doy >= sw && doy <= sw + 21) addTask(st, "startseeds", o, Math.min(60, 10 + plantsIn(o, c) * 0.3));
        }
      }
      if (o.animals && o.a) {
        var n = 0, mins = 0, groups = {};
        Object.keys(o.animals).forEach(function (k) { var a = D.animals[k], cnt = o.animals[k]; if (!cnt) return; n += cnt; mins += (a.laborMin || (a.laborHrsTotal ? a.laborHrsTotal * 60 / ((a.batchWeeks || 8) * 7) : 1)) * cnt; groups[a.group] = Math.max(groups[a.group] || 0, a.baseMin || 0); });
        Object.keys(groups).forEach(function (g2) { mins += groups[g2]; });
        if (n) addTask(st, "feed", o, Math.max(5, mins * 0.7));
        var eggsWaiting = Object.keys(o.a.eggs).reduce(function (s, k) { return s + o.a.eggs[k]; }, 0);
        if (eggsWaiting >= 1) addTask(st, "eggs", o, Math.max(3, mins * 0.3));
        // winter: water freezes overnight; bedding gets changed every week
        if (st.weather && st.weather.low <= 32 && st.time.min < 720) addTask(st, "ice", o, 4 + n * 0.2);
        if (st.time.day - (o.a.beddingDay != null ? o.a.beddingDay : (o.a.beddingDay = st.time.day)) >= D.winter.beddingDays) addTask(st, "bedding", o, 10 + n);
      }
    });
    hook("gen", st);
  }
  // other modules (animals.js) plug in here
  L.hooks = {};
  L.hookList = {};
  L.on = function (name, f) { (L.hookList[name] = L.hookList[name] || []).push(f); };
  function hook(name, a, b, c, d, e) { var r, f = L.hooks[name]; if (f) r = f(a, b, c, d, e); (L.hookList[name] || []).forEach(function (g) { var x = g(a, b, c, d, e); if (x !== undefined) r = x; }); return r; }
  L.genTasks = genTasks;
  function plantsIn(o, c) { var m = S.dims(o); return Math.max(1, Math.round(m.w * m.d / (c.sqftPerPlant || 1))); }
  L.plantsIn = plantsIn;
  // seeds: ordered early in winter they're cheaper; otherwise bought at planting time
  function seasonYear(st) { var d = L.date(st), doy = L.doy(st); return d.getFullYear() + (doy >= 305 ? 1 : 0); }
  L.seedOrder = function (st) {
    var yr = seasonYear(st), have = (st.seedOrders && st.seedOrders[yr]) || [], list = {}, doy = L.doy(st);
    st.objects.forEach(function (o) { var c = o.crop && D.crops[o.crop]; if (!c || isPerennial(c) || !o.g) return; var n = plantsIn(o, c); list[c.id] = (list[c.id] || 0) + n; });
    var rows = Object.keys(list).map(function (k) { var c = D.crops[k]; return { crop: k, name: c.name, plants: list[k], cost: Math.max(1.5, list[k] * (c.startCost || 0.05)) * (1 - D.winter.earlyOrderOff), have: have.indexOf(k) >= 0 }; });
    return { year: yr, open: doy >= 305 || doy <= D.winter.orderBy, rows: rows, total: rows.filter(function (r) { return !r.have; }).reduce(function (a, r) { return a + r.cost; }, 0) };
  };
  L.orderSeeds = function (st) {
    var so = L.seedOrder(st); if (!so.open) return { ok: false, reason: "Seed catalogs ship from November to mid-March. At planting time you'll buy seeds at the store instead." };
    var todo = so.rows.filter(function (r) { return !r.have; }); if (!todo.length) return { ok: false, reason: "You've already ordered seeds for everything in the plan." };
    st.seedOrders = st.seedOrders || {}; st.seedOrders[so.year] = (st.seedOrders[so.year] || []).concat(todo.map(function (r) { return r.crop; }));
    st.money -= so.total; addStat(st, "seeds", so.total);
    return { ok: true, cost: so.total, n: todo.length, year: so.year };
  };
  function seedCost(st, o, c) {
    var yr = seasonYear(st), ordered = st.seedOrders && st.seedOrders[yr] && st.seedOrders[yr].indexOf(c.id) >= 0;
    return ordered ? 0 : Math.max(1.5, plantsIn(o, c) * (c.startCost || 0.05)) * D.winter.seedMarkup;
  }
  L.seedCost = seedCost;
  function protectedBed(o) { return !!(o && D.items[o.type] && D.items[o.type].protect); }
  L.protectedBed = protectedBed;
  function plantWindow(st, c, o) {
    var cl = S.climate(st), doy = L.doy(st), lf = cl.lastFrost, ff = cl.firstFrost, dtm = c.dtm || 60;
    // cold frames and greenhouses: cold-hardy greens can go in through fall and winter
    if (protectedBed(o) && c.coldHardy && (doy >= ff - 60 || doy <= lf)) return true;
    if (protectedBed(o) && c.tender) return doy >= lf - 21 && doy + dtm * 0.9 <= ff + 21;
    if (c.tender) return doy >= lf + 10 && doy + dtm * 0.9 <= ff; // tender crops wait until a week or two after the average last frost
    return doy >= lf - 28 && doy + dtm * 0.7 <= ff + 28;
  }
  L.plantWindow = plantWindow;
  function taskAllowed(st, m, t) {
    var age = m.age; if (t.type === "process") return (age === "adult" || age === "elder") && m.traits.indexOf("squeamish") < 0;
    if (t.type === "preserve") return age !== "child";
    if (t.type === "splitwood") return age === "adult" || age === "elder" || age === "teen"; // axes: no little kids
    if (t.type === "honey") return age !== "child" && m.traits.indexOf("beeallergy") < 0;
    var o = S.getObj(st, t.objId);
    if (o && o.crop === "cannabis") return age === "adult" || age === "elder";
    if (o && o.animals && (o.animals.beef || o.animals.dairycow || o.animals.pig || o.animals.donkey) && age === "child") return false;
    return true;
  }
  L.taskAllowed = taskAllowed;
  function claimTask(st, m) {
    var best = null, bs = 1e9;
    st.tasks.forEach(function (t) {
      if (t.done || (t.by && t.by !== m.id)) return;
      if (t.who !== "any" && t.who !== m.id) return;
      if (!taskAllowed(st, m, t)) return;
      if (hook("canClaim", st, m, t) === false) return; // standing orders, assignments, managers
      var o = S.getObj(st, t.objId); if (!o) { t.done = true; return; }
      var p = L.taskPoint(st, o), d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z);
      var score = TASK_PRI[t.type] * 1000 + d;
      if (t.by === m.id) score -= 100000;
      if (score < bs) { bs = score; best = t; }
    });
    if (best) best.by = m.id;
    return best;
  }
  function completeTask(st, t, m, evs) {
    t.done = true; addStat(st, "tasksDone", 1);
    var o = S.getObj(st, t.objId); if (!o) return;
    var c = o.crop && D.crops[o.crop], g = o.g;
    if (t.type === "water" && g) g.dry = 0;
    if (t.type === "weed" && g) g.weeds = 0;
    if (t.type === "startseeds" && g) {
      var lights = st.objects.some(function (q) { return q.type === "seedshelf" || (D.items[q.type] && D.items[q.type].growLights); });
      g.started = st.time.day; g.startLights = lights; var sc0 = seedCost(st, o, c); if (sc0) { st.money -= sc0; addStat(st, "seeds", sc0); } g.seedPaid = true;
      ev(evs, { t: "toast", type: "good", msg: m.name + " started " + c.name.toLowerCase() + " seeds " + (lights ? "under the grow lights" : "on a sunny windowsill (a grow-light shelf would do better)"), key: "ss" + c.id });
    }
    if (t.type === "ice" && o.a) o.a.iced = st.time.day;
    if (t.type === "bedding" && o.a) { o.a.beddingDay = st.time.day; st.money -= D.winter.beddingCost; addStat(st, "feed", D.winter.beddingCost); }
    if (t.type === "splitwood") { var amt = o.unsplit || 0; o.split = (o.split || 0) + amt; o.unsplit = 0; ev(evs, { t: "toast", type: "good", msg: m.name + " split and stacked " + fmtCord(amt) + " of firewood", key: "split" }); ev(evs, { t: "obj", id: o.id }); }
    if (t.type === "plant" && g) {
      var head = 0, buyCost = 0, how = "";
      if (c.indoorWeeks) {
        var full = Math.min(0.4, c.indoorWeeks * 7 / Math.max(30, c.dtm || 60));
        if (g.started) { var grown = Math.min(c.indoorWeeks * 1.4, (st.time.day - g.started) / 7) / c.indoorWeeks; head = full * Math.min(1, grown) * (g.startLights ? 1 : D.winter.windowsillFactor); how = g.startLights ? " (your own seedlings)" : " (windowsill seedlings, a bit leggy)"; if (g.startLights) mood(st, m, "seedlings"); }
        else { head = full * 0.9; buyCost = plantsIn(o, c) * (c.buyStartEach || D.winter.transplantEach); how = " (bought plants for " + S.fmt.money(buyCost) + ")"; }
      } else if (!g.seedPaid) buyCost = seedCost(st, o, c);
      if (buyCost) { st.money -= buyCost; addStat(st, "seeds", buyCost); }
      g.started = null; g.seedPaid = false;
      g.st = "growing"; g.stage = head; g.planted = st.time.day; g.how = how;
      var cl = S.cropLine(st, o), v = rng(st); g.target = cl.lo + (cl.hi - cl.lo) * v; g.accum = 0; g.picked = 0;
      ev(evs, { t: "obj", id: o.id }); ev(evs, { t: "toast", type: "good", msg: m.name + " planted " + c.name.toLowerCase() + how, key: "plant" + c.id });
    }
    if (t.type === "harvest" && g) {
      var lb = g.accum; g.accum = 0;
      if (lb > 0.01) {
        var q = Math.max(40, 95 - (g.dryTotal || 0) * 2 - (g.weedTotal || 0));
        addPantry(st, { item: c.id, name: c.name, bucket: c.cat === "grain" ? "grain" : c.cat === "special" ? "special" : c.cat, qty: lb, price: c.price, keep: c.cures ? Math.min(c.keep, 21) : c.keep, quality: q, home: true, crop: c.id }, evs);
        addStat(st, "harvestLb", lb); t.gotLb = lb;
        if (!st.firstPick) st.firstPick = {};
        var yr = L.date(st).getFullYear();
        if (st.firstPick[c.id] !== yr) { st.firstPick[c.id] = yr; st.household.members.forEach(function (p) { mood(st, p, "firstPick"); }); }
        ev(evs, { t: "toast", type: "good", msg: m.name + " picked " + (Math.round(lb * 10) / 10) + " lb of " + c.name.toLowerCase(), key: "harvest" + c.id });
      }
      if (c.pick !== "multi" && !isPerennial(c)) { g.st = "resting"; g.stage = 0; ev(evs, { t: "obj", id: o.id }); }
    }
    if (t.type === "feed" && o.a) {
      o.a.fed = true;
      var cost = 0;
      Object.keys(o.animals).forEach(function (k) {
        var a = D.animals[k], n = o.animals[k]; if (!n) return;
        var lbDay = a.batchWeeks ? a.feedLbTotal / (a.batchWeeks * 7) : a.feedLbDay;
        cost += lbDay * n * a.feedPrice;
        if (a.products.milkGal && !o.herd) { var mg = (a.products.milkGal[0] + a.products.milkGal[1]) / 2 / 365 * n; addPantry(st, { item: "milk", name: "Milk", bucket: "dairy", qty: mg, price: D.bucketPrice.dairy, keep: D.keepProducts.dairy, home: true }); }
      });
      // feed you grew offsets feed you buy
      var grain = st.pantry.filter(function (p) { return p.bucket === "grain"; }), avail = grain.reduce(function (s, p) { return s + p.qty; }, 0);
      if (avail > 0 && cost > 0) { var lbs = Math.min(avail, cost / 0.3); takeFromPantry(st, "grain", lbs); cost = Math.max(0, cost - lbs * 0.3); }
      st.money -= cost; addStat(st, "feed", cost);
    }
    if (t.type === "eggs" && o.a) {
      var got = 0;
      Object.keys(o.a.eggs).forEach(function (k) {
        var n = Math.floor(o.a.eggs[k]); if (n < 1) return; o.a.eggs[k] -= n;
        var pr = D.products[k]; got += n;
        addPantry(st, { item: k, name: pr.name, bucket: "eggs", qty: n * (pr.eggEq || 1), price: D.bucketPrice.eggs, keep: D.keepProducts.eggs, home: true });
      });
      t.gotN = got;
      addStat(st, "eggs", got);
      if (got) ev(evs, { t: "toast", type: "good", msg: m.name + " collected " + got + " egg" + (got > 1 ? "s" : ""), key: "eggs" });
    }
    if (t.type === "process" && t.meatLb) { addMeat(st, t.meatLb, t.animal); ev(evs, { t: "toast", type: "good", msg: m.name + " finished processing. " + Math.round(t.meatLb) + " lb of meat is in storage.", key: "proc" }); afterProcess(st, o, t.animal); }
    if (t.type === "preserve" && t.plan) finishPreserve(st, t, m, evs);
    if (t.type === "honey") { addPantry(st, { item: "honey", name: "Honey", bucket: "sweet", qty: t.qty, price: 10, keep: 9999, home: true }); ev(evs, { t: "toast", type: "good", msg: m.name + " harvested " + Math.round(t.qty) + " lb of honey", key: "honey" }); }
    hook("done", st, t, m, o, evs);
    if (t.type === "shear") { addPantry(st, { item: t.product, name: D.products[t.product].name, bucket: "goods", qty: t.qty, price: D.products[t.product].price, keep: 9999, home: true }); ev(evs, { t: "toast", type: "good", msg: m.name + " sheared " + Math.round(t.qty) + " lb of " + D.products[t.product].name.toLowerCase(), key: "shear" }); }
  }
  // ---------- preserving ----------
  // take fresh food out of the pantry and start (or hand off) a batch
  L.startBatch = function (st, pantryId, lbs, method, opts, who) {
    var src = st.pantry.find(function (p) { return p.id === pantryId; }); if (!src) return { ok: false, reason: "That food is gone" };
    lbs = Math.min(lbs, src.qty); if (lbs <= 0.01) return { ok: false, reason: "Nothing to preserve" };
    var mem = who && st.household.members.find(function (m) { return m.id === who; });
    var plan = S.planBatch(st, src.item, lbs, method, Object.assign({ skill: mem ? levelOf(mem.xp.preserving || 0) : "beginner" }, opts || {}));
    if (!plan.ok) return { ok: false, reason: "Missing: " + plan.missing.join(", ") };
    if (!plan.fits) return { ok: false, reason: "Not enough room: needs " + plan.out.cuft.toFixed(1) + " cu ft, you have " + Math.max(0, plan.roomLeft).toFixed(1) };
    // reserve the food and supplies now
    src.qty -= lbs; src.vol = (src.vol || 0) * (src.qty / (src.qty + lbs)); if (src.qty <= 1e-6) st.pantry = st.pantry.filter(function (p) { return p !== src; });
    Object.keys(plan.supplies).forEach(function (k) { if (!D.supplies[k].reuse) st.supplies[k] = Math.max(0, (st.supplies[k] || 0) - plan.supplies[k]); });
    var h = S.house(st);
    var t = addTask(st, "preserve", h, plan.activeMin, { plan: { crop: src.item, price: src.price, bucket: src.bucket, lbs: lbs, out: plan.out, waitHrs: plan.waitHrs, power: plan.power, label: plan.out.label, method: method }, unique: true });
    if (t && mem) L.queueTask(st, mem, t);
    return { ok: true, task: t, plan: plan };
  };
  function finishPreserve(st, t, m, evs) {
    var p = t.plan, o = p.out, c = D.crops[p.crop];
    st.money -= p.power || 0;
    var res = { item: o.item || p.crop, label: o.label, name: o.label, bucket: p.bucket, qty: o.qty, price: o.price || (o.form === "dried" ? p.price / (D.dryYield[c.cat] || 0.12) : p.price * (o.priceMult || 1)), keep: o.keep, quality: o.quality + (m ? ({ beginner: -6, novice: -2, competent: 2, expert: 5 })[levelOf(m.xp.preserving || 0)] : 0),
      home: true, loc: o.loc, form: o.form, cuft: o.cuft, cont: o.cont, contN: o.contN, crop: p.crop, safety: o.safety, worry: o.worry, can: o.form === "canned" ? (o.lowAcid ? "pc" : "wb") : (p.method || null) };
    if (o.jars) { // some jars don't seal: those go in the fridge to eat soon
      var bad = 0; for (var j = 0; j < o.jars; j++) if (rng(st) < (o.sealFail || 0)) bad++;
      if (bad) {
        var fq = res.qty * bad / o.jars; res.qty -= fq; res.contN -= bad; res.cuft = (res.cuft || 0) * (o.jars - bad) / o.jars;
        var unsealed = Object.assign({}, res, { qty: fq, contN: bad, loc: "fridge", keep: 7, label: "Unsealed " + o.label.toLowerCase().replace(/^⚠ \w+ /, ""), name: "Unsealed jars", cuft: fq * D.vol.fresh, form: "fresh-jar", safety: o.safety });
        unsealed.name = unsealed.label;
        if (p.waitHrs > 0) { st.processing = st.processing || []; st.processing.push({ at: L.abs(st) + Math.round(p.waitHrs * 60), res: unsealed, label: unsealed.label }); }
        ev(evs, { t: "log", msg: bad + " jar" + (bad > 1 ? "s" : "") + " of " + o.label.toLowerCase() + " won't seal. They'll go in the fridge to eat this week." });
      }
    }
    if (o.safety === "unsafe") ev(evs, { t: "toast", type: "bad", msg: "⚠ These jars are not safe to eat (" + (o.worry || []).join(", ") + "). They're marked in the Pantry and meals will skip them.", key: "unsafe" });
    else if (o.safety === "questionable") ev(evs, { t: "toast", type: "warn", msg: "⚠ These jars are questionable (" + (o.worry || []).join(", ") + "). Meals will skip them; you decide.", key: "quest" });
    if (p.waitHrs > 0) { st.processing = st.processing || []; st.processing.push({ at: L.abs(st) + Math.round(p.waitHrs * 60), res: res, label: o.label }); ev(evs, { t: "toast", type: "info", msg: (m ? m.name : "Someone") + " set up the " + o.label.toLowerCase() + ". Ready in about " + Math.round(p.waitHrs) + " hours.", key: "batch" }); }
    else { addPantry(st, res, evs); ev(evs, { t: "toast", type: "good", msg: (m ? m.name : "Someone") + " put up " + o.label.toLowerCase() + " (" + (Math.round(o.qty * 10) / 10) + " lb)", key: "batch" }); }
    if (m) { m.xp.preserving = (m.xp.preserving || 0) + t.total; mood(st, m, "putFoodBy"); }
  }
  L.outsource = function (st, pantryId, lbs, method, opts, kind) {
    var src = st.pantry.find(function (p) { return p.id === pantryId; }); if (!src) return { ok: false, reason: "That food is gone" };
    lbs = Math.min(lbs, src.qty); var O = D.outsource[kind]; if (!O) return { ok: false, reason: "Unknown option" };
    if (O.minLb && lbs < O.minLb) return { ok: false, reason: O.name + " needs at least " + O.minLb + " lb" };
    var plan = S.planBatch(st, src.item, lbs, method, Object.assign({ skill: "competent" }, opts || {}));
    if (kind !== "copacker" && kind !== "neighbor" && !plan.ok) return { ok: false, reason: "Missing: " + plan.missing.join(", ") };
    var keepShare = kind === "neighbor" ? 1 - O.share : 1;
    var outQty = plan.out.qty * keepShare, cuft = plan.out.cuft * keepShare;
    var cost = kind === "helper" ? plan.activeMin / 60 * O.rate : kind === "community" ? (plan.activeMin * O.speed / 60 + O.travelHrs) * O.rate : kind === "copacker" ? lbs * O.perLb : 0;
    var days = kind === "copacker" ? O.days : kind === "neighbor" ? ((6 - L.weekday(st) + 7) % 7 || 7) : 0;
    src.qty -= lbs; if (src.qty <= 1e-6) st.pantry = st.pantry.filter(function (p) { return p !== src; });
    st.money -= cost; addStat(st, "fees", cost);
    var res = { item: src.item, label: plan.out.label, name: plan.out.label, bucket: src.bucket, qty: outQty, price: src.price, keep: plan.out.keep, quality: O.quality, home: true, loc: plan.out.loc, form: plan.out.form, cuft: cuft, crop: src.item };
    if (kind === "community") { // you still do it, faster, plus the drive
      var me = st.household.members.find(function (m) { return m.id === st.controlled; }), h = S.house(st);
      var t = addTask(st, "preserve", h, plan.activeMin * O.speed + O.travelHrs * 60, { plan: { crop: src.item, price: src.price, bucket: src.bucket, lbs: lbs, out: Object.assign({}, plan.out, { quality: O.quality }), waitHrs: plan.waitHrs, power: 0, label: plan.out.label, method: method }, unique: true });
      if (t && me) L.queueTask(st, me, t);
      return { ok: true, cost: cost, msg: "Booked the community kitchen. It's on your chore list." };
    }
    st.outsourced = st.outsourced || [];
    st.outsourced.push({ day: st.time.day + days, res: res, kind: kind, label: plan.out.label });
    if (kind === "neighbor") { st.neighbor = st.neighbor || { goodwill: 50 }; st.neighbor.goodwill = Math.min(100, st.neighbor.goodwill + 5); }
    return { ok: true, cost: cost, days: days, msg: kind === "helper" ? "Your helper is on it today." : kind === "neighbor" ? "Your neighbor will do it " + (days === 0 ? "today" : "in " + days + " day" + (days > 1 ? "s" : "")) + " and keep a third." : "Shipped to the co-packer. Back in about " + days + " days." };
  };
  function addMeat(st, lb, animal) {
    var frozen = hasFreezer(st);
    addPantry(st, { item: "meat_" + animal, name: D.animals[animal].name + " meat" + (frozen ? " (frozen)" : ""), bucket: "meat", qty: lb, price: D.products.meatLb.price, keep: frozen ? D.keepProducts.meatFrozen : D.keepProducts.meat, home: true, loc: frozen ? "freezer" : "fridge", form: frozen ? "frozen" : "fresh", cuft: lb * D.vol.meat });
  }

  // ---------- people ----------
  function sleepWindow(m) { return m.age === "child" ? [1230, 420] : m.age === "teen" ? [1350, 390] : m.age === "elder" ? [1290, 360] : [1320, 360]; }
  function inWindow(min, w) { return w[0] > w[1] ? (min >= w[0] || min < w[1]) : (min >= w[0] && min < w[1]); }
  function jobDays(m) { return m.job && m.job.hours ? Math.min(6, Math.max(1, Math.ceil(m.job.hours / 9))) : 0; }
  L.jobWindow = function (st, m) { return jobWindow(st, m); };
  function jobWindow(st, m) {
    var days = jobDays(m); if (!days) return null; var wd = L.weekday(st); if (wd === 0 || wd > days) return null;
    if (L.offDay && L.offDay(st, m, "job")) return null; // holiday or a day off
    var hrs = m.job.hours / days, c = m.job.commuteMin || 0;
    return [540 - c, Math.min(1430, Math.round(540 + hrs * 60 + c))];
  }
  function schoolWindow(st, m) {
    if (m.age !== "child" && m.age !== "teen") return null;
    var wd = L.weekday(st), mo = L.date(st).getMonth(); if (wd === 0 || wd === 6) return null;
    if (L.offDay ? L.offDay(st, m, "school") : (mo >= 5 && mo <= 7)) return null; // breaks and holidays
    return [465, 915];
  }
  function mealNow(min) { return (min >= 420 && min < 440) || (min >= 720 && min < 745) || (min >= 1080 && min < 1120); }
  L.farmBudget = function (m) { if (!m.farms) return 0; return ((m.farmHours || 0) + (m.traits.indexOf("earlyriser") >= 0 ? 2 : 0)) * 60 / 7; };
  function desiredMode(st, m) {
    var min = st.time.min;
    if (m.sickUntil && L.abs(st) < m.sickUntil) return "sleep"; // sick in bed
    var hm = hook("mode", st, m, min); if (hm) return hm; // hired help and days off
    if (st.controlled === m.id && (L.driving === m.id || !m.autopilot)) {
      if (m.mode === "sleep") return "sleep";
      // you're in control: you still have to go to work, unless you chose to stay home today
      var jw0 = jobWindow(st, m); if (jw0 && min >= jw0[0] + 30 && min < jw0[1] && m.stayHome !== st.time.day) return "job";
      return "manual";
    }
    if (inWindow(min, sleepWindow(m))) return "sleep";
    var jw = jobWindow(st, m); if (jw && min >= jw[0] && min < jw[1]) return "job";
    var sw = schoolWindow(st, m); if (sw && min >= sw[0] && min < sw[1]) return "school";
    if (mealNow(min)) return "meal";
    if (m.queue.length) return "farm";
    if (m.farmUsed < L.farmBudget(m) && st.time.min >= 360 && st.time.min < 1260) return "farm";
    return "free";
  }
  var curSt = null; // the farm being simulated right now (for walking paths)
  function moveToward(m, p, ft) {
    if (L.route && curSt) return L.route(curSt, m, p, ft);
    var dx = p.x - m.pos.x, dz = p.z - m.pos.z, d = Math.hypot(dx, dz);
    if (d <= ft) { m.pos.x = p.x; m.pos.z = p.z; return true; }
    m.pos.x += dx / d * ft; m.pos.z += dz / d * ft; m.facing = Math.atan2(dx, dz); return false;
  }
  function personMinute(st, m, evs) {
    curSt = st;
    var mode = desiredMode(st, m), n = m.needs;
    var wasMode = m.mode; m.mode = mode;
    if (mode !== "farm" && m.task) { var ot = st.tasks.find(function (t) { return t.id === m.task; }); if (ot && !ot.done) ot.by = null; m.task = null; }
    // needs
    var napping = m.napUntil && L.abs(st) < m.napUntil, relaxing = m.relaxUntil && L.abs(st) < m.relaxUntil;
    var asleep = (mode === "sleep" && m.where === "in") || napping;
    n.fed = Math.max(0, n.fed - (asleep ? 0.03 : 0.09));
    n.rested = Math.max(0, Math.min(100, n.rested + (asleep ? 0.22 : -(0.085 + (m.doing ? 0.05 : 0)))));
    var comfortT = (st._home != null ? st._home : L.homeScore(st)) + (n.rested > 60 ? 5 : -5);
    n.comfort += (comfortT - n.comfort) * 0.004;
    var moraleT = Math.max(0, Math.min(100, 0.3 * n.fed + 0.3 * n.rested + 0.25 * n.comfort + 12 + L.moodSum(st, m)));
    n.morale += (moraleT - n.morale) * 0.004;
    if (relaxing) { n.morale = Math.min(100, n.morale + 0.06); n.rested = Math.min(100, n.rested + 0.03); }
    m.doing = napping ? "napping" : relaxing ? "relaxing" : null;
    if (mode === "manual") {
      // reminders while you're in control: meals, work, and grabbing a bite if you're running on empty
      if (mealNow(min0(st)) && !mealNow(st.time.min - 1) && n.fed < 75) ev(evs, { t: "toast", type: "info", msg: m.name + ": time to eat", key: "eat" + m.id, action: "eatNow" });
      var jwm = jobWindow(st, m); if (jwm && st.time.min === jwm[0] && m.stayHome !== st.time.day) ev(evs, { t: "toast", type: "warn", msg: m.name + " leaves for work in 30 minutes. Tap to stay home today (no pay).", key: "work" + m.id, action: "stayHome" });
      if (n.fed < 15 && !m.snackDay) { m.snackDay = 1; eatSnack(st, m, evs); } else if (n.fed > 40) m.snackDay = 0;
      if (m.manualTask) { var mt = st.tasks.find(function (t) { return t.id === m.manualTask; }), mo = mt && S.getObj(st, mt.objId); if (!mt || mt.done || !mo) m.manualTask = null; else { var tp = L.taskPoint(st, mo); if (Math.hypot(tp.x - m.pos.x, tp.z - m.pos.z) < 12) { workOn(st, m, mt, evs); } else m.manualTask = null; } }
      m.where = "out"; return;
    }
    var door = L.doorPoint(st);
    if (mode === "sleep" || mode === "meal" || (mode === "free" && (st.time.min < 420 || st.time.min >= 1200 || (st.weather && st.weather.rain)))) {
      if (m.where === "away") { m.pos = Object.assign({}, L.streetPoint(st)); m.where = "out"; }
      if (m.where !== "in") { if (moveToward(m, door, 180)) m.where = "in"; }
      if (mode === "meal" && m.where === "in" && wasMode !== "meal") eat(st, m, evs);
      if (mode === "meal" && wasMode !== "meal" && m.where !== "in") m.ateLate = true;
      if (m.ateLate && m.where === "in") { m.ateLate = false; eat(st, m, evs); }
      if (mode === "free") m.freeMin++;
      return;
    }
    if (mode === "job" || mode === "school" || mode === "offsite") {
      if (m.where === "in") { m.pos = Object.assign({}, door); m.where = "out"; }
      if (m.where !== "away" && moveToward(m, L.streetPoint(st), 180)) {
        m.where = "away";
        if (mode === "job" && !m.hired) { var th = S.takeHome(st, m); m.payToday = th.yr / (52 * Math.max(1, jobDays(m))); }
      }
      if (st.time.min === 720 && mode !== "offsite") eat(st, m, evs); // packed lunch at work or school
      return;
    }
    if (m.where === "away") { m.pos = Object.assign({}, L.streetPoint(st)); m.where = "out"; if (m.payToday) { st.money += m.payToday; addStat(st, "income", m.payToday); m.payToday = 0; } }
    if (m.where === "in") { m.pos = Object.assign({}, door); m.where = "out"; }
    if (mode === "farm") {
      var t = null;
      while (m.queue.length && !t) { var q = st.tasks.find(function (x) { return x.id === m.queue[0]; }); if (!q || q.done) m.queue.shift(); else { t = q; t.by = m.id; } }
      if (!t) t = m.task ? st.tasks.find(function (x) { return x.id === m.task && !x.done; }) : null;
      if (!t) t = claimTask(st, m);
      if (!t) { m.mode = "free"; wander(st, m); m.freeMin++; return; }
      m.task = t.id;
      var o = S.getObj(st, t.objId); if (!o) { t.done = true; m.task = null; return; }
      var indoors = t.type === "preserve" || t.type === "startseeds", tp = indoors ? L.doorPoint(st) : L.taskPoint(st, o);
      if (moveToward(m, tp, 180)) { if (indoors) m.where = "in"; workOn(st, m, t, evs); }
      return;
    }
    wander(st, m); m.freeMin++;
  }
  function wander(st, m) {
    if (!m.wanderTo || Math.hypot(m.wanderTo.x - m.pos.x, m.wanderTo.z - m.pos.z) < 1) {
      if (rng(st) < 0.04) { var d = L.doorPoint(st), x = d.x + (rng(st) - 0.5) * 40, z = d.z + (rng(st) - 0.5) * 30; if (S.pointInPoly(x, z, st.lot.pts)) m.wanderTo = { x: x, z: z }; }
      return;
    }
    moveToward(m, m.wanderTo, 120);
  }
  function workOn(st, m, t, evs) {
    var eff = (0.6 + 0.4 * m.needs.rested / 100) * (m.traits.indexOf("badback") >= 0 && (t.type === "weed" || t.type === "plant") ? 0.8 : 1);
    var ge = L.hooks.eff ? L.hooks.eff(st, m, t) : 0; if (ge) eff *= ge; (L.hookList.eff || []).forEach(function (g) { var x = g(st, m, t); if (x) eff *= x; }); // tools, gear and sharp tools all stack
    t.left -= eff; m.doing = t.type; m.farmUsed++;
    if (m.farmUsed === Math.round(L.farmBudget(m)) + 60) mood(st, m, "overworked");
    var sk = D.taskSkill[t.type] || "gardening", mult = 1;
    if (t.type === "preserve" && m.traits.indexOf("patient") >= 0) mult = 1.5;
    if (sk === "gardening" && m.traits.indexOf("greenthumb") >= 0) mult = 1.5;
    if (sk === "animalcare" && m.traits.indexOf("animalwhisperer") >= 0) mult = 1.5;
    var before = levelOf(m.xp[sk] || 0);
    m.xp[sk] = (m.xp[sk] || 0) + mult * (0.6 + 0.4 * m.needs.morale / 100);
    var after = levelOf(m.xp[sk]);
    if (after !== before) { mood(st, m, "newSkill"); ev(evs, { t: "toast", type: "good", msg: m.name + " is now " + after + " at " + skillName(sk).toLowerCase(), key: "lv" + m.id }); ev(evs, { t: "log", msg: m.name + " reached " + after + " in " + skillName(sk) }); }
    var lv = D.skillLevels, best = 0; ["gardening", "animalcare"].forEach(function (k) { best = Math.max(best, lv.indexOf(levelOf(m.xp[k] || 0))); }); m.skill = lv[Math.max(best, lv.indexOf(m.skill))];
    if (t.left <= 0) { completeTask(st, t, m, evs); m.task = null; if (m.manualTask === t.id) m.manualTask = null; if (m.queue[0] === t.id) m.queue.shift(); }
  }
  function skillName(id) { var s = D.skills.find(function (x) { return x.id === id; }); return s ? s.name : id; }

  // home quality: room per person, a bed for everyone, a place to sit and eat, a few nice things
  L.homeScore = function (st) {
    var h = houseObj(st), ppl = Math.max(1, st.household.members.length), sqft = h ? S.dims(h).w * S.dims(h).d : 800;
    var sleeps = 0, seats = 0, table = false, decor = 0, fun = false, comfort = 0;
    st.objects.forEach(function (o) { if (!o.in) return; var it = D.items[o.type]; sleeps += it.sleeps || 0; seats += it.seats || 0; if (it.table) table = true; decor += it.decor || 0; if (it.fun) fun = true; comfort += it.comfort || 0; });
    var score = Math.min(40, 40 * sqft / ppl / D.homeQuality.sqftPerPersonGood);
    score += sleeps >= ppl ? 20 : 20 * sleeps / ppl - 10;
    score += Math.min(10, seats / ppl * 8) + (table ? 8 : 0) + Math.min(D.homeQuality.decorCap, decor * 2) + (fun ? 5 : 0);
    st._home = Math.max(10, Math.min(98, score));
    return st._home;
  };
  L.homeBreakdown = function (st) {
    var h = houseObj(st), ppl = Math.max(1, st.household.members.length), sqft = h ? S.dims(h).w * S.dims(h).d : 800, sleeps = 0, seats = 0, table = false, decor = 0;
    st.objects.forEach(function (o) { if (!o.in) return; var it = D.items[o.type]; sleeps += it.sleeps || 0; seats += it.seats || 0; if (it.table) table = true; decor += it.decor || 0; });
    return { score: Math.round(L.homeScore(st)), sqftPer: Math.round(sqft / ppl), beds: sleeps, people: ppl, seats: seats, table: table, decor: decor };
  };

  // ---------- daily ----------
  function daily(st, evs) {
    var cl = S.climate(st), doy = L.doy(st), lf = cl.lastFrost, ff = cl.firstFrost;
    // close out yesterday
    st.stats.yesterday = st.stats.today; st.stats.today = blankStats();
    if (doy === 1) { st.stats.lastYear = st.stats.year; st.stats.year = blankStats(); }
    var missed = { water: 0, feed: 0, eggs: 0 };
    st.tasks.forEach(function (t) {
      if (t.done || t.day >= st.time.day) return;
      if (t.type === "water" || t.type === "feed" || t.type === "eggs") {
        missed[t.type]++; t.done = true; t.missed = true;
        var o = S.getObj(st, t.objId);
        if (o && t.type === "water" && o.g) { o.g.dry = (o.g.dry || 0) + 1; o.g.dryTotal = (o.g.dryTotal || 0) + 1; }
      }
    });
    if (missed.water) ev(evs, { t: "log", type: "warn", msg: missed.water + " bed" + (missed.water > 1 ? "s" : "") + " went unwatered yesterday" });
    if (missed.feed) ev(evs, { t: "toast", type: "bad", msg: "Some animals weren't fed yesterday. They made nothing.", key: "unfed" });
    st.tasks = st.tasks.filter(function (t) { return !t.done; });
    rollWeather(st, evs);
    if (st.weather.rain) st.household.members.forEach(function (m) { if (m.farms) mood(st, m, "rainDay"); });
    // spoilage
    var spoiled = 0, names = {};
    st.pantry = st.pantry.filter(function (p) { if (p.spoil < st.time.day) { spoiled += p.bucket === "eggs" ? p.qty / 8 : p.qty; names[p.name] = 1; return false; } return true; });
    if (spoiled > 0.05) { addStat(st, "spoiledLb", spoiled); ev(evs, { t: "toast", type: "warn", msg: Object.keys(names).slice(0, 2).join(" and ") + " went bad. Into the compost.", key: "spoil" }); st.household.members.forEach(function (m) { mood(st, m, "spoiled"); }); }
    // crops
    var frostHit = false, frostNip = false;
    st.objects.forEach(function (o) {
      var c = o.crop && D.crops[o.crop]; if (!c) return; initObj(st, o); var g = o.g, before = g.st + Math.floor((g.stage || 0) * 4);
      if (isPerennial(c)) {
        var yearIdx = Math.floor((st.time.day - g.planted) / 365) + 1, w = c.win || [60, 120], w0 = lf + w[0], w1 = lf + w[1];
        if (doy >= w0 && doy <= w1) {
          var yr = L.date(st).getFullYear();
          if (g.year !== yr) { g.year = yr; var cl1 = S.cropLine(st, o, yearIdx), v = rng(st); g.yearTarget = cl1.lo + (cl1.hi - cl1.lo) * v; }
          if (g.yearTarget > 0) { g.accum += g.yearTarget / (w1 - w0 + 1); g.st = "ready"; } else g.st = "establishing";
        } else g.st = (yearIdx < (c.yearsToBear || 0)) ? "establishing" : "resting";
        g.weeds = (g.weeds || 0) + (c.kind === "tree" ? 0 : 1);
      } else {
        if (g.st === "growing" || g.st === "ready") {
          var prot = protectedBed(o), hi = st.weather.high, inSea = doy >= lf - 7 && doy <= ff;
          var lightFrost = st.weather.frost && st.weather.low > 29; // a light frost (30–32°F) nips tender plants; a hard freeze kills them
          if (c.tender && lightFrost && !prot) { g.target *= 0.85; frostNip = true; }
          if (c.tender && st.weather.frost && !lightFrost && !(prot && st.weather.low > 20)) { g.st = "dead"; g.deadDay = st.time.day; g.accum = 0; frostHit = true; }
          else {
            // out of season, hardy crops only grow on mild days (cold frames and greenhouses keep them going)
            var grows = c.tender ? (inSea || (prot && hi > 45)) : (inSea || hi > (prot ? 25 : 45)), rate = inSea ? 1 : 0.5;
            if (g.st === "growing" && grows) {
              if ((g.dry || 0) > 0) g.target *= 0.97; else g.stage += rate / Math.max(20, c.dtm || 60);
              if (g.weeds > 14) g.target *= 0.99;
              if (g.stage >= 1) {
                g.stage = 1; g.st = "ready";
                if (c.pick === "multi") { g.harvestDays = Math.max(14, Math.min(60, (c.tender ? ff : ff + 28) - doy)); g.pickedDays = 0; }
                else g.accum = g.target;
              }
            }
            if (g.st === "ready" && c.pick === "multi") {
              g.accum += g.target / g.harvestDays; g.pickedDays++;
              if (g.pickedDays >= g.harvestDays) { g.st = "resting"; g.stage = 0; }
            }
            if (g.st === "ready" && c.pick !== "multi" && !c.tender && doy > ff + 35 && !prot) { g.st = "dead"; g.deadDay = st.time.day; }
            g.weeds = (g.weeds || 0) + 1; g.dry = 0;
          }
        }
        if (g.st === "dead" && st.time.day - g.deadDay > 5) { g.st = "resting"; g.stage = 0; }
        if (g.st === "resting" && ((doy >= Math.max(1, lf - 60) && doy <= ff - 30) || (protectedBed(o) && c.coldHardy)) && st.time.day - (g.restDay || -999) > 20) g.st = "planned";
        if (g.st === "resting" && g.restDay == null) g.restDay = st.time.day;
        if (g.st !== "resting") g.restDay = null;
        if (g.st === "resting" && g.replant) { g.st = "planned"; g.replant = false; }
      }
      if (g.st + Math.floor((g.stage || 0) * 4) !== before) ev(evs, { t: "obj", id: o.id });
    });
    if (frostNip && !frostHit) ev(evs, { t: "toast", type: "warn", msg: "A light frost nipped the tender plants. They'll pull through, a bit set back.", key: "frostnip" });
    if (frostHit) { ev(evs, { t: "toast", type: "bad", msg: "Frost killed the tender crops.", key: "frostkill" }); st.household.members.forEach(function (m) { mood(st, m, "frost"); }); }
    // animals
    var dl = L.dayLength(doy), lay = Math.max(0.2, Math.min(1.2, (dl - 10) / 4));
    // yesterday's frozen water that nobody broke
    st.objects.forEach(function (o) { if (o.a) { o.a.thirsty = !!(o.a.iceDay === st.time.day - 1 && o.a.iced !== st.time.day - 1); o.a.iceDay = st.weather && st.weather.low <= 32 ? st.time.day : o.a.iceDay; } });
    if (st.objects.some(function (o) { return o.a && o.a.thirsty; })) ev(evs, { t: "toast", type: "warn", msg: "The animals' water stayed frozen yesterday. They're laying less.", key: "thirsty" });
    woodStove(st, evs);
    st.objects.forEach(function (o) {
      if (!o.animals) return; initObj(st, o); var A = o.a;
      Object.keys(o.animals).forEach(function (k) {
        var a = D.animals[k], n = o.animals[k]; if (!n) return;
        if (A.fed) Object.keys(a.products).forEach(function (p) {
          var pr = D.products[p]; if (!pr || pr.bucket !== "eggs") return;
          var r = a.products[p], mid = (r[0] + r[1]) / 2, f = ((p === "gooseEggs" || p === "emuEggs") ? (doy > lf - 60 && doy < lf + 60 ? 3 : 0) : lay) * (A.thirsty ? 0.6 : 1);
          var nl = L.hooks.layers ? L.hooks.layers(st, o, k, n) : n;
          A.eggs[p] = (A.eggs[p] || 0) + mid / 365 * nl * f;
          if (A.eggs[p] > n * 4) A.eggs[p] = n * 4; // eggs left too long get broken or go bad
        });
        if (a.batchWeeks) {
          var b = A.batch[k] || (A.batch[k] = { start: st.time.day, done: 0, asked: false });
          if (!b.asked && st.time.day - b.start >= a.batchWeeks * 7) { b.asked = true; askProcess(st, o, k, n, evs); }
        }
      });
      if (!A.fed) { /* production already skipped */ }
      A.wasFed = A.fed; A.fed = false;
      // yearly events
      Object.keys(o.animals).forEach(function (k) {
        var a = D.animals[k], n = o.animals[k]; if (!n) return;
        if (a.products.honeyLb && doy === ff - 45 && st.time.day - (A.born || 0) > 300) { var hr = a.products.honeyLb; addTask(st, "honey", o, 120 * n, { qty: (hr[0] + hr[1]) / 2 * n }); }
        ["woolLb", "fiberLb"].forEach(function (p) { if (a.products[p] && doy === lf + 14) { var r = a.products[p]; addTask(st, "shear", o, 30 * n, { product: p, qty: (r[0] + r[1]) / 2 * n }); } });
        if (!a.batchWeeks && a.process && doy === ff - 20) askProcess(st, o, k, n, evs);
        if (k === "catfish" && doy === ff - 30) { var fr = a.products.fishLb; addTask(st, "process", o, 4 * 60, { meatLb: (fr[0] + fr[1]) / 2 * n, animal: k }); }
      });
    });
    hook("daily", st, evs);
    // power for everything you added (the starter kitchen is in the base utility bill)
    var kwh = 0; st.objects.forEach(function (o) { var it = D.items[o.type]; if (it.kwhYr && !o.starter && !o.broken) kwh += it.kwhYr; });
    if (kwh) { var pw = kwh / 365 * cl.elec; st.money -= pw; addStat(st, "living", pw); }
    // freezers with no roof wear out, and sometimes quit
    st.objects.forEach(function (o) {
      if (!S.freezerExposed(st, o) || o.broken) return;
      o.wear = (o.wear || 0) + (st.weather.rain ? 2 : 1);
      if (o.wear > 60 && rng(st) < 0.03) {
        o.broken = true; var cap = S.storage(st).freezer, over = cap.used - cap.cap;
        ev(evs, { t: "toast", type: "bad", msg: "The " + D.items[o.type].name.toLowerCase() + " out in the weather quit. Fix it or the overflow thaws.", key: "freezerdead" });
        if (over > 0) st.pantry.forEach(function (p) { if (p.loc === "freezer" && over > 0) { p.loc = "counter"; p.spoil = Math.min(p.spoil, st.time.day + 2); over -= p.vol || 0; } });
        ev(evs, { t: "obj", id: o.id });
      }
    });
    L.homeScore(st);
    // batches that finish while you sleep, and outsourced jobs that come back
    (st.outsourced || []).forEach(function (j) { if (j.day <= st.time.day && !j.done) { j.done = true; addPantry(st, j.res, evs); ev(evs, { t: "toast", type: "good", msg: (j.kind === "neighbor" ? "Your neighbor dropped off " : j.kind === "copacker" ? "The co-packer sent back " : "Your helper finished ") + j.label.toLowerCase(), key: "outs" }); } });
    if (st.outsourced) st.outsourced = st.outsourced.filter(function (j) { return !j.done; });
    // money: living costs (groceries are counted at meals)
    var B = S.budget(st), living = 0; Object.keys(B.lines).forEach(function (k) { if (k !== "groceriesFood") living += B.lines[k].value; });
    st.money -= living / 365; addStat(st, "living", living / 365);
    // people: reset daily counters, free-time mood
    st.household.members.forEach(function (m) { if (m.freeMin > 120) mood(st, m, "freeTime"); m.freeMin = 0; m.farmUsed = 0; });
    if (st.money < 0 && !st.inRed) { st.inRed = true; ev(evs, { t: "toast", type: "bad", msg: "Your household is in the red. Cut costs or earn more.", key: "red" }); } else if (st.money >= 0) st.inRed = false;
  }
  function askProcess(st, o, k, n, evs) {
    var a = D.animals[k], r = a.products.meatLb, perHead = (r[0] + r[1]) / 2;
    var heads = a.batchWeeks ? n : perHead * n / ({ rabbit: 2.5, heritagepig: 120, heritageturkey: 12 }[k] || 35);
    var meat = a.batchWeeks ? perHead * n : perHead * n;
    var item = { id: "i" + (st.nextId++), kind: "process", objId: o.id, animal: k, head: Math.round(heads), meatLb: meat, fee: (a.processFee || 0) * Math.round(heads), hrs: (a.processHrs || 0.5) * Math.round(heads), day: st.time.day };
    st.inbox.push(item);
    ev(evs, { t: "inbox", item: item, msg: a.name + (a.batchWeeks ? " are ready to process" : " are ready for this year's processing") });
  }
  function afterProcess(st, o, k) {
    var a = D.animals[k]; if (!o || !o.a) return;
    if (a.batchWeeks) {
      var b = o.a.batch[k]; b.done = (b.done || 0) + 1;
      var want = (o.batches && o.batches[k]) || (k === "broiler" ? 2 : 1);
      if (b.done < want) o.a.batch[k] = { start: st.time.day, done: b.done, asked: false };
      else { delete o.animals[k]; delete o.a.batch[k]; }
    }
  }
  L.resolveInbox = function (st, id, choice) {
    var it = st.inbox.find(function (x) { return x.id === id; }); if (!it) return null;
    var o = S.getObj(st, it.objId), evs = [];
    if (choice === "pay") {
      st.money -= it.fee; addStat(st, "fees", it.fee); addMeat(st, it.meatLb, it.animal); afterProcess(st, o, it.animal);
      ev(evs, { t: "toast", type: "good", msg: "The processor's van came and went. " + Math.round(it.meatLb) + " lb of meat is in storage.", key: "van" });
    } else if (choice === "diy") {
      if (o) addTask(st, "process", o, it.hrs * 60 * D.meta.skillLaborFactor[S.farmSkill(st)], { meatLb: it.meatLb, animal: it.animal });
      ev(evs, { t: "toast", type: "info", msg: "Processing added to the chore list (" + Math.round(it.hrs * 10) / 10 + " hours).", key: "procdiy" });
    } else if (choice === "wait") { it.snooze = st.time.day + 7; return { evs: evs, keep: true }; }
    st.inbox = st.inbox.filter(function (x) { return x.id !== id; });
    return { evs: evs };
  };

  // ---------- almanac & attention ----------
  L.attention = function (st) {
    var out = [], open = {}, cl = S.climate(st);
    st.tasks.forEach(function (t) { if (!t.done && !t.by && t.day < st.time.day) open[t.type] = (open[t.type] || 0) + 1; });
    Object.keys(open).forEach(function (k) { out.push({ kind: "task", type: k, msg: open[k] + " " + D.taskNames[k].toLowerCase() + " job" + (open[k] > 1 ? "s" : "") + " overdue from earlier days" }); });
    st.inbox.filter(function (i) { return !i.snooze || i.snooze <= st.time.day; }).forEach(function (i) { out.push({ kind: "inbox", id: i.id, msg: i.kind === "sick" || !D.animals[i.animal] ? i.msg : D.animals[i.animal].name + ": decide how to process" }); });
    st.household.members.forEach(function (m) { ["fed", "rested", "morale"].forEach(function (k) { if (m.needs && m.needs[k] < 25) out.push({ kind: "person", id: m.id, msg: m.name + " is low on " + (k === "fed" ? "food" : k === "rested" ? "rest" : "morale") }); }); });
    var soon = st.pantry.filter(function (p) { return p.home && p.spoil - st.time.day <= 1; });
    if (soon.length) out.push({ kind: "pantry", msg: soon.length + " food item" + (soon.length > 1 ? "s" : "") + " will spoil by tomorrow" });
    if (st.money < 0) out.push({ kind: "money", msg: "Money is below zero" });
    var budget = st.household.members.reduce(function (s, m) { return s + L.farmBudget(m); }, 0), need = st.tasks.filter(function (t) { return !t.done; }).reduce(function (s, t) { return s + t.left; }, 0);
    if (need > budget * 1.5 && need > 60) out.push({ kind: "hours", msg: "More chores than farm hours today" });
    return out;
  };
  L.tip = function (st) {
    var cl = S.climate(st), doy = L.doy(st), lf = cl.lastFrost, ff = cl.firstFrost, i;
    if (doy >= ff - 30) { var a = doy - ff; for (i = 0; i < D.fallTips.length; i++) if (a >= D.fallTips[i][0] && a < D.fallTips[i][1]) return D.fallTips[i][2]; }
    if (doy < lf - 150) return D.fallTips[2][2];
    var r = doy - lf; for (i = 0; i < D.seasonTips.length; i++) if (r >= D.seasonTips[i][0] && r < D.seasonTips[i][1]) return D.seasonTips[i][2];
    return "";
  };
  function makeAlmanac(st) {
    var y = st.stats.yesterday || blankStats(), w = st.weather;
    var a = { day: st.time.day, date: L.dateLabel(st), weather: w, y: y, attention: L.attention(st), tip: L.tip(st), money: st.money };
    st.almanacs.push(a); if (st.almanacs.length > 30) st.almanacs.shift();
    return a;
  }

  // ---------- the minute ----------
  function minute(st, evs) {
    var tm = st.time;
    tm.min++;
    if (tm.min >= DAY) { tm.min = 0; tm.day++; daily(st, evs); }
    if (tm.min === 300) genTasks(st);
    if (tm.min % 60 === 0 && tm.min >= 360 && tm.min <= 1200) genTasks(st);
    if (st._pendingEvs) { st._pendingEvs.forEach(function (e) { evs.push(e); }); st._pendingEvs = null; }
    if (tm.min % 60 === 0 && st.fireToday && (tm.min >= 1020 || tm.min < 480)) st.household.members.forEach(function (m) { if (m.where === "in" && m.mode !== "sleep") mood(st, m, "cozyFire"); });
    if (tm.min % 60 === 0 && L.radioOn(st)) st.household.members.forEach(function (m) { if (m.where === "in" && m.mode !== "sleep") mood(st, m, "music"); }); // new harvests and eggs show up through the day
    if (tm.min === 360 && tm.day > 0) { var a = makeAlmanac(st); ev(evs, { t: "almanac", a: a }); }
    st.household.members.forEach(function (m) { L.ensurePerson(st, m); personMinute(st, m, evs); });
    (st.crew || []).forEach(function (m) { L.ensurePerson(st, m); personMinute(st, m, evs); }); // hired help
    if (st.processing && st.processing.length) { var now = L.abs(st); st.processing = st.processing.filter(function (b) { if (b.at <= now) { addPantry(st, b.res, evs); ev(evs, { t: "toast", type: "good", msg: b.label + " is done and put away", key: "batchdone" }); return false; } return true; }); }
    if (st.settings.hold4am && tm.min === 240) { var me = st.household.members.find(function (m) { return m.id === st.controlled; }); if (me && me.mode !== "sleep") { tm.held = true; ev(evs, { t: "held" }); } }
  }
  L.tick = function (st, minutes) {
    var evs = [];
    for (var i = 0; i < minutes; i++) { if (st.time.held) break; minute(st, evs); }
    return evs;
  };
  L.sleep = function (st) {
    var me = st.household.members.find(function (m) { return m.id === st.controlled; }), min = st.time.min;
    if (min >= 360 && min < 1200 && me && me.needs.rested > 30) return { ok: false, reason: "It's only " + L.clock(min) + ". Speed up time instead, or wait until 8 PM." };
    var evs = [], guard = 0;
    st.time.held = false;
    if (me) { me.mode = "sleep"; me.where = "in"; me.pos = Object.assign({}, L.doorPoint(st)); if (min >= 1200 || min < 240) { me.moods = me.moods.filter(function (x) { return x.id !== "lateNight"; }); } else mood(st, me, "lateNight"); }
    var wasAuto = me && me.autopilot, wasDrive = L.driving; if (me) me.autopilot = true; L.driving = null;
    do { minute(st, evs); guard++; } while (st.time.min !== 360 && guard < DAY + 2);
    if (me) me.autopilot = wasAuto; L.driving = wasDrive;
    return { ok: true, evs: evs };
  };
  // career: change what today's date is (the calendar moves, your days so far stay)
  L.setToday = function (st, iso) {
    var d = new Date(iso + "T12:00:00"); if (isNaN(d)) return false;
    d.setDate(d.getDate() - st.time.day); st.startDate = d.toISOString().slice(0, 10);
    st._wxAnom = 0; rollWeather(st, []);
    var doy = L.doy(st), cl = S.climate(st);
    st.objects.forEach(function (o) { var c = o.crop && D.crops[o.crop], g = o.g; if (!c || !g || isPerennial(c)) return; if (g.st === "resting" && doy >= cl.lastFrost - 60 && doy <= cl.firstFrost - 30) { g.st = "planned"; g.restDay = null; } });
    genTasks(st); return true;
  };
  // ---------- things to do around the house ----------
  var HOME_ACTS = { eat: ["fridge", "range", "table", "island"], sleep: ["bed2", "bed1", "bunk"], relax: ["sofa", "tv", "bookshelf", "woodstove"], radio: ["radio"], seeds: ["seedshelf"] };
  L.homeActs = HOME_ACTS;
  // the closest thing you can use inside the house, within reach
  L.homeActionNear = function (st, x, z, reach) {
    var best = null, bd = reach || 6;
    st.objects.forEach(function (o) {
      if (!o.in) return; var kind = null; Object.keys(HOME_ACTS).forEach(function (k) { if (HOME_ACTS[k].indexOf(o.type) >= 0) kind = k; }); if (!kind) return;
      var f = S.footprint(o), dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1), d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = { kind: kind, obj: o, dist: d }; }
    });
    return best;
  };
  L.actionLabel = function (st, kind) { if (kind === "sleep") { var mn = st.time.min; return mn >= 1200 || mn < 300 ? "Sleep" : "Nap"; } return { eat: "Eat", relax: "Relax", radio: "Radio", seeds: "Start seeds" }[kind] || "Do job"; };
  // do every waiting job of one indoor kind yourself (time passes while you work)
  L.doIndoor = function (st, m, type) {
    var list = st.tasks.filter(function (t) { return t.type === type && !t.done; }); if (!list.length) return { ok: false, reason: type === "startseeds" ? "Nothing to start yet. Seed starting begins 4 to 10 weeks before your last frost (" + L.frostLabel(st) + ")." : "Nothing to do here right now" };
    var mins = Math.round(list.reduce(function (a, t) { return a + t.left; }, 0)), evs = []; m.where = "in";
    list.forEach(function (t) { t.by = m.id; });
    for (var i = 0; i < mins; i++) minute(st, evs);
    list.forEach(function (t) { if (!t.done) completeTask(st, t, m, evs); });
    m.xp[D.taskSkill[type] || "gardening"] = (m.xp[D.taskSkill[type] || "gardening"] || 0) + mins * 0.6;
    return { ok: true, evs: evs, mins: mins, n: list.length };
  };
  // do one job yourself, start to finish (hands-on in first person): time passes while you work
  L.doTask = function (st, m, t, speed) {
    if (!t || t.done) return { ok: false, reason: "That job is already done" };
    var mins = Math.max(1, Math.round(t.left * (speed || 1))), evs = []; t.by = m.id; t.assignTo = t.assignTo || null;
    var was = m.manualTask; m.manualTask = null;
    for (var i = 0; i < mins && !t.done; i++) { t.by = m.id; minute(st, evs); }
    if (!t.done) completeTask(st, t, m, evs);
    m.manualTask = was && was !== t.id ? was : null; m.farmUsed = (m.farmUsed || 0) + mins;
    var sk = D.taskSkill[t.type] || "gardening"; m.xp[sk] = (m.xp[sk] || 0) + mins * 0.6;
    return { ok: true, evs: evs, mins: mins };
  };
  L.nap = function (st, m) {
    if (m.needs.rested > 85) return { ok: false, reason: m.name + " isn't tired" };
    var evs = []; m.where = "in"; m.napUntil = L.abs(st) + 45; mood(st, m, "nap");
    for (var i = 0; i < 45; i++) minute(st, evs);
    m.napUntil = 0; return { ok: true, evs: evs };
  };
  L.relax = function (st, m, what) {
    m.relaxUntil = L.abs(st) + 60; mood(st, m, "relaxed"); m.freeMin = (m.freeMin || 0) + 30;
    return { ok: true, msg: m.name + " is relaxing" + (what ? " " + what : "") + " for an hour. Morale goes up while you do." };
  };
  // radio: everyone at home enjoys the music
  L.radioOn = function (st) { return !!(st.radio && st.radio.on && st.objects.some(function (o) { return o.type === "radio"; })); };
  L.setRadio = function (st, station) { st.radio = { on: !!station, station: station || (st.radio && st.radio.station) || null }; };

  // food marked unsafe or questionable: toss it, or eat it anyway and live with the odds
  L.pantryGroup = function (st, name) { return st.pantry.filter(function (p) { return p.name === name; }); };
  L.toss = function (st, name) { var g = L.pantryGroup(st, name), q = g.reduce(function (a, p) { return a + p.qty; }, 0); st.pantry = st.pantry.filter(function (p) { return p.name !== name; }); addStat(st, "spoiledLb", q); return { ok: g.length > 0, qty: q }; };
  L.eatAnyway = function (st, m, name) {
    var g = L.pantryGroup(st, name); if (!g.length) return { ok: false, reason: "It's gone" };
    var worst = g.some(function (p) { return p.safety === "unsafe"; }) ? "unsafe" : g.some(function (p) { return p.safety === "questionable"; }) ? "questionable" : "safe", want = 1, evs = [];
    g.forEach(function (p) { var t = Math.min(p.qty, want); p.qty -= t; want -= t; if (p.contN) p.contN = Math.max(0, Math.round(p.contN * (p.qty / (p.qty + t)))); });
    st.pantry = st.pantry.filter(function (p) { return p.qty > 1e-6; });
    m.needs.fed = Math.min(100, m.needs.fed + 30);
    var sick = worst === "unsafe" ? true : worst === "questionable" ? rng(st) < 0.35 : false;
    if (sick && worst === "unsafe") { m.sickUntil = L.abs(st) + 2 * DAY; mood(st, m, "sick"); m.needs.fed = Math.max(0, m.needs.fed - 30); return { ok: true, sick: "bad", msg: m.name + " got very sick. In real life, botulism from improperly canned food is a medical emergency. In the game, " + m.name + " is laid up in bed for two days." }; }
    if (sick) { m.sickUntil = L.abs(st) + DAY; mood(st, m, "queasy"); return { ok: true, sick: "mild", msg: m.name + "'s stomach didn't agree with that. A day in bed." }; }
    return { ok: true, sick: null, msg: worst === "questionable" ? m.name + " ate it and seems fine. This time." : m.name + " ate it" };
  };

  L.skipDays = function (st, n) { var evs = [], was = st.time.held; st.time.held = false; for (var i = 0; i < n * DAY; i++) minute(st, evs); st.time.held = was && false; return evs; };
  L.queueTask = function (st, m, t) { if (!t) return; m.queue = m.queue.filter(function (x) { return x !== t.id; }); m.queue.unshift(t.id); if (t.by && t.by !== m.id) { var other = st.household.members.find(function (p) { return p.id === t.by; }); if (other) other.task = null; } t.by = m.id; };
  L.taskFor = function (st, o, type) {
    var t = st.tasks.find(function (x) { return x.objId === o.id && !x.done && (!type || x.type === type); });
    if (t || !type) return t;
    if (type === "water" && o.g) return addTask(st, "water", o, Math.max(3, cropMinutes(st, o) * 0.3 / 120));
    if (type === "harvest" && o.g && o.g.accum > 0.01) return addTask(st, "harvest", o, 3 + o.g.accum * 1.5);
    if (type === "feed" && o.a) { genTasks(st); return st.tasks.find(function (x) { return x.objId === o.id && x.type === "feed" && !x.done; }); }
    if (type === "plant" && o.g && o.g.st === "planned") return plantWindow(st, D.crops[o.crop], o) ? addTask(st, "plant", o, Math.min(240, cropMinutes(st, o) * 0.15)) : null;
    return null;
  };
  L.frostLabel = function (st) { var cl = S.climate(st), d = new Date(2027, 0, cl.lastFrost); return d.toLocaleDateString("en-US", { month: "long", day: "numeric" }); };
  L.cropStatus = function (st, o) {
    var g = o.g, c = D.crops[o.crop]; if (!g || !c) return "";
    var cl = S.climate(st), lf = cl.lastFrost;
    switch (g.st) {
      case "planned": if (g.started) return "Seedlings growing " + (g.startLights ? "under the lights" : "on the windowsill") + ", started " + (st.time.day - g.started) + " days ago" + (plantWindow(st, c, o) ? ". Ready to plant out" : "");
        return plantWindow(st, c, o) ? "Ready to plant" : "Waiting for planting season";
      case "growing": return "Growing, " + Math.round(g.stage * 100) + "% of the way" + ((g.dry || 0) ? ", needs water" : "");
      case "ready": return "Ready to pick: " + (Math.round(g.accum * 10) / 10) + " lb waiting";
      case "dead": return "Killed by frost. Clears itself in a few days";
      case "resting": return isPerennial(c) ? "Resting until its season" : "Bed is resting until next planting season";
      case "establishing": return "Getting established. First real harvest in year " + (c.yearsToBear || 1);
    }
    return g.st;
  };

  // ---------- migration from tool saves ----------
  L.ensure = function (st) {
    if (st.mode !== "career") return st;
    st.pantry = st.pantry || []; st.tasks = st.tasks || []; st.inbox = st.inbox || []; st.almanacs = st.almanacs || []; st.eatPrefs = st.eatPrefs || {};
    st.stats = st.stats || { today: blankStats(), year: blankStats() }; st.chores = st.chores || {};
    Object.keys(TASK_PRI).forEach(function (k) { if (!st.chores[k]) st.chores[k] = { who: "any" }; });
    st.objects.forEach(function (o) { if (o.type === "woodpile" && o.split == null) { o.split = 0.5; o.unsplit = 0; } });
    if (!st.controlled) st.controlled = st.household.members[0].id;
    // older saves: walking in first person used to switch autopilot off and could leave it stuck off
    if (!st.apFix) { st.household.members.forEach(function (m) { m.autopilot = true; }); st.apFix = 1; }
    st.household.members.forEach(function (m) { L.ensurePerson(st, m); });
    st.objects.forEach(function (o) { initObj(st, o); });
    S.ensureKitchen(st);
    st.pantry.forEach(function (p) { if (!p.loc) { p.loc = freshLoc(p); p.form = p.form || "fresh"; p.vol = volOf(p, p.loc); } });
    if (!st.weather) rollWeather(st, []);
    hook("ensure", st);
    return st;
  };
  L._ = { mood: function (st, m, id) { mood(st, m, id); }, addStat: function (st, k, v) { addStat(st, k, v); }, rng: function (st) { return rng(st); }, ev: function (evs, e) { ev(evs, e); } };
  return L;
})();
if (typeof module !== "undefined") module.exports = Life;
