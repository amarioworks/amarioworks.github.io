/* AMARIOWORKS sign & cutting-board designers: design it, see it in 3D, send it by email. */
(function () {
  const Site = window.Site, esc = Site.esc;
  const FONT_CSS = "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Great+Vibes&family=Oswald:wght@600&family=Playfair+Display:wght@700&family=Roboto+Slab:wght@700&family=Cinzel:wght@700&display=swap";
  const FONTS = {
    classic: { label: "Classic", css: '"Playfair Display", Georgia, serif', w: 700 },
    roman:   { label: "Roman", css: '"Cinzel", Georgia, serif', w: 700 },
    modern:  { label: "Modern", css: '"Oswald", Arial, sans-serif', w: 600 },
    bold:    { label: "Bold block", css: '"Bebas Neue", Impact, sans-serif', w: 400 },
    slab:    { label: "Slab", css: '"Roboto Slab", Georgia, serif', w: 700 },
    script:  { label: "Script", css: '"Great Vibes", cursive', w: 400 },
  };
  const WOODS = {
    walnut:   { label: "Walnut", color: "#6b4630" },
    cherry:   { label: "Cherry", color: "#a1603b" },
    oak:      { label: "White oak", color: "#c6a275" },
    maple:    { label: "Maple", color: "#e2c9a2" },
    mahogany: { label: "Mahogany", color: "#8a4a30" },
    cedar:    { label: "Cedar", color: "#b7704a" },
    padauk:   { label: "Padauk", color: "#b3452c" },
    purpleheart: { label: "Purpleheart", color: "#6e3a56" },
  };
  const SIGN_WOODS = ["walnut", "cherry", "oak", "maple", "mahogany", "cedar"];
  const BOARD_WOODS = ["walnut", "maple", "cherry", "oak", "padauk", "purpleheart"];
  const PAINTS = { none: { label: "No paint", color: null }, black: { label: "Black", color: "#161616" }, white: { label: "White", color: "#f1ede6" }, gold: { label: "Gold", color: "#c8a14a" }, navy: { label: "Navy", color: "#1f2f4a" } };
  const LINE_SIZES = { L: { label: "Large", k: 1 }, M: { label: "Medium", k: 0.62 }, S: { label: "Small", k: 0.42 } };

  /* ---------- state per designer (kept while you browse) ---------- */
  const STATES = {
    sign: {
      kind: "sign", W: 24, H: 8, T: 0.75, shape: "rounded", style: "engrave", paint: "black", border: true, depth: 0.15,
      wood: "walnut", mount: "Indoors",
      items: [{ type: "text", text: "THE AMARIO FAMILY", font: "classic", size: 2, x: 12, y: 4, auto: true }], sel: 0,     // auto: fills the sign until someone moves or resizes it
      cut: false, spacing: 0, thick: 0, join: false, stand: "none", barH: 0.75, footD: 2.5,             // cut: only the letters, no board behind them
      form: { name: "", email: "", phone: "", qty: "1", notes: "" },
    },
    board: {
      kind: "board", W: 18, H: 12, T: 1.25, shape: "rounded", pattern: "stripes", wood: "walnut", wood2: "maple", wood3: "cherry",
      groove: true, items: [],                      // engraved text and traced pictures the customer adds
      form: { name: "", email: "", phone: "", qty: "1", notes: "" },
    },
  };
  let S = STATES.sign, el = null, R3 = {}, ro = null, timer = 0;
  const $ = (id) => el && el.querySelector("#" + id);
  const inch = (v) => (Math.round(v * 100) / 100) + "″";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });
  // big overlay with a progress bar (loading, adding pictures) and a thin running line while the 3D updates
  function busy(msg, pct) {
    const b = $("dz-busy"); if (!b) return;
    b.hidden = !msg; if (!msg) return;
    $("dz-busy-t").textContent = msg;
    const bar = $("dz-pbar"); bar.classList.toggle("indet", pct == null);
    if (pct != null) { bar.firstElementChild.style.width = pct + "%"; $("dz-ppct").textContent = Math.round(pct) + "%"; } else $("dz-ppct").textContent = "";
  }
  function working(on) { const v = $("dz-vbar"); if (v) v.hidden = !on; }

  let fontsReady = null;
  function loadFonts() {
    if (!fontsReady) {
      if (![...document.querySelectorAll("link")].some((l) => l.href === FONT_CSS)) {
        const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l);
      }
      fontsReady = Promise.race([
        Promise.all(Object.values(FONTS).filter((f) => !f.more).map((f) => document.fonts.load(`${f.w} 60px ${f.css}`).catch(() => null))),
        sleep(4000),
      ]);
    }
    return fontsReady;
  }

  /* ---------- outlines: the same path drawn on canvas and extruded in 3D (inches, y up) ---------- */
  function outline(shape, W, H, inset = 0) {
    const x0 = inset, y0 = inset, w = W - 2 * inset, h = H - 2 * inset;
    if (shape === "oval" || shape === "round") return { ellipse: [W / 2, H / 2, w / 2, h / 2] };
    if (shape === "arch") {
      const sh = h * 0.72;
      return { ops: [["M", x0, y0], ["L", x0 + w, y0], ["L", x0 + w, y0 + sh], ["Q", x0 + w / 2, y0 + sh + (h - sh) * 2, x0, y0 + sh], ["Z"]] };
    }
    const r = shape === "rounded" ? Math.min(w, h) * 0.14 : Math.min(0.08, Math.min(w, h) * 0.05);
    return { ops: [["M", x0 + r, y0], ["L", x0 + w - r, y0], ["Q", x0 + w, y0, x0 + w, y0 + r], ["L", x0 + w, y0 + h - r], ["Q", x0 + w, y0 + h, x0 + w - r, y0 + h],
      ["L", x0 + r, y0 + h], ["Q", x0, y0 + h, x0, y0 + h - r], ["L", x0, y0 + r], ["Q", x0, y0, x0 + r, y0], ["Z"]] };
  }
  function tracePath(target, o, isThree) {
    if (o.ellipse) {
      const [cx, cy, rx, ry] = o.ellipse;
      if (isThree) target.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, 0);
      else { target.moveTo(cx + rx, cy); target.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); }
      return target;
    }
    for (const op of o.ops) {
      if (op[0] === "M") target.moveTo(op[1], op[2]);
      else if (op[0] === "L") target.lineTo(op[1], op[2]);
      else if (op[0] === "Q") target.quadraticCurveTo(op[1], op[2], op[3], op[4]);
      else if (op[0] === "Z" && !isThree) target.closePath();
    }
    return target;
  }
  const canvasPath = (o) => tracePath(new Path2D(), o, false);
  // canvas whose drawing units are inches with y up (so 3D and 2D line up)
  function inchCanvas(W, H, k) {
    const cv = document.createElement("canvas"); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.setTransform(k, 0, 0, -k, 0, cv.height);
    return { cv, x, k };
  }

  /* ---------- wood textures ---------- */
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
  function shade(hex, f) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, m = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); return `rgb(${m(r)},${m(g)},${m(b)})`; }
  // long-grain wood in a rectangle (pixel units, grain runs along x)
  function grainRect(x, px, py, pw, ph, hex, seed, scale = 1) {
    const r = rng(seed);
    x.save(); x.beginPath(); x.rect(px, py, pw, ph); x.clip();
    x.fillStyle = hex; x.fillRect(px, py, pw, ph);
    const n = Math.max(12, Math.round(ph / (6 * scale)));
    for (let k = 0; k < n; k++) {
      const y0 = py + r() * ph, amp = (2 + r() * 8) * scale, f = (0.002 + r() * 0.006) / scale, ph0 = r() * 6.28;
      x.strokeStyle = r() < 0.55 ? `rgba(0,0,0,${0.04 + r() * 0.09})` : `rgba(255,236,210,${0.03 + r() * 0.06})`;
      x.lineWidth = (0.6 + r() * 2.4) * scale;
      x.beginPath();
      for (let i = 0; i <= pw; i += 6) { const yy = y0 + Math.sin(i * f + ph0) * amp + Math.sin(i * f * 3.3 + ph0 * 2) * amp * 0.25; i ? x.lineTo(px + i, yy) : x.moveTo(px, yy); }
      x.stroke();
    }
    x.restore();
  }
  // end-grain block (rings)
  function endGrain(x, px, py, s, hex, seed) {
    const r = rng(seed);
    x.save(); x.beginPath(); x.rect(px, py, s, s); x.clip();
    x.fillStyle = hex; x.fillRect(px, py, s, s);
    const cx = px + (r() < 0.5 ? -0.6 : 1.6) * s * r(), cy = py + (r() < 0.5 ? -0.6 : 1.6) * s * r();
    for (let rad = s * 0.2; rad < s * 2.6; rad += s * (0.05 + r() * 0.06)) {
      x.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; x.lineWidth = 0.8 + r() * 1.8;
      x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.stroke();
    }
    x.restore();
  }

  /* ---------- text fitting ---------- */
  function fitLines(x, lines, font, boxW, boxH) {
    const f = FONTS[font], gap = 1.18;
    const live = lines.filter((l) => l.text.trim());
    if (!live.length) return { live, size: 0, gap };
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
    let wMax = 0, hSum = 0;
    for (const l of live) {
      const k = LINE_SIZES[l.size].k;
      x.font = `${f.w} ${100 * k}px ${f.css}`;
      wMax = Math.max(wMax, x.measureText(l.text).width);   // width at a 100 px "large" size
      hSum += 100 * k * gap;
    }
    x.restore();
    // size (inches) of a "Large" line so every line fits the box
    return { live, size: Math.min(boxW * 100 / Math.max(1, wMax), boxH * 100 / hSum), gap };
  }
  // draws text lines centered in a box (inch units, y up), with color
  function drawLines(x, lines, font, bx, by, bw, bh, color) {
    const f = FONTS[font], fit = fitLines(x, lines, font, bw, bh);
    if (!fit.live.length) return null;
    const base = fit.size;                               // inches for a "Large" line
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
    const wIn = Math.max(...fit.live.map((l) => { x.font = `${f.w} ${100 * LINE_SIZES[l.size].k}px ${f.css}`; return x.measureText(l.text).width; })) * base / 100;
    x.restore();
    const heights = fit.live.map((l) => base * LINE_SIZES[l.size].k * fit.gap);
    const total = heights.reduce((a, b) => a + b, 0);
    let y = by + bh / 2 + total / 2;
    x.fillStyle = color;
    fit.live.forEach((l, n) => {
      const sz = base * LINE_SIZES[l.size].k;
      y -= heights[n];
      x.save(); x.translate(bx + bw / 2, y + heights[n] / 2); x.scale(1, -1);
      x.font = `${f.w} ${sz * 100}px ${f.css}`; x.textAlign = "center"; x.textBaseline = "middle";
      x.scale(0.01, 0.01); x.fillText(l.text, 0, sz * 4);
      x.restore();
    });
    const cx = bx + bw / 2, cy = by + bh / 2;
    return [cx - wIn / 2, cy - total / 2, cx + wIn / 2, cy + total / 2];
  }
  /* ---------- the sign as seen from above, plus one clean mask of everything that is cut ---------- */
  function tinted(src, color) { const t = document.createElement("canvas"); t.width = src.width; t.height = src.height; const x = t.getContext("2d"); x.drawImage(src, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, t.width, t.height); return t; }
  const flat = (x, src) => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(src, 0, 0); x.restore(); };
  function signMaps(omit) {
    if (S.cut) return cutMaps(omit);
    const { W, H } = S, k = Math.min(80, 2400 / Math.max(W, H)), hm = inchCanvas(W, H, k), cm = inchCanvas(W, H, k), ink = inchCanvas(W, H, k), pk = inchCanvas(W, H, k);
    const out = outline(S.shape, W, H), shp = canvasPath(out), paint = PAINTS[S.paint].color, lay = cutLayout(ink.x), hit = {}, wood = (x) => { x.save(); x.setTransform(1, 0, 0, 1, 0, 0); grainRect(x, 0, 0, cm.cv.width, cm.cv.height, WOODS[S.wood].color, 11, k / 40); x.restore(); };
    for (const key of Object.keys(lay)) { hit[key] = lay[key].rect; if (key !== omit) drawCut(ink.x, lay, key); }
    if (!omit) S._hit = hit;
    wood(cm.x); hm.x.fillStyle = "#fff"; hm.x.fillRect(0, 0, W, H);
    const inset = Math.min(W, H) * 0.07 + 0.15, inner = canvasPath(outline(S.shape, W, H, 0.04)), engrave = S.style === "engrave", low = !engrave && !S.border;     // low: the background is lowered right out to the edge
    pk.x.save(); pk.x.clip(inner);
    if (engrave) {      // letters cut in; optional border groove
      flat(pk.x, ink.cv); if (S.border) { pk.x.lineWidth = Math.max(0.12, Math.min(W, H) * 0.018); pk.x.strokeStyle = "#000"; pk.x.stroke(canvasPath(outline(S.shape, W, H, inset))); }
      flat(cm.x, tinted(pk.cv, paint || "rgba(40,22,12,.6)")); flat(hm.x, pk.cv);
    } else {            // the background is lowered; letters and frame stay at the top with bare wood on them
      const field = canvasPath(outline(S.shape, W, H, S.border ? inset : 0.0001)), face = inchCanvas(W, H, k);
      if (low) flat(pk.x, ink.cv); else { pk.x.fillStyle = "#000"; pk.x.fill(field); pk.x.globalCompositeOperation = "destination-out"; flat(pk.x, ink.cv); }
      cm.x.fillStyle = paint || "rgba(0,0,0,.18)"; cm.x.globalAlpha = paint ? 0.92 : 1; cm.x.fill(field); cm.x.globalAlpha = 1; wood(face.x); const t = document.createElement("canvas"); t.width = cm.cv.width; t.height = cm.cv.height; const tx = t.getContext("2d"); tx.drawImage(ink.cv, 0, 0); tx.globalCompositeOperation = "source-in"; tx.drawImage(face.cv, 0, 0); flat(cm.x, t);
      if (low) { hm.x.fillStyle = "#000"; hm.x.fill(shp); flat(hm.x, tinted(ink.cv, "#fff")); } else flat(hm.x, pk.cv);
    }
    pk.x.restore();
    return { hm, cm, out, shp, base: low ? -S.depth : 0, levels: [{ mask: pk, z: low ? 0 : -S.depth }] };
  }

  /* ---------- letters only: no board, everything that overlaps becomes one solid piece ---------- */
  // the left and right silhouette of a letter, row by row at 100 px, so neighbours can be slid together until they touch
  const glyphs = new Map();
  function profile(font, c) {
    const key = font + c; if (glyphs.has(key)) return glyphs.get(key);
    const f = FONTS[font], w = 520, h = 320, ox = 180, cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const x = cv.getContext("2d", { willReadFrequently: true }); x.font = `${f.w} 100px ${f.css}`; x.fillText(c, ox, 210);
    const d = x.getImageData(0, 0, w, h).data, L = new Float32Array(h).fill(Infinity), R = new Float32Array(h).fill(-Infinity);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 127) { if (L[j] === Infinity) L[j] = i - ox; R[j] = i + 1 - ox; }
    const p = { L, R }; glyphs.set(key, p); return p;
  }
  function glyphGap(font, a, b) { const A = profile(font, a).R, B = profile(font, b).L; let g = Infinity; for (let j = 0; j < A.length; j++) g = Math.min(g, B[j] - A[j]); return g; }
  // Measures a line by its ink (what is really cut), at 100 px, letter by letter so the spacing can be tightened until letters join.
  function inkLine(x, text, font, grow = 0) {
    const f = FONTS[font], chars = [...text], sp = S.cut ? S.spacing || 0 : 0, join = S.cut && S.join, thick = S.cut ? S.thick || 0 : 0;
    x.font = `${f.w} 100px ${f.css}`; x.textAlign = "left"; x.textBaseline = "alphabetic";
    const runs = !sp && !join ? [[text, 0]] : chars.map((c, i) => [c, x.measureText(chars.slice(0, i + 1).join("")).width - x.measureText(c).width + i * sp * 100]);
    if (join) {   // slide each letter left until it just touches the one before it (never further apart, so script stays as drawn)
      const need = 3 - thick * 12 - grow * 2; let shift = 0;
      for (let i = 1; i < runs.length; i++) {
        runs[i][1] -= shift;
        if (!runs[i][0].trim() || !runs[i - 1][0].trim()) continue;
        const gap = runs[i][1] - runs[i - 1][1] + glyphGap(font, runs[i - 1][0], runs[i][0]);
        if (isFinite(gap)) { const pull = Math.max(0, Math.min(60, gap + need)); shift += pull; runs[i][1] -= pull; }
      }
    }
    let l = 1e9, r = -1e9, t = -1e9, b = 1e9;
    for (const [s, dx] of runs) { if (!s.trim()) continue; const m = x.measureText(s); l = Math.min(l, dx - m.actualBoundingBoxLeft); r = Math.max(r, dx + m.actualBoundingBoxRight); t = Math.max(t, m.actualBoundingBoxAscent); b = Math.min(b, -m.actualBoundingBoxDescent); }
    const g = thick * 6 + grow;                             // "thicken" grows every stroke outward
    return { runs, l: l - g, r: r + g, t: t + g, b: b - g, g, w: r - l + 2 * g, h: t - b + 2 * g };
  }
  // where every item sits: { item0: { ink, u, rect } }, in inches
  function cutLayout(x) {
    const { W, H } = S, out = {}, bar = S.cut && S.stand !== "none" ? Math.min(S.barH, H * 0.4) : 0;
    const inside = (cx, cy, w, h) => { cx = Math.min(W, Math.max(0, cx)); cy = Math.min(H, Math.max(0, cy)); if (S.cut) { if (w <= W) cx = Math.min(W - w / 2, Math.max(w / 2, cx)); if (h <= H) cy = Math.min(H - h / 2, Math.max(h / 2, cy)); } return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; };
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
    S.items.forEach((it, n) => {
      if (it.type === "text") {
        if (!it.text.trim()) return; const ink = inkLine(x, it.text, it.font, it.grow);
        if (it.auto) {      // fill the space there is
          let m = S.cut ? Math.min(W, H) * 0.08 : S.border ? Math.min(W, H) * 0.12 + 0.35 : Math.min(W, H) * 0.08 + 0.2, bx = m, by = m + bar, bw = W - 2 * m, bh = (S.shape === "arch" && !S.cut ? H * 0.78 : H) - 2 * m - bar; if (S.shape === "oval" && !S.cut) { bx = W * 0.17; bw = W * 0.66; by = H * 0.22; bh = H * 0.56; }
          it.size = Math.min(bw / ink.w, bh / ink.h) * 100; it.x = bx + bw / 2; it.y = by + bh / 2;
        }
        const u = it.size / 100; out["item" + n] = { ink, u, rect: inside(it.x, it.y, ink.w * u, ink.h * u) };
      } else if (it.art) out["item" + n] = { rect: inside(it.x, it.y, it.size * (it.sx || 1), it.size * it.art.height / it.art.width * (it.sy || 1)) };
    });
    x.restore(); if (!Object.keys(out).length) return out;
    if (bar) {   // a straight line under the lowest row of letters: flat on the bottom, so the sign stands on a table
      const words = Object.keys(out).filter(isLine), ls = (words.length ? words : Object.keys(out)).map((q) => out[q]), base = (e) => e.ink ? e.rect[1] - e.ink.b * e.u : e.rect[1], low = ls.reduce((a, e) => base(e) < base(a) ? e : a);
      const up = Math.max(0, bar - base(low)); if (up) for (const q of Object.keys(out)) { out[q].rect[1] += up; out[q].rect[3] += up; }
      const top = base(low) + (low.u ? 4 * low.u : 0.08);
      for (const q of Object.keys(out)) if (!out[q].ink && out[q].rect[1] < top - 0.05) { const v = top - 0.05 - out[q].rect[1]; out[q].rect[1] += v; out[q].rect[3] += v; }
      const all = Object.keys(out).map((q) => out[q].rect);
      Object.defineProperty(out, "bar", { value: [Math.min(...all.map((r) => r[0])), base(low) - bar, Math.max(...all.map((r) => r[2])), top], enumerable: false });
    }
    return out;
  }
  function drawCut(x, lay, key) {   // solid black shape of one element
    const e = lay[key], [x0, y0, x1, y1] = e.rect, it = S.items[+key.slice(4)];
    x.save(); x.fillStyle = x.strokeStyle = "#000";
    if (!e.ink) { x.translate(x0, y1); x.scale(1, -1); x.imageSmoothingQuality = "high"; x.drawImage(it.art, 0, 0, x1 - x0, y1 - y0); }
    else {
      const f = FONTS[it.font], i = e.ink;
      x.translate(x0 - i.l * e.u, y0 - i.b * e.u); x.scale(e.u, -e.u);
      x.font = `${f.w} 100px ${f.css}`; x.textAlign = "left"; x.textBaseline = "alphabetic"; x.lineJoin = "round"; x.lineWidth = i.g * 2;
      for (const [s, dx] of i.runs) { x.fillText(s, dx, 0); if (i.g > 0) x.strokeText(s, dx, 0); }
    }
    x.restore();
  }
  // omit: everything but this element; only: just this element (used while dragging)
  function cutMaps(omit, only) {
    const { W, H } = S, k = Math.min(80, 2000 / Math.max(W, H)), ink = inchCanvas(W, H, k), cm = inchCanvas(W, H, k), lay = cutLayout(ink.x);
    const hit = {}; for (const key of Object.keys(lay)) hit[key] = lay[key].rect;
    if (!omit && !only) S._hit = hit;
    for (const key of Object.keys(lay)) if (key !== omit && (!only || key === only)) drawCut(ink.x, lay, key);
    if (lay.bar && !only) { const [a, b, c, e] = lay.bar; ink.x.fillStyle = "#000"; ink.x.fillRect(a, b, c - a, e - b); ink.x.clearRect(0, -1, W, b + 1); }   // tails that hang below are trimmed level
    let parts = null;
    if (!omit && !only) { parts = traceParts(ink); if (S.join) parts = bridge(ink, parts, lay); }
    // one sheet of wood (or paint) shows through the letters, so joined letters look like the single piece they are
    const face = document.createElement("canvas"); face.width = cm.cv.width; face.height = cm.cv.height;
    const fx = face.getContext("2d"), paint = PAINTS[S.paint].color;
    if (paint) { fx.fillStyle = paint; fx.fillRect(0, 0, face.width, face.height); } else grainRect(fx, 0, 0, face.width, face.height, WOODS[S.wood].color, 11, k / 40);
    cm.x.save(); cm.x.setTransform(1, 0, 0, 1, 0, 0); cm.x.drawImage(ink.cv, 0, 0); cm.x.globalCompositeOperation = "source-in"; cm.x.drawImage(face, 0, 0); cm.x.restore();
    const out = outline("rect", W, H), shp = new Path2D(); shp.rect(0, 0, W, H);
    const m = { cut: true, cm, face, ink, out, shp };
    if (parts) { m.parts = parts; m.whole = ink; S._parts = parts.length; S._bar = lay.bar || null; }
    return m;
  }
  // ties loose bits (the dot on an i, the gap between two words) to their nearest neighbour with a short neck of wood
  function bridge(ink, parts, lay) {
    const us = Object.keys(lay).filter(isLine).map((q) => lay[q].u * 100), em = us.length ? Math.max(...us) : 2, wide = Math.max(0.1, em * 0.055), reach = Math.max(0.4, em * 0.55);
    for (let round = 0; round < 5 && parts.length > 1; round++) {
      const ties = [];
      for (let i = 0; i < parts.length - 1; i++) {
        let best = { d: reach };
        for (let j = 0; j < parts.length; j++) if (j !== i) for (const [P, Q] of [[parts[i].outer, parts[j].outer], [parts[j].outer, parts[i].outer]])
          for (const p of P) for (let n = 0; n < Q.length; n++) {
            const a = Q[n], b = Q[(n + 1) % Q.length], vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1))), qx = a[0] + vx * t, qy = a[1] + vy * t, dd = Math.hypot(p[0] - qx, p[1] - qy);
            if (dd < best.d) best = { d: dd, p, q: [qx, qy] };
          }
        if (best.p) ties.push(best);
      }
      if (!ties.length) break;
      const x = ink.x; x.save(); x.strokeStyle = "#000"; x.lineCap = "butt"; x.lineWidth = wide; x.beginPath();
      for (const { p, q, d: len } of ties) { const e = wide * 0.7, ux = len > 1e-4 ? (q[0] - p[0]) / len : 1, uy = len > 1e-4 ? (q[1] - p[1]) / len : 0; x.moveTo(p[0] - ux * e, p[1] - uy * e); x.lineTo(q[0] + ux * e, q[1] + uy * e); }
      x.stroke(); x.restore();
      const now = traceParts(ink); if (now.length >= parts.length) { parts = now; break; } parts = now;
    }
    return parts;
  }
  // follows the edge of the merged shape and returns its solid pieces: [{ outer: [[x,y]…], holes: […] }] in inches
  function traceParts({ cv, x, k }, every) {      // every: keep all points, for fitting smooth curves
    const w0 = cv.width, h0 = cv.height, d = x.getImageData(0, 0, w0, h0).data, w = w0 + 2, h = h0 + 2;
    const A = (i, j) => (i < 1 || j < 1 || i > w0 || j > h0) ? 0 : d[((j - 1) * w0 + i - 1) * 4 + 3];
    const T = 127.5, next = new Map(), pt = new Map();
    const hz = (i, j) => { const id = 2 * (j * w + i); if (!pt.has(id)) { const a = A(i, j), b = A(i + 1, j); pt.set(id, [i + (T - a) / (b - a), j]); } return id; };
    const vt = (i, j) => { const id = 2 * (j * w + i) + 1; if (!pt.has(id)) { const a = A(i, j), b = A(i, j + 1); pt.set(id, [i, j + (T - a) / (b - a)]); } return id; };
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
      const c = (A(i, j) > T ? 1 : 0) | (A(i + 1, j) > T ? 2 : 0) | (A(i + 1, j + 1) > T ? 4 : 0) | (A(i, j + 1) > T ? 8 : 0);
      if (!c || c === 15) continue;
      const t = () => hz(i, j), b = () => hz(i, j + 1), l = () => vt(i, j), r = () => vt(i + 1, j), go = (p, q) => next.set(p, q);
      // the solid side is always on the same hand, so every crossing has one way in and one way out
      if (c === 1) go(l(), t()); else if (c === 2) go(t(), r()); else if (c === 3) go(l(), r()); else if (c === 4) go(r(), b());
      else if (c === 5) { go(l(), t()); go(r(), b()); } else if (c === 6) go(t(), b()); else if (c === 7) go(l(), b()); else if (c === 8) go(b(), l());
      else if (c === 9) go(b(), t()); else if (c === 10) { go(t(), r()); go(b(), l()); } else if (c === 11) go(b(), r()); else if (c === 12) go(r(), l());
      else if (c === 13) go(r(), t()); else if (c === 14) go(t(), l());
    }
    const area = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
    const has = (p, [px, py]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const thin = (p, a, b, eps, keep) => {   // drop points that sit on a straight run
      const st = [[a, b]]; while (st.length) { const [s, e] = st.pop(), P = p[s], Q = p[e % p.length], dx = Q[0] - P[0], dy = Q[1] - P[1], L = Math.hypot(dx, dy) || 1; let m = 0, at = -1;
        for (let i = s + 1; i < e; i++) { const q = p[i], v = Math.abs((q[0] - P[0]) * dy - (q[1] - P[1]) * dx) / L; if (v > m) { m = v; at = i; } }
        if (m > eps) { keep[at] = 1; st.push([s, at], [at, e]); } } };
    const solid = [], holes = [], small = 0.006 * k * k;
    while (next.size) {
      const s = next.keys().next().value, p = []; let q = s;
      do { p.push(pt.get(q)); const n = next.get(q); next.delete(q); q = n; } while (q !== undefined && q !== s);
      const ar = area(p); if (p.length < 4 || Math.abs(ar) < small) continue;
      let far = 0, fd = 0; for (let i = 1; i < p.length; i++) { const v = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (v > fd) { fd = v; far = i; } }
      const keep = new Uint8Array(p.length); keep[0] = keep[far] = 1; thin(p, 0, far, 0.22, keep); thin(p, far, p.length, 0.22, keep);
      const o = p.filter((_, i) => every || keep[i]).map(([a, b]) => [(a - 0.5) / k, (h0 - (b - 0.5)) / k]);
      if (o.length > 2) (ar < 0 ? solid : holes).push(o);
    }
    const parts = solid.map((outer) => ({ outer, holes: [], a: Math.abs(area(outer)) })).sort((a, b) => a.a - b.a);
    for (const ho of holes) { const p = parts.find((q) => has(q.outer, ho[0])); if (p) p.holes.push(ho); }
    return parts;
  }
  const partsPath = (parts) => parts.flatMap((p) => [p.outer, ...p.holes]).map((l) => "M" + l.map(([a, b]) => `${a.toFixed(3)} ${(S.H - b).toFixed(3)}`).join("L") + "Z").join("");
  // true-size vector outline of the merged letters, ready for toolpaths
  const cutSvg = () => new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${S.W}in" height="${S.H}in" viewBox="0 0 ${S.W} ${S.H}"><path fill="#000" fill-rule="evenodd" d="${partsPath(S._maps.parts)}"/></svg>`], { type: "image/svg+xml" });
  const cutSize = () => { const r = [...Object.values(S._hit || {}).filter(Boolean), ...(S._bar ? [S._bar] : [])]; if (S._bar) for (const q of r) q[1] < S._bar[1] && r.splice(r.indexOf(q), 1, [q[0], S._bar[1], q[2], q[3]]); return r.length ? [Math.max(...r.map((q) => q[2])) - Math.min(...r.map((q) => q[0])), Math.max(...r.map((q) => q[3])) - Math.min(...r.map((q) => q[1]))] : [0, 0]; };
  const standText = () => S.stand === "none" ? "No base" : S.stand === "bar" ? `On a ${inch(S.barH)} line, one piece` : `On a ${inch(S.footD)} deep foot`;
  const piecesText = () => !S._parts ? "Nothing to cut yet" : S._parts === 1 ? "1 solid piece" : `${S._parts} separate pieces`;

  function boardMaps(omit) {
    const { W, H } = S, k = Math.min(70, 2400 / Math.max(W, H));
    const hm = inchCanvas(W, H, k), cm = inchCanvas(W, H, k);
    const out = outline(S.shape, W, H), shp = canvasPath(out);
    const woods = [S.wood, S.wood2, S.wood3].map((w) => WOODS[w].color);
    const cx = cm.x; cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0);
    const pw = cm.cv.width, ph = cm.cv.height;
    if (S.pattern === "solid") grainRect(cx, 0, 0, pw, ph, woods[0], 5, k / 40);
    else if (S.pattern === "stripes") {
      const widths = [], r = rng(9); let y = 0;
      while (y < ph) { const w = (0.75 + r() * 1.25) * k; widths.push([y, w]); y += w; }
      widths.forEach(([yy, w], n) => grainRect(cx, 0, yy, pw, w + 1, woods[n % (S.wood3 === S.wood || S.wood3 === S.wood2 ? 2 : 3)], 30 + n, k / 40));
    } else {
      const s = 1.5 * k;
      for (let j = 0; j * s < ph; j++) for (let i = 0; i * s < pw; i++) endGrain(cx, i * s, j * s, s + 1, woods[(i + j) % 2], 100 + i * 31 + j * 7);
    }
    cx.restore();
    hm.x.fillStyle = "#fff"; hm.x.fillRect(0, 0, W, H);
    const maxD = S.groove ? 0.18 : 0.1, gm = inchCanvas(W, H, k), tm = inchCanvas(W, H, k); tm.x.save(); tm.x.clip(canvasPath(outline(S.shape, W, H, 0.04)));
    if (S.groove) {
      const g = canvasPath(outline(S.shape, W, H, Math.min(0.85, Math.min(W, H) * 0.08)));
      hm.x.lineWidth = 0.42; hm.x.lineCap = "round"; hm.x.strokeStyle = "#000"; hm.x.stroke(g);
      gm.x.lineWidth = 0.42; gm.x.stroke(g);
      cm.x.lineWidth = 0.42; cm.x.strokeStyle = "rgba(0,0,0,.12)"; cm.x.stroke(g);
    }
    const hit = {};
    const v = Math.round(255 * (1 - 0.07 / maxD)), gray = `rgb(${v},${v},${v})`, burn = "rgba(45,22,10,.85)";
    S.items.forEach((it, n) => {
      const key = "item" + n;
      if (key === omit) return;
      if (it.type === "text") {
        if (!it.text.trim()) return;
        const line = [{ text: it.text, size: "L" }], box = [it.x - 500, it.y - it.size * 1.18 / 2, 1000, it.size * 1.18];
        hit[key] = drawLines(hm.x, line, it.font, ...box, gray);
        drawLines(cm.x, line, it.font, ...box, burn); drawLines(tm.x, line, it.font, ...box, "#000");
      } else if (it.art) {
        const w = it.size * (it.sx || 1), h = it.size * it.art.height / it.art.width * (it.sy || 1), r = [it.x - w / 2, it.y - h / 2, it.x + w / 2, it.y + h / 2];
        for (const [x, col] of [[hm.x, gray], [cm.x, burn], [tm.x, "#000"]]) {
          const t = document.createElement("canvas"); t.width = it.art.width; t.height = it.art.height;
          const tx = t.getContext("2d"); tx.drawImage(it.art, 0, 0); tx.globalCompositeOperation = "source-in"; tx.fillStyle = col; tx.fillRect(0, 0, t.width, t.height);
          x.save(); x.translate(r[0], r[3]); x.scale(1, -1); x.drawImage(t, 0, 0, w, h); x.restore();
        }
        hit[key] = r;
      }
    });
    if (!omit) S._hit = hit;
    if (S.groove) { tm.x.globalCompositeOperation = "destination-out"; tm.x.lineWidth = 0.5; tm.x.stroke(canvasPath(outline(S.shape, W, H, Math.min(0.85, Math.min(W, H) * 0.08)))); } tm.x.restore();     // the groove wins where they meet
    return { hm, cm, out, shp, base: 0, levels: [{ mask: gm, z: -0.18 }, { mask: tm, z: -0.07 }] };
  }

  /* ---------- the real solid: flat faces, straight walls, closed all round. The preview and the 3D file are the same shape ---------- */
  const signed = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const holds = (p, [px, py]) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  function polygon(o) {      // an outline as plain points
    const P = []; if (o.ellipse) { const [cx, cy, rx, ry] = o.ellipse, n = 240; for (let i = 0; i < n; i++) P.push([cx + rx * Math.cos(i / n * 2 * Math.PI), cy + ry * Math.sin(i / n * 2 * Math.PI)]); return P; }
    let c = [0, 0]; for (const op of o.ops) { if (op[0] === "M" || op[0] === "L") P.push((c = [op[1], op[2]])); else if (op[0] === "Q") { const n = Math.hypot(op[3] - c[0], op[4] - c[1]) > 3 ? 48 : 14; for (let i = 1; i <= n; i++) { const t = i / n, q = 1 - t; P.push([q * q * c[0] + 2 * q * t * op[1] + t * t * op[3], q * q * c[1] + 2 * q * t * op[2] + t * t * op[4]]); } c = [op[3], op[4]]; } }
    return P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  }
  function face(to, outer, holes, z, down) {
    const v = (l) => l.map(([a, b]) => new THREE.Vector2(a, b)), all = [outer, ...holes].flat();
    for (const t of THREE.ShapeUtils.triangulateShape(v(outer), holes.map(v))) { let [a, b, c] = t.map((i) => all[i]); if (!a || !b || !c) continue; if (((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) < 0) !== !!down) [b, c] = [c, b]; to.push(a[0], a[1], z, b[0], b[1], z, c[0], c[1], z); }
  }
  function wall(to, loop, zin, zout) {      // zin: height inside the loop, zout: outside it
    if (zin === zout) return; const lo = Math.min(zin, zout), hi = Math.max(zin, zout), flip = (signed(loop) < 0) !== (zin < zout);
    for (let i = 0; i < loop.length; i++) { let a = loop[i], b = loop[(i + 1) % loop.length]; if (flip) [a, b] = [b, a]; to.push(a[0], a[1], lo, b[0], b[1], lo, b[0], b[1], hi, a[0], a[1], lo, b[0], b[1], hi, a[0], a[1], hi); }
  }
  function solidOf(maps) {
    const top = [], side = [], edge = polygon(maps.out), zb = maps.base, T = S.T, parts = maps.levels.flatMap((l) => traceParts(l.mask).map((p) => ({ ...p, z: l.z })));
    const rims = parts.flatMap((p) => p.holes.map((h) => ({ h, a: Math.abs(signed(h)), kids: [] }))).sort((a, b) => a.a - b.a), root = [];
    for (const p of parts) { const r = rims.find((q) => q.a > p.a && holds(q.h, p.outer[0])); (r ? r.kids : root).push(p.outer); }
    face(top, edge, root, zb); for (const p of parts) { face(top, p.outer, p.holes, p.z); wall(top, p.outer, p.z, zb); for (const h of p.holes) wall(top, h, zb, p.z); } for (const r of rims) face(top, r.h, r.kids, zb);
    wall(side, edge, zb, -T); face(side, edge, [], -T, true); return { top, side };
  }
  // the same shape as real solids, with smooth curves instead of facets
  async function stepFile() {
    await Site.loadScript("step.js"); const Q = window.StepFile, m = S._maps, T = S.T, name = S.kind === "board" ? "Cutting board" : S.cut ? "Letters" : "Sign", F = Q.Step(`AMARIOWORKS ${name}`), fit = (l, k) => Q.ccw(Q.loop(l, 1 / k)), good = (s) => s.length > 1 && Math.abs(Q.area(s)) > 1e-4;
    if (S.cut) {
      traceParts(m.whole, true).reverse().forEach((p, i) => { const o = fit(p.outer, m.whole.k); if (!good(o)) return; const B = F.body(`${name} ${i + 1}`); B.block(o, p.holes.map((h) => fit(h, m.whole.k)).filter(good), -T, 0); B.done(); });
      if (S._bar && S.stand === "foot") { const [a, b, c, e] = S._bar, D = Math.max(S.footD, T), B = F.body("Foot"); B.block(Q.poly([[a, b], [c, b], [c, e], [a, e]]), [], -T / 2 - D / 2, -T / 2 + D / 2); B.done(); }
      return F.file();
    }
    const B = F.body(name), edge = Q.ccw(Q.ring(m.out)), zb = m.base, parts = m.levels.flatMap((l) => traceParts(l.mask, true).map((p) => ({ z: l.z, a: p.a, probe: p.outer[0], outer: fit(p.outer, l.mask.k), holes: p.holes.map((h) => ({ raw: h, a: Math.abs(signed(h)), s: fit(h, l.mask.k), kids: [] })).filter((h) => good(h.s)) }))).filter((p) => good(p.outer));
    const rims = parts.flatMap((p) => p.holes).sort((a, b) => a.a - b.a), root = []; for (const p of parts) { const r = rims.find((q) => q.a > p.a && holds(q.raw, p.probe)); (r ? r.kids : root).push(p.outer); }
    B.flat(edge, root, zb); for (const p of parts) { B.flat(p.outer, p.holes.map((h) => h.s), p.z); B.wall(p.outer, p.z, zb); for (const h of p.holes) { B.wall(h.s, zb, p.z); B.flat(h.s, h.kids, zb); } }
    B.wall(edge, zb, -T); B.flat(edge, [], -T, true); B.done(); return F.file();
  }

  function initGL() {
    if (R3.r) return;
    const r = Site.make3D(() => { R3 = {}; });
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.outputEncoding = THREE.sRGBEncoding;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.05, 600); cam.up.set(0, 0, 1);
    sc.add(new THREE.HemisphereLight(0xfff3e4, 0x2a1e16, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 1.0); sc.add(sun);
    const rim = new THREE.DirectionalLight(0xffb98a, 0.25); sc.add(rim);
    const top = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, metalness: 0 });
    const side = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    Object.assign(R3, { r, sc, cam, sun, rim, top, side, th: -Math.PI / 2.2, ph: 0.6, dist: 40, tgt: new THREE.Vector3() });
  }
  function draw() {
    if (!R3.r) return;
    const { cam, tgt, th, ph, dist, sun, rim } = R3, L = Math.max(S.W, S.H) * 2;
    if (upright()) { const { yaw = 0, pitch = 0 } = R3; cam.up.set(0, 1, 0); cam.position.set(tgt.x + dist * Math.sin(yaw) * Math.cos(pitch), tgt.y + dist * Math.sin(pitch), tgt.z + dist * Math.cos(yaw) * Math.cos(pitch)); }
    else cam.up.set(0, 0, 1), cam.position.set(tgt.x + dist * Math.sin(ph) * Math.cos(th), tgt.y + dist * Math.sin(ph) * Math.sin(th), tgt.z + dist * Math.cos(ph));
    cam.lookAt(tgt);
    sun.position.set(tgt.x - L * 0.7, tgt.y + L * 0.9, tgt.z + L * 0.8);
    rim.position.set(tgt.x + L, tgt.y - L, tgt.z + L * 0.3);
    R3.r.render(R3.sc, cam);
  }
  function attachViewer() {
    const view = $("dz-view"); if (!view || !R3.r) return;
    view.prepend(R3.r.domElement);
    ro && ro.disconnect();
    ro = new ResizeObserver(() => { const w = view.clientWidth, h = view.clientHeight; R3.r.setSize(w, h, false); R3.cam.aspect = w / Math.max(1, h); R3.cam.updateProjectionMatrix(); draw(); });
    ro.observe(view);
    const pts = new Map(); let pinch = 0;
    view.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    view.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      const [px, py] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && upright()) { R3.yaw = (R3.yaw || 0) - (e.clientX - px) * 0.008; R3.pitch = Math.min(1.45, Math.max(S.stand === "none" ? -1.45 : 0, (R3.pitch || 0) + (e.clientY - py) * 0.008)); draw(); }
      else if (pts.size === 1) { R3.th -= (e.clientX - px) * 0.008; R3.ph = Math.min(1.45, Math.max(0.02, R3.ph - (e.clientY - py) * 0.008)); draw(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { R3.dist *= pinch / d; draw(); } pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
    view.addEventListener("wheel", (e) => { e.preventDefault(); R3.dist = Math.min(R3.maxD || 400, Math.max(R3.minD || 1, R3.dist * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
  }
  const clearExtras = () => { clearObj("foot"); clearObj("shadow"); };
  function clearObj(k) { if (R3[k]) { R3.sc.remove(R3[k]); R3[k].geometry.dispose(); R3[k] = null; } }
  function buildCut(maps) {
    clearObj("topMesh"); clearObj("body"); clearExtras();
    if (R3.top.map) R3.top.map.dispose();
    const tex = new THREE.CanvasTexture(maps.face); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4; tex.repeat.set(1 / S.W, 1 / S.H);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; R3.top.map = tex; R3.top.needsUpdate = true;
    R3.side.color.set(PAINTS[S.paint].color || WOODS[S.wood].color).convertSRGBToLinear();
    const v = (l) => l.map(([a, b]) => new THREE.Vector2(a, b));
    const shapes = maps.parts.map((p) => { const s = new THREE.Shape(v(p.outer)); s.holes = p.holes.map((h) => new THREE.Path(v(h))); return s; });
    if (!shapes.length) return;
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: S.T, bevelEnabled: false }); geo.translate(0, 0, -S.T);
    R3.body = new THREE.Mesh(geo, [R3.top, R3.side]); R3.sc.add(R3.body);
    if (!S._bar) return;
    const [a, b, c, e] = S._bar, wide = S.stand === "foot", D = wide ? Math.max(S.footD, S.T) : S.T;
    if (wide) { const g = new THREE.BoxGeometry(c - a + 0.02, e - b + 0.005, D); g.translate((a + c) / 2, (b + e) / 2 - 0.0025, -S.T / 2); R3.foot = new THREE.Mesh(g, R3.side); R3.sc.add(R3.foot); }
    // a soft shadow on the table, so it reads as standing
    const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d"), gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(20,12,6,.5)"); gr.addColorStop(0.55, "rgba(20,12,6,.2)"); gr.addColorStop(1, "rgba(20,12,6,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const pl = new THREE.PlaneGeometry((c - a) * 1.35, D * 3 + S.H * 0.35); pl.rotateX(-Math.PI / 2); pl.translate((a + c) / 2, b - 0.03, -S.T / 2);
    R3.shadow = new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false })); R3.sc.add(R3.shadow);
  }
  const upright = () => S.kind === "sign" && S.cut;
  function frameView(keepView) {
    const { W, H, T } = S;
    R3.tgt.set(W / 2, H / 2, -T / 2);
    const fit = Math.max(W / Math.min(1, R3.cam.aspect || 1), H) * 1.85;
    R3.minD = fit * 0.2; R3.maxD = fit * 3;
    if (!keepView) { R3.dist = upright() ? fit * 0.98 : fit; R3.th = -Math.PI / 2.1; R3.ph = 0.55; R3.yaw = 0.42; R3.pitch = S.stand === "none" ? 0.12 : 0.24; }
    draw();
  }
  function build(maps, keepView) {
    if (maps.cut) { buildCut(maps); frameView(keepView); S._maps = maps; drawArrange(); return; }
    clearExtras();
    const g = (S._solid = solidOf(maps)), { W, H } = S, geo = (a, map) => { const q = new THREE.BufferGeometry(), P = new Float32Array(a), N = new Float32Array(P.length); q.setAttribute("position", new THREE.BufferAttribute(P, 3)); for (let t = 0; t < P.length; t += 9) { const ux = P[t + 3] - P[t], uy = P[t + 4] - P[t + 1], uz = P[t + 5] - P[t + 2], vx = P[t + 6] - P[t], vy = P[t + 7] - P[t + 1], vz = P[t + 8] - P[t + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; for (let i = 0; i < 9; i += 3) { N[t + i] = x / l; N[t + i + 1] = y / l; N[t + i + 2] = z / l; } } q.setAttribute("normal", new THREE.BufferAttribute(N, 3)); if (map) { const uv = new Float32Array(P.length / 3 * 2); for (let i = 0; i < P.length / 3; i++) { uv[i * 2] = P[i * 3] / W; uv[i * 2 + 1] = P[i * 3 + 1] / H; } q.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); } return q; };
    if (R3.top.map) R3.top.map.dispose();
    const tex = new THREE.CanvasTexture(maps.cm.cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4; R3.top.map = tex; R3.top.needsUpdate = true;
    clearObj("topMesh"); R3.topMesh = new THREE.Mesh(geo(g.top, true), R3.top); R3.sc.add(R3.topMesh);
    R3.side.color.set(WOODS[S.wood].color).convertSRGBToLinear(); clearObj("body"); R3.body = new THREE.Mesh(geo(g.side), R3.side); R3.sc.add(R3.body);
    frameView(keepView);
    S._maps = maps;
    drawArrange();

  }

  /* ---------- rebuild ---------- */
  let job = 0;
  async function rebuild(keepView = true) {
    const my = ++job;
    working(true);
    await loadFonts();
    if (my !== job || !el) return;
    await frame();
    if (my !== job || !el) return;
    try {
      const maps = S.kind === "sign" ? signMaps() : boardMaps();
      build(maps, keepView);
      summary();
    } catch (err) { console.error(err); status("Couldn't draw the preview: " + err.message, true); }
    if (my === job) { working(false); busy(""); }
  }
  const later = (ms = 140) => { clearTimeout(timer); timer = setTimeout(() => rebuild(true), ms); };
  function status(m, err) { const s = $("dz-status"); if (s) { s.textContent = m || ""; s.classList.toggle("err", !!err); } }

  /* ---------- outputs ---------- */
  function snapshot() {
    return new Promise((res) => {
      draw();
      R3.r.flush(); const cv = R3.r.domElement, out = document.createElement("canvas"); out.width = cv.width; out.height = cv.height;
      const x = out.getContext("2d"); x.fillStyle = Site.stageColor(); x.fillRect(0, 0, out.width, out.height); x.drawImage(cv, 0, 0);
      out.toBlob(res, "image/jpeg", 0.9);
    });
  }
  // black & white cut artwork (black = cut) at about 100 px per inch, for tracing in Aspire / VCarve
  function artworkPng() {
    return new Promise((res) => {
      const m = S._maps;
      if (m.cut) { const c = document.createElement("canvas"); c.width = Math.round(S.W * 100); c.height = Math.round(S.H * 100); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.scale(100, 100); g.fillStyle = "#000"; g.fill(new Path2D(partsPath(m.parts)), "evenodd"); c.toBlob(res, "image/png"); return; }
      const src = m.hm.cv, k = 100 / m.hm.k, cv = document.createElement("canvas");
      cv.width = Math.round(src.width * Math.min(1, k)); cv.height = Math.round(src.height * Math.min(1, k));
      const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(src, 0, 0, cv.width, cv.height);
      x.strokeStyle = "#999"; x.lineWidth = 2; x.setTransform(cv.width / S.W, 0, 0, -cv.height / S.H, 0, cv.height); x.lineWidth = 0.02; x.stroke(m.shp);
      cv.toBlob(res, "image/png");
    });
  }
  // the design seen from above, cut to the board's outline
  function drawMockup(cv, scale, handles) {
    const m = S._maps; if (!m) return;
    cv.width = Math.round(S.W * scale); cv.height = Math.round(S.H * scale);
    const x = cv.getContext("2d"); x.clearRect(0, 0, cv.width, cv.height);
    const T = new DOMMatrix([scale, 0, 0, -scale, 0, cv.height]);
    const clip = new Path2D(); clip.addPath(m.shp, T);
    x.save(); x.clip(clip); x.drawImage(m.cm.cv, 0, 0, cv.width, cv.height); x.restore();
    if (m.cut && m.parts) {   // trace the merged edge, so it is clear what has joined
      x.save(); x.scale(scale, scale); x.lineWidth = 2 / scale; x.lineJoin = "round"; // parts come smallest first: the biggest one is the sign, anything else is still loose and shows in red
      const big = m.parts.slice(-1), loose = m.parts.slice(0, -1);
      x.strokeStyle = S.paint === "black" ? "#e8955a" : "rgba(25,14,8,.85)"; x.stroke(new Path2D(partsPath(big)));
      if (handles && loose.length) { x.strokeStyle = "#e0342b"; x.lineWidth = 3 / scale; x.stroke(new Path2D(partsPath(loose))); } x.restore();
    }
    if (!handles) return;
    drawHandles(x, scale);
  }
  function drawHandles(x, scale, only, rectOverride) {
    const dpr = devicePixelRatio, H = x.canvas.height;
    for (const key of keys()) {
      if (only && key !== only) continue;
      const r = rectOverride || S._hit[key], pad = 0.12;
      const X = (r[0] - pad) * scale, Y = H - (r[3] + pad) * scale, w = (r[2] - r[0] + 2 * pad) * scale, h = (r[3] - r[1] + 2 * pad) * scale;
      x.setLineDash([6 * dpr, 5 * dpr]); x.lineWidth = 2 * dpr; x.strokeStyle = only ? "#f0a46c" : "rgba(232,149,90,.85)"; x.strokeRect(X, Y, w, h);
      x.setLineDash([]); x.fillStyle = "#d07a3e";
      x.fillRect(X + w - 7 * dpr, Y + h - 7 * dpr, 14 * dpr, 14 * dpr);           // resize corner
      if (isPic(key)) {                                                            // stretch: wider / taller
        x.fillRect(X + w - 5 * dpr, Y + h / 2 - 11 * dpr, 10 * dpr, 22 * dpr);
        x.fillRect(X + w / 2 - 11 * dpr, Y + h - 5 * dpr, 22 * dpr, 10 * dpr);
      }
      if (!only) {                                                                 // delete button
        const bx = X + w, by = Y, R = 11 * dpr;
        x.beginPath(); x.arc(bx, by, R, 0, 6.3); x.fillStyle = "#1b1d20"; x.fill(); x.lineWidth = 1.5 * dpr; x.strokeStyle = "#ff9b8a"; x.stroke();
        x.beginPath(); x.moveTo(bx - 4 * dpr, by - 4 * dpr); x.lineTo(bx + 4 * dpr, by + 4 * dpr); x.moveTo(bx + 4 * dpr, by - 4 * dpr); x.lineTo(bx - 4 * dpr, by + 4 * dpr); x.stroke();
        x.fillStyle = "#d07a3e"; x.lineWidth = 2 * dpr;
      }
      x.font = `600 ${12 * dpr}px Inter, sans-serif`;
      const label = "✥ " + labelFor(key), tw = x.measureText(label).width + 12 * dpr;
      x.fillRect(X, Y - 20 * dpr, tw, 18 * dpr); x.fillStyle = "#111214"; x.fillText(label, X + 6 * dpr, Y - 7 * dpr);
    }
  }
  function mockupPng() { return new Promise((res) => { const cv = document.createElement("canvas"); drawMockup(cv, Math.min(60, 1600 / Math.max(S.W, S.H)), false); const x = cv.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); cv.toBlob(res, "image/jpeg", 0.88); }); }

  /* ---------- arrange view: drag and resize text, logo and pictures ---------- */
  let view = "3d", drag = null, arrScale = 1;
  const keys = () => Object.keys(S._hit || {}).filter((k) => S._hit[k]);
  const isLine = (k) => (S.items[+k.slice(4)] || {}).type === "text";
  const labelFor = (k) => { const it = S.items[+k.slice(4)] || {}; return it.type === "text" ? "text" : it.g ? it.name.toLowerCase() : it.imp ? "sign" : "picture"; };
  const isPic = (k) => (S.items[+k.slice(4)] || {}).type === "img";
  const clampS = (v) => Math.min(5, Math.max(0.2, v));
  function removeEl(k) { S.items.splice(+k.slice(4), 1); if (S.sel >= S.items.length) S.sel = 0; }
  function applyMove(k, dx, dy, f, fx = 1, fy = 1) {
    const it = S.items[+k.slice(4)]; if (!it) return; it.auto = false; if (it.type === "img") { it.sx = clampS((it.sx || 1) * fx); it.sy = clampS((it.sy || 1) * fy); }
    it.x = Math.min(S.W, Math.max(0, it.x + dx)); it.y = Math.min(S.H, Math.max(0, it.y + dy)); it.size = Math.min(S.kind === "sign" ? Math.max(S.W, S.H) * 1.5 : it.type === "img" ? S.W : Math.min(S.W, S.H) * 0.7, Math.max(0.25, it.size * f));
  }
  function drawArrange() {
    const cv = $("dz-arrange"), box = $("dz-view"); if (!cv || !box || !S._maps) return;
    cv.hidden = view !== "arrange"; cv.classList.toggle("cut", !!S._maps.cut);
    if (view !== "arrange") return;
    const vw = box.clientWidth - 40, vh = box.clientHeight - 90;
    arrScale = Math.max(1, Math.min(vw / S.W, vh / S.H));
    drawMockup(cv, arrScale * devicePixelRatio, true);
    cv.style.width = S.W * arrScale + "px"; cv.style.height = S.H * arrScale + "px";
  }
  function setView(v) {
    view = v;
    el.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
    if (R3.r) R3.r.domElement.style.visibility = v === "3d" ? "" : "hidden";
    $("dz-hint").textContent = v === "3d" ? "Drag to rotate · scroll or pinch to zoom" : S.cut ? "Drag to move · corner resizes · overlap pieces to join them · × deletes" : "Drag to move · corner resizes · side bars stretch a picture · × deletes";
    drawArrange();
  }
  function arrangeEvents() {
    const cv = $("dz-arrange"); if (!cv) return;
    const toIn = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / arrScale, S.H - (e.clientY - r.top) / arrScale]; };
    const find = (x, y) => {
      const pad = 0.25, corner = 0.6;
      for (const k of keys().reverse()) {
        const r = S._hit[k];
        const tap = Math.max(0.3, 16 / arrScale);
        if (Math.hypot(x - (r[2] + 0.12), y - (r[3] + 0.12)) < tap) return { k, mode: "del" };
        if (Math.abs(x - (r[2] + 0.12)) < corner && Math.abs(y - (r[1] - 0.12)) < corner) return { k, mode: "size" };
        if (isPic(k) && Math.abs(x - (r[2] + 0.12)) < tap && Math.abs(y - (r[1] + r[3]) / 2) < Math.max(tap, (r[3] - r[1]) / 4)) return { k, mode: "sx" };
        if (isPic(k) && Math.abs(y - (r[1] - 0.12)) < tap && Math.abs(x - (r[0] + r[2]) / 2) < Math.max(tap, (r[2] - r[0]) / 4)) return { k, mode: "sy" };
        if (x >= r[0] - pad && x <= r[2] + pad && y >= r[1] - pad && y <= r[3] + pad) return { k, mode: "move" };
      }
      return null;
    };
    cv.addEventListener("pointerdown", (e) => {
      const [x, y] = toIn(e), f = find(x, y); if (!f) return;
      e.preventDefault(); e.stopPropagation();
      if (S.items[+f.k.slice(4)].type === "text") S.sel = +f.k.slice(4);
      if (f.mode === "del") { removeEl(f.k); rerenderControls(); rebuild(true); return; }
      cv.setPointerCapture(e.pointerId);
      // one quick redraw without this element, then the drag just slides a picture of it around
      const full = S._maps, base = S.kind === "sign" ? signMaps(f.k) : boardMaps(f.k);
      const w = full.cm.cv.width, h = full.cm.cv.height, sprite = document.createElement("canvas"); sprite.width = w; sprite.height = h;
      const sx = sprite.getContext("2d");
      if (full.cut) sx.drawImage(cutMaps(null, f.k).cm.cv, 0, 0);   // the whole word, including any part tucked under another
      else {
      sx.drawImage(full.cm.cv, 0, 0);
      const a = sx.getImageData(0, 0, w, h), bd = base.cm.cv.getContext("2d").getImageData(0, 0, w, h).data, ad = a.data;
      for (let p = 0; p < ad.length; p += 4) { const d = Math.abs(ad[p] - bd[p]) + Math.abs(ad[p + 1] - bd[p + 1]) + Math.abs(ad[p + 2] - bd[p + 2]); ad[p + 3] = d < 6 ? 0 : 255; }
      sx.putImageData(a, 0, 0);
      }
      const r = S._hit[f.k];
      drag = { ...f, x0: x, y0: y, dx: 0, dy: 0, fac: 1, fx: 1, fy: 1, base, sprite, r, c: [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], d0: Math.max(0.3, Math.hypot(x - (r[0] + r[2]) / 2, y - (r[1] + r[3]) / 2)) };
    });
    cv.addEventListener("pointermove", (e) => {
      const [x, y] = toIn(e);
      if (!drag) { const f = find(x, y); cv.style.cursor = !f ? "default" : f.mode === "del" ? "pointer" : f.mode === "size" ? "nwse-resize" : f.mode === "sx" ? "ew-resize" : f.mode === "sy" ? "ns-resize" : "move"; return; }
      if (drag.mode === "move") { drag.dx = x - drag.x0; drag.dy = y - drag.y0; }
      else if (drag.mode === "sx") drag.fx = Math.max(0.2, Math.abs(x - drag.c[0]) / Math.max(0.05, (drag.r[2] - drag.r[0]) / 2 + 0.12));
      else if (drag.mode === "sy") drag.fy = Math.max(0.2, Math.abs(y - drag.c[1]) / Math.max(0.05, (drag.r[3] - drag.r[1]) / 2 + 0.12));
      else drag.fac = Math.max(0.2, Math.hypot(x - drag.c[0], y - drag.c[1]) / drag.d0);
      fastDraw();
    });
    const end = () => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.dx || d.dy || d.fac !== 1 || d.fx !== 1 || d.fy !== 1) applyMove(d.k, d.dx, d.dy, d.fac, d.fx, d.fy);
      rerenderControls(); rebuild(true);
    };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  }
  // redraw only the 2D arrange view while dragging (the 3D model updates when you let go)
  function fastDraw() {
    const cv = $("dz-arrange"), d = drag; if (!cv || !d) return;
    const x = cv.getContext("2d"), sc = arrScale * devicePixelRatio, H = cv.height;
    x.clearRect(0, 0, cv.width, cv.height);
    const clip = new Path2D(); clip.addPath(d.base.shp, new DOMMatrix([sc, 0, 0, -sc, 0, H]));
    x.save(); x.clip(clip); x.drawImage(d.base.cm.cv, 0, 0, cv.width, cv.height);
    // the element, moved and scaled about its centre
    const kx = cv.width / d.sprite.width, ky = cv.height / d.sprite.height, cxp = d.c[0] * sc, cyp = H - d.c[1] * sc;
    x.translate(cxp + d.dx * sc, cyp - d.dy * sc); x.scale(d.fac * d.fx, d.fac * d.fy); x.translate(-cxp, -cyp);
    x.drawImage(d.sprite, 0, 0, d.sprite.width * kx, d.sprite.height * ky);
    x.restore();
    const r = d.r, hw = (r[2] - r[0]) / 2 * d.fac * d.fx, hh = (r[3] - r[1]) / 2 * d.fac * d.fy, cx = d.c[0] + d.dx, cy = d.c[1] + d.dy;
    drawHandles(x, sc, d.k, [cx - hw, cy - hh, cx + hw, cy + hh]);
  }

  async function send() {
    const f = S.form, note = $("dz-note");
    const say = (m, err) => { note.textContent = m; note.classList.toggle("err", !!err); };
    if (!f.name.trim()) { $("dz-name").focus(); say("Please add your name.", true); return; }
    if (!/^\S+@\S+\.\S+$/.test(f.email)) { $("dz-email").focus(); say("Please check your email address.", true); return; }
    if (S.kind === "sign" && !S.items.some((i) => i.type === "img" || i.text.trim())) { say("Add some text or a shape first.", true); return; }
    const btn = $("dz-send"); btn.disabled = true; btn.textContent = "Preparing files…";
    busy("Preparing your design to send…", 40); await frame();
    try {
      const [preview, art, mock] = await Promise.all([snapshot(), artworkPng(), mockupPng()]);
      const tag = S.kind === "sign" ? "sign" : "cutting-board";
      const files = [{ blob: preview, name: `${tag}-3d-preview.jpg` }, { blob: mock, name: `${tag}-layout.jpg` }, { blob: art, name: `${tag}-cut-artwork.png` }];
      if (S.kind === "sign" && S.cut) files.push({ blob: cutSvg(), name: "sign-cut-outline.svg" });
      files.push({ blob: await stepFile(), name: `${tag}-3d.step` });
      S.items.filter((i) => i.type === "img" && i.blob).slice(0, 4).forEach((i, n) => files.push({ blob: i.blob, name: `customer-picture-${n + 1}.jpg` }));
      const common = { Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Quantity: f.qty, Notes: f.notes.trim(), "3D file": `${tag}-3d.step, a real solid at true size`, "Files attached": files.map((x) => x.name).join(", ") };
      const list = S.items.map((it, n) => ({ it, r: (S._hit || {})["item" + n] })).filter((o) => o.r).map(({ it, r }, n) => `${n + 1}. ${it.type === "text" ? `Text "${it.text}" (${FONTS[it.font].label})` : `${it.g ? "Shape" : it.imp ? "Sign shape from a picture" : "Picture"}: ${it.name}`}, ${inch(r[2] - r[0])} × ${inch(r[3] - r[1])}, centre ${inch((r[0] + r[2]) / 2)} from left and ${inch((r[1] + r[3]) / 2)} from bottom`).join(" | ") || "None";
      let fields, subject;
      if (S.kind === "sign") {
        fields = {
          "Project type": "Sign / engraving (designed online)", ...common,
          "Text & elements": list, Size: `${inch(S.W)} × ${inch(S.H)} × ${inch(S.T)} thick`, Shape: SHAPE_NAMES.sign[S.shape],
          Style: S.style === "engrave" ? "Engraved (letters cut in)" : "Raised letters", Paint: PAINTS[S.paint].label,
          Border: S.border ? "Yes" : "No", Depth: inch(S.depth), Wood: WOODS[S.wood].label, "Hangs": S.mount,
        };
        if (S.cut) {
          const [cw, ch] = cutSize();
          for (const f of ["Shape", "Style", "Border", "Depth", "Paint"]) delete fields[f];
          Object.assign(fields, { "Project type": "Letters only, no board (designed online)", Size: `${inch(cw)} × ${inch(ch)} overall`, Thickness: inch(S.T), Pieces: piecesText() + (S.stand === "foot" ? " plus the foot" : ""), "Letters joined": S.join ? "Yes, into one piece" : "No, as arranged", "Stands on a table": S.stand === "none" ? "No base" : S.stand === "bar" ? `Yes, line along the bottom ${inch(S._bar[2] - S._bar[0])} long × ${inch(S.barH)} high, same piece as the letters` : `Yes, separate foot ${inch(S._bar[2] - S._bar[0])} long × ${inch(S.footD)} deep × ${inch(S.barH)} high (the cut outline includes the line that fits into it)`, Finish: PAINTS[S.paint].color ? PAINTS[S.paint].label + " paint" : "Bare wood",
            "Letter spacing": `${Math.round((S.spacing || 0) * 100)}%` });
        }
        subject = S.cut ? `New sign request: ${WOODS[S.wood].label} letters only from ${f.name.trim()}` : `New sign request: ${inch(S.W)} × ${inch(S.H)} ${WOODS[S.wood].label} sign from ${f.name.trim()}`;
      } else {
        fields = {
          "Project type": "Cutting board (designed online)", ...common,
          Size: `${inch(S.W)} × ${inch(S.H)} × ${inch(S.T)} thick`, Shape: SHAPE_NAMES.board[S.shape], Pattern: PATTERNS[S.pattern],
          Woods: S.pattern === "solid" ? WOODS[S.wood].label : [S.wood, S.wood2, S.pattern === "stripes" ? S.wood3 : null].filter(Boolean).map((w) => WOODS[w].label).join(", "),
          "Juice groove": S.groove ? "Yes" : "No",
          Engraving: list,
        };
        subject = `New cutting board request: ${inch(S.W)} × ${inch(S.H)} ${PATTERNS[S.pattern].toLowerCase()} from ${f.name.trim()}`;
      }
      btn.textContent = "Sending…";
      Site.sendOrder({ subject, fields, files, thanks: tag }); busy("");
    } catch (err) {
      btn.disabled = false; btn.innerHTML = 'Send my design <span class="arr">→</span>'; busy("");
      say(err.message, true);
    }
  }

  /* ---------- UI ---------- */
  const SHAPE_NAMES = { sign: { rect: "Rectangle", rounded: "Rounded", oval: "Oval", arch: "Arch top" }, board: { rect: "Rectangle", rounded: "Rounded corners", round: "Round" } };
  const PATTERNS = { solid: "Single wood", stripes: "Stripes (edge grain)", checker: "Checkerboard (end grain)" };
  const chip = (g, k, label, on, pre = "", style = "") => `<button type="button" class="chip${on ? " on" : ""}" data-g="${g}" data-k="${esc(k)}"${style ? ` style="${style}"` : ""}>${pre}${esc(label)}</button>`;
  const sw = (w) => `<span class="swatch" style="background:${WOODS[w].color}"></span>`;
  function summary() {
    const s = $("dz-summary"); if (!s) return;
    const rows = S.kind === "sign" && S.cut
      ? [["Type", "Letters only, no board"], ["Overall size", cutSize().map((v) => inch(v)).join(" × ")], ["Thickness", inch(S.T)], ["Wood", WOODS[S.wood].label], ["Finish", PAINTS[S.paint].color ? PAINTS[S.paint].label + " paint" : "Bare wood"], ["Stands", standText()], ["Cut as", piecesText()]]
      : S.kind === "sign"
      ? [["Size", `${inch(S.W)} × ${inch(S.H)}`], ["Board thickness", inch(S.T)], ["Wood", WOODS[S.wood].label], ["Letters", `${S.style === "engrave" ? "Engraved" : "Raised"}, ${inch(S.depth)} deep`], ["Paint", PAINTS[S.paint].label]]
      : [["Size", `${inch(S.W)} × ${inch(S.H)} × ${inch(S.T)}`], ["Pattern", PATTERNS[S.pattern]], ["Juice groove", S.groove ? "Yes" : "No"], ["Engraving", S.items.length ? `${S.items.filter((i) => i.type === "text").length} text, ${S.items.filter((i) => i.type === "img").length} picture` : "None"]];
    s.innerHTML = rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
    const jn = $("dz-join"); if (jn) { jn.classList.toggle("ok", S._parts === 1); jn.textContent = S._parts === 1 ? "✓ Everything is joined into 1 solid piece." : `${piecesText()}. ${S._parts ? "Overlap them to join them. In Arrange, loose pieces are outlined in red." : ""}`; }
  }
  const selText = () => { const t = S.items[S.sel]; return t && t.type === "text" ? t : S.items.find((i) => i.type === "text"); };
  const addRow = () => `<div class="chips" style="margin-top:12px"><button type="button" class="btn ghost small" id="dz-add-text">+ Add text</button><button type="button" class="btn ghost small" id="dz-add-shape" aria-expanded="false">+ Add a shape</button><button type="button" class="btn ghost small" id="dz-add-pic">+ Add a picture</button>${S.kind === "sign" ? `<button type="button" class="btn small" id="dz-add-sign">Import a sign from a photo</button>` : ""}</div><div id="dz-shapes" hidden></div>`;
  const signItems = () => `<div id="dz-items" style="display:grid;gap:10px">${S.items.map((it, n) => it.type === "text"
    ? `<div class="item-row item-text" data-i="${n}"><input class="dz-in" data-f="text" value="${esc(it.text)}" maxlength="60" placeholder="Type your text" aria-label="Text">${S.items.length > 1 ? `<button type="button" class="item-del" data-del="${n}" aria-label="Remove this text">×</button>` : ""}</div>` : itemCard(it, n)).join("")}</div>${addRow()}
        <p class="adj-hint" style="margin:10px 0 0">Switch the preview to <b>Arrange</b> to drag anything into place. Pull its corner square to resize it.</p>`;
  const lettering = () => { const t = selText(), many = S.items.filter((i) => i.type === "text").length > 1; return t ? `<p class="adj-hint" id="dz-font-for" style="margin:0 0 10px"${many ? "" : " hidden"}>For “<span>${esc(t.text || "your text")}</span>”. Tap another text box to change that one.</p>
        <div class="chips">${Object.entries(FONTS).filter(([k, v]) => !v.more || S._more || k === t.font || (t.alts || []).includes(k)).map(([k, v]) => chip("font", k, v.label, k === t.font, "", `font-family:${v.css.replace(/"/g, "'")};font-weight:${v.w};font-size:${k === "script" || v.more ? 20 : 15}px`)).join("")}${S._more ? "" : `<button type="button" class="chip" id="dz-more-fonts">More lettering…</button>`}</div>` : `<p class="adj-hint" style="margin:0">Add some text to pick its lettering.</p>`; };
  function panelCut(kindRow, swp) {
    return `
      <div><h3><i>1</i>Text &amp; elements</h3>${kindRow}
        <p class="adj-hint" style="margin:0 0 12px">No board behind it: the letters themselves are the sign. Wherever words or letters overlap, they become one solid piece.</p>
        ${signItems()}
      </div>
      <div><h3><i>2</i>Lettering</h3>
        ${lettering()}
      </div>
      <div><h3><i>3</i>Join the letters</h3>
        <div class="chips" style="margin-bottom:12px">${chip("join", "0", "Separate letters", !S.join)}${chip("join", "1", "Join into one piece", S.join)}</div>
        <p class="join-note" id="dz-join"></p>
        <label class="range"><span>Letter spacing</span><output id="dz-sp-o">${Math.round((S.spacing || 0) * 100)}%</output><input type="range" id="dz-sp" min="-0.3" max="0.3" step="0.01" value="${S.spacing || 0}"></label>
        <label class="range" style="margin-top:14px"><span>Thicken letters</span><output id="dz-th-o">${Math.round((S.thick || 0) * 100)}%</output><input type="range" id="dz-th" min="0" max="1" step="0.05" value="${S.thick || 0}"></label>
        <p class="adj-hint" style="margin:10px 0 0">${S.join ? "Letters slide together until they touch, and small gaps (like the dot on an i) get a short neck of wood. Lines dragged far apart stay separate." : "Or do it by hand: lower the letter spacing until letters touch (try −10), then switch the preview to <b>Arrange</b> and drag each line on top of the next."}</p>
      </div>
      <div><h3><i>4</i>Stand on a table</h3>
        <div class="chips">${chip("stand", "none", "No base", S.stand === "none")}${chip("stand", "bar", "Line along the bottom", S.stand === "bar")}${chip("stand", "foot", "Line + wide foot", S.stand === "foot")}</div>
        ${S.stand === "none" ? `<p class="adj-hint" style="margin:10px 0 0">For hanging or mounting on a wall. Add a line along the bottom to make it stand on a table or shelf.</p>` : `
        <label class="range" style="margin-top:14px"><span>Line height</span><output id="dz-bh-o">${inch(S.barH)}</output><input type="range" id="dz-bh" min="0.25" max="2" step="0.05" value="${S.barH}"></label>
        ${S.stand === "foot" ? `<label class="range" style="margin-top:14px"><span>Foot depth, front to back</span><output id="dz-fd-o">${inch(S.footD)}</output><input type="range" id="dz-fd" min="1.5" max="6" step="0.25" value="${S.footD}"></label>` : ""}
        <p class="adj-hint" style="margin:10px 0 0">${S.stand === "foot" ? "The letters fit into a separate, deeper foot, so tall or thin signs won't tip." : `The letters and the line are cut as one piece, as deep as the wood is thick (${inch(S.T)}). For tall signs, use thicker wood or the wide foot.`} Tails on letters like g and y are trimmed level with the bottom.</p>`}
      </div>
      <div><h3><i>5</i>Size</h3>
        <div class="row2"><label class="fld">Fits within, width (inches)<input id="dz-w" type="number" min="4" max="96" step="0.5" value="${S.W}"></label><label class="fld">Height (inches)<input id="dz-h" type="number" min="3" max="48" step="0.5" value="${S.H}"></label></div>
        <div class="adj-label" style="margin:14px 0 8px">Thickness</div>
        <div class="chips">${[0.25, 0.5, 0.75, 1, 1.5].map((t) => chip("T", String(t), inch(t), t === S.T)).join("")}</div>
      </div>
      <div><h3><i>6</i>Wood &amp; finish</h3>
        <div class="chips">${SIGN_WOODS.map((w) => chip("wood", w, WOODS[w].label, w === S.wood, sw(w))).join("")}</div>
        <div class="adj-label" style="margin:14px 0 8px">Paint</div>
        <div class="chips">${Object.entries(PAINTS).map(([k, v]) => chip("paint", k, k === "none" ? "Bare wood" : v.label, k === S.paint, swp(v))).join("")}</div>
        <div class="chips" style="margin-top:10px">${chip("mount", "Indoors", "Indoors", S.mount === "Indoors")}${chip("mount", "Outdoors", "Outdoors (weatherproof finish)", S.mount === "Outdoors")}</div>
      </div>`;
  }
  function panelSign() {
    const kindRow = `<div class="chips" style="margin-bottom:14px">${chip("cut", "0", "On a board", !S.cut)}${chip("cut", "1", "Just the letters", S.cut)}</div>`;
    const swp = (v) => v.color ? `<span class="swatch" style="background:${v.color}"></span>` : "";
    if (S.cut) return panelCut(kindRow, swp);
    return `
      <div><h3><i>1</i>Text &amp; elements</h3>${kindRow}
        ${signItems()}
      </div>
      <div><h3><i>2</i>Lettering</h3>
        ${lettering()}
      </div>
      <div><h3><i>3</i>Size &amp; shape</h3>
        <div class="row2"><label class="fld">Width (inches)<input id="dz-w" type="number" min="4" max="96" step="0.5" value="${S.W}"></label><label class="fld">Height (inches)<input id="dz-h" type="number" min="3" max="48" step="0.5" value="${S.H}"></label></div>
        <div class="chips" style="margin-top:12px">${Object.entries(SHAPE_NAMES.sign).map(([k, v]) => chip("shape", k, v, k === S.shape)).join("")}</div>
        <div class="adj-label" style="margin:14px 0 8px">Board thickness</div>
        <div class="chips">${[0.5, 0.75, 1, 1.25, 1.5].map((t) => chip("T", String(t), inch(t), t === S.T)).join("")}</div>
      </div>
      <div><h3><i>4</i>Carving style</h3>
        <div class="chips">${chip("style", "engrave", "Engraved letters", S.style === "engrave")}${chip("style", "raised", "Raised letters", S.style === "raised")}</div>
        <div class="chips" style="margin-top:10px">${chip("border", "1", "With border", S.border)}${chip("border", "0", "No border", !S.border)}</div>
        <div class="adj-label" style="margin:14px 0 8px">Paint ${S.style === "engrave" ? "inside the letters" : "on the background"}</div>
        <div class="chips">${Object.entries(PAINTS).map(([k, v]) => chip("paint", k, v.label, k === S.paint, v.color ? `<span class="swatch" style="background:${v.color}"></span>` : "")).join("")}</div>
        <label class="range" style="margin-top:14px"><span>Carving depth</span><output id="dz-depth-o">${inch(S.depth)}</output><input type="range" id="dz-depth" min="0.05" max="${Math.min(0.5, S.T - 0.125)}" step="0.01" value="${S.depth}"></label>
      </div>
      <div><h3><i>5</i>Wood &amp; finish</h3>
        <div class="chips">${SIGN_WOODS.map((w) => chip("wood", w, WOODS[w].label, w === S.wood, sw(w))).join("")}</div>
        <div class="chips" style="margin-top:10px">${chip("mount", "Indoors", "Indoors", S.mount === "Indoors")}${chip("mount", "Outdoors", "Outdoors (weatherproof finish)", S.mount === "Outdoors")}</div>
      </div>`;
  }
  function panelBoard() {
    const pal = (g, cur) => `<div class="chips">${BOARD_WOODS.map((w) => chip(g, w, WOODS[w].label, w === cur, sw(w))).join("")}</div>`;
    return `
      <div><h3><i>1</i>Size</h3>
        <div class="row2"><label class="fld">Length (inches)<input id="dz-w" type="number" min="6" max="36" step="0.5" value="${S.W}"></label><label class="fld">Width (inches)<input id="dz-h" type="number" min="5" max="24" step="0.5" value="${S.H}"></label></div>
        <div class="adj-label" style="margin:14px 0 8px">Thickness</div>
        <div class="chips">${[0.75, 1, 1.25, 1.5, 2].map((t) => chip("T", String(t), inch(t), t === S.T)).join("")}</div>
      </div>
      <div><h3><i>2</i>Shape</h3>
        <div class="chips">${Object.entries(SHAPE_NAMES.board).map(([k, v]) => chip("shape", k, v, k === S.shape)).join("")}</div>
      </div>
      <div><h3><i>3</i>Pattern &amp; woods</h3>
        <div class="chips">${Object.entries(PATTERNS).map(([k, v]) => chip("pattern", k, v, k === S.pattern)).join("")}</div>
        <div class="adj-label" style="margin:14px 0 8px">${S.pattern === "solid" ? "Wood" : "Main wood"}</div>${pal("wood", S.wood)}
        ${S.pattern !== "solid" ? `<div class="adj-label" style="margin:14px 0 8px">Second wood</div>${pal("wood2", S.wood2)}` : ""}
        ${S.pattern === "stripes" ? `<div class="adj-label" style="margin:14px 0 8px">Third wood</div>${pal("wood3", S.wood3)}` : ""}
      </div>
      <div><h3><i>4</i>Juice groove</h3>
        <div class="chips">${chip("groove", "1", "Yes, add a groove", S.groove)}${chip("groove", "0", "No groove", !S.groove)}</div>
      </div>
      <div><h3><i>5</i>Engraving: text &amp; pictures</h3>
        <div id="dz-items" style="display:grid;gap:12px">${S.items.map(itemCard).join("") || `<p class="adj-hint" style="margin:0">Add names, dates, a message, a shape or a picture to engrave. Pictures are traced into a clean line drawing.</p>`}</div>
        ${addRow()}
        <p class="adj-hint" style="margin:10px 0 0">Switch the preview to <b>Arrange</b> to drag anything into place, and drag its corner square to resize it.</p>
      </div>`;
  }
  function itemCard(it, n) {
    const fonts = Object.entries(FONTS).map(([k, v]) => `<option value="${k}"${k === it.font ? " selected" : ""}>${v.label}</option>`).join("");
    const maxText = Math.round(Math.min(S.W, S.H) * 0.7 * 4) / 4;
    if (it.type === "text") return `<div class="item-card" data-i="${n}">
        <div class="item-row"><input class="dz-in" data-f="text" value="${esc(it.text)}" maxlength="40" placeholder="Your text"><button type="button" class="item-del" data-del="${n}" aria-label="Remove">×</button></div>
        <div class="row2"><label class="fld">Lettering<select class="dz-in" data-f="font">${fonts}</select></label>
        <label class="range"><span>Letter height</span><output data-o="size">${inch(it.size)}</output><input type="range" data-f="size" min="0.3" max="${maxText}" step="0.05" value="${it.size}"></label></div>
      </div>`;
    return `<div class="item-card" data-i="${n}">
        <div class="item-row"><span class="item-pic"><img src="${it.thumb}" alt=""></span><span class="item-name">${esc(it.name)}</span><button type="button" class="item-del" data-del="${n}" aria-label="Remove">×</button></div>
        ${S.kind === "sign" ? "" : `<label class="range"><span>Width</span><output data-o="size">${inch(it.size)}</output><input type="range" data-f="size" min="1" max="${S.W}" step="0.1" value="${it.size}"></label>
        <div class="row2"><label class="range"><span>Stretch wide</span><output data-o="sx">${Math.round((it.sx || 1) * 100)}%</output><input type="range" data-f="sx" min="0.3" max="3" step="0.05" value="${it.sx || 1}"></label>
        <label class="range"><span>Stretch tall</span><output data-o="sy">${Math.round((it.sy || 1) * 100)}%</output><input type="range" data-f="sy" min="0.3" max="3" step="0.05" value="${it.sy || 1}"></label></div>`}
        ${it.imp ? `<div class="chips"><button type="button" class="chip" data-imp="${n}">Edit or change words</button><button type="button" class="chip" data-copy="${n}">Make a copy</button></div>` : it.g ? "" : `<label class="range"><span>Trace detail</span><output data-o="thr">${Math.round(it.thr * 100)}%</output><input type="range" data-f="thr" min="0.1" max="0.9" step="0.01" value="${it.thr}"></label>
        <div class="chips">${`<button type="button" class="chip${it.inv ? "" : " on"}" data-iinv="${n}" data-v="0">Engrave dark parts</button><button type="button" class="chip${it.inv ? " on" : ""}" data-iinv="${n}" data-v="1">Engrave light parts</button>`}</div>`}
      </div>`;
  }
  // pictures: shrink, keep the greyscale, and trace it to black-on-clear art
  async function addPicture(file) {
    if (!file) return;
    try {
      busy("Adding your picture…", 15); await frame();
      const { blob, canvas } = await Site.shrinkImage(file, 900, 0.9);
      busy("Tracing your picture…", 55); await frame();
      const x = canvas.getContext("2d"), d = x.getImageData(0, 0, canvas.width, canvas.height).data, gray = new Float32Array(canvas.width * canvas.height);
      let sum = 0; for (let p = 0; p < gray.length; p++) { gray[p] = (0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2]) / 255; sum += gray[p]; }
      const t = document.createElement("canvas"); t.width = 120; t.height = Math.round(120 * canvas.height / canvas.width); t.getContext("2d").drawImage(canvas, 0, 0, t.width, t.height);
      const it = { type: "img", name: file.name, blob, gray, gw: canvas.width, gh: canvas.height, thr: Math.min(0.75, Math.max(0.2, sum / gray.length * 0.8)), inv: false,
        size: Math.round(Math.min(S.W, S.H) * 0.45 * 4) / 4, x: S.W / 2, y: S.H / 2, thumb: t.toDataURL("image/jpeg", 0.8) };
      traceItem(it);
      S.items.push(it);
      busy("Adding it to your design…", 85); await frame();
      rerenderControls(); rebuild(true);
    } catch (err) { busy(""); status(err.message || "Couldn't open that picture.", true); }
  }
  /* ---------- a sign from a photo: becomes a cut shape, and its words can be changed in matching lettering ---------- */
  async function signTool() { await Site.loadScript("importsign.js"); for (const [k, f] of Object.entries(window.ImportSign.FONTS)) FONTS[k] = f; return window.ImportSign; }
  async function importSign(file, n) {      // n: the element to edit again
    const old = n === undefined ? null : S.items[n], home = S; if (!old && !file) return;
    try {
      busy("Opening your picture…", 20); const tool = await signTool(); await loadFonts(); const pic = old ? null : await Site.shrinkImage(file, 1600, 0.9); busy("");
      const r = await tool.open(old ? { ed: old.ed, all: FONTS } : { canvas: pic.canvas, blob: pic.blob, name: file.name, all: FONTS }); if (!r || S !== home || !el) return;
      await tool.load(r.words.map((w) => w.font));
      const boxes = [r.box, ...r.bits.map((b) => b.box), ...r.words.map((w) => [w.cx - w.w / 2, w.cy - w.h / 2, w.cx + w.w / 2, w.cy + w.h / 2])].filter(Boolean), X0 = Math.min(...boxes.map((b) => b[0])), X1 = Math.max(...boxes.map((b) => b[2])), Y0 = Math.min(...boxes.map((b) => b[1])), Y1 = Math.max(...boxes.map((b) => b[3])), w = X1 - X0, h = Y1 - Y0;
      let sx = 1, sy = 1, u, left, top;      // u: inches per picture dot; left, top: where the picture's corner sits on the sign
      if (old) { const q = (S._hit || {})["item" + n]; sx = old.sx || 1; sy = old.sy || 1; u = old.size / (old.box[2] - old.box[0]); left = q[0] - old.box[0] * u * sx; top = q[3] + old.box[1] * u * sy; }
      else {
        const first = S.items.length === 1 && S.items[0].auto && S.items[0].text === "THE AMARIO FAMILY" || !S.items.length;
        if (first) {      // nothing designed yet: the picture is the whole sign, letters only, sized to fit
          S.items = []; S.cut = true; S._cutSeen = true; S.paint = "none"; S.stand = "none"; S.spacing = S.thick = 0; S.join = r.one; const long = Math.max(S.W, S.H, 12), k = Math.min(long / w, 46 / h); S.W = Math.max(4, Math.round(w * k * 1.04 * 2) / 2); S.H = Math.max(3, Math.round(h * k * 1.04 * 2) / 2);
        }
        const m = first ? 0.96 : 0.6; u = Math.min(S.W * m / w, S.H * m / h); left = S.W / 2 - (X0 + w / 2) * u; top = S.H / 2 + (Y0 + h / 2) * u;
      }
      const place = (b) => ({ x: left + (b[0] + b[2]) / 2 * u * sx, y: top - (b[1] + b[3]) / 2 * u * sy, size: (b[2] - b[0]) * u, sx, sy }), add = [];
      if (r.art) add.push({ type: "img", imp: true, name: r.name || (old && old.name) || "Imported sign", blob: r.blob, art: r.art, box: r.box, thumb: r.thumb, ed: r.ed, ...place(r.box) });
      for (const b of r.bits) { const t = document.createElement("canvas"); t.width = 80; t.height = Math.max(1, Math.round(80 * b.art.height / b.art.width)); const x = t.getContext("2d"); x.drawImage(b.art, 0, 0, 80, t.height); add.push({ type: "img", imp: true, name: "Piece of the sign", art: b.art, box: [0, 0, b.art.width, b.art.height], thumb: t.toDataURL(), ed: b.ed, ...place(b.box) }); }
      if (old) S.items.splice(n, 1, ...add); else S.items.push(...add);
      for (const q of r.words) S.items.push({ type: "text", text: q.text, font: q.font, grow: q.grow, alts: q.alts, size: q.px * 100 * u * Math.sqrt(sx * sy), x: left + q.cx * u * sx, y: top - q.cy * u * sy, auto: false });
      if (r.words.length) { S.sel = S.items.length - 1; if (S.cut) S.join = true; } else if (S.sel >= S.items.length) S.sel = 0;
      S._hit = null; S._maps = null; rerenderControls(); setView("arrange"); rebuild(false);
    } catch (err) { busy(""); status(err.message || "Couldn't open that picture.", true); }
  }
  function traceItem(it) {
    const c = document.createElement("canvas"); c.width = it.gw; c.height = it.gh;
    const x = c.getContext("2d"), im = x.createImageData(it.gw, it.gh), d = im.data;
    for (let p = 0; p < it.gray.length; p++) { const on = it.inv ? it.gray[p] > 1 - it.thr : it.gray[p] < it.thr; d[p * 4 + 3] = on ? 255 : 0; }
    x.putImageData(im, 0, 0);
    it.art = c;
  }
  function render() {
    const isSign = S.kind === "sign", f = S.form;
    el.innerHTML = `<div class="carve">
      <div class="carve-stage">
        <div class="viewer" id="dz-view">
          <canvas id="dz-arrange" class="arrange" hidden></canvas>
          <div class="vbar" id="dz-vbar" hidden></div>
          <div class="viewer-busy" id="dz-busy" hidden><div class="busy-box"><span id="dz-busy-t"></span><div class="pbar" id="dz-pbar"><i></i></div><div class="ppct" id="dz-ppct"></div></div></div>
          <div class="view-tabs"><button type="button" class="on" data-view="3d">3D view</button><button type="button" data-view="arrange">Arrange</button></div>
          <div class="viewer-tools"><span class="pill" id="dz-hint">Drag to rotate · scroll or pinch to zoom</span><span class="pill"><button type="button" id="dz-reset">Reset</button></span></div>
        </div>
      </div>
      <div class="panel">
        <div id="dz-controls" style="display:grid;gap:22px">${isSign ? panelSign() : panelBoard()}</div>
        <div class="summary" id="dz-summary"></div>
        <div class="status" id="dz-status"></div>
        <div>
          <h3><i id="dz-sendn">${isSign && S.cut ? 7 : 6}</i>Send it to us</h3>
          <div style="display:grid;gap:12px">
            <div class="row2"><label class="fld">Name *<input id="dz-name" autocomplete="name" value="${esc(f.name)}"></label><label class="fld">Phone<input id="dz-phone" type="tel" autocomplete="tel" value="${esc(f.phone)}"></label></div>
            <div class="row2"><label class="fld">Email *<input id="dz-email" type="email" autocomplete="email" value="${esc(f.email)}"></label><label class="fld">How many?<input id="dz-qty" type="number" min="1" step="1" value="${esc(f.qty)}"></label></div>
            <label class="fld">Notes (optional)<textarea id="dz-notes" placeholder="${isSign ? "Hanging hardware, deadline, colors…" : "Feet, finger grips, a gift deadline…"}">${esc(f.notes)}</textarea></label>
            <button class="btn" type="button" id="dz-send">Send my design <span class="arr">→</span></button>
            <p class="form-note muted" id="dz-note" style="font-size:13px">We'll email you back with a price and timeline. A 3D file of your design, a picture and the layout are attached for us automatically.</p>
          </div>
        </div>
      </div>
    </div>`;
    wire();
  }
  function rerenderControls() { const c = $("dz-controls"); if (!c) return; c.innerHTML = S.kind === "sign" ? panelSign() : panelBoard(); wireControls(); }
  function wireControls() {
    const c = $("dz-controls"); Site.numberBoxes(c); Site.addSliders(c, ["dz-w", "dz-h"]);
    const num = (id, key, lo, hi) => { const i = $(id); if (i) i.addEventListener("change", () => { let v = parseFloat(i.value); if (!(v >= lo)) v = lo; v = Math.min(hi, v); i.value = v; if (S.kind === "sign") { const q = v / S[key]; for (const it of S.items) it[key === "W" ? "x" : "y"] *= q; if (q < 1) for (const it of S.items) it.size *= q; } S[key] = v; rebuild(false); }); };
    if (S.kind === "sign") { num("dz-w", "W", 4, 96); num("dz-h", "H", 3, 48); } else { num("dz-w", "W", 6, 36); num("dz-h", "H", 5, 24); }
    const d = $("dz-depth"); if (d) d.addEventListener("input", () => { S.depth = parseFloat(d.value); $("dz-depth-o").textContent = inch(S.depth); later(); });
    const sn = $("dz-sendn"); if (sn && S.kind === "sign") sn.textContent = S.cut ? 7 : 6;
    for (const [id, key] of [["dz-bh", "barH"], ["dz-fd", "footD"]]) { const i = $(id); if (i) i.addEventListener("input", () => { S[key] = parseFloat(i.value); $(id + "-o").textContent = inch(S[key]); later(60); }); }
    for (const [id, key] of [["dz-sp", "spacing"], ["dz-th", "thick"]]) { const i = $(id); if (i) i.addEventListener("input", () => { S[key] = parseFloat(i.value); $(id + "-o").textContent = Math.round(S[key] * 100) + "%"; later(60); }); }
    if (S._hit) summary();
    const addT = $("dz-add-text");
    if (addT) addT.addEventListener("click", () => {
      if (S.kind === "sign") {      // under what is already there, at a third of its size
        const o = selText(), sz = o ? o.size * 0.4 : S.H * 0.3, low = Object.values(S._hit || {}).reduce((a, r) => Math.min(a, r[1]), S.H); if (o) o.auto = false;
        S.items.push({ type: "text", text: "YOUR TEXT", font: o ? o.font : "classic", size: sz, x: S.W / 2, y: o ? Math.max(S.H * 0.16, low - sz * 0.85) : S.H / 2, auto: !S.items.length }); S.sel = S.items.length - 1;
        rerenderControls(); rebuild(true); const i = el.querySelector(`[data-i="${S.sel}"] [data-f="text"]`); if (i) { i.focus(); i.select(); } return;
      }
      const n = S.items.filter((i) => i.type === "text").length;
      S.items.push({ type: "text", text: n ? "Est. 2026" : "The Amarios", font: n ? "classic" : "script", size: Math.round(Math.min(S.W, S.H) * (n ? 0.06 : 0.12) * 20) / 20, x: S.W / 2, y: S.H * Math.max(0.15, 0.3 - n * 0.1) });
      rerenderControls(); rebuild(true);
    });
    const addS = $("dz-add-shape");
    if (addS) addS.addEventListener("click", async () => {
      const box = $("dz-shapes"); if (!box.hidden) { box.hidden = true; addS.setAttribute("aria-expanded", "false"); return; } addS.disabled = true; addS.textContent = "Loading shapes…";
      try { await Site.loadScript("shapes.js"); await window.CarveShapes.ready(); if (!box.isConnected) return; box.hidden = false; addS.setAttribute("aria-expanded", "true"); window.CarveShapes.picker(box, addShape); } catch (err) { status("The shapes couldn't load. Please try again.", true); } finally { addS.disabled = false; addS.textContent = "+ Add a shape"; }
    });
    const addP = $("dz-add-pic");
    if (addP) addP.addEventListener("click", () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => addPicture(i.files[0]); i.click(); });
    const addG = $("dz-add-sign"); if (addG) addG.addEventListener("click", () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => importSign(i.files[0]); i.click(); });
    c.querySelectorAll("[data-imp]").forEach((b) => b.addEventListener("click", () => importSign(null, +b.dataset.imp)));
    c.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => { const it = S.items[+b.dataset.copy]; S.items.push({ ...it, blob: null, x: Math.min(S.W, it.x + S.W * 0.06), y: Math.max(0, it.y - S.H * 0.06) }); rerenderControls(); setView("arrange"); rebuild(true); }));
    const moreF = $("dz-more-fonts"); if (moreF) moreF.addEventListener("click", async () => { moreF.disabled = true; moreF.textContent = "Loading…"; try { await (await signTool()).load(); S._more = true; } catch { status("The lettering couldn't load. Please try again.", true); } rerenderControls(); });
    c.querySelectorAll(".item-text input").forEach((i) => i.addEventListener("focus", () => { S.sel = +i.parentNode.dataset.i; const t = selText(), w = $("dz-font-for"); if (w) w.querySelector("span").textContent = t.text || "your text"; c.querySelectorAll('[data-g="font"]').forEach((q) => q.classList.toggle("on", q.dataset.k === t.font)); }));
    c.querySelectorAll(".item-card, .item-text").forEach((card) => {
      const it = S.items[+card.dataset.i];
      card.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener(inp.type === "range" || inp.tagName === "INPUT" ? "input" : "change", () => {
        const f = inp.dataset.f;
        it[f] = inp.type === "range" ? parseFloat(inp.value) : inp.value; if (card.classList.contains("item-text") && $("dz-font-for")) $("dz-font-for").querySelector("span").textContent = it.text || "your text";
        const o = card.querySelector(`[data-o="${f}"]`); if (o) o.textContent = f === "thr" || f === "sx" || f === "sy" ? Math.round(it[f] * 100) + "%" : inch(it[f]);
        if (f === "thr") traceItem(it);
        later(f === "text" ? 140 : 60);
      }));
    });
    c.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { removeEl("item" + b.dataset.del); rerenderControls(); rebuild(true); }));
    c.querySelectorAll("[data-iinv]").forEach((b) => b.addEventListener("click", () => { const it = S.items[+b.dataset.iinv]; it.inv = b.dataset.v === "1"; traceItem(it); rerenderControls(); rebuild(true); }));
  }
  function addShape(name, g, thumb) {
    const art = window.CarveShapes.art(g), k = Math.min(S.W * 0.6 / art.width, S.H * 0.6 / art.height); S.items.push({ type: "img", name, g: true, art, thumb, size: Math.round(art.width * k * 20) / 20, x: S.W / 2, y: S.H / 2 });
    const open = $("dz-shapes"), keep = open; rerenderControls(); const now = $("dz-shapes"); if (now && keep) { now.replaceWith(keep); $("dz-add-shape").setAttribute("aria-expanded", "true"); } rebuild(true); if (view !== "arrange") setView("arrange");
  }
  function wire() {
    wireControls();
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip[data-g]"); if (!b) return;
      const g = b.dataset.g, k = b.dataset.k;
      let redraw = true, keep = true;
      if (g === "font") { const t = selText(); if (t) t.font = k; }
      else if (g === "style" || g === "paint" || g === "wood" || g === "wood2" || g === "wood3" || g === "pattern" || g === "mount") S[g] = k;
      else if (g === "shape") { S.shape = k; keep = false; if (S.kind === "board" && k === "round") { S.H = S.W = Math.max(S.W, S.H); } }
      else if (g === "border") S.border = k === "1";
      else if (g === "join") S.join = k === "1";
      else if (g === "stand") { S.stand = k; keep = false; }
      else if (g === "cut") {
        S.cut = k === "1"; if (!S.cut) { if (S.T < 0.5) S.T = 0.75; S.depth = Math.min(S.depth, S.T - 0.125); } S._hit = null; S._maps = null; keep = false;
        if (S.cut && !S._cutSeen) { S._cutSeen = true; S.paint = "none"; }     // bare wood to start; paint covers the whole letter here
        setView(view);
      }
      else if (g === "groove") S.groove = k === "1";
      else if (g === "T") { S.T = parseFloat(k); if (S.kind === "sign" && !S.cut) S.depth = Math.min(S.depth, S.T - 0.125); keep = false; }
      else redraw = false;
      if (!redraw) return;
      rerenderControls();
      if (g === "mount") { summary(); return; }
      rebuild(keep);
    });
    $("dz-reset").addEventListener("click", () => { if (view === "arrange") { S.items.forEach((it) => { if (it.type === "img") it.sx = it.sy = 1; }); if (S.kind === "sign") { const t = S.items.find((i) => i.type === "text"); if (t && S.items.length === 1) t.auto = true; } rerenderControls(); rebuild(true); } else rebuild(false); });
    el.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
    arrangeEvents();
    for (const [id, key] of [["dz-name", "name"], ["dz-email", "email"], ["dz-phone", "phone"], ["dz-qty", "qty"], ["dz-notes", "notes"]]) $(id).addEventListener("input", (e) => { S.form[key] = e.target.value; });
    $("dz-send").addEventListener("click", send);
  }

  window.Designers = {
    async mount(container, kind) {
      el = container; S = STATES[kind] || STATES.sign;
      await Site.loadThree();
      if (el !== container) return;
      initGL();
      render();
      attachViewer();
      busy("Loading lettering and the 3D view…", null);
      rebuild(false);
    },
    unmount() { ro && ro.disconnect(); ro = null; el = null; job++; },
    _state: () => S, _step: stepFile,
  };
})();
