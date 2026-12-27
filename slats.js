/* AMARIOWORKS slat wall designer: every slat is cut to its own curve. Inches; x to the right, y up, z out from the wall. */
(function () {
  "use strict";
  const Site = window.Site, esc = Site.esc;
  const $ = (id) => el && el.querySelector("#" + id);
  const r1 = (v) => Math.round(v * 100) / 100, inch = (v) => r1(v) + "″", TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (q) => { q = clamp(q, 0, 1); return q * q * (3 - 2 * q); };
  const FINISH = {
    oak: { label: "White oak", color: "#c6a275", tex: "oak" }, walnut: { label: "Walnut", color: "#6b4630", tex: "walnut" }, maple: { label: "Maple", color: "#e2c9a2", tex: "maple" }, cherry: { label: "Cherry", color: "#a1603b", tex: "cherry" }, ash: { label: "Ash", color: "#d8c3a0", tex: "ash" },
    black: { label: "Black", color: "#26241f" }, white: { label: "White paint", color: "#eeebe4" }, green: { label: "Green paint", color: "#5f7062" }, navy: { label: "Navy paint", color: "#2f3e52" },
  };
  const BACK = { black: { label: "Black", color: "#161514" }, match: { label: "Same as slats" }, white: { label: "White", color: "#e6e2d9" }, none: { label: "No back panel" } };
  const PATTERNS = {
    waves:  { label: "Rolling waves", p: ["L", "C", "swing", "angle", "shift"] },
    dunes:  { label: "Dunes", p: ["L", "angle", "shift"] },
    ripple: { label: "Ripple", p: ["L", "cx", "cy", "shift"] },
    hills:  { label: "Hills", p: ["L", "angle", "shift"] },
    peaks:  { label: "Peaks", p: ["L", "angle", "shift"] },
    custom: { label: "Shape it yourself", p: [] },
    flat:   { label: "Straight", p: [] },
  };
  const PARAMS = {
    L: ["Wave length (in)", 12, 240, 1], C: ["Side-to-side wave (in)", 24, 400, 1], swing: ["Sway (%)", 0, 100, 5], angle: ["Angle (degrees)", -90, 90, 5], shift: ["Slide the wave (%)", 0, 100, 5], cx: ["Center, across (%)", 0, 100, 5], cy: ["Center, up (%)", 0, 100, 5],
  };
  const ITEMS = {
    tv: { label: "TV", w: 56.7, h: 31.9, mode: "cut" }, fireplace: { label: "Fireplace", w: 50, h: 20, mode: "cut" }, shelf: { label: "Shelf", w: 48, h: 2, mode: "flat" }, cabinet: { label: "Cabinet", w: 72, h: 18, mode: "cut" },
    window: { label: "Window", w: 36, h: 48, mode: "cut" }, door: { label: "Door", w: 36, h: 80, mode: "cut" }, outlet: { label: "Outlet", w: 3, h: 4.75, mode: "cut" }, other: { label: "Something else", w: 24, h: 24, mode: "cut" },
  };
  const TVS = [32, 43, 50, 55, 65, 75, 77, 85, 98];
  const tvDims = (d) => ({ w: r1(d * 0.8716), h: r1(d * 0.4903) });
  const S = {
    W: 120, H: 96, dir: "v", t: 0.75, gap: 0.75, min: 1.5, max: 6, pattern: "waves", L: 80, C: 150, swing: 40, angle: 0, shift: 20, cx: 50, cy: 50, calm: 14, clear: 1,
    finish: "oak", back: "black",
    items: [{ type: "tv", size: 65, ...tvDims(65), x: 0, y: 40, mode: "cut", name: "" }], form: { name: "", email: "", phone: "", notes: "" },
  };
  S.items[0].x = r1((S.W - S.items[0].w) / 2);
  S.models = [];                     // imported 3D shapes: { name, tri, w, x, y, depth, sink, soft, yaw, pitch, roll, up }
  S.items[0].auto = true; S.open = "i0";
  // a hand-shaped wall: a net of depths, floor to ceiling (rows) and left to right (columns), 0 = shallowest, 1 = deepest
  const ROWS = 9, COLS = 13; S.net = Array.from({ length: ROWS }, () => Array(COLS).fill(0.5));
  S.mode = "3d"; S.at = { top: -1, side: -1 };          // which height (or place across) the top and side views edit; -1 = the whole wall
  let el = null, R = {}, ro = null, timer = 0, stats = null, drag = null;

  /* ---------- 3D models: read the file, look at it from the front, keep how far each spot sticks out ---------- */
  function readSTL(buf) {
    const dv = new DataView(buf), n = buf.byteLength > 84 ? dv.getUint32(80, true) : 0;
    if (n && 84 + n * 50 <= buf.byteLength && (84 + n * 50 === buf.byteLength || !/^\s*solid/.test(new TextDecoder().decode(buf.slice(0, 80))))) {
      const o = new Float32Array(n * 9); for (let i = 0, p = 84; i < n; i++, p += 50) for (let k = 0; k < 9; k++) o[i * 9 + k] = dv.getFloat32(p + 12 + k * 4, true); return o;
    }
    const o = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, t = new TextDecoder().decode(buf); let m; while ((m = re.exec(t))) o.push(+m[1], +m[2], +m[3]); return new Float32Array(o);
  }
  function readOBJ(buf) {
    const v = [], o = []; for (const line of new TextDecoder().decode(buf).split("\n")) {
      if (line.startsWith("v ")) { const p = line.trim().split(/\s+/); v.push([+p[1], +p[2], +p[3]]); }
      else if (line.startsWith("f ")) { const f = line.trim().split(/\s+/).slice(1).map((q) => { const i = parseInt(q); return v[i < 0 ? v.length + i : i - 1]; }); for (let i = 2; i < f.length; i++) if (f[0] && f[i - 1] && f[i]) o.push(...f[0], ...f[i - 1], ...f[i]); }
    } return new Float32Array(o);
  }
  function readGLB(buf) {
    const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("That GLB file couldn't be read.");
    const jl = dv.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), base = 20 + jl + 8, o = [];
    if ((g.extensionsRequired || []).some((e) => /draco|meshopt/i.test(e))) throw new Error("That GLB file is compressed. Save it as STL and try again.");
    const read = (i, size) => { const a = g.accessors[i], b = g.bufferViews[a.bufferView], T = { 5121: ["getUint8", 1], 5123: ["getUint16", 2], 5125: ["getUint32", 4], 5126: ["getFloat32", 4] }[a.componentType], st = b.byteStride || size * T[1], s0 = base + (b.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * size); for (let n = 0; n < a.count; n++) for (let k = 0; k < size; k++) out[n * size + k] = dv[T[0]](s0 + n * st + k * T[1], true); return out; };
    const walk = (i, up) => {
      const n = g.nodes[i], m = new THREE.Matrix4(); if (n.matrix) m.fromArray(n.matrix); else m.compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))); m.premultiply(up);
      if (n.mesh != null) for (const p of g.meshes[n.mesh].primitives) { if (p.mode != null && p.mode !== 4) continue; const v = read(p.attributes.POSITION, 3), id = p.indices != null ? read(p.indices, 1) : v.map((_, k) => k).slice(0, v.length / 3), q = new THREE.Vector3(); for (const k of id) { q.set(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]).applyMatrix4(m); o.push(q.x, q.y, q.z); } }
      (n.children || []).forEach((c) => walk(c, m));
    };
    const sc = g.scenes && g.scenes[g.scene || 0]; (sc ? sc.nodes : g.nodes.map((_, i) => i)).forEach((i) => walk(i, new THREE.Matrix4())); return new Float32Array(o);
  }
  function unpack(b64) { const t = atob(b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); const dv = new DataView(u.buffer), nv = dv.getUint32(0, true), f0 = 4 + nv * 6, n = (u.length - f0) / 2, o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = dv.getUint16(f0 + i * 2, true); for (let c = 0; c < 3; c++) o[i * 3 + c] = dv.getUint16(4 + k * 6 + c * 2, true); } return o; }
  const GRID = 380;
  function scan(m) {   // orthographic view from the front onto a grid; the nearest surface wins
    const rad = Math.PI / 180, M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(m.pitch * rad, m.yaw * rad, m.roll * rad, "ZXY")); if (m.up === "z") M.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    const e = M.elements, t = m.tri, n = t.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n); let a0 = 1e30, a1 = -1e30, b0 = 1e30, b1 = -1e30, c0 = 1e30, c1 = -1e30;
    for (let i = 0; i < n; i++) { const x = t[i * 3], y = t[i * 3 + 1], z = t[i * 3 + 2], p = X[i] = e[0] * x + e[4] * y + e[8] * z, q = Y[i] = e[1] * x + e[5] * y + e[9] * z, w = Z[i] = e[2] * x + e[6] * y + e[10] * z; if (p < a0) a0 = p; if (p > a1) a1 = p; if (q < b0) b0 = q; if (q > b1) b1 = q; if (w < c0) c0 = w; if (w > c1) c1 = w; }
    const cell = Math.max(a1 - a0, b1 - b0) / GRID || 1, nx = Math.max(2, Math.ceil((a1 - a0) / cell) + 1), ny = Math.max(2, Math.ceil((b1 - b0) / cell) + 1), H = new Float32Array(nx * ny).fill(-1), dz = c1 - c0 || 1;
    for (let i = 0; i < n; i++) { X[i] = (X[i] - a0) / cell; Y[i] = (Y[i] - b0) / cell; Z[i] = (Z[i] - c0) / dz; const k = Math.round(Y[i]) * nx + Math.round(X[i]); if (Z[i] > H[k]) H[k] = Z[i]; }
    for (let i = 0; i < n; i += 3) {
      const x0 = X[i], y0 = Y[i], x1 = X[i + 1], y1 = Y[i + 1], x2 = X[i + 2], y2 = Y[i + 2], D = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(D) < 1e-9) continue;
      const l = Math.ceil(Math.min(x0, x1, x2)), h = Math.floor(Math.max(x0, x1, x2)), p = Math.ceil(Math.min(y0, y1, y2)), q = Math.floor(Math.max(y0, y1, y2));
      for (let y = p; y <= q; y++) for (let x = l; x <= h; x++) { const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / D, b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / D, c = 1 - a - b; if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue; const z = a * Z[i] + b * Z[i + 1] + c * Z[i + 2], k = y * nx + x; if (z > H[k]) H[k] = z; }
    }
    m.scan = { H, nx, ny, ar: (b1 - b0) / (a1 - a0 || 1), deep: dz / Math.max(1e-9, a1 - a0) }; shape(m);
  }
  function blur(a, nx, ny, r) { const o = new Float32Array(a.length), t = new Float32Array(a.length), w = 2 * r + 1; for (let y = 0; y < ny; y++) { let s = 0; for (let x = -r; x < nx + r; x++) { if (x + r < nx) s += a[y * nx + x + r]; if (x - r - 1 >= 0) s -= a[y * nx + x - r - 1]; if (x >= 0 && x < nx) t[y * nx + x] = s / w; } } for (let x = 0; x < nx; x++) { let s = 0; for (let y = -r; y < ny + r; y++) { if (y + r < ny) s += t[(y + r) * nx + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * nx + x]; if (y >= 0 && y < ny) o[y * nx + x] = s / w; } } return o; }
  function shape(m) {   // cut the back off, soften, and note the area it covers
    const { H, nx, ny } = m.scan, pad = 14, W = nx + 2 * pad, h = ny + 2 * pad, k = m.sink / 100; let E = new Float32Array(W * h), C = new Float32Array(W * h);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const v = H[y * nx + x], q = (y + pad) * W + x + pad; if (v > k) { E[q] = (v - k) / (1 - k); C[q] = 1; } }
    const r = Math.round(m.soft); if (r > 0) { E = blur(E, W, h, r); E = blur(E, W, h, r); } C = blur(blur(C, W, h, 4), W, h, 4); Object.assign(m, { E, C, gw: W, gh: h, gn: nx, pad });
  }
  function modelAt(m, x, y, F) { const s = m.gn / m.w, u = (x - m.x) * s + m.gw / 2, v = (y - m.y) * s + m.gh / 2, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= m.gw - 1 || j >= m.gh - 1) return 0; const a = u - i, b = v - j, k = j * m.gw + i; return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + m.gw] * (1 - a) + F[k + m.gw + 1] * a) * b; }
  const modelH = (m) => m.w * m.scan.ar;
  /* where things go: find room so nothing lands on top of something else */
  const box4 = (q) => q.tri ? [q.x - q.w / 2, q.y - modelH(q) / 2, q.w, modelH(q)] : [q.x, q.y, q.w, q.h];
  const clash = (a, b, g) => a[0] < b[0] + b[2] + g && a[0] + a[2] + g > b[0] && a[1] < b[1] + b[3] + g && a[1] + a[3] + g > b[1];
  function freeSpot(w, h, cx, cy) {
    const used = [...S.items, ...S.models].map(box4); let best = null, bd = 1e9;
    for (let x = 0; x <= S.W - w + 0.01; x += 2) for (let y = 0; y <= S.H - h + 0.01; y += 2) { const d = Math.hypot(x + w / 2 - cx, (y + h / 2 - cy) * 1.4); if (d < bd && !used.some((u) => clash([x, y, w, h], u, 3))) { bd = d; best = [x, y]; } } return best;
  }
  function spread(list) { const n = list.length; list.forEach((m, i) => { m.w = r1(Math.min(S.W / n * 0.84, S.H * 0.78 / m.scan.ar, n === 1 ? S.W * 0.6 : 1e9)); m.depth = Math.round(clamp(m.w * m.scan.deep * 0.3, 2, 12) * 4) / 4; m.x = r1((i + 0.5) * S.W / n); m.y = S.H / 2; }); }
  function placeModel(m) {
    const first = !S.models.length, spare = S.items.length === 1 && S.items[0].auto; S.modelNote = "";
    if (first && spare) { S.items = []; S.modelNote = "We took the TV off the wall to make room. You can add it back."; }
    if (first && !S.touched) { S.pattern = "flat"; S.max = 2.5; S.min = 1.5; }
    if (!S.items.length && S.models.every((q) => q.auto)) { m.auto = true; S.models.push(m); spread(S.models); }
    else { const full = S.models.length ? S.models[S.models.length - 1].w : Math.min(S.W * 0.6, S.H * 0.78 / m.scan.ar); for (const k of [1, 0.8, 0.65, 0.5, 0.4, 0.3, 0.2]) { const w = full * k, h = w * m.scan.ar, f = freeSpot(w, h, S.W / 2, S.H / 2); if (!f && k > 0.2) continue; m.w = r1(w); [m.x, m.y] = f ? [r1(f[0] + w / 2), r1(f[1] + h / 2)] : [S.W / 2, S.H / 2]; break; } m.depth = Math.round(clamp(m.w * m.scan.deep * 0.3, 2, 12) * 4) / 4; S.models.push(m); }
    S.open = "m" + (S.models.length - 1);
  }
  function useModel(tri, name, blob, up, swap = -1) {
    if (!tri.length) throw new Error("No 3D shape was found in that file.");
    for (let i = 0; i < tri.length; i += 997) if (!Number.isFinite(tri[i])) throw new Error("That file looks damaged. Try saving it again.");
    if (swap < 0 && S.models.length >= 12) throw new Error("That's the most shapes one wall can hold. Remove one first.");
    const m = { name, blob, tri, up, w: 10, x: S.W / 2, y: S.H / 2, depth: 6, sink: 45, soft: 1, yaw: 0, pitch: 0, roll: 0 }; scan(m);
    if (swap >= 0) { const o = S.models[swap]; Object.assign(m, { w: o.w, x: o.x, y: o.y, depth: o.depth }); S.models[swap] = m; } else placeModel(m);
  }
  async function openModel(file, swap = -1) {
    if (!file) return; const say = (t, err) => { const n = $("sl-model-note"); if (n) { n.textContent = t; n.classList.toggle("err", !!err); } }, ext = (file.name.split(".").pop() || "").toLowerCase();
    try {
      if (!["stl", "obj", "glb"].includes(ext)) throw new Error("Please use an STL, OBJ or GLB file.");
      if (file.size > 80 * 1048576) throw new Error("That file is over 80 MB. Save a lighter version and try again.");
      say("Reading your model…"); Site.loading(true); await new Promise((r) => setTimeout(r, 30));
      const buf = await file.arrayBuffer(), tri = ext === "stl" ? readSTL(buf) : ext === "obj" ? readOBJ(buf) : readGLB(buf);
      useModel(tri, file.name, file, ext === "stl" ? "z" : "y", swap); if (el) redo(true);
    } catch (err) { say(err.message || "That file couldn't be read.", true); }
    Site.loading(false);
  }

  /* ---------- the shape ---------- */
  function curve(a, q) {   // smooth line through the handles
    const n = a.length - 1, f = clamp(q, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, p0 = a[Math.max(0, i - 1)], p1 = a[i], p2 = a[i + 1], p3 = a[Math.min(n, i + 2)];
    return clamp(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t), 0, 1);
  }
  function field(x, y) {   // 0 = shallowest, 1 = deepest
    if (S.pattern === "flat") return 1;
    if (S.pattern === "custom") { const u = clamp(x / S.W, 0, 1); return curve(S.net.map((row) => curve(row, u)), clamp(y / S.H, 0, 1)); }
    const ph = S.shift / 100 * TAU, L = S.L;
    if (S.pattern === "ripple") { const r = Math.hypot(x - S.W * S.cx / 100, y - S.H * S.cy / 100); return 0.5 + 0.5 * Math.cos(TAU * r / L - ph) * Math.exp(-r / (L * 4)); }
    const an = S.angle * Math.PI / 180, dx = x - S.W / 2, dy = y - S.H / 2, u = dx * Math.cos(an) + dy * Math.sin(an), v = -dx * Math.sin(an) + dy * Math.cos(an);
    if (S.pattern === "waves") return 0.5 + 0.5 * Math.sin(TAU * (v / L + S.swing / 100 * Math.sin(TAU * u / S.C)) + ph);
    if (S.pattern === "dunes") { const a = TAU * (0.8 * u + 0.6 * v) / L + ph; return 0.5 + 0.5 * Math.sin(a + 0.55 * Math.sin(a)); }
    if (S.pattern === "peaks") { const f = ((0.8 * u + 0.6 * v) / L + S.shift / 100) % 1, q = f < 0 ? f + 1 : f; return 1 - Math.abs(2 * q - 1); }
    return clamp(0.5 + 0.29 * Math.sin(TAU * v / L + ph + 1.3 * Math.sin(TAU * u / (L * 1.7))) + 0.21 * Math.sin(TAU * u / (L * 1.25) - ph * 0.6 + 0.8 * Math.cos(TAU * v / (L * 2.1))), 0, 1);
  }
  const reach = (it) => (it.mode === "cut" ? S.clear : 0);
  function depthAt(x, y) {
    let f = field(x, y);
    if (S.pattern !== "flat") for (const it of S.items) {      // settle down toward every item so nothing sticks out in front of it
      const g = reach(it), dx = Math.max(it.x - g - x, x - it.x - it.w - g, 0), dy = Math.max(it.y - g - y, y - it.y - it.h - g, 0), d = Math.hypot(dx, dy);
      f *= S.calm > 0 ? smooth(d / S.calm) : d > 0 ? 1 : 0;
    }
    let d = S.min + (S.max - S.min) * f, up = 0;
    for (const m of S.models) { const c = modelAt(m, x, y, m.C); if (c <= 0.001) continue; const ref = S.pattern === "flat" ? S.max : S.min + (S.max - S.min) * field(clamp(m.x, 0, S.W), clamp(m.y, 0, S.H)); d = d * (1 - c) + ref * c; up = Math.max(up, m.depth * modelAt(m, x, y, m.E)); }
    d += up;
    return d;
  }
  function pieces() {   // every slat, split where it meets an item
    const v = S.dir === "v", across = v ? S.W : S.H, run = v ? S.H : S.W, pitch = S.t + S.gap, n = Math.max(1, Math.floor((across - (S.back === "none" ? 0 : 0.75) + S.gap) / pitch)), start = (across - (n * pitch - S.gap)) / 2 + S.t / 2, out = [];
    for (let i = 0; i < n; i++) {
      const c = start + i * pitch; let segs = [[0, run]];
      for (const it of S.items) {
        if (it.mode !== "cut") continue;
        const g = S.clear, [a0, a1, b0, b1] = v ? [it.x - g, it.x + it.w + g, it.y - g, it.y + it.h + g] : [it.y - g, it.y + it.h + g, it.x - g, it.x + it.w + g];
        if (c + S.t / 2 <= a0 || c - S.t / 2 >= a1) continue;
        segs = segs.flatMap(([p, q]) => b1 <= p || b0 >= q ? [[p, q]] : [[p, b0], [b1, q]].filter(([k, l]) => l - k > 1.5));
      }
      segs.forEach(([p, q], k) => {
        const m = clamp(Math.ceil((q - p) / (S.models.length ? 0.4 : S.pattern === "flat" ? 200 : 1)), 1, 900), pts = [];
        for (let j = 0; j <= m; j++) { const s = p + (q - p) * j / m; pts.push([s, v ? depthAt(c, s) : depthAt(s, c)]); }
        out.push({ slat: i + 1, name: (i + 1) + (segs.length > 1 ? "ABCDEFGH"[k] : ""), c, pts, len: q - p, deep: Math.max(...pts.map((a) => a[1])) });
      });
    }
    return { list: out, n };
  }

  /* ---------- 3D ---------- */
  const tex = {};
  function woodTex(name) {
    if (tex[name]) return tex[name];
    const t = new THREE.TextureLoader().load(`images/wood-${name}.jpg`, () => draw()); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return (tex[name] = t);
  }
  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  function material(f, vertex) { return new THREE.MeshStandardMaterial({ map: f.tex ? woodTex(f.tex) : null, color: f.tex ? 0xffffff : lin(f.color), roughness: 0.62, vertexColors: !!vertex }); }
  function initGL() {
    if (R.r) return;
    const r = Site.make3D(() => { R = {}; });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.outputEncoding = THREE.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 5, 4000);
    sc.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a68, 0.62));
    const sun = new THREE.DirectionalLight(0xfff1dc, 0.95); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; sc.add(sun, sun.target);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.18); fill.position.set(1, 0.4, 1); sc.add(fill);
    Object.assign(R, { r, sc, cam, sun, yaw: -0.5, pitch: 0.1, dist: 300, tgt: new THREE.Vector3() });
  }
  function draw() {
    if (!R.r || !R.g) return;
    const { cam, tgt, dist, yaw, pitch } = R;
    cam.position.set(tgt.x + dist * Math.sin(yaw) * Math.cos(pitch), Math.max(2, tgt.y + dist * Math.sin(pitch)), tgt.z + dist * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(tgt); R.r.render(R.sc, cam);
  }
  function slatMesh(list) {
    let nv = 0, ni = 0; for (const p of list) { const m = p.pts.length; nv += m * 6 + 8; ni += (m - 1) * 18 + 12; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni), v = S.dir === "v", h = S.t / 2; let k = 0, q = 0;
    const put = (s, c, z, ns, nc, nz, u, w, f) => { const a = k * 3; if (v) { P[a] = c; P[a + 1] = s; N[a] = nc; N[a + 1] = ns; } else { P[a] = s; P[a + 1] = c; N[a] = ns; N[a + 1] = nc; } P[a + 2] = z; N[a + 2] = nz; U[k * 2] = u; U[k * 2 + 1] = w; C[a] = C[a + 1] = C[a + 2] = f; return k++; };
    const tri = (a, b, c, flip) => { I[q++] = a; I[q++] = flip ? c : b; I[q++] = flip ? b : c; };
    for (const p of list) {
      const rnd = (n) => { const x = Math.sin(p.slat * 127.1 + n * 311.7) * 43758.5; return x - Math.floor(x); }, u0 = rnd(1) * 9, w0 = rnd(2) * 9, tone = 0.88 + rnd(3) * 0.2, m = p.pts.length, b = k;
      p.pts.forEach(([s, d], j) => {
        const A = p.pts[Math.max(0, j - 1)], B = p.pts[Math.min(m - 1, j + 1)], g = (B[1] - A[1]) / (B[0] - A[0]), l = Math.hypot(g, 1), u = u0 + s / 34;
        put(s, p.c - h, d, -g / l, 0, 1 / l, u, w0, tone); put(s, p.c + h, d, -g / l, 0, 1 / l, u, w0 + S.t / 14, tone);
        for (const e of [-1, 1]) { put(s, p.c + e * h, 0, 0, e, 0, u, w0 + 0.4, tone * 0.4); put(s, p.c + e * h, d, 0, e, 0, u, w0 + 0.4 + d / 14, tone * 0.96); }
      });
      for (let j = 0; j < m - 1; j++) {
        const o = b + j * 6, n = o + 6;
        tri(o, o + 1, n, !v); tri(o + 1, n + 1, n, !v);                       // front
        tri(o + 2, o + 3, n + 2, !v); tri(o + 3, n + 3, n + 2, !v);           // one side
        tri(o + 4, n + 4, o + 5, !v); tri(n + 4, n + 5, o + 5, !v);           // other side
      }
      for (const [j, e] of [[0, -1], [m - 1, 1]]) { const [s, d] = p.pts[j], a = put(s, p.c - h, 0, e, 0, 0, 0, w0, tone * 0.7), b1 = put(s, p.c + h, 0, e, 0, 0, 0.02, w0, tone * 0.7), c1 = put(s, p.c + h, d, e, 0, 0, 0.02, w0 + d / 14, tone), d1 = put(s, p.c - h, d, e, 0, 0, 0, w0 + d / 14, tone), f = (e > 0) === v; tri(a, b1, c1, f); tri(a, c1, d1, f); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.BufferAttribute(U, 2)); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = material(FINISH[S.finish], true); m.side = THREE.DoubleSide; const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; me.userData.slats = true; return me;
  }
  function box(w, h, d, x, y, z, m, it) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x + w / 2, y + h / 2, z + d / 2); me.castShadow = me.receiveShadow = true; if (it) me.userData.item = it; R.g.add(me); return me; }
  const plain = (c, rough = 0.6, extra) => new THREE.MeshStandardMaterial({ color: lin(c), roughness: rough, ...extra });
  function drawItem(it) {
    const z = it.mode === "flat" ? S.min + 0.05 : 0.05, { x, y, w, h } = it;
    if (it.type === "tv") { box(w, h, 1.8, x, y, z, plain("#0c0d0f", 0.35), it); box(w - 1, h - 1, 0.06, x + 0.5, y + 0.5, z + 1.8, plain("#14181d", 0.12, { metalness: 0.3 }), it); }
    else if (it.type === "fireplace") { box(w, h, 1.2, x, y, z, plain("#17181a", 0.4), it); box(w - 4, h - 5, 0.05, x + 2, y + 2.5, z + 1.2, plain("#050505", 0.2), it); box(w - 9, h * 0.22, 0.06, x + 4.5, y + 3, z + 1.24, plain("#ff9a3d", 0.6, { emissive: lin("#ff7a1f"), emissiveIntensity: 0.9 }), it).castShadow = false; }
    else if (it.type === "shelf") box(w, h, 9, x, y, z, material(FINISH.walnut), it);
    else if (it.type === "cabinet") { const n = Math.max(1, Math.round(w / 24)); box(w, h, 15, x, y, z, material(FINISH.walnut), it); for (let i = 0; i < n; i++) box(w / n - 0.25, h - 0.6, 0.7, x + i * w / n + 0.125, y + 0.3, z + 15, material(FINISH.walnut), it); }
    else if (it.type === "window") { box(w, h, 1.2, x, y, z, plain("#f1efe9"), it); for (const i of [0, 1]) box(w / 2 - 3, h - 4, 0.05, x + 2 + i * (w / 2 - 1), y + 2, z + 1.2, plain("#cfe3ee", 0.1, { emissive: lin("#bcd6e6"), emissiveIntensity: 0.55 }), it); }
    else if (it.type === "door") { box(w, h, 1.2, x, y, z, plain("#e9e5dc"), it); for (const [a, b] of [[0.08, 0.36], [0.5, 0.44]]) box(w - 10, h * b, 0.3, x + 5, y + h * a, z + 1.2, plain("#dcd7cc"), it); box(1.6, 1.6, 2.4, x + w - 4, y + h * 0.45, z + 1.2, plain("#b8924a", 0.3, { metalness: 0.7 }), it); }
    else if (it.type === "outlet") { box(w, h, 0.4, x, y, z, plain("#f5f3ee", 0.4), it); for (const f of [0.22, 0.58]) box(w * 0.5, h * 0.2, 0.08, x + w * 0.25, y + h * f, z + 0.4, plain("#cfcac0"), it); }
    else box(w, h, 1.5, x, y, z, plain("#a9a297"), it);
  }
  function rebuild(keep) {
    if (!el || !R.r) return;
    if (R.g) { R.sc.remove(R.g); R.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    R.g = new THREE.Group(); R.sc.add(R.g);
    const all = pieces(), side = Math.max(90, S.W * 1.1), top = Math.max(S.H * 1.6, 160);
    box(S.W + 2 * side, top, 1, -side, 0, -1.6, plain("#ddd7cc", 0.95)).castShadow = false; box(S.W + 2 * side, 1, 150, -side, -1, -1.6, material({ tex: "oak" })).castShadow = false; for (const [x, w] of S.back === "none" ? [[-side, S.W + 2 * side]] : [[-side, side], [S.W, side]]) box(w, 5, 0.7, x, 0, -0.6, plain("#f1eee7", 0.6)).castShadow = false;
    if (S.back !== "none") box(S.W, S.H, 0.5, 0, 0, -0.5, S.back === "match" ? material(FINISH[S.finish]) : plain(BACK[S.back].color, 0.95));
    R.g.add(slatMesh(all.list)); S.items.forEach(drawItem);
    const big = Math.max(S.W, S.H); R.sun.position.set(-big * 0.75, S.H + big * 0.7, big * 1.0); R.sun.target.position.set(S.W / 2, S.H / 2, 0);
    const c = R.sun.shadow.camera; c.left = c.bottom = -big * 0.95; c.right = c.top = big * 0.95; c.near = 1; c.far = big * 4; c.updateProjectionMatrix();
    if (!keep) view(R.view || "angle", true);
    totals(all); draw(); if (S.mode !== "3d" && !plan) drawPlan();
  }
  function view(k, quiet) {
    R.view = k; const a = R.cam.aspect || 1.3, need = Math.max(S.H * 1.34, S.W * (k === "side" ? 0.8 : 1.2) / a);
    [R.yaw, R.pitch] = { angle: [-0.62, 0.09], front: [0, 0], side: [-1.22, 0.05] }[k]; R.dist = need / 2 / Math.tan(15 * Math.PI / 180) + 8; R.tgt.set(S.W / 2, S.H * 0.49, 2);
    el.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === k)); if (!quiet) draw();
  }
  const later = (keep = true, ms = 30) => { clearTimeout(timer); timer = setTimeout(() => rebuild(keep), ms); };
  function attach() {
    const v = $("sl-view"); v.prepend(R.r.domElement); ro && ro.disconnect();
    let first = true; ro = new ResizeObserver(() => { const w = v.clientWidth, h = v.clientHeight; R.r.setSize(w, h, false); R.cam.aspect = w / Math.max(1, h); R.cam.updateProjectionMatrix(); if (first && R.g) { first = false; view(R.view || "angle", true); } draw(); }); ro.observe(v);
    const pts = new Map(), ray = new THREE.Raycaster(); let pinch = 0;
    const aim = (e) => { const b = v.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, R.cam); return ray; };
    const onWall = (e, z) => aim(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), new THREE.Vector3());
    v.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return; v.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = null;
      if (S.grab === "move" && pts.size === 1 && R.g) { const hit = aim(e).intersectObjects(R.g.children)[0], m = hit && S.models.slice().reverse().find((q) => modelAt(q, hit.point.x, hit.point.y, q.C) > 0.4); if (hit && !hit.object.userData.item && m) { const p = onWall(e, hit.point.z); if (p) m.auto = false; pickCard("m" + S.models.indexOf(m)); drag = { m, z: hit.point.z, dx: p.x - m.x, dy: p.y - m.y }; } if (hit && hit.object.userData.item) { const it = hit.object.userData.item, p = onWall(e, hit.point.z); if (p) it.auto = false; pickCard("i" + S.items.indexOf(it)); drag = { it, z: hit.point.z, dx: p.x - it.x, dy: p.y - it.y }; } }
    });
    v.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) { if (S.grab !== "move") v.style.cursor = "grab"; else if (e.pointerType === "mouse" && R.g) { const hit = aim(e).intersectObjects(R.g.children.filter((o) => !o.userData.slats))[0]; v.style.cursor = hit && hit.object.userData.item ? "move" : ""; } return; }
      const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && drag && drag.m) { const p = onWall(e, drag.z), m = drag.m; if (!p) return; m.x = clamp(Math.round((p.x - drag.dx) * 2) / 2, 0, S.W); m.y = clamp(Math.round((p.y - drag.dy) * 2) / 2, 0, S.H); if (Math.abs(m.x - S.W / 2) < 1.5) m.x = S.W / 2; sync(); later(true, 20); }
      else if (pts.size === 1 && drag) { const p = onWall(e, drag.z), it = drag.it; if (!p) return; it.x = clamp(Math.round((p.x - drag.dx) * 2) / 2, 0, Math.max(0, S.W - it.w)); it.y = clamp(Math.round((p.y - drag.dy) * 2) / 2, 0, Math.max(0, S.H - it.h)); const mid = (S.W - it.w) / 2; if (Math.abs(it.x - mid) < 1.5) it.x = r1(mid); sync(); if (!drag.busy) { drag.busy = true; const d = drag; requestAnimationFrame(() => { d.busy = false; rebuild(true); }); } }
      else if (pts.size === 1) { R.yaw = clamp(R.yaw - (e.clientX - px) * 0.007, -1.45, 1.45); R.pitch = clamp(R.pitch + (e.clientY - py) * 0.006, -0.15, 1.2); draw(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { R.dist = clamp(R.dist * pinch / d, 40, 1800); draw(); } pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; drag = null; }; v.addEventListener("pointerup", up); v.addEventListener("pointercancel", up);
    v.addEventListener("wheel", (e) => { e.preventDefault(); R.dist = clamp(R.dist * Math.exp(e.deltaY * 0.001), 40, 1800); draw(); }, { passive: false });
  }

  /* ---------- numbers and files ---------- */
  const tally = () => { const n = {}; for (const it of S.items) { const k = ITEMS[it.type].label; n[k] = (n[k] || 0) + 1; } return Object.entries(n).map(([k, v]) => v > 1 ? `${v} × ${k}` : k).join(", "); };
  function totals({ list, n }) {
    const area = list.reduce((a, p) => a + (p.len + 0.5) * (p.deep + 0.4), 0), ft = list.reduce((a, p) => a + p.len, 0) / 12;
    stats = { list, n, ft, sheets: Math.max(1, Math.ceil(area / (48 * 96) / 0.88)), long: Math.max(0, ...list.map((p) => p.len)) };
    const s = $("sl-summary"); if (!s) return; const row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    s.innerHTML = row("Wall", `${inch(S.W)} wide × ${inch(S.H)} high`) + row("Slats", `${n}${list.length !== n ? ` (${list.length} pieces)` : ""}, ${inch(S.t)} thick`) + (S.back !== "none" ? row("Back panel", "0.5″ thick") : "") + row("Depth", S.models.length ? `up to ${inch(Math.max(...list.map((p) => p.deep)))}` : S.pattern === "flat" ? inch(S.max) : `${inch(S.min)} to ${inch(S.max)}`) + (S.models.length ? row(S.models.length > 1 ? "3D shapes" : "3D shape", S.models.length > 1 ? String(S.models.length) : esc(S.models[0].name)) : "") + (S.items.length ? row("On the wall", tally()) : "") + row("Total slat length", `${Math.round(ft)} ft`) + row("Material", `about ${stats.sheets} sheet${stats.sheets === 1 ? "" : "s"} (4 × 8 ft)`) + (stats.long > 96 ? row("Note", "Slats over 8 ft are joined from two lengths") : "");
  }
  function slim(P) {      // leave out points that sit on straight runs (within 0.004")
    const keep = new Uint8Array(P.length), st = [[0, P.length - 1]]; keep[0] = keep[P.length - 1] = 1;
    while (st.length) { const [a, b] = st.pop(), [s0, d0] = P[a], [s1, d1] = P[b]; let m = 0.004, k = -1; for (let i = a + 1; i < b; i++) { const e = Math.abs(P[i][1] - d0 - (d1 - d0) * (P[i][0] - s0) / (s1 - s0)); if (e > m) { m = e; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } } return P.filter((_, i) => keep[i]);
  }
  /* ---------- production: every slat hooks into slots in the back panel ----------
     The slat goes in through its slots, drops (or slides) by DROP and locks behind the panel. All of it is flat cutting. */
  const JOINT = { panel: 0.5, neck: 1.25, drop: 0.5, lip: 0.5, slack: 0.03, every: 32 };      // inches
  const bitR = () => S.t >= 0.75 ? 0.125 : 0.0625, slotLen = JOINT.neck + JOINT.drop + 0.0625, hooked = () => S.back !== "none";
  function hooksOf(p) {      // where each hook's neck starts, measured along the slat
    if (!hooked()) return []; const s0 = p.pts[0][0], s1 = p.pts[p.pts.length - 1][0], len = s1 - s0; if (len < slotLen + 1.25) return [];
    const m = Math.min(1.5, (len - slotLen) / 2), lo = s0 + m, room = len - 2 * m - slotLen; if (len < 8) return [lo + room / 2];
    const n = Math.max(2, Math.ceil(room / JOINT.every) + 1), off = room - 3 >= (n - 1) * (slotLen + 1) ? 3 : 0;      // neighbours are staggered, so the slots don't line up and weaken the panel
    return Array.from({ length: n }, (_, i) => lo + (p.slat % 2 ? off : 0) + (room - off) * i / (n - 1));
  }
  const half = (q) => { q[0].half = 1; q[1].half = 2; return q; }, keepHalf = (g, n) => { if (g.half) n.half = g.half; return n; };      // half: the two quarters of one half circle, written as a true arc
  const KA = 0.5522847498, relief = ([cx, cy], [ux, uy], [vx, vy]) => half([[[cx + ux, cy + uy], [cx + ux + KA * vx, cy + uy + KA * vy], [cx + vx + KA * ux, cy + vy + KA * uy], [cx + vx, cy + vy]], [[cx + vx, cy + vy], [cx + vx - KA * ux, cy + vy - KA * uy], [cx - ux + KA * vx, cy - uy + KA * vy], [cx - ux, cy - uy]]]);      // a half circle, so a round bit leaves a square seat
  function slatLoop(p, front, plain) {      // the slat's outline: (along, out from the panel); front runs from the far end back to the near end
    const s0 = p.pts[0][0], e = p.pts[p.pts.length - 1], back = -(JOINT.panel + JOINT.slack), tip = back - JOINT.lip, r = bitR(), out = []; let at = [s0, 0]; const to = (x, y) => { if (Math.hypot(x - at[0], y - at[1]) > 1e-7) out.push([at, [x, y]]); at = [x, y]; }, bend = (c, u, v) => { const q = relief(c, u, v); q[0][0] = at; out.push(...q); at = q[1][3]; };
    for (const a of plain ? [] : hooksOf(p)) { to(a, 0); bend([a, -r], [0, r], [r, 0]); to(a, back); bend([a - r, back], [r, 0], [0, -r]); to(a - JOINT.drop, back); to(a - JOINT.drop, tip); to(a + JOINT.neck, tip); to(a + JOINT.neck, 0); }
    to(e[0], 0); to(front[0][0][0], front[0][0][1]); out.push(...front); at = front[front.length - 1].slice(-1)[0]; to(s0, 0); const z = out[out.length - 1]; z[z.length - 1] = out[0][0]; return out;
  }
  function slotLoop(c, a) {      // a slot in the panel: (across, along)
    const w = (S.t + JOINT.slack) / 2, b = a + slotLen, r = bitR(), P = (x, y) => [c + x, y], A = relief(P(-w + r, a), [-r, 0], [0, -r]), B = relief(P(w - r, a), [-r, 0], [0, -r]), C = relief(P(w - r, b), [r, 0], [0, r]), D = relief(P(-w + r, b), [r, 0], [0, r]);
    const L = [...A, [A[1][3], B[0][0]], ...B, [B[1][3], C[0][0]], ...C, [C[1][3], D[0][0]], ...D, [D[1][3], A[0][0]]]; return L.map((g, i) => { const n = g.slice(); n[n.length - 1] = L[(i + 1) % L.length][0]; return keepHalf(g, n); });
  }
  const slots = () => stats.list.flatMap((p) => hooksOf(p).map((a) => ({ p, a, loop: slotLoop(p.c, a).map((g) => S.dir === "v" ? g : keepHalf(g, g.map(([x, y]) => [y, x]))) })));
  // corner points for a polyline: [x, y, bulge]; bulge 1 or -1 makes the next stretch a true half circle
  const pointsOf = (loop) => loop.flatMap((g, i) => { if (!g.half) return [[g[0][0], g[0][1], 0]]; if (g.half === 2) return []; const a = g[0], m = g[3], b = loop[i + 1][3]; return [[a[0], a[1], (m[0] - a[0]) * (b[1] - m[1]) - (m[1] - a[1]) * (b[0] - m[0]) > 0 ? 1 : -1]]; });
  const plain2 = (P) => P.slice(1).map((q, i) => [P[i], q]);
  function layFlat() {      // where each slat goes when they are laid out flat for cutting, in columns about 8 feet high
    const under = hooked() ? JOINT.panel + JOINT.slack + JOINT.lip : 0, w = Math.max(...stats.list.map((p) => p.len)) + 3; let x = 0, y = 0; return stats.list.map((p) => { const h = p.deep + under + 0.75; if (y && y + h > 96) { y = 0; x += w; } const at = { p, x: x - p.pts[0][0], y: y + under, left: x }; y += h; return at; });
  }
  function dxf() {   // every piece laid flat and numbered, plus the back panel with its slots, in inches, for CAD/CAM
    const o = ["0", "SECTION", "2", "ENTITIES"], f = (v) => v.toFixed(4), pl = (P, layer) => { o.push("0", "POLYLINE", "8", layer, "66", "1", "70", "1", "10", "0", "20", "0", "30", "0"); for (const [a, b, c] of P) { o.push("0", "VERTEX", "8", layer, "10", f(a), "20", f(b), "30", "0"); if (c) o.push("42", String(c)); } o.push("0", "SEQEND", "8", layer); }, tx = (t, x, y, h) => o.push("0", "TEXT", "8", "LABELS", "10", f(x), "20", f(y), "30", "0", "40", String(h), "1", t);
    for (const { p, x, y, left } of layFlat()) { const line = S.pattern === "flat" && !S.models.length ? [p.pts[0], p.pts[p.pts.length - 1]] : slim(p.pts); pl(pointsOf(slatLoop(p, plain2(line.slice().reverse()))).map(([a, b, c]) => [a + x, b + y, c]), "SLATS"); tx(p.name, left + 1, y + 0.35, 0.5); }
    if (hooked()) { const dy = -S.H - 12; pl([[0, dy], [S.W, dy], [S.W, dy + S.H], [0, dy + S.H]], "PANEL"); for (const q of slots()) pl(pointsOf(q.loop).map(([a, b, c]) => [a, b + dy, c]), "PANEL_SLOTS"); }
    o.push("0", "ENDSEC", "0", "EOF"); return new Blob([o.join("\r\n") + "\r\n"], { type: "application/dxf" });
  }
  function smoothFront(p, Q) {
    const front = [], P = p.pts.map(([s, d]) => [s, d]), n = P.length - 1, straight = P.every(([s, d]) => Math.abs(d - P[0][1] - (P[n][1] - P[0][1]) * (s - P[0][0]) / p.len) < 0.003);
    if (straight) front.push([P[n], P[0]]); else Q.smoothRun(P.slice().reverse(), S.models.length ? 0.012 : 0.004, front);
    for (const c of front) if (c.length === 4) for (const [q, e, o] of [[c[1], c[0], c[3]], [c[2], c[3], c[0]]]) { const run = (o[0] - e[0]) / 2, x = q[0] - e[0]; if (x * run < 0) q[0] = e[0]; else if (Math.abs(x) > Math.abs(run)) { const f = run / x; q[0] = e[0] + x * f; q[1] = e[1] + (q[1] - e[1]) * f; } }      // a slat's front never doubles back
    return front;
  }
  async function step(plain) {      // the whole wall, standing up (Z is height): every slat is its own solid, named by its number, plus the back panel
    await Site.loadScript("step.js"); const Q = window.StepFile, F = Q.Step("AMARIOWORKS Slat wall"), v = S.dir === "v", h = S.t / 2;
    for (const p of stats.list) { const B = F.body(`Slat ${p.name}`, v ? (x, y, z) => [z, -y, x] : (x, y, z) => [x, -y, -z]), w = v ? p.c : -p.c; B.block(slatLoop(p, smoothFront(p, Q), plain), [], w - h, w + h); B.done(); }
    if (hooked()) { const B = F.body("Back panel", (x, y, z) => [x, -z, y]); B.block(Q.poly([[0, 0], [S.W, 0], [S.W, S.H], [0, S.H]]), plain ? [] : slots().map((q) => Q.ccw(q.loop)), -JOINT.panel, 0); B.done(); }
    return F.file();
  }
  // a native Rhino file: the assembled wall as solids, and the same parts laid flat as closed curves ready to cut
  let rhinoJob = null;
  const rhinoLib = () => (rhinoJob ||= (async () => { await Site.loadScript("rhino3dm.min.js"); return window.rhino3dm({ locateFile: (f) => new URL(f, document.baseURI).href }); })().catch((e) => { rhinoJob = null; throw e; }));
  async function rhinoFile() {
    const [r] = await Promise.all([Promise.race([rhinoLib(), new Promise((_, no) => setTimeout(() => no(new Error("Rhino writer took too long")), 25000))]), Site.loadScript("step.js")]), Q = window.StepFile, doc = new r.File3dm(), v = S.dir === "v", h = S.t / 2, V3 = (p) => ({ X: p[0], Y: p[1], Z: 0 });
    const set = doc.settings; set.modelUnitSystem = r.UnitSystem.Inches; set.modelAbsoluteTolerance = 0.001;
    const layer = {}; for (const [n, c] of [["Slats", [166, 112, 64]], ["Back panel", [60, 60, 60]], ["CUT - Slats", [200, 40, 40]], ["CUT - Panel outline", [30, 90, 200]], ["CUT - Panel slots", [20, 140, 80]], ["Labels", [120, 120, 120]]]) layer[n] = doc.layers.addLayer(n, { r: c[0], g: c[1], b: c[2], a: 255 });
    const attr = (name, l) => { const a = new r.ObjectAttributes(); a.name = name; a.layerIndex = layer[l]; return a; };
    const curve = (loop, dx = 0, dy = 0) => { const c = new r.PolyCurve(); loop.forEach((g, i) => { if (g.half === 2) return; const P = (g.half ? [g[0], g[3], loop[i + 1][3]] : g).map((p) => V3([p[0] + dx, p[1] + dy])); c.append(g.half ? new r.ArcCurve(new r.Arc(P[0], P[1], P[2])) : P.length === 2 ? new r.LineCurve(P[0], P[1]) : r.NurbsCurve.create(false, 3, P)); }); if (!c.isClosed) throw new Error("open outline"); return c; };
    const place = (m) => { const x = new r.Transform(0); for (const k of Object.keys(x)) x[k] = 0; return Object.assign(x, m, { M33: 1 }); }, loops = new Map();
    for (const p of stats.list) { const l = slatLoop(p, smoothFront(p, Q)); loops.set(p, l); const e = r.Extrusion.create(curve(l), S.t, true); if (!e || !e.isSolid) throw new Error("slat " + p.name); e.transform(place(v ? { M02: 1, M03: p.c - h, M11: -1, M20: 1 } : { M00: 1, M11: -1, M22: -1, M23: p.c + h })); doc.objects.addExtrusion(e, attr(`Slat ${p.name}`, "Slats")); }
    for (const { p, x, y, left } of layFlat()) { const X = x + S.W + 24; doc.objects.addCurve(curve(loops.get(p), X, y), attr(`Slat ${p.name}`, "CUT - Slats")); doc.objects.addTextDot(p.name, { X: left + S.W + 25.5, Y: y + 0.6, Z: 0 }, attr(`Slat ${p.name}`, "Labels")); }
    if (hooked()) {
      const rim = Q.poly([[0, 0], [S.W, 0], [S.W, S.H], [0, S.H]]), cut = slots(), e = r.Extrusion.create(curve(rim), JOINT.panel, true); for (const q of cut) if (!e.addInnerProfile(curve(q.loop))) throw new Error("slot"); if (!e.isSolid) throw new Error("panel");
      e.transform(place({ M00: 1, M12: -1, M13: JOINT.panel, M21: 1 })); doc.objects.addExtrusion(e, attr("Back panel", "Back panel"));
      const X = S.W + 24, Y = -S.H - 12; doc.objects.addCurve(curve(rim, X, Y), attr("Back panel", "CUT - Panel outline")); for (const q of cut) doc.objects.addCurve(curve(q.loop, X, Y), attr(`Slot for slat ${q.p.name}`, "CUT - Panel slots"));
      const seen = new Set(); for (const p of stats.list) if (!seen.has(p.slat)) { seen.add(p.slat); doc.objects.addTextDot(String(p.slat), v ? { X: X + p.c, Y: Y - 2, Z: 0 } : { X: X - 2, Y: Y + p.c, Z: 0 }, attr(`Slat ${p.slat}`, "Labels")); }
    }
    const opt = new r.File3dmWriteOptions(); opt.version = 7; opt.saveUserData = false; const bytes = doc.toByteArray(opt); /* version 7 opens in Rhino 7, 8 and newer */ if (!bytes || bytes.length < 1000) throw new Error("empty file"); return new Blob([bytes], { type: "model/vnd.3dm" });
  }
  async function solidFile() { try { return { blob: await rhinoFile(), name: "slat-wall.3dm" }; } catch (err) { console.warn("Rhino file:", err); return { blob: await step(true), name: "slat-wall-3d.step" }; } }      // if the Rhino writer can't run in this browser, the order still goes with a STEP file
  const jointText = () => { if (!hooked()) return "None: no back panel was chosen"; const n = slots().length, glue = stats.list.filter((p) => !hooksOf(p).length).map((p) => p.name); return `${n} hooks in ${n} slots. ${inch(JOINT.panel)} back panel, hooks stick out ${inch(JOINT.slack + JOINT.lip)} behind it, so leave a gap behind the panel (furring strips). ${S.dir === "v" ? `Push each slat in ${inch(JOINT.drop)} high, then drop it` : `Push each slat in ${inch(JOINT.drop)} to the right, then slide it left`} to lock. Corners are relieved for a ${bitR() === 0.125 ? "1/4" : "1/8"}″ or smaller bit. Slots are ${JOINT.slack}″ wider than the slat.${glue.length ? ` Too short for hooks, glue these: ${glue.join(", ")}.` : ""}`; };
  function shot() { return new Promise((res) => { draw(); R.r.flush(); const cv = R.r.domElement, o = document.createElement("canvas"), k = Math.min(1, 1600 / cv.width); o.width = cv.width * k; o.height = cv.height * k; const x = o.getContext("2d"); x.fillStyle = "#e9e4da"; x.fillRect(0, 0, o.width, o.height); x.drawImage(cv, 0, 0, o.width, o.height); o.toBlob(res, "image/jpeg", 0.88); }); }
  const itemText = (it) => `${it.name || (it.type === "tv" && it.size ? `${it.size}″ TV` : ITEMS[it.type].label)}: ${inch(it.w)} × ${inch(it.h)}, ${inch(it.x)} from the left, ${inch(it.y)} from the floor, ${it.mode === "cut" ? `slats stop ${inch(S.clear)} around it` : "slats run flat behind it"}`;
  async function send() {
    const f = S.form, note = $("sl-note"), say = (m) => { note.textContent = m; note.classList.add("err"); };
    if (!f.name.trim()) { $("sl-name").focus(); return say("Please add your name."); }
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) { $("sl-email").focus(); return say("Please add an email address so we can reply."); }
    const btn = $("sl-send"); btn.disabled = true; btn.textContent = "Preparing files…"; Site.loading(true);
    try {
      const keep = [R.yaw, R.pitch, R.dist, R.view]; view("angle"); const a = await shot(); view("front"); const b = await shot(); [R.yaw, R.pitch, R.dist] = keep; view(keep[3] || "angle", true); draw();
      const solid = await solidFile(), P = PATTERNS[S.pattern], files = [{ blob: a, name: "slat-wall-3d.jpg" }, { blob: b, name: "slat-wall-front.jpg" }, solid, { blob: dxf(), name: "slat-profiles-inches.dxf" }]; let left = 5 * 1048576; for (const mb of new Set(S.models.map((m) => m.blob).filter(Boolean))) if (mb.size < left) { left -= mb.size; files.push({ blob: mb, name: mb.name }); }
      Site.sendOrder({ subject: `Slat wall design from ${f.name.trim()}`, thanks: "slat-wall", files, fields: { "Project type": "Parametric slat wall", "3D file": `${solid.name}: the assembled wall as solids${solid.name.endsWith(".3dm") ? ", and every part laid flat to cut, on its own layers" : " without the hooks; the cutting layout with hooks and slots is in the DXF"}`, "Hooks and slots": jointText(), Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Wall: `${inch(S.W)} wide × ${inch(S.H)} high`, Slats: `${stats.n} slats, ${stats.list.length} pieces, ${S.dir === "v" ? "up and down" : "side to side"}`, "Slat thickness / gap": `${inch(S.t)} / ${inch(S.gap)}`, Depth: `${inch(S.min)} to ${inch(S.max)}`,
        Shape: P.label + (P.p.length ? ": " + P.p.map((k) => `${PARAMS[k][0]} ${S[k]}`).join(", ") : ""), Finish: FINISH[S.finish].label, "Back panel": BACK[S.back].label + (S.back === "none" ? "" : ", 0.5″ thick"), ...Object.fromEntries(S.models.map((m, i) => [`3D shape ${i + 1}`, `${m.name}: ${inch(m.w)} × ${inch(modelH(m))}, sticks out ${inch(m.depth)}, center ${inch(m.x)} from the left and ${inch(m.y)} from the floor, turned ${m.yaw}°/${m.pitch}°/${m.roll}°, set back ${m.sink}%`])), "On the wall": S.items.map(itemText).join(" | ") || "Nothing", Material: `about ${stats.sheets} sheets`, Notes: f.notes.trim(), "Files attached": files.map((x) => x.name).join(", ") } });
    } catch (err) { btn.disabled = false; btn.innerHTML = 'Send my slat wall <span class="arr">→</span>'; say(err.message); }
    Site.loading(false);
  }

  /* ---------- controls ---------- */
  const chip = (g, k, label, on, color) => `<button type="button" class="chip${on ? " on" : ""}" data-g="${g}" data-k="${k}">${color ? `<span class="swatch" style="background:${color}"></span>` : ""}${esc(label)}</button>`;
  const range = (attr, label, v, lo, hi, step) => { const u = /%/.test(label) ? "%" : /degrees/.test(label) ? "°" : "″"; return `<label class="range"><span>${label.replace(/ \((in|%|degrees)\)/, "")}</span><output data-u="${u}">${r1(v)}${u === "″" ? u : ""}</output><input type="range" ${attr} min="${lo}" max="${hi}" step="${step}" value="${r1(v)}"></label>`; };
  const num = (key, label, lo, hi, step) => range(`data-n="${key}"`, label, S[key], lo, hi, step);
  const cardHead = (k, name, size) => `<div class="sl-head"><button type="button" class="sl-open" data-open="${k}" aria-expanded="${S.open === k}"><i></i><b class="sl-name">${esc(name)}</b><span>${size}</span></button><button type="button" class="link-btn" data-copy="${k}">Copy</button><button type="button" class="link-btn" data-del="${k}">Remove</button></div>`;
  function pickCard(k) { if (S.open === k) return; S.open = k; if (!el) return; el.querySelectorAll("[data-card]").forEach((c) => { const on = c.dataset.card === k; c.querySelector(".sl-body").hidden = !on; c.querySelector(".sl-open").setAttribute("aria-expanded", on); }); }
  function itemCard(it, i) {
    const box = (k, label, hi) => range(`data-i="${i}" data-f="${k}"`, label, it[k], k === "w" || k === "h" ? 1 : 0, hi, 0.5);
    return `<div class="item-card" data-card="i${i}">${cardHead("i" + i, it.name || ITEMS[it.type].label + (it.type === "tv" && it.size ? ` ${it.size}″` : ""), `${inch(it.w)} × ${inch(it.h)}`)}<div class="sl-body"${S.open === "i" + i ? "" : " hidden"}>
      ${it.type === "tv" ? `<label class="fld">TV size<select data-tv="${i}">${TVS.map((d) => `<option value="${d}"${d === it.size ? " selected" : ""}>${d} inch</option>`).join("")}<option value=""${it.size ? "" : " selected"}>My own measurements</option></select></label>` : ""}
      ${it.type === "other" ? `<label class="fld">What is it?<input data-i="${i}" data-name value="${esc(it.name)}" placeholder="Art, thermostat, speaker…"></label>` : ""}
      <div class="sl-two">${box("w", "Width (in)", S.W)}${box("h", "Height (in)", S.H)}${box("x", "From left edge", S.W)}${box("y", "From floor", S.H)}</div>
      <div class="chips">${chip("mode" + i, "cut", "Slats stop around it", it.mode === "cut")}${chip("mode" + i, "flat", "Slats run behind it", it.mode === "flat")}<button type="button" class="chip" data-mid="${i}">Center it</button></div></div></div>`;
  }
  function modelCard(m, i) {
    const rg = (k, label, lo, hi, step) => range(`data-mi="${i}" data-m="${k}"`, label, m[k], lo, hi, step), t = (k, a, l) => `<button type="button" class="chip" data-turn="${i},${k},${a}">${l}</button>`;
    return `<div class="item-card" data-card="m${i}">${cardHead("m" + i, m.name, `${inch(m.w)} × ${inch(modelH(m))}`)}<div class="sl-body"${S.open === "m" + i ? "" : " hidden"}>
      <div class="sl-two">${rg("w", "Size, width (in)", 4, Math.round(S.W * 1.5), 0.5)}${rg("depth", "How far it sticks out (in)", 0.5, 24, 0.25)}${rg("x", "Center, from left (in)", 0, S.W, 0.5)}${rg("y", "Center, from floor (in)", 0, S.H, 0.5)}</div>
      <div class="fld">Which way it faces</div><div class="chips">${t("yaw", -90, "Turn left")}${t("yaw", 90, "Turn right")}${t("pitch", -90, "Tip back")}${t("pitch", 90, "Tip forward")}${t("roll", 90, "Spin")}</div>
      <div class="sl-two">${rg("yaw", "Turn (degrees)", -180, 180, 1)}${rg("pitch", "Tip (degrees)", -180, 180, 1)}${rg("roll", "Spin (degrees)", -180, 180, 1)}${rg("sink", "Set back into the wall (%)", 0, 95, 1)}${rg("soft", "Soften (%)", 0, 12, 1).replace('data-u="%"', 'data-u=""')}</div>
      <div class="chips"><button type="button" class="chip" data-mcenter="${i}">Center it</button><button type="button" class="chip" data-swap="${i}">Use a different model</button></div></div></div>`;
  }
  function modelPanel() {
    const n = S.models.length;
    return `<p class="tool-note" style="margin:0 0 12px">Have a 3D model? The slats will follow its shape. Add as many as you like, then tap “Move” under the 3D view to drag them into place.</p>
      ${n ? `<div style="display:grid;gap:10px;margin-bottom:12px">${S.models.map(modelCard).join("")}</div>` : ""}
      <div class="drop" id="sl-drop" role="button" tabindex="0"><b>${n ? "Add another 3D model" : "Import a 3D model"}</b>: tap to choose, or drag it here<small>STL, OBJ or GLB, up to 80 MB</small></div>
      <div class="chips" style="margin-top:10px"><button type="button" class="chip" data-sample="1">${n ? "+ Add a skull" : "Try it with a skull"}</button>${n > 1 ? `<button type="button" class="chip" data-spread="1">Space shapes evenly</button>` : ""}</div>
      <p class="form-note muted" id="sl-model-note" style="font-size:13px;margin:10px 0 0">${esc(S.modelNote || "")}</p>`;
  }
  function panel() {
    const P = PATTERNS[S.pattern], v = S.dir === "v";
    return `
      <div><h3><i>1</i>Wall size</h3><div class="sl-two">${num("W", "Width (in)", 24, 360, 1)}${num("H", "Height (in)", 24, 144, 1)}</div>
        <div class="chips" style="margin-top:12px">${chip("dir", "v", "Slats up and down", v)}${chip("dir", "h", "Slats side to side", !v)}</div></div>
      <div><h3><i>2</i>What's on the wall?</h3><p class="tool-note" style="margin:0 0 12px">Add a TV or anything else the slats need to work around. Tap “Move” under the 3D view to drag it.</p>
        <div style="display:grid;gap:12px">${S.items.map(itemCard).join("")}</div>
        <div class="chips" style="margin-top:12px">${Object.entries(ITEMS).map(([k, t]) => `<button type="button" class="chip" data-add="${k}">+ ${t.label}</button>`).join("")}</div>
        ${S.items.length ? `<div class="sl-two" style="margin-top:12px">${num("clear", "Gap around items (in)", 0, 12, 0.25)}${num("calm", "Flatten near items (in)", 0, 60, 1)}</div>` : ""}</div>
      <div><h3><i>3</i>Shape</h3><div class="chips">${Object.entries(PATTERNS).map(([k, t]) => chip("pattern", k, t.label, k === S.pattern)).join("")}</div>
        <div class="sl-shape"><button type="button" class="btn small" data-mode2="top">Edit the waves from the top</button><button type="button" class="btn ghost small" data-mode2="side">Edit from the side</button></div>
        ${S.pattern === "custom" ? `<div class="chips" style="margin-top:12px"><button type="button" class="chip" data-net="smooth">Smooth it</button><button type="button" class="chip" data-net="flat">Flatten it</button><button type="button" class="chip" data-net="mirror">Mirror left to right</button></div>` : `<p class="tool-note" style="margin:10px 0 0">Pick a shape to start from, then drag it into your own.</p>`}
        ${P.p.length ? `<div class="sl-two" style="margin-top:14px">${P.p.map((k) => num(k, ...PARAMS[k])).join("")}</div>` : ""}
        <div class="sl-two" style="margin-top:12px">${S.pattern === "flat" ? "" : num("min", "Shallowest (in)", 0.75, 12, 0.25)}${num("max", S.pattern === "flat" ? "Slat depth (in)" : "Deepest (in)", 0.75, 16, 0.25)}</div></div>
      <div><h3><i>4</i>3D shape (optional)</h3>${modelPanel()}</div>
      <div><h3><i>5</i>Slats</h3><div class="sl-two">${num("t", "Slat thickness (in)", 0.5, 3, 0.25)}${num("gap", "Gap between (in)", 0.25, 6, 0.25)}</div></div>
      <div><h3><i>6</i>Wood or color</h3><div class="chips">${Object.entries(FINISH).map(([k, t]) => chip("finish", k, t.label, k === S.finish, t.color)).join("")}</div>
        <div class="fld" style="margin:14px 0 8px">Behind the slats</div><div class="chips">${Object.entries(BACK).map(([k, t]) => chip("back", k, t.label, k === S.back)).join("")}</div></div>`;
  }
  function sync() {   // put the current numbers back into every slider and box
    el.querySelectorAll('#sl-controls input[type="range"]').forEach((i) => { const d = i.dataset, v = d.n ? S[d.n] : d.f ? (S.items[+d.i] || {})[d.f] : d.m ? (S.models[+d.mi] || {})[d.m] : null; if (v != null && Math.abs(+i.value - v) > 1e-6) { i.value = v; i.dispatchEvent(new Event("sync")); } });
  }
  const redo = (keep) => { $("sl-controls").innerHTML = panel(); Site.numberBoxes($("sl-controls")); wireDrop(); sync(); later(keep); };
  const pickModel = (swap) => { const i = document.createElement("input"); i.type = "file"; i.accept = ".stl,.obj,.glb"; i.onchange = () => openModel(i.files[0], typeof swap === "number" ? swap : -1); i.click(); };
  function wireDrop() {
    const d = $("sl-drop"); if (!d) return; d.addEventListener("click", () => pickModel()); d.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickModel(); } });
    d.addEventListener("dragover", (e) => { e.preventDefault(); d.classList.add("over"); }); d.addEventListener("dragleave", () => d.classList.remove("over")); d.addEventListener("drop", (e) => { e.preventDefault(); d.classList.remove("over"); openModel(e.dataTransfer.files[0]); });
  }
  let scanTimer = 0;

  /* ---------- top view and side view: see the wall as a cut line and drag the dots to shape the waves ---------- */
  const LEVELS = { top: [["Whole wall", -1], ["Ceiling", 1], ["Upper", 0.75], ["Middle", 0.5], ["Lower", 0.25], ["Floor", 0]], side: [["Whole wall", -1], ["Left", 0], ["Left center", 0.25], ["Center", 0.5], ["Right center", 0.75], ["Right", 1]] };
  function toNet() { if (S.pattern === "custom") return; S.net = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => field(c / (COLS - 1) * S.W, r / (ROWS - 1) * S.H))); }
  const deepOf = (v) => S.min + (S.max - S.min) * v;
  function room(lo, hi) {   // let a dot go past the current limits: widen them and keep every other dot where it was
    lo = Math.max(0.75, Math.min(lo, S.min)); hi = Math.min(16, Math.max(hi, S.max)); if (lo === S.min && hi === S.max) return; const D = S.net.map((row) => row.map(deepOf)); S.min = Math.floor(lo * 4) / 4; S.max = Math.ceil(hi * 4) / 4; const k = S.max - S.min || 1; S.net = D.map((row) => row.map((d) => clamp((d - S.min) / k, 0, 1)));
  }
  function netTool(k) {
    if (k === "flat") { const m = S.net.flat().reduce((a, v) => a + v, 0) / (ROWS * COLS); S.net = S.net.map((r) => r.map(() => m)); }
    else if (k === "mirror") S.net = S.net.map((r) => r.map((_, c) => r[c <= (COLS - 1) / 2 ? c : COLS - 1 - c]));
    else S.net = S.net.map((row, r) => row.map((v, c) => { let a = 0, n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = S.net[r + i] && S.net[r + i][c + j]; if (q != null) { const w = i || j ? 1 : 2; a += q * w; n += w; } } return a / n; }));
  }
  function setMode(k) {
    S.mode = k; if (!el) return; el.querySelectorAll("#sl-view [data-mode2]").forEach((b) => b.classList.toggle("on", b.dataset.mode2 === k)); $("sl-plan").hidden = k === "3d"; $("sl-view").classList.toggle("planning", k !== "3d"); $("sl-tools").hidden = k !== "3d";
    if (k === "3d") { rebuild(true); return; } drawPlan(); if (innerWidth < 960) $("sl-view").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  let plan = null;
  function drawPlan() {
    const P = $("sl-plan"); if (!P || S.mode === "3d") return; const top = S.mode === "top", w = P.clientWidth, h = P.clientHeight; if (!w) return;
    const at = S.at[S.mode], pos = at < 0 ? 0.5 : at, along = top ? S.W : S.H, n = top ? COLS : ROWS, f1 = (v) => v.toFixed(1), rowC = "var(--accent)";
    const dep = (s) => top ? depthAt(s, pos * S.H) : depthAt(pos * S.W, s), base = (i) => { const u = i / (n - 1); return deepOf(S.pattern === "custom" ? (top ? curve(S.net.map((r) => r[i]), pos) : curve(S.net[i], pos)) : field(top ? u * S.W : pos * S.W, top ? pos * S.H : u * S.H)); };
    let deep = S.max; for (let i = 0; i <= 80; i++) deep = Math.max(deep, dep(i / 80 * along)); const lim = Math.max(8, deep * 1.25);
    const m = top ? { l: 34, r: 34, t: 132, b: 74 } : { l: 70, r: 26, t: 108, b: 74 }, sA = top ? (w - m.l - m.r) / along : (h - m.t - m.b) / along, sD = Math.min(top ? (h - m.t - m.b) / lim : (w - m.l - m.r) / lim, sA * 9);
    const X = (s, d) => top ? m.l + s * sA : m.l + d * sD, Y = (s, d) => top ? m.t + d * sD : h - m.b - s * sA; let o = "";
    // depth lines
    const step = lim > 14 ? 4 : 2; for (let d = step; d <= lim; d += step) o += top ? `<path class="gl" d="M${m.l} ${f1(Y(0, d))}H${w - m.r}"/><text x="${m.l - 6}" y="${f1(Y(0, d) + 4)}" text-anchor="end">${d}″</text>` : `<path class="gl" d="M${f1(X(0, d))} ${m.t}V${h - m.b}"/><text x="${f1(X(0, d))}" y="${h - m.b + 17}" text-anchor="middle">${d}″</text>`;
    o += top ? `<rect class="wl" x="${m.l - 8}" y="${m.t - 12}" width="${w - m.l - m.r + 16}" height="12"/>` : `<rect class="wl" x="${m.l - 12}" y="${m.t - 6}" width="12" height="${h - m.t - m.b + 12}"/>`;
    // the other levels, faint, so the whole surface can be read
    for (const [, v] of LEVELS[S.mode]) { if (v < 0 || v === pos) continue; let d = ""; for (let i = 0; i <= 60; i++) { const s = i / 60 * along, q = deepOf(top ? field(s, v * S.H) : field(v * S.W, s)); d += (i ? "L" : "M") + f1(X(s, q)) + " " + f1(Y(s, q)); } o += `<path class="gh" d="${d}"/>`; }
    // the slats themselves
    if (top === (S.dir === "v")) { const pitch = S.t + S.gap, k = Math.max(1, Math.floor((along + S.gap) / pitch)), s0 = (along - (k * pitch - S.gap)) / 2 + S.t / 2; for (let i = 0; i < k; i++) { const s = s0 + i * pitch, q = dep(s), a = Math.max(1, S.t * sA); if (S.items.some((it) => it.mode === "cut" && (top ? s > it.x - S.clear && s < it.x + it.w + S.clear && pos * S.H > it.y - S.clear && pos * S.H < it.y + it.h + S.clear : s > it.y - S.clear && s < it.y + it.h + S.clear && pos * S.W > it.x - S.clear && pos * S.W < it.x + it.w + S.clear))) continue; o += top ? `<rect class="sl" x="${f1(X(s) - a / 2)}" y="${m.t}" width="${f1(a)}" height="${f1(q * sD)}"/>` : `<rect class="sl" x="${m.l}" y="${f1(Y(s) - a / 2)}" width="${f1(q * sD)}" height="${f1(a)}"/>`; } }
    else { let d = `M${f1(X(0, 0))} ${f1(Y(0, 0))}`; for (let i = 0; i <= 160; i++) { const s = i / 160 * along, q = dep(s); d += `L${f1(X(s, q))} ${f1(Y(s, q))}`; } o += `<path class="sl" d="${d}L${f1(X(along, 0))} ${f1(Y(along, 0))}Z"/>`; }
    // what is on the wall, seen from here
    for (const it of S.items) { const a = top ? it.x : it.y, b = top ? it.w : it.h, hit = top ? pos * S.H >= it.y && pos * S.H <= it.y + it.h : pos * S.W >= it.x && pos * S.W <= it.x + it.w, d0 = it.mode === "flat" ? S.min : 0, d1 = d0 + ({ shelf: 9, cabinet: 15 }[it.type] || 1.8), x = Math.min(X(a, d0), X(a + b, d1)), y = Math.min(Y(a, d0), Y(a + b, d1)); o += `<rect class="it${hit ? "" : " off"}" x="${f1(x)}" y="${f1(y)}" width="${f1(Math.abs(X(a + b, d1) - X(a, d0)))}" height="${f1(Math.abs(Y(a + b, d1) - Y(a, d0)))}"/>`; if (hit) o += top ? `<text class="lab" x="${f1(X(a + b / 2, 0))}" y="${m.t + 13}" text-anchor="middle">${esc(it.name || ITEMS[it.type].label)}</text>` : `<text class="lab" x="${m.l + 5}" y="${f1(Y(a + b / 2, 0) + 4)}">${esc(it.name || ITEMS[it.type].label)}</text>`; }
    // the line to shape, and its dots
    let d = ""; for (let i = 0; i <= 90; i++) { const s = i / 90 * along, q = deepOf(top ? field(s, pos * S.H) : field(pos * S.W, s)); d += (i ? "L" : "M") + f1(X(s, q)) + " " + f1(Y(s, q)); } o += `<path class="ln" d="${d}"/>`; const dots = [];
    for (let i = 0; i < n; i++) { const s = i / (n - 1) * along, q = base(i), x = X(s, q), y = Y(s, q); dots.push([x, y]); o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${plan && plan.i === i ? 11 : 8}" class="${plan && plan.i === i ? "on" : ""}"/>`; if (plan && plan.i === i) o += `<text class="tip" x="${f1(clamp(x, 40, w - 40))}" y="${f1(top ? y + 28 : y - 16)}" text-anchor="middle">${inch(Math.round(q * 4) / 4)}</text>`; }
    P.innerHTML = `<div class="sl-lv"><span>${top ? "Height" : "Place"}</span>${LEVELS[S.mode].map(([l, v]) => `<button type="button" data-lv="${v}" class="${v === at ? "on" : ""}">${l}</button>`).join("")}</div><svg width="${w}" height="${h}" role="img" aria-label="${top ? "The wall seen from above" : "The wall seen from the side"}">${o}${top ? `<text class="cap" x="${w / 2}" y="${m.t - 18}" text-anchor="middle">Wall, seen from above</text><text class="cap" x="${w / 2}" y="${h - m.b + 26}" text-anchor="middle">Room side</text>` : `<text x="${m.l - 18}" y="${m.t + 8}" text-anchor="end">Ceiling</text><text x="${m.l - 18}" y="${h - m.b}" text-anchor="end">Floor</text>`}</svg><p class="sl-hint">Drag the dots to shape ${at < 0 ? "the whole wall" : `this ${top ? "height" : "spot"}`}</p>`;
    P._dots = dots; P._map = { top, sD, m, h };
  }
  function wirePlan() {
    const P = $("sl-plan"); new ResizeObserver(() => { if (P.isConnected) drawPlan(); }).observe(P);
    P.addEventListener("click", (e) => { const b = e.target.closest("[data-lv]"); if (b) { S.at[S.mode] = +b.dataset.lv; drawPlan(); } });
    P.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); if (e.target.closest("button")) return; const b = P.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, top = P._map.top; let bi = -1, bd = 1e9;
      P._dots.forEach(([a, c], i) => { const d = top ? Math.abs(a - x) + Math.abs(c - y) * 0.35 : Math.abs(c - y) + Math.abs(a - x) * 0.35; if (d < bd) { bd = d; bi = i; } }); if (bd > 60) return;
      e.preventDefault(); P.setPointerCapture(e.pointerId); const was = S.pattern; toNet(); S.pattern = "custom"; S.touched = true; plan = { i: bi, grab: (top ? y - P._dots[bi][1] : x - P._dots[bi][0]), fresh: was !== "custom", sD: P._map.sD }; drawPlan();
    });
    P.addEventListener("pointermove", (e) => {
      if (!plan) return; const b = P.getBoundingClientRect(), { top, m } = P._map, i = plan.i, v = S.at[S.mode], pos = v < 0 ? 0.5 : v, want = clamp(((top ? e.clientY - b.top - m.t : e.clientX - b.left - m.l) - plan.grab) / P._map.sD, 0.75, 16);
      const now = deepOf(top ? curve(S.net.map((r) => r[i]), pos) : curve(S.net[i], pos)), dd = want - now; if (Math.abs(dd) < 0.01) return;
      const wt = (q) => v < 0 ? 1 : Math.exp(-(((q - v) / 0.15) ** 2)), cells = top ? S.net.map((r, k) => [k, i, wt(k / (ROWS - 1))]) : S.net[i].map((_, k) => [i, k, wt(k / (COLS - 1))]), D = cells.map(([r, c, k]) => deepOf(S.net[r][c]) + dd * k); room(Math.min(...D), Math.max(...D));
      cells.forEach(([r, c], k) => { S.net[r][c] = clamp((D[k] - S.min) / (S.max - S.min || 1), 0, 1); }); if (!plan.raf) { plan.raf = requestAnimationFrame(() => { if (plan) plan.raf = 0; drawPlan(); }); }
    });
    const up = () => { if (!plan) return; plan = null; redo(true); drawPlan(); }; P.addEventListener("pointerup", up); P.addEventListener("pointercancel", up); P.addEventListener("wheel", (e) => e.stopPropagation());
  }
  function render() {
    const f = S.form;
    el.innerHTML = `<div class="carve"><div class="carve-stage"><div class="viewer" id="sl-view">
        <div class="sl-plan" id="sl-plan" hidden></div>
        <div class="view-tabs" role="group" aria-label="View">${[["3d", "3D"], ["top", "Top view"], ["side", "Side view"]].map(([k, l]) => `<button type="button" data-mode2="${k}">${l}</button>`).join("")}</div>
        <div class="viewer-tools" id="sl-tools"><span class="pill views">${[["angle", "Angle"], ["front", "Front"], ["side", "Side"]].map(([k, l]) => `<button type="button" data-view="${k}">${l}</button>`).join("")}</span><span class="pill views" role="group" aria-label="What dragging does"><button type="button" data-grab="turn" title="Drag to turn the wall">Turn</button><button type="button" data-grab="move" title="Drag the TV, shelves and 3D shapes to move them">Move</button></span></div></div></div>
      <div class="panel"><div id="sl-controls" style="display:grid;gap:22px">${panel()}</div><div class="summary" id="sl-summary"></div>
        <div><h3><i>7</i>Send it to us</h3><div style="display:grid;gap:12px">
          <div class="row2"><label class="fld">Name *<input id="sl-name" autocomplete="name" value="${esc(f.name)}"></label><label class="fld">Phone<input id="sl-phone" type="tel" autocomplete="tel" value="${esc(f.phone)}"></label></div>
          <label class="fld">Email *<input id="sl-email" type="email" autocomplete="email" value="${esc(f.email)}"></label>
          <label class="fld">Notes (optional)<textarea id="sl-notes" placeholder="LED lighting, hidden wires, install, deadline…">${esc(f.notes)}</textarea></label>
          <button class="btn" type="button" id="sl-send">Send my slat wall <span class="arr">→</span></button>
          <p class="form-note muted" id="sl-note" style="font-size:13px">We'll check your measurements and email you a price. Your 3D pictures and slat shapes are attached for us automatically.</p></div></div></div></div>`;
    for (const k of ["name", "phone", "email", "notes"]) $("sl-" + k).addEventListener("input", (e) => (f[k] = e.target.value));
    $("sl-send").addEventListener("click", send);
    el.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => view(b.dataset.view)));
    const grab = (k) => { S.grab = k; drag = null; $("sl-view").style.cursor = k === "move" ? "" : "grab"; el.querySelectorAll("[data-grab]").forEach((b) => { b.classList.toggle("on", b.dataset.grab === k); b.setAttribute("aria-pressed", b.dataset.grab === k); }); };
    el.querySelectorAll("[data-grab]").forEach((b) => b.addEventListener("click", () => grab(b.dataset.grab))); grab("turn");
    el.querySelectorAll("#sl-view [data-mode2]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode2)));
    const c = $("sl-controls");
    Site.numberBoxes(c); wireDrop(); sync();
    c.addEventListener("input", (e) => {
      const i = e.target, d = i.dataset, v = parseFloat(i.value); if (i.type !== "range" || !Number.isFinite(v)) return;
      if (d.n) { S[d.n] = v; if (d.n === "min" && S.max < v) S.max = v; if (d.n === "max" && S.min > v) S.min = v; if (d.n === "W" || d.n === "H") { S.items.forEach(fit); for (const m of S.models) { m.x = Math.min(m.x, S.W); m.y = Math.min(m.y, S.H); } } if (["min", "max", "L", "C", "swing", "angle", "shift"].includes(d.n)) S.touched = true; sync(); later(d.n !== "W" && d.n !== "H"); }
      else if (d.f) { const it = S.items[+d.i]; it[d.f] = v; it.auto = false; if (it.type === "tv" && (d.f === "w" || d.f === "h")) { it.size = 0; const t = c.querySelector(`[data-tv="${d.i}"]`); if (t) t.value = ""; } fit(it); sync(); later(true); }
      else if (d.m) { const m = S.models[+d.mi]; if (!m) return; m[d.m] = v; m.auto = false; if (["yaw", "pitch", "roll"].includes(d.m)) { clearTimeout(scanTimer); scanTimer = setTimeout(() => { scan(m); later(true, 0); }, m.tri.length > 3e6 ? 250 : 40); } else { if (d.m === "sink" || d.m === "soft") shape(m); later(true); } }
    });
    c.addEventListener("change", (e) => {
      const i = e.target, d = i.dataset, v = parseFloat(i.value);
      if (d.n === "W" || d.n === "H") { redo(false); }                                     // the limits of the other sliders depend on the wall
      else if (d.tv != null) { const it = S.items[+d.tv], mid = it.x + it.w / 2; it.size = v || 0; if (v) { Object.assign(it, tvDims(v)); it.x = r1(mid - it.w / 2); } fit(it); redo(true); }
    });
    c.addEventListener("input", (e) => { if ("name" in e.target.dataset) S.items[+e.target.dataset.i].name = e.target.value; });
    c.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.sample) { b.disabled = true; Site.loadScript("skull.js").then(() => { useModel(unpack(window.SKULL_SAMPLE), "Skull", null, "z"); if (el) redo(true); }).catch((err) => { b.disabled = false; const n = $("sl-model-note"); if (n) n.textContent = err.message || "The sample couldn't load. Try your own model."; }); }
      else if (d.mode2) setMode(d.mode2);
      else if (d.net) { netTool(d.net); later(true); drawPlan(); }
      else if (d.open) { if (S.open === d.open) { S.open = ""; const c2 = b.closest("[data-card]"); c2.querySelector(".sl-body").hidden = true; b.setAttribute("aria-expanded", false); } else pickCard(d.open); }
      else if (d.spread) { S.models.forEach((m) => (m.auto = false)); spread(S.models); redo(true); }
      else if (d.swap) pickModel(+d.swap);
      else if (d.mcenter) { const m = S.models[+d.mcenter]; m.x = S.W / 2; m.y = S.H / 2; m.auto = false; sync(); later(true); }
      else if (d.turn) { const [i, k, a] = d.turn.split(","), m = S.models[+i]; m[k] = ((m[k] + +a + 180) % 360 + 360) % 360 - 180; scan(m); sync(); later(true); }
      else if (d.copy) { const i = +d.copy.slice(1); if (d.copy[0] === "m") { if (S.models.length < 12) placeModel({ ...S.models[i] }); } else { const it = { ...S.items[i], auto: false }, f = freeSpot(it.w, it.h, it.x + it.w / 2, it.y + it.h / 2); if (f) [it.x, it.y] = f.map(r1); else { it.x += 4; it.y += 4; } fit(it); S.items.push(it); S.open = "i" + (S.items.length - 1); } redo(true); }
      else if (d.del) { (d.del[0] === "m" ? S.models : S.items).splice(+d.del.slice(1), 1); S.open = ""; S.modelNote = ""; redo(true); }
      else if (d.add) {
        const t = ITEMS[d.add], it = { type: d.add, w: t.w, h: t.h, mode: t.mode, name: "", x: 0, y: { tv: 40, fireplace: 10, shelf: 24, window: 36, outlet: 14, other: 36 }[d.add] || 0 }; if (d.add === "tv") it.size = 65;
        let f = null; for (const k of ["shelf", "cabinet", "other", "fireplace"].includes(d.add) ? [1, 0.75, 0.5, 0.35] : [1]) { const w = r1(Math.min(t.w, S.W) * k); if ((f = freeSpot(w, Math.min(it.h, S.H), S.W / 2, it.y + it.h / 2))) { it.w = w; break; } }
        if (d.add === "door") f = null; if (f) [it.x, it.y] = f.map(r1); else it.x = r1((S.W - it.w) / 2);
        fit(it); S.items.push(it); S.items.forEach((q) => (q.auto = false)); S.open = "i" + (S.items.length - 1); redo(true); }
      else if (d.mid) { const it = S.items[+d.mid]; it.x = r1((S.W - it.w) / 2); redo(true); }
      else if (d.g && d.g.startsWith("mode")) { S.items[+d.g.slice(4)].mode = d.k; redo(true); }
      else if (d.g) { if (d.g === "pattern") { S.touched = true; if (d.k === "custom") toNet(); } S[d.g] = d.k; redo(true); drawPlan(); }
    });
    wirePlan(); setMode(S.mode);
  }
  function fit(it) { it.w = Math.min(it.w, S.W); it.h = Math.min(it.h, S.H); it.x = clamp(it.x, 0, S.W - it.w); it.y = clamp(it.y, 0, S.H - it.h); }

  window.Slats = {
    async mount(target) {
      el = target;
      await Site.loadThree();
      if (el !== target) return;
      initGL(); render(); attach(); rebuild(false);
    },
    unmount() { el = null; clearTimeout(timer); ro && ro.disconnect(); },
    _state: S, _dxf: () => dxf().text(), _step: step, _rhino: rhinoFile, warm: rhinoLib, _stats: () => stats,
  };
})();
