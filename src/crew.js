// ================= FARM BUDDY CREW =================
// Hired help and how work gets handed out: standing orders, direct assignments, managers,
// shifts, payroll, a live-in farmhand, holidays and days off, and gear that saves chore time.
// Hired workers sit idle until someone (you or a manager) gives them work.
var Crew = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var C = {}, _ = L._, G = D.gear;
  function money(v) { return S.fmt.money(v); }
  function ensure(st) { st.crew = st.crew || []; st.orders = st.orders || []; st.managers = st.managers || []; st.tools = st.tools || {}; return st; }
  C.ensure = ensure;

  // ---------- holidays, breaks and days off ----------
  function nthWeekday(y, mo, wd, n) { var d = new Date(y, mo, 1), c = 0; while (true) { if (d.getDay() === wd && ++c === n) return d.getDate(); d.setDate(d.getDate() + 1); } }
  function lastWeekday(y, mo, wd) { var d = new Date(y, mo + 1, 0); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); return d.getDate(); }
  C.holidaysOn = function (date) {
    var y = date.getFullYear(), mo = date.getMonth(), d = date.getDate(), out = [];
    if (mo === 0 && d === 1) out.push("newyear");
    if (mo === 0 && d === nthWeekday(y, 0, 1, 3)) out.push("mlk");
    if (mo === 1 && d === nthWeekday(y, 1, 1, 3)) out.push("presidents");
    if (mo === 4 && d === lastWeekday(y, 4, 1)) out.push("memorial");
    if (mo === 6 && d === 4) out.push("july4");
    if (mo === 8 && d === nthWeekday(y, 8, 1, 1)) out.push("labor");
    var tg = nthWeekday(y, 10, 4, 4); if (mo === 10 && d === tg) out.push("thanksgiving"); if (mo === 10 && d === tg + 1) out.push("thanksgivingFri");
    if (mo === 11 && d === 24) out.push("christmasEve"); if (mo === 11 && d === 25) out.push("christmas");
    return out;
  };
  function md(date) { var m = date.getMonth() + 1, d = date.getDate(); return (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d; }
  function inRange(v, a, b) { return a <= b ? v >= a && v <= b : v >= a || v <= b; }
  C.schoolBreak = function (date) {
    var v = md(date); if (D.holidays.schoolBreaks.some(function (r) { return inRange(v, r[0], r[1]); })) return true;
    var sb = nthWeekday(date.getFullYear(), 2, 1, 3); return date.getMonth() === 2 && date.getDate() >= sb && date.getDate() < sb + 5;
  };
  L.offDay = function (st, m, kind) {
    if (m.daysOff && m.daysOff.indexOf(st.time.day) >= 0) return true;
    var date = L.date(st), hs = C.holidaysOn(date);
    if (kind === "job") return hs.some(function (h) { return D.holidays.job.indexOf(h) >= 0; });
    return hs.some(function (h) { return D.holidays.school.indexOf(h) >= 0; }) || C.schoolBreak(date);
  };
  C.dayOff = function (st, m, day) {
    m.daysOff = m.daysOff || []; var yr = L.date(st).getFullYear(); if (m.vacYear !== yr) { m.vacYear = yr; m.vacUsed = 0; }
    if (m.daysOff.indexOf(day) >= 0) return { ok: false, reason: "Already off that day" };
    if (m.vacUsed >= D.vacationDays) return { ok: false, reason: m.name + " has used all " + D.vacationDays + " vacation days this year" };
    m.daysOff.push(day); m.vacUsed++; return { ok: true, left: D.vacationDays - m.vacUsed };
  };
  C.upcomingHolidays = function (st, n) {
    var out = [], d = L.date(st); for (var i = 0; i < 120 && out.length < (n || 4); i++) { var hs = C.holidaysOn(d); hs.forEach(function (h) { out.push({ id: h, name: D.holidays.names[h], date: new Date(d), job: D.holidays.job.indexOf(h) >= 0 }); }); d.setDate(d.getDate() + 1); }
    return out;
  };

  // ---------- shifts ----------
  function onShift(st, m) {
    var h = m.hired; if (!h) return false; var sh = D.shifts[h.shift] || D.shifts.day, min = st.time.min, wd = L.weekday(st);
    if (m.daysOff && m.daysOff.indexOf(st.time.day) >= 0) return false;
    if (sh.start < sh.end) return min >= sh.start && min < sh.end && h.days.indexOf(wd) >= 0;
    if (min >= sh.start) return h.days.indexOf(wd) >= 0; // overnight: belongs to the day it started
    return min < sh.end && h.days.indexOf((wd + 6) % 7) >= 0;
  }
  C.onShift = onShift;
  function mealTime(min) { return (min >= 420 && min < 440) || (min >= 720 && min < 745) || (min >= 1080 && min < 1120); }
  L.on("mode", function (st, m, min) {
    if (!m.hired) return undefined;
    var on = onShift(st, m);
    if (m.hired.kind === "livein") {
      if (on) return "farm";
      if (min >= 1320 || min < 360) return "sleep";
      if (mealTime(min)) return "meal";
      return "free";
    }
    if (!on) { if (m.where === "away") { m.needs.fed = Math.max(m.needs.fed, 80); m.needs.rested = Math.max(m.needs.rested, 85); } return "offsite"; }
    if (min === 720 || (D.shifts[m.hired.shift] && min === (D.shifts[m.hired.shift].start + 240) % 1440)) m.needs.fed = Math.min(100, m.needs.fed + 35); // a packed lunch
    return "farm";
  });

  // ---------- who may take which job ----------
  function orderFits(o, t) { return o.types.indexOf(t.type) >= 0 && (!o.objIds || !o.objIds.length || o.objIds.indexOf(t.objId) >= 0); }
  C.ordersFor = function (st, id) { return ensure(st).orders.filter(function (o) { return o.who === id; }); };
  function isManager(st, m) { return ensure(st).managers.indexOf(m.id) >= 0; }
  C.isManager = isManager;
  function backlog(st) { return st.tasks.filter(function (t) { return !t.done && t.day < st.time.day; }).length; }
  C.backlog = backlog;
  L.on("canClaim", function (st, m, t) {
    if (t.assignTo && t.assignTo !== m.id) return false; // handed to someone else
    if (!m.hired) return true;
    if (t.assignTo === m.id) return true;
    if (C.ordersFor(st, m.id).some(function (o) { return orderFits(o, t); })) return true;
    if (isManager(st, m) && backlog(st) >= D.manager.behind) return true; // the manager jumps in when things fall behind
    return false; // hired help waits to be given work
  });
  C.assign = function (st, taskId, who) { var t = st.tasks.find(function (x) { return x.id === taskId; }); if (!t) return false; t.assignTo = who || null; if (t.by && t.by !== who) t.by = null; return true; };
  C.addOrder = function (st, who, types, objIds) { ensure(st); var o = { id: "o" + (st.nextId++), who: who, types: types.slice(), objIds: (objIds || []).slice() }; st.orders.push(o); return o; };
  C.removeOrder = function (st, id) { st.orders = st.orders.filter(function (o) { return o.id !== id; }); };

  // ---------- managers ----------
  C.capacity = function (st, m) { var lv = D.skillLevels.indexOf(L.levelOf((m.xp && m.xp.management) || 0)); return Math.round(D.manager.base + D.manager.perLevel * Math.max(0, lv)); };
  C.maxManagers = function (st) { return 1 + Math.floor(ensure(st).crew.length / 6); };
  C.setManager = function (st, id) {
    ensure(st); var i = st.managers.indexOf(id);
    if (i >= 0) { st.managers.splice(i, 1); return { ok: true, on: false }; }
    if (st.managers.length >= C.maxManagers(st)) return { ok: false, reason: "One manager for now. A crew of 6 or more can use another." };
    st.managers.push(id); return { ok: true, on: true };
  };
  function available(st, m) { return m.mode !== "sleep" && m.mode !== "offsite" && m.mode !== "job" && m.mode !== "school" && m.where !== "away" && !(m.sickUntil && L.abs(st) < m.sickUntil); }
  // every hour, managers hand open work to idle hired help, up to what they can keep track of
  L.on("gen", function (st) {
    ensure(st); if (!st.crew.length) return;
    var open = st.tasks.filter(function (t) { return !t.done && !t.by && !t.assignTo; });
    var idle = st.crew.filter(function (w) { return onShift(st, w) && !w.task && !isManager(st, w) && !st.tasks.some(function (t) { return !t.done && (t.assignTo === w.id || C.ordersFor(st, w.id).some(function (o) { return orderFits(o, t); })); }); });
    st.managers.forEach(function (mid) {
      var mg = L.person(st, mid); if (!mg || !available(st, mg)) return;
      var cap = C.capacity(st, mg), handled = 0;
      idle.slice().forEach(function (w) {
        if (handled >= cap) return;
        var t = open.filter(function (x) { return L.taskAllowed(st, w, x) && !x.assignTo; }).sort(function (a, b) { return (a.day - b.day) || 0; })[0]; if (!t) return;
        t.assignTo = w.id; handled++; idle.splice(idle.indexOf(w), 1);
        mg.xp = mg.xp || {}; mg.xp.management = (mg.xp.management || 0) + 3;
      });
    });
    // nobody's managing: mention idle hired help once a day
    if (st.time.min >= 540 && st.time.min < 600) idle.forEach(function (w) { if (w.idleNote === st.time.day) return; w.idleNote = st.time.day; (st._pendingEvs = st._pendingEvs || []).push({ t: "toast", type: "warn", msg: w.name + " is on the clock with nothing assigned. Give them work in the phone, or name a manager.", key: "idle" + w.id, action: "phoneJobs" }); });
  });

  // ---------- gear and tools: time saved ----------
  function group(sp) { return D.animals[sp] ? D.animals[sp].group : ""; }
  L.on("eff", function (st, m, t) {
    var mult = 1, tl = st.tools || {}, kid = m.age === "child";
    Object.keys(tl).forEach(function (k) { var g = G.tools[k]; if (!tl[k] || !g || !g.mult || !g.mult[t.type]) return; if (g.machine && kid) return; mult *= g.mult[t.type]; });
    var o = S.getObj(st, t.objId), up = (o && o.gear) || {};
    if (t.type === "feed") { if (up.waterer) mult *= G.pen.waterer.feedMult; if (up.hayfeeder) mult *= G.pen.hayfeeder.feedMult; if (up.autofeeder && st.time.day % G.pen.autofeeder.feedEvery !== 0) mult *= 0.15; }
    if (t.type === "eggs" && up.rollaway) mult *= G.pen.rollaway.eggMult;
    if (t.type === "milk" && up.milker) mult *= G.pen.milker.milkMult;
    // working outdoors at night without yard lights is slow going
    var min = st.time.min; if (m.hired && m.hired.shift === "night" && (min >= 1260 || min < 360) && !tl.yardlights && t.type !== "preserve" && t.type !== "startseeds") mult *= 2;
    return mult === 1 ? undefined : 1 / mult;
  });
  L.on("skipTask", function (st, type, o) { if (type === "ice" && o && o.gear && o.gear.heatedwater) return true; return undefined; });
  C.penGear = function (o) {
    var gs = Object.keys(o.animals || {}).filter(function (k) { return o.animals[k]; }).map(group), out = ["waterer", "heatedwater", "autofeeder"];
    if (gs.indexOf("poultry") >= 0) out.push("rollaway");
    if (Object.keys(o.animals || {}).some(function (k) { return (D.feed.grazers || []).indexOf(k) >= 0 && o.animals[k]; })) out.push("hayfeeder");
    if (Object.keys(o.animals || {}).some(function (k) { return D.animals[k] && D.animals[k].products && D.animals[k].products.milkGal && o.animals[k]; })) out.push("milker");
    return out;
  };
  C.buyPenGear = function (st, o, k) { var g = G.pen[k]; if (!g) return { ok: false }; o.gear = o.gear || {}; if (o.gear[k]) return { ok: false, reason: "Already have it" }; o.gear[k] = true; st.money -= g.cost; _.addStat(st, "fees", g.cost); return { ok: true, cost: g.cost, name: g.name }; };
  C.buySprinkler = function (st, o) { if (o.drip) return { ok: false, reason: "This bed already waters itself" }; o.drip = true; o.gear = o.gear || {}; o.gear.sprinkler = true; st.money -= G.bed.sprinkler.cost; _.addStat(st, "fees", G.bed.sprinkler.cost); return { ok: true, cost: G.bed.sprinkler.cost }; };
  C.buyTool = function (st, k) { var g = G.tools[k]; ensure(st); if (!g || st.tools[k]) return { ok: false, reason: "Already have it" }; st.tools[k] = true; st.money -= g.cost; _.addStat(st, "fees", g.cost); return { ok: true, cost: g.cost, name: g.name }; };

  // ---------- hiring ----------
  var SK = ["gardening", "animalcare", "preserving", "management"];
  function wageFor(xp) { var lv = 0; SK.forEach(function (k) { lv = Math.max(lv, D.skillLevels.indexOf(L.levelOf(xp[k] || 0))); }); return Math.min(D.wages.max, D.wages.base + D.wages.perSkill * lv); }
  C.candidates = function (st) {
    ensure(st);
    if (!st.candidates || st.time.day - st.candidates.day >= D.refreshDays) {
      var used = {}; L.allPeople(st).forEach(function (p) { used[p.name] = 1; }); var list = [];
      for (var i = 0; i < D.candidates; i++) {
        var pool = D.hireNames.filter(function (n) { return !used[n]; }), name = pool[Math.floor(_.rng(st) * pool.length)] || "Sam"; used[name] = 1;
        var xp = {}; SK.forEach(function (k) { var r = _.rng(st); xp[k] = r < 0.4 ? 0 : r < 0.75 ? D.xpLevels[D.skillLevels[1]] + 5 : r < 0.93 ? D.xpLevels[D.skillLevels[2]] + 5 : D.xpLevels[D.skillLevels[3]] + 5; });
        var traits = D.traits.filter(function () { return _.rng(st) < 0.12; }).slice(0, 2).map(function (t) { return t.id; });
        list.push({ id: "c" + (st.nextId++), name: name, xp: xp, traits: traits, wage: wageFor(xp), look: { skin: Math.floor(_.rng(st) * 6), hair: Math.floor(_.rng(st) * 7), shirt: Math.floor(_.rng(st) * 7), pants: Math.floor(_.rng(st) * 5), hat: _.rng(st) < 0.5 ? "cap" : "none" } });
      }
      st.candidates = { day: st.time.day, list: list };
    }
    return st.candidates.list;
  };
  C.bedsFree = function (st) {
    var sleeps = 0; st.objects.forEach(function (o) { if (o.in || D.items[o.type].cabin) sleeps += D.items[o.type].sleeps || 0; });
    var people = st.household.members.length + ensure(st).crew.filter(function (w) { return w.hired.kind === "livein"; }).length;
    return sleeps - people;
  };
  C.hire = function (st, candId, kind, shift, days) {
    ensure(st); var c = (st.candidates && st.candidates.list || []).find(function (x) { return x.id === candId; }); if (!c) return { ok: false, reason: "They took another job" };
    if (kind === "livein" && C.bedsFree(st) < 1) return { ok: false, reason: "A live-in farmhand needs a free bed: another bed in the house, or a farmhand cabin." };
    var m = S.newMember(st, { name: c.name, age: "adult", farms: false, job: null, traits: c.traits, look: c.look });
    m.xp = Object.assign({}, c.xp); m.autopilot = true;
    m.hired = { kind: kind, shift: shift || "day", days: days || [1, 2, 3, 4, 5], wage: kind === "livein" ? Math.round(c.wage * D.payroll.liveInShare * 100) / 100 : c.wage, since: st.time.day, weekHrs: 0 };
    L.ensurePerson(st, m); m.pos = Object.assign({}, L.streetPoint(st)); m.where = kind === "livein" ? "out" : "away";
    st.crew.push(m); st.candidates.list = st.candidates.list.filter(function (x) { return x !== c; });
    return { ok: true, m: m };
  };
  C.letGo = function (st, id) {
    ensure(st); var m = st.crew.find(function (w) { return w.id === id; }); if (!m) return { ok: false };
    st.crew = st.crew.filter(function (w) { return w !== m; }); st.orders = st.orders.filter(function (o) { return o.who !== id; }); st.managers = st.managers.filter(function (x) { return x !== id; });
    st.tasks.forEach(function (t) { if (t.assignTo === id) t.assignTo = null; if (t.by === id) t.by = null; });
    return { ok: true, name: m.name };
  };
  C.hourlyCost = function (st, w) { var sh = D.shifts[w.hired.shift] || {}; return w.hired.wage * (1 + (sh.bonus || 0)) * (1 + D.payroll.extra) + (isManager(st, w) ? D.wages.managerBonus : 0); };

  // ---------- payroll, morale and quitting, every day ----------
  L.on("daily", function (st, evs) {
    ensure(st); var yday = st.time.day - 1, wdY = (L.weekday(st) + 6) % 7;
    st.crew.slice().forEach(function (w) {
      var h = w.hired, sh = D.shifts[h.shift] || D.shifts.day, worked = h.days.indexOf(wdY) >= 0 && !(w.daysOff && w.daysOff.indexOf(yday) >= 0);
      if (worked) h.weekHrs = (h.weekHrs || 0) + ((sh.end - sh.start + 1440) % 1440) / 60 - 0.5;
      // quitting when morale stays low
      if (w.needs.morale < D.quitMorale) w.lowDays = (w.lowDays || 0) + 1; else w.lowDays = 0;
      if (w.lowDays >= D.quitDays) { C.letGo(st, w.id); _.ev(evs, { t: "toast", type: "bad", msg: w.name + " quit. Morale had been low for days (long hours, nothing to do, or a cramped place to live).", key: "quit" + w.id }); }
    });
    if (L.weekday(st) === D.payroll.payDay) {
      var total = 0; st.crew.forEach(function (w) { var h = w.hired, hrs = h.weekHrs || 0, reg = Math.min(hrs, D.payroll.overtimeAfter), ot = Math.max(0, hrs - D.payroll.overtimeAfter); total += (reg + ot * D.payroll.overtimeMult) * C.hourlyCost(st, w); h.lastPay = Math.round((reg + ot * D.payroll.overtimeMult) * C.hourlyCost(st, w)); h.weekHrs = 0; });
      if (total > 0) { st.money -= total; _.addStat(st, "payroll", total); _.ev(evs, { t: "toast", type: "info", msg: "Payday: " + money(total) + " for the crew (wages plus about 10% for payroll taxes and insurance).", key: "payday" }); }
    }
  });
  // live-in help counts toward who the house has to hold
  var origHome = L.homeScore;
  L.homeScore = function (st) { var li = (st.crew || []).filter(function (w) { return w.hired.kind === "livein"; }); if (!li.length) return origHome(st); var mem = st.household.members; st.household.members = mem.concat(li); try { return origHome(st); } finally { st.household.members = mem; } };
  return C;
})();
if (typeof module !== "undefined") module.exports = Crew;
