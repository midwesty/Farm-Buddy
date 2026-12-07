// ================= FARM BUDDY PHONE =================
// The farm phone app: Crew, Jobs, Schedule, Hire and Gear. Open it from the rail, the person card,
// any pen or bed, or the Phone button in first person. Everything can be assigned from here.
var Phone = (function () {
  var App = window.App, D = window.FB_DATA, SH = App.SHEETS, Cmd = App.Cmd;
  var P = { tab: "crew", forId: null, extra: {} }; // other modules add tabs to P.extra (Sell)
  function st() { return App.st; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function money(v) { return Sim.fmt.money(v); }
  var DAYN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  P.daysLabel = function (days) { var d = days.slice().sort(); if (d.join() === "1,2,3,4,5") return "Mon–Fri"; if (d.length === 7) return "every day"; return d.map(function (x) { return DAYN[x]; }).join(", "); };
  function people(s) { return Life.allPeople(s); }
  function workerName(s, id) { var p = Life.person(s, id); return p ? p.name : "?"; }
  function objName(s, id) { var o = Sim.getObj(s, id); if (!o) return "?"; var n = D.items[o.type].name; return o.crop && D.crops[o.crop] ? D.crops[o.crop].name + " (" + n.toLowerCase() + ")" : n; }
  function canDo(s, m, t) { return Life.taskAllowed(s, m, t); }

  SH.phone = function () {
    var s = st(); if (!s || s.mode !== "career") return { title: "Phone", html: '<p class="muted">The farm phone works in a career game.</p>' };
    Crew.ensure(s);
    var tabs = [["crew", "Crew"], ["jobs", "Jobs"], ["schedule", "Schedule"], ["hire", "Hire"], ["gear", "Gear"]].concat(Object.keys(P.extra).map(function (k) { return [k, P.extra[k].name]; }));
    var h = '<div class="row tabs" role="tablist">' + tabs.map(function (t) { return '<button class="chip ' + (P.tab === t[0] ? "on" : "") + '" role="tab" aria-selected="' + (P.tab === t[0]) + '" data-cmd="phoneTab" data-arg="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>";
    var fn = ({ crew: crewTab, jobs: jobsTab, schedule: schedTab, hire: hireTab, gear: gearTab })[P.tab] || (P.extra[P.tab] && P.extra[P.tab].render) || crewTab;
    h += fn(s);
    return { title: "Phone", html: h };
  };

  // ----- Crew: everyone who works the farm -----
  function crewTab(s) {
    var h = '<p class="muted">Tap a name to see them, or give work from here. Hired help waits for work: give them jobs or standing orders, or name a manager to hand work out.</p>';
    var mg = s.managers.map(function (id) { return Life.person(s, id); }).filter(Boolean);
    h += '<p class="note"><b>Manager:</b> ' + (mg.length ? mg.map(function (m) { return esc(m.name) + " (keeps up to " + Crew.capacity(s, m) + " people busy)"; }).join(", ") : "nobody yet. Anyone can be the manager: you, family, or a hire.") + (Crew.backlog(s) ? " · " + Crew.backlog(s) + " overdue jobs" : "") + "</p>";
    h += people(s).map(function (m) {
      var task = m.task && s.tasks.find(function (t) { return t.id === m.task; }), doing = task ? D.taskNames[task.type] + " at the " + objName(s, task.objId).toLowerCase() : (App.Career && App.Career.ACT_LONG[m.mode]) || m.mode;
      var mine = s.tasks.filter(function (t) { return !t.done && t.assignTo === m.id; }).length, ord = Crew.ordersFor(s, m.id).length;
      return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(m.name) + (Crew.isManager(s, m) ? " · manager" : "") + (m.hired ? ' <span class="muted">' + (m.hired.kind === "livein" ? "live-in" : "hired") + ", " + esc(D.shifts[m.hired.shift].name.split(" (")[0].toLowerCase()) + "</span>" : s.controlled === m.id ? ' <span class="muted">you</span>' : "") + '</b><span class="muted">morale ' + Math.round(m.needs.morale) + "</span></div>" +
        '<p class="muted" style="margin:2px 0">' + esc(doing) + (mine ? " · " + mine + " jobs handed to them" : "") + (ord ? " · " + ord + " standing order" + (ord > 1 ? "s" : "") : "") + (m.hired && !Crew.onShift(s, m) ? " · off the clock" : "") + "</p>" +
        '<div class="row" style="margin:4px 0 0"><button class="btn sm pri" data-cmd="phoneFor" data-arg="' + m.id + '">Give work</button><button class="btn sm" data-cmd="person" data-arg="' + m.id + '">Details</button><button class="btn sm ' + (Crew.isManager(s, m) ? "on" : "") + '" data-cmd="crewManager" data-arg="' + m.id + '" aria-pressed="' + Crew.isManager(s, m) + '">' + (Crew.isManager(s, m) ? "Manager ✓" : "Make manager") + "</button>" + (m.hired ? '<button class="btn sm" data-cmd="crewLetGo" data-arg="' + m.id + '">Let go</button>' : "") + "</div></div>";
    }).join("");
    var pay = s.crew.reduce(function (a, w) { return a + Crew.hourlyCost(s, w) * (w.hired.days.length * (((D.shifts[w.hired.shift].end - D.shifts[w.hired.shift].start + 1440) % 1440) / 60 - 0.5)); }, 0);
    if (s.crew.length) h += '<p class="muted">Payroll runs about ' + money(pay) + " a week, paid Fridays. " + esc(D.payroll.note) + "</p>";
    return h;
  }

  // ----- Jobs: hand out today's work, and standing orders -----
  function jobsTab(s) {
    var who = P.forId && Life.person(s, P.forId), h = "";
    if (who) h += '<p class="note">Giving work to <b>' + esc(who.name) + '</b>. <button class="btn sm" data-cmd="phoneFor" data-arg="">Show everyone</button></p>';
    var open = s.tasks.filter(function (t) { return !t.done; }).sort(function (a, b) { return (a.day - b.day) || ((a.assignTo ? 1 : 0) - (b.assignTo ? 1 : 0)); });
    h += "<h3>Jobs waiting (" + open.length + ")</h3>";
    if (!open.length) h += '<p class="muted">Nothing waiting right now.</p>';
    h += open.slice(0, 40).map(function (t) {
      var opts = people(s).filter(function (m) { return canDo(s, m, t); });
      var cur = t.assignTo ? "Handed to " + workerName(s, t.assignTo) : t.by ? workerName(s, t.by) + " is on it" : "Anyone free";
      var pick = who ? (canDo(s, who, t) ? '<button class="btn sm ' + (t.assignTo === who.id ? "on" : "") + '" data-cmd="jobAssign" data-arg="' + t.id + ":" + (t.assignTo === who.id ? "" : who.id) + '">' + (t.assignTo === who.id ? "Handed ✓" : "Give to " + esc(who.name)) + "</button>" : '<span class="muted">not for ' + esc(who.name) + "</span>") :
        '<label class="sr">Who</label><select data-pick="jobAssign" data-task="' + t.id + '" aria-label="Who does ' + esc(D.taskNames[t.type]) + '"><option value="">Anyone free</option>' + opts.map(function (m) { return '<option value="' + m.id + '"' + (t.assignTo === m.id ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + "</select>";
      return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(D.taskNames[t.type]) + '</b><span class="muted">' + Math.round(t.left) + " min" + (t.day < s.time.day ? " · overdue" : "") + '</span></div><p class="muted" style="margin:2px 0">' + esc(objName(s, t.objId)) + " · " + esc(cur) + '</p><div class="row" style="margin:4px 0 0">' + pick + "</div></div>";
    }).join("");
    // standing orders
    h += "<h3>Standing orders</h3><p class=\"muted\">Every day, this person does these jobs" + " (anywhere, or just at the places you pick). Hired help only works from orders, jobs you hand them, or their manager.</p>";
    h += (s.orders.length ? s.orders.map(function (o) { return '<div class="mcard"><b>' + esc(workerName(s, o.who)) + "</b>: " + o.types.map(function (k) { return esc(D.taskNames[k] || k).toLowerCase(); }).join(", ") + (o.objIds.length ? " at " + o.objIds.map(function (id) { return esc(objName(s, id)).toLowerCase(); }).join(", ") : " anywhere") + ' <button class="btn sm" data-cmd="orderDel" data-arg="' + o.id + '">Remove</button></div>'; }).join("") : '<p class="muted">None yet.</p>');
    var ow = (P.order = P.order || { who: (who && who.id) || "", types: [], objs: [] });
    var types = Object.keys(D.taskNames).filter(function (k) { return k !== "preserve" && k !== "process" && k !== "treat"; });
    h += '<div class="card"><b>New standing order</b><div class="row"><label>Who<select data-pick="orderWho"><option value="">Choose…</option>' + people(s).map(function (m) { return '<option value="' + m.id + '"' + (ow.who === m.id ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="row" role="group" aria-label="Jobs">' + types.map(function (k) { var on = ow.types.indexOf(k) >= 0; return '<button class="chip ' + (on ? "on" : "") + '" data-cmd="orderType" data-arg="' + k + '" aria-pressed="' + on + '">' + esc(D.taskNames[k]) + "</button>"; }).join("") + "</div>" +
      '<div class="row" role="group" aria-label="Where"><span class="muted">Where (none picked = anywhere):</span>' + s.objects.filter(function (o) { return o.animals || o.crop; }).map(function (o) { var on = ow.objs.indexOf(o.id) >= 0; return '<button class="chip ' + (on ? "on" : "") + '" data-cmd="orderObj" data-arg="' + o.id + '" aria-pressed="' + on + '">' + esc(objName(s, o.id)) + "</button>"; }).join("") + "</div>" +
      '<div class="row"><button class="btn sm pri" data-cmd="orderAdd">Add the order</button></div></div>';
    return h;
  }

  // ----- Schedule: shifts, days, holidays, days off -----
  function schedTab(s) {
    var h = "<h3>Hired help</h3>";
    h += s.crew.length ? s.crew.map(function (w) {
      return '<div class="mcard"><b>' + esc(w.name) + '</b><div class="row"><label>Shift<select data-pick="crewShift" data-who="' + w.id + '">' + Object.keys(D.shifts).map(function (k) { return '<option value="' + k + '"' + (w.hired.shift === k ? " selected" : "") + ">" + esc(D.shifts[k].name) + (D.shifts[k].bonus ? " (+" + Math.round(D.shifts[k].bonus * 100) + "% pay)" : "") + "</option>"; }).join("") + "</select></label></div>" +
        '<div class="row" role="group" aria-label="Days ' + esc(w.name) + ' works">' + DAYN.map(function (d, i) { var on = w.hired.days.indexOf(i) >= 0; return '<button class="chip ' + (on ? "on" : "") + '" data-cmd="crewDay" data-arg="' + w.id + ":" + i + '" aria-pressed="' + on + '">' + d + "</button>"; }).join("") + "</div>" +
        '<p class="muted">' + money(Crew.hourlyCost(s, w)) + "/hr all in. " + (w.hired.shift === "night" && !s.tools.yardlights ? "Night work outdoors is slow without yard lights. " : "") + "Over 40 hours a week is overtime (time and a half).</p></div>";
    }).join("") : '<p class="muted">No hired help yet. See the Hire tab.</p>';
    h += "<h3>Family</h3>";
    h += s.household.members.map(function (m) {
      var jw = Life.jobWindow(s, m), job = m.job && m.job.hours, kid = m.age === "child" || m.age === "teen";
      return '<div class="mcard"><b>' + esc(m.name) + '</b><p class="muted" style="margin:2px 0">' + (job ? "Works " + m.job.hours + " hrs a week" + (jw ? ", today until " + Math.floor(jw[1] / 60) + ":" + ("0" + jw[1] % 60).slice(-2) : ", off today") + ". " : kid ? "School on weekdays, off for summer, winter and spring breaks and holidays. " : "Home all day. ") + (m.farms ? "Farms about " + (m.farmHours || 0) + " hrs a week." : "Doesn't farm.") + "</p>" +
        (job ? '<div class="row"><button class="btn sm" data-cmd="dayOff" data-arg="' + m.id + ':1">Take tomorrow off</button><span class="muted">' + (D.vacationDays - (m.vacYear === Life.date(s).getFullYear() ? m.vacUsed || 0 : 0)) + " vacation days left this year</span></div>" : "") + "</div>";
    }).join("");
    var hol = Crew.upcomingHolidays(s, 4);
    h += "<h3>Coming up</h3>" + (hol.length ? "<ul>" + hol.map(function (x) { return "<li>" + esc(x.name) + ", " + x.date.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + (x.job ? " (most jobs off)" : " (school off)") + "</li>"; }).join("") + "</ul>" : '<p class="muted">No holidays soon.</p>');
    return h;
  }

  // ----- Hire: the job board -----
  function hireTab(s) {
    var list = Crew.candidates(s), beds = Crew.bedsFree(s);
    var h = '<p class="muted">New people answer the ad every week. Commuters come in for their shift. A live-in farmhand works for about half the cash, because room and board is part of the deal: they need a bed (a spare bed or a farmhand cabin) and eat from your pantry. ' + (beds > 0 ? beds + " free bed" + (beds > 1 ? "s" : "") + "." : "No free bed right now.") + "</p>";
    h += list.map(function (c) {
      var sk = ["gardening", "animalcare", "preserving", "management"].map(function (k) { return D.skills.find(function (x) { return x.id === k; }).name + " " + Life.levelOf(c.xp[k] || 0); }).join(" · ");
      var tr = c.traits.map(function (t) { var x = D.traits.find(function (q) { return q.id === t; }); return x ? x.name : t; }).join(", ");
      return '<div class="mcard"><b>' + esc(c.name) + '</b> <span class="muted">asks ' + money(c.wage) + '/hr</span><p class="muted" style="margin:2px 0">' + esc(sk) + (tr ? " · " + esc(tr) : "") + '</p><div class="row"><button class="btn sm pri" data-cmd="hire" data-arg="' + c.id + ':commute">Hire (commutes)</button><button class="btn sm" data-cmd="hire" data-arg="' + c.id + ':livein"' + (beds > 0 ? "" : ' aria-disabled="true"') + ">Hire as live-in (" + money(c.wage * D.payroll.liveInShare) + "/hr + room and board)</button></div></div>";
    }).join("");
    h += '<p class="muted">They start on the day shift, Monday to Friday. Change it in Schedule.</p>';
    return h;
  }

  // ----- Gear: tools that save time -----
  function gearTab(s) {
    var h = '<p class="muted">Tools and gear that make chores faster or make them go away. Gear for a pen or bed is in its panel (tap it on the map).</p>';
    h += Object.keys(D.gear.tools).map(function (k) { var g = D.gear.tools[k], have = s.tools[k]; return '<div class="mcard"><b>' + esc(g.name) + "</b> " + (have ? '<span class="chip on">Have it</span>' : '<button class="btn sm" data-cmd="buyTool" data-arg="' + k + '">Buy (' + money(g.cost) + ")</button>") + '<p class="muted" style="margin:2px 0">' + esc(g.note) + "</p></div>"; }).join("");
    return h;
  }

  // ----- gear panels for pens and beds (shown in their inspector) -----
  P.objGear = function (s, o) {
    var h = "";
    if (o.animals && o.herd) {
      var gs = Crew.penGear(o), gr = o.gear || {};
      h += "<h3>Gear</h3><div class=\"row\">" + gs.map(function (k) { var g = D.gear.pen[k]; return gr[k] ? '<span class="chip on">' + esc(g.name) + " ✓</span>" : '<button class="btn sm" data-cmd="penGear" data-arg="' + k + '" title="' + esc(g.note) + '">' + esc(g.name) + " (" + money(g.cost) + ")</button>"; }).join("") + "</div>";
    }
    if (o.crop && o.g && D.items[o.type].holds === "bed") h += '<div class="row">' + (o.drip ? '<span class="chip on">Waters itself ✓</span>' : '<button class="btn sm" data-cmd="bedSprinkler" title="' + esc(D.gear.bed.sprinkler.note) + '">Sprinkler on a timer (' + money(D.gear.bed.sprinkler.cost) + ")</button>") + "</div>";
    var tasks = s.tasks.filter(function (t) { return !t.done && t.objId === o.id; });
    if (tasks.length) h += "<h3>Who does it</h3>" + tasks.map(function (t) { return '<div class="row"><span style="flex:1">' + esc(D.taskNames[t.type]) + '</span><select data-pick="jobAssign" data-task="' + t.id + '" aria-label="Who does ' + esc(D.taskNames[t.type]) + '"><option value="">Anyone free</option>' + people(s).filter(function (m) { return canDo(s, m, t); }).map(function (m) { return '<option value="' + m.id + '"' + (t.assignTo === m.id ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + "</select></div>"; }).join("");
    if (o.animals || o.crop) h += '<div class="row"><button class="btn sm" data-cmd="orderHere">Make this a standing order…</button></div>';
    return h;
  };

  // ----- commands -----
  function changed() { App.changed({}); }
  Object.assign(Cmd, {
    phoneTab: function (t) { P.tab = t; App.renderSheet(); },
    phoneJobs: function () { P.tab = "jobs"; App.openSheet("phone"); },
    phoneFor: function (id) { P.forId = id || null; P.tab = "jobs"; P.order = { who: id || "", types: [], objs: [] }; App.openSheet("phone"); },
    phoneOpen: function () { App.openSheet("phone"); },
    jobAssign: function (a) { var p = String(a).split(":"); Crew.assign(st(), p[0], p[1] || null); var who = p[1] && Life.person(st(), p[1]); App.Toast.show(who ? "Handed to " + who.name : "Back to anyone free", { type: "info", key: "assign" }); changed(); },
    orderType: function (k) { var o = P.order; var i = o.types.indexOf(k); if (i >= 0) o.types.splice(i, 1); else o.types.push(k); App.renderSheet(); },
    orderObj: function (id) { var o = P.order; var i = o.objs.indexOf(id); if (i >= 0) o.objs.splice(i, 1); else o.objs.push(id); App.renderSheet(); },
    orderAdd: function () { var o = P.order; if (!o.who || !o.types.length) { App.Toast.show("Pick who, and at least one kind of job", { type: "warn", key: "order" }); return; } Crew.addOrder(st(), o.who, o.types, o.objs); App.Toast.show("Standing order added for " + Life.person(st(), o.who).name, { type: "good", key: "order" }); P.order = { who: o.who, types: [], objs: [] }; changed(); },
    orderDel: function (id) { Crew.removeOrder(st(), id); changed(); },
    orderHere: function () { var o = Sim.getObj(st(), App.sel); P.tab = "jobs"; P.forId = null; P.order = { who: "", types: [], objs: o ? [o.id] : [] }; App.openSheet("phone"); },
    crewManager: function (id) { var r = Crew.setManager(st(), id), m = Life.person(st(), id); App.Toast.show(r.ok ? (r.on ? m.name + " is the manager now" : m.name + " isn't managing anymore") : r.reason, { type: r.ok ? "good" : "warn", key: "mgr" }); changed(); },
    crewLetGo: function (id) { var r = Crew.letGo(st(), id); if (r.ok) App.Toast.show(r.name + " has been let go", { type: "info", key: "letgo" }); R.syncPeople(st()); changed(); },
    crewDay: function (a) { var p = a.split(":"), w = Life.person(st(), p[0]), d = +p[1], i = w.hired.days.indexOf(d); if (i >= 0) { if (w.hired.days.length > 1) w.hired.days.splice(i, 1); } else w.hired.days.push(d); changed(); },
    dayOff: function (a) { var p = a.split(":"), s = st(), m = Life.person(s, p[0]), r = Crew.dayOff(s, m, s.time.day + (+p[1] || 1)); App.Toast.show(r.ok ? m.name + " has tomorrow off (" + r.left + " vacation days left)" : r.reason, { type: r.ok ? "good" : "warn", key: "off" }); changed(); },
    hire: function (a) { var p = a.split(":"), s = st(), r = Crew.hire(s, p[0], p[1]); if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "hire" }); return; } App.Toast.show(r.m.name + " is hired (" + (p[1] === "livein" ? "live-in" : "commuting") + "). Give them work in the Jobs tab, or name a manager.", { type: "good", key: "hire" }); R.syncPeople(s); P.tab = "crew"; changed(); App.Career && App.Career.renderPeople(); },
    buyTool: function (k) { var r = Crew.buyTool(st(), k); App.Toast.show(r.ok ? r.name + " bought (" + money(r.cost) + ")" : r.reason, { type: r.ok ? "good" : "info", key: "tool" }); changed(); },
    penGear: function (k) { var s = st(), o = Sim.getObj(s, App.sel), r = Crew.buyPenGear(s, o, k); App.Toast.show(r.ok ? r.name + " installed (" + money(r.cost) + ")" : r.reason, { type: r.ok ? "good" : "info", key: "gear" }); changed(); },
    bedSprinkler: function () { var s = st(), o = Sim.getObj(s, App.sel), r = Crew.buySprinkler(s, o); App.Toast.show(r.ok ? "Sprinkler on a timer installed (" + money(r.cost) + "). No more hand-watering this bed." : r.reason, { type: r.ok ? "good" : "info", key: "spr" }); changed(); }
  });
  // dropdowns in the phone (select changes)
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el.dataset || !el.dataset.pick) return; var s = st();
    if (el.dataset.pick === "jobAssign") { Crew.assign(s, el.dataset.task, el.value || null); App.Toast.show(el.value ? "Handed to " + Life.person(s, el.value).name : "Back to anyone free", { type: "info", key: "assign" }); }
    if (el.dataset.pick === "orderWho") { P.order = P.order || { types: [], objs: [] }; P.order.who = el.value; }
    if (el.dataset.pick === "crewShift") { var w = Life.person(s, el.dataset.who); w.hired.shift = el.value; changed(); }
  });
  return P;
})();
