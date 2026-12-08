// ================= FARM BUDDY HANDS-ON: OUTDOORS AND BARN =================
// Build 7c: fishing (pick a spot, wait for the bite, set the hook, reel with the right tension),
// splitting firewood (easy rounds, then wedge-and-maul the knotty ones) and milking by hand
// (find the rhythm). Same rules as the other hands-on jobs: no timers, one-button mode works.
(function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var H = isNode ? require("./handson.js") : window.Hands, L = isNode ? require("./life.js") : window.Life;
  var S = isNode ? require("./sim.js") : window.Sim, D = isNode ? global.FB_DATA : window.FB_DATA, _ = L._;
  function cells(list) { return list.map(function (x, i) { return Object.assign({ id: i, done: false }, x); }); }
  H.makeMore = function (st, t, rng) {
    var r = rng || function () { return _.rng(st); }, o = S.getObj(st, t.objId);
    if (t.type === "fish") {
      var min = st.time.min, dawn = (min >= 300 && min < 510) || (min >= 1080 && min < 1260), stocked = o && o.animals && o.animals.catfish > 0;
      var spots = [{ label: "Shady edge by the weeds" + (dawn ? "" : " (fish hide here midday)"), good: !dawn, sym: "🌿", color: "#4a7a4a" }, { label: "Open shallow water" + (dawn ? " (fish feed here at dawn and dusk)" : ""), good: dawn, sym: "≈", color: "#5f9ac0" }, { label: "The deep middle" + (stocked ? " (catfish like it deep)" : ""), good: !!stocked, sym: "◉", color: "#2f5a80" }, { label: "Right by the dock, where you stomped in", good: false, sym: "▭", color: "#9a7a5a" }];
      return { type: "fish", multi: true, title: "Go fishing", stages: [
        { kind: "pick", title: "Pick a spot", goal: "Where are the fish right now? Read the water.", cells: cells(spots) },
        { kind: "bite", title: "Wait for a bite", goal: "Watch the bobber. Set the hook when it dips, not before.", waits: 0, missed: 0, chance: 0.25 },
        { kind: "dial", reel: true, title: "Reel it in", goal: "Keep the line tight but not too tight. Too slack and it shakes loose; too hard and the line snaps.", lo: 4, hi: 7, v: 3, ok: 0, need: 5, drops: 0, rounds: 0 }
      ], si: 0, wrong: 0 };
    }
    if (t.type === "splitwood") {
      var logs = []; for (var i = 0; i < 8; i++) logs.push({ label: "Round with a check crack (splits easy)", good: true, color: "#b08655" });
      return { type: "splitwood", multi: true, title: "Split firewood", stages: [
        { kind: "tap", title: "Split the easy rounds", goal: "Aim for the cracks: they split with one good swing.", verb: "Split", cells: cells(logs) },
        { kind: "alt", title: "The knotty one", goal: "Knots don't split clean. Tap a wedge in, then drive it with the maul. Repeat.", opts: [["wedge", "Tap the wedge in"], ["swing", "Swing the maul"]], got: 0, need: 6, wrongMsg: "The wedge pops out: set it first" }
      ], si: 0, wrong: 0 };
    }
    if (t.type === "milk") {
      return { type: "milk", multi: true, title: "Milk by hand", stages: [
        { kind: "tap", title: "Get ready", goal: "Wash the udder, strip the first squirts into a cup and check them.", verb: "Prep", cells: cells([{ label: "Wash and dry the udder", good: true, color: "#f3ead8" }, { label: "Strip the first squirts and check for clots", good: true, color: "#f3ead8" }]) },
        { kind: "alt", title: "Find the rhythm", goal: "Close off the top of the teat with thumb and finger, then squeeze down with the rest of your hand. Top, down, top, down.", opts: [["top", "Pinch off the top"], ["down", "Squeeze down"]], got: 0, need: 14, wrongMsg: "She stamps a foot: top first, then down" }
      ], si: 0, wrong: 0 };
    }
    if (t.type === "market") {
      var B = st.biz, stock = B ? Business.forSale(st, "market") : [], st2 = [];
      if (!stock.length) return null;
      for (var k = 0; k < 4; k++) {
        var want = stock[Math.floor(r() * stock.length)], n = 1 + Math.floor(r() * 3), cost = Math.round(want.price * n * 4) / 4, paid = cost <= 5 ? 5 : cost <= 10 ? 10 : cost <= 20 ? 20 : 50, ch = Math.round((paid - cost) * 100) / 100;
        var others = stock.filter(function (x) { return x !== want; }).slice(0, 2);
        st2.push({ kind: "pick", title: "Customer " + (k + 1), goal: "\"I'd like " + n + " " + (want.unit.name === "lb" ? "lb of " : want.unit.name + (n > 1 && want.unit.name !== "dozen" ? "s" : "") + " of ") + want.p.name.toLowerCase() + ", please.\"", cells: cells([want].concat(others).map(function (x) { return { label: x.p.name + " (" + Business.unit(x.p).name + ")", good: x === want, sym: "🧺", color: "#d9c4a0" }; }).sort(function () { return r() - 0.5; })) });
        var fmt = function (v) { return "$" + v.toFixed(2); };
        st2.push({ kind: "pick", title: "Make change", goal: "That's " + fmt(cost) + ". They hand you " + fmt(paid) + ".", cells: cells([ch, ch + 1, Math.max(0, ch - 0.5)].map(function (v, i) { return { label: "Give back " + fmt(v), good: i === 0, sym: "$", color: "#9ac08a" }; }).sort(function () { return r() - 0.5; })) });
      }
      return { type: "market", multi: true, title: "Run the market stall", stages: st2, si: 0, wrong: 0 };
    }
    return null;
  };
  H.finishMore = function (st, m, t, g) {
    if (!g || !g.multi) return H._baseFinish(st, m, t, g);
    if (t.type === "market") { var acc0 = H.score(g); if (st.biz && st.biz.mkt) st.biz.mkt.hands = acc0; m.xp.sales = (m.xp.sales || 0) + 40 * acc0; return { ok: true, evs: [], mins: 0, acc: acc0, msg: acc0 >= 0.9 ? "Great stall work: friendly, quick and the change was right. More shoppers will stop by." : "Stall's running. A few mix-ups, but people still came by." }; }
    var acc = H.score(g), r = L.doTask(st, m, t, 1 - (0.05 + 0.1 * acc)); if (!r.ok) return r;
    var sk = D.taskSkill[t.type] || "gardening"; m.xp[sk] = (m.xp[sk] || 0) + r.mins * 0.5 * (0.5 + acc); _.mood(st, m, "handsOn");
    var msg = "";
    if (t.type === "fish") {
      var reel = g.stages[2], landed = g.stages[1].hooked && reel && !reel.snapped && reel.ok >= reel.need, o = S.getObj(st, t.objId);
      if (landed) {
        var sp = g.stages[0].choice && /deep/.test(g.stages[0].choice.label) && o && o.animals && o.animals.catfish > 0 ? "catfish" : "bluegill", f = D.fish[sp], lb = f.lb[0] + (f.lb[1] - f.lb[0]) * (0.4 + 0.6 * acc);
        if (sp === "catfish") o.animals.catfish--;
        if (!(st.out && st.out.release)) L.addPantry(st, { item: "fish_" + sp, name: f.name + " fillets", bucket: "meat", qty: lb * D.fishing.fillet, price: 7, keep: D.fishing.keepFresh, home: true, loc: "fridge" });
        if (lb >= f.lb[1] * 0.8) _.mood(st, m, "bigCatch");
        msg = "You landed a " + (Math.round(lb * 10) / 10) + " lb " + f.name.toLowerCase() + "!" + (st.out && st.out.release ? " Back in the water it goes." : "");
      } else msg = reel && reel.snapped ? "The line snapped. It happens to everyone." : "It got away this time. Still a good hour by the water.";
    }
    if (t.type === "splitwood") msg = "Wood split by hand in " + r.mins + " min.";
    if (t.type === "milk") msg = "Milked by hand in " + r.mins + " min." + (acc >= 0.9 ? " She stood nice and calm." : "");
    return { ok: true, evs: r.evs, mins: r.mins, acc: acc, bonus: 0, msg: msg };
  };
  if (isNode) { module.exports = H; return; }
  window.App.Cmd.runStall = function () {
    var s = App.st, t = s.tasks.find(function (x) { return x.type === "market" && !x.done; }), m = Life.person(s, s.controlled);
    if (!t || !m || !s.biz || !s.biz.mkt || s.biz.mkt.done) { App.Toast.show("The market's over for today", { type: "info", key: "mkt" }); return; }
    if (s.biz.mkt.hands != null) { App.Toast.show("You're already running the stall", { type: "info", key: "mkt" }); return; }
    H.start(t, m);
  };
})();
