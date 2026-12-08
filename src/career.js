// ================= FARM BUDDY CAREER UI (clock, people, chores, pantry, almanac, inbox) =================
(function () {
  var D = FB_DATA, F = Sim.fmt, $ = function (s) { return document.querySelector(s); };
  var C = App.Career = {};
  var acc = 0, lastMin = -1, peopleT = 0;
  function st() { return App.st; }
  function esc(s) { return App.esc(s); }
  function money(v) { return F.money(v); }
  function isCareer() { return App.st && App.st.mode === "career"; }
  C.isCareer = isCareer;
  var SPEEDS = [0, 1, 2, 4, 16];
  var ACT = { sleep: "Zz", job: "Work", school: "School", meal: "Eat", farm: "Farm", free: "Free", manual: "You", offsite: "Off" };
  var ACT_LONG = { sleep: "sleeping", job: "at work", school: "at school", meal: "eating", farm: "doing chores", free: "having some free time", manual: "under your control", offsite: "off the clock" };
  C.ACT_LONG = ACT_LONG;

  // ---------- clock ----------
  C.renderClock = function () {
    var el = $("#clock"); if (!isCareer()) { el.style.display = "none"; return; }
    el.style.display = "flex";
    var s = st(), w = s.weather || {}, held = s.time.held;
    el.innerHTML = SPEEDS.map(function (sp) { var on = s.time.speed === sp; return '<button class="btn sp" data-cmd="speed" data-arg="' + sp + '" aria-pressed="' + on + '" aria-label="' + (sp ? "Speed " + sp + " times" : "Pause") + '">' + (sp ? sp + "×" : "❚❚") + "</button>"; }).join("") +
      '<div class="when ' + (held ? "held" : "") + '" aria-live="off"><b id="clkTime">' + Life.clock(s.time.min) + '</b><small id="clkDate">' + Life.dateLabel(s) + " · " + (held ? "held at 4 AM" : esc(w.label || "") + " " + (w.high != null ? w.high + "°/" + w.low + "°" : "")) + "</small></div>" +
      '<button class="btn sp" data-cmd="sleep" aria-label="Sleep until morning">Sleep</button>';
  };
  function tickClockText() {
    var s = st(); if (!s || !s.time) return;
    var t = $("#clkTime"); if (t) t.textContent = Life.clock(s.time.min);
  }

  // ---------- portraits ----------
  C.renderPeople = function () {
    var el = $("#people"); if (!isCareer()) { el.innerHTML = ""; return; }
    var s = st(), L2 = D.looks;
    el.innerHTML = Life.allPeople(s).map(function (m) {
      var low = m.needs && (m.needs.fed < 25 || m.needs.rested < 25 || m.needs.morale < 25), act = ACT[m.mode] || "";
      var task = m.task && s.tasks.find(function (t) { return t.id === m.task; }), what = task ? D.taskNames[task.type].toLowerCase() : ACT_LONG[m.mode] || "";
      return '<button class="pp' + (s.controlled === m.id ? " me" : "") + (R.follow === m.id ? " follow" : "") + (low ? " low" : "") + '" data-cmd="person" data-arg="' + m.id + '" aria-label="' + esc(m.name) + ", " + esc(what) + ", morale " + Math.round(m.needs ? m.needs.morale : 0) + (s.controlled === m.id ? ", this is you" : "") + '">' +
        '<span class="ring"></span><span class="face" style="background:' + L2.skin[m.look.skin] + '"><i style="background:' + L2.hair[m.look.hair] + '"></i></span><span class="act">' + act + "</span></button>";
    }).join("");
  };

  // ---------- frame ----------
  var radioT = 0;
  // the processing shed (and plucker) look busy while someone's working in there
  function syncBusy() {
    var s = st(); if (!s || !s.tasks || !R.setBusy) return; var ids = [];
    s.tasks.forEach(function (t) { if (t.type === "process" && !t.done && t.by && t.left < t.total) { ids.push(t.objId); var pl = s.objects.find(function (o) { return o.type === "plucker"; }); if (pl) ids.push(pl.id); } });
    var key = ids.join(","); if (key !== syncBusy.k) { syncBusy.k = key; R.setBusy(ids); }
  }
  C.frame = function (dt) {
    radioT += dt; if (radioT > 0.5) { radioT = 0; C.syncRadio(); syncBusy(); }
    if (!isCareer() || App.title) return;
    var s = st(), paused = document.body.classList.contains("modalopen") && App.modalPauses;
    if (!paused && s.time.speed && !s.time.held) {
      acc += dt * s.time.speed;
      var whole = Math.floor(acc);
      if (whole > 0) { acc -= whole; C.handle(Life.tick(s, Math.min(whole, 120))); }
    }
    R.setTime(s.time.min, Life.doy(s), s.weather, s.lot.north, Prefs.reduceMotion);
    if (s.time.min !== lastMin) { lastMin = s.time.min; tickClockText(); var fl = $("#farmLoc"); if (fl) fl.textContent = money(s.money) + " on hand · saved " + money(s.stats.year.saved); if (s.time.min % 60 === 0) { App.updateHud(); } }
    peopleT += dt; if (peopleT > 0.6) { peopleT = 0; C.renderPeople(); if (App.sheet === "person" || App.sheet === "chores") App.renderSheet(); }
    // first person: you are the controlled member
    if (R.view === "fp") {
      var me = s.household.members.find(function (m) { return m.id === s.controlled; }); Life.driving = me ? me.id : null;
      if (me && (me.mode === "job" || me.mode === "sleep")) { // off to work (or asleep): hand the camera back and follow them
        App.setView("diorama"); R.follow = me.id;
        App.Toast.show(me.mode === "job" ? me.name + " left for work. Take control again when they're home." : me.sickUntil && Life.abs(s) < me.sickUntil ? me.name + " is sick in bed." : me.name + " is asleep.", { type: "info", key: "leftfp" });
      } else if (me) { me.pos.x = R.cam.walk.x; me.pos.z = R.cam.walk.z; me.where = "out"; actT += dt; if (actT > 0.3) { actT = 0; C.updateActBtn(s, me); } }
    } else Life.driving = null;
  };

  var actT = 0;
  // what's within reach in first person: a chore, or something in the house to use
  C.nearAction = function (s, m) {
    var best = null, bd = 14;
    s.objects.forEach(function (o) { var p = Life.taskPoint(s, o), d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z); if (d < bd) { var t = s.tasks.find(function (x) { return x.objId === o.id && !x.done && x.type !== "startseeds" && Life.taskAllowed(s, m, x); }); if (t) { best = { task: t, dist: d }; bd = d; } } });
    var h = Life.homeActionNear(s, m.pos.x, m.pos.z, 5);
    if (App.nearExtra) { var hx = App.nearExtra(s, m); if (hx && (!h || hx.dist < h.dist)) h = hx; }
    if (h && (!best || h.dist < best.dist + 2)) return { home: h };
    return best;
  };
  C.updateActBtn = function (s, m) {
    var b = document.getElementById("actBtn"); if (!b) return; var a = C.nearAction(s, m), label = "Do job";
    if (a && a.home) label = Life.actionLabel(s, a.home.kind); else if (a && a.task) label = (D.taskNames[a.task.type] || "Do job").split(" ")[0];
    if (b.textContent !== label) { b.textContent = label; b.setAttribute("aria-label", label + (a && a.home ? "" : a ? " (nearest job)" : "")); }
  };
  function doHome(kind, m) {
    var s = st(), r;
    if (kind === "eat") { r = Life.eatNow(s, m); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "eatno" }); return; } C.handle(r.evs); App.Toast.show(m.name + " ate", { type: "good", key: "ate" }); Audio2.play("sizzle"); }
    else if (kind === "sleep") {
      if (Life.actionLabel(s, "sleep") === "Sleep" && s.controlled === m.id) { Cmd.sleep(); return; }
      r = Life.nap(s, m); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "napno" }); return; } C.handle(r.evs); App.Toast.show(m.name + " napped for 45 minutes", { type: "good", key: "nap" }); C.renderClock();
    }
    else if (kind === "relax") { r = Life.relax(s, m); App.Toast.show(r.msg, { type: "good", key: "relax" }); }
    else if (kind === "radio") { Cmd.radioOpen(); return; }
    else if (kind === "project") { Cmd.projectsTab(); return; }
    else if (App.homeKinds && App.homeKinds[kind]) { App.homeKinds[kind](s, m); return; }
    else if (window.Pastimes && D.acts[kind]) { r = Pastimes.doFun(s, m, kind); App.Toast.show(r.ok ? r.msg : r.reason, { type: r.ok ? "good" : "info", key: "fun" }); if (!r.ok) return; }
    else if (kind === "seeds") { r = Life.doIndoor(s, m, "startseeds"); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "seedsno" }); return; } C.handle(r.evs); App.Toast.show(m.name + " started " + r.n + " trays of seeds (" + r.mins + " minutes)", { type: "good", key: "seedsdone" }); C.renderClock(); }
    App.changed({ sheet: App.sheet === "person" });
  }
  C.doHome = doHome;
  C.quickJob = function (t, m) { var s = st(); if (m.autopilot) { Life.queueTask(s, m, t); } else { t.by = m.id; m.manualTask = t.id; } App.Toast.show("Working: " + D.taskNames[t.type].toLowerCase() + ". Stay close until it's done.", { type: "good", key: "act" }); };
  // radio: plays while the game is in career; louder when you're inside
  C.syncRadio = function () {
    var s = st(), want = s && isCareer() && Life.radioOn(s) ? D.radioStations.find(function (x) { return x.id === s.radio.station; }) : null;
    if ((Audio2.radioStation() || null) !== (want || null)) Audio2.radio(want);
    if (want) { var me = s.household.members.find(function (m) { return m.id === s.controlled; }); Audio2.radioLevel(R.inside || (R.view === "fp" && me && Sim.inHouse(s, me.pos)) ? 1 : 0.35); }
  };

  // ---------- events ----------
  C.handle = function (evs) {
    if (!evs || !evs.length) return;
    var rebuild = {}, almanac = null, newInbox = false;
    evs.forEach(function (e) {
      if (e.t === "toast") {
        // routine farm news (eggs collected, plants watered) can skip the pop-up and go straight to the log
        var ch = st().settings.chatter || "normal", routine = (e.type === "good" || e.type === "info") && !e.action && !/birth|hatch|broody|lv|grown|well|vanback|proc|seeds|frostnip/.test(e.key || "");
        var quiet = routine && (ch === "quiet" || (ch === "normal" && st().time.speed > 1));
        App.Toast.show(e.msg, { type: e.type, key: e.key, quiet: quiet, action: e.action ? function () { App.Cmd[e.action](); } : null });
      }
      else if (e.t === "log") { st().log.push({ t: Date.now(), type: e.type || "info", msg: e.msg }); }
      else if (e.t === "obj") rebuild[e.id] = 1;
      else if (e.t === "inbox") { newInbox = true; App.Toast.show(e.msg + ". Tap to decide.", { type: "warn", key: "inbox", action: function () { App.openSheet("attention"); } }); }
      else if (e.t === "almanac") almanac = e.a;
      else if (e.t === "held") { App.Toast.show("Holding at 4 AM until you sleep", { type: "info", key: "held" }); C.renderClock(); }
    });
    Object.keys(rebuild).forEach(function (id) { R.rebuildObj(st(), id); });
    if (newInbox && st().settings.autoPause) { st().time.speed = 0; C.renderClock(); }
    if (almanac) { App.changed({ sheet: true }); if (st().settings.almanac === "popup") C.showAlmanac(almanac); else st().log.push({ t: Date.now(), type: "info", msg: "Almanac: " + almanac.date + ". " + almanac.tip }); }
    C.renderRailBadges();
  };
  C.renderRailBadges = function () {
    var b = document.querySelector('#rail [data-arg=attention]'); if (!b) return;
    var n = Life.attention(st()).length, old = b.querySelector(".rail-badge"); if (old) old.remove();
    if (n) { var i = document.createElement("span"); i.className = "rail-badge"; i.textContent = n; b.appendChild(i); }
    b.setAttribute("aria-label", "Needs attention" + (n ? ", " + n + " items" : ""));
  };

  // ---------- almanac ----------
  C.showAlmanac = function (a) {
    var y = a.y, u = st().settings.units;
    var lines = [];
    if (y.harvestLb) lines.push("Picked " + F.weight(y.harvestLb, u) + " of produce");
    if (y.eggs) lines.push("Collected " + y.eggs + " eggs");
    lines.push("Ate " + y.meals + " meals" + (y.homeMeals ? ", " + y.homeMeals + " mostly homegrown" : ""));
    if (y.saved > 0.5) lines.push("Homegrown food saved " + money(y.saved));
    if (y.groceries > 0.5) lines.push("Groceries cost " + money(y.groceries));
    if (y.feed > 0.5) lines.push("Animal feed cost " + money(y.feed));
    if (y.income > 0.5) lines.push("Paychecks brought in " + money(y.income));
    if (y.sales > 0.5) lines.push("Farm sales brought in " + money(y.sales));
    if (y.spoiledLb > 0.05) lines.push(F.weight(y.spoiledLb, u) + " of food spoiled");
    var w = a.weather || {};
    App.modalPauses = true;
    App.modal('<div class="almanac"><h2>The Farm Buddy Almanac</h2><p class="muted">' + esc(a.date) + '</p><p class="wx">Today: ' + esc(w.label || "") + ", high " + w.high + "°, low " + w.low + "°" + (w.frost ? ". Frost tonight." : "") + "</p>" + (window.Weather && Weather.forecastText(st()) ? '<p class="note"><b>Forecast:</b> ' + esc(Weather.forecastText(st())) + "</p>" : "") +
      "<h3>Yesterday</h3><ul>" + lines.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul>" +
      (a.attention.length ? "<h3>Needs attention</h3><ul>" + a.attention.slice(0, 5).map(function (x) { return "<li>" + esc(x.msg) + "</li>"; }).join("") + "</ul>" : "<p>Nothing needs you right now.</p>") +
      (a.tip ? '<p class="note"><b>Almanac tip:</b> ' + esc(a.tip) + "</p>" : "") +
      '<p class="muted">Money on hand: ' + money(a.money) + '</p><div class="row"><button class="btn pri" data-cmd="almanacOk">Start the day</button><button class="btn" data-cmd="almanacOpen" data-arg="attention">See what needs attention</button></div></div>');
    App.afterModal = function () { App.modalPauses = false; };
  };

  // ---------- sheets ----------
  var SH = App.SHEETS;
  SH.person = function () {
    var s = st(), m = Life.person(s, App.personId); if (!m) return { title: "Person", html: "" };
    var task = m.task && s.tasks.find(function (t) { return t.id === m.task; }), o = task && Sim.getObj(s, task.objId), h = "";
    h += "<p><b>" + esc(m.name) + "</b> is " + esc(ACT_LONG[m.mode] || m.mode) + (task && o ? ": " + D.taskNames[task.type].toLowerCase() + " at the " + esc(D.items[o.type].name.toLowerCase()) : "") + ".</p>";
    if (m.hired) {
      var sh = D.shifts[m.hired.shift];
      h += '<p class="muted">Hired help: ' + (m.hired.kind === "livein" ? "lives on the farm (room and board), " : "commutes in, ") + esc(sh.name.toLowerCase()) + ", " + window.Phone.daysLabel(m.hired.days) + ", " + money(m.hired.wage) + "/hr" + (Crew.isManager(s, m) ? " plus a manager's bonus" : "") + ". " + (window.Crew && Crew.onShift(s, m) ? "On the clock now." : "Off the clock.") + "</p>";
      h += '<div class="row"><button class="btn sm pri" data-cmd="phoneFor" data-arg="' + m.id + '">Give work</button><button class="btn sm" data-cmd="follow" data-arg="' + m.id + '" aria-pressed="' + (R.follow === m.id) + '">' + (R.follow === m.id ? "Stop following" : "Follow") + '</button><button class="btn sm ' + (Crew.isManager(s, m) ? "on" : "") + '" data-cmd="crewManager" data-arg="' + m.id + '" aria-pressed="' + Crew.isManager(s, m) + '">' + (Crew.isManager(s, m) ? "Manager ✓" : "Make manager") + "</button></div>";
    } else
    h += '<div class="row">' + (s.controlled === m.id ? '<span class="chip on">This is you</span>' : '<button class="btn sm" data-cmd="makeMe" data-arg="' + m.id + '">Make this you</button>') +
      '<button class="btn sm" data-cmd="follow" data-arg="' + m.id + '" aria-pressed="' + (R.follow === m.id) + '">' + (R.follow === m.id ? "Stop following" : "Follow") + "</button>" +
      '<button class="btn sm pri" data-cmd="takeControl" data-arg="' + m.id + '">Walk as ' + esc(m.name) + "</button>" +
      '<button class="chip ' + (m.autopilot ? "on" : "") + '" data-cmd="autopilot" data-arg="' + m.id + '" aria-pressed="' + !!m.autopilot + '">Autopilot ' + (m.autopilot ? "on" : "off") + "</button></div>" +
      '<div class="row" role="group" aria-label="Look after ' + esc(m.name) + '"><button class="btn sm" data-cmd="homeAct" data-arg="eat|' + m.id + '">Eat now</button><button class="btn sm" data-cmd="homeAct" data-arg="relax|' + m.id + '">Relax for an hour</button><button class="btn sm" data-cmd="homeAct" data-arg="sleep|' + m.id + '">' + Life.actionLabel(s, "sleep") + '</button>' + (s.objects.some(function (o) { return o.type === "radio"; }) ? '<button class="btn sm" data-cmd="radioOpen">Radio</button>' : "") + "</div>";
    h += "<h3>Needs</h3>" + ["fed", "rested", "comfort", "morale"].map(function (k) { var v = Math.round(m.needs[k]); return '<div class="need"><span>' + { fed: "Fed", rested: "Rested", comfort: "Comfort", morale: "Morale" }[k] + '</span><div class="bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + v + '" aria-label="' + k + '"><i style="width:' + v + "%;background:" + (v < 25 ? "var(--red)" : v < 50 ? "var(--gold)" : "var(--green)") + '"></i></div><b>' + v + (v < 25 ? " !" : "") + "</b></div>"; }).join("");
    var now = Life.abs(s), moods = (m.moods || []).filter(function (x) { return x.until > now; });
    h += "<h3>Mood</h3>" + (moods.length ? moods.map(function (x) { var md = D.moods[x.id]; return '<div class="mood"><span>' + esc(md.text) + '</span><span class="' + (md.val >= 0 ? "p" : "n") + '">' + (md.val >= 0 ? "+" : "") + md.val + "</span></div>"; }).join("") : '<p class="muted">Nothing special right now.</p>');
    var bud = Math.round(Life.farmBudget(m));
    h += "<h3>Farm time today</h3><p>" + Math.round(m.farmUsed) + " of " + bud + " minutes used" + (m.farms ? "" : " (doesn't farm)") + '. Change hours in Household.</p>';
    h += "<h3>Skills</h3>" + ["gardening", "animalcare", "processing", "beekeeping"].map(function (k) { var xp = m.xp[k] || 0, lv = Life.levelOf(xp), nxt = D.skillLevels[D.skillLevels.indexOf(lv) + 1], pct = nxt ? Math.round((xp - D.xpLevels[lv]) / (D.xpLevels[nxt] - D.xpLevels[lv]) * 100) : 100; return '<div class="need"><span>' + esc(D.skills.find(function (x) { return x.id === k; }).name) + '</span><div class="bar"><i style="width:' + pct + '%"></i></div><b style="font-size:11px">' + lv + "</b></div>"; }).join("");
    var open = s.tasks.filter(function (t) { return !t.done && Life.taskAllowed(s, m, t); }).slice(0, 12);
    h += "<h3>Jobs " + esc(m.name) + " could do</h3>" + (open.length ? open.map(function (t) { var ob = Sim.getObj(s, t.objId); return '<button class="listrow" data-cmd="doNext" data-arg="' + m.id + ":" + t.id + '">' + esc(D.taskNames[t.type]) + " · " + esc(ob ? (ob.crop ? D.crops[ob.crop].name : D.items[ob.type].name) : "") + "<span>" + Math.max(1, Math.round(t.left)) + " min" + (t.by ? (t.by === m.id ? " · doing" : " · taken") : "") + "</span></button>"; }).join("") : '<p class="muted">No jobs waiting.</p>');
    (App.personExtras || []).forEach(function (fn) { h += fn(s, m) || ""; }); // fishing and other outings
    return { title: m.name, html: h };
  };
  SH.chores = function () {
    var s = st(), so = Life.seedOrder(s), h = "";
    if (so.open && so.rows.length) {
      var todo = so.rows.filter(function (r) { return !r.have; });
      h += '<div class="card note"><h3>Seed order for ' + so.year + "</h3>" + (todo.length ? '<p>Order from the catalog now and save ' + Math.round(D.winter.earlyOrderOff * 100) + '% compared with buying seeds at planting time. Plants you\'ll start indoors or buy as transplants still need seed if you grow your own.</p><table><tr><th>Crop</th><th class="n">Plants</th><th class="n">Seed</th></tr>' + todo.map(function (r) { return "<tr><td>" + esc(r.name) + '</td><td class="n">' + r.plants + '</td><td class="n">' + money(r.cost) + "</td></tr>"; }).join("") + '</table><div class="row"><button class="btn sm pri" data-cmd="orderSeeds">Order seeds (' + money(so.total) + ")</button></div>" : "<p>✓ Seeds are ordered for everything in the plan.</p>") + "</div>";
    }
    h += '<p class="muted">Who does each kind of job. "Anyone" lets whoever is free pick it up. Kids only get age-appropriate jobs.</p>';
    var opts = [["any", "Anyone"]].concat(s.household.members.map(function (m) { return [m.id, m.name]; }));
    h += "<h3>Assignments</h3>" + Object.keys(D.taskNames).map(function (k) {
      return '<div class="row"><label>' + esc(D.taskNames[k]) + '<select data-cbind="' + k + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + ((s.chores[k] || {}).who === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label></div>";
    }).join("");
    var list = s.tasks.filter(function (t) { return !t.done; });
    h += "<h3>Today's jobs (" + list.length + ")</h3>" + (list.length ? '<table><tr><th>Job</th><th>Who</th><th class="n">Left</th></tr>' + list.map(function (t) { var o = Sim.getObj(s, t.objId), by = t.by && s.household.members.find(function (m) { return m.id === t.by; }); return "<tr><td>" + esc(D.taskNames[t.type]) + '<br><span class="muted">' + esc(o ? (o.crop ? D.crops[o.crop].name : D.items[o.type].name) : "") + "</span></td><td>" + (by ? esc(by.name) : '<span class="muted">waiting</span>') + '</td><td class="n">' + Math.max(1, Math.round(t.left)) + " min</td></tr>"; }).join("") + "</table>" : '<p class="muted">All caught up.</p>');
    var budget = s.household.members.reduce(function (a, m) { return a + Life.farmBudget(m); }, 0), need = list.reduce(function (a, t) { return a + t.left; }, 0);
    h += '<p class="' + (need > budget ? "warnnote" : "note") + '">Jobs waiting: about ' + Math.round(need) + " minutes. Your household gives about " + Math.round(budget) + " farm minutes a day.</p>";
    return { title: "Chores", html: h };
  };
  SH.pantry = function () {
    var s = st(), u = s.settings.units, T = Life.pantryTotals(s), h = "", ppl = s.household.members.reduce(function (a, m) { return a + Sim.eatFactor(m); }, 0);
    var perDay = { veg: D.demand.veg.lb / 365 * ppl, fruit: D.demand.fruit.lb / 365 * ppl, eggs: D.demand.eggs.n / 365 * ppl, meat: D.demand.meat.lb / 365 * ppl };
    h += '<div class="grid2">' + [["veg", "Vegetables"], ["fruit", "Fruit"], ["eggs", "Eggs"], ["meat", "Meat"]].map(function (b) { var q = T[b[0]] || 0, days = perDay[b[0]] ? q / perDay[b[0]] : 0; return '<div class="kpi"><small>' + b[1] + "</small><b>" + Sim.qtyFmt(b[0], q, u) + "</b><em>about " + Math.round(days) + " days for your household</em></div>"; }).join("") + "</div>";
    if (App.storageBars) h += App.storageBars();
    h += '<div class="row"><button class="chip ' + (s.settings.autoGroceries ? "on" : "") + '" data-cmd="careerToggle" data-arg="autoGroceries" aria-pressed="' + !!s.settings.autoGroceries + '">Buy groceries when we run short</button></div>';
    h += '<p class="muted">Meals use food that will spoil soonest first. Mark anything to eat first, or save it for later. Fresh food spoils fast: preserve the extra from the Kitchen panel, or tap Preserve on a row.</p>';
    var grp = {}; s.pantry.forEach(function (p) { var k = p.item + (p.home ? "" : "_store") + p.form + p.loc + p.name; if (!grp[k]) grp[k] = { item: p.item, name: p.name, home: p.home, bucket: p.bucket, qty: 0, spoil: p.spoil, loc: p.loc, form: p.form, quality: p.quality, id: p.id, safety: p.safety || "safe", worry: p.worry, jars: 0 }; grp[k].qty += p.qty; grp[k].spoil = Math.min(grp[k].spoil, p.spoil); });
    var rows = Object.keys(grp).map(function (k) { return grp[k]; }).sort(function (a, b) { return a.spoil - b.spoil; });
    h += "<h3>In storage (" + rows.length + ")</h3>" + (rows.length ? rows.map(function (p) {
      var left = p.spoil - s.time.day, pref = s.eatPrefs[p.item] || "normal"; // left = days until the oldest batch spoils
      if (p.safety && p.safety !== "safe") return '<div class="mcard ' + p.safety + '"><div class="row" style="margin:0"><b style="flex:1">' + esc(p.name) + "</b><span>" + F.weight(p.qty, u) + "</span></div>" +
        '<p style="margin:4px 0"><b>' + (p.safety === "unsafe" ? "⚠ Not safe to eat." : "⚠ Questionable.") + "</b> " + esc((p.worry || []).join(", ")) + ". Meals skip " + (p.safety === "unsafe" ? "these jars." : "this.") + "</p>" +
        '<div class="row"><button class="btn sm pri" data-cmd="pantryToss" data-arg="' + esc(p.name) + '">Toss it</button><button class="btn sm" data-cmd="pantryRisk" data-arg="' + esc(p.name) + '">Eat some anyway</button></div></div>';
      return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(p.name) + (p.home ? "" : ' <span class="muted">(store)</span>') + "</b><span>" + (p.bucket === "eggs" ? Math.round(p.qty) + " eggs" : p.bucket === "dairy" ? F.vol(p.qty, u) : F.weight(p.qty, u).replace(/^0 /, "<1 ")) + "</span></div>" +
        '<span class="muted">' + ({ fridge: "In the fridge", freezer: "In the freezer", dry: "In dry storage", counter: "On the counter", cellar: "In the root cellar" }[p.loc] || "") + " · quality " + Math.round(p.quality || 80) + " · " + (left > 900 ? "keeps a long time" : left <= 1 ? "oldest spoils by tomorrow" : left > 60 ? "keeps about " + Math.round(left / 30) + " more months" : "oldest keeps " + left + " more days") + "</span>" +
        '<div class="row">' + [["first", "Eat first"], ["normal", "Normal"], ["save", "Save it"]].map(function (o) { return '<button class="chip ' + (pref === o[0] ? "on" : "") + '" data-cmd="eatPref" data-arg="' + p.item + ":" + o[0] + '" aria-pressed="' + (pref === o[0]) + '">' + o[1] + "</button>"; }).join("") + (p.home && p.form === "fresh" && D.crops[p.item] ? '<button class="btn sm" data-cmd="preserveThis" data-arg="' + p.id + '">Preserve</button>' : "") + (p.home && window.Business ? (function () { var on = !!(s.biz && s.biz.sell[p.name]); return '<button class="chip ' + (on ? "on" : "") + '" data-cmd="sellToggle" data-arg="' + esc(p.name) + '" aria-pressed="' + on + '">Sell extras</button>'; })() : "") + "</div></div>";
    }).join("") : '<p class="muted">Nothing stored yet. Harvests, eggs and meat land here.</p>');
    var Y = s.stats.year;
    h += "<h3>This year</h3><table>" + [["Homegrown food eaten (worth)", money(Y.saved)], ["Groceries bought", money(Y.groceries)], ["Animal feed", money(Y.feed)], ["Harvested", F.weight(Y.harvestLb, u)], ["Eggs", Math.round(Y.eggs)], ["Farm sales", money(Y.sales || 0)], ["Spoiled", F.weight(Y.spoiledLb, u)]].map(function (r) { return "<tr><td>" + r[0] + '</td><td class="n">' + r[1] + "</td></tr>"; }).join("") + "</table>";
    return { title: "Pantry", html: h };
  };
  SH.attention = function () {
    var s = st(), h = "", inbox = s.inbox.filter(function (i) { return !i.snooze || i.snooze <= s.time.day; });
    if (inbox.length) h += "<h3>Decisions</h3>" + inbox.map(function (i) {
      if (i.kind === "sick") {
        var f = Herd.find(s, i.animalId), X = f && Threats.illness(s, f.h); if (!X) return "";
        return '<div class="mcard"><b>' + esc(i.msg) + '</b><p class="muted" style="margin:4px 0">' + esc(X.why) + '</p><div class="row">' +
          '<button class="btn sm pri" data-cmd="sickDo" data-arg="' + i.id + ':home">Treat at home: ' + esc(X.home.name.toLowerCase()) + " (" + money(X.home.cost) + ", " + X.home.min + " min)</button>" +
          '<button class="btn sm" data-cmd="sickDo" data-arg="' + i.id + ':vet">Call the vet (' + money(Math.max(D.health.vetVisit, D.health.vetVisit + X.vet - D.health.vetVisit * 0.5)) + ", faster)</button>" +
          '<button class="btn sm" data-cmd="sickDo" data-arg="' + i.id + ':wait">Wait and watch</button></div>' + (X.die && Threats.deathsOn(s) ? '<span class="muted">Left alone, this can be fatal.</span>' : "") + "</div>";
      }
      if (i.kind === "grownup") return '<div class="mcard"><b>' + esc(i.msg) + '</b><div class="row"><button class="btn sm pri" data-cmd="inbox" data-arg="' + i.id + ':stay">Stay and farm</button><button class="btn sm" data-cmd="inbox" data-arg="' + i.id + ':go">Head out into the world</button></div></div>';
      if (!D.animals[i.animal]) return '<div class="mcard"><b>' + esc(i.msg || "") + "</b></div>";
      var a = D.animals[i.animal];
      return '<div class="mcard"><b>' + esc(a.name) + "</b>: " + i.head + " ready, about " + F.weight(i.meatLb, s.settings.units) + " of meat.<div class=\"row\">" +
        '<button class="btn sm pri" data-cmd="inbox" data-arg="' + i.id + ':pay">Pay a processor (' + money(i.fee) + ")</button>" +
        '<button class="btn sm" data-cmd="inbox" data-arg="' + i.id + ':diy">Do it ourselves (about ' + Math.round(i.hrs * 10) / 10 + " hr)</button>" +
        '<button class="btn sm" data-cmd="inbox" data-arg="' + i.id + ':wait">Wait a week</button></div><span class="muted">Waiting costs more feed. Doing it yourself takes real time and a strong stomach.</span></div>';
    }).join("");
    var list = Life.attention(s).filter(function (x) { return x.kind !== "inbox"; });
    h += "<h3>Needs attention</h3>" + (list.length ? list.map(function (x) {
      var cmd = x.kind === "person" ? 'data-cmd="person" data-arg="' + x.id + '"' : x.kind === "pantry" ? 'data-cmd="rail" data-arg="pantry"' : x.kind === "task" || x.kind === "hours" ? 'data-cmd="rail" data-arg="chores"' : 'data-cmd="rail" data-arg="ledger"';
      return '<button class="listrow" ' + cmd + ">" + esc(x.msg) + "<span>Open</span></button>";
    }).join("") : '<p class="muted">All good for now.</p>');
    var a = s.almanacs[s.almanacs.length - 1];
    if (a) h += '<h3>This morning\'s almanac</h3><p>' + esc(a.tip) + '</p><button class="btn sm" data-cmd="almanacShow">Read it again</button>';
    return { title: "Needs attention", html: h };
  };

  // ---------- inspector additions ----------
  C.inspectExtra = function (o) {
    if (!isCareer()) return "";
    var s = st(), h = "", it = D.items[o.type];
    if (o.crop && o.g) {
      var c = D.crops[o.crop], g = o.g;
      h += '<p class="note"><b>Now:</b> ' + esc(Life.cropStatus(s, o)) + "</p><div class=\"row\">";
      if (g.st === "ready" && g.accum > 0.01) h += '<button class="btn sm pri" data-cmd="objTask" data-arg="harvest">Pick it next</button>';
      if ((g.st === "growing" || g.st === "ready") && !o.drip) h += '<button class="btn sm" data-cmd="objTask" data-arg="water">Water it next</button>';
      if (g.st === "planned" && Life.plantWindow(s, c, o)) h += '<button class="btn sm pri" data-cmd="objTask" data-arg="plant">Plant it next</button>';
      if (g.st === "resting" && !Life.isPerennial(c)) h += '<button class="btn sm" data-cmd="replant">' + (Life.plantWindow(s, c, o) ? "Plant again now" : "Plant again next season") + "</button>";
      h += "</div>";
    }
    if (o.type === "woodpile") {
      var w = Life.wood(s);
      h += '<p class="note"><b>Firewood:</b> ' + (Math.round((o.split || 0) * 100) / 100) + " cord split and stacked" + ((o.unsplit || 0) ? ", " + (Math.round(o.unsplit * 100) / 100) + " cord still to split" : "") + " · holds " + D.items.woodpile.cordCap + " cords</p>";
      h += '<p class="muted">' + (s.objects.some(function (q) { return q.type === "woodstove"; }) ? "The wood stove burns it on cold days and cuts the heating bill." : "Add a wood stove inside the house (Build, Furniture) to burn it.") + " A cord is a stack 4 ft high, 4 ft deep and 8 ft long.</p>";
      h += '<div class="row"><button class="btn sm" data-cmd="buyWood" data-arg="split">Buy half a cord, split (' + money(D.winter.cordSplit / 2) + ')</button><button class="btn sm" data-cmd="buyWood" data-arg="unsplit">Buy half a cord to split yourself (' + money(D.winter.cordUnsplit / 2) + ')</button></div>';
    }
    if (o.type === "seedshelf") h += '<p class="note">Seeds get started here ' + "4 to 10 weeks before your last frost (around " + Life.frostLabel(s) + "). Chores show up on their own for anything in the plan that does better from transplants.</p>";
    if (o.animals && o.a) {
      var eggs = Object.keys(o.a.eggs).reduce(function (a, k) { return a + Math.floor(o.a.eggs[k]); }, 0);
      h += '<p class="note"><b>Today:</b> ' + (o.a.fed ? "fed ✓" : "not fed yet ✗") + (eggs ? " · " + eggs + " eggs waiting" : "") + Object.keys(o.a.batch || {}).map(function (k) { var b = o.a.batch[k]; return " · " + D.animals[k].name.toLowerCase() + " batch: day " + (s.time.day - b.start) + " of " + D.animals[k].batchWeeks * 7; }).join("") + '</p><div class="row">';
      if (!o.a.fed) h += '<button class="btn sm pri" data-cmd="objTask" data-arg="feed">Feed them next</button>';
      if (eggs) h += '<button class="btn sm" data-cmd="objTask" data-arg="eggs">Collect eggs next</button>';
      h += "</div>";
    }
    if (o.herd) h += herdPanel(s, o);
    if (o.animals && window.Threats) h += defensePanel(s, o);
    if (window.Farmwork) h += feedPanel(s, o);
    if (window.Phone) h += Phone.objGear(s, o);
    if (o.crop && o.g && window.Threats) h += pestPanel(s, o);
    (App.objExtras || []).forEach(function (fn) { h += fn(s, o) || ""; }); // fishing, hive splits and the like
    return h;
  };
  function feedPanel(s, o) {
    var h = "";
    if (o.type === "paddock") {
      var cap = Farmwork.paddockCap(o), pct = Math.round(100 * (o.pasture != null ? o.pasture : cap * 0.6) / cap), on = s.objects.filter(function (q) { return q.paddock === o.id && Farmwork.demand(s, q); });
      h += "<h3>Pasture</h3>" + App.meterBar(pct) + '<p class="muted">Grass ' + pct + "%" + (o.over ? " · overgrazed: it grows back slowly and worms get worse" : "") + ". " + (on.length ? "Grazing here: " + on.map(function (q) { return D.items[q.type].name.toLowerCase(); }).join(", ") + "." : "Nobody's grazing here.") + " " + esc(D.feed.note) + "</p>";
      var pens = s.objects.filter(function (q) { return q.herd && Farmwork.demand(s, q) && q.paddock !== o.id; });
      if (pens.length) h += '<div class="row">' + pens.map(function (q) { return '<button class="btn sm" data-cmd="padMove" data-arg="' + q.id + '">Move the ' + esc(D.items[q.type].name.toLowerCase()) + " animals here</button>"; }).join("") + "</div>";
      return h;
    }
    if (o.herd && Farmwork.demand(s, o)) {
      var share = Math.round(((o.a && o.a.pastureShare) || 0) * 100);
      h += "<h3>Feed</h3><p class=\"muted\">" + (o.paddock ? "Pasture covers about " + share + "% of what they eat." : "No paddock, so it's all bought feed and hay. A paddock lets them graze.") + " Hay on hand: " + Math.floor(s.hay || 0) + " of " + Farmwork.hayCap(s) + " bales" + ((s.hay || 0) > Farmwork.hayCap(s) - D.feed.tarpBales ? " (some under a tarp, slowly spoiling)" : "") + ".</p>" +
        '<div class="row"><button class="btn sm" data-cmd="buyHay" data-arg="10">Buy 10 bales (' + money(10 * Farmwork.hayPrice(s)) + ')</button><button class="btn sm" data-cmd="buyHay" data-arg="50">Buy 50 bales (' + money(50 * Farmwork.hayPrice(s)) + ")</button></div><p class=\"muted\">Hay is about " + money(D.feed.haySummer) + " a bale in summer and " + money(D.feed.hayWinter) + " in winter. Stock up early.</p>";
    }
    if (o.animals && Object.keys(o.animals).some(function (k) { var g = D.animals[k] && D.animals[k].group; return g === "poultry" || g === "pig"; }) && (s.scraps || 0) > 1) h += '<p class="muted">Kitchen scraps on hand: about ' + Math.round(s.scraps) + " lb. The chickens and pigs get them before bought feed.</p>";
    if (o.type === "procshed") { var act = s.tasks.find(function (t) { return t.type === "process" && t.objId === o.id && !t.done; }); h += '<p class="note">' + (act ? "Working: " + act.ids.length + " animal" + (act.ids.length > 1 ? "s" : "") + " in the queue, " + Math.round(act.left) + " minutes left." : "Nothing going on. Mark animals to process in their pen.") + "</p>"; }
    return h;
  }
  function defensePanel(s, o) {
    var ups = Threats.upgrades(o), up = o.upg || {}, h = "<h3>Keeping them safe</h3>";
    var preds = Threats.predatorsHere(s).filter(function (p) { var pr = p.prey; return Object.keys(o.animals).some(function (k) { var g = D.animals[k].group; return o.animals[k] && (pr.indexOf(g) >= 0 || (g === "poultry" && (pr.indexOf("eggs") >= 0 || pr.indexOf("young") >= 0))); }); });
    if (preds.length) h += '<p class="muted">Around here: ' + esc(preds.map(function (p) { return p.name.replace(/^(A|An) /, "").toLowerCase(); }).join(", ")) + ".</p>";
    if (ups.indexOf("autodoor") >= 0) h += '<p class="note">' + (up.autodoor ? "The automatic door closes at dusk. ✓" : o.a && o.a.lockedDay === s.time.day - 1 ? "Locked up last night. ✓" : "Wasn't locked up last night. Night predators love an open door.") + "</p>";
    h += '<div class="row">' + ups.map(function (k) { var u = D.defenses[k]; return up[k] ? '<span class="chip on">' + esc(u.name) + " ✓</span>" : '<button class="btn sm" data-cmd="penUpgrade" data-arg="' + k + '">' + esc(u.name) + " (" + money(u.cost) + ")</button>"; }).join("") + "</div>";
    var fz = D.defenses.fence[Threats.fenceType(s)];
    h += '<p class="muted">Fence: ' + esc(fz.name) + ". " + (s.objects.some(function (q) { return q.type === "electricnet"; }) ? "Electric netting is up. " : "") + (s.objects.some(function (q) { return q.animals && q.animals.lgd; }) ? "A guardian dog is on duty." : "A guardian dog, donkey or llama helps a lot.") + "</p>";
    return h;
  }
  function pestPanel(s, o) {
    var g = o.g, fx = o.fix || {}, h = "", P = g.pest && Threats.pestById(g.pest.id);
    if (P) h += '<p class="note"><b>' + esc(P.name) + ": " + (g.pest.lvl > 60 ? "bad" : g.pest.lvl > 30 ? "getting worse" : "a few") + ".</b> " + esc(P.sign) + ". " + esc(P.fix) + '</p><div class="row"><button class="btn sm pri" data-cmd="objTask" data-arg="pests">Deal with them next</button></div>';
    var fixes = ["cover", "net", "bt", "soap", "ladybugs"];
    h += '<div class="row">' + fixes.map(function (k) { var F = D.pestFixes[k], on = (k === "cover" || k === "net") && fx[k], sprayed = (k === "bt" || k === "soap") && fx.sprayUntil >= s.time.day && fx.sprayVs === F.vs; return '<button class="btn sm ' + (on ? "on" : "") + '" data-cmd="bedFix" data-arg="' + k + '" aria-pressed="' + !!on + '" title="' + esc(F.note) + '">' + esc(F.name) + (on ? " ✓ (remove)" : " (" + money(F.cost) + ")") + "</button>"; }).join("") + "</div>";
    return h;
  }
  // the herd: every animal by name, with breeding controls
  function herdPanel(s, o) {
    Herd.ensureHerd(s, o); var sp0 = o.herd.map(function (x) { return x.sp; }).find(function (sp) { return Herd.breedInfo(sp); }), b = sp0 && Herd.breedInfo(sp0);
    var h = "<h3>The " + (b ? b.kind === "chicken" ? "flock" : b.kind === "goat" || b.kind === "sheep" || b.kind === "cattle" ? "herd" : b.kind + "s" : "animals") + " (" + o.herd.length + ")</h3>";
    var cap = D.items[o.type].cap; if (o.herd.length > cap) h += '<p class="note" style="color:var(--red)"><b>Crowded:</b> room for about ' + cap + ". Sell some, or build another pen.</p>";
    if (b) {
      var male = o.herd.some(function (x) { return Herd.breedInfo(x.sp) === b && x.sex === "m" && !Herd.isYoung(s, x); });
      h += '<div class="row"><button class="chip ' + (o.breed ? "on" : "") + '" data-cmd="penBreed" aria-pressed="' + !!o.breed + '">Breeding ' + (o.breed ? "on" : "off") + "</button>";
      if (!male) h += '<button class="btn sm" data-cmd="penMale">Buy a ' + b.mName + " (" + money(D.animals[b.kind === "chicken" ? "rooster" : sp0].cost) + ")</button>";
      if (b.stud && !male) h += '<button class="btn sm" data-cmd="penStud">Book ' + esc(b.studName || "a " + b.mName + "'s stud service") + " (" + money(b.stud) + ")</button>";
      if (b.incubate) h += '<button class="btn sm" data-cmd="penIncubate">Put eggs in the incubator</button>';
      h += "</div>";
      h += '<p class="muted">' + (b.incubate ? "With a " + b.mName + " around, hens sometimes go broody in spring and summer and hatch " + b.young + "s themselves (" + b.incubate + " days). Or hatch fertile eggs in an incubator." : "Pregnancy takes about " + Math.round(b.gest / 30.4) + " months" + (b.season === "fall" ? ", and they come into season in fall" : "") + (b.lactDays ? ". Does and cows only make milk after giving birth, for about " + Math.round(b.lactDays / 30.4) + " months, and they need milking twice a day." : ".")) + (o.stud && o.stud.until >= s.time.day ? " <b>Stud service booked for " + (o.stud.until - s.time.day) + " more days.</b>" : "") + "</p>";
    } else { var nb = Object.keys(o.animals).map(function (k) { return D.noBreed[k]; }).filter(Boolean)[0]; if (nb) h += '<p class="muted">' + esc(nb) + "</p>"; }
    var rows = o.herd.slice().sort(function (a, c) { return a.born - c.born; });
    h += '<ul class="herd">' + rows.map(function (x) {
      var st2 = Herd.status(s, x);
      return '<li class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(x.name) + ' <span class="muted">' + (x.sex === "m" ? "♂" : "♀") + " " + esc(Herd.noun(s, x)) + ", " + Herd.ageLabel(s, x) + "</span></b></div>" +
        (st2.length ? '<p class="muted" style="margin:2px 0">' + esc(st2.join(" · ")) + "</p>" : "") +
        '<div class="row" style="margin:4px 0 0"><button class="btn sm" data-cmd="herdRename" data-arg="' + x.id + '" aria-label="Rename ' + esc(x.name) + '">Rename</button><button class="btn sm ' + (x.pet ? "on" : "") + '" data-cmd="herdPet" data-arg="' + x.id + '" aria-pressed="' + !!x.pet + '">' + (x.pet ? "Pet ♥" : "Make a pet") + '</button><button class="btn sm" data-cmd="herdSell" data-arg="' + x.id + '">Sell</button>' + (window.Farmwork && !x.pet && !x.booked && D.processing.dressed[x.sp] ? '<button class="btn sm ' + (x.mark ? "on" : "") + '" data-cmd="herdMark" data-arg="' + x.id + '" aria-pressed="' + !!x.mark + '">' + (x.mark ? "Marked to process" : "Process") + "</button>" : x.booked ? '<span class="chip">' + (x.booked === "van" ? "going with the van" : "headed to the shed") + "</span>" : "") + "</div></li>";
    }).join("") + "</ul>";
    h += '<p class="muted">Pets never get sold or processed, and they keep eating after they retire.</p>';
    if (window.Farmwork) {
      var mk = Farmwork.marked(s, o);
      if (mk.length) { var pl = Farmwork.plan(s, mk), cut = s.settings.cutMeat !== false;
        h += '<div class="card note"><b>' + mk.length + " marked to process</b>, about " + F.weight(pl.lb, s.settings.units) + " of meat.<div class=\"row\">" +
          (pl.diyOk ? '<button class="btn sm pri" data-cmd="procDiy">Do it ourselves in the shed (about ' + Math.round((pl.mins + (cut ? pl.lb * D.processing.cutMinPerLb : 0)) / 6) / 10 + " hr)</button>" : "") +
          '<button class="btn sm" data-cmd="procVan">Book the mobile processor (' + money(pl.fee) + ")</button>" +
          '<button class="chip ' + (cut ? "on" : "") + '" data-cmd="procCut" aria-pressed="' + cut + '">Cut and wrap ourselves</button></div><span class="muted">' + (pl.plucker ? "The feather plucker speeds up poultry. " : "A feather plucker would make poultry much faster. ") + "The shed keeps the hard part out of sight. Whole birds and carcasses go straight to the freezer if there's room.</span></div>"; }
    }
    return h;
  }
  C.ledgerExtra = function () {
    if (!isCareer()) return "";
    var s = st(), Y = s.stats.year, u = s.settings.units;
    return '<h3>This year so far</h3><div class="grid2"><div class="kpi"><small>Money on hand</small><b>' + money(s.money) + '</b></div><div class="kpi good"><small>Homegrown food eaten</small><b>' + money(Y.saved) + '</b></div><div class="kpi"><small>Groceries bought</small><b>' + money(Y.groceries) + '</b></div><div class="kpi"><small>Feed and fees</small><b>' + money(Y.feed + Y.fees) + '</b></div><div class="kpi"><small>Harvested</small><b>' + F.weight(Y.harvestLb, u) + '</b></div><div class="kpi"><small>Paychecks</small><b>' + money(Y.income) + "</b></div></div><p class=\"muted\">The plan below is the projection. The numbers above are what has actually happened in your game.</p>";
  };

  // ---------- start a career ----------
  C.startModal = function () {
    var today = new Date().toISOString().slice(0, 10);
    App.modal('<h2>Start a career</h2><p class="muted">Time runs, crops grow, people eat, and money comes and goes. It\'s cozy: nothing dies of neglect, it just costs you.</p>' +
      '<div class="row"><label>Your farm<select id="cfFarm"><option value="sample">The sample farm</option><option value="auto">My saved plan (autosave)</option><option value="blank">A bare quarter acre</option></select></label>' +
      '<label>Starting money<select id="cfMoney"><option value="20000">Comfortable: $20,000</option><option value="5000" selected>Normal: $5,000</option><option value="1000">Tight: $1,000</option></select></label></div>' +
      '<div class="row"><label>Start on<select id="cfWhen"><option value="today">Today (' + today + ')</option><option value="spring">The start of spring</option><option value="pick">A date I pick</option></select></label><label>Date<input type="date" id="cfDate" value="' + today + '"></label></div>' +
      '<div class="row"><button class="chip" id="cfHold" data-cmd="cfToggle" data-arg="cfHold" aria-pressed="false">Hold at 4 AM until I sleep</button><button class="chip on" id="cfAlm" data-cmd="cfToggle" data-arg="cfAlm" aria-pressed="true">Morning almanac pops up</button></div>' +
      '<p class="muted" id="cfMsg" role="status"></p><div class="row"><button class="btn pri" data-cmd="careerGo">Start</button><button class="btn" data-cmd="modalClose">Cancel</button></div>');
  };

  // ---------- commands ----------
  var Cmd = {
    speed: function (a) { st().time.speed = +a; st().time.held = st().time.held && +a === 0; C.renderClock(); },
    sleep: function () {
      var r = Life.sleep(st()); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "sleepno" }); return; }
      App.Toast.show("Slept until 6 AM", { type: "good", key: "slept" }); C.handle(r.evs); C.renderClock(); App.changed({});
    },
    person: function (id) { App.personId = id; App.openSheet("person"); },
    follow: function (id) { R.follow = R.follow === id ? null : id; if (R.follow && R.view === "fp") App.setView("diorama"); App.renderSheet(); C.renderPeople(); },
    makeMe: function (id) { st().controlled = id; App.renderSheet(); C.renderPeople(); },
    homeAct: function (arg) { var p = String(arg).split("|"), s = st(), m = Life.person(s, p[1] || s.controlled); if (m) doHome(p[0], m); },
    radioOpen: function () {
      var s = st(); if (!s.objects.some(function (o) { return o.type === "radio"; })) { App.Toast.show("Buy a radio first (Build, Furniture)", { type: "info", key: "radio" }); return; }
      var cur = s.radio && s.radio.on ? s.radio.station : null;
      App.modal('<h2>Radio</h2><p class="muted">Music around the house lifts everyone\'s Morale while they\'re home. ' + esc(D.radioNote) + '</p><div class="col" role="radiogroup" aria-label="Stations">' +
        D.radioStations.map(function (r) { return '<button class="btn" role="radio" aria-checked="' + (cur === r.id) + '" data-cmd="radioSet" data-arg="' + r.id + '"' + (cur === r.id ? ' style="background:var(--ink);color:var(--paper)"' : "") + '><b>' + esc(r.name) + '</b><br><small>' + esc(r.genre) + "</small></button>"; }).join("") +
        '</div><div class="row"><button class="btn" data-cmd="radioSet" data-arg="">Turn it off</button><button class="btn pri" data-cmd="modalClose">Done</button></div>');
    },
    radioSet: function (id) { var s = st(); Audio2.unlock(); Life.setRadio(s, id || null); C.syncRadio(); App.closeModal(); var r = D.radioStations.find(function (x) { return x.id === id; }); App.Toast.show(r ? "Radio on: " + r.name : "Radio off", { type: "info", key: "radio" }); },
    buyWood: function (kind) { var s = st(), r = Life.buyWood(s, kind, 0.5); if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "wood" }); return; } App.Toast.show("Half a cord " + (kind === "split" ? "of split firewood delivered" : "of logs delivered. Splitting it is on the chore list") + " (" + money(r.cost) + ")", { type: "good", key: "wood" }); R.rebuildObj(s, r.obj.id); App.changed({}); },
    orderSeeds: function () { var s = st(), r = Life.orderSeeds(s); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "seeds" }); return; } App.Toast.show("Seeds ordered for " + r.n + " crops (" + money(r.cost) + "). They'll be here when it's time.", { type: "good", key: "seeds" }); App.changed({}); },
    herdMark: function (id) { var r = Farmwork.mark(st(), id); if (r && r.pet) App.Toast.show("Pets are never processed", { type: "info", key: "mark" }); App.changed({}); },
    procDiy: function () { var s = st(), o = Sim.getObj(s, App.sel), r = Farmwork.diy(s, Farmwork.marked(s, o), s.settings.cutMeat !== false); App.Toast.show(r.ok ? "On the chore list at the processing shed (about " + Math.round(r.mins / 6) / 10 + " hours)." : r.reason, { type: r.ok ? "info" : "warn", key: "proc" }); App.changed({}); },
    procVan: function () { var s = st(), o = Sim.getObj(s, App.sel), r = Farmwork.bookVan(s, Farmwork.marked(s, o)); App.Toast.show(r.ok ? "The mobile processor is booked for " + Life.dateLabel(s, r.day) + " (" + money(r.fee) + ")." : r.reason, { type: r.ok ? "good" : "warn", key: "van" }); App.changed({}); },
    procCut: function () { var s = st(); s.settings.cutMeat = s.settings.cutMeat === false; App.changed({}); },
    padMove: function (id) { var s = st(), q = Sim.getObj(s, id); Farmwork.moveTo(s, q, App.sel); App.Toast.show("Moved them to this paddock", { type: "good", key: "pad" }); App.changed({}); },
    buyHay: function (n) { var s = st(), r = Farmwork.buyHay(s, +n); App.Toast.show(r.ok ? r.n + " bales stacked (" + money(r.cost) + ")" : r.reason, { type: r.ok ? "good" : "warn", key: "hay" }); s.objects.forEach(function (q) { if (q.type === "hayshed" || q.type === "barn") R.rebuildObj(s, q.id); }); App.changed({}); },
    sickDo: function (a) { var p = a.split(":"), r = Threats.treat(st(), p[0], p[1]); if (r && r.evs) C.handle(r.evs); App.renderSheet(); C.renderRailBadges(); },
    penUpgrade: function (k) { var s = st(), o = Sim.getObj(s, App.sel), r = Threats.buyUpgrade(s, o, k); if (!r.ok) { App.Toast.show(r.reason || "Can't", { type: "info", key: "upg" }); return; } App.Toast.show(r.name + " done (" + money(r.cost) + ")", { type: "good", key: "upg" }); R.rebuildObj(s, o.id); App.changed({}); },
    bedFix: function (k) { var s = st(), o = Sim.getObj(s, App.sel), r = Threats.bedFix(s, o, k); if (!r.ok) return; App.Toast.show(r.off ? r.name + " taken off" : r.name + (r.cost ? " (" + money(r.cost) + ")" : ""), { type: "good", key: "fix" }); R.rebuildObj(s, o.id); App.changed({}); },
    penBreed: function () { var o = Sim.getObj(st(), App.sel); if (!o) return; o.breed = !o.breed; App.Toast.show("Breeding " + (o.breed ? "on" : "off"), { type: "info", key: "breed" }); App.changed({}); },
    penMale: function () { var s = st(), o = Sim.getObj(s, App.sel), r = Herd.buyMale(s, o); if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "male" }); return; } o.breed = true; App.Toast.show("A new " + r.noun + " joined (" + money(r.cost) + "). Breeding is on.", { type: "good", key: "male" }); R.rebuildObj(s, o.id); App.changed({}); },
    penStud: function () { var s = st(), o = Sim.getObj(s, App.sel), r = Herd.bookStud(s, o); if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "stud" }); return; } o.breed = true; App.Toast.show("Booked " + r.what + " for the next 30 days (" + money(r.cost) + ")", { type: "good", key: "stud" }); App.changed({}); },
    penIncubate: function () { var s = st(), o = Sim.getObj(s, App.sel), r = Herd.incubate(s, o, 12); if (!r.ok) { App.Toast.show(r.reason, { type: "warn", key: "incub" }); return; } App.Toast.show(r.n + " eggs are in the incubator. Hatching in " + r.days + " days.", { type: "good", key: "incub" }); App.changed({}); },
    herdRename: function (id) { var f = Herd.find(st(), id); if (!f) return; App.modal('<h2>Rename ' + esc(f.h.name) + '</h2><label>Name<input type="text" id="herdName" maxlength="24" value="' + esc(f.h.name) + '"></label><div class="row"><button class="btn pri" data-cmd="herdRenameGo" data-arg="' + id + '">Save</button><button class="btn" data-cmd="modalClose">Cancel</button></div>'); },
    herdRenameGo: function (id) { Herd.rename(st(), id, document.getElementById("herdName").value.trim()); App.closeModal(); App.changed({}); },
    herdPet: function (id) { var p = Herd.setPet(st(), id), f = Herd.find(st(), id); App.Toast.show(f.h.name + (p ? " is a pet now. Never sold or processed." : " isn't a pet anymore"), { type: "info", key: "pet" }); App.changed({}); },
    herdSell: function (id) { var f = Herd.find(st(), id); if (!f) return; if (f.h.pet) { App.Toast.show(f.h.name + " is a pet. Unmark them first if you really mean it.", { type: "warn", key: "sell" }); return; } var r = Herd.sell(st(), id); App.Toast.show("Sold " + r.name + " for " + money(r.price), { type: "info", key: "sell" }); R.rebuildObj(st(), f.o.id); App.changed({}); },
    pantryToss: function (name) { App.closeModal(); var r = Life.toss(st(), name); if (r.ok) App.Toast.show("Tossed. Jars washed and back on the shelf.", { type: "info", key: "toss" }); App.changed({}); },
    pantryRisk: function (name) {
      var s = st(), m = s.household.members.find(function (x) { return x.id === s.controlled; }), g = Life.pantryGroup(s, name), bad = g.some(function (p) { return p.safety === "unsafe"; });
      App.modal("<h2>Eat it anyway?</h2><p>" + (bad ? "These jars weren't processed safely. In real life, improperly canned low-acid food can carry botulism, which can be deadly and you can't see, smell or taste it. When in doubt, throw it out." : "This batch is questionable. It might be fine. It might not.") + '</p><p class="muted">In the game, ' + esc(m.name) + " can risk it. Getting sick means time in bed.</p>" +
        '<div class="row"><button class="btn" data-cmd="pantryRiskGo" data-arg="' + esc(name) + '">' + esc(m.name) + ' eats some</button><button class="btn pri" data-cmd="pantryToss" data-arg="' + esc(name) + '">Toss it instead</button><button class="btn" data-cmd="modalClose">Cancel</button></div>');
    },
    pantryRiskGo: function (name) { var s = st(), m = s.household.members.find(function (x) { return x.id === s.controlled; }), r = Life.eatAnyway(s, m, name); App.closeModal(); if (!r.ok) return; App.Toast.show(r.msg, { type: r.sick === "bad" ? "bad" : r.sick ? "warn" : "info", key: "risk" }); App.changed({}); C.renderPeople(); },
    eatNow: function () { var s = st(), m = s.household.members.find(function (x) { return x.id === s.controlled; }); if (!m) return; var r = Life.eatNow(s, m); if (!r.ok) { App.Toast.show(r.reason, { type: "info", key: "eatno" }); return; } C.handle(r.evs); App.Toast.show(m.name + " ate", { type: "good", key: "ate" }); },
    stayHome: function () { var s = st(), m = s.household.members.find(function (x) { return x.id === s.controlled; }); if (!m) return; m.stayHome = s.time.day; App.Toast.show(m.name + " is staying home today. No pay for today.", { type: "warn", key: "stay" }); },
    autopilot: function (id) { var m = st().household.members.find(function (x) { return x.id === id; }); m.autopilot = !m.autopilot; App.renderSheet(); },
    takeControl: function (id) {
      var s = st(), m = s.household.members.find(function (x) { return x.id === id; }); if (!m) return;
      s.controlled = id; if (m.where !== "out") { m.pos = Object.assign({}, Life.doorPoint(s)); m.where = "out"; }
      R.cam.walk.x = m.pos.x; R.cam.walk.z = m.pos.z; App.closeSheet(); App.setView("fp");
      App.Toast.show("You're walking as " + m.name + ". Walk up to something and press Do job.", { type: "info", key: "ctl" });
    },
    doNext: function (a) { var p = a.split(":"), s = st(), m = Life.person(s, p[0]), t = s.tasks.find(function (x) { return x.id === p[1]; }); if (m && t) { Life.queueTask(s, m, t); App.Toast.show(m.name + " will do that next", { type: "info", key: "q" }); App.renderSheet(); } },
    objTask: function (type) {
      var s = st(), o = Sim.getObj(s, App.sel); if (!o) return; var t = Life.taskFor(s, o, type); if (!t) { App.Toast.show("Nothing to do there right now", { type: "info" }); return; }
      var m = s.household.members.find(function (x) { return x.id === s.controlled; });
      if (m && !Life.taskAllowed(s, m, t)) m = s.household.members.find(function (x) { return Life.taskAllowed(s, x, t) && x.farms; });
      if (!m) { App.Toast.show("No one in the household can do that job", { type: "warn" }); return; }
      Life.queueTask(s, m, t); if (!m.autopilot && R.view !== "fp") m.autopilot = true;
      App.Toast.show(m.name + " will " + D.taskNames[type].toLowerCase() + " next", { type: "info", key: "q" }); App.renderSheet();
    },
    replant: function () { var s = st(), o = Sim.getObj(s, App.sel); if (!o || !o.g) return; o.g.st = "planned"; o.g.stage = 0; if (Life.plantWindow(s, D.crops[o.crop], o)) Life.taskFor(s, o, "plant"); App.Toast.show(Life.plantWindow(s, D.crops[o.crop]) ? "Planting added to the chores" : "It'll be planted when the season opens", { type: "info" }); App.renderSheet(); },
    eatPref: function (a) { var p = a.split(":"); if (p[1] === "normal") delete st().eatPrefs[p[0]]; else st().eatPrefs[p[0]] = p[1]; App.renderSheet(); },
    careerToggle: function (k) { st().settings[k] = !st().settings[k]; App.renderSheet(); },
    inbox: function (a) { var p = a.split(":"), r = Life.resolveInbox(st(), p[0], p[1]); if (r) C.handle(r.evs); App.renderSheet(); C.renderRailBadges(); },
    almanacOk: function () { App.closeModal(); },
    almanacOpen: function (s) { App.closeModal(); App.openSheet(s); },
    almanacShow: function () { var a = st().almanacs[st().almanacs.length - 1]; if (a) C.showAlmanac(a); },
    fpAct: function () {
      var s = st(); if (!isCareer()) { App.Toast.show("Jobs start when you play a career", { type: "info" }); return; }
      var m = s.household.members.find(function (x) { return x.id === s.controlled; }); if (!m) return;
      var na = C.nearAction(s, m); if (na && na.home) { doHome(na.home.kind, m); return; }
      var best = App.fpTargetTask && !App.fpTargetTask.done ? App.fpTargetTask : null, bd = 14; // what you're looking at comes first
      if (!best) s.objects.forEach(function (o) { var p = Life.taskPoint(s, o), d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z); if (d < bd) { var t = s.tasks.find(function (x) { return x.objId === o.id && !x.done && Life.taskAllowed(s, m, x); }); if (t) { best = t; bd = d; } } });
      if (!best) { App.Toast.show("No job within reach. Walk up to a bed or coop that needs something.", { type: "info", key: "act" }); return; }
      if (window.Hands && Hands.offer(best, m)) return; // by hand, or ask
      C.quickJob(best, m);
    },
    cfToggle: function (id) { var b = document.getElementById(id), on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); b.classList.toggle("on", on); },
    careerGo: function () {
      var which = $("#cfFarm").value, moneyV = +$("#cfMoney").value, when = $("#cfWhen").value, date = $("#cfDate").value || new Date().toISOString().slice(0, 10);
      var hold = $("#cfHold").getAttribute("aria-pressed") === "true", alm = $("#cfAlm").getAttribute("aria-pressed") === "true";
      function go(state) {
        if (when === "spring") { var cl = Sim.climate(state), now = new Date(), yr = now.getFullYear(), d = new Date(yr, 0, Math.max(1, cl.lastFrost - 30)); if (d < now) d = new Date(yr + 1, 0, Math.max(1, cl.lastFrost - 30)); date = d.toISOString().slice(0, 10); }
        else if (when === "today") date = new Date().toISOString().slice(0, 10);
        state.settings.hold4am = hold; state.settings.almanac = alm ? "popup" : "log";
        Life.startCareer(state, { money: moneyV, startDate: date });
        App.closeModal(); App.loadState(state, "Career started. Good luck out there.");
        App.renderRail(); C.renderClock(); C.renderPeople();
      }
      if (which === "auto") { Store.get("auto").then(function (v) { if (!v) { $("#cfMsg").textContent = "No saved plan yet. Pick the sample farm or a bare lot."; return; } var m = Sim.migrate(JSON.parse(v.data)); if (!m.ok) { $("#cfMsg").textContent = m.reason; return; } m.state.mode = "tool"; go(m.state); }); }
      else if (which === "blank") go(Sim.newState({ name: "My career farm" }));
      else { var smp = App.sampleState(); smp.name = "Sample career"; go(smp); }
    }
  };
  Object.keys(Cmd).forEach(function (k) { App.Cmd[k] = Cmd[k]; });
  document.addEventListener("change", function (e) { var el = e.target; if (el.dataset && el.dataset.cbind && isCareer()) { st().chores[el.dataset.cbind].who = el.value; st().tasks.forEach(function (t) { if (t.type === el.dataset.cbind && !t.done && !t.by) t.who = el.value; }); App.Toast.show(D.taskNames[el.dataset.cbind] + ": " + el.options[el.selectedIndex].text, { type: "info", key: "assign" }); } });
})();
