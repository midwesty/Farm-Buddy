// ================= FARM BUDDY KITCHEN UI (storage, stations, preserving, outsourcing, buying) =================
(function () {
  var D = FB_DATA, F = Sim.fmt, $ = function (s) { return document.querySelector(s); };
  function st() { return App.st; }
  function esc(s) { return App.esc(s); }
  function money(v) { return F.money(v); }
  function career() { return st().mode === "career"; }
  var kp = App.kp = { src: null, lbs: 4, method: "freeze", container: "zipbag", tray: false, dryer: "dehydrator", who: null };
  var PACKS = { zipbag: 25, freezebag: 25, tub: 6, silicone: 4, jar: 12, vacbag: 50 };
  var METHOD_NAMES = { freeze: "Freeze (the proper way)", raw: "Toss it in the freezer as-is", dry: "Dry it", cure: "Cure for storage", fridge: "Just put it in the fridge" };

  function methodsFor(c) {
    var m = [];
    if (c.prepMin != null && c.cat !== "grain") { m.push("freeze"); m.push("raw"); }
    if (c.methods.indexOf("dehydrate") >= 0 || c.cat === "herb") m.push("dry");
    if (c.cures) m.push("cure");
    m.push("fridge");
    return m;
  }
  // what can be preserved right now: fresh homegrown food in storage (career), or any crop in the plan (tool)
  function sources() {
    if (career()) return st().pantry.filter(function (p) { return p.home && p.form === "fresh" && D.crops[p.item]; }).map(function (p) { return { id: p.id, crop: p.item, label: p.name + " (" + F.weight(p.qty, st().settings.units) + ")", max: p.qty }; });
    var seen = {}; return st().objects.filter(function (o) { return o.crop && !seen[o.crop] && (seen[o.crop] = 1); }).map(function (o) { return { id: o.crop, crop: o.crop, label: D.crops[o.crop].name, max: 500 }; });
  }
  function bar(used, cap) { var pct = cap > 0 ? Math.min(100, Math.round(used / cap * 100)) : 0; return '<div class="bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + "%;background:" + (pct > 90 ? "var(--red)" : pct > 70 ? "var(--gold)" : "var(--green)") + '"></i></div>'; }
  App.storageBars = function () {
    var cap = Sim.storage(st());
    return '<div class="grid2">' + [["fridge", "Fridge"], ["freezer", "Freezer"], ["dry", "Dry storage"]].map(function (k) { var c = cap[k[0]]; return '<div class="kpi"><small>' + k[1] + "</small><b>" + c.used.toFixed(1) + " / " + c.cap.toFixed(0) + ' cu ft</b>' + bar(c.used, c.cap) + "</div>"; }).join("") + "</div>";
  };

  App.SHEETS.kitchen = function () {
    var s = st(), h = "", K = Sim.kitchen(s), u = s.settings.units;
    h += "<h3>Storage</h3>" + App.storageBars();
    var exposed = s.objects.filter(function (o) { return Sim.freezerExposed(s, o); });
    if (exposed.length) h += '<p class="warnnote">' + exposed.length + " freezer" + (exposed.length > 1 ? "s are" : " is") + " out in the weather. Put " + (exposed.length > 1 ? "them" : "it") + " in a building or under a carport, or expect breakdowns.</p>";
    var broken = s.objects.filter(function (o) { return o.broken; });
    broken.forEach(function (o) { h += '<p class="warnnote">The ' + esc(D.items[o.type].name.toLowerCase()) + ' is broken. <button class="btn sm" data-cmd="repair" data-arg="' + o.id + '">Fix it (' + money(120) + ")</button></p>"; });
    h += "<h3>Kitchen stations</h3><table>" + [
      ["Sink basins", K.basins, "More basins, faster washing. A deep utility sink helps with big batches."],
      ["Burners", K.burners, "Each burner can run one blanching pot at a time."],
      ["Oven", K.oven ? "Yes" : "No", "Can dry food at a low setting, slowly, and it uses a lot of power."],
      ["Counter space", K.counterSqft + " sq ft", "Room to prep. Under 12 sq ft slows you down."],
      ["Dishwasher", K.dish ? "Yes" : "No", "Makes reusable containers nearly free to wash."],
      ["Vacuum sealer", K.sealer ? "Yes" : "No", "Best freezer life and packs tightest."],
      ["Dehydrators", K.dehydrators, "About 5 lb of fresh food per load, overnight."]
    ].map(function (r) { return "<tr><td>" + r[0] + '<br><span class="muted">' + r[2] + '</span></td><td class="n">' + r[1] + "</td></tr>"; }).join("") + '</table><p class="muted">Add stations from Build → Kitchen. Put them inside the house.</p>';

    // ---- preserve ----
    var srcs = sources();
    h += "<h3>Preserve something</h3>";
    if (!srcs.length) h += '<p class="muted">' + (career() ? "No fresh homegrown food in storage right now. Harvests land in the Pantry." : "Plant something first, then plan how you'd keep it.") + "</p>";
    else {
      if (!srcs.some(function (x) { return x.id === kp.src; })) kp.src = srcs[0].id;
      var src = srcs.find(function (x) { return x.id === kp.src; }), c = D.crops[src.crop], ms = methodsFor(c);
      if (ms.indexOf(kp.method) < 0) kp.method = ms[0];
      kp.lbs = Math.max(0.5, Math.min(kp.lbs, src.max));
      h += '<div class="row"><label>Food<select data-kbind="src">' + srcs.map(function (x) { return '<option value="' + x.id + '"' + (x.id === kp.src ? " selected" : "") + ">" + esc(x.label) + "</option>"; }).join("") + '</select></label><label>Pounds<input type="number" min="0.5" step="0.5" data-kbind="lbs" value="' + (Math.round(kp.lbs * 10) / 10) + '"></label></div>';
      h += '<div class="row"><label>How<select data-kbind="method">' + ms.map(function (m) { return '<option value="' + m + '"' + (m === kp.method ? " selected" : "") + ">" + METHOD_NAMES[m] + "</option>"; }).join("") + "</select></label>";
      if (kp.method === "freeze" || kp.method === "raw") h += '<label>Container<select data-kbind="container">' + Object.keys(D.supplies).map(function (k) { return '<option value="' + k + '"' + (k === kp.container ? " selected" : "") + ">" + esc(D.supplies[k].name) + " (" + Sim.supplyAvail(s, k) + " on hand)</option>"; }).join("") + "</select></label>";
      if (kp.method === "dry") h += '<label>Dry in<select data-kbind="dryer"><option value="dehydrator"' + (kp.dryer === "dehydrator" ? " selected" : "") + '>Dehydrator</option><option value="oven"' + (kp.dryer === "oven" ? " selected" : "") + ">Oven</option></select></label>";
      h += "</div>";
      if (kp.method === "freeze") h += '<div class="row"><button class="chip ' + (kp.tray ? "on" : "") + '" data-cmd="kpTray" aria-pressed="' + kp.tray + '">Tray-freeze first (no clumps)</button></div>';
      var me = s.household.members.find(function (m) { return m.id === (kp.who || s.controlled); }) || s.household.members[0];
      var plan = Sim.planBatch(s, src.crop, kp.lbs, kp.method, { container: kp.container, tray: kp.tray, dryer: kp.dryer, skill: me.xp ? Life.levelOf(me.xp.preserving || 0) : me.skill });
      if (!plan.ok && plan.reason) h += '<p class="warnnote">' + esc(plan.reason) + "</p>";
      else {
        h += '<div class="mcard"><b>Steps</b><table>' + plan.steps.map(function (x) { return "<tr><td>" + esc(x.name) + '<br><span class="muted">' + esc(x.why) + '</span></td><td class="n">' + x.min + " min</td></tr>"; }).join("") + "</table>";
        h += '<div class="grid2" style="margin-top:8px"><div class="kpi"><small>Hands-on time</small><b>' + Math.round(plan.activeMin) + " min</b>" + (plan.waitHrs ? "<em>then about " + Math.round(plan.waitHrs) + " hours of waiting</em>" : "") + '</div><div class="kpi"><small>You get</small><b style="font-size:15px">' + esc(plan.out.label) + "</b><em>" + F.weight(plan.out.qty, u) + ", quality " + plan.out.quality + ", keeps " + (plan.out.keep > 60 ? Math.round(plan.out.keep / 30) + " months" : plan.out.keep + " days") + "</em></div>" +
          '<div class="kpi ' + (plan.fits ? "" : "bad") + '"><small>Space needed</small><b>' + plan.out.cuft.toFixed(1) + ' cu ft</b><em>' + (plan.out.loc === "freezer" ? "freezer" : plan.out.loc === "dry" ? "dry storage" : "fridge") + ", " + Math.max(0, plan.roomLeft).toFixed(1) + " free</em></div>" +
          '<div class="kpi"><small>Uses</small><b style="font-size:14px">' + (Object.keys(plan.supplies).map(function (k) { return plan.supplies[k] + " " + D.supplies[k].name.toLowerCase(); }).join(", ") || "Nothing extra") + "</b>" + (plan.power ? "<em>about " + money(plan.power) + " of power</em>" : "") + "</div></div>";
        if (plan.missing.length) h += '<p class="warnnote">Missing: ' + esc(plan.missing.join(", ")) + "</p>";
        if (!plan.fits) h += '<p class="warnnote">Not enough room. Make space, add a freezer or shelving, or do a smaller batch.</p>';
        h += "</div>";
        if (career()) {
          var whoOpts = s.household.members.filter(function (m) { return m.age !== "child"; });
          h += '<div class="row"><label>Who does it<select data-kbind="who">' + whoOpts.map(function (m) { return '<option value="' + m.id + '"' + (m.id === me.id ? " selected" : "") + ">" + esc(m.name) + " (" + Life.levelOf(m.xp ? m.xp.preserving || 0 : 0) + ")</option>"; }).join("") + '</select></label></div><div class="row"><button class="btn pri" data-cmd="kpDo">We\'ll do it</button></div>';
          if (kp.method !== "fridge") {
            var O = D.outsource, help = plan.activeMin / 60 * O.helper.rate, comm = (plan.activeMin * O.community.speed / 60 + O.community.travelHrs) * O.community.rate;
            h += '<p class="muted" style="margin-top:10px"><b>Or hand it off</b></p>' + [
              ["neighbor", O.neighbor.name, "Free; they keep a third", O.neighbor.note],
              ["helper", O.helper.name, money(help), O.helper.note],
              ["community", O.community.name, money(comm) + " and about " + Math.round(plan.activeMin * O.community.speed / 60 + O.community.travelHrs) + " hr of your time", O.community.note],
              ["copacker", O.copacker.name, kp.lbs >= O.copacker.minLb ? money(kp.lbs * O.copacker.perLb) : "needs at least " + O.copacker.minLb + " lb", O.copacker.note]
            ].map(function (r) { return '<button class="listrow" data-cmd="kpOut" data-arg="' + r[0] + '"><span style="margin:0;text-align:left;color:var(--ink);font-size:14px"><b>' + esc(r[1]) + "</b><br>" + esc(r[3]) + "</span><span>" + esc(r[2]) + "</span></button>"; }).join("");
          }
        } else h += '<p class="note">In the planner this shows what a batch takes. Start a Career to actually put food by.</p>';
      }
    }
    // ---- in progress ----
    if (career()) {
      var busy = (s.processing || []).map(function (b) { return esc(b.label) + ": ready in about " + Math.max(1, Math.round((b.at - Life.abs(s)) / 60)) + " hr"; })
        .concat((s.outsourced || []).map(function (j) { return esc(j.label) + ": back in " + Math.max(0, j.day - s.time.day) + " day(s)"; }))
        .concat(s.tasks.filter(function (t) { return t.type === "preserve" && !t.done; }).map(function (t) { return esc(t.plan.label) + ": on the chore list, " + Math.round(t.left) + " min left"; }));
      if (busy.length) h += "<h3>In progress</h3><ul>" + busy.map(function (b) { return "<li>" + b + "</li>"; }).join("") + "</ul>";
    }
    // ---- buy ----
    h += "<h3>Equipment</h3>" + Object.keys(D.kit).map(function (k) { var it = D.kit[k], n = (s.kit || {})[k] || 0; return '<div class="keyrow"><span><b>' + esc(it.name) + "</b>" + (it.note ? '<br><span class="muted">' + esc(it.note) + "</span>" : "") + '</span><kbd aria-label="you own">' + n + '</kbd><button class="btn sm" data-cmd="buyKit" data-arg="' + k + '" aria-label="Buy ' + esc(it.name) + '">Buy ' + money(it.cost) + "</button></div>"; }).join("");
    h += "<h3>Supplies</h3>" + Object.keys(D.supplies).map(function (k) { var it = D.supplies[k], n = (s.supplies || {})[k] || 0, inUse = Sim.reusableInUse(s)[k] || 0, pk = PACKS[k]; return '<div class="keyrow"><span><b>' + esc(it.name) + "</b>" + '<br><span class="muted">' + (it.reuse ? "Reusable. " + inUse + " holding food now. " : "Used up once filled. ") + (it.note ? esc(it.note) : "") + '</span></span><kbd aria-label="on hand">' + (it.reuse ? Math.max(0, n - inUse) + "/" + n : n) + '</kbd><button class="btn sm" data-cmd="buySupply" data-arg="' + k + '" aria-label="Buy ' + pk + " " + esc(it.name) + '">' + pk + " for " + money(pk * it.cost) + "</button></div>"; }).join("");
    if (!career() && s.kitSpent) h += '<p class="muted">Kitchen gear added to this plan: ' + money(s.kitSpent) + " (in the Ledger's setup cost).</p>";
    return { title: "Kitchen", html: h };
  };

  // ---- commands ----
  var Cmd = {
    kpTray: function () { kp.tray = !kp.tray; App.renderSheet(); },
    kpDo: function () {
      var r = Life.startBatch(st(), kp.src, kp.lbs, kp.method, { container: kp.container, tray: kp.tray, dryer: kp.dryer }, kp.who || st().controlled);
      if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "kp" }); return; }
      App.Toast.show("Added to the chores: " + r.plan.out.label.toLowerCase() + " (" + Math.round(r.plan.activeMin) + " min)", { type: "good", key: "kp" }); Audio2.play("sizzle"); App.changed({});
    },
    kpOut: function (kind) {
      var r = Life.outsource(st(), kp.src, kp.lbs, kp.method, { container: kp.container, tray: kp.tray, dryer: kp.dryer }, kind);
      if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "kp" }); return; }
      App.Toast.show(r.msg + (r.cost ? " " + money(r.cost) + "." : ""), { type: "good", key: "kp" }); App.changed({});
    },
    buyKit: function (k) { var s = st(), it = D.kit[k]; s.kit[k] = (s.kit[k] || 0) + 1; if (career()) s.money -= it.cost; else s.kitSpent = (s.kitSpent || 0) + it.cost; Audio2.play("coin"); App.Toast.show("Bought " + it.name.toLowerCase(), { type: "good", key: "buy" + k }); App.changed({}); },
    buySupply: function (k) { var s = st(), it = D.supplies[k], n = PACKS[k]; s.supplies[k] = (s.supplies[k] || 0) + n; if (career()) s.money -= n * it.cost; else s.kitSpent = (s.kitSpent || 0) + n * it.cost; Audio2.play("coin"); App.Toast.show("Bought " + n + " " + it.name.toLowerCase(), { type: "good", key: "buy" + k }); App.changed({}); },
    repair: function (id) { var s = st(), o = Sim.getObj(s, id); if (!o) return; o.broken = false; o.wear = 0; if (career()) s.money -= 120; App.Toast.show("Fixed. Get a roof over it this time.", { type: "good" }); R.rebuildObj(s, id); App.changed({}); },
    preserveThis: function (pid) { var p = st().pantry.find(function (x) { return x.id === pid; }); if (!p) return; kp.src = pid; kp.lbs = Math.round(p.qty * 2) / 2; App.openSheet("kitchen"); },
    inside: function () { R.inside = !R.inside; R.applyInside(); var b = document.querySelector("#insideBtn"); if (b) b.setAttribute("aria-pressed", R.inside); App.Toast.show(R.inside ? "Inside view: roof off, walls low" : "Outside view", { type: "info", key: "inside" }); },
    houseEdit: function () { App.houseEdit = !App.houseEdit; R.setHouseHandles(st(), App.houseEdit); if (App.houseEdit && R.view === "fp") App.setView("diorama"); if (App.houseEdit) { R.inside = true; R.applyInside(); } App.Toast.show(App.houseEdit ? "Drag the blue handles to move a wall" : "Done moving walls", { type: "info", key: "hedit" }); App.renderSheet(); },
    bedrooms: function (n) { var s = st(), h = Sim.house(s); h.bedrooms = Math.max(1, Math.min(5, (h.bedrooms || 1) + parseInt(n, 10))); h.rooms = null; Sim.makeRooms(s); s.objects.forEach(function (o) { if (o.in && !Sim.validatePlacement(s, o, o.id).ok) o.misplaced = true; else delete o.misplaced; }); App.changed({ scene: true }); },
    prSurplus: function () { st().settings.preserveSurplus = !st().settings.preserveSurplus; App.changed({}); }
  };
  Object.keys(Cmd).forEach(function (k) { App.Cmd[k] = Cmd[k]; });
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el.dataset || !el.dataset.kbind) return;
    var k = el.dataset.kbind; kp[k] = k === "lbs" ? Math.max(0.5, parseFloat(el.value) || 0.5) : el.value;
    App.renderSheet();
  });

  // ---- inspector, ledger and household additions ----
  App.inspectInterior = function (o) {
    var s = st(), it = D.items[o.type], h = "";
    if (o.type === "house") {
      var hb = Life.homeBreakdown(s);
      h += "<h3>Inside</h3><p>" + (o.rooms ? o.rooms.map(function (r) { return esc(r.name); }).join(", ") : "") + '</p><div class="row"><span class="muted">Bedrooms</span><div class="counter"><button class="btn sm" data-cmd="bedrooms" data-arg="-1" aria-label="Fewer bedrooms">−</button><b>' + (o.bedrooms || 1) + '</b><button class="btn sm" data-cmd="bedrooms" data-arg="1" aria-label="More bedrooms">+</button></div></div>';
      h += '<div class="row"><button class="btn sm pri" data-cmd="wallTool">Edit inside walls, doors and windows</button><button class="btn sm ' + (App.houseEdit ? "on" : "") + '" data-cmd="houseEdit" aria-pressed="' + !!App.houseEdit + '">' + (App.houseEdit ? "Done moving walls" : "Move the outside walls") + '</button><button class="btn sm" data-cmd="inside">Look inside</button></div>';
      h += '<p class="muted">Inside walls cost about ' + money(Sim.wallCostFt) + " a foot, doorways " + money(Sim.doorCost) + ", windows " + money(Sim.windowCost) + ". Changing the bedroom count below resets the inside walls to a fresh layout.</p>";
      h += '<p class="muted">Growing the house costs about ' + money(D.houseCostSqft) + " per added sq ft" + (s.mode === "career" ? ", charged when you let go of the wall." : ". The Ledger doesn't count additions; this is just to price one.") + " Things against a wall you move slide with it.</p>";
      h += '<h3>Home comfort</h3><p>Home score <b>' + hb.score + "</b> of 100: " + hb.sqftPer + " sq ft per person, beds for " + hb.beds + " of " + hb.people + ", " + hb.seats + " seats" + (hb.table ? ", a table" : ", no table") + ", " + hb.decor + " decor points. It sets everyone's Comfort.</p>";
      var mis = s.objects.filter(function (x) { return x.misplaced; });
      if (mis.length) h += '<p class="warnnote">' + mis.length + " thing" + (mis.length > 1 ? "s don't" : " doesn't") + " fit after the change. Open the Farm list to find and move " + (mis.length > 1 ? "them" : "it") + ".</p>";
    }
    if (it.needsRoof) {
      if (o.in) h += '<p class="muted">Inside the house: safe from weather.</p>';
      else if (Sim.freezerExposed(s, o)) h += '<p class="warnnote">No roof over this freezer. It works, but weather wears it out and it can break' + (o.wear ? " (wear " + Math.min(100, Math.round(o.wear)) + ")" : "") + ". Move it into a garage or shed, or add a carport over it.</p>";
      else h += '<p class="muted">Under cover: safe from weather.</p>';
      if (o.broken) h += '<p class="warnnote">Broken. <button class="btn sm" data-cmd="repair" data-arg="' + o.id + '">Fix it (' + money(120) + ")</button></p>";
    }
    if (it.basins || it.burners || it.counterSqft || it.dryLoadLb || it.sealer || it.dish || it.fridgeCuft || it.dryCuft) h += '<p class="note">Part of your kitchen. <button class="why" data-cmd="rail" data-arg="kitchen">Open Kitchen</button></p>';
    if (it.sleeps || it.seats || it.decor) h += '<p class="muted">Adds to home comfort' + (it.sleeps ? ": sleeps " + it.sleeps : "") + (it.seats ? ": seats " + it.seats : "") + (it.decor ? ": a nice touch" : "") + ".</p>";
    return h;
  };
  App.ledgerPreserve = function (L) {
    var s = st(), h = '<h3>Preserving plan</h3><div class="row"><button class="chip ' + (s.settings.preserveSurplus ? "on" : "") + '" data-cmd="prSurplus" aria-pressed="' + !!s.settings.preserveSurplus + '">Count preserving my extra food</button></div>';
    if (L.preserve) h += '<p class="note">Preserving about ' + F.weight(L.preserve.lbs, s.settings.units) + " of extra food adds " + money(L.preserve.value) + " of value, about " + Math.round(L.preserve.hrs) + " hours and " + money(L.preserve.supplies) + " of bags a year. Limited by " + L.preserve.freezerCuft.toFixed(0) + " cu ft of freezer and " + L.preserve.dryCuft.toFixed(0) + " cu ft of dry storage.</p>";
    var rows = L.crops.filter(function (c) { var cr = D.crops[c.crop]; return (cr.cat === "veg" || cr.cat === "fruit") && c[App.pick || "mid"] > 0; }), needFreezer = 0;
    if (rows.length) h += '<table><tr><th>Crop</th><th>Best way to keep it</th><th class="n">Hours per 10 lb</th></tr>' + rows.map(function (c) {
      var cr = D.crops[c.crop], m = Sim.bestMethod(cr); if (!m) return "";
      var p = Sim.planBatch(s, c.crop, 10, m, { container: "zipbag" }); if (m === "freeze") needFreezer += c[App.pick || "mid"] * 0.3 * D.supplies.zipbag.cuftPerLb;
      return "<tr><td>" + esc(cr.name) + "</td><td>" + esc({ freeze: "Blanch and freeze", cure: "Cure, then cool dry storage", dry: "Dry" }[m] + (cr.needsBlanch === false && m === "freeze" ? " (no blanching)" : "")) + '</td><td class="n">' + (p.activeMin / 60).toFixed(1) + "</td></tr>";
    }).join("") + "</table>";
    var cap = Sim.storage(s);
    if (needFreezer) h += '<p class="muted">If you freeze about a third of these harvests you\'d want roughly ' + needFreezer.toFixed(1) + " cu ft of freezer; you have " + cap.freezer.cap.toFixed(0) + ". Step-by-step batches are in the Kitchen panel.</p>";
    return h;
  };
  App.householdHome = function () {
    var hb = Life.homeBreakdown(st());
    return '<h3>Home</h3><p>Home score <b>' + hb.score + "</b> of 100 (" + hb.sqftPer + " sq ft per person, beds for " + hb.beds + " of " + hb.people + ", " + hb.seats + " seats). Bigger rooms, a bed for everyone, a table and a few nice things raise Comfort.</p>" +
      '<p class="muted">Kitchen gear, storage and preserving are in the Kitchen panel. <button class="why" data-cmd="rail" data-arg="kitchen">Open Kitchen</button></p>';
  };
})();
