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
  const BACK = { black: { label: "Black", color: "#161514" }, match: { label: "Same as slats" }, white: { label: "White", color: "#e6e2d9" }, none: { label: "Painted like the wall", color: "#ddd7cc" } };      // slats always hang on a panel; "none" makes it blend into the wall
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
    tv: { label: "TV", w: 56.7, h: 31.9, mode: "cut" }, bench: { label: "Bench", w: 72, h: 18, mode: "bench" }, fireplace: { label: "Fireplace", w: 50, h: 20, mode: "cut" }, shelf: { label: "Shelf", w: 48, h: 2, mode: "flat" }, cabinet: { label: "Cabinet", w: 72, h: 18, mode: "cut" },
    window: { label: "Window", w: 36, h: 48, mode: "cut" }, door: { label: "Door", w: 36, h: 80, mode: "cut" }, outlet: { label: "Outlet", w: 3, h: 4.75, mode: "cut" }, other: { label: "Something else", w: 24, h: 24, mode: "cut" },
  };
  const TVS = [32, 43, 50, 55, 65, 75, 77, 85, 98];
  const tvDims = (d) => ({ w: r1(d * 0.8716), h: r1(d * 0.4903) });
  const S = {
    W: 120, H: 94, dir: "v", t: 0.75, gap: 0.75, min: 1.5, max: 6, pattern: "waves", L: 80, C: 150, swing: 40, angle: 0, shift: 20, cx: 50, cy: 50, calm: 14, clear: 1, fill: "none", setback: 0.5,
    finish: "oak", back: "black",
    items: [], form: { name: "", email: "", phone: "", notes: "" },
  };
  S.models = [];                     // imported 3D shapes: { name, tri, w, x, y, depth, sink, soft, yaw, pitch, roll, up }
  S.open = "";
  // a hand-shaped wall: a net of depths, floor to ceiling (rows) and left to right (columns), 0 = shallowest, 1 = deepest
  const ROWS = 9, COLS = 13; S.net = Array.from({ length: ROWS }, () => Array(COLS).fill(0.5));
  S.mode = "3d"; S.at = { top: -1, side: -1 }; S.planEdit = "shapes";      // top and side view: drag the 3D shapes, or the dots of the waves
           // which height (or place across) the top and side views edit; -1 = the whole wall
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
  /* ready-made shapes: a small grid of heights, turned into a surface when it's picked */
  const SHAPES = { lion: "Lion", bear: "Bear", deer: "Deer", bull: "Bull", horse: "Horse", elephant: "Elephant", owl: "Owl", turtle: "Sea turtle", octopus: "Octopus", whale: "Whale tail", skull: "Skull", face: "Face", heart: "Heart", rose: "Rose", moon: "Moon", mountain: "Mountains", guitar: "Guitar" };
  function surface(b64) {
    const t = atob(b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); const dv = new DataView(u.buffer), w = dv.getUint16(0, true), h = dv.getUint16(2, true), k = dv.getFloat32(4, true) / 65534, o = [], at = (x, y) => dv.getUint16(8 + (y * w + x) * 2, true);
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b]) => [a, h - 1 - b, at(a, b)]).filter((q) => q[2]); if (c.length < 3) continue; for (let i = 2; i < c.length; i++) for (const q of [c[0], c[i - 1], c[i]]) o.push(q[0], q[1], (q[2] - 1) * k); }
    return new Float32Array(o);
  }
  const chosen = () => { const i = S.open && S.open[0] === "m" ? +S.open.slice(1) : S.models.length - 1; return S.models[i] ? i : S.models.length - 1; };      // the shape whose card is open, or the last one
  async function preset(k) {
    const skull = k === "skull"; await Site.loadScript(skull ? "skull.js" : `vendor/shapes/${k}.js`); if (!el) return;
    const tri = skull ? unpack(window.SKULL_SAMPLE) : surface(window.SLAT_SHAPES[k]), i = chosen(), swap = !S.addShape && i >= 0 && S.models[i].preset ? i : -1, was = S.models[swap];
    useModel(tri, SHAPES[k], null, skull ? "z" : undefined, swap, { preset: k, sink: skull ? 45 : 0 }); S.addShape = false;
    if (was) { const m = S.models[swap]; m.auto = was.auto; if (!S.items.length && S.models.every((q) => q.auto)) spread(S.models); else { m.w = r1(Math.min(m.w, S.H * 0.95 / m.scan.ar)); m.depth = Math.round(clamp(m.w * m.scan.deep * 0.3, 2, 12) * 4) / 4; } }
    redo(true);
  }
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
  function useModel(tri, name, blob, up, swap = -1, more = {}) {
    if (!tri.length) throw new Error("No 3D shape was found in that file.");
    for (let i = 0; i < tri.length; i += 997) if (!Number.isFinite(tri[i])) throw new Error("That file looks damaged. Try saving it again.");
    if (swap < 0 && S.models.length >= 12) throw new Error("That's the most shapes one wall can hold. Remove one first.");
    const m = { name, blob, tri, up, w: 10, x: S.W / 2, y: S.H / 2, depth: 6, sink: 45, soft: 1, yaw: 0, pitch: 0, roll: 0, ...more }; scan(m);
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
  const seat = (m) => S.pattern === "flat" ? S.max : S.min + (S.max - S.min) * field(clamp(m.x, 0, S.W), clamp(m.y, 0, S.H));      // the slat depth a 3D shape starts from
  function wallAt(x, y) {
    let f = field(x, y);
    if (S.pattern !== "flat") for (const it of S.items) { if (it.type === "bench") continue;      // settle down toward every item so nothing sticks out in front of it
      const g = reach(it), dx = Math.max(it.x - g - x, x - it.x - it.w - g, 0), dy = Math.max(it.y - g - y, y - it.y - it.h - g, 0), d = Math.hypot(dx, dy);
      f *= S.calm > 0 ? smooth(d / S.calm) : d > 0 ? 1 : 0;
    }
    let d = S.min + (S.max - S.min) * f, up = 0;
    for (const m of S.models) { const c = modelAt(m, x, y, m.C); if (c <= 0.001) continue; const ref = seat(m); d = d * (1 - c) + ref * c; up = Math.max(up, m.depth * modelAt(m, x, y, m.E)); }
    d += up;
    return d;
  }
  /* A bench: the slats run out to DEPTH from the floor up to the seat, turn a rounded edge, run flat, and curve up into the wall again. EASE is how far it takes to fade out at each side. */
  const RISE = 0.06, TOE = 3, benches = () => S.items.filter((it) => it.type === "bench");
  const sides = (b, x) => { const o = Math.max(b.x - x, x - b.x - b.w, 0); return o <= 0 ? 1 : o >= b.ease ? 0 : 1 - smooth(o / b.ease); };
  function sit(b, x) {      // the bench as one slat sees it: its seat, and how round its edges are
    const k = sides(b, x); if (!k) return null; const low = (y) => { const d = wallAt(x, y); return d + (b.depth - TOE * (1 - smooth(y / (b.h * 0.7))) - d) * k; }, room = low(b.h) - wallAt(x, b.h + RISE);
    return { h: b.h, low, room, r: Math.min(1.25, room * 0.25), R: Math.min(3, room * 0.4) };
  }
  function depthAt(x, y, B) {
    for (const q of B || benches().map((b) => sit(b, x))) {
      if (!q) continue; const { h, low, room, r, R } = q; if (room < 0.4) { if (y <= h) return low(y); continue; } if (y >= h + RISE + R) continue;
      if (y <= h - r) return low(y); if (y <= h) return low(y) - r + Math.sqrt(Math.max(0, r * r - (y - h + r) ** 2));
      if (y < h + RISE) { const a = low(h) - r, b = wallAt(x, h + RISE) + R; return a + (b - a) * (y - h) / RISE; }
      return wallAt(x, y) + R - Math.sqrt(Math.max(0, R * R - (R - (y - h - RISE)) ** 2));
    }
    return wallAt(x, y);
  }
  const corner = (q) => { const o = []; if (q.room >= 0.4) { for (let i = 0; i <= 8; i++) o.push(q.h - q.r + q.r * Math.sin(i / 16 * Math.PI)); for (let i = 0; i <= 16; i++) o.push(q.h + RISE + q.R * (1 - Math.cos(i / 32 * Math.PI))); } else o.push(q.h, q.h + RISE); return o; };      // the heights where the bench bends
  /* The wall is closed off left and right by a finished end slat: it runs all the way back to the wall, covers the edge of the panel and the cleats, has no hooks, and is pin nailed on last.
     Upright walls: the first and last slat, so the spacing is evened out to land exactly on both edges. Level walls: an upright board at each side that also covers the slat ends. */
  const layout = () => { const v = S.dir === "v", t = S.t; if (v) { const n = Math.max(3, Math.round((S.W - t) / (t + S.gap)) + 1), pitch = (S.W - t) / (n - 1); return { n, pitch, gap: pitch - t, start: t / 2 }; } const pitch = t + S.gap, n = Math.max(1, Math.floor((S.H - 0.75 + S.gap) / pitch)); return { n, pitch, gap: S.gap, start: (S.H - (n * pitch - S.gap)) / 2 + t / 2 }; };
  const along = () => S.dir === "v" ? [0, S.H] : [S.t, S.W - S.t], over = () => S.dir === "v" ? [S.t, S.W - S.t] : [0, S.H];      // where the hooked slats and the back panel start and stop
  const slim = () => S.W - 2 * S.t < 16.5;      // level slats this short leave no room for a French cleat beside their hooks
  function pieces() {   // every slat, split where it meets an item
    const v = S.dir === "v", { n, pitch, start } = layout(), out = [], ends = [];
    const make = (c, upright, lo, hi, cuts, tag, to) => {
      let segs = [[lo, hi]];
      for (const it of S.items) {
        if (it.mode !== "cut") continue;
        const g = S.clear, [a0, a1, b0, b1] = upright ? [it.x - g, it.x + it.w + g, it.y - g, it.y + it.h + g] : [it.y - g, it.y + it.h + g, it.x - g, it.x + it.w + g];
        if (c + S.t / 2 <= a0 || c - S.t / 2 >= a1) continue;
        segs = segs.flatMap(([p, q]) => b1 <= p || b0 >= q ? [[p, q]] : [[p, b0], [b1, q]].filter(([k, l]) => l - k > 1.5));
      }
      segs = segs.flatMap(([p, q]) => { if (q - p <= JOINT.sheetL + 1e-6) return [[p, q]]; const c = [p, ...cuts.filter((x) => x > p + 4 && x < q - 4), q]; if (c.some((x, i) => i && x - c[i - 1] > JOINT.sheetL + 1e-6)) { const m = Math.ceil((q - p) / JOINT.sheetL); c.splice(1, c.length - 2, ...Array.from({ length: m - 1 }, (_, i) => p + (q - p) * (i + 1) / m)); } return c.slice(1).map((x, i) => [c[i] + (i ? 0.015 : 0), x - (i < c.length - 2 ? 0.015 : 0)]); });      // nothing longer than a sheet
      segs.forEach(([p, q], k) => {
        const m = clamp(Math.ceil((q - p) / (S.models.length ? 0.4 : S.pattern === "flat" ? 200 : 1)), 1, 900), pts = [];
        const seats = upright ? benches().map((b) => sit(b, c)).filter((b) => b && p < b.h + RISE + b.R) : [], at = []; for (let j = 0; j <= m; j++) at.push(p + (q - p) * j / m);
        if (seats.length) { const keep = seats.flatMap(corner).filter((x) => x > p + 0.01 && x < q - 0.01); for (const x of keep) at.push(x); at.sort((a, b) => a - b); const fixed = new Set(keep); for (let j = at.length - 2; j > 0; j--) if (!fixed.has(at[j]) && (at[j + 1] - at[j] < 0.05 || at[j] - at[j - 1] < 0.05)) at.splice(j, 1); for (let j = at.length - 2; j > 0; j--) if (at[j + 1] - at[j] < 0.002) at.splice(j, 1); }
        for (const x of at) pts.push([x, upright ? depthAt(c, x, seats) : depthAt(x, c, [])]);
        to.push({ ...tag, name: tag.name + (segs.length > 1 ? (tag.end ? " " : "") + alpha(k) : ""), c, pts, len: q - p, deep: Math.max(...pts.map((a) => a[1])), bench: seats.length > 0 });
      });
    };
    const [lo, hi] = along(), cuts = seamsOf(lo, hi).slice(1, -1), tall = seamsOf(0, S.H).slice(1, -1);
    for (let i = 0; i < n; i++) { const c = start + i * pitch, end = v && (i === 0 || i === n - 1); make(c, v, lo, hi, cuts, end ? { slat: i + 1, name: i ? "right" : "left", end } : { slat: i + 1, name: String(i + 1) }, end ? ends : out); }
    if (!v) for (const [c, name] of [[S.t / 2, "left"], [S.W - S.t / 2, "right"]]) make(c, true, 0, S.H, tall, { slat: name === "left" ? 0 : n + 1, name, end: true }, ends);
    return { list: out, ends, n };
  }

  /* ---------- fillers: a thin strip between two slats that keeps dust out ----------
     Only BAND deep front to back, whatever the slat depth, and it follows the lower of its two neighbors, SETBACK behind their front edge.
     Each one is fastened to the side of one slat, so the pair hangs as one piece and the next slat slides past it. */
  const BAND = 0.75, PLAY = 0.03, fillT = () => layout().gap - PLAY;
  function fillers(list) {
    if (S.fill === "none") return []; const v = S.dir === "v", by = new Map(), out = []; for (const p of list) by.set(p.slat, [...(by.get(p.slat) || []), p]);
    const read = (p) => { let k = 0; return (x) => { while (k > 0 && p.pts[k][0] > x) k--; while (k < p.pts.length - 2 && p.pts[k + 1][0] < x) k++; const [a, b] = [p.pts[k], p.pts[k + 1]], t = clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1); return a[1] + (b[1] - a[1]) * t; }; };
    for (const [n, own] of by) {      // own: the slat it is fastened to. Upright: the one on its left. Level: the one above it
      const next = by.get(v ? n + 1 : n - 1); if (!next) continue; const mine = [];
      for (const p of own) for (const q of next) {
        const a = Math.max(p.pts[0][0], q.pts[0][0]), b = Math.min(p.pts[0][0] + p.len, q.pts[0][0] + q.len); if (b - a < 1) continue;
        const bench = p.bench || q.bench, m = clamp(Math.ceil((b - a) / (bench ? 0.25 : S.models.length ? 0.4 : S.pattern === "flat" ? 200 : 1)), 1, 900), A = read(p), B = read(q), pts = [], z = bench ? Math.floor(S.setback / ((b - a) / m)) : 0; for (let i = 0; i <= m; i++) { const x = a + (b - a) * i / m; let d = 1e9; for (let k = -z; k <= z; k++) { const u = x + k * (b - a) / m; if (u >= a && u <= b) d = Math.min(d, Math.min(A(u), B(u)) - Math.sqrt(Math.max(0, S.setback ** 2 - (u - x) ** 2))); } pts.push([x, Math.max(0.25, d)]); }      // on a bench it also stays that far below the seat
        const st = (b - a) / m, r = Math.min(m, Math.floor(BAND / st)), back = pts.map(([x], i) => { let d = pts[i][1] - BAND; for (let k = -r; k <= r; k++) { const j = pts[i + k]; if (j) d = Math.min(d, j[1] - Math.sqrt(Math.max(0, BAND * BAND - k * k * st * st))); } return [x, Math.max(0, d)]; });      // the same strength on steep parts as on flat ones
        mine.push({ slat: n, own: p, bench, c: p.c + (v ? 1 : -1) * (S.t + fillT()) / 2, pts, back, len: b - a, deep: Math.max(...pts.map((q) => q[1])) });
      }
      mine.forEach((f, i) => out.push({ ...f, name: `F${n}${mine.length > 1 ? alpha(i) : ""}` }));
    }
    return out;
  }
  /* Under a bench, a block stands between every two slats just behind the front, from the floor nearly up to the seat. It keeps the tall thin slats from leaning sideways when people sit down. */
  function blocks(list) {
    const out = []; if (S.dir !== "v") return out; const all = list.slice().sort((a, b) => a.slat - b.slat);
    for (const b of benches()) { const top = Math.min(b.h - 2.5, b.h - S.setback - 1.5); if (top < 4) continue;
      for (const p of all) { const q = all.find((o) => o.slat === p.slat + 1 && o.pts[0][0] < 0.1 && o.len > top); if (!q || p.pts[0][0] > 0.1 || p.len <= top || !sides(b, p.c) || !sides(b, q.c)) continue; const f = Math.min(...[...p.pts, ...q.pts].filter(([s]) => s <= top).map((a) => a[1])); if (f < 8) continue; const y = f - Math.max(1.5, S.fill === "none" ? 0 : S.setback + BAND + 0.5); out.push({ name: `B${p.slat}`, slat: p.slat, c: p.c + (S.t + fillT()) / 2, y, top }); } }
    return out;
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
    cam.position.set(tgt.x + dist * Math.sin(yaw) * Math.cos(pitch), Math.max(2, tgt.y + dist * Math.sin(pitch)), tgt.z + dist * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(tgt); Site.shift(R, cam, tgt, Math.max(S.W, S.H) * 0.6); if (R.pan && cam.position.y < 2) { R.pan.y += 2 - cam.position.y; cam.position.y = 2; } R.r.render(R.sc, cam);
  }
  function slatMesh(list, wide = S.t, mat, v = S.dir === "v", foot = 0) {
    let nv = 0, ni = 0; for (const p of list) { const m = p.pts.length; nv += m * 6 + 8; ni += (m - 1) * 18 + 12; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni), h = wide / 2; let k = 0, q = 0;
    const put = (s, c, z, ns, nc, nz, u, w, f) => { const a = k * 3; if (v) { P[a] = c; P[a + 1] = s; N[a] = nc; N[a + 1] = ns; } else { P[a] = s; P[a + 1] = c; N[a] = ns; N[a + 1] = nc; } P[a + 2] = z; N[a + 2] = nz; U[k * 2] = u; U[k * 2 + 1] = w; C[a] = C[a + 1] = C[a + 2] = f; return k++; };
    const tri = (a, b, c, flip) => { I[q++] = a; I[q++] = flip ? c : b; I[q++] = flip ? b : c; };
    for (const p of list) {
      const rnd = (n) => { const x = Math.sin(p.slat * 127.1 + n * 311.7) * 43758.5; return x - Math.floor(x); }, u0 = rnd(1) * 9, w0 = rnd(2) * 9, tone = 0.88 + rnd(3) * 0.2, m = p.pts.length, b = k;
      p.pts.forEach(([s, d], j) => {
        const A = p.pts[Math.max(0, j - 1)], B = p.pts[Math.min(m - 1, j + 1)], g = (B[1] - A[1]) / (B[0] - A[0]), l = Math.hypot(g, 1), u = u0 + s / 34;
        put(s, p.c - h, d, -g / l, 0, 1 / l, u, w0, tone); put(s, p.c + h, d, -g / l, 0, 1 / l, u, w0 + S.t / 14, tone);
        for (const e of [-1, 1]) { put(s, p.c + e * h, foot, 0, e, 0, u, w0 + 0.4, tone * (foot ? 0.8 : 0.4)); put(s, p.c + e * h, d, 0, e, 0, u, w0 + 0.4 + d / 14, tone * 0.96); }
      });
      for (let j = 0; j < m - 1; j++) {
        const o = b + j * 6, n = o + 6;
        tri(o, o + 1, n, !v); tri(o + 1, n + 1, n, !v);                       // front
        tri(o + 2, o + 3, n + 2, !v); tri(o + 3, n + 3, n + 2, !v);           // one side
        tri(o + 4, n + 4, o + 5, !v); tri(n + 4, n + 5, o + 5, !v);           // other side
      }
      for (const [j, e] of [[0, -1], [m - 1, 1]]) { const [s, d] = p.pts[j], a = put(s, p.c - h, foot, e, 0, 0, 0, w0, tone * 0.7), b1 = put(s, p.c + h, foot, e, 0, 0, 0.02, w0, tone * 0.7), c1 = put(s, p.c + h, d, e, 0, 0, 0.02, w0 + d / 14, tone), d1 = put(s, p.c - h, d, e, 0, 0, 0, w0 + d / 14, tone), f = (e > 0) === v; tri(a, b1, c1, f); tri(a, c1, d1, f); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.BufferAttribute(U, 2)); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const m = mat || material(FINISH[S.finish], true); m.side = THREE.DoubleSide; const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; me.userData.slats = true; return me;
  }
  function box(w, h, d, x, y, z, m, it) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x + w / 2, y + h / 2, z + d / 2); me.castShadow = me.receiveShadow = true; if (it) me.userData.item = it; R.g.add(me); return me; }
  const plain = (c, rough = 0.6, extra) => new THREE.MeshStandardMaterial({ color: lin(c), roughness: rough, ...extra });
  function drawItem(it) {
    if (it.type === "bench") return;      // the slats make it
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
    if (!el || !R.r) return; if (slim() && S.dir === "h") { S.dir = "v"; S.dirNote = true; clearTimeout(rebuild.t); rebuild.t = setTimeout(() => el && redo(true), 400); }
    if (R.g) { R.sc.remove(R.g); R.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    R.g = new THREE.Group(); R.sc.add(R.g);
    const all = pieces(), side = Math.max(90, S.W * 1.1), top = Math.max(S.H * 1.6, 160);
    box(S.W + 2 * side, top, 1, -side, 0, -2.5, plain("#ddd7cc", 0.95)).castShadow = false; box(S.W + 2 * side, 1, 150, -side, -1, -2.5, material({ tex: "oak" })).castShadow = false; for (const [x, w] of [[-side, side], [S.W, side]]) box(w, 5, 0.7, x, 0, -1.5, plain("#f1eee7", 0.6)).castShadow = false;
    box(S.W - 2 * S.t, S.H, 0.75, S.t, 0, -0.75, S.back === "match" ? material(FINISH[S.finish]) : plain(BACK[S.back].color, 0.95));
    R.g.add(slatMesh(all.list)); R.g.add(slatMesh(all.ends, S.t, undefined, true, -1.5)); all.fill = fillers(S.dir === "v" ? [...all.ends, ...all.list].sort((a, b) => a.slat - b.slat) : all.list); if (all.fill.length) R.g.add(slatMesh(all.fill, fillT(), material(S.fill === "black" ? { color: "#1d1c1b" } : FINISH[S.finish], true))); S.items.forEach(drawItem);
    all.blocks = blocks([...all.ends, ...all.list]); for (const b of all.blocks) box(fillT(), b.top, BAND, b.c - fillT() / 2, 0, b.y - BAND, material(FINISH[S.finish])).userData.slats = true;
    const big = Math.max(S.W, S.H); R.sun.position.set(-big * 0.75, S.H + big * 0.7, big * 1.0); R.sun.target.position.set(S.W / 2, S.H / 2, 0);
    const c = R.sun.shadow.camera; c.left = c.bottom = -big * 0.95; c.right = c.top = big * 0.95; c.near = 1; c.far = big * 4; c.updateProjectionMatrix();
    if (!keep) view(R.view || "angle", true);
    totals(all); mark(); draw(); if (S.mode !== "3d" && !plan) drawPlan();
  }
  function view(k, quiet) {
    R.view = k; const a = R.cam.aspect || 1.3, need = Math.max(S.H * 1.34, S.W * (k === "side" ? 0.8 : 1.2) / a);
    [R.yaw, R.pitch] = { angle: [-0.62, 0.09], front: [0, 0], side: [-1.22, 0.05] }[k]; R.dist = need / 2 / Math.tan(15 * Math.PI / 180) + 8; R.tgt.set(S.W / 2, S.H * 0.49, 2); if (R.pan) R.pan.set(0, 0, 0);
    if (!quiet) draw();
  }
  function mark() {      // the picked thing: a box around it in the 3D view, and its buttons
    const B = $("sl-bar"), sel = parts().find((a) => a.k === S.open);
    if (B) { B.innerHTML = sel ? `<b>${esc(nameOf(sel))}</b><button type="button" data-bar="copy">Copy</button><button type="button" data-bar="del">Delete</button>` : S.gone ? `<b>${esc(S.gone)} deleted</b><button type="button" data-bar="undo">Undo</button>` : parts().length ? `<b>${matchMedia("(pointer: fine)").matches ? "Click" : "Tap"} an item to move or delete it</b>` : ""; B.classList.toggle("tip", !sel && !S.gone); B.hidden = !B.innerHTML; }
    if (!R.sc) return; if (R.sel) { R.sc.remove(R.sel); R.sel.children.forEach((c) => c.geometry.dispose()); R.sel.userData.mat.dispose(); R.sel = null; } if (!sel || S.mode !== "3d") return;
    const [x, y, w, h] = box4(sel.q), z0 = sel.q.mode === "flat" ? S.min : 0, z1 = sel.m ? seat(sel.q) + sel.q.depth : sel.q.type === "bench" ? sel.q.depth : z0 + ({ shelf: 9, cabinet: 15.7 }[sel.q.type] || 2);
    const D = [w + 1.5, h + 1.5, z1 - z0 + 1], mat = new THREE.MeshBasicMaterial({ color: 0xe8591a, depthTest: false, transparent: true }), T = Math.max(0.5, Math.max(S.W, S.H) / 220); R.sel = new THREE.Group(); R.sel.userData.mat = mat;
    for (let k = 0; k < 3; k++) for (const u of [-1, 1]) for (const o of [-1, 1]) { const a = (k + 1) % 3, c = (k + 2) % 3, sz = [T, T, T]; sz[k] = D[k] + T; const bar = new THREE.Mesh(new THREE.BoxGeometry(...sz), mat), at = [0, 0, 0]; at[a] = u * D[a] / 2; at[c] = o * D[c] / 2; bar.position.set(...at); bar.renderOrder = 9; R.sel.add(bar); }
    R.sel.position.set(x + w / 2, y + h / 2, (z0 + z1) / 2 + 0.3); R.sc.add(R.sel);
  }
  const redraw = Site.live((keep) => rebuild(keep)), later = (keep = true) => redraw(keep), rescan = Site.live((m) => { scan(m); later(true); });
  function attach() {
    const v = $("sl-view"); v.prepend(R.r.domElement); ro && ro.disconnect();
    let first = true; ro = new ResizeObserver(() => { const w = v.clientWidth, h = v.clientHeight; R.r.setSize(w, h, false); R.cam.aspect = w / Math.max(1, h); R.cam.updateProjectionMatrix(); if (first && R.g) { first = false; view(R.view || "angle", true); } draw(); }); ro.observe(v);
    const pts = new Map(), ray = new THREE.Raycaster(), pan = Site.panner(v, () => R, draw, $("sl-tools").querySelector('[data-view="angle"]')); let pinch = 0;
    const aim = (e) => { const b = v.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, R.cam); return ray; };
    const onWall = (e, z) => aim(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), new THREE.Vector3());
    let tap = null;      // where a press started and what was under it; it only counts as a click if the finger stays put
    const under3d = (e) => {      // what is on the wall under the pointer
      if (!R.g) return null; const hit = aim(e).intersectObjects(R.g.children)[0]; if (!hit) return null; const it = hit.object.userData.item, p = hit.point; if (it) return { k: "i" + S.items.indexOf(it), q: it, z: p.z };
      if (p.z < -1 || p.y < 0.01 || p.x < 0 || p.x > S.W || p.y > S.H) return null; const m = S.models.slice().reverse().find((q) => modelAt(q, p.x, p.y, q.C) > 0.4); if (m) return { k: "m" + S.models.indexOf(m), q: m, z: p.z, m: true };
      const b = benches().find((q) => p.y < q.h + 2 && p.x > q.x - q.ease * 0.5 && p.x < q.x + q.w + q.ease * 0.5); return b ? { k: "i" + S.items.indexOf(b), q: b, z: p.z } : null;
    };
    v.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, .sl-bar")) return; v.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); if (drag) end3d(); tap = null; if (pts.size > 1 || (e.pointerType === "mouse" && e.button)) return;
      const hit = under3d(e); tap = { x: e.clientX, y: e.clientY, hit }; if (hit && hit.k === S.open && !pan.on(e)) { const p = onWall(e, hit.z); if (p) { drag = { ...hit, dx: p.x - hit.q.x, dy: p.y - hit.q.y, was: now() }; v.style.cursor = "grabbing"; } }
    });
    const end3d = () => { const d = drag; drag = null; if (d && d.did) { remember(d.was); later(true, 0); } };
    v.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) { if (e.pointerType === "mouse" && R.g && !e.target.closest(".sl-bar")) { const it = (aim(e).intersectObjects(R.g.children.filter((o) => !o.userData.slats))[0] || { object: { userData: {} } }).object.userData.item; v.style.cursor = !it ? "grab" : S.open === "i" + S.items.indexOf(it) ? "move" : "pointer"; } return; }
      const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap = null;
      if (pts.size === 1 && drag) {
        if (tap) return; const p = onWall(e, drag.z), q = drag.q; if (!p) return; const w = drag.m ? 0 : q.w, h = drag.m ? 0 : q.h; drag.did = true; q.auto = false;
        q.x = clamp(nearest(p.x - drag.dx), 0, Math.max(0, S.W - w)); q.y = clamp(nearest(p.y - drag.dy), 0, Math.max(0, S.H - h)); if (Math.abs(q.x + w / 2 - S.W / 2) < 1.5) q.x = r1((S.W - w) / 2); if (!drag.m) fit(q);
        sync(); if (!drag.busy) { const d = drag; d.busy = true; requestAnimationFrame(() => { d.busy = false; rebuild(true); }); }
      }
      else if (pts.size === 1 && pan.one(e, e.clientX - px, e.clientY - py)) return;
      else if (pts.size === 1) { R.yaw = clamp(R.yaw - (e.clientX - px) * 0.007, -1.45, 1.45); R.pitch = clamp(R.pitch + (e.clientY - py) * 0.006, -0.15, 1.2); draw(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); pan.two(e.clientX - px, e.clientY - py); if (pinch) { R.dist = clamp(R.dist * pinch / d, 40, 1800); draw(); } pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; if (tap && e.type === "pointerup") pickCard(tap.hit ? tap.hit.k : ""); tap = null; end3d(); }; v.addEventListener("pointerup", up); v.addEventListener("pointercancel", up);
    v.addEventListener("wheel", (e) => { e.preventDefault(); R.dist = clamp(R.dist * Math.exp(e.deltaY * 0.001), 40, 1800); draw(); }, { passive: false });
  }

  /* ---------- numbers and files ---------- */
  const tally = () => { const n = {}; for (const it of S.items) { const k = ITEMS[it.type].label; n[k] = (n[k] || 0) + 1; } return Object.entries(n).map(([k, v]) => v > 1 ? `${v} × ${k}` : k).join(", "); };
  function totals({ list, ends, n, fill = [], blocks = [] }) {
    const wide = (p) => p.bench ? (p.deep + Math.max(...p.pts.filter((q) => q[0] > 30).map((q) => q[1]), S.min)) / 2 : p.deep, area = list.reduce((a, p) => a + (p.len + 0.5) * (wide(p) + under() + 0.4), 0) + ends.reduce((a, p) => a + (p.len + 0.5) * (wide(p) + 2), 0) + fill.reduce((a, f) => a + (f.len + 0.5) * (BAND + 0.5), 0), ft = [...list, ...ends].reduce((a, p) => a + p.len, 0) / 12;
    stats = { list, ends, blocks, n, ft, fill, sheets: Math.max(1, Math.ceil(area / (JOINT.sheetW * JOINT.sheetL) / 0.92)) };
    const s = $("sl-summary"); if (!s) return; const row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    s.innerHTML = row("Wall", `${inch(S.W)} wide × ${inch(S.H)} high`) + row("Slats", `${n}${list.length !== (S.dir === "v" ? n - 2 : n) ? ` (${list.length + (S.dir === "v" ? ends.length : 0)} pieces)` : ""}, ${inch(S.t)} thick`) + row("Ends", "Finished end slat on the left and right, back to the wall") + row("Back panel", "0.75″ thick, hung on French cleats, stands 1.5″ off the wall") + (stats.fill.length ? row("Between the slats", `${S.fill === "black" ? "Black" : "Matching"} filler, set back ${inch(S.setback)}`) : "") + row("Depth", S.models.length || benches().length ? `up to ${inch(Math.max(...list.map((p) => p.deep)))}` : S.pattern === "flat" ? inch(S.max) : `${inch(S.min)} to ${inch(S.max)}`) + (S.models.length ? row(S.models.length > 1 ? "3D shapes" : "3D shape", S.models.length > 1 ? String(S.models.length) : esc(S.models[0].name)) : "") + (S.items.length ? row("On the wall", tally()) : "") + row("Total slat length", `${Math.round(ft)} ft`) + row("Material", `about ${stats.sheets} sheet${stats.sheets === 1 ? "" : "s"} (4 × 8 ft)`) + (along()[1] - along()[0] > JOINT.sheetL ? row("Seams", ((c) => `${c.length === 1 ? "One seam in the middle" : `${c.length} seams, evenly spaced`}, ${c.map((x) => inch(Math.round(x * 100) / 100)).join(", ").replace(/, ([^,]*)$/, " and $1")} from the ${S.dir === "v" ? "floor" : "left"}`)(seamsOf(...along()).slice(1, -1))) : "");
  }
  const flip = (L) => L.slice().reverse().map((g) => g.slice().reverse());
  function fillLoop(f, fit) { const front = fit(f.pts), back = flip(fit(f.back)), a = back[0][0], b = back[back.length - 1].slice(-1)[0], c = front[0][0], d = front[front.length - 1].slice(-1)[0], L = [...back]; if (Math.hypot(b[0] - c[0], b[1] - c[1]) > 1e-7) L.push([b, c]); L.push(...front); if (Math.hypot(d[0] - a[0], d[1] - a[1]) > 1e-7) L.push([d, a]); return L; }      // a filler's outline: (along, out from the panel)
  const fillFit = (Q, bench) => (P) => smoothFront({ bench, pts: P, len: P[P.length - 1][0] - P[0][0] }, Q);
  /* ---------- production: how the wall is built and hung ----------
     1. The wall halves of the French cleats are screwed to the studs, dead level. 2. The other halves and a few spacers are fixed to the back of each panel sheet, with every screw hidden under a slat, and the sheet drops onto the wall.
     3. Each slat's hooks go through slots in the panel, then the slat drops (or slides) by DROP and its hooks grip the back of the panel.
     Cleats and spacers hold the panel off the wall by STRIP, so the hooks have room. No part is over SHEETW × SHEETL, a 4 × 8 ft sheet with a 1 inch margin all round. Lengths are inches; "along" runs with the slats, "across" over them. */
  const JOINT = { panel: 0.75, strip: 0.75, neck: 2, drop: 0.75, lip: 0.625, slack: 0.03, ease: 0.04, every: 32, edgeW: 2, sheetW: 46, sheetL: 94, screw: 0.1875 };
  const bitR = () => S.t >= 0.75 ? 0.125 : 0.0625, slotLen = (n) => n + JOINT.drop + 0.0625;
  const alpha = (k) => (k > 25 ? String.fromCharCode(64 + Math.floor(k / 26)) : "") + String.fromCharCode(65 + k % 26);
  const seamsOf = (lo, hi) => { const n = Math.max(1, Math.ceil((hi - lo) / JOINT.sheetL - 1e-6)); return Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n); };      // where slats and panel sheets are joined so no part is longer than a sheet allows: always equal lengths, so one seam sits in the middle
  let built = null;
  function build() {      // hooks, sheets, cleats and screws for the current wall
    if (built && built.list === stats.list) return built;
    const [R0, R1] = along(), [A0, A1] = over(), v = S.dir === "v", J = JOINT, L = slotLen(J.neck), E = J.edgeW, cutsL = seamsOf(R0, R1), seams = cutsL.slice(1, -1), rows = [], hooks = new Map();
    const whole = (a, len) => seams.every((s) => a + len + 0.25 <= s - E + 1e-6 || a - J.drop - 0.25 >= s + E - 1e-6), near = (lo, hi, want, len = L) => { const f = rows.filter((a) => a >= lo - 1e-6 && a <= hi + 1e-6 && whole(a, len)).sort((a, b) => Math.abs(a - want) - Math.abs(b - want)); if (f.length) return f[0]; for (let d = 0; d <= hi - lo + 0.25; d += 0.25) for (const a of [want + d, want - d]) if (a >= lo - 1e-6 && a <= hi + 1e-6 && whole(a, len)) { rows.push(a); return a; } return null; };      // no hook ever lands on a joint between sheets
    for (const p of stats.list.slice().sort((a, b) => b.len - a.len)) {      // long slats choose the hook heights, shorter ones share them when they can
      const s0 = p.pts[0][0], s1 = s0 + p.len, key = s0.toFixed(4) + "/" + s1.toFixed(4); if (hooks.has(key)) continue; let out = [];
      if (p.len >= 13) {
        const lo = s0 + 2.25 + J.drop, hi = s1 - 2.25 - L, reach = Math.min(4, (hi - lo - L - 1) / 2), A = near(lo, lo + reach, lo), B = near(hi - reach, hi, hi);
        if (A !== null && B !== null) { const n = Math.ceil((B - A) / J.every); out = [A]; for (let i = 1; i < n; i++) { const w = A + (B - A) * i / n, m = Math.min(5, (B - A) / n - L - 1); out.push(near(w - m, w + m, w)); } out.push(B); } else out = [near(lo, hi, (lo + hi) / 2)];
        out = out.filter((a) => a !== null).map((a) => ({ a, neck: J.neck }));
      } else { const neck = Math.min(J.neck, p.len - J.drop - J.drop - 0.1625); if (neck >= 0.75) { const lo = s0 + J.drop, hi = s1 - slotLen(neck) - 0.1, a = neck === J.neck && hi - lo > 1 ? near(lo, hi, (lo + hi) / 2) : whole((lo + hi) / 2, slotLen(neck)) ? (lo + hi) / 2 : null; if (a !== null) out = [{ a, neck }]; } }
      hooks.set(key, out);
    }
    const hooksFor = (p) => hooks.get(p.pts[0][0].toFixed(4) + "/" + (p.pts[0][0] + p.len).toFixed(4)) || [];
    const holes = S.items.filter((it) => it.mode === "cut" && ["door", "window", "fireplace", "outlet"].includes(it.type)).map((it) => v ? [it.x, it.x + it.w, it.y, it.y + it.h] : [it.y, it.y + it.h, it.x, it.x + it.w]);      // the panel is open here
    const cutsA = [A0], mids = [...new Set(stats.list.map((p) => p.c))].sort((a, b) => a - b), pitch = layout().pitch, gaps = mids.slice(1).map((c) => c - pitch / 2); for (let n = Math.ceil((A1 - A0) / J.sheetW - 1e-6); n < 60; n++) { cutsA.length = 1; for (let i = 1; i < n; i++) { const from = cutsA[i - 1], rest = n - i, want = from + (A1 - from) / (rest + 1), cost = (c) => Math.abs(c - want) + (holes.some((h) => h[3] - h[2] > 12 && [h[0], h[1]].some((x) => Math.abs(c - x) < 8)) ? 50 : 0), ok = gaps.filter((c) => c > from + 1 && c <= from + J.sheetW + 1e-6 && A1 - c <= rest * J.sheetW + 1e-6).sort((a, b) => cost(a) - cost(b)); if (!ok.length) break; cutsA.push(ok[0]); } if (cutsA.length === n && A1 - cutsA[n - 1] <= J.sheetW + 1e-6) break; } cutsA.push(A1);      // side to side, sheets are about equal, leave no thin leg beside a door or window, and meet in a gap between two slats
    const sheets = [];
    for (let i = 1; i < cutsA.length; i++) for (let j = 1; j < cutsL.length; j++) for (const part of outline([cutsA[i - 1], cutsA[i], cutsL[j - 1], cutsL[j]], holes)) sheets.push({ ...part, i, j, name: `Back panel ${sheets.length + 1}`, slots: [], screws: [], cleats: 0 });
    const at = (c, y) => sheets.find((q) => q.has(c, y)), zones = [];
    for (const p of stats.list) for (const h of hooksFor(p)) { const q = at(p.c, h.a + 1); zones.push([p.c, h.a - J.drop - 0.25, h.a + slotLen(h.neck) + 0.25]); if (q) q.slots.push({ p, ...h }); }
    // French cleats: both halves share the space behind the panel with the hooks, so they stay clear of every hook, seated or lifted
    const bars = [], wall = new Map(), D = J.strip, bare = [];
    for (const q of sheets) {
      const [a0, a1, l0, l1] = q.box, Z = [...new Map(zones.filter(([c]) => c > a0 - 1 && c < a1 + 1).map(([, a, b]) => [a.toFixed(3) + "/" + b.toFixed(3), [a, b]])).values()].sort((a, b) => a[0] - b[0]), free = (lo, hi) => Z.every(([a, b]) => hi <= a + 1e-6 || lo >= b - 1e-6), num = q.name.slice(11), used = [];
      const spans = (lo, hi, from, to, upright) => { let out = [[from, to]]; for (const h of holes) { const [c0, c1, d0, d1] = upright ? [h[2], h[3], h[0], h[1]] : h; if (c0 < hi && c1 > lo) out = out.flatMap(([x, y]) => d1 <= x || d0 >= y ? [[x, y]] : [[x, d0], [d1, y]]); } return out.filter(([x, y]) => y - x >= 3 && (upright ? q.has((x + y) / 2, (lo + hi) / 2) : q.has((lo + hi) / 2, (x + y) / 2))); };      // upright: the band is measured along the slats and the span runs across them; otherwise the other way round
      const hold = (pts) => pts.forEach(([a, l]) => { if (q.solid(a, l, 0.4)) q.screws.push([a, l]); }), spread = (list, step) => { const out = []; list.forEach((x, i) => { const next = list[i + 1]; if (!out.length || next === undefined || next - out[out.length - 1] > step) if (!out.length || x - out[out.length - 1] > 1) out.push(x); }); return out; };
      const spacer = (box) => { bars.push({ kind: "spacer", box }); }, pair = (z0, F, x0, x1) => { const k = z0.toFixed(3) + "/" + F; if (!wall.has(k)) wall.set(k, { z0, F, list: [] }); wall.get(k).list.push([x0, x1]); bars.push({ kind: "panel", z0, F, x0: x0 + (x1 - x0 > 8 ? 0.25 : 0), x1: x1 - (x1 - x0 > 8 ? 0.25 : 0), num }); q.cleats++; };
      const SIZES = [3, 2.5, 2, 1.5];
      if (v) {
        const strip = (lo) => { if (!free(lo, lo + E)) return false; const s = spans(lo, lo + E, a0, a1, true); for (const [x, y] of s) { spacer([x, y, lo, lo + E]); hold(spread(mids.filter((c) => c > x + 0.6 && c < y - 0.6), 16).map((c) => [c, lo + E / 2])); } if (s.length) used.push([lo, lo + E]); return !!s.length; };
        strip(l0); if (l1 - l0 > 2 * E + 1) strip(l1 - E);
        let least = 0.3; const lay = (z0, F) => { const T = 2 * F - D; if (z0 < l0 + E + D - 1e-6 || z0 + T > l1 - E + 1e-6 || !free(z0, z0 + T)) return false; const s = spans(z0, z0 + T, a0, a1, true); if (s.reduce((a, [x, y]) => a + y - x, 0) < Math.max(3, (a1 - a0) * least)) return false; for (const [x, y] of s) { pair(z0, F, x, y); hold(spread(mids.filter((c) => c > x + 0.85 && c < y - 0.85), 12).map((c) => [c, z0 + F + (F - D) / 2])); } used.push([z0, z0 + T]); return true; };
        let top = null; for (least of [0.3, 0.1]) if (!top) for (const F of SIZES) { for (let z = Math.floor((l1 - E - (2 * F - D)) * 8) / 8; z >= l0 + E + D - 1e-6; z -= 0.25) if (lay(z, F)) { top = [z, F]; break; } if (top) break; }
        if (top && l1 - l0 > 40) { const want = Math.round((l0 + (l1 - l0) * 0.3) * 4) / 4, same = [...wall.values()].some((w) => Math.abs(w.z0 - want) < 12 && w.z0 + 2 * w.F - D + 1 <= top[0] && lay(w.z0, w.F)); if (!same) done: for (const F of SIZES) for (let d = 0; d < 14; d += 0.25) for (const z of [want + d, want - d]) if (z + 2 * F - D + 1 <= top[0] && lay(z, F)) break done; }
        for (let guard = 0; guard < 12; guard++) { used.sort((a, b) => a[0] - b[0]); let put = false; for (let i = 1; i < used.length && !put; i++) { const lo = used[i - 1][1], hi = used[i][0], n = Math.ceil((hi - lo) / 20); if (n < 2) continue; const want = lo + (hi - lo) / n - E / 2; for (let d = 0; d < 9 && !put; d += 0.25) for (const z of [want + d, want - d]) if (z > lo + 2 && z + E + D + 0.25 < hi && strip(z)) { put = true; break; } } if (!put) break; }      // support in between, so the panel doesn't give when a slat is pushed on
      } else {
        for (const l of l1 - l0 > 2 * E + 1 ? [l0, l1 - E] : [l0]) if (free(l, l + E)) for (const [x, y] of spans(l, l + E, a0, a1, true)) { spacer([x, y, l, l + E]); hold(spread(mids.filter((c) => c > x + 0.6 && c < y - 0.6), 16).map((c) => [c, l + E / 2])); }
        const open = []; let from = l0 + E; for (const [a, b] of [...Z, [l1 - E, 1e9]]) { if (b < from) continue; if (Math.min(a, l1 - E) - from >= 3.5) open.push([from + 0.125, Math.min(a, l1 - E) - 0.125]); from = Math.max(from, b); }
        const lay = (m, F) => { const T = 2 * F - D, z0 = m - (F - D) / 2 - F; if (z0 < a0 + 0.75 || z0 + T > a1 - 0.75) return null; let n = 0; for (const [x, y] of open) for (const [p, r] of spans(z0, z0 + T, x, y, false)) { pair(z0, F, p, r); const k = Math.max(1, Math.ceil((r - p - 3) / 12)); hold(Array.from({ length: k + 1 }, (_, i) => [m, p + 1.5 + (r - p - 3) * i / k]).filter((_, i) => i === 0 || r - p > 5)); n++; } return n ? [z0, F] : null; }, mine = mids.filter((c) => c > a0 && c < a1);
        let top = null; for (const F of SIZES) { for (const m of mine.slice().reverse()) if ((top = lay(m, F))) break; if (top) break; }
        if (top) for (const m of mine) { const F = top[1], z0 = m - (F - D) / 2 - F; if (z0 + 2 * F - D + 1 > top[0]) break; if (lay(m, F)) break; }
      }
      if (!q.cleats) bare.push(q.name);
    }
    const parts = bars.filter((b) => b.kind !== "wall"); let n = 0, k = 0; const seen = {};
    for (const b of parts) if (b.kind === "panel") { seen[b.num] = (seen[b.num] || 0) + 1; b.name = `Panel cleat ${b.num}${alpha(seen[b.num] - 1)}`; } else b.name = `Spacer ${++k}`;
    const heights = []; for (const w of [...wall.values()].sort((a, b) => a.z0 - b.z0)) {      // the wall halves run on past the joints between sheets, which keeps the sheets level with each other
      heights.push(w.z0 + w.F); const runs = []; for (const [x, y] of w.list.sort((a, b) => a[0] - b[0])) { const e = runs[runs.length - 1]; if (e && x - e[1] < 0.02) e[1] = y; else runs.push([x, y]); }
      const cuts = v ? cutsA : cutsL; for (const [x, y] of runs) { const m = Math.ceil((y - x) / J.sheetL - 1e-6), c = Array.from({ length: m + 1 }, (_, i) => { let s = x + (y - x) * i / m; if (i && i < m && cuts.some((t) => Math.abs(t - s) < 3)) s += (y - x) / m > J.sheetL - 6 ? 0 : 6; return s; }); for (let i = 0; i < m; i++) parts.push({ kind: "wall", z0: w.z0, F: w.F, x0: c[i], x1: c[i + 1], name: `Wall cleat ${++n}` }); }
    }
    return (built = { list: stats.list, hooksFor, sheets, bars: parts, cutsA, cutsL, zones, heights: [...new Set(heights.map((h) => Math.round(h * 100) / 100))], bare });
  }
  function outline([x0, x1, y0, y1], holes) {      // a sheet with the openings taken out: its outer edge and any holes, as square-cornered loops
    const within = (a, lo, hi) => [...new Set([lo, ...a.filter((x) => x > lo + 1e-6 && x < hi - 1e-6), hi])].sort((a, b) => a - b), X = within(holes.flatMap((h) => [h[0], h[1]]), x0, x1), Y = within(holes.flatMap((h) => [h[2], h[3]]), y0, y1), nx = X.length - 1, ny = Y.length - 1, id = new Int16Array(nx * ny).fill(-1), full = (i, j) => { const cx = (X[i] + X[i + 1]) / 2, cy = (Y[j] + Y[j + 1]) / 2; return holes.every((h) => cx < h[0] || cx > h[1] || cy < h[2] || cy > h[3]); }, out = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (id[j * nx + i] >= 0 || !full(i, j)) continue; const me = out.length, st = [[i, j]], cells = []; id[j * nx + i] = me;
      while (st.length) { const [a, b] = st.pop(); cells.push([a, b]); for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (c >= 0 && d >= 0 && c < nx && d < ny && id[d * nx + c] < 0 && full(c, d)) { id[d * nx + c] = me; st.push([c, d]); } }
      const mine = (a, b) => a >= 0 && b >= 0 && a < nx && b < ny && id[b * nx + a] === me, edges = []; for (const [a, b] of cells) { if (!mine(a, b - 1)) edges.push([a, b, a + 1, b]); if (!mine(a + 1, b)) edges.push([a + 1, b, a + 1, b + 1]); if (!mine(a, b + 1)) edges.push([a + 1, b + 1, a, b + 1]); if (!mine(a - 1, b)) edges.push([a, b + 1, a, b]); }
      const loops = []; while (edges.length) { const e = edges.pop(), P = [[e[0], e[1]]]; let [cx, cy] = [e[2], e[3]], d = [e[2] - e[0], e[3] - e[1]]; while (cx !== P[0][0] || cy !== P[0][1]) { P.push([cx, cy]); const opts = edges.map((q, k) => [q, k]).filter(([q]) => q[0] === cx && q[1] === cy), [q, k] = opts.sort((a, b) => (d[0] * (b[0][3] - b[0][1]) - d[1] * (b[0][2] - b[0][0])) - (d[0] * (a[0][3] - a[0][1]) - d[1] * (a[0][2] - a[0][0])))[0]; edges.splice(k, 1); d = [q[2] - q[0], q[3] - q[1]]; cx = q[2]; cy = q[3]; }
        loops.push(P.filter((q, k) => { const a = P[(k + P.length - 1) % P.length], b = P[(k + 1) % P.length]; return (q[0] - a[0]) * (b[1] - q[1]) !== (q[1] - a[1]) * (b[0] - q[0]); }).map(([a, b]) => [X[a], Y[b]])); }
      const size = (P) => P.reduce((s, a, k) => { const b = P[(k + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2, has = (x, y) => { let i = 0, j = 0; if (x < x0 || x > x1 || y < y0 || y > y1) return false; while (i < nx - 1 && x > X[i + 1]) i++; while (j < ny - 1 && y > Y[j + 1]) j++; return mine(i, j); };
      const rim = loops.find((P) => size(P) > 0); if (size(rim) < 4) continue;
      const xs = rim.map((q) => q[0]), ys = rim.map((q) => q[1]); out.push({ rim, inner: loops.filter((P) => P !== rim), has, solid: (x, y, r) => [[-r, -r], [r, -r], [r, r], [-r, r]].every(([a, b]) => has(x + a, y + b)), box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] });
    }
    return out;
  }
  const hooksOf = (p) => build().hooksFor(p);      // where each hook's neck starts, measured along the slat, and how tall it is
  // the panel is worked out as (across, along); on the wall that is (x, y) for upright slats and (y, x) for level ones
  const onWall = (loop) => { if (S.dir === "v") return loop; const out = loop.map((g) => keepHalf(g, g.map(([x, y]) => [y, x]))); if (loop.round) out.round = [loop.round[1], loop.round[0], loop.round[2]]; return out; };
  const square = (P) => P.map((a, i) => [a, P[(i + 1) % P.length]]), circle = ([x, y], r) => Object.assign([...relief([x, y], [r, 0], [0, r]), ...relief([x, y], [-r, 0], [0, -r])], { round: [x, y, r] });
  const sheetLoops = (q) => ({ rim: onWall(square(q.rim)), open: q.inner.map((P) => onWall(square(P))), slots: q.slots.map((h) => onWall(slotLoop(h.p.c, h.a, h.neck))), screws: q.screws.map((c) => onWall(circle(c, JOINT.screw / 2))) });
  const barLoop = ([a0, a1, b0, b1]) => onWall(square([[a0, b0], [a1, b0], [a1, b1], [a0, b1]]));
  const cleatLoop = ({ kind, z0, F }) => { const D = JOINT.strip, f = -JOINT.panel, w = f - D; return square(kind === "wall" ? [[z0, f], [z0 + F, f], [z0 + F - D, w], [z0, w]] : [[z0 + F, f], [z0 + 2 * F - D, f], [z0 + 2 * F - D, w], [z0 + F - D, w]]); };      // (height, out from the panel): both halves have the same 45° section, one turned over
  const under = () => JOINT.panel + JOINT.slack + JOINT.lip;
  const half = (q) => { q[0].half = 1; q[1].half = 2; return q; }, keepHalf = (g, n) => { if (g.half) n.half = g.half; return n; };      // half: the two quarters of one half circle, written as a true arc
  const KA = 0.5522847498, relief = ([cx, cy], [ux, uy], [vx, vy]) => half([[[cx + ux, cy + uy], [cx + ux + KA * vx, cy + uy + KA * vy], [cx + vx + KA * ux, cy + vy + KA * uy], [cx + vx, cy + vy]], [[cx + vx, cy + vy], [cx + vx - KA * ux, cy + vy - KA * uy], [cx - ux + KA * vx, cy - uy + KA * vy], [cx - ux, cy - uy]]]);      // a half circle, so a round bit leaves a square seat
  function slatLoop(p, front) {      // the slat's outline: (along, out from the panel); front runs from the far end back to the near end
    const J = JOINT, s0 = p.pts[0][0], e = p.pts[p.pts.length - 1], back = -(J.panel + J.slack / 3), tip = -under(), r = bitR(), out = []; let at = [s0, 0]; const to = (x, y) => { if (Math.hypot(x - at[0], y - at[1]) > 1e-7) out.push([at, [x, y]]); at = [x, y]; }, bend = (c, u, v) => { const q = relief(c, u, v); q[0][0] = at; out.push(...q); at = q[1][3]; };
    for (const { a, neck } of hooksOf(p)) { to(a, 0); bend([a, -r], [0, r], [r, 0]); to(a, back); bend([a - r, back], [r, 0], [0, -r]); to(a - J.drop, back - J.ease); to(a - J.drop, tip + 0.125); to(a - J.drop + 0.125, tip); to(a + neck - 0.125, tip); to(a + neck, tip + 0.125); to(a + neck, 0); }      // the grip leans in by EASE, so dropping the slat pulls it tight to the panel
    to(e[0], 0); to(front[0][0][0], front[0][0][1]); out.push(...front); at = front[front.length - 1].slice(-1)[0]; to(s0, 0); const z = out[out.length - 1]; z[z.length - 1] = out[0][0]; return out;
  }
  const endLoop = (p, front) => { const w = -(JOINT.panel + JOINT.strip), s0 = p.pts[0][0], s1 = p.pts[p.pts.length - 1][0], a = front[0][0], z = front[front.length - 1].slice(-1)[0]; return [[[s0, w], [s1, w]], [[s1, w], a], ...front, [z, [s0, w]]]; };      // a finished end: straight back to the wall
  function slotLoop(c, a, neck) {      // a slot in the panel: (across, along)
    const w = (S.t + JOINT.slack) / 2, b = a + slotLen(neck), r = bitR(), P = (x, y) => [c + x, y], A = relief(P(-w + r, a), [-r, 0], [0, -r]), B = relief(P(w - r, a), [-r, 0], [0, -r]), C = relief(P(w - r, b), [r, 0], [0, r]), D = relief(P(-w + r, b), [r, 0], [0, r]);
    const L = [...A, [A[1][3], B[0][0]], ...B, [B[1][3], C[0][0]], ...C, [C[1][3], D[0][0]], ...D, [D[1][3], A[0][0]]]; return L.map((g, i) => { const n = g.slice(); n[n.length - 1] = L[(i + 1) % L.length][0]; return keepHalf(g, n); });
  }
  // corner points for a polyline: [x, y, bulge]; bulge 1 or -1 makes the next stretch a true half circle
  function smoothFront(p, Q) {
    const front = [], P = p.pts.map(([s, d]) => [s, d]), n = P.length - 1, straight = P.every(([s, d]) => Math.abs(d - P[0][1] - (P[n][1] - P[0][1]) * (s - P[0][0]) / p.len) < 0.003);
    if (straight) front.push([P[n], P[0]]); else if (p.bench) { const R = P.slice().reverse(); let a = 0; const run = (i, j) => { if (j - i === 1) front.push([R[i], R[j]]); else if (j > i) Q.smoothRun(R.slice(i, j + 1), S.models.length ? 0.012 : 0.004, front); }; for (let i = 1; i <= n; i++) { const d = Math.abs(R[i][1] - R[i - 1][1]), l = R[i - 1][0] - R[i][0]; if (d > 0.4 && d > 5 * l) { run(a, i - 1); front.push([R[i - 1], R[i]]); a = i; } } run(a, n); }      // the seat is a true straight line
    else Q.smoothRun(P.slice().reverse(), S.models.length ? 0.012 : 0.004, front);
    for (const c of front) if (c.length === 4) for (const [q, e, o] of [[c[1], c[0], c[3]], [c[2], c[3], c[0]]]) { const run = (o[0] - e[0]) / 2, x = q[0] - e[0]; if (x * run < 0) q[0] = e[0]; else if (Math.abs(x) > Math.abs(run)) { const f = run / x; q[0] = e[0] + x * f; q[1] = e[1] + (q[1] - e[1]) * f; } }      // a slat's front never doubles back
    return front;
  }
  async function step() {      // the whole wall, standing up (Z is height): every slat, panel sheet, cleat and spacer is its own named solid
    await Site.loadScript("step.js"); const LAYER = { slat: { name: "Slats", color: [176, 128, 82] }, end: { name: "End slats", color: [120, 82, 50] }, fill: { name: "Fillers", color: [90, 80, 70] }, block: { name: "Bench blocks", color: [150, 110, 70] }, panel: { name: "Back panel", color: [70, 70, 70] }, wall: { name: "Wall cleats", color: [200, 165, 80] }, cleat: { name: "Panel cleats", color: [225, 120, 50] }, spacer: { name: "Spacers", color: [150, 150, 150] } }; const Q = window.StepFile, F = Q.Step("AMARIOWORKS Slat wall"), v = S.dir === "v", h = S.t / 2, J = JOINT, B = build(), put = (name, rim, holes, z0, z1, on) => { const b = F.body(name, (x, y, z) => [x, -z, y], on); b.block(Q.ccw(rim), holes.map(Q.ccw), z0, z1); b.done(); };
    for (const p of stats.list) { const b = F.body(`Slat ${p.name}`, v ? (x, y, z) => [z, -y, x] : (x, y, z) => [x, -y, -z], LAYER.slat), w = v ? p.c : -p.c; b.block(slatLoop(p, smoothFront(p, Q)), [], w - h, w + h); b.done(); }
    for (const p of stats.ends) { const b = F.body(`End slat ${p.name}`, (x, y, z) => [z, -y, x], LAYER.end); b.block(endLoop(p, smoothFront(p, Q)), [], p.c - h, p.c + h); b.done(); }
    for (const f of stats.fill) { const b = F.body(`Filler ${f.name}`, v ? (x, y, z) => [z, -y, x] : (x, y, z) => [x, -y, -z], LAYER.fill), w = v ? f.c : -f.c, k = fillT() / 2; b.block(fillLoop(f, fillFit(Q, f.bench)), [], w - k, w + k); b.done(); }
    for (const b of stats.blocks) { const k = fillT() / 2, o = F.body(`Bench block ${b.name}`, (x, y, z) => [x, -z, y], LAYER.block); o.block(Q.ccw(square([[b.c - k, 0], [b.c + k, 0], [b.c + k, b.top], [b.c - k, b.top]])), [], b.y - BAND, b.y); o.done(); }
    for (const q of B.sheets) { const l = sheetLoops(q); put(q.name, l.rim, [...l.open, ...l.slots, ...l.screws], -J.panel, 0, LAYER.panel); }
    for (const c of B.bars) if (c.kind === "spacer") put(c.name, barLoop(c.box), [], -J.panel - J.strip, -J.panel, LAYER.spacer); else { const b = F.body(c.name, (x, y, z) => [z, -y, x], c.kind === "wall" ? LAYER.wall : LAYER.cleat); b.block(Q.ccw(cleatLoop(c)), [], c.x0, c.x1); b.done(); }
    return F.file();
  }
  const hanging = () => { const J = JOINT, v = S.dir === "v"; return [
    `Screw the wall cleats to the studs, level, with the long edge up and away from the wall. Their top edges sit ${build().heights.map(inch).join(", ").replace(/, ([^,]*)$/, " and $1")} from the floor.`,
    `Glue and screw the panel cleats and spacers to the back of each ${inch(J.panel)} panel sheet, through the small holes. The slats cover the screws.`,
    `Lift each sheet onto its cleats, bottom row first. Once it's level, run a long screw through a bottom hole into a stud so it can't be lifted off.${S.W < 32 ? ` This wall is only ${inch(S.W)} wide, so don't count on hitting two studs: add blocking or use heavy-duty wall anchors where a cleat misses one.` : ""}${build().bare.length ? ` ${build().bare.join(", ")}: too small for a cleat, screw to the studs through ${inch(J.strip)} spacers.` : ""}`,
    ...(stats.fill.length ? [`Before hanging, glue or brad each filler to the ${v ? "right side" : "underside"} of the slat with the same number (F12 goes on slat 12), lined up the way the 3D file shows${v ? "; F1 goes on the left end slat" : ""}. ${v ? "Then hang the slats from left to right" : "Then hang the slats from the top down"}.`] : []),
    ...(stats.blocks.length ? [`Bench: glue each block to the right side of the slat with the same number (B12 goes on slat 12), standing on the floor just behind the front, and put glue on its other face as you hang the next slat. The blocks tie the bench slats together so they can't lean. The bench slats must stand firmly on the floor, because the floor carries the weight, so shim any that don't touch. Ease the front edges by hand.`] : []),
    v ? `Push each slat's hooks into its slots ${inch(J.drop)} high, then pull it down ${inch(J.drop)}. The hooks grip the back of the panel and its weight keeps it locked.` : `Push each slat's hooks into its slots ${inch(J.drop)} to the right, then slide it left ${inch(J.drop)}.`,
    `Last, pin nail the finished end slats on the left and right, into the edge of the panel and the ends of the spacers. They reach back to the wall and hide the cleats${v ? "" : ", and they keep the slats from sliding back"}.`,
    v ? `Leave ${inch(J.drop)} free above the wall, or the panel and slats can't be lifted on.${S.H > JOINT.sheetL ? " Hang the lower slats before the ones above them." : ""}` : `Leave ${inch(J.drop)} free on the right side for the slats and ${inch(J.drop)} above for the panel.`]; };
  const jointText = () => { const B = build(), n = B.sheets.reduce((a, q) => a + q.slots.length, 0), glue = stats.list.filter((p) => !hooksOf(p).length).map((p) => p.name); return `${hanging().join(" ")} Parts: ${stats.list.length} slats with hooks, ${stats.ends.length} end slats without, ${B.sheets.length} panel sheet${B.sheets.length > 1 ? "s" : ""}, ${["wall", "panel", "spacer"].map((k) => `${B.bars.filter((b) => b.kind === k).length} ${k === "spacer" ? "spacers" : k + " cleats"}`).join(", ")}, ${n} hooks${stats.fill.length ? `, ${stats.fill.length} fillers (${BAND}″ front to back, ${inch(fillT())} thick so the next slat can slide past)` : ""}${stats.blocks.length ? `, ${stats.blocks.length} bench blocks` : ""}. Cut with a ${bitR() === 0.125 ? "1/4" : "1/8"}″ or smaller bit. Slots are ${JOINT.slack}″ wider than the slat.${glue.length ? ` Too short for hooks, glue these: ${glue.join(", ")}.` : ""}`; };
  function shot() { return new Promise((res) => { draw(); R.r.flush(); const cv = R.r.domElement, o = document.createElement("canvas"), k = Math.min(1, 1600 / cv.width); o.width = cv.width * k; o.height = cv.height * k; const x = o.getContext("2d"); x.fillStyle = "#e9e4da"; x.fillRect(0, 0, o.width, o.height); x.drawImage(cv, 0, 0, o.width, o.height); o.toBlob(res, "image/jpeg", 0.88); }); }
  const itemText = (it) => it.type === "bench" ? `Bench: seat ${inch(it.w)} wide, ${inch(it.h)} high, sticks out ${inch(it.depth)} from the panel, starts ${inch(it.x)} from the left, fades out over ${inch(it.ease)} at each side` : `${it.name || (it.type === "tv" && it.size ? `${it.size}″ TV` : ITEMS[it.type].label)}: ${inch(it.w)} × ${inch(it.h)}, ${inch(it.x)} from the left, ${inch(it.y)} from the floor, ${it.mode === "cut" ? `slats stop ${inch(S.clear)} around it` : "slats run flat behind it"}`;
  async function send() {
    const f = S.form, note = $("sl-note"), say = (m) => { note.textContent = m; note.classList.add("err"); };
    if (!f.name.trim()) { $("sl-name").focus(); return say("Please add your name."); }
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) { $("sl-email").focus(); return say("Please add an email address so we can reply."); }
    const btn = $("sl-send"); btn.disabled = true; btn.textContent = "Preparing files…"; Site.loading(true);
    try {
      const keep = [R.yaw, R.pitch, R.dist, R.view]; if (R.sel) R.sel.visible = false; view("angle"); const a = await shot(); view("front"); const b = await shot(); [R.yaw, R.pitch, R.dist] = keep; view(keep[3] || "angle", true); mark(); draw();
      const vast = build().sheets.reduce((n, q) => n + q.slots.length, 0) > 2600, solid = { blob: vast ? new Blob([]) : await step(), name: "slat-wall.step" }, P = PATTERNS[S.pattern], files = [{ blob: a, name: "slat-wall-3d.jpg" }, { blob: b, name: "slat-wall-front.jpg" }], big = solid.blob.size > 1.5e6 && typeof CompressionStream !== "undefined"; const sent = big ? { blob: await Site.pack([solid]), name: "slat-wall-step.zip" } : solid, huge = vast || sent.blob.size > 9.1 * 1048576; if (!huge) files.push(sent); let left = Math.min(5 * 1048576, 9.3 * 1048576 - files.reduce((n, x) => n + x.blob.size, 0)); for (const mb of new Set(S.models.map((m) => m.blob).filter(Boolean))) if (mb.size < left) { left -= mb.size; files.push({ blob: mb, name: mb.name }); }
      Site.sendOrder({ subject: `Slat wall design from ${f.name.trim()}`, thanks: "slat-wall", files, fields: { "Project type": "Parametric slat wall", "3D file": huge ? "Not attached: this wall is so big that the 3D file is over the email limit. Every setting is listed here, ask the customer to split the wall in two if you need the file" : `${big ? "slat-wall-step.zip (unzip it first), with " : ""}slat-wall.step: every part as its own solid at true size, standing in place, on layers: Slats, End slats, ${stats.fill.length ? "Fillers, " : ""}${stats.blocks.length ? "Bench blocks, " : ""}Back panel, Wall cleats, Panel cleats, Spacers. No part is over ${JOINT.sheetW}″ × ${JOINT.sheetL}″, to leave 1″ clear around a 4 × 8 ft sheet`, "How it hangs": jointText(), Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Wall: `${inch(S.W)} wide × ${inch(S.H)} high`, Slats: `${stats.n} slats, ${stats.list.length + stats.ends.length} pieces with the two finished ends, ${S.dir === "v" ? "up and down" : "side to side"}`, "Slat thickness / gap": `${inch(S.t)} / ${inch(Math.round(layout().gap * 1000) / 1000)}`, "Between the slats": stats.fill.length ? `${S.fill === "black" ? "Black" : "Matching"} filler strips, set back ${inch(S.setback)} from the front` : "Open", Depth: `${inch(S.min)} to ${inch(S.max)}`,
        Shape: P.label + (P.p.length ? ": " + P.p.map((k) => `${PARAMS[k][0]} ${S[k]}`).join(", ") : ""), Finish: FINISH[S.finish].label, "Back panel": BACK[S.back].label + ", 0.75″ thick, in " + build().sheets.length + " sheet" + (build().sheets.length > 1 ? "s" : ""), ...Object.fromEntries(S.models.map((m, i) => [`3D shape ${i + 1}`, `${m.name}: ${inch(m.w)} × ${inch(modelH(m))}, sticks out ${inch(m.depth)}, center ${inch(m.x)} from the left and ${inch(m.y)} from the floor, turned ${m.yaw}°/${m.pitch}°/${m.roll}°, set back ${m.sink}%`])), "On the wall": S.items.map(itemText).join(" | ") || "Nothing", Material: `about ${stats.sheets} sheets`, Notes: f.notes.trim(), "Files attached": files.map((x) => x.name).join(", ") } });
    } catch (err) { btn.disabled = false; btn.innerHTML = 'Send my slat wall <span class="arr">→</span>'; say(err.message); }
    Site.loading(false);
  }

  /* ---------- controls ---------- */
  const chip = (g, k, label, on, color) => `<button type="button" class="chip${on ? " on" : ""}" data-g="${g}" data-k="${k}">${color ? `<span class="swatch" style="background:${color}"></span>` : ""}${esc(label)}</button>`;
  const range = (attr, label, v, lo, hi, step) => { const u = /%/.test(label) ? "%" : /degrees/.test(label) ? "°" : "″"; return `<label class="range"><span>${label.replace(/ \((in|%|degrees)\)/, "")}</span><output data-u="${u}">${r1(v)}${u === "″" ? u : ""}</output><input type="range" ${attr} min="${lo}" max="${hi}" step="${step}" value="${r1(v)}"></label>`; };
  const num = (key, label, lo, hi, step) => range(`data-n="${key}"`, label, S[key], lo, hi, step);
  const cardHead = (k, name, size) => `<div class="sl-head"><button type="button" class="sl-open" data-open="${k}" aria-expanded="${S.open === k}"><i></i><b class="sl-name">${esc(name)}</b><span>${size}</span></button><button type="button" class="link-btn" data-copy="${k}">Copy</button><button type="button" class="link-btn" data-del="${k}">Remove</button></div>`;
  function pickCard(k) { if (S.open === k) return; S.open = k; if (k) S.gone = ""; if (!el) return; el.querySelectorAll("[data-card]").forEach((c) => { const on = c.dataset.card === k; c.querySelector(".sl-body").hidden = !on; c.querySelector(".sl-open").setAttribute("aria-expanded", on); }); mark(); draw(); }
  function itemCard(it, i) {
    const box = (k, label, hi) => range(`data-i="${i}" data-f="${k}"`, label, it[k], k === "w" || k === "h" ? 1 : 0, hi, 0.5);
    if (it.type === "bench") { const rg = (k, label, lo, hi) => range(`data-i="${i}" data-f="${k}"`, label, it[k], lo, hi, 0.5); return `<div class="item-card" data-card="i${i}">${cardHead("i" + i, "Bench", `${inch(it.w)} × ${inch(it.h)}`)}<div class="sl-body"${S.open === "i" + i ? "" : " hidden"}>
      <div class="sl-two">${rg("w", "Seat width (in)", Math.min(18, S.W), S.W)}${rg("h", "Seat height (in)", 14, 24)}${rg("depth", "How far it sticks out (in)", 14, 26)}${rg("ease", "Fade out at the sides (in)", 0, 48)}${rg("x", "From left edge (in)", 0, S.W)}</div>
      <div class="chips"><button type="button" class="chip" data-mid="${i}">Center it</button></div><p class="tool-note" style="margin:0">The slats flow out to make the seat. It stands on the floor, so the slats run up and down.</p></div></div>`; }
    return `<div class="item-card" data-card="i${i}">${cardHead("i" + i, it.name || ITEMS[it.type].label + (it.type === "tv" && it.size ? ` ${it.size}″` : ""), `${inch(it.w)} × ${inch(it.h)}`)}<div class="sl-body"${S.open === "i" + i ? "" : " hidden"}>
      ${it.type === "tv" ? `<label class="fld">TV size<select data-tv="${i}">${TVS.map((d) => `<option value="${d}"${d === it.size ? " selected" : ""}>${d} inch</option>`).join("")}<option value=""${it.size ? "" : " selected"}>My own measurements</option></select></label>` : ""}
      ${it.type === "other" ? `<label class="fld">What is it?<input data-i="${i}" data-name value="${esc(it.name)}" placeholder="Art, thermostat, speaker…"></label>` : ""}
      ${it.type === "tv" && it.size ? "" : `<div class="sl-two">${box("w", "Width (in)", S.W)}${box("h", "Height (in)", S.H)}</div>`}
      <div class="chips">${chip("mode" + i, "cut", "Slats stop around it", it.mode === "cut")}${chip("mode" + i, "flat", "Slats run behind it", it.mode === "flat")}<button type="button" class="chip" data-mid="${i}">Center it</button></div>
      ${Site.more("sl-pos", "Exact position", `<div class="sl-two">${box("x", "From left edge", S.W)}${box("y", "From floor", S.H)}</div>`)}</div></div>`;
  }
  function modelCard(m, i) {
    const rg = (k, label, lo, hi, step) => range(`data-mi="${i}" data-m="${k}"`, label, m[k], lo, hi, step), t = (k, a, l) => `<button type="button" class="chip" data-turn="${i},${k},${a}">${l}</button>`;
    return `<div class="item-card" data-card="m${i}">${cardHead("m" + i, m.name, `${inch(m.w)} × ${inch(modelH(m))}`)}<div class="sl-body"${S.open === "m" + i ? "" : " hidden"}>
      <div class="sl-two">${rg("w", "Size, width (in)", 4, Math.round(S.W * 1.5), 0.5)}${rg("depth", "How far it sticks out (in)", 0.5, 24, 0.25)}</div>
      <div class="fld">Which way it faces</div><div class="chips">${m.preset && m.preset !== "skull" ? "" : t("yaw", -90, "Turn left") + t("yaw", 90, "Turn right") + t("pitch", -90, "Tip back") + t("pitch", 90, "Tip forward")}${t("roll", 90, "Spin")}<button type="button" class="chip" data-flip="${i}">Mirror</button></div>
      ${Site.more("sl-mpos", "Exact position and angle", `<div class="sl-two">${rg("x", "Center, from left (in)", 0, S.W, 0.5)}${rg("y", "Center, from floor (in)", 0, S.H, 0.5)}${rg("yaw", "Turn (degrees)", -180, 180, 1)}${rg("pitch", "Tip (degrees)", -180, 180, 1)}${rg("roll", "Spin (degrees)", -180, 180, 1)}${rg("sink", "Set back into the wall (%)", 0, 95, 1)}${rg("soft", "Soften (%)", 0, 12, 1).replace('data-u="%"', 'data-u=""')}</div>`)}
      <div class="chips"><button type="button" class="chip" data-mcenter="${i}">Center it</button>${m.preset ? "" : `<button type="button" class="chip" data-swap="${i}">Use a different model</button>`}</div></div></div>`;
  }
  function modelPanel() {
    const n = S.models.length;
    const cur = n && !S.addShape ? S.models[chosen()].preset : "", mine = n && S.models[chosen()].preset;
    return `<p class="tool-note" style="margin:0 0 10px">${!n ? "Pick a shape and the slats will follow it." : S.addShape || !mine ? "Pick a shape to add it to the wall." : "Tap another shape to change this one."}</p>
      <div class="frame-grid shape-grid">${Object.entries(SHAPES).map(([k, t]) => `<button type="button" class="frame-opt${k === cur ? " on" : ""}" data-sample="${k}" aria-pressed="${k === cur}"><img src="vendor/shapes/${k}.webp" alt="" width="72" height="72" loading="lazy"><span>${t}</span></button>`).join("")}</div>
      ${n ? `<div class="chips" style="margin:10px 0 12px">${mine ? `<button type="button" class="chip${S.addShape ? " on" : ""}" data-addshape="1">+ Add another shape</button>` : ""}${n > 1 ? `<button type="button" class="chip" data-spread="1">Space shapes evenly</button>` : ""}</div><div style="display:grid;gap:10px;margin-bottom:12px">${S.models.map(modelCard).join("")}</div>` : ""}
      <div class="drop" id="sl-drop" role="button" tabindex="0" style="margin-top:10px"><b>Use your own 3D model</b>: tap to choose, or drag it here<small>STL, OBJ or GLB, up to 80 MB</small></div>
      <p class="form-note muted" id="sl-model-note" style="font-size:13px;margin:10px 0 0">${esc(S.modelNote || "")}</p>`;
  }
  function panel() {
    const P = PATTERNS[S.pattern], v = S.dir === "v";
    const main = P.p.slice(0, 1), rest = P.p.slice(1), fine = rest.map((k) => num(k, ...PARAMS[k])).join("") + (S.pattern === "flat" ? "" : num("min", "Shallowest (in)", 0.75, 12, 0.25));
    return `
      <div><h3><i>1</i>Wall size</h3><div class="sl-two">${num("W", "Width (in)", 12, 360, 1)}${num("H", "Height (in)", 24, 360, 1)}</div>
        <div class="chips" style="margin-top:12px">${chip("dir", "v", "Slats up and down", v)}${chip("dir", "h", "Slats side to side", !v)}</div>${S.dirNote && (benches().length || slim()) ? `<p class="tool-note" style="margin:8px 0 0">${slim() ? "A wall this narrow needs slats that run up and down." : "The bench needs slats that run up and down. Remove the bench to turn them."}</p>` : ""}</div>
      <div><h3><i>2</i>What's on the wall? (optional)</h3>
        <div style="display:grid;gap:12px">${S.items.map(itemCard).join("")}</div>
        <label class="fld" style="margin-top:12px"><select data-adds aria-label="Add something on the wall"><option value="">+ Add a TV, bench, window…</option>${Object.entries(ITEMS).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select></label>
        ${S.items.length ? `<p class="tool-note" style="margin:10px 0 0">Click it on the preview, then drag it or delete it. Tap <b>Front</b> to resize it.</p>` : ""}</div>
      <div><h3><i>3</i>Shape</h3><div class="chips">${Object.entries(PATTERNS).map(([k, t]) => chip("pattern", k, t.label, k === S.pattern)).join("")}</div>
        ${S.pattern === "custom" ? `<div class="chips" style="margin-top:12px"><button type="button" class="chip" data-net="smooth">Smooth it</button><button type="button" class="chip" data-net="flat">Flatten it</button><button type="button" class="chip" data-net="mirror">Mirror left to right</button></div>` : ""}
        <div class="sl-two" style="margin:14px 0 12px">${main.map((k) => num(k, ...PARAMS[k])).join("")}${num("max", S.pattern === "flat" ? "Slat depth (in)" : "Deepest (in)", 0.75, 16, 0.25)}</div>
        ${fine ? Site.more("sl-fine", "Fine-tune the shape", `<div class="sl-two">${fine}</div>`) : ""}</div>
      <div><h3><i>4</i>Wood or color</h3><div class="chips">${Object.entries(FINISH).map(([k, t]) => chip("finish", k, t.label, k === S.finish, t.color)).join("")}</div>
        <div class="adj-label" style="margin:14px 0 8px">Between the slats</div><div class="chips">${chip("fill", "none", "Open", S.fill === "none")}${chip("fill", "match", "Filled, same wood", S.fill === "match")}${chip("fill", "black", "Filled, black", S.fill === "black")}</div>
        ${S.fill === "none" ? "" : `<div style="margin-top:12px">${num("setback", "Set back from the front (in)", 0.125, 6, 0.125)}</div>`}
        <p class="tool-note" style="margin:8px 0 0">A thin filler strip keeps dust out from between the slats.</p></div>
      <div style="display:grid;gap:10px">${Site.more("sl-3d", "3D shapes: lion, deer, heart…", modelPanel(), S.models.length > 0)}
      ${Site.more("sl", "More options", `<div class="sl-two">${num("t", "Slat thickness (in)", 0.5, 3, 0.25)}${num("gap", "Gap between (in)", 0.25, 6, 0.25)}${S.items.length ? num("clear", "Gap around items (in)", 0, 12, 0.25) + num("calm", "Flatten near items (in)", 0, 60, 1) : ""}</div>
        <div class="adj-label">Behind the slats</div><div class="chips">${Object.entries(BACK).map(([k, t]) => chip("back", k, t.label, k === S.back)).join("")}</div>`)}</div>`;
  }
  function sync() {   // put the current numbers back into every slider and box
    el.querySelectorAll('#sl-controls input[type="range"]').forEach((i) => { const d = i.dataset, v = d.n ? S[d.n] : d.f ? (S.items[+d.i] || {})[d.f] : d.m ? (S.models[+d.mi] || {})[d.m] : null; if (v != null && Math.abs(+i.value - v) > 1e-6) { i.value = v; i.dispatchEvent(new Event("sync")); } });
  }
  const redo = (keep) => { const strip = () => el.querySelector(".shape-grid"), at = strip() ? strip().scrollLeft : 0; $("sl-controls").innerHTML = panel(); if (strip()) strip().scrollLeft = at; Site.numberBoxes($("sl-controls")); wireDrop(); sync(); later(keep); };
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
  let plan = null, move = null;      // move: what is being dragged in the front, top or side view
  const parts = () => [...S.items.map((q, i) => ({ q, k: "i" + i })), ...S.models.map((q, i) => ({ q, k: "m" + i, m: true }))];
  const picked = () => parts().find((a) => a.k === S.open) || (S.models.length ? { q: S.models[S.models.length - 1], k: "m" + (S.models.length - 1), m: true } : parts()[0]);
  const shaping = () => S.mode !== "front" && S.models.length > 0 && S.planEdit === "shapes";
  const nameOf = (a) => a.m ? a.q.name : a.q.name || ITEMS[a.q.type].label;
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  function picture(m) {      // a shaded picture of a 3D shape seen from the front, made once per shape
    const tone = FINISH[S.finish].color; if (m._pic && m._pic.E === m.E && m._pic.tone === tone) return m._pic.url;
    const { E, C, gw, gh } = m, c = document.createElement("canvas"); c.width = gw; c.height = gh; const x = c.getContext("2d"), im = x.createImageData(gw, gh), t = rgb(tone), k = m.gn * Math.max(0.12, Math.min(0.5, m.scan.deep * 0.5));
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const q = j * gw + i, o = ((gh - 1 - j) * gw + i) * 4, dx = (E[q + (i < gw - 1 ? 1 : 0)] - E[q - (i ? 1 : 0)]) * k / 2, dy = (E[q + (j < gh - 1 ? gw : 0)] - E[q - (j ? gw : 0)]) * k / 2, l = Math.max(0, (dx * 0.5 - dy * 0.62 + 0.6) / Math.hypot(dx, dy, 1)) * 1.25 + 0.3; for (let n = 0; n < 3; n++) im.data[o + n] = Math.min(255, t[n] * l); im.data[o + 3] = clamp((C[q] - 0.35) / 0.25, 0, 1) * 255; }
    x.putImageData(im, 0, 0); m._pic = { E, tone, url: c.toDataURL() }; return m._pic.url;
  }
  function outlineOf(m, top) {      // how far a shape sticks out as seen from above or from the side, 0 to 1
    if (!m._out || m._out.E !== m.E) { const a = new Float32Array(m.gw), b = new Float32Array(m.gh); for (let j = 0; j < m.gh; j++) for (let i = 0; i < m.gw; i++) { const v = m.E[j * m.gw + i]; if (v > a[i]) a[i] = v; if (v > b[j]) b[j] = v; } m._out = { E: m.E, a, b, max: Math.max(...a) || 1 }; } return top ? m._out.a : m._out.b;
  }
  const fillTone = () => S.fill === "black" ? "#1d1c1b" : "#7d5630";
  let waves = null;
  function backdrop() {      // the waves behind everything, as light and dark
    const key = JSON.stringify([S.pattern, S.W, S.H, S.L, S.C, S.swing, S.angle, S.shift, S.cx, S.cy, S.min, S.max, S.finish, S.pattern === "custom" && S.net]); if (waves && waves.key === key) return waves.url;
    const w = 96, h = Math.max(8, Math.round(96 * S.H / S.W)), c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"), im = x.createImageData(w, h), t = rgb(FINISH[S.finish].color), F = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) F.push(field((i + 0.5) / w * S.W, S.H - (j + 0.5) / h * S.H) * (S.max - S.min));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, k = w / S.W / 2, dx = (F[q + (i < w - 1 ? 1 : 0)] - F[q - (i ? 1 : 0)]) * k, dy = (F[q - (j ? w : 0)] - F[q + (j < h - 1 ? w : 0)]) * k, l = Math.max(0, (dx * 0.5 - dy * 0.62 + 0.6) / Math.hypot(dx, dy, 1)) * 1.1 + 0.34; for (let n = 0; n < 3; n++) im.data[q * 4 + n] = Math.min(255, t[n] * l); im.data[q * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); waves = { key, url: c.toDataURL() }; return waves.url;
  }
  function drawFront(P, w, h) {      // the wall straight on: drag to move, pull a corner to resize
    const m = { l: 30, r: 30, t: 72, b: 52 }, s = Math.min((w - m.l - m.r) / S.W, (h - m.t - m.b) / S.H), x0 = (w - S.W * s) / 2, y1 = m.t + ((h - m.t - m.b) - S.H * s) / 2 + S.H * s, X = (v) => x0 + v * s, Y = (v) => y1 - v * s, f1 = (v) => v.toFixed(1), v = S.dir === "v", LY = layout(), pitch = LY.pitch * s, sel = picked(); let o = "";
    o += `<defs><pattern id="sl-lines" width="${f1(v ? pitch : 8)}" height="${f1(v ? 8 : pitch)}" patternUnits="userSpaceOnUse" x="${f1(X(v ? S.t : 0))}" y="${f1(Y(S.H))}"><rect width="${f1(v ? LY.gap * s : 8)}" height="${f1(v ? 8 : LY.gap * s)}" fill="#000" opacity="${S.fill === "black" ? 0.8 : S.fill === "match" ? 0.2 : 0.38}"/></pattern><clipPath id="sl-clip"><rect x="${f1(X(0))}" y="${f1(Y(S.H))}" width="${f1(S.W * s)}" height="${f1(S.H * s)}"/></clipPath></defs>`;
    o += `<g clip-path="url(#sl-clip)"><image href="${backdrop()}" x="${f1(X(0))}" y="${f1(Y(S.H))}" width="${f1(S.W * s)}" height="${f1(S.H * s)}" preserveAspectRatio="none"/>`;
    for (const q of S.models) { const a = q.w / q.gn, W = q.gw * a, H = q.gh * a; o += `<image href="${picture(q)}" x="${f1(X(q.x - W / 2))}" y="${f1(Y(q.y + H / 2))}" width="${f1(W * s)}" height="${f1(H * s)}" preserveAspectRatio="none"/>`; }
    o += `<rect x="${f1(X(0))}" y="${f1(Y(S.H))}" width="${f1(S.W * s)}" height="${f1(S.H * s)}" fill="url(#sl-lines)"/>${v ? "" : [0, S.W - S.t].map((x) => `<rect x="${f1(X(x))}" y="${f1(Y(S.H))}" width="${f1(S.t * s)}" height="${f1(S.H * s)}" fill="${FINISH[S.finish].color}"/>`).join("")}</g><path class="gl" d="M${f1(X(0) - 14)} ${f1(Y(0))}H${f1(X(S.W) + 14)}"/><rect x="${f1(X(0))}" y="${f1(Y(S.H))}" width="${f1(S.W * s)}" height="${f1(S.H * s)}" fill="none" stroke="var(--muted)"/>`;
    for (const it of S.items) { const a = X(it.x), b = Y(it.y + it.h), W = it.w * s, H = it.h * s; o += `<rect class="it${it.type === "bench" ? " bn" : ""}" x="${f1(a)}" y="${f1(b)}" width="${f1(W)}" height="${f1(H)}" rx="2"/>`; if (W > 34 && H > 16) o += `<text class="lab" x="${f1(a + W / 2)}" y="${f1(b + H / 2 + 4)}" text-anchor="middle">${esc(it.name || ITEMS[it.type].label)}</text>`; }
    P._front = { s, x0, y1, grips: [] };
    if (sel) {
      const [bx, by, bw, bh] = box4(sel.q), a = X(bx), b = Y(by + bh), W = bw * s, H = bh * s, on = move && move.k === sel.k; if (on && move.snap) { if (move.snap[0]) o += `<path class="sn" d="M${f1(X(S.W / 2))} ${f1(Y(S.H))}V${f1(Y(0))}"/>`; if (move.snap[1]) o += `<path class="sn" d="M${f1(X(0))} ${f1(Y(S.H / 2))}H${f1(X(S.W))}"/>`; }
      o += `<rect class="pk" x="${f1(a - 4)}" y="${f1(b - 4)}" width="${f1(W + 8)}" height="${f1(H + 8)}"/>`;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const gx = i ? a + W + 4 : a - 4, gy = j ? b - 4 : b + H + 4; P._front.grips.push([gx, gy, i, j]); o += `<rect class="gr" x="${f1(gx - 7)}" y="${f1(gy - 7)}" width="14" height="14" rx="3"/>`; }
      const tip = on && move.grip ? `${inch(r1(bw))} × ${inch(r1(bh))}` : on ? `${inch(r1(bx))} from left, ${inch(r1(by))} up` : `${nameOf(sel)}: ${inch(r1(bw))} × ${inch(r1(bh))}`, up = b - 18 > m.t - 14, tw = tip.length * 7.4 + 18, tx = clamp(a + W / 2, tw / 2 + 4, w - tw / 2 - 4), ty = up ? b - 20 : Math.min(h - 40, b + H + 26); o += `<rect class="tb" x="${f1(tx - tw / 2)}" y="${f1(ty - 14)}" width="${f1(tw)}" height="21" rx="10"/><text class="tt" x="${f1(tx)}" y="${f1(ty + 1)}" text-anchor="middle">${esc(tip)}</text>`;
    }
    P.innerHTML = `<svg width="${w}" height="${h}" role="img" aria-label="The wall seen from the front">${o}</svg><p class="sl-hint">${S.say ? esc(S.say) : sel ? `Drag to move. Pull a corner to resize.${matchMedia("(pointer: fine)").matches ? " Ctrl+C and Ctrl+V copy it, Delete removes it." : ""}` : "Add a TV, window or 3D shape to place it here."}</p>`;
  }
  function drawPlan() {
    const P = $("sl-plan"); if (!P || S.mode === "3d") return; if (S.mode === "front") { if (P.clientWidth) drawFront(P, P.clientWidth, P.clientHeight); return; } const top = S.mode === "top", w = P.clientWidth, h = P.clientHeight; if (!w) return;
    const sh = shaping(), sel = sh && picked(), at = S.at[S.mode], pos = sh ? clamp(sel.m ? (top ? sel.q.y / S.H : sel.q.x / S.W) : (top ? (sel.q.y + sel.q.h / 2) / S.H : (sel.q.x + sel.q.w / 2) / S.W), 0, 1) : at < 0 ? 0.5 : at, along = top ? S.W : S.H, n = top ? COLS : ROWS, f1 = (v) => v.toFixed(1), rowC = "var(--accent)";
    const dep = (s) => top ? depthAt(s, pos * S.H) : depthAt(pos * S.W, s), base = (i) => { const u = i / (n - 1); return deepOf(S.pattern === "custom" ? (top ? curve(S.net.map((r) => r[i]), pos) : curve(S.net[i], pos)) : field(top ? u * S.W : pos * S.W, top ? pos * S.H : u * S.H)); };
    let deep = S.max; for (let i = 0; i <= 80; i++) deep = Math.max(deep, dep(i / 80 * along)); if (sh) for (const q of S.models) deep = Math.max(deep, seat(q) + q.depth); for (const b of benches()) deep = Math.max(deep, b.depth); const lim = move && move.lim ? move.lim : sh ? Math.max(deep * 1.35, deep + 5) : Math.max(8, deep * 1.25);
    const m = top ? { l: 34, r: 34, t: 132, b: 74 } : { l: 70, r: 26, t: 108, b: 74 }, sA = top ? (w - m.l - m.r) / along : (h - m.t - m.b) / along, sD = Math.min(top ? (h - m.t - m.b) / lim : (w - m.l - m.r) / lim, sA * 9);
    const X = (s, d) => top ? m.l + s * sA : m.l + d * sD, Y = (s, d) => top ? m.t + d * sD : h - m.b - s * sA; let o = "";
    // depth lines
    const step = lim > 14 ? 4 : 2; for (let d = step; d <= lim; d += step) o += top ? `<path class="gl" d="M${m.l} ${f1(Y(0, d))}H${w - m.r}"/><text x="${m.l - 6}" y="${f1(Y(0, d) + 4)}" text-anchor="end">${d}″</text>` : `<path class="gl" d="M${f1(X(0, d))} ${m.t}V${h - m.b}"/><text x="${f1(X(0, d))}" y="${h - m.b + 17}" text-anchor="middle">${d}″</text>`;
    o += top ? `<rect class="wl" x="${m.l - 8}" y="${m.t - 12}" width="${w - m.l - m.r + 16}" height="12"/>` : `<rect class="wl" x="${m.l - 12}" y="${m.t - 6}" width="12" height="${h - m.t - m.b + 12}"/>`;
    // the other levels, faint, so the whole surface can be read
    if (!sh) for (const [, v] of LEVELS[S.mode]) { if (v < 0 || v === pos) continue; let d = ""; for (let i = 0; i <= 60; i++) { const s = i / 60 * along, q = deepOf(top ? field(s, v * S.H) : field(v * S.W, s)); d += (i ? "L" : "M") + f1(X(s, q)) + " " + f1(Y(s, q)); } o += `<path class="gh" d="${d}"/>`; }
    // the slats themselves
    if (top === (S.dir === "v")) { const { pitch, n: k, start: s0, gap: G } = layout(); const open = (s) => S.items.some((it) => it.mode === "cut" && (top ? s > it.x - S.clear && s < it.x + it.w + S.clear && pos * S.H > it.y - S.clear && pos * S.H < it.y + it.h + S.clear : s > it.y - S.clear && s < it.y + it.h + S.clear && pos * S.W > it.x - S.clear && pos * S.W < it.x + it.w + S.clear)), fill = S.fill !== "none"; let was = null; for (let i = 0; i < k; i++) { const s = s0 + i * pitch, q = dep(s), a = Math.max(1, S.t * sA); if (open(s)) { was = null; continue; } if (fill && was !== null) { const g = Math.max(0.25, Math.min(was, q) - S.setback), b = Math.max(0, g - BAND), u = s - S.t / 2 - G, z = Math.max(1, G * sA), y0 = top ? 0 : s - S.t / 2; o += top ? `<rect class="fl" fill="${fillTone()}" x="${f1(X(u, 0))}" y="${f1(m.t + b * sD)}" width="${f1(z)}" height="${f1((g - b) * sD)}"/>` : `<rect class="fl" fill="${fillTone()}" x="${f1(m.l + b * sD)}" y="${f1(Y(y0, 0))}" width="${f1((g - b) * sD)}" height="${f1(z)}"/>`; } was = q; o += top ? `<rect class="sl" x="${f1(X(s) - a / 2)}" y="${m.t}" width="${f1(a)}" height="${f1(q * sD)}"/>` : `<rect class="sl" x="${m.l}" y="${f1(Y(s) - a / 2)}" width="${f1(q * sD)}" height="${f1(a)}"/>`; } }
    else { let d = `M${f1(X(0, 0))} ${f1(Y(0, 0))}`; for (let i = 0; i <= 160; i++) { const s = i / 160 * along, q = dep(s); d += `L${f1(X(s, q))} ${f1(Y(s, q))}`; } o += `<path class="sl" d="${d}L${f1(X(along, 0))} ${f1(Y(along, 0))}Z"/>`; if (S.fill !== "none") { let a = "", b = ""; for (let i = 0; i <= 160; i++) { const s = i / 160 * along, g = Math.max(0.25, dep(s) - S.setback), k = Math.max(0, g - BAND); a += `${i ? "L" : "M"}${f1(X(s, g))} ${f1(Y(s, g))}`; b = `L${f1(X(s, k))} ${f1(Y(s, k))}` + b; } o += `<path class="fl" fill="${fillTone()}" fill-opacity=".8" d="${a}${b}Z"/>`; } }
    // what is on the wall, seen from here
    for (const it of S.items) { const a = top ? it.x : it.y, b = top ? it.w : it.h, hit = top ? pos * S.H >= it.y && pos * S.H <= it.y + it.h : pos * S.W >= it.x && pos * S.W <= it.x + it.w, d0 = it.mode === "flat" ? S.min : 0, d1 = d0 + (it.type === "bench" ? it.depth : { shelf: 9, cabinet: 15 }[it.type] || 1.8), x = Math.min(X(a, d0), X(a + b, d1)), y = Math.min(Y(a, d0), Y(a + b, d1)); o += `<rect class="it${hit ? "" : " off"}${it.type === "bench" ? " bn" : ""}" x="${f1(x)}" y="${f1(y)}" width="${f1(Math.abs(X(a + b, d1) - X(a, d0)))}" height="${f1(Math.abs(Y(a + b, d1) - Y(a, d0)))}"/>`; if (hit) o += top ? `<text class="lab" x="${f1(X(a + b / 2, 0))}" y="${m.t + 13}" text-anchor="middle">${esc(it.name || ITEMS[it.type].label)}</text>` : `<text class="lab" x="${m.l + 5}" y="${f1(Y(a + b / 2, 0) + 4)}">${esc(it.name || ITEMS[it.type].label)}</text>`; }
    // the line to shape, and its dots
    if (sh) {      // every 3D shape as seen from here, with a handle for how far it sticks out
      const got = []; for (const a of parts()) {
        const q = a.q, on = a.k === sel.k; if (!a.m) { got.push({ ...a, from: top ? q.x : q.y, to: top ? q.x + q.w : q.y + q.h }); if (on) { const c = [X(top ? q.x : q.y, 0), Y(top ? q.x : q.y, 0), X(top ? q.x + q.w : q.y + q.h, 3), Y(top ? q.x + q.w : q.y + q.h, 3)]; o += `<rect class="pk" x="${f1(Math.min(c[0], c[2]))}" y="${f1(Math.min(c[1], c[3]))}" width="${f1(Math.abs(c[2] - c[0]))}" height="${f1(Math.abs(c[3] - c[1]))}"/>`; } continue; }
        const O = outlineOf(q, top), n2 = O.length, k = q.w / q.gn, mid = top ? q.x : q.y, base2 = seat(q), max = base2 + q.depth * q._out.max, half = (top ? q.w : modelH(q)) / 2; let d2 = "", open2 = false;
        for (let i = 0; i < n2; i += 2) { const u = mid + (i - n2 / 2) * k; if (Math.abs(u - mid) > half + k * 3) continue; const e = base2 + q.depth * O[i]; if (!open2) { d2 = `M${f1(X(u, base2))} ${f1(Y(u, base2))}`; open2 = true; } d2 += `L${f1(X(u, e))} ${f1(Y(u, e))}`; }
        o += `<path class="sp${on ? " on" : ""}" d="${d2}Z"/>`; got.push({ ...a, from: mid - half, to: mid + half, max });
        if (on) { const gx = X(mid, max), gy = Y(mid, max), now = move && move.k === a.k, t = now && !move.depth ? `${inch(r1(mid))} ${top ? "from left" : "from floor"}` : `${now ? "" : a.q.name + ": "}sticks out ${inch(r1(q.depth))}`, tw = t.length * 7.4 + 18; o += top ? `<path class="sn" d="M${f1(X(mid - half, max))} ${f1(gy)}H${f1(X(mid + half, max))}"/>` : `<path class="sn" d="M${f1(gx)} ${f1(Y(mid - half, max))}V${f1(Y(mid + half, max))}"/>`; got.grip = [gx, gy]; const tx = clamp(top ? gx : gx - 10, tw / 2 + 4, w - tw / 2 - 4), ty = top ? Math.min(gy + 32, h - 34) : clamp(gy - 26, m.t - 8, h - 60); got.over = `<circle cx="${f1(gx)}" cy="${f1(gy)}" r="${now && move.depth ? 12 : 10}" class="${now && move.depth ? "on" : ""}"/><rect class="tb" x="${f1(tx - tw / 2)}" y="${f1(ty - 14)}" width="${f1(tw)}" height="21" rx="10"/><text class="tt" x="${f1(tx)}" y="${f1(ty + 1)}" text-anchor="middle">${esc(t)}</text>`; }
      }
      o += got.over || ""; P._got = got;
    }
    let d = ""; if (!sh) for (let i = 0; i <= 90; i++) { const s = i / 90 * along, q = deepOf(top ? field(s, pos * S.H) : field(pos * S.W, s)); d += (i ? "L" : "M") + f1(X(s, q)) + " " + f1(Y(s, q)); } if (!sh) o += `<path class="ln" d="${d}"/>`; const dots = [];
    if (!sh) for (let i = 0; i < n; i++) { const s = i / (n - 1) * along, q = base(i), x = X(s, q), y = Y(s, q); dots.push([x, y]); o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${plan && plan.i === i ? 11 : 8}" class="${plan && plan.i === i ? "on" : ""}"/>`; if (plan && plan.i === i) o += `<text class="tip" x="${f1(clamp(x, 40, w - 40))}" y="${f1(top ? y + 28 : y - 16)}" text-anchor="middle">${inch(Math.round(q * 4) / 4)}</text>`; }
    P.innerHTML = `<div class="sl-lv">${S.models.length ? `<button type="button" data-pe="shapes" class="${sh ? "on" : ""}">3D shapes</button><button type="button" data-pe="waves" class="${sh ? "" : "on"}" style="margin-right:8px">Waves</button>` : ""}${sh ? "" : `<span>${top ? "Height" : "Place"}</span>` + LEVELS[S.mode].map(([l, v]) => `<button type="button" data-lv="${v}" class="${v === at ? "on" : ""}">${l}</button>`).join("")}</div><svg width="${w}" height="${h}" role="img" aria-label="${top ? "The wall seen from above" : "The wall seen from the side"}">${o}${top ? `<text class="cap" x="${w / 2}" y="${m.t - 18}" text-anchor="middle">Wall, seen from above</text><text class="cap" x="${w / 2}" y="${h - m.b + 26}" text-anchor="middle">${S.fill === "none" ? "Room side" : `Room side · dark strips are the fillers`}</text>` : `<text x="${m.l - 18}" y="${m.t + 8}" text-anchor="end">Ceiling</text><text x="${m.l - 18}" y="${h - m.b}" text-anchor="end">Floor</text>`}</svg><p class="sl-hint">${S.say ? esc(S.say) : sh ? `Drag a shape to move it. Pull its dot ${top ? "up or down" : "left or right"} to change how far it sticks out.` : `Drag the dots to shape ${at < 0 ? "the whole wall" : `this ${top ? "height" : "spot"}`}`}</p>`;
    P._dots = dots; P._map = { top, sD, sA, lim, m, h };
  }
  const nearest = (v) => Math.round(v * 2) / 2;
  function grabFront(P, x, y, e) {      // a corner of the picked thing, or whatever is under the finger
    const { s, x0, y1, grips } = P._front, ux = (v) => (v - x0) / s, uy = (v) => (y1 - v) / s, sel = picked(), id = e.pointerId; if (!sel) return null;
    const g = grips.map((q) => [Math.hypot(q[0] - x, q[1] - y), q]).sort((a, b) => a[0] - b[0])[0], bs = box4(sel.q), small = Math.min(bs[2], bs[3]) * s;
    if (g && g[0] < clamp(small / 2.2, 13, 26)) {
      const [, [gx, gy, i, j]] = g, q = sel.q, [bx, by, bw, bh] = bs, ax = i ? bx : bx + bw, ay = j ? by : by + bh, ox = x - (i ? gx - 4 : gx + 4), oy = y - (j ? gy + 4 : gy - 4), M = { k: sel.k, id, grip: true };      // the opposite corner stays put
      M.to = (cx, cy) => {
        const dx = Math.max(1, i ? ux(cx - ox) - ax : ax - ux(cx - ox)), dy = Math.max(1, j ? uy(cy - oy) - ay : ay - uy(cy - oy)); M.did = true; q.auto = false;
        if (sel.m) { const ar = q.scan.ar, wide = clamp(nearest((dx + dy * ar) / (1 + ar * ar)), 4, Math.max(8, S.W * 1.5)); q.w = wide; q.x = r1(clamp(ax + (i ? 1 : -1) * wide / 2, 0, S.W)); q.y = r1(clamp(ay + (j ? 1 : -1) * wide * ar / 2, 0, S.H)); return; }
        let W, H; if (q.type === "tv" && q.size) { const d = (dx * 0.8716 + dy * 0.4903); q.size = TVS.reduce((a, t) => { const fits = t * 0.8716 <= S.W && t * 0.4903 <= S.H; return fits && Math.abs(t - d) < Math.abs(a - d) ? t : a; }, TVS[0]); W = q.size * 0.8716; H = q.size * 0.4903; } else { W = nearest(Math.min(dx, i ? S.W - ax : ax)); H = nearest(Math.min(dy, j ? S.H - ay : ay)); }
        q.w = Math.max(1, r1(W)); q.h = Math.max(1, r1(H)); q.x = r1(i ? ax : ax - q.w); q.y = r1(j ? ay : ay - q.h); fit(q);
      }; return M;
    }
    const wx = ux(x), wy = uy(y), inside = (a) => { const [bx, by, bw, bh] = box4(a.q), z = 6 / s; return wx > bx - z && wx < bx + bw + z && wy > by - z && wy < by + bh + z; }, all = parts().filter(inside).sort((a, b) => a.q.w * (a.m ? modelH(a.q) : a.q.h) - b.q.w * (b.m ? modelH(b.q) : b.q.h)), hit = all[0]; if (!hit) return null;      // the smallest thing wins, so nothing gets stuck behind a bigger one
    const q = hit.q, dx = wx - q.x, dy = wy - q.y, M = { k: hit.k, id, from: [x, y] };
    M.to = (cx, cy) => {
      if (!M.did && Math.hypot(cx - x, cy - y) < 4) return; M.did = true; q.auto = false; const wd = hit.m ? 0 : q.w, ht = hit.m ? 0 : q.h; let nx = clamp(nearest(ux(cx) - dx), 0, Math.max(0, S.W - wd)), ny = clamp(nearest(uy(cy) - dy), 0, Math.max(0, S.H - ht)); const near = 7 / s;
      M.snap = [Math.abs(nx + wd / 2 - S.W / 2) < near, Math.abs(ny + ht / 2 - S.H / 2) < near]; if (M.snap[0]) nx = (S.W - wd) / 2; if (M.snap[1]) ny = (S.H - ht) / 2; q.x = r1(nx); q.y = r1(ny);
    }; return M;
  }
  function grabPlan(P, x, y, e) {      // top or side view: along the wall moves it, the dot sets how far it sticks out
    const { top, sD, sA, lim, m, h } = P._map, got = P._got, id = e.pointerId, along = (a, b) => top ? (a - m.l) / sA : (h - m.b - b) / sA, out = (a, b) => (top ? b - m.t : a - m.l) / sD, sel = picked();
    if (sel && sel.m && got.grip && Math.hypot(got.grip[0] - x, got.grip[1] - y) < 26) { const q = sel.q, top1 = outlineOf(q, top) && q._out.max, M = { k: sel.k, id, depth: true, lim }, off = out(x, y) - (seat(q) + q.depth * top1); M.to = (a, b) => { M.did = true; q.auto = false; q.depth = clamp(Math.round((out(a, b) - off - seat(q)) / top1 * 4) / 4, 0.5, 24); }; return M; }
    const u = along(x, y), all = got.filter((a) => u > a.from - 5 / sA && u < a.to + 5 / sA && (!a.m || out(x, y) < a.max + 14 / sD)).sort((a, b) => (b.k === S.open) - (a.k === S.open) || (b.m ? 1 : 0) - (a.m ? 1 : 0) || Math.abs((a.from + a.to) / 2 - u) - Math.abs((b.from + b.to) / 2 - u)), hit = all[0]; if (!hit) return null;
    const q = hit.q, ax = top ? "x" : "y", all1 = top ? S.W : S.H, size = hit.m ? 0 : top ? q.w : q.h, off = u - q[ax], M = { k: hit.k, id, lim };
    M.to = (a, b) => { if (!M.did && Math.hypot(a - x, b - y) < 4) return; M.did = true; q.auto = false; let n = clamp(nearest(along(a, b) - off), 0, Math.max(0, all1 - size)); if (Math.abs(n + size / 2 - all1 / 2) < 6 / sA) n = (all1 - size) / 2; q[ax] = r1(n); }; return M;
  }
  /* ---------- keyboard: copy, cut, paste, delete, undo ---------- */
  let clip = null; const past = [], now = () => ({ items: S.items.map((q) => ({ ...q })), models: S.models.map((q) => ({ ...q })), open: S.open });
  const remember = (was) => { past.push(was || now()); if (past.length > 30) past.shift(); };
  const say = (t) => { S.say = t; clearTimeout(say.t); say.t = setTimeout(() => { S.say = ""; drawPlan(); }, 2600); };
  function dropIn(a) {      // a copy next to the first one if there's room, otherwise a little to the side of it
    const q = { ...a.q, auto: false }, list = a.m ? S.models : S.items; if (a.m && S.models.length >= 12) { say("12 shapes is the most one wall can hold"); drawPlan(); return; } remember();
    const [x, y, w, h] = box4(q), used = [...S.items, ...S.models].map(box4), row = [1, -1, 2, -2, 3, -3, 4, -4].map((k) => [x + k * (w + 3), y]).find(([a2, b2]) => a2 >= 0 && a2 + w <= S.W && !used.some((u) => clash([a2, b2, w, h], u, 2.9))), f = row || freeSpot(w, h, x + w / 2, y + h / 2); let nx = f ? f[0] : x + 4, ny = f ? f[1] : y - 4; if (!f) while (list.some((o) => { const b = box4(o); return Math.abs(b[0] - nx) < 1 && Math.abs(b[1] - ny) < 1; }) && nx < S.W) { nx += 4; ny -= 4; }
    if (a.m) { q.x = r1(clamp(nx + w / 2, 0, S.W)); q.y = r1(clamp(ny + h / 2, 0, S.H)); S.models.forEach((o) => (o.auto = false)); } else { q.x = nx; q.y = q.type === "door" ? 0 : ny; fit(q); q.x = r1(q.x); q.y = r1(q.y); S.items.forEach((o) => (o.auto = false)); }
    list.push(q); S.open = (a.m ? "m" : "i") + (list.length - 1); clip = { m: a.m, q: { ...q } }; redo(true); drawPlan();
  }
  document.addEventListener("keydown", (e) => {
    if (!el || !el.isConnected || e.altKey || e.defaultPrevented || move || plan) return; const t = e.target, typing = t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === "INPUT" && !/^(range|checkbox|radio|button)$/.test(t.type)); if (typing) return;      // never take keys away from someone filling in a box
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, sel = S.mode === "3d" ? parts().find((a) => a.k === S.open) : picked();
    if (ctrl && !e.shiftKey && (k === "c" || k === "x")) { if (!sel || String(getSelection())) return; e.preventDefault(); clip = { m: sel.m, q: { ...sel.q } }; if (k === "c") { say(`${nameOf(sel)} copied`); drawPlan(); return; } }
    else if (ctrl && !e.shiftKey && k === "v") { if (!clip) return; e.preventDefault(); dropIn(clip); return; }
    else if (ctrl && !e.shiftKey && k === "z") { if (!past.length) return; e.preventDefault(); undo(); return; }
    else if (ctrl || !(k === "delete" || k === "backspace")) return;
    if (!sel) return; e.preventDefault(); if (!e.repeat) drop(sel);
  });
  function undo() { const was = past.pop(); if (!was) return; S.items = was.items; S.models = was.models; S.open = was.open; S.gone = ""; redo(true); drawPlan(); }
  function drop(sel) { remember(); (sel.m ? S.models : S.items).splice(+sel.k.slice(1), 1); S.open = ""; S.modelNote = ""; S.gone = nameOf(sel); clearTimeout(drop.t); drop.t = setTimeout(() => { S.gone = ""; if (el) mark(); }, 8000); say(`${nameOf(sel)} removed. Ctrl+Z brings it back`); redo(true); drawPlan(); }
  function wirePlan() {
    const P = $("sl-plan"); new ResizeObserver(() => { if (P.isConnected) drawPlan(); }).observe(P);
    P.addEventListener("click", (e) => { const t = e.target.closest("[data-pe]"); if (t) { S.planEdit = t.dataset.pe; drawPlan(); return; } const b = e.target.closest("[data-lv]"); if (b) { S.at[S.mode] = +b.dataset.lv; drawPlan(); } });
    P.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); if (e.target.closest("button") || move || plan) return; const b = P.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; if (S.mode === "front" || shaping()) { const was = now(); if ((move = S.mode === "front" ? grabFront(P, x, y, e) : grabPlan(P, x, y, e))) { e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); move.was = was; P.setPointerCapture(e.pointerId); pickCard(move.k); drawPlan(); } return; } const top = P._map.top; let bi = -1, bd = 1e9;
      P._dots.forEach(([a, c], i) => { const d = top ? Math.abs(a - x) + Math.abs(c - y) * 0.35 : Math.abs(c - y) + Math.abs(a - x) * 0.35; if (d < bd) { bd = d; bi = i; } }); if (bd > 60) return;
      e.preventDefault(); P.setPointerCapture(e.pointerId); const was = S.pattern; toNet(); S.pattern = "custom"; S.touched = true; plan = { i: bi, grab: (top ? y - P._dots[bi][1] : x - P._dots[bi][0]), fresh: was !== "custom", sD: P._map.sD }; drawPlan();
    });
    P.addEventListener("pointermove", (e) => {
      if (move) { if (e.pointerId !== move.id) return; const b = P.getBoundingClientRect(); move.to(e.clientX - b.left, e.clientY - b.top); if (!move.raf) move.raf = requestAnimationFrame(() => { if (!move) return; move.raf = 0; sync(); drawPlan(); }); return; }
      if (!plan) return; const b = P.getBoundingClientRect(), { top, m } = P._map, i = plan.i, v = S.at[S.mode], pos = v < 0 ? 0.5 : v, want = clamp(((top ? e.clientY - b.top - m.t : e.clientX - b.left - m.l) - plan.grab) / P._map.sD, 0.75, 16);
      const now = deepOf(top ? curve(S.net.map((r) => r[i]), pos) : curve(S.net[i], pos)), dd = want - now; if (Math.abs(dd) < 0.01) return;
      const wt = (q) => v < 0 ? 1 : Math.exp(-(((q - v) / 0.15) ** 2)), cells = top ? S.net.map((r, k) => [k, i, wt(k / (ROWS - 1))]) : S.net[i].map((_, k) => [i, k, wt(k / (COLS - 1))]), D = cells.map(([r, c, k]) => deepOf(S.net[r][c]) + dd * k); room(Math.min(...D), Math.max(...D));
      cells.forEach(([r, c], k) => { S.net[r][c] = clamp((D[k] - S.min) / (S.max - S.min || 1), 0, 1); }); if (!plan.raf) { plan.raf = requestAnimationFrame(() => { if (plan) plan.raf = 0; drawPlan(); }); }
    });
    const up = (e) => { if (move) { if (e.pointerId !== move.id) return; const did = move.did; if (did) remember(move.was); move = null; if (did) redo(true); drawPlan(); return; } if (!plan) return; plan = null; redo(true); drawPlan(); }; P.addEventListener("pointerup", up); P.addEventListener("pointercancel", up); P.addEventListener("wheel", (e) => e.stopPropagation());
  }
  function render() {
    const f = S.form;
    el.innerHTML = `<div class="carve"><div class="carve-stage"><div class="viewer" id="sl-view">
        <div class="sl-plan" id="sl-plan" hidden></div>
        <div class="view-tabs" role="group" aria-label="View">${[["3d", "3D"], ["front", "Front"], ["top", "Top"], ["side", "Side"]].map(([k, l]) => `<button type="button" data-mode2="${k}">${l}</button>`).join("")}</div>
        <div class="viewer-tools" id="sl-tools"><span class="pill views"><button type="button" data-view="angle" title="Turn the wall back to where it started">Reset view</button></span><span class="pill views sl-bar" id="sl-bar" role="group" aria-label="The selected thing" hidden></span></div></div></div>
      <div class="panel"><div id="sl-controls" style="display:grid;gap:22px">${panel()}</div>${Site.more("sl-sum", "Check your choices", `<div class="summary" id="sl-summary"></div>`)}
        <div><h3><i>5</i>Send it to us</h3><div style="display:grid;gap:12px">
          <div class="row2"><label class="fld">Name *<input id="sl-name" autocomplete="name" value="${esc(f.name)}"></label><label class="fld">Phone<input id="sl-phone" type="tel" autocomplete="tel" value="${esc(f.phone)}"></label></div>
          <label class="fld">Email *<input id="sl-email" type="email" autocomplete="email" value="${esc(f.email)}"></label>
          <label class="fld">Notes (optional)<textarea id="sl-notes" placeholder="LED lighting, hidden wires, install, deadline…">${esc(f.notes)}</textarea></label>
          <button class="btn" type="button" id="sl-send">Send my slat wall <span class="arr">→</span></button>
          <p class="form-note muted" id="sl-note" style="font-size:13px">We'll check your measurements and email you a price. Your 3D pictures and slat shapes are attached for us automatically.</p></div></div></div></div>`;
    for (const k of ["name", "phone", "email", "notes"]) $("sl-" + k).addEventListener("input", (e) => (f[k] = e.target.value));
    $("sl-send").addEventListener("click", send);
    el.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => view(b.dataset.view)));
    $("sl-bar").addEventListener("click", (e) => { const b = e.target.closest("[data-bar]"), sel = parts().find((a) => a.k === S.open); if (!b) return; if (b.dataset.bar === "undo") undo(); else if (sel && b.dataset.bar === "del") drop(sel); else if (sel) dropIn(sel); });
    el.querySelectorAll("#sl-view [data-mode2]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode2)));
    const c = $("sl-controls");
    Site.numberBoxes(c); wireDrop(); sync();
    c.addEventListener("input", (e) => {
      const i = e.target, d = i.dataset, v = parseFloat(i.value); if (i.type !== "range" || !Number.isFinite(v)) return;
      if (d.n) { S[d.n] = v; if (d.n === "min" && S.max < v) S.max = v; if (d.n === "max" && S.min > v) S.min = v; if (d.n === "W" || d.n === "H") { S.items.forEach(fit); for (const m of S.models) { m.x = Math.min(m.x, S.W); m.y = Math.min(m.y, S.H); } } if (["min", "max", "L", "C", "swing", "angle", "shift"].includes(d.n)) S.touched = true; sync(); later(d.n !== "W" && d.n !== "H"); }
      else if (d.f) { const it = S.items[+d.i]; it[d.f] = v; it.auto = false; if (it.type === "tv" && (d.f === "w" || d.f === "h")) { it.size = 0; const t = c.querySelector(`[data-tv="${d.i}"]`); if (t) t.value = ""; } fit(it); sync(); later(true); }
      else if (d.m) { const m = S.models[+d.mi]; if (!m) return; m[d.m] = v; m.auto = false; if (["yaw", "pitch", "roll"].includes(d.m)) rescan(m); else { if (d.m === "sink" || d.m === "soft") shape(m); later(true); } }
    });
    const addItem = (type) => {
        const t = ITEMS[type], it = { type, w: t.w, h: t.h, mode: t.mode, name: "", x: 0, y: { tv: 40, fireplace: 10, shelf: 24, window: 36, outlet: 14, other: 36 }[type] || 0 }; if (type === "tv") it.size = 65; if (type === "bench") Object.assign(it, { depth: 20, ease: 12 });
        let f = null; for (const k of ["shelf", "cabinet", "other", "fireplace"].includes(type) ? [1, 0.75, 0.5, 0.35] : [1]) { const w = r1(Math.min(t.w, S.W) * k); if ((f = freeSpot(w, Math.min(it.h, S.H), S.W / 2, it.y + it.h / 2))) { it.w = w; break; } }
        if (type === "bench") { const used = [...S.items, ...S.models].map(box4); f = null; for (const k of [1, 0.75, 0.5]) { const w = r1(Math.min(t.w, S.W * 0.7) * k), at = []; for (let x = 0; x <= S.W - w + 0.01; x += 1) if (!used.some((u) => clash([x, 0, w, it.h + 3], u, 1))) at.push(x); it.w = w; if (at.length) { f = [at.sort((a, b) => Math.abs(a + w / 2 - S.W / 2) - Math.abs(b + w / 2 - S.W / 2))[0], 0]; break; } } }
        if (type === "door") f = null; if (f) [it.x, it.y] = f.map(r1); else it.x = r1((S.W - it.w) / 2);
        fit(it); S.items.push(it); S.items.forEach((q) => (q.auto = false)); S.open = "i" + (S.items.length - 1); redo(true); };
    c.addEventListener("change", (e) => {
      const i = e.target, d = i.dataset, v = parseFloat(i.value); if ("adds" in d) { if (i.value) addItem(i.value); return; }
      if (d.n === "W" || d.n === "H") { redo(false); }                                     // the limits of the other sliders depend on the wall
      else if (d.tv != null) { const it = S.items[+d.tv], mid = it.x + it.w / 2; it.size = v || 0; if (v) { Object.assign(it, tvDims(v)); it.x = r1(mid - it.w / 2); } fit(it); redo(true); }
    });
    c.addEventListener("input", (e) => { if ("name" in e.target.dataset) S.items[+e.target.dataset.i].name = e.target.value; });
    c.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.sample) { if (b.dataset.busy) return; b.dataset.busy = 1; b.style.opacity = 0.5; preset(d.sample).catch((err) => { delete b.dataset.busy; b.style.opacity = ""; const n = $("sl-model-note"); if (n) n.textContent = err.message || "That shape couldn't load. Please try again."; }); }
      else if (d.addshape) { S.addShape = !S.addShape; redo(true); }
      else if (d.flip) { const m = S.models[+d.flip], t = m.tri = m.tri.slice(); for (let i = 0; i < t.length; i += 3) t[i] = -t[i]; scan(m); later(true); }
      else if (d.mode2) setMode(d.mode2);
      else if (d.net) { netTool(d.net); later(true); drawPlan(); }
      else if (d.open) { if (S.open === d.open) { pickCard(""); } else pickCard(d.open); }
      else if (d.spread) { S.models.forEach((m) => (m.auto = false)); spread(S.models); redo(true); }
      else if (d.swap) pickModel(+d.swap);
      else if (d.mcenter) { const m = S.models[+d.mcenter]; m.x = S.W / 2; m.y = S.H / 2; m.auto = false; sync(); later(true); }
      else if (d.turn) { const [i, k, a] = d.turn.split(","), m = S.models[+i]; m[k] = ((m[k] + +a + 180) % 360 + 360) % 360 - 180; scan(m); sync(); later(true); }
      else if (d.copy) { const i = +d.copy.slice(1); if (d.copy[0] === "m") { if (S.models.length < 12) placeModel({ ...S.models[i] }); } else { const it = { ...S.items[i], auto: false }, f = freeSpot(it.w, it.h, it.x + it.w / 2, it.y + it.h / 2); if (f) [it.x, it.y] = f.map(r1); else { it.x += 4; it.y += 4; } fit(it); S.items.push(it); S.open = "i" + (S.items.length - 1); } redo(true); }
      else if (d.del) { const a = parts().find((q) => q.k === d.del); if (a) drop(a); }
      else if (d.mid) { const it = S.items[+d.mid]; it.x = r1((S.W - it.w) / 2); redo(true); }
      else if (d.g && d.g.startsWith("mode")) { S.items[+d.g.slice(4)].mode = d.k; redo(true); }
      else if (d.g === "dir" && d.k === "h" && (benches().length || slim())) { S.dirNote = true; redo(true); }
      else if (d.g) { S.dirNote = false; if (d.g === "pattern") { S.touched = true; if (d.k === "custom") toNet(); } S[d.g] = d.k; redo(true); if (d.g === "pattern" && d.k === "custom") { S.planEdit = "waves"; setMode("top"); } drawPlan(); }
    });
    wirePlan(); setMode(S.mode);
  }
  function fit(it) { if (it.type === "bench") { it.y = 0; it.h = clamp(it.h, 14, 24); S.dir = "v"; } it.w = Math.min(it.w, S.W); it.h = Math.min(it.h, S.H); it.x = clamp(it.x, 0, S.W - it.w); it.y = clamp(it.y, 0, S.H - it.h); }

  window.Slats = {
    async mount(target) {
      el = target;
      await Site.loadThree();
      if (el !== target) return;
      initGL(); render(); attach(); rebuild(false);
    },
    unmount() { el = null; redraw.stop(); rescan.stop(); ro && ro.disconnect(); },
    _state: S, _cam: () => R.cam, _step: step, _joint: jointText, _build: build, _stats: () => stats,
  };
})();
