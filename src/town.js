// ================= FARM BUDDY TOWN =================
// Neighbors as real people (friendship, visits, requests, and what each one does for you),
// the county fair every August (enter your best, win ribbons), and a family that grows up:
// kids become teens and adults, and at 18 they decide whether to stay and farm.
var Town = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var T = {}, _ = L._, FA = D.fair, GU = D.growUp;
  function pend(st) { return st._pendingEvs || (st._pendingEvs = []); }
  function year(st) { return L.date(st).getFullYear(); }
  function md(st) { var d = L.date(st), m = d.getMonth() + 1, x = d.getDate(); return (m < 10 ? "0" : "") + m + "-" + (x < 10 ? "0" : "") + x; }
  T.ensure = function (st) {
    var t = st.town = st.town || {}; t.nb = t.nb || {}; t.ribbons = t.ribbons || []; t.fair = t.fair || { year: null, entries: {} };
    D.neighbors.forEach(function (n) { if (!t.nb[n.id]) t.nb[n.id] = { f: 5, last: -99 }; });
    // ages: everyone gets a birth year once, from their life stage
    st.household.members.forEach(function (m) { if (m.ageY == null) { m.ageY = GU.startAges[m.age] || 35; m.bday = Math.floor(_.rng(st) * 365); } });
    return t;
  };
  L.on("ensure", function (st) { T.ensure(st); });
  T.tier = function (f) { var out = D.friendTiers[0][1]; D.friendTiers.forEach(function (x) { if (f >= x[0]) out = x[1]; }); return out; };
  T.friend = function (st, id) { return T.ensure(st).nb[id].f; };
  function bump(st, id, d) { var n = T.ensure(st).nb[id]; n.f = Math.max(0, Math.min(100, n.f + d)); }
  T.likes = function (n, p) { return n.likes.some(function (k) { return k === p.item || k === p.crop || (k === "meat" && p.bucket === "meat") || (k === "eggs" && p.bucket === "eggs"); }); };
  // ---------- gifts to one neighbor ----------
  T.giftable = function (st) { return st.pantry.filter(function (p) { return p.home && p.qty > 0 && (!p.safety || p.safety === "safe") && (p.bucket !== "goods" || p.item !== "woolLb"); }); };
  T.gift = function (st, nid, pid) {
    var n = D.neighbors.find(function (x) { return x.id === nid; }), rec = T.ensure(st).nb[nid], p = st.pantry.find(function (x) { return x.id === pid; });
    if (!n || !p) return { ok: false, reason: "That's gone" };
    if (st.time.day - rec.last < 3) return { ok: false, reason: "You just saw " + n.name.split(" ")[0] + ". Give it a few days." };
    var u = p.bucket === "eggs" ? 12 : p.contN ? p.qty / Math.max(1, p.contN) : Math.min(3, p.qty), q = Math.min(p.qty, u);
    var f = p.qty > 0 ? (p.qty - q) / p.qty : 0; p.vol = (p.vol || 0) * f; if (p.contN) p.contN = Math.round(p.contN * f); p.qty -= q; st.pantry = st.pantry.filter(function (x) { return x.qty > 1e-6; });
    var liked = T.likes(n, p), d = (liked ? 10 : 5) + ((p.quality || 80) >= 90 ? 2 : 0); bump(st, nid, d); rec.last = st.time.day;
    st.household.members.forEach(function (m) { _.mood(st, m, "neighborly"); });
    if (st.biz) st.biz.rep = Math.min(100, st.biz.rep + 1);
    return { ok: true, liked: liked, name: n.name, tier: T.tier(rec.f) };
  };
  // ---------- daily: visits, requests, perks, birthdays, the fair ----------
  L.on("daily", function (st, evs) {
    var t = T.ensure(st), d = L.date(st), today = md(st), y = year(st);
    // a neighbor stops by now and then, sometimes asking a small favor
    if (_.rng(st) < D.visitChance) {
      var n = D.neighbors[Math.floor(_.rng(st) * D.neighbors.length)], req = D.requests[Math.floor(_.rng(st) * D.requests.length)];
      t.request = { id: n.id, bucket: req.bucket, qty: req.qty, day: st.time.day };
      _.ev(evs, { t: "toast", type: "info", msg: n.name.split(" ")[0] + " stopped by: \"" + req.text + "\"", key: "req", action: "townHelp" });
    }
    if (t.request && st.time.day - t.request.day > 2) t.request = null;
    // perks from friends
    D.neighbors.forEach(function (n) {
      var f = t.nb[n.id].f;
      if (n.perk === "buyer" && f >= 40 && L.weekday(st) === 2) { var eggs = st.pantry.filter(function (p) { return p.home && p.bucket === "eggs" && (!p.safety || p.safety === "safe"); }), have = eggs.reduce(function (a, p) { return a + p.qty; }, 0); if (have >= 36) { var take = 24; eggs.forEach(function (p) { var q = Math.min(p.qty, take); p.qty -= q; take -= q; }); st.pantry = st.pantry.filter(function (p) { return p.qty > 1e-6; }); var v = 24 / 12 * 4; st.money += v; _.addStat(st, "sales", v); _.ev(evs, { t: "log", msg: n.name.split(" ")[0] + " picked up two dozen eggs for the restaurant (" + S.fmt.money(v) + ")." }); } }
      if (n.perk === "help" && f >= 70 && L.weekday(st) === 6 && st.tasks.filter(function (x) { return !x.done && x.day < st.time.day; }).length >= 4) { var left = 180; st.tasks.forEach(function (x) { if (x.done || left <= 0 || x.type === "market" || x.type === "deliver" || x.type === "fish") return; var c = Math.min(x.left - 1, left); if (c > 0) { x.left -= c; left -= c; } }); _.ev(evs, { t: "toast", type: "good", msg: "The Brooks teens came over and pitched in on the chores you were behind on.", key: "help" }); }
      if (n.perk === "tools" && f >= 40 && st.tools && !st.toolBoost && d.getDate() === 1 && (d.getMonth() === 2 || d.getMonth() === 7)) { st.toolBoost = { until: st.time.day + 120, v: 0.1 }; _.ev(evs, { t: "log", msg: "Pete sharpened all your garden tools, free." }); }
      if (n.perk === "pie" && f >= 40 && _.rng(st) < 0.02) { st.household.members.forEach(function (m) { _.mood(st, m, "neighborly"); }); if (st.biz) st.biz.rep = Math.min(100, st.biz.rep + 2); _.ev(evs, { t: "log", msg: "June brought a pie and has been bragging about your farm all over town." }); }
      if (f > 20 && st.time.day - t.nb[n.id].last > 45 && _.rng(st) < 0.05) t.nb[n.id].f -= 1; // friendships need tending
    });
    // birthdays and growing up
    var doy = L.doy(st);
    st.household.members.slice().forEach(function (m) {
      if (m.bday !== doy) return; m.ageY++; _.mood(st, m, "birthday");
      var was = m.age; if (m.ageY >= GU.elder) m.age = "elder"; else if (m.ageY >= GU.adult) m.age = "adult"; else if (m.ageY >= GU.teen) m.age = "teen";
      _.ev(evs, { t: "toast", type: "good", msg: "Happy birthday, " + m.name + "! " + m.ageY + " today." + (was !== m.age ? " " + m.name + " is " + (m.age === "teen" ? "a teenager now" : m.age === "adult" ? "grown up now" : "slowing down a little") + "." : ""), key: "bday" + m.id });
      if (was === "teen" && m.age === "adult") { st.inbox = st.inbox || []; st.inbox.push({ id: "i" + (st.nextId++), kind: "grownup", who: m.id, day: st.time.day, msg: m.name + " just turned 18. Stay and farm with the family, or head off to college or a job?" }); }
      if (was === "child" && m.age === "teen") { m.farms = true; m.farmHours = Math.max(m.farmHours || 0, 6); }
    });
    // the county fair: judging day
    if (today === FA.judge && t.fair.year === y) judge(st, evs);
    if (today === FA.start && t.fair.year !== y) { t.fair = { year: y, entries: {} }; _.ev(evs, { t: "toast", type: "info", msg: "The county fair opens this week! Enter your best by the 16th: vegetables, fruit, canned goods, eggs, honey and handcrafts.", key: "fair", action: "townFair" }); }
  });
  // grown-up decision
  var origResolve = L.resolveInbox;
  L.resolveInbox = function (st, id, choice) {
    var it = (st.inbox || []).find(function (x) { return x.id === id; }); if (!it || it.kind !== "grownup") return origResolve(st, id, choice);
    var m = L.person(st, it.who), evs = []; st.inbox = st.inbox.filter(function (x) { return x !== it; }); if (!m) return { evs: evs };
    if (choice === "stay") { m.farms = true; m.farmHours = Math.max(m.farmHours || 0, 15); m.job = { hours: 20, wage: 15, commuteMin: 20, commuteCostWk: 20, workCostWk: 10 }; _.ev(evs, { t: "toast", type: "good", msg: m.name + " is staying on the farm (with a part-time job in town).", key: "grown" }); }
    else { st.household.members = st.household.members.filter(function (x) { return x !== m; }); T.ensure(st).away = (T.ensure(st).away || []).concat([{ name: m.name, left: st.time.day }]); _.ev(evs, { t: "toast", type: "info", msg: m.name + " packed up and headed out into the world. They'll be home for the holidays.", key: "grown" }); }
    return { evs: evs };
  };
  // ---------- the fair ----------
  T.fairOpen = function (st) { var v = md(st), t = T.ensure(st); return v >= FA.start && v < FA.judge && t.fair.year === year(st); };
  T.eligible = function (st, cls) {
    var c = FA.classes.find(function (x) { return x.id === cls; });
    return st.pantry.filter(function (p) { return p.home && p.qty > 0 && (!p.safety || p.safety === "safe") && (!c.bucket || c.bucket.indexOf(p.bucket) >= 0) && (!c.forms || c.forms.indexOf(p.form) >= 0) && (!c.item || c.item.indexOf(p.item) >= 0); });
  };
  T.enter = function (st, cls, pid) {
    var t = T.ensure(st); if (!T.fairOpen(st)) return { ok: false, reason: "The fair runs in mid-August" };
    if (t.fair.entries[cls]) return { ok: false, reason: "You already entered that class" };
    var p = st.pantry.find(function (x) { return x.id === pid; }); if (!p) return { ok: false, reason: "That's gone" };
    st.money -= FA.entryFee; _.addStat(st, "fees", FA.entryFee);
    var skill = 0; st.household.members.forEach(function (m) { skill = Math.max(skill, (m.xp.gardening || 0) + (m.xp.preserving || 0) + (m.xp.animalcare || 0)); });
    t.fair.entries[cls] = { name: p.name, q: p.quality || 80, skill: skill };
    return { ok: true };
  };
  function judge(st, evs) {
    var t = T.ensure(st), won = [];
    Object.keys(t.fair.entries).forEach(function (cls) {
      var e = t.fair.entries[cls], score = e.q + Math.min(8, Math.log(1 + e.skill / 500) * 3) + (_.rng(st) - 0.5) * 14;
      var place = score >= 96 ? "blue" : score >= 89 ? "red" : score >= 82 ? "white" : null; e.place = place;
      if (place) { var c = FA.classes.find(function (x) { return x.id === cls; }); t.ribbons.push({ year: t.fair.year, cls: c.name, place: place, what: e.name }); st.money += FA.prizes[place]; _.addStat(st, "sales", FA.prizes[place]); if (st.biz) st.biz.rep = Math.min(100, st.biz.rep + FA.rep[place]); won.push(place + " ribbon for " + e.name.toLowerCase()); }
    });
    if (won.length) { st.household.members.forEach(function (m) { _.mood(st, m, "ribbon"); }); st.decorBonus = (st.decorBonus || 0) + won.length * 0.5; }
    if (Object.keys(t.fair.entries).length) _.ev(evs, { t: "toast", type: won.length ? "good" : "info", msg: won.length ? "County fair results: " + won.join(", ") + "!" : "No ribbons this year at the fair. The judges said to come back next year.", key: "fairres" });
  }
  // ---------- helping with a neighbor's request ----------
  T.help = function (st) {
    var t = T.ensure(st), r = t.request; if (!r) return { ok: false, reason: "Nobody's asking right now" };
    var list = st.pantry.filter(function (p) { return p.bucket === r.bucket && p.qty > 0 && (!p.safety || p.safety === "safe"); }), have = list.reduce(function (a, p) { return a + p.qty; }, 0);
    if (have < r.qty) return { ok: false, reason: "You don't have enough to spare right now" };
    var want = r.qty; list.forEach(function (p) { var q = Math.min(p.qty, want); p.qty -= q; want -= q; }); st.pantry = st.pantry.filter(function (p) { return p.qty > 1e-6; });
    bump(st, r.id, 12); t.request = null; var n = D.neighbors.find(function (x) { return x.id === r.id; });
    st.household.members.forEach(function (m) { _.mood(st, m, "visitFriend"); });
    return { ok: true, name: n.name };
  };
  T.hayDiscount = function (st) { return T.friend(st, "earl") >= 40 ? 0.8 : 1; };
  var F = isNode ? global.Farmwork : window.Farmwork;
  if (F && F.hayPrice) { var origHay = F.hayPrice; F.hayPrice = function (st) { return origHay(st) * (st.town ? T.hayDiscount(st) : 1); }; }
  return T;
})();
if (typeof module !== "undefined") module.exports = Town;
// ================= FARM PETS =================
// A farm dog that follows you and keeps predators back, and a barn cat that keeps mice out of the feed.
var Pets = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, D = isNode ? global.FB_DATA : window.FB_DATA, _ = L._, PD = D.pets;
  var P = {};
  P.ensure = function (st) { st.pets = st.pets || {}; return st.pets; };
  P.adopt = function (st, kind, name, color) {
    var p = P.ensure(st), d = PD[kind]; if (!d) return { ok: false }; if (p[kind]) return { ok: false, reason: "You already have a " + d.name.toLowerCase() };
    var nm = name || d.names[Math.floor(_.rng(st) * d.names.length)], col = color != null ? color : Math.floor(_.rng(st) * d.colors.length);
    p[kind] = { name: nm, color: col, since: st.time.day, petted: -1 }; st.money -= d.adopt; _.addStat(st, "fees", d.adopt);
    return { ok: true, name: nm };
  };
  P.pet = function (st, m, kind) { var p = P.ensure(st)[kind]; if (!p) return { ok: false }; if (p.petted === st.time.day) return { ok: true, msg: p.name + " is happy you came back." }; p.petted = st.time.day; _.mood(st, m, "petTime"); return { ok: true, msg: kind === "dog" ? p.name + " wags all over." : p.name + " purrs and headbutts your hand." }; };
  L.on("daily", function (st, evs) {
    var p = P.ensure(st), cost = 0;
    Object.keys(p).forEach(function (k) { var d = PD[k]; cost += d.foodDay; if ((st.time.day - p[k].since) % 365 === 364) cost += d.vetYear; });
    if (cost) { st.money -= cost; _.addStat(st, "feed", cost); }
    if (Object.keys(p).length) st.household.members.forEach(function (m) { if (_.rng(st) < 0.3) _.mood(st, m, "petTime"); });
    // mice: no cat, and now and then they get into the feed
    var feedy = st.objects.some(function (o) { return o.animals && Object.keys(o.animals).some(function (k) { return o.animals[k] && D.animals[k] && D.animals[k].feedLbDay; }); });
    if (!p.cat && feedy && _.rng(st) < D.mice.chance / 7) { var loss = D.mice.loss[0] + Math.floor(_.rng(st) * (D.mice.loss[1] - D.mice.loss[0])); st.money -= loss; _.addStat(st, "feed", loss); _.ev(evs, { t: "toast", type: "warn", msg: D.mice.msg + " Lost about $" + loss + ". A barn cat would help.", key: "mice" }); }
  });
  // the dog counts as half a guardian dog against the predators a guardian dog stops
  var Th = isNode ? global.Threats : window.Threats;
  if (Th && Th.defense) { var orig = Th.defense; Th.defense = function (st, o, pr) { var m = orig(st, o, pr), Df = D.defenses; if (st.pets && st.pets.dog && Df.lgd.vs.indexOf(pr.id) >= 0 && !st.objects.some(function (q) { return q.animals && q.animals.lgd > 0; })) m *= (1 + Df.lgd.mult) / 2; return m; }; }
  return P;
})();
if (typeof module !== "undefined") module.exports.Pets = Pets;
