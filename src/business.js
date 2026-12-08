// ================= FARM BUDDY BUSINESS =================
// Selling what the farm makes: gifts to neighbors, a farm stand with an honor box, the Saturday
// farmers market, grocers and restaurants, and a CSA. Food rules are modeled simply by product type
// (eggs and produce are easy, jams and pickles fall under cottage food laws, meat needs an inspected
// processor). Prices move with the season and reputation grows with good food and showing up.
var Business = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var B = {}, _ = L._, CH = D.channels, CAT = D.saleCats;
  function money(v) { return S.fmt.money(v); }
  function rint(st, a, b) { return a + Math.floor(_.rng(st) * (b - a + 1)); }
  function pend(st) { return st._pendingEvs || (st._pendingEvs = []); }
  function year(st) { return L.date(st).getFullYear(); }
  function month(st) { return L.date(st).getMonth() + 1; }
  Object.assign(L.TASK_PRI, { market: 2, deliver: 2, csa: 3, stand: 6 });

  B.ensure = function (st) {
    var b = st.biz = st.biz || {};
    if (b.rep == null) b.rep = D.rep.start;
    b.lic = b.lic || {}; b.sell = b.sell || {}; b.market = b.market || { going: true, who: "" }; b.accounts = b.accounts || {};
    b.csa = b.csa || { target: 0, members: 0, year: year(st), short: 0 }; b.favors = b.favors || []; b.totals = b.totals || {}; b.last = b.last || {};
    if (b.reserveDays == null) b.reserveDays = D.keepDays; if (b.giftDay == null) b.giftDay = -99; if (b.autoRenew == null) b.autoRenew = true;
    return b;
  };
  L.on("ensure", function (st) { B.ensure(st); });

  // ---------- rules: what kind of product is this, and where can it go ----------
  B.catOf = function (p) {
    if (p.safety && p.safety !== "safe") return "unsafe";
    if (!p.home) return null; // bought food isn't yours to resell
    if (p.bucket === "eggs") return "eggs";
    if (p.item === "honey") return "honey";
    if (p.bucket === "goods") return "goods";
    if (p.bucket === "dairy") return p.item === "milk" && p.form === "fresh" ? "rawmilk" : "dairyMade";
    if (String(p.item).indexOf("fish_") === 0) return "fish";
    if (p.bucket === "meat") {
      if (p.form === "canned") return "lowacid";
      if (p.proc === "inspected") return "inspected";
      var sp = String(p.item).indexOf("carcass_") === 0 ? p.item.slice(8) : null;
      return sp && D.animals[sp] && D.animals[sp].group === "poultry" ? "poultryExempt" : "uninspected";
    }
    if (p.form === "canned") return p.can === "pc" ? "lowacid" : "cottage";
    if (p.form === "fermented" || p.form === "dried" || p.form === "freezedried") return "cottage";
    if (p.form === "frozen") return "preserved";
    if (p.form === "fresh-jar") return "unsafe"; // unsealed jars: eat them this week
    return "produce";
  };
  B.has = function (st, k) { return B.ensure(st).lic[k] === year(st); };
  function hasAll(st, ks) { return ks.every(function (k) { return B.has(st, k); }); }
  function salesFreezer(st) { return st.objects.some(function (o) { return o.type === "salesfreezer"; }); }
  B.hasStand = function (st) { return st.objects.some(function (o) { return o.type === "farmstand"; }); };
  // which channels a product can go through right now, and why not
  B.where = function (st, cat) {
    var c = CAT[cat], out = { stand: false, market: false, wholesale: false, csa: false, why: "" }; if (!c) return out;
    var mkt = hasAll(st, ["market", "insurance"]), biz = B.has(st, "business"), ins = B.has(st, "insurance");
    if (c.ok === "never") { out.why = c.note; return out; }
    if (c.ok === "always") { out.stand = true; out.market = mkt; out.wholesale = biz && ins; out.csa = biz; }
    if (c.ok === "cottage") { if (!B.has(st, "cottage")) { out.why = "Needs the cottage food registration."; return out; } out.stand = true; out.market = mkt; out.csa = biz; }
    if (c.ok === "farmgate") { out.stand = true; }
    if (c.ok === "business") { if (!biz) { out.why = "Needs a business license."; return out; } out.stand = true; out.market = mkt; out.csa = true; }
    if (c.ok === "meat") { if (!hasAll(st, ["meat", "business", "insurance"])) { out.why = "Needs a meat sales license (with a business license and insurance)."; return out; } if (!salesFreezer(st)) { out.why = "Needs a chest freezer for sales."; return out; } out.stand = out.market = out.wholesale = out.csa = true; }
    return out;
  };
  B.buyLicense = function (st, k) {
    var l = D.licenses[k], b = B.ensure(st); if (!l) return { ok: false };
    if (B.has(st, k)) return { ok: false, reason: "Already have it for this year" };
    var miss = (l.needs || []).filter(function (n) { return !B.has(st, n); });
    if (miss.length) return { ok: false, reason: "First you need: " + miss.map(function (n) { return D.licenses[n].name.toLowerCase(); }).join(" and ") };
    b.lic[k] = year(st); st.money -= l.cost; _.addStat(st, "fees", l.cost); return { ok: true, name: l.name, cost: l.cost };
  };
  B.buyTruck = function (st) { var b = B.ensure(st); if (b.truck) return { ok: false, reason: "You already have a truck" }; b.truck = true; st.money -= D.truck.cost; _.addStat(st, "fees", D.truck.cost); return { ok: true, cost: D.truck.cost }; };

  // ---------- prices ----------
  B.season = function (st, p) {
    var mo = month(st), z = D.season;
    if (p.bucket === "eggs") return mo >= 4 && mo <= 6 ? 0.9 : mo >= 11 || mo <= 2 ? 1.15 : 1;
    if (p.form !== "fresh" || (p.bucket !== "veg" && p.bucket !== "fruit" && p.bucket !== "herb")) return 1;
    return mo >= 7 && mo <= 9 ? z.peak : (mo >= 5 && mo <= 6) || mo === 10 ? z.shoulder : z.winter;
  };
  // one "unit" as customers buy it: a dozen eggs, a jar, a gallon, or a pound
  B.unit = function (p) {
    var cat = B.catOf(p), c = CAT[cat] || {};
    if (p.bucket === "eggs") return { size: 12, name: "dozen" };
    if (p.contN > 0 && p.form === "canned") return { size: p.qty / p.contN, name: "jar" };
    if (p.bucket === "dairy") return { size: 1, name: "gal" };
    return { size: 1, name: c.unit === "jar" ? "lb" : "lb" };
  };
  B.price = function (st, p, chan) {
    var c = CAT[B.catOf(p)] || {}, u = B.unit(p), q = 0.7 + 0.3 * Math.min(1.1, (p.quality || 80) / 90);
    var mult = chan === "csa" ? 1 : (CH[chan] && CH[chan].mult) || 1;
    return Math.max(0.25, Math.round(p.price * u.size * (c.premium || 1) * B.season(st, p) * mult * q * 4) / 4);
  };

  // ---------- what's for sale (the family keeps enough for itself first) ----------
  function demandPerDay(st, bucket) {
    var map = { veg: "veg", herb: "veg", fruit: "fruit", eggs: "eggs", meat: "meat", dairy: "dairy", sweet: "sweet" }, k = map[bucket]; if (!k || !D.demand[k]) return 0;
    var d = D.demand[k], amt = d.lb != null ? d.lb : (d.n != null ? d.n : d.gal);
    return st.household.members.reduce(function (a, m) { return a + (S.dietAllows(m, k) ? amt * S.eatFactor(m) : 0); }, 0) / 365;
  }
  B.reserve = function (st, bucket) { return demandPerDay(st, bucket) * B.ensure(st).reserveDays; };
  // pantry rows that can be sold through a channel; flagged: only what you've marked to sell
  B.forSale = function (st, chan, flagged) {
    var b = B.ensure(st), out = [], left = {};
    st.pantry.forEach(function (p) { if (p.home && p.qty > 0 && (!p.safety || p.safety === "safe")) left[p.bucket] = (left[p.bucket] || 0) + p.qty; });
    Object.keys(left).forEach(function (k) { left[k] = Math.max(0, left[k] - (k === "goods" ? 0 : B.reserve(st, k))); });
    st.pantry.slice().sort(function (a, c) { return a.spoil - c.spoil; }).forEach(function (p) {
      if (!p.home || p.qty <= 0) return; if (flagged !== false && !b.sell[p.name]) return;
      var cat = B.catOf(p); if (!cat || !B.where(st, cat)[chan]) return;
      var can = Math.min(p.qty, left[p.bucket] || 0); if (can <= 1e-6) return; left[p.bucket] -= can;
      out.push({ p: p, cat: cat, avail: can, unit: B.unit(p), price: B.price(st, p, chan) });
    });
    return out;
  };
  function take(st, p, qty) {
    var f = p.qty > 0 ? Math.max(0, p.qty - qty) / p.qty : 0; p.vol = (p.vol || 0) * f; if (p.contN) p.contN = Math.round(p.contN * f);
    p.qty -= qty; if (p.qty <= 1e-6) st.pantry = st.pantry.filter(function (x) { return x !== p; });
  }
  function credit(st, chan, v) {
    var b = B.ensure(st); st.money += v; _.addStat(st, "sales", v); b.totals[chan] = (b.totals[chan] || 0) + v;
  }
  function bumpRep(st, d) { var b = B.ensure(st); b.rep = Math.max(0, Math.min(100, b.rep + d)); }
  // shoppers walk up and buy a unit or few of something
  function shoppers(st, chan, n) {
    var list = B.forSale(st, chan), sold = {}, take$ = 0, stolen = 0, units = 0, qsum = 0;
    for (var i = 0; i < n && list.length; i++) {
      var r = list[Math.floor(_.rng(st) * list.length)], want = rint(st, CH.stand.spend[0], CH.stand.spend[1]);
      var maxU = Math.floor(r.avail / r.unit.size + 1e-6); if (maxU < 1) { list.splice(list.indexOf(r), 1); i--; continue; }
      var u = Math.min(want, maxU), q = u * r.unit.size, v = u * r.price;
      take(st, r.p, q); r.avail -= q; units += u; qsum += (r.p.quality || 80) * u;
      if (chan === "stand" && _.rng(st) < CH.stand.theft) stolen += v; else take$ += v;
      var key = r.p.name; sold[key] = sold[key] || { u: 0, unit: r.unit.name }; sold[key].u += u;
      if (r.avail < r.unit.size - 1e-6) list.splice(list.indexOf(r), 1);
    }
    if (take$ > 0) credit(st, chan, take$);
    var avgQ = units ? qsum / units : 0; if (units) bumpRep(st, avgQ >= 80 ? D.rep.goodSale * Math.min(5, units / 4) : avgQ < 60 ? -1 : 0);
    return { money: take$, stolen: stolen, units: units, sold: sold };
  }
  function soldText(sold) { return Object.keys(sold).slice(0, 4).map(function (k) { var s = sold[k]; return s.u + " " + (s.unit === "lb" ? "lb " : s.unit + (s.u > 1 && s.unit !== "gal" ? (s.unit === "dozen" ? "" : "s") : "") + " ") + k.toLowerCase(); }).join(", "); }
  B.soldText = soldText;
  function repF(st) { return 0.5 + B.ensure(st).rep / 100; }

  // ---------- gifts to neighbors ----------
  B.giftable = function (st) { return B.forSale(st, "stand", false).filter(function (r) { return r.cat === "produce" || r.cat === "eggs" || r.cat === "honey" || r.cat === "cottage"; }); };
  B.gift = function (st) {
    var b = B.ensure(st), wait = b.giftDay + D.giftEvery - st.time.day;
    if (wait > 0) return { ok: false, reason: "You just dropped some off. Try again in " + wait + " day" + (wait > 1 ? "s" : "") + "." };
    var list = B.giftable(st), worth = 0, given = {};
    list.forEach(function (r) { if (worth >= 15) return; var u = Math.min(Math.floor(r.avail / r.unit.size + 1e-6), Math.ceil((15 - worth) / Math.max(0.5, r.price))); if (u < 1) return; take(st, r.p, u * r.unit.size); worth += u * r.price; given[r.p.name] = { u: u, unit: r.unit.name }; });
    if (worth <= 0) return { ok: false, reason: "Nothing extra to give right now (the family's share comes first)." };
    b.giftDay = st.time.day; bumpRep(st, D.rep.gift); b.totals.gifts = (b.totals.gifts || 0) + worth;
    if (_.rng(st) < 0.65) { var f = D.giftFavors[Math.floor(_.rng(st) * D.giftFavors.length)]; b.favors.push({ day: st.time.day + rint(st, 2, 6), id: f.id }); }
    return { ok: true, worth: worth, text: soldText(given) };
  };
  function favor(st, f, evs) {
    var b = B.ensure(st);
    if (f.mood) st.household.members.forEach(function (m) { _.mood(st, m, f.mood); });
    if (f.help) { var left = f.help; st.tasks.filter(function (t) { return !t.done && t.type !== "market" && t.type !== "deliver"; }).forEach(function (t) { var d = Math.min(t.left - 1, left); if (d > 0) { t.left -= d; left -= d; } }); }
    if (f.item) L.addPantry(st, { item: f.item, name: "Eggs (from the neighbors)", bucket: "eggs", qty: f.qty, price: D.bucketPrice.eggs, keep: D.keepProducts.eggs, home: false });
    if (f.tool) { st.tools = st.tools || {}; if (st.tools[f.tool]) return; st.tools[f.tool] = "lent"; b.lent = { k: f.tool, until: st.time.day + 120 }; }
    if (f.rep) bumpRep(st, f.rep);
    if (f.xp) { var m = L.person(st, st.controlled) || st.household.members[0]; m.xp[f.xp] = (m.xp[f.xp] || 0) + 40; }
    _.ev(evs, { t: "toast", type: "good", msg: f.msg, key: "favor" });
  }

  // ---------- who goes to market or on deliveries ----------
  function free(st, m, from, to) {
    if (!m || m.age === "child" || (m.sickUntil && L.abs(st) < m.sickUntil)) return false;
    if (m.daysOff && m.daysOff.indexOf(st.time.day) >= 0) return false;
    if (m.hired) { var sh = D.shifts[m.hired.shift] || D.shifts.day; return m.hired.days.indexOf(L.weekday(st)) >= 0 && sh.start <= from && (sh.end >= to || sh.end < sh.start); }
    var jw = L.jobWindow(st, m); return !(jw && jw[0] < to && jw[1] > from);
  }
  function pickSeller(st, t, pref, from, to) {
    var ids = [t && t.assignTo, pref].filter(Boolean);
    for (var i = 0; i < ids.length; i++) { var m = L.person(st, ids[i]); if (free(st, m, from, to)) return m; }
    var all = L.allPeople(st).filter(function (m) { return free(st, m, from, to); });
    all.sort(function (a, c) { return ((a.id === st.controlled) - (c.id === st.controlled)) || (((c.xp && c.xp.sales) || 0) - ((a.xp && a.xp.sales) || 0)); });
    return all[0] || null;
  }
  function trip(st, kind) { var b = B.ensure(st); if (b.truck) return 0; st.money -= D.truck.rentDay; _.addStat(st, "fees", D.truck.rentDay); return D.truck.rentDay; }
  L.on("mode", function (st, m, min) {
    var b = st.biz; if (!b) return undefined;
    var go = [b.mkt, b.del].filter(function (x) { return x && x.day === st.time.day && x.who === m.id && min >= x.from && min < x.to; });
    return go.length ? "offsite" : undefined;
  });
  L.on("canClaim", function (st, m, t) { if (t.type === "market" || t.type === "deliver") return false; return undefined; });
  function house(st) { return st.objects.find(function (o) { return o.type === "house"; }) || st.objects[0]; }
  function token(st, type) { var t = st.tasks.find(function (x) { return x.type === type && !x.done && x.day === st.time.day; }); return t || L.addTask(st, type, house(st), 1, { unique: true }); }
  function finishToken(st, type) { st.tasks.forEach(function (t) { if (t.type === type && !t.done) t.done = true; }); }

  B.marketOpen = function (st) { var mo = month(st), r = CH.market.months; return mo >= r[0] && mo <= r[1]; };
  B.marketReady = function (st) { return hasAll(st, ["market", "insurance"]) && B.marketOpen(st) && B.ensure(st).market.going; };

  // ---------- hourly: stand restock, market day, deliveries, CSA packing ----------
  L.on("gen", function (st) {
    var b = B.ensure(st), min = st.time.min, wd = L.weekday(st), evs = pend(st);
    if (min >= 1440 - 60) return;
    var hr = Math.floor(min / 60);
    // farm stand: someone restocks it each morning when there's something to sell
    if (hr === 7) st.objects.forEach(function (o) {
      if (o.type !== "farmstand") return; if (st.weather && st.weather.high != null && st.weather.high < CH.stand.closedBelowF) return;
      if (B.forSale(st, "stand").length) L.addTask(st, "stand", o, 15);
    });
    if (hr === 18 && b.standDay === st.time.day) {
      var wx = st.weather && st.weather.rain ? 0.6 : 1, mo = month(st), seas = mo >= 5 && mo <= 10 ? 1 : 0.5;
      var n = Math.round(rint(st, CH.stand.visitors[0], CH.stand.visitors[1]) * repF(st) * wx * seas);
      var r = shoppers(st, "stand", n); b.last.stand = { day: st.time.day, money: r.money, stolen: r.stolen, text: soldText(r.sold) };
      if (r.units) evs.push({ t: "toast", type: "good", msg: "Farm stand: " + money(r.money) + " in the honor box today (" + soldText(r.sold) + ")" + (r.stolen > 0.5 ? ". The box came up " + money(r.stolen) + " short." : "."), key: "stand" });
    }
    // Saturday farmers market
    var M = CH.market, mFrom = M.start - M.travelMin, mTo = M.end + M.travelMin;
    if (wd === M.day && B.marketReady(st)) {
      if (hr === 5) token(st, "market");
      if (hr === Math.floor(mFrom / 60) && !(b.mkt && b.mkt.day === st.time.day)) {
        var t = token(st, "market"), seller = pickSeller(st, t, b.market.who, mFrom, mTo), stock = B.forSale(st, "market");
        if (!stock.length) { finishToken(st, "market"); evs.push({ t: "toast", type: "info", msg: "Nothing marked to sell, so nobody went to the market today.", key: "mkt" }); }
        else if (!seller) { finishToken(st, "market"); bumpRep(st, -2); evs.push({ t: "toast", type: "warn", msg: "Nobody was free to run the market stall today.", key: "mkt" }); }
        else { var rent = trip(st); st.money -= M.boothFee; _.addStat(st, "fees", M.boothFee); b.mkt = { day: st.time.day, who: seller.id, from: hr * 60, to: mTo + 20, cost: rent + M.boothFee }; t.by = seller.id; evs.push(seller.id === st.controlled ? { t: "toast", type: "info", msg: "Market day! You loaded the " + (b.truck ? "truck" : "rented van") + ". Tap to run the stall yourself (better sales), or let it run.", key: "mkt", action: "runStall" } : { t: "toast", type: "info", msg: seller.name + " loaded the " + (b.truck ? "truck" : "rented van") + " and headed to the farmers market.", key: "mkt" }); }
      }
      if (b.mkt && b.mkt.day === st.time.day && !b.mkt.done && min >= M.end + M.travelMin) {
        var sm = L.person(st, b.mkt.who), w2 = st.weather && st.weather.rain ? 0.6 : 1, lv = sm ? Math.max(0, D.skillLevels.indexOf(L.levelOf((sm.xp && sm.xp.sales) || 0))) : 0, nn = Math.round(rint(st, M.visitors[0], M.visitors[1]) * repF(st) * w2 * (1 + 0.1 * lv) * (1 + 0.25 * (b.mkt.hands || 0))); if (b.mkt.hands) bumpRep(st, 2 * b.mkt.hands);
        var rr = shoppers(st, "market", nn); b.mkt.done = true; finishToken(st, "market");
        if (sm) { sm.xp.sales = (sm.xp.sales || 0) + 60; if (rr.money > 150) _.mood(st, sm, "bigSale"); }
        b.last.market = { day: st.time.day, money: rr.money, cost: b.mkt.cost, text: soldText(rr.sold), who: sm ? sm.name : "" };
        evs.push({ t: "toast", type: rr.money > b.mkt.cost ? "good" : "info", msg: (sm ? sm.name : "The stall") + " is back from the market: " + money(rr.money) + " in sales (" + (soldText(rr.sold) || "slow day") + "), " + money(b.mkt.cost) + " in booth fee and travel.", key: "mkt" });
      }
    }
    // grocers and restaurants: deliveries on Wednesday mornings
    var W = CH.wholesale, accts = Object.keys(b.accounts).filter(function (k) { return b.accounts[k].on; });
    if (wd === W.day && accts.length) {
      if (hr === Math.floor(W.start / 60) - 1) token(st, "deliver");
      if (hr === Math.floor(W.start / 60) && !(b.del && b.del.day === st.time.day)) {
        var dt = token(st, "deliver"), ds = pickSeller(st, dt, b.deliverWho, W.start, W.end);
        if (!ds) { finishToken(st, "deliver"); accts.forEach(function (k) { miss(st, k, evs, "nobody was free to deliver"); }); }
        else { var dr = trip(st); b.del = { day: st.time.day, who: ds.id, from: W.start, to: W.end, cost: dr }; dt.by = ds.id; }
      }
      if (b.del && b.del.day === st.time.day && !b.del.done && min >= W.end) { b.del.done = true; finishToken(st, "deliver"); deliver(st, accts, evs); }
    }
    // CSA: boxes get packed Thursday morning in season
    var C = b.csa; if (C.members > 0 && wd === CH.csa.packDay && hr === 7 && B.csaWeek(st) >= 0) { var ct = L.addTask(st, "csa", house(st), C.members * CH.csa.packMinPerBox, { week: B.csaWeek(st) }); if (ct && b.csaWho) ct.assignTo = b.csaWho; }
  });

  // ---------- grocers and restaurants ----------
  B.accountOk = function (st) { return B.has(st, "business") && B.has(st, "insurance"); };
  B.sign = function (st, id) {
    var b = B.ensure(st), a = D.accounts.find(function (x) { return x.id === id; }); if (!a) return { ok: false };
    if (b.accounts[id] && b.accounts[id].on) { b.accounts[id].on = false; return { ok: true, on: false, name: a.name }; }
    if (!B.accountOk(st)) return { ok: false, reason: "Grocers and restaurants need a business license and liability insurance." };
    if (b.rep < 25) return { ok: false, reason: a.name + " wants to see a better reputation first (sell at the stand or market for a while)." };
    b.accounts[id] = { on: true, misses: 0, since: st.time.day }; return { ok: true, on: true, name: a.name };
  };
  function wants(a, p) { return a.wants.some(function (w) { return w === p.item || (w === "eggs" && p.bucket === "eggs") || (w === "herbs" && p.bucket === "herb"); }); }
  function miss(st, id, evs, why) {
    var b = B.ensure(st), ac = b.accounts[id], a = D.accounts.find(function (x) { return x.id === id; }); ac.misses++; bumpRep(st, D.rep.missedDelivery);
    if (ac.misses >= CH.wholesale.dropAfterMisses) { ac.on = false; evs.push({ t: "toast", type: "bad", msg: a.name + " dropped you after too many short or missed deliveries.", key: "drop" + id }); }
    else evs.push({ t: "toast", type: "warn", msg: a.name + "'s order came up short (" + why + ").", key: "miss" + id });
  }
  function deliver(st, ids, evs) {
    var total = 0, parts = [];
    ids.forEach(function (id) {
      var a = D.accounts.find(function (x) { return x.id === id; }), want = rint(st, a.lbWeek[0], a.lbWeek[1]), got = 0, v = 0;
      B.forSale(st, "wholesale").filter(function (r) { return wants(a, r.p); }).forEach(function (r) {
        if (got >= want) return; var lbPer = r.p.bucket === "eggs" ? 1 / 8 : 1, q = Math.min(r.avail, (want - got) / lbPer); if (q <= 0) return;
        take(st, r.p, q); got += q * lbPer; v += q / r.unit.size * r.price;
      });
      if (v > 0) { credit(st, "wholesale", v); total += v; parts.push(a.name + " " + money(v)); }
      if (got < want * 0.5) miss(st, id, evs, Math.round(got) + " of " + want + " lb"); else { B.ensure(st).accounts[id].misses = 0; bumpRep(st, 0.5); }
    });
    var b = B.ensure(st), who = L.person(st, b.del && b.del.who); if (who) who.xp.sales = (who.xp.sales || 0) + 30;
    b.last.wholesale = { day: st.time.day, money: total, text: parts.join(", ") };
    if (total > 0) evs.push({ t: "toast", type: "good", msg: "Deliveries done: " + parts.join(", ") + ".", key: "deliv" });
  }

  // ---------- CSA ----------
  function csaStart(st) { var p = CH.csa.start.split("-"); return L.doy(st) - Math.floor((new Date(year(st), +p[0] - 1, +p[1]) - new Date(year(st), 0, 0)) / 864e5); }
  B.csaWeek = function (st) { var d = csaStart(st); if (d < 0) return -1; var w = Math.floor(d / 7); return w < CH.csa.weeks ? w : -1; };
  B.csaSignupOpen = function (st) { var mo = month(st), r = CH.csa.signupMonths; return mo >= r[0] && mo <= r[1]; };
  B.setCsaTarget = function (st, n) {
    var b = B.ensure(st); if (!B.has(st, "business")) return { ok: false, reason: "A CSA needs a business license." };
    b.csa.target = Math.max(0, Math.min(D.csaMax, n)); return { ok: true, target: b.csa.target };
  };
  B.csaShare = function () { return CH.csa.boxValue * CH.csa.weeks; };
  L.on("done", function (st, t, m, o, evs) {
    if (t.type === "stand") { B.ensure(st).standDay = st.time.day; if (m) m.xp.sales = (m.xp.sales || 0) + 5; return; }
    if (t.type !== "csa") return;
    var b = B.ensure(st), C = b.csa, need = C.members * CH.csa.boxValue, v = 0;
    B.forSale(st, "csa", false).forEach(function (r) { if (v >= need) return; var u = Math.min(Math.floor(r.avail / r.unit.size + 1e-6), Math.ceil((need - v) / Math.max(0.5, r.price))); if (u < 1) return; take(st, r.p, u * r.unit.size); v += u * r.price; });
    var frac = need ? v / need : 1; C.lastFill = frac;
    if (m) m.xp.sales = (m.xp.sales || 0) + 20;
    if (frac < 0.7) { C.short++; bumpRep(st, -3); _.ev(evs, { t: "toast", type: "warn", msg: "CSA boxes went out light this week (about " + Math.round(frac * 100) + "% of a full box). Members notice.", key: "csa" }); }
    else { bumpRep(st, 0.6); _.ev(evs, { t: "toast", type: "good", msg: C.members + " CSA boxes packed and picked up (week " + (t.week + 1) + " of " + CH.csa.weeks + ").", key: "csa" }); }
  });

  // ---------- daily: licenses, CSA sign-ups, favors, loans ----------
  L.on("daily", function (st, evs) {
    var b = B.ensure(st), y = year(st), d = L.date(st);
    if (d.getMonth() === 0 && d.getDate() === 1) {
      b.lastTotals = b.totals; b.totals = {};
      var renewed = 0; Object.keys(b.lic).forEach(function (k) { if (b.lic[k] === y - 1 && b.autoRenew) { b.lic[k] = y; renewed += D.licenses[k].cost; } });
      if (renewed) { st.money -= renewed; _.addStat(st, "fees", renewed); _.ev(evs, { t: "toast", type: "info", msg: "Licenses and insurance renewed for " + y + ": " + money(renewed) + ".", key: "renew" }); }
      var C = b.csa, keep = C.members ? Math.round(C.members * (C.short > 2 ? 0.45 : 0.75)) : 0;
      if (C.year !== y) { C.year = y; C.short = 0; C.members = B.has(st, "business") ? keep : 0; if (C.members) { credit(st, "csa", C.members * B.csaShare()); _.ev(evs, { t: "toast", type: "good", msg: C.members + " CSA members renewed for " + y + " (" + money(C.members * B.csaShare()) + " paid up front).", key: "csaRenew" }); } }
    }
    var Cc = b.csa;
    if (Cc.year !== y) { Cc.year = y; Cc.members = 0; Cc.short = 0; }
    if (B.csaSignupOpen(st) && Cc.members < Cc.target && B.has(st, "business") && _.rng(st) < 0.15 + b.rep / 150) {
      Cc.members++; credit(st, "csa", B.csaShare());
      _.ev(evs, { t: "log", msg: "New CSA member signed up (" + Cc.members + " of " + Cc.target + "), " + money(B.csaShare()) + " for the season." });
    }
    b.favors = b.favors.filter(function (f) { if (f.day > st.time.day) return true; var fv = D.giftFavors.find(function (x) { return x.id === f.id; }); if (fv) favor(st, fv, evs); return false; });
    if (b.lent && st.time.day >= b.lent.until) { if (st.tools && st.tools[b.lent.k] === "lent") { delete st.tools[b.lent.k]; _.ev(evs, { t: "log", msg: "You returned the neighbor's " + D.gear.tools[b.lent.k].name.toLowerCase() + "." }); } b.lent = null; }
    // reputation drifts back toward middling when you're not selling
    if (b.rep > 40 && !(b.last.stand && st.time.day - b.last.stand.day < 14) && !(b.last.market && st.time.day - b.last.market.day < 14)) b.rep -= 0.05;
  });
  B.repLabel = function (r) { return r >= 80 ? "beloved" : r >= 60 ? "well known" : r >= 40 ? "getting known" : r >= 20 ? "new around here" : "shaky"; };
  return B;
})();
if (typeof module !== "undefined") module.exports = Business;
