/* Import a sign: turns a photo of a sign into a cut shape, and lets the customer fix it, take parts out, and change its words in matching lettering. */
(function () {
  const LIST = "lobster:Lobster:400|lobster-two:Lobster Two:700|pacifico:Pacifico:400|grand-hotel:Grand Hotel:400|kaushan-script:Kaushan:400|yellowtail:Yellowtail:400|sacramento:Sacramento:400|dancing-script:Dancing:700|satisfy:Satisfy:400|cookie:Cookie:400|playball:Playball:400|oleo-script:Oleo:400|oleo-script-swash-caps:Oleo Swash:400|leckerli-one:Leckerli:400|courgette:Courgette:400|norican:Norican:400|niconne:Niconne:400|damion:Damion:400|merienda:Merienda:700|berkshire-swash:Berkshire:400|rochester:Rochester:400|engagement:Engagement:400|lily-script-one:Lily:400|arizonia:Arizonia:400|tangerine:Tangerine:700|allura:Allura:400|alex-brush:Alex Brush:400|pinyon-script:Pinyon:400|parisienne:Parisienne:400|mr-dafoe:Dafoe:400|marck-script:Marck:400|great-vibes:Great Vibes:400|molle:Molle:400|sofia:Sofia:400|galada:Galada:400|redressed:Redressed:400|kristi:Kristi:400|euphoria-script:Euphoria:400|petit-formal-script:Petit Formal:400|seaweed-script:Seaweed:400|montez:Montez:400|sonsie-one:Sonsie:400|wendy-one:Wendy:400|montserrat:Montserrat:700|poppins:Poppins:700|anton:Anton:400|fredoka:Fredoka:600|bebas-neue:Bebas:400|oswald:Oswald:600|abril-fatface:Abril:400|playfair-display:Playfair:700|alfa-slab-one:Alfa Slab:400|roboto-slab:Roboto Slab:700|cinzel:Cinzel:700|rye:Rye:400|special-elite:Typewriter:400";
  const FONTS = {}; for (const row of LIST.split("|")) { const [file, label, w] = row.split(":"); FONTS["x-" + file] = { label, css: `"aw-${file}", cursive`, w: 400, file, more: true, real: w }; }
  const ready = new Map(), V = (document.querySelector('script[src*="site.js"]') || { src: "" }).src.split("?")[1] || "";
  function load(keys) {      // each lettering file is about 20 KB and is fetched only when it is needed
    return Promise.all((keys || Object.keys(FONTS)).filter((k) => FONTS[k]).map((k) => {
      if (!ready.has(k)) { const face = new FontFace("aw-" + FONTS[k].file, `url(vendor/fonts/${FONTS[k].file}.woff2?${V})`); ready.set(k, face.load().then((f) => { document.fonts.add(f); return true; }).catch(() => { ready.delete(k); return false; })); }
      return ready.get(k);
    }));
  }

  /* ---------- telling the sign from its background, by color ---------- */
  const lin = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), cb = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 0.13793;
  const lab = (r, g, b) => { const R = lin[r & 255], G = lin[g & 255], B = lin[b & 255], x = cb((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = cb(0.2126 * R + 0.7152 * G + 0.0722 * B), z = cb((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089); return [116 * y - 16, 1100 * (x - y), 440 * (y - z)]; };      // color counts for more than brightness, so shadows don't fool it
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const shades = (c, from, to) => { const o = []; for (let s = from; s >= to; s -= 0.06) o.push(c.map((v) => Math.max(0, Math.round(v * s)))); return o; };
  function guess(cv) {      // a first try: what the picture's edge looks like is background, shadows of it too, the rest is the sign
    const w = 180, h = Math.max(8, Math.round(180 * cv.height / cv.width)), t = document.createElement("canvas"); t.width = w; t.height = h; const x = t.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(cv, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, n = w * h, P = Array.from({ length: n }, (_, i) => lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])), C = [P[0].slice()], K = 7;
    while (C.length < K) { let far = 0, fd = -1; for (let i = 0; i < n; i += 3) { const v = Math.min(...C.map((c) => dist(c, P[i]))); if (v > fd) { fd = v; far = i; } } if (fd < 6) break; C.push(P[far].slice()); }
    const own = new Uint8Array(n); let sum;
    for (let r = 0; r < 12; r++) { sum = C.map(() => [0, 0, 0, 0, 0, 0, 0]); for (let i = 0; i < n; i++) { let b = 0, bd = 1e9; for (let c = 0; c < C.length; c++) { const v = dist(C[c], P[i]); if (v < bd) { bd = v; b = c; } } own[i] = b; const s = sum[b]; s[0]++; for (let q = 0; q < 3; q++) { s[1 + q] += P[i][q]; s[4 + q] += d[i * 4 + q]; } } C.forEach((c, k) => { if (sum[k][0]) for (let q = 0; q < 3; q++) c[q] = sum[k][1 + q] / sum[k][0]; }); }
    const edge = C.map(() => 0); let ne = 0; for (let i = 0; i < n; i++) { const a = i % w, b = (i / w) | 0; if (a < 2 || b < 2 || a >= w - 2 || b >= h - 2) { edge[own[i]]++; ne++; } }
    const G = C.map((c, k) => ({ c, n: sum[k][0] / n, edge: edge[k] / ne, rgb: sum[k].slice(4).map((v) => Math.round(v / (sum[k][0] || 1))) })).filter((g) => g.n), bg = G.slice().sort((a, b) => b.edge - a.edge)[0], back = G.filter((g) => g === bg || g.edge > 0.12), rest = G.filter((g) => !back.includes(g));
    const line = shades(bg.rgb, 1, 0.12).map((c) => lab(...c)), off = (g) => Math.min(...line.map((l) => dist(l, g.c))), tinted = rest.filter((g) => off(g) > 14 && g.n > 0.003), neg = back.map((g) => g.rgb); let pos;
    if (tinted.reduce((a, g) => a + g.n, 0) > 0.02) {      // in-between colors along the sign's edge don't count as the sign, or it would come out too fat
      const top = tinted.slice().sort((p, q) => q.n - p.n)[0], mix = (g) => g !== top && g.n < top.n * 0.6 && back.concat(rest.filter((r) => !tinted.includes(r))).some((r) => { let best = 1e9, at = 0; for (let t = 0.05; t < 1; t += 0.05) { const v = dist(lab(...r.rgb.map((c, i) => Math.round(c + (top.rgb[i] - c) * t))), g.c); if (v < best) { best = v; at = t; } } return best < 14 && at < 0.8; });
      pos = tinted.filter((g) => !mix(g)).map((g) => g.rgb); const low = rest.filter((g) => !tinted.includes(g)); if (low.length) neg.push(...shades(bg.rgb, 0.94, Math.max(0.1, Math.min(...low.map((g) => (g.rgb[0] + g.rgb[1] + g.rgb[2]) / (bg.rgb[0] + bg.rgb[1] + bg.rgb[2] + 1)))))); }
    else { const far = rest.filter((g) => g.n > 0.01).sort((a, b) => dist(b.c, bg.c) - dist(a.c, bg.c)); pos = far.length ? [far[0].rgb] : [[20, 20, 20]]; for (const g of far.slice(1)) if (g.n > 0.03 && far[0]) (dist(g.c, far[0].c) < dist(g.c, bg.c) * 0.6 ? pos : neg).push(g.rgb); }
    return { pos, neg };
  }
  function blur(a, w, h, r) {      // two passes of a box blur
    if (r < 0.5) return a; const R = Math.max(1, Math.round(r)); let s = a;
    for (let k = 0; k < 2; k++) { const t = new Float32Array(s.length), o = new Float32Array(s.length), n = 2 * R + 1; for (let y = 0; y < h; y++) { let v = 0; const q = y * w; for (let i = -R; i <= R; i++) v += s[q + Math.min(w - 1, Math.max(0, i))]; for (let x = 0; x < w; x++) { t[q + x] = v / n; v += s[q + Math.min(w - 1, x + R + 1)] - s[q + Math.max(0, x - R)]; } } for (let x = 0; x < w; x++) { let v = 0; for (let i = -R; i <= R; i++) v += t[Math.min(h - 1, Math.max(0, i)) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = v / n; v += t[Math.min(h - 1, y + R + 1) * w + x] - t[Math.max(0, y - R) * w + x]; } } s = o; }
    return s;
  }
  function blobs(a, w, h, on) {      // connected areas: their label per pixel and their sizes
    const id = new Int32Array(w * h), size = [0], st = new Int32Array(w * h);
    for (let s = 0; s < id.length; s++) { if (id[s] || (a[s] > 0.5) !== on) continue; const me = size.length; let n = 0, c = 0; st[n++] = s; id[s] = me; while (n) { const p = st[--n], x = p % w; c++; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < id.length && !id[q] && (a[q] > 0.5) === on) { id[q] = me; st[n++] = q; } } size.push(c); }
    return { id, size };
  }

  // E: one picture being worked on. seeds: colors that are sign / not sign; paint: brush strokes on top; words, bits: what was taken out
  function segment(E) {
    const n = E.w * E.h; let a = new Float32Array(n);
    if (E.base) a.set(E.base);
    else {
      const d = E.rgb, P = E.seeds.pos.map((c) => lab(...c)), N = E.seeds.neg.map((c) => lab(...c)), memo = new Float32Array(1 << 18).fill(-1);
      for (let i = 0; i < n; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], k = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2; let v = memo[k]; if (v < 0) { const c = lab(r & 252 | 2, g & 252 | 2, b & 252 | 2); let p = 1e9, q = 1e9; for (const s of P) p = Math.min(p, dist(s, c)); for (const s of N) q = Math.min(q, dist(s, c)); v = memo[k] = Math.max(0, Math.min(1, 0.5 + 1.4 * (q - p) / (q + p + 0.01))); } a[i] = v; }
    }
    const soft = blur(a, E.w, E.h, E.smooth), cut = 0.5 - E.fat * 0.4; a = soft === a ? a.slice() : soft; for (let i = 0; i < n; i++) a[i] = Math.max(0, Math.min(1, 0.5 + (a[i] - cut) * (E.smooth > 2 ? 2.6 : 1.8)));
    if (!E.base) {      // drop specks, close pinholes
      const A = blobs(a, E.w, E.h, true), top = Math.max(...A.size.reduce((m, v) => [Math.max(m[0], v)], [0])), lim = Math.max(n * 0.00012, top * 0.004); for (let i = 0; i < n; i++) if (A.id[i] && A.size[A.id[i]] < lim) a[i] = 0;
      const B = blobs(a, E.w, E.h, false), hole = Math.max(12, n * 0.00005); for (let i = 0; i < n; i++) if (B.id[i] && B.size[B.id[i]] < hole) a[i] = 1;
    }
    for (let i = 0; i < n; i++) { const p = E.paint[i]; if (p) a[i] = p > 128 ? Math.max(a[i], (p - 128) / 127) : Math.min(a[i], 1 - p / 127); }
    E.mask = a;
  }
  const boxOf = (a, w, h) => { let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : [Math.max(0, x0 - 2), Math.max(0, y0 - 2), Math.min(w, x1 + 3), Math.min(h, y1 + 3)]; };
  function artOf(a, w, [x0, y0, x1, y1]) { const c = document.createElement("canvas"); c.width = x1 - x0; c.height = y1 - y0; const x = c.getContext("2d"), im = x.createImageData(c.width, c.height); for (let y = y0; y < y1; y++) for (let q = x0; q < x1; q++) im.data[((y - y0) * c.width + q - x0) * 4 + 3] = a[y * w + q] * 255; x.putImageData(im, 0, 0); return c; }

  /* ---------- lettering that looks like the picture's ---------- */
  const scratch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const fontOf = (k, all) => { const f = all[k]; return `${f.w} 100px ${f.css}`; };
  function ink(text, k, all, grow = 0) { scratch.font = fontOf(k, all); const m = scratch.measureText(text), l = -m.actualBoundingBoxLeft - grow, r = m.actualBoundingBoxRight + grow, t = m.actualBoundingBoxAscent + grow, b = -m.actualBoundingBoxDescent - grow; return { l, t, b, w: r - l, h: t - b }; }
  function raster(text, k, all, grow, W, H) { const i = ink(text, k, all, grow), c = scratch; c.canvas.width = W; c.canvas.height = H; c.setTransform(W / i.w, 0, 0, H / i.h, -i.l * W / i.w, i.t * H / i.h); c.font = fontOf(k, all); c.lineJoin = "round"; c.fillText(text, 0, 0); if (grow > 0) { c.lineWidth = grow * 2; c.strokeText(text, 0, 0); } c.setTransform(1, 0, 0, 1, 0, 0); const d = c.getImageData(0, 0, W, H).data, a = new Float32Array(W * H); for (let p = 0; p < a.length; p++) a[p] = d[p * 4 + 3] / 255; return a; }
  const stroke = (a, w, h) => { let area = 0, rim = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = a[y * w + x] > 0.5; if (v) area++; if (x && v !== a[y * w + x - 1] > 0.5) rim++; if (y && v !== a[(y - 1) * w + x] > 0.5) rim++; } return 2 * area / Math.max(1, rim * 0.785); };
  async function match(a, w, h, text, all) {      // a: the old word cut out of the picture; tries it in every lettering and ranks them by how well the two overlap
    await load(); const ar = w / h, W = Math.round(Math.min(260, Math.max(90, 90 * ar))), H = Math.round(Math.min(160, Math.max(50, W / ar))), c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(artOf(a, w, [0, 0, w, h]), 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, M = new Float32Array(W * H).map((_, i) => d[i * 4 + 3] / 255), soft = blur(M, W, H, 1.6), thick = stroke(a, w, h), out = [];
    for (const k of Object.keys(all)) {
      if (all[k].more && !document.fonts.check(fontOf(k, all), text)) continue;
      const i = ink(text, k, all); if (!(i.w > 1 && i.h > 1)) continue; const px = Math.sqrt(w * h / (i.w * i.h)), W2 = Math.round(i.w), H2 = Math.round(i.h), own = stroke(raster(text, k, all, 0, W2, H2), W2, H2), grow = Math.max(0, Math.min(6, (thick / px - own) / 2)), b = blur(raster(text, k, all, grow, W, H), W, H, 1.6);
      let lo = 0, hi = 0; for (let p = 0; p < b.length; p++) { lo += Math.min(b[p], soft[p]); hi += Math.max(b[p], soft[p]); } const q = (i.w / i.h) / ar, late = Math.max(0, own - thick / px) / own;
      out.push({ k, grow: Math.round(grow * 10) / 10, score: lo / hi * Math.min(q, 1 / q) ** 0.6 * (1 - late * 0.5) * (1 - grow * 0.07), px });
    }
    return out.sort((p, q) => q.score - p.score);
  }

  /* ---------- the editor ---------- */
  const CSS = `.is{position:fixed;inset:0;z-index:400;background:var(--paper);color:var(--ink);display:grid;grid-template-rows:auto minmax(0,1fr) auto;font:14px var(--sans)}
.is-top{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--line)}.is-top b{font-size:15px;white-space:nowrap}.is-top .btn{white-space:nowrap}@media(max-width:480px){.is-top b{display:none}}.is-top div{display:flex;gap:8px}
.is-view{position:relative;overflow:hidden;background:var(--tint)}.is-view canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.is-zoom{position:absolute;right:10px;top:10px;display:grid;gap:6px}.is-zoom button{width:40px;height:40px;border-radius:12px;border:1px solid var(--line-2);background:var(--card);color:var(--ink);font:600 18px var(--sans);cursor:pointer}
.is-busy{position:absolute;inset:0;display:grid;place-items:center;background:rgba(var(--paper-rgb),.7);font-weight:600}.is-busy[hidden]{display:none}
.is-bot{border-top:1px solid var(--line);background:var(--card);padding:12px 14px calc(12px + env(safe-area-inset-bottom));display:grid;gap:10px;max-height:52vh;overflow:auto}.is-bot>*{max-width:900px;width:100%;margin:0 auto}
.is-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}.is-tabs .chip{white-space:nowrap;flex:none}.is-hint{margin:0;color:var(--ink-2);line-height:1.45}.is-row{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.is-row>label{flex:1 1 150px}
.is-fonts{display:flex;gap:8px;overflow-x:auto;padding:3px}.is-fonts button{flex:none;border:1px solid var(--line-2);background:var(--paper);color:var(--ink);border-radius:12px;padding:6px 14px;font-size:26px;line-height:1.35;cursor:pointer;text-transform:none}.is-fonts button.on{outline:2px solid var(--accent)}`;
  const TOOLS = { pick: ["1. Pick the sign", "Orange is what gets cut. If something is wrong, choose what it should be and tap it in the picture."], erase: ["Erase", "Rub out anything that shouldn't be cut."], add: ["Add wood", "Paint in missing wood, or join two pieces."], word: ["Change words", "Draw a loop around the word you want to change."], part: ["Take out a part", "Draw a loop around a part. It becomes its own piece you can move, resize, copy or delete."] };

  function open({ canvas, blob, name, ed, all }) {      // resolves to null (cancelled) or everything the design needs
    return new Promise((done) => {
      if (!document.getElementById("is-css")) { const s = document.createElement("style"); s.id = "is-css"; s.textContent = CSS; document.head.appendChild(s); }
      let E = ed;
      if (E) E = { ...E, paint: E.paint.slice(), seeds: { pos: E.seeds.pos.slice(), neg: E.seeds.neg.slice() }, words: [], bits: [] };
      else { const k = Math.min(3, 1200 / Math.max(canvas.width, canvas.height)), c = document.createElement("canvas"); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(canvas, 0, 0, c.width, c.height); E = { w: c.width, h: c.height, pic: c, blob, name, rgb: x.getImageData(0, 0, c.width, c.height).data, seeds: guess(c), paint: new Uint8Array(c.width * c.height), smooth: 3, fat: 0, words: [], bits: [] }; }
      const box = document.createElement("div"); box.className = "is"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Import a sign");
      box.innerHTML = `<div class="is-top"><div><button type="button" class="btn ghost small" data-a="cancel">Cancel</button></div><b>Import a sign</b><div><button type="button" class="btn ghost small" data-a="undo" disabled>Undo</button><button type="button" class="btn small" data-a="done">Use it</button></div></div><div class="is-view"><canvas></canvas><div class="is-zoom"><button type="button" data-a="in" aria-label="Zoom in">+</button><button type="button" data-a="out" aria-label="Zoom out">−</button></div><div class="is-busy" hidden></div></div><div class="is-bot"><div class="is-tabs"></div><div class="is-body" style="display:grid;gap:10px"></div></div>`;
      document.body.appendChild(box); const old = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden";
      const q = (s) => box.querySelector(s), cv = q("canvas"), x = cv.getContext("2d"), undo = []; let tool = E.base ? "erase" : "pick", want = "pos", brush = Math.round(Math.max(E.w, E.h) / 40), zoom = 1, ox = 0, oy = 0, path = null, sel = null, tint = null, ask = null;
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), busy = (m) => { const b = q(".is-busy"); b.hidden = !m; b.textContent = m || ""; }, breathe = () => new Promise((r) => setTimeout(r, 40));
      const save = () => { undo.push({ seeds: { pos: E.seeds.pos.slice(), neg: E.seeds.neg.slice() }, paint: E.paint.slice(), smooth: E.smooth, fat: E.fat, words: E.words.slice(), bits: E.bits.slice() }); if (undo.length > 12) undo.shift(); q('[data-a="undo"]').disabled = false; };
      const redo = () => { segment(E); overlay(); draw(); };
      function overlay() { tint = document.createElement("canvas"); tint.width = E.w; tint.height = E.h; const c = tint.getContext("2d"), im = c.createImageData(E.w, E.h), d = im.data; for (let i = 0; i < E.mask.length; i++) { const m = E.mask[i], p = i * 4; d[p] = 246 + (208 - 246) * m; d[p + 1] = 243 + (100 - 243) * m; d[p + 2] = 238 + (38 - 238) * m; d[p + 3] = 150 + 45 * m; } c.putImageData(im, 0, 0); }
      const fit = () => { const r = cv.getBoundingClientRect(); return Math.min((r.width - 24) / E.w, (r.height - 24) / E.h); }, view = () => { const r = cv.getBoundingClientRect(), s = fit() * zoom; return { s, x: r.width / 2 - E.w * s / 2 + ox, y: r.height / 2 - E.h * s / 2 + oy }; };
      function draw() {
        const r = cv.getBoundingClientRect(), D = devicePixelRatio || 1; if (cv.width !== Math.round(r.width * D) || cv.height !== Math.round(r.height * D)) { cv.width = Math.round(r.width * D); cv.height = Math.round(r.height * D); }
        const v = view(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.setTransform(D * v.s, 0, 0, D * v.s, D * v.x, D * v.y); x.imageSmoothingQuality = "high"; if (E.pic) x.drawImage(E.pic, 0, 0); else { x.fillStyle = "#fff"; x.fillRect(0, 0, E.w, E.h); } if (tint) x.drawImage(tint, 0, 0);
        for (const b of E.bits) { x.globalAlpha = 0.85; x.drawImage(b.tint, b.box[0], b.box[1]); x.globalAlpha = 1; }
        for (const w of E.words) { x.save(); x.translate(w.cx, w.cy); const u = w.px, i = ink(w.text, w.font, all, w.grow); x.scale(u, u); x.translate(-i.l - i.w / 2, i.t - i.h / 2); x.font = fontOf(w.font, all); x.fillStyle = x.strokeStyle = "#1f6f8b"; x.lineJoin = "round"; x.fillText(w.text, 0, 0); if (w.grow) { x.lineWidth = w.grow * 2; x.strokeText(w.text, 0, 0); } x.restore(); }
        if (path && (tool === "word" || tool === "part")) { x.beginPath(); path.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); if (sel) x.closePath(); x.lineWidth = 2.5 / v.s; x.setLineDash([7 / v.s, 5 / v.s]); x.strokeStyle = "#1f6f8b"; x.stroke(); x.setLineDash([]); if (sel) { x.fillStyle = "rgba(31,111,139,.12)"; x.fill(); } }
      }
      function body() {
        q(".is-tabs").innerHTML = Object.entries(TOOLS).filter(([k]) => k !== "pick" || !E.base).map(([k, t]) => `<button type="button" class="chip${k === tool ? " on" : ""}" data-t="${k}">${t[0]}</button>`).join("");
        let h = `<p class="is-hint">${TOOLS[tool][1]}</p>`; const w = ask && ask.word;
        if (tool === "pick") h += `<div class="is-tabs"><button type="button" class="chip${want === "pos" ? " on" : ""}" data-w="pos">This is the sign</button><button type="button" class="chip${want === "neg" ? " on" : ""}" data-w="neg">Not the sign</button></div><div class="is-row"><label class="range"><span>Smooth the edges</span><output></output><input type="range" data-r="smooth" min="0" max="6" step="0.5" value="${E.smooth}"></label><label class="range"><span>Thinner / thicker</span><output></output><input type="range" data-r="fat" min="-1" max="1" step="0.05" value="${E.fat}"></label></div><p class="is-hint" style="font-size:12px">Please only import designs you have the right to use.</p>`;
        else if (tool === "erase" || tool === "add") h += `<label class="range"><span>Brush size</span><output></output><input type="range" data-r="brush" min="4" max="${Math.round(Math.max(E.w, E.h) / 8)}" step="1" value="${brush}"></label>`;
        else if (tool === "word" && w) h += `<div class="is-fonts">${w.best.map((m) => `<button type="button" data-f="${m.k}" class="${m.k === w.font ? "on" : ""}" style='font-family:${all[m.k].css};font-weight:${all[m.k].w}' aria-label="${all[m.k].label}">${esc(w.text)}</button>`).join("")}</div><p class="is-hint">Closest lettering first. Pick another if it fits better. You can move and resize it after you tap <b>Use it</b>, or loop another word now.</p>`;
        else if (tool === "word" && sel) h += `<div class="is-row"><label class="fld">What does it say now?<input class="dz-in" id="is-old" maxlength="40" autocomplete="off" placeholder="Happy"></label><label class="fld">Change it to<input class="dz-in" id="is-new" maxlength="60" autocomplete="off" placeholder="Merry"></label><button type="button" class="btn" data-a="match">Change it</button></div><p class="is-hint" id="is-err" style="font-size:12px">Type the old word exactly, with the same capitals, so the lettering can be matched.</p>`;
        else if (tool === "part" && sel) h += `<div class="is-row"><button type="button" class="btn" data-a="take">Make it its own piece</button><button type="button" class="btn ghost" data-a="wipe">Delete it</button></div>`;
        q(".is-body").innerHTML = h; draw();
      }
      const region = () => { const c = document.createElement("canvas"); c.width = E.w; c.height = E.h; const y = c.getContext("2d", { willReadFrequently: true }); y.beginPath(); sel.forEach(([a, b], i) => i ? y.lineTo(a, b) : y.moveTo(a, b)); y.closePath(); y.fill(); const d = y.getImageData(0, 0, E.w, E.h).data, a = new Float32Array(E.w * E.h); for (let i = 0; i < a.length; i++) a[i] = Math.min(E.mask[i], d[i * 4 + 3] / 255); return { a, d }; };
      const wipe = (d) => { for (let i = 0; i < E.paint.length; i++) if (d[i * 4 + 3] > 127) E.paint[i] = 127; };
      const crop = (a, [x0, y0, x1, y1]) => { const o = new Float32Array((x1 - x0) * (y1 - y0)); for (let y = y0; y < y1; y++) o.set(a.subarray(y * E.w + x0, y * E.w + x1), (y - y0) * (x1 - x0)); return o; };
      async function act(a) {
        if (a === "cancel") return close(null); if (a === "in" || a === "out") { zoom = Math.max(1, Math.min(8, zoom * (a === "in" ? 1.5 : 1 / 1.5))); if (zoom === 1) ox = oy = 0; return draw(); }
        if (a === "undo") { const u = undo.pop(); if (u) Object.assign(E, u); q('[data-a="undo"]').disabled = !undo.length; path = sel = ask = null; redo(); return body(); }
        if (a === "take" || a === "wipe") { const { a: m, d } = region(), b = boxOf(m, E.w, E.h); if (!b) return; save(); if (a === "take") { const c = crop(m, b), art = artOf(m, E.w, b), t = document.createElement("canvas"); t.width = art.width; t.height = art.height; const y = t.getContext("2d"); y.drawImage(art, 0, 0); y.globalCompositeOperation = "source-in"; y.fillStyle = "#1f6f8b"; y.fillRect(0, 0, t.width, t.height); E.bits.push({ art, box: b, a: c, tint: t }); } wipe(d); path = sel = null; redo(); return body(); }
        if (a === "match") {
          const was = q("#is-old").value.trim(), now = q("#is-new").value.trim(), err = (m) => { const e = q("#is-err"); e.textContent = m; e.style.color = "var(--err)"; }; if (!was || !now) return err("Fill in both boxes.");
          const { a: m, d } = region(), b = boxOf(m, E.w, E.h); if (!b) return err("There's no sign inside that loop. Draw it again around the word."); busy("Finding matching lettering…"); await breathe();
          const best = (await match(crop(m, b), b[2] - b[0], b[3] - b[1], was, all)).slice(0, 8); busy(""); if (!best.length) return err("The lettering couldn't load. Please try again."); save(); wipe(d);
          const base = (k) => { const i = ink(was, k.k, all, k.grow), u = k.px, foot = (b[1] + b[3]) / 2 + (i.h / 2 + i.b) * u, j = ink(now, k.k, all, k.grow), v = u * Math.max(0.45, Math.min(1, (b[2] - b[0]) * 1.05 / (j.w * u))); return { text: now, font: k.k, grow: k.grow, px: v, cx: (b[0] + b[2]) / 2, cy: foot - (j.b + j.h / 2) * v }; };      // same size (smaller if the new word is longer), sitting on the same line as the old word
          const word = { ...base(best[0]), best, base }; E.words.push(word); ask = { word }; path = sel = null; redo(); return body();
        }
        if (a === "done") {
          const all2 = E.mask.slice(), S = blobs(all2, E.w, E.h, true), top = S.size.reduce((m, v) => Math.max(m, v), 0); for (let i = 0; i < all2.length; i++) if (S.id[i] && S.size[S.id[i]] < top * 0.0015) all2[i] = 0;      // crumbs left by a loop or the eraser
          const b = boxOf(all2, E.w, E.h); if (!b && !E.words.length && !E.bits.length) { q(".is-hint").textContent = "Nothing is picked yet. Tap the sign in the picture first."; return; }
          const t = document.createElement("canvas"), src = E.pic || (b && artOf(all2, E.w, b)); if (src) { t.width = 120; t.height = Math.max(1, Math.round(120 * src.height / src.width)); const y = t.getContext("2d"); y.fillStyle = "#fff"; y.fillRect(0, 0, 120, t.height); y.drawImage(src, 0, 0, 120, t.height); }
          const words = E.words, bits = E.bits.map((p) => ({ art: p.art, box: p.box, ed: { w: p.art.width, h: p.art.height, base: p.a, seeds: { pos: [], neg: [] }, paint: new Uint8Array(p.a.length), smooth: 0, fat: 0 } })), one = b ? blobs(all2, E.w, E.h, true).size.length === 2 : false;
          close({ art: b && artOf(all2, E.w, b), box: b, one, words: words.map((w) => { const i = ink(w.text, w.font, all, w.grow); return { ...w, w: i.w * w.px, h: i.h * w.px, alts: w.best.map((m) => m.k) }; }), bits, blob: E.blob, name: E.name, thumb: src ? t.toDataURL("image/jpeg", 0.8) : "", ed: { ...E, words: [], bits: [], mask: null } });
        }
      }
      function close(v) { removeEventListener("resize", draw); removeEventListener("hashchange", bye); removeEventListener("keydown", key); document.documentElement.style.overflow = old; box.remove(); done(v); }
      const bye = () => close(null), key = (e) => { if (e.key === "Escape") close(null); };
      box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const s = b.dataset; if (s.a) act(s.a); else if (s.t) { tool = s.t; path = sel = ask = null; body(); } else if (s.w) { want = s.w; body(); } else if (s.f && ask) { const w = ask.word; Object.assign(w, w.base(w.best.find((m) => m.k === s.f))); body(); } });
      let slide = 0; const live = Site.live(() => box.isConnected && redo()); box.addEventListener("change", (e) => { if (e.target.dataset.r) slide = 0; }); box.addEventListener("input", (e) => { const r = e.target.dataset.r; if (!r) return; const v = parseFloat(e.target.value); if (r === "brush") { brush = v; return; } if (!slide) save(); slide = 1; E[r] = v; live(); });
      const pts = new Map(); let pinch = null, moved = false; const at = (e) => { const r = cv.getBoundingClientRect(), v = view(); return [(e.clientX - r.left - v.x) / v.s, (e.clientY - r.top - v.y) / v.s]; };
      function dab(p, q2) { const val = tool === "add" ? 255 : 127, R = brush / 2, n = Math.max(1, Math.ceil(Math.hypot(q2[0] - p[0], q2[1] - p[1]) / Math.max(1, R / 3))); for (let s = 0; s <= n; s++) { const cx = p[0] + (q2[0] - p[0]) * s / n, cy = p[1] + (q2[1] - p[1]) * s / n; for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(E.h - 1, cy + R); y++) for (let a = Math.max(0, Math.floor(cx - R)); a <= Math.min(E.w - 1, cx + R); a++) if ((a - cx) ** 2 + (y - cy) ** 2 <= R * R) { const i = y * E.w + a; E.paint[i] = val; E.mask[i] = val === 255 ? 1 : 0; } } const c = tint.getContext("2d"); c.save(); c.lineCap = "round"; c.lineWidth = brush; c.beginPath(); c.moveTo(...p); c.lineTo(q2[0] + 0.01, q2[1]); c.globalCompositeOperation = "destination-out"; c.stroke(); c.globalCompositeOperation = "source-over"; c.strokeStyle = tool === "add" ? "rgba(208,100,38,.76)" : "rgba(246,243,238,.6)"; c.globalAlpha = 1; c.stroke(); c.restore(); }
      cv.addEventListener("pointerdown", (e) => {
        e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* fine without it */ } pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ox, oy }; if (moved === "brush") { Object.assign(E, undo.pop()); redo(); q('[data-a="undo"]').disabled = !undo.length; } path = sel ? path : null; moved = false; return; }
        if (pts.size > 1) return; const p = at(e); if (tool === "erase" || tool === "add") { save(); moved = "brush"; path = [p]; dab(p, p); draw(); } else if (tool === "word" || tool === "part") { sel = null; ask = null; path = [p]; moved = "loop"; draw(); } else moved = "tap";
      });
      cv.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = cv.getBoundingClientRect(), z = Math.max(1, Math.min(8, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)), cx = pinch.m[0] - r.left - r.width / 2, cy = pinch.m[1] - r.top - r.height / 2; zoom = z; ox = z === 1 ? 0 : (pinch.ox - cx) * z / pinch.z + cx + m[0] - pinch.m[0]; oy = z === 1 ? 0 : (pinch.oy - cy) * z / pinch.z + cy + m[1] - pinch.m[1]; return draw(); }
        if (!moved || !path) return; const p = at(e); if (moved === "brush") { dab(path[path.length - 1], p); path = [p]; } else path.push(p); draw();
      });
      const up = (e) => {
        if (!pts.delete(e.pointerId)) return; if (pinch) { if (!pts.size) pinch = null; return; } const m = moved; moved = false;
        if (m === "brush") { path = null; redo(); } else if (m === "loop") { const xs = path.map((p) => p[0]), ys = path.map((p) => p[1]); if (path.length > 5 && Math.max(...xs) - Math.min(...xs) > 8 && Math.max(...ys) - Math.min(...ys) > 8) sel = path; else path = null; body(); }
        else if (m === "tap" && e.type === "pointerup") { const [a, b] = at(e).map(Math.floor); if (a < 0 || b < 0 || a >= E.w || b >= E.h) return; save(); const c = [0, 0, 0]; let n = 0; for (let y = Math.max(0, b - 2); y <= Math.min(E.h - 1, b + 2); y++) for (let g = Math.max(0, a - 2); g <= Math.min(E.w - 1, a + 2); g++) { n++; for (let k = 0; k < 3; k++) c[k] += E.rgb[(y * E.w + g) * 4 + k]; } const rgb = c.map((v) => Math.round(v / n)), l = lab(...rgb), other = want === "pos" ? "neg" : "pos", left = E.seeds[other].filter((s) => dist(lab(...s), l) > 7); E.seeds[want].push(rgb); if (left.length) E.seeds[other] = left; redo(); }
      };
      cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
      cv.addEventListener("wheel", (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), z = Math.max(1, Math.min(8, zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))), cx = e.clientX - r.left - r.width / 2, cy = e.clientY - r.top - r.height / 2; ox = z === 1 ? 0 : (ox - cx) * z / zoom + cx; oy = z === 1 ? 0 : (oy - cy) * z / zoom + cy; zoom = z; draw(); }, { passive: false });
      addEventListener("resize", draw); addEventListener("hashchange", bye); addEventListener("keydown", key); new ResizeObserver(() => box.isConnected && draw()).observe(q(".is-view"));
      busy("Finding the sign…"); body(); setTimeout(() => { segment(E); overlay(); busy(""); draw(); }, 40); box._E = () => E;
    });
  }
  window.ImportSign = { open, FONTS, load };
})();
