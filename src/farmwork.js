// ================= FARM BUDDY FARMWORK =================
// Processing (the shed, the plucker, the mobile processor's van), animals ready to process,
// pasture and paddock rotation, hay, kitchen scraps, and meat for the canner.
var Farmwork = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim, Herd = isNode ? require("./animals.js") : window.Herd;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var F = {}, _ = L._, P = D.processing, FD = D.feed;
  function group(sp) { return D.animals[sp] ? D.animals[sp].group : ""; }
  function money(v) { return S.fmt.money(v); }
  function shed(st) { return st.objects.find(function (o) { return o.type === "procshed"; }); }
  function hasFreezer(st) { var c = S.storage(st).freezer; return c && c.cap > 0; }

  // ---------- processing ----------
  F.plan = function (st, ids) {
    var list = ids.map(function (id) { return Herd.find(st, id); }).filter(Boolean), lb = 0, mins = 0, fee = 0, groups = {}, plucker = st.objects.some(function (o) { return o.type === "plucker"; });
    list.forEach(function (f) { var sp = f.h.sp, g = group(sp), w = (P.dressed[sp] || 3) * (Herd.isYoung(st, f.h) ? 0.6 : 1); lb += w; groups[g] = 1;
      mins += (P.diyMinPerHead[g] || 120) * (g === "poultry" && plucker ? P.plucker : 1); fee += P.vanFee[g] || 50; });
    var diyOk = Object.keys(groups).every(function (g) { return P.diyGroups.indexOf(g) >= 0; });
    return { list: list, lb: lb, mins: mins, fee: fee + (list.length ? P.vanCallout : 0), diyOk: diyOk, big: !!(groups.pig || groups.cattle), plucker: plucker };
  };
  F.marked = function (st, o) { return (o.herd || []).filter(function (h) { return h.mark && !h.pet; }).map(function (h) { return h.id; }); };
  F.mark = function (st, id) { var f = Herd.find(st, id); if (!f) return null; if (f.h.pet) return { pet: true }; f.h.mark = !f.h.mark; return { on: f.h.mark }; };
  // do it yourselves: someone carries them into the shed
  F.diy = function (st, ids, cut) {
    var sh = shed(st), pl = F.plan(st, ids); if (!pl.list.length) return { ok: false, reason: "Nobody to process" };
    if (!pl.diyOk) return { ok: false, reason: "Pigs and cattle go to the processor (book the van or trailer)" };
    if (!sh) return { ok: false, reason: "You need a processing shed first (Build, Animals)" };
    pl.list.forEach(function (f) { f.h.mark = false; f.h.booked = "diy"; });
    var t = L.addTask(st, "process", sh, pl.mins + (cut ? pl.lb * P.cutMinPerLb : 0), { ids: ids.slice(), cut: !!cut, unique: true });
    return { ok: true, task: t, mins: Math.round(t.total), lb: pl.lb };
  };
  // the mobile processor: comes on a set day, takes them, brings back packaged meat
  F.bookVan = function (st, ids) {
    var pl = F.plan(st, ids); if (!pl.list.length) return { ok: false, reason: "Nobody to process" };
    if (st.van && !st.van.gone) return { ok: false, reason: "The van is already booked for " + L.dateLabel(st, st.van.day) };
    var day = st.time.day + (st.time.min < 600 ? 2 : 3);
    pl.list.forEach(function (f) { f.h.mark = false; f.h.booked = "van"; });
    st.van = { day: day, ids: ids.slice(), fee: pl.fee, big: pl.big };
    return { ok: true, day: day, fee: pl.fee };
  };
  L.on("gen", function (st) {
    var v = st.van, min = st.time.min;
    if (v && !v.gone && st.time.day === v.day && min >= 540) {
      var pl = F.plan(st, v.ids), evs = st._pendingEvs || (st._pendingEvs = []);
      v.gone = true; v.leftMin = min;
      pl.list.forEach(function (f) { Herd.remove(st, f.o, f.h); });
      st.money -= pl.fee; _.addStat(st, "fees", pl.fee);
      st.vanBack = st.vanBack || []; st.vanBack.push({ day: st.time.day + (pl.big ? P.lockerDays : 1), lb: pl.lb, label: label(pl.list) });
      _.ev(evs, { t: "toast", type: "info", msg: "The mobile processor's van pulled in and loaded " + pl.list.length + " animal" + (pl.list.length > 1 ? "s" : "") + " (" + money(pl.fee) + "). " + (pl.big ? "The meat comes back cut and wrapped in about " + P.lockerDays + " days." : "Packaged meat is back tomorrow."), key: "van" });
      pl.list.forEach(function (f) { _.ev(evs, { t: "obj", id: f.o.id }); });
      afterBatch(st, pl.list, evs);
    }
    if (v && v.gone && st.time.day > v.day) st.van = null;
  });
  function label(list) { var by = {}; list.forEach(function (f) { var n = P.carcassName[f.h.sp] || D.animals[f.h.sp].name; by[n] = (by[n] || 0) + 1; }); return Object.keys(by).map(function (k) { return by[k] > 1 ? by[k] + " × " + k.toLowerCase() : k.toLowerCase(); }).join(", "); }
  function stock(st, list, cut, evs, from) {
    var fz = hasFreezer(st), by = {};
    list.forEach(function (f) { var sp = f.h.sp; by[sp] = (by[sp] || 0) + (P.dressed[sp] || 3) * (Herd.isYoung(st, f.h) ? 0.6 : 1); });
    Object.keys(by).forEach(function (sp) {
      var nm = cut ? (P.carcassName[sp] || "Meat").replace(/^Whole /, "").replace(/ carcass$/, "") + " (cut and wrapped)" : P.carcassName[sp] || D.animals[sp].name + " meat";
      L.addPantry(st, { item: "carcass_" + sp, name: nm.charAt(0).toUpperCase() + nm.slice(1), bucket: "meat", qty: by[sp], price: D.products.meatLb.price * 1.3, keep: fz ? D.keepProducts.meatFrozen : D.keepProducts.meat, home: true, loc: fz ? "freezer" : "fridge", form: fz ? "frozen" : "fresh" });
    });
    var tot = Object.keys(by).reduce(function (s, k) { return s + by[k]; }, 0);
    _.addStat(st, "harvestLb", tot);
    return tot;
  }
  L.on("done", function (st, t, m, o, evs) {
    if (t.type !== "process" || !t.ids) return;
    var list = t.ids.map(function (id) { return Herd.find(st, id); }).filter(Boolean);
    list.forEach(function (f) { Herd.remove(st, f.o, f.h); _.ev(evs, { t: "obj", id: f.o.id }); });
    var lb = stock(st, list, t.cut, evs);
    _.ev(evs, { t: "toast", type: "good", msg: m.name + " finished in the processing shed: " + label(list) + ", " + Math.round(lb) + " lb" + (t.cut ? ", cut and wrapped" : "") + ". " + (hasFreezer(st) ? "Into the freezer." : "In the fridge. A freezer would keep it for months."), key: "proc" });
    if (o) _.ev(evs, { t: "obj", id: o.id });
    afterBatch(st, list, evs);
  });
  // meat chickens and other batch animals: the next batch of chicks shows up
  function afterBatch(st, list, evs) {
    var pens = {}; list.forEach(function (f) { var a = D.animals[f.h.sp]; if (a.batchWeeks) pens[f.o.id] = f; });
    Object.keys(pens).forEach(function (id) {
      var f = pens[id], o = f.o, k = f.h.sp, a = D.animals[k]; o.a = o.a || {}; o.a.batch = o.a.batch || {};
      var b = o.a.batch[k] || { done: 0 }, want = (o.batches && o.batches[k]) || (k === "broiler" ? 2 : 1); b.done = (b.done || 0) + 1;
      if (b.done < want && !(o.herd || []).some(function (h) { return h.sp === k; })) {
        var n = list.filter(function (x) { return x.h.sp === k; }).length; o.animals[k] = n; o.herdKey = null; Herd.ensureHerd(st, o);
        st.money -= a.cost * n; _.addStat(st, "feed", a.cost * n); o.a.batch[k] = { start: st.time.day, done: b.done, asked: false };
        _.ev(evs, { t: "toast", type: "info", msg: "The next batch of " + n + " " + a.name.toLowerCase() + " chicks arrived (" + money(a.cost * n) + ").", key: "batch" + id });
      } else o.a.batch[k] = b;
    });
  }
  // when processing is chosen from a decision card (batch ready, yearly, young ones grown)
  var origResolve = L.resolveInbox;
  L.resolveInbox = function (st, id, choice) {
    var it = st.inbox.find(function (x) { return x.id === id; }); if (!it) return null;
    var o = S.getObj(st, it.objId);
    if (it.kind !== "process" || !o || !o.herd) return origResolve(st, id, choice);
    var ids = it.ids || o.herd.filter(function (h) { return h.sp === it.animal && !h.pet && !h.booked; }).slice(0, it.head || 99).map(function (h) { return h.id; }), evs = [], r;
    if (choice === "wait") { it.snooze = st.time.day + 7; return { evs: evs, keep: true }; }
    if (choice === "pay") { r = F.bookVan(st, ids); _.ev(evs, { t: "toast", type: r.ok ? "good" : "warn", msg: r.ok ? "Booked the mobile processor for " + L.dateLabel(st, r.day) + " (" + money(r.fee) + ")." : r.reason, key: "van" }); }
    else { r = F.diy(st, ids, st.settings.cutMeat !== false); _.ev(evs, { t: "toast", type: r.ok ? "info" : "warn", msg: r.ok ? "Processing is on the chore list at the shed (about " + Math.round(r.mins / 60 * 10) / 10 + " hours)." : r.reason, key: "procdiy" }); }
    if (!r.ok) return { evs: evs, keep: true };
    st.inbox = st.inbox.filter(function (x) { return x !== it; });
    return { evs: evs };
  };
  // young ones grown out for meat: cockerels, kits, ram lambs, buck kids
  L.on("daily", function (st, evs) {
    (st.vanBack || []).forEach(function (j) {
      if (j.done || st.time.day < j.day) return; j.done = true; var fz = hasFreezer(st);
      L.addPantry(st, { item: "meat_mixed", name: "Packaged meat (" + j.label + ")", proc: "inspected", bucket: "meat", qty: j.lb, price: D.products.meatLb.price * 1.3, keep: fz ? D.keepProducts.meatFrozen : D.keepProducts.meat, home: true, loc: fz ? "freezer" : "fridge", form: fz ? "frozen" : "fresh" });
      _.addStat(st, "harvestLb", j.lb);
      _.ev(evs, { t: "toast", type: "good", msg: "The processor dropped off " + Math.round(j.lb) + " lb of packaged meat (" + j.label + ").", key: "vanback" });
    });
    if (st.vanBack) st.vanBack = st.vanBack.filter(function (j) { return !j.done; });
    st.objects.forEach(function (o) {
      if (!o.herd) return; var ready = {};
      o.herd.forEach(function (h) {
        var age = P.readyAge[h.sp], b = Herd.breedInfo(h.sp); if (!age || h.pet || h.readyAsked || h.booked || (st.time.day - h.born) < age || (st.time.day - h.born) > age + 400) return;
        var bornHere = h.mom || h.wasYoung != null; if (!bornHere) return;
        var meatKind = h.sp === "rabbit" || h.sex === "m"; if (!meatKind) return;
        h.readyAsked = true; (ready[h.sp] = ready[h.sp] || []).push(h);
      });
      Object.keys(ready).forEach(function (sp) {
        var hs = ready[sp], pl = F.plan(st, hs.map(function (h) { return h.id; })), b = Herd.breedInfo(sp);
        var item = { id: "i" + (st.nextId++), kind: "process", objId: o.id, animal: sp, ids: hs.map(function (h) { return h.id; }), head: hs.length, meatLb: pl.lb, fee: pl.fee, hrs: pl.mins / 60, day: st.time.day };
        st.inbox.push(item);
        _.ev(evs, { t: "inbox", item: item, msg: hs.length + " young " + (b ? (sp === "rabbit" ? "rabbits" : b.yM + "s") : D.animals[sp].name.toLowerCase()) + " are grown out for meat. Keep them, sell them, or process them" });
      });
    });
  });

  // ---------- pasture ----------
  function paddocks(st) { return st.objects.filter(function (o) { return o.type === "paddock"; }); }
  function area(o) { var d = S.dims(o); return d.w * d.d; }
  F.paddockCap = function (o) { return area(o) * FD.pastureCapPerSqft; };
  function grazersIn(st, o) { return (o.herd || []).filter(function (h) { return FD.grazers.indexOf(h.sp) >= 0; }); }
  function demand(st, o) { return grazersIn(st, o).reduce(function (s, h) { var a = D.animals[h.sp]; return s + (a.feedLbDay || 0) * (Herd.isYoung(st, h) ? D.stage.youngFeed : 1); }, 0); }
  F.demand = demand;
  function link(st, o) {
    var ps = paddocks(st); if (!ps.length) { o.paddock = null; return null; }
    var cur = o.paddock && ps.find(function (p) { return p.id === o.paddock; });
    if (!cur) { cur = ps.slice().sort(function (a, b) { return Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z); })[0]; o.paddock = cur.id; }
    return cur;
  }
  F.linkPaddock = link;
  F.moveTo = function (st, o, pid) { o.paddock = pid; };
  L.on("daily", function (st, evs) {
    var doy = L.doy(st), cl = S.climate(st), w = st.weather || {}, season = doy < cl.lastFrost - 20 || doy > cl.firstFrost + 10 ? 0 : doy < cl.lastFrost + 60 ? 1.6 : doy > cl.firstFrost - 60 ? 1.2 : 0.8;
    if (w.low < 28) season = 0; if (w.high > 92) season *= 0.5;
    paddocks(st).forEach(function (p) { var cap = F.paddockCap(p); if (p.pasture == null) p.pasture = cap * 0.6; var over = p.pasture < cap * 0.1; p.pasture = Math.min(cap, p.pasture + area(p) * FD.pastureLbPerSqftDay * season * (over ? 0.5 : 1)); p.over = over; });
    st.objects.forEach(function (o) {
      if (!o.herd) return; var need = demand(st, o); o.a = o.a || {};
      if (!need) { o.a.pastureShare = 0; return; }
      var p = link(st, o); if (!p) { o.a.pastureShare = 0; return; }
      var eat = Math.min(need * FD.pastureMax, p.pasture); p.pasture -= eat; o.a.pastureShare = eat / need;
      if (p.over) grazersIn(st, o).forEach(function (h) { h.health = Math.max(0, (h.health || 100) - 1); });
    });
    // hay: under cover it keeps; on a tarp it slowly spoils
    if (st.hay > 0) { var cov = F.hayCap(st) - FD.tarpBales, outside = Math.max(0, st.hay - cov); if (outside > 0) st.hay -= outside * FD.tarpSpoil; }
    // kitchen scraps from harvests feed the chickens and pigs
    var y = st.stats.year.harvestLb || 0, last = st._scrapBase == null ? y : st._scrapBase; if (y < last) last = 0;
    st.scraps = Math.min(200, (st.scraps || 0) + (y - last) * FD.scrapsOfHarvest); st._scrapBase = y;
  });
  // move-to-fresh-pasture chore when there's a better paddock
  L.on("gen", function (st) {
    var ps = paddocks(st); if (ps.length < 2 || st.time.min < 420 || st.time.min > 1080) return;
    st.objects.forEach(function (o) {
      if (!o.herd || !demand(st, o)) return; var cur = link(st, o); if (!cur) return;
      var best = ps.filter(function (p) { return p !== cur; }).sort(function (a, b) { return b.pasture / F.paddockCap(b) - a.pasture / F.paddockCap(a); })[0];
      if (cur.pasture < F.paddockCap(cur) * 0.3 && best && best.pasture > F.paddockCap(best) * 0.6) L.addTask(st, "move", o, 15, { to: best.id });
    });
  });
  // feeding: pasture, stored hay and scraps replace bought feed
  F.hayCap = function (st) { return st.objects.reduce(function (s, o) { return s + (D.items[o.type].hay || 0); }, 0) + FD.tarpBales; };
  F.hayPrice = function (st) { var mo = L.date(st).getMonth() + 1; return mo >= 5 && mo <= 8 ? FD.haySummer : FD.hayWinter; };
  F.buyHay = function (st, bales) {
    var cap = F.hayCap(st), room = Math.max(0, cap - (st.hay || 0)), n = Math.min(bales, Math.floor(room)); if (n < 1) return { ok: false, reason: "No room for more hay. A hay shed or barn holds a lot more." };
    var cost = n * F.hayPrice(st); st.hay = (st.hay || 0) + n; st.money -= cost; _.addStat(st, "feed", cost); return { ok: true, n: n, cost: cost };
  };
  L.on("done", function (st, t, m, o, evs) {
    if (t.type === "move" && o && t.to) { o.paddock = t.to; _.ev(evs, { t: "toast", type: "good", msg: m.name + " moved the animals to fresh pasture.", key: "move" + o.id }); return; }
    if (t.type === "harvest" && o && o.crop === "hay") { // your own hay goes in the stack
      var hp = st.pantry.filter(function (p) { return p.item === "hay"; }), lb = hp.reduce(function (s, p) { return s + p.qty; }, 0);
      if (lb > 0) { st.pantry = st.pantry.filter(function (p) { return p.item !== "hay"; }); var bales = lb / FD.baleLb; st.hay = Math.min(F.hayCap(st), (st.hay || 0) + bales); _.ev(evs, { t: "toast", type: "good", msg: "Baled " + Math.round(bales) + " bales of your own hay.", key: "bales" }); }
      return;
    }
    if (t.type !== "feed" || !o || !o.animals) return;
    var refund = 0, share = (o.a && o.a.pastureShare) || 0, grazeCost = 0, scrapCost = 0, scrapLb = 0;
    Object.keys(o.animals).forEach(function (k) {
      var a = D.animals[k], n = o.animals[k]; if (!n || !a) return; var lbDay = a.batchWeeks ? a.feedLbTotal / (a.batchWeeks * 7) : a.feedLbDay;
      if (FD.grazers.indexOf(k) >= 0) grazeCost += lbDay * n * a.feedPrice;
      if (a.group === "poultry" || a.group === "pig") { scrapCost += lbDay * n * a.feedPrice; scrapLb += lbDay * n; }
    });
    refund += grazeCost * share;
    // whatever grass didn't cover comes out of the haystack first
    if (grazeCost && st.hay > 0) { var hayLb = (1 - share) * grazeCost / 0.13 * 0.8, bales = Math.min(st.hay, hayLb / FD.baleLb); st.hay -= bales; refund += bales / (hayLb / FD.baleLb || 1) * grazeCost * (1 - share) * 0.8; }
    if (scrapLb && st.scraps > 0) { var use = Math.min(st.scraps, scrapLb * FD.scrapShare); st.scraps -= use; refund += use / scrapLb * scrapCost; }
    if (refund > 0) { st.money += refund; _.addStat(st, "feed", -refund); }
  });

  // ---------- meat for the kitchen (canning) ----------
  F.meatFood = function (item) {
    var m = /^(meat|carcass)_(.+)$/.exec(item || ""); if (!m) return null; var sp = m[2], g = sp === "mixed" ? "any" : group(sp);
    return { id: item, name: sp === "mixed" ? "Packaged meat" : (P.carcassName[sp] || D.animals[sp].name), meat: g, keep: 4, prepMin: 3 };
  };
  S.meatFood = F.meatFood;
  var origCan = S.canRecipesFor;
  S.canRecipesFor = function (crop) {
    var mf = F.meatFood(crop); if (!mf) return origCan(crop);
    return Object.keys(D.canRecipes).map(function (k) { return Object.assign({ id: k }, D.canRecipes[k]); }).filter(function (r) { return r.meat && (mf.meat === "any" || r.meat.indexOf(mf.meat) >= 0); });
  };
  return F;
})();
if (typeof module !== "undefined") module.exports = Farmwork;
