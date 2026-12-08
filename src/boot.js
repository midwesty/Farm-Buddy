// ================= FARM BUDDY BOOT =================
// Loads the game data (data/*.json) and then the game code (src/*.js), in order.
// Every file is fetched with ?v=<build> so phones never mix an old file with a new one.
// To add a data file: put it in data/ and add its name to DATA. To add a code file: add it to CODE.
(function () {
  var DATA = ["game", "crops", "animals", "items", "kitchen", "people", "places", "text", "fun", "canning", "husbandry", "crew", "market", "outdoors", "town"];
  var CODE = ["sim", "house", "life", "animals", "threats", "farmwork", "paths", "crew", "business", "keeping", "outdoors", "pastimes", "weather", "town", "render", "services", "ui", "career", "kitchen", "phone", "sell", "extras", "locate", "dataedit", "handson", "handskitchen", "handsmore", "townui", "fpfeel", "carry", "phonehand", "gamepad"];
  var v = window.FB_BUILD || "dev";
  function fail(msg) {
    var el = document.getElementById("loading");
    if (el) { el.innerHTML = "Farm Buddy couldn't load: " + msg + '<br><button class="btn" onclick="location.reload()">Try again</button>'; el.style.display = "block"; }
    console.error("Farm Buddy boot:", msg);
  }
  function getJSON(name) {
    return fetch("data/" + name + ".json?v=" + v).then(function (r) {
      if (!r.ok) throw new Error("data/" + name + ".json (" + r.status + ")");
      return r.json().catch(function () { throw new Error("data/" + name + ".json has a typo (not valid JSON)"); });
    });
  }
  function loadScript(name) {
    return new Promise(function (ok, no) {
      var s = document.createElement("script"); s.src = "src/" + name + ".js?v=" + v; s.async = false;
      s.onload = ok; s.onerror = function () { no(new Error("src/" + name + ".js")); };
      document.body.appendChild(s);
    });
  }
  if (location.protocol === "file:") { fail("open it from a web address (GitHub Pages), not straight from a file."); return; }
  Promise.all(DATA.map(getJSON)).then(function (parts) {
    var D = {}, files = {}; parts.forEach(function (p, i) { Object.assign(D, p); files[DATA[i]] = Object.keys(p); });
    window.FB_FILES = files; // which tables came from which data file (for the data editor)
    D.build = v; window.FB_DATA = D;
    return CODE.reduce(function (p, n) { return p.then(function () { return loadScript(n); }); }, Promise.resolve());
  }).catch(function (e) { fail(e.message); });
  window.FB_BOOT = { DATA: DATA, CODE: CODE };
})();
