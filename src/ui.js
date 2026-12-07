// ================= FARM BUDDY UI =================
(function () {
  var D = FB_DATA, $ = function (s) { return document.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var F = Sim.fmt;
  var App = window.App = { st: null, sel: null, placing: null, lotEdit: false, sheet: null, title: true, cat: "bed", pick: "mid", year: 0, keys: {}, joy: null, portraitOK: false, adminOK: false, wlMember: null, wlCut: 5, logFilter: "all", demo: true };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function u() { return App.st.settings.units; }
  function money(v) { return F.money(v); }

  // ---------- icons ----------
  var IC = {
    build: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6"/>',
    lot: '<path d="M4 6l6-2 4 2 6-2v14l-6 2-4-2-6 2z"/><path d="M10 4v14M14 6v14"/>',
    household: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M14 20c.3-2.6 1.6-4.5 3-4.5 1.8 0 3.5 1.8 4 4.5"/>',
    ledger: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    journal: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 8h8M8 12h6"/>',
    saves: '<path d="M5 3h12l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    admin: '<path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/><path d="M9 12l2 2 4-4"/>',
    farmlist: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    attention: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
    chores: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8 10l2 2 4-4M8 16h8"/>',
    pantry: '<path d="M7 4h10v3H7z"/><path d="M6 7h12l-1 14H7z"/><path d="M9 12h6"/>',
    kitchen: '<path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M2 11h20M9 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'
  };
  var RAIL = [["build", "Build"], ["lot", "Lot and location"], ["household", "Household"], ["kitchen", "Kitchen"], ["ledger", "Ledger"], ["journal", "Journal"], ["farmlist", "Farm list"], ["saves", "Saves"], ["settings", "Settings"]];
  function renderRail() {
    var rail = RAIL.slice(); if (App.st && App.st.mode === "career") rail.splice(1, 0, ["phone", "Phone: crew, jobs, schedule, hiring"], ["attention", "Needs attention"], ["chores", "Chores"], ["pantry", "Pantry"]);
    var h = rail.map(function (r) { return '<button class="ic" data-cmd="rail" data-arg="' + r[0] + '" data-tip="' + r[1] + '" aria-label="' + r[1] + '"><svg viewBox="0 0 24 24">' + IC[r[0]] + "</svg></button>"; }).join("");
    if (App.adminOK) h += '<button class="ic" data-cmd="rail" data-arg="admin" data-tip="Admin" aria-label="Admin"><svg viewBox="0 0 24 24">' + IC.admin + "</svg></button>";
    $("#rail").innerHTML = h; markRail(); if (App.Career && App.Career.isCareer()) App.Career.renderRailBadges();
  }
  function markRail() { $$("#rail .ic").forEach(function (b) { var on = b.dataset.arg === App.sheet; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); }); }

  // ---------- toasts & log ----------
  var Toast = App.Toast = {
    live: {},
    show: function (msg, o) {
      o = o || {}; var type = o.type || "info", key = o.key || msg, st = App.st;
      if (st) {
        var lastL = st.log[st.log.length - 1]; // the same message again just counts up instead of piling on
        if (lastL && lastL.msg === msg) { lastL.n = (lastL.n || 1) + 1; lastL.t = Date.now(); } else st.log.push({ t: Date.now(), type: type, msg: msg });
        if (st.log.length > 300) st.log.splice(0, st.log.length - 300); bumpLog(type);
      }
      if (o.quiet) return; // routine news: it's in the log, no pop-up
      if (st && !st.settings.toasts && type !== "bad") return;
      var icon = { info: "• ", good: "✓ ", warn: "! ", bad: "✗ " }[type] || "";
      var ex = Toast.live[key];
      if (ex && ex.el.isConnected) { ex.n++; ex.el.innerHTML = esc(icon + msg) + "<em>×" + ex.n + "</em>"; clearTimeout(ex.to); ex.to = setTimeout(function () { ex.el.remove(); delete Toast.live[key]; }, 3200); return; }
      var el = document.createElement("div"); el.className = "toast " + type; el.textContent = icon + msg;
      if (o.action) { el.classList.add("act"); el.addEventListener("click", o.action); el.title = "Tap to open"; }
      $("#toasts").appendChild(el);
      while ($("#toasts").children.length > 4) $("#toasts").firstChild.remove();
      var rec = { el: el, n: 1 }; rec.to = setTimeout(function () { el.remove(); delete Toast.live[key]; }, 3200); Toast.live[key] = rec;
      Audio2.play(type === "bad" ? "error" : "toast");
    }
  };
  var unseen = 0;
  function bumpLog(type) { if (App.sheet === "log") { renderSheet(); return; } if (type !== "warn" && type !== "bad") return; unseen++; /* the bell only counts things worth a look */ var c = $("#logcount"); c.textContent = unseen > 99 ? "99+" : unseen; c.style.display = "block"; }

  // ---------- tips ----------
  var Tip = App.Tip = {
    cur: null,
    maybe: function (id) { var st = App.st; if (!st || st.settings.tips === "off") return; if (st.settings.tips === "new" && st.tipsSeen[id]) return; Tip.show(id); },
    show: function (id) { if (!D.tips[id]) return; Tip.cur = id; $("#tipText").textContent = D.tips[id]; $("#tip").classList.add("open"); },
    ok: function () { if (Tip.cur && App.st) App.st.tipsSeen[Tip.cur] = true; Tip.cur = null; $("#tip").classList.remove("open"); }
  };
  function why(id) { return ' <button class="why" data-cmd="why" data-arg="' + id + '">Why?</button>'; }

  // ---------- modal ----------
  var modalReturn = null;
  function modal(html) {
    if (!$("#modal").classList.contains("open")) modalReturn = document.activeElement;
    $("#modalCard").innerHTML = html; $("#modal").classList.add("open"); document.body.classList.add("modalopen"); App.joy = null;
    var h = $("#modalCard h2"); if (h) { h.id = "modalTitle"; $("#modalCard").setAttribute("aria-labelledby", "modalTitle"); }
    var f = $("#modalCard input,#modalCard select,#modalCard button"); if (f) setTimeout(function () { f.focus(); }, 50);
  }
  function closeModal() { $("#modal").classList.remove("open"); document.body.classList.remove("modalopen"); if (modalReturn && modalReturn.focus && document.contains(modalReturn)) modalReturn.focus(); modalReturn = null; if (App.afterModal) { var f = App.afterModal; App.afterModal = null; f(); } }
  App.modal = modal; App.closeModal = closeModal;

  // ---------- state change ----------
  var saveTimer = null, hudTimer = null;
  App.changed = function (opts) {
    opts = opts || {};
    if (opts.scene) { R.sync(App.st); R.setSelected(App.st, App.sel); R.setHandles(App.st, App.lotEdit); }
    if (opts.lot) { R.syncLot(App.st); R.setHandles(App.st, App.lotEdit); }
    if (opts.people) R.syncPeople(App.st);
    updateHud();
    if (opts.sheet !== false && App.sheet && App.sheet !== "build") renderSheet();
    if (!App.demo && App.st.settings.autosave) { clearTimeout(saveTimer); saveTimer = setTimeout(function () { saveTo("auto", true); }, 1500); }
  };
  function updateHud() {
    var st = App.st, L = Sim.ledger(st, App.year || undefined, App.pick), cl = L.climate;
    $("#cv").setAttribute("aria-label", st.name + ", drawn in 3D: " + st.objects.length + " things placed on a " + F.area(Sim.polyArea(st.lot.pts), u()) + " lot. Use the Farm list for a text version.");
    $("#farmName").textContent = st.name + (st.cheats ? " · cheats" : "");
    $("#farmLoc").textContent = st.mode === "career" ? money(st.money) + " on hand · saved " + money(st.stats.year.saved) : st.location.state + " · zone " + cl.zone + " · " + F.area(Sim.polyArea(st.lot.pts), u());
    document.body.classList.toggle("career", st.mode === "career");
    if (App.Career) { App.Career.renderClock(); App.Career.renderPeople(); }
    var over = L.overHours;
    $("#stats").innerHTML = [
      ['Setup cost', money(L.setup), "", "ledger"],
      ['Saves a year', money(L.netCash), L.netCash > 0 ? "good" : (L.netCash < 0 ? "bad" : ""), "ledger"],
      ['Hours a week', (Math.round(L.hrsWk * 10) / 10) + " / " + L.hoursAvailWk, over ? "bad" : "", "household"],
      ['Pays back', F.years(L.paybackCash), "", "ledger"]
    ].map(function (s) { return '<div class="stat card ' + s[2] + '" data-cmd="rail" data-arg="' + s[3] + '" role="button" tabindex="0"><small>' + s[0] + "</small><b>" + s[1] + "</b></div>"; }).join("");
    $$("#views .btn").forEach(function (b) { b.classList.toggle("on", b.dataset.arg === R.view); });
  }

  // ---------- sheets ----------
  var SHEETS = {};
  function openSheet(name) {
    if (name !== "inspect" && App.sel) { App.sel = null; R.setSelected(App.st, null); }
    App.sheet = name;
    if (name === "build") { $("#sheet").classList.remove("open"); $("#strip").classList.add("open"); renderStrip(); Tip.maybe("place"); }
    else { $("#strip").classList.remove("open"); cancelPlacing(); $("#sheet").classList.add("open"); applySheetMax(); renderSheet(); setTimeout(function () { var t = $("#sheetTitle"); if (t) t.focus({ preventScroll: true }); }, 30); }
    App.joy = null;
    if (name === "lot") { setLotEdit(true); Tip.maybe("lot"); } else if (App.lotEdit) setLotEdit(false);
    if (name === "log") { unseen = 0; $("#logcount").style.display = "none"; }
    if (name === "ledger") Tip.maybe("ledger"); if (name === "household") Tip.maybe("household"); if (name === "journal") Tip.maybe("journal");
    markRail(); Audio2.play("ui_open"); layoutClasses();
  }
  function layoutClasses() { document.body.classList.toggle("sheetopen", $("#sheet").classList.contains("open")); document.body.classList.toggle("stripopen", $("#strip").classList.contains("open")); document.body.classList.toggle("fp", R.view === "fp"); }
  function applySheetMax() { var on = Prefs.sheetMax || Prefs.textScale >= 1.5; $("#sheet").classList.toggle("max", on); var b = $("#maxBtn"); b.textContent = on ? "Shrink" : "Expand"; b.setAttribute("aria-pressed", on ? "true" : "false"); }
  App.layoutClasses = layoutClasses;
  function closeSheet() {
    $("#sheet").classList.remove("open"); $("#strip").classList.remove("open"); cancelPlacing();
    if (App.lotEdit) setLotEdit(false);
    if (App.houseEdit) { App.houseEdit = false; R.setHouseHandles(App.st, false); }
    if (App.sel) { App.sel = null; R.setSelected(App.st, null); }
    App.sheet = null; markRail(); Audio2.play("ui_close"); layoutClasses();
  }
  function renderSheet() {
    var fn = SHEETS[App.sheet]; if (!fn) return;
    var body = $("#sheetBody"), scroll = body.scrollTop, r = fn();
    $("#sheetTitle").textContent = r.title; body.innerHTML = r.html; wrapSections(body, App.sheet); body.scrollTop = scroll;
    if (r.after) r.after();
  }
  // every h3 starts a collapsible section; state is remembered per panel
  function wrapSections(body, name) {
    var kids = Array.prototype.slice.call(body.childNodes), cur = null, n = 0;
    kids.forEach(function (k) {
      if (k.nodeType === 1 && k.tagName === "H3") {
        var key = name + ":" + (k.textContent.replace(/Why\?/g, "").trim() || n++);
        cur = document.createElement("details"); cur.className = "sec"; cur.dataset.key = key;
        if (!Prefs.collapsed[key]) cur.open = true;
        var sm = document.createElement("summary"); body.insertBefore(cur, k); sm.appendChild(k); cur.appendChild(sm);
        cur.addEventListener("toggle", function () { if (this.open) delete Prefs.collapsed[this.dataset.key]; else Prefs.collapsed[this.dataset.key] = 1; Prefs.save(); });
      } else if (cur) cur.appendChild(k);
    });
  }
  App.renderSheet = renderSheet; App.SHEETS = SHEETS; App.esc = esc; App.openSheet = function (n) { openSheet(n); }; App.closeSheet = function () { closeSheet(); };

  // ----- lot & location -----
  SHEETS.lot = function () {
    var st = App.st, cl = Sim.climate(st), pts = st.lot.pts, lens = Sim.edgeLengths(pts), bb = R.lotBox(st), ov = st.location.overrides;
    function fld(k, label, v) { return '<label>' + label + '<input type="text" data-bind="ov.' + k + '" value="' + esc(ov[k] != null ? ov[k] : "") + '" placeholder="' + esc(v) + '"></label>'; }
    var h = '<h3>Your plan</h3><div class="row"><label>Plan name<input type="text" data-bind="name" value="' + esc(st.name) + '"></label><label>' + (st.mode === "career" ? "Today's date" : "Start date") + '<input type="date" data-bind="startDate" value="' + esc(st.mode === "career" ? Life.date(st).toISOString().slice(0, 10) : st.startDate) + '"></label></div>';
    h += '<h3>Location' + why("lot") + '</h3><div class="row"><label>ZIP code<input type="text" inputmode="numeric" maxlength="5" data-bind="zip" value="' + esc(st.location.zip) + '"></label><label>State<select data-bind="state">' +
      Object.keys(D.states).sort().map(function (k) { return '<option' + (k === st.location.state ? " selected" : "") + ">" + k + "</option>"; }).join("") + "</select></label></div>";
    h += '<div class="grid2"><div class="kpi"><small>Growing zone</small><b>' + esc(cl.zone) + '</b></div><div class="kpi"><small>Frost-free season</small><b>' + cl.seasonDays + ' days</b><em>' + doy(cl.lastFrost) + " to " + doy(cl.firstFrost) + '</em></div><div class="kpi"><small>Rain a year</small><b>' + cl.rainIn + ' in</b></div><div class="kpi"><small>Electricity</small><b>' + Math.round(cl.elec * 100) + '¢/kWh</b></div></div>';
    h += '<p class="muted">Statewide averages for now, which can be far off for your spot (mountains, coasts). Type your own numbers below to override. ZIP-level climate is on the roadmap.</p>';
    h += '<div class="row">' + fld("zone", "Zone", cl.zone) + fld("lastFrost", "Last frost (day of year)", cl.lastFrost) + '</div><div class="row">' + fld("firstFrost", "First frost (day of year)", cl.firstFrost) + fld("rainIn", "Rain in/yr", cl.rainIn) + '</div><div class="row">' + fld("elec", "Power $/kWh", cl.elec) + "</div>";
    h += '<h3>Altitude</h3><div class="row"><label>Altitude (feet above sea level)<input type="number" inputmode="numeric" data-bind="altitude" value="' + esc(st.location.altitude != null ? st.location.altitude : "") + '" placeholder="not set"></label></div>' +
      '<p class="muted">Canning times and pressures change above 1,000 feet, because water boils cooler up high. Most people don\'t know theirs: search "my elevation" on your phone, or look up your town (Springfield, MO is about 1,300 ft). ' + (Sim.altitudeKnown(st) ? "" : "<b>Not set yet, so canning assumes under 1,000 ft.</b>") + "</p>";
    if (window.Threats) { var ft = Threats.fenceType(st); h += '<h3>Fence</h3><div class="row"><label>Around the lot<select id="fenceSel" aria-label="Fence type">' + Object.keys(D.defenses.fence).map(function (k) { var f = D.defenses.fence[k], c = Threats.fenceCost(st, k); return '<option value="' + k + '"' + (k === ft ? " selected" : "") + ">" + esc(f.name) + (c ? " (about " + money(c) + ")" : "") + "</option>"; }).join("") + '</select></label><button class="btn sm" data-cmd="fenceSet">' + (st.mode === "career" ? "Build it" : "Use this") + '</button></div><p class="muted">Better fences keep out foxes, coyotes, dogs and wild rabbits. Only a tall fence stops deer.</p>'; }
    h += '<h3>Lot shape</h3><p class="muted">Drag the gold corner handles on the blueprint. Snaps to 1 foot.</p>';
    h += '<div class="row"><label>Width (' + (u() === "metric" ? "ft for now" : "ft") + ')<input type="number" id="lotW" value="' + Math.round(bb.x1 - bb.x0) + '"></label><label>Depth (ft)<input type="number" id="lotD" value="' + Math.round(bb.z1 - bb.z0) + '"></label></div>';
    h += '<div class="row"><button class="btn sm" data-cmd="lotRect">Make it a rectangle this size</button><button class="btn sm" data-cmd="lotAddCorner">Add a corner</button><button class="btn sm" data-cmd="lotRemoveCorner">Remove a corner</button></div>';
    h += '<table><tr><th>Edge</th><th class="n">Length</th></tr>' + lens.map(function (l, i) { return "<tr><td>" + (i + 1) + " → " + ((i + 1) % pts.length + 1) + '</td><td class="n">' + F.len(l, u()) + "</td></tr>"; }).join("") + '<tr><td><b>Area</b></td><td class="n"><b>' + F.area(Sim.polyArea(pts), u()) + "</b></td></tr></table>";
    h += '<h3>North</h3><div class="row"><input type="range" min="0" max="359" step="1" aria-label="North direction in degrees" data-bind="north" value="' + (st.lot.north || 0) + '"><b id="northVal">' + (st.lot.north || 0) + '°</b></div><p class="muted">Point the arrow at real north. The sun follows it.</p>';
    return { title: "Lot and location", html: h };
  };
  function doy(n) { var d = new Date(2026, 0, 1); d.setDate(n); return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }

  // ----- inspector -----
  SHEETS.inspect = function () {
    var st = App.st, o = Sim.getObj(st, App.sel); if (!o) return { title: "Nothing selected", html: "" };
    var it = D.items[o.type], m = Sim.dims(o), h = "";
    h += '<p class="muted">' + F.len(m.w, u()) + " × " + F.len(m.d, u()) + " · " + (it.existing ? "already on your property" : "costs " + money(it.cost)) + (it.note ? " · " + esc(it.note) : "") + "</p>";
    h += '<div class="row"><button class="btn sm" data-cmd="selRotate">Rotate</button><button class="btn sm" data-cmd="selMove">Move</button><button class="btn sm warn" data-cmd="selRemove">' + (st.mode === "career" && !it.existing ? "Sell (half back)" : "Remove") + '</button></div>';
    if (App.Career) h += App.Career.inspectExtra(o);
    if (App.inspectInterior) h += App.inspectInterior(o);
    if (it.resizable) h += '<h3>Size</h3><div class="row"><label>Width (ft)<input type="number" min="2" data-bind="obj.w" value="' + (o.w || it.w) + '"></label><label>Depth (ft)<input type="number" min="2" data-bind="obj.d" value="' + (o.d || it.d) + '"></label></div>';
    if (it.holds) {
      var kinds = it.holds === "bed" ? ["bed", "plant"] : [it.holds];
      h += "<h3>What grows here" + why(it.holds === "tree" || it.holds === "bush" ? "trees" : "bed") + "</h3>";
      if (o.crop) {
        var L = Sim.ledgerRange(st), cl = L.mid.crops.find(function (c) { return c.id === o.id; }), lo = L.lo.crops.find(function (c) { return c.id === o.id; }), hi = L.hi.crops.find(function (c) { return c.id === o.id; });
        var c = D.crops[o.crop];
        h += '<div class="mcard"><b><span class="dot" style="background:' + c.color + '"></span> ' + esc(c.name) + "</b> · " + cl.plants + " plant" + (cl.plants === 1 ? "" : "s") +
          '<div class="grid2" style="margin-top:6px"><div class="kpi"><small>Harvest a year</small><b>' + F.weight(cl.mid, u()) + "</b><em>" + F.weight(lo.mid, u()) + " in a rough year, " + F.weight(hi.mid, u()) + ' in a great one</em></div><div class="kpi"><small>Worth at the store</small><b>' + money(cl.mid * c.price) + "</b><em>at " + money(c.price) + '/lb</em></div><div class="kpi"><small>Work</small><b>' + Math.round(cl.laborHrs) + ' hr/yr</b></div><div class="kpi"><small>Keeps by</small><b style="font-size:13px">' + c.methods.map(function (k) { return D.methods[k].name; }).join(", ") + "</b></div></div>";
        if (c.yearsToBear) h += '<p class="note">Takes about ' + c.yearsToBear + " year" + (c.yearsToBear > 1 ? "s" : "") + " before a real harvest. The ledger's Year 1 view shows that.</p>";
        if (c.legalNote) h += '<p class="note">' + esc(c.legalNote) + " Current limit: " + st.household.cannabisLimit + " plants.</p>";
        h += '<button class="btn sm" data-cmd="selClearCrop">Clear this ' + (it.holds === "bed" ? "bed" : "spot") + "</button></div>";
        if (it.holds === "bed") h += '<div class="row"><span class="chip ' + (o.drip ? "on" : "") + '" data-cmd="selDrip" role="button">Drip irrigation ' + (o.drip ? "on" : "off") + " (+$40, saves about 20 min a week)</span></div>";
      }
      var list = Object.values(D.crops).filter(function (c) { return kinds.indexOf(c.kind) >= 0; });
      var groups = {}; list.forEach(function (c) { (groups[c.cat] = groups[c.cat] || []).push(c); });
      var catName = { veg: "Vegetables", fruit: "Fruit", herb: "Herbs", grain: "Grain and feed", special: "Special" };
      Object.keys(groups).forEach(function (g) {
        h += '<p class="muted" style="margin-top:10px"><b>' + catName[g] + '</b></p><div class="cropgrid">' + groups[g].map(function (c) {
          var unit = c.kind === "bed" ? (c.yLo + "–" + c.yHi + " lb/sq ft") : (c.yLo + "–" + c.yHi + " lb/plant");
          return '<button class="cropbtn ' + (o.crop === c.id ? "on" : "") + '" data-cmd="selPlant" data-arg="' + c.id + '"><b><span class="dot" style="background:' + c.color + '"></span>' + esc(c.name) + "</b><span>" + unit + " · " + money(c.price) + "/lb</span></button>";
        }).join("") + "</div>";
      });
    }
    if (it.houses) {
      h += "<h3>Who lives here" + why("animals") + "</h3>";
      var opts = Object.values(D.animals).filter(function (a) { return a.house === it.houses; });
      var total = 0; Object.keys(o.animals).forEach(function (k) { total += o.animals[k]; });
      h += '<p class="muted">Room for about ' + it.cap + (it.houses === "pond" ? " fish" : "") + ". " + (total > it.cap ? '<b style="color:var(--red)">Crowded: ' + total + "</b>" : total + " now") + "</p>";
      opts.forEach(function (a) {
        var n = o.animals[a.id] || 0, step = it.houses === "pond" ? 25 : 1;
        h += '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(a.name) + '</b><div class="counter"><button class="btn sm" data-cmd="selAnimal" data-arg="' + a.id + ":-" + step + '" aria-label="Fewer">−</button><b>' + n + '</b><button class="btn sm" data-cmd="selAnimal" data-arg="' + a.id + ":" + step + '" aria-label="More">+</button></div></div>' +
          '<span class="muted">' + money(a.cost) + " each" + (a.batchWeeks ? " · raised in " + a.batchWeeks + "-week batches" : "") + (a.note ? " · " + esc(a.note) : "") + "</span>";
        if (a.batchWeeks && n) { var b = (o.batches && o.batches[a.id]) || (a.id === "broiler" ? 2 : 1); h += '<div class="row"><span class="muted">Batches a year</span><div class="counter"><button class="btn sm" data-cmd="selBatch" data-arg="' + a.id + ':-1">−</button><b>' + b + '</b><button class="btn sm" data-cmd="selBatch" data-arg="' + a.id + ':1">+</button></div></div>'; }
        h += "</div>";
      });
      if (opts.some(function (a) { return a.process; })) h += '<p class="muted">Processing: ' + (st.settings.processing === "diy" ? "you do it yourself (hours)" : "you pay a processor (fees)") + '. <button class="why" data-cmd="rail" data-arg="settings">Change</button></p>';
    }
    if (it.cuft || it.fridgeCuft || it.dryCuft) h += '<p class="muted">Holds ' + [it.fridgeCuft ? it.fridgeCuft + " cu ft of fridge" : "", it.cuft ? it.cuft + " cu ft of freezer" : "", it.dryCuft ? it.dryCuft + " cu ft of dry storage" : ""].filter(Boolean).join(" and ") + ".</p>";
    if (it.kwhYr) h += '<p class="muted">Uses about ' + it.kwhYr + " kWh a year (" + money(it.kwhYr * Sim.climate(st).elec) + ").</p>";
    if (it.storeGal) h += '<p class="muted">Stores ' + F.vol(it.storeGal, u()) + " of rain off your roofs.</p>";
    if (it.kwhYrMake) h += '<p class="muted">Makes about ' + Math.round(it.kwhYrMake / 5000 * 4 * Sim.climate(st).solar) + " kWh a year where you live.</p>";
    return { title: it.name, html: h };
  };

  // ----- household -----
  SHEETS.household = function () {
    var st = App.st, H = st.household, h = "";
    var L = Sim.ledger(st);
    h += '<div class="grid2"><div class="kpi ' + (L.overHours ? "bad" : "good") + '"><small>Farm hours needed / given</small><b>' + (Math.round(L.hrsWk * 10) / 10) + " / " + L.hoursAvailWk + ' a week</b></div><div class="kpi"><small>Farm experience used</small><b>' + L.skill + "</b><em>best of the people who farm</em></div></div>";
    H.members.forEach(function (m) {
      var th = Sim.takeHome(st, m), lk = m.look;
      h += '<div class="mcard"><div class="row" style="margin:0 0 6px">' + avatar(m) + '<b style="flex:1;font-size:16px">' + esc(m.name) + '</b><button class="btn sm" data-cmd="lookEdit" data-arg="' + m.id + '">Look</button>' + (H.members.length > 1 ? '<button class="btn sm warn" data-cmd="memberRemove" data-arg="' + m.id + '">Remove</button>' : "") + "</div>";
      h += '<div class="row"><label>Name<input type="text" data-bind="m.' + m.id + '.name" value="' + esc(m.name) + '"></label><label>Age<select data-bind="m.' + m.id + '.age">' + opt(D.ageGroups, m.age, "name") + '</select></label></div>';
      h += '<div class="row"><label>Diet<select data-bind="m.' + m.id + '.diet">' + opt(D.diets, m.diet, "name") + '</select></label><label>Appetite<select data-bind="m.' + m.id + '.appetite">' + ["light", "normal", "big"].map(function (k) { return "<option" + (m.appetite === k ? " selected" : "") + ">" + k + "</option>"; }).join("") + "</select></label></div>";
      h += '<div class="row"><label>Farm experience<select data-bind="m.' + m.id + '.skill">' + D.skillLevels.map(function (k) { return "<option" + (m.skill === k ? " selected" : "") + ">" + k + "</option>"; }).join("") + '</select></label><label>Farm hours a week<input type="number" min="0" data-bind="m.' + m.id + '.farmHours" value="' + m.farmHours + '"></label></div>';
      h += '<div class="row"><span class="chip ' + (m.farms ? "on" : "") + '" data-cmd="memberFarms" data-arg="' + m.id + '">' + (m.farms ? "Works the farm" : "Doesn't farm") + "</span></div>";
      if (m.age !== "child") {
        h += '<p class="muted" style="margin-top:8px"><b>Job</b></p><div class="row"><label>Hours a week<input type="number" min="0" data-bind="m.' + m.id + '.job.hours" value="' + m.job.hours + '"></label><label>Pay per hour<input type="number" min="0" step="0.5" data-bind="m.' + m.id + '.job.wage" value="' + m.job.wage + '"></label></div>';
        h += '<div class="row"><label>Commute (min each way)<input type="number" min="0" data-bind="m.' + m.id + '.job.commuteMin" value="' + m.job.commuteMin + '"></label><label>Commute $ a week<input type="number" min="0" data-bind="m.' + m.id + '.job.commuteCostWk" value="' + m.job.commuteCostWk + '"></label></div>';
        h += '<div class="row"><label>Work costs $ a week<input type="number" min="0" data-bind="m.' + m.id + '.job.workCostWk" value="' + m.job.workCostWk + '"></label><label>&nbsp;</label></div>';
        if (m.job.hours) h += '<div class="note">Take-home: <b>' + money(th.hourly) + "/hr</b> once taxes, commuting and work costs come out (paycheck rate " + money(m.job.wage) + "/hr). That's " + money(th.yr) + " a year." + why("household") + "</div>";
      } else h += '<p class="muted">Kids help with age-appropriate chores only: small animals, weeding, watering, picking. No alcohol, cannabis, tobacco, machinery or processing.</p>';
      h += '<p class="muted" style="margin-top:8px"><b>Traits</b></p><div class="row">' + D.traits.map(function (t) { var on = m.traits.indexOf(t.id) >= 0; return '<span class="chip ' + (t.sign < 0 ? "neg " : "") + (on ? "on" : "") + '" data-cmd="trait" data-arg="' + m.id + ":" + t.id + '" title="' + esc(t.desc) + '">' + esc(t.name) + "</span>"; }).join("") + "</div>";
      h += "</div>";
    });
    h += '<button class="btn" data-cmd="memberAdd">Add a household member</button>';
    h += '<h3>Household settings</h3><div class="row"><label>Tax rate (estimate)<input type="number" min="0" max="60" data-bind="taxPct" value="' + Math.round(H.taxRate * 100) + '"></label><label>Legal cannabis plant limit<input type="number" min="0" data-bind="cannabisLimit" value="' + H.cannabisLimit + '"></label></div>';
    h += '<p class="muted">Cannabis home-grow rules vary by state and some allow none. Enter your state\'s limit; 0 means none will be counted. This isn\'t legal advice.</p>';
    h += '<div class="row"><label>Cannabis you use (oz/month)<input type="number" min="0" step="0.25" data-bind="sp.cannabisOzMonth" value="' + H.special.cannabisOzMonth + '"></label><label>Hops you brew with (lb/yr)<input type="number" min="0" data-bind="sp.hopsLbYr" value="' + H.special.hopsLbYr + '"></label></div>';
    h += '<p class="muted">Special crops only count as savings up to what you actually use.</p>';
    var B = Sim.budget(st);
    h += '<h3>Living budget</h3><table><tr><th>Yearly</th><th class="n">Amount</th></tr>' + Object.keys(B.lines).map(function (k) { return "<tr><td>" + esc(B.lines[k].label) + '</td><td class="n"><input type="number" aria-label="' + esc(B.lines[k].label) + ' per year" style="width:110px;min-height:32px;padding:3px 6px" data-bind="bo.' + k + '" value="' + Math.round(B.lines[k].value) + '"></td></tr>'; }).join("") +
      '<tr><td><b>Spending</b></td><td class="n"><b>' + money(B.spend) + '</b></td></tr><tr><td><b>Take-home income</b></td><td class="n"><b>' + money(B.income) + '</b></td></tr><tr><td><b>Left over</b></td><td class="n"><b style="color:' + (B.income - B.spend >= 0 ? "var(--green)" : "var(--red)") + '">' + money(B.income - B.spend) + "</b></td></tr></table>";
    h += '<p class="muted">Defaults are rough US averages scaled to your household. Type over any line with your real numbers. Groceries here are before the farm: the Ledger shows what the farm takes off.</p>';
    if (App.householdHome) h += App.householdHome();
    return { title: "Household", html: h };
  };
  function opt(obj, cur, nameKey) { return Object.keys(obj).map(function (k) { return '<option value="' + k + '"' + (k === cur ? " selected" : "") + ">" + esc(obj[k][nameKey]) + "</option>"; }).join(""); }
  function avatar(m) { var L = D.looks, lk = m.look; return '<span class="avatar" style="background:' + L.skin[lk.skin] + '"><i style="background:' + L.hair[lk.hair] + '"></i></span>'; }

  // ----- ledger -----
  SHEETS.ledger = function () {
    var st = App.st, L = Sim.ledger(st, App.year || undefined, App.pick), h = "", rate = st.settings.laborRate;
    if (App.Career) h += App.Career.ledgerExtra();
    h += '<div class="row">' + [["lo", "Rough year"], ["mid", "Typical year"], ["hi", "Great year"]].map(function (p) { return '<span class="chip ' + (App.pick === p[0] ? "on" : "") + '" data-cmd="ledgerPick" data-arg="' + p[0] + '">' + p[1] + "</span>"; }).join("") +
      ' <span class="chip ' + (App.year === 1 ? "on" : "") + '" data-cmd="ledgerYear" data-arg="1">Year 1</span><span class="chip ' + (!App.year ? "on" : "") + '" data-cmd="ledgerYear" data-arg="0">Established</span></div>';
    h += '<div class="grid2"><div class="kpi"><small>Setup cost</small><b>' + money(L.setup) + '</b><em>one time, land not included</em></div>' +
      '<div class="kpi ' + (L.netCash >= 0 ? "good" : "bad") + '"><small>Cash saved a year</small><b>' + money(L.netCash) + "</b><em>" + money(L.gross) + " food value − " + money(L.opTotal) + ' costs</em></div>' +
      '<div class="kpi ' + (L.overHours ? "bad" : "") + '"><small>Work</small><b>' + (Math.round(L.hrsWk * 10) / 10) + ' hr/week</b><em>' + Math.round(L.laborHrs) + " hr a year · you give " + L.hoursAvailWk + '/week</em></div>' +
      '<div class="kpi ' + (L.econProfit >= 0 ? "good" : "bad") + '"><small>Profit after your time</small><b>' + money(L.econProfit) + "</b><em>time valued at " + money(rate) + "/hr" + "</em></div>" +
      '<div class="kpi"><small>Cash payback</small><b>' + F.years(L.paybackCash) + '</b></div><div class="kpi"><small>Payback counting time</small><b>' + F.years(L.paybackEcon) + "</b></div></div>";
    var me = st.household.members.find(function (m) { return m.job && m.job.hours; });
    if (L.laborHrs > 0) {
      var line = "Every hour on this plan saves about <b>" + money(L.perHour) + "</b>.";
      if (me) { var th = Sim.takeHome(st, me); line += " " + esc(me.name) + "'s job takes home <b>" + money(th.hourly) + "/hr</b>. " + (L.perHour > th.hourly ? "Farming beats the job hour for hour." : "Hour for hour the job pays more, so the farm is worth it for food, security or the joy of it, not cash."); }
      h += '<p class="note">' + line + why("ledger") + "</p>";
    } else h += '<p class="note">Nothing planted yet. Open Build, place a bed or a coop, then tap it to choose what goes in.</p>';
    if (L.overHours) h += '<p class="warnnote">This plan needs more hours than your household gives. Add farm hours in Household, add drip irrigation, or scale back.</p>';
    h += '<h3>Food grown vs what you eat' + why("surplus") + '</h3><table><tr><th>Food</th><th class="n">Grown</th><th class="n">You eat</th><th class="n">Worth</th></tr>';
    var names = { veg: "Vegetables", fruit: "Fruit", herb: "Herbs", eggs: "Eggs", meat: "Meat and fish", dairy: "Milk", sweet: "Honey", grain: "Feed grown", cannabis: "Cannabis", hops: "Hops", waxLb: "Beeswax", woolLb: "Wool", fiberLb: "Alpaca fiber" };
    Object.keys(L.byBucket).forEach(function (k) {
      var b = L.byBucket[k], unitB = (k === "grain" || k === "cannabis" || k === "hops" || /Lb$/.test(k)) ? "veg" : k;
      h += "<tr><td>" + (names[k] || k) + (b.surplus > 0.5 && k !== "grain" ? '<br><span class="muted">' + Sim.qtyFmt(unitB, b.surplus, u()) + " extra</span>" : "") + '</td><td class="n">' + Sim.qtyFmt(unitB, b.qty, u()) + '</td><td class="n">' + (k === "grain" ? Sim.qtyFmt("veg", b.need, u()) + " feed" : Sim.qtyFmt(unitB, b.need || 0, u())) + '</td><td class="n">' + money(b.value) + "</td></tr>";
    });
    if (L.solarSave) h += '<tr><td>Solar power</td><td class="n">' + Math.round(L.power.makeKwh) + ' kWh</td><td class="n"></td><td class="n">' + money(L.solarSave) + "</td></tr>";
    h += '<tr><td><b>Total</b></td><td></td><td></td><td class="n"><b>' + money(L.gross) + "</b></td></tr></table>";
    h += '<p class="muted">Pantry runway: about <b>' + L.pantryDays + " days</b> of your household's produce and meat from storable crops and animals.</p>";
    h += '<h3>Yearly costs</h3><table>' + [["Seeds and starts", L.op.seeds], ["Animal feed", L.op.feed], ["Replacement birds and stock", L.op.animals], ["Paid processing", L.op.processing], ["Water you buy", L.op.water], ["Power", L.op.power]].map(function (r) { return "<tr><td>" + r[0] + '</td><td class="n">' + money(r[1]) + "</td></tr>"; }).join("") + '<tr><td><b>Total</b></td><td class="n"><b>' + money(L.opTotal) + "</b></td></tr></table>";
    h += '<p class="muted">Water: the garden needs about ' + F.vol(L.water.needGal, u()) + " beyond rain; your rain barrels catch " + F.vol(L.water.rainCaughtGal, u()) + ". Power: " + Math.round(L.power.useKwh) + " kWh used" + (L.power.makeKwh ? ", " + Math.round(L.power.makeKwh) + " made" : "") + ".</p>";
    if (Prefs.simple) { h = h.replace(/<h3>Yearly costs[\s\S]*$/, ""); h += '<p class="muted">Simplified view is on. Turn it off in Settings to see costs, five-year totals and the work-less calculator.</p>' + LEDGER_FOOT; return { title: "Ledger", html: h }; }
    if (App.ledgerPreserve) h += App.ledgerPreserve(L);
    var fy = Sim.fiveYear(st);
    h += '<h3>Five years</h3><table><tr><th>Year</th><th class="n">Cash saved</th><th class="n">After your time</th><th class="n">Running total</th></tr>' + fy.map(function (r) { return "<tr><td>" + r.year + '</td><td class="n">' + money(r.netCash) + '</td><td class="n">' + money(r.econ) + '</td><td class="n" style="color:' + (r.cum >= 0 ? "var(--green)" : "var(--red)") + '">' + money(r.cum) + "</td></tr>"; }).join("") + "</table>";
    h += '<p class="muted">Running total starts at minus the setup cost and adds each year\'s cash savings. Trees and asparagus ramp up over the first years.</p>';
    // work-less
    var workers = st.household.members.filter(function (m) { return m.job && m.job.hours; });
    if (workers.length) {
      if (!App.wlMember || !workers.some(function (m) { return m.id === App.wlMember; })) App.wlMember = workers[0].id;
      var wl = Sim.workLess(st, App.wlMember, App.wlCut);
      h += '<h3>What if I worked less?</h3><div class="row"><label>Who<select data-bind="wlMember">' + workers.map(function (m) { return '<option value="' + m.id + '"' + (m.id === App.wlMember ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + '</select></label><label>Cut job hours a week: <b id="wlv">' + App.wlCut + '</b><input type="range" min="1" max="40" step="1" data-bind="wlCut" value="' + App.wlCut + '"></label></div>';
      h += '<div class="grid2"><div class="kpi bad"><small>Lost take-home a year</small><b>' + money(wl.lostIncome) + '</b></div><div class="kpi ' + (wl.net >= 0 ? "good" : "") + '"><small>Saved if those hours farm</small><b>' + money(wl.gainIfFarmed) + "</b><em>at this plan's " + money(wl.farmPerHour) + "/hr</em></div></div>";
      h += '<p class="note">' + (wl.net >= 0 ? "On these numbers, cutting " + App.wlCut + " hours and farming them comes out " + money(wl.net) + " ahead a year." : "On these numbers, cutting " + App.wlCut + " hours costs " + money(-wl.net) + " a year more than the extra farming would save. A bigger or better-paying plan changes that.") + " Assumes the plan can use the extra hours.</p>";
    }
    h += '<h3>Every planting</h3><table><tr><th>Crop</th><th class="n">Harvest</th><th class="n">Hours</th></tr>' + (L.crops.length ? L.crops.map(function (c) { return '<tr><td><span class="dot" style="background:' + D.crops[c.crop].color + '"></span> ' + esc(c.name) + '</td><td class="n">' + F.weight(c[App.pick], u()) + '</td><td class="n">' + Math.round(c.laborHrs) + "</td></tr>"; }).join("") : '<tr><td colspan="3" class="muted">No crops yet</td></tr>') + "</table>";
    h += '<h3>Every animal</h3><table><tr><th>Animal</th><th class="n">Count</th><th class="n">Feed</th><th class="n">Hours</th></tr>' + (L.animals.length ? L.animals.map(function (a) { return "<tr><td>" + esc(a.name) + '</td><td class="n">' + a.count + (a.batches > 1 ? " ×" + a.batches : "") + '</td><td class="n">' + money(a.feedCost) + '</td><td class="n">' + Math.round(a.laborHrs) + "</td></tr>"; }).join("") : '<tr><td colspan="4" class="muted">No animals yet</td></tr>') + "</table>";
    h += LEDGER_FOOT;
    return { title: "Ledger", html: h };
  };

  var LEDGER_FOOT = '<p class="note"><b>For fun, not advice.</b> All figures are rough estimates from national averages, not forecasts. Weather, pests, soil and experience move real results a lot. <button class="why" data-cmd="disclaimer">Disclaimer</button></p>';
  // ----- farm list (text version of the 3D farm) -----
  SHEETS.farmlist = function () {
    var st = App.st, h = "", L = Sim.ledger(st), bb = R.lotBox(st);
    h += '<p>' + esc(st.name) + ": a " + F.area(Sim.polyArea(st.lot.pts), u()) + " lot in " + esc(st.location.state) + ", " + st.lot.pts.length + " corners, " + st.objects.length + " things placed, " + st.household.members.length + " people. It saves about " + money(L.netCash) + " a year for " + (Math.round(L.hrsWk * 10) / 10) + " hours of work a week.</p>";
    h += '<p class="muted">Select anything to open it. Positions are in feet from the west (left) and north (top) edges of the lot.</p>';
    D.itemCats.forEach(function (c) {
      var list = st.objects.filter(function (o) { return D.items[o.type].cat === c[0]; }); if (!list.length) return;
      h += "<h3>" + c[1] + " (" + list.length + ")</h3>" + list.map(function (o) {
        var it = D.items[o.type], extra = o.crop ? " · " + D.crops[o.crop].name : "", n = 0; Object.keys(o.animals || {}).forEach(function (k) { n += o.animals[k]; });
        if (n) extra += " · " + Object.keys(o.animals).map(function (k) { return o.animals[k] + " " + D.animals[k].name.toLowerCase(); }).join(", ");
        return '<button class="listrow" data-cmd="listSelect" data-arg="' + o.id + '">' + esc(it.name + extra) + "<span>" + Math.round(o.x - bb.x0) + " ft from west, " + Math.round(o.z - bb.z0) + " ft from north</span></button>";
      }).join("");
    });
    h += "<h3>People</h3>" + st.household.members.map(function (m) { return '<button class="listrow" data-cmd="rail" data-arg="household">' + esc(m.name) + "<span>" + esc(D.ageGroups[m.age].name) + ", " + esc(D.diets[m.diet].name.toLowerCase()) + (m.farms ? ", farms " + m.farmHours + " hr/week" : "") + "</span></button>"; }).join("");
    h += '<h3>Add something by typing</h3><p class="muted">Open Build, pick an item, then use Exact spot to type where it goes.</p><button class="btn" data-cmd="rail" data-arg="build">Open Build</button>';
    return { title: "Farm list", html: h };
  };

  // ----- journal -----
  SHEETS.journal = function () {
    var st = App.st, J = Sim.journalSummary(st), h = "";
    h += '<div class="grid2"><div class="kpi"><small>Harvested so far</small><b>' + F.weight(J.harvestLb, u()) + "</b><em>plan expects " + F.weight(J.projLbSoFar, u()) + " by now</em></div>" +
      '<div class="kpi"><small>Hours logged</small><b>' + Math.round(J.hours) + "</b><em>plan expects " + Math.round(J.projHoursSoFar) + '</em></div><div class="kpi"><small>Spent</small><b>' + money(J.spent) + "</b><em>plan expects " + money(J.projSpentSoFar) + '</em></div><div class="kpi"><small>Into the year</small><b>' + Math.round(J.yearFrac * 100) + "%</b><em>since " + esc(st.startDate) + "</em></div></div>";
    h += '<h3>Log something real' + why("journal") + '</h3><div class="row"><label>What<select id="jType"><option value="harvest">Harvest</option><option value="expense">Money spent</option><option value="hours">Hours worked</option></select></label><label>Date<input type="date" id="jDate" value="' + new Date().toISOString().slice(0, 10) + '"></label></div>';
    var items = ["Eggs"].concat(Object.values(D.crops).map(function (c) { return c.name; }));
    h += '<div class="row"><label>Item<input type="text" id="jItem" list="jItems" placeholder="Tomato"><datalist id="jItems">' + items.map(function (i) { return "<option>" + esc(i) + "</option>"; }).join("") + '</datalist></label><label>Amount (lb, $ or hours)<input type="number" step="0.1" id="jAmt" placeholder="12"></label></div>';
    h += '<div class="row"><label>Note<input type="text" id="jNote" placeholder="First ripe tomatoes"></label></div><button class="btn pri" data-cmd="journalAdd">Add to journal</button><p class="muted" id="jErr" style="color:var(--red)"></p>';
    h += '<h3>Entries</h3>' + (st.journal.length ? '<table><tr><th>Date</th><th>Item</th><th class="n">Amount</th><th></th></tr>' + st.journal.slice().reverse().map(function (j) {
      var amt = j.type === "harvest" ? F.weight(j.qty, u()) : j.type === "expense" ? money(j.amount) : j.hours + " hr";
      return "<tr><td>" + esc(j.date) + "</td><td>" + esc(j.item || j.type) + (j.note ? '<br><span class="muted">' + esc(j.note) + "</span>" : "") + '</td><td class="n">' + amt + '</td><td class="n"><button class="btn sm" data-cmd="journalDel" data-arg="' + j.id + '" aria-label="Delete entry">×</button></td></tr>';
    }).join("") + "</table>" : '<p class="muted">No entries yet. Log your first harvest, purchase or work session above.</p>');
    return { title: "Journal", html: h };
  };

  // ----- saves -----
  SHEETS.saves = function () {
    var h = '<p class="muted">Saves live in this browser\'s database (IndexedDB). Export a copy now and then: browsers can clear site data, and Safari may if you don\'t visit for about a week. Adding Farm Buddy to your Home Screen protects it.</p>';
    h += '<div id="slotList"><p class="muted">Reading saves…</p></div>';
    h += '<h3>Move a save</h3><div class="row"><button class="btn sm" data-cmd="exportCopy">Copy save</button><button class="btn sm" data-cmd="exportDownload">Download file</button><button class="btn sm" data-cmd="importFile">Open a file</button></div>';
    h += '<label class="muted" for="importText">Or paste a save here</label><textarea id="importText" placeholder="Paste save text"></textarea><div class="row"><button class="btn sm" data-cmd="importPaste">Load pasted save</button></div>';
    h += '<h3>Storage</h3><div id="storeInfo" class="muted">Checking…</div><div class="row"><button class="btn sm" data-cmd="persist">Ask the browser to keep my saves</button></div>';
    return { title: "Saves", html: h, after: fillSaves };
  };
  function fillSaves() {
    var keys = ["auto", "slot1", "slot2", "slot3", "slot4"];
    Promise.all(keys.map(function (k) { return Store.get(k).catch(function () { return null; }); })).then(function (vals) {
      var el = $("#slotList"); if (!el) return;
      el.innerHTML = slotsHtml(keys, vals);
    });
    Promise.all([Store.estimate(), Store.persisted()]).then(function (r) {
      var e = r[0], el = $("#storeInfo"); if (!el) return;
      el.innerHTML = "Using " + (Store.mode === "indexeddb" ? "IndexedDB" : "localStorage (fallback)") + (e ? " · " + (e.usage / 1024).toFixed(0) + " KB of about " + (e.quota / 1048576).toFixed(0) + " MB" : "") + " · " + (r[1] ? "the browser has agreed to keep it" : "the browser may clear it under pressure");
    });
  }
  function slotsHtml(keys, vals) {
      return keys.map(function (k, i) {
        var v = vals[i], m = v && v.meta, label = k === "auto" ? "Autosave" : "Slot " + k.slice(4);
        var info = m ? '<b>' + esc(m.name) + "</b>" + (m.cheats ? " · cheats" : "") + '<br><span class="muted">' + new Date(m.saved).toLocaleString() + " · " + m.objects + " things · " + m.people + " people · " + esc(m.state) + " · saves " + money(m.netCash) + "/yr</span>" : '<span class="muted">Empty</span>';
        return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + label + '</b>' + (k !== "auto" ? '<button class="btn sm" data-cmd="saveSlot" data-arg="' + k + '">Save here</button>' : "") + (m ? '<button class="btn sm pri" data-cmd="loadSlot" data-arg="' + k + '">Load</button><button class="btn sm" data-cmd="delSlot" data-arg="' + k + '" aria-label="Delete save">Delete</button>' : "") + "</div>" + info + "</div>";
      }).join("");
  }

  // ----- settings -----
  SHEETS.settings = function () {
    var s = App.st.settings, h = "";
    function sel(bind, cur, opts) { return '<select data-bind="' + bind + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>"; }
    h += '<h3>Accessibility</h3>';
    h += '<div class="row"><label>Text and button size<select data-bind="pref.textScale">' + [[1, "100%"], [1.25, "125%"], [1.5, "150%"], [1.75, "175%"], [2, "200%"]].map(function (o) { return '<option value="' + o[0] + '"' + (Prefs.textScale == o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></label><label>Ink outlines<select data-bind="pref.ink">' + [[0.6, "Thin"], [1, "Normal"], [1.8, "Thick"], [2.6, "Extra thick"]].map(function (o) { return '<option value="' + o[0] + '"' + (Prefs.ink == o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label></div>";
    h += '<div class="row">' + [["contrast", "High contrast"], ["reduceMotion", "Reduce motion"], ["captions", "Sound captions"], ["simple", "Simplified numbers"], ["camButtons", "On-screen camera buttons"], ["mirror", "Controls on the other side"]].map(function (c) { return '<button class="chip ' + (Prefs[c[0]] ? "on" : "") + '" data-cmd="prefToggle" data-arg="' + c[0] + '" aria-pressed="' + (Prefs[c[0]] ? "true" : "false") + '">' + c[1] + "</button>"; }).join("") + "</div>";
    h += '<div class="row"><label>First-person field of view: <b id="fovVal">' + Prefs.fov + '°</b><input type="range" min="50" max="100" step="1" data-bind="pref.fov" value="' + Prefs.fov + '"></label></div>';
    h += '<p class="muted">Everything works by keyboard: Tab moves between controls, Enter or Space presses, Escape closes. The Farm list is a text version of the 3D farm for screen readers. Nothing in Farm Buddy is timed, and nothing flashes. All sound is mono.</p>';
    h += '<h3>Keys</h3>' + D.keyActions.map(function (k) { var key = Prefs.keys[k[0]]; return '<div class="keyrow"><span>' + k[1] + "</span><kbd>" + esc(keyName(key)) + '</kbd><button class="btn sm" data-cmd="keyBind" data-arg="' + k[0] + '" aria-label="Change key for ' + esc(k[1]) + '">Change</button></div>'; }).join("") + '<p class="muted">Arrow keys also walk, pan the view, or nudge an item you are placing. 1, 2 and 3 switch views.</p><button class="btn sm" data-cmd="keysReset">Reset keys</button>';
    if (App.st.mode === "career") h += '<h3>Career</h3><div class="row"><label>Morning almanac' + sel("set.almanac", s.almanac, [["popup", "Pops up each morning"], ["log", "Goes to the log"]]) + '</label></div><div class="row">' + [["hold4am", "Hold at 4 AM until I sleep"], ["autoGroceries", "Buy groceries when short"], ["autoPause", "Pause for decisions"]].map(function (c) { return '<button class="chip ' + (s[c[0]] ? "on" : "") + '" data-cmd="toggleSet" data-arg="' + c[0] + '" aria-pressed="' + !!s[c[0]] + '">' + c[1] + "</button>"; }).join("") + '</div><p class="muted">Keys: P pauses, [ and ] change speed, F does the nearest job in first person.</p>';
    h += '<h3>Numbers</h3><div class="row"><label>Units' + sel("set.units", s.units, [["imperial", "Imperial (lb, ft, gal)"], ["metric", "Metric (kg, m, L)"]]) + '</label><label>Value of an hour of your time ($)<input type="number" min="0" step="1" data-bind="set.laborRate" value="' + s.laborRate + '"></label></div>';
    h += '<div class="row"><label>Animal processing' + sel("set.processing", s.processing, [["pay", "Pay a processor"], ["diy", "Do it yourself"]]) + "</label></div>";
    var onoff = function (k) { return s[k] === false ? "off" : "on"; };
    h += '<div class="row"><label>Messages' + sel("set.chatter", s.chatter || "normal", [["all", "Show everything"], ["normal", "Skip routine news when the clock is sped up"], ["quiet", "Only warnings and decisions pop up"]]) + "</label></div>";
    h += '<h3>Challenge</h3><div class="row"><label>Animals can die' + sel("set.animalDeath", onoff("animalDeath"), [["on", "Yes (old age, sickness, predators)"], ["off", "No, they always pull through"]]) + '</label><label>Trouble' + sel("set.threat", s.threat || "normal", [["low", "Gentle"], ["normal", "Normal"], ["high", "Tough"]]) + "</label></div>" +
      '<div class="row"><label>Predators' + sel("set.predators", onoff("predators"), [["on", "On"], ["off", "Off"]]) + '</label><label>Garden pests' + sel("set.pests", onoff("pests"), [["on", "On"], ["off", "Off"]]) + "</label></div>" +
      '<p class="muted">Trouble sets how often animals get sick, predators come around and pests show up.</p>';
    h += '<h3>Help</h3><div class="row"><label>Teaching tips' + sel("set.tips", s.tips, [["always", "Always"], ["new", "New things only"], ["off", "Off"]]) + '</label><label>Pop-up messages' + sel("set.toasts", s.toasts ? "on" : "off", [["on", "On"], ["off", "Only problems"]]) + '</label></div><div class="row"><button class="btn sm" data-cmd="tipsReset">Show all tips again</button></div>';
    h += '<h3>Sound</h3>' + [["master", "Everything"], ["music", "Music"], ["sfx", "Farm sounds"], ["amb", "Birds and wind"], ["ui", "Buttons"]].map(function (v) { return '<div class="row"><label style="flex:0 0 120px">' + v[1] + '</label><input type="range" min="0" max="1" step="0.05" aria-label="' + v[1] + ' volume" data-bind="vol.' + v[0] + '" value="' + s.vol[v[0]] + '" style="flex:1"></div>'; }).join("");
    h += '<h3>Display</h3><div class="row"><span class="chip ' + (s.showFootprints ? "on" : "") + '" data-cmd="toggleSet" data-arg="showFootprints">Footprints in 3D</span><span class="chip ' + (R.outlines ? "on" : "") + '" data-cmd="toggleOutlines">Ink outlines</span><span class="chip ' + (s.autosave ? "on" : "") + '" data-cmd="toggleSet" data-arg="autosave">Autosave</span></div>';
    h += '<h3>Install</h3><p class="muted">On iPhone: tap Share, then Add to Home Screen. It opens full screen and keeps your saves safer.</p>';
    h += '<h3>About</h3><p>' + esc(D.disclaimer) + '</p><p class="muted" data-cmd="verTap" style="cursor:default;user-select:none">Farm Buddy · Build ' + esc(D.build || "") + ' · data v' + D.version + " · save v" + Sim.SAVE_VERSION + "</p>";
    return { title: "Settings", html: h };
  };

  function keyName(k) { return k === " " ? "Space" : k === "enter" ? "Enter" : k === "shift" ? "Shift" : (k || "").length === 1 ? k.toUpperCase() : (k || "none"); }

  // ----- log -----
  SHEETS.log = function () {
    var st = App.st, f = App.logFilter, h = '<div class="row">' + [["all", "All"], ["info", "Info"], ["good", "Good"], ["warn", "Warnings"], ["bad", "Problems"]].map(function (x) { return '<span class="chip ' + (f === x[0] ? "on" : "") + '" data-cmd="logFilter" data-arg="' + x[0] + '">' + x[1] + "</span>"; }).join("") + "</div>";
    var rows = st.log.filter(function (l) { return f === "all" || l.type === f; }).slice().reverse();
    h += rows.length ? "<table>" + rows.map(function (l) { return '<tr><td class="muted" style="white-space:nowrap">' + new Date(l.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + "</td><td>" + esc(l.msg) + (l.n > 1 ? " <b>×" + l.n + "</b>" : "") + "</td></tr>"; }).join("") + "</table>" : '<p class="muted">Nothing logged yet.</p>';
    return { title: "Log", html: h };
  };

  // ----- admin -----
  SHEETS.admin = function () {
    var st = App.st, s = R.stats(), h = "";
    h += '<div class="grid2"><div class="kpi"><small>Frame rate</small><b>' + s.fps + '</b></div><div class="kpi"><small>Draw calls</small><b>' + s.calls + '</b><em>' + s.tris.toLocaleString() + ' triangles</em></div><div class="kpi"><small>Objects</small><b>' + st.objects.length + '</b></div><div class="kpi"><small>Cheats</small><b>' + (st.cheats ? "on" : "off") + "</b></div></div>";
    h += '<h3>Test circuit</h3><div class="row"><button class="btn sm pri" data-cmd="adminTests">Run all tests</button></div><pre id="testOut" style="white-space:pre-wrap;font-size:12px;background:var(--paper2);padding:8px;border-radius:8px;max-height:220px;overflow:auto">Not run yet</pre>';
    h += '<h3>Farm</h3><div class="row"><button class="btn sm" data-cmd="adminSample">Load sample farm</button><button class="btn sm" data-cmd="adminFill">Fill every house with animals</button><button class="btn sm" data-cmd="adminPlantAll">Plant every empty bed</button><button class="btn sm" data-cmd="adminExpert">Everyone expert</button><button class="btn sm warn" data-cmd="adminClear">Clear everything placed</button></div>';
    h += '<div class="row"><span class="chip ' + (st.cheats ? "on" : "") + '" data-cmd="adminCheats">Cheats flag on this save</span><span class="chip ' + (st.settings.showFootprints ? "on" : "") + '" data-cmd="toggleSet" data-arg="showFootprints">Footprints</span><span class="chip ' + (R.outlines ? "on" : "") + '" data-cmd="toggleOutlines">Outlines</span></div>';
    h += '<h3>Data editor</h3><div class="row"><label>Collection<select id="adCol">' + ["crops", "animals", "items", "states", "products", "methods", "tips", "sounds"].map(function (c) { return "<option>" + c + "</option>"; }).join("") + '</select></label><label>Entry<input type="text" id="adId" placeholder="tomato"></label></div><div class="row"><button class="btn sm" data-cmd="adminLoadEntry">Load entry</button><button class="btn sm pri" data-cmd="adminApplyEntry">Apply</button><button class="btn sm" data-cmd="adminCopyData">Copy all data</button></div><textarea id="adJson" placeholder="Entry JSON"></textarea><p class="muted" id="adMsg"></p>';
    h += '<h3>Toasts and tips</h3><div class="row"><button class="btn sm" data-cmd="adminToast" data-arg="info">Info</button><button class="btn sm" data-cmd="adminToast" data-arg="good">Good</button><button class="btn sm" data-cmd="adminToast" data-arg="warn">Warn</button><button class="btn sm" data-cmd="adminToast" data-arg="bad">Problem</button><button class="btn sm" data-cmd="adminToastFlood">Merge test ×10</button></div>';
    h += '<div class="row">' + Object.keys(D.tips).map(function (k) { return '<button class="btn sm" data-cmd="why" data-arg="' + k + '">' + k + "</button>"; }).join("") + '</div>';
    h += '<h3>Sounds</h3><div class="row">' + Object.keys(D.sounds).map(function (k) { return '<button class="btn sm" data-cmd="adminSound" data-arg="' + k + '">' + k + "</button>"; }).join("") + '</div><p class="muted">Replace a sound with your own file (kept for this session; the Builder will save them):</p><div class="row"><select id="adSnd" aria-label="Sound to replace">' + Object.keys(D.sounds).map(function (k) { return "<option>" + k + "</option>"; }).join("") + '</select><input type="file" id="adSndFile" accept="audio/*" aria-label="Audio file"></div>';
    h += '<h3>Saves</h3><div class="row"><button class="btn sm" data-cmd="adminDump">Show this save</button><button class="btn sm warn" data-cmd="adminWipe">Wipe all saves</button></div><textarea id="adDump" readonly placeholder="Save JSON appears here"></textarea>';
    h += '<h3>Coming with later builds</h3><p class="muted">Time skip, weather, events, skills XP and money controls arrive when the Career clock does (Build 3).</p>';
    return { title: "Admin", html: h, after: function () { var f = $("#adSndFile"); if (f) f.onchange = function () { var file = f.files[0]; if (!file) return; file.arrayBuffer().then(function (b) { return Audio2.loadFile($("#adSnd").value, b); }).then(function () { Toast.show("Sound replaced", { type: "good" }); Audio2.play($("#adSnd").value); }).catch(function () { Toast.show("Couldn't read that audio file", { type: "bad" }); }); }; } };
  };

  // ---------- build strip ----------
  function renderStrip() {
    $("#cats").innerHTML = D.itemCats.map(function (c) { return '<span class="chip ' + (App.cat === c[0] ? "on" : "") + '" data-cmd="cat" data-arg="' + c[0] + '">' + c[1] + "</span>"; }).join("");
    $("#items").innerHTML = Object.values(D.items).filter(function (i) { return i.cat === App.cat; }).map(function (i) {
      return '<button class="itm ' + (App.placing && !App.placing.moveId && App.placing.o.type === i.id ? "on" : "") + '" data-cmd="placeStart" data-arg="' + i.id + '"><b>' + esc(i.name) + "</b><span>" + (i.existing ? "already there" : money(i.cost)) + " · " + i.w + "×" + i.d + " ft</span></button>";
    }).join("");
  }

  // ---------- placing ----------
  function startPlacing(type, moveId) {
    var st = App.st, c = screenCenterGround(), o;
    if (moveId) { var ex = Sim.getObj(st, moveId); o = { type: ex.type, x: ex.x, z: ex.z, rot: ex.rot, w: ex.w, d: ex.d, crop: ex.crop, animals: ex.animals, drip: ex.drip }; }
    else o = { type: type, x: Sim.snap(c.x), z: Sim.snap(c.z), rot: 0 };
    App.placing = { o: o, moveId: moveId || null };
    var pit2 = D.items[o.type]; if ((pit2.inside || pit2.canInside) && R.view !== "fp") { R.inside = true; R.applyInside(); var ib = $("#insideBtn"); if (ib) ib.setAttribute("aria-pressed", "true"); if (!moveId && pit2.inside) { var hr = Sim.houseRect(App.st); if (hr) { o.x = Sim.snap((hr.x0 + hr.x1) / 2); o.z = Sim.snap((hr.z0 + hr.z1) / 2); R.focusOn(o.x, o.z, 70); } } }
    $("#placebar").classList.add("open");
    updateGhost(); if (App.sheet === "build") renderStrip();
  }
  function screenCenterGround() { var r = $("#cv").getBoundingClientRect(), g = R.groundAt(r.left + r.width / 2, r.top + r.height / 2); return g || { x: 0, z: 0 }; }
  function updateGhost() {
    var p = App.placing; if (!p) { R.setGhost(null); return; }
    var pit = D.items[p.o.type];
    if (pit.wall && (pit.inside || Sim.inHouse(App.st, p.o))) Sim.snapToWall(App.st, Object.assign(p.o, { id: p.moveId || undefined }));
    var v = Sim.validatePlacement(App.st, p.o, p.moveId); p.valid = v.ok;
    R.setGhost(p.o, v.ok);
    $("#placeMsg").textContent = v.ok ? ("✓ " + D.items[p.o.type].name + " · " + (p.moveId ? "moving" : money(D.items[p.o.type].cost))) : "✗ " + v.reason;
  }
  function cancelPlacing() { App.placing = null; R.setGhost(null); $("#placebar").classList.remove("open"); if (App.sheet === "build") renderStrip(); }
  function confirmPlacing() {
    var p = App.placing; if (!p) return;
    if (!p.valid) { Toast.show(Sim.validatePlacement(App.st, p.o, p.moveId).reason, { type: "warn", key: "placebad" }); Audio2.play("error"); return; }
    if (p.moveId) { var ex = Sim.getObj(App.st, p.moveId);
      if (ex.type === "house") { if (p.o.rot !== ex.rot && App.st.objects.some(function (q) { return q.in; })) { Toast.show("Move the house first, then use Rotate on it to turn it with everything inside.", { type: "warn" }); return; } Sim.moveHouseContents(App.st, p.o.x - ex.x, p.o.z - ex.z); }
      ex.x = p.o.x; ex.z = p.o.z; ex.rot = p.o.rot; var id = p.moveId; cancelPlacing(); App.changed({ scene: true }); select(id); Audio2.play("place"); return; }
    var r = Sim.addObject(App.st, p.o);
    if (!r.ok) { Toast.show(r.reason, { type: "warn" }); return; }
    if (App.st.mode === "career") { var cst = D.items[p.o.type].cost || 0; App.st.money -= cst; if (App.st.money < 0) Toast.show("That put you in the red", { type: "warn", key: "red" }); Life.initObj(App.st, r.obj); }
    Audio2.play("place"); var it = D.items[p.o.type];
    Toast.show("Placed " + it.name.toLowerCase() + (it.cost && !it.existing ? " · " + money(it.cost) : ""), { type: "good", key: "placed" + p.o.type, action: function () { select(r.obj.id); } });
    App.changed({ scene: true }); updateGhost();
    if (it.holds) Tip.maybe(it.holds === "bed" ? "bed" : "trees"); if (it.houses) Tip.maybe("animals");
  }

  // ---------- selection ----------
  var insideTipShown = false;
  function select(id) {
    if (id && !insideTipShown && !R.inside && App.st && Sim.house(App.st) && Sim.house(App.st).id === id && App.st.objects.some(function (q) { return q.in; })) { insideTipShown = true; Toast.show("To pick furniture, turn on the Inside view (house button, top right) or use Look inside", { type: "info", key: "insideTip" }); }
    App.sel = id; R.setSelected(App.st, id);
    if (id) { App.sheet = "inspect"; $("#strip").classList.remove("open"); $("#sheet").classList.add("open"); renderSheet(); markRail(); Audio2.play("ui_tap"); layoutClasses(); }
  }
  App.select = select; App.setView = function (v) { setView(v); }; App.updateHud = function () { updateHud(); }; App.renderRail = function () { renderRail(); };

  // ---------- lot edit ----------
  function setLotEdit(on) { App.lotEdit = on; R.setHandles(App.st, on); if (on && R.view !== "blueprint") setView("blueprint"); }
  function setView(v) {
    if (v === "fp" && App.sheet === "build") closeSheet();
    var cs = App.st; if (cs && cs.mode === "career") {
      var me = cs.household.members.find(function (m) { return m.id === cs.controlled; });
      if (me && v === "fp" && R.view !== "fp") { Life.driving = me.id; if (me.where !== "out") { me.pos = Object.assign({}, Life.doorPoint(cs)); me.where = "out"; } R.cam.walk.x = me.pos.x; R.cam.walk.z = me.pos.z; R.follow = null; }
      if (v !== "fp") Life.driving = null;
    }
    R.setView(v); updateHud(); if (v === "fp" && App.houseEdit) { App.houseEdit = false; R.setHouseHandles(App.st, false); }
    $("#joy").classList.toggle("open", v === "fp"); if (v === "fp") showFpHint(); else hideFpHint(); if (v === "fp") { R.jumpY = 0; R.groundH = 0; App.jumpV = 0; R.colliders = null; }
    R.showFootprints(App.st, v === "blueprint" || App.st.settings.showFootprints);
    if (App.placing) updateGhost();
    checkOrientation(); layoutClasses();
  }

  // ---------- binding inputs ----------
  function bindSet(el) {
    var st = App.st, k = el.dataset.bind, v = el.type === "number" || el.type === "range" ? parseFloat(el.value) : el.value, parts = k.split("."), opts = {};
    if (el.type === "number" && isNaN(v)) v = 0;
    if (k === "name") st.name = v || "My farm";
    else if (k === "startDate") { if (st.mode === "career") { Life.setToday(st, v); Toast.show("Today is now " + Life.dateLabel(st), { type: "info", key: "date" }); App.Career && App.Career.renderClock && App.Career.renderClock(); } else st.startDate = v; }
    else if (k === "zip") { var s = Sim.zipToState(v); st.location.zip = v; if (s) { st.location.state = s; Toast.show("ZIP " + v + " is in " + s, { type: "info", key: "zip" }); } else if (String(v).length >= 3) Toast.show("Couldn't place that ZIP. Pick your state instead.", { type: "warn", key: "zip" }); }
    else if (k === "state") st.location.state = v;
    else if (k === "altitude") { st.location.altitude = el.value === "" ? null : Math.max(0, Math.min(15000, Math.round(v))); opts.sheet = false; }
    else if (parts[0] === "ov") { if (el.value === "") delete st.location.overrides[parts[1]]; else st.location.overrides[parts[1]] = parts[1] === "zone" ? el.value : parseFloat(el.value); }
    else if (k === "north") { st.lot.north = v; var nv = $("#northVal"); if (nv) nv.textContent = v + "°"; R.setSunFromNorth(v); opts.sheet = false; }
    else if (parts[0] === "obj" && Sim.getObj(st, App.sel) && Sim.getObj(st, App.sel).type === "house") {
      var hh = Sim.getObj(st, App.sel), dm = Sim.dims(hh), nw = parts[1] === "w" ? v : dm.w, nd = parts[1] === "d" ? v : dm.d;
      if (hh.rot % 180 === 90) { var tmp = nw; nw = nd; nd = tmp; }
      var rr = Sim.resizeHouse(st, Math.max(16, nw), Math.max(16, nd));
      if (!rr.ok) Toast.show(rr.reason || "That size doesn't fit", { type: "warn" });
      else { if (st.mode === "career" && rr.cost > 0) { st.money -= rr.cost; Toast.show("Built on " + Math.round(rr.added) + " sq ft for " + money(rr.cost), { type: "info" }); } else if (rr.cost > 0) Toast.show("An addition this size would cost about " + money(rr.cost), { type: "info" }); }
      opts.scene = true;
    }
    else if (parts[0] === "obj") { var o = Sim.getObj(st, App.sel); if (o) { var old = o[parts[1]]; o[parts[1]] = Math.max(2, v); var val = Sim.validatePlacement(st, o, o.id); if (!val.ok) { o[parts[1]] = old; Toast.show(val.reason, { type: "warn" }); } opts.scene = true; } }
    else if (parts[0] === "m") { var m = st.household.members.find(function (x) { return x.id === parts[1]; }); if (m) { if (parts[2] === "job") m.job[parts[3]] = v; else m[parts[2]] = v; opts.people = parts[2] === "age"; } }
    else if (k === "taxPct") st.household.taxRate = Math.max(0, Math.min(60, v)) / 100;
    else if (k === "cannabisLimit") { st.household.cannabisLimit = Math.max(0, Math.round(v)); opts.scene = true; }
    else if (parts[0] === "sp") st.household.special[parts[1]] = Math.max(0, v);
    else if (parts[0] === "bo") st.household.budgetOverrides[parts[1]] = v;
    else if (parts[0] === "set") { st.settings[parts[1]] = ["toasts", "animalDeath", "predators", "pests"].indexOf(parts[1]) >= 0 ? v === "on" : v; }
    else if (parts[0] === "vol") { st.settings.vol[parts[1]] = v; Audio2.setVolumes(st.settings.vol); opts.sheet = false; }
    else if (parts[0] === "pref") { Prefs[parts[1]] = parseFloat(el.value); if (parts[1] === "fov") { var fv = $("#fovVal"); if (fv) fv.textContent = el.value + "°"; } applyPrefs(parts[1] === "ink"); Prefs.save(); return; }
    else if (k === "wlMember") App.wlMember = v;
    else if (k === "wlCut") { App.wlCut = v; var wv = $("#wlv"); if (wv) wv.textContent = v; }
    App.changed(opts);
  }
  document.addEventListener("change", function (e) { var el = e.target; if (el.dataset && el.dataset.bind) bindSet(el); if (el.id === "importFile") importFromFile(el); });
  document.addEventListener("input", function (e) { var el = e.target; if (el.type === "range" && el.dataset.bind) { var k = el.dataset.bind; if (k === "north") { App.st.lot.north = +el.value; $("#northVal").textContent = el.value + "°"; R.setSunFromNorth(+el.value); } if (k.indexOf("vol.") === 0) { App.st.settings.vol[k.slice(4)] = +el.value; Audio2.setVolumes(App.st.settings.vol); } if (k === "wlCut") $("#wlv").textContent = el.value; if (k === "pref.fov") { Prefs.fov = +el.value; R.fov = Prefs.fov; $("#fovVal").textContent = el.value + "°"; } } });

  // ---------- saves ----------
  function saveTo(key, quiet) {
    var st = App.st; if (App.demo && key === "auto") return Promise.resolve();
    return Store.put(key, { meta: Sim.summary(st), data: Sim.serialize(st) }).then(function () {
      if (!quiet) { Toast.show("Saved to " + (key === "auto" ? "autosave" : "slot " + key.slice(4)), { type: "good" }); Audio2.play("save"); }
      if (App.sheet === "saves") fillSaves();
    }).catch(function () { Toast.show("Couldn't save in this browser. Export a copy instead.", { type: "bad" }); });
  }
  function loadState(st, msg) {
    if (st.mode === "career") Life.ensure(st);
    App.st = st; App.demo = false; App.sel = null; App.placing = null; R.follow = null;
    R.setOutlines(true); R.sync(st); R.fitView(st); R.setSunFromNorth(st.lot.north); setView(R.view === "fp" ? "diorama" : R.view);
    Audio2.setVolumes(st.settings.vol); closeTitle(); renderRail(); updateHud(); if (st.mode !== "career") R.resetTime(); if (App.sheet && App.sheet !== "build") renderSheet();
    if (msg) Toast.show(msg, { type: "good" });
  }
  App.loadState = loadState;
  function loadFromJSON(text, label) {
    var obj; try { obj = JSON.parse(text); } catch (e) { Toast.show("That isn't a readable save", { type: "bad" }); return; }
    if (obj && obj.data && obj.meta) { try { obj = JSON.parse(obj.data); } catch (e) { } }
    var m = Sim.migrate(obj); if (!m.ok) { Toast.show("Can't load: " + m.reason, { type: "bad" }); return; }
    loadState(m.state, "Loaded " + (label || m.state.name));
  }
  function importFromFile(el) { var f = el.files[0]; if (!f) return; f.text().then(function (t) { loadFromJSON(t, f.name); el.value = ""; }); }

  // ---------- sample farm ----------
  function sampleState() {
    var st = Sim.newState({ name: "Sample farm", player: "Mat" });
    var mm = st.household.members[0]; mm.skill = "novice"; mm.farmHours = 8; mm.look = { skin: 1, hair: 1, shirt: 0, pants: 0, hat: "straw" };
    var p2 = Sim.newMember(st, { name: "Partner", farmHours: 5, look: { skin: 2, hair: 3, shirt: 1, pants: 1, hat: "none" } }); p2.job = { hours: 32, wage: 24, commuteMin: 15, commuteCostWk: 25, workCostWk: 15 };
    var kid = Sim.newMember(st, { name: "Kid", age: "child", farmHours: 2, look: { skin: 2, hair: 2, shirt: 3, pants: 2, hat: "cap" } }); kid.job = { hours: 0, wage: 0, commuteMin: 0, commuteCostWk: 0, workCostWk: 0 };
    st.household.members.push(p2, kid);
    Sim.refurnish(st);
    var L = [
      ["bed48", -36, -46, "tomato"], ["bed48", -30, -46, "pepper"], ["bed48", -24, -46, "carrot"], ["bed48", -18, -46, "onion"],
      ["bed48", -36, -33, "potato"], ["bed48", -30, -33, "greenbean"], ["bed48", -24, -33, "kale"], ["bed48", -18, -33, "garlic"],
      ["row420", -8, -40, "wintersquash"], ["row420", -2, -40, "sweetcorn"], ["greenhouse", 12, -44, "lettuce"],
      ["fruittree", -38, -12, "apple"], ["fruittree", -26, -12, "peach"], ["fruittree", -14, -12, "pear"],
      ["berrybush", -2, -14, "blueberry"], ["berrybush", 4, -14, "blackberry"], ["trellis", 40, -2, "grape"],
      ["coop", 30, -44, null, { layer: 6, rooster: 1 }], ["broilertractor", 30, -22, null, { broiler: 20 }], ["beehive", 40, -56, null, { bee: 1 }],
      ["rainbarrel", -25, 16], ["rainbarrel", 9, 16], ["compost", -2, -55], ["carport", 18, 32], ["freezer7", 14.5, 25], ["woodpile", -40, 10]
    ];
    L.forEach(function (r) { var res = Sim.addObject(st, { type: r[0], x: r[1], z: r[2], rot: 0 }); if (res.ok) { if (r[3]) res.obj.crop = r[3]; if (r[4]) res.obj.animals = r[4]; } });
    st.objects.forEach(function (o) { if (o.type === "bed48") o.drip = true; });
    // winter things: a seed-starting shelf, a wood stove, and a cold frame of spinach
    Sim.placeInRoom(st, "seedshelf", "living"); Sim.placeInRoom(st, "woodstove", "living");
    var cf = Sim.addObject(st, { type: "coldframe", x: -12, z: -46, rot: 0 }); if (cf.ok) cf.obj.crop = "spinach";
    return st;
  }
  App.sampleState = sampleState;

  // ---------- title ----------
  function closeTitle() { App.title = false; $("#title").classList.remove("open"); document.body.classList.remove("titleopen"); }
  function newPlanModal() {
    modal('<h2>Plan your real yard</h2><p class="muted">You can change all of this later.</p>' +
      '<div class="row"><label>Plan name<input type="text" id="npName" value="My yard"></label><label>Your name<input type="text" id="npMe" value=""></label></div>' +
      '<div class="row"><label>ZIP code<input type="text" id="npZip" inputmode="numeric" maxlength="5" placeholder="65804"></label><label>Start date<input type="date" id="npDate" value="' + new Date().toISOString().slice(0, 10) + '"></label></div>' +
      '<div class="row"><label>Lot width (ft)<input type="number" id="npW" value="90"></label><label>Lot depth (ft)<input type="number" id="npD" value="121"></label></div>' +
      '<p class="muted">90 × 121 ft is a quarter acre. You\'ll drag corners to match an odd-shaped lot next.</p><p id="npErr" class="muted" style="color:var(--red)"></p>' +
      '<div class="row"><button class="btn pri" data-cmd="startPlan">Start planning</button><button class="btn" data-cmd="modalClose">Cancel</button></div>');
  }

  // ---------- commands ----------
  var Cmd = App.Cmd = {
    rail: function (a) { if (App.title) closeTitleIfPlaying(); if (App.sheet === a && (a === "build" ? $("#strip").classList.contains("open") : $("#sheet").classList.contains("open"))) closeSheet(); else openSheet(a); },
    closeSheet: closeSheet,
    view: function (v) { setView(v); Audio2.play("ui_tap"); },
    cat: function (c) { App.cat = c; renderStrip(); },
    placeStart: function (t) { if (App.placing && App.placing.o.type === t && !App.placing.moveId) { cancelPlacing(); return; } startPlacing(t); Audio2.play("ui_tap"); },
    placeRotate: function () { if (!App.placing) return; App.placing.o.rot = ((App.placing.o.rot || 0) + 90) % 360; updateGhost(); },
    placeConfirm: confirmPlacing, placeCancel: cancelPlacing,
    selRotate: function () { var o = Sim.getObj(App.st, App.sel); if (!o) return; if (o.type === "house") { var rh = Sim.rotateHouse(App.st); if (!rh.ok) { Toast.show(rh.reason || "It doesn't fit turned", { type: "warn" }); return; } App.changed({ scene: true }); Toast.show("The house turned, with everything inside", { type: "good" }); return; } var old = o.rot; o.rot = (o.rot + 90) % 360; var v = Sim.validatePlacement(App.st, o, o.id); if (!v.ok) { o.rot = old; Toast.show(v.reason, { type: "warn" }); return; } App.changed({ scene: true }); },
    selMove: function () { var id = App.sel; if (!id) return; $("#sheet").classList.remove("open"); App.sheet = null; markRail(); layoutClasses(); startPlacing(null, id); },
    selRemove: function () { var o = Sim.getObj(App.st, App.sel); if (!o) return; if (o.type === "house") { Toast.show("The house stays. Resize it instead.", { type: "warn" }); return; } var n = D.items[o.type].name; if (App.st.mode === "career" && !D.items[o.type].existing) { App.st.money += (D.items[o.type].cost || 0) / 2; App.st.tasks = App.st.tasks.filter(function (t) { return t.objId !== o.id; }); } Sim.removeObject(App.st, o.id); App.sel = null; R.setSelected(App.st, null); closeSheet(); App.changed({ scene: true }); Audio2.play("remove"); Toast.show("Removed " + n.toLowerCase(), { type: "info" }); },
    selPlant: function (c) { var o = Sim.getObj(App.st, App.sel); if (!o) return; o.crop = c; if (App.st.mode === "career") { Life.onCropChanged(App.st, o); App.st.tasks = App.st.tasks.filter(function (t) { return t.objId !== o.id || t.done; }); } if (c === "cannabis" && !App.st.household.cannabisLimit) Toast.show("Set your state's legal plant limit in Household first. Nothing counts until then.", { type: "warn" }); App.changed({ scene: true }); Audio2.play("plant"); },
    selClearCrop: function () { var o = Sim.getObj(App.st, App.sel); if (!o) return; o.crop = null; o.g = null; App.changed({ scene: true }); },
    selDrip: function () { var o = Sim.getObj(App.st, App.sel); if (!o) return; o.drip = !o.drip; App.changed({ scene: true }); },
    selAnimal: function (a) { var o = Sim.getObj(App.st, App.sel); if (!o) return; var p = a.split(":"), n = Math.max(0, (o.animals[p[0]] || 0) + parseInt(p[1], 10)), dn = n - (o.animals[p[0]] || 0); if (n) o.animals[p[0]] = n; else delete o.animals[p[0]];
      if (App.st.mode === "career") { App.st.money -= dn > 0 ? dn * D.animals[p[0]].cost : 0; Life.initObj(App.st, o); if (D.animals[p[0]].batchWeeks && n && !o.a.batch[p[0]]) o.a.batch[p[0]] = { start: App.st.time.day, done: 0, asked: false }; } App.changed({ scene: true }); if (/layer|rooster|broiler|duck|goose|turkey/.test(p[0]) && parseInt(p[1], 10) > 0) Audio2.play("hen"); },
    selBatch: function (a) { var o = Sim.getObj(App.st, App.sel); if (!o) return; var p = a.split(":"); o.batches = o.batches || {}; var cur = o.batches[p[0]] || (p[0] === "broiler" ? 2 : 1); o.batches[p[0]] = Math.max(1, Math.min(6, cur + parseInt(p[1], 10))); App.changed({}); },
    lotRect: function () { var w = +$("#lotW").value, d = +$("#lotD").value; if (!(w >= 10 && d >= 10)) { Toast.show("Width and depth must be at least 10 ft", { type: "warn" }); return; } App.st.lot.pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]; lotChanged(); R.fitView(App.st); },
    lotAddCorner: function () { var pts = App.st.lot.pts, lens = Sim.edgeLengths(pts), i = lens.indexOf(Math.max.apply(null, lens)), p = pts[i], q = pts[(i + 1) % pts.length]; pts.splice(i + 1, 0, [Sim.snap((p[0] + q[0]) / 2), Sim.snap((p[1] + q[1]) / 2)]); lotChanged(); Toast.show("Added a corner on the longest edge. Drag it into place.", { type: "info" }); },
    lotRemoveCorner: function () { var pts = App.st.lot.pts; if (pts.length <= 3) { Toast.show("A lot needs at least 3 corners", { type: "warn" }); return; } var lens = Sim.edgeLengths(pts), i = lens.indexOf(Math.min.apply(null, lens)); pts.splice((i + 1) % pts.length, 1); lotChanged(); },
    memberAdd: function () { var st = App.st, m = Sim.newMember(st, { name: "Person " + (st.household.members.length + 1), farmHours: 3, look: { skin: Math.floor(Math.random() * 6), hair: Math.floor(Math.random() * 7), shirt: Math.floor(Math.random() * 7), pants: Math.floor(Math.random() * 5), hat: "none" } }); st.household.members.push(m); App.changed({ people: true }); Toast.show("Added " + m.name, { type: "good" }); },
    memberRemove: function (id) { var H = App.st.household; if (H.members.length <= 1) return; H.members = H.members.filter(function (m) { return m.id !== id; }); App.changed({ people: true }); },
    memberFarms: function (id) { var m = App.st.household.members.find(function (x) { return x.id === id; }); m.farms = !m.farms; App.changed({}); },
    trait: function (a) { var p = a.split(":"), m = App.st.household.members.find(function (x) { return x.id === p[0]; }), i = m.traits.indexOf(p[1]); if (i >= 0) m.traits.splice(i, 1); else m.traits.push(p[1]); App.changed({}); },
    lookEdit: function (id) { lookModal(id); },
    look: function (a) { var p = a.split("|"), m = App.st.household.members.find(function (x) { return x.id === p[0]; }); m.look[p[1]] = p[1] === "hat" ? p[2] : +p[2]; lookModal(p[0]); App.changed({ people: true, sheet: App.sheet === "household" }); },
    ledgerPick: function (p) { App.pick = p; App.changed({}); },
    ledgerYear: function (y) { App.year = +y; App.changed({}); },
    journalAdd: function () {
      var type = $("#jType").value, amt = parseFloat($("#jAmt").value), item = $("#jItem").value.trim();
      if (!(amt > 0)) { $("#jErr").textContent = "Enter an amount above zero"; return; }
      Sim.addJournal(App.st, { type: type, date: $("#jDate").value, item: item, qty: type === "harvest" ? amt : 0, amount: type === "expense" ? amt : 0, hours: type === "hours" ? amt : 0, note: $("#jNote").value });
      Toast.show("Logged " + (type === "harvest" ? F.weight(amt, u()) + " of " + (item || "harvest") : type === "expense" ? money(amt) + " spent" : amt + " hours"), { type: "good" }); App.changed({});
    },
    journalDel: function (id) { App.st.journal = App.st.journal.filter(function (j) { return j.id !== id; }); App.changed({}); },
    saveSlot: function (k) { if (App.demo) { App.demo = false; } saveTo(k); },
    loadSlot: function (k) { Store.get(k).then(function (v) { if (v) loadFromJSON(v.data, (k === "auto" ? "autosave" : "slot " + k.slice(4))); }); },
    delSlot: function (k) { modal('<h2>Delete this save?</h2><p>This can\'t be undone.</p><div class="row"><button class="btn warn" data-cmd="delSlotYes" data-arg="' + k + '">Delete</button><button class="btn" data-cmd="modalClose">Keep it</button></div>'); },
    delSlotYes: function (k) { Store.del(k).then(function () { closeModal(); Toast.show("Save deleted", { type: "info" }); fillSaves(); }); },
    exportCopy: function () { var t = Sim.serialize(App.st); if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { Toast.show("Save copied. Paste it anywhere to keep it.", { type: "good" }); }, function () { showDump(t); }); else showDump(t); },
    exportDownload: function () { try { var b = new Blob([Sim.serialize(App.st)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = (App.st.name || "farm").replace(/[^\w-]+/g, "_") + ".farmbuddy.json"; document.body.appendChild(a); a.click(); a.remove(); Toast.show("Download started. If nothing happens here, use Copy save.", { type: "info" }); } catch (e) { Toast.show("Downloads are blocked here. Use Copy save.", { type: "warn" }); } },
    importFile: function () { $("#importFile").click(); },
    importPaste: function () { var t = $("#importText").value.trim(); if (!t) { Toast.show("Paste a save first", { type: "warn" }); return; } loadFromJSON(t, "pasted save"); },
    persist: function () { Store.persist().then(function (ok) { Toast.show(ok ? "The browser will keep your saves" : "The browser said no. Add to Home Screen and export copies.", { type: ok ? "good" : "warn" }); fillSaves(); }); },
    tipsReset: function () { App.st.tipsSeen = {}; Toast.show("Tips will show again", { type: "info" }); },
    toggleSet: function (k) { App.st.settings[k] = !App.st.settings[k]; if (k === "showFootprints") R.showFootprints(App.st, R.view === "blueprint" || App.st.settings.showFootprints); App.changed({}); },
    toggleOutlines: function () { R.setOutlines(!R.outlines); renderSheet(); },
    logFilter: function (f) { App.logFilter = f; renderSheet(); },
    why: function (id) { Tip.show(id); },
    tipOk: function () { Tip.ok(); },
    modalClose: closeModal,
    verTap: function () { App._vt = (App._vt || 0) + 1; clearTimeout(App._vtT); App._vtT = setTimeout(function () { App._vt = 0; }, 1500); if (App._vt >= 5) { App._vt = 0; modal('<h2>Admin</h2><div class="row"><label>Password<input type="password" id="adPw" autocomplete="off"></label></div><p id="adErr" class="muted" style="color:var(--red)"></p><div class="row"><button class="btn pri" data-cmd="adminTry">Open</button><button class="btn" data-cmd="modalClose">Cancel</button></div>'); } },
    adminTry: function () { if ($("#adPw").value === "Noodles77") { App.adminOK = true; closeModal(); renderRail(); openSheet("admin"); Toast.show("Admin open", { type: "good" }); } else { $("#adErr").textContent = "That's not it"; Audio2.play("error"); } },
    // title
    newPlan: function () { newPlanModal(); },
    startPlan: function () {
      var w = +$("#npW").value, d = +$("#npD").value, zip = $("#npZip").value.trim();
      if (!(w >= 10 && d >= 10)) { $("#npErr").textContent = "Width and depth must be at least 10 ft"; return; }
      var st = Sim.newState({ name: $("#npName").value || "My yard", player: $("#npMe").value || "Me", w: w, d: d, zip: zip || "658", startDate: $("#npDate").value });
      if (zip && !Sim.zipToState(zip)) Toast.show("Couldn't place that ZIP, so Missouri is set. Change it under Lot.", { type: "warn" });
      closeModal(); loadState(st, "New plan started"); openSheet("lot");
    },
    sample: function () { loadState(sampleState(), "Sample farm loaded"); App.st.name = "Sample farm"; updateHud(); },
    continue: function () { Store.get("auto").then(function (v) { if (v) loadFromJSON(v.data, "autosave"); }); },
    careerSoon: function () { App.Career.startModal(); },
    titleLoad: function () { closeTitle(); if (App.demo) { App.demo = true; } openSheet("saves"); },
    titleSettings: function () { closeTitle(); openSheet("settings"); },
    portraitBlueprint: function () { App.portraitOK = true; setView("blueprint"); checkOrientation(); },
    // admin
    sheetMax: function () { Prefs.sheetMax = !($("#sheet").classList.contains("max")); if (!Prefs.sheetMax && Prefs.textScale >= 1.5) Toast.show("Big text keeps panels expanded", { type: "info" }); applySheetMax(); Prefs.save(); },
    prefToggle: function (k) { Prefs[k] = !Prefs[k]; applyPrefs(); Prefs.save(); renderSheet(); },
    keyBind: function (a) {
      var act = D.keyActions.find(function (k) { return k[0] === a; });
      modal('<h2>New key for ' + esc(act[1]) + '</h2><p>Press the key you want now. Escape cancels.</p><p class="muted" id="kbMsg"></p>');
      App.capturing = a;
    },
    keysReset: function () { D.keyActions.forEach(function (k) { Prefs.keys[k[0]] = k[2]; }); Prefs.save(); renderSheet(); Toast.show("Keys reset", { type: "info" }); },
    listSelect: function (id) { var o = Sim.getObj(App.st, id); if (!o) return; if (R.view === "fp") setView("diorama"); R.focusOn(o.x, o.z); select(id); },
    cam: function (a) {
      var st = 60;
      if (a === "rotL") R.view === "fp" ? R.turnBy(Math.PI / 6) : R.rotateBy(-Math.PI / 8);
      else if (a === "rotR") R.view === "fp" ? R.turnBy(-Math.PI / 6) : R.rotateBy(Math.PI / 8);
      else if (a === "in") R.zoomBy(1.25); else if (a === "out") R.zoomBy(1 / 1.25);
      else if (a === "home") { R.fitView(App.st); }
      else if (a === "left") R.panBy(st, 0); else if (a === "right") R.panBy(-st, 0); else if (a === "up") R.panBy(0, st); else if (a === "down") R.panBy(0, -st);
    },
    fpTurn: function (d) { R.turnBy(-parseInt(d, 10) * Math.PI / 6); },
    fpSprint: function () { App.sprintLatch = !App.sprintLatch; var b = $("#sprintBtn"); b.setAttribute("aria-pressed", App.sprintLatch ? "true" : "false"); },
    fpJump: function () { doJump(); },
    fenceSet: function () { var v = $("#fenceSel").value; if (v === Threats.fenceType(App.st)) { Toast.show("That's the fence you have", { type: "info", key: "fence" }); return; } var r = Threats.setFence(App.st, v); Toast.show(r.name + (r.cost && App.st.mode === "career" ? " built for " + money(r.cost) : r.cost ? " would cost about " + money(r.cost) : ""), { type: "good", key: "fence" }); App.changed({ scene: true }); },
    camToggle: function () { Prefs.camOpen = !Prefs.camOpen; Prefs.save(); applyPrefs(); },
    placeExact: function () {
      if (!App.placing) return; var bb = R.lotBox(App.st), o = App.placing.o;
      modal('<h2>Exact spot</h2><p class="muted">Where the center of the ' + esc(D.items[o.type].name.toLowerCase()) + ' goes, in feet.</p><div class="row"><label>Feet from the west (left) edge<input type="number" id="exX" value="' + Math.round(o.x - bb.x0) + '"></label><label>Feet from the north (top) edge<input type="number" id="exZ" value="' + Math.round(o.z - bb.z0) + '"></label></div><div class="row"><label>Turned<select id="exR"><option value="0"' + (o.rot === 0 ? " selected" : "") + '>Normal</option><option value="90"' + (o.rot === 90 ? " selected" : "") + '>Quarter turn</option><option value="180"' + (o.rot === 180 ? " selected" : "") + '>Half turn</option><option value="270"' + (o.rot === 270 ? " selected" : "") + '>Three-quarter turn</option></select></label></div><p id="exMsg" class="muted" role="status"></p><div class="row"><button class="btn pri" data-cmd="placeExactApply">Place it here</button><button class="btn" data-cmd="modalClose">Cancel</button></div>');
    },
    placeExactApply: function () {
      var bb = R.lotBox(App.st), o = App.placing && App.placing.o; if (!o) { closeModal(); return; }
      var x = parseFloat($("#exX").value), z = parseFloat($("#exZ").value);
      if (isNaN(x) || isNaN(z)) { $("#exMsg").textContent = "Enter both distances"; return; }
      o.x = bb.x0 + x; o.z = bb.z0 + z; o.rot = +$("#exR").value; updateGhost();
      if (!App.placing.valid) { $("#exMsg").textContent = "✗ " + Sim.validatePlacement(App.st, o, App.placing.moveId).reason + ". Try other numbers."; return; }
      closeModal(); confirmPlacing();
    },
    disclaimer: function () { modal('<h2>Before you play</h2><p>' + esc(D.disclaimer) + '</p><div class="row"><button class="btn pri" data-cmd="disclaimerOk">I understand</button></div>'); },
    disclaimerOk: function () { Prefs.disclaimerSeen = true; Prefs.save(); closeModal(); },
    adminTests: function () { runTests(); },
    adminSample: function () { loadState(sampleState(), "Sample farm loaded"); },
    adminFill: function () { App.st.objects.forEach(function (o) { var it = D.items[o.type]; if (!it.houses) return; var opts = Object.values(D.animals).filter(function (a) { return a.house === it.houses; }); o.animals = {}; o.animals[opts[0].id] = it.cap; }); App.st.cheats = true; App.changed({ scene: true }); },
    adminPlantAll: function () { var list = Object.values(D.crops); App.st.objects.forEach(function (o) { var it = D.items[o.type]; if (it.holds && !o.crop) { var ok = list.filter(function (c) { return it.holds === "bed" ? (c.kind === "bed") : c.kind === it.holds; }); o.crop = ok[Math.floor(Math.random() * ok.length)].id; } }); App.st.cheats = true; App.changed({ scene: true }); },
    adminExpert: function () { App.st.household.members.forEach(function (m) { m.skill = "expert"; }); App.st.cheats = true; App.changed({}); },
    adminClear: function () { App.st.objects = App.st.objects.filter(function (o) { return D.items[o.type].existing; }); App.changed({ scene: true }); },
    adminCheats: function () { App.st.cheats = !App.st.cheats; App.changed({}); },
    adminLoadEntry: function () { var c = $("#adCol").value, id = $("#adId").value.trim(), e = D[c] && D[c][id]; $("#adJson").value = e ? JSON.stringify(e, null, 2) : ""; $("#adMsg").textContent = e ? "Loaded " + c + "." + id : "No entry " + id + " in " + c + ". Ids: " + Object.keys(D[c] || {}).slice(0, 40).join(", "); },
    adminApplyEntry: function () { var c = $("#adCol").value, id = $("#adId").value.trim(); try { var v = JSON.parse($("#adJson").value); D[c][id] = v; if (v && typeof v === "object" && !v.id && c !== "states" && c !== "tips") v.id = id; App.st.cheats = true; App.changed({ scene: true }); $("#adMsg").textContent = "Applied to " + c + "." + id + " for this session. Copy all data to keep it."; } catch (e) { $("#adMsg").textContent = "Not valid JSON: " + e.message; } },
    adminCopyData: function () { var t = JSON.stringify(D); if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { Toast.show("All data copied", { type: "good" }); }); },
    adminToast: function (t) { Toast.show("Test " + t + " message", { type: t }); },
    adminToastFlood: function () { for (var i = 0; i < 10; i++) Toast.show("Collected 3 eggs", { type: "good", key: "eggs" }); },
    adminSound: function (id) { Audio2.unlock(); Audio2.play(id); },
    adminDump: function () { $("#adDump").value = JSON.stringify(App.st, null, 1); },
    adminWipe: function () { modal('<h2>Wipe every save?</h2><p>Autosave and all four slots will be deleted.</p><div class="row"><button class="btn warn" data-cmd="adminWipeYes">Wipe</button><button class="btn" data-cmd="modalClose">Cancel</button></div>'); },
    adminWipeYes: function () { Promise.all(["auto", "slot1", "slot2", "slot3", "slot4"].map(Store.del)).then(function () { closeModal(); Toast.show("All saves wiped", { type: "warn" }); }); }
  };
  function showDump(t) { modal('<h2>Your save</h2><p class="muted">Select all and copy it somewhere safe.</p><textarea readonly style="min-height:200px">' + esc(t) + '</textarea><div class="row"><button class="btn" data-cmd="modalClose">Done</button></div>'); }
  function closeTitleIfPlaying() { if (!App.demo) closeTitle(); else closeTitle(); }
  function lotChanged() {
    var st = App.st, out = st.objects.filter(function (o) { return !Sim.validatePlacement(st, o, o.id).ok && !D.items[o.type].existing; }).length;
    App.changed({ lot: true, scene: false });
    if (out) Toast.show(out + " thing" + (out > 1 ? "s are" : " is") + " now outside the lot or overlapping", { type: "warn", key: "outside" });
  }
  function lookModal(id) {
    var m = App.st.household.members.find(function (x) { return x.id === id; }), L = D.looks;
    function row(k, arr) { return '<p class="muted" style="margin:8px 0 4px"><b>' + k + '</b></p><div class="row">' + arr.map(function (c, i) { return '<button class="sw ' + (m.look[k] === i ? "on" : "") + '" style="background:' + c + '" data-cmd="look" data-arg="' + id + "|" + k + "|" + i + '" aria-label="' + k + " " + (i + 1) + '"></button>'; }).join("") + "</div>"; }
    modal("<h2>" + esc(m.name) + "'s look</h2>" + row("skin", L.skin) + row("hair", L.hair) + row("shirt", L.shirt) + row("pants", L.pants) +
      '<p class="muted" style="margin:8px 0 4px"><b>Hat</b></p><div class="row">' + L.hat.map(function (h) { return '<span class="chip ' + (m.look.hat === h ? "on" : "") + '" data-cmd="look" data-arg="' + id + "|hat|" + h + '">' + h + "</span>"; }).join("") + '</div><div class="row"><button class="btn pri" data-cmd="modalClose">Done</button></div>');
  }
  // buttons marked data-press fire the moment a finger lands, so they work while another finger holds the joystick
  // (phones don't send a "click" while a second finger is down)
  document.addEventListener("pointerdown", function (e) {
    var el = e.target.closest("[data-press]"); if (!el) return;
    Audio2.unlock(); var c = Cmd[el.dataset.cmd]; if (!c) return;
    e.preventDefault(); el._pressT = performance.now(); el.classList.add("pressed"); c(el.dataset.arg, el);
    setTimeout(function () { el.classList.remove("pressed"); }, 150);
  });
  document.addEventListener("click", function (e) {
    Audio2.unlock();
    var el = e.target.closest("[data-cmd]"); if (!el) return;
    if (el._pressT && performance.now() - el._pressT < 1500) { el._pressT = 0; e.preventDefault(); return; }
    var c = Cmd[el.dataset.cmd]; if (!c) { console.warn("No command", el.dataset.cmd); return; }
    e.preventDefault(); c(el.dataset.arg, el);
  });
  function keyOf(e) { var k = e.key.toLowerCase(); return k === "shift" ? "shift" : k; }
  function isKey(e, action) { return keyOf(e) === Prefs.keys[action]; }
  document.addEventListener("keydown", function (e) {
    if (App.capturing) {
      e.preventDefault(); var a = App.capturing;
      if (e.key === "Escape") { App.capturing = null; closeModal(); return; }
      var k = keyOf(e), clash = Object.keys(Prefs.keys).find(function (x) { return x !== a && Prefs.keys[x] === k; });
      if (clash) Prefs.keys[clash] = Prefs.keys[a];
      Prefs.keys[a] = k; Prefs.save(); App.capturing = null; closeModal(); renderSheet(); Toast.show("Key set" + (clash ? " (swapped with another action)" : ""), { type: "good" }); return;
    }
    if ($("#modal").classList.contains("open")) {
      if (e.key === "Escape") { closeModal(); return; }
      if (e.key === "Tab") { var f = $$("#modalCard button,#modalCard input,#modalCard select,#modalCard textarea"); if (f.length) { var i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } } }
      if (e.key === "Enter" && e.target.id === "adPw") Cmd.adminTry();
      return;
    }
    if (e.target.matches && e.target.matches("input,textarea,select")) return;
    var el = document.activeElement; if ((e.key === "Enter" || e.key === " ") && el && el.getAttribute("role") === "button" && el.dataset.cmd) { e.preventDefault(); el.click(); return; }
    if (el && el.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) return; // let buttons work normally
    App.keys[keyOf(e)] = true;
    var arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }, ak = arrows[keyOf(e)];
    if (ak && App.placing) { e.preventDefault(); var step = e.shiftKey ? 5 : 1; App.placing.o.x += ak[0] * step; App.placing.o.z += ak[1] * step; updateGhost(); return; }
    if (ak && R.view !== "fp") { e.preventDefault(); R.panBy(-ak[0] * 40, -ak[1] * 40); return; }
    if (e.key === "Escape") { if (App.wallTool) Cmd.wallDone(); else if (App.placing) cancelPlacing(); else closeSheet(); }
    if (App.placing && isKey(e, "rotate")) Cmd.placeRotate();
    if (App.placing && isKey(e, "place")) { e.preventDefault(); confirmPlacing(); }
    if (R.view === "fp" && isKey(e, "jump")) { e.preventDefault(); doJump(); }
    if (R.view !== "fp" && isKey(e, "turnL")) R.rotateBy(-Math.PI / 8);
    if (R.view !== "fp" && isKey(e, "turnR")) R.rotateBy(Math.PI / 8);
    if (isKey(e, "zoomIn")) R.zoomBy(1.2); if (isKey(e, "zoomOut")) R.zoomBy(1 / 1.2);
    if ((e.key === "Delete" || e.key === "Backspace") && App.sel) Cmd.selRemove();
    if (App.st && App.st.mode === "career") {
      var spd = [0, 1, 2, 4, 16], ci = spd.indexOf(App.st.time.speed);
      if (e.key === "p") { App.st.time.speed = App.st.time.speed ? 0 : 1; App.Career.renderClock(); }
      if (e.key === "]") { App.st.time.speed = spd[Math.min(4, ci + 1)]; App.Career.renderClock(); }
      if (e.key === "[") { App.st.time.speed = spd[Math.max(0, ci - 1)]; App.Career.renderClock(); }
      if (isKey(e, "act")) Cmd.fpAct();
    }
    if (e.key === "1") setView("blueprint"); if (e.key === "2") setView("diorama"); if (e.key === "3") setView("fp");
  });
  document.addEventListener("keyup", function (e) { App.keys[keyOf(e)] = false; });
  window.addEventListener("blur", function () { App.keys = {}; App.joy = null; });
  document.addEventListener("visibilitychange", function () { if (document.hidden) { App.keys = {}; App.joy = null; } });

  // ---------- canvas pointer ----------
  var cv, ptrs = {}, gesture = null;
  function initPointer() {
    cv = $("#cv");
    cv.addEventListener("pointerdown", function (e) {
      Audio2.unlock(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      cv.setPointerCapture(e.pointerId); ptrs[e.pointerId] = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, btn: e.button, type: e.pointerType };
      var n = Object.keys(ptrs).length;
      if (n === 1) {
        // mouse: left drags the map, right (or Ctrl) drag rotates. Touch: one finger drags the map.
        gesture = { moved: false, handle: -1, rotate: e.pointerType === "mouse" && (e.button === 2 || e.ctrlKey || e.altKey) };
        if (App.lotEdit) { var hi = R.pickHandle(e.clientX, e.clientY); if (hi >= 0) gesture.handle = hi; }
        if (App.wallTool === "draw") { var gp0 = R.groundAt(e.clientX, e.clientY); if (gp0 && Sim.inHouse(App.st, gp0)) { gesture.wdraw = { a: { x: Sim.snap(gp0.x - Sim.houseRel(App.st).x0) + Sim.houseRel(App.st).x0, z: Sim.snap(gp0.z - Sim.houseRel(App.st).z0) + Sim.houseRel(App.st).z0 } }; } }
        if (App.houseEdit) { var wh = R.pickHouseHandle(e.clientX, e.clientY); if (wh) { gesture.wall = wh; var hf = Sim.footprint(Sim.house(App.st)); gesture.wallArea = (hf.x1 - hf.x0) * (hf.z1 - hf.z0); } }
      } else if (n === 2) { var p = Object.values(ptrs); gesture = { moved: true, two: true, pinch: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), ang: Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x), mid: { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } }; }
    });
    cv.addEventListener("pointermove", function (e) {
      var p = ptrs[e.pointerId];
      if (!p) {
        if (e.pointerType === "mouse" && App.placing) { var g = R.groundAt(e.clientX, e.clientY); if (g) { App.placing.o.x = Sim.snap(g.x); App.placing.o.z = Sim.snap(g.z); updateGhost(); } }
        return;
      }
      var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      var n = Object.keys(ptrs).length;
      if (n >= 2 && gesture && gesture.two) {
        var ps = Object.values(ptrs), d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), ang = Math.atan2(ps[1].y - ps[0].y, ps[1].x - ps[0].x), mid = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 };
        if (R.view !== "fp") {
          R.zoomAt(mid.x, mid.y, d / gesture.pinch);
          R.panBy(mid.x - gesture.mid.x, mid.y - gesture.mid.y);
          if (R.view === "diorama") { var da = ang - gesture.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; R.rotateBy(-da); }
        }
        gesture.pinch = d; gesture.mid = mid; gesture.ang = ang; return;
      }
      if (!gesture || gesture.two) return;
      if (!gesture.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) gesture.moved = true;
      if (!gesture.moved) return;
      if (gesture.wdraw) { var gq = R.groundAt(e.clientX, e.clientY); if (gq) { var fr = Sim.wallFromDrag(App.st, gesture.wdraw.a, gq); gesture.wdraw.b = gq; var RR = Sim.houseRel(App.st), ww = fr.wall, pa = ww.ax === "h" ? { x: RR.x0 + ww.a, z: RR.z0 + ww.at } : { x: RR.x0 + ww.at, z: RR.z0 + ww.a }, pb = ww.ax === "h" ? { x: RR.x0 + ww.b, z: RR.z0 + ww.at } : { x: RR.x0 + ww.at, z: RR.z0 + ww.b }; R.setWallPreview(pa, pb, fr.ok); $("#wallMsg").textContent = (fr.ok ? "✓ " : "✗ ") + (ww.b - ww.a) + " ft wall · " + money((ww.b - ww.a) * Sim.wallCostFt); } return; }
      if (gesture.wall) { var wp = R.groundAt(e.clientX, e.clientY); if (wp) { var now2 = performance.now(); if (!gesture.lastW || now2 - gesture.lastW > 90) { gesture.lastW = now2; var rr2 = Sim.resizeHouseEdge(App.st, gesture.wall, gesture.wall[0] === "x" ? wp.x : wp.z); if (rr2.ok) { R.sync(App.st); R.setHouseHandles(App.st, true); R.setSelected(App.st, App.sel); } } } return; }
      if (gesture.handle >= 0) { var gp = R.groundAt(e.clientX, e.clientY); if (gp) { App.st.lot.pts[gesture.handle] = [Sim.snap(gp.x), Sim.snap(gp.z)]; R.syncLot(App.st); R.setHandles(App.st, true); } return; }
      if (R.view === "fp") R.lookBy(dx, dy);
      else if (R.view === "diorama" && gesture.rotate) R.orbitBy(dx, dy);
      else R.panBy(dx, dy);
    });
    var lastTap = { t: 0, x: 0, y: 0 };
    function up(e) {
      var p = ptrs[e.pointerId]; delete ptrs[e.pointerId];
      if (!p || !gesture) return;
      if (gesture.handle >= 0 && gesture.moved) { lotChanged(); gesture = null; return; }
      if (gesture.wdraw) { R.setWallPreview(null); if (gesture.wdraw.b) { var fr2 = Sim.wallFromDrag(App.st, gesture.wdraw.a, gesture.wdraw.b), ad = Sim.addWall(App.st, fr2.wall); wallResult(ad, "wall", ad.ok ? ad.len + " ft wall" : ""); if (ad.ok) Toast.show("Tip: use Doorway so people can get into the new room", { type: "info", key: "wallTip" }); } gesture = null; return; }
      if (gesture.wall) { var hf2 = Sim.footprint(Sim.house(App.st)), area = (hf2.x1 - hf2.x0) * (hf2.z1 - hf2.z0), added = area - gesture.wallArea, cost = Math.max(0, added) * D.houseCostSqft; if (App.st.mode === "career" && cost > 0) { App.st.money -= cost; Toast.show("Built on " + Math.round(added) + " sq ft for " + money(cost), { type: "info" }); } else if (added > 0) Toast.show("That addition would cost about " + money(cost), { type: "info" }); else if (added < 0) Toast.show("The house is " + Math.round(-added) + " sq ft smaller", { type: "info" }); gesture = null; App.changed({ scene: true }); return; }
      if (!gesture.moved && !gesture.two && Object.keys(ptrs).length === 0) {
        var now = performance.now(), dbl = now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30;
        lastTap = { t: dbl ? 0 : now, x: e.clientX, y: e.clientY };
        if (dbl && !App.placing && R.view !== "fp") { var id = R.pickObject(e.clientX, e.clientY), o = id && Sim.getObj(App.st, id), g = R.groundAt(e.clientX, e.clientY); if (o) R.focusOn(o.x, o.z); else if (g) R.focusOn(g.x, g.z); }
        else tap(e.clientX, e.clientY, e.pointerType);
      }
      if (Object.keys(ptrs).length === 0) gesture = null;
    }
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    cv.addEventListener("wheel", function (e) { e.preventDefault(); if (R.view !== "fp") R.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    // joystick
    var joy = $("#joy"), knob = joy.querySelector("i"), jid = null;
    joy.addEventListener("pointerdown", function (e) { jid = e.pointerId; try { joy.setPointerCapture(jid); } catch (er) {} moveJoy(e); });
    joy.addEventListener("pointermove", function (e) { if (e.pointerId === jid) moveJoy(e); });
    function endJoy() { jid = null; App.joy = null; knob.style.transform = ""; }
    joy.addEventListener("pointerup", endJoy); joy.addEventListener("pointercancel", endJoy);
    function moveJoy(e) { var r = joy.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } App.joy = { x: x, y: y }; knob.style.transform = "translate(" + x * 36 + "px," + y * 36 + "px)"; }
  }
  function tap(x, y, ptype) {
    if (App.placing) {
      var g = R.groundAt(x, y); if (!g) return;
      var nx = Sim.snap(g.x), nz = Sim.snap(g.z), same = Math.abs(nx - App.placing.o.x) < 1.5 && Math.abs(nz - App.placing.o.z) < 1.5;
      App.placing.o.x = nx; App.placing.o.z = nz; updateGhost();
      if (ptype === "mouse" || same) confirmPlacing();
      return;
    }
    if (App.lotEdit) return;
    if (App.wallTool) { wallTap(x, y); return; }
    var id = R.pickObject(x, y);
    if (id) select(id); else if (App.sel) closeSheet();
  }

  // ---------- wall tool ----------
  function wallResult(r, kind, what) {
    var h = Sim.house(App.st);
    if (!r.ok) { Toast.show(r.reason, { type: "warn", key: "wall" }); Audio2.play("error"); return; }
    if (r.cost) { if (App.st.mode === "career") { App.st.money -= r.cost; Toast.show("Built " + (what || kind) + " for " + money(r.cost), { type: "good", key: "wall" }); } else Toast.show((what || kind) + " would cost about " + money(r.cost), { type: "info", key: "wall" }); }
    else Toast.show("Removed the " + (r.what || kind), { type: "info", key: "wall" });
    Audio2.play(r.cost ? "place" : "remove"); R.rebuildObj(App.st, h.id); R.colliders = null; App.changed({ sheet: false });
    $("#wallMsg").textContent = wallHelp[App.wallTool] + " · " + h.rooms.length + " rooms";
  }
  var wallHelp = { draw: "Drag across the floor to draw a wall", remove: "Tap a wall, doorway or window to remove it", door: "Tap a wall to cut a doorway", window: "Tap an outside wall to add a window", name: "Tap a room to name it" };
  function wallTap(x, y) {
    var g = R.groundAt(x, y); if (!g) return; var st = App.st, t = App.wallTool;
    if (t === "remove") wallResult(Sim.removeAt(st, g.x, g.z), "wall");
    else if (t === "door") wallResult(Sim.addOpening(st, "door", g.x, g.z), "doorway", "a doorway");
    else if (t === "window") wallResult(Sim.addOpening(st, "window", g.x, g.z), "window", "a window");
    else if (t === "name") {
      var i = Sim.roomAt(st, g.x, g.z); if (i < 0) { Toast.show("Tap inside a room", { type: "info", key: "wall" }); return; }
      var rm = Sim.house(st).rooms[i];
      modal("<h2>Name this room</h2><p class=\"muted\">" + rm.area + " sq ft.</p><div class=\"row\"><label>Kind of room<select id=\"rmType\">" + Sim.roomTypes.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === rm.type ? " selected" : "") + ">" + r[1] + "</option>"; }).join("") + '</select></label><label>Name<input type="text" id="rmName" value="' + esc(rm.name) + '"></label></div><div class="row"><button class="btn pri" data-cmd="roomSave" data-arg="' + i + '">Save</button><button class="btn" data-cmd="modalClose">Cancel</button></div>');
    }
  }
  function setWallTool(t) {
    App.wallTool = t; $$("#wallbar [data-cmd=wallMode]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.arg === t ? "true" : "false"); });
    $("#wallMsg").textContent = wallHelp[t] || "";
  }
  Object.assign(Cmd, {
    wallTool: function () { closeSheet(); if (R.view === "fp") setView("diorama"); R.inside = true; R.applyInside(); var h = Sim.house(App.st); R.focusOn(h.x, h.z, 75); $("#wallbar").classList.add("open"); document.body.classList.add("walledit"); setWallTool("draw"); },
    wallMode: function (t) { setWallTool(t); },
    wallDone: function () { App.wallTool = null; R.setWallPreview(null); $("#wallbar").classList.remove("open"); document.body.classList.remove("walledit"); var h = Sim.house(App.st); select(h.id); },
    roomSave: function (i) { Sim.nameRoom(App.st, +i, $("#rmType").value, $("#rmName").value.trim()); closeModal(); Toast.show("Room named", { type: "good", key: "wall" }); App.changed({ sheet: false }); }
  });

  // ---------- labels ----------
  var labelPool = [];
  function updateLabels() {
    var st = App.st, want = [];
    if (st && !App.title && (R.view === "blueprint" || App.lotEdit)) {
      var pts = st.lot.pts, lens = Sim.edgeLengths(pts);
      pts.forEach(function (p, i) { var q = pts[(i + 1) % pts.length]; want.push({ x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, t: F.len(lens[i], u()) }); });
      if (App.sel) { var o = Sim.getObj(st, App.sel); if (o) { var m = Sim.dims(o); want.push({ x: o.x, z: o.z, t: F.len(m.w, u()) + " × " + F.len(m.d, u()), sel: true }); } }
    }
    if (st && (App.wallTool || (R.inside && R.view !== "fp")) && Sim.house(st) && Sim.house(st).rooms) Sim.house(st).rooms.forEach(function (rm) { want.push({ x: rm.cx, z: rm.cz, t: rm.name }); });
    if (App.placing && R.view !== "fp") { var po = App.placing.o, pm = Sim.dims(po); want.push({ x: po.x, z: po.z - pm.d / 2 - 2, t: (App.placing.valid ? "✓ " : "✗ ") + F.len(pm.w, u()) + " × " + F.len(pm.d, u()), sel: true }); }
    var box = $("#labels");
    while (labelPool.length < want.length) { var el = document.createElement("div"); el.className = "lbl"; box.appendChild(el); labelPool.push(el); }
    labelPool.forEach(function (el, i) {
      var w = want[i]; if (!w) { el.style.display = "none"; return; }
      var s = R.project(w.x, 1, w.z); if (!s) { el.style.display = "none"; return; }
      el.style.display = "block"; el.style.left = s.x + "px"; el.style.top = s.y + "px"; el.textContent = w.t; el.classList.toggle("sel", !!w.sel);
    });
  }

  // ---------- orientation ----------
  function checkOrientation() {
    var portrait = window.innerHeight > window.innerWidth;
    var block = portrait && !(App.portraitOK && R.view === "blueprint");
    $("#rotate").classList.toggle("open", block);
  }

  // ---------- test circuit (in page) ----------
  function runTests() {
    var out = [], pass = 0, fail = 0;
    function ok(c, m) { if (c) pass++; else { fail++; out.push("FAIL " + m); } }
    // 1. every button points at a real command (render every sheet into a scratch div)
    var scratch = document.createElement("div"), saveSheet = App.sheet, saveSel = App.sel;
    var st = App.st, sel = st.objects.find(function (o) { return D.items[o.type].holds || D.items[o.type].houses; });
    var html = document.body.innerHTML;
    var sheetNames = ["lot", "household", "kitchen", "ledger", "journal", "saves", "settings", "log", "admin", "farmlist"];
    if (st.mode === "career") { sheetNames.push("chores", "pantry", "attention", "phone"); App.personId = st.household.members[0].id; sheetNames.push("person"); }
    sheetNames.forEach(function (s) { try { html += SHEETS[s]().html; } catch (e) { ok(false, "sheet " + s + " renders: " + e.message); } });
    st.objects.forEach(function (o) { App.sel = o.id; try { html += SHEETS.inspect().html; } catch (e) { ok(false, "inspector " + o.type + ": " + e.message); } });
    App.sel = saveSel;
    var fakeMeta = { meta: Sim.summary(st) };
    html += slotsHtml(["auto", "slot1"], [fakeMeta, fakeMeta]);
    scratch.innerHTML = html;
    var cmds = {}; scratch.querySelectorAll("[data-cmd]").forEach(function (el) { cmds[el.dataset.cmd] = 1; });
    Object.keys(cmds).forEach(function (c) { ok(!!Cmd[c], "button command '" + c + "' has a handler"); });
    // every command a player needs has a button somewhere
    ["rail", "view", "placeStart", "placeRotate", "placeConfirm", "placeCancel", "placeExact", "selRotate", "selMove", "selRemove", "lotRect", "lotAddCorner", "memberAdd", "journalAdd", "saveSlot", "exportCopy", "importPaste", "closeSheet", "sheetMax", "cam", "fpJump", "fpSprint", "fpTurn", "listSelect", "prefToggle", "keyBind", "disclaimer", "buyKit", "buySupply", "inside", "prSurplus", "wallTool", "wallMode", "wallDone"].forEach(function (c) { ok(cmds[c], "'" + c + "' is reachable from a button"); });
    // accessibility: every control has a name, every field has a label
    scratch.querySelectorAll("button,[role=button]").forEach(function (b) { var name = (b.getAttribute("aria-label") || b.textContent || "").trim(); ok(name.length > 0, "control has an accessible name: " + b.outerHTML.slice(0, 80)); });
    scratch.querySelectorAll("input,select,textarea").forEach(function (f) { if (f.type === "file" || f.type === "hidden") { pass++; return; } var labelled = f.closest("label") || f.getAttribute("aria-label") || f.getAttribute("placeholder") || (f.id && scratch.querySelector('label[for="' + f.id + '"]')); ok(!!labelled, "field has a label: " + f.outerHTML.slice(0, 80)); });
    ok(!!document.querySelector("#toasts[aria-live]"), "messages are announced to screen readers");
    ok(!!document.querySelector(".skip"), "skip link to the text farm list exists");
    // career: a short run of the clock works and stays sane
    try { var cs = Sim.migrate(JSON.parse(Sim.serialize(sampleState()))).state; Life.startCareer(cs, { money: 5000, startDate: "2026-05-01" }); Life.tick(cs, 3 * 1440); ok(cs.time.day === 3 && isFinite(cs.money), "career clock runs three days"); ok(cs.stats.year.meals > 0, "people eat meals"); } catch (e) { ok(false, "career run: " + e.message); }
    // 2. every recipe builds
    Object.keys(D.items).forEach(function (k) { try { R.buildItem({ id: "t", type: k, x: 0, z: 0, rot: 0, animals: {}, crop: null }); pass++; } catch (e) { ok(false, "recipe " + k + ": " + e.message); } });
    Object.values(D.crops).forEach(function (c) { try { R.plant(c.shape, c.color, 1); pass++; } catch (e) { ok(false, "plant " + c.id + ": " + e.message); } });
    Object.keys(D.animals).forEach(function (k) { try { R.animal(k, 0); pass++; } catch (e) { ok(false, "animal " + k + ": " + e.message); } });
    // 3. ledger is finite everywhere
    var L = Sim.ledger(st); ["setup", "gross", "netCash", "laborHrs", "econProfit"].forEach(function (k) { ok(isFinite(L[k]), "ledger " + k + " is a number"); });
    var Ls = Sim.ledger(sampleState()); ok(Ls.netCash !== 0 && isFinite(Ls.netCash), "sample farm ledger works");
    // 4. placement rules
    var t = Sim.newState({}); ok(Sim.addObject(t, { type: "bed48", x: -30, z: -40 }).ok, "bed places"); ok(!Sim.addObject(t, { type: "bed48", x: -30, z: -40 }).ok, "overlap refused");
    // 5. save round trip through the real database
    var key = "selftest";
    Store.put(key, { meta: Sim.summary(st), data: Sim.serialize(st) }).then(function () { return Store.get(key); }).then(function (v) {
      ok(v && Sim.migrate(JSON.parse(v.data)).ok, "database save round trip"); return Store.del(key);
    }).catch(function (e) { ok(false, "database: " + e); }).then(function () {
      var el = $("#testOut"); var txt = pass + " passed, " + fail + " failed" + (out.length ? "\n" + out.join("\n") : "");
      if (el) el.textContent = txt; Toast.show("Tests: " + pass + " passed, " + fail + " failed", { type: fail ? "bad" : "good" });
      App.lastTests = { pass: pass, fail: fail, out: out };
    });
  }
  App.runTests = runTests;

  // walking hint: goes away once you move, after a few seconds, and stops showing after you've seen it twice
  var fpHintT = null, fpHintSeen = 0;
  function showFpHint() { hideFpHint(); if (fpHintSeen >= 2) return; fpHintSeen++; $("#fphint").classList.add("open"); fpHintT = setTimeout(hideFpHint, 6000); }
  function hideFpHint() { clearTimeout(fpHintT); $("#fphint").classList.remove("open"); }
  App.hideFpHint = hideFpHint;
  function doJump() { if (App.jumpV || R.jumpY > (R.groundH || 0) + 0.01) return; App.jumpV = 17; Audio2.play("jump"); }
  App.jumpV = 0;

  // ---------- prefs ----------
  function applyPrefs(rebuild) {
    var b = document.body;
    b.classList.toggle("hc", !!Prefs.contrast); b.classList.toggle("rm", !!Prefs.reduceMotion); b.classList.toggle("mirror", !!Prefs.mirror); b.classList.toggle("camon", !!Prefs.camButtons); b.classList.toggle("camopen", !!Prefs.camOpen); var ct = $("#camToggle"); if (ct) { ct.setAttribute("aria-expanded", Prefs.camOpen ? "true" : "false"); ct.setAttribute("aria-label", Prefs.camOpen ? "Hide camera buttons" : "Show camera buttons"); }
    document.documentElement.style.setProperty("--z", Prefs.textScale);
    R.reduceMotion = !!Prefs.reduceMotion; R.fov = Prefs.fov;
    if (R.inkScale !== Prefs.ink) { R.inkScale = Prefs.ink; rebuild = true; }
    if (rebuild && App.st) R.sync(App.st);
    applySheetMax();
  }
  App.applyPrefs = applyPrefs;
  var capTimer = null;
  Audio2.onPlay = function (id, snd) {
    if (!Prefs.captions || !snd.cap) return;
    var c = $("#caption"); c.textContent = "[" + snd.cap + "]"; c.classList.add("open"); clearTimeout(capTimer); capTimer = setTimeout(function () { c.classList.remove("open"); }, 1800);
  };

  // ---------- loop ----------
  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (R.view === "fp" && App.st && !document.body.classList.contains("sheetopen") && !document.body.classList.contains("modalopen")) {
      var k = App.keys, K = Prefs.keys, f = (k[K.walkF] || k.arrowup ? 1 : 0) - (k[K.walkB] || k.arrowdown ? 1 : 0), s = (k[K.walkR] || k.arrowright ? 1 : 0) - (k[K.walkL] || k.arrowleft ? 1 : 0);
      var speed = 12, sprint = k[K.sprint] || App.sprintLatch;
      if (App.joy && Math.hypot(App.joy.x, App.joy.y) > 0.25) hideFpHint();
      if (App.joy) { f -= App.joy.y; s += App.joy.x; var mag = Math.hypot(App.joy.x, App.joy.y); speed = mag > 0.85 ? 15 : 8; }
      var l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
      if (sprint) speed = 21;
      if (f || s) R.walk(f, s, dt, App.st, speed);
      if (!App.joy) { if (k[K.turnL]) R.turnBy(1.8 * dt); if (k[K.turnR]) R.turnBy(-1.8 * dt); }
    }
    var floorH = R.view === "fp" ? (R.groundH || 0) : 0;
    if (App.jumpV || R.jumpY > floorH + 0.001) { App.jumpV -= 44 * dt; R.jumpY += App.jumpV * dt; if (R.jumpY <= floorH && App.jumpV <= 0) { R.jumpY = floorH; App.jumpV = 0; } }
    else R.jumpY = floorH;
    if (App.Career) App.Career.frame(dt);
    R.frame(dt, App.st);
    var ang = R.compassAngle(App.st); $("#compass svg").style.transform = "rotate(" + (ang * 180 / Math.PI) + "deg)";
    updateLabels();
    requestAnimationFrame(loop);
  }

  // ---------- boot ----------
  function boot() {
    if (typeof THREE === "undefined") { $("#loading").textContent = "Couldn't load the 3D engine. Check your connection and reload."; return; }
    R.init($("#cv"));
    renderRail(); initPointer();
    Prefs.load().then(function () { applyPrefs(true); if (!Prefs.disclaimerSeen) Cmd.disclaimer(); });
    App.st = sampleState(); App.demo = true;
    R.sync(App.st); R.fitView(App.st); R.cam.orbit.dist *= 0.9; setView("diorama"); updateHud();
    $("#title").classList.add("open"); document.body.classList.add("titleopen"); $("#loading").remove();
    Store.get("auto").then(function (v) { if (v && v.meta) { var b = $("#contBtn"); b.style.display = ""; b.textContent = "Continue " + v.meta.name; } }).catch(function () { });
    window.addEventListener("resize", function () { R.resize(); checkOrientation(); });
    checkOrientation();
    requestAnimationFrame(function (t) { last = t; loop(t); });
    // slow demo orbit behind the title
    (function spin() { if (App.title) { if (!Prefs.reduceMotion) R.cam.orbit.yaw += 0.0015; requestAnimationFrame(spin); } })();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
