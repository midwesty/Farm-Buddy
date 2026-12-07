// ================= FARM BUDDY DATA EDITOR (Builder) =================
// Admin only. Browse every data file and table, edit an entry as JSON with checks, add or remove
// entries, and download the changed data/<file>.json to put in the repo. Edits are kept on this
// device (and re-applied when the game loads) until you reset them.
(function () {
  var App = window.App, D = window.FB_DATA, Cmd = App.Cmd, KEY = "fb_dataEdits";
  var E = { file: null, table: null, id: null, q: "", msg: "", text: "" };
  function esc(s) { return App.esc(s); }
  function files() { return window.FB_FILES || { all: Object.keys(D) }; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function save(x) { try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (e) { } }
  function isMap(v) { return v && typeof v === "object" && !Array.isArray(v); }
  function apply(edits) {
    Object.keys(edits).forEach(function (t) { var tb = edits[t]; if (!isMap(D[t])) return; Object.keys(tb).forEach(function (id) { if (tb[id] === null) delete D[t][id]; else D[t][id] = tb[id]; }); });
  }
  apply(load()); // edits made earlier on this device
  function count() { var e = load(), n = 0; Object.keys(e).forEach(function (t) { n += Object.keys(e[t]).length; }); return n; }
  // compare an entry with its siblings: unknown fields and wrong types are worth a warning
  function check(table, id, v) {
    var T = D[table], warn = [];
    if (!isMap(v)) return ["An entry should be an object in { curly braces }."];
    var sib = Object.keys(T).filter(function (k) { return k !== id && isMap(T[k]); }).slice(0, 30).map(function (k) { return T[k]; });
    if (!sib.length) return warn;
    var common = {}; sib.forEach(function (s) { Object.keys(s).forEach(function (k) { common[k] = (common[k] || 0) + 1; }); });
    Object.keys(common).forEach(function (k) { if (common[k] === sib.length && !(k in v)) warn.push("Every other entry has \"" + k + "\"; this one doesn't."); });
    Object.keys(v).forEach(function (k) { var ex = sib.find(function (s) { return k in s; }); if (ex && typeof ex[k] !== typeof v[k] && ex[k] != null && v[k] != null) warn.push("\"" + k + "\" is usually a " + (Array.isArray(ex[k]) ? "list" : typeof ex[k]) + ", here it's a " + (Array.isArray(v[k]) ? "list" : typeof v[k]) + "."); });
    return warn;
  }
  App.SHEETS.dataedit = function () {
    if (!App.adminOK) return { title: "Data editor", html: '<p class="muted">Open Admin first.</p>' };
    var F = files(), h = "", n = count();
    h += '<p class="muted">Changes apply right away and stay on this device. To make them permanent for everyone, download the file and put it in the repo\'s <code>data/</code> folder.' + (n ? " <b>" + n + " edited entr" + (n > 1 ? "ies" : "y") + " on this device.</b>" : "") + "</p>";
    h += '<div class="row"><label>Data file<select data-pick="deFile" aria-label="Data file"><option value="">Choose…</option>' + Object.keys(F).map(function (f) { return '<option value="' + f + '"' + (E.file === f ? " selected" : "") + ">" + f + ".json</option>"; }).join("") + "</select></label>";
    if (E.file) h += '<label>Table<select data-pick="deTable" aria-label="Table"><option value="">Choose…</option>' + F[E.file].map(function (t) { return '<option value="' + t + '"' + (E.table === t ? " selected" : "") + ">" + t + (isMap(D[t]) ? " (" + Object.keys(D[t]).length + ")" : "") + "</option>"; }).join("") + "</select></label>";
    h += "</div>";
    if (E.file) h += '<div class="row"><button class="btn sm" data-cmd="deDownload">Download ' + esc(E.file) + '.json</button><button class="btn sm" data-cmd="deCopy">Copy ' + esc(E.file) + ".json</button>" + (n ? '<button class="btn sm" data-cmd="deReset">Undo all edits on this device</button>' : "") + "</div>";
    if (E.table) {
      var T = D[E.table];
      if (isMap(T)) {
        var ids = Object.keys(T).filter(function (k) { return !E.q || k.toLowerCase().indexOf(E.q) >= 0 || String((T[k] && T[k].name) || "").toLowerCase().indexOf(E.q) >= 0; });
        h += '<div class="row"><label>Search<input type="search" id="deQ" value="' + esc(E.q) + '" aria-label="Search entries"></label><button class="btn sm" data-cmd="deSearch">Find</button></div>';
        h += '<div class="row" role="list" style="max-height:140px;overflow:auto">' + ids.slice(0, 120).map(function (k) { return '<button role="listitem" class="chip ' + (E.id === k ? "on" : "") + '" data-cmd="deEntry" data-arg="' + esc(k) + '">' + esc((T[k] && T[k].name) || k) + "</button>"; }).join("") + (ids.length > 120 ? '<span class="muted">…and ' + (ids.length - 120) + " more (search)</span>" : "") + "</div>";
      } else h += '<p class="muted">This table is a single value or list; edit it as a whole below.</p>';
      var showing = isMap(T) ? E.id : "(whole table)";
      if (showing) {
        h += "<h3>" + esc(E.table + (isMap(T) ? " › " + E.id : "")) + '</h3><textarea id="deJson" spellcheck="false" aria-label="Entry as JSON" style="width:100%;min-height:240px;font:12px/1.4 ui-monospace,monospace">' + esc(E.text) + "</textarea>";
        h += '<div class="row"><button class="btn sm pri" data-cmd="deApply">Apply</button>' + (isMap(T) ? '<button class="btn sm" data-cmd="deCopyAs">Copy as a new entry…</button><button class="btn sm" data-cmd="deDelete">Delete this entry</button>' : "") + "</div>";
      }
      if (E.msg) h += '<p class="note" role="status">' + E.msg + "</p>";
    }
    return { title: "Data editor", html: h };
  };
  function remember(table, id, v) { var e = load(); e[table] = e[table] || {}; e[table][id] = v; save(e); }
  function pickEntry(id) { var T = D[E.table]; E.id = id; E.text = JSON.stringify(isMap(T) ? T[id] : T, null, 2); E.msg = ""; }
  function fileJson(f) { var out = {}; files()[f].forEach(function (t) { out[t] = D[t]; }); return JSON.stringify(out, null, 1) + "\n"; }
  Object.assign(Cmd, {
    dataEdit: function () { App.openSheet("dataedit"); },
    deEntry: function (id) { pickEntry(id); App.renderSheet(); },
    deSearch: function () { var q = document.getElementById("deQ"); E.q = (q && q.value || "").toLowerCase().trim(); App.renderSheet(); },
    deApply: function () {
      var ta = document.getElementById("deJson"), T = D[E.table], v; E.text = ta.value;
      try { v = JSON.parse(ta.value); } catch (err) { E.msg = "⚠ That isn't valid JSON yet: " + esc(err.message); App.renderSheet(); return; }
      if (isMap(T)) { var w = check(E.table, E.id, v); D[E.table][E.id] = v; remember(E.table, E.id, v); E.msg = "✓ Applied " + esc(E.id) + "." + (w.length ? "<br>Heads up: " + w.map(esc).join(" ") : ""); }
      else { D[E.table] = v; remember("__whole", E.table, v); E.msg = "✓ Applied the whole table."; }
      if (App.st) { App.st.cheats = true; App.changed({ scene: true }); } App.renderSheet();
    },
    deCopyAs: function () {
      var id = (prompt("New id (letters and numbers, no spaces):", E.id + "2") || "").trim(); if (!id) return;
      if (!/^[A-Za-z0-9_]+$/.test(id)) { E.msg = "⚠ Use letters, numbers and underscores only."; App.renderSheet(); return; }
      if (D[E.table][id]) { E.msg = "⚠ " + esc(id) + " already exists."; App.renderSheet(); return; }
      var v = JSON.parse(JSON.stringify(D[E.table][E.id])); if (isMap(v) && "id" in v) v.id = id; if (isMap(v) && v.name) v.name += " (copy)";
      D[E.table][id] = v; remember(E.table, id, v); pickEntry(id); E.msg = "✓ Made " + esc(id) + ". Edit it and Apply."; App.renderSheet();
    },
    deDelete: function () { if (!confirm("Delete " + E.id + " from " + E.table + "? Saves that use it may break.")) return; delete D[E.table][E.id]; remember(E.table, E.id, null); E.msg = "Deleted " + esc(E.id) + "."; E.id = null; E.text = ""; App.renderSheet(); },
    deDownload: function () {
      var blob = new Blob([fileJson(E.file)], { type: "application/json" }), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = E.file + ".json"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      App.Toast.show("Downloaded " + E.file + ".json. If nothing saved (some previews block downloads), use Copy instead.", { type: "info", key: "de" });
    },
    deCopy: function () { var txt = fileJson(E.file); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { App.Toast.show(E.file + ".json copied. Paste it over the file in the repo.", { type: "good", key: "de" }); }, function () { E.text = txt; E.msg = "Couldn't reach the clipboard; the whole file is in the box above to select and copy."; App.renderSheet(); }); },
    deReset: function () { if (!confirm("Undo every data edit on this device? The page will reload.")) return; save({}); location.reload(); }
  });
  // whole-table edits are stored under "__whole"
  (function () { var w = load().__whole; if (w) Object.keys(w).forEach(function (t) { D[t] = w[t]; }); })();
  document.addEventListener("change", function (e) {
    var el = e.target; if (!el.dataset) return;
    if (el.dataset.pick === "deFile") { E.file = el.value || null; E.table = null; E.id = null; E.text = ""; E.msg = ""; App.renderSheet(); }
    if (el.dataset.pick === "deTable") { E.table = el.value || null; E.id = null; E.q = ""; E.msg = ""; E.text = ""; if (E.table && !isMap(D[E.table])) pickEntry(null); App.renderSheet(); }
  });
})();
