// ================= FARM BUDDY ANIMALS =================
// Herds of individual animals: names, sex, age, pets, breeding, broody hens, the incubator,
// babies growing up, and milk after birth. Plugs into life.js through Life.hooks.
// Pens keep o.animals (counts by kind) for the planning tool; in Career, o.herd is the truth
// and the counts are rebuilt from it.
var Herd = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var H = {}, _ = L._;

  function B(sp) { var b = D.breeding[sp]; return b && b.same ? D.breeding[b.same] : b || null; }
  H.breedInfo = B;
  function ageOf(st, h) { return st.time.day - h.born; }
  function young(st, h) { var b = B(h.sp); return !!(b && ageOf(st, h) < b.mature); }
  H.isYoung = young;
  function adult(st, h) { return !young(st, h); }
  function noun(st, h) { var b = B(h.sp); if (!b) return D.animals[h.sp].name.toLowerCase(); if (young(st, h)) return (h.sex === "m" ? b.yM : b.yF) || b.young; return h.sex === "m" ? b.mName : b.fName; }
  H.noun = noun;
  H.kindName = function (sp) { var b = B(sp); return b ? b.kind : D.animals[sp].name.toLowerCase(); };
  function pick(st, arr) { return arr[Math.floor(_.rng(st) * arr.length) % arr.length]; }
  function randInt(st, r) { return r[0] + Math.floor(_.rng(st) * (r[1] - r[0] + 1)); }
  function allAnimals(st) { var out = []; st.objects.forEach(function (o) { (o.herd || []).forEach(function (h) { out.push(h); }); }); return out; }
  function newName(st) {
    var used = {}; allAnimals(st).forEach(function (h) { used[h.name] = 1; });
    var free = D.animalNames.filter(function (n) { return !used[n]; });
    if (free.length) return pick(st, free);
    return pick(st, D.animalNames) + " " + (2 + Math.floor(_.rng(st) * 8));
  }
  // chickens are two kinds in the data (hens and roosters); everything else keeps sex on the animal
  function spFor(b, sex) { return b.kind === "chicken" ? (sex === "m" ? "rooster" : "layer") : b.f; }
  function mk(st, sp, sex, born, extra) {
    var h = { id: "a" + (st.nextId++), sp: sp, sex: sex, born: born, name: newName(st), pet: false, health: 100 };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function countsOf(o) { var c = {}; (o.herd || []).forEach(function (h) { c[h.sp] = (c[h.sp] || 0) + 1; }); return c; }
  function key(c) { return Object.keys(c).sort().filter(function (k) { return c[k]; }).map(function (k) { return k + ":" + c[k]; }).join(","); }

  // ---------- keeping herds and counts in step ----------
  // a herd is built from the pen's counts the first time; after that, the build menu's +/- adds or sells animals
  H.ensureHerd = function (st, o) {
    if (!o.animals || !D.items[o.type] || !D.items[o.type].houses || o.type === "pond" || o.type === "beehive") return;
    if (!o.herd) {
      o.herd = [];
      Object.keys(o.animals).forEach(function (k) { for (var i = 0; i < (o.animals[k] || 0); i++) o.herd.push(bought(st, k, k === "rooster" ? "m" : "f")); });
      if (o.breed == null) o.breed = o.herd.some(function (h) { return h.sex === "m"; });
      o.herdKey = key(countsOf(o));
    }
    var want = o.animals;
    if (key(want) !== o.herdKey) { // counts changed in the build menu
      Object.keys(Object.assign({}, want, countsOf(o))).forEach(function (k) {
        var have = o.herd.filter(function (h) { return h.sp === k; }), n = want[k] || 0;
        for (var i = have.length; i < n; i++) o.herd.push(bought(st, k, k === "rooster" ? "m" : "f"));
        if (have.length > n) { var drop = have.filter(function (h) { return !h.pet; }).sort(function (a, b) { return b.born - a.born; }).slice(0, have.length - n); o.herd = o.herd.filter(function (h) { return drop.indexOf(h) < 0; }); }
      });
    }
    sync(o);
  };
  // a bought animal is a young adult; dairy animals come in milk
  function bought(st, sp, sex) {
    var b = B(sp), a = D.animals[sp], ageD = a.batchWeeks ? 2 : b ? b.mature + 60 + Math.floor(_.rng(st) * 200) : (a.minAge || 6) * 30; // batch animals arrive as chicks or piglets
    var h = mk(st, sp, sex, st.time.day - ageD);
    if (b && b.lactDays && sex === "f") h.lact = { until: st.time.day + Math.round(b.lactDays * 0.6), missed: 0 };
    return h;
  }
  function sync(o) { o.animals = countsOf(o); o.herdKey = key(o.animals); }
  H.sync = sync;

  // ---------- eggs: only grown hens lay; old hens lay less ----------
  L.hooks.layers = function (st, o, sp, n) {
    if (!o.herd) return n; var b = B(sp);
    return o.herd.filter(function (h) { return h.sp === sp && h.sex === "f" && adult(st, h) && !h.brood && !h.sick; }).reduce(function (s, h) { return s + (b && ageOf(st, h) > b.prodYrs * 365 ? 0.5 : 1); }, 0);
  };

  // ---------- every day ----------
  L.hooks.daily = function (st, evs) {
    var doy = L.doy(st), month = L.date(st).getMonth() + 1;
    st.objects.forEach(function (o) {
      H.ensureHerd(st, o); if (!o.herd || !o.herd.length) return;
      var grownUp = [], babies = 0;
      o.herd.forEach(function (h) {
        var b = B(h.sp); if (!b) return;
        // growing up
        if (young(st, h) === false && h.wasYoung) { h.wasYoung = false; grownUp.push(h); }
        if (young(st, h)) h.wasYoung = true;
        // births
        if (h.preg && st.time.day >= h.preg.due) {
          var n = h.preg.n; h.preg = null; h.lastBirth = st.time.day; babies += n;
          for (var i = 0; i < n; i++) { var sx = _.rng(st) < 0.5 ? "m" : "f"; o.herd.push(mk(st, spFor(b, sx), sx, st.time.day, { mom: h.id, wasYoung: true })); }
          if (b.lactDays) h.lact = { until: st.time.day + b.lactDays, missed: 0 };
          _.ev(evs, { t: "toast", type: "good", msg: h.name + " the " + b.fName + " had " + (n === 1 ? "a " + b.young : n === 2 ? "twins" : n === 3 ? "triplets" : n + " " + b.young + "s") + "!" + (b.lactDays ? " And now she's in milk." : ""), key: "birth" + h.id });
        }
        // hatching under a broody hen
        if (h.brood && st.time.day >= h.brood.due) {
          var hn = 0; for (var j = 0; j < h.brood.n; j++) if (_.rng(st) < b.hatch) hn++;
          for (var k = 0; k < hn; k++) { var sx2 = _.rng(st) < 0.5 ? "m" : "f"; o.herd.push(mk(st, spFor(b, sx2), sx2, st.time.day, { mom: h.id, wasYoung: true })); }
          babies += hn; _.ev(evs, { t: "toast", type: hn ? "good" : "info", msg: hn ? h.name + " hatched " + hn + " " + b.young + (hn > 1 ? "s" : "") + "! She'll keep them warm, no brooder needed." : h.name + "'s eggs didn't hatch this time.", key: "hatch" + h.id });
          h.brood = null;
        }
        // milk dries up when lactation ends or after missed milkings
        if (h.lact && (st.time.day >= h.lact.until || h.lact.missed >= 4)) { if (h.lact.missed >= 4) _.ev(evs, { t: "toast", type: "warn", msg: h.name + " dried up after too many missed milkings. She'll be back in milk after her next birth.", key: "dry" + h.id }); h.lact = null; }
      });
      if (grownUp.length) {
        var by = {}; grownUp.forEach(function (h) { var nn = noun(st, h); by[nn] = (by[nn] || 0) + 1; });
        _.ev(evs, { t: "toast", type: "info", msg: "Some of the young ones grew up: " + Object.keys(by).map(function (k) { return by[k] + " " + k + (by[k] > 1 ? "s" : ""); }).join(", ") + ".", key: "grown" + o.id });
      }
      if (babies) st.household.members.forEach(function (m) { _.mood(st, m, "newborn"); });
      if (babies || grownUp.length) _.ev(evs, { t: "obj", id: o.id });
      if (!o.breed) { sync(o); return; }
      // breeding
      var males = {}; o.herd.forEach(function (h) { var b = B(h.sp); if (b && h.sex === "m" && adult(st, h)) males[b.kind] = true; });
      var studOn = o.stud && o.stud.until >= st.time.day;
      o.herd.forEach(function (h) {
        var b = B(h.sp); if (!b || h.sex !== "f" || !adult(st, h) || h.pet === "retired") return;
        if (b.incubate) { // birds: a hen with a mate around may go broody in spring and summer
          if (!h.brood && males[b.kind] && b.broody && month >= D.broodyMonths[0] && month <= D.broodyMonths[1] && _.rng(st) < b.broody) {
            var cl = randInt(st, b.clutch); h.brood = { due: st.time.day + b.incubate, n: cl };
            _.ev(evs, { t: "toast", type: "info", msg: h.name + " went broody and is sitting on " + cl + " eggs. Chicks in about " + b.incubate + " days.", key: "broody" + h.id });
          }
          return;
        }
        if (h.preg || (h.lastBirth && st.time.day - h.lastBirth < (b.wean || 60))) return;
        var inSeason = b.season === "any" || (b.season === "fall" && doy >= 244 && doy <= 335);
        if (inSeason && (males[b.kind] || studOn) && _.rng(st) < b.conceive) {
          h.preg = { due: st.time.day + b.gest, n: randInt(st, b.litter), since: st.time.day };
          _.ev(evs, { t: "log", msg: h.name + " the " + b.fName + " is expecting, due in about " + Math.round(b.gest / 7) + " weeks." });
        }
      });
      sync(o);
    });
    // the incubator
    (st.incubating || []).forEach(function (batch) {
      if (batch.done || st.time.day < batch.due) return; batch.done = true;
      var o = S.getObj(st, batch.objId), b = B(batch.sp); if (!o || !b) return;
      var n = 0; for (var i = 0; i < batch.n; i++) if (_.rng(st) < b.hatch + 0.05) n++;
      var brooder = st.objects.some(function (q) { return q.type === "brooder"; });
      for (var k = 0; k < n; k++) { var sx = _.rng(st) < 0.5 ? "m" : "f"; o.herd.push(mk(st, spFor(b, sx), sx, st.time.day, { wasYoung: true, brooder: brooder })); }
      sync(o); if (n) { st.household.members.forEach(function (m) { _.mood(st, m, "newborn"); }); _.ev(evs, { t: "obj", id: o.id }); }
      _.ev(evs, { t: "toast", type: n ? "good" : "info", msg: n ? n + " " + b.young + (n > 1 ? "s" : "") + " hatched in the incubator!" + (brooder ? " They're under the heat lamp in the brooder." : " They need a brooder with a heat lamp (Build, Animals).") : "None of the incubator eggs hatched. It happens.", key: "incub" });
    });
    if (st.incubating) st.incubating = st.incubating.filter(function (b) { return !b.done; });
  };

  // ---------- milking: morning and evening ----------
  function milkers(st, o) { return (o.herd || []).filter(function (h) { return h.sex === "f" && h.lact && adult(st, h); }); }
  H.remove = function (st, o, h) { o.herd = o.herd.filter(function (x) { return x !== h; }); sync(o); };
  H.all = allAnimals;
  H.milkers = milkers;
  function gallonsPerDay(h) { var a = D.animals[h.sp], r = a.products.milkGal; return r ? (r[0] + r[1]) / 2 / (B(h.sp).lactDays || 300) : 0; }
  L.hooks.gen = function (st) {
    var min = st.time.min, day = st.time.day;
    st.objects.forEach(function (o) {
      H.ensureHerd(st, o); if (!o.herd) return; var ms = milkers(st, o); if (!ms.length) return; o.a = o.a || {};
      var per = ms.reduce(function (s, h) { return s + (h.sp === "dairycow" ? 15 : 10); }, 0);
      if (min >= 360 && min < 720 && o.a.milkAm !== day) { o.a.milkAm = day; if (!L.addTask(st, "milk", o, per, { session: "am" })) ms.forEach(function (h) { h.lact.missed++; }); }
      if (min >= 1020 && min < 1260 && o.a.milkPm !== day) { o.a.milkPm = day; if (!L.addTask(st, "milk", o, per, { session: "pm" })) ms.forEach(function (h) { h.lact.missed++; }); }
    });
  };
  L.hooks.done = function (st, t, m, o, evs) {
    if (t.type !== "milk" || !o) return;
    var ms = milkers(st, o), gal = ms.reduce(function (s, h) { h.lact.missed = 0; return s + gallonsPerDay(h) / 2; }, 0);
    if (gal > 0) L.addPantry(st, { item: "milk", name: "Milk", bucket: "dairy", qty: gal, price: D.bucketPrice.dairy, keep: D.keepProducts.dairy, home: true });
    _.ev(evs, { t: "toast", type: "good", msg: m.name + " milked " + ms.map(function (h) { return h.name; }).join(", ") + ": " + (Math.round(gal * 10) / 10) + " gal", key: "milk" + o.id });
  };
  L.hooks.ensure = function (st) { st.objects.forEach(function (o) { H.ensureHerd(st, o); }); };

  // ---------- things you do with the herd ----------
  H.find = function (st, id) { var r = null; st.objects.forEach(function (o) { (o.herd || []).forEach(function (h) { if (h.id === id) r = { h: h, o: o }; }); }); return r; };
  H.rename = function (st, id, name) { var f = H.find(st, id); if (!f || !name) return false; f.h.name = String(name).slice(0, 24); return true; };
  H.setPet = function (st, id) { var f = H.find(st, id); if (!f) return null; f.h.pet = !f.h.pet; return f.h.pet; };
  H.sell = function (st, id) {
    var f = H.find(st, id); if (!f) return { ok: false };
    var a = D.animals[f.h.sp], price = Math.round(a.cost * (young(st, f.h) ? 0.4 : 0.6));
    f.o.herd = f.o.herd.filter(function (h) { return h !== f.h; }); sync(f.o); st.money += price; _.addStat(st, "income", price);
    return { ok: true, price: price, name: f.h.name };
  };
  H.buyMale = function (st, o) {
    var sp0 = (o.herd || []).map(function (h) { return h.sp; }).find(function (sp) { return B(sp); }); if (!sp0) return { ok: false, reason: "No animals here to find a mate for" };
    var b = B(sp0), sp = spFor(b, "m"), cost = D.animals[sp].cost; o.herd.push(bought(st, sp, "m")); sync(o); st.money -= cost; _.addStat(st, "feed", cost);
    return { ok: true, cost: cost, noun: b.mName };
  };
  H.bookStud = function (st, o) {
    var sp0 = (o.herd || []).map(function (h) { return h.sp; }).find(function (sp) { var b = B(sp); return b && b.stud; }); if (!sp0) return { ok: false, reason: "Stud service is for goats, sheep, cows, alpacas and llamas" };
    var b = B(sp0); o.stud = { until: st.time.day + 30 }; st.money -= b.stud; _.addStat(st, "fees", b.stud);
    return { ok: true, cost: b.stud, what: b.studName || "stud service" };
  };
  H.incubate = function (st, o, n) {
    if (!st.objects.some(function (q) { return q.type === "incubator"; })) return { ok: false, reason: "Buy an incubator first (Build, Animals)" };
    var b = null, sp = null; (o.herd || []).forEach(function (h) { var bb = B(h.sp); if (bb && bb.incubate && !b) { b = bb; sp = bb.f; } });
    if (!b) return { ok: false, reason: "Only birds hatch from eggs" };
    if (!o.herd.some(function (h) { return B(h.sp) === b && h.sex === "m" && adult(st, h); })) return { ok: false, reason: "These eggs won't hatch: there's no " + b.mName + " to make them fertile" };
    var have = Math.floor((o.a && o.a.eggs && o.a.eggs[b.egg]) || 0), cap = 24 - (st.incubating || []).reduce(function (s, x) { return s + x.n; }, 0);
    n = Math.min(n || 12, have, cap); if (n < 1) return { ok: false, reason: have < 1 ? "No fresh eggs in the nest boxes right now" : "The incubator is full" };
    o.a.eggs[b.egg] -= n; st.incubating = st.incubating || []; st.incubating.push({ objId: o.id, sp: sp, n: n, due: st.time.day + b.incubate, set: st.time.day });
    return { ok: true, n: n, days: b.incubate };
  };
  H.status = function (st, h) {
    var out = [], b = B(h.sp), d = st.time.day;
    if (h.pet) out.push("pet");
    if (h.sick) { var X = window.Threats ? Threats.illness(st, h) : null; out.push("sick" + (X ? ": " + X.name.toLowerCase() : "") + (h.sick.treated ? " (being treated)" : "")); }
    if (h.health != null && h.health < 70) out.push("health " + Math.round(h.health) + "%");
    if (young(st, h)) out.push("young" + (h.brooder && d - h.born < 42 ? ", in the brooder" : ""));
    if (h.preg) out.push("expecting in " + Math.max(0, h.preg.due - d) + " days");
    if (h.brood) out.push("broody, hatching in " + Math.max(0, h.brood.due - d) + " days");
    if (h.lact) out.push("in milk");
    if (b && b.prodYrs && h.sex === "f" && ageOf(st, h) > b.prodYrs * 365) out.push("older, lays less");
    return out;
  };
  H.ageLabel = function (st, h) { var d = ageOf(st, h); return d < 14 ? d + " days" : d < 120 ? Math.round(d / 7) + " weeks" : d < 730 ? Math.round(d / 30.4) + " months" : Math.floor(d / 365) + " years"; };
  return H;
})();
if (typeof module !== "undefined") module.exports = Herd;
