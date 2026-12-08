// ================= FARM BUDDY TOWN (phone tab) =================
// Neighbors (friendship, what they like, what they do for you), the county fair, and family news.
(function () {
  var App = window.App, D = window.FB_DATA, Cmd = App.Cmd, T = window.Town;
  function st() { return App.st; }
  function esc(s) { return App.esc(s); }
  function money(v) { return Sim.fmt.money(v); }
  function toast(m, t, k) { App.Toast.show(m, { type: t || "info", key: k || "town" }); }
  var pick = {};
  function render(s) {
    var t = T.ensure(s), h = "";
    if (t.request) { var rn = D.neighbors.find(function (n) { return n.id === t.request.id; }); h += '<p class="note"><b>' + esc(rn.name.split(" ")[0]) + "</b> asked for a little help (" + (t.request.bucket === "eggs" ? "a dozen eggs" : t.request.qty + " lb of " + (t.request.bucket === "veg" ? "vegetables" : "fruit")) + ').<br><button class="btn sm pri" data-cmd="townHelp">Help them out</button></p>'; }
    h += "<h3>Neighbors</h3>";
    var gifts = T.giftable(s), byName = {}; gifts.forEach(function (p) { if (!byName[p.name]) byName[p.name] = p; });
    var names = Object.keys(byName).sort();
    h += D.neighbors.map(function (n) {
      var r = t.nb[n.id], f = Math.round(r.f), likes = n.likes.map(function (k) { return D.crops[k] ? D.crops[k].name.toLowerCase() : k; }).join(", ");
      return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(n.name) + '</b><span class="muted">' + T.tier(f) + "</span></div>" + App.meterBar(f) +
        '<p class="muted" style="margin:2px 0">' + esc(n.blurb) + " Likes " + esc(likes) + ". " + (f >= (n.perk === "help" ? 70 : 40) ? "✓ " : "As a " + (n.perk === "help" ? "close friend" : "friend") + ": ") + esc(n.perkText) + "</p>" +
        (names.length ? '<div class="row"><label>Bring them<select data-pick="townGift" data-n="' + n.id + '" aria-label="Gift for ' + esc(n.name) + '">' + names.map(function (k) { var p = byName[k]; return '<option value="' + p.id + '"' + (pick[n.id] === p.id ? " selected" : "") + ">" + esc(k) + (T.likes(n, p) ? " ♥" : "") + "</option>"; }).join("") + '</select></label><button class="btn sm" data-cmd="townGive" data-arg="' + n.id + '">Give</button></div>' : "") + "</div>";
    }).join("");
    // the fair
    var FA = D.fair, open = T.fairOpen(s);
    h += "<h3>County fair</h3><p class=\"muted\">Every August " + FA.start.replace("08-", "") + "–" + FA.judge.replace("08-", "") + ". Entry " + money(FA.entryFee) + " a class. Ribbons pay " + money(FA.prizes.blue) + " (blue), " + money(FA.prizes.red) + " (red) and " + money(FA.prizes.white) + " (white), and raise your reputation. Quality and skill win.</p>";
    if (open) h += FA.classes.map(function (c) {
      var e = t.fair.entries[c.id]; if (e) return '<div class="row"><span style="flex:1">' + esc(c.name) + ': <b>' + esc(e.name) + "</b> entered ✓</span></div>";
      var el = T.eligible(s, c.id); if (!el.length) return '<div class="row"><span style="flex:1">' + esc(c.name) + '</span><span class="muted">nothing to enter</span></div>';
      return '<div class="row"><label style="flex:1">' + esc(c.name) + '<select data-pick="fairPick" data-c="' + c.id + '" aria-label="Entry for ' + esc(c.name) + '">' + el.sort(function (a, b) { return (b.quality || 0) - (a.quality || 0); }).map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + " (quality " + Math.round(p.quality || 80) + ")</option>"; }).join("") + '</select></label><button class="btn sm" data-cmd="fairEnter" data-arg="' + c.id + '">Enter</button></div>';
    }).join(""); else h += '<p class="muted">' + (t.fair.year === Life.date(s).getFullYear() && Object.keys(t.fair.entries).length ? "Judging is done for this year." : "The fair isn't open right now.") + "</p>";
    if (t.ribbons.length) h += "<p><b>Ribbons:</b> " + t.ribbons.map(function (r) { return { blue: "🥇", red: "🥈", white: "🥉" }[r.place] + " " + r.year + " " + esc(r.cls.toLowerCase()) + " (" + esc(r.what.toLowerCase()) + ")"; }).join(" · ") + "</p>";
    // family
    h += "<h3>Family</h3>" + s.household.members.map(function (m) { return '<div class="row"><span style="flex:1">' + esc(m.name) + '</span><span class="muted">' + (m.ageY || "?") + ", " + m.age + "</span></div>"; }).join("");
    if (t.away && t.away.length) h += '<p class="muted">Out in the world: ' + t.away.map(function (a) { return esc(a.name); }).join(", ") + ".</p>";
    return h;
  }
  if (window.Phone) Phone.extra.town = { name: "Town", render: render };
  Object.assign(Cmd, {
    townTab: function () { Phone.tab = "town"; App.openSheet("phone"); },
    townFair: function () { Cmd.townTab(); },
    townHelp: function () { var r = T.help(st()); toast(r.ok ? "You helped " + r.name.split(" ")[0] + " out. They won't forget it." : r.reason, r.ok ? "good" : "info"); App.changed({}); if (App.sheet === "phone") App.renderSheet(); else if (!r.ok) Cmd.townTab(); },
    townGive: function (nid) { var s = st(), sel = document.querySelector('[data-pick="townGift"][data-n="' + nid + '"]'), r = T.gift(s, nid, sel && sel.value); toast(r.ok ? r.name.split(" ")[0] + (r.liked ? " loved it!" : " says thanks.") + " (" + r.tier + ")" : r.reason, r.ok ? "good" : "info"); App.changed({}); },
    fairEnter: function (c) { var s = st(), sel = document.querySelector('[data-pick="fairPick"][data-c="' + c + '"]'), r = T.enter(s, c, sel && sel.value); toast(r.ok ? "Entered! Judging is on the 16th." : r.reason, r.ok ? "good" : "info", "fair"); App.changed({}); }
  });
  document.addEventListener("change", function (e) { var el = e.target; if (el.dataset && el.dataset.pick === "townGift") pick[el.dataset.n] = el.value; });
})();
