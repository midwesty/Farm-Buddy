// ================= FARM BUDDY LOCATE =================
// Altitude from your ZIP code or your phone's location, and measuring your lot by walking its
// corners with GPS. Lookups only happen when you tap a button. The ZIP lookup uses
// zippopotam.us; elevation comes from Open-Meteo's free elevation service.
var Locate = (function () {
  var isWin = typeof window !== "undefined";
  var G = {}, FT_PER_M = 3.28084, R_EARTH_FT = 20902231;
  // ---------- math (also used by tests) ----------
  // latitude/longitude points to feet on a flat map: x east, z south (north is up on the blueprint)
  G.toFeet = function (pts) {
    if (!pts.length) return [];
    var lat0 = pts.reduce(function (a, p) { return a + p.lat; }, 0) / pts.length, lon0 = pts.reduce(function (a, p) { return a + p.lon; }, 0) / pts.length, k = Math.PI / 180;
    return pts.map(function (p) { return [Math.round((p.lon - lon0) * k * R_EARTH_FT * Math.cos(lat0 * k)), Math.round(-(p.lat - lat0) * k * R_EARTH_FT)]; });
  };
  // average several GPS readings for one corner, ignoring the worst ones
  G.average = function (reads) {
    if (!reads.length) return null; var r = reads.slice().sort(function (a, b) { return (a.acc || 99) - (b.acc || 99); }).slice(0, Math.max(1, Math.ceil(reads.length * 0.6)));
    return { lat: r.reduce(function (a, p) { return a + p.lat; }, 0) / r.length, lon: r.reduce(function (a, p) { return a + p.lon; }, 0) / r.length, acc: r.reduce(function (a, p) { return a + (p.acc || 0); }, 0) / r.length * FT_PER_M, n: reads.length };
  };
  G.area = function (ft) { var a = 0; for (var i = 0; i < ft.length; i++) { var p = ft[i], q = ft[(i + 1) % ft.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
  // corners walked clockwise or counterclockwise both work; the blueprint wants them in order around the edge
  G.order = function (ft) { var cx = ft.reduce(function (a, p) { return a + p[0]; }, 0) / ft.length, cz = ft.reduce(function (a, p) { return a + p[1]; }, 0) / ft.length; return ft.slice().sort(function (a, b) { return Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx); }); };
  G.metersToFeet = function (m) { return Math.round(m * FT_PER_M); };
  if (!isWin || !window.App) { if (typeof module !== "undefined") module.exports = G; return G; }

  // ---------- browser side ----------
  var App = window.App, Cmd = App.Cmd, D = window.FB_DATA;
  function esc(s) { return App.esc(s); }
  function toast(msg, type, key) { App.Toast.show(msg, { type: type || "info", key: key || "loc" }); }
  function setAlt(ft, how) { App.st.location.altitude = Math.max(0, Math.min(15000, ft)); App.st.location.altHow = how; App.changed({}); App.renderSheet && App.renderSheet(); toast("Altitude set to about " + ft.toLocaleString() + " ft (" + how + ").", "good", "alt"); }
  function elevation(lat, lon) {
    return fetch("https://api.open-meteo.com/v1/elevation?latitude=" + lat.toFixed(5) + "&longitude=" + lon.toFixed(5)).then(function (r) { if (!r.ok) throw new Error("lookup failed"); return r.json(); })
      .then(function (j) { var m = j && j.elevation && j.elevation[0]; if (m == null || isNaN(m)) throw new Error("no elevation"); return G.metersToFeet(m); });
  }
  var gps = { on: false, corners: [], reads: [], watch: null };
  var origLot = App.SHEETS.lot;
  App.SHEETS.lot = function () {
    var r = origLot(), h = typeof r === "string" ? r : r.html || r;
    var st = App.st, add = '<div class="row"><button class="btn sm" data-cmd="altFromZip"' + (st.location.zip ? "" : " disabled") + '>Look up from my ZIP</button><button class="btn sm" data-cmd="altFromGps">Use my location</button></div>' +
      '<p class="muted">These look up your elevation online (only when you tap). ' + (st.location.altHow ? "Last set " + esc(st.location.altHow) + "." : "") + "</p>";
    var g = "<h3>Measure the lot with GPS</h3>";
    if (!gps.on) g += '<p class="muted">Walk to each corner of your yard with your phone and tap "Mark this corner". GPS on a phone is usually good to 10–30 feet, so hold still a few seconds at each corner; you can fine-tune the shape by dragging corners afterward.</p><div class="row"><button class="btn sm pri" data-cmd="gpsStart">Start walking the corners</button></div>';
    else {
      var a = G.average(gps.reads);
      g += '<p class="note">' + gps.corners.length + " corner" + (gps.corners.length === 1 ? "" : "s") + " marked. " + (a ? "Signal: within about " + Math.round(a.acc) + " ft (" + gps.reads.length + " readings here)." : "Waiting for a GPS signal…") + "</p>" +
        '<div class="row"><button class="btn sm pri" data-cmd="gpsMark"' + (a ? "" : " disabled") + '>Mark this corner</button><button class="btn sm" data-cmd="gpsUndo"' + (gps.corners.length ? "" : " disabled") + '>Undo last</button><button class="btn sm" data-cmd="gpsDone"' + (gps.corners.length >= 3 ? "" : " disabled") + '>Use these corners</button><button class="btn sm" data-cmd="gpsCancel">Cancel</button></div>';
      if (gps.corners.length >= 3) { var ft = G.order(G.toFeet(gps.corners)); g += '<p class="muted">That shape is about ' + Math.round(G.area(ft)).toLocaleString() + " sq ft.</p>"; }
    }
    var out = h.replace("<h3>Fence</h3>", add + "<h3>Fence</h3>").replace("<h3>Lot shape</h3>", g + "<h3>Lot shape</h3>");
    if (out.indexOf("altFromZip") < 0) out = out.replace("<h3>Lot shape</h3>", add + "<h3>Lot shape</h3>");
    return typeof r === "string" ? out : Object.assign({}, r, { html: out });
  };
  Object.assign(Cmd, {
    altFromZip: function () {
      var z = String(App.st.location.zip || ""); if (!/^\d{5}$/.test(z)) { toast("Type your 5-digit ZIP code first.", "warn"); return; }
      toast("Looking up ZIP " + z + "…", "info", "alt");
      fetch("https://api.zippopotam.us/us/" + z).then(function (r) { if (!r.ok) throw new Error("zip"); return r.json(); }).then(function (j) { var p = j.places && j.places[0]; if (!p) throw new Error("zip"); return elevation(+p.latitude, +p.longitude).then(function (ft) { setAlt(ft, "from ZIP " + z + " (" + p["place name"] + ")"); }); })
        .catch(function () { toast("Couldn't look that up right now (no internet, or the service is down). You can type your altitude instead.", "warn", "alt"); });
    },
    altFromGps: function () {
      if (!navigator.geolocation) { toast("This browser can't share its location. Type your altitude instead.", "warn"); return; }
      toast("Finding your location…", "info", "alt");
      navigator.geolocation.getCurrentPosition(function (pos) {
        var c = pos.coords; if (c.altitude != null && c.altitudeAccuracy != null && c.altitudeAccuracy < 60) { setAlt(G.metersToFeet(c.altitude), "from your phone's GPS"); return; }
        elevation(c.latitude, c.longitude).then(function (ft) { setAlt(ft, "from your location"); }).catch(function () { toast("Found you, but couldn't look up the elevation right now. Type it instead.", "warn", "alt"); });
      }, function () { toast("Location wasn't shared. You can type your altitude instead.", "warn", "alt"); }, { enableHighAccuracy: true, timeout: 15000 });
    },
    gpsStart: function () {
      if (!navigator.geolocation) { toast("This browser can't use GPS.", "warn"); return; }
      gps = { on: true, corners: [], reads: [], watch: null };
      gps.watch = navigator.geolocation.watchPosition(function (pos) { gps.reads.push({ lat: pos.coords.latitude, lon: pos.coords.longitude, acc: pos.coords.accuracy }); if (gps.reads.length > 30) gps.reads.shift(); if (App.sheet === "lot") App.renderSheet(); }, function () { toast("Location wasn't shared, so GPS measuring can't run.", "warn", "gps"); Cmd.gpsCancel(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
      App.renderSheet();
    },
    gpsMark: function () { var a = G.average(gps.reads); if (!a) return; gps.corners.push(a); gps.reads = []; toast("Corner " + gps.corners.length + " marked. Walk to the next one.", "good", "gps"); App.renderSheet(); },
    gpsUndo: function () { gps.corners.pop(); App.renderSheet(); },
    gpsCancel: function () { if (gps.watch != null) navigator.geolocation.clearWatch(gps.watch); gps = { on: false, corners: [], reads: [], watch: null }; App.renderSheet(); },
    gpsDone: function () {
      var ft = G.order(G.toFeet(gps.corners)); if (ft.length < 3 || G.area(ft) < 100) { toast("Those corners are too close together. Try again, a little slower.", "warn", "gps"); return; }
      App.st.lot.pts = ft; Cmd.gpsCancel(); App.lotChanged(); if (window.R && R.fitView) R.fitView(App.st); toast("Your lot is now the shape you walked (" + Math.round(G.area(ft)).toLocaleString() + " sq ft). Drag corners to fine-tune.", "good", "gps");
    }
  });
  return G;
})();
