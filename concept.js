/* AMARIOWORKS concept builder: pick options for furniture or cabinetry and see a simple 3D concept.
   It is a sketch to start the conversation, not a shop drawing. Inches, z is up, the front faces -y. */
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  const inch = (v) => (Math.round(v * 100) / 100) + "″";
  const frame = () => new Promise((r) => { let d = false; const go = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });

  const WOODS = {
    walnut: { label: "Walnut", color: "#6b4630" }, oak: { label: "White oak", color: "#c6a275" }, cherry: { label: "Cherry", color: "#a1603b" },
    maple: { label: "Maple", color: "#e2c9a2" }, ash: { label: "Ash", color: "#d8c3a0" }, ebony: { label: "Black stain", color: "#2a2623" },
  };
  const PAINTS = {
    white: { label: "White", color: "#eeece6" }, cream: { label: "Cream", color: "#e4dccb" }, sage: { label: "Sage green", color: "#8d9c86" },
    navy: { label: "Navy", color: "#2b3a52" }, charcoal: { label: "Charcoal", color: "#3a3d42" }, black: { label: "Black", color: "#1d1e20" },
  };
  const FINISH = { ...Object.fromEntries(Object.entries(WOODS).map(([k, v]) => [k, { ...v, wood: true }])), ...Object.fromEntries(Object.entries(PAINTS).map(([k, v]) => ["p-" + k, { label: v.label + " paint", color: v.color }])) };
  const COUNTERS = { butcher: { label: "Butcher block", color: "#b98c5a", wood: true }, white: { label: "White stone", color: "#ecebe8" }, dark: { label: "Dark stone", color: "#2e3033" }, none: { label: "No top (by others)" } };
  const HARDWARE = { black: { label: "Matte black", color: "#1b1b1c" }, brass: { label: "Brass", color: "#b8924a" }, steel: { label: "Brushed steel", color: "#a9adb2" } };

  const PIECES = {
    dining:   { label: "Dining table", W: 84, D: 40, H: 30, lim: { W: [36, 144], D: [24, 54], H: [28, 42] }, bases: ["legs", "tapered", "trestle", "slab", "steel", "pedestal"], tops: ["rect", "rounded", "oval"], T: 1.5 },
    coffee:   { label: "Coffee table", W: 48, D: 24, H: 17, lim: { W: [24, 72], D: [16, 42], H: [12, 22] }, bases: ["legs", "tapered", "slab", "steel"], tops: ["rect", "rounded", "oval"], T: 1.25 },
    desk:     { label: "Desk", W: 60, D: 28, H: 30, lim: { W: [36, 96], D: [20, 36], H: [28, 44] }, bases: ["legs", "tapered", "slab", "steel"], tops: ["rect", "rounded"], T: 1.25, drawers: true },
    bench:    { label: "Bench", W: 54, D: 15, H: 18, lim: { W: [24, 96], D: [12, 20], H: [16, 20] }, bases: ["legs", "tapered", "slab", "steel"], tops: ["rect", "rounded"], T: 1.5, back: true },
    bookcase: { label: "Bookcase / shelving", W: 36, D: 12, H: 72, lim: { W: [18, 96], D: [9, 20], H: [30, 96] }, shelves: true },
  };
  const BASES = { legs: "Square legs", tapered: "Tapered legs", trestle: "Trestle", slab: "Slab sides", steel: "Black steel frames", pedestal: "Pedestal" };
  const TOPS = { rect: "Square corners", rounded: "Rounded corners", oval: "Oval / round" };
  const CABS = {
    cabinets: { label: "Cabinets (add as many as you need)", H: 34.5, D: 24, counter: true, count: true },
    vanity:   { label: "Bathroom vanity", W: 48, lim: [24, 96], H: 33, D: 21, counter: true, sinks: true },
    builtin:  { label: "Built-in / media wall", W: 108, lim: [36, 240], H: 30, D: 18, counter: true, shelvesAbove: true },
  };
  const GROUPS = { base: ["Base cabinets", "nBase", "wBase"], upper: ["Upper cabinets", "nUpper", "wUpper"], tall: ["Tall cabinets", "nTall", "wTall"] };
  const DOORS = { shaker: "Shaker", slab: "Flat panel", raised: "Raised panel" };
  const LAYOUTS = { doors: "Mostly doors", mix: "Doors and drawers", drawers: "Mostly drawers" };

  let el = null, S = null, R3 = {}, ro = null, timer = 0;
  const MAX_PICS = 6;
  const WHATS = ["Dining table", "Coffee table", "Desk", "Bed", "Bench", "Shelving / bookcase", "Dresser", "Kitchen cabinets", "Bathroom vanity", "Closet", "Built-in / media wall", "Something else"];
  const GROUPS_PIC = {
    ref:   { title: "Reference pictures", lead: "Add reference pictures", hint: "Pieces you like, a sketch, a screenshot, a style to match.", file: "reference" },
    space: { title: "Pictures of the space", lead: "Add pictures of the space", hint: "Where it will go. Stand back so we can see the whole wall or room.", file: "space" },
  };
  const isCab = () => !!CABS[S.piece];
  const fresh = (kind) => ({
    piece: kind === "cabinet" ? "cabinets" : "dining", W: 84, D: 40, H: 30, T: 1.5, top: "rect", base: "legs", finish: "walnut", baseFinish: "same", drawers: 0, back: false, shelves: 4, backPanel: true, doors: false,
    nBase: 1, nUpper: 2, nTall: 0, wBase: 30, wUpper: 30, wTall: 30, upperH: 36, totalH: 90, door: "shaker", layout: "mix", cabFinish: "p-white", counter: "butcher", hw: "black", pull: "bar", sinks: 1,
    what: "", desc: "", size: "", pics: { ref: [], space: [] }, open3d: false, form: { name: "", email: "", phone: "", notes: "" },
  });

  /* ---------- materials ---------- */
  const texCache = {};
  function grain(hex, vertical) {
    const key = hex + (vertical ? "v" : "h"); if (texCache[key]) return texCache[key];
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; const x = cv.getContext("2d");
    x.fillStyle = hex; x.fillRect(0, 0, 256, 256);
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 70; k++) {
      const y0 = rnd() * 256, amp = 2 + rnd() * 7, f = 0.008 + rnd() * 0.02, ph = rnd() * 6.28;
      x.strokeStyle = `rgba(${rnd() < 0.55 ? "0,0,0" : "255,235,210"},${0.04 + rnd() * 0.08})`; x.lineWidth = 0.6 + rnd() * 1.8; x.beginPath();
      for (let i = 0; i <= 256; i += 8) { const y = y0 + Math.sin(i * f + ph) * amp; i ? x.lineTo(i, y) : x.moveTo(i, y); }
      x.stroke();
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; if (vertical) { t.rotation = Math.PI / 2; }
    return (texCache[key] = t);
  }
  const matCache = {};
  function mat(def, vertical) {
    const key = def.color + (def.wood ? "w" : "p") + (vertical ? "v" : "") + (def.metal ? "m" : "");
    if (matCache[key]) return matCache[key];
    const m = def.wood ? new THREE.MeshStandardMaterial({ map: grain(def.color, vertical), roughness: 0.7 })
      : new THREE.MeshStandardMaterial({ color: new THREE.Color(def.color).convertSRGBToLinear(), roughness: def.metal ? 0.38 : 0.55, metalness: def.metal ? 0.75 : 0 });
    return (matCache[key] = m);
  }

  /* ---------- building blocks ---------- */
  let G = null;
  function box(w, d, h, cx, cy, z0, m) {   // centred on x,y; sits on z0
    if (w <= 0 || d <= 0 || h <= 0) return null;
    const me = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), m); me.position.set(cx, cy, z0 + h / 2); me.castShadow = me.receiveShadow = true; G.add(me); return me;
  }
  function slab(shape, w, d, t, cx, cy, z0, m) {   // table top
    if (shape === "rect") return box(w, d, t, cx, cy, z0, m);
    const s = new THREE.Shape();
    if (shape === "oval") s.absellipse(0, 0, w / 2, d / 2, 0, Math.PI * 2);
    else { const r = Math.min(3, w / 4, d / 4), x = -w / 2, y = -d / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); }
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 40 });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 30, uv.getY(i) / 30);
    const me = new THREE.Mesh(g, m); me.position.set(cx, cy, z0); me.castShadow = me.receiveShadow = true; G.add(me); return me;
  }
  function taper(top, bot, h, cx, cy, z0, m, lean = [0, 0]) {
    const g = new THREE.CylinderGeometry(top * 0.7071, bot * 0.7071, h, 4, 1); g.rotateY(Math.PI / 4); g.rotateX(Math.PI / 2);
    const me = new THREE.Mesh(g, m); me.position.set(cx + lean[0] * h / 2, cy + lean[1] * h / 2, z0 + h / 2); me.rotation.set(-lean[1], lean[0], 0); me.castShadow = true; G.add(me); return me;
  }

  /* ---------- furniture ---------- */
  function buildFurniture() {
    const P = PIECES[S.piece], { W, D, H } = S, fin = FINISH[S.finish], wood = mat(fin), woodV = mat(fin, true);
    const bfin = S.baseFinish === "same" ? fin : FINISH[S.baseFinish], bm = mat(bfin, true), steel = mat({ color: "#1c1c1d", metal: true });
    if (S.piece === "bookcase") {
      const t = 0.75, n = S.shelves, kick = 3;
      box(t, D, H, -W / 2 + t / 2, 0, 0, woodV); box(t, D, H, W / 2 - t / 2, 0, 0, woodV);
      box(W - 2 * t, D, t, 0, 0, H - t, wood); box(W - 2 * t, D, t, 0, 0, kick, wood); box(W - 2 * t, t, kick, 0, -D / 2 + 1.5, 0, wood);
      if (S.backPanel) box(W - 2 * t, 0.25, H - kick, 0, D / 2 - 0.125, kick, woodV);
      const inner = H - t - kick - t, doorH = S.doors ? Math.min(30, inner * 0.4) : 0;
      for (let i = 1; i <= n; i++) { const z = kick + t + inner * i / (n + 1); box(W - 2 * t, D - 0.5, t, 0, 0.1, z, wood); }
      if (S.doors) {
        const nd = W > 26 ? 2 : 1, dw = (W - 0.25) / nd;
        for (let i = 0; i < nd; i++) front(-W / 2 + 0.125 + dw * i, -W / 2 + 0.125 + dw * (i + 1), kick + 0.1, kick + doorH, -D / 2, "shaker", wood, woodV, { color: "#1b1b1c", metal: true }, "bar", nd === 1 ? "r" : i === 0 ? "r" : "l", false);
      }
      return;
    }
    const T = S.T, zt = H - T;
    slab(S.top, W, D, T, 0, 0, zt, wood);
    const inX = Math.min(6, W * 0.08), inY = Math.min(4, D * 0.1), L = S.piece === "coffee" || S.piece === "bench" ? 2.25 : 3.25;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    if (S.base === "legs" || S.base === "tapered") {
      const px = W / 2 - inX - L / 2, py = D / 2 - inY - L / 2, ap = Math.min(4, zt * 0.2);
      for (const [a, b] of corners) {
        if (S.base === "legs") box(L, L, zt, a * px, b * py, 0, bm);
        else taper(L * 0.85, L * 0.45, zt, a * (px - zt * 0.05), b * (py - zt * 0.03), 0, bm, [a * 0.1, b * 0.06]);
      }
      if (S.base === "legs") { for (const b of [-1, 1]) box(2 * px - L, 0.9, ap, 0, b * py, zt - ap, bm); for (const a of [-1, 1]) box(0.9, 2 * py - L, ap, a * px, 0, zt - ap, bm); }
      else { for (const b of [-1, 1]) box(2 * px - L, 0.9, ap * 0.7, 0, b * (py - 0.4), zt - ap * 0.7, bm); for (const a of [-1, 1]) box(0.9, 2 * py - L, ap * 0.7, a * (px - 0.6), 0, zt - ap * 0.7, bm); }
    } else if (S.base === "trestle") {
      const px = W / 2 - Math.max(10, W * 0.16), fw = D * 0.72;
      for (const a of [-1, 1]) { box(3, fw, 3, a * px, 0, 0, bm); box(3.5, D * 0.3, zt - 6, a * px, 0, 3, bm); box(3, fw, 3, a * px, 0, zt - 3, bm); }
      box(2 * px, 1.75, 5, 0, 0, zt * 0.32, bm);
    } else if (S.base === "slab") {
      const st = Math.max(1.5, T), px = W / 2 - st / 2 - (S.top === "rect" ? 0 : inX);
      for (const a of [-1, 1]) box(st, D - (S.top === "rect" ? 0 : 2 * inY), zt, a * px, 0, 0, bm);
      if (S.piece !== "coffee") box(2 * px - st, 1.25, Math.min(6, zt * 0.25), 0, D * 0.18, zt - Math.min(6, zt * 0.25), bm);
    } else if (S.base === "steel") {
      const px = W / 2 - inX - 1, fw = D - 2 * inY, tb = 1.5;
      for (const a of [-1, 1]) { box(tb * 2, fw, tb * 0.5, a * px, 0, 0, steel); box(tb * 2, fw, tb * 0.5, a * px, 0, zt - tb * 0.5, steel); for (const b of [-1, 1]) box(tb * 2, tb * 0.5, zt, a * px, b * (fw / 2 - tb * 0.25), 0, steel); }
    } else if (S.base === "pedestal") {
      const r = Math.min(W, D) * 0.14, foot = Math.min(W, D) * 0.62;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r, zt - 3, 28), bm); c.rotation.x = Math.PI / 2; c.position.set(0, 0, 3 + (zt - 3) / 2); c.castShadow = true; G.add(c);
      box(foot, 4, 3, 0, 0, 0, bm); box(4, foot, 3, 0, 0, 0, bm); box(foot * 0.6, foot * 0.6, 1.5, 0, 0, zt - 1.5, bm);
    }
    if (P.drawers && S.drawers > 0 && S.base !== "slab") {
      const n = S.drawers, dh = 4.5, span = W - 2 * inX - 2 * L - 1, dw = span / Math.max(n, 2), x0 = -span / 2;
      for (let i = 0; i < n; i++) { const cx = n === 1 ? 0 : x0 + dw * (i + 0.5) + (n === 2 ? 0 : 0); box(dw - 0.5, D * 0.75, dh, n === 2 ? (i ? 1 : -1) * (span / 2 - dw / 2) : cx, -D * 0.06, zt - dh, wood); pull(n === 2 ? (i ? 1 : -1) * (span / 2 - dw / 2) : cx, -D * 0.06 - D * 0.375, zt - dh / 2, { color: "#1b1b1c", metal: true }, "bar", true); }
    } else if (P.drawers && S.drawers > 0) {
      const dw = Math.min(18, W * 0.3), dh = 5; for (let i = 0; i < Math.min(2, S.drawers); i++) { const cx = (i ? 1 : -1) * (W / 2 - T - dw / 2 - 1.5); box(dw, D * 0.75, dh, cx, -D * 0.06, zt - dh, wood); pull(cx, -D * 0.06 - D * 0.375, zt - dh / 2, { color: "#1b1b1c", metal: true }, "bar", true); }
    }
    if (P.back && S.back) {
      const bh = 16; for (const a of [-1, 1]) box(1.75, 1.75, bh, a * (W / 2 - inX - 1), D / 2 - 1.2, H, bm);
      box(W - 2 * inX, 1, 5, 0, D / 2 - 1.2, H + bh - 6, wood); box(W - 2 * inX, 1, 2.5, 0, D / 2 - 1.2, H + 4, wood);
    }
  }

  /* ---------- cabinetry ---------- */
  function pull(cx, yFront, cz, hw, kind, horizontal, len = 5) {
    const m = mat({ ...hw, metal: true });
    if (kind === "knob") { const k = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), m); k.position.set(cx, yFront - 0.7, cz); k.castShadow = true; G.add(k); return; }
    box(horizontal ? len : 0.45, 0.45, horizontal ? 0.45 : len, cx, yFront - 0.9, cz - (horizontal ? 0.225 : len / 2), m);
    for (const s of [-1, 1]) box(0.3, 0.7, 0.3, cx + (horizontal ? s * (len / 2 - 0.5) : 0), yFront - 0.45, cz - 0.15 + (horizontal ? 0 : s * (len / 2 - 0.5)), m);
  }
  // one door or drawer front between x0..x1 and z0..z1 on the plane y = yFront
  function front(x0, x1, z0, z1, yFront, style, m, mV, hw, pullKind, hinge, drawer) {
    const g = 0.09, w = x1 - x0 - 2 * g, h = z1 - z0 - 2 * g, cx = (x0 + x1) / 2, zb = z0 + g, t = 0.75;
    if (w <= 0.5 || h <= 0.5) return;
    const fr = Math.min(2.25, w * 0.28, h * 0.3);
    if (style === "slab" || h < 5.5 && style !== "shaker") box(w, t, h, cx, yFront - t / 2, zb, drawer ? m : mV);
    else {
      box(fr, t, h, cx - w / 2 + fr / 2, yFront - t / 2, zb, mV); box(fr, t, h, cx + w / 2 - fr / 2, yFront - t / 2, zb, mV);
      box(w - 2 * fr, t, fr, cx, yFront - t / 2, zb, m); box(w - 2 * fr, t, fr, cx, yFront - t / 2, zb + h - fr, m);
      box(w - 2 * fr, 0.3, h - 2 * fr, cx, yFront - 0.2, zb + fr, drawer ? m : mV);
      if (style === "raised" && w - 2 * fr > 3 && h - 2 * fr > 3) box(w - 2 * fr - 1.6, 0.3, h - 2 * fr - 1.6, cx, yFront - 0.45, zb + fr + 0.8, drawer ? m : mV);
    }
    if (pullKind === "none") return;
    if (drawer) pull(cx, yFront - t, zb + h / 2, hw, pullKind, true, Math.min(6, w * 0.4));
    else { const px = hinge === "l" ? cx + w / 2 - 1.5 : cx - w / 2 + 1.5, pz = hinge === "up" ? zb + 3.5 : zb + h - 3.5; pull(hinge === "up-l" ? cx + w / 2 - 1.5 : hinge === "up-r" ? cx - w / 2 + 1.5 : px, yFront - t, hinge.startsWith("up") ? zb + 3.5 : pz, hw, pullKind, false, Math.min(5, h * 0.4)); }
  }
  function module(x0, x1, z0, z1, D, yBack, kind, opt) {   // carcass + fronts; kind: door | drawers | mixed | upper | tall
    const { m, mV, hw } = opt, w = x1 - x0, cx = (x0 + x1) / 2, yF = yBack - D;
    box(w, D - 0.8, z1 - z0, cx, yBack - (D - 0.8) / 2, z0, mV);
    const two = w > 21, F = (a, b, c, d, hinge, drawer) => front(a, b, c, d, yF + 0.8, S.door, m, mV, hw, S.pull, hinge, drawer);
    const doors = (za, zb, up) => { if (two) { F(x0, cx, za, zb, up ? "up-l" : "l", false); F(cx, x1, za, zb, up ? "up-r" : "r", false); } else F(x0, x1, za, zb, up ? "up-l" : "l", false); };
    if (kind === "drawers") { const hs = [0.22, 0.39, 0.39]; let z = z1; for (const f of hs) { const dh = (z1 - z0) * f; F(x0, x1, z - dh, z, "", true); z -= dh; } }
    else if (kind === "mixed") { const dh = Math.min(6.5, (z1 - z0) * 0.22); F(x0, x1, z1 - dh, z1, "", true); doors(z0, z1 - dh, false); }
    else if (kind === "tall") { const mid = z0 + (z1 - z0) * 0.42; doors(z0, mid, false); doors(mid, z1, true); }
    else doors(z0, z1, kind === "upper");
  }
  function buildCabinet() {
    const C = CABS[S.piece], fin = FINISH[S.cabFinish], m = mat(fin), mV = mat(fin, true), hw = HARDWARE[S.hw], opt = { m, mV, hw };
    const D = C.D, H = C.H, kick = 4, yBack = D / 2, dark = mat({ color: "#17181a" });
    const kindAt = (i, n) => S.layout === "doors" ? "door" : S.layout === "drawers" ? (i % 3 === 1 && n > 2 ? "mixed" : "drawers") : i % 2 ? "drawers" : "mixed";
    const top = (x0, x1, z) => { if (S.counter === "none") return z; const ct = S.counter === "butcher" ? 1.5 : 1.25; box(x1 - x0 + 1, D + 1, ct, (x0 + x1) / 2, yBack - (D + 1) / 2, z, mat(COUNTERS[S.counter])); return z + ct; };
    if (C.count) {
      // base cabinets in a row, tall cabinets at the right end, uppers on the wall above starting from the left
      const bw = S.nBase * S.wBase, uw = S.nUpper * S.wUpper, tw = S.nTall * S.wTall, run = Math.max(bw, uw), total = run + tw, X = -total / 2;
      let topZ = H;
      if (S.nBase) {
        box(bw - 0.5, D - 3.5, kick, X + bw / 2, yBack - (D - 3.5) / 2, 0, dark);
        for (let i = 0; i < S.nBase; i++) module(X + S.wBase * i, X + S.wBase * (i + 1), kick, H, D, yBack, kindAt(i, S.nBase), opt);
        topZ = top(X, X + bw, H);
      } else topZ = 36;
      if (S.nUpper) { const z0 = topZ + 18; for (let i = 0; i < S.nUpper; i++) module(X + S.wUpper * i, X + S.wUpper * (i + 1), z0, z0 + S.upperH, 12, yBack, "upper", opt); }
      if (S.nTall) {
        const tx = X + run, th = Math.max(S.totalH, 60);
        box(tw - 0.5, D - 3.5, kick, tx + tw / 2, yBack - (D - 3.5) / 2, 0, dark);
        for (let i = 0; i < S.nTall; i++) module(tx + S.wTall * i, tx + S.wTall * (i + 1), kick, th, D, yBack, "tall", opt);
      }
      S._wall = { W: total, yBack, H: Math.max(S.nUpper ? topZ + 18 + S.upperH : topZ, S.nTall ? S.totalH : 0) };
      return;
    }
    const W = S.W, n = Math.max(1, Math.round(W / 27)), mw = W / n;
    box(W - 0.5, D - 3.5, kick, 0, yBack - (D - 3.5) / 2, 0, dark);
    const sinkAt = C.sinks ? (S.sinks === 2 && n >= 2 ? [0, n - 1] : [Math.floor((n - 1) / 2)]) : [];
    for (let i = 0; i < n; i++) module(-W / 2 + mw * i, -W / 2 + mw * (i + 1), kick, H, D, yBack, sinkAt.includes(i) ? "door" : kindAt(i, n), opt);
    const topZ = top(-W / 2, W / 2, H);
    if (C.sinks && S.counter !== "none") for (const i of sinkAt) { const cx = -W / 2 + mw * (i + 0.5), sw = Math.min(20, mw * 0.7); box(sw, D * 0.55, 0.12, cx, yBack - D / 2 - 0.5, topZ - 0.02, mat({ color: "#d9dbdd" })); box(sw - 2, D * 0.55 - 2, 0.14, cx, yBack - D / 2 - 0.5, topZ, mat({ color: "#8f9499" })); box(0.9, 0.9, 6, cx, yBack - 2.2, topZ, mat({ ...hw, metal: true })); box(0.7, 4.5, 0.7, cx, yBack - 4.2, topZ + 5.3, mat({ ...hw, metal: true })); }
    if (C.shelvesAbove) {
      const z1 = Math.max(topZ + 24, S.totalH), sd = 11, t = 1, bw = W / n;
      box(W, 0.4, z1 - topZ, 0, yBack - 0.2, topZ, mV);
      for (let i = 0; i <= n; i++) box(t, sd, z1 - topZ, Math.min(W / 2 - t / 2, Math.max(-W / 2 + t / 2, -W / 2 + bw * i)), yBack - sd / 2, topZ, mV);
      const rows = Math.max(2, Math.round((z1 - topZ) / 14));
      for (let r = 1; r <= rows; r++) box(W, sd, t, 0, yBack - sd / 2, topZ + (z1 - topZ) * r / rows - t, m);
    }
    S._wall = { W, yBack, H: C.shelvesAbove ? Math.max(topZ + 24, S.totalH) : topZ };
  }

  /* ---------- scene ---------- */
  function initGL() {
    if (R3.r) return;
    const r = Site.make3D(() => { R3 = {}; gl3 = null; });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.outputEncoding = THREE.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 3000); cam.up.set(0, 0, 1);
    sc.add(new THREE.HemisphereLight(0xfff3e4, 0x2a2622, 0.62));
    const sun = new THREE.DirectionalLight(0xffffff, 0.95); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0015; sc.add(sun); sc.add(sun.target);
    const fill = new THREE.DirectionalLight(0xffc9a0, 0.22); sc.add(fill);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: new THREE.Color("#26282c").convertSRGBToLinear(), roughness: 0.95 })); floor.receiveShadow = true; sc.add(floor);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color("#4a4c50").convertSRGBToLinear(), roughness: 1 })); wall.rotation.x = Math.PI / 2; wall.receiveShadow = true; sc.add(wall);
    Object.assign(R3, { r, sc, cam, sun, fill, floor, wall, th: -Math.PI / 2 - 0.6, ph: 1.18, dist: 200, tgt: new THREE.Vector3() });
  }
  function draw() {
    if (!R3.r) return;
    const { cam, tgt, th, ph, dist } = R3;
    cam.position.set(tgt.x + dist * Math.sin(ph) * Math.cos(th), tgt.y + dist * Math.sin(ph) * Math.sin(th), tgt.z + dist * Math.cos(ph));
    cam.lookAt(tgt); Site.shift(R3, cam, tgt, (R3.minD || 30)); R3.r.render(R3.sc, cam);
  }
  function rebuild(keepView) {
    if (!R3.r || !el) return;
    if (G) { R3.sc.remove(G); G.traverse((o) => o.geometry && o.geometry.dispose()); }
    G = new THREE.Group(); S._wall = null;
    try { isCab() ? buildCabinet() : buildFurniture(); } catch (err) { console.error(err); }
    R3.sc.add(G);
    const bb = new THREE.Box3().setFromObject(G), size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), R = Math.max(size.x, size.y, size.z);
    const darkUI = document.documentElement.dataset.theme === "dark";
    R3.floor.material.color.set(darkUI ? "#26282c" : "#d9d4cc").convertSRGBToLinear(); R3.wall.material.color.set(darkUI ? "#4a4c50" : "#ece8e1").convertSRGBToLinear();
    R3.floor.scale.setScalar(R * 1.6); R3.floor.position.set(c.x, c.y, -0.02);
    R3.wall.visible = !!S._wall;
    if (S._wall) { R3.wall.scale.set(S._wall.W + 400, Math.max(108, S._wall.H + 30), 1); R3.wall.position.set(0, S._wall.yBack + 0.05, Math.max(108, S._wall.H + 30) / 2); R3.wall.rotation.x = Math.PI / 2; R3.wall.material.side = THREE.DoubleSide; }
    R3.tgt.copy(c);
    R3.sun.position.set(c.x - R * 0.9, c.y - R * 1.3, c.z + R * 1.6); R3.sun.target.position.copy(c);
    const sh = R3.sun.shadow.camera; sh.left = sh.bottom = -R * 1.3; sh.right = sh.top = R * 1.3; sh.near = 1; sh.far = R * 6; sh.updateProjectionMatrix();
    R3.fill.position.set(c.x + R, c.y - R * 0.6, c.z + R * 0.4);
    if (!keepView && R3.pan) R3.pan.set(0, 0, 0);
    R3.minD = R * 0.6; R3.maxD = R * 6;
    if (!keepView || keepView === "fit") { const asp = R3.cam.aspect || 1.3; R3.dist = R * (asp < 1 ? 3.3 : 2.5); if (!keepView) R3.th = -Math.PI / 2 - (isCab() ? 0.45 : 0.62); if (!keepView) R3.ph = isCab() ? 1.3 : 1.15; }
    else R3.dist = Math.min(R3.maxD, Math.max(R3.minD, R3.dist));
    draw(); summary();
    const v = $("cz-vbar"); if (v) v.hidden = true;
  }
  const redraw = Site.live((keep) => rebuild(keep)), later = (keep = true) => redraw(keep);
  function attachViewer() {
    const view = $("cz-view"); if (!view || !R3.r) return;
    view.prepend(R3.r.domElement);
    ro && ro.disconnect();
    ro = new ResizeObserver(() => { const w = view.clientWidth, h = view.clientHeight; R3.r.setSize(w, h, false); R3.cam.aspect = w / Math.max(1, h); R3.cam.updateProjectionMatrix(); draw(); });
    ro.observe(view);
    const pts = new Map(), pan = Site.panner(view, () => R3, draw, $("cz-reset")); let pinch = 0;
    view.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    view.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && pan.one(e, e.clientX - px, e.clientY - py)) return;
      if (pts.size === 1) { R3.th -= (e.clientX - px) * 0.008; R3.ph = Math.min(1.52, Math.max(0.15, R3.ph - (e.clientY - py) * 0.008)); draw(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); pan.two(e.clientX - px, e.clientY - py); if (pinch) { R3.dist = Math.min(R3.maxD, Math.max(R3.minD, R3.dist * pinch / d)); draw(); } pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
    view.addEventListener("wheel", (e) => { e.preventDefault(); R3.dist = Math.min(R3.maxD || 2000, Math.max(R3.minD || 10, R3.dist * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
  }
  function snapshot() {
    return new Promise((res) => { R3.still = true; draw(); R3.r.flush(); R3.still = false; const cv = R3.r.domElement, out = document.createElement("canvas"); out.width = cv.width; out.height = cv.height; const x = out.getContext("2d"); x.fillStyle = Site.stageColor(); x.fillRect(0, 0, out.width, out.height); x.drawImage(cv, 0, 0); out.toBlob(res, "image/jpeg", 0.9); });
  }

  /* ---------- UI ---------- */
  const chip = (g, k, label, on, pre = "") => `<button type="button" class="chip${on ? " on" : ""}" data-g="${g}" data-k="${esc(k)}">${pre}${esc(label)}</button>`;
  const sw = (c) => c ? `<span class="swatch" style="background:${c}"></span>` : "";
  const chips = (g, obj, cur, keys) => `<div class="chips">${(keys || Object.keys(obj)).map((k) => chip(g, k, obj[k].label || obj[k], String(k) === String(cur), sw(obj[k].color))).join("")}</div>`;
  const sub = (t) => `<div class="adj-label" style="margin:14px 0 8px">${t}</div>`;
  const num = (id, label, v, lo, hi, step = 1) => `<label class="fld">${label}<input id="${id}" type="number" inputmode="decimal" min="${lo}" max="${hi}" step="${step}" value="${v}"></label>`;
  function rows() {
    if (!isCab()) {
      const P = PIECES[S.piece], r = [["Piece", P.label], ["Size", `${inch(S.W)} L × ${inch(S.D)} D × ${inch(S.H)} H`], ["Wood / finish", FINISH[S.finish].label]];
      if (S.piece === "bookcase") r.push(["Shelves", String(S.shelves)], ["Back panel", S.backPanel ? "Yes" : "Open"], ["Lower doors", S.doors ? "Yes" : "No"]);
      else { r.push(["Top", `${TOPS[S.top]}, ${inch(S.T)} thick`], ["Base", BASES[S.base] + (S.baseFinish !== "same" && S.base !== "steel" ? ` in ${FINISH[S.baseFinish].label.toLowerCase()}` : "")]); if (P.drawers) r.push(["Drawers", S.drawers ? String(S.drawers) : "None"]); if (P.back) r.push(["Back rest", S.back ? "Yes" : "No"]); }
      return r;
    }
    const C = CABS[S.piece], r = [["Piece", C.count ? "Cabinets" : C.label]];
    if (C.count) {
      for (const [label, nk, wk] of Object.values(GROUPS)) if (S[nk]) r.push([label, `${S[nk]} × ${inch(S[wk])} wide`]);
      r.push(["Total run", inch(Math.max(S.nBase * S.wBase, S.nUpper * S.wUpper) + S.nTall * S.wTall)]);
      if (S.nUpper) r.push(["Upper height", inch(S.upperH)]);
      if (S.nTall) r.push(["Tall cabinet height", inch(S.totalH)]);
    } else { r.push(["Run length", inch(S.W)]); if (C.shelvesAbove) r.push(["Overall height", inch(S.totalH)]); if (C.sinks) r.push(["Sinks", String(S.sinks)]); }
    r.push(["Door style", DOORS[S.door]], ["Color / wood", FINISH[S.cabFinish].label]);
    if (!C.count || S.nBase) r.push(["Base fronts", LAYOUTS[S.layout]], ["Top", COUNTERS[S.counter].label]);
    r.push(["Hardware", S.pull === "none" ? "None / push to open" : `${HARDWARE[S.hw].label} ${S.pull === "bar" ? "bar pulls" : "knobs"}`]);
    return r;
  }
  function summary() { const s = $("cz-summary"); if (s) s.innerHTML = rows().map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join(""); }
  const pieceChips = () => `<div class="adj-label" style="margin:0 0 8px">Furniture</div>${chips("piece", PIECES, S.piece)}<div class="adj-label" style="margin:14px 0 8px">Cabinetry &amp; built-ins</div>${chips("piece", CABS, S.piece)}`;
  const stepper = (g) => { const [label, nk, wk] = GROUPS[g]; return `<div class="cab-row">
      <b>${label}</b>
      <div class="stepper"><button type="button" data-step="${nk}" data-d="-1" aria-label="Remove one">−</button><input id="cz-${nk}" type="number" inputmode="numeric" min="0" max="20" step="1" value="${S[nk]}" aria-label="How many ${label.toLowerCase()}"><button type="button" data-step="${nk}" data-d="1" aria-label="Add one">+</button></div>
      <label class="fld cab-w">Width each<input id="cz-${wk}" type="number" inputmode="decimal" min="9" max="48" step="1" value="${S[wk]}"></label>
    </div>`; };
  function panel() {
    if (!isCab()) {
      const P = PIECES[S.piece], L = P.lim, shelf = S.piece === "bookcase";
      return `
      <div><h3><i>1</i>What are we building?</h3>${pieceChips()}</div>
      <div><h3><i>2</i>Size (inches)</h3>
        <div class="row3">${num("cz-W", shelf ? "Width" : "Length", S.W, ...L.W)}${num("cz-D", "Depth", S.D, ...L.D)}${num("cz-H", "Height", S.H, ...L.H)}</div></div>
      <div><h3><i>3</i>Wood &amp; finish</h3>${chips("finish", FINISH, S.finish)}</div>
      ${shelf ? `<div><h3><i>4</i>Shelves</h3>
        <label class="range"><span>Number of shelves</span><output id="cz-shelves-o">${S.shelves}</output><input type="range" id="cz-shelves" min="1" max="8" step="1" value="${S.shelves}"></label>
        ${sub("Back")}<div class="chips">${chip("backPanel", "1", "Closed back", S.backPanel)}${chip("backPanel", "0", "Open back", !S.backPanel)}</div>
        ${sub("Lower doors")}<div class="chips">${chip("doors", "0", "Open shelves", !S.doors)}${chip("doors", "1", "Doors at the bottom", S.doors)}</div></div>`
      : `<div><h3><i>4</i>Top</h3>${chips("top", TOPS, S.top, P.tops)}
        ${sub("Thickness")}<div class="chips">${[1, 1.25, 1.5, 1.75, 2, 2.5].map((t) => chip("T", String(t), inch(t), t === S.T)).join("")}</div></div>
      <div><h3><i>5</i>Base</h3>${chips("base", BASES, S.base, P.bases)}
        ${S.base !== "steel" ? `${sub("Base color")}<div class="chips">${chip("baseFinish", "same", "Same as top", S.baseFinish === "same")}${["ebony", "p-black", "p-white", "oak", "walnut"].filter((k) => k !== S.finish).map((k) => chip("baseFinish", k, FINISH[k].label, S.baseFinish === k, sw(FINISH[k].color))).join("")}</div>` : ""}
        ${P.drawers ? `${sub("Drawers")}<div class="chips">${[0, 1, 2, 3].map((n) => chip("drawers", String(n), n ? String(n) : "None", S.drawers === n)).join("")}</div>` : ""}
        ${P.back ? `${sub("Back rest")}<div class="chips">${chip("back", "0", "No back", !S.back)}${chip("back", "1", "With a back", S.back)}</div>` : ""}</div>`}`;
    }
    const C = CABS[S.piece], hasBase = !C.count || S.nBase > 0;
    return `
      <div><h3><i>1</i>What are we building?</h3>${pieceChips()}</div>
      ${C.count ? `<div><h3><i>2</i>How many cabinets?</h3>
        <p class="tool-note" style="margin:0 0 12px">Tap + or − to add or remove one at a time, or type a number to add many at once.</p>
        ${stepper("base")}${stepper("upper")}${stepper("tall")}
        <div class="row2" style="margin-top:12px">${S.nUpper ? num("cz-upperH", "Upper cabinet height", S.upperH, 12, 48) : ""}${S.nTall ? num("cz-totalH", "Tall cabinet height", S.totalH, 60, 120) : ""}</div></div>`
      : `<div><h3><i>2</i>Size (inches)</h3>
        <div class="row2">${num("cz-W", "Run length (wall to wall)", S.W, ...C.lim)}${C.shelvesAbove ? num("cz-totalH", "Overall height", S.totalH, 54, 120) : ""}</div>
        ${C.sinks ? `${sub("Sinks")}<div class="chips">${chip("sinks", "1", "One sink", S.sinks === 1)}${chip("sinks", "2", "Two sinks", S.sinks === 2)}</div>` : ""}</div>`}
      <div><h3><i>3</i>Door style</h3>${chips("door", DOORS, S.door)}
        ${hasBase ? `${sub("Base cabinets: doors or drawers")}${chips("layout", LAYOUTS, S.layout)}` : ""}</div>
      <div><h3><i>4</i>Color or wood</h3>${chips("cabFinish", FINISH, S.cabFinish, [...Object.keys(PAINTS).map((k) => "p-" + k), "oak", "walnut", "maple", "cherry"])}</div>
      ${hasBase ? `<div><h3><i>5</i>Top</h3>${chips("counter", COUNTERS, S.counter)}</div>` : ""}
      <div><h3><i>${hasBase ? 6 : 5}</i>Hardware</h3><div class="chips">${chip("pull", "bar", "Bar pulls", S.pull === "bar")}${chip("pull", "knob", "Knobs", S.pull === "knob")}${chip("pull", "none", "None / push to open", S.pull === "none")}</div>
        ${S.pull !== "none" ? `${sub("Finish")}${chips("hw", HARDWARE, S.hw)}` : ""}</div>`;
  }
  const picBlock = (g) => `<div>
      <div class="drop" id="cz-drop-${g}" role="button" tabindex="0"><b>${GROUPS_PIC[g].lead}</b>: tap to choose, or drag them here<small>${GROUPS_PIC[g].hint} Up to ${MAX_PICS}.</small></div>
      <input type="file" id="cz-file-${g}" accept="image/*" multiple hidden>
      <div class="pbar order-pbar" id="cz-pbar-${g}" hidden><i></i></div>
      <div class="thumbs" id="cz-thumbs-${g}"></div>
    </div>`;
  function render() {
    const f = S.form;
    el.innerHTML = `
    <ol class="req-steps">
      <li><i>1</i><b>You tell us</b><span>Describe it and add pictures.</span></li>
      <li><i>2</i><b>We draw it</b><span>We email you a drawing to look over.</span></li>
      <li><i>3</i><b>You review</b><span>Ask for changes until it's right.</span></li>
      <li><i>4</i><b>We build it</b><span>Nothing is built until you approve the drawing.</span></li>
    </ol>
    <div class="panel req-form">
      <div>
        <h3><i>1</i>What do you want made?</h3>
        <div style="display:grid;gap:12px">
          <div class="row2">
            <label class="fld">What is it?<select id="cz-what"><option value="">Choose one…</option>${WHATS.map((w) => `<option${w === S.what ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>
            <label class="fld">Rough size, if you know it<input id="cz-size" value="${esc(S.size)}" placeholder="e.g. 84″ long, or a 10 ft wall with 8 ft ceiling"></label>
          </div>
          <label class="fld">Describe it in your own words *<textarea id="cz-desc" rows="5" placeholder="What it's for, the look you like, wood or color, how many drawers or doors, anything it has to fit around…">${esc(S.desc)}</textarea></label>
        </div>
      </div>
      <div><h3><i>2</i>${GROUPS_PIC.ref.title}</h3>${picBlock("ref")}</div>
      <div><h3><i>3</i>${GROUPS_PIC.space.title}</h3>${picBlock("space")}
        <p class="tool-note" style="margin-top:10px">Tip: a tape measure held against the wall in one photo helps us size the drawing.</p></div>
      <details class="req-3d" id="cz-3d">
        <summary><span><b>Optional: build a rough 3D concept</b><small>Pick a piece or add cabinets, and set size, wood and style. It's only a starting point for our drawing.</small></span></summary>
        <div class="carve" style="margin-top:18px">
          <div class="carve-stage">
            <div class="viewer" id="cz-view">
              <div class="vbar" id="cz-vbar" hidden></div>
              <div class="view-tabs"><span class="concept-tag">Concept sketch</span></div>
              <div class="viewer-tools"><span class="pill">Drag to turn · scroll to zoom · right-drag to move</span><span class="pill"><button type="button" id="cz-reset">Reset view</button></span></div>
            </div>
          </div>
          <div style="display:grid;gap:22px;align-content:start;min-width:0">
            <div id="cz-controls" style="display:grid;gap:22px">${panel()}</div>
            <div class="summary" id="cz-summary"></div>
          </div>
        </div>
      </details>
      <div>
        <h3><i>4</i>Where should we send the drawing?</h3>
        <div style="display:grid;gap:12px">
          <div class="row2"><label class="fld">Name *<input id="cz-name" autocomplete="name" value="${esc(f.name)}"></label><label class="fld">Phone<input id="cz-phone" type="tel" autocomplete="tel" value="${esc(f.phone)}"></label></div>
          <label class="fld">Email *<input id="cz-email" type="email" autocomplete="email" value="${esc(f.email)}"></label>
          <label class="fld">Anything else? (optional)<textarea id="cz-notes" placeholder="Budget range, deadline, delivery or install…">${esc(f.notes)}</textarea></label>
          <button class="btn" type="button" id="cz-send">Request my drawing <span class="arr">→</span></button>
          <p class="form-note muted" id="cz-note" style="font-size:13px">We'll email you a drawing to review. Nothing is built until you approve it.</p>
        </div>
      </div>
    </div>`;
    wireControls();
    for (const k of ["name", "phone", "email", "notes"]) $("cz-" + k).addEventListener("input", (e) => (S.form[k] = e.target.value));
    for (const k of ["desc", "size", "what"]) $("cz-" + k).addEventListener("input", (e) => (S[k] = e.target.value));
    wirePics("ref"); wirePics("space");
    $("cz-send").addEventListener("click", send);
    $("cz-reset").addEventListener("click", () => rebuild(false));
    $("cz-3d").addEventListener("toggle", (e) => { S.open3d = e.target.open; if (S.open3d) open3d(); });
  }
  let gl3 = null;
  function open3d() {   // the 3D part only loads if someone opens it
    gl3 ||= (async () => {
      const v = $("cz-vbar"); if (v) v.hidden = false;
      await Site.loadThree();
      initGL();
    })();
    const here = el;
    gl3.then(async () => { if (el !== here || !$("cz-view")) return; if (!$("cz-view").contains(R3.r.domElement)) attachViewer(); await frame(); rebuild(false); })
      .catch((err) => { gl3 = null; const v = $("cz-view"); if (v) v.innerHTML = `<div class="empty-state">The 3D preview couldn't load (${esc(err.message)}). Your request will still send without it.</div>`; });
  }
  function drawThumbs(g) {
    const t = $("cz-thumbs-" + g); if (!t) return;
    t.innerHTML = S.pics[g].map((p, i) => `<div class="thumb"><img src="${p.url}" alt=""><button type="button" data-rm="${i}" aria-label="Remove">×</button></div>`).join("");
    t.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => { const [p] = S.pics[g].splice(+b.dataset.rm, 1); URL.revokeObjectURL(p.url); drawThumbs(g); }));
  }
  function wirePics(g) {
    const drop = $("cz-drop-" + g), file = $("cz-file-" + g), bar = $("cz-pbar-" + g), label = drop.innerHTML, note = (m) => { const n = $("cz-note"); n.textContent = m; n.classList.add("err"); n.scrollIntoView({ block: "center", behavior: "smooth" }); };
    const bytes = () => [...S.pics.ref, ...S.pics.space].reduce((a, p) => a + p.blob.size, 0);
    const add = async (list) => {
      const files = [...list].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name));
      if (files.length) bar.hidden = false;
      for (const [i, f] of files.entries()) {
        if (S.pics[g].length >= MAX_PICS) { note(`Up to ${MAX_PICS} ${GROUPS_PIC[g].title.toLowerCase()}. Remove one to add another.`); break; }
        drop.innerHTML = `<b>Adding picture ${i + 1} of ${files.length}…</b>`; bar.firstElementChild.style.width = Math.round(i / files.length * 100 + 8) + "%";
        try {
          const { blob } = await Site.shrinkImage(f, 1500, 0.78);
          if (bytes() + blob.size > 8.4e6) { note("That's as many pictures as one message can carry. You can send more by email after."); break; }
          S.pics[g].push({ blob, url: URL.createObjectURL(blob) });
        } catch (err) { note(err.message || `Couldn't read ${f.name}`); }
        bar.firstElementChild.style.width = Math.round((i + 1) / files.length * 100) + "%"; drawThumbs(g);
      }
      drop.innerHTML = label; setTimeout(() => { bar.hidden = true; bar.firstElementChild.style.width = "0"; }, 400);
    };
    drop.addEventListener("click", () => file.click());
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
    file.addEventListener("change", () => { add(file.files); file.value = ""; });
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); add(e.dataTransfer.files); });
    drawThumbs(g);
  }
  function rerender() { const c = $("cz-controls"); if (c) { c.innerHTML = panel(); wireControls(); } }
  function wireControls() {
    const c = $("cz-controls"); Site.numberBoxes(c); Site.addSliders(c, ["cz-W", "cz-D", "cz-H", "cz-upperH", "cz-totalH", "cz-wBase", "cz-wUpper", "cz-wTall"]);
    c.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
      const g = b.dataset.g, k = b.dataset.k; let refit = false;
      if (g === "piece") {
        S.piece = k; refit = true;
        if (PIECES[k]) { const P = PIECES[k]; Object.assign(S, { W: P.W, D: P.D, H: P.H, T: P.T || S.T }); if (P.bases && !P.bases.includes(S.base)) S.base = P.bases[0]; if (P.tops && !P.tops.includes(S.top)) S.top = P.tops[0]; }
        else if (CABS[k].W) S.W = CABS[k].W;
      }
      else if (["T", "drawers", "sinks"].includes(g)) S[g] = parseFloat(k);
      else if (["back", "backPanel", "doors"].includes(g)) S[g] = k === "1";
      else S[g] = k;
      rerender(); later(!refit, 10);
    }));
    const bind = (id, key, lim) => { const i = $(id); if (i) for (const ev of ["live", "change"]) i.addEventListener(ev, () => { let v = parseFloat(i.value); if (!(v >= lim[0])) v = lim[0]; v = Math.min(lim[1], v); i.value = v; S[key] = v; later("fit"); }); };
    if (!isCab()) { const L = PIECES[S.piece].lim; bind("cz-W", "W", L.W); bind("cz-D", "D", L.D); bind("cz-H", "H", L.H); }
    else if (CABS[S.piece].count) {
      const total = () => S.nBase + S.nUpper + S.nTall;
      const setN = (nk, v) => { const before = S[nk]; S[nk] = Math.min(20, Math.max(0, Math.round(v) || 0)); if (!total()) S[nk] = Math.max(1, before); rerender(); later(false, 10); };
      c.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => setN(b.dataset.step, S[b.dataset.step] + +b.dataset.d)));
      for (const [, nk, wk] of Object.values(GROUPS)) { const i = $("cz-" + nk); i.addEventListener("change", () => setN(nk, parseFloat(i.value))); bind("cz-" + wk, wk, [9, 48]); }
      bind("cz-upperH", "upperH", [12, 48]); bind("cz-totalH", "totalH", [60, 120]);
    }
    else { bind("cz-W", "W", CABS[S.piece].lim); bind("cz-totalH", "totalH", [54, 120]); }
    const sh = $("cz-shelves"); if (sh) sh.addEventListener("input", () => { S.shelves = +sh.value; $("cz-shelves-o").textContent = sh.value; later(true); });
  }
  async function send() {
    const f = S.form, note = $("cz-note"), say = (m, err) => { note.textContent = m; note.classList.toggle("err", !!err); };
    const nPics = S.pics.ref.length + S.pics.space.length;
    if (!S.desc.trim() && !nPics) { $("cz-desc").focus(); say("Please describe what you want, or add at least one picture.", true); return; }
    if (!f.name.trim()) { $("cz-name").focus(); say("Please add your name.", true); return; }
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) { $("cz-email").focus(); say("Please add an email address so we can send your drawing.", true); return; }
    const btn = $("cz-send"); btn.disabled = true; btn.textContent = "Preparing…"; Site.loading(true); await frame();
    try {
      const with3d = S.open3d && R3.r && G, r = with3d ? rows() : [];
      const files = [...Object.keys(GROUPS_PIC).flatMap((g) => S.pics[g].map((p, i) => ({ blob: p.blob, name: `${GROUPS_PIC[g].file}-${i + 1}.jpg` }))), ...(with3d ? [{ blob: await snapshot(), name: "3d-concept.jpg" }] : [])];
      const what = S.what || (with3d ? r[0][1] : "Furniture / cabinetry");
      const fields = { "Project type": "Drawing request: furniture, cabinetry & built-ins", "What": what, Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), "In their words": S.desc.trim(), "Rough size": S.size.trim(),
        "Reference pictures": S.pics.ref.length ? `${S.pics.ref.length} attached` : "None", "Pictures of the space": S.pics.space.length ? `${S.pics.space.length} attached` : "None",
        ...Object.fromEntries(r.map(([a, b]) => ["3D concept: " + a, b])), Notes: f.notes.trim(), "Files attached": files.map((x) => x.name).join(", ") || "None", "Next step": "Reply to the customer with a drawing to approve" };
      btn.textContent = "Sending…";
      Site.sendOrder({ subject: `Drawing request: ${what} from ${f.name.trim()}`, fields, files, thanks: "drawing" });
    } catch (err) { btn.disabled = false; btn.innerHTML = 'Request my drawing <span class="arr">→</span>'; say(err.message, true); }
    Site.loading(false);
  }

  window.addEventListener("themechange", () => window.Concept && window.Concept.retheme());
  window.Concept = {
    mount(target, kind) { el = target; S = fresh(kind); render(); },
    unmount() { el = null; redraw.stop(); ro && ro.disconnect(); },
    retheme() { if (el && S && S.open3d && R3.r && G) rebuild(true); },
    get _state() { return S; },
  };
})();
