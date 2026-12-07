// ================= FARM BUDDY KEEPING =================
// More ways to keep food: a home freeze dryer, a root cellar, and a smokehouse for cured meat.
// Adds three preserving methods (freezedry, cellar, smoke) on top of Sim.planBatch, and the
// root cellar as a new kind of storage space.
var Keeping = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var S = isNode ? require("./sim.js") : window.Sim, D = isNode ? global.FB_DATA : window.FB_DATA;
  var K = {}, FD = D.freezeDry, SM = D.smoke;
  function count(st, type) { return st.objects.filter(function (o) { return o.type === type && !o.broken; }).length; }
  // ---------- storage: the root cellar ----------
  var origStorage = S.storage;
  S.storage = function (st) {
    var cap = origStorage(st), c = 0; st.objects.forEach(function (o) { var it = D.items[o.type]; if (it && it.cellarCuft && !o.broken) c += it.cellarCuft; });
    cap.cellar = { cap: c, used: 0 }; (st.pantry || []).forEach(function (p) { if (p.loc === "cellar") cap.cellar.used += p.vol || 0; });
    return cap;
  };
  // ---------- which of the new methods fit a food ----------
  K.methodsFor = function (c) {
    var m = [];
    if (c.meat) { m.push("smoke"); m.push("freezedry"); return m; }
    if (c.dairy) return m;
    if (c.prepMin != null && c.cat !== "grain") m.push("freezedry");
    if (D.cellarKeep[c.id]) m.push("cellar");
    return m;
  };
  K.names = { freezedry: "Freeze-dry it", cellar: "Store in the root cellar", smoke: "Cure and smoke it" };
  // ---------- planning ----------
  var origPlan = S.planBatch;
  S.planBatch = function (st, crop, lbs, method, opts) {
    if (method !== "freezedry" && method !== "cellar" && method !== "smoke") return origPlan(st, crop, lbs, method, opts);
    opts = opts || {};
    var c = D.crops[crop] || (S.meatFood && S.meatFood(crop)); if (!c) return { ok: false, reason: "Unknown food" };
    var Kt = S.kitchen(st), kit = st.kit || {}, steps = [], missing = [], supplies = {}, power = 0, waitHrs = 0, out;
    var sf = { beginner: 1.4, novice: 1.2, competent: 1.05, expert: 0.9 }[opts.skill || "beginner"], prep = c.prepMin != null ? c.prepMin : 2;
    var washF = Kt.basins >= 2 ? 1 : Kt.basins === 1 ? 1.25 : 1.6;
    function step(name, min, why) { steps.push({ name: name, min: Math.max(1, Math.round(min * sf)), why: why }); }
    if (method === "freezedry") {
      var n = count(st, "freezedryer"); if (!n) missing.push("a freeze dryer");
      var per = D.items.freezedryer.fdLoadLb * Math.max(1, n), loads = Math.ceil(lbs / per);
      if (c.meat) step("Cook the meat through and cut it small", lbs * 3, "Freeze-dry meat cooked. Small pieces dry all the way through.");
      else { if (!Kt.basins) missing.push("a sink"); step("Wash", lbs * washF, "Clean before slicing."); step("Slice thin and even", lbs * prep * 1.1, "Thin pieces dry faster and more evenly."); }
      step("Spread on the trays and load " + loads + " batch" + (loads > 1 ? "es" : ""), lbs * 0.5, "Don't pile it up: air has to reach every piece.");
      waitHrs = loads * D.items.freezedryer.fdHrs; power = loads * D.items.freezedryer.kwh * S.climate(st).elec;
      var bags = Math.ceil(lbs / FD.lbPerBag); supplies.mylar = bags;
      if (S.supplyAvail(st, "mylar") < bags) missing.push((bags - S.supplyAvail(st, "mylar")) + " more " + D.supplies.mylar.name.toLowerCase());
      step("Check it's dry all the way through, then seal " + bags + " bag" + (bags > 1 ? "s" : "") + " with oxygen absorbers", bags * 2, FD.note);
      var y = FD.yield[c.meat ? "meat" : c.cat] || 0.12;
      out = { form: "freezedried", loc: "dry", keep: FD.keepDays, quality: 95, qty: lbs * y, cont: "mylar", contN: bags, priceMult: 1 / y };
      out.cuft = lbs * D.supplies.mylar.cuftPerLb;
    } else if (method === "cellar") {
      if (!count(st, "rootcellar")) missing.push("a root cellar");
      if (!D.cellarKeep[c.id]) return { ok: false, reason: c.name + " doesn't keep well in a root cellar" };
      step("Sort it: bruised or damaged ones get eaten first", lbs * 0.2, "One rotten potato spoils the bin. Only sound, unwashed produce goes in.");
      step("Pack in crates with damp sand or sawdust", lbs * 0.3, "Cold and damp keeps roots crisp. Apples go on a separate shelf: their gas makes potatoes sprout.");
      out = { form: "cellared", loc: "cellar", keep: D.cellarKeep[c.id], quality: 88, qty: lbs * 0.97, cuft: lbs * D.vol.cured };
    } else {
      if (!c.meat) return { ok: false, reason: "Only meat gets cured and smoked here" };
      if (!count(st, "smokehouse")) missing.push("a smokehouse");
      step("Mix the dry cure: salt, sugar and curing salt #1", 10, SM.note);
      step("Rub the cure in, bag it and refrigerate", lbs * 0.5 + 10, "The cure works its way in over about a week. Turn it every day or two.");
      step("Rinse, pat dry and let a tacky skin form", 30, "That skin (the pellicle) is what the smoke sticks to.");
      step("Smoke low and slow to 150°F inside", 40 + lbs * 0.2, "Keep the fire small and the smoke thin; check the meat temperature, not the clock.");
      waitHrs = SM.cureDays * 24 + 10; power = lbs * SM.suppliesPerLb + SM.suppliesBase;
      out = { form: "smoked", loc: "fridge", keep: SM.keepDays, quality: 94, qty: lbs * SM.yield };
      out.cuft = out.qty * D.vol.meat;
    }
    var active = steps.reduce(function (a, x) { return a + x.min; }, 0), cap = S.storage(st), room = cap[out.loc] ? cap[out.loc].cap - cap[out.loc].used : Infinity;
    out.label = S.batchLabel(c, method, out, opts);
    return { ok: !missing.length, missing: missing, steps: steps, activeMin: active, waitHrs: waitHrs, supplies: supplies, power: power, out: out, roomLeft: room, fits: out.cuft <= room + 1e-6, method: method, crop: crop, lbs: lbs };
  };
  var origLabel = S.batchLabel;
  S.batchLabel = function (c, method, out, opts) {
    var n = c.name.toLowerCase();
    if (method === "freezedry") return "Freeze-dried " + n;
    if (method === "cellar") return n.charAt(0).toUpperCase() + n.slice(1) + " (root cellar)";
    if (method === "smoke") return "Smoked " + n.replace(/^whole /, "").replace(/ carcass$/, "");
    return origLabel(c, method, out, opts);
  };
  return K;
})();
if (typeof module !== "undefined") module.exports = Keeping;
