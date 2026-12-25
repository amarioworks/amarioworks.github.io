/* AMARIOWORKS carving designer: photo -> 3D relief preview -> order by email.
   Relief engine adapted from AMARIO PhotoCarve. AI depth: Depth Anything V2 Small (ONNX) running in the browser. */
(function () {
  const Site = window.Site, esc = Site.esc;
  const THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  const ORT_VER = "1.20.1";
  const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
  const MODEL_URL_DEFAULT = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx";
  const MODEL_CACHE = "amarioworks-models-v1";

  /* ---------- choices ---------- */
  const STYLES = {
    portrait: { label: "Portrait", src: "ai", curve: 1.15, flat: 0.45, fsize: 1.5, detail: 0.6, dsize: 0.2, bg: "floor", cut: 0.25, soft: 0.04, denoise: 2, soften: 1, lift: 0.12 },
    pet:      { label: "Pet", src: "ai", curve: 1.1, flat: 0.4, fsize: 1.5, detail: 1.0, dsize: 0.15, bg: "floor", cut: 0.25, soft: 0.05, denoise: 1, soften: 0, lift: 0.12 },
    scene:    { label: "Landscape / scene", src: "ai", curve: 0.9, flat: 0.55, fsize: 3, detail: 0.5, dsize: 0.3, bg: "keep", denoise: 2, soften: 1 },
    object:   { label: "Object", src: "ai", curve: 1.2, flat: 0.3, fsize: 2, detail: 0.4, dsize: 0.2, bg: "floor", cut: 0.3, soft: 0.03, denoise: 2, soften: 1, lift: 0.12 },
    logo:     { label: "Logo / text", src: "photo", curve: 1, flat: 0, fsize: 1, detail: 0, dsize: 0.2, bg: "keep", denoise: 0, soften: 2, invert: true },
  };
  const WOODS = {
    walnut:   { label: "Walnut", color: "#6b4630" },
    cherry:   { label: "Cherry", color: "#a1603b" },
    oak:      { label: "White oak", color: "#c6a275" },
    maple:    { label: "Maple", color: "#e2c9a2" },
    mahogany: { label: "Mahogany", color: "#8a4a30" },
    pine:     { label: "Pine", color: "#dbb47d" },
  };
  /* relief adjustments, like the sliders in Aspire or a relief maker. "show" decides when a control makes sense. */
  const ADJ = [
    { k: "depth",  label: "Carving depth", min: 0.05, max: 1.25, step: 0.01, unit: "in", hint: "How deep the highest and lowest points are apart." },
    { k: "stock",  label: "Board thickness", min: 0.5, max: 2.5, step: 0.125, unit: "in" },
    { k: "curve",  label: "Depth contrast", min: 0.5, max: 2.5, step: 0.05, fmt: (v) => v.toFixed(2) + "×", hint: "Higher pushes the front of the subject further out." },
    { k: "flat",   label: "Flatten big shapes", min: 0, max: 0.9, step: 0.05, fmt: pct, hint: "Squeezes large forms so faces and fine detail read better (bas-relief)." },
    { k: "detail", label: "Surface detail", min: 0, max: 1.5, step: 0.05, fmt: pct, hint: "Adds texture from the photo: hair, fur, wood grain." },
    { k: "dsize",  label: "Detail size", min: 0.05, max: 0.6, step: 0.01, unit: "in", show: (c) => c.detail > 0 },
    { k: "soften", label: "Smoothing", min: 0, max: 6, step: 1, fmt: (v) => v ? String(v) : "off", hint: "Rounds off noise so the bit leaves a cleaner surface." },
    { k: "cut",    label: "Background cut-off", min: 0.02, max: 0.8, step: 0.01, fmt: pct, show: (c) => c.src === "ai" && c.bg === "floor", hint: "Raise it to drop more of the background to the flat floor." },
    { k: "lift",   label: "Subject height off the floor", min: 0, max: 0.6, step: 0.01, fmt: pct, show: (c) => c.src === "ai" && c.bg === "floor" },
    { k: "border", label: "Border width", min: 0, max: 2, step: 0.05, unit: "in", show: (c) => c.shape !== "rect" },
    { k: "fade",   label: "Border slope", min: 0.05, max: 1.5, step: 0.05, unit: "in", show: (c) => c.shape !== "rect" },
  ];
  function pct(v) { return Math.round(v * 100) + "%"; }
  const ADJ_DEFAULTS = { depth: 0.3, stock: 0.75, border: 0.5, fade: 0.35, dsize: 0.2, lift: 0, cut: 0.25, soft: 0.04, fsize: 1.5, denoise: 1, bg: "keep", invert: false };
  const styleAdj = (style) => {
    const st = STYLES[style], o = {};
    for (const k of ["src", "curve", "flat", "detail", "dsize", "soften", "bg", "cut", "lift", "invert", "fsize", "soft", "denoise"]) o[k] = st[k] ?? ADJ_DEFAULTS[k];
    return o;
  };
  const SHAPES = { rect: "Rectangle", border: "With border", oval: "Oval" };
  const N_SAMPLES = 360;          // samples on the long side (preview + height map)
  const STL_SAMPLES = 220;        // samples on the long side of the emailed STL (keeps it ~3–5 MB)

  /* ---------- state (kept while you browse the site) ---------- */
  const S = {
    img: null, imgName: "", imgId: 0, photoBlob: null,
    style: "portrait", wood: "walnut", shape: "rect",
    adj: { ...ADJ_DEFAULTS, ...styleAdj("portrait") },
    W: 12, H: 9, lock: true,
    session: null, model: "idle", modelPct: 0, aiCache: null,
    Z: null, H01: null, nx: 0, ny: 0, dx: 0, usedAI: false, ai: null, crop: null,
    busy: false, job: 0, status: "", statusErr: false,
    form: { name: "", email: "", phone: "", qty: "1", notes: "" },
  };
  let el = null, R3 = {}, ro = null;
  const $ = (id) => el && el.querySelector("#" + id);

  /* ---------- small helpers ---------- */
  function loadScript(src) {
    return new Promise((ok, fail) => {
      if ([...document.scripts].some((s) => s.src === src)) return ok();
      const s = document.createElement("script"); s.src = src; s.crossOrigin = "anonymous";
      s.onload = ok; s.onerror = () => fail(new Error("Couldn't load " + src.split("/").pop()));
      document.head.appendChild(s);
    });
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const inch = (v) => (Math.round(v * 100) / 100) + "″";
  function setStatus(msg, err) { S.status = msg || ""; S.statusErr = !!err; const s = $("cv-status"); if (s) { s.textContent = S.status; s.classList.toggle("err", S.statusErr); } }
  function busy(msg) { S.busy = !!msg; const b = $("cv-busy"); if (b) { b.hidden = !msg; $("cv-busy-t").textContent = msg || ""; } }

  /* ---------- AI model ---------- */
  async function fetchModel(url) {
    let cache = null;
    try { cache = await caches.open(MODEL_CACHE); const hit = await cache.match(url); if (hit) return new Uint8Array(await hit.arrayBuffer()); } catch {}
    const res = await fetch(url);
    if (!res.ok) throw new Error("model download failed (" + res.status + ")");
    const total = +res.headers.get("content-length") || 27e6;
    const reader = res.body.getReader(), parts = []; let got = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      parts.push(value); got += value.length;
      S.modelPct = Math.min(99, Math.round(got / total * 100));
      if (S.busy) busy(`Downloading the AI depth model… ${S.modelPct}% (one time only)`);
    }
    const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
    try { if (cache) await cache.put(url, new Response(buf, { headers: { "content-type": "application/octet-stream" } })); } catch {}
    return buf;
  }
  let modelPromise = null;
  function ensureModel() {
    if (S.session) return Promise.resolve(true);
    if (S.model === "failed") return Promise.resolve(false);
    modelPromise ||= (async () => {
      S.model = "loading";
      try {
        await loadScript(ORT_BASE + "ort.wasm.min.js");
        ort.env.wasm.wasmPaths = ORT_BASE;
        ort.env.wasm.numThreads = 1;
        const buf = await fetchModel(Site.content.site.carveModel || MODEL_URL_DEFAULT);
        if (S.busy) busy("Starting the AI…");
        S.session = await ort.InferenceSession.create(buf, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
        S.model = "ready";
        return true;
      } catch (err) {
        console.warn("AI depth unavailable:", err);
        S.model = "failed";
        return false;
      }
    })();
    return modelPromise;
  }
  async function aiDepth(crop, res = 518) {
    const key = S.imgId + "|" + crop.join(",") + "|" + res;
    if (S.aiCache && S.aiCache.key === key) return S.aiCache;
    const [sx, sy, sw, sh] = crop, sc = res / Math.max(sw, sh);
    const w = Math.max(14, Math.round(sw * sc / 14) * 14), h = Math.max(14, Math.round(sh * sc / 14) * 14);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = "high";
    x.drawImage(S.img, sx, sy, sw, sh, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, n = w * h, inp = new Float32Array(3 * n);
    const M = [0.485, 0.456, 0.406], SD = [0.229, 0.224, 0.225];
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) inp[c * n + k] = (d[k * 4 + c] / 255 - M[c]) / SD[c];
    const feeds = {}; feeds[S.session.inputNames[0]] = new ort.Tensor("float32", inp, [1, 3, h, w]);
    const out = (await S.session.run(feeds))[S.session.outputNames[0]];
    const dims = out.dims, oh = dims[dims.length - 2], ow = dims[dims.length - 1];
    const D = Float32Array.from(out.data);
    levels(D, 1);
    S.aiCache = { key, D, w: ow, h: oh };
    return S.aiCache;
  }

  /* ---------- filters ---------- */
  function boxBlur(a, nx, ny, r) {
    r = Math.round(r); if (r < 1) return a;
    const t = new Float32Array(a.length), o = new Float32Array(a.length), w = 2 * r + 1;
    for (let j = 0; j < ny; j++) {
      const row = j * nx; let s = 0;
      for (let k = -r; k <= r; k++) s += a[row + Math.min(nx - 1, Math.max(0, k))];
      for (let i = 0; i < nx; i++) { t[row + i] = s / w; s += a[row + Math.min(nx - 1, i + r + 1)] - a[row + Math.max(0, i - r)]; }
    }
    for (let i = 0; i < nx; i++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += t[Math.min(ny - 1, Math.max(0, k)) * nx + i];
      for (let j = 0; j < ny; j++) { o[j * nx + i] = s / w; s += t[Math.min(ny - 1, j + r + 1) * nx + i] - t[Math.max(0, j - r) * nx + i]; }
    }
    return o;
  }
  function gauss(a, nx, ny, r) { const b = Math.max(1, Math.round(r / 1.7)); return boxBlur(boxBlur(boxBlur(a, nx, ny, b), nx, ny, b), nx, ny, b); }
  function bilateral(a, nx, ny, sr) {
    const o = new Float32Array(a.length), inv = 1 / (2 * sr * sr), sw = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) sw.push([i, j, Math.exp(-(i * i + j * j) / 4.5)]);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const c = a[y * nx + x]; let s = 0, ws = 0;
      for (const [i, j, w0] of sw) { const v = a[Math.min(ny - 1, Math.max(0, y + j)) * nx + Math.min(nx - 1, Math.max(0, x + i))], d = v - c, w = w0 * Math.exp(-d * d * inv); s += v * w; ws += w; }
      o[y * nx + x] = s / ws;
    }
    return o;
  }
  function levels(a, clip, mask) {
    let s;
    if (mask) { const v = []; for (let k = 0; k < a.length; k++) if (mask[k] > 0.5) v.push(a[k]); s = Float32Array.from(v.length > 50 ? v : a).sort(); }
    else s = Float32Array.from(a).sort();
    const n = s.length, lo = s[Math.floor(clip / 100 * (n - 1))], hi = s[Math.floor((1 - clip / 100) * (n - 1))], r = hi - lo > 1e-6 ? hi - lo : 1;
    for (let k = 0; k < a.length; k++) a[k] = Math.min(1, Math.max(0, (a[k] - lo) / r));
    return a;
  }
  // bilinear resample src (sw x sh, row 0 = image top) to nx x ny (row 0 = bottom)
  function resample(src, sw, sh, nx, ny, flip = true) {
    const o = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const fy = (flip ? ny - 1 - j : j) / Math.max(1, ny - 1) * (sh - 1), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
      for (let i = 0; i < nx; i++) {
        const fx = i / Math.max(1, nx - 1) * (sw - 1), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
        const a = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx, b = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx;
        o[j * nx + i] = a * (1 - ty) + b * ty;
      }
    }
    return o;
  }
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  /* ---------- photo -> height ---------- */
  function cfg() {
    const a = S.adj;
    const src = a.src === "ai" && S.model === "failed" ? "photo" : a.src;
    return { ...STYLES[S.style], ...a, src, shape: S.shape, border: S.shape === "rect" ? 0 : a.border, fade: S.shape === "rect" ? 0 : a.fade };
  }
  async function heightmap(c, job) {
    const iw = S.img.width, ih = S.img.height;
    const W = S.W, Hin = S.H;
    const dxT = Math.max(W, Hin) / (N_SAMPLES - 1);
    const nx = Math.round(W / dxT) + 1, ny = Math.round(Hin / dxT) + 1;
    const dx = W / (nx - 1), H = (ny - 1) * dx, n = nx * ny;
    const ar = W / H, iar = iw / ih;
    let sw = iw, sh = ih, sx = 0, sy = 0;
    if (iar > ar) { sw = ih * ar; sx = (iw - sw) / 2; } else { sh = iw / ar; sy = (ih - sh) / 2; }
    const crop = [sx, sy, sw, sh];

    const cv = document.createElement("canvas"); cv.width = nx; cv.height = ny;
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, nx, ny); x.imageSmoothingQuality = "high";
    x.drawImage(S.img, sx, sy, sw, sh, 0, 0, nx, ny);
    const d = x.getImageData(0, 0, nx, ny).data;
    let g = new Float32Array(n);
    for (let j = 0; j < ny; j++) { const src = (ny - 1 - j) * nx; for (let i = 0; i < nx; i++) { const p = (src + i) * 4; g[j * nx + i] = (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) / 255; } }
    levels(g, 1);
    if (c.invert) for (let k = 0; k < n; k++) g[k] = 1 - g[k];
    for (let p = 0; p < c.denoise; p++) g = bilateral(g, nx, ny, 0.08);

    let shape, usedAI = false, ai = null;
    if (c.src === "ai" && S.session) {
      busy("The AI is reading the depth of your photo…");
      await sleep(30);
      ai = await aiDepth(crop);
      if (job !== S.job) return false;
      shape = resample(ai.D, ai.w, ai.h, nx, ny);
      for (let p = 0; p < 2; p++) shape = bilateral(shape, nx, ny, 0.05);
      usedAI = true;
    } else shape = Float32Array.from(g);
    busy("Shaping the relief…"); await sleep(10);
    const raw = Float32Array.from(shape);

    if (c.curve !== 1) { const p = 1 / c.curve; for (let k = 0; k < n; k++) shape[k] = 1 - Math.pow(1 - shape[k], p); }
    if (c.flat > 0) {
      const base = gauss(shape, nx, ny, Math.max(1, c.fsize / dx));
      for (let k = 0; k < n; k++) shape[k] = shape[k] - base[k] * c.flat;
      levels(shape, 0.2);
    }
    let h = shape;
    if (c.detail > 0) {
      const lo = gauss(g, nx, ny, Math.max(1, c.dsize / dx)), amt = usedAI ? c.detail : c.detail * 0.5;
      for (let k = 0; k < n; k++) h[k] = shape[k] + (g[k] - lo[k]) * amt;
    }
    const bg = usedAI ? c.bg : "keep";       // background cut-off only makes sense with real depth
    if (bg === "floor") {
      const mask = new Float32Array(n);
      for (let k = 0; k < n; k++) mask[k] = smooth(c.cut - c.soft, c.cut + c.soft, raw[k]);
      levels(h, 0.5, mask);
      const L = c.lift || 0;
      for (let k = 0; k < n; k++) h[k] = (L + (1 - L) * h[k]) * mask[k];
    } else levels(h, 0.5);

    if (c.shape !== "rect" && (c.border > 0 || c.fade > 0)) {
      const B = Math.max(0, Math.min(c.border, Math.min(W, H) * 0.12)), F = Math.max(1e-6, c.fade);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const X = i * dx, Y = j * dx; let e;
        if (c.shape === "oval") { const ax = W / 2 - B, ay = H / 2 - B; e = ax <= 0 || ay <= 0 ? -1 : (1 - Math.hypot((X - W / 2) / ax, (Y - H / 2) / ay)) * Math.min(ax, ay); }
        else e = Math.min(X, W - X, Y, H - Y) - B;
        const s = smooth(0, F, e), k = j * nx + i;
        h[k] = 1 - (1 - h[k]) * s;
      }
    }
    for (let p = 0; p < c.soften; p++) h = boxBlur(h, nx, ny, 1);
    for (let k = 0; k < n; k++) h[k] = Math.min(1, Math.max(0, h[k]));
    const Z = new Float32Array(n);
    for (let k = 0; k < n; k++) Z[k] = (h[k] - 1) * c.depth;
    if (job !== S.job) return false;
    Object.assign(S, { Z, H01: h, nx, ny, dx, gW: W, gH: H, crop, usedAI, ai });
    return true;
  }

  /* ---------- 3D preview (three.js) ---------- */
  function grainTexture(hex) {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 512;
    const x = cv.getContext("2d");
    x.fillStyle = hex; x.fillRect(0, 0, 512, 512);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 140; k++) {
      const y0 = rnd() * 512, amp = 4 + rnd() * 14, f = 0.004 + rnd() * 0.01, ph = rnd() * 6.28;
      x.strokeStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,235,210"},${0.03 + rnd() * 0.07})`;
      x.lineWidth = 0.6 + rnd() * 2.2;
      x.beginPath();
      for (let i = 0; i <= 512; i += 8) { const y = y0 + Math.sin(i * f + ph) * amp + Math.sin(i * f * 3.1 + ph * 2) * amp * 0.3; i ? x.lineTo(i, y) : x.moveTo(i, y); }
      x.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }
  function initGL() {
    if (R3.r) return;
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    r.setPixelRatio(Math.min(2, devicePixelRatio));
    r.outputEncoding = THREE.sRGBEncoding;
    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 500); cam.up.set(0, 0, 1);
    sc.add(new THREE.HemisphereLight(0xfff3e4, 0x2a1e16, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 1.05); sc.add(sun);
    const rim = new THREE.DirectionalLight(0xffb98a, 0.25); sc.add(rim);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0 });
    Object.assign(R3, { r, sc, cam, sun, rim, mat, th: -Math.PI / 2.2, ph: 0.62, dist: 20, tgt: new THREE.Vector3() });
    setWood();
  }
  function setWood() {
    if (!R3.mat) return;
    if (R3.mat.map) R3.mat.map.dispose();
    R3.mat.map = grainTexture(WOODS[S.wood].color);
    R3.mat.color.set(0xffffff);
    R3.mat.needsUpdate = true;
    draw();
  }
  function attachViewer() {
    const view = $("cv-view");
    if (!view || !R3.r) return;
    view.prepend(R3.r.domElement);
    ro && ro.disconnect();
    ro = new ResizeObserver(() => {
      const w = view.clientWidth, h = view.clientHeight;
      R3.r.setSize(w, h, false); R3.r.domElement.style.width = w + "px"; R3.r.domElement.style.height = h + "px";
      R3.cam.aspect = w / Math.max(1, h); R3.cam.updateProjectionMatrix(); draw();
    });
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
    view.addEventListener("wheel", (e) => { if (!S.Z) return; e.preventDefault(); R3.dist = Math.min(R3.maxD || 200, Math.max(R3.minD || 1, R3.dist * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
  }
  function draw() {
    if (!R3.r) return;
    const { cam, tgt, th, ph, dist, sun, rim } = R3, L = Math.max(S.W, S.H) * 2;
    cam.position.set(tgt.x + dist * Math.sin(ph) * Math.cos(th), tgt.y + dist * Math.sin(ph) * Math.sin(th), tgt.z + dist * Math.cos(ph));
    cam.lookAt(tgt);
    sun.position.set(tgt.x - L * 0.7, tgt.y + L * 0.9, tgt.z + L * 0.75);
    rim.position.set(tgt.x + L, tgt.y - L, tgt.z + L * 0.3);
    R3.r.render(R3.sc, cam);
  }
  function clearObj(k) { if (R3[k]) { R3.sc.remove(R3[k]); R3[k].geometry.dispose(); R3[k] = null; } }
  function loopIdx(nx, ny) { const L = []; for (let i = 0; i < nx; i++) L.push([i, 0]); for (let j = 1; j < ny; j++) L.push([nx - 1, j]); for (let i = nx - 2; i >= 0; i--) L.push([i, ny - 1]); for (let j = ny - 2; j > 0; j--) L.push([0, j]); return L; }
  function buildPreview(keepView) {
    if (!R3.r || !S.Z) return;
    const c = cfg(), { Z, nx, ny, dx } = S, rep = Math.max(S.W, S.H) / 12;
    const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; pos[k * 3] = i * dx; pos[k * 3 + 1] = j * dx; pos[k * 3 + 2] = Z[k]; uv[k * 2] = i * dx / 12; uv[k * 2 + 1] = j * dx / 12 * 0.35; }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); let q = 0;
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, d = a + nx + 1, e = a + nx; idx.set([a, b, d, a, d, e], q); q += 6; }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    clearObj("top"); R3.top = new THREE.Mesh(g, R3.mat); R3.sc.add(R3.top);
    // sides + bottom of the board
    const loop = loopIdx(nx, ny), n = loop.length, zb = -c.stock, wp = new Float32Array(n * 27), wuv = new Float32Array(n * 18); let o = 0, u = 0;
    const P = ([i, j]) => [i * dx, j * dx, Z[j * nx + i]];
    const W = (nx - 1) * dx, H = (ny - 1) * dx;
    const put = (...v) => { for (const p of v) { wp[o++] = p[0]; wp[o++] = p[1]; wp[o++] = p[2]; wuv[u++] = (p[0] + p[1]) / 12; wuv[u++] = p[2] / 12 * 0.35; } };
    for (let k = 0; k < n; k++) { const a = P(loop[k]), b = P(loop[(k + 1) % n]), a2 = [a[0], a[1], zb], b2 = [b[0], b[1], zb]; put(a, a2, b2, a, b2, b, [W / 2, H / 2, zb], b2, a2); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(wp, 3)); wg.setAttribute("uv", new THREE.BufferAttribute(wuv, 2)); wg.computeVertexNormals();
    clearObj("wall"); R3.wall = new THREE.Mesh(wg, R3.mat); R3.sc.add(R3.wall);
    void rep;
    R3.tgt.set(W / 2, H / 2, -c.stock / 2);
    const fit = Math.max(W / Math.min(1, R3.cam.aspect || 1), H) * 2.25;
    R3.minD = fit * 0.25; R3.maxD = fit * 3;
    if (!keepView) { R3.dist = fit; R3.th = -Math.PI / 2.15; R3.ph = 0.6; }
    draw();
  }

  /* ---------- outputs for the order email ---------- */
  function stlBlob() {
    const c = cfg(), k = Math.min(1, (STL_SAMPLES - 1) / (Math.max(S.nx, S.ny) - 1));
    const nx = Math.max(2, Math.round((S.nx - 1) * k) + 1), ny = Math.max(2, Math.round((S.ny - 1) * k) + 1);
    const Z = k < 1 ? resample(S.Z, S.nx, S.ny, nx, ny, false) : S.Z, dx = S.gW / (nx - 1);
    const zb = -Math.abs(c.stock), loop = loopIdx(nx, ny), n = loop.length;
    const T = 2 * (nx - 1) * (ny - 1) + 3 * n, buf = new ArrayBuffer(84 + 50 * T), dv = new DataView(buf), hdr = "AMARIOWORKS carving designer - inches - Z0 = top of stock";
    for (let i = 0; i < 80; i++) dv.setUint8(i, i < hdr.length ? hdr.charCodeAt(i) : 32);
    dv.setUint32(80, T, true);
    let o = 84;
    const tri = (a, b, d) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const qx = uy * vz - uz * vy, qy = uz * vx - ux * vz, qz = ux * vy - uy * vx, l = Math.hypot(qx, qy, qz) || 1;
      dv.setFloat32(o, qx / l, true); dv.setFloat32(o + 4, qy / l, true); dv.setFloat32(o + 8, qz / l, true); o += 12;
      for (const p of [a, b, d]) { dv.setFloat32(o, p[0], true); dv.setFloat32(o + 4, p[1], true); dv.setFloat32(o + 8, p[2], true); o += 12; }
      o += 2;
    };
    const P = (i, j) => [i * dx, j * dx, Z[j * nx + i]];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = P(i, j), b = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1); tri(a, b, d); tri(a, d, e); }
    const cx = (nx - 1) * dx / 2, cy = (ny - 1) * dx / 2;
    for (let q = 0; q < n; q++) { const [i1, j1] = loop[q], [i2, j2] = loop[(q + 1) % n], a = P(i1, j1), b = P(i2, j2), a2 = [a[0], a[1], zb], b2 = [b[0], b[1], zb]; tri(a, a2, b2); tri(a, b2, b); tri([cx, cy, zb], b2, a2); }
    return new Blob([buf], { type: "model/stl" });
  }
  function heightPng() {
    return new Promise((res) => {
      const cv = document.createElement("canvas"); cv.width = S.nx; cv.height = S.ny;
      const x = cv.getContext("2d"), im = x.createImageData(S.nx, S.ny);
      for (let j = 0; j < S.ny; j++) for (let i = 0; i < S.nx; i++) { const v = Math.round(S.H01[j * S.nx + i] * 255), o = ((S.ny - 1 - j) * S.nx + i) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255; }
      x.putImageData(im, 0, 0); cv.toBlob(res, "image/png");
    });
  }
  function snapshot() {
    return new Promise((res) => {
      const r = R3.r, cv = r.domElement, w = cv.width, h = cv.height;
      draw();
      const out = document.createElement("canvas"); out.width = w; out.height = h;
      const x = out.getContext("2d"); x.fillStyle = "#16181b"; x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0);
      out.toBlob(res, "image/jpeg", 0.9);
    });
  }

  /* ---------- thumbnails ---------- */
  function drawMinis() {
    const m = $("cv-minis"); if (!m) return;
    m.hidden = !S.Z;
    if (!S.Z) return;
    const tw = 320, th = Math.max(1, Math.round(tw * S.gH / S.gW));
    const p = $("cv-m-photo"); p.width = tw; p.height = th;
    const px = p.getContext("2d"); px.fillStyle = "#fff"; px.fillRect(0, 0, tw, th); px.drawImage(S.img, ...S.crop, 0, 0, tw, th);
    const d = $("cv-m-depth"); d.width = tw; d.height = th;
    const dx = d.getContext("2d"), im = dx.createImageData(tw, th);
    for (let y = 0; y < th; y++) for (let X = 0; X < tw; X++) {
      const i = Math.min(S.nx - 1, Math.round(X / (tw - 1) * (S.nx - 1))), j = S.ny - 1 - Math.min(S.ny - 1, Math.round(y / (th - 1) * (S.ny - 1)));
      const v = Math.round(S.H01[j * S.nx + i] * 255), o = (y * tw + X) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255;
    }
    dx.putImageData(im, 0, 0);
  }

  /* ---------- rebuild ---------- */
  async function rebuild(keepView) {
    if (!S.img) return;
    const job = ++S.job;
    const c = cfg();
    try {
      if (c.src === "ai" && !S.session && S.model !== "failed") {
        busy(S.model === "loading" ? `Downloading the AI depth model… ${S.modelPct}% (one time only)` : "Getting the AI ready…");
        await ensureModel();
        if (job !== S.job) return;
      }
      busy("Shaping the relief…"); await sleep(20);
      const ok = await heightmap(c, job);
      if (!ok || job !== S.job) return;
      buildPreview(keepView);
      drawMinis();
      updateSummary();
      setStatus(c.src === "ai" && !S.usedAI ? "AI depth isn't available on this device, so the relief follows the photo's light and dark areas. We'll fine-tune it in the shop." : "");
      $("cv-empty") && ($("cv-empty").hidden = true);
      $("cv-send") && ($("cv-send").disabled = false);
    } catch (err) {
      console.error(err);
      setStatus("Something went wrong making the preview: " + err.message, true);
    } finally {
      if (job === S.job) busy("");
    }
  }

  async function openPhoto(file) {
    if (!file) return;
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) { setStatus("Please choose a photo (JPG or PNG).", true); return; }
    try {
      busy("Opening your photo…");
      const big = await Site.shrinkImage(file, 2000, 0.9);       // working copy
      const small = await Site.shrinkImage(file, 1600, 0.85);    // copy that gets emailed
      S.img = big.canvas; S.imgName = file.name; S.imgId++; S.aiCache = null; S.photoBlob = small.blob;
      if (S.lock) S.H = Math.round(S.W * big.h / big.w * 4) / 4;
      paintControls();
      rebuild(false);
    } catch (err) { busy(""); setStatus(err.message || "Couldn't open that photo.", true); }
  }

  /* ---------- order ---------- */
  async function send() {
    const f = S.form, note = $("cv-note");
    const say = (m, err) => { note.hidden = !m; note.textContent = m; note.classList.toggle("err", !!err); };
    if (!S.Z) { say("Upload a photo first.", true); return; }
    if (!f.name.trim()) { $("cv-name").focus(); say("Please add your name.", true); return; }
    if (!/^\S+@\S+\.\S+$/.test(f.email)) { $("cv-email").focus(); say("Please check your email address.", true); return; }
    const btn = $("cv-send"); btn.disabled = true; btn.textContent = "Preparing files…";
    try {
      const c = cfg();
      const [preview, hm] = await Promise.all([snapshot(), heightPng()]);
      const stl = stlBlob();
      const base = (S.imgName.replace(/\.[^.]+$/, "") || "carving").replace(/[^\w-]+/g, "-").slice(0, 40);
      const files = [
        { blob: S.photoBlob, name: `${base}-photo.jpg` },
        { blob: preview, name: `${base}-3d-preview.jpg` },
        { blob: hm, name: `${base}-heightmap.png` },
        { blob: stl, name: `${base}-relief.stl` },
      ];
      const total = files.reduce((n, x) => n + x.blob.size, 0);
      if (total > Site.MAX_ATTACH) files.pop();                 // drop the STL if it would be too big to email
      const settings = { style: S.style, width_in: S.W, height_in: +S.H.toFixed(3), depth_in: c.depth, stock_in: c.stock, shape: S.shape, wood: S.wood, adjustments: { curve: c.curve, flatten: c.flat, detail: c.detail, detail_size: c.dsize, smoothing: c.soften, background: c.bg, cutoff: c.cut, lift: c.lift, invert: !!c.invert, border: c.border, border_slope: c.fade }, depth_from: S.usedAI ? "AI depth" : "photo brightness", crop_px: S.crop.map((v) => Math.round(v)), samples: [S.nx, S.ny] };
      btn.textContent = "Sending…";
      Site.sendOrder({
        subject: `New carving request: ${inch(S.W)} × ${inch(S.H)} ${WOODS[S.wood].label} ${STYLES[S.style].label.toLowerCase()} from ${f.name.trim()}`,
        thanks: "carving",
        fields: {
          "Project type": "Carving from a photo",
          Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Quantity: f.qty,
          Size: `${inch(S.W)} wide × ${inch(S.H)} tall`,
          Wood: WOODS[S.wood].label, Style: STYLES[S.style].label, Shape: SHAPES[S.shape],
          "Relief depth": `${inch(c.depth)} deep, on a ${inch(c.stock)} board`,
          "Depth from": S.usedAI ? "AI depth + photo detail" : "Photo brightness",
          Notes: f.notes.trim(),
          "Files attached": files.map((x) => x.name).join(", "),
          "Settings (for PhotoCarve)": JSON.stringify(settings),
        },
        files,
      });
    } catch (err) {
      btn.disabled = false; btn.innerHTML = 'Send my carving design <span class="arr">→</span>';
      say(err.message, true);
    }
  }

  /* ---------- UI ---------- */
  const chip = (group, key, label, on, extra = "") => `<button type="button" class="chip${on ? " on" : ""}" data-g="${group}" data-k="${key}">${extra}${esc(label)}</button>`;
  function updateSummary() {
    const s = $("cv-summary"); if (!s) return;
    const c = cfg();
    s.innerHTML = `
      <div><span>Size</span><b>${inch(S.W)} × ${inch(S.H)}</b></div>
      <div><span>Wood</span><b>${esc(WOODS[S.wood].label)}</b></div>
      <div><span>Carved depth</span><b>${inch(c.depth)} on a ${inch(c.stock)} board</b></div>
      <div><span>3D from</span><b>${S.Z ? (S.usedAI ? "AI depth + photo detail" : "Photo light & dark") : "—"}</b></div>`;
  }
  function paintControls() {
    if (!el) return;
    el.querySelectorAll(".chip[data-g]").forEach((b) => {
      const g = b.dataset.g, k = b.dataset.k;
      b.classList.toggle("on", (g === "style" && k === S.style) || (g === "wood" && k === S.wood) || (g === "shape" && k === S.shape) || (g === "src" && k === S.adj.src) || (g === "bg" && k === S.adj.bg) || (g === "invert" && (k === "dark") === !!S.adj.invert));
    });
    $("cv-w").value = S.W; $("cv-h").value = S.H; $("cv-lock").checked = S.lock;
    $("cv-file").textContent = S.imgName ? "✓ " + S.imgName : "";
    updateSummary();
  }
  /* sliders: drawn again whenever a choice changes which ones apply */
  let adjTimer = 0;
  function renderAdj() {
    const box = $("cv-adj"); if (!box) return;
    const c = cfg();
    const fmt = (a, v) => a.fmt ? a.fmt(v) : (a.unit === "in" ? inch(v) : String(v));
    const extra = `
      ${c.src === "photo" ? `<div class="adj-group"><div class="adj-label">Raise</div><div class="chips">${chip("invert", "light", "Light areas", !c.invert)}${chip("invert", "dark", "Dark areas", !!c.invert)}</div></div>` : ""}
      ${c.src === "ai" ? `<div class="adj-group"><div class="adj-label">Background</div><div class="chips">${chip("bg", "keep", "Keep it carved", c.bg !== "floor")}${chip("bg", "floor", "Drop to a flat floor", c.bg === "floor")}</div></div>` : ""}`;
    box.innerHTML = extra + ADJ.filter((a) => !a.show || a.show(c)).map((a) => `
      <label class="range" title="${esc(a.hint || "")}"><span>${esc(a.label)}</span><output data-o="${a.k}">${fmt(a, S.adj[a.k])}</output>
        <input type="range" data-k="${a.k}" min="${a.min}" max="${a.max}" step="${a.step}" value="${S.adj[a.k]}">
        ${a.hint ? `<small class="adj-hint">${esc(a.hint)}</small>` : ""}</label>`).join("");
    box.querySelectorAll('input[type="range"]').forEach((inp) => inp.addEventListener("input", () => {
      const a = ADJ.find((x) => x.k === inp.dataset.k), v = parseFloat(inp.value);
      S.adj[a.k] = v;
      if (a.k === "depth" && S.adj.stock < v + 0.25) { S.adj.stock = Math.ceil((v + 0.25) * 8) / 8; const s = box.querySelector('[data-k="stock"]'); if (s) { s.value = S.adj.stock; box.querySelector('[data-o="stock"]').textContent = inch(S.adj.stock); } }
      if (a.k === "stock" && v < S.adj.depth + 0.125) { S.adj.stock = Math.ceil((S.adj.depth + 0.125) * 8) / 8; inp.value = S.adj.stock; }
      box.querySelector(`[data-o="${a.k}"]`).textContent = fmt(a, S.adj[a.k]);
      updateSummary();
      clearTimeout(adjTimer);
      adjTimer = setTimeout(() => rebuild(true), a.k === "stock" ? 60 : 220);
    }));
  }

  function render() {
    el.innerHTML = `<div class="carve">
      <div class="carve-stage">
        <div class="viewer" id="cv-view">
          <div class="viewer-empty" id="cv-empty"${S.Z ? " hidden" : ""}><div><b>Your carving appears here in 3D</b>Upload a photo to start. Then drag to turn it around.</div></div>
          <div class="viewer-busy" id="cv-busy" hidden><div style="text-align:center"><div class="spin"></div><span id="cv-busy-t"></span></div></div>
          <div class="viewer-tools"><span class="pill">Drag to rotate · scroll or pinch to zoom</span><span class="pill"><button type="button" id="cv-reset">Reset view</button></span></div>
        </div>
        <div class="minis" id="cv-minis" style="grid-template-columns:1fr 1fr" hidden>
          <figure><canvas id="cv-m-photo"></canvas>Your photo (cropped to size)</figure>
          <figure><canvas id="cv-m-depth"></canvas>Depth map (white = high)</figure>
        </div>
      </div>
      <div class="panel">
        <div>
          <h3><i>1</i>Your photo</h3>
          <div class="drop" id="cv-drop" role="button" tabindex="0"><b>Choose a photo</b> or drag it here<small>Clear, well-lit photos work best. Faces and pets: close-ups.</small></div>
          <div class="status" id="cv-file" style="margin-top:8px"></div>
        </div>
        <div>
          <h3><i>2</i>What is it?</h3>
          <div class="chips">${Object.entries(STYLES).map(([k, v]) => chip("style", k, v.label, k === S.style)).join("")}</div>
        </div>
        <div>
          <h3><i>3</i>Size &amp; shape</h3>
          <div class="row2">
            <label class="fld">Width (inches)<input id="cv-w" type="number" min="3" max="60" step="0.5" inputmode="decimal"></label>
            <label class="fld">Height (inches)<input id="cv-h" type="number" min="3" max="60" step="0.5" inputmode="decimal"></label>
          </div>
          <label class="lock"><input type="checkbox" id="cv-lock"> Keep my photo's proportions</label>
          <div class="chips" style="margin-top:12px">${Object.entries(SHAPES).map(([k, v]) => chip("shape", k, v, k === S.shape)).join("")}</div>
        </div>
        <div>
          <h3><i>4</i>Wood</h3>
          <div class="chips">${Object.entries(WOODS).map(([k, v]) => chip("wood", k, v.label, k === S.wood, `<span class="swatch" style="background:${v.color}"></span>`)).join("")}</div>
        </div>
        <div>
          <h3><i>5</i>Depth &amp; relief</h3>
          <div class="adj-group">
            <div class="adj-label">3D shape from</div>
            <div class="chips">${chip("src", "ai", "AI depth (3D shape)", S.adj.src === "ai")}${chip("src", "photo", "Photo light & dark", S.adj.src === "photo")}</div>
          </div>
          <div id="cv-adj"></div>
          <button type="button" class="btn ghost small" id="cv-reset-adj" style="margin-top:14px">Reset to ${esc(STYLES[S.style].label.toLowerCase())} settings</button>
        </div>
        <div class="summary" id="cv-summary"></div>
        <div class="status" id="cv-status"></div>
        <div>
          <h3><i>6</i>Send it to us</h3>
          <div style="display:grid;gap:12px">
            <div class="row2">
              <label class="fld">Name *<input id="cv-name" autocomplete="name"></label>
              <label class="fld">Phone<input id="cv-phone" type="tel" autocomplete="tel"></label>
            </div>
            <div class="row2">
              <label class="fld">Email *<input id="cv-email" type="email" autocomplete="email"></label>
              <label class="fld">How many?<input id="cv-qty" type="number" min="1" step="1" value="1"></label>
            </div>
            <label class="fld">Notes (optional)<textarea id="cv-notes" placeholder="Names or dates to add, finish, hanging hardware, deadline…"></textarea></label>
            <button class="btn" type="button" id="cv-send"${S.Z ? "" : " disabled"}>Send my carving design <span class="arr">→</span></button>
            <p class="form-note muted" id="cv-note" style="font-size:13px">We'll email you back with a price and timeline. Your photo, 3D preview and carving file are attached for us automatically.</p>
          </div>
        </div>
      </div>
    </div>`;
    const f = S.form;
    $("cv-name").value = f.name; $("cv-email").value = f.email; $("cv-phone").value = f.phone; $("cv-qty").value = f.qty; $("cv-notes").value = f.notes;
    paintControls();
    renderAdj();
    setStatus(S.status, S.statusErr);
    $("cv-reset-adj").addEventListener("click", () => { S.adj = { ...ADJ_DEFAULTS, ...styleAdj(S.style) }; paintControls(); renderAdj(); rebuild(true); });

    // events
    const pick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => openPhoto(i.files[0]); i.click(); };
    const drop = $("cv-drop");
    drop.addEventListener("click", pick);
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    for (const t of [drop, $("cv-view")]) {
      t.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
      t.addEventListener("dragleave", () => drop.classList.remove("over"));
      t.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); openPhoto(e.dataTransfer.files[0]); });
    }
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip[data-g]"); if (!b) return;
      const g = b.dataset.g, k = b.dataset.k;
      if (g === "wood") { S.wood = k; paintControls(); setWood(); return; }
      if (g === "style") { S.style = k; S.adj = { ...S.adj, ...styleAdj(k) }; $("cv-reset-adj").textContent = `Reset to ${STYLES[k].label.toLowerCase()} settings`; }
      if (g === "shape") S.shape = k;
      if (g === "src") { if (k === "ai" && S.model === "failed") { setStatus("AI depth couldn't load on this device, so the photo's light and dark areas are used.", true); return; } S.adj.src = k; }
      if (g === "bg") S.adj.bg = k;
      if (g === "invert") S.adj.invert = k === "dark";
      paintControls(); renderAdj(); rebuild(true);
    });
    const sizeChange = (which) => {
      let w = parseFloat($("cv-w").value), h = parseFloat($("cv-h").value);
      if (!(w >= 3)) w = 3; if (!(h >= 3)) h = 3; w = Math.min(60, w); h = Math.min(60, h);
      if (S.lock && S.img) { const ar = S.img.height / S.img.width; if (which === "w") h = Math.round(w * ar * 4) / 4; else w = Math.round(h / ar * 4) / 4; }
      S.W = w; S.H = h; paintControls(); rebuild(false);
    };
    $("cv-w").addEventListener("change", () => sizeChange("w"));
    $("cv-h").addEventListener("change", () => sizeChange("h"));
    $("cv-lock").addEventListener("change", (e) => { S.lock = e.target.checked; if (S.lock) sizeChange("w"); });
    $("cv-reset").addEventListener("click", () => buildPreview(false));
    for (const [id, key] of [["cv-name", "name"], ["cv-email", "email"], ["cv-phone", "phone"], ["cv-qty", "qty"], ["cv-notes", "notes"]]) $(id).addEventListener("input", (e) => { S.form[key] = e.target.value; });
    $("cv-send").addEventListener("click", send);
  }

  /* ---------- mount / unmount (the page is redrawn when you navigate) ---------- */
  window.Carve = {
    async mount(container) {
      el = container;
      try { await loadScript(THREE_URL); }
      catch (err) { el.innerHTML = `<div class="empty-state">The 3D viewer couldn't load. Check your connection and refresh the page.</div>`; return; }
      if (el !== container) return;
      initGL();
      render();
      attachViewer();
      if (S.Z) { buildPreview(true); drawMinis(); }
      updateSummary();
    },
    unmount() { ro && ro.disconnect(); ro = null; el = null; },
    _state: S,
  };
})();
