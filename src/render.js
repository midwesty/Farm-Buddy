// ================= FARM BUDDY RENDERER (storybook cel shading) =================
// One scene, three cameras. Every object is a RECIPE built from a small shape kit;
// each recipe carries at least one "tell" (handle, chimney, legs, lid) — no bare boxes.
var R = (function () {
  var D = FB_DATA, Rn = {};
  var renderer, scene, canvas, hemi, sun, groundMesh, hills = [], lotGroup, objGroup, peopleGroup, gridGroup, ghost, selFrame, handleGroup;
  var gradMap, ink, matCache = {}, geoCache = {};
  var objMap = {}; // objId -> group
  var anim = { birds: [], plants: [], quads: [], people: [] };
  Rn.view = "diorama";
  Rn.outlines = true; Rn.inkScale = 1; Rn.reduceMotion = false; Rn.fov = 64; Rn.jumpY = 0; Rn.groundH = 0;
  var cam = {
    ortho: null, persp: null, fp: null,
    orbit: { yaw: 0.6, pitch: 0.62, dist: 160, tx: 0, tz: 0 },
    plan: { zoom: 1, tx: 0, tz: 0 },
    walk: { x: 0, z: 0, yaw: Math.PI, pitch: -0.05 }
  };
  Rn.cam = cam;

  // ---------- kit ----------
  function T(c) {
    var k = "t" + c; if (matCache[k]) return matCache[k];
    return (matCache[k] = new THREE.MeshToonMaterial({ color: c, gradientMap: gradMap }));
  }
  function rboxGeo(w, h, d, r) {
    r = Math.min(r, w / 4, h / 4, d / 4);
    if (r <= 0.001) return new THREE.BoxGeometry(w, h, d);
    var A = w - 2 * r, B = h - 2 * r, c = Math.min(r, A / 2, B / 2), s = new THREE.Shape(), x = -A / 2, y = -B / 2;
    s.moveTo(x + c, y); s.lineTo(x + A - c, y); s.quadraticCurveTo(x + A, y, x + A, y + c); s.lineTo(x + A, y + B - c);
    s.quadraticCurveTo(x + A, y + B, x + A - c, y + B); s.lineTo(x + c, y + B); s.quadraticCurveTo(x, y + B, x, y + B - c);
    s.lineTo(x, y + c); s.quadraticCurveTo(x, y, x + c, y);
    var g = new THREE.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, 0.01), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 1, curveSegments: 2 });
    g.center(); return g;
  }
  function roofGeo(span, h, len) {
    var s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, h); s.lineTo(-span / 2, 0);
    var g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); return g;
  }
  var G = {
    box: function (w, h, d, r) { var k = "b" + [w, h, d, r || 0].map(function (v) { return v.toFixed(2); }).join(","); return geoCache[k] || (geoCache[k] = rboxGeo(w, h, d, r || 0)); },
    cyl: function (rt, rb, h, s) { var k = "c" + [rt, rb, h, s || 10].join(","); return geoCache[k] || (geoCache[k] = new THREE.CylinderGeometry(rt, rb, h, s || 10)); },
    cone: function (r, h, s) { var k = "n" + [r, h, s || 8].join(","); return geoCache[k] || (geoCache[k] = new THREE.ConeGeometry(r, h, s || 8)); },
    sph: function (r, s) { var k = "s" + [r, s || 10].join(","); return geoCache[k] || (geoCache[k] = new THREE.SphereGeometry(r, s || 10, Math.max(6, (s || 10) - 2))); },
    ico: function (r, det) { var k = "i" + [r, det || 0].join(","); return geoCache[k] || (geoCache[k] = new THREE.IcosahedronGeometry(r, det || 0)); },
    roof: function (span, h, len) { var k = "r" + [span, h, len].map(function (v) { return v.toFixed(2); }).join(","); return geoCache[k] || (geoCache[k] = roofGeo(span, h, len)); },
    tor: function (r, t) { var k = "t" + [r, t].join(","); return geoCache[k] || (geoCache[k] = new THREE.TorusGeometry(r, t, 6, 18)); }
  };
  Rn.G = G;
  // add a part (mesh + ink hull) to a group
  function P(grp, geo, color, x, y, z, o) {
    o = o || {};
    var mat = typeof color === "object" ? color : o.glow ? (matCache["g" + color] || (matCache["g" + color] = new THREE.MeshBasicMaterial({ color: color }))) : T(color); // glow: lit from inside (lamps, fire)
    var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
    if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
    if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
    m.castShadow = o.cast !== false; m.receiveShadow = true;
    grp.add(m);
    if (o.ol !== false) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      var b = geo.boundingBox, sz = new THREE.Vector3(), c = new THREE.Vector3(); b.getSize(sz); b.getCenter(c);
      var t = Math.min(0.12, Math.min(sz.x, sz.y, sz.z) * 0.18 + 0.02) * Rn.inkScale;
      var sc = new THREE.Vector3(1 + t / Math.max(sz.x, 0.01), 1 + t / Math.max(sz.y, 0.01), 1 + t / Math.max(sz.z, 0.01));
      var h = new THREE.Mesh(geo, ink); h.scale.copy(sc); h.position.set(c.x * (1 - sc.x), c.y * (1 - sc.y), c.z * (1 - sc.z));
      h.userData.hull = true; h.visible = Rn.outlines; m.add(h);
    }
    return m;
  }
  Rn.P = P;
  var seed = 1; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function hashSeed(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 2147483647; seed = h || 1; }

  // ---------- plants ----------
  function plant(shape, color, k, leafOverride) {
    var g = new THREE.Group(); k = k || 1;
    var leaf = leafOverride || 0x5d9a48;
    switch (shape) {
      case "staked":
        P(g, G.cyl(0.05, 0.05, 3 * k, 4), 0x9a7a50, 0, 1.5 * k, 0, { ol: false });
        P(g, G.ico(0.7 * k, 0), leaf, 0, 1.7 * k, 0);
        for (var i = 0; i < 3; i++) P(g, G.ico(0.2 * k, 0), color, (rnd() - .5) * k, (1.1 + rnd() * .9) * k, (rnd() - .5) * k, { ol: false });
        break;
      case "bush":
        P(g, G.ico(0.55 * k, 0), leaf, 0, 0.55 * k, 0);
        for (var j = 0; j < 2; j++) P(g, G.ico(0.15 * k, 0), color, (rnd() - .5) * .7 * k, (.4 + rnd() * .4) * k, (rnd() - .5) * .7 * k, { ol: false });
        break;
      case "bushTall":
        for (var t = 0; t < 3; t++) P(g, G.cone((0.8 - t * 0.22) * k, 1.4 * k, 7), t ? 0x4f8a3a : 0x3f7a32, 0, (0.8 + t * 0.9) * k, 0);
        break;
      case "spike":
        for (var a = 0; a < 3; a++) { var c = P(g, G.cone(0.08 * k, 1.2 * k, 4), 0x7cb85a, (rnd() - .5) * .2, .6 * k, (rnd() - .5) * .2, { ol: false }); c.rotation.z = (rnd() - .5) * .4; }
        P(g, G.sph(0.18 * k, 6), color, 0, 0.08, 0, { ol: false });
        break;
      case "fern":
        for (var f = 0; f < 4; f++) { var fc = P(g, G.cone(0.13 * k, 1.0 * k, 4), 0x6fb052, (rnd() - .5) * .3, .5 * k, (rnd() - .5) * .3, { ol: false }); fc.rotation.z = (rnd() - .5) * .7; fc.rotation.x = (rnd() - .5) * .5; }
        P(g, G.sph(0.12 * k, 6), color, 0, 0.03, 0, { ol: false });
        break;
      case "head":
        P(g, G.ico(0.65 * k, 1), color, 0, 0.45 * k, 0);
        P(g, G.ico(0.42 * k, 0), 0x6aa84f, 0, 0.3 * k, 0.3 * k, { ol: false });
        break;
      case "leafy":
        for (var l = 0; l < 4; l++) { var lf = P(g, G.box(0.35 * k, 0.06, 0.8 * k, 0), l % 2 ? color : leaf, 0, 0.35 * k, 0, { ol: false }); lf.rotation.y = l * 0.8; lf.rotation.x = -0.6; lf.position.x = Math.sin(l * 0.8) * 0.2; lf.position.z = Math.cos(l * 0.8) * 0.2; }
        break;
      case "vine":
        P(g, G.box(0.08, 3 * k, 0.08, 0), 0x9a7a50, -0.3, 1.5 * k, 0, { ol: false }); P(g, G.box(0.08, 3 * k, 0.08, 0), 0x9a7a50, 0.3, 1.5 * k, 0, { ol: false });
        for (var v = 0; v < 4; v++) P(g, G.ico(0.32 * k, 0), v % 3 ? leaf : color, (rnd() - .5) * .6, (0.5 + v * 0.6) * k, 0);
        break;
      case "sprawl":
        for (var s = 0; s < 4; s++) { var sl = P(g, G.cyl(0.5 * k, 0.5 * k, 0.08, 7), leaf, (rnd() - .5) * 1.4 * k, 0.35, (rnd() - .5) * 1.4 * k, { ol: false }); sl.rotation.z = (rnd() - .5) * .4; }
        P(g, G.sph(0.42 * k, 9), color, 0.2 * k, 0.35 * k, 0.1 * k, { s: [1.2, 0.85, 1] });
        break;
      case "stalk":
        P(g, G.cyl(0.07 * k, 0.09 * k, 4.5 * k, 5), 0x7cb85a, 0, 2.25 * k, 0, { ol: false });
        for (var sb = 0; sb < 3; sb++) { var sbl = P(g, G.box(0.12 * k, 0.04, 1.4 * k, 0), 0x6aa84a, 0, (1.2 + sb) * k, 0, { ol: false }); sbl.rotation.y = sb * 2.1; sbl.rotation.x = 0.6; }
        P(g, G.cyl(0.14 * k, 0.12 * k, 0.8 * k, 6), color, 0.18 * k, 2.6 * k, 0, { rz: 0.3 });
        break;
      case "grain":
        for (var gr = 0; gr < 5; gr++) { var gs = P(g, G.cyl(0.03, 0.03, 2.6 * k, 3), color, (rnd() - .5) * .5, 1.3 * k, (rnd() - .5) * .5, { ol: false }); gs.rotation.z = (rnd() - .5) * .2; }
        break;
      case "log":
        P(g, G.cyl(0.35 * k, 0.35 * k, 3 * k, 8), 0x7a5235, 0, 0.4 * k, 0, { rz: Math.PI / 2 });
        for (var mu = 0; mu < 3; mu++) P(g, G.sph(0.22 * k, 7), color, (mu - 1) * 0.8 * k, 0.8 * k, 0, { s: [1, 0.5, 1] });
        break;
      case "tree":
        P(g, G.cyl(0.3 * k, 0.45 * k, 4.2 * k, 6), 0x7a5235, 0, 2.1 * k, 0);
        for (var tc = 0; tc < 4; tc++) P(g, G.ico((1.7 + rnd() * .6) * k, 0), tc % 2 ? 0x5f9e4c : 0x72b25a, (rnd() - .5) * 2.2 * k, (4.9 + rnd() * 1.4) * k, (rnd() - .5) * 2.2 * k);
        for (var ap = 0; ap < 6; ap++) { var an = rnd() * 6.28; P(g, G.ico(0.24 * k, 0), color, Math.cos(an) * 2.2 * k, (4.6 + rnd() * 1.6) * k, Math.sin(an) * 2.2 * k, { ol: false }); }
        break;
      case "shrub":
        for (var sh = 0; sh < 3; sh++) P(g, G.ico((0.7 + rnd() * .3) * k, 0), sh % 2 ? 0x4f8a42 : 0x5f9e4c, (rnd() - .5) * .8 * k, (0.7 + rnd() * .4) * k, (rnd() - .5) * .8 * k);
        for (var b = 0; b < 6; b++) P(g, G.sph(0.11 * k, 5), color, (rnd() - .5) * 1.4 * k, (0.5 + rnd() * .8) * k, (rnd() - .5) * 1.4 * k, { ol: false });
        break;
      case "trellis":
        for (var tv = 0; tv < 5; tv++) P(g, G.ico(0.45 * k, 0), tv % 2 ? 0x5f9e4c : 0x72b25a, (rnd() - .5) * 1.2, (1 + rnd() * 3) * k, (rnd() - .5) * 0.4);
        for (var tb = 0; tb < 4; tb++) P(g, G.sph(0.14 * k, 5), color, (rnd() - .5) * 1.2, (1 + rnd() * 2.6) * k, (rnd() - .5) * 0.5, { ol: false });
        break;
      default: P(g, G.ico(0.5 * k, 0), leaf, 0, 0.5 * k, 0);
    }
    return g;
  }
  Rn.plant = plant;

  // ---------- animals ----------
  var AN = {
    layer: { kind: "bird", c: [0xfbf7ee, 0xa95b2a, 0x2e2620], comb: true, s: 1 }, broiler: { kind: "bird", c: [0xfbf7ee], comb: true, s: 1.1 },
    rooster: { kind: "bird", c: [0xb8452a], comb: true, s: 1.2, tail: 0x2a4a3a }, quail: { kind: "bird", c: [0x8a6a4a], s: 0.5 },
    duck: { kind: "bird", c: [0xfbf7ee], beak: 0xeba12e, s: 1.1, flat: true }, goose: { kind: "bird", c: [0xd8d2c4], beak: 0xeba12e, s: 1.5, neck: true },
    turkey: { kind: "bird", c: [0x4a3a32], s: 1.6, tail: 0x6a4a32 }, guinea: { kind: "bird", c: [0x5a5a6a], s: 0.9 }, emu: { kind: "bird", c: [0x5a4a3a], s: 3, neck: true, legs: true },
    rabbit: { kind: "rabbit", c: [0xe8e0d0, 0x8a6a4a, 0x3a3a3a] },
    goatdairy: { kind: "quad", c: [0xefe7d6, 0xa8743a], s: 1, horns: true }, goatmeat: { kind: "quad", c: [0x8a5a3a, 0xefe7d6], s: 1, horns: true },
    sheep: { kind: "quad", c: [0xf4efe2], s: 1.05, fluffy: true }, pig: { kind: "quad", c: [0xeeb0a6], s: 1.2, snout: true },
    beef: { kind: "quad", c: [0x5a3a2a, 0x2e2620], s: 2.2 }, dairycow: { kind: "quad", c: [0xf4efe2], s: 2.2, spots: 0x2e2620 },
    alpaca: { kind: "quad", c: [0xe8d6b6, 0xfbf7ee, 0x8a6a4a], s: 1.2, neck: true, fluffy: true }, llama: { kind: "quad", c: [0xd9c2a0], s: 1.5, neck: true },
    donkey: { kind: "quad", c: [0x8a8078], s: 1.6, ears: true }, lgd: { kind: "quad", c: [0xf4efe2], s: 0.9 }, barncat: { kind: "quad", c: [0xd98a3a, 0x3a3a3a], s: 0.45 },
    bee: null, catfish: null
  };
  function animal(id, i) {
    var a = AN[id]; if (!a) return null;
    var g = new THREE.Group(), col = a.c[i % a.c.length], s = a.s || 1;
    if (a.kind === "bird") {
      var b = P(g, G.sph(0.55, 9), col, 0, 0.6 * s * (a.legs ? 1.6 : 1), 0, { s: [0.8 * s, (a.flat ? 0.65 : 0.8) * s, 1.2 * s] });
      var hd = new THREE.Group(); hd.position.set(0, (a.neck ? 1.7 : 1.1) * s * (a.legs ? 1.4 : 1), 0.55 * s); g.add(hd); g.userData.head = hd; g.userData.headY = hd.position.y; g.userData.headZ = hd.position.z;
      if (a.neck) P(g, G.cyl(0.12 * s, 0.16 * s, 0.9 * s, 6), col, 0, (a.legs ? 1.9 : 1.2) * s, 0.45 * s, { rx: 0.3 });
      P(hd, G.sph(0.26 * s, 8), col, 0, 0, 0);
      if (a.comb) P(hd, G.sph(0.1 * s, 6), 0xd9332a, 0, 0.26 * s, 0, { ol: false });
      P(hd, G.cone(0.07 * s, 0.22 * s, 4), a.beak || 0xeba12e, 0, -0.04 * s, 0.28 * s, { rx: Math.PI / 2, ol: false });
      if (a.legs) { P(g, G.cyl(0.08, 0.08, 1.6 * s, 4), 0x6a5a4a, 0.25 * s, 0.6 * s, 0, { ol: false }); P(g, G.cyl(0.08, 0.08, 1.6 * s, 4), 0x6a5a4a, -0.25 * s, 0.6 * s, 0, { ol: false }); }
      P(g, G.cone(0.22 * s, 0.6 * s, 5), a.tail || col, 0, 0.95 * s * (a.legs ? 1.5 : 1), -0.65 * s, { rx: -0.6 });
      anim.birds.push(g);
    } else if (a.kind === "rabbit") {
      P(g, G.sph(0.45, 8), col, 0, 0.4, 0, { s: [0.85, 0.8, 1.1] });
      P(g, G.sph(0.28, 8), col, 0, 0.7, 0.4);
      P(g, G.box(0.1, 0.5, 0.06, 0), col, -0.1, 1.1, 0.35, { rz: 0.1 }); P(g, G.box(0.1, 0.5, 0.06, 0), col, 0.1, 1.1, 0.35, { rz: -0.1 });
      P(g, G.sph(0.12, 5), 0xfbf7ee, 0, 0.45, -0.45, { ol: false });
      anim.quads.push(g);
    } else {
      var bodyGeo = a.fluffy ? G.ico(0.65, 1) : G.box(1.0, 0.7, 1.6, 0.25);
      P(g, bodyGeo, col, 0, 1.0 * s, 0, { s: [s, s, a.fluffy ? 1.3 * s : s] });
      if (a.spots) P(g, G.sph(0.3, 6), a.spots, 0.38 * s, 1.15 * s, 0.1, { s: [0.4, 1, 1.2], ol: false });
      for (var lx = -1; lx <= 1; lx += 2) for (var lz = -1; lz <= 1; lz += 2) P(g, G.box(0.18, 0.75, 0.18, 0.05), a.kind === "quad" && !a.fluffy ? col : 0x4a3a32, lx * 0.32 * s, 0.38 * s, lz * 0.55 * s, { s: [s, s, s] });
      var neckY = a.neck ? 2.0 : 1.35, neckZ = a.neck ? 0.85 : 0.95;
      if (a.neck) P(g, G.cyl(0.18 * s, 0.24 * s, 1.1 * s, 7), col, 0, 1.55 * s, 0.75 * s);
      var head = P(g, G.box(0.5, 0.5, 0.65, 0.18), col, 0, neckY * s, neckZ * s, { s: [s, s, s] });
      if (a.snout) P(g, G.cyl(0.16 * s, 0.16 * s, 0.15 * s, 8), 0xe0948a, 0, neckY * s, (neckZ + 0.38) * s, { rx: Math.PI / 2 });
      if (a.horns) { P(g, G.cone(0.06 * s, 0.4 * s, 4), 0x8a7a6a, -0.15 * s, (neckY + 0.4) * s, neckZ * s, { rx: -0.4, ol: false }); P(g, G.cone(0.06 * s, 0.4 * s, 4), 0x8a7a6a, 0.15 * s, (neckY + 0.4) * s, neckZ * s, { rx: -0.4, ol: false }); }
      if (a.ears) { P(g, G.box(0.1, 0.55, 0.08, 0), col, -0.15 * s, (neckY + 0.45) * s, neckZ * s, { rz: 0.2, ol: false }); P(g, G.box(0.1, 0.55, 0.08, 0), col, 0.15 * s, (neckY + 0.45) * s, neckZ * s, { rz: -0.2, ol: false }); }
      g.userData.headMesh = head;
      anim.quads.push(g);
    }
    g.rotation.y = rnd() * 6.28;
    return g;
  }
  Rn.animal = animal;

  // ---------- people ----------
  function person(m) {
    var L = D.looks, lk = m.look || {}, g = new THREE.Group();
    var k = m.age === "child" ? 0.62 : m.age === "teen" ? 0.88 : 1;
    var skin = L.skin[lk.skin || 0], hair = L.hair[lk.hair || 0], shirt = L.shirt[lk.shirt || 0], pants = L.pants[lk.pants || 0];
    var legs = new THREE.Group(); g.add(legs);
    var l1 = P(legs, G.box(0.42, 2.4, 0.45, 0.12), pants, -0.27 * k, 1.2 * k, 0, { s: [k, k, k] });
    var l2 = P(legs, G.box(0.42, 2.4, 0.45, 0.12), pants, 0.27 * k, 1.2 * k, 0, { s: [k, k, k] });
    P(g, G.box(1.25, 1.9, 0.75, 0.3), shirt, 0, 3.25 * k, 0, { s: [k, k, k] });
    P(g, G.box(0.32, 1.6, 0.32, 0.12), shirt, -0.8 * k, 3.2 * k, 0, { s: [k, k, k], rz: 0.08 });
    P(g, G.box(0.32, 1.6, 0.32, 0.12), shirt, 0.8 * k, 3.2 * k, 0, { s: [k, k, k], rz: -0.08 });
    P(g, G.sph(0.17, 6), skin, -0.86 * k, 2.35 * k, 0, { s: [k, k, k], ol: false }); P(g, G.sph(0.17, 6), skin, 0.86 * k, 2.35 * k, 0, { s: [k, k, k], ol: false });
    P(g, G.sph(0.58, 12), skin, 0, 4.75 * k, 0, { s: [k, k, k] });
    P(g, G.sph(0.6, 10), hair, 0, 4.95 * k, -0.08 * k, { s: [k, 0.75 * k, k] });
    P(g, G.sph(0.07, 5), 0x2e2620, -0.2 * k, 4.82 * k, 0.53 * k, { ol: false }); P(g, G.sph(0.07, 5), 0x2e2620, 0.2 * k, 4.82 * k, 0.53 * k, { ol: false });
    if (lk.hat === "straw") { P(g, G.cyl(1.05, 1.05, 0.08, 14), 0xe2c779, 0, 5.2 * k, 0, { s: [k, 1, k] }); P(g, G.cyl(0.5, 0.58, 0.45, 12), 0xe2c779, 0, 5.42 * k, 0, { s: [k, k, k] }); P(g, G.cyl(0.59, 0.59, 0.1, 12), 0xb8453a, 0, 5.25 * k, 0, { s: [k, k, k], ol: false }); }
    else if (lk.hat === "cap") { P(g, G.sph(0.62, 10), shirt, 0, 5.05 * k, 0, { s: [k, 0.6 * k, k] }); P(g, G.box(0.9, 0.06, 0.6, 0.02), shirt, 0, 5.0 * k, 0.6 * k, { s: [k, 1, k] }); }
    else if (lk.hat === "beanie") { P(g, G.sph(0.62, 10), 0xb8453a, 0, 5.15 * k, 0, { s: [k, 0.75 * k, k] }); P(g, G.sph(0.15, 6), 0xefe2c8, 0, 5.65 * k, 0, { ol: false }); }
    g.userData.legs = [l1, l2]; g.userData.k = k;
    return g;
  }
  Rn.person = person;

  // ---------- item recipes ----------
  function frameRect(w, d, color, th, y) {
    var g = new THREE.Group(), k = "f" + color, m = matCache[k] || (matCache[k] = new THREE.MeshBasicMaterial({ color: color }));
    [[0, -d / 2, w, th], [0, d / 2, w, th], [-w / 2, 0, th, d], [w / 2, 0, th, d]].forEach(function (s) {
      var mesh = new THREE.Mesh(G.box(s[2], 0.06, s[3], 0), m); mesh.position.set(s[0], y || 0.2, s[1]); g.add(mesh);
    });
    return g;
  }
  Rn.frameRect = frameRect;
  function fencePosts(g, w, d, color, h) {
    var c = color || 0xf2ead8; h = h || 4;
    var nx = Math.max(1, Math.round(w / 4)), nz = Math.max(1, Math.round(d / 4));
    for (var i = 0; i <= nx; i++) { P(g, G.box(0.25, h, 0.25, 0), c, -w / 2 + i * w / nx, h / 2, -d / 2); P(g, G.box(0.25, h, 0.25, 0), c, -w / 2 + i * w / nx, h / 2, d / 2); }
    for (var j = 1; j < nz; j++) { P(g, G.box(0.25, h, 0.25, 0), c, -w / 2, h / 2, -d / 2 + j * d / nz); P(g, G.box(0.25, h, 0.25, 0), c, w / 2, h / 2, -d / 2 + j * d / nz); }
    [[0, -d / 2, w, 0.12], [0, d / 2, w, 0.12], [-w / 2, 0, 0.12, d], [w / 2, 0, 0.12, d]].forEach(function (s) { P(g, G.box(s[2], 0.14, s[3], 0), c, s[0], h * 0.85, s[1], { ol: false }); });
  }
  function soilBed(g, w, d, wood) {
    P(g, G.box(w, 1.3, d, 0.06), wood || 0xb08655, 0, 0.65, 0);
    P(g, G.box(w - 0.5, 0.2, d - 0.5, 0), 0x4e3526, 0, 1.25, 0, { ol: false });
    P(g, G.box(0.35, 0.35, 0.35, 0.04), 0x8a6a40, -w / 2, 1.4, -d / 2, { ol: false }); P(g, G.box(0.35, 0.35, 0.35, 0.04), 0x8a6a40, w / 2, 1.4, d / 2, { ol: false }); // corner post tells
  }
  // how a planting looks right now (Career mode): growth stage, ripe or not, dead or bare
  function cropLook(o) {
    var c = D.crops[o.crop], gs = o.g; if (!c) return null;
    if (!gs || !Rn._st || Rn._st.mode !== "career") return { show: true, k: 1, color: c.color, leaf: null };
    var unripe = 0x6aa84f;
    switch (gs.st) {
      case "planned": case "resting": return Life.isPerennial(c) ? { show: true, k: 1, color: unripe, leaf: null } : { show: false };
      case "growing": return { show: true, k: 0.35 + 0.65 * (gs.stage || 0), color: unripe, leaf: null };
      case "ready": return { show: true, k: 1, color: c.color, leaf: null };
      case "dead": return { show: true, k: 0.7, color: 0x8a6a40, leaf: 0x8a7048 };
      case "establishing": return { show: true, k: 0.6, color: unripe, leaf: null };
    }
    return { show: true, k: 1, color: c.color, leaf: null };
  }
  Rn.cropLook = cropLook;
  function fillCrop(g, crop, w, d, y, maxN, o) {
    var c = D.crops[crop]; if (!c) return;
    var look = o ? cropLook(o) : { show: true, k: 1, color: c.color, leaf: null }; if (!look || !look.show) return;
    var sp = Math.max(0.6, Math.min(4.5, Math.sqrt(c.sqftPerPlant)));
    var nx = Math.max(1, Math.floor(w / sp)), nz = Math.max(1, Math.floor(d / sp));
    maxN = maxN || 48;
    while (nx * nz > maxN) { if (nx > nz) nx--; else nz--; }
    var k = Math.min(1.4, Math.max(0.55, sp / 1.6));
    if (c.kind !== "bed" && c.kind !== "plant") k = 1;
    for (var i = 0; i < nx; i++) for (var j = 0; j < nz; j++) {
      var p = plant(c.shape, look.color, k * look.k, look.leaf); p.position.set(-w / 2 + (i + 0.5) * w / nx, y, -d / 2 + (j + 0.5) * d / nz);
      p.rotation.y = rnd() * 6.28; g.add(p); anim.plants.push(p);
    }
  }
  function addAnimals(g, o, area, maxShow) {
    var x0 = area[0], z0 = area[1], w = area[2], d = area[3], n = 0;
    // in Career the pen has named animals: babies are drawn small
    if (o.herd && o.herd.length && window.Herd && Rn.lastSt) {
      o.herd.slice(0, (maxShow || 8) + 4).forEach(function (h, i) {
        var a = animal(h.sp, i); if (!a) return; var yg = Herd.isYoung(Rn.lastSt, h); if (yg) a.scale.multiplyScalar(0.5);
        a.position.set(x0 + (rnd() - 0.5) * w * 0.8, 0, z0 + (rnd() - 0.5) * d * 0.8); a.userData.home = { x: a.position.x, z: a.position.z, r: Math.min(w, d) * 0.35 }; a.userData.animalId = h.id; g.add(a); n++;
      });
      return n;
    }
    Object.keys(o.animals || {}).forEach(function (k) {
      var cnt = Math.min(o.animals[k] || 0, maxShow || 8);
      for (var i = 0; i < cnt; i++) {
        var a = animal(k, i); if (!a) continue;
        a.position.set(x0 + (rnd() - 0.5) * w * 0.8, 0, z0 + (rnd() - 0.5) * d * 0.8); g.add(a); n++;
        a.userData.home = { x: a.position.x, z: a.position.z, r: Math.min(w, d) * 0.35 };
      }
    });
    return n;
  }
  function houseBody(g, w, d, h, wall, roofC, opts) {
    opts = opts || {};
    P(g, G.box(w, h, d, 0.12), wall, 0, h / 2, 0);
    var ridgeAlongX = w >= d, span = ridgeAlongX ? d : w, len = ridgeAlongX ? w : d;
    var rf = P(g, G.roof(span + 1.6, span * 0.38, len + 1.6), roofC, 0, h, 0);
    if (ridgeAlongX) rf.rotation.y = Math.PI / 2;
    return { ridgeAlongX: ridgeAlongX };
  }
  var REC = {
    house: function (g, o, w, d) {
      var h = 9, t = 0.5, wall = 0xefe2c8;
      function tag(m, k) { m.userData[k] = true; m.userData.baseY = m.position.y; return m; }
      P(g, G.box(w, 0.3, d, 0), 0xc9a876, 0, 0.15, 0, { ol: false, cast: false }); // wood floor
      var ridgeAlongX = w >= d, span = ridgeAlongX ? d : w, len = ridgeAlongX ? w : d;
      var rf = tag(P(g, G.roof(span + 1.6, span * 0.38, len + 1.6), 0x5f7a9a, 0, h, 0), "roof"); if (ridgeAlongX) rf.rotation.y = Math.PI / 2;
      tag(P(g, G.box(2, 5, 2, 0.1), 0xa6553e, w * 0.25, h + span * 0.3, -d * 0.1), "roof");
      if (o.id === "ghost" || !o.walls || !o.ext) { // simple shell for the placement ghost
        tag(P(g, G.box(w, h, t, 0), wall, 0, h / 2, -d / 2), "wall"); tag(P(g, G.box(w, h, t, 0), wall, 0, h / 2, d / 2), "wall");
        tag(P(g, G.box(t, h, d, 0), wall, -w / 2, h / 2, 0), "wall"); tag(P(g, G.box(t, h, d, 0), wall, w / 2, h / 2, 0), "wall");
        return;
      }
      // walls are stored world-aligned, so draw them in a group that undoes the house's turn
      var rg = new THREE.Group(); rg.rotation.y = (o.rot || 0) * Math.PI / 180; g.add(rg);
      var f = Sim.footprint(o), W = f.x1 - f.x0, Dd = f.z1 - f.z0;
      function L(x, z) { return { x: x - o.x, z: z - o.z }; }
      function seg(horiz, line, a, b, height, y0, col, thick) { var c = horiz ? L(f.x0 + (a + b) / 2, line) : L(line, f.z0 + (a + b) / 2); return tag(P(rg, G.box(horiz ? b - a : thick, height, horiz ? thick : b - a, 0.04), col, c.x, (y0 || 0) + height / 2, c.z), "wall"); }
      [["n", f.z0, true, W], ["s", f.z1, true, W], ["w", f.x0, false, Dd], ["e", f.x1, false, Dd]].forEach(function (E) {
        var doors = o.ext.doors.filter(function (q) { return q.edge === E[0]; }).sort(function (a, b) { return a.c - b.c; }), cur = 0;
        doors.concat([{ c: E[3] + 99, w: 0 }]).forEach(function (q) { var g0 = Math.min(E[3], q.c - q.w / 2); if (g0 > cur) seg(E[2], E[1], cur, g0, h, 0, wall, t); if (q.w) seg(E[2], E[1], q.c - q.w / 2, q.c + q.w / 2, h - 7.2, 7.2, wall, t); cur = Math.max(cur, q.c + q.w / 2); });
        var nrm = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[E[0]];
        o.ext.windows.filter(function (q) { return q.edge === E[0]; }).forEach(function (q) {
          var px = E[2] ? f.x0 + q.c : E[1], pz = E[2] ? E[1] : f.z0 + q.c;
          [1, -1].forEach(function (side) { var c = L(px + nrm[0] * 0.3 * side, pz + nrm[1] * 0.3 * side); tag(P(rg, G.box(E[2] ? q.w + 0.4 : 0.25, 3.4, E[2] ? 0.25 : q.w + 0.4, 0.06), 0xf7f1e4, c.x, 5.4, c.z), "onWall"); var c2 = L(px + nrm[0] * 0.42 * side, pz + nrm[1] * 0.42 * side); tag(P(rg, G.box(E[2] ? q.w - 0.3 : 0.2, 2.7, E[2] ? 0.2 : q.w - 0.3, 0.03), 0x9cc4d6, c2.x, 5.4, c2.z, { ol: false }), "onWall"); });
        });
        if (doors[0] && E[0] === o.ext.doors[0].edge) { // porch at the main door
          var q0 = doors[0], dx = E[2] ? f.x0 + q0.c : E[1], dz = E[2] ? E[1] : f.z0 + q0.c, pc = L(dx + nrm[0] * 2.2, dz + nrm[1] * 2.2), along = E[2];
          P(rg, G.box(along ? 8 : 4, 0.6, along ? 4 : 8, 0.1), 0xc9b48f, pc.x, 0.3, pc.z);
          [-3.6, 3.6].forEach(function (k) { var pp = L(dx + nrm[0] * 3.9 + (along ? k : 0), dz + nrm[1] * 3.9 + (along ? 0 : k)); P(rg, G.cyl(0.18, 0.18, 6, 6), 0xf7f1e4, pp.x, 3.3, pp.z); });
          tag(P(rg, G.box(along ? 8.8 : 4.6, 0.4, along ? 4.6 : 8.8, 0.1), 0x5f7a9a, pc.x, 6.4, pc.z), "roof");
          var dr = L(dx + nrm[0] * 0.4 + (along ? -q0.w / 2 + 0.2 : 0), dz + nrm[1] * 0.4 + (along ? 0 : -q0.w / 2 + 0.2)); tag(P(rg, G.box(along ? 0.3 : 0.3, 6.6, 0.3, 0.05), 0x6e8b5a, dr.x, 3.3, dr.z), "onWall");
        }
      });
      (o.walls || []).forEach(function (wl) {
        var horiz = wl.ax === "h", line = horiz ? f.z0 + wl.at : f.x0 + wl.at, doors = wl.doors.slice().sort(function (a, b) { return a.c - b.c; }), cur = wl.a;
        doors.concat([{ c: wl.b + 99, w: 0 }]).forEach(function (q) { var g0 = Math.min(wl.b, q.c - q.w / 2); if (g0 > cur) seg(horiz, line, cur - (horiz ? 0 : 0), g0, h - 0.5, 0, 0xf4ead6, 0.35); cur = Math.max(cur, q.c + q.w / 2); });
      });
      var lamp = new THREE.PointLight(0xffe0b0, 0.45, Math.max(w, d) * 0.6); lamp.position.set(0, h - 1.5, 0); lamp.userData.lamp = true; g.add(lamp);
    },
    garage: function (g, o, w, d) {
      houseBody(g, w, d, 9, 0xe6d6b6, 0x6e6a66);
      P(g, G.box(w * 0.7, 7, 0.3, 0.1), 0xf7f1e4, 0, 3.6, d / 2 + 0.05);
      for (var i = 0; i < 4; i++) P(g, G.box(w * 0.68, 0.08, 0.1, 0), 0xd8cdb6, 0, 1 + i * 1.6, d / 2 + 0.25, { ol: false });
    },
    shed: function (g, o, w, d) {
      houseBody(g, w, d, 7, 0xb8453a, 0xf2ead8);
      P(g, G.box(3, 5.6, 0.3, 0.08), 0xa23b31, 0, 2.8, d / 2 + 0.1);
      P(g, G.box(0.15, 5.6, 0.2, 0), 0xf2ead8, 0, 2.8, d / 2 + 0.3, { ol: false, rz: 0.48 });
    },
    driveway: function (g, o, w, d) { P(g, G.box(w, 0.12, d, 0), 0xcfc6b4, 0, 0.06, 0, { ol: false, cast: false }); },
    patio: function (g, o, w, d) { P(g, G.box(w, 0.2, d, 0.05), 0xd2bfa0, 0, 0.1, 0, { cast: false }); for (var i = 1; i < w / 2; i++) P(g, G.box(0.06, 0.05, d, 0), 0xb8a283, -w / 2 + i * 2, 0.22, 0, { ol: false, cast: false }); },
    path: function (g, o, w, d) { var n = Math.max(1, Math.round(d / 2)); for (var i = 0; i < n; i++) P(g, G.cyl(w * 0.38, w * 0.38, 0.18, 9), 0xc8bfae, (rnd() - .5) * 0.4, 0.09, -d / 2 + (i + 0.5) * d / n, { cast: false }); },
    tree_existing: function (g, o, w, d) {
      P(g, G.cyl(0.8, 1.2, 10, 7), 0x6e4a30, 0, 5, 0);
      for (var i = 0; i < 6; i++) P(g, G.ico(4 + rnd() * 1.5, 0), i % 2 ? 0x4f8a42 : 0x5f9e4c, (rnd() - .5) * 7, 13 + rnd() * 4, (rnd() - .5) * 7);
    },
    bed: function (g, o, w, d) { soilBed(g, w, d); if (o.crop) fillCrop(g, o.crop, w - 0.6, d - 0.6, 1.35, 48, o); if (o.drip) for (var i = -1; i <= 1; i += 2) P(g, G.box(0.08, 0.08, d - 0.6, 0), 0x2e2620, i * w * 0.2, 1.4, 0, { ol: false }); },
    pot: function (g, o, w, d) { P(g, G.cyl(w * 0.45, w * 0.35, 1.6, 10), 0xc86a40, 0, 0.8, 0); P(g, G.cyl(w * 0.47, w * 0.47, 0.25, 10), 0xd27a4a, 0, 1.55, 0); if (o.crop) fillCrop(g, o.crop, w * 0.5, d * 0.5, 1.6, 1, o); },
    greenhouse: function (g, o, w, d) {
      var glass = new THREE.MeshToonMaterial({ color: 0xdff0f0, gradientMap: gradMap, transparent: true, opacity: 0.35 });
      P(g, G.box(w, 6, d, 0), glass, 0, 3, 0, { ol: false });
      var rf = P(g, G.roof(w, 2.4, d), glass, 0, 6, 0, { ol: false });
      for (var i = 0; i <= 3; i++) { P(g, G.box(0.18, 6, 0.18, 0), 0xf7f1e4, -w / 2 + i * w / 3, 3, d / 2); P(g, G.box(0.18, 6, 0.18, 0), 0xf7f1e4, -w / 2 + i * w / 3, 3, -d / 2); }
      P(g, G.box(w, 0.18, 0.18, 0), 0xf7f1e4, 0, 8.4, 0, { rx: 0 }); P(g, G.box(0.18, 0.18, d, 0), 0xf7f1e4, 0, 8.4, 0);
      P(g, G.box(w * 0.3, 2, d - 2, 0.05), 0xb08655, -w * 0.28, 1, 0); P(g, G.box(w * 0.3, 2, d - 2, 0.05), 0xb08655, w * 0.28, 1, 0);
      if (o.crop) { var a = new THREE.Group(); a.position.x = -w * 0.28; g.add(a); fillCrop(a, o.crop, w * 0.3, d - 2.5, 2, 12, o); var b = new THREE.Group(); b.position.x = w * 0.28; g.add(b); fillCrop(b, o.crop, w * 0.3, d - 2.5, 2, 12, o); }
    },
    fieldplot: function (g, o, w, d) {
      P(g, G.box(w, 0.25, d, 0), 0x6e4a32, 0, 0.12, 0, { ol: false, cast: false });
      for (var i = 0; i < Math.floor(w / 2); i++) P(g, G.box(0.5, 0.15, d - 1, 0), 0x5a3a26, -w / 2 + 1 + i * 2, 0.3, 0, { ol: false, cast: false });
      if (o.crop) fillCrop(g, o.crop, w - 1, d - 1, 0.3, 70, o);
    },
    fruittree: function (g, o, w, d) {
      P(g, G.cyl(2.2, 2.6, 0.3, 12), 0x6e4a32, 0, 0.15, 0, { cast: false });
      if (o.crop) { var c = D.crops[o.crop], lk = cropLook(o), p = plant(c.shape, lk.color, lk.k, lk.leaf); g.add(p); anim.plants.push(p); }
      else { P(g, G.cyl(0.08, 0.08, 3, 5), 0xb08655, 0, 1.5, 0); P(g, G.ico(0.4, 0), 0x7cb85a, 0, 3, 0); }
    },
    berrybush: function (g, o, w, d) {
      P(g, G.cyl(1.6, 1.8, 0.2, 10), 0x6e4a32, 0, 0.1, 0, { cast: false });
      if (o.crop) { var c = D.crops[o.crop], lk = cropLook(o), p = plant(c.shape, lk.color, lk.k, lk.leaf); g.add(p); anim.plants.push(p); } else P(g, G.ico(0.4, 0), 0x7cb85a, 0, 0.5, 0);
    },
    trellis: function (g, o, w, d) {
      for (var i = 0; i <= 2; i++) P(g, G.box(0.3, 7, 0.3, 0.05), 0x8a6a40, 0, 3.5, -d / 2 + i * d / 2);
      for (var y = 0; y < 3; y++) P(g, G.box(0.05, 0.05, d, 0), 0x3a3a3a, 0, 2 + y * 2, 0, { ol: false });
      P(g, G.box(1.2, 0.2, d, 0), 0x6e4a32, 0, 0.1, 0, { ol: false, cast: false });
      if (o.crop) { var c = D.crops[o.crop], lk = cropLook(o), n = D.items.trellis.capPlants; for (var k = 0; k < n; k++) { var p = plant("trellis", lk.color, lk.k, lk.leaf); p.position.z = -d / 2 + (k + 0.5) * d / n; g.add(p); } }
    },
    coop: function (g, o, w, d) {
      var cg = new THREE.Group(); cg.position.z = -d / 2 + 2.6; g.add(cg);
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(cg, G.box(0.35, 2.4, 0.35, 0), 0x7a5638, x * 2.5, 1.2, z * 2);
      P(cg, G.box(6, 4, 4.8, 0.06), 0xb8453a, 0, 4.2, 0);
      for (var i = -2; i <= 2; i++) P(cg, G.box(0.15, 4, 0.1, 0), 0xa23b31, i * 1.2, 4.2, 2.45, { ol: false });
      P(cg, G.roof(6.8, 2.4, 6), 0xf2ead8, 0, 6.2, 0);
      P(cg, G.box(1.1, 1.3, 0.25, 0.05), 0x4a3326, 0, 3.8, 2.55);
      P(cg, G.box(1, 0.12, 3.4, 0), 0xa88554, 0, 1.3, 3.9, { rx: 0.55 });
      P(cg, G.box(1.6, 1.4, 2, 0.08), 0xb8453a, 3.6, 3.6, 0); // nest box tell
      var run = new THREE.Group(); run.position.z = 2.6; g.add(run);
      fencePosts(run, w, d - 5.2, 0xf2ead8, 4);
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 4, d - 5.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1 })); mesh.position.y = 2; run.add(mesh);
      addAnimals(g, o, [0, 2.6, w, d - 5.2]);
    },
    broilertractor: function (g, o, w, d) {
      var mat = new THREE.MeshToonMaterial({ color: 0xe8ecef, gradientMap: gradMap, transparent: true, opacity: 0.35 });
      P(g, G.roof(w, 3, d), mat, 0, 0, 0, { ol: false });
      P(g, G.box(w, 0.4, 0.4, 0), 0xa88554, 0, 0.2, -d / 2); P(g, G.box(w, 0.4, 0.4, 0), 0xa88554, 0, 0.2, d / 2);
      P(g, G.box(0.4, 0.4, d, 0), 0xa88554, -w / 2, 0.2, 0); P(g, G.box(0.4, 0.4, d, 0), 0xa88554, w / 2, 0.2, 0);
      P(g, G.box(w * 0.4, 0.1, d * 0.35, 0), 0x9a9a9a, 0, 2.2, -d * 0.2, { ol: false, rz: 0.4 }); // shade tarp tell
      P(g, G.tor(0.5, 0.08), 0x3a3a3a, w / 2 + 0.4, 0.5, 0, { ry: Math.PI / 2 }); // wheel tell
      addAnimals(g, o, [0, 0, w, d], 12);
    },
    hutch: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.3, 2.5, 0.3, 0), 0x7a5638, x * (w / 2 - 0.3), 1.25, z * (d / 2 - 0.3));
      P(g, G.box(w, 2.4, d, 0.08), 0xc9a36b, 0, 3.6, 0);
      var mesh = P(g, G.box(w * 0.6, 1.8, 0.1, 0), new THREE.MeshBasicMaterial({ color: 0x3a3a3a, wireframe: true }), -w * 0.15, 3.6, d / 2 + 0.05, { ol: false });
      P(g, G.box(w + 0.6, 0.3, d + 0.6, 0.05), 0x5f7a9a, 0, 4.95, 0, { rx: 0.08 });
      var inside = new THREE.Group(); inside.position.y = 2.45; g.add(inside); addAnimals(inside, o, [0, 0, w * 0.8, d * 0.6], 4);
    },
    duckhouse: function (g, o, w, d) {
      var hg = new THREE.Group(); hg.position.set(-w / 2 + 2, 0, -d / 2 + 2); g.add(hg);
      P(hg, G.box(4, 3, 4, 0.08), 0x6e8b5a, 0, 1.5, 0); P(hg, G.roof(4.6, 1.6, 4.6), 0xf2ead8, 0, 3, 0, { ry: Math.PI / 2 });
      P(hg, G.box(1.2, 1.4, 0.2, 0.05), 0x3a3326, 0, 0.8, 2.05);
      P(g, G.cyl(2.2, 2.2, 0.4, 16), 0x5f9fc8, w / 2 - 2.6, 0.2, d / 2 - 2.6); P(g, G.tor(2.2, 0.15), 0x3f6f9a, w / 2 - 2.6, 0.4, d / 2 - 2.6, { rx: Math.PI / 2 });
      addAnimals(g, o, [0, 1, w * 0.8, d * 0.5]);
    },
    beehive: function (g, o, w, d) {
      P(g, G.box(1.9, 0.6, 1.7, 0.05), 0x7a5638, 0, 0.3, 0);
      for (var i = 0; i < 3; i++) P(g, G.box(1.7, 0.85, 1.5, 0.05), i % 2 ? 0xf2d27a : 0xf7f1e4, 0, 1.05 + i * 0.88, 0);
      P(g, G.box(1.95, 0.25, 1.75, 0.04), 0xb8b0a0, 0, 3.4, 0);
      P(g, G.box(0.9, 0.12, 0.08, 0), 0x2e2620, 0, 0.75, 0.78, { ol: false }); // entrance slot tell
    },
    goatshed: function (g, o, w, d) {
      var sg = new THREE.Group(); sg.position.set(-w / 2 + 5, 0, -d / 2 + 4.5); g.add(sg);
      houseBody(sg, 9, 8, 7, 0xa86a40, 0x6e6a66); P(sg, G.box(3.5, 4.5, 0.3, 0.06), 0x4a3326, 0, 2.25, 4.1);
      fencePosts(g, w, d, 0x9a7a56, 4.5);
      addAnimals(g, o, [2, 4, w * 0.6, d * 0.5]);
    },
    pigpen: function (g, o, w, d) {
      fencePosts(g, w, d, 0x9a7a56, 3);
      P(g, G.cyl(w * 0.3, w * 0.32, 0.12, 12), 0x6e4a32, w * 0.15, 0.06, d * 0.15, { ol: false, cast: false });
      var hg = new THREE.Group(); hg.position.set(-w / 2 + 3, 0, -d / 2 + 3); g.add(hg);
      P(hg, G.box(5, 3.5, 4.5, 0.08), 0xb08655, 0, 1.75, 0); P(hg, G.box(5.6, 0.3, 5.2, 0.04), 0x6e6a66, 0, 3.7, 0, { rx: 0.15 });
      P(g, G.box(2.5, 0.6, 0.8, 0.1), 0x9a9a9a, w / 2 - 2.5, 0.3, -d / 2 + 1.5); // trough tell
      addAnimals(g, o, [1, 2, w * 0.6, d * 0.5]);
    },
    pond: function (g, o, w, d) {
      var p = P(g, G.cyl(1, 1, 0.3, 20), 0x5f9fc8, 0, 0.12, 0, { s: [w / 2, 1, d / 2], cast: false });
      P(g, G.cyl(1, 1, 0.2, 20), 0x8ab86a, 0, 0.05, 0, { s: [w / 2 + 1, 1, d / 2 + 1], ol: false, cast: false });
      for (var i = 0; i < 7; i++) { var an = rnd() * 6.28; P(g, G.cyl(0.06, 0.06, 3, 4), 0x6a8a3a, Math.cos(an) * w / 2, 1.4, Math.sin(an) * d / 2, { ol: false }); P(g, G.cyl(0.14, 0.14, 0.7, 5), 0x6a4a32, Math.cos(an) * w / 2, 2.8, Math.sin(an) * d / 2, { ol: false }); }
      P(g, G.box(3, 0.3, 8, 0.05), 0xa88554, w / 2 - 1, 0.6, 0, { ry: 0 }); // dock tell
    },
    barn: function (g, o, w, d) {
      var bg = new THREE.Group(); bg.position.set(0, 0, -d / 2 + 10); g.add(bg);
      houseBody(bg, 24, 18, 14, 0xb8453a, 0x5a5a5a);
      P(bg, G.box(8, 10, 0.4, 0.08), 0xa23b31, 0, 5, 9.1); P(bg, G.box(0.2, 10, 0.3, 0), 0xf2ead8, 0, 5, 9.35, { rz: 0.67, ol: false }); P(bg, G.box(0.2, 10, 0.3, 0), 0xf2ead8, 0, 5, 9.35, { rz: -0.67, ol: false });
      P(bg, G.box(4, 3, 0.4, 0.08), 0xf2ead8, 0, 16, 9.1);
      var pad = new THREE.Group(); pad.position.z = 10; g.add(pad); fencePosts(pad, w, d - 20, 0xf2ead8, 4.5);
      addAnimals(g, o, [0, 10, w * 0.8, (d - 20) * 0.8], 4);
    },
    rainbarrel: function (g) { P(g, G.cyl(0.95, 0.9, 3, 12), 0x4f7fa8, 0, 1.5, 0); P(g, G.tor(0.93, 0.08), 0x3a5f80, 0, 2.2, 0, { rx: Math.PI / 2 }); P(g, G.cyl(0.08, 0.08, 0.5, 5), 0xb8b0a0, 0.95, 0.5, 0, { rz: Math.PI / 2, ol: false }); P(g, G.cyl(0.1, 0.1, 4, 5), 0x9a9a9a, 0, 5, 0, { ol: false }); },
    ibc: function (g, o, w, d) { P(g, G.box(w - 0.2, 3.6, d - 0.2, 0.15), new THREE.MeshToonMaterial({ color: 0xf2f2ec, gradientMap: gradMap, transparent: true, opacity: 0.85 }), 0, 2.2, 0); for (var i = 0; i < 3; i++) P(g, G.box(w, 0.1, 0.1, 0), 0x8a8a8a, 0, 0.6 + i * 1.6, d / 2, { ol: false }); P(g, G.box(w, 0.5, d, 0), 0x6a6a6a, 0, 0.25, 0); },
    cistern: function (g, o, w, d) { P(g, G.cyl(w / 2, w / 2, 6, 16), 0x6a8aa8, 0, 3, 0); P(g, G.cyl(w / 2 + 0.1, w / 2 * 0.8, 0.8, 16), 0x5a7a98, 0, 6.4, 0); P(g, G.cyl(0.6, 0.6, 0.4, 10), 0x3a5a78, 0, 6.9, 0); },
    compost: function (g, o, w, d) { for (var i = 0; i < 5; i++) { P(g, G.box(w, 0.4, 0.2, 0), 0x8a6a40, 0, 0.4 + i * 0.6, -d / 2); P(g, G.box(0.2, 0.4, d, 0), 0x8a6a40, -w / 2, 0.4 + i * 0.6, 0); P(g, G.box(0.2, 0.4, d, 0), 0x8a6a40, w / 2, 0.4 + i * 0.6, 0); } P(g, G.box(w - 0.4, 2, d - 0.4, 0.3), 0x5a3a26, 0, 1, 0, { ol: false }); },
    compost3: function (g, o, w, d) { for (var b = 0; b < 3; b++) { var bg = new THREE.Group(); bg.position.x = -w / 3 + b * w / 3; g.add(bg); REC.compost(bg, o, w / 3 - 0.2, d); } },
    freezer: function (g, o, w, d, it) {
      var h = it.id === "freezer20" ? 6 : 3;
      if (o.broken) P(g, G.box(w * 0.6, 0.06, 0.06, 0), 0xd9332a, 0, h + 0.5, d / 2 + 0.2, { ol: false }); // red tag: broken
      P(g, G.box(w, h, d, 0.25), 0xf7f7f2, 0, h / 2 + 0.2, 0);
      P(g, G.box(w * 0.98, 0.08, d * 0.98, 0), 0xb8b8b0, 0, h - (it.id === "freezer20" ? 2.5 : 0.4), 0, { ol: false }); // lid seam
      P(g, G.box(w * 0.3, 0.2, 0.15, 0.05), 0x8a8a8a, 0, h - (it.id === "freezer20" ? 2.5 : 0.6), d / 2 + 0.1); // handle tell
      for (var x = -1; x <= 1; x += 2) P(g, G.cyl(0.12, 0.12, 0.2, 6), 0x3a3a3a, x * (w / 2 - 0.3), 0.1, 0, { ol: false });
    },
    rootcellar: function (g, o, w, d) { P(g, G.sph(1, 14), 0x8ab86a, 0, 0, 0, { s: [w / 2, 3, d / 2] }); P(g, G.box(3, 3.4, 0.4, 0.08), 0x7a5638, 0, 1.7, d / 2 - 0.5); P(g, G.box(3.8, 0.4, 1, 0.05), 0x9a9a9a, 0, 3.6, d / 2 - 0.4); },
    solar: function (g, o, w, d) { for (var r = 0; r < 2; r++) { P(g, G.box(w, 0.2, d / 2 - 0.8, 0.05), 0x2a3a5a, 0, 3 + r * 0.2, -d / 4 + r * d / 2, { rx: -0.45 }); P(g, G.box(0.25, 3, 0.25, 0), 0x8a8a8a, -w / 2 + 1, 1.5, -d / 4 + r * d / 2); P(g, G.box(0.25, 3, 0.25, 0), 0x8a8a8a, w / 2 - 1, 1.5, -d / 4 + r * d / 2); for (var i = 1; i < 6; i++) P(g, G.box(0.05, 0.25, d / 2 - 0.8, 0), 0xb8c8d8, -w / 2 + i * w / 6, 3.12 + r * 0.2, -d / 4 + r * d / 2, { rx: -0.45, ol: false }); } },
    // the stack grows and shrinks with the split wood; unsplit rounds sit beside it with the chopping block and axe
    woodpile: function (g, o, w, d) {
      var full = o.split == null ? 0.5 : Math.max(0, Math.min(1, (o.split || 0) / 2)), rows = Math.max(1, Math.round(1 + full * 4));
      P(g, G.box(w * 0.75, 0.25, d - 0.2, 0.03), 0x6e5a44, -w * 0.12, 0.12, 0);
      for (var y = 0; y < rows; y++) for (var i = 0; i < 7 - (y % 2); i++) P(g, G.cyl(0.36, 0.36, d - 0.5, 6), (i + y) % 3 ? 0x8a5a3a : 0x9c6c44, -w / 2 + 0.65 + i * 0.78 + (y % 2) * 0.39, 0.6 + y * 0.62, 0, { rx: Math.PI / 2 });
      if (o.unsplit) for (var k = 0; k < Math.min(4, Math.ceil(o.unsplit * 6)); k++) P(g, G.cyl(0.55, 0.55, 1.4, 8), 0x7a5232, w / 2 - 0.7 - (k % 2) * 1.2, 0.7, (k < 2 ? -0.5 : 0.7));
      P(g, G.cyl(0.7, 0.75, 1.2, 9), 0x8a6a48, w / 2 + 0.5, 0.6, -d * 0.1); P(g, G.box(0.08, 1.6, 0.1, 0), 0x6b4a2a, w / 2 + 0.5, 1.6, -d * 0.1, { rz: 0.5 }); P(g, G.box(0.5, 0.35, 0.06, 0.02), 0x8d9096, w / 2 + 0.85, 2.15, -d * 0.1, { rz: 0.5 });
    },
    // the processing shed: everything happens inside; a vent stack puffs steam when it's working
    procshed: function (g, o, w, d) {
      houseBody(g, w, d, 7, 0xd9cdb4, 0x7a5a44);
      P(g, G.box(2.6, 5.4, 0.15, 0.04), 0x8a6a48, -w * 0.2, 2.7, d / 2 + 0.05); P(g, G.sph(0.1, 6), 0xd4b25a, -w * 0.2 + 1, 2.7, d / 2 + 0.15);
      P(g, G.box(1.6, 1.2, 0.08, 0.04), 0xbfe3ee, w * 0.22, 4.2, d / 2 + 0.05, { ol: false });
      var stack = P(g, G.cyl(0.25, 0.25, 2.2, 8), 0x9a9a9a, w * 0.3, 9, -d * 0.2); stack.userData.vent = true;
      P(g, G.cyl(0.9, 0.9, 1.4, 10), 0x6a7a8a, -w / 2 - 1.1, 0.7, d * 0.25); P(g, G.box(1.2, 0.1, 0.1, 0), 0x3a3a3a, -w / 2 - 1.1, 1.45, d * 0.25); // hose bib and water barrel
    },
    plucker: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.18, 6, 0.18, 0), 0x8a6a48, x * (w / 2 - 0.2), 3, z * (d / 2 - 0.2));
      var rf = P(g, G.box(w + 0.8, 0.2, d + 0.8, 0.03), 0x7a8a9a, 0, 6.1, 0); rf.rotation.x = 0.12;
      for (var k = -1; k <= 1; k += 2) P(g, G.box(0.12, 2.2, 0.12, 0), 0x666a70, k * 0.8, 1.1, 0);
      var drum = new THREE.Group(); drum.position.set(0, 2.8, 0); g.add(drum); drum.userData.spin = true;
      P(drum, G.cyl(1.05, 1.0, 1.5, 14), 0xd6dadf, 0, 0, 0); for (var f = 0; f < 10; f++) P(drum, G.cyl(0.06, 0.06, 0.4, 4), 0xc0392b, Math.cos(f) * 0.6, 0.6, Math.sin(f) * 0.6, { ol: false });
      P(g, G.box(0.5, 0.4, 0.4, 0.05), 0x2b2b2b, 0, 1.5, 0.95);
    },
    paddock: function (g, o, w, d) {
      var fill = o.pasture == null ? 0.6 : Math.max(0, Math.min(1, o.pasture / (w * d * D.feed.pastureCapPerSqft)));
      var col = new THREE.Color(0xb8a86a).lerp(new THREE.Color(0x6fa84a), fill);
      P(g, G.box(w, 0.06, d, 0), col.getHex(), 0, 0.05, 0, { ol: false, cast: false });
      for (var i = 0; i < Math.round(12 * fill * w * d / 1200); i++) P(g, G.cone(0.25, 0.7, 4), 0x5f9a3e, (rnd() - 0.5) * w * 0.9, 0.35, (rnd() - 0.5) * d * 0.9, { ol: false });
      var posts = function (x0, z0, x1, z1) { var L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 8)); for (var k = 0; k <= n; k++) P(g, G.box(0.25, 3.2, 0.25, 0), 0x8a6a48, x0 + (x1 - x0) * k / n, 1.6, z0 + (z1 - z0) * k / n); var ang = Math.atan2(z1 - z0, x1 - x0); [1.2, 2.6].forEach(function (y) { P(g, G.box(L, 0.08, 0.08, 0), 0xb5b9bf, (x0 + x1) / 2, y, (z0 + z1) / 2, { ry: -ang, ol: false }); }); };
      posts(-w / 2, -d / 2, w / 2, -d / 2); posts(w / 2, -d / 2, w / 2, d / 2); posts(w / 2, d / 2, -w / 2, d / 2); posts(-w / 2, d / 2, -w / 2, -d / 2);
      P(g, G.box(4, 2.6, 0.12, 0.02), 0xa07c52, 0, 1.4, d / 2 + 0.1);
    },
    hayshed: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.35, 9, 0.35, 0), 0x8a6a48, x * (w / 2 - 0.3), 4.5, z * (d / 2 - 0.3));
      var rf = P(g, G.roof(d + 1.2, 2.4, w + 1.2), 0x9a4a3a, 0, 9, 0); rf.rotation.y = Math.PI / 2;
      var bales = Math.min(60, Math.round(((Rn.lastSt && Rn.lastSt.hay) || 0) / 5));
      for (var b = 0; b < bales; b++) { var lay = Math.floor(b / 12), r = b % 12; P(g, G.box(3, 1.3, 1.5, 0.08), 0xe2c76a, -w / 2 + 2.2 + (r % 3) * 3.3, 0.65 + lay * 1.35, -d / 2 + 1.6 + Math.floor(r / 3) * 1.7); }
    },
    cabin: function (g, o, w, d) {
      houseBody(g, w, d, 8, 0x9c6b45, 0x5a4a3a);
      for (var y = 1; y < 8; y += 1.1) P(g, G.box(w + 0.2, 0.12, 0.08, 0), 0x7a5232, 0, y, d / 2 + 0.06, { ol: false }); // log lines
      P(g, G.box(2.4, 5, 0.15, 0.04), 0x6b4a2a, 0, 2.5, d / 2 + 0.08); P(g, G.box(1.8, 1.4, 0.1, 0.03), 0xbfe3ee, w * 0.3, 4, d / 2 + 0.08, { ol: false });
      P(g, G.box(w * 0.9, 0.3, 2.4, 0.04), 0x8a6a48, 0, 0.15, d / 2 + 1.3); P(g, G.box(0.6, 3, 0.6, 0.04), 0x8a8a8a, -w * 0.3, 10.5, -d * 0.2); // porch and chimney
    },
    electricnet: function (g, o, w, d) {
      for (var i = 0; i <= 6; i++) P(g, G.cyl(0.04, 0.04, 4, 4), 0xf0c040, -w / 2 + i * w / 6, 2, 0, { ol: false });
      var nm = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradMap, transparent: true, opacity: 0.45 }); P(g, G.box(w, 3.6, 0.03, 0), nm, 0, 1.9, 0, { ol: false });
      P(g, G.box(0.7, 0.5, 0.4, 0.05), 0x2f6b3a, -w / 2 - 0.6, 0.25, 0); P(g, G.box(0.3, 0.1, 0.02, 0), 0xff4a2a, -w / 2 - 0.6, 0.4, 0.21, { ol: false, glow: true });
    },
    incubator: function (g, o, w, d) {
      P(g, G.box(w * 0.6, 0.15, d * 0.6, 0), 0x8a6a48, 0, 1.4, 0); for (var x = -1; x <= 1; x += 2) P(g, G.box(0.1, 1.4, 0.1, 0), 0x6b4a2a, x * w * 0.25, 0.7, 0);
      P(g, G.box(w * 0.9, 0.7, d * 0.8, 0.12), 0xf1ede2, 0, 1.85, 0); P(g, G.box(w * 0.55, 0.3, 0.04, 0.03), 0xbfe3ee, 0, 2.05, d * 0.41, { ol: false });
      for (var k = 0; k < 4; k++) P(g, G.sph(0.09, 6), 0xf3e2c4, -w * 0.2 + k * w * 0.13, 1.95, d * 0.38, { ol: false });
      P(g, G.box(0.18, 0.08, 0.03, 0), 0xff6a3c, w * 0.32, 2.05, d * 0.41, { ol: false, glow: true });
    },
    brooder: function (g, o, w, d) {
      P(g, G.box(w, 1.2, d, 0.05), 0x9c7a52, 0, 0.6, 0); P(g, G.box(w * 0.92, 0.1, d * 0.85, 0), 0xe6cf8a, 0, 1.0, 0, { ol: false });
      P(g, G.cyl(0.03, 0.03, 1.4, 4), 0x6b6b6b, 0, 2.0, 0); P(g, G.cone(0.45, 0.4, 10), 0xc94f3a, 0, 2.6, 0); P(g, G.sph(0.18, 8), 0xffb347, 0, 2.4, 0, { ol: false, glow: true });
      for (var k = 0; k < 5; k++) P(g, G.sph(0.18, 6), 0xf6d65a, -w * 0.3 + k * w * 0.15, 1.15, (k % 2 ? 0.2 : -0.2));
    },
    seedshelf: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.12, 6, 0.12, 0), 0xb8bcc4, x * (w / 2 - 0.1), 3, z * (d / 2 - 0.1));
      for (var k = 0; k < 3; k++) {
        var y = 0.8 + k * 1.8; P(g, G.box(w, 0.08, d, 0), 0xd8dbe0, 0, y, 0);
        for (var t = -1; t <= 1; t += 2) { P(g, G.box(w * 0.42, 0.35, d * 0.8, 0.03), 0x2b2b2b, t * w * 0.23, y + 0.22, 0); for (var q = 0; q < 6; q++) P(g, G.sph(0.12, 5), 0x6cbf4a, t * w * 0.23 + (q % 3 - 1) * 0.5, y + 0.5, (q < 3 ? -0.25 : 0.25), { ol: false }); }
        P(g, G.box(w * 0.85, 0.1, 0.25, 0), 0xfff6c8, 0, y + 1.45, 0, { ol: false, glow: true });
      }
    },
    woodstove: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.18, 0.6, 0.18, 0), 0x1e1e20, x * w * 0.3, 0.3, z * d * 0.25);
      P(g, G.box(w * 0.8, 2.1, d * 0.7, 0.08), 0x26262a, 0, 1.65, 0); P(g, G.box(w * 0.85, 0.15, d * 0.75, 0.03), 0x333338, 0, 2.75, 0);
      P(g, G.box(w * 0.45, 0.9, 0.06, 0.02), 0xff9a3c, 0, 1.55, d * 0.36, { ol: false, glow: true }); P(g, G.cyl(0.32, 0.32, 5.5, 10), 0x1e1e20, 0, 5.5, -d * 0.1);
      P(g, G.box(w * 1.3, 0.1, d * 1.2, 0), 0x9a8a7a, 0, 0.05, 0);
    },
    coldframe: function (g, o, w, d) {
      P(g, G.box(w, 1.2, 0.2, 0.03), 0x9c7a52, 0, 0.6, d / 2 - 0.1); P(g, G.box(w, 2.0, 0.2, 0.03), 0x9c7a52, 0, 1.0, -d / 2 + 0.1);
      for (var x = -1; x <= 1; x += 2) P(g, G.box(0.2, 1.6, d, 0.03), 0x9c7a52, x * (w / 2 - 0.1), 0.8, 0);
      soilBed(g, w - 0.4, d - 0.4); if (o.crop) fillCrop(g, o.crop, w - 0.8, d - 0.8, 1.35, 24, o);
      var glass = new THREE.MeshToonMaterial({ color: 0xdff0f0, gradientMap: gradMap, transparent: true, opacity: 0.35 });
      P(g, G.box(w, 0.08, d * 1.04, 0), glass, 0, 1.6, 0, { ol: false, rx: -0.27 }); P(g, G.box(0.08, 0.1, d, 0), 0xf7f1e4, 0, 1.65, 0, { rx: -0.27 });
    }
  };
  // ---------- inside the house ----------
  function legs4(g, w, d, hgt, c) { for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.cyl(0.08, 0.08, hgt, 5), c, x * (w / 2 - 0.25), hgt / 2, z * (d / 2 - 0.25), { ol: false }); }
  function counterTop(g, w, d) { P(g, G.box(w, 2.8, d - 0.1, 0.05), 0xe8dcc4, 0, 1.45, 0); P(g, G.box(w + 0.1, 0.18, d + 0.05, 0.03), 0x7a6a5a, 0, 2.95, 0); P(g, G.box(w * 0.9, 0.06, 0.06, 0), 0x8a7a6a, 0, 2.3, d / 2, { ol: false }); }
  Object.assign(REC, {
    fridge: function (g, o, w, d) { P(g, G.box(w, 6, d, 0.25), 0xf7f7f2, 0, 3, 0); P(g, G.box(w * 0.98, 0.06, 0.05, 0), 0xb8b8b0, 0, 4.4, d / 2, { ol: false }); P(g, G.box(0.12, 1.1, 0.15, 0.04), 0x8a8a8a, w * 0.35, 5.1, d / 2 + 0.08); P(g, G.box(0.12, 1.8, 0.15, 0.04), 0x8a8a8a, w * 0.35, 3.2, d / 2 + 0.08); },
    range: function (g, o, w, d) { P(g, G.box(w, 3, d, 0.1), 0xe9e9e4, 0, 1.5, 0); P(g, G.box(w * 0.7, 1.2, 0.08, 0.04), 0x3a3a3a, 0, 1.3, d / 2 + 0.02, { ol: false }); for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.cyl(0.35, 0.35, 0.06, 10), 0x2e2620, x * w * 0.24, 3.04, z * d * 0.22, { ol: false }); P(g, G.box(w, 0.8, 0.2, 0.05), 0xd8d8d2, 0, 3.4, -d / 2 + 0.1); },
    sink2: function (g, o, w, d) { counterTop(g, w, d); for (var x = -1; x <= 1; x += 2) P(g, G.box(w * 0.36, 0.1, d * 0.55, 0.05), 0x9aa6b0, x * w * 0.22, 3.02, 0, { ol: false }); P(g, G.cyl(0.07, 0.07, 1, 6), 0xb8b8b8, 0, 3.5, -d / 2 + 0.35, { ol: false }); P(g, G.box(0.08, 0.08, 0.6, 0), 0xb8b8b8, 0, 4, -d / 2 + 0.6, { ol: false }); },
    sink1: function (g, o, w, d) { counterTop(g, w, d); P(g, G.box(w * 0.6, 0.1, d * 0.55, 0.05), 0x9aa6b0, 0, 3.02, 0, { ol: false }); P(g, G.cyl(0.07, 0.07, 1, 6), 0xb8b8b8, 0, 3.5, -d / 2 + 0.35, { ol: false }); },
    utilsink: function (g, o, w, d) { legs4(g, w, d, 2, 0x9a9a9a); P(g, G.box(w, 1.3, d, 0.15), 0xf2f2ee, 0, 2.6, 0); P(g, G.cyl(0.07, 0.07, 1.2, 6), 0xb8b8b8, 0, 3.6, -d / 2 + 0.3, { ol: false }); },
    counter: function (g, o, w, d) { counterTop(g, w, d); P(g, G.box(0.08, 0.5, 0.08, 0), 0x6a5a4a, -w * 0.25, 2.3, d / 2 + 0.02, { ol: false }); P(g, G.box(0.08, 0.5, 0.08, 0), 0x6a5a4a, w * 0.25, 2.3, d / 2 + 0.02, { ol: false }); },
    island: function (g, o, w, d) { counterTop(g, w, d); P(g, G.cyl(0.45, 0.45, 0.15, 10), 0xb8453a, -w * 0.3, 3.1, 0); P(g, G.sph(0.25, 6), 0xd94a36, w * 0.2, 3.2, 0, { ol: false }); },
    dishwasher: function (g, o, w, d) { counterTop(g, w, d); P(g, G.box(w * 0.9, 2.3, 0.08, 0.04), 0xd8d8d2, 0, 1.4, d / 2 + 0.02); P(g, G.box(w * 0.6, 0.12, 0.15, 0.04), 0x6a6a6a, 0, 2.45, d / 2 + 0.1); },
    dehydrator: function (g, o, w, d) { P(g, G.box(w, 0.4, d, 0.1), 0xf2f2ee, 0, 0.2, 0); for (var i = 0; i < 4; i++) P(g, G.box(w * 0.92, 0.18, d * 0.92, 0.04), i % 2 ? 0xe8e0c8 : 0xd9a640, 0, 0.5 + i * 0.2, 0, { ol: false }); P(g, G.box(w, 0.25, d, 0.08), 0xf2f2ee, 0, 1.3, 0); },
    sealer: function (g, o, w, d) { P(g, G.box(w, 0.4, d * 0.6, 0.1), 0x3a3a3a, 0, 0.2, 0); P(g, G.box(w * 0.8, 0.06, 0.1, 0), 0xd94a36, 0, 0.42, d * 0.2, { ol: false }); },
    shelves: function (g, o, w, d) { for (var x = -1; x <= 1; x += 2) P(g, G.box(0.15, 6, d, 0), 0xb08655, x * w / 2, 3, 0); for (var i = 0; i < 5; i++) P(g, G.box(w, 0.1, d, 0), 0xc9a36b, 0, 0.3 + i * 1.35, 0, { ol: false }); for (var j = 0; j < 8; j++) P(g, G.cyl(0.22, 0.22, 0.5, 8), j % 3 ? 0xd94a36 : 0xe8b83a, -w / 2 + 0.4 + (j % 4) * w / 4, 0.65 + Math.floor(j / 4) * 2.7, 0, { ol: false }); },
    bed2: function (g, o, w, d) { P(g, G.box(w, 1, d, 0.15), 0x8a6a4a, 0, 0.5, 0); P(g, G.box(w * 0.94, 0.7, d * 0.9, 0.3), 0xf7f1e4, 0, 1.25, 0.1); P(g, G.box(w * 0.94, 0.25, d * 0.6, 0.15), 0x5f7a9a, 0, 1.6, d * 0.18); P(g, G.box(w, 3, 0.3, 0.1), 0x8a6a4a, 0, 1.5, -d / 2); for (var p2 = -1; p2 <= 1; p2 += 2) P(g, G.box(w * 0.38, 0.35, 1.1, 0.15), 0xffffff, p2 * w * 0.22, 1.75, -d / 2 + 1); },
    bed1: function (g, o, w, d) { P(g, G.box(w, 1, d, 0.15), 0x8a6a4a, 0, 0.5, 0); P(g, G.box(w * 0.92, 0.7, d * 0.9, 0.3), 0xf7f1e4, 0, 1.25, 0.1); P(g, G.box(w * 0.92, 0.25, d * 0.6, 0.15), 0xb8453a, 0, 1.6, d * 0.18); P(g, G.box(w, 2.6, 0.3, 0.1), 0x8a6a4a, 0, 1.3, -d / 2); P(g, G.box(w * 0.7, 0.35, 1.1, 0.15), 0xffffff, 0, 1.75, -d / 2 + 1); },
    bunk: function (g, o, w, d) { for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.3, 5.5, 0.3, 0.05), 0x8a6a4a, x * (w / 2 - 0.15), 2.75, z * (d / 2 - 0.15)); [0.9, 4].forEach(function (y, i) { P(g, G.box(w, 0.6, d, 0.2), 0xf7f1e4, 0, y, 0); P(g, G.box(w * 0.9, 0.2, d * 0.6, 0.1), i ? 0x6e8b5a : 0xd9a640, 0, y + 0.35, d * 0.18); }); },
    sofa: function (g, o, w, d) { P(g, G.box(w, 1.3, d, 0.3), 0x6e8b5a, 0, 0.75, 0.1); P(g, G.box(w, 1.6, 0.8, 0.3), 0x5e7b4a, 0, 1.9, -d / 2 + 0.4); for (var x = -1; x <= 1; x += 2) P(g, G.box(0.8, 1.6, d, 0.3), 0x5e7b4a, x * (w / 2 - 0.4), 1.1, 0); for (var c2 = -1; c2 <= 1; c2++) P(g, G.box(w * 0.27, 0.3, d * 0.6, 0.12), 0x7c9a68, c2 * w * 0.28, 1.5, 0.3, { ol: false }); },
    table: function (g, o, w, d) { P(g, G.box(w * 0.7, 0.2, d * 0.6, 0.08), 0xa8743a, 0, 2.5, 0); legs4(g, w * 0.7, d * 0.6, 2.4, 0x7a5235); for (var i = 0; i < 6; i++) { var side = i < 3 ? -1 : 1, zz = (i % 3 - 1) * d * 0.2; var ch = new THREE.Group(); ch.position.set(side * w * 0.43, 0, zz); g.add(ch); P(ch, G.box(1.1, 0.15, 1.1, 0.04), 0xc9a36b, 0, 1.5, 0); P(ch, G.box(0.15, 1.6, 1.1, 0.04), 0xc9a36b, side * 0.5, 2.2, 0); legs4(ch, 1.1, 1.1, 1.45, 0x7a5235); } },
    bookshelf: function (g, o, w, d) { P(g, G.box(w, 6, d, 0.08), 0x8a5a3a, 0, 3, 0); for (var r = 0; r < 4; r++) for (var b = 0; b < 6; b++) P(g, G.box(w / 7, 1, d * 0.7, 0.02), [0xb8453a, 0x5f7a9a, 0xd9a640, 0x6e8b5a, 0x8a5a8a][(r * 6 + b) % 5], -w / 2 + 0.3 + b * w / 6.5, 0.8 + r * 1.45, 0.1, { ol: false }); },
    rug: function (g, o, w, d) { P(g, G.box(w, 0.06, d, 0), 0xb8453a, 0, 0.33, 0, { ol: false, cast: false }); P(g, G.box(w * 0.8, 0.07, d * 0.8, 0), 0xe8b83a, 0, 0.34, 0, { ol: false, cast: false }); P(g, G.box(w * 0.5, 0.08, d * 0.5, 0), 0xb8453a, 0, 0.35, 0, { ol: false, cast: false }); },
    plant: function (g, o, w, d) { P(g, G.cyl(0.55, 0.42, 1, 10), 0xc86a40, 0, 0.5, 0); for (var i = 0; i < 4; i++) P(g, G.ico(0.55, 0), i % 2 ? 0x4f8a42 : 0x5f9e4c, (rnd() - 0.5) * 0.6, 1.5 + i * 0.35, (rnd() - 0.5) * 0.6); },
    tv: function (g, o, w, d) { P(g, G.box(w, 1.6, d, 0.08), 0x8a5a3a, 0, 0.8, 0); P(g, G.box(w * 0.9, 2.2, 0.2, 0.05), 0x1f1f24, 0, 2.9, -d * 0.2); P(g, G.box(w * 0.82, 1.9, 0.05, 0), 0x3a4a6a, 0, 2.9, -d * 0.2 + 0.12, { ol: false }); },
    radio: function (g, o, w, d) { P(g, G.box(w, 2.4, d, 0.06), 0x8a5a3a, 0, 1.2, 0); P(g, G.box(w * 0.9, 0.7, d * 0.7, 0.12), 0x6b3f2a, 0, 2.75, 0); P(g, G.box(w * 0.5, 0.4, 0.05, 0), 0xe8d9a8, -w * 0.15, 2.8, d * 0.36, { ol: false }); P(g, G.cyl(0.12, 0.12, 0.08, 10), 0x2b2b2b, w * 0.3, 2.8, d * 0.36); P(g, G.cyl(0.02, 0.02, 1.4, 4), 0x9a9a9a, w * 0.35, 3.8, -d * 0.2); },
    carport: function (g, o, w, d) { for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.45, 8.5, 0.45, 0.05), 0x8a6a4a, x * (w / 2 - 0.4), 4.25, z * (d / 2 - 0.4)); P(g, G.box(w + 1, 0.35, d + 1, 0.05), 0x6e6a66, 0, 8.8, 0, { rx: 0.05 }); P(g, G.box(w, 0.3, 0.3, 0), 0x8a6a4a, 0, 8.4, d / 2 - 0.4); P(g, G.box(w, 0.3, 0.3, 0), 0x8a6a4a, 0, 8.4, -d / 2 + 0.4); }
  });
  REC.bed48 = REC.bed412 = REC.row420 = REC.bed;
  REC.freezer7 = REC.freezer15 = REC.freezer20 = REC.freezer;
  REC.salesfreezer = REC.freezer;
  // ---------- fun, projects and the bigger catalog ----------
  Object.assign(REC, {
    piano: function (g, o, w, d) {
      P(g, G.box(w, 4.2, d * 0.7, 0.08), 0x4a2e22, 0, 2.1, -d * 0.15); P(g, G.box(w, 0.35, d * 0.5, 0.04), 0x4a2e22, 0, 2.4, d * 0.25);
      P(g, G.box(w * 0.92, 0.12, 0.5, 0), 0xf7f3ea, 0, 2.62, d * 0.28, { ol: false }); for (var i = 0; i < 18; i++) P(g, G.box(0.08, 0.1, 0.3, 0), 0x1a1a1a, -w * 0.44 + i * w * 0.052, 2.7, d * 0.2, { ol: false });
      P(g, G.box(w * 0.5, 0.25, 1.2, 0.05), 0x4a2e22, 0, 1.5, d * 0.9); legs4(g, w * 0.5, 1.2, 1.4, 0x3a2218);
    },
    guitar: function (g, o, w, d) {
      P(g, G.cyl(0.05, 0.05, 2.4, 5), 0x2a2a2a, 0, 1.2, -0.2, { rx: -0.2 });
      P(g, G.sph(0.6, 10), 0xc9853a, 0, 1.0, 0.1, { s: [1, 1.25, 0.35] }); P(g, G.cyl(0.18, 0.18, 0.05, 10), 0x2a1a10, 0, 1.1, 0.33, { rx: Math.PI / 2, ol: false });
      P(g, G.box(0.22, 2, 0.12, 0.02), 0x6e4a2a, 0, 2.5, 0.08); P(g, G.box(0.35, 0.5, 0.1, 0.03), 0x3a2a1a, 0, 3.6, 0.08);
    },
    gametable: function (g, o, w, d) {
      P(g, G.box(w * 0.7, 0.2, d * 0.7, 0.08), 0x8a5a3a, 0, 2.4, 0); legs4(g, w * 0.7, d * 0.7, 2.3, 0x6a4228);
      P(g, G.box(1.3, 0.05, 1.3, 0), 0xe9dcc0, 0, 2.53, 0, { ol: false }); for (var i = 0; i < 4; i++) P(g, G.cyl(0.08, 0.08, 0.2, 6), [0xd94a36, 0x3a7dc0, 0xf2b632, 0x5aa04a][i], -0.4 + i * 0.27, 2.65, 0.2, { ol: false });
      for (var k = 0; k < 4; k++) { var a = k * Math.PI / 2, ch = new THREE.Group(); ch.position.set(Math.sin(a) * w * 0.48, 0, Math.cos(a) * d * 0.48); ch.rotation.y = a; g.add(ch); P(ch, G.box(1.1, 0.15, 1.1, 0.04), 0xc9a36b, 0, 1.5, 0); P(ch, G.box(1.1, 1.5, 0.15, 0.04), 0xc9a36b, 0, 2.2, 0.5); legs4(ch, 1.1, 1.1, 1.45, 0x7a5235); }
    },
    armchair: function (g, o, w, d) {
      P(g, G.box(w * 0.7, 1.3, d * 0.7, 0.3), 0xa8553a, -0.3, 0.8, 0); P(g, G.box(w * 0.7, 2, 0.6, 0.3), 0x8e4430, -0.3, 2, -d * 0.3);
      for (var x = -1; x <= 1; x += 2) P(g, G.box(0.5, 1.5, d * 0.7, 0.2), 0x8e4430, -0.3 + x * w * 0.33, 1.2, 0);
      P(g, G.cyl(0.06, 0.06, 4.5, 6), 0x3a3a3a, w * 0.42, 2.25, -d * 0.3); P(g, G.cone(0.6, 0.7, 10), 0xf3e2b8, w * 0.42, 4.6, -d * 0.3); P(g, G.sph(0.18, 8), 0xffe9a8, w * 0.42, 4.35, -d * 0.3, { ol: false, glow: true });
    },
    craftcorner: function (g, o, w, d) {
      P(g, G.box(w, 0.2, d * 0.8, 0.06), 0xd9c4a0, 0, 2.5, 0); legs4(g, w, d * 0.8, 2.4, 0x8a6a48);
      P(g, G.box(1.6, 0.9, 0.7, 0.15), 0xf2f0ea, -w * 0.2, 3.05, 0); P(g, G.box(0.4, 0.7, 0.4, 0.08), 0xf2f0ea, -w * 0.2 - 0.6, 3.6, 0);
      [0xd94a36, 0x3a7dc0, 0xf2b632, 0x8e4fa3].forEach(function (c, i) { P(g, G.box(0.9, 0.12, 0.9, 0.03), c, w * 0.22, 2.66 + i * 0.13, 0, { ol: false }); });
      P(g, G.cyl(0.14, 0.14, 0.35, 8), 0x8a6a48, w * 0.4, 2.8, -0.3);
    },
    firepit: function (g, o, w, d) {
      for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2; P(g, G.ico(0.45, 0), 0x8d8a84, Math.sin(a) * 1.5, 0.35, Math.cos(a) * 1.5); }
      P(g, G.cyl(1.2, 1.2, 0.2, 10), 0x3a3230, 0, 0.12, 0, { ol: false }); for (var k = 0; k < 3; k++) P(g, G.cyl(0.15, 0.15, 1.6, 6), 0x6e4a30, 0, 0.45, 0, { ry: k, rz: Math.PI / 2 });
      P(g, G.cone(0.45, 1.2, 6), 0xf28a2a, 0, 0.9, 0, { ol: false, glow: true }); P(g, G.cone(0.25, 0.8, 6), 0xffd34a, 0, 0.85, 0, { ol: false, glow: true });
      for (var s2 = 0; s2 < 4; s2++) { var b = s2 / 4 * Math.PI * 2 + 0.4; P(g, G.cyl(0.6, 0.6, 2.4, 8), 0x8a5a3a, Math.sin(b) * 3.3, 0.6, Math.cos(b) * 3.3, { rz: Math.PI / 2, ry: b }); }
    },
    porchswing: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) { P(g, G.box(0.35, 7, 0.35, 0.04), 0x8a6a48, x * (w / 2 - 0.3), 3.5, -d * 0.3, { rz: x * 0.12 }); P(g, G.box(0.35, 7, 0.35, 0.04), 0x8a6a48, x * (w / 2 - 0.3), 3.5, d * 0.3, { rz: x * 0.12 }); }
      P(g, G.box(w, 0.35, 0.35, 0.04), 0x7a5a38, 0, 7, 0);
      for (var y = 0; y < 2; y++) P(g, G.cyl(0.03, 0.03, 4.4, 4), 0x5a5a5a, (y ? 1 : -1) * w * 0.3, 4.8, 0, { ol: false });
      P(g, G.box(w * 0.7, 0.25, 1.6, 0.04), 0xf2ead8, 0, 2.5, 0); P(g, G.box(w * 0.7, 1.4, 0.2, 0.04), 0xf2ead8, 0, 3.3, -0.7, { rx: -0.15 });
    },
    hammock: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) P(g, G.cyl(0.25, 0.3, 5, 6), 0x7a5a38, x * (w / 2 - 0.4), 2.5, 0);
      var L2 = w - 1.6, n2 = 9; for (var k = 0; k < n2; k++) { var t = (k + 0.5) / n2 - 0.5, y = 2.0 + 4 * 0.9 * t * t * 1.6; P(g, G.box(L2 / n2 + 0.05, 0.12, 2.4, 0.02), k % 2 ? 0x3a8a8a : 0xd94a36, t * L2, y, 0, { ol: k === 0 || k === n2 - 1, rz: t * 1.2 }); }
      for (var e = -1; e <= 1; e += 2) P(g, G.cyl(0.03, 0.03, 1.4, 4), 0x5a5a5a, e * (w / 2 - 0.6), 3.3, 0, { ol: false, rz: e * 0.9 });
    },
    swingset: function (g, o, w, d) {
      for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.cyl(0.18, 0.18, 8.4, 6), 0x5a8ac0, x * (w / 2 - 0.4), 4, z * d * 0.32, { rx: -z * 0.3 });
      P(g, G.cyl(0.22, 0.22, w, 8), 0x5a8ac0, 0, 8, 0, { rz: Math.PI / 2 });
      for (var s3 = -1; s3 <= 1; s3 += 2) { for (var r = -1; r <= 1; r += 2) P(g, G.cyl(0.03, 0.03, 6, 4), 0x5a5a5a, s3 * w * 0.2 + r * 0.6, 5, 0, { ol: false }); P(g, G.box(1.6, 0.15, 0.6, 0.04), 0xf2b632, s3 * w * 0.2, 2, 0); }
      P(g, G.box(1.5, 0.15, 4, 0.04), 0xd94a36, w * 0.38, 2.2, d * 0.2, { rx: 0.5 });
    },
    picnictable: function (g, o, w, d) {
      P(g, G.box(w, 0.2, 2.4, 0.04), 0xb08655, 0, 2.5, 0); for (var z = -1; z <= 1; z += 2) { P(g, G.box(w, 0.18, 1, 0.04), 0xb08655, 0, 1.5, z * 1.9); for (var x = -1; x <= 1; x += 2) P(g, G.box(0.25, 2.8, 0.25, 0), 0x8a6a48, x * w * 0.35, 1.3, z * 0.9, { rx: z * 0.45 }); }
    },
    horseshoes: function (g, o, w, d) {
      for (var z = -1; z <= 1; z += 2) { P(g, G.box(w, 0.15, 4, 0), 0xd8c49a, 0, 0.08, z * (d / 2 - 2), { ol: false, cast: false }); P(g, G.cyl(0.06, 0.06, 1.2, 5), 0x6a6f72, 0, 0.6, z * (d / 2 - 2)); P(g, G.tor(0.35, 0.07), 0x8a8f92, 0.6, 0.2, z * (d / 2 - 2.6), { rx: Math.PI / 2, ol: false }); }
    },
    gazebo: function (g, o, w, d) {
      P(g, G.cyl(w * 0.52, w * 0.52, 0.5, 8), 0xc9a876, 0, 0.25, 0); for (var i = 0; i < 8; i++) { var a = (i + 0.5) / 8 * Math.PI * 2; P(g, G.box(0.35, 8, 0.35, 0.04), 0xf7f1e4, Math.sin(a) * w * 0.46, 4.4, Math.cos(a) * w * 0.46); if (i % 4) P(g, G.box(w * 0.36, 1.2, 0.12, 0.02), 0xf7f1e4, Math.sin(a + 0.39) * w * 0.43, 1.4, Math.cos(a + 0.39) * w * 0.43, { ry: a + 0.39 }); }
      P(g, G.cone(w * 0.58, 3.4, 8), 0x6e8b5a, 0, 10.1, 0, { ry: Math.PI / 8 }); P(g, G.sph(0.4, 8), 0xf7f1e4, 0, 12.5, 0);
    },
    workbench: function (g, o, w, d) {
      P(g, G.box(w, 0.35, d, 0.05), 0xc9a36b, 0, 3, 0); legs4(g, w, d, 2.9, 0x8a6a48); P(g, G.box(w * 0.9, 0.15, d * 0.85, 0), 0x9c7a52, 0, 0.9, 0);
      P(g, G.box(w, 3, 0.15, 0.03), 0xa88b62, 0, 4.7, -d / 2 + 0.1); [[-0.35, 0x6a6f72], [-0.1, 0xd94a36], [0.2, 0x3a3a3a], [0.4, 0xf2b632]].forEach(function (t) { P(g, G.box(0.15, 1.2, 0.1, 0), t[1], t[0] * w, 4.8, -d / 2 + 0.25, { ol: false }); });
      P(g, G.box(0.8, 0.5, 0.5, 0.05), 0x3a6aa0, w * 0.35, 3.4, 0.2);
    },
    workshop: function (g, o, w, d) {
      houseBody(g, w, d, 9, 0x8a9a7a, 0x4a4f52); P(g, G.box(w * 0.5, 6.5, 0.3, 0.06), 0xe8e0cc, -w * 0.15, 3.3, d / 2 + 0.05);
      for (var i = 0; i < 5; i++) P(g, G.box(w * 0.49, 0.06, 0.1, 0), 0xc8bfa8, -w * 0.15, 0.9 + i * 1.3, d / 2 + 0.25, { ol: false });
      P(g, G.box(2, 1.6, 0.1, 0.03), 0xbfe3ee, w * 0.3, 5, d / 2 + 0.08, { ol: false }); P(g, G.cyl(0.35, 0.35, 4, 8), 0x3a3a3a, w * 0.3, 11, -d * 0.2);
    },
    hoophouse: function (g, o, w, d) {
      var film = new THREE.MeshToonMaterial({ color: 0xeef4ee, gradientMap: gradMap, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
      var m = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 24, 1, true), film); m.rotation.x = Math.PI / 2; m.scale.set(1, 1, 0.9); g.add(m);
      for (var i = 0; i <= 6; i++) P(g, G.tor(w / 2, 0.1), 0xd8d8d0, 0, 0, -d / 2 + i * d / 6, { ol: false, s: [1, 0.9, 1] });
      P(g, G.box(3, 7, 0.1, 0), 0xc9b48a, 0, 3.5, d / 2 + 0.05, { ol: false });
      for (var b = -1; b <= 1; b += 2) P(g, G.box(w * 0.36, 1, d - 3, 0.05), 0x6e4a32, b * w * 0.24, 0.5, 0);
      if (o.crop) for (var bb = -1; bb <= 1; bb += 2) { var cg = new THREE.Group(); cg.position.x = bb * w * 0.24; g.add(cg); fillCrop(cg, o.crop, w * 0.34, d - 3.5, 1, 30, o); }
    },
    pottingshed: function (g, o, w, d) {
      houseBody(g, w, d, 7, 0x7a9a8a, 0xf2ead8); P(g, G.box(2.6, 5.4, 0.25, 0.06), 0x5a7a6a, -w * 0.2, 2.7, d / 2 + 0.08);
      P(g, G.box(w * 0.35, 2.6, 0.12, 0.03), 0xbfe3ee, w * 0.22, 4, d / 2 + 0.07, { ol: false }); P(g, G.box(w * 0.35, 0.12, 0.12, 0), 0xffe9a8, w * 0.22, 5.2, d / 2 + 0.12, { ol: false, glow: true });
      P(g, G.box(w * 0.4, 0.2, 1.2, 0.04), 0x9c7a52, w * 0.22, 2.4, d / 2 + 0.7); for (var i = 0; i < 4; i++) P(g, G.cyl(0.3, 0.24, 0.5, 8), 0xc86a40, w * 0.08 + i * 0.7, 2.75, d / 2 + 0.7);
    },
  });
  REC.chickenchalet = function (g, o, w, d) {
    REC.coop(g, o, w, d); P(g, G.box(1.2, 1.2, 1.2, 0.05), 0xf2ead8, 0, 8.2, -d / 2 + 2.6); P(g, G.cone(1, 1, 4), 0x4a6a8a, 0, 9.3, -d / 2 + 2.6, { ry: Math.PI / 4 });
  };
  REC.bigbarn = function (g, o, w, d) {
    var bg = new THREE.Group(); bg.position.set(0, 0, -d / 2 + 15); g.add(bg); var bw = 36, bd = 28, bh = 14;
    P(bg, G.box(bw, bh, bd, 0.15), 0xa83a32, 0, bh / 2, 0);
    for (var s4 = -1; s4 <= 1; s4 += 2) { P(bg, G.box(bw * 0.36, 0.5, bd + 1.4, 0.05), 0x4a4f52, s4 * bw * 0.33, bh + 4, 0, { rz: -s4 * 1.0 }); P(bg, G.box(bw * 0.34, 0.5, bd + 1.4, 0.05), 0x4a4f52, s4 * bw * 0.13, bh + 9.2, 0, { rz: -s4 * 0.35 }); }
    for (var f = -1; f <= 1; f += 2) { P(bg, G.box(bw * 0.62, 9, 0.4, 0.05), 0xa83a32, 0, bh + 4.2, f * bd / 2, { ol: false }); }
    P(bg, G.box(10, 11, 0.4, 0.08), 0x8e302a, 0, 5.5, bd / 2 + 0.1); P(bg, G.box(0.25, 11, 0.3, 0), 0xf2ead8, 0, 5.5, bd / 2 + 0.35, { rz: 0.73, ol: false }); P(bg, G.box(0.25, 11, 0.3, 0), 0xf2ead8, 0, 5.5, bd / 2 + 0.35, { rz: -0.73, ol: false });
    P(bg, G.box(4.5, 3.6, 0.4, 0.08), 0xf2ead8, 0, bh + 4, bd / 2 + 0.15); P(bg, G.box(0.4, 0.4, 3, 0), 0x6a6f72, 0, bh + 6.8, bd / 2 + 1.4);
    var pad = new THREE.Group(); pad.position.z = 15; g.add(pad); fencePosts(pad, w, d - 30, 0xf2ead8, 4.5);
    addAnimals(g, o, [0, 15, w * 0.8, (d - 30) * 0.8], 8);
  };
  REC.polebarn = function (g, o, w, d) {
    for (var x = 0; x <= 3; x++) for (var z = 0; z <= 2; z++) P(g, G.box(0.6, 15, 0.6, 0.04), 0x8a6a48, -w / 2 + 0.5 + x * (w - 1) / 3, 7.5, -d / 2 + 0.5 + z * (d - 1) / 2);
    P(g, G.box(w + 1, 0.4, d + 1, 0.04), 0x8a9aa8, 0, 15.6, 0, { rx: 0.08 }); P(g, G.box(w, 6, 0.3, 0.04), 0x9aa8b4, 0, 12.3, -d / 2 + 0.2);
    var stacks = Math.min(12, Math.round(((window.App && App.st && App.st.hay) || 80) / 40)); for (var i = 0; i < stacks; i++) P(g, G.box(4, 1.5, 2, 0.1), 0xd9c06a, -w / 2 + 3 + (i % 6) * 4.4, 0.8 + Math.floor(i / 6) * 1.6, -d / 2 + 3);
    P(g, G.box(8, 3.5, 5, 0.3), 0x4a7a3a, w * 0.2, 1.9, d * 0.1); P(g, G.cyl(1.2, 1.2, 0.7, 12), 0x222222, w * 0.2 - 3, 1.2, d * 0.1 + 2.5, { rx: Math.PI / 2 }); P(g, G.cyl(1.2, 1.2, 0.7, 12), 0x222222, w * 0.2 + 3, 1.2, d * 0.1 + 2.5, { rx: Math.PI / 2 });
  };
  REC.solar8 = REC.solar;

  // home freeze dryer: a squat steel box with a round window, on a little stand with its vacuum pump
  REC.freezedryer = function (g, o, w, d) {
    P(g, G.box(w * 0.9, 2.1, d * 0.8, 0.15), 0xe9ecec, 0, 1.25, -0.05); P(g, G.box(w * 0.9, 0.2, d * 0.8, 0.05), 0x6a6f72, 0, 0.1, -0.05);
    P(g, G.cyl(0.5, 0.5, 0.08, 18), 0x9fd4e6, 0, 1.35, d * 0.35 + 0.02, { rx: Math.PI / 2, ol: false }); P(g, G.tor(0.52, 0.07), 0x4a4f52, 0, 1.35, d * 0.35 + 0.03, { ol: false });
    P(g, G.box(0.35, 0.2, 0.04, 0), 0x3a7d4a, w * 0.28, 2.0, d * 0.35 + 0.02, { ol: false, glow: true });
    P(g, G.box(0.6, 0.5, 0.6, 0.08), 0x2f3336, w * 0.55, 0.25, 0);
  };
  // root cellar: a grassy mound with a stone front wall and a plank door
  REC.rootcellar = function (g, o, w, d) {
    P(g, G.sph(1, 14), 0x7fa85a, 0, 0, -0.3, { s: [w / 2, 3.6, d / 2] });
    P(g, G.box(w * 0.7, 3.2, 0.6, 0.1), 0x9a958a, 0, 1.6, d / 2 - 0.6);
    for (var i = 0; i < 5; i++) P(g, G.box(w * 0.7 + 0.05, 0.05, 0.62, 0), 0x7d786e, 0, 0.5 + i * 0.6, d / 2 - 0.6, { ol: false });
    P(g, G.box(2.2, 2.6, 0.15, 0.04), 0x7a5232, 0, 1.3, d / 2 - 0.25); P(g, G.box(2.2, 0.15, 0.17, 0), 0x5a3a22, 0, 1.9, d / 2 - 0.22, { ol: false }); P(g, G.box(2.2, 0.15, 0.17, 0), 0x5a3a22, 0, 0.7, d / 2 - 0.22, { ol: false });
    P(g, G.cyl(0.18, 0.18, 1.6, 8), 0x6a6f72, w * 0.2, 3.6, -d * 0.1); P(g, G.cone(0.35, 0.35, 8), 0x4a4f52, w * 0.2, 4.5, -d * 0.1);
  };
  // smokehouse: a tall little plank shed with a steep roof and a vent at the peak
  REC.smokehouse = function (g, o, w, d) {
    P(g, G.box(w, 5.2, d, 0.05), 0x8a5a3a, 0, 2.6, 0); for (var i = -1; i <= 1; i++) P(g, G.box(0.06, 5.2, 0.06, 0), 0x5a3a22, i * w / 3, 2.6, d / 2 + 0.02, { ol: false });
    P(g, G.roof(w + 0.6, 2.4, d + 0.6), 0x4a4f52, 0, 5.2, 0); P(g, G.box(0.9, 0.7, 0.9, 0.05), 0x4a4f52, 0, 7.8, 0);
    P(g, G.box(1.6, 3.2, 0.12, 0.04), 0x6a4429, 0, 1.6, d / 2 + 0.05); P(g, G.box(0.12, 0.12, 0.2, 0), 0x222222, 0.55, 1.6, d / 2 + 0.15, { ol: false });
    P(g, G.box(1.2, 0.6, 1.0, 0.1), 0x8d8a84, w / 2 + 0.8, 0.3, 0); P(g, G.cyl(0.18, 0.18, 0.8, 8), 0x6a6f72, w / 2 + 0.4, 0.5, 0, { rz: Math.PI / 2 });
  };

  // roadside farm stand: a little roofed counter, crates of produce, a chalkboard sign and the honor box
  REC.farmstand = function (g, o, w, d) {
    var wood = 0xa4744a, dark = 0x7a5232;
    for (var x = -1; x <= 1; x += 2) for (var z = -1; z <= 1; z += 2) P(g, G.box(0.3, z > 0 ? 6.2 : 7, 0.3, 0.03), dark, x * (w / 2 - 0.3), z > 0 ? 3.1 : 3.5, z * (d / 2 - 0.3));
    P(g, G.box(w, 0.25, d * 0.8, 0.04), wood, 0, 3, d * 0.05); P(g, G.box(w - 0.4, 2.6, 0.15, 0.03), 0xc98f5c, 0, 1.6, d * 0.45);
    P(g, G.box(w + 0.8, 0.25, d + 1.2, 0.05), 0xb8443a, 0, 6.9, 0.2, { rx: -0.18 });
    for (var i = 0; i < 4; i++) P(g, G.box(w + 0.82, 0.05, 0.3, 0), 0xf3ead8, 0, 7.04, -d / 2 + 0.1 + i * (d + 1.2) / 4 + 0.3, { ol: false, rx: -0.18 });
    var crop = [0xd94a36, 0x6fae3e, 0xf2b632, 0x8e4fa3, 0xe7783a];
    for (var c = 0; c < 4; c++) {
      var cx = -w / 2 + 0.9 + c * (w - 1.8) / 3; P(g, G.box(1.3, 0.6, 1.3, 0.03), 0xd9b483, cx, 3.45, 0.2);
      for (var k = 0; k < 5; k++) P(g, G.sph(0.22, 7), crop[(c + k) % 5], cx + (k % 3 - 1) * 0.35, 3.85, 0.2 + (k > 2 ? 0.3 : -0.2), { ol: false });
    }
    P(g, G.box(0.9, 0.6, 0.6, 0.05), 0x6a8c5a, w / 2 - 0.8, 3.45, -d * 0.2); P(g, G.box(0.4, 0.05, 0.08, 0), 0x222222, w / 2 - 0.8, 3.76, -d * 0.2, { ol: false });
    P(g, G.box(2.6, 1.6, 0.15, 0.04), 0x2f3b33, -w / 2 + 1.6, 5.2, d / 2 + 0.05); P(g, G.box(2.2, 0.08, 0.02, 0), 0xf3ead8, -w / 2 + 1.6, 5.5, d / 2 + 0.14, { ol: false }); P(g, G.box(1.6, 0.08, 0.02, 0), 0xf3ead8, -w / 2 + 1.5, 5.1, d / 2 + 0.14, { ol: false });
  };

  REC.solar4 = REC.solar;
  Rn.recipeTypes = function () { return Object.keys(REC); };

  // add-ons you can see: row covers, bird netting, hardware cloth, covered runs, motion lights
  function extras(g, o, w, d, it) {
    var fx = o.fix || {}, up = o.upg || {};
    if (fx.cover) { var cl = new THREE.MeshToonMaterial({ color: 0xf6f3ea, gradientMap: gradMap, transparent: true, opacity: 0.78 }); for (var i = 0; i < 3; i++) P(g, G.cyl(0.04, 0.04, w + 0.2, 4), 0xdddddd, 0, 1.2 + (i === 1 ? 0.5 : 0), (i - 1) * d * 0.3, { rz: Math.PI / 2, ol: false }); P(g, G.box(w * 0.98, 0.04, d * 0.98, 0), cl, 0, 1.75, 0, { ol: false }); P(g, G.box(w * 0.98, 1.3, 0.04, 0), cl, 0, 1.1, d * 0.49, { ol: false }); P(g, G.box(w * 0.98, 1.3, 0.04, 0), cl, 0, 1.1, -d * 0.49, { ol: false }); }
    if (fx.net) { var nm = new THREE.MeshToonMaterial({ color: 0x223322, gradientMap: gradMap, transparent: true, opacity: 0.35 }); P(g, G.box(w * 1.02, 2.4, d * 1.02, 0), nm, 0, 1.3, 0, { ol: false }); }
    if (up.cover && it.houses) { var cm = new THREE.MeshToonMaterial({ color: 0x3a4a3a, gradientMap: gradMap, transparent: true, opacity: 0.3 }); P(g, G.box(w * 0.98, 0.05, d * 0.98, 0), cm, 0, (it.h || 6) * 0.9, 0, { ol: false }); }
    if (up.hw && it.houses) P(g, G.box(w * 1.01, 0.5, d * 1.01, 0), 0x8f9399, 0, 0.25, 0, { ol: false });
    if (up.light && it.houses) { P(g, G.box(0.4, 0.3, 0.3, 0.05), 0x333333, w * 0.45, 5, -d * 0.45); P(g, G.sph(0.14, 6), 0xfff3b0, w * 0.45, 4.8, -d * 0.4, { ol: false, glow: true }); }
  }
  Rn.buildItem = function (o) {
    var it = D.items[o.type], g = new THREE.Group();
    hashSeed(o.id || o.type);
    var w = o.w || it.w, d = o.d || it.d;
    var fn = REC[o.type]; if (!fn) throw new Error("No recipe for " + o.type);
    fn(g, o, w, d, it);
    extras(g, o, w, d, it);
    g.position.set(o.x, 0, o.z); g.rotation.y = -(o.rot || 0) * Math.PI / 180;
    g.userData.objId = o.id;
    return g;
  };

  // ---------- lot ----------
  function buildLot(st) {
    if (lotGroup) { scene.remove(lotGroup); }
    lotGroup = new THREE.Group(); scene.add(lotGroup);
    var pts = st.lot.pts, shape = new THREE.Shape();
    pts.forEach(function (p, i) { if (i === 0) shape.moveTo(p[0], -p[1]); else shape.lineTo(p[0], -p[1]); });
    var lg = new THREE.ShapeGeometry(shape); var lm = new THREE.Mesh(lg, T(0x9cb873)); lm.rotation.x = -Math.PI / 2; lm.position.y = 0.04; lm.receiveShadow = true; lotGroup.add(lm);
    lotGroup.userData.ground = lm;
    // fence: pickets on the street (southmost) edge, post-and-rail elsewhere
    var south = 0, best = -1e9;
    pts.forEach(function (p, i) { var q = pts[(i + 1) % pts.length], z = (p[1] + q[1]) / 2; if (z > best) { best = z; south = i; } });
    pts.forEach(function (p, i) {
      var q = pts[(i + 1) % pts.length], dx = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
      var seg = new THREE.Group(); seg.position.set(p[0], 0, p[1]); seg.rotation.y = -ang; lotGroup.add(seg);
      if (i === south) {
        var n = Math.floor(len / 1.4);
        for (var k = 0; k <= n; k++) { var x = k * len / Math.max(1, n); if (Math.abs(x - len / 2) < 2.2) continue; P(seg, G.box(0.5, 2.6, 0.12, 0), 0xfaf4e6, x, 1.3, 0); var tp = P(seg, G.cone(0.36, 0.4, 4), 0xfaf4e6, x, 2.8, 0, { ol: false }); tp.rotation.y = Math.PI / 4; tp.scale.z = 0.35; }
        P(seg, G.box(len, 0.18, 0.12, 0), 0xfaf4e6, len / 2, 1.9, -0.12, { ol: false });
      } else {
        var m = Math.max(1, Math.round(len / 8));
        for (var j = 0; j <= m; j++) P(seg, G.box(0.35, 3.2, 0.35, 0), 0x9a7a56, j * len / m, 1.6, 0);
        P(seg, G.box(len, 0.16, 0.16, 0), 0x9a7a56, len / 2, 1.4, 0, { ol: false }); P(seg, G.box(len, 0.16, 0.16, 0), 0x9a7a56, len / 2, 2.6, 0, { ol: false });
      }
    });
    // blueprint grid
    if (gridGroup) scene.remove(gridGroup);
    gridGroup = new THREE.Group(); scene.add(gridGroup);
    var bb = Rn.lotBox(st), gm = new THREE.LineBasicMaterial({ color: 0x2f6f9a, transparent: true, opacity: 0.28 });
    for (var x = Math.floor(bb.x0 / 5) * 5; x <= bb.x1; x += 5) gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0.3, bb.z0), new THREE.Vector3(x, 0.3, bb.z1)]), gm));
    for (var z = Math.floor(bb.z0 / 5) * 5; z <= bb.z1; z += 5) gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(bb.x0, 0.3, z), new THREE.Vector3(bb.x1, 0.3, z)]), gm));
    var outl = pts.map(function (p) { return new THREE.Vector3(p[0], 0.35, p[1]); }); outl.push(outl[0].clone());
    gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(outl), new THREE.LineBasicMaterial({ color: 0x1d4a6b })));
    gridGroup.visible = Rn.view === "blueprint";
    // distant hills scale with the lot
    var R0 = Math.max(bb.x1 - bb.x0, bb.z1 - bb.z0);
    hills.forEach(function (h, i) { var a = i / hills.length * 6.28 + 0.3, dd = R0 * 1.6 + 120; h.position.set(Math.cos(a) * dd, -18, Math.sin(a) * dd); });
    scene.fog.near = R0 * 2.2 + 120; scene.fog.far = R0 * 5 + 500;
    if (Rn.view === "blueprint") { scene.fog.near = 1e5; scene.fog.far = 1e5 + 1; }
    var sc = sun.shadow.camera, half = R0 * 0.75 + 10; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.far = half * 4; sc.updateProjectionMatrix();
  }
  Rn.syncLot = function (st) { buildLot(st); Rn.showFootprints(st, Rn.view === "blueprint" || st.settings.showFootprints); Rn.setSunFromNorth(st.lot.north); };
  Rn.lotBox = function (st) {
    var b = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    st.lot.pts.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.z0 = Math.min(b.z0, p[1]); b.z1 = Math.max(b.z1, p[1]); });
    return b;
  };

  // ---------- sync ----------
  Rn.sync = function (st, opts) {
    opts = opts || {}; Rn.colliders = null; Rn.lastSt = st;
    if (opts.lot !== false) buildLot(st);
    if (objGroup) scene.remove(objGroup);
    objGroup = new THREE.Group(); scene.add(objGroup); objMap = {};
    anim.birds = []; anim.plants = []; anim.quads = [];
    st.objects.forEach(function (o) {
      try { var g = Rn.buildItem(o); objGroup.add(g); objMap[o.id] = g; }
      catch (e) { console.error(e); }
    });
    Rn.syncPeople(st);
    Rn.showFootprints(st, Rn.view === "blueprint" || st.settings.showFootprints);
    Rn.setOutlines(Rn.outlines);
    Rn.applyInside();
  };
  Rn.rebuildObj = function (st, id) {
    Rn.lastSt = st;
    Rn.colliders = null;
    var o = Sim.getObj(st, id), old = objMap[id]; if (!o || !objGroup) return;
    if (old) { objGroup.remove(old); }
    try { var g = Rn.buildItem(o); objGroup.add(g); objMap[id] = g; g.traverse(function (c) { if (c.userData && c.userData.hull) c.visible = Rn.outlines; }); Rn.applyInside(); } catch (e) { console.error(e); }
  };
  Rn.syncPeople = function (st) {
    if (peopleGroup) scene.remove(peopleGroup);
    peopleGroup = new THREE.Group(); scene.add(peopleGroup); anim.people = [];
    var house = st.objects.find(function (o) { return o.type === "house"; });
    Life.allPeople(st).forEach(function (m, i) {
      var p = person(m); var hx = house ? house.x : 0, hz = house ? house.z + (S_dims(house).d / 2 + 6) : 0;
      p.position.set(hx - 6 + i * 3, 0, hz); p.userData.member = m.id; p.userData.target = null; p.userData.wait = 1 + i;
      if (m.pos) p.position.set(m.pos.x, 0, m.pos.z);
      peopleGroup.add(p); anim.people.push(p);
    });
    Rn._st = st;
  };
  // ---------- farm pets: the dog follows you, the cat wanders ----------
  var petGroup = null, pets = {};
  Rn.syncPets = function (st) {
    if (petGroup) scene.remove(petGroup); petGroup = new THREE.Group(); scene.add(petGroup); pets = {};
    var P = (st && st.pets) || {}, PD = D.pets || {};
    Object.keys(P).forEach(function (k) {
      var d = PD[k]; if (!d) return; var col = (d.colors[P[k].color] || d.colors[0])[1];
      AN["_" + k] = { kind: "quad", c: [col], s: k === "dog" ? 0.8 : 0.42, ears: k === "dog" };
      var g = animal("_" + k, 0); if (!g) return; var h = st.objects.find(function (o) { return o.type === "house"; });
      g.position.set(h ? h.x + 4 : 0, 0, h ? h.z + 10 : 0); g.userData.kind = k; g.userData.target = null; g.userData.wait = 0; petGroup.add(g); pets[k] = g;
    });
    Rn._petKey = Object.keys(P).join(",");
  };
  function movePets(st, dt, t) {
    if (!st || !st.pets) return; var key = Object.keys(st.pets).join(","); if (key !== Rn._petKey) Rn.syncPets(st);
    var me = st.mode === "career" && Life.person(st, st.controlled), mp = Rn.view === "fp" ? { x: cam.walk.x, z: cam.walk.z } : me && me.where !== "away" && me.pos ? me.pos : null;
    Object.keys(pets).forEach(function (k, i) {
      var g = pets[k], u = g.userData, tgt;
      if (k === "dog" && mp) { var ang = (Rn.view === "fp" ? cam.walk.yaw : 0) + 0.9; tgt = { x: mp.x + Math.sin(ang) * 5, z: mp.z + Math.cos(ang) * 5 }; }
      else { if (!u.target || u.wait > 0) { u.wait -= dt; if (u.wait <= 0 && !u.target) { var bb = Rn.lotBox(st); u.target = mp && Math.random() < 0.3 ? { x: mp.x + 3, z: mp.z + 3 } : { x: bb.x0 + 8 + Math.random() * (bb.x1 - bb.x0 - 16), z: bb.z0 + 8 + Math.random() * (bb.z1 - bb.z0 - 16) }; } }
        tgt = u.target; }
      if (!tgt) return; var dx = tgt.x - g.position.x, dz = tgt.z - g.position.z, d = Math.hypot(dx, dz);
      if (d > 120) { g.position.x = tgt.x; g.position.z = tgt.z; return; }
      if (d < 1.2) { if (k !== "dog") { u.target = null; u.wait = 3 + Math.random() * 8; } g.position.y = 0; return; }
      var sp = Math.min(d, (k === "dog" ? Math.max(6, d * 1.5) : 3.5) * dt); g.position.x += dx / d * sp; g.position.z += dz / d * sp; g.rotation.y = Math.atan2(dx, dz);
      g.position.y = Math.abs(Math.sin(t * (k === "dog" ? 12 : 9) + i)) * 0.15;
    });
  }
  Rn.petNear = function (x, z, r) { var best = null, bd = r || 5; Object.keys(pets).forEach(function (k) { var p = pets[k], d = Math.hypot(p.position.x - x, p.position.z - z); if (d < bd) { bd = d; best = k; } }); return best; };
  function S_dims(o) { return Sim.dims(o); }
  var fpGroup;
  Rn.showFootprints = function (st, on) {
    if (fpGroup) scene.remove(fpGroup);
    fpGroup = new THREE.Group(); scene.add(fpGroup); fpGroup.visible = on;
    st.objects.forEach(function (o) { var m = Sim.dims(o), f = frameRect(m.w, m.d, 0x1d4a6b, 0.25, 0.4); f.position.set(o.x, 0, o.z); fpGroup.add(f); });
  };
  Rn.setOutlines = function (on) { Rn.outlines = on; scene.traverse(function (c) { if (c.userData && c.userData.hull) c.visible = on; }); };

  // ---------- ghost & selection ----------
  Rn.setGhost = function (o, valid) {
    if (ghost) { scene.remove(ghost); ghost = null; }
    if (!o) return;
    var nb = anim.birds.length, np = anim.plants.length, nq = anim.quads.length;
    var g = Rn.buildItem(Object.assign({ id: "ghost" }, o));
    anim.birds.length = nb; anim.plants.length = np; anim.quads.length = nq;
    var gk = "g" + (valid ? 1 : 0), mat = matCache[gk] || (matCache[gk] = new THREE.MeshBasicMaterial({ color: valid ? 0x6fcf5a : 0xe04a3a, transparent: true, opacity: 0.45, depthWrite: false }));
    g.traverse(function (c) { if (c.isMesh) { if (c.userData.hull) c.visible = false; else { c.material = mat; c.castShadow = false; } } });
    var m = Sim.dims(o), f = frameRect(m.w, m.d, valid ? 0x2f8a2a : 0xc0302a, 0.3, 0.45);
    f.rotation.y = (o.rot || 0) * Math.PI / 180; // frame is in local space; undo item rotation since dims already rotated
    g.add(f);
    ghost = g; scene.add(ghost);
  };
  Rn.setSelected = function (st, id) {
    if (selFrame) { scene.remove(selFrame); selFrame = null; }
    var o = id && Sim.getObj(st, id); if (!o) return;
    var m = Sim.dims(o); selFrame = frameRect(m.w + 1, m.d + 1, 0xf2b630, 0.35, 0.5); selFrame.position.set(o.x, 0, o.z); scene.add(selFrame);
  };
  Rn.setHandles = function (st, on) {
    if (handleGroup) { scene.remove(handleGroup); handleGroup = null; }
    if (!on) return;
    handleGroup = new THREE.Group(); scene.add(handleGroup);
    st.lot.pts.forEach(function (p, i) {
      var h = new THREE.Mesh(G.cyl(1.4, 1.4, 0.6, 16), new THREE.MeshBasicMaterial({ color: 0xf2b630 })); h.position.set(p[0], 0.8, p[1]); h.userData.handle = i; handleGroup.add(h);
      var ring = new THREE.Mesh(G.tor(1.4, 0.18), new THREE.MeshBasicMaterial({ color: 0x2e2620 })); ring.rotation.x = Math.PI / 2; ring.position.set(p[0], 1.1, p[1]); handleGroup.add(ring);
    });
  };

  // house resize handles: one on each outside wall
  var houseHandles = null;
  Rn.setHouseHandles = function (st, on) {
    if (houseHandles) { scene.remove(houseHandles); houseHandles = null; }
    var h = on && Sim.house(st); if (!h) return;
    var f = Sim.footprint(h); houseHandles = new THREE.Group(); scene.add(houseHandles);
    [["x0", f.x0, (f.z0 + f.z1) / 2], ["x1", f.x1, (f.z0 + f.z1) / 2], ["z0", (f.x0 + f.x1) / 2, f.z0], ["z1", (f.x0 + f.x1) / 2, f.z1]].forEach(function (e) {
      var m = new THREE.Mesh(G.box(e[0][0] === "x" ? 1.2 : 4, 1.2, e[0][0] === "x" ? 4 : 1.2, 0.3), new THREE.MeshBasicMaterial({ color: 0x5f9fc8 })); m.position.set(e[1], 10, e[2]); m.userData.wallHandle = e[0]; houseHandles.add(m);
    });
  };
  Rn.pickHouseHandle = function (px, py) {
    if (!houseHandles) return null; setRay(px, py);
    var hits = ray.intersectObjects(houseHandles.children, false); if (hits.length) return hits[0].object.userData.wallHandle;
    var g = Rn.groundAt(px, py), best = null, bd = 3; if (!g) return null;
    houseHandles.children.forEach(function (m) { var d = Math.hypot(m.position.x - g.x, m.position.z - g.z); if (d < bd) { bd = d; best = m.userData.wallHandle; } });
    return best;
  };

  // preview while drawing a wall
  var wallPrev = null;
  Rn.setWallPreview = function (a, b, ok) {
    if (wallPrev) { scene.remove(wallPrev); wallPrev = null; } if (!a || !b) return;
    var horiz = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z), len = Math.max(0.5, horiz ? Math.abs(b.x - a.x) : Math.abs(b.z - a.z));
    wallPrev = new THREE.Mesh(G.box(horiz ? len : 0.5, 5, horiz ? 0.5 : len, 0), new THREE.MeshBasicMaterial({ color: ok ? 0x6fcf5a : 0xe04a3a, transparent: true, opacity: 0.6 }));
    wallPrev.position.set(horiz ? (a.x + b.x) / 2 : a.x, 2.5, horiz ? a.z : (a.z + b.z) / 2); scene.add(wallPrev);
  };

  // ---------- picking ----------
  var ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function activeCam() { return Rn.view === "blueprint" ? cam.ortho : Rn.view === "fp" ? cam.fp : cam.persp; }
  Rn.activeCam = activeCam;
  function setRay(px, py) { var r = canvas.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, activeCam()); }
  Rn.groundAt = function (px, py) {
    setRay(px, py); var o = ray.ray.origin, d = ray.ray.direction; if (Math.abs(d.y) < 1e-6) return null;
    var t = -o.y / d.y; if (t < 0) return null; return { x: o.x + d.x * t, z: o.z + d.z * t };
  };
  Rn.pickObject = function (px, py) {
    setRay(px, py); if (!objGroup) return null;
    var hits = ray.intersectObjects(objGroup.children, true);
    for (var i = 0; i < hits.length; i++) { var n = hits[i].object; if (n.userData.hull || !shown(n)) continue; while (n && !n.userData.objId) n = n.parent; if (n) return n.userData.objId; }
    return null;
  };
  // the raycaster also hits hidden things (like the roof in the Inside view), so skip anything hidden
  function shown(n) { while (n) { if (!n.visible) return false; n = n.parent; } return true; }
  Rn.pickHandle = function (px, py) {
    if (!handleGroup) return -1; setRay(px, py);
    var hits = ray.intersectObjects(handleGroup.children, false);
    for (var i = 0; i < hits.length; i++) if (hits[i].object.userData.handle != null) return hits[i].object.userData.handle;
    var gpt = Rn.groundAt(px, py); if (!gpt) return -1;
    var best = -1, bd = 4; Rn._st.lot.pts.forEach(function (p, i) { var dd = Math.hypot(p[0] - gpt.x, p[1] - gpt.z); if (dd < bd) { bd = dd; best = i; } });
    return best;
  };
  Rn.project = function (x, y, z) {
    var v = new THREE.Vector3(x, y, z).project(activeCam()); if (v.z > 1) return null;
    var r = canvas.getBoundingClientRect(); return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height };
  };

  // ---------- cameras ----------
  Rn.fitView = function (st) {
    var bb = Rn.lotBox(st), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2, sz = Math.max(bb.x1 - bb.x0, bb.z1 - bb.z0);
    cam.orbit.tx = cx; cam.orbit.tz = cz; cam.orbit.dist = sz * 1.45 + 30;
    cam.plan.tx = cx; cam.plan.tz = cz; cam.plan.zoom = 1;
    var house = st.objects.find(function (o) { return o.type === "house"; });
    if (house) { cam.walk.x = house.x + 10; cam.walk.z = house.z - Sim.dims(house).d / 2 - 10; cam.walk.yaw = Math.PI; }
    Rn._fitSize = sz;
  };
  function placeCams() {
    var w = canvas.clientWidth, h = canvas.clientHeight, a = w / Math.max(1, h);
    var o = cam.orbit;
    cam.persp.aspect = a; cam.persp.updateProjectionMatrix();
    cam.persp.position.set(o.tx + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist, Math.sin(o.pitch) * o.dist, o.tz + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist);
    cam.persp.lookAt(o.tx, 2, o.tz);
    var half = ((Rn._fitSize || 100) * 0.62) / cam.plan.zoom; var hw = Math.max(half * a, half), hh = hw / a;
    if (hh < half) { hh = half; hw = half * a; }
    cam.ortho.left = -hw; cam.ortho.right = hw; cam.ortho.top = hh; cam.ortho.bottom = -hh; cam.ortho.updateProjectionMatrix();
    cam.ortho.position.set(cam.plan.tx, 200, cam.plan.tz); cam.ortho.up.set(0, 0, -1); cam.ortho.lookAt(cam.plan.tx, 0, cam.plan.tz);
    var wk = cam.walk; cam.fp.aspect = a; cam.fp.updateProjectionMatrix();
    if (cam.fp.fov !== Rn.fov) { cam.fp.fov = Rn.fov; cam.fp.updateProjectionMatrix(); }
    var ey = 5.5 + Rn.jumpY + (Rn.bobY || 0);
    cam.fp.position.set(wk.x, ey, wk.z);
    cam.fp.lookAt(wk.x + Math.sin(wk.yaw) * Math.cos(wk.pitch), ey + Math.sin(wk.pitch), wk.z + Math.cos(wk.yaw) * Math.cos(wk.pitch));
  }
  Rn.orbitBy = function (dx, dy) { cam.orbit.yaw -= dx * 0.008; cam.orbit.pitch = Math.max(0.18, Math.min(1.45, cam.orbit.pitch + dy * 0.005)); };
  Rn.panBy = function (dx, dy) {
    if (Rn.view === "blueprint") { var s = (cam.ortho.right - cam.ortho.left) / canvas.clientWidth; cam.plan.tx -= dx * s; cam.plan.tz -= dy * s; }
    else { var k = cam.orbit.dist * 2 * Math.tan(16 * Math.PI / 180) / Math.max(1, canvas.clientHeight), y = cam.orbit.yaw; cam.orbit.tx -= (Math.cos(y) * dx + Math.sin(y) * dy) * k; cam.orbit.tz -= (-Math.sin(y) * dx + Math.cos(y) * dy) * k; }
  };
  Rn.zoomBy = function (f) {
    if (Rn.view === "blueprint") cam.plan.zoom = Math.max(0.4, Math.min(8, cam.plan.zoom * f));
    else cam.orbit.dist = Math.max(15, Math.min((Rn._fitSize || 100) * 4 + 100, cam.orbit.dist / f));
  };
  Rn.updateCams = function () { placeCams(); };
  // zoom keeping the ground point under (px,py) fixed on screen
  Rn.zoomAt = function (px, py, f) {
    if (Rn.view === "fp") return;
    placeCams(); var g0 = Rn.groundAt(px, py);
    Rn.zoomBy(f); placeCams();
    var g1 = Rn.groundAt(px, py);
    if (g0 && g1) { if (Rn.view === "blueprint") { cam.plan.tx += g0.x - g1.x; cam.plan.tz += g0.z - g1.z; } else { cam.orbit.tx += g0.x - g1.x; cam.orbit.tz += g0.z - g1.z; } }
    cam.fly = null;
  };
  Rn.rotateBy = function (a) { cam.orbit.yaw += a; };
  Rn.turnBy = function (a) { cam.walk.yaw += a; };
  Rn.focusOn = function (x, z, closeDist) {
    if (Rn.view === "blueprint") { cam.plan.tx = x; cam.plan.tz = z; cam.plan.zoom = Math.max(cam.plan.zoom, 2.2); return; }
    var target = { tx: x, tz: z, dist: closeDist || Math.max(35, Math.min(cam.orbit.dist, 70)) };
    if (Rn.reduceMotion) { cam.orbit.tx = target.tx; cam.orbit.tz = target.tz; cam.orbit.dist = target.dist; cam.fly = null; } else cam.fly = target;
  };
  Rn.lookBy = function (dx, dy) { cam.walk.yaw -= dx * 0.005; cam.walk.pitch = Math.max(-1.2, Math.min(1.0, cam.walk.pitch - dy * 0.004)); };
  Rn.colliders = null;
  Rn.walk = function (fwd, side, dt, st, speed) {
    var wk = cam.walk, sp = (speed || 12) * dt, mx = (Math.sin(wk.yaw) * fwd - Math.cos(wk.yaw) * side) * sp, mz = (Math.cos(wk.yaw) * fwd + Math.sin(wk.yaw) * side) * sp;
    if (Sim.colliders) { if (!Rn.colliders) Rn.colliders = Sim.colliders(st); var res = Sim.moveCircle(st, Rn.colliders, wk.x, wk.z, mx, mz, 0.8, Rn.jumpY), bb0 = Rn.lotBox(st); wk.x = Math.max(bb0.x0 - 60, Math.min(bb0.x1 + 60, res.x)); wk.z = Math.max(bb0.z0 - 60, Math.min(bb0.z1 + 60, res.z)); Rn.groundH = res.ground; return; }
    var nx = wk.x + mx, nz = wk.z + mz;
    var bb = Rn.lotBox(st); wk.x = Math.max(bb.x0 - 30, Math.min(bb.x1 + 30, nx)); wk.z = Math.max(bb.z0 - 30, Math.min(bb.z1 + 30, nz));
  };
  Rn.fpAttach = function (o) { if (!cam.fp.parent) scene.add(cam.fp); cam.fp.add(o); };
  Rn.compassAngle = function (st) { // clockwise screen angle of the north arrow
    var N = (st.lot.north || 0) * Math.PI / 180, nx = Math.sin(N), nz = -Math.cos(N), fx, fz;
    if (Rn.view === "blueprint") { fx = 0; fz = -1; }
    else if (Rn.view === "fp") { fx = Math.sin(cam.walk.yaw); fz = Math.cos(cam.walk.yaw); }
    else { fx = -Math.sin(cam.orbit.yaw); fz = -Math.cos(cam.orbit.yaw); }
    var rx = -fz, rz = fx;
    return Math.atan2(nx * rx + nz * rz, nx * fx + nz * fz);
  };

  Rn.setView = function (v) {
    Rn.view = v;
    var bp = v === "blueprint";
    if (gridGroup) gridGroup.visible = bp;
    scene.background.set(bp ? 0xe9f2f6 : 0xeee3c6);
    scene.fog.color.set(bp ? 0xe9f2f6 : 0xeee3c6);
    if (bp) { scene.fog.near = 1e5; scene.fog.far = 1e5 + 1; } else if (Rn._st) buildLot(Rn._st);
    hemi.intensity = bp ? 0.95 : 0.48; sun.intensity = bp ? 0.25 : 0.7;
    hills.forEach(function (h) { h.visible = !bp; }); if (groundMesh) groundMesh.material = bp ? T(0xdde9e0) : T(0xaec384);
    if (fpGroup) fpGroup.visible = bp || (Rn._st && Rn._st.settings.showFootprints);
    if (peopleGroup) peopleGroup.visible = v !== "fp" || (Rn._st && Rn._st.mode === "career");
    Rn.applyInside();
  };
  Rn.setSunFromNorth = function (north) {
    var a = (north || 0) * Math.PI / 180 + Math.PI * 0.85; // afternoon sun from the south-west relative to north
    var r = 140; sun.position.set(Math.sin(a) * r * 0.6, 160, Math.cos(a) * r * 0.6 + 40);
  };

  // ---------- time of day and weather ----------
  var rain = null, rainOn = false, cNight = new THREE.Color(0x27304a), cDay = new THREE.Color(0xeee3c6), cGold = new THREE.Color(0xf2c49a), cRain = new THREE.Color(0xb8bec4), tmpC = new THREE.Color();
  Rn.setTime = function (min, doy, weather, north, rm) {
    if (Rn.view === "blueprint") return;
    var dayLen = Life.dayLength(doy), rise = 12.5 - dayLen / 2, set = 12.5 + dayLen / 2, h = min / 60;
    var dayF = Math.max(0, Math.min(1, (h - (rise - 0.75)) / 1.5)) * Math.max(0, Math.min(1, ((set + 0.75) - h) / 1.5));
    var e = (h > rise && h < set) ? Math.sin(Math.PI * (h - rise) / dayLen) : 0, az = Math.max(0, Math.min(Math.PI, Math.PI * (h - rise) / dayLen));
    var gold = dayF * Math.max(0, 1 - e * 3.5);
    tmpC.copy(cDay).lerp(cGold, gold); var bg = cNight.clone().lerp(tmpC, dayF);
    var wet = weather && weather.rain; if (wet) bg.lerp(cRain, 0.35 * dayF + 0.1);
    scene.background.copy(bg); scene.fog.color.copy(bg);
    hemi.intensity = (0.16 + 0.32 * dayF) * (wet ? 0.8 : 1);
    sun.intensity = (0.08 + 0.62 * Math.min(1, e * 2.5)) * (wet ? 0.6 : 1);
    sun.color.setHex(0xfff0d0).lerp(cGold, gold * 0.7); if (dayF < 0.3) sun.color.setHex(0x9fb2e0);
    var N = (north || 0) * Math.PI / 180, ex = Math.cos(N), ez = Math.sin(N), sx = -Math.sin(N), sz = Math.cos(N);
    var cx = cam.orbit.tx, cz = cam.orbit.tz;
    if (e > 0) sun.position.set(cx + (ex * Math.cos(az) + sx * Math.sin(az) * 0.5) * 150, 25 + e * 170, cz + (ez * Math.cos(az) + sz * Math.sin(az) * 0.5) * 150);
    else sun.position.set(cx - 60, 160, cz + 40);
    sun.target.position.set(cx, 0, cz);
    var win = matCache["t" + 0x9cc4d6]; if (win) { win.emissive.setHex(0xffc860); win.emissiveIntensity = (1 - dayF) * 0.85; }
    // rain or snow
    var want = wet && !rm;
    if (want && !rain) {
      var n = 900, pos = new Float32Array(n * 3); for (var i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 160; pos[i * 3 + 1] = Math.random() * 60; pos[i * 3 + 2] = (Math.random() - 0.5) * 160; }
      var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      rain = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xdfe8f0, size: 0.35, transparent: true, opacity: 0.7 })); scene.add(rain);
    }
    if (rain) { rain.visible = want; if (want) { var snow = weather.snow; rain.material.size = snow ? 0.6 : 0.35; rain.material.color.setHex(snow ? 0xffffff : 0xcfdae6); var ctr = Rn.view === "fp" ? { x: cam.walk.x, z: cam.walk.z } : { x: cam.orbit.tx, z: cam.orbit.tz }; rain.position.set(ctr.x, 0, ctr.z); var arr = rain.geometry.attributes.position.array, fall = snow ? 0.15 : 1.2; for (var j = 1; j < arr.length; j += 3) { arr[j] -= fall; if (arr[j] < 0) arr[j] += 60; } rain.geometry.attributes.position.needsUpdate = true; } }
  };
  Rn.resetTime = function () { if (rain) rain.visible = false; var win = matCache["t" + 0x9cc4d6]; if (win) win.emissiveIntensity = 0; Rn.setView(Rn.view); Rn.setSunFromNorth(Rn._st ? Rn._st.lot.north : 0); };
  Rn.follow = null;
  Rn.inside = false;
  Rn.applyInside = function () {
    var cut = Rn.inside && Rn.view !== "fp";
    if (!objGroup) return;
    objGroup.traverse(function (c) {
      var u = c.userData; if (!u) return;
      if (u.roof) c.visible = !cut;
      if (u.lamp) c.visible = cut || Rn.view === "fp";
      if (u.onWall) c.visible = !cut;
      if (u.wall) { c.scale.y = cut ? 0.3 : 1; c.position.y = (u.baseY || 0) * (cut ? 0.3 : 1); }
    });
  };

  // ---------- init ----------
  Rn.init = function (cv) {
    canvas = cv;
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    var mobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 2));
    renderer.shadowMap.enabled = true;
    scene = new THREE.Scene(); Rn.scene = scene;
    scene.background = new THREE.Color(0xeee3c6); scene.fog = new THREE.Fog(0xeee3c6, 300, 900);
    gradMap = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.LuminanceFormat);
    gradMap.minFilter = gradMap.magFilter = THREE.NearestFilter; gradMap.generateMipmaps = false; gradMap.needsUpdate = true;
    ink = new THREE.MeshBasicMaterial({ color: 0x2e2620, side: THREE.BackSide });
    hemi = new THREE.HemisphereLight(0xfff6e6, 0x9a8a6a, 0.48); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0d0, 0.7); sun.castShadow = true; sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    sun.shadow.bias = -0.0008; scene.add(sun); scene.add(sun.target);
    Rn.setSunFromNorth(0);
    groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), T(0xaec384)); groundMesh.rotation.x = -Math.PI / 2; groundMesh.receiveShadow = true; scene.add(groundMesh);
    hashSeed("hills");
    for (var i = 0; i < 10; i++) { var h = new THREE.Mesh(G.sph(50 + rnd() * 30, 14), T(i % 2 ? 0x9db87a : 0xa8c287)); h.scale.y = 0.5; scene.add(h); hills.push(h); }
    cam.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
    cam.persp = new THREE.PerspectiveCamera(32, 1, 1, 5000);
    cam.fp = new THREE.PerspectiveCamera(64, 1, 0.1, 5000);
    Rn.resize();
  };
  Rn.resize = function () {
    if (!renderer) return;
    var w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false);
  };

  // ---------- frame ----------
  var t0 = performance.now(), fps = 60, acc = 0, frames = 0;
  Rn.stats = function () { var i = renderer.info; return { fps: Math.round(fps), calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries }; };
  function movePeople(st, dt, t, still) {
    if (st.mode === "career") {
      anim.people.forEach(function (p, i) {
        var m = Life.person(st, p.userData.member); if (!m || !m.pos) return;
        var hideMe = Rn.view === "fp" && st.controlled === m.id;
        p.visible = m.where === "out" && !hideMe;
        var dx = m.pos.x - p.position.x, dz = m.pos.z - p.position.z, d = Math.hypot(dx, dz);
        if (d > 60) { p.position.x = m.pos.x; p.position.z = m.pos.z; }
        else { var k = Math.min(1, dt * 6); p.position.x += dx * k; p.position.z += dz * k; }
        if (d > 0.3) p.rotation.y = Math.atan2(dx, dz);
        var walking = d > 0.4, sw = (!still && walking) ? Math.sin(t * 9 + i) * 0.5 : 0;
        p.userData.legs[0].rotation.x = sw; p.userData.legs[1].rotation.x = -sw;
        p.position.y = (!still && m.doing) ? -Math.abs(Math.sin(t * 4 + i)) * 0.6 : 0;
      });
      if (Rn.follow) { var fm = anim.people.find(function (p) { return p.userData.member === Rn.follow; }); if (fm && fm.visible) { cam.orbit.tx += (fm.position.x - cam.orbit.tx) * Math.min(1, dt * 3); cam.orbit.tz += (fm.position.z - cam.orbit.tz) * Math.min(1, dt * 3); if (Rn.view === "blueprint") { cam.plan.tx = fm.position.x; cam.plan.tz = fm.position.z; } } }
      return;
    }
    anim.people.forEach(function (p, i) {
      var u = p.userData;
      if (!u.target) { u.wait -= dt; if (u.wait <= 0) { var bb = Rn.lotBox(st), tries = 0, x, z; do { x = bb.x0 + 5 + Math.random() * (bb.x1 - bb.x0 - 10); z = bb.z0 + 5 + Math.random() * (bb.z1 - bb.z0 - 10); tries++; } while (!Sim.pointInPoly(x, z, st.lot.pts) && tries < 10); u.target = { x: x, z: z }; } u.legs[0].rotation.x = u.legs[1].rotation.x = 0; return; }
      var dx = u.target.x - p.position.x, dz = u.target.z - p.position.z, dd = Math.hypot(dx, dz);
      if (dd < 0.5) { u.target = null; u.wait = 2 + Math.random() * 5; return; }
      var sp = 3.2 * dt; p.position.x += dx / dd * sp; p.position.z += dz / dd * sp; p.rotation.y = Math.atan2(dx, dz);
      var sw = still ? 0 : Math.sin(t * 8 + i) * 0.45; u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
    });
  }
  // ---------- things that show work is happening ----------
  var busy = {}, puffs = [], van = null, vanT = 0;
  Rn.setBusy = function (ids) { Object.keys(busy).forEach(function (id) { var g = objMap[id]; if (g && g.userData.baseX != null) { g.position.x = g.userData.baseX; g.userData.baseX = null; } }); busy = {}; (ids || []).forEach(function (id) { busy[id] = true; }); };
  function animateBusy(dt, t) {
    Object.keys(busy).forEach(function (id) {
      var g = objMap[id]; if (!g) return;
      g.traverse(function (m) {
        if (m.userData.spin) m.rotation.y += dt * 14;
        if (m.userData.vent && Math.random() < dt * 3) { var wp = new THREE.Vector3(); m.getWorldPosition(wp); var pf = new THREE.Mesh(G.sph(0.35, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); pf.position.copy(wp); pf.position.y += 1.2; pf.userData.life = 0; scene.add(pf); puffs.push(pf); }
      });
      if (g.userData.baseX == null) g.userData.baseX = g.position.x; g.position.x = g.userData.baseX + Math.sin(t * 40) * 0.03; // a little rattle
    });
    puffs = puffs.filter(function (p) { p.userData.life += dt; p.position.y += dt * 2.2; p.position.x += dt * 0.6; p.scale.multiplyScalar(1 + dt * 0.8); p.material.opacity = Math.max(0, 0.7 - p.userData.life * 0.45); if (p.userData.life > 1.6) { scene.remove(p); return false; } return true; });
  }
  // the mobile processor's van: drives up to the gate on its day, waits, and leaves
  function buildVan() {
    var g = new THREE.Group();
    P(g, G.box(6, 3.2, 3, 0.25), 0xf4f1ea, 0, 2, 0); P(g, G.box(2.2, 2.2, 2.9, 0.2), 0xf4f1ea, 3.8, 1.5, 0);
    P(g, G.box(1.2, 1, 2.92, 0.05), 0x8fb8cc, 4.4, 2.1, 0, { ol: false }); P(g, G.box(6.02, 0.5, 3.02, 0), 0x3f7a4a, 0, 2.6, 0, { ol: false });
    [-2, 2.6].forEach(function (x) { [-1.4, 1.4].forEach(function (z) { P(g, G.cyl(0.6, 0.6, 0.4, 10), 0x2b2b2b, x, 0.6, z, { rx: Math.PI / 2 }); }); });
    return g;
  }
  function animateVan(dt, st) {
    var want = !!(st && st.van && (st.van.day === st.time.day) && st.time.min >= 500 && (!st.van.gone || st.time.min < (st.van.leftMin || 540) + 90));
    if (want && !van) { van = buildVan(); scene.add(van); vanT = 0; }
    if (!want && van) { vanT -= dt * 0.5; if (vanT <= 0) { scene.remove(van); van = null; return; } }
    if (!van) return; if (want) vanT = Math.min(1, vanT + dt * 0.4);
    var bb = Rn.lotBox(st), gx = (bb.x0 + bb.x1) / 2, gz = bb.z1 + 6, e = 1 - Math.pow(1 - vanT, 3);
    van.position.set(gx - 70 * (1 - e), 0, gz); van.rotation.y = 0;
  }
  Rn.vanVisible = function () { return !!van; };
  Rn.frame = function (dt, st) {
    var t = performance.now() / 1000;
    frames++; acc += dt; if (acc > 0.5) { fps = frames / acc; frames = 0; acc = 0; }
    if (cam.fly) { var fl = cam.fly, o = cam.orbit, k = Math.min(1, dt * 6); o.tx += (fl.tx - o.tx) * k; o.tz += (fl.tz - o.tz) * k; o.dist += (fl.dist - o.dist) * k; if (Math.abs(fl.tx - o.tx) + Math.abs(fl.tz - o.tz) + Math.abs(fl.dist - o.dist) < 0.3) cam.fly = null; }
    if (Rn.reduceMotion) { placeCams(); if (st) movePeople(st, dt, t, true); renderer.render(scene, activeCam()); return; }
    anim.birds.forEach(function (b, i) { var h = b.userData.head; if (!h) return; var p = Math.max(0, Math.sin(t * 2.2 + i * 1.7)); h.position.y = b.userData.headY - p * 0.4; h.position.z = b.userData.headZ + p * 0.2; });
    anim.quads.forEach(function (q, i) { q.rotation.y += Math.sin(t * 0.3 + i) * 0.002; });
    animateBusy(dt, t); animateVan(dt, st);
    anim.plants.forEach(function (p, i) { p.rotation.z = Math.sin(t * 1.3 + i) * 0.035; });
    if (st) movePeople(st, dt, t, false);
    if (st) movePets(st, dt, t);
    placeCams();
    renderer.render(scene, activeCam());
  };
  return Rn;
})();
