// ================= FARM BUDDY HOUSE (editable walls, doors, windows, rooms, collision) =================
// Walls are stored relative to the house's north-west corner on a 1 ft grid, so moving the house never touches them.
// Interior wall: { ax: "h"|"v", at, a, b, doors: [{c, w}] }  ("h" runs east-west at z = at; "v" runs north-south at x = at)
// Exterior openings: h.ext = { doors: [{edge, c, w}], windows: [{edge, c, w}] } with edge n|s|w|e and c measured along the edge.
(function () {
  var S = (typeof Sim !== "undefined") ? Sim : require("./sim.js");
  var D = (typeof FB_DATA !== "undefined") ? FB_DATA : require("./loaddata.js");
  var templateRects = S.makeRooms; // the original template (returns world rects)
  S.wallCostFt = 30; S.doorCost = 150; S.windowCost = 300;
  S.roomTypes = [["living", "Living room"], ["kitchen", "Kitchen"], ["dining", "Dining room"], ["bedroom", "Bedroom"], ["bath", "Bathroom"], ["pantry", "Pantry"], ["laundry", "Laundry"], ["mudroom", "Mudroom"], ["office", "Office"], ["room", "Room"]];

  function rel(st) { var h = S.house(st); if (!h) return null; var f = S.footprint(h); return { h: h, x0: f.x0, z0: f.z0, W: Math.round(f.x1 - f.x0), D: Math.round(f.z1 - f.z0) }; }
  S.houseRel = rel;
  function frontEdge(h) { return ({ 0: "s", 90: "w", 180: "n", 270: "e" })[(h.rot || 0) % 360] || "s"; }
  function backEdge(e) { return { s: "n", n: "s", w: "e", e: "w" }[e]; }
  function edgeLen(R, e) { return e === "n" || e === "s" ? R.W : R.D; }

  // ---------- template ----------
  S.makeRooms = function (st) {
    var rects = templateRects(st), R = rel(st); if (!R) return rects;
    var h = R.h, walls = [];
    rects.forEach(function (rm) {
      var x0 = Math.round(rm.x0 - R.x0), x1 = Math.round(rm.x1 - R.x0), z0 = Math.round(rm.z0 - R.z0), z1 = Math.round(rm.z1 - R.z0);
      [["h", z0, x0, x1], ["v", x1, z0, z1]].forEach(function (e) {
        var lim = e[0] === "h" ? R.D : R.W; if (e[1] <= 0 || e[1] >= lim) return;
        if (walls.some(function (w) { return w.ax === e[0] && w.at === e[1] && w.a === e[2] && w.b === e[3]; })) return;
        var len = e[3] - e[2]; walls.push({ ax: e[0], at: e[1], a: e[2], b: e[3], doors: len >= 5 ? [{ c: Math.round((e[2] + e[3]) / 2), w: 3 }] : [] });
      });
    });
    h.walls = walls;
    var fe = frontEdge(h), be = backEdge(fe);
    // inside walls that meet an outside edge split it into stretches; doors and windows go in the middle of stretches
    function stretches(e) {
      var L = edgeLen(R, e), cuts = [0, L];
      walls.forEach(function (w) { var meets = (e === "n" && w.ax === "v" && w.a === 0) || (e === "s" && w.ax === "v" && w.b === R.D) || (e === "w" && w.ax === "h" && w.a === 0) || (e === "e" && w.ax === "h" && w.b === R.W); if (meets) cuts.push(w.at); });
      cuts.sort(function (a, b) { return a - b; }); var out = []; for (var i = 0; i < cuts.length - 1; i++) if (cuts[i + 1] - cuts[i] >= 5) out.push([cuts[i], cuts[i + 1]]); return out.length ? out : [[0, L]];
    }
    var fs = stretches(fe).sort(function (a, b) { return (b[1] - b[0]) - (a[1] - a[0]); }), bs = stretches(be);
    var doorC = Math.round((fs[0][0] + fs[0][1]) / 2), wins = [];
    stretches(fe).forEach(function (sg) { var c = Math.round(sg === fs[0] ? (sg[0] + doorC) / 2 : (sg[0] + sg[1]) / 2); if (Math.abs(c - doorC) > 4 && c - sg[0] > 2) wins.push({ edge: fe, c: c, w: 3 }); });
    bs.forEach(function (sg) { wins.push({ edge: be, c: Math.round((sg[0] + sg[1]) / 2), w: 3 }); });
    h.ext = { doors: [{ edge: fe, c: doorC, w: 4 }], windows: wins };
    var named = rects.map(function (r) { return { type: r.type, name: r.name, cx: (r.x0 + r.x1) / 2, cz: (r.z0 + r.z1) / 2 }; });
    h.rooms = named; // detectRooms inherits these names
    S.detectRooms(st);
    return h.rooms;
  };
  S.ensureWalls = function (st) {
    var R = rel(st); if (!R) return;
    if (!R.h.walls) { var keepBeds = R.h.bedrooms; S.makeRooms(st); R.h.bedrooms = keepBeds || R.h.bedrooms; }
    if (!R.h.ext) R.h.ext = { doors: [{ edge: frontEdge(R.h), c: Math.round(edgeLen(R, frontEdge(R.h)) / 2), w: 4 }], windows: [] };
  };

  // ---------- room detection: flood fill 1 ft cells, walls (with or without doorways) separate rooms ----------
  S.detectRooms = function (st) {
    var R = rel(st); if (!R) return [];
    var h = R.h, W = R.W, Dd = R.D, id = new Int32Array(W * Dd).fill(-1);
    var blockV = {}, blockH = {}; // blockV["x,z"]: wall between cell (x-1,z) and (x,z); blockH: between (x,z-1) and (x,z)
    (h.walls || []).forEach(function (w) { for (var t = w.a; t < w.b; t++) { if (w.ax === "v") blockV[w.at + "," + t] = 1; else blockH[t + "," + w.at] = 1; } });
    var regions = [];
    for (var z = 0; z < Dd; z++) for (var x = 0; x < W; x++) {
      if (id[z * W + x] >= 0) continue;
      var r = { n: 0, sx: 0, sz: 0, x0: x, x1: x + 1, z0: z, z1: z + 1 }, stack = [[x, z]], k = regions.length; id[z * W + x] = k;
      while (stack.length) {
        var c = stack.pop(), cx = c[0], cz = c[1]; r.n++; r.sx += cx + 0.5; r.sz += cz + 0.5;
        r.x0 = Math.min(r.x0, cx); r.x1 = Math.max(r.x1, cx + 1); r.z0 = Math.min(r.z0, cz); r.z1 = Math.max(r.z1, cz + 1);
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dv) {
          var nx = cx + dv[0], nz = cz + dv[1]; if (nx < 0 || nz < 0 || nx >= W || nz >= Dd || id[nz * W + nx] >= 0) return;
          if (dv[0] === 1 && blockV[nx + "," + cz]) return; if (dv[0] === -1 && blockV[cx + "," + cz]) return;
          if (dv[1] === 1 && blockH[cx + "," + nz]) return; if (dv[1] === -1 && blockH[cx + "," + cz]) return;
          id[nz * W + nx] = k; stack.push([nx, nz]);
        });
      }
      regions.push(r);
    }
    var old = h.rooms || [], used = {};
    var rooms = regions.filter(function (r) { return r.n >= 4; }).sort(function (a, b) { return b.n - a.n; }).map(function (r, i) {
      var cx = R.x0 + r.sx / r.n, cz = R.z0 + r.sz / r.n, best = null, bd = 1e9;
      old.forEach(function (o, j) { if (used[j]) return; var ocx = o.cx != null ? o.cx : (o.x0 + o.x1) / 2, ocz = o.cz != null ? o.cz : (o.z0 + o.z1) / 2; var inside = ocx >= R.x0 + r.x0 && ocx <= R.x0 + r.x1 && ocz >= R.z0 + r.z0 && ocz <= R.z0 + r.z1; var d = Math.hypot(ocx - cx, ocz - cz) - (inside ? 1000 : 0); if (d < bd) { bd = d; best = j; } });
      var o = best != null && bd < 12 ? old[best] : null; if (best != null && o) used[best] = 1;
      return { type: o ? o.type : "room", name: o ? o.name : "Room " + (i + 1), area: r.n, x0: R.x0 + r.x0, x1: R.x0 + r.x1, z0: R.z0 + r.z0, z1: R.z0 + r.z1, cx: cx, cz: cz };
    });
    h.rooms = rooms; return rooms;
  };
  S.roomAt = function (st, x, z) { var h = S.house(st); if (!h || !h.rooms) return -1; var best = -1, bd = 1e9; h.rooms.forEach(function (r, i) { if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { var d = Math.hypot(r.cx - x, r.cz - z); if (d < bd) { bd = d; best = i; } } }); return best; };
  S.nameRoom = function (st, i, type, name) { var h = S.house(st); if (!h || !h.rooms[i]) return false; h.rooms[i].type = type; h.rooms[i].name = name || (S.roomTypes.find(function (t) { return t[0] === type; }) || [0, "Room"])[1]; return true; };

  // ---------- world wall lines (for snapping) ----------
  S.walls = function (st) {
    var R = rel(st); if (!R) return [];
    var out = [{ ax: "z", v: R.z0, a: R.x0, b: R.x0 + R.W }, { ax: "z", v: R.z0 + R.D, a: R.x0, b: R.x0 + R.W }, { ax: "x", v: R.x0, a: R.z0, b: R.z0 + R.D }, { ax: "x", v: R.x0 + R.W, a: R.z0, b: R.z0 + R.D }];
    (R.h.walls || []).forEach(function (w) { if (w.ax === "h") out.push({ ax: "z", v: R.z0 + w.at, a: R.x0 + w.a, b: R.x0 + w.b }); else out.push({ ax: "x", v: R.x0 + w.at, a: R.z0 + w.a, b: R.z0 + w.b }); });
    return out;
  };

  // ---------- editing ----------
  function segBox(R, w, a, b) { var t = 0.25; return w.ax === "h" ? { x0: R.x0 + a, x1: R.x0 + b, z0: R.z0 + w.at - t, z1: R.z0 + w.at + t } : { x0: R.x0 + w.at - t, x1: R.x0 + w.at + t, z0: R.z0 + a, z1: R.z0 + b }; }
  S.toRel = function (st, x, z) { var R = rel(st); return R ? { x: Math.round(x - R.x0), z: Math.round(z - R.z0) } : null; };
  // draw a wall between two points (snapped to the grid, locked to the longer direction)
  S.wallFromDrag = function (st, p0, p1) {
    var R = rel(st); if (!R) return null; var a = S.toRel(st, p0.x, p0.z), b = S.toRel(st, p1.x, p1.z);
    var horiz = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
    var w = horiz ? { ax: "h", at: a.z, a: Math.min(a.x, b.x), b: Math.max(a.x, b.x), doors: [] } : { ax: "v", at: a.x, a: Math.min(a.z, b.z), b: Math.max(a.z, b.z), doors: [] };
    var lim = w.ax === "h" ? R.W : R.D, cross = w.ax === "h" ? R.D : R.W;
    w.a = Math.max(0, w.a); w.b = Math.min(lim, w.b);
    // ends within 3 ft of a crossing wall (or the outside wall) snap to it, so a quick drag splits a room
    var stops = [0, lim]; (R.h.walls || []).forEach(function (o) { if (o.ax !== w.ax && o.a <= w.at && o.b >= w.at) stops.push(o.at); });
    function near(v) { var best = v, bd = 3.01; stops.forEach(function (sv) { var d = Math.abs(sv - v); if (d < bd) { bd = d; best = sv; } }); return best; }
    w.a = near(w.a); w.b = near(w.b);
    return { wall: w, ok: w.b - w.a >= 2 && w.at > 0 && w.at < cross };
  };
  S.addWall = function (st, w) {
    var R = rel(st); if (!R) return { ok: false, reason: "No house" };
    var lim = w.ax === "h" ? R.W : R.D, cross = w.ax === "h" ? R.D : R.W;
    if (w.b - w.a < 2) return { ok: false, reason: "Drag a little farther: walls are at least 2 ft" };
    if (w.at <= 0 || w.at >= cross || w.a < 0 || w.b > lim) return { ok: false, reason: "Walls go inside the house" };
    var dup = (R.h.walls || []).some(function (o) { return o.ax === w.ax && o.at === w.at && o.a < w.b && o.b > w.a; });
    if (dup) return { ok: false, reason: "There's already a wall there" };
    var box = segBox(R, w, w.a, w.b), hit = st.objects.find(function (o) { return o.in && !D.items[o.type].flat && S.boxesOverlap(box, S.footprint(o)); });
    if (hit) return { ok: false, reason: "A wall can't go through the " + D.items[hit.type].name.toLowerCase() };
    R.h.walls = R.h.walls || []; R.h.walls.push({ ax: w.ax, at: w.at, a: w.a, b: w.b, doors: [] });
    S.detectRooms(st);
    return { ok: true, cost: (w.b - w.a) * S.wallCostFt, len: w.b - w.a };
  };
  // the wall (or opening) nearest a point; exterior edges count for doors and windows
  S.wallNear = function (st, x, z, maxD) {
    var R = rel(st); if (!R) return null; var p = { x: x - R.x0, z: z - R.z0 }, best = null, bd = maxD || 1.5;
    (R.h.walls || []).forEach(function (w, i) { var along = w.ax === "h" ? p.x : p.z, off = Math.abs((w.ax === "h" ? p.z : p.x) - w.at); if (along >= w.a - 0.5 && along <= w.b + 0.5 && off < bd) { bd = off; best = { kind: "int", i: i, w: w, c: Math.round(along) }; } });
    [["n", p.z, p.x, R.W], ["s", R.D - p.z, p.x, R.W], ["w", p.x, p.z, R.D], ["e", R.W - p.x, p.z, R.D]].forEach(function (e) { var off = Math.abs(e[1]); if (e[2] >= 0 && e[2] <= e[3] && off < bd) { bd = off; best = { kind: "ext", edge: e[0], c: Math.round(e[2]), len: e[3] }; } });
    return best;
  };
  S.removeAt = function (st, x, z) {
    var R = rel(st), n = S.wallNear(st, x, z); if (!R || !n) return { ok: false, reason: "Tap right on a wall, door or window" };
    var ext = R.h.ext;
    if (n.kind === "ext") {
      var wi = ext.windows.findIndex(function (o) { return o.edge === n.edge && Math.abs(o.c - n.c) <= o.w / 2 + 0.5; });
      if (wi >= 0) { ext.windows.splice(wi, 1); return { ok: true, what: "window" }; }
      var di = ext.doors.findIndex(function (o) { return o.edge === n.edge && Math.abs(o.c - n.c) <= o.w / 2 + 0.5; });
      if (di >= 0) { if (ext.doors.length <= 1) return { ok: false, reason: "The house needs at least one outside door" }; ext.doors.splice(di, 1); return { ok: true, what: "door" }; }
      return { ok: false, reason: "Outside walls move with the wall handles; they can't be removed" };
    }
    var dd = n.w.doors.findIndex(function (o) { return Math.abs(o.c - n.c) <= o.w / 2 + 0.5; });
    if (dd >= 0) { n.w.doors.splice(dd, 1); S.detectRooms(st); return { ok: true, what: "doorway" }; }
    R.h.walls.splice(n.i, 1); S.detectRooms(st);
    return { ok: true, what: "wall" };
  };
  S.addOpening = function (st, kind, x, z) {
    var R = rel(st), n = S.wallNear(st, x, z); if (!R || !n) return { ok: false, reason: "Tap right on a wall" };
    var w = kind === "window" ? 3 : n.kind === "ext" ? 4 : 3;
    if (kind === "window" && n.kind !== "ext") return { ok: false, reason: "Windows go on outside walls" };
    var len = n.kind === "ext" ? n.len : n.w.b - n.w.a, start = n.kind === "ext" ? 0 : n.w.a;
    if (len < w + 1) return { ok: false, reason: "That wall is too short" };
    var c = Math.max(start + w / 2 + 0.5, Math.min(start + len - w / 2 - 0.5, n.c));
    var list = n.kind === "ext" ? R.h.ext.doors.concat(R.h.ext.windows).filter(function (o) { return o.edge === n.edge; }) : n.w.doors;
    if (list.some(function (o) { return Math.abs(o.c - c) < (o.w + w) / 2 + 0.3; })) return { ok: false, reason: "Too close to another door or window" };
    if (n.kind === "ext") (kind === "window" ? R.h.ext.windows : R.h.ext.doors).push({ edge: n.edge, c: c, w: w }); else { n.w.doors.push({ c: c, w: w }); S.detectRooms(st); }
    return { ok: true, cost: kind === "window" ? S.windowCost : S.doorCost };
  };

  // ---------- reshaping after the outside walls move ----------
  S.reshapeWalls = function (st, how) {
    var R = rel(st); if (!R || !R.h.walls) return; var h = R.h;
    if (how.scale) {
      var sx = how.scale[0], sz = how.scale[1];
      h.walls.forEach(function (w) { var sa = w.ax === "h" ? sx : sz, sat = w.ax === "h" ? sz : sx; w.at = Math.round(w.at * sat); w.a = Math.round(w.a * sa); w.b = Math.round(w.b * sa); w.doors.forEach(function (d) { d.c = Math.round(d.c * sa); }); });
      h.ext.doors.concat(h.ext.windows).forEach(function (o) { o.c = Math.round(o.c * (o.edge === "n" || o.edge === "s" ? sx : sz)); });
    } else if (how.edge) {
      var e = how.edge, dlt = Math.round(how.delta);
      if (e === "x0" || e === "z0") { // the origin moved: shift everything the other way
        var ax = e === "x0" ? "x" : "z";
        h.walls.forEach(function (w) { if ((w.ax === "v") === (ax === "x")) w.at -= dlt; else { w.a -= dlt; w.b -= dlt; w.doors.forEach(function (d) { d.c -= dlt; }); } });
        h.ext.doors.concat(h.ext.windows).forEach(function (o) { if ((ax === "x") === (o.edge === "n" || o.edge === "s")) o.c -= dlt; });
      }
    }
    // trim to the new size
    var f = S.footprint(h), W = Math.round(f.x1 - f.x0), Dd = Math.round(f.z1 - f.z0);
    h.walls = h.walls.filter(function (w) { var lim = w.ax === "h" ? W : Dd, cross = w.ax === "h" ? Dd : W; w.a = Math.max(0, w.a); w.b = Math.min(lim, w.b); w.doors = w.doors.filter(function (d) { return d.c > w.a + 1 && d.c < w.b - 1; }); return w.at > 0 && w.at < cross && w.b - w.a >= 2; });
    h.ext.doors.concat(h.ext.windows).forEach(function (o) { var L = o.edge === "n" || o.edge === "s" ? W : Dd; o.c = Math.max(o.w / 2 + 0.5, Math.min(L - o.w / 2 - 0.5, o.c)); });
  };

  // ---------- turning the house, contents and all ----------
  S.rotateHouse = function (st) {
    var h = S.house(st); if (!h) return { ok: false };
    var f0 = S.footprint(h), old = { rot: h.rot, items: st.objects.filter(function (o) { return o.in; }).map(function (o) { return { o: o, x: o.x, z: o.z, rot: o.rot }; }), walls: JSON.stringify(h.walls), ext: JSON.stringify(h.ext), rooms: JSON.stringify(h.rooms) };
    function rotPt(x, z) { var dx = x - h.x, dz = z - h.z; return { x: h.x - dz, z: h.z + dx }; } // quarter turn
    var wworld = (h.walls || []).map(function (w) { var a = w.ax === "h" ? [f0.x0 + w.a, f0.z0 + w.at] : [f0.x0 + w.at, f0.z0 + w.a], b = w.ax === "h" ? [f0.x0 + w.b, f0.z0 + w.at] : [f0.x0 + w.at, f0.z0 + w.b]; return { a: rotPt(a[0], a[1]), b: rotPt(b[0], b[1]), doors: w.doors.map(function (d) { var p = w.ax === "h" ? [f0.x0 + d.c, f0.z0 + w.at] : [f0.x0 + w.at, f0.z0 + d.c]; return { p: rotPt(p[0], p[1]), w: d.w }; }) }; });
    var eworld = h.ext.doors.map(function (o) { return { k: "doors", p: rotPt.apply(null, extPt(f0, o)), w: o.w }; }).concat(h.ext.windows.map(function (o) { return { k: "windows", p: rotPt.apply(null, extPt(f0, o)), w: o.w }; }));
    h.rot = ((h.rot || 0) + 90) % 360;
    var v = S.validatePlacement(st, h, h.id);
    if (!v.ok) { h.rot = old.rot; return { ok: false, reason: v.reason }; }
    st.objects.forEach(function (o) { if (!o.in) return; var p = rotPt(o.x, o.z); o.x = p.x; o.z = p.z; o.rot = ((o.rot || 0) + 90) % 360; });
    var f1 = S.footprint(h);
    h.walls = wworld.map(function (w) { var horiz = Math.abs(w.a.z - w.b.z) < 0.01; var at = Math.round(horiz ? w.a.z - f1.z0 : w.a.x - f1.x0), a = Math.round(horiz ? Math.min(w.a.x, w.b.x) - f1.x0 : Math.min(w.a.z, w.b.z) - f1.z0), b = Math.round(horiz ? Math.max(w.a.x, w.b.x) - f1.x0 : Math.max(w.a.z, w.b.z) - f1.z0); return { ax: horiz ? "h" : "v", at: at, a: a, b: b, doors: w.doors.map(function (d) { return { c: Math.round(horiz ? d.p.x - f1.x0 : d.p.z - f1.z0), w: d.w }; }) }; });
    h.ext = { doors: [], windows: [] };
    eworld.forEach(function (e) { var p = e.p, cand = [["n", Math.abs(p.z - f1.z0), p.x - f1.x0], ["s", Math.abs(p.z - f1.z1), p.x - f1.x0], ["w", Math.abs(p.x - f1.x0), p.z - f1.z0], ["e", Math.abs(p.x - f1.x1), p.z - f1.z0]].sort(function (a, b) { return a[1] - b[1]; })[0]; h.ext[e.k].push({ edge: cand[0], c: Math.round(cand[2]), w: e.w }); });
    (h.rooms || []).forEach(function (r) { var p = rotPt(r.cx, r.cz); r.cx = p.x; r.cz = p.z; });
    S.detectRooms(st);
    st.objects.forEach(function (o) { if (!o.in) return; if (!S.validatePlacement(st, o, o.id).ok) o.misplaced = true; else delete o.misplaced; });
    return { ok: true };
  };
  function extPt(f, o) { return o.edge === "n" ? [f.x0 + o.c, f.z0] : o.edge === "s" ? [f.x0 + o.c, f.z1] : o.edge === "w" ? [f.x0, f.z0 + o.c] : [f.x1, f.z0 + o.c]; }
  S.extPoint = extPt;

  // ---------- collision for walking in first person ----------
  var SOLID_CATS = { structure: 1, animal: 1, bed: 1, storage: 1, water: 1, power: 1, misc: 1, orchard: 0, kitchen: 1, furniture: 1 };
  // top height (ft) of things you can jump onto; anything not listed is too tall to get over
  S.topH = { bed48: 1.5, bed412: 1.5, row420: 1.5, pot: 1.5, rainbarrel: 3, compost: 3, compost3: 3, woodpile: 3, beehive: 2.5, hutch: 3, freezer7: 2.8, freezer15: 2.8, freezer20: 3, range: 3, sink2: 3, sink1: 3, utilsink: 3, counter: 3, island: 3, dishwasher: 3, dehydrator: 1, sealer: 1, bed2: 2, bed1: 2, sofa: 2.6, table: 2.5, plant: 2.5 };
  S.stepH = 0.6; S.tall = 99;
  S.colliders = function (st) {
    var boxes = [], R = rel(st), t = 0.3;
    st.objects.forEach(function (o) {
      var it = D.items[o.type]; if (it.flat || o.type === "house" || it.covers) return;
      if (o.type === "fruittree" || o.type === "tree_existing") { var r = o.type === "tree_existing" ? 1.2 : 0.5; boxes.push({ x0: o.x - r, x1: o.x + r, z0: o.z - r, z1: o.z + r, h: S.tall }); return; }
      if (!SOLID_CATS[it.cat]) return;
      if (it.cat === "animal" && (o.type === "pond")) return;
      var fb = S.footprint(o); boxes.push({ x0: fb.x0, x1: fb.x1, z0: fb.z0, z1: fb.z1, h: S.topH[o.type] || S.tall });
    });
    if (R) {
      var h = R.h, X0 = R.x0, Z0 = R.z0;
      // outside walls, split around outside doors
      [["n", 0], ["s", R.D], ["w", 0], ["e", R.W]].forEach(function (e) {
        var horiz = e[0] === "n" || e[0] === "s", L = horiz ? R.W : R.D, gaps = (h.ext ? h.ext.doors : []).filter(function (d) { return d.edge === e[0]; }).map(function (d) { return [d.c - d.w / 2, d.c + d.w / 2]; }).sort(function (a, b) { return a[0] - b[0]; });
        var cur = 0; gaps.concat([[L, L]]).forEach(function (g) { if (g[0] > cur) boxes.push(horiz ? { x0: X0 + cur, x1: X0 + g[0], z0: Z0 + e[1] - t, z1: Z0 + e[1] + t } : { x0: X0 + e[1] - t, x1: X0 + e[1] + t, z0: Z0 + cur, z1: Z0 + g[0] }); cur = Math.max(cur, g[1]); });
      });
      (h.walls || []).forEach(function (w) {
        var gaps = w.doors.map(function (d) { return [d.c - d.w / 2, d.c + d.w / 2]; }).sort(function (a, b) { return a[0] - b[0]; }), cur = w.a;
        gaps.concat([[w.b, w.b]]).forEach(function (g) { if (g[0] > cur) boxes.push(segBox(R, w, cur, g[0])); cur = Math.max(cur, g[1]); });
      });
    }
    // the lot fence, with a gate in the middle of the street side
    var pts = st.lot.pts, south = 0, best = -1e9;
    pts.forEach(function (p, i) { var q = pts[(i + 1) % pts.length]; if ((p[1] + q[1]) / 2 > best) { best = (p[1] + q[1]) / 2; south = i; } });
    st._fence = pts.map(function (p, i) { return { a: p, b: pts[(i + 1) % pts.length], gate: i === south }; });
    return boxes;
  };
  // move a circle of radius r by (dx, dz) in small steps so it can't pass through thin walls when sprinting
  // feet = how high your feet are; things lower than feet + a small step don't block you, and the highest one under you is your ground
  S.moveCircle = function (st, boxes, x, z, dx, dz, r, feet) {
    feet = feet || 0; var lim = feet + S.stepH;
    var dist = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(dist / 0.4)), sx = dx / n, sz = dz / n;
    for (var i = 0; i < n; i++) {
      x += sx; z += sz;
      for (var k = 0; k < boxes.length; k++) {
        var b = boxes[k]; if ((b.h || S.tall) <= lim) continue; var cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1)), ox = x - cx, oz = z - cz, d2 = ox * ox + oz * oz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) { var d = Math.sqrt(d2), push = r - d; x += ox / d * push; z += oz / d * push; }
        else { var l = x - b.x0, rr = b.x1 - x, u = z - b.z0, dn = b.z1 - z, m = Math.min(l, rr, u, dn); if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r; else if (m === u) z = b.z0 - r; else z = b.z1 + r; }
      }
      // fence: keep to your side of each fence line except at the gate
      (st._fence || []).forEach(function (f) {
        var ax = f.b[0] - f.a[0], az = f.b[1] - f.a[1], L2 = ax * ax + az * az; if (!L2) return;
        var tt = Math.max(0, Math.min(1, ((x - f.a[0]) * ax + (z - f.a[1]) * az) / L2)), px = f.a[0] + ax * tt, pz = f.a[1] + az * tt, ox2 = x - px, oz2 = z - pz, dd = Math.hypot(ox2, oz2);
        if (f.gate && Math.abs(tt - 0.5) * Math.sqrt(L2) < 2.2) return;
        if (dd < r && dd > 1e-6) { x = px + ox2 / dd * r; z = pz + oz2 / dd * r; }
      });
    }
    var ground = 0, m = r * 0.4;
    for (var j = 0; j < boxes.length; j++) { var bb = boxes[j], bh = bb.h || S.tall; if (bh <= lim && bh > ground && x > bb.x0 - m && x < bb.x1 + m && z > bb.z0 - m && z < bb.z1 + m) ground = bh; }
    return { x: x, z: z, ground: ground };
  };
  if (typeof module !== "undefined") module.exports = S;
})();
