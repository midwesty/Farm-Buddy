// ================= FARM BUDDY SELL (phone tab) =================
// The Sell tab in the farm phone: what you're selling and where it can go, gifts to neighbors,
// the farm stand, the farmers market, grocers and restaurants, the CSA, and licenses.
(function () {
  var App = window.App, D = window.FB_DATA, Cmd = App.Cmd, B = window.Business, P = window.Phone;
  function st() { return App.st; }
  function esc(s) { return App.esc(s); }
  function money(v) { return Sim.fmt.money(v); }
  function toast(msg, type, key) { App.Toast.show(msg, { type: type || "info", key: key || "sell" }); }
  function changed() { App.changed({}); }
  var CHN = { stand: "Stand", market: "Market", wholesale: "Grocers", csa: "CSA" };
  function lic(s, k) { var l = D.licenses[k], has = B.has(s, k); return '<div class="row"><span style="flex:1">' + esc(l.name) + ' <span class="muted">' + money(l.cost) + "/yr</span></span>" + (has ? '<span class="chip on">Have it ✓</span>' : '<button class="btn sm" data-cmd="bizLicense" data-arg="' + k + '" title="' + esc(l.note) + '">Get it</button>') + '</div><p class="muted" style="margin:0 0 6px">' + esc(l.note) + "</p>"; }
  function whoSelect(s, pick, cur, label) {
    return '<label>' + label + ' <select data-pick="' + pick + '" aria-label="' + esc(label) + '"><option value="">Whoever is free</option>' + Life.allPeople(s).filter(function (m) { return m.age !== "child"; }).map(function (m) { return '<option value="' + m.id + '"' + (cur === m.id ? " selected" : "") + ">" + esc(m.name) + "</option>"; }).join("") + "</select></label>";
  }
  function render(s) {
    var b = B.ensure(s), h = "", T = b.totals;
    h += '<p class="note"><b>Reputation:</b> ' + B.repLabel(b.rep) + " (" + Math.round(b.rep) + '/100)' + App.meterBar(Math.round(b.rep)) + 'Sales this year: ' + (Object.keys(CHN).map(function (k) { return T[k] ? CHN[k] + " " + money(T[k]) : ""; }).filter(Boolean).join(" · ") || "none yet") + (T.gifts ? " · given away " + money(T.gifts) : "") + "</p>";
    // products
    var grp = {}; s.pantry.forEach(function (p) { if (!p.home) return; var g = grp[p.name] || (grp[p.name] = { p: p, qty: 0 }); g.qty += p.qty; });
    var names = Object.keys(grp).sort();
    h += "<h3>What to sell</h3><p class=\"muted\">Mark what you want to sell. The family keeps " + b.reserveDays + " days of food first. " + esc(D.standPrices) + "</p>";
    h += '<div class="row"><label>Keep for the family <select data-pick="bizReserve" aria-label="Days of food the family keeps before selling">' + [0, 3, 7, 14, 30].map(function (d) { return '<option value="' + d + '"' + (b.reserveDays === d ? " selected" : "") + ">" + (d ? d + " days" : "nothing held back") + "</option>"; }).join("") + "</select></label></div>";
    h += names.length ? names.map(function (n) {
      var g = grp[n], cat = B.catOf(g.p), c = D.saleCats[cat] || {}, w = B.where(s, cat), on = !!b.sell[n], where = Object.keys(CHN).filter(function (k) { return w[k]; });
      var line = where.length ? "Can go to: " + where.map(function (k) { return CHN[k]; }).join(", ") + " · stand price " + money(B.price(s, g.p, "stand")) + " a " + B.unit(g.p).name : (w.why || c.note || "Can't be sold.");
      return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(n) + '</b><span class="muted">' + esc(c.name || "") + "</span></div><p class=\"muted\" style=\"margin:2px 0\">" + esc(line) + "</p>" +
        (where.length || (c.ok && c.ok !== "never") ? '<div class="row"><button class="chip ' + (on ? "on" : "") + '" data-cmd="sellToggle" data-arg="' + esc(n) + '" aria-pressed="' + on + '">' + (on ? "Selling extras ✓" : "Sell extras") + "</button></div>" : "") + "</div>";
    }).join("") : '<p class="muted">Nothing homegrown in storage yet.</p>';
    // gifts
    h += "<h3>Neighbors</h3><p class=\"muted\">Give some extra away. Neighbors remember, and sometimes return the favor.</p><div class=\"row\"><button class=\"btn sm pri\" data-cmd=\"bizGift\">Give extras to the neighbors</button></div>";
    // stand
    h += "<h3>Farm stand</h3>";
    if (!B.hasStand(s)) h += '<p class="muted">No stand yet. Build one by the road (Build menu, ' + money(D.items.farmstand.cost) + '). Passers-by pay into an honor box. Eggs and produce need no license.</p><div class="row"><button class="btn sm" data-cmd="bizPlaceStand">Place a farm stand</button></div>';
    else h += '<p class="muted">Someone restocks it each morning with what you marked to sell. ' + (b.last.stand ? "Last day: " + money(b.last.stand.money) + (b.last.stand.text ? " (" + esc(b.last.stand.text) + ")" : "") + "." : "") + "</p>";
    // market
    var M = D.channels.market, mkt = B.has(s, "market") && B.has(s, "insurance");
    h += "<h3>Saturday farmers market</h3><p class=\"muted\">Half a day away with a " + (b.truck ? "truck" : "rented van (" + money(D.truck.rentDay) + " a trip)") + ", May through October, 7 AM to noon. Booth fee " + money(M.boothFee) + " a market. More shoppers and better prices than the stand.</p>";
    if (!mkt) h += '<p class="muted">Needs a vendor spot and liability insurance (licenses below).</p>';
    else h += '<div class="row"><button class="chip ' + (b.market.going ? "on" : "") + '" data-cmd="bizMarketGo" aria-pressed="' + !!b.market.going + '">Go this season</button>' + whoSelect(s, "bizMarketWho", b.market.who, "Who runs the stall") + "</div>" + (b.last.market ? '<p class="muted">Last market: ' + money(b.last.market.money) + " in sales, " + money(b.last.market.cost) + " in costs" + (b.last.market.text ? " (" + esc(b.last.market.text) + ")" : "") + ".</p>" : "") + (B.marketOpen(s) ? "" : '<p class="muted">The market is closed for the winter.</p>');
    if (!b.truck) h += '<div class="row"><button class="btn sm" data-cmd="bizTruck" title="' + esc(D.truck.note) + '">Buy a ' + esc(D.truck.name.toLowerCase()) + " (" + money(D.truck.cost) + ")</button></div>";
    // wholesale
    h += "<h3>Grocers and restaurants</h3><p class=\"muted\">Regular orders delivered Wednesday mornings at lower prices. Miss too many and they'll drop you." + (B.accountOk(s) ? "" : " Needs a business license and liability insurance.") + "</p>";
    h += D.accounts.map(function (a) { var ac = b.accounts[a.id], on = ac && ac.on; return '<div class="mcard"><div class="row" style="margin:0"><b style="flex:1">' + esc(a.name) + '</b><button class="btn sm ' + (on ? "on" : "") + '" data-cmd="bizSign" data-arg="' + a.id + '" aria-pressed="' + !!on + '">' + (on ? "Supplying ✓" : "Offer to supply") + '</button></div><p class="muted" style="margin:2px 0">Wants ' + a.wants.join(", ") + ", about " + a.lbWeek[0] + "–" + a.lbWeek[1] + " lb a week" + (on && ac.misses ? " · " + ac.misses + " short deliveries" : "") + "</p></div>"; }).join("");
    if (Object.keys(b.accounts).some(function (k) { return b.accounts[k].on; })) h += '<div class="row">' + whoSelect(s, "bizDeliverWho", b.deliverWho, "Who delivers") + "</div>";
    // CSA
    var C = b.csa, CS = D.channels.csa;
    h += "<h3>CSA (weekly farm share)</h3><p class=\"muted\">Members pay up front in winter (" + money(B.csaShare()) + " each for " + CS.weeks + " weekly boxes from mid-May). Boxes get packed Thursdays from whatever you have; light boxes cost you reputation. Needs a business license.</p>";
    h += '<p>Members: <b>' + C.members + "</b>" + (C.target ? " · aiming for " + C.target : "") + (B.csaSignupOpen(s) ? " · sign-ups open now" : " · sign-ups January to April") + (C.lastFill != null ? " · last boxes " + Math.round(C.lastFill * 100) + "% full" : "") + "</p>";
    h += '<div class="row"><label>Members to aim for <select data-pick="bizCsa" aria-label="CSA members to aim for">' + [0, 5, 10, 15, 20, 30, 40].map(function (n) { return '<option value="' + n + '"' + (C.target === n ? " selected" : "") + ">" + (n || "No CSA") + "</option>"; }).join("") + "</select></label>" + whoSelect(s, "bizCsaWho", b.csaWho, "Who packs boxes") + "</div>";
    // licenses
    h += "<h3>Licenses and insurance</h3>" + Object.keys(D.licenses).map(function (k) { return lic(s, k); }).join("");
    h += '<div class="row"><button class="chip ' + (b.autoRenew ? "on" : "") + '" data-cmd="bizRenew" aria-pressed="' + !!b.autoRenew + '">Renew every January</button></div>';
    h += '<p class="muted">' + esc(D.note) + "</p>";
    return h;
  }
  P.extra.sell = { name: "Sell", render: render };
  Object.assign(Cmd, {
    sellToggle: function (n) { var b = B.ensure(st()); if (b.sell[n]) delete b.sell[n]; else b.sell[n] = true; toast(b.sell[n] ? n + ": selling the extras" : n + ": keeping it all", "info", "sellT"); changed(); },
    bizGift: function () { var r = B.gift(st()); toast(r.ok ? "You dropped off " + r.text + " at the neighbors'. They were thrilled." : r.reason, r.ok ? "good" : "info", "gift"); changed(); },
    bizLicense: function (k) { var r = B.buyLicense(st(), k); toast(r.ok ? r.name + ": done (" + money(r.cost) + ")" : r.reason, r.ok ? "good" : "warn", "lic"); changed(); },
    bizTruck: function () { var r = B.buyTruck(st()); toast(r.ok ? "You bought a used pickup (" + money(r.cost) + "). No more van rentals." : r.reason, r.ok ? "good" : "info", "truck"); changed(); },
    bizMarketGo: function () { var b = B.ensure(st()); b.market.going = !b.market.going; changed(); },
    bizSign: function (id) { var r = B.sign(st(), id); toast(r.ok ? (r.on ? r.name + " will take a weekly order. Deliveries go out Wednesday mornings." : "You stopped supplying " + r.name + ".") : r.reason, r.ok ? "good" : "warn", "acct"); changed(); },
    bizRenew: function () { var b = B.ensure(st()); b.autoRenew = !b.autoRenew; changed(); },
    bizPlaceStand: function () { App.closeSheet && App.closeSheet(); Cmd.placeStart("farmstand"); },
    sellTab: function () { P.tab = "sell"; App.openSheet("phone"); }
  });
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el.dataset || !el.dataset.pick) return; var s = st(); if (!s || !s.biz) return; var b = s.biz, k = el.dataset.pick;
    if (k === "bizReserve") { b.reserveDays = +el.value; changed(); }
    if (k === "bizMarketWho") b.market.who = el.value;
    if (k === "bizDeliverWho") b.deliverWho = el.value;
    if (k === "bizCsaWho") b.csaWho = el.value;
    if (k === "bizCsa") { var r = B.setCsaTarget(s, +el.value); if (!r.ok) { toast(r.reason, "warn", "csa"); el.value = "0"; } changed(); }
  });
})();
