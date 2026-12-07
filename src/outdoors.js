// ================= FARM BUDDY OUTDOORS =================
// Fishing (your pond, or a half-day trip to the lake) and beehive splits in spring.
// Fishing is part food, part fun: catches depend on the time of day, the season, the weather,
// skill and gear. A crowded hive left alone in spring swarms; split it first and keep the bees.
var Outdoors = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var O = {}, _ = L._, FI = D.fishing, BE = D.bees;
  Object.assign(L.TASK_PRI, { split: 4, fish: 9, fishtrip: 2 });
  function pend(st) { return st._pendingEvs || (st._pendingEvs = []); }
  function year(st) { return L.date(st).getFullYear(); }
  function month(st) { return L.date(st).getMonth(); }
  function md(st) { var d = L.date(st), m = d.getMonth() + 1, dd = d.getDate(); return (m < 10 ? "0" : "") + m + "-" + (dd < 10 ? "0" : "") + dd; }
  O.ensure = function (st) { st.out = st.out || { fishLic: null, tackle: false }; return st.out; };
  L.on("ensure", function (st) { O.ensure(st); });

  // ---------- fishing ----------
  O.hasLicense = function (st) { return O.ensure(st).fishLic === year(st); };
  O.buyLicense = function (st) { var o = O.ensure(st); if (O.hasLicense(st)) return { ok: false, reason: "You already have this year's license" }; o.fishLic = year(st); st.money -= FI.license.cost; _.addStat(st, "fees", FI.license.cost); return { ok: true, cost: FI.license.cost }; };
  O.buyTackle = function (st) { var o = O.ensure(st); if (o.tackle) return { ok: false, reason: "You already have good tackle" }; o.tackle = true; st.money -= FI.tackle.cost; _.addStat(st, "fees", FI.tackle.cost); return { ok: true, cost: FI.tackle.cost }; };
  function timeF(min) { var h = min / 60; return (h >= 5 && h < 8.5) || (h >= 18 && h < 21) ? 1.6 : h >= 21 || h < 5 ? 0.6 : 0.75; }
  function skillLv(m) { return Math.max(0, D.skillLevels.indexOf(L.levelOf((m && m.xp && m.xp.foraging) || 0))); }
  // the odds of a bite in a 15-minute stretch
  O.biteChance = function (st, m, where, min) {
    var base = where === "lake" ? FI.lakeChance : FI.chancePer15, wx = st.weather || {};
    var cold = wx.high != null && wx.high < 40 ? 0.5 : 1, rain = wx.rain ? 1.1 : 1;
    return base * timeF(min == null ? st.time.min : min) * cold * rain * (1 + 0.1 * skillLv(m)) * (O.ensure(st).tackle ? FI.tackle.mult : 1);
  };
  function pick(st, weights) {
    var keys = Object.keys(weights), mo = month(st), tot = 0, w = keys.map(function (k) { var v = weights[k] * ((D.fish[k] && D.fish[k].season[mo]) || 1); tot += v; return v; });
    var r = _.rng(st) * tot; for (var i = 0; i < keys.length; i++) { r -= w[i]; if (r <= 0) return keys[i]; } return keys[0];
  }
  // roll the catch for a session of a given length
  O.fishFor = function (st, m, where, minutes, pond, startMin) {
    var out = [], n = Math.max(1, Math.round(minutes / 15)), min0 = startMin == null ? st.time.min : startMin;
    for (var i = 0; i < n; i++) {
      var w = where === "lake" ? FI.lakeWeights : (function () { var x = Object.assign({}, FI.pondWild); var cf = pond && pond.animals ? pond.animals.catfish || 0 : 0; if (cf > 0) x.catfish = Math.min(8, cf / 10); return x; })();
      var stocked = where === "lake" || (pond && pond.animals && pond.animals.catfish > 0), ch = O.biteChance(st, m, where, (min0 + i * 15) % 1440) * (stocked ? 1 : 0.3);
      if (_.rng(st) >= ch) continue;
      var sp = pick(st, w), f = D.fish[sp], lb = f.lb[0] + (f.lb[1] - f.lb[0]) * Math.pow(_.rng(st), 1.6);
      if (sp === "catfish" && where === "pond") { if (!(pond.animals.catfish > 0)) continue; pond.animals.catfish--; }
      out.push({ sp: sp, lb: Math.round(lb * 100) / 100 });
      if (f.school && _.rng(st) < 0.35) { var lb2 = f.lb[0] + (f.lb[1] - f.lb[0]) * _.rng(st) * 0.7; out.push({ sp: sp, lb: Math.round(lb2 * 100) / 100 }); }
    }
    return out;
  };
  function stock(st, catches, m, evs, release) {
    if (!catches.length) return 0;
    var by = {}, total = 0, biggest = null;
    catches.forEach(function (c) { by[c.sp] = (by[c.sp] || 0) + c.lb; total += c.lb; if (!biggest || c.lb > biggest.lb) biggest = c; });
    if (!release) Object.keys(by).forEach(function (sp) { L.addPantry(st, { item: "fish_" + sp, name: D.fish[sp].name + " fillets", bucket: "meat", qty: by[sp] * FI.fillet, price: 7, keep: FI.keepFresh, home: true, loc: "fridge" }, evs); });
    if (m) { m.xp.foraging = (m.xp.foraging || 0) + 15 * catches.length; if (biggest && biggest.lb >= D.fish[biggest.sp].lb[1] * 0.8) _.mood(st, m, "bigCatch"); }
    return total;
  }
  function catchText(c) { var by = {}; c.forEach(function (x) { by[x.sp] = (by[x.sp] || 0) + 1; }); return Object.keys(by).map(function (k) { return by[k] + " " + D.fish[k].name.toLowerCase(); }).join(", "); }
  O.catchText = catchText;
  // fishing at your pond is a job you hand to someone (or yourself): nobody fishes on their own
  O.goFish = function (st, m, pond, minutes) {
    if (!pond || pond.type !== "pond") return { ok: false, reason: "Fishing needs a pond (or a trip to the lake)" };
    var t = L.addTask(st, "fish", pond, minutes || 60, { unique: true, release: !!O.ensure(st).release });
    if (!t) return { ok: false, reason: "Someone is already fishing there" };
    t.assignTo = m.id; L.queueTask(st, m, t); return { ok: true, task: t };
  };
  L.on("canClaim", function (st, m, t) { if ((t.type === "fish" || t.type === "fishtrip") && t.assignTo !== m.id) return false; return undefined; });
  L.on("done", function (st, t, m, o, evs) {
    if (t.type === "fish") {
      var c = O.fishFor(st, m, "pond", t.total, o, (st.time.min - t.total + 1440) % 1440), lb = stock(st, c, m, evs, t.release);
      if (m) _.mood(st, m, "goneFishing");
      _.ev(evs, { t: "toast", type: c.length ? "good" : "info", msg: (m ? m.name : "Someone") + (c.length ? " caught " + catchText(c) + " at the pond (" + Math.round(lb * 10) / 10 + " lb" + (t.release ? ", all let go" : ", cleaned and in the fridge") + ")." : " didn't get a bite at the pond, but it was a nice hour."), key: "fish" });
      return;
    }
    if (t.type === "split") split(st, o, m, evs);
  });
  // a half-day trip to the lake
  O.planTrip = function (st, m, day) {
    if (!O.hasLicense(st)) return { ok: false, reason: "A public lake needs a fishing license (" + S.fmt.money(FI.license.cost) + " a year)." };
    var o = O.ensure(st); if (o.trip && !o.trip.done && o.trip.day >= st.time.day) return { ok: false, reason: "There's already a trip planned" };
    day = day == null ? (st.time.min < FI.trip.start - 30 ? st.time.day : st.time.day + 1) : day;
    o.trip = { day: day, who: m.id, from: FI.trip.start, to: FI.trip.end, done: false }; return { ok: true, day: day };
  };
  L.on("mode", function (st, m, min) { var tr = st.out && st.out.trip; if (tr && !tr.done && tr.day === st.time.day && tr.who === m.id && min >= tr.from && min < tr.to) return "offsite"; return undefined; });
  L.on("gen", function (st) {
    var o = O.ensure(st), tr = o.trip, evs = pend(st), min = st.time.min;
    if (tr && !tr.done && tr.day === st.time.day && min >= tr.to) {
      tr.done = true; var m = L.person(st, tr.who), c = O.fishFor(st, m, "lake", tr.to - tr.from - 60, null, tr.from + 30), lb = stock(st, c, m, evs, o.release);
      if (m) _.mood(st, m, "goneFishing");
      evs.push({ t: "toast", type: c.length ? "good" : "info", msg: (m ? m.name : "Someone") + " is back from the lake" + (c.length ? " with " + catchText(c) + " (" + Math.round(lb * 10) / 10 + " lb)." : ". Nothing biting today, but a good morning out."), key: "trip" });
    }
    if (tr && tr.done && tr.day < st.time.day - 1) o.trip = null;
    // a swarm halves this year's honey
    st.tasks.forEach(function (t) { if (t.type !== "honey" || t.swarmCut || t.done) return; var h = S.getObj(st, t.objId); if (h && h.a && h.a.bees && h.a.bees.swarmed === year(st)) { t.qty *= 1 - BE.swarmHoneyLoss; t.swarmCut = true; } });
    // ---------- bees: spring splits ----------
    if (min >= 420 && min < 480) {
      var v = md(st), inWin = v >= BE.splitWindow[0] && v <= BE.splitWindow[1];
      st.objects.forEach(function (h) {
        if (h.type !== "beehive" || !(h.animals && h.animals.bee > 0) || !h.a) return; h.a.bees = h.a.bees || {};
        var B = h.a.bees, y = year(st);
        if (inWin && B.year !== y && st.time.day - (h.a.born || 0) > 300 && _.rng(st) < 0.06) { B.year = y; B.crowded = st.time.day; L.addTask(st, "split", h, BE.splitMin); evs.push({ t: "toast", type: "warn", msg: "The beehive is crowded and building queen cells. Split it in the next week or so, or half the bees will swarm away.", key: "crowd" + h.id }); }
        if (B.crowded != null && st.time.day - B.crowded >= BE.swarmDays) {
          B.crowded = null; B.swarmed = y; st.tasks.forEach(function (t) { if (t.type === "split" && t.objId === h.id) t.done = true; });
          st.household.members.forEach(function (p) { if (p.farms) _.mood(st, p, "swarmLost"); });
          evs.push({ t: "toast", type: "bad", msg: "The bees swarmed: half the colony flew off with the old queen. This year's honey will be lighter.", key: "swarm" + h.id });
        }
      });
    }
  });
  function split(st, h, m, evs) {
    if (!h) return; var B = (h.a.bees = h.a.bees || {}); B.crowded = null;
    var empty = st.objects.find(function (x) { return x.type === "beehive" && x !== h && !(x.animals && x.animals.bee > 0); });
    if (m) m.xp.beekeeping = (m.xp.beekeeping || 0) + 60;
    if (empty) { empty.animals = { bee: 1 }; L.initObj ? L.initObj(st, empty) : null; if (empty.a) empty.a.born = st.time.day - 200; _.ev(evs, { t: "obj", id: empty.id }); _.ev(evs, { t: "toast", type: "good", msg: (m ? m.name : "Someone") + " split the hive. The new colony is settling into the empty hive.", key: "split" }); }
    else { st.money += BE.nucPrice; _.addStat(st, "sales", BE.nucPrice); _.ev(evs, { t: "toast", type: "good", msg: (m ? m.name : "Someone") + " split the hive. With no empty hive, the split went to a local beekeeper as a starter colony (" + S.fmt.money(BE.nucPrice) + "). Add another beehive to keep the next one.", key: "split" }); }
  }
  // fish fillets can be smoked like other meat
  if (S.meatFood) {
    var origMF = S.meatFood;
    S.meatFood = function (item) { var m = /^fish_(.+)$/.exec(item || ""); if (m && D.fish[m[1]]) return { id: item, name: D.fish[m[1]].name + " fillets", meat: "fish", keep: 3, prepMin: 2 }; return origMF(item); };
  }
  return O;
})();
if (typeof module !== "undefined") module.exports = Outdoors;
