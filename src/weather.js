// ================= FARM BUDDY WEATHER EVENTS =================
// Storms, hail, heat waves, dry spells, blizzards and cold snaps, with a warning a day or two
// ahead and prep jobs that matter: cover the beds, shade and water the animals, bed down for
// the cold. Unprepared beds lose part of their harvest; prepared ones come through fine.
var Weather = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var D = isNode ? global.FB_DATA : window.FB_DATA;
  var W = {}, E = D.wx.events, _ = L._;
  Object.assign(L.TASK_PRI, { cover: 2, shade: 2, batten: 3 });
  function month(st, day) { return L.date(st, day).getMonth() + 1; }
  function inMonths(m, r) { return r[0] <= r[1] ? m >= r[0] && m <= r[1] : m >= r[0] || m <= r[1]; }
  function rint(st, r) { return Array.isArray(r) ? r[0] + Math.floor(_.rng(st) * (r[1] - r[0] + 1)) : r; }
  W.ensure = function (st) { st.wx = st.wx || { list: [] }; return st.wx; };
  L.on("ensure", function (st) { W.ensure(st); });
  W.today = function (st, day) { var d = day == null ? st.time.day : day; return W.ensure(st).list.filter(function (e) { return d >= e.start && d < e.start + e.len; }); };
  W.active = function (st, type) { return W.today(st).some(function (e) { return e.type === type; }); };
  W.coming = function (st) { return W.ensure(st).list.filter(function (e) { return e.start > st.time.day; }); };
  W.settings = function (st) { return (st.settings && st.settings.wxEvents) || "normal"; };
  // roll new events a few days out so there's time to warn
  function plan(st, evs) {
    var w = W.ensure(st), mode = W.settings(st); if (mode === "off") return;
    var day = st.time.day + 2, mo = month(st, day), cold = L.normalLow(st, L.doy(st)) < 30, mult = mode === "wild" ? 2 : 1;
    if (w.list.some(function (e) { return e.start + e.len > day - 1; })) return; // one at a time
    Object.keys(E).forEach(function (k) {
      var e = E[k]; if (w.list.some(function (x) { return x.start >= day - 1; })) return;
      if (!inMonths(mo, e.months) || (e.coldOnly && !cold) || _.rng(st) > e.p * mult) return;
      var start = st.time.day + (e.warn || 1), ev = { type: k, start: start, len: rint(st, e.len), warned: false };
      if (e.high) ev.high = rint(st, e.high); if (e.low) ev.low = rint(st, e.low);
      w.list.push(ev);
    });
  }
  function prepTasks(st, ev) {
    var e = E[ev.type]; if (!e.prep) return;
    st.objects.forEach(function (o) {
      var it = D.items[o.type] || {};
      if (e.prep === "cover" && o.crop && o.g && (o.g.st === "growing" || o.g.st === "ready") && !it.protect) L.addTask(st, "cover", o, 8 + S.dims(o).w * S.dims(o).d / 16, { unique: true, wx: ev.start });
      if (e.prep === "shade" && o.animals && o.a && Object.keys(o.animals).some(function (k) { return o.animals[k]; }) && o.type !== "pond" && o.type !== "beehive") L.addTask(st, "shade", o, 15, { unique: true, wx: ev.start });
      if (e.prep === "bedding" && o.animals && o.a && Object.keys(o.animals).some(function (k) { return o.animals[k]; }) && o.type !== "pond" && o.type !== "beehive") L.addTask(st, "batten", o, 15, { unique: true, wx: ev.start });
    });
  }
  L.on("done", function (st, t, m, o, evs) {
    if (!o) return;
    if (t.type === "cover") o.wxCover = t.wx; if (t.type === "shade") o.wxShade = t.wx; if (t.type === "batten") { o.wxBatten = t.wx; if (o.a) o.a.beddingDay = st.time.day; }
  });
  function prepared(o, key, ev) { return o[key] != null && o[key] >= ev.start - 3; }
  L.on("daily", function (st, evs) {
    var w = W.ensure(st);
    plan(st, evs);
    // warnings
    w.list.forEach(function (ev) {
      var e = E[ev.type]; if (ev.warned || ev.start - st.time.day > (e.warn || 1)) return; ev.warned = true;
      var when = ev.start - st.time.day <= 1 ? "tomorrow" : "in " + (ev.start - st.time.day) + " days";
      _.ev(evs, { t: "toast", type: "warn", msg: "Forecast: " + e.name.toLowerCase() + " " + when + ". " + e.tip, key: "wx" + ev.type, action: "wxOpen" });
      _.ev(evs, { t: "log", type: "warn", msg: "Forecast: " + e.name + " " + when + "." });
      prepTasks(st, ev); st.household.members.forEach(function (m) { if (m.farms) _.mood(st, m, "stormWorry"); });
    });
    // today's weather and its effects
    W.today(st).forEach(function (ev) {
      var e = E[ev.type], wx = st.weather, first = ev.start === st.time.day;
      if (e.rain) { wx.rain = true; wx.label = e.name; }
      if (e.noRain) { wx.rain = false; wx.label = "Dry and hot"; wx.high = Math.max(wx.high, 88); }
      if (e.high) { wx.high = ev.high + Math.round((_.rng(st) - 0.5) * 4); wx.low = Math.max(wx.low, wx.high - 24); wx.rain = false; wx.label = e.name; }
      if (e.snow) { wx.snow = true; wx.rain = true; wx.high = Math.min(wx.high, 28); wx.low = Math.min(wx.low, 18); wx.label = e.name; }
      if (e.low) { wx.low = ev.low; wx.high = Math.min(wx.high, ev.low + 14); wx.frost = true; wx.label = e.name; }
      if (!first && !e.high && !e.noRain && !e.low && !e.snow) return;
      var lost = [], saved = 0;
      st.objects.forEach(function (o) {
        var c = o.crop && D.crops[o.crop], g = o.g, it = D.items[o.type] || {};
        if (first && c && g && (g.st === "growing" || g.st === "ready") && !it.protect) {
          var covered = prepared(o, "wxCover", ev), hit = ev.type === "hail" ? e.hit : ev.type === "storm" && /staked|stalk|trellis|bushTall|grain/.test(c.shape) ? e.tall : 0;
          if (hit) { if (covered) saved++; else { g.target = (g.target || 0) * (1 - hit); g.accum = (g.accum || 0) * (1 - hit); lost.push(c.name.toLowerCase()); } }
        }
        if (e.high && g && !o.drip && c && (g.st === "growing" || g.st === "ready")) g.dry = (g.dry || 0) + 0.5; // the heat dries beds fast
        if (e.high && o.a && o.animals && !prepared(o, "wxShade", ev) && !(o.gear && o.gear.waterer)) { Object.keys(o.a.eggs || {}).forEach(function (k) { o.a.eggs[k] *= 0.5; }); o.a.heatStress = st.time.day; }
        if ((e.low || e.snow) && o.a && o.animals && !prepared(o, "wxBatten", ev) && !(o.gear && o.gear.heatedwater)) o.a.coldStress = st.time.day;
      });
      if (first) {
        if (lost.length) _.ev(evs, { t: "toast", type: "bad", msg: e.name + " hit the " + lost.slice(0, 3).join(", ") + (lost.length > 3 ? " and more" : "") + ". Uncovered beds lost part of their harvest.", key: "wxhit" });
        else if (saved) { _.ev(evs, { t: "toast", type: "good", msg: e.name + " came through. Your covered beds made it fine.", key: "wxhit" }); st.household.members.forEach(function (m) { if (m.farms) _.mood(st, m, "rodeItOut"); }); }
        else _.ev(evs, { t: "toast", type: "info", msg: e.name + " today.", key: "wxhit" });
        if (e.outage && _.rng(st) < e.outage) { w.outage = st.time.day; _.ev(evs, { t: "log", type: "warn", msg: "The storm knocked the power out for a few hours. Keep the freezer shut and it'll hold." }); }
      }
    });
    w.list = w.list.filter(function (ev) { return ev.start + ev.len >= st.time.day - 1; });
    st.objects.forEach(function (o) { if (o.a && o.a.coldStress === st.time.day) Object.keys(o.a.eggs || {}).forEach(function (k) { o.a.eggs[k] *= 0.6; }); }); // cold birds lay less
  });
  // roads close in a blizzard: no commute, no market, no lake trip
  var origOff = L.offDay;
  L.offDay = function (st, m, kind) { if (kind === "job" && W.active(st, "blizzard")) return true; return origOff ? origOff(st, m, kind) : false; };
  if (typeof Business !== "undefined" || isNode) {
    var tryWrap = function () { var B = isNode ? global.Business : window.Business; if (!B || B._wxWrapped) return; var orig = B.marketReady; B.marketReady = function (st) { if (W.active(st, "blizzard") || W.active(st, "storm") || W.active(st, "hail")) return false; return orig(st); }; B._wxWrapped = true; };
    tryWrap(); W.tryWrap = tryWrap;
  }
  W.forecastText = function (st) {
    var c = W.coming(st).concat(W.today(st)); if (!c.length) return ""; var ev = c[0], e = E[ev.type], d = ev.start - st.time.day;
    return d <= 0 ? e.name + " today." : e.name + (d === 1 ? " tomorrow." : " in " + d + " days.") + " " + e.tip;
  };
  return W;
})();
if (typeof module !== "undefined") module.exports = Weather;
