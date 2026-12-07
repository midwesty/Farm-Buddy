// ================= FARM BUDDY PASTIMES =================
// Fun things (a piano, game table, fire pit, swing set, hammock...) and projects (build a bookshelf,
// sew a quilt, make soap, cut deadfall for firewood...). Fun lifts morale; projects make things
// you keep, sell or save money on. Winter is project season, but they work any time.
var Pastimes = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var P = {}, _ = L._, A = D.acts;
  Object.assign(L.TASK_PRI, { project: 9 });
  function pend(st) { return st._pendingEvs || (st._pendingEvs = []); }
  function it(o) { return D.items[o.type] || {}; }
  // ---------- fun ----------
  P.funItems = function (st) { return st.objects.filter(function (o) { var i = it(o); return i.act && i.act !== "project" && (o.in || i.outFun); }); };
  var origNear = L.homeActionNear;
  L.homeActionNear = function (st, x, z, reach) {
    var best = origNear(st, x, z, reach), bd = best ? best.dist : (reach || 6);
    st.objects.forEach(function (o) {
      var i = it(o); if (!i.act || !(o.in || i.outFun || i.station)) return;
      var f = S.footprint(o), dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1), d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = { kind: i.act, obj: o, dist: d }; }
    });
    return best;
  };
  var origLabel = L.actionLabel;
  L.actionLabel = function (st, kind) { return A[kind] && kind !== "relax" ? A[kind].label : origLabel(st, kind); };
  P.canFun = function (st, m, kind) {
    var a = A[kind]; if (!a) return { ok: false, reason: "Nothing to do here" };
    if (a.evening && (st.time.min < 960 && st.time.min > 300)) return { ok: false, reason: "The fire pit is for evenings" };
    if (a.evening && st.weather && st.weather.rain) return { ok: false, reason: "Too wet for a fire tonight" };
    if (a.wood && L.wood(st).split < a.wood) return { ok: false, reason: "No split firewood for the fire pit" };
    return { ok: true };
  };
  P.doFun = function (st, m, kind) {
    var a = A[kind], c = P.canFun(st, m, kind); if (!c.ok) return c;
    if (a.wood) { var piles = st.objects.filter(function (o) { return o.type === "woodpile" && o.split > 0; }), need = a.wood; piles.forEach(function (o) { var t = Math.min(o.split, need); o.split -= t; need -= t; }); }
    m.relaxUntil = L.abs(st) + 60; m.freeMin = (m.freeMin || 0) + 30; _.mood(st, m, a.mood);
    if (kind === "music") L.allPeople(st).forEach(function (p) { if (p !== m && p.where === "in" && p.mode !== "sleep") _.mood(st, p, "music"); });
    return { ok: true, msg: m.name + " " + a.msg + ". Morale goes up." };
  };
  // free time on autopilot: people use what's around
  L.on("gen", function (st) {
    var min = st.time.min; if (min < 960 || min > 1200) return;
    var fun = P.funItems(st); if (!fun.length) return;
    st.household.members.forEach(function (m) {
      if (m.mode !== "free" || m.funDay === st.time.day || _.rng(st) > 0.5) return;
      var opts = fun.map(function (o) { return it(o).act; }).filter(function (k) { var a = A[k]; return P.canFun(st, m, k).ok && (!a.kids || m.age === "child" || m.age === "teen") && (!(st.weather && st.weather.rain) || st.objects.some(function (o) { return o.in && it(o).act === k; })); });
      if (!opts.length) return; var k = opts[Math.floor(_.rng(st) * opts.length)]; m.funDay = st.time.day; _.mood(st, m, A[k].mood);
    });
  });
  // outdoor fun, a homemade quilt and handmade furniture make the place nicer to live
  var origHome = L.homeScore;
  L.homeScore = function (st) {
    var base = origHome(st), out = {}; st.objects.forEach(function (o) { var i = it(o); if (i.outFun) out[i.act + o.type] = 1; });
    st._home = Math.max(10, Math.min(98, base + Math.min(6, Object.keys(out).length * 2) + Math.min(6, st.decorBonus || 0)));
    return st._home;
  };

  // ---------- projects ----------
  function stationFor(st, pr) {
    if (!pr.station) return st.objects.find(function (o) { return o.type === "house"; });
    if (pr.station === "kitchen") return st.objects.find(function (o) { return o.in && (o.type === "range" || o.type === "counter"); }) || null;
    return st.objects.find(function (o) { return it(o).station === pr.station; }) || null;
  }
  P.stationName = { wood: "a workbench or workshop", craft: "a sewing and craft table", kitchen: "a stove in the kitchen" };
  function needsOk(st, pr) {
    var n = pr.needs; if (!n) return { ok: true };
    if (n.obj) return st.objects.some(function (o) { return o.type === n.obj; }) ? { ok: true } : { ok: false, reason: "Needs " + n.name };
    var have = st.pantry.filter(function (p) { return (p.item === n.item || p.item === n.alt) && p.home; }).reduce(function (a, p) { return a + p.qty; }, 0);
    return have >= n.qty ? { ok: true } : { ok: false, reason: "Needs " + n.name + " (you have " + Math.round(have * 10) / 10 + ")" };
  }
  P.check = function (st, id) {
    var pr = D.projects.find(function (x) { return x.id === id; }); if (!pr) return { ok: false, reason: "Unknown project" };
    var o = stationFor(st, pr); if (!o) return { ok: false, reason: "Needs " + P.stationName[pr.station] };
    var n = needsOk(st, pr); if (!n.ok) return n;
    return { ok: true, pr: pr, obj: o };
  };
  P.cost = function (st, pr) { return pr.id === "candles" && st.objects.some(function (o) { return o.type === "beehive" && o.animals && o.animals.bee > 0; }) ? 0 : pr.cost; };
  P.start = function (st, id, who) {
    var c = P.check(st, id); if (!c.ok) return c; var pr = c.pr;
    var t = L.addTask(st, "project", c.obj, pr.hrs * 60, { unique: true, project: pr.id }); if (!t) return { ok: false, reason: "Couldn't start that" };
    var cost = P.cost(st, pr); if (cost) { st.money -= cost; _.addStat(st, "fees", cost); }
    if (pr.needs && pr.needs.item) { var want = pr.needs.qty; st.pantry.forEach(function (p) { if (want <= 0 || !p.home || (p.item !== pr.needs.item && p.item !== pr.needs.alt)) return; var q = Math.min(p.qty, want); p.qty -= q; want -= q; }); st.pantry = st.pantry.filter(function (p) { return p.qty > 1e-6; }); }
    if (who) { t.assignTo = who; var m = L.person(st, who); if (m) L.queueTask(st, m, t); }
    return { ok: true, task: t, cost: cost };
  };
  P.active = function (st) { return st.tasks.filter(function (t) { return t.type === "project" && !t.done; }); };
  L.on("canClaim", function (st, m, t) { if (t.type === "project" && t.assignTo && t.assignTo !== m.id) return false; if (t.type === "project" && m.age === "child") { var pr = D.projects.find(function (x) { return x.id === t.project; }); if (pr && (pr.station === "wood" || pr.outdoor || pr.station === "kitchen")) return false; } return undefined; });
  L.on("done", function (st, t, m, o, evs) {
    if (t.type !== "project") return; var pr = D.projects.find(function (x) { return x.id === t.project; }); if (!pr) return; var r = pr.reward || {}, got = [];
    if (m) { m.xp[pr.skill] = (m.xp[pr.skill] || 0) + pr.hrs * 30; _.mood(st, m, "madeSomething"); }
    if (r.xp && m) { m.xp[pr.skill] = (m.xp[pr.skill] || 0) + r.xp; }
    if (r.save) { _.addStat(st, "saved", r.save); got.push("saved about " + S.fmt.money(r.save)); }
    if (r.decor || r.comfort) st.decorBonus = (st.decorBonus || 0) + (r.decor || 0) + (r.comfort || 0);
    if (r.goods) { L.addPantry(st, { item: r.goods.item, name: r.goods.name, bucket: "goods", qty: r.goods.qty, price: r.goods.price, keep: 99999, home: true, loc: "dry", cuft: 0.2 * r.goods.qty }, evs); got.push(r.goods.qty + " " + r.goods.name.toLowerCase() + " to keep, give or sell"); }
    if (r.toolBoost) { st.toolBoost = { until: st.time.day + r.days, v: r.toolBoost }; got.push("garden work goes faster this season"); }
    if (r.wood) { var wp = st.objects.find(function (x) { return x.type === "woodpile"; }); if (wp) { wp.unsplit = (wp.unsplit || 0) + r.wood; got.push(r.wood + " cord of wood to split"); } }
    if (r.seedOff) { st.seedSaveOff = r.seedOff; got.push("next seed order costs less"); }
    _.ev(evs, { t: "toast", type: "good", msg: (m ? m.name : "Someone") + " finished: " + pr.name.toLowerCase() + (got.length ? " (" + got.join(", ") + ")" : "") + ".", key: "proj" });
  });
  L.on("eff", function (st, m, t) { var b = st.toolBoost; if (b && b.until > st.time.day && (t.type === "weed" || t.type === "plant" || t.type === "harvest")) return 1 + b.v; return undefined; });
  var origOrder = L.seedOrder;
  L.seedOrder = function (st) { var so = origOrder(st), off = st.seedSaveOff || 0; if (off) { so.rows.forEach(function (r) { r.cost *= 1 - off; }); so.total *= 1 - off; so.saveOff = off; } return so; };
  var origOrderSeeds = L.orderSeeds;
  L.orderSeeds = function (st) { var r = origOrderSeeds(st); if (r.ok) st.seedSaveOff = 0; return r; };
  // in winter, suggest a project once a week when nobody has one going
  L.on("daily", function (st, evs) {
    var mo = L.date(st).getMonth(); if ((mo === 11 || mo <= 1) && L.weekday(st) === 6 && !P.active(st).length) _.ev(evs, { t: "toast", type: "info", msg: "Winter's a good time for projects: build, sew, make soap, cut firewood. Open the phone's Projects tab.", key: "projTip", action: "projectsTab" });
  });
  return P;
})();
if (typeof module !== "undefined") module.exports = Pastimes;
