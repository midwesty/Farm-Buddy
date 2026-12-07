// ================= FARM BUDDY PATHS =================
// People walk around walls, fences, beds and buildings, through doorways and the gate.
// A 2 ft grid over the lot; A* finds the way; paths are cached per person until the target moves.
var Paths = (function () {
  var isNode = typeof module !== "undefined" && typeof window === "undefined";
  var L = isNode ? require("./life.js") : window.Life, S = isNode ? require("./sim.js") : window.Sim;
  var P = {}, CELL = 2, R = 0.9, MARGIN = 30;
  var cache = { key: null, grid: null };

  function layoutKey(st) { // changes whenever something is built, moved or removed
    var h = 0; st.objects.forEach(function (o) { h = (h * 31 + Math.round(o.x * 7) + Math.round(o.z * 13) + (o.rot || 0) + (o.w || 0) + (o.d || 0)) % 1e9; });
    var hs = S.house(st); return st.objects.length + ":" + h + ":" + (hs && hs.walls ? JSON.stringify(hs.walls).length + JSON.stringify(hs.ext || {}).length : 0) + ":" + JSON.stringify(st.lot.pts);
  }
  function grid(st) {
    var k = layoutKey(st); if (cache.key === k) return cache.grid;
    var xs = st.lot.pts.map(function (p) { return p[0]; }), zs = st.lot.pts.map(function (p) { return p[1]; });
    var x0 = Math.min.apply(null, xs) - MARGIN, z0 = Math.min.apply(null, zs) - MARGIN, x1 = Math.max.apply(null, xs) + MARGIN, z1 = Math.max.apply(null, zs) + MARGIN;
    var W = Math.ceil((x1 - x0) / CELL), H = Math.ceil((z1 - z0) / CELL), block = new Uint8Array(W * H);
    var boxes = S.colliders ? S.colliders(st) : [];
    boxes.forEach(function (b) {
      if ((b.h || 99) <= (S.stepH || 0.6)) return; // things you can step over
      var cx0 = Math.max(0, Math.floor((b.x0 - R - x0) / CELL)), cx1 = Math.min(W - 1, Math.floor((b.x1 + R - x0) / CELL));
      var cz0 = Math.max(0, Math.floor((b.z0 - R - z0) / CELL)), cz1 = Math.min(H - 1, Math.floor((b.z1 + R - z0) / CELL));
      for (var z = cz0; z <= cz1; z++) for (var x = cx0; x <= cx1; x++) {
        var px = x0 + (x + 0.5) * CELL, pz = z0 + (z + 0.5) * CELL; // cell center inside the padded box?
        if (px > b.x0 - R && px < b.x1 + R && pz > b.z0 - R && pz < b.z1 + R) block[z * W + x] = 1;
      }
    });
    // the lot fence (with its gate open)
    (st._fence || []).forEach(function (f) {
      var ax = f.b[0] - f.a[0], az = f.b[1] - f.a[1], Lf = Math.hypot(ax, az); if (!Lf) return;
      for (var t = 0; t <= Lf; t += 0.5) {
        if (f.gate && Math.abs(t - Lf / 2) < 2.5) continue;
        var c = cellOf({ x0: x0, z0: z0, W: W, H: H }, f.a[0] + ax * t / Lf, f.a[1] + az * t / Lf); block[c.z * W + c.x] = 1;
      }
    });
    cache = { key: k, grid: { x0: x0, z0: z0, W: W, H: H, block: block } };
    return cache.grid;
  }
  P.grid = grid;
  function cellOf(g, x, z) { return { x: Math.max(0, Math.min(g.W - 1, Math.floor((x - g.x0) / CELL))), z: Math.max(0, Math.min(g.H - 1, Math.floor((z - g.z0) / CELL))) }; }
  function free(g, c) { return !g.block[c.z * g.W + c.x]; }
  function nearestFree(g, c) {
    if (free(g, c)) return c;
    for (var r = 1; r < 12; r++) for (var dz = -r; dz <= r; dz++) for (var dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue; var n = { x: c.x + dx, z: c.z + dz };
      if (n.x >= 0 && n.z >= 0 && n.x < g.W && n.z < g.H && free(g, n)) return n;
    }
    return c;
  }
  // A* on the grid with 8 directions (no cutting corners past a blocked cell)
  P.find = function (st, from, to) {
    var g = grid(st), a = nearestFree(g, cellOf(g, from.x, from.z)), b = nearestFree(g, cellOf(g, to.x, to.z));
    var W = g.W, N = W * g.H, gs = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    var start = a.z * W + a.x, goal = b.z * W + b.x, open = [start]; gs[start] = 0;
    var h = function (i) { var x = i % W, z = (i / W) | 0, dx = Math.abs(x - b.x), dz = Math.abs(z - b.z); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    var fs = {}; fs[start] = h(start); var guard = 0;
    while (open.length && guard++ < 60000) {
      var bi = 0; for (var i = 1; i < open.length; i++) if (fs[open[i]] < fs[open[bi]]) bi = i;
      var cur = open[bi]; open.splice(bi, 1); if (cur === goal) break; if (closed[cur]) continue; closed[cur] = 1;
      var cx = cur % W, cz = (cur / W) | 0;
      for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; var nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= g.H) continue;
        var ni = nz * W + nx; if (g.block[ni] || closed[ni]) continue;
        if (dx && dz && (g.block[cz * W + nx] || g.block[nz * W + cx])) continue;
        var ng = gs[cur] + (dx && dz ? 1.414 : 1); if (ng < gs[ni]) { gs[ni] = ng; came[ni] = cur; fs[ni] = ng + h(ni); open.push(ni); }
      }
    }
    if (came[goal] < 0 && goal !== start) return null;
    var pts = [], c = goal; while (c !== start && c >= 0) { pts.push({ x: g.x0 + (c % W + 0.5) * CELL, z: g.z0 + (((c / W) | 0) + 0.5) * CELL }); c = came[c]; }
    pts.reverse();
    // drop points on straight runs so walking looks natural
    var out = []; pts.forEach(function (p, i) { if (i > 0 && i < pts.length - 1) { var a0 = pts[i - 1], b0 = pts[i + 1]; if (Math.abs((p.x - a0.x) * (b0.z - p.z) - (p.z - a0.z) * (b0.x - p.x)) < 0.01) return; } out.push(p); });
    out.push({ x: to.x, z: to.z });
    return out;
  };
  // move a person up to ft feet along their path toward p; true when they've arrived
  L.route = function (st, m, p, ft) {
    var key = Math.round(p.x) + "," + Math.round(p.z);
    if (!m.path || m.pathTo !== key || m.pathKey !== cache.key) {
      var dist = Math.hypot(p.x - m.pos.x, p.z - m.pos.z);
      m.path = dist < 3 ? [{ x: p.x, z: p.z }] : (P.find(st, m.pos, p) || [{ x: p.x, z: p.z }]); m.pathTo = key; m.pathKey = cache.key;
    }
    var left = ft;
    while (left > 0 && m.path.length) {
      var w = m.path[0], dx = w.x - m.pos.x, dz = w.z - m.pos.z, d = Math.hypot(dx, dz);
      if (d <= left) { m.pos.x = w.x; m.pos.z = w.z; left -= d; m.path.shift(); if (d > 0.01) m.facing = Math.atan2(dx, dz); }
      else { m.pos.x += dx / d * left; m.pos.z += dz / d * left; m.facing = Math.atan2(dx, dz); left = 0; }
    }
    if (!m.path.length) { m.path = null; return true; }
    return false;
  };
  return P;
})();
if (typeof module !== "undefined") module.exports = Paths;
