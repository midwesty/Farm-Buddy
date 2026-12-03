// ================= FARM BUDDY THREATS =================
// Animal health and sickness, the vet, old age; predators and defenses; crop pests and fixes;
// people catching a bug. Settings decide whether animals can die, and how often trouble comes.
var Threats = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim, Herd = isNode ? require("./animals.js") : window.Herd;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var T = {}, _ = L._;
  function on(st, k) { return !st.settings || st.settings[k] !== false; }
  function mult(st) { return D.threat[(st.settings && st.settings.threat) || "normal"] || 1; }
  function group(sp) { return D.animals[sp] ? D.animals[sp].group : ""; }
  function ill(sp) { return D.illnesses[D.illnessGroup[group(sp)]] || null; }
  function pick(st, list, wk) { var tot = list.reduce(function (s, x) { return s + (wk ? wk(x) : 1); }, 0), r = _.rng(st) * tot; for (var i = 0; i < list.length; i++) { r -= wk ? wk(list[i]) : 1; if (r <= 0) return list[i]; } return list[list.length - 1]; }
  T.deathsOn = function (st) { return on(st, "animalDeath"); };

  // ---------- losing an animal ----------
  function lose(st, o, h, why, evs) {
    Herd.remove(st, o, h);
    st.household.members.forEach(function (m) { _.mood(st, m, h.pet ? "lostPet" : "lostAnimal"); });
    st.inbox = st.inbox.filter(function (i) { return i.animalId !== h.id; });
    _.ev(evs, { t: "toast", type: "bad", msg: h.name + " died (" + why + ")." + (h.pet ? " Everyone's taking it hard." : ""), key: "died" + h.id });
    _.ev(evs, { t: "log", msg: h.name + " the " + Herd.kindName(h.sp) + " died: " + why + "." });
    _.ev(evs, { t: "obj", id: o.id });
  }

  // ---------- health and sickness, every day ----------
  L.on("daily", function (st, evs) {
    var Hh = D.health, m0 = mult(st), wet = st.weather && st.weather.rain;
    st.objects.forEach(function (o) {
      if (!o.herd || !o.herd.length) return; o.a = o.a || {};
      var cap = D.items[o.type].cap, crowd = o.herd.length > cap, dirty = o.a.beddingDay != null && st.time.day - o.a.beddingDay > Hh.dirtyBeddingDays;
      o.herd.slice().forEach(function (h) {
        if (h.health == null) h.health = 100;
        var dh = o.a.wasFed === false ? -Hh.unfedHit : 3; if (o.a.thirsty) dh -= 5; if (dirty) dh -= 1.5; if (crowd) dh -= Hh.crowdHit;
        if (h.sick) dh -= h.sick.treated ? 0 : 4;
        h.health = Math.max(0, Math.min(100, h.health + dh));
        var b = Herd.breedInfo(h.sp), ageD = st.time.day - h.born;
        // old age
        if (b && ageD > b.lifeYrs * 365 && T.deathsOn(st) && _.rng(st) < Hh.oldAgeDie) { lose(st, o, h, "old age, after a good long life", evs); return; }
        // getting sick
        var list = ill(h.sp);
        if (list && !h.sick) {
          var cand = list.filter(function (x) { return x.id !== "mastitis" || (h.lact && (h.lact.missed || 0) > 0) || _.rng(st) < 0.2; });
          var p = Hh.sickBase * m0 * (1 + (100 - h.health) / 30) * (dirty ? 1.5 : 1) * (crowd ? 1.5 : 1) * (Herd.isYoung(st, h) ? 1.3 : 1);
          if (cand.length && _.rng(st) < p) {
            var x = pick(st, cand, function (q) { return q.w * (wet && q.wet ? q.wet : 1); });
            h.sick = { id: x.id, since: st.time.day, treated: null };
            var item = { id: "i" + (st.nextId++), kind: "sick", objId: o.id, animalId: h.id, illness: x.id, day: st.time.day, msg: h.name + " the " + Herd.noun(st, h) + " looks sick: " + x.name.toLowerCase() };
            st.inbox.push(item);
            _.ev(evs, { t: "inbox", item: item, msg: item.msg });
          }
        }
        // getting better, or worse
        if (h.sick) {
          var X = (list || []).find(function (q) { return q.id === h.sick.id; }) || { days: 7, die: 0, name: "illness" };
          var since = st.time.day - h.sick.since, need = h.sick.treated === "vet" ? X.days * 0.5 : h.sick.treated === "home" ? X.days : X.days * 2.5;
          if (h.sick.treated && since >= need) { h.sick = null; h.health = Math.min(100, h.health + 20); _.ev(evs, { t: "toast", type: "good", msg: h.name + " is feeling better.", key: "well" + h.id }); return; }
          if (!h.sick.treated) {
            if (T.deathsOn(st) && _.rng(st) < X.die * m0 * (h.health < 30 ? 2 : 1)) { lose(st, o, h, X.name.toLowerCase() + ", untreated", evs); return; }
            if (since >= need) { h.sick = null; h.health = Math.max(h.health, 40); _.ev(evs, { t: "toast", type: "info", msg: h.name + " pulled through on their own. Treating sooner is easier on them.", key: "well" + h.id }); }
          }
        }
      });
    });
    // people catch bugs too, mostly in winter, more when they're run down
    var mo = L.date(st).getMonth() + 1, P = D.peopleSick;
    st.household.members.forEach(function (m) {
      if (m.sickUntil && L.abs(st) < m.sickUntil) return;
      var p = (mo >= 11 || mo <= 3 ? P.winter : P.other) * (m.needs && m.needs.rested < 30 ? 2 : 1);
      if (_.rng(st) < p) { var d = P.days[0] + Math.floor(_.rng(st) * (P.days[1] - P.days[0] + 1)); m.sickUntil = L.abs(st) + d * 1440; _.mood(st, m, "fluBug"); _.ev(evs, { t: "toast", type: "warn", msg: m.name + " caught a bug that's going around and is resting in bed for " + d + " days.", key: "flu" + m.id }); }
    });
  });

  // ---------- treating a sick animal ----------
  T.illness = function (st, h) { if (!h || !h.sick) return null; return (ill(h.sp) || []).find(function (q) { return q.id === h.sick.id; }) || null; };
  T.treat = function (st, inboxId, how) {
    var it = st.inbox.find(function (x) { return x.id === inboxId; }); if (!it) return { ok: false };
    var f = Herd.find(st, it.animalId), evs = [];
    if (!f || !f.h.sick) { st.inbox = st.inbox.filter(function (x) { return x !== it; }); return { ok: true, evs: evs, msg: "Already better" }; }
    var X = T.illness(st, f.h);
    if (how === "vet") { var cost = D.health.vetVisit + (X ? X.vet - D.health.vetVisit * 0.5 : 60); cost = Math.round(Math.max(D.health.vetVisit, cost)); st.money -= cost; _.addStat(st, "fees", cost); f.h.sick.treated = "vet"; _.ev(evs, { t: "toast", type: "good", msg: "The vet came out and treated " + f.h.name + " (" + S.fmt.money(cost) + "). Should recover in about " + Math.ceil(X.days * 0.5) + " days.", key: "vet" }); }
    else if (how === "home") { st.money -= X.home.cost; _.addStat(st, "feed", X.home.cost); L.addTask(st, "treat", f.o, X.home.min, { animalId: f.h.id, unique: true }); _.ev(evs, { t: "toast", type: "info", msg: "Treating " + f.h.name + " at home: " + X.home.name.toLowerCase() + " (" + S.fmt.money(X.home.cost) + "). It's on the chore list.", key: "treat" }); }
    else if (how === "wait") { it.snooze = st.time.day + 2; return { ok: true, evs: evs, keep: true }; }
    st.inbox = st.inbox.filter(function (x) { return x !== it; });
    return { ok: true, evs: evs };
  };
  L.on("done", function (st, t, m, o, evs) {
    if (t.type === "treat") { var f = Herd.find(st, t.animalId); if (f && f.h.sick) { f.h.sick.treated = "home"; f.h.sick.since = Math.min(f.h.sick.since, st.time.day); } }
    if (t.type === "lockup" && o) { o.a = o.a || {}; o.a.lockedDay = st.time.day; }
    if (t.type === "pests" && o && o.g && o.g.pest) { var P = pestById(o.g.pest.id); var drop = P && (P.cat === "bird" || P.cat === "deer" || P.cat === "rabbit") ? 45 : P && P.cat === "aphid" ? 45 : 70; o.g.pest.lvl = Math.max(0, o.g.pest.lvl - drop); _.ev(evs, { t: "toast", type: "good", msg: m.name + " dealt with the " + (P ? P.name.toLowerCase() : "pests") + " on the " + D.crops[o.crop].name.toLowerCase(), key: "pests" + o.id }); }
  });

  // ---------- predators ----------
  function hasAnimal(st, sp) { return st.objects.some(function (o) { return o.animals && o.animals[sp] > 0; }); }
  function preyIn(st, o) {
    var p = {}; if (!o.animals) return p;
    Object.keys(o.animals).forEach(function (k) { if (!o.animals[k]) return; var g = group(k); if (g === "poultry") p.poultry = 1; if (g === "small") p.small = 1; if (g === "goat") p.goat = 1; if (g === "sheep") p.sheep = 1; if (g === "cattle") p.cattle = 1; if (g === "bees") p.bees = 1; });
    if (o.a && o.a.eggs && Object.keys(o.a.eggs).some(function (k) { return o.a.eggs[k] >= 1; })) p.eggs = 1;
    if ((o.herd || []).some(function (h) { return Herd.isYoung(st, h) && (group(h.sp) === "poultry" || group(h.sp) === "small"); })) p.young = 1;
    return p;
  }
  T.fenceType = function (st) { return (st.lot && st.lot.fence) || "wood"; };
  // how much a predator's odds are cut at this pen (1 = no protection)
  T.defense = function (st, o, pr) {
    var Df = D.defenses, m = 1, up = o.upg || {}, poultry = o.animals && Object.keys(o.animals).some(function (k) { return group(k) === "poultry" && o.animals[k]; });
    var locked = up.autodoor || (o.a && o.a.lockedDay === st.time.day - 1);
    if (pr.night && poultry && locked) m *= Df.locked.night;
    if (up.hw && Df.hw.vs.indexOf(pr.id) >= 0) m *= Df.hw.mult;
    if (up.cover && Df.cover.vs.indexOf(pr.id) >= 0) m *= Df.cover.mult;
    if (up.light && pr.night) m *= Df.light.mult;
    var fz = Df.fence[T.fenceType(st)]; if (fz && fz.vs.indexOf(pr.id) >= 0) m *= fz.mult;
    if (st.objects.some(function (q) { return q.type === "electricnet"; }) && Df.electricnet.vs.indexOf(pr.id) >= 0) m *= Df.electricnet.mult;
    if (hasAnimal(st, "lgd") && Df.lgd.vs.indexOf(pr.id) >= 0) m *= Df.lgd.mult;
    if (o.animals && (o.animals.llama || o.animals.donkey) && (o.animals.goatdairy || o.animals.goatmeat || o.animals.sheep) && Df.guardian.vs.indexOf(pr.id) >= 0) m *= Df.guardian.mult;
    if (o.animals && (o.animals.rooster || o.animals.guinea) && Df.alarm.vs.indexOf(pr.id) >= 0) m *= Df.alarm.mult;
    return m;
  };
  T.predatorsHere = function (st) { var s = st.location.state; return D.predators.filter(function (p) { return (!p.states || p.states.indexOf(s) >= 0) && (!p.notStates || p.notStates.indexOf(s) < 0); }); };
  L.on("daily", function (st, evs) {
    if (!on(st, "predators")) return;
    var mo = L.date(st).getMonth() + 1, season = mo >= 3 && mo <= 6 ? 1.3 : mo >= 11 || mo <= 1 ? 1.15 : 1, m0 = mult(st);
    var preds = T.predatorsHere(st);
    st.objects.forEach(function (o) {
      if (!o.animals) return; var prey = preyIn(st, o); if (!Object.keys(prey).length) return; o.a = o.a || {};
      preds.forEach(function (pr) {
        if (!pr.prey.some(function (k) { return prey[k]; })) return;
        if (pr.summer && (mo < 5 || mo > 9)) return;
        var p = pr.base * m0 * season * T.defense(st, o, pr);
        if (_.rng(st) >= p) return;
        var sc = o.a.scout || {};
        if (!sc[pr.id] || st.time.day - sc[pr.id] > 45) { // first, a warning sign
          sc[pr.id] = st.time.day; o.a.scout = sc;
          _.ev(evs, { t: "toast", type: "warn", msg: "Something's been around the " + D.items[o.type].name.toLowerCase() + ": " + pr.sign.toLowerCase() + ". " + pr.name + " will be back. Ideas: " + pr.fixes.join(", ") + ".", key: "scout" + pr.id });
          return;
        }
        attack(st, o, pr, prey, evs);
      });
    });
  });
  function attack(st, o, pr, prey, evs) {
    var when = pr.night ? "Last night" : "Today";
    if (pr.prey.indexOf("eggs") >= 0 && prey.eggs && (!prey.young || _.rng(st) < 0.6)) {
      var got = 0; Object.keys(o.a.eggs).forEach(function (k) { got += Math.floor(o.a.eggs[k]); o.a.eggs[k] = 0; });
      _.ev(evs, { t: "toast", type: "warn", msg: when + " " + pr.name.toLowerCase() + " got into the nest boxes and ate " + got + " egg" + (got > 1 ? "s" : "") + ". Ideas: " + pr.fixes.join(", ") + ".", key: "pred" + o.id });
      return;
    }
    if (pr.prey.indexOf("bees") >= 0 && prey.bees) {
      if (T.deathsOn(st)) { o.animals.bee = Math.max(0, (o.animals.bee || 1) - 1); _.ev(evs, { t: "toast", type: "bad", msg: when + " a bear tore open the beehive. The colony is gone. An electric fence keeps bears out.", key: "bear" }); _.ev(evs, { t: "obj", id: o.id }); }
      else _.ev(evs, { t: "toast", type: "warn", msg: when + " a bear knocked the beehive over and ate the honey. The bees will rebuild. An electric fence keeps bears out.", key: "bear" });
      return;
    }
    if (!o.herd || !o.herd.length) return;
    var targets = o.herd.filter(function (h) { var g = group(h.sp), yg = Herd.isYoung(st, h); return pr.prey.indexOf(g) >= 0 || (yg && pr.prey.indexOf("young") >= 0 && (g === "poultry" || g === "small")); });
    if (pr.small) targets = targets.filter(function (h) { return Herd.isYoung(st, h) || group(h.sp) === "poultry"; });
    if (!targets.length) return;
    var young = targets.filter(function (h) { return Herd.isYoung(st, h); }), v = young.length && _.rng(st) < 0.6 ? young[Math.floor(_.rng(st) * young.length)] : targets[Math.floor(_.rng(st) * targets.length)];
    if (T.deathsOn(st)) { lose(st, o, v, pr.name.toLowerCase() + " got " + (v.sex === "m" ? "him" : "her"), evs); _.ev(evs, { t: "toast", type: "bad", msg: when + " " + pr.name.toLowerCase() + " got " + v.name + ". Ideas: " + pr.fixes.join(", ") + ".", key: "pred" + o.id }); }
    else { v.health = Math.max(10, (v.health || 100) - 40); _.ev(evs, { t: "toast", type: "warn", msg: when + " " + pr.name.toLowerCase() + " went after " + v.name + ". She got away, shaken and hurt. Ideas: " + pr.fixes.join(", ") + ".", key: "pred" + o.id }); }
  }
  // lock-up chore at dusk for poultry and rabbits (unless there's an automatic door)
  L.on("gen", function (st) {
    var min = st.time.min;
    st.objects.forEach(function (o) {
      if (o.g && o.g.pest && o.g.pest.lvl >= 20 && min >= 420 && min < 1140) { var dm0 = S.dims(o); L.addTask(st, "pests", o, Math.min(60, 5 + dm0.w * dm0.d * 0.15)); }
      if (!o.animals || (o.upg && o.upg.autodoor)) return;
      var needs = Object.keys(o.animals).some(function (k) { var g = group(k); return o.animals[k] && (g === "poultry" || g === "small"); }) && o.type !== "broilertractor" && o.type !== "pond";
      if (needs && min >= 1140 && min < 1320 && (!o.a || o.a.lockDayGen !== st.time.day) && on(st, "predators")) { o.a = o.a || {}; o.a.lockDayGen = st.time.day; L.addTask(st, "lockup", o, 3); }
    });
  });
  T.upgrades = function (o) { var it = D.items[o.type]; if (!it || !it.houses) return []; var g = Object.keys(o.animals || {}).map(group); var out = ["light"]; if (g.indexOf("poultry") >= 0 || g.indexOf("small") >= 0) out = ["hw", "cover", "autodoor", "light"]; return out; };
  T.buyUpgrade = function (st, o, k) {
    var u = D.defenses[k]; if (!u || !u.cost) return { ok: false }; o.upg = o.upg || {}; if (o.upg[k]) return { ok: false, reason: "Already done" };
    o.upg[k] = true; st.money -= u.cost; _.addStat(st, "fees", u.cost); return { ok: true, cost: u.cost, name: u.name };
  };
  T.setFence = function (st, type) {
    var f = D.defenses.fence[type]; if (!f) return { ok: false }; var per = S.edgeLengths(st.lot.pts).reduce(function (a, b) { return a + b; }, 0), cost = Math.round((f.costFt || 0) * per);
    st.lot.fence = type; if (st.mode === "career" && cost) { st.money -= cost; _.addStat(st, "fees", cost); }
    return { ok: true, cost: cost, name: f.name };
  };
  T.fenceCost = function (st, type) { var f = D.defenses.fence[type], per = S.edgeLengths(st.lot.pts).reduce(function (a, b) { return a + b; }, 0); return Math.round(((f && f.costFt) || 0) * per); };

  // ---------- crop pests ----------
  function pestById(id) { return D.pests.find(function (p) { return p.id === id; }); }
  T.pestById = pestById;
  L.on("daily", function (st, evs) {
    if (!on(st, "pests")) return;
    var mo = L.date(st).getMonth() + 1, m0 = mult(st), wet = st.weather && st.weather.rain, hot = st.weather && st.weather.high > 85, yr = L.date(st).getFullYear();
    var ducks = st.objects.some(function (o) { return o.animals && o.animals.duck; }), fz = D.defenses.fence[T.fenceType(st)];
    st.objects.forEach(function (o) {
      var c = o.crop && D.crops[o.crop], g = o.g; if (!c || !g) return;
      var live = g.st === "growing" || g.st === "ready", fx = o.fix || {};
      if (!live) { g.pest = null; return; }
      if (g.pest) {
        var P = pestById(g.pest.id);
        if (!P || mo < P.months[0] || mo > P.months[1] || P.hosts.indexOf(o.crop) < 0) { g.pest = null; return; }
        var sprayed = fx.sprayUntil >= st.time.day && fx.sprayVs && fx.sprayVs.indexOf(P.cat) >= 0;
        g.pest.lvl = Math.min(100, g.pest.lvl + (sprayed ? -30 : P.grow * (hot ? 1.2 : 1) * (P.wet && wet ? 1.4 : 1)));
        if (g.pest.lvl <= 0) { g.pest = null; return; }
        if (g.pest.lvl > 25 && g.target) g.target *= 1 - 0.0025 * g.pest.lvl / 25 * (P.cat === "bird" || P.cat === "deer" ? 2 : 1);
        return;
      }
      var cands = D.pests.filter(function (P) { return P.hosts.indexOf(o.crop) >= 0 && mo >= P.months[0] && mo <= P.months[1] && (!P.whenReady || g.st === "ready"); });
      cands.forEach(function (P) {
        if (g.pest) return;
        var p = P.appear * m0;
        if (P.cover && fx.cover) p *= 0.05;
        if (P.net && fx.net) p *= 0.1;
        if (P.fence && fz && fz.vs.indexOf(P.fence) >= 0) p *= P.fence === "deer" ? (fz.deer || 1) : fz.mult;
        if (P.cat === "aphid" && st.ladybugs === yr) p *= 0.3;
        if (P.cat === "slug") { p *= wet ? 2 : 0.6; if (ducks) p *= 0.4; }
        if (P.cat === "caterpillar" && st.objects.some(function (q) { return q.animals && q.animals.guinea; })) p *= 0.7;
        if (_.rng(st) < p) {
          g.pest = { id: P.id, lvl: 12, since: st.time.day };
          _.ev(evs, { t: "toast", type: "warn", msg: P.name + " on the " + c.name.toLowerCase() + ": " + P.sign.toLowerCase() + ". " + P.fix, key: "pest" + o.id });
        }
      });
    });
  });
  T.bedFix = function (st, o, k) {
    var F = D.pestFixes[k]; if (!F) return { ok: false }; o.fix = o.fix || {};
    if (k === "cover" || k === "net") { if (o.fix[k]) { o.fix[k] = false; return { ok: true, off: true, name: F.name }; } o.fix[k] = true; }
    else if (k === "ladybugs") { st.ladybugs = L.date(st).getFullYear(); }
    else { o.fix.sprayUntil = st.time.day + F.days; o.fix.sprayVs = F.vs; if (o.g && o.g.pest) { var P = pestById(o.g.pest.id); if (P && F.vs.indexOf(P.cat) >= 0) o.g.pest.lvl = Math.max(0, o.g.pest.lvl - 50); } }
    if (st.mode === "career") { st.money -= F.cost; _.addStat(st, "fees", F.cost); }
    return { ok: true, cost: F.cost, name: F.name };
  };
  return T;
})();
if (typeof module !== "undefined") module.exports = Threats;
