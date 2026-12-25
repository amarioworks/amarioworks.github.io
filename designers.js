/* AMARIOWORKS sign & cutting-board designers: design it, see it in 3D, send it by email. */
(function () {
  const Site = window.Site, esc = Site.esc;
  const THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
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
      kind: "sign", W: 24, H: 8, T: 0.75, shape: "rounded", font: "classic", style: "engrave", paint: "black", border: true, depth: 0.15,
      wood: "walnut", mount: "Indoors",
      lines: [{ text: "THE AMARIO FAMILY", size: "L" }, { text: "EST. 2026", size: "S" }, { text: "", size: "S" }],
      logo: null, logoName: "", logoPos: "left",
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

  function loadScript(src) {
    return new Promise((ok, fail) => {
      if ([...document.scripts].some((s) => s.src === src)) return ok();
      const s = document.createElement("script"); s.src = src; s.crossOrigin = "anonymous";
      s.onload = ok; s.onerror = () => fail(new Error("Couldn't load " + src.split("/").pop()));
      document.head.appendChild(s);
    });
  }
  let fontsReady = null;
  function loadFonts() {
    if (!fontsReady) {
      if (![...document.querySelectorAll("link")].some((l) => l.href === FONT_CSS)) {
        const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l);
      }
      fontsReady = Promise.race([
        Promise.all(Object.values(FONTS).map((f) => document.fonts.load(`${f.w} 60px ${f.css}`).catch(() => null))),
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
  // move/scale a text box by the customer's drag and size slider, keeping its centre on the board
  function placeBox(bx, by, bw, bh) {
    const sc = S.textScale || 1, off = S.textOff || [0, 0];
    const cx = Math.min(S.W, Math.max(0, bx + bw / 2 + off[0])), cy = Math.min(S.H, Math.max(0, by + bh / 2 + off[1]));
    return [cx - bw * sc / 2, cy - bh * sc / 2, bw * sc, bh * sc];
  }

  /* ---------- build the two maps: height (white = top of board) and colour ---------- */
  function signMaps(omit) {
    const { W, H } = S, k = Math.min(80, 2400 / Math.max(W, H));
    const hm = inchCanvas(W, H, k), cm = inchCanvas(W, H, k);
    const out = outline(S.shape, W, H), shp = canvasPath(out);
    const margin = S.border ? Math.min(W, H) * 0.12 + 0.3 : Math.min(W, H) * 0.08 + 0.2;
    // colour: wood everywhere
    cm.x.save(); cm.x.setTransform(1, 0, 0, 1, 0, 0); grainRect(cm.x, 0, 0, cm.cv.width, cm.cv.height, WOODS[S.wood].color, 11, k / 40); cm.x.restore();
    hm.x.fillStyle = "#fff"; hm.x.fillRect(0, 0, W, H);
    const paint = PAINTS[S.paint].color;
    // text box (leave room for a logo)
    let bx = margin, by = margin, bw = W - 2 * margin, bh = (S.shape === "arch" ? H * 0.72 : H) - 2 * margin;
    if (S.shape === "oval") { bx = W * 0.17; bw = W * 0.66; by = H * 0.2; bh = H * 0.6; }
    let logoBox = null;
    if (S.logo) {
      if (S.logoPos === "left" && bw > bh * 1.6) { logoBox = [bx, by, bh, bh]; bx += bh * 1.1; bw -= bh * 1.1; }
      else { const lh = bh * 0.45; logoBox = [bx + bw / 2 - lh / 2, by + bh - lh, lh, lh]; bh -= lh * 1.1; }
    }
    if (logoBox) {
      const o = S.logoOff || [0, 0], sc = S.logoScale || 1, cx = logoBox[0] + logoBox[2] / 2 + o[0], cy = logoBox[1] + logoBox[3] / 2 + o[1];
      const fit = Math.min(logoBox[2] / S.logo.width, logoBox[3] / S.logo.height), lw = S.logo.width * fit * sc * (S.logoSX || 1), lh = S.logo.height * fit * sc * (S.logoSY || 1);
      logoBox = [cx - lw / 2, cy - lh / 2, lw, lh];
    }
    [bx, by, bw, bh] = placeBox(bx, by, bw, bh);
    const hit = { logo: logoBox ? [logoBox[0], logoBox[1], logoBox[0] + logoBox[2], logoBox[1] + logoBox[3]] : null, text: null };
    if (!omit) S._hit = hit;
    const keepText = omit !== "text", keepLogo = omit !== "logo";
    const drawLogo = (x, color) => {
      if (!logoBox || !keepLogo) return;
      const [lx, ly, lw, lh] = logoBox, im = S.logo, dw = lw, dh = lh;
      // the logo canvas is black art on transparent: tint it
      const t = document.createElement("canvas"); t.width = im.width; t.height = im.height;
      const tx = t.getContext("2d"); tx.drawImage(im, 0, 0); tx.globalCompositeOperation = "source-in"; tx.fillStyle = color; tx.fillRect(0, 0, t.width, t.height);
      x.save(); x.translate(lx + (lw - dw) / 2, ly + (lh - dh) / 2 + dh); x.scale(1, -1); x.drawImage(t, 0, 0, dw, dh); x.restore();
    };
    if (S.style === "engrave") {
      // letters cut in; optional border groove
      if (S.border) {
        const ring = canvasPath(outline(S.shape, W, H, Math.min(W, H) * 0.07 + 0.15));
        hm.x.lineWidth = Math.max(0.12, Math.min(W, H) * 0.018); hm.x.strokeStyle = "#000"; hm.x.stroke(ring);
        cm.x.lineWidth = hm.x.lineWidth; cm.x.strokeStyle = paint || "rgba(40,22,12,.55)"; cm.x.stroke(ring);
      }
      if (keepText) hit.text = drawLines(hm.x, S.lines, S.font, bx, by, bw, bh, "#000"); drawLogo(hm.x, "#000");
      if (keepText) drawLines(cm.x, S.lines, S.font, bx, by, bw, bh, paint || "rgba(40,22,12,.6)"); drawLogo(cm.x, paint || "rgba(40,22,12,.6)");
    } else {
      // raised: the field is lowered, letters and frame stay at the top
      const field = canvasPath(outline(S.shape, W, H, S.border ? Math.min(W, H) * 0.07 + 0.15 : 0.0001));
      hm.x.fillStyle = "#000"; hm.x.fill(field);
      if (paint) { cm.x.fillStyle = paint; cm.x.globalAlpha = 0.92; cm.x.fill(field); cm.x.globalAlpha = 1; }
      else { cm.x.fillStyle = "rgba(0,0,0,.18)"; cm.x.fill(field); }
      if (keepText) hit.text = drawLines(hm.x, S.lines, S.font, bx, by, bw, bh, "#fff"); drawLogo(hm.x, "#fff");
      // letters keep the bare wood colour on top
      const wood = document.createElement("canvas"); wood.width = cm.cv.width; wood.height = cm.cv.height;
      const wx = wood.getContext("2d"); grainRect(wx, 0, 0, wood.width, wood.height, WOODS[S.wood].color, 11, k / 40);
      const mask = inchCanvas(W, H, k); if (keepText) drawLines(mask.x, S.lines, S.font, bx, by, bw, bh, "#000"); drawLogo(mask.x, "#000");
      wx.globalCompositeOperation = "destination-in"; wx.drawImage(mask.cv, 0, 0);
      cm.x.save(); cm.x.setTransform(1, 0, 0, 1, 0, 0); cm.x.drawImage(wood, 0, 0); cm.x.restore();
    }
    return { hm, cm, out, shp, maxD: S.depth, soften: S.style === "engrave" ? 2 : 1 };
  }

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
    const maxD = S.groove ? 0.18 : 0.1;
    if (S.groove) {
      const g = canvasPath(outline(S.shape, W, H, Math.min(0.85, Math.min(W, H) * 0.08)));
      hm.x.lineWidth = 0.42; hm.x.lineCap = "round"; hm.x.strokeStyle = "#000"; hm.x.stroke(g);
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
        drawLines(cm.x, line, it.font, ...box, burn);
      } else if (it.art) {
        const w = it.size * (it.sx || 1), h = it.size * it.art.height / it.art.width * (it.sy || 1), r = [it.x - w / 2, it.y - h / 2, it.x + w / 2, it.y + h / 2];
        for (const [x, col] of [[hm.x, gray], [cm.x, burn]]) {
          const t = document.createElement("canvas"); t.width = it.art.width; t.height = it.art.height;
          const tx = t.getContext("2d"); tx.drawImage(it.art, 0, 0); tx.globalCompositeOperation = "source-in"; tx.fillStyle = col; tx.fillRect(0, 0, t.width, t.height);
          x.save(); x.translate(r[0], r[3]); x.scale(1, -1); x.drawImage(t, 0, 0, w, h); x.restore();
        }
        hit[key] = r;
      }
    });
    if (!omit) S._hit = hit;
    return { hm, cm, out, shp, maxD, soften: 2 };
  }

  /* ---------- grid + mesh ---------- */
  function boxBlur(a, nx, ny, r) {
    if (r < 1) return a;
    const t = new Float32Array(a.length), o = new Float32Array(a.length), w = 2 * r + 1;
    for (let j = 0; j < ny; j++) { const row = j * nx; let s = 0; for (let k = -r; k <= r; k++) s += a[row + Math.min(nx - 1, Math.max(0, k))]; for (let i = 0; i < nx; i++) { t[row + i] = s / w; s += a[row + Math.min(nx - 1, i + r + 1)] - a[row + Math.max(0, i - r)]; } }
    for (let i = 0; i < nx; i++) { let s = 0; for (let k = -r; k <= r; k++) s += t[Math.min(ny - 1, Math.max(0, k)) * nx + i]; for (let j = 0; j < ny; j++) { o[j * nx + i] = s / w; s += t[Math.min(ny - 1, j + r + 1) * nx + i] - t[Math.max(0, j - r) * nx + i]; } }
    return o;
  }
  function sampleGrid(maps) {
    const { W, H } = S, N = 420, dx = Math.max(W, H) / (N - 1);
    const nx = Math.round(W / dx) + 1, ny = Math.round(H / dx) + 1, n = nx * ny;
    const cv = document.createElement("canvas"); cv.width = nx; cv.height = ny;
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high"; x.drawImage(maps.hm.cv, 0, 0, nx, ny);
    const d = x.getImageData(0, 0, nx, ny).data;
    let h = new Float32Array(n);
    for (let j = 0; j < ny; j++) { const src = (ny - 1 - j) * nx; for (let i = 0; i < nx; i++) h[j * nx + i] = d[(src + i) * 4] / 255; }
    for (let p = 0; p < maps.soften; p++) h = boxBlur(h, nx, ny, 1);
    // inside the outline?
    const m = document.createElement("canvas"); m.width = nx; m.height = ny;
    const mx = m.getContext("2d", { willReadFrequently: true }); mx.setTransform((nx - 1) / W, 0, 0, -(ny - 1) / H, 0.5, ny - 0.5);
    mx.fillStyle = "#fff"; mx.fill(maps.shp);
    const md = mx.getImageData(0, 0, nx, ny).data, inside = new Uint8Array(n);
    for (let j = 0; j < ny; j++) { const src = (ny - 1 - j) * nx; for (let i = 0; i < nx; i++) inside[j * nx + i] = md[(src + i) * 4] > 127 ? 1 : 0; }
    const Z = new Float32Array(n);
    for (let k = 0; k < n; k++) Z[k] = (Math.min(1, h[k]) - 1) * maps.maxD;
    return { Z, inside, nx, ny, dx: W / (nx - 1) };
  }

  function initGL() {
    if (R3.r) return;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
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
    cam.position.set(tgt.x + dist * Math.sin(ph) * Math.cos(th), tgt.y + dist * Math.sin(ph) * Math.sin(th), tgt.z + dist * Math.cos(ph));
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
      if (pts.size === 1) { R3.th -= (e.clientX - px) * 0.008; R3.ph = Math.min(1.45, Math.max(0.02, R3.ph - (e.clientY - py) * 0.008)); draw(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { R3.dist *= pinch / d; draw(); } pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
    view.addEventListener("wheel", (e) => { e.preventDefault(); R3.dist = Math.min(R3.maxD || 400, Math.max(R3.minD || 1, R3.dist * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
  }
  function clearObj(k) { if (R3[k]) { R3.sc.remove(R3[k]); R3[k].geometry.dispose(); R3[k] = null; } }
  function build(maps, keepView) {
    const g = sampleGrid(maps), { Z, inside, nx, ny, dx } = g, { W, H, T } = S;
    // top surface: only cells fully inside the outline
    const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; pos[k * 3] = i * dx; pos[k * 3 + 1] = j * dx; pos[k * 3 + 2] = Z[k]; uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = j / (ny - 1); }
    const idx = []; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, d = a + nx + 1, e = a + nx; if (inside[a] && inside[b] && inside[d] && inside[e]) idx.push(a, b, d, a, d, e); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    if (R3.top.map) R3.top.map.dispose();
    const tex = new THREE.CanvasTexture(maps.cm.cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    R3.top.map = tex; R3.top.needsUpdate = true;
    clearObj("topMesh"); R3.topMesh = new THREE.Mesh(geo, R3.top); R3.sc.add(R3.topMesh);
    // body: the outline extruded, with an open middle so cuts in the top stay visible
    const shape = tracePath(new THREE.Shape(), maps.out, true);
    shape.holes.push(tracePath(new THREE.Path(), outline(S.shape, W, H, Math.min(0.3, Math.min(W, H) * 0.04)), true));
    const edgeLow = S.kind === "sign" && S.style === "raised" && !S.border;   // field runs out to the edge
    const body = new THREE.ExtrudeGeometry(shape, { depth: T - 0.012 - (edgeLow ? maps.maxD : 0), bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 64 });
    body.translate(0, 0, -T);
    R3.side.color.set(WOODS[S.kind === "board" && S.pattern !== "solid" ? S.wood : S.wood].color).convertSRGBToLinear();
    clearObj("body"); R3.body = new THREE.Mesh(body, R3.side); R3.sc.add(R3.body);
    R3.tgt.set(W / 2, H / 2, -T / 2);
    const fit = Math.max(W / Math.min(1, R3.cam.aspect || 1), H) * 1.85;
    R3.minD = fit * 0.2; R3.maxD = fit * 3;
    if (!keepView) { R3.dist = fit; R3.th = -Math.PI / 2.1; R3.ph = 0.55; }
    draw();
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
      const cv = R3.r.domElement, out = document.createElement("canvas"); out.width = cv.width; out.height = cv.height;
      const x = out.getContext("2d"); x.fillStyle = Site.stageColor(); x.fillRect(0, 0, out.width, out.height); x.drawImage(cv, 0, 0);
      out.toBlob(res, "image/jpeg", 0.9);
    });
  }
  // black & white cut artwork (black = cut) at about 100 px per inch, for tracing in Aspire / VCarve
  function artworkPng() {
    return new Promise((res) => {
      const m = S._maps, src = m.hm.cv, k = 100 / m.hm.k, cv = document.createElement("canvas");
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
  function mockupPng() { return new Promise((res) => { const cv = document.createElement("canvas"); drawMockup(cv, Math.min(60, 2000 / Math.max(S.W, S.H)), false); cv.toBlob(res, "image/png"); }); }

  /* ---------- arrange view: drag and resize text, logo and pictures ---------- */
  let view = "3d", drag = null, arrScale = 1;
  const keys = () => Object.keys(S._hit || {}).filter((k) => S._hit[k]);
  const labelFor = (k) => k === "text" ? "text" : k === "logo" ? "logo" : (S.items[+k.slice(4)] || {}).type === "img" ? "picture" : "text";
  const isPic = (k) => k === "logo" || (k.startsWith("item") && (S.items[+k.slice(4)] || {}).type === "img");
  const clampS = (v) => Math.min(5, Math.max(0.2, v));
  function removeEl(k) {
    if (k === "text") S.lines.forEach((l) => (l.text = ""));
    else if (k === "logo") { S.logo = null; S.logoBlob = null; S.logoName = ""; S.logoOff = [0, 0]; S.logoScale = 1; S.logoSX = S.logoSY = 1; }
    else S.items.splice(+k.slice(4), 1);
  }
  function applyMove(k, dx, dy, f, fx = 1, fy = 1) {
    if (k === "logo") { S.logoSX = clampS((S.logoSX || 1) * fx); S.logoSY = clampS((S.logoSY || 1) * fy); }
    else if (k !== "text") { const it = S.items[+k.slice(4)]; if (it && it.type === "img") { it.sx = clampS((it.sx || 1) * fx); it.sy = clampS((it.sy || 1) * fy); } }
    if (k === "text") { const o = S.textOff || [0, 0]; S.textOff = [o[0] + dx, o[1] + dy]; S.textScale = Math.min(3, Math.max(0.2, (S.textScale || 1) * f)); }
    else if (k === "logo") { const o = S.logoOff || [0, 0]; S.logoOff = [o[0] + dx, o[1] + dy]; S.logoScale = Math.min(4, Math.max(0.2, (S.logoScale || 1) * f)); }
    else { const it = S.items[+k.slice(4)]; if (!it) return; it.x = Math.min(S.W, Math.max(0, it.x + dx)); it.y = Math.min(S.H, Math.max(0, it.y + dy)); it.size = Math.min(it.type === "img" ? S.W : Math.min(S.W, S.H) * 0.7, Math.max(0.25, it.size * f)); }
  }
  function drawArrange() {
    const cv = $("dz-arrange"), box = $("dz-view"); if (!cv || !box || !S._maps) return;
    cv.hidden = view !== "arrange";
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
    $("dz-hint").textContent = v === "3d" ? "Drag to rotate · scroll or pinch to zoom" : "Drag to move · corner resizes · side bars stretch a picture · × deletes";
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
      if (f.mode === "del") { removeEl(f.k); rerenderControls(); rebuild(true); return; }
      cv.setPointerCapture(e.pointerId);
      // one quick redraw without this element, then the drag just slides a picture of it around
      const full = S._maps, base = S.kind === "sign" ? signMaps(f.k) : boardMaps(f.k);
      const w = full.cm.cv.width, h = full.cm.cv.height, sprite = document.createElement("canvas"); sprite.width = w; sprite.height = h;
      const sx = sprite.getContext("2d"); sx.drawImage(full.cm.cv, 0, 0);
      const a = sx.getImageData(0, 0, w, h), bd = base.cm.cv.getContext("2d").getImageData(0, 0, w, h).data, ad = a.data;
      for (let p = 0; p < ad.length; p += 4) { const d = Math.abs(ad[p] - bd[p]) + Math.abs(ad[p + 1] - bd[p + 1]) + Math.abs(ad[p + 2] - bd[p + 2]); ad[p + 3] = d < 6 ? 0 : 255; }
      sx.putImageData(a, 0, 0);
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
      applyMove(d.k, d.dx, d.dy, d.fac, d.fx, d.fy);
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
    if (S.kind === "sign" && !S.lines.some((l) => l.text.trim()) && !S.logo) { say("Add some text or a logo first.", true); return; }
    const btn = $("dz-send"); btn.disabled = true; btn.textContent = "Preparing files…";
    busy("Preparing your design to send…", 40); await frame();
    try {
      const [preview, art, mock] = await Promise.all([snapshot(), artworkPng(), mockupPng()]);
      const tag = S.kind === "sign" ? "sign" : "cutting-board";
      const files = [{ blob: preview, name: `${tag}-3d-preview.jpg` }, { blob: mock, name: `${tag}-layout.png` }, { blob: art, name: `${tag}-cut-artwork.png` }];
      if (S.kind === "sign" && S.logoBlob) files.push({ blob: S.logoBlob, name: "customer-logo.jpg" });
      if (S.kind === "board") S.items.filter((i) => i.type === "img").slice(0, 4).forEach((i, n) => files.push({ blob: i.blob, name: `customer-picture-${n + 1}.jpg` }));
      const common = { Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Quantity: f.qty, Notes: f.notes.trim(), "Files attached": files.map((x) => x.name).join(", ") };
      let fields, subject;
      if (S.kind === "sign") {
        fields = {
          "Project type": "Sign / engraving (designed online)", ...common,
          Text: S.lines.filter((l) => l.text.trim()).map((l) => `${l.text} (${LINE_SIZES[l.size].label.toLowerCase()})`).join(" / "),
          Font: FONTS[S.font].label, "Text placement": S._hit && S._hit.text ? `centre at ${inch((S._hit.text[0] + S._hit.text[2]) / 2)} from left, ${inch((S._hit.text[1] + S._hit.text[3]) / 2)} from bottom (see layout)` : "—", Size: `${inch(S.W)} × ${inch(S.H)}`, Shape: SHAPE_NAMES.sign[S.shape],
          Style: S.style === "engrave" ? "Engraved (letters cut in)" : "Raised letters", Paint: PAINTS[S.paint].label,
          Border: S.border ? "Yes" : "No", Depth: inch(S.depth), Wood: WOODS[S.wood].label, "Hangs": S.mount, Logo: S.logo ? `Yes (${S.logoPos})` : "No",
        };
        subject = `New sign request: ${inch(S.W)} × ${inch(S.H)} ${WOODS[S.wood].label} sign from ${f.name.trim()}`;
      } else {
        fields = {
          "Project type": "Cutting board (designed online)", ...common,
          Size: `${inch(S.W)} × ${inch(S.H)} × ${inch(S.T)} thick`, Shape: SHAPE_NAMES.board[S.shape], Pattern: PATTERNS[S.pattern],
          Woods: S.pattern === "solid" ? WOODS[S.wood].label : [S.wood, S.wood2, S.pattern === "stripes" ? S.wood3 : null].filter(Boolean).map((w) => WOODS[w].label).join(", "),
          "Juice groove": S.groove ? "Yes" : "No",
          Engraving: S.items.length ? S.items.map((it) => it.type === "text" ? `Text "${it.text}" (${FONTS[it.font].label}, ${inch(it.size)} tall)` : `Picture ${it.name} (${inch(it.size)} wide)`).map((t, n) => `${n + 1}. ${t} at ${inch(S.items[n].x)} from left, ${inch(S.items[n].y)} from bottom`).join(" | ") : "None",
        };
        subject = `New cutting board request: ${inch(S.W)} × ${inch(S.H)} ${PATTERNS[S.pattern].toLowerCase()} from ${f.name.trim()}`;
      }
      btn.textContent = "Sending…";
      Site.sendOrder({ subject, fields, files, thanks: tag });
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
    const rows = S.kind === "sign"
      ? [["Size", `${inch(S.W)} × ${inch(S.H)}`], ["Wood", WOODS[S.wood].label], ["Letters", `${S.style === "engrave" ? "Engraved" : "Raised"}, ${inch(S.depth)} deep`], ["Paint", PAINTS[S.paint].label]]
      : [["Size", `${inch(S.W)} × ${inch(S.H)} × ${inch(S.T)}`], ["Pattern", PATTERNS[S.pattern]], ["Juice groove", S.groove ? "Yes" : "No"], ["Engraving", S.items.length ? `${S.items.filter((i) => i.type === "text").length} text, ${S.items.filter((i) => i.type === "img").length} picture` : "None"]];
    s.innerHTML = rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
  }
  function panelSign() {
    return `
      <div><h3><i>1</i>Your text</h3>
        <div style="display:grid;gap:10px">${S.lines.map((l, n) => `
          <div class="line-row"><input class="dz-in" data-line="${n}" value="${esc(l.text)}" placeholder="Line ${n + 1}${n ? " (optional)" : ""}" maxlength="40">
          <select class="dz-in" data-lsize="${n}">${Object.entries(LINE_SIZES).map(([k, v]) => `<option value="${k}"${k === l.size ? " selected" : ""}>${v.label}</option>`).join("")}</select></div>`).join("")}</div>
      </div>
      <div><h3><i>2</i>Lettering</h3>
        <div class="chips">${Object.entries(FONTS).map(([k, v]) => chip("font", k, v.label, k === S.font, "", `font-family:${v.css.replace(/"/g, "'")};font-weight:${v.w};font-size:${k === "script" ? 20 : 15}px`)).join("")}</div>
      </div>
      <div><h3><i>3</i>Size &amp; shape</h3>
        <div class="row2"><label class="fld">Width (inches)<input id="dz-w" type="number" min="4" max="96" step="0.5" value="${S.W}"></label><label class="fld">Height (inches)<input id="dz-h" type="number" min="3" max="48" step="0.5" value="${S.H}"></label></div>
        <div class="chips" style="margin-top:12px">${Object.entries(SHAPE_NAMES.sign).map(([k, v]) => chip("shape", k, v, k === S.shape)).join("")}</div>
      </div>
      <div><h3><i>4</i>Carving style</h3>
        <div class="chips">${chip("style", "engrave", "Engraved letters", S.style === "engrave")}${chip("style", "raised", "Raised letters", S.style === "raised")}</div>
        <div class="chips" style="margin-top:10px">${chip("border", "1", "With border", S.border)}${chip("border", "0", "No border", !S.border)}</div>
        <div class="adj-label" style="margin:14px 0 8px">Paint ${S.style === "engrave" ? "inside the letters" : "on the background"}</div>
        <div class="chips">${Object.entries(PAINTS).map(([k, v]) => chip("paint", k, v.label, k === S.paint, v.color ? `<span class="swatch" style="background:${v.color}"></span>` : "")).join("")}</div>
        <label class="range" style="margin-top:14px"><span>Text size</span><output id="dz-ts-o">${Math.round((S.textScale || 1) * 100)}%</output><input type="range" id="dz-ts" min="0.4" max="1.6" step="0.05" value="${S.textScale || 1}"></label>
        <p class="adj-hint" style="margin:6px 0 0">Tip: switch the preview to <b>Arrange</b> and drag your text${S.kind === "sign" ? " or logo" : ""} anywhere on the ${S.kind === "sign" ? "sign" : "board"}.</p>
        <label class="range" style="margin-top:14px"><span>Carving depth</span><output id="dz-depth-o">${inch(S.depth)}</output><input type="range" id="dz-depth" min="0.05" max="0.5" step="0.01" value="${S.depth}"></label>
      </div>
      <div><h3><i>5</i>Wood &amp; finish</h3>
        <div class="chips">${SIGN_WOODS.map((w) => chip("wood", w, WOODS[w].label, w === S.wood, sw(w))).join("")}</div>
        <div class="chips" style="margin-top:10px">${chip("mount", "Indoors", "Indoors", S.mount === "Indoors")}${chip("mount", "Outdoors", "Outdoors (weatherproof finish)", S.mount === "Outdoors")}</div>
      </div>
      <div><h3><i>6</i>Logo or picture (optional)</h3>
        <div class="drop" id="dz-logo" role="button" tabindex="0">${S.logo ? `<b>✓ ${esc(S.logoName)}</b> · tap to change` : `<b>Add a logo</b> or simple drawing<small>Black on white works best. We'll carve the dark parts.</small>`}</div>
        ${S.logo ? `<div class="chips" style="margin-top:10px">${chip("logoPos", "left", "Logo on the left", S.logoPos === "left")}${chip("logoPos", "top", "Logo on top", S.logoPos === "top")}${chip("logoDel", "1", "Remove logo", false)}</div>` : ""}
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
        <div id="dz-items" style="display:grid;gap:12px">${S.items.map(itemCard).join("") || `<p class="adj-hint" style="margin:0">Add names, dates, a message or a picture to engrave. Pictures are traced into a clean line drawing.</p>`}</div>
        <div class="chips" style="margin-top:12px"><button type="button" class="btn ghost small" id="dz-add-text">+ Add text</button><button type="button" class="btn ghost small" id="dz-add-pic">+ Add a picture</button></div>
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
        <label class="range"><span>Width</span><output data-o="size">${inch(it.size)}</output><input type="range" data-f="size" min="1" max="${S.W}" step="0.1" value="${it.size}"></label>
        <div class="row2"><label class="range"><span>Stretch wide</span><output data-o="sx">${Math.round((it.sx || 1) * 100)}%</output><input type="range" data-f="sx" min="0.3" max="3" step="0.05" value="${it.sx || 1}"></label>
        <label class="range"><span>Stretch tall</span><output data-o="sy">${Math.round((it.sy || 1) * 100)}%</output><input type="range" data-f="sy" min="0.3" max="3" step="0.05" value="${it.sy || 1}"></label></div>
        <label class="range"><span>Trace detail</span><output data-o="thr">${Math.round(it.thr * 100)}%</output><input type="range" data-f="thr" min="0.1" max="0.9" step="0.01" value="${it.thr}"></label>
        <div class="chips">${`<button type="button" class="chip${it.inv ? "" : " on"}" data-iinv="${n}" data-v="0">Engrave dark parts</button><button type="button" class="chip${it.inv ? " on" : ""}" data-iinv="${n}" data-v="1">Engrave light parts</button>`}</div>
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
      busy("Putting it on your board…", 85); await frame();
      rerenderControls(); rebuild(true);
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
          <h3><i>${isSign ? 7 : 6}</i>Send it to us</h3>
          <div style="display:grid;gap:12px">
            <div class="row2"><label class="fld">Name *<input id="dz-name" autocomplete="name" value="${esc(f.name)}"></label><label class="fld">Phone<input id="dz-phone" type="tel" autocomplete="tel" value="${esc(f.phone)}"></label></div>
            <div class="row2"><label class="fld">Email *<input id="dz-email" type="email" autocomplete="email" value="${esc(f.email)}"></label><label class="fld">How many?<input id="dz-qty" type="number" min="1" step="1" value="${esc(f.qty)}"></label></div>
            <label class="fld">Notes (optional)<textarea id="dz-notes" placeholder="${isSign ? "Hanging hardware, deadline, colors…" : "Feet, finger grips, a gift deadline…"}">${esc(f.notes)}</textarea></label>
            <button class="btn" type="button" id="dz-send">Send my design <span class="arr">→</span></button>
            <p class="form-note muted" id="dz-note" style="font-size:13px">We'll email you back with a price and timeline. Your 3D preview and layout are attached for us automatically.</p>
          </div>
        </div>
      </div>
    </div>`;
    wire();
  }
  function rerenderControls() { const c = $("dz-controls"); if (!c) return; c.innerHTML = S.kind === "sign" ? panelSign() : panelBoard(); wireControls(); }
  function wireControls() {
    const c = $("dz-controls");
    c.querySelectorAll("[data-line]").forEach((i) => i.addEventListener("input", () => { S.lines[+i.dataset.line].text = i.value; later(); }));
    c.querySelectorAll("[data-lsize]").forEach((i) => i.addEventListener("change", () => { S.lines[+i.dataset.lsize].size = i.value; later(10); }));
    const num = (id, key, lo, hi) => { const i = $(id); if (i) i.addEventListener("change", () => { let v = parseFloat(i.value); if (!(v >= lo)) v = lo; v = Math.min(hi, v); i.value = v; S[key] = v; rebuild(false); }); };
    if (S.kind === "sign") { num("dz-w", "W", 4, 96); num("dz-h", "H", 3, 48); } else { num("dz-w", "W", 6, 36); num("dz-h", "H", 5, 24); }
    const d = $("dz-depth"); if (d) d.addEventListener("input", () => { S.depth = parseFloat(d.value); $("dz-depth-o").textContent = inch(S.depth); later(); });
    const t = $("dz-text"); if (t) t.addEventListener("input", () => { S.text = t.value; later(); });
    const ts = $("dz-ts"); if (ts) ts.addEventListener("input", () => { S.textScale = parseFloat(ts.value); $("dz-ts-o").textContent = Math.round(S.textScale * 100) + "%"; later(60); });
    const addT = $("dz-add-text");
    if (addT) addT.addEventListener("click", () => {
      const n = S.items.filter((i) => i.type === "text").length;
      S.items.push({ type: "text", text: n ? "Est. 2026" : "The Amarios", font: n ? "classic" : "script", size: Math.round(Math.min(S.W, S.H) * (n ? 0.06 : 0.12) * 20) / 20, x: S.W / 2, y: S.H * Math.max(0.15, 0.3 - n * 0.1) });
      rerenderControls(); rebuild(true);
    });
    const addP = $("dz-add-pic");
    if (addP) addP.addEventListener("click", () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => addPicture(i.files[0]); i.click(); });
    c.querySelectorAll(".item-card").forEach((card) => {
      const it = S.items[+card.dataset.i];
      card.querySelectorAll("[data-f]").forEach((inp) => inp.addEventListener(inp.type === "range" || inp.tagName === "INPUT" ? "input" : "change", () => {
        const f = inp.dataset.f;
        it[f] = inp.type === "range" ? parseFloat(inp.value) : inp.value;
        const o = card.querySelector(`[data-o="${f}"]`); if (o) o.textContent = f === "thr" || f === "sx" || f === "sy" ? Math.round(it[f] * 100) + "%" : inch(it[f]);
        if (f === "thr") traceItem(it);
        later(f === "text" ? 140 : 60);
      }));
    });
    c.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { S.items.splice(+b.dataset.del, 1); rerenderControls(); rebuild(true); }));
    c.querySelectorAll("[data-iinv]").forEach((b) => b.addEventListener("click", () => { const it = S.items[+b.dataset.iinv]; it.inv = b.dataset.v === "1"; traceItem(it); rerenderControls(); rebuild(true); }));
    const logo = $("dz-logo");
    if (logo) {
      const pick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => openLogo(i.files[0]); i.click(); };
      logo.addEventListener("click", pick);
      logo.addEventListener("dragover", (e) => { e.preventDefault(); logo.classList.add("over"); });
      logo.addEventListener("dragleave", () => logo.classList.remove("over"));
      logo.addEventListener("drop", (e) => { e.preventDefault(); logo.classList.remove("over"); openLogo(e.dataTransfer.files[0]); });
    }
  }
  async function openLogo(file) {
    if (!file) return;
    try {
      busy("Adding your logo…", 20); await frame();
      const { blob, canvas } = await Site.shrinkImage(file, 900, 0.9);
      busy("Tracing your logo…", 60); await frame();
      // turn it into black art on transparent (dark parts = carved)
      const x = canvas.getContext("2d"), im = x.getImageData(0, 0, canvas.width, canvas.height), d = im.data;
      let sum = 0; for (let p = 0; p < d.length; p += 4) sum += 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
      const thr = Math.min(170, sum / (d.length / 4) * 0.85);
      for (let p = 0; p < d.length; p += 4) { const v = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]; d[p] = d[p + 1] = d[p + 2] = 0; d[p + 3] = v < thr ? 255 : 0; }
      x.putImageData(im, 0, 0);
      S.logo = canvas; S.logoBlob = blob; S.logoName = file.name;
      busy("Putting it on your sign…", 85); await frame();
      rerenderControls(); rebuild(true);
    } catch (err) { busy(""); status(err.message || "Couldn't open that picture.", true); }
  }
  function wire() {
    wireControls();
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip[data-g]"); if (!b) return;
      const g = b.dataset.g, k = b.dataset.k;
      let redraw = true, keep = true;
      if (g === "textPos" || g === "logoPos") { S.textOff = [0, 0]; S.logoOff = [0, 0]; }
      if (g === "font" || g === "style" || g === "paint" || g === "wood" || g === "wood2" || g === "wood3" || g === "pattern" || g === "textPos" || g === "mount" || g === "logoPos") S[g] = k;
      else if (g === "shape") { S.shape = k; keep = false; if (S.kind === "board" && k === "round") { S.H = S.W = Math.max(S.W, S.H); } }
      else if (g === "border") S.border = k === "1";
      else if (g === "groove") S.groove = k === "1";
      else if (g === "T") { S.T = parseFloat(k); keep = false; }
      else if (g === "logoDel") { S.logo = null; S.logoBlob = null; S.logoName = ""; }
      else redraw = false;
      if (!redraw) return;
      rerenderControls();
      if (g === "mount") { summary(); return; }
      rebuild(keep);
    });
    $("dz-reset").addEventListener("click", () => { if (view === "arrange") { S.textOff = [0, 0]; S.logoOff = [0, 0]; S.textScale = 1; S.logoScale = 1; rerenderControls(); rebuild(true); } else rebuild(false); });
    el.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
    arrangeEvents();
    for (const [id, key] of [["dz-name", "name"], ["dz-email", "email"], ["dz-phone", "phone"], ["dz-qty", "qty"], ["dz-notes", "notes"]]) $(id).addEventListener("input", (e) => { S.form[key] = e.target.value; });
    $("dz-send").addEventListener("click", send);
  }

  window.Designers = {
    async mount(container, kind) {
      el = container; S = STATES[kind] || STATES.sign;
      try { await loadScript(THREE_URL); }
      catch (err) { el.innerHTML = `<div class="empty-state">The 3D viewer couldn't load. Check your connection and refresh the page.</div>`; return; }
      if (el !== container) return;
      initGL();
      render();
      attachViewer();
      busy("Loading lettering and the 3D view…", null);
      rebuild(false);
    },
    unmount() { ro && ro.disconnect(); ro = null; el = null; job++; },
    _state: () => S,
  };
})();
