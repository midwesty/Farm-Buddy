// ================= FARM BUDDY EXTRAS (panels) =================
// Buttons and panels for fishing, beehive splits and other outdoor things, added to the
// object inspector and person card through App.objExtras / App.personExtras.
(function () {
  var App = window.App, D = window.FB_DATA, Cmd = App.Cmd, O = window.Outdoors;
  function st() { return App.st; }
  function esc(s) { return App.esc(s); }
  function money(v) { return Sim.fmt.money(v); }
  function toast(msg, type, key) { App.Toast.show(msg, { type: type || "info", key: key || "out" }); }
  function changed() { App.changed({}); }
  function me(s) { return Life.person(s, App.personId) || Life.person(s, s.controlled); }
  function fishBits(s, who) {
    var o = O.ensure(s), FI = D.fishing, h = "";
    h += '<div class="row">' + (O.hasLicense(s) ? '<span class="chip on">Fishing license ✓</span>' : '<button class="btn sm" data-cmd="fishLicense" title="' + esc(FI.license.note) + '">Fishing license (' + money(FI.license.cost) + "/yr)</button>") +
      (o.tackle ? '<span class="chip on">Good tackle ✓</span>' : '<button class="btn sm" data-cmd="fishTackle" title="' + esc(FI.tackle.note) + '">' + esc(FI.tackle.name) + " (" + money(FI.tackle.cost) + ")</button>") +
      '<button class="chip ' + (o.release ? "on" : "") + '" data-cmd="fishRelease" aria-pressed="' + !!o.release + '">Catch and release</button></div>';
    if (o.trip && !o.trip.done) h += '<p class="muted">' + esc((Life.person(s, o.trip.who) || {}).name || "Someone") + " has a lake trip planned " + (o.trip.day === s.time.day ? "today" : "tomorrow") + " morning.</p>";
    return h;
  }
  // the pond: go fishing
  (App.objExtras = App.objExtras || []).push(function (s, o) {
    if (s.mode !== "career") return "";
    if (o.type === "pond") {
      var fish = (o.animals && o.animals.catfish) || 0, m = Life.person(s, s.controlled), pct = Math.round(O.biteChance(s, m, "pond") * 4 * 100);
      return "<h3>Fishing</h3><p class=\"muted\">" + (fish ? fish + " stocked catfish, plus wild bluegill. " : "No stocked fish yet (add catfish in the Build menu); only a few wild bluegill. ") + "Bites are best at dawn and dusk, and in spring and fall. Right now: about " + pct + "% chance of a bite in an hour.</p>" +
        '<div class="row"><button class="btn sm pri" data-cmd="goFish" data-arg="60">Fish for an hour</button><button class="btn sm" data-cmd="goFish" data-arg="120">Fish for two hours</button></div>' + fishBits(s) + '<p class="muted">' + esc(D.fishing.limitNote) + "</p>";
    }
    if (o.type === "beehive" && o.a && o.a.bees) {
      var B = o.a.bees; if (B.crowded != null) return '<p class="note">⚠ <b>Crowded hive.</b> ' + esc(D.bees.note) + " About " + Math.max(0, D.bees.swarmDays - (s.time.day - B.crowded)) + " days before they swarm.</p>";
      if (B.swarmed === Life.date(s).getFullYear()) return '<p class="muted">The bees swarmed this spring. Honey will be lighter this year.</p>';
    }
    return "";
  });
  // the person card: fishing outings
  (App.personExtras = App.personExtras || []).push(function (s, m) {
    var pond = s.objects.find(function (o) { return o.type === "pond"; }), kid = m.age === "child";
    if (s.mode !== "career" || (kid && !pond)) return "";
    return "<h3>Go fishing</h3>" + '<div class="row">' + (pond ? '<button class="btn sm" data-cmd="goFishWho" data-arg="' + m.id + '">An hour at the pond</button>' : "") + (kid ? "" : '<button class="btn sm" data-cmd="fishTrip" data-arg="' + m.id + '">Half-day trip to the lake</button>') + "</div>" + fishBits(s);
  });
  Object.assign(Cmd, {
    goFish: function (mins) { var s = st(), o = Sim.getObj(s, App.sel), m = Life.person(s, s.controlled), r = O.goFish(s, m, o, +mins || 60); toast(r.ok ? m.name + " grabbed a rod and headed for the pond." : r.reason, r.ok ? "good" : "info", "fish"); changed(); },
    goFishWho: function (id) { var s = st(), m = Life.person(s, id), pond = s.objects.find(function (o) { return o.type === "pond"; }), r = O.goFish(s, m, pond, 60); toast(r.ok ? m.name + " is going fishing at the pond." : r.reason, r.ok ? "good" : "info", "fish"); changed(); },
    fishTrip: function (id) { var s = st(), m = Life.person(s, id), r = O.planTrip(s, m); toast(r.ok ? m.name + " will head to the lake " + (r.day === s.time.day ? "this" : "tomorrow") + " morning at 5 and be back around noon." : r.reason, r.ok ? "good" : "warn", "trip"); changed(); },
    fishLicense: function () { var r = O.buyLicense(st()); toast(r.ok ? "Fishing license bought (" + money(r.cost) + ")" : r.reason, r.ok ? "good" : "info", "flic"); changed(); },
    fishTackle: function () { var r = O.buyTackle(st()); toast(r.ok ? "New rod and tackle (" + money(r.cost) + "). More bites." : r.reason, r.ok ? "good" : "info", "tackle"); changed(); },
    fishRelease: function () { var o = O.ensure(st()); o.release = !o.release; changed(); }
  });

  // ----- Projects tab in the phone -----
  var PT = window.Pastimes;
  function projectsTab(s) {
    var h = '<p class="muted">' + esc(D.projectNote) + "</p>", act = PT.active(s);
    if (act.length) h += "<h3>Under way</h3>" + act.map(function (t) { var pr = D.projects.find(function (x) { return x.id === t.project; }), w = t.assignTo && Life.person(s, t.assignTo); return '<div class="mcard"><b>' + esc(pr.name) + '</b><p class="muted" style="margin:2px 0">' + Math.round((1 - t.left / t.total) * 100) + "% done · " + Math.round(t.left / 60 * 10) / 10 + " hours left" + (w ? " · " + esc(w.name) : " · anyone free") + "</p></div>"; }).join("");
    var ppl = Life.allPeople(s).filter(function (m) { return m.age !== "child" || true; });
    h += "<h3>Start a project</h3>";
    h += '<div class="row"><label>Who <select data-pick="projWho" aria-label="Who works on the project"><option value="">Whoever is free</option>' + ppl.map(function (m) { return '<option value="' + m.id + '"' + (P2.who === m.id ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + "</select></label></div>";
    h += D.projects.map(function (pr) {
      var c = PT.check(s, pr.id), cost = PT.cost(s, pr);
      return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(pr.name) + '</b><span class="muted">' + pr.hrs + " hrs" + (cost ? " · " + money(cost) : "") + '</span></div><p class="muted" style="margin:2px 0">' + esc(pr.note || "") + (pr.note ? " " : "") + "Skill: " + esc((D.skills.find(function (k) { return k.id === pr.skill; }) || {}).name || pr.skill).toLowerCase() + ".</p>" +
        (c.ok ? '<div class="row"><button class="btn sm pri" data-cmd="projStart" data-arg="' + pr.id + '">Start</button></div>' : '<p class="muted" style="margin:2px 0">' + esc(c.reason) + "</p>") + "</div>";
    }).join("");
    return h;
  }
  var P2 = { who: "" };
  if (window.Phone) Phone.extra.projects = { name: "Projects", render: projectsTab };
  Object.assign(Cmd, {
    wxOpen: function () { Cmd.rail("attention"); },
    projectsTab: function () { if (!window.Phone) return; Phone.tab = "projects"; App.openSheet("phone"); },
    projStart: function (id) { var s = st(), r = PT.start(s, id, P2.who || null); toast(r.ok ? D.projects.find(function (x) { return x.id === id; }).name + ": started" + (r.cost ? " (" + money(r.cost) + " for materials)" : "") + "." : r.reason, r.ok ? "good" : "warn", "proj"); changed(); }
  });
  document.addEventListener("change", function (e) { var el = e.target; if (el.dataset && el.dataset.pick === "projWho") P2.who = el.value; });
})();
