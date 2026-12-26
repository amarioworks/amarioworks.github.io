/* AMARIOWORKS carving designer: photo -> 3D relief preview -> order by email.
   Relief engine adapted from AMARIO PhotoCarve. AI depth: Depth Anything V2 Small (ONNX) running in the browser. */
(function () {
  const Site = window.Site, esc = Site.esc;
  const ORT_VER = "1.20.1";
  const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
  const MODEL_URL_DEFAULT = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx";
  const MODEL_URL_GPU = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_fp16.onnx";
  const SMALL_DEVICE = innerWidth < 700 || (navigator.deviceMemory || 8) < 4;
  // HD depth: the free Depth Anything V2 Large demo on Hugging Face (runs on their GPUs, nothing to pay)
  const HD_SPACE = "depth-anything/Depth-Anything-V2";
  const GRADIO_URL = "https://cdn.jsdelivr.net/npm/@gradio/client@2.8.0/dist/browser.js";
  const MODEL_CACHE = "amarioworks-models-v1";

  /* ---------- choices ---------- */
  const STYLES = {
    portrait: { label: "Portrait", src: "hd", curve: 1, flat: 0.55, depth: 0.5, fsize: 1.5, detail: 0.7, dsize: 0.2, bg: "keep", cut: 0.25, soft: 0.04, denoise: 2, soften: 1, lift: 0.12, pillow: 0.35 },
    pet:      { label: "Pet", src: "hd", curve: 1, flat: 0.5, depth: 0.5, fsize: 1.5, detail: 1.0, dsize: 0.15, bg: "keep", cut: 0.25, soft: 0.05, denoise: 1, soften: 0, lift: 0.12, pillow: 0.4 },
    scene:    { label: "Landscape / scene", src: "hd", curve: 1, flat: 0.6, depth: 0.5, round: 0.03, fsize: 3, detail: 0.5, dsize: 0.3, bg: "keep", denoise: 2, soften: 1 },
    object:   { label: "Object", src: "hd", curve: 1, flat: 0.4, depth: 0.5, fsize: 2, detail: 0.4, dsize: 0.2, bg: "floor", cut: 0.3, soft: 0.03, denoise: 2, soften: 1, lift: 0.12, pillow: 0.4 },
    logo:     { label: "Logo / text", src: "photo", curve: 1, flat: 0, fsize: 1, detail: 0, dsize: 0.2, bg: "keep", denoise: 0, soften: 2, invert: true },
  };
  const WOODS = {
    walnut:   { label: "Walnut", color: "#6b4630" },
    cherry:   { label: "Cherry", color: "#a1603b" },
    oak:      { label: "White oak", color: "#c6a275" },
    maple:    { label: "Maple", color: "#e2c9a2" },
    mahogany: { label: "Mahogany", color: "#8a4a30" },
    pine:     { label: "Pine", color: "#dbb47d" },
    redoak:   { label: "Red oak", color: "#c08e68" },
    ash:      { label: "Ash", color: "#d9c6a5" },
    cedar:    { label: "Cedar", color: "#b5653f" },
    teak:     { label: "Teak", color: "#9a6a3c" },
    espresso: { label: "Espresso stain", color: "#3d2a20" },
    ebony:    { label: "Black stain", color: "#262321" },
    gray:     { label: "Weathered gray", color: "#8f8a82" },
    white:    { label: "Whitewash", color: "#e9e2d6" },
  };
  /* relief adjustments, like the sliders in Aspire or a relief maker. "show" decides when a control makes sense. */
  const ADJ = [
    { k: "depth",  label: "Carving depth", min: 0.05, max: 1.25, step: 0.01, unit: "in", hint: "How deep the highest and lowest points are apart." },
    { k: "stock",  label: "Board thickness", min: 0.5, max: 2.5, step: 0.125, unit: "in" },
    { k: "curve",  label: "Depth contrast", min: 0.5, max: 2.5, step: 0.05, fmt: (v) => v.toFixed(2) + "×", hint: "Higher pushes the front of the subject further out." },
    { k: "flat",   label: "Balance near and far", min: 0, max: 0.9, step: 0.05, fmt: pct, hint: "Spends the carving depth where the picture is, so far-apart things don't waste it." },
    { k: "detail", label: "Surface detail", min: 0, max: 1.5, step: 0.05, fmt: pct, hint: "Adds texture from the photo: hair, fur, wood grain." },
    { k: "dsize",  label: "Detail size", min: 0.05, max: 0.6, step: 0.01, unit: "in", show: (c) => c.detail > 0 },
    { k: "soften", label: "Smoothing", min: 0, max: 6, step: 1, fmt: (v) => v ? String(v) : "off", hint: "Rounds off noise so the bit leaves a cleaner surface." },
    { k: "cut",    label: (c) => c.src === "ai" ? "Background cut-off" : "Background sensitivity", min: 0.02, max: 0.8, step: 0.01, fmt: pct, show: (c) => c.bg === "floor", hint: "Move it until only your subject is left in the photo preview below the 3D view." },
    { k: "fine",   label: "AI detail", min: 1, max: 3, step: 1, fmt: (v) => ["", "Fast", "Fine", "Finest (slow)"][v], show: (c) => c.src !== "photo", hint: "The AI looks again at zoomed-in parts of the photo to find faces, hands and small things. Finest takes the longest." },
    { k: "tex",    label: "Hair & texture", min: 0, max: 2.5, step: 0.1, fmt: pct, show: (c) => c.src !== "photo", hint: "Strands of hair, fur and fabric folds taken from the photo." },
    { k: "round",  label: "Rounded edges", min: 0.01, max: 0.1, step: 0.005, fmt: (v) => Math.round(v * 1000) / 10 + "%", show: (c) => c.src !== "photo", hint: "How softly people and objects round up off whatever is behind them." },
    { k: "pillow", label: "Subject roundness", min: 0, max: 1, step: 0.05, fmt: pct, show: (c) => c.bg === "floor", hint: "Rounds the subject up off the background, like a carved medallion." },
    { k: "lift",   label: "Subject height off the floor", min: 0, max: 0.6, step: 0.01, fmt: pct, show: (c) => c.bg === "floor" },
    { k: "border", label: "Flat edge around the oval", min: 0, max: 2, step: 0.05, unit: "in", show: (c) => c.shape === "oval" && S.frame.k === "none" },
  ];
  function pct(v) { return Math.round(v * 100) + "%"; }
  const ADJ_DEFAULTS = { depth: 0.3, stock: 0.75, border: 0.5, fade: 0.35, dsize: 0.2, lift: 0, cut: 0.25, soft: 0.04, fsize: 1.5, denoise: 1, bg: "keep", invert: false, pillow: 0, cutAuto: true, round: 0.045, fine: 2, tex: 1 };
  const styleAdj = (style) => {
    const st = STYLES[style], o = {};
    for (const k of ["src", "curve", "flat", "detail", "dsize", "soften", "bg", "cut", "lift", "invert", "fsize", "soft", "denoise", "pillow", "round", "depth"]) o[k] = st[k] ?? ADJ_DEFAULTS[k];
    o.cutAuto = true;
    return o;
  };
  const SHAPES = { rect: "Rectangle", oval: "Oval" };
  // Carved frames. Each design is a height 0…1 at x (0 = outer edge, 1 = picture) and a distance s along a side whose length is len.
  const dome = (r) => r >= 1 ? 0 : Math.sqrt(1 - r * r);
  const rep = (s, len, pitch) => { const n = Math.max(1, Math.round(len / pitch)), p = len / n, q = (s + len / 2) / p, c = Math.round(q); return { f: (q - c) * p, p }; };   // offset from the nearest repeat, ending evenly at the corners
  const lip = (x) => 0.7 + 0.3 * smooth(0, 0.05, x);
  const KEY = ["11111110", "10000010", "10111010", "10100010", "10111110", "10000000", "11111111"];
  const FRAMES = {
    none:    { label: "No frame" },
    plain:   { label: "Plain", h: (x) => lip(x) * smooth(1, 0.93, x) },
    bevel:   { label: "Beveled", h: (x) => x < 0.22 ? lip(x) : 1 - 0.95 * (x - 0.22) / 0.78 },
    round:   { label: "Rounded", h: (x) => dome(Math.abs(x - 0.5) * 2) },
    classic: { label: "Classic", h: (x) => x < 0.14 ? 0.42 + 0.22 * dome(Math.abs(x - 0.07) / 0.07) : x < 0.46 ? 0.46 + 0.54 * (1 - Math.cos((x - 0.14) / 0.32 * Math.PI / 2)) : x < 0.6 ? 1 : x < 0.86 ? 0.3 + 0.7 * dome((x - 0.6) / 0.26) * 0.75 : 0.3 + 0.24 * dome(Math.abs(x - 0.93) / 0.07) },
    step:    { label: "Stepped", h: (x) => 1 - 0.32 * smooth(0.33, 0.37, x) - 0.32 * smooth(0.64, 0.68, x) - 0.36 * smooth(0.95, 1, x) },
    bead:    { label: "Beaded", h: (x, s, len, w) => { const { f, p } = rep(s, len(0.68 * w), 0.36 * w), b = dome(Math.hypot(f, (x - 0.68) * w) / (p * 0.47)); return Math.max(x < 0.4 ? lip(x) * smooth(0.4, 0.34, x) : 0, 0.3 * smooth(1, 0.95, x), 0.3 + 0.6 * b * (b > 0 ? 1 : 0)); } },
    rope:    { label: "Rope", h: (x, s, len, w) => { const n = Math.max(2, Math.round(len(0.5 * w) / (0.42 * w))), q = (s + len(0.5 * w) / 2) / len(0.5 * w) * n, r = Math.abs(x - 0.5) / 0.36, k = Math.pow(Math.abs(Math.sin(Math.PI * (q + (x - 0.5) * 1.5))), 0.55); return Math.max(0.22, r < 1 ? 0.22 + dome(r) * (0.33 + 0.45 * k) : 0, x < 0.1 || x > 0.9 ? 0.45 : 0); } },
    leaf:    { label: "Leaves", corner: true, h: (x, s, len, w) => { let v = x < 0.08 || x > 0.92 ? 0.62 : 0.24; const y = (x - 0.5) * w, L = len(w) , P = 0.62 * w, n = Math.max(1, Math.round(L / 2 / P)), p = L / 2 / n, a = Math.abs(s);
      v = Math.max(v, 0.24 + 0.34 * dome(Math.abs(y) / (0.045 * w)));
      for (const sg of [-1, 1]) for (let i = Math.floor(a / p) - 1; i <= a / p + 1; i++) { if (i < 0 || i >= n) continue; const u0 = a - (i + (sg > 0 ? 0.42 : 0.58)) * p, y0 = y - sg * 0.2 * w, c = 0.8, d = 0.6 * sg, u = u0 * c + y0 * d, t = -u0 * d + y0 * c, W2 = 0.13 * w * Math.max(0, 1 - Math.pow(u / (0.3 * w), 2)); if (Math.abs(u) < 0.3 * w && Math.abs(t) < W2) v = Math.max(v, 0.34 + 0.6 * dome(Math.abs(t) / W2) - 0.2 * smooth(0.02 * w, 0, Math.abs(t))); }
      return v; } },
    shell:   { label: "Scallops", corner: true, h: (x, s, len, w) => { const { f, p } = rep(s - len(w) / len(w) * 0, len(w), 0.95 * w), g = Math.abs(Math.abs(f) > p / 2 ? p / 2 : f), y = (0.94 - x) * w, r = Math.hypot(f / (p * 0.5), y / (0.8 * w)); void g; if (x < 0.07 || x > 0.94) return 0.6; if (r >= 1) return 0.24; const an = Math.atan2(f, y); return 0.3 + 0.7 * dome(r * 0.97) * (0.72 + 0.28 * Math.abs(Math.cos(an * 4.5))) * smooth(1, 0.93, r) ; } },
    greek:   { label: "Greek key", corner: true, h: (x, s, len, w) => { if (x < 0.08 || x > 0.92) return 0.9; const L = len(w), c0 = 0.72 * w / 7, n = Math.max(1, Math.round(L / (8 * c0))), q = ((s + L / 2) / L * n) % 1, i = Math.min(7, Math.max(0, Math.floor(q * 8))), j = Math.floor((x - 0.14) / 0.72 * 7); return j < 0 || j > 6 ? 0.28 : KEY[j][i] === "1" ? 0.9 : 0.28; } },
  };
  // corner block for the patterned frames: a small carved rosette
  const rosette = (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); if (Math.max(Math.abs(u), Math.abs(v)) > 0.84) return 0.62; return r < 0.2 ? 0.5 + 0.5 * dome(r / 0.2) : r < 0.74 ? 0.32 + 0.6 * Math.pow(Math.abs(Math.cos(a * 4)), 0.6) * dome(Math.abs(r - 0.47) / 0.28) : 0.24; };
  // height of a frame of width w around an a × b picture, at a point measured from the picture's lower left corner (null inside the picture)
  function frameAt(F, oval, a, b, w, X, Y) {
    if (oval) {
      const A = a / 2, B = b / 2, x = X - A, y = Y - B, q = Math.hypot(x / A, y / B); if (q < 1) return null;
      const d = (q - 1) * q / Math.hypot(x / (A * A), y / (B * B)); if (d > w) return 0.3;
      const am = A + w / 2, bm = B + w / 2, t = Math.atan2(y / bm, x / am), Pm = Math.PI * (3 * (am + bm) - Math.sqrt((3 * am + bm) * (am + 3 * bm)));
      return F.h(1 - d / w, t / (2 * Math.PI) * Pm, () => Pm, w);
    }
    if (X >= 0 && X <= a && Y >= 0 && Y <= b) return null;
    const dx = Math.min(X + w, a + w - X), dy = Math.min(Y + w, b + w - Y), side = dx < dy;   // distance in from the outer edge
    if (F.corner && dx < w && dy < w) return rosette((dx / w) * 2 - 1, (dy / w) * 2 - 1);
    const L = (side ? b : a) + 2 * w, s = side ? Y - b / 2 : X - a / 2;
    return F.h((side ? dx : dy) / w, s, (d) => L - 2 * d, w);
  }
  const N_SAMPLES = SMALL_DEVICE ? 440 : 640;   // samples on the long side (preview + height map)
  const STL_SAMPLES = 220;        // samples on the long side of the emailed STL (keeps it ~3–5 MB)

  /* ---------- state (kept while you browse the site) ---------- */
  const S = {
    img: null, imgName: "", imgId: 0, photoBlob: null,
    style: "portrait", wood: "walnut", shape: "rect", frame: { k: "none", w: 1, h: 0.1 }, look: "clay",
    adj: { ...ADJ_DEFAULTS, ...styleAdj("portrait") },
    W: 12, H: 9, lock: true,
    session: null, model: "idle", modelPct: 0, aiCache: null,
    Z: null, H01: null, nx: 0, ny: 0, dx: 0, usedAI: false, ai: null, crop: null,
    busy: false, job: 0, status: "", statusErr: false,
    form: { name: "", email: "", phone: "", qty: "1", notes: "" },
    mode: "photo", desc: "", from: null, gen: 0,      // from: how the picture was made when it came from a description ("ai" or "shapes")
  };
  const IDEAS = ["An elk standing by a mountain lake with pine trees", "A sailing ship on rough seas with a rope border", "Our family tree with roses", "Two horses in a field, with the name Johnson"];
  let el = null, R3 = {}, ro = null;
  const $ = (id) => el && el.querySelector("#" + id);

  /* ---------- small helpers ---------- */
  const loadScript = Site.loadScript;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const inch = (v) => (Math.round(v * 100) / 100) + "″";
  function setStatus(msg, err) { S.status = msg || ""; S.statusErr = !!err; const s = $("cv-status"); if (s) { s.textContent = S.status; s.classList.toggle("err", S.statusErr); } }
  /* progress overlay: busy(message, percent, creepTo, seconds). Without a percent the bar just runs.
     With creepTo, the bar keeps moving toward it while a step with no real progress (like the AI) works. */
  const P = { cur: 0, timer: 0 };
  function paintBar() {
    const bar = $("cv-pbar"), pct = $("cv-ppct"); if (!bar) return;
    bar.classList.toggle("indet", P.cur == null);
    if (P.cur != null) { bar.firstElementChild.style.width = P.cur + "%"; pct.textContent = Math.round(P.cur) + "%"; } else pct.textContent = "";
  }
  function busy(msg, pct, creepTo, secs) {
    S.busy = !!msg; clearInterval(P.timer);
    const b = $("cv-busy");
    if (b) { b.hidden = !msg; $("cv-busy-t").textContent = msg || ""; }
    if (!msg) { P.cur = 0; return; }
    P.cur = pct == null ? null : Math.max(pct, P.cur || 0);
    paintBar();
    if (creepTo != null && P.cur != null) {
      const t0 = Date.now(), from = P.cur;
      P.timer = setInterval(() => { const t = (Date.now() - t0) / 1000 / (secs || 10); P.cur = from + (creepTo - from) * (1 - Math.exp(-2.2 * t)); paintBar(); }, 120);
    }
  }
  // let the bar paint before heavy work (with a fallback so a hidden tab never stalls)
  const frame = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); });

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
      if (S.busy) busy(`Downloading the AI depth model (one time only)… ${S.modelPct}%`, 10 + S.modelPct * 0.4);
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
        // graphics-card AI (WebGPU) when the browser has it: faster, so it can look at the photo in more detail
        let gpu = false;
        if (navigator.gpu) { try { gpu = !!(await navigator.gpu.requestAdapter()); } catch { gpu = false; } }
        await loadScript(ORT_BASE + (gpu ? "ort.webgpu.min.js" : "ort.wasm.min.js"));
        ort.env.wasm.wasmPaths = ORT_BASE;
        ort.env.wasm.numThreads = 1;
        if (gpu) {
          try {
            const buf = await fetchModel(Site.content.site.carveModelGpu || MODEL_URL_GPU);
            if (S.busy) busy("Starting the AI…", 52);
            S.session = await ort.InferenceSession.create(buf, { executionProviders: ["webgpu"], graphOptimizationLevel: "all" });
            S.ep = "webgpu"; S.model = "ready";
            return true;
          } catch (err) { console.warn("WebGPU AI failed, using the standard one:", err); }
        }
        const buf = await fetchModel(Site.content.site.carveModel || MODEL_URL_DEFAULT);
        if (S.busy) busy("Starting the AI…", 52);
        S.session = await ort.InferenceSession.create(buf, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
        S.ep = "wasm"; S.model = "ready";
        return true;
      } catch (err) {
        console.warn("AI depth unavailable:", err);
        S.model = "failed";
        return false;
      }
    })();
    return modelPromise;
  }
  /* ---------- HD depth from the cloud ---------- */
  const timeout = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(what + " took too long")), ms))]);
  // minimal PNG reader for the 16-bit greyscale depth file (keeps smooth depth, no stair steps)
  async function decodePng16(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf);
    let p = 8, w = 0, h = 0, depthBits = 0, ctype = 0; const idat = [];
    while (p < b.length) {
      const len = dv.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
      if (type === "IHDR") { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); depthBits = b[p + 16]; ctype = b[p + 17]; }
      else if (type === "IDAT") idat.push(b.subarray(p + 8, p + 8 + len));
      else if (type === "IEND") break;
      p += 12 + len;
    }
    if (ctype !== 0 || (depthBits !== 16 && depthBits !== 8)) throw new Error("unexpected PNG type");
    const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const bpp = depthBits / 8, stride = w * bpp, out = new Float32Array(w * h), prev = new Uint8Array(stride), cur = new Uint8Array(stride);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let v = row[i];
        if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
        else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
        cur[i] = v & 255;
      }
      for (let x = 0; x < w; x++) out[y * w + x] = bpp === 2 ? (cur[x * 2] << 8 | cur[x * 2 + 1]) / 65535 : cur[x] / 255;
      prev.set(cur);
    }
    return { D: out, w, h };
  }
  async function hdDepth(crop) {
    const key = "hd|" + S.imgId + "|" + crop.map(Math.round).join(",");
    if (S.hdCache && S.hdCache.key === key) return S.hdCache;
    const [sx, sy, sw, sh] = crop, k = Math.min(1, 1024 / Math.max(sw, sh));
    const cv = document.createElement("canvas"); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    cv.getContext("2d").drawImage(S.img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.92));
    const { Client, handle_file } = await import(GRADIO_URL);
    const client = await timeout(Client.connect(HD_SPACE), 40000, "Connecting to the HD AI");
    const res = await timeout(client.predict("/on_submit", { image: handle_file(blob) }), 150000, "The HD AI");
    const files = res.data || [], f16 = files[2], f8 = files[1];
    let out = null;
    try { out = await decodePng16(await (await fetch(f16.url || f16)).arrayBuffer()); }
    catch (err) {
      const bmp = await createImageBitmap(await (await fetch(f8.url || f8)).blob());
      const c2 = document.createElement("canvas"); c2.width = bmp.width; c2.height = bmp.height;
      const x2 = c2.getContext("2d"); x2.drawImage(bmp, 0, 0); const d = x2.getImageData(0, 0, bmp.width, bmp.height).data;
      out = { D: new Float32Array(bmp.width * bmp.height), w: bmp.width, h: bmp.height };
      for (let i = 0; i < out.D.length; i++) out.D[i] = d[i * 4] / 255;
    }
    levels(out.D, 0.5);
    S.hdCache = { key, ...out };
    return S.hdCache;
  }

  async function aiDepth(crop, res = S.ep === "webgpu" ? 1022 : SMALL_DEVICE ? 518 : 770) {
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

  // Fine detail: after the whole-photo pass, the AI looks again at zoomed-in tiles. Up close it sees faces,
  // hands and small objects it misses from far away. The tiles' fine detail is laid over the whole-photo depth.
  // Finds faces in the photo with a small detector that loads on demand. If it can't load, the carving just skips the face close-ups.
  let faceLib = null;
  async function findFaces(crop) {
    const key = S.imgId + "|" + crop.map(Math.round).join(",");
    if (S.faceCache && S.faceCache.key === key) return S.faceCache.boxes;
    faceLib ||= (async () => {
      const base = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15";
      const api = await import(/* webpackIgnore: true */ base + "/dist/face-api.esm.js");
      await api.nets.tinyFaceDetector.loadFromUri(base + "/model");
      return api;
    })().catch((err) => { faceLib = null; throw err; });
    const api = await Promise.race([faceLib, new Promise((_, no) => setTimeout(() => no(new Error("face finder took too long")), 20000))]);
    const [sx, sy, sw, sh] = crop, sc = Math.min(1, 1024 / Math.max(sw, sh)), cv = document.createElement("canvas");
    cv.width = Math.round(sw * sc); cv.height = Math.round(sh * sc); cv.getContext("2d").drawImage(S.img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    const hits = await api.detectAllFaces(cv, new api.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.35 }));
    const boxes = hits.map((h) => h.box).filter((b) => b.width > cv.width * 0.035).sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 4)
      .map((b) => ({ x: sx + b.x / sc, y: sy + b.y / sc, w: b.width / sc, h: b.height / sc }));
    S.faceCache = { key, boxes };
    return boxes;
  }
  async function fineDepth(kind, crop, n, step) {
    const key = kind + "|" + S.imgId + "|" + crop.map(Math.round).join(",") + "|" + n;
    if (S.fineCache && S.fineCache.key === key) return S.fineCache;
    const run = kind === "hd" ? hdDepth : aiDepth;
    const b0 = await run(crop), base = { D: Float32Array.from(b0.D), w: b0.w, h: b0.h };
    const f = n === 2 ? 0.6 : n < 2 ? 0.6 : 0.45, RW = Math.round(base.w / f), RH = Math.round(base.h / f), N = RW * RH;
    const up = resample(base.D, base.w, base.h, RW, RH, false), sg = 0.02 * Math.max(RW, RH);
    const acc = new Float32Array(N), ws = new Float32Array(N), [sx, sy, sw, sh] = crop;
    let done = 0, good = 0;
    const one = async (i, j) => {
      try {
        const tw = sw * f, th = sh * f, t = await run([sx + (sw - tw) * i / (n - 1), sy + (sh - th) * j / (n - 1), tw, th].map(Math.round));
        const gw = Math.round(RW * f), gh = Math.round(RH * f), gx0 = Math.round((RW - gw) * i / (n - 1)), gy0 = Math.round((RH - gh) * j / (n - 1));
        const d = resample(t.D, t.w, t.h, gw, gh, false);
        // match the tile's scale to the whole-photo depth
        let sd = 0, sb = 0, m = 0; for (let y = 0; y < gh; y += 3) for (let x = 0; x < gw; x += 3) { sd += d[y * gw + x]; sb += up[(gy0 + y) * RW + gx0 + x]; m++; }
        sd /= m; sb /= m; let cv = 0, vr = 0; for (let y = 0; y < gh; y += 3) for (let x = 0; x < gw; x += 3) { const a = d[y * gw + x] - sd; cv += a * (up[(gy0 + y) * RW + gx0 + x] - sb); vr += a * a; }
        const a = cv / (vr || 1); if (!(a > 0.02)) throw new Error("tile did not match");
        const lo = gauss(d, gw, gh, sg), fe = 0.2;
        for (let y = 0; y < gh; y++) { const wy = Math.min(j > 0 ? y / (gh * fe) : 1, j < n - 1 ? (gh - 1 - y) / (gh * fe) : 1, 1);
          for (let x = 0; x < gw; x++) { const w = Math.max(0.001, Math.min(wy, i > 0 ? x / (gw * fe) : 1, i < n - 1 ? (gw - 1 - x) / (gw * fe) : 1)), k = (gy0 + y) * RW + gx0 + x; acc[k] += (d[y * gw + x] - lo[y * gw + x]) * a * w; ws[k] += w; } }
        good++;
      } catch (err) { console.warn("detail tile skipped:", err); }
      done++; step && step(done, n * n);
    };
    const jobs = []; if (n >= 2) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) jobs.push([i, j]);
    if (kind === "hd") await Promise.all(jobs.map(([i, j]) => one(i, j))); else for (const [i, j] of jobs) await one(i, j);
    const lowB = gauss(up, RW, RH, sg), D = new Float32Array(N);
    for (let k = 0; k < N; k++) { const t = Math.min(1, ws[k]); D[k] = lowB[k] + (ws[k] > 0 ? acc[k] / ws[k] : 0) * t + (up[k] - lowB[k]) * (1 - t); }
    // Faces get their own close-up: from up close the AI sees eyelids, the eyeball, nostrils and lips as real shapes.
    const faces = [], FH = new Float32Array(N);   // FH: what the face close-ups add, kept apart so later smoothing can't blur the eyelids away
    try {
      const found = await findFaces(crop);
      let fd = 0;
      const face = async (b) => {
        try {
          const side = Math.min(sw, sh, Math.max(b.w, b.h) * 1.9), cx = b.x + b.w / 2, cy = b.y + b.h * 0.45;
          const bx = Math.min(sx + sw - side, Math.max(sx, cx - side / 2)), by = Math.min(sy + sh - side, Math.max(sy, cy - side / 2));
          const t = await run([bx, by, side, side].map(Math.round));
          const gw = Math.max(8, Math.round(side / sw * RW)), gh = Math.max(8, Math.round(side / sh * RH)), gx0 = Math.min(RW - gw, Math.max(0, Math.round((bx - sx) / sw * RW))), gy0 = Math.min(RH - gh, Math.max(0, Math.round((by - sy) / sh * RH)));
          const d = resample(t.D, t.w, t.h, gw, gh, false), sgF = Math.max(2, 0.16 * Math.max(gw, gh));
          let sd = 0, sb = 0, m = 0; for (let y = 0; y < gh; y += 2) for (let x = 0; x < gw; x += 2) { sd += d[y * gw + x]; sb += D[(gy0 + y) * RW + gx0 + x]; m++; }
          sd /= m; sb /= m; let cv = 0, vr = 0; for (let y = 0; y < gh; y += 2) for (let x = 0; x < gw; x += 2) { const a = d[y * gw + x] - sd; cv += a * (D[(gy0 + y) * RW + gx0 + x] - sb); vr += a * a; }
          const a = cv / (vr || 1); if (!(a > 0.02)) throw new Error("face close-up did not match");
          const cur = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) cur[y * gw + x] = D[(gy0 + y) * RW + gx0 + x];
          const loD = gauss(d, gw, gh, sgF), loC = gauss(cur, gw, gh, sgF), fe = 0.22;
          for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
            const w = smooth(0, 1, Math.min(x / (gw * fe), (gw - 1 - x) / (gw * fe), y / (gh * fe), (gh - 1 - y) / (gh * fe), 1)), k = (gy0 + y) * RW + gx0 + x, q = y * gw + x;
            FH[k] += (loC[q] + (d[q] - loD[q]) * a - D[k]) * w;
          }
          faces.push({ x: (b.x - sx) / sw, y: (b.y - sy) / sh, w: b.w / sw, h: b.h / sh });
        } catch (err) { console.warn("face close-up skipped:", err); }
        fd++; step && step(fd, found.length, true);
      };
      if (kind === "hd") await Promise.all(found.map(face)); else for (const b of found) await face(b);
    } catch (err) { console.warn("face detection unavailable:", err); }
    return (S.fineCache = { key, D, w: RW, h: RH, tiles: good, faces, FH: faces.length ? FH : null });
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

  // Takes the grain out of an AI depth map without losing shapes: the quietest areas (cheeks, forehead, plain cloth) show how
  // strong the grain is, and fine detail is kept only where it clearly rises above that. Zeros are "nothing here" and are ignored.
  function calm(a, nx, ny, strength = 1) {
    const n = nx * ny, sc = Math.max(nx, ny) / 640, soft = gauss(a, nx, ny, 1.3 * sc), lo = gauss(a, nx, ny, 6 * sc), sq = new Float32Array(n);
    for (let k = 0; k < n; k++) { const d = soft[k] - lo[k]; sq[k] = d * d; }
    const v = gauss(sq, nx, ny, 3.2 * sc), pick = []; for (let k = 0; k < n; k += 7) if (a[k] !== 0) pick.push(Math.max(0, v[k]));
    if (pick.length < 50) return a;
    pick.sort((p, q) => p - q);
    const grain = pick[Math.floor(pick.length * 0.3)] * 3.2 * strength + 1e-9, o = new Float32Array(n);
    for (let k = 0; k < n; k++) { const e = Math.max(0, v[k]), w = e <= grain ? 0 : (e - grain) / e; o[k] = a[k] === 0 ? 0 : lo[k] + (soft[k] - lo[k]) * w; }
    return o;
  }

  /* ---------- photo -> height ---------- */
  function cfg() {
    const a = S.adj;
    let src = a.src;
    if (src === "hd" && S.hdFailed) src = "ai";
    if (src === "ai" && S.model === "failed") src = "photo";
    const fr = S.frame.k !== "none", bare = S.shape === "oval" && !fr, total = a.depth + (fr ? S.frame.h : 0);
    return { ...STYLES[S.style], ...a, src, shape: S.shape, border: bare ? a.border : 0, fade: bare ? a.fade : 0, total, stock: Math.max(a.stock, Math.ceil((total + 0.125) * 8) / 8) };
  }
  /* ---------- background removal ---------- */
  // threshold that best splits near from far (Otsu), on 0..1 values
  function otsu(a, mask) {
    const bins = 64, hist = new Float64Array(bins); let tot = 0;
    for (let k = 0; k < a.length; k++) { hist[Math.min(bins - 1, Math.floor(a[k] * bins))]++; tot++; }
    let sum = 0; for (let b = 0; b < bins; b++) sum += b * hist[b];
    let wB = 0, sB = 0, best = 0, thr = 0.3;
    for (let b = 0; b < bins; b++) {
      wB += hist[b]; if (!wB) continue; const wF = tot - wB; if (!wF) break;
      sB += b * hist[b]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
      if (v > best) { best = v; thr = (b + 0.5) / bins; }
    }
    return thr;
  }
  // photo without AI: grow the background in from the edges by colour similarity
  function colorMask(d, nx, ny, tol) {
    const n = nx * ny, rgb = (k) => [d[k * 4], d[k * 4 + 1], d[k * 4 + 2]];
    const border = [];
    for (let i = 0; i < nx; i++) border.push(i, (ny - 1) * nx + i);
    for (let j = 1; j < ny - 1; j++) border.push(j * nx, j * nx + nx - 1);
    const med = [0, 1, 2].map((c) => { const v = border.map((k) => d[k * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const bg = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
    for (const k of border) if (!bg[k] && dist(rgb(k), med) < tol * 1.3) { bg[k] = 1; q[qt++] = k; }
    while (qh < qt) {
      const k = q[qh++], i = k % nx, j = (k / nx) | 0, ck = rgb(k);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const m = jj * nx + ii; if (bg[m]) continue;
        const cm = rgb(m), dm = dist(cm, med);
        if (dm < tol || (dist(cm, ck) < tol * 0.3 && dm < tol * 2.2)) { bg[m] = 1; q[qt++] = m; }
      }
    }
    const mask = new Float32Array(n);   // grid rows run bottom-up
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) mask[j * nx + i] = bg[(ny - 1 - j) * nx + i] ? 0 : 1;
    return mask;
  }
  function cleanMask(m, nx, ny, r) {
    const b = boxBlur(boxBlur(m, nx, ny, r), nx, ny, r);
    for (let k = 0; k < b.length; k++) b[k] = smooth(0.35, 0.65, b[k]);
    return b;
  }

  /* ---------- bas-relief: squeeze big height changes, keep small ones (gradient domain) ---------- */
  function poisson(div, nx, ny) {
    // solve laplacian(h) = div with free (Neumann) edges, coarse-to-fine Gauss-Seidel
    const L = [{ rhs: div, nx, ny }];
    while (Math.min(L[L.length - 1].nx, L[L.length - 1].ny) > 12) {
      const p = L[L.length - 1], cx = Math.ceil(p.nx / 2), cy = Math.ceil(p.ny / 2), r = new Float32Array(cx * cy), c = new Float32Array(cx * cy);
      for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) { const k = (j >> 1) * cx + (i >> 1); r[k] += p.rhs[j * p.nx + i]; c[k]++; }
      for (let k = 0; k < r.length; k++) r[k] = r[k] / c[k] * 4;   // twice the spacing: 4x the right-hand side
      L.push({ rhs: r, nx: cx, ny: cy });
    }
    let h = null;
    for (let l = L.length - 1; l >= 0; l--) {
      const { rhs, nx: w, ny: hh } = L[l];
      const cur = new Float32Array(w * hh);
      if (h) { const pw = L[l + 1].nx; for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) cur[j * w + i] = h[(j >> 1) * pw + (i >> 1)]; }
      const iters = l === L.length - 1 ? 300 : 60;
      for (let it = 0; it < iters; it++) {
        for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
          const k = j * w + i; let s = 0, c = 0;
          if (i > 0) { s += cur[k - 1]; c++; } if (i < w - 1) { s += cur[k + 1]; c++; }
          if (j > 0) { s += cur[k - w]; c++; } if (j < hh - 1) { s += cur[k + w]; c++; }
          cur[k] = (s - rhs[k]) / c;
        }
      }
      h = cur;
    }
    return h;
  }
  function basRelief(a, nx, ny, strength, mask) {
    const n = nx * ny, gx = new Float32Array(n), gy = new Float32Array(n), alpha = 4 + strength * 60;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      let x = i < nx - 1 ? a[k + 1] - a[k] : 0, y = j < ny - 1 ? a[k + nx] - a[k] : 0;
      // silhouette jumps against the background are left to the mask, not the relief
      if (mask && i < nx - 1 && Math.abs(mask[k + 1] - mask[k]) > 0.5) x = 0;
      if (mask && j < ny - 1 && Math.abs(mask[k + nx] - mask[k]) > 0.5) y = 0;
      gx[k] = x / (1 + alpha * Math.abs(x)); gy[k] = y / (1 + alpha * Math.abs(y));
    }
    const div = new Float32Array(n);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; div[k] = gx[k] - (i > 0 ? gx[k - 1] : 0) + gy[k] - (j > 0 ? gy[k - nx] : 0); }
    return poisson(div, nx, ny);
  }

  /* ---------- photo -> height ---------- */
  // Sculpted relief from AI depth: the height is spent where the picture is, and every jump in depth
  // (a person in front of a wall) becomes a rounded shoulder, so figures stand up like carved forms.
  function sculpt(depth, nx, ny, eq, round, mask) {
    const n = nx * ny, D = Float32Array.from(depth);
    if (mask) levels(D, 0.5, mask); else levels(D, 0.5);
    const hist = new Float32Array(1024); for (let k = 0; k < n; k++) hist[Math.min(1023, D[k] * 1023 | 0)]++;
    let acc = 0; for (let b = 0; b < 1024; b++) { acc += hist[b]; hist[b] = acc / n; }
    for (let k = 0; k < n; k++) D[k] = (1 - eq) * D[k] + eq * hist[Math.min(1023, D[k] * 1023 | 0)];
    levels(D, 0.5);
    const L = SMALL_DEVICE ? 72 : 128, r = Math.max(1.5, round * Math.max(nx, ny)), out = new Float32Array(n), dist = new Float32Array(n);
    const A = 1, B = 1.4142, BIG = 1e9;
    for (let l = 0; l < L; l++) {
      const t = (l + 0.5) / L;
      for (let k = 0; k < n; k++) dist[k] = D[k] > t ? BIG : 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i; let v = dist[k]; if (!v) continue;
        if (i > 0) v = Math.min(v, dist[k - 1] + A);
        if (j > 0) { v = Math.min(v, dist[k - nx] + A); if (i > 0) v = Math.min(v, dist[k - nx - 1] + B); if (i < nx - 1) v = Math.min(v, dist[k - nx + 1] + B); }
        dist[k] = v;
      }
      for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
        const k = j * nx + i; let v = dist[k]; if (!v) continue;
        if (i < nx - 1) v = Math.min(v, dist[k + 1] + A);
        if (j < ny - 1) { v = Math.min(v, dist[k + nx] + A); if (i < nx - 1) v = Math.min(v, dist[k + nx + 1] + B); if (i > 0) v = Math.min(v, dist[k + nx - 1] + B); }
        dist[k] = v;
        const u = Math.min(1, v / r);
        out[k] += 0.5 * Math.sqrt(1 - (1 - u) * (1 - u)) + 0.5 * u * (2 - u);
      }
    }
    for (let k = 0; k < n; k++) out[k] /= L;
    // the stacked layers leave faint contour rings on gentle slopes: smooth those away, keep real edges
    let o = out; for (let p = 0; p < 3; p++) o = bilateral(o, nx, ny, 0.012);
    return o;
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
    const gRaw = new Float32Array(n); for (let k = 0; k < n; k++) gRaw[k] = Math.pow(g[k], 0.45);   // lifted copy, so strands in dark hair are not lost
    levels(g, 1);
    if (c.invert) for (let k = 0; k < n; k++) g[k] = 1 - g[k];
    for (let p = 0; p < c.denoise; p++) g = bilateral(g, nx, ny, 0.08);

    // 1. AI depth (near = 1)
    let ai = null, depth = null, usedAI = false, faceFine = null;
    S.depthBy = "photo";
    if (c.src === "hd") {
      try {
        busy("HD AI is reading the depth of your photo… (usually 10–40 seconds)", 10, 68, 25); await frame();
        const passes = c.fine ?? 2;
        const hd = await fineDepth("hd", crop, passes, (d, t, face) => busy(face ? `HD AI is taking a close-up of each face… (${d} of ${t})` : `HD AI is looking closer for fine detail… (${d} of ${t})`, face ? 69 + 3 * d / t : 30 + 38 * d / t));
        S.tiles = hd.tiles; S.faces = hd.faces || [];
        if (job !== S.job) return false;
        depth = resample(hd.D, hd.w, hd.h, nx, ny);
        depth = bilateral(depth, nx, ny, hd.tiles ? 0.012 : 0.04);
        if (hd.FH) { faceFine = calm(resample(hd.FH, hd.w, hd.h, nx, ny), nx, ny); for (let k = 0; k < n; k++) depth[k] += faceFine[k] * 1.25; }
        usedAI = true; S.depthBy = "hd";
      } catch (err) {
        console.warn("HD depth unavailable:", err);
        S.hdFailed = true;
        if (job !== S.job) return false;
        busy("The HD AI is busy, using the AI on this device instead…", 12);
        await ensureModel();
        if (job !== S.job) return false;
        c = { ...c, src: S.session ? "ai" : "photo" };
      }
    }
    if (c.src === "ai" && S.session) {
      busy("The AI is reading the depth of your photo…", 55, 72, SMALL_DEVICE ? 14 : 6);
      await sleep(30);
      ai = await fineDepth("ai", crop, c.fine ?? 2, (d, t, face) => busy(face ? `The AI is taking a close-up of each face… (${d} of ${t})` : `The AI is looking closer for fine detail… (${d} of ${t})`, face ? 72 + 1.5 * d / t : 58 + 14 * d / t));
      S.tiles = ai.tiles; S.faces = ai.faces || [];
      if (job !== S.job) return false;
      depth = resample(ai.D, ai.w, ai.h, nx, ny);
      for (let p = 0; p < (ai.tiles ? 1 : 2); p++) depth = bilateral(depth, nx, ny, ai.tiles ? 0.015 : 0.05);
      if (ai.FH) { faceFine = calm(resample(ai.FH, ai.w, ai.h, nx, ny), nx, ny); for (let k = 0; k < n; k++) depth[k] += faceFine[k] * 1.25; }
      usedAI = true; S.depthBy = "ai";
    }
    busy("Shaping the relief…", 74); await frame();

    // 2. remove the background (AI: by depth; photo: by colour from the edges)
    let mask = null;
    if (c.bg === "floor") {
      busy("Removing the background…", 78); await frame();
      if (usedAI) {
        if (S.adj.cutAuto !== false) S.adj.cut = Math.round(Math.min(0.8, Math.max(0.05, otsu(depth) - 0.04)) * 100) / 100;
        const t = S.adj.cut, sf = c.soft || 0.04;
        mask = new Float32Array(n); for (let k = 0; k < n; k++) mask[k] = smooth(t - sf, t + sf, depth[k]);
        if (S.plainBg) {   // a plain backdrop: trust its colour, and let depth add back only what touches the subject (dark hair on a black backdrop)
          const mc = cleanMask(colorMask(d, nx, ny, 20), nx, ny, Math.max(2, Math.round(0.006 * Math.max(nx, ny)))), near = boxBlur(mc, nx, ny, Math.max(2, Math.round(0.05 * Math.max(nx, ny))));
          for (let k = 0; k < n; k++) mask[k] = Math.max(mc[k], mask[k] * smooth(0.02, 0.15, near[k]));
        }
      } else mask = colorMask(d, nx, ny, 14 + (S.adj.cut ?? 0.25) * 150);
      mask = cleanMask(mask, nx, ny, Math.max(1, Math.round(0.03 / dx)));
    }

    // 3. the big shape: AI depth or the photo's shading, with big height jumps squeezed (bas-relief)
    let shape = usedAI ? Float32Array.from(depth) : Float32Array.from(g);
    if (mask) levels(shape, 0.5, mask); else levels(shape, 0.5);
    const bend = () => { if (c.curve !== 1) { const pw = 1 / c.curve; for (let k = 0; k < n; k++) shape[k] = 1 - Math.pow(1 - Math.min(1, Math.max(0, shape[k])), pw); } };
    if (usedAI) { busy("Sculpting the relief…", 83); await frame(); shape = sculpt(depth, nx, ny, Math.min(0.95, c.flat), c.round ?? 0.045, mask); bend(); }
    else { bend(); if (c.flat > 0) { busy("Sculpting the relief…", 83); await frame(); shape = basRelief(shape, nx, ny, c.flat, mask); } }
    if (mask) levels(shape, 0.5, mask); else levels(shape, 0.5);

    // 4. roundness: a smooth dome over the subject so it rises off the background
    if (mask && c.pillow > 0) {
      let p = Float32Array.from(mask); const r = Math.max(1, Math.round(Math.min(W, H) * 0.1 / dx));
      for (let it = 0; it < 3; it++) p = boxBlur(p, nx, ny, r);
      levels(p, 0.5, mask);
      for (let k = 0; k < n; k++) p[k] = Math.pow(Math.max(0, p[k]), 0.75) * mask[k];
      const wp = usedAI ? c.pillow * 0.6 : c.pillow;
      for (let k = 0; k < n; k++) shape[k] = shape[k] * (1 - wp) + p[k] * wp;
    }

    busy("Adding fine detail…", 90); await frame();
    // 5. fine detail: crisp small forms from the AI depth, then texture from the photo (hair, fur, fabric)
    let h = shape, texAdd = null;
    if (mask) levels(h, 0.3, mask); else levels(h, 0.3);
    if (usedAI && c.detail > 0) {
      const lo = gauss(depth, nx, ny, Math.max(1, 0.012 * Math.max(nx, ny))), lo2 = gauss(depth, nx, ny, Math.max(2, 0.05 * Math.max(nx, ny)));
      for (let k = 0; k < n; k++) { const a = 0.025 * Math.tanh((depth[k] - lo[k]) / 0.025), b = 0.05 * Math.tanh((depth[k] - lo2[k]) / 0.05); h[k] += (a * (S.tiles ? 3.4 : 1.6) + b * 0.6) * c.detail; }   // soft-limited so outlines don't ring
    }
    if (c.detail > 0) {
      // photo texture: with AI depth only a light touch of fine detail (eyes, mouth, hair), never an embossed photo
      if (usedAI) {
        // Texture from the photo (hair strands, fur, fabric folds). It is measured against the local contrast, so dark hair
        // on a dark background still shows its strands, and smooth skin or a plain wall stays smooth.
        const sc = Math.max(nx, ny) / 640, hi = gauss(gRaw, nx, ny, 0.7 * sc), lo = gauss(gRaw, nx, ny, 3.2 * sc), band = new Float32Array(n), sq = new Float32Array(n);
        for (let k = 0; k < n; k++) { band[k] = hi[k] - lo[k]; sq[k] = band[k] * band[k]; }
        const v = gauss(sq, nx, ny, 9 * sc), tex = c.tex ?? 1;
        const faceW = new Float32Array(n);   // 1 inside a face: there the close-up depth gives the shape, so dark irises, brows and lips must not carve as pits
        for (const fc of S.faces || []) { const cx = (fc.x + fc.w / 2) * nx, cy = (1 - fc.y - fc.h / 2) * ny, rx = fc.w * nx * 0.62, ry = fc.h * ny * 0.66;
          for (let j = Math.max(0, Math.floor(cy - ry)); j < Math.min(ny, cy + ry); j++) for (let i = Math.max(0, Math.floor(cx - rx)); i < Math.min(nx, cx + rx); i++) { const e = Math.hypot((i - cx) / rx, (j - cy) / ry); faceW[j * nx + i] = Math.max(faceW[j * nx + i], smooth(1, 0.75, e)); } }
        const faceLo = faceFine ? gauss(faceFine, nx, ny, Math.max(1.5, 0.008 * Math.max(nx, ny))) : null, FACE_GAIN = 7;
        texAdd = new Float32Array(n);   // added after the smoothing step, which would otherwise wipe the strands out
        // keep texture where the photo has a clear direction (strands, ribs, grain) and drop it where it is just speckle
        const jx = new Float32Array(n), jy = new Float32Array(n), jxy = new Float32Array(n);
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, gx = hi[k + 1] - hi[k - 1], gy = hi[k + nx] - hi[k - nx]; jx[k] = gx * gx; jy[k] = gy * gy; jxy[k] = gx * gy; }
        const eg = new Float32Array(n);   // outlines between near and far things are already sharp: photo texture there only adds a beaded edge
        for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; eg[k] = Math.abs(depth[k + 1] - depth[k - 1]) + Math.abs(depth[k + nx] - depth[k - nx]); }
        const edge = gauss(eg, nx, ny, 1.5 * sc);
        const Jx = gauss(jx, nx, ny, 4 * sc), Jy = gauss(jy, nx, ny, 4 * sc), Jxy = gauss(jxy, nx, ny, 4 * sc);
        for (let k = 0; k < n; k++) {
          const coh = Math.sqrt((Jx[k] - Jy[k]) * (Jx[k] - Jy[k]) + 4 * Jxy[k] * Jxy[k]) / (Math.max(0, Jx[k] + Jy[k]) + 1e-7), w = 0.12 + 0.88 * smooth(0.22, 0.6, coh);
          const t = band[k] / (Math.sqrt(Math.max(0, v[k])) + 0.012), add = Math.max(-2, Math.min(2, t)) * 0.024 * Math.min(1, w) * tex * c.detail; texAdd[k] = add === add ? add * (1 - 0.85 * faceW[k]) * (1 - smooth(0.012, 0.04, edge[k])) : 0;
          if (faceFine) texAdd[k] += 0.02 * Math.tanh((faceFine[k] - faceLo[k]) * FACE_GAIN / 0.02) * c.detail / 0.7;   // eyelids, lips, nostrils: crisp, after the smoothing step   // a blur of zeros can dip a hair below zero: never let that become a hole h[k] += band[k] * 0.1 * c.detail * (1 - 0.6 * faceW[k]);
        }
      } else {
        const lo = gauss(g, nx, ny, Math.max(1, c.dsize / dx)), amt = c.detail * 0.3;
        for (let k = 0; k < n; k++) h[k] += (g[k] - lo[k]) * amt;
      }
    }

    // 6. background to a flat floor
    if (mask) {
      levels(h, 0.5, mask);
      const Lf = c.lift || 0;
      for (let k = 0; k < n; k++) h[k] = (Lf + (1 - Lf) * h[k]) * mask[k];
    } else levels(h, 0.5);

    // 7. border / oval frame
    if (c.border > 0 || c.fade > 0) {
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
    for (let k = 0; k < n; k++) if (!(h[k] === h[k])) h[k] = 0;
    if (texAdd) for (let k = 0; k < n; k++) { if (h[k] < 0.995) h[k] = Math.min(1, Math.max(0, h[k] + texAdd[k] * (mask ? mask[k] : 1))); }
    for (let k = 0; k < n; k++) h[k] = Math.min(1, Math.max(0, h[k]));
    if (job !== S.job) return false;
    Object.assign(S, { pic: { h, nx, ny, dx, W, H, mask }, crop, usedAI, ai });
    putFrame();
    return true;
  }
  // sets the finished picture into its frame (quick, so trying frames doesn't run the AI again)
  function putFrame() {
    const c = cfg(), { h, nx, ny, dx, W, H } = S.pic, F = FRAMES[S.frame.k];
    if (!F.h) { const Z = new Float32Array(h.length); for (let k = 0; k < Z.length; k++) Z[k] = (h[k] - 1) * c.depth; Object.assign(S, { Z, H01: h, nx, ny, dx, gW: W, gH: H }); return; }
    const m = Math.max(3, Math.round(S.frame.w / dx)), w = m * dx, NX = nx + 2 * m, NY = ny + 2 * m, Z = new Float32Array(NX * NY), H01 = new Float32Array(NX * NY), oval = S.shape === "oval", amp = S.frame.h + 0.55 * c.depth;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, v = frameAt(F, oval, W, H, w, (i - m) * dx, (j - m) * dx);
      Z[k] = v == null ? (h[(j - m) * nx + i - m] - 1) * c.depth - S.frame.h : -(1 - Math.min(1, Math.max(0, v))) * amp;
      H01[k] = 1 + Z[k] / c.total;
    }
    Object.assign(S, { Z, H01, nx: NX, ny: NY, dx, gW: W + 2 * w, gH: H + 2 * w });
  }
  // small shaded picture of a frame's corner for the buttons
  function frameThumb(k) {
    const N = 132, cv = document.createElement("canvas"); cv.width = cv.height = N; const x = cv.getContext("2d"), im = x.createImageData(N, N), F = FRAMES[k], z = new Float32Array(N * N), a = 6, w = 1, sc = 2.3 / N, amp = 0.32;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = F.h ? frameAt(F, false, a, a, w, i * sc - w, a + w - j * sc) : null; z[j * N + i] = (v == null ? 0.05 : v) * amp; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const p = (J, I) => z[Math.min(N - 1, Math.max(0, J)) * N + Math.min(N - 1, Math.max(0, I))], gx = (p(j, i + 1) - p(j, i - 1)) / (2 * sc), gy = (p(j + 1, i) - p(j - 1, i)) / (2 * sc), l = Math.max(0, Math.min(1.25, (0.5 * gx + 0.55 * gy + 0.68) / Math.hypot(gx, gy, 1) + 0.22)), q = (j * N + i) * 4;
      im.data[q] = 188 * l; im.data[q + 1] = 146 * l; im.data[q + 2] = 104 * l; im.data[q + 3] = 255;
    }
    x.putImageData(im, 0, 0); return cv.toDataURL();
  }
  const frameText = () => S.frame.k === "none" ? "No frame" : `${FRAMES[S.frame.k].label}, ${inch(S.frame.w)} wide`;
  const fullSize = () => { const e = S.frame.k === "none" ? 0 : 2 * S.frame.w; return `${inch(S.W + e)} × ${inch(S.H + e)}`; };
  function renderFrame() {
    const b = $("cv-frame"); if (!b) return;
    renderFrame.thumbs ||= Object.fromEntries(Object.keys(FRAMES).map((k) => [k, frameThumb(k)]));
    b.innerHTML = `<div class="frame-grid">${Object.entries(FRAMES).map(([k, v]) => `<button type="button" class="frame-opt${k === S.frame.k ? " on" : ""}" data-frame="${k}"><img src="${renderFrame.thumbs[k]}" alt="">${esc(v.label)}</button>`).join("")}</div>
      ${S.frame.k === "none" ? "" : `<div class="adj-boxes" style="margin-top:14px"><label class="range"><span>Frame width</span><output>${inch(S.frame.w)}</output><input type="range" data-fr="w" min="0.4" max="4" step="0.05" value="${S.frame.w}"></label>
      <label class="range"><span>Frame height above the picture</span><output>${inch(S.frame.h)}</output><input type="range" data-fr="h" min="0" max="0.75" step="0.05" value="${S.frame.h}"></label></div>
      <p class="adj-hint" style="margin:10px 0 0">The frame is carved from the same board and goes around your picture. Finished size: <b id="cv-full">${fullSize()}</b></p>`}`;
    Site.numberBoxes(b);
    b.querySelectorAll("[data-frame]").forEach((q) => q.addEventListener("click", () => {
      const was = S.frame.k; S.frame.k = q.dataset.frame;
      if (was === "none" && !S.frame.set) { S.frame.set = true; S.frame.w = Math.max(0.5, Math.round(Math.min(S.W, S.H) * 0.12 * 4) / 4); }
      renderFrame(); renderAdj(); reframe(S.shape === "oval" && (was === "none") !== (S.frame.k === "none"), was === "none" || S.frame.k === "none");
    }));
    b.querySelectorAll("[data-fr]").forEach((i) => i.addEventListener("input", () => { S.frame[i.dataset.fr] = parseFloat(i.value); const f = $("cv-full"); if (f) f.textContent = fullSize(); clearTimeout(adjTimer); adjTimer = setTimeout(() => reframe(false, i.dataset.fr === "w"), 160); }));
  }
  function reframe(full, refit) {
    updateSummary(); if (!S.Z) return;
    if (full) { rebuild(false); return; }
    putFrame(); buildPreview(!refit); drawMinis();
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
    const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 500); cam.up.set(0, 1, 0);
    const hemi = new THREE.HemisphereLight(0xfff3e4, 0x2a1e16, 0.32); sc.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.35); sc.add(sun);
    const rim = new THREE.DirectionalLight(0xffb98a, 0.25); sc.add(rim);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0 });
    Object.assign(R3, { r, sc, cam, sun, rim, mat, hemi, yaw: 0, pitch: 0.3, dist: 20, tgt: new THREE.Vector3() });
    setWood();
  }
  function setWood() {
    if (!R3.mat) return;
    if (R3.mat.map) { R3.mat.map.dispose(); R3.mat.map = null; }
    if (S.look === "clay") {
      // plain studio clay shows every detail of the relief
      R3.mat.color.set(0xd9d5cf).convertSRGBToLinear(); R3.mat.roughness = 0.78; R3.sun.intensity = 1.15; R3.hemi.intensity = 0.2; R3.rim.intensity = 0.12;
      R3.rim.color.set(0xdde6ff); R3.hemi.color.set(0xffffff); R3.hemi.groundColor.set(0x3a3d44);
    } else {
      R3.mat.map = grainTexture(WOODS[S.wood].color); R3.mat.color.set(0xffffff); R3.mat.roughness = 0.72; R3.sun.intensity = 1.35; R3.hemi.intensity = 0.32; R3.rim.intensity = 0.25;
      R3.rim.color.set(0xffb98a); R3.hemi.color.set(0xfff3e4); R3.hemi.groundColor.set(0x2a1e16);
    }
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
      if (pts.size === 1) { cancelAnimationFrame(R3.anim); markView(""); R3.yaw = Math.min(1.45, Math.max(-1.45, R3.yaw - (e.clientX - px) * 0.008)); R3.pitch = Math.min(1.45, Math.max(-1.45, R3.pitch + (e.clientY - py) * 0.008)); draw(); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { R3.dist *= pinch / d; draw(); } pinch = d; }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up);
    view.addEventListener("wheel", (e) => { if (!S.Z) return; e.preventDefault(); R3.dist = Math.min(R3.maxD || 200, Math.max(R3.minD || 1, R3.dist * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
  }
  const VIEWS = { front: [0, 0, "Front"], tilt: [0, 0.34, "Tilted"], left: [-0.75, 0.18, "Left"], right: [0.75, 0.18, "Right"] };
  const markView = (k) => el && el.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === k));
  function goView(k) {   // glide to a preset view
    const [y1, p1] = VIEWS[k], y0 = R3.yaw, p0 = R3.pitch, d0 = R3.dist, d1 = R3.fit || R3.dist, t0 = performance.now();
    cancelAnimationFrame(R3.anim); markView(k);
    const step = (now) => { const t = Math.min(1, (now - t0) / 320), e = 1 - Math.pow(1 - t, 3); R3.yaw = y0 + (y1 - y0) * e; R3.pitch = p0 + (p1 - p0) * e; R3.dist = d0 + (d1 - d0) * e; draw(); if (t < 1) R3.anim = requestAnimationFrame(step); };
    R3.anim = requestAnimationFrame(step);
  }
  function draw() {
    if (!R3.r) return;
    // the piece is looked at like a picture: it always stays upright, dragging only turns it left/right or tips it back
    const { cam, tgt, yaw, pitch, dist, sun, rim } = R3, L = Math.max(S.gW || S.W, S.gH || S.H) * 2;
    cam.position.set(tgt.x + dist * Math.sin(yaw) * Math.cos(pitch), tgt.y - dist * Math.sin(pitch), tgt.z + dist * Math.cos(yaw) * Math.cos(pitch));
    cam.lookAt(tgt);
    sun.position.set(tgt.x - L * 0.75, tgt.y + L * 0.95, tgt.z + L * 0.42);   // low, raking light shows the relief like a shop light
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
    if (!keepView) { cancelAnimationFrame(R3.anim); R3.fit = fit * 1.02; R3.dist = R3.fit; R3.yaw = VIEWS.tilt[0]; R3.pitch = VIEWS.tilt[1]; markView("tilt"); }
    draw();
  }

  /* ---------- outputs for the order email ---------- */
  function stlBlob() {
    const c = cfg(), k = Math.min(1, ((S.frame.k === "none" ? STL_SAMPLES : STL_SAMPLES + 40) - 1) / (Math.max(S.nx, S.ny) - 1));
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
      const x = out.getContext("2d"); x.fillStyle = Site.stageColor(); x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0);
      out.toBlob(res, "image/jpeg", 0.9);
    });
  }

  /* ---------- thumbnails ---------- */
  function drawMinis() {
    const m = $("cv-minis"); if (!m) return;
    m.hidden = !S.Z;
    if (!S.Z) return;
    const PC = S.pic, tw = 320, th = Math.max(1, Math.round(tw * PC.H / PC.W));
    const p = $("cv-m-photo"); p.width = tw; p.height = th;
    const px = p.getContext("2d"); px.fillStyle = "#fff"; px.fillRect(0, 0, tw, th); px.drawImage(S.img, ...S.crop, 0, 0, tw, th);
    if (PC.mask) {
      const im = px.getImageData(0, 0, tw, th);
      for (let y = 0; y < th; y++) for (let X = 0; X < tw; X++) {
        const i = Math.min(PC.nx - 1, Math.round(X / (tw - 1) * (PC.nx - 1))), j = PC.ny - 1 - Math.min(PC.ny - 1, Math.round(y / (th - 1) * (PC.ny - 1)));
        const m = PC.mask[j * PC.nx + i], o = (y * tw + X) * 4, chk = ((X >> 3) + (y >> 3)) & 1 ? 46 : 34;
        for (let c = 0; c < 3; c++) im.data[o + c] = im.data[o + c] * m + chk * (1 - m);
      }
      px.putImageData(im, 0, 0);
    }
    const d = $("cv-m-depth"); d.width = tw; d.height = th;
    const dx = d.getContext("2d"), im = dx.createImageData(tw, th);
    for (let y = 0; y < th; y++) for (let X = 0; X < tw; X++) {
      const i = Math.min(PC.nx - 1, Math.round(X / (tw - 1) * (PC.nx - 1))), j = PC.ny - 1 - Math.min(PC.ny - 1, Math.round(y / (th - 1) * (PC.ny - 1)));
      const v = Math.round(PC.h[j * PC.nx + i] * 255), o = (y * tw + X) * 4;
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
        busy(S.model === "loading" ? `Downloading the AI depth model (one time only)… ${S.modelPct}%` : "Getting the AI ready…", 10 + S.modelPct * 0.4);
        await ensureModel();
        if (job !== S.job) return;
      }
      busy(S.img && S.Z ? "Updating your carving…" : "Getting started…", 8); await frame();
      const ok = await heightmap(c, job);
      if (!ok || job !== S.job) return;
      busy("Building the 3D model…", 96); await frame();
      buildPreview(keepView);
      drawMinis();
      const ci = el && el.querySelector('#cv-adj [data-k="cut"]');
      if (ci && S.adj.cutAuto !== false) { ci.value = S.adj.cut; ci.dispatchEvent(new Event("sync")); const o = el.querySelector('#cv-adj [data-o="cut"]'); if (o) o.textContent = Math.round(S.adj.cut * 100) + "%"; }
      updateSummary();
      const vn = $("cv-vnote");
      if (vn) { vn.hidden = S.adj.src === "photo" || S.usedAI; vn.textContent = window.__SITE_DATA__ ? "Basic version: this preview can't reach the AI. The live website uses the AI for a sculpted relief." : "Basic version: the AI couldn't be reached. Check your connection and try again."; }
      setStatus(S.adj.src !== "photo" && !S.usedAI && window.__SITE_DATA__ ? "Preview only: this preview can't reach the AI, so this is the basic light-and-dark version, not the real result. The live website uses the AI."
        : S.adj.src !== "photo" && !S.usedAI ? "AI depth isn't available right now, so the relief follows the photo's light and dark areas. We'll fine-tune it in the shop."
        : S.adj.src === "hd" && S.depthBy === "ai" ? "The HD AI was busy, so the AI on your device made this one. Try “HD AI” again in a minute for more detail." : "");
      $("cv-empty") && ($("cv-empty").hidden = true);
      $("cv-send") && ($("cv-send").disabled = false);
    } catch (err) {
      console.error(err);
      setStatus("Something went wrong making the preview: " + err.message, true);
    } finally {
      if (job === S.job) busy("");
    }
  }

  // studio shots and cut-outs: when the rim of the photo is one flat colour, there is nothing behind the subject worth carving
  function plainBackground(img) {
    const w = 96, h = Math.max(8, Math.round(96 * img.height / img.width)), cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, m = Math.max(2, Math.round(w * 0.05)), px = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i < m || i >= w - m || j < m) && j < h * 0.7) { const p = (j * w + i) * 4; px.push([d[p], d[p + 1], d[p + 2]]); }   // top and upper sides: the bottom edge is usually the subject
    const mean = [0, 1, 2].map((c) => px.reduce((a, v) => a + v[c], 0) / px.length);
    const off = px.map((v) => Math.hypot(v[0] - mean[0], v[1] - mean[1], v[2] - mean[2])).sort((a, b) => a - b);
    return off[Math.floor(off.length * 0.85)] < 22;   // 85% of the rim within a small distance of its average colour
  }
  /* ---------- describe it: words -> picture -> carving ---------- */
  const IMG_SPACE = "black-forest-labs/FLUX.1-schnell";
  async function aiPicture(desc) {      // free online AI; may be busy or unreachable
    const k = 1024 / Math.max(S.W, S.H), px = (v) => Math.min(1024, Math.max(384, Math.round(v * k / 32) * 32));
    const prompt = `Bas-relief wood carving panel of ${desc}. Sculpted low relief in one smooth plain light-colored wood, clear rounded forms, crisp edges, front view, soft light from the upper left, whole subject in frame, plain flat background, no paint`;
    try {
      const { Client } = await timeout(import(GRADIO_URL), 15000, "The picture AI"), app = await timeout(Client.connect(IMG_SPACE), 20000, "The picture AI");
      const res = await timeout(app.predict("/infer", { prompt, seed: 0, randomize_seed: true, width: px(S.W), height: px(S.H), num_inference_steps: 4 }), 60000, "The picture AI"), f = res.data && res.data[0], url = f && (f.url || f);
      if (typeof url !== "string") throw new Error("no picture"); return await (await fetch(url)).blob();
    } catch (err) { console.warn("First picture AI:", err); }
    const res = await timeout(fetch(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${px(S.W)}&height=${px(S.H)}&nologo=true&seed=${Math.floor(Math.random() * 1e6)}`), 60000, "The second picture AI");   // a second free service, no account needed
    const blob = await res.blob(); if (!res.ok || !/^image\//.test(blob.type) || blob.size < 5000) throw new Error("no picture"); return blob;
  }
  const genNote = (m, err) => { S.genNote = m; S.genErr = !!err; const n = $("cv-gen-note"); if (n) { n.textContent = m; n.classList.toggle("err", !!err); } };
  async function generate() {
    const desc = S.desc.trim(); if (desc.length < 3) { $("cv-desc").focus(); genNote("Type what you'd like carved first.", true); return; }
    const my = ++S.gen, b = $("cv-gen"); b.disabled = true; genNote(""); if ($("cv-empty")) $("cv-empty").hidden = true;
    try {
      let blob = null;
      if (!window.__SITE_DATA__) { busy("Drawing your idea…", 6, 55, 40); await frame(); try { blob = await aiPicture(desc); } catch (err) { console.warn("Picture AI:", err); } }
      if (my !== S.gen) return;
      if (blob) { S.from = "ai"; S.style = "scene"; S.adj = { ...ADJ_DEFAULTS, ...styleAdj("scene") }; genNote("Drawn by AI from your description. Tap again for a different one."); }
      else {
        busy("Building your carving…", 30); await frame(); await loadScript("scene.js");
        const sc = await window.CarveScene.make(desc, S.W, S.H); if (my !== S.gen) return;
S.from = "shapes"; S.style = "scene"; S.adj = { ...ADJ_DEFAULTS, ...styleAdj("scene"), src: "photo", depth: 0.5, detail: 0, tex: 0, flat: 0, curve: 1, denoise: 0, soften: 1, bg: "keep", invert: false };
        if (S.autoFrame && S.frame.k === S.autoFrame && sc.frame !== S.autoFrame) S.frame.k = "none"; S.autoFrame = "";
        if (sc.frame && S.frame.k === "none") { S.autoFrame = sc.frame; S.frame.k = sc.frame; S.frame.w = Math.max(0.5, Math.round(Math.min(S.W, S.H) * 0.1 * 4) / 4); S.frame.set = true; }
        genNote(sc.plaque ? "We carved your words for now. Send it, and we'll draw the picture itself for you to approve." : `Quick preview with: ${sc.found.join(", ")}.${sc.missing.length ? ` We'll add this by hand: ${sc.missing.join(", ")}.` : ""} This is a simple version to show the layout. We'll draw the real carving with proper detail for you to approve.`);
        blob = await new Promise((ok) => sc.canvas.toBlob(ok, "image/png"));
      }
      renderAdj(); await openPhoto(new File([blob], "described-carving." + (blob.type.split("/")[1] || "png"), { type: blob.type || "image/png" }), true);
    } catch (err) { busy(""); genNote(err.message || "Something went wrong. Please try again.", true); }
    if ($("cv-gen")) $("cv-gen").disabled = false;
  }
  function paintMode() {
    if (!el) return; const w = S.mode === "words";
    el.querySelectorAll("[data-mode]").forEach((b) => { b.classList.toggle("on", b.dataset.mode === S.mode); b.setAttribute("aria-pressed", b.dataset.mode === S.mode); });
    $("cv-by-photo").hidden = w; $("cv-by-words").hidden = !w; $("cv-send").disabled = !S.Z && !w;
    const e = $("cv-empty"); if (e) e.innerHTML = `<div><b>Your carving appears here in 3D</b>${w ? "Describe your idea and tap “Show me the carving”." : "Upload a picture to start."} Then drag to turn it around.</div>`;
    $("cv-lock").closest("label").hidden = w; $("cv-what").hidden = w;
    let n = 0; el.querySelectorAll(".panel h3 i").forEach((i) => { if (!i.closest("[hidden]")) i.textContent = ++n; });
  }

  async function openPhoto(file, made) {
    if (!file) return;
    if (!made && S.from) { if (S.from === "shapes") { S.adj = { ...ADJ_DEFAULTS, ...styleAdj(S.style) }; } S.from = null; genNote(""); if (el) renderAdj(); }
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) { setStatus("Please choose a photo (JPG or PNG).", true); return; }
    try {
      if ($("cv-empty")) $("cv-empty").hidden = true;
      busy("Opening your photo…", 3); await frame();
      const big = await Site.shrinkImage(file, 2000, 0.9);       // working copy
      const small = await Site.shrinkImage(file, 1600, 0.85);    // copy that gets emailed
      S.img = big.canvas; S.imgName = file.name; S.imgId++; S.aiCache = null; S.photoBlob = small.blob;
      if (S.lock && !made) S.H = Math.round(S.W * big.h / big.w * 4) / 4; renderFrame();
      S.plainBg = plainBackground(big.canvas);
      paintControls();
      rebuild(false);
    } catch (err) { busy(""); setStatus(err.message || "Couldn't open that photo.", true); }
  }

  /* ---------- order ---------- */
  async function send() {
    const f = S.form, note = $("cv-note");
    const say = (m, err) => { note.hidden = !m; note.textContent = m; note.classList.toggle("err", !!err); };
    const words = S.mode === "words", desc = S.desc.trim();
    if (words && !desc) { $("cv-desc").focus(); say("Please describe the carving you'd like.", true); return; }
    if (!words && !S.Z) { say("Upload a picture first.", true); return; }
    if (!f.name.trim()) { $("cv-name").focus(); say("Please add your name.", true); return; }
    if (!/^\S+@\S+\.\S+$/.test(f.email)) { $("cv-email").focus(); say("Please check your email address.", true); return; }
    const btn = $("cv-send"); btn.disabled = true; btn.textContent = "Preparing files…";
    busy("Preparing your carving to send…", 40, 90, 3); await frame();
    try {
      const c = cfg(), ideas = words ? { "In their words": desc, "Preview made by": !S.Z || !S.from ? "No preview" : S.from === "ai" ? "AI picture from the description" : "Simple built-in shapes (layout only, redraw before carving)" } : {};
      if (words && (!S.Z || !S.from)) {      // a description on its own is enough
        btn.textContent = "Sending…"; Site.sendOrder({ subject: `Carving idea from ${f.name.trim()}`, thanks: "drawing", fields: { "Project type": "Carving, described in words", ...ideas, Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Quantity: f.qty, Size: `${inch(S.W)} wide × ${inch(S.H)} tall`, Frame: frameText(), Wood: WOODS[S.wood].label, Shape: SHAPES[S.shape], Notes: f.notes.trim(), "Next step": "Reply to the customer with a drawing to approve" } });
        busy(""); return;
      }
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
      const settings = { style: S.style, width_in: S.W, height_in: +S.H.toFixed(3), depth_in: c.depth, stock_in: c.stock, shape: S.shape, wood: S.wood, adjustments: { curve: c.curve, flatten: c.flat, detail: c.detail, detail_size: c.dsize, smoothing: c.soften, background: c.bg, cutoff: c.cut, lift: c.lift, invert: !!c.invert, border: c.border, border_slope: c.fade }, frame: { design: S.frame.k, width_in: S.frame.w, height_in: S.frame.h }, depth_from: S.usedAI ? "AI depth" : "photo brightness", crop_px: S.crop.map((v) => Math.round(v)), samples: [S.nx, S.ny] };
      btn.textContent = "Sending…";
      Site.sendOrder({
        subject: `New carving request: ${inch(S.W)} × ${inch(S.H)} ${WOODS[S.wood].label} ${STYLES[S.style].label.toLowerCase()} from ${f.name.trim()}`,
        thanks: "carving",
        fields: {
          "Project type": words ? "Carving, described in words" : "Carving from a photo", ...ideas,
          Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), Quantity: f.qty,
          Size: `${inch(S.W)} wide × ${inch(S.H)} tall`,
          Frame: S.frame.k === "none" ? "No frame" : `${FRAMES[S.frame.k].label}, ${inch(S.frame.w)} wide, ${inch(S.frame.h)} above the picture, carved from the same board`, "Finished size": fullSize(),
          Wood: WOODS[S.wood].label, Style: STYLES[S.style].label, Shape: SHAPES[S.shape],
          "Relief depth": `${inch(c.depth)} deep${c.total > c.depth ? ` (${inch(c.total)} with the frame)` : ""}, on a ${inch(c.stock)} board`,
          "Depth from": S.depthBy === "hd" ? "HD AI (Depth Anything V2 Large) + photo detail" : S.usedAI ? "On-device AI + photo detail" : "Photo brightness",
          Notes: f.notes.trim(),
          "Files attached": files.map((x) => x.name).join(", "),
          "Settings (for PhotoCarve)": JSON.stringify(settings),
        },
        files,
      });
    } catch (err) {
      btn.disabled = false; btn.innerHTML = 'Send my carving design <span class="arr">→</span>'; busy("");
      say(err.message, true);
    }
  }

  /* ---------- UI ---------- */
  const chip = (group, key, label, on, extra = "") => `<button type="button" class="chip${on ? " on" : ""}" data-g="${group}" data-k="${key}">${extra}${esc(label)}</button>`;
  function updateSummary() {
    const s = $("cv-summary"); if (!s) return;
    const c = cfg();
    s.innerHTML = `
      <div><span>${S.frame.k === "none" ? "Size" : "Picture"}</span><b>${inch(S.W)} × ${inch(S.H)}</b></div>
      <div><span>Frame</span><b>${esc(frameText())}</b></div>
      ${S.frame.k === "none" ? "" : `<div><span>Finished size</span><b>${fullSize()}</b></div>`}
      <div><span>Wood</span><b>${esc(WOODS[S.wood].label)}</b></div>
      <div><span>Carved depth</span><b>${inch(c.depth)} on a ${inch(c.stock)} board</b></div>
      <div><span>3D from</span><b>${S.Z ? (S.from === "shapes" ? "Built-in shapes" : S.depthBy === "hd" ? "HD AI + photo detail" : S.usedAI ? "On-device AI + photo detail" : "Photo light & dark") : "—"}</b></div>`;
  }
  function paintControls() {
    if (!el) return;
    el.querySelectorAll(".chip[data-g]").forEach((b) => {
      const g = b.dataset.g, k = b.dataset.k;
      b.classList.toggle("on", (g === "style" && k === S.style) || (g === "wood" && k === S.wood) || (g === "shape" && k === S.shape) || (g === "src" && k === S.adj.src) || (g === "bg" && k === S.adj.bg) || (g === "invert" && (k === "dark") === !!S.adj.invert));
    });
    $("cv-w").value = S.W; $("cv-h").value = S.H; Site.addSliders(el, ["cv-w", "cv-h"]); Site.syncSliders(el); $("cv-lock").checked = S.lock;
    $("cv-file").textContent = S.imgName && !S.from ? "✓ " + S.imgName : "";
    updateSummary();
  }
  /* number boxes: drawn again whenever a choice changes which ones apply */
  let adjTimer = 0;
  function renderAdj() {
    const box = $("cv-adj"); if (!box) return;
    const c = cfg();
    const fmt = (a, v) => a.fmt ? a.fmt(v) : (a.unit === "in" ? inch(v) : String(v));
    const extra = `
      ${c.src === "photo" ? `<div class="adj-group"><div class="adj-label">Raise</div><div class="chips">${chip("invert", "light", "Light areas", !c.invert)}${chip("invert", "dark", "Dark areas", !!c.invert)}</div></div>` : ""}
      <div class="adj-group"><div class="adj-label">Background</div><div class="chips">${chip("bg", "keep", "Keep background", c.bg !== "floor")}${chip("bg", "floor", "Remove background", c.bg === "floor")}</div></div>`;
    box.innerHTML = extra + `<div class="adj-boxes">` + ADJ.filter((a) => !a.show || a.show(c)).map((a) => `
      <label class="range" title="${esc(a.hint || "")}"><span>${esc(typeof a.label === "function" ? a.label(c) : a.label)}</span><output data-o="${a.k}">${fmt(a, S.adj[a.k])}</output>
        <input type="range" data-k="${a.k}"${a.k === "fine" ? ' data-names="Fast|Fine|Finest (slow)"' : ""} min="${a.min}" max="${a.max}" step="${a.step}" value="${S.adj[a.k]}">
        ${a.hint ? `<small class="adj-hint">${esc(a.hint)}</small>` : ""}</label>`).join("") + "</div>";
    Site.numberBoxes(box);
    box.querySelectorAll('input[type="range"]').forEach((inp) => inp.addEventListener("input", () => {
      const a = ADJ.find((x) => x.k === inp.dataset.k), v = parseFloat(inp.value);
      S.adj[a.k] = v;
      if (a.k === "cut") S.adj.cutAuto = false;
      if (a.k === "depth" && S.adj.stock < v + 0.25) { S.adj.stock = Math.ceil((v + 0.25) * 8) / 8; const s = box.querySelector('[data-k="stock"]'); if (s) { s.value = S.adj.stock; s.dispatchEvent(new Event("sync")); box.querySelector('[data-o="stock"]').textContent = inch(S.adj.stock); } }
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
          <div class="view-tabs"><button type="button" data-look="clay"${S.look === "clay" ? ' class="on"' : ""}>No texture</button><button type="button" data-look="wood"${S.look === "wood" ? ' class="on"' : ""}>Wood</button></div>
          <div class="viewer-note" id="cv-vnote" hidden></div>
          <div class="viewer-busy" id="cv-busy" hidden><div class="busy-box"><span id="cv-busy-t"></span><div class="pbar" id="cv-pbar"><i></i></div><div class="ppct" id="cv-ppct"></div></div></div>
          <div class="viewer-tools"><span class="pill views" title="Drag to turn it · scroll or pinch to zoom">${Object.entries(VIEWS).map(([k, v]) => `<button type="button" data-view="${k}">${v[2]}</button>`).join("")}</span><span class="pill"><button type="button" id="cv-reset">Reset view</button></span></div>
        </div>
        <div class="minis" id="cv-minis" style="grid-template-columns:1fr 1fr" hidden>
          <figure><canvas id="cv-m-photo"></canvas>Your picture (background removed shows as dark squares)</figure>
          <figure><canvas id="cv-m-depth"></canvas>Depth map (white = high)</figure>
        </div>
      </div>
      <div class="panel">
        <div>
          <h3><i>1</i>What should we carve?</h3>
          <div class="seg" role="group" aria-label="How do you want to start?"><button type="button" data-mode="photo">Upload a picture</button><button type="button" data-mode="words">Describe it</button></div>
          <div id="cv-by-words" hidden>
            <label class="fld">Describe your carving<textarea id="cv-desc" rows="3" placeholder="Who or what is in it, the background, a border, a name or date…">${esc(S.desc)}</textarea></label>
            <div class="chips" style="margin:10px 0 12px">${IDEAS.map((t, i) => `<button type="button" class="chip" data-idea="${i}">${esc(t)}</button>`).join("")}</div>
            <button type="button" class="btn" id="cv-gen">Show me the carving</button>
            <p class="form-note muted${S.genErr ? " err" : ""}" id="cv-gen-note" style="font-size:13px;margin:10px 0 0">${esc(S.genNote || "")}</p>
            <small class="adj-hint">Your words go to a free online AI (Hugging Face or Pollinations) that draws the picture. If they're busy, you'll see a simpler preview.</small>
          </div>
          <div id="cv-by-photo">
          <div class="drop" id="cv-drop" role="button" tabindex="0"><b>Choose a picture</b> or drag it here<small>Clear, well-lit photos work best. Faces and pets: close-ups.</small></div>
          <div class="status" id="cv-file" style="margin-top:8px"></div></div>
        </div>
        <div id="cv-what">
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
          <h3><i>4</i>Frame</h3>
          <div id="cv-frame"></div>
        </div>
        <div>
          <h3><i>5</i>Wood</h3>
          <div class="chips">${Object.entries(WOODS).map(([k, v]) => chip("wood", k, v.label, k === S.wood, `<span class="swatch" style="background:${v.color}"></span>`)).join("")}</div>
        </div>
        <div>
          <h3><i>6</i>Depth &amp; relief</h3>
          <div class="adj-group">
            <div class="adj-label">3D shape from</div>
            <div class="chips">${chip("src", "hd", "HD AI (best detail)", S.adj.src === "hd")}${chip("src", "ai", "AI on this device", S.adj.src === "ai")}${chip("src", "photo", "Photo light & dark", S.adj.src === "photo")}</div>
            <small class="adj-hint">HD AI sends your photo to a free AI service (Hugging Face) to read its depth. It can take up to a minute when it's busy.</small>
          </div>
          <div id="cv-adj"></div>
          <button type="button" class="btn ghost small" id="cv-reset-adj" style="margin-top:14px">Reset to ${esc(STYLES[S.style].label.toLowerCase())} settings</button>
        </div>
        <div class="summary" id="cv-summary"></div>
        <div class="status" id="cv-status"></div>
        <div>
          <h3><i>7</i>Send it to us</h3>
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
            <p class="form-note muted" id="cv-note" style="font-size:13px">We'll email you back with a price and timeline. Your picture or description, the 3D preview and the carving file are attached for us automatically.</p>
          </div>
        </div>
      </div>
    </div>`;
    const f = S.form;
    $("cv-name").value = f.name; $("cv-email").value = f.email; $("cv-phone").value = f.phone; $("cv-qty").value = f.qty; $("cv-notes").value = f.notes;
    paintControls();
    renderFrame();
    renderAdj();
    setStatus(S.status, S.statusErr);
    $("cv-reset-adj").addEventListener("click", () => { S.adj = { ...ADJ_DEFAULTS, ...styleAdj(S.style) }; paintControls(); renderAdj(); rebuild(true); });

    paintMode();
    // events
    el.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => { S.mode = b.dataset.mode; paintMode(); paintControls(); }));
    $("cv-desc").addEventListener("input", (e) => (S.desc = e.target.value));
    el.querySelectorAll("[data-idea]").forEach((b) => b.addEventListener("click", () => { S.desc = $("cv-desc").value = IDEAS[+b.dataset.idea]; generate(); }));
    $("cv-gen").addEventListener("click", generate);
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
      if (g === "wood") { S.wood = k; S.look = "wood"; el.querySelectorAll("[data-look]").forEach((x) => x.classList.toggle("on", x.dataset.look === "wood")); paintControls(); setWood(); return; }
      if (g === "style") { S.style = k; S.adj = { ...S.adj, ...styleAdj(k) }; $("cv-reset-adj").textContent = `Reset to ${STYLES[k].label.toLowerCase()} settings`; }
      if (g === "shape") S.shape = k;
      if (g === "src" && k === "hd") S.hdFailed = false;
      if (g === "src") { if (k === "ai" && S.model === "failed") { setStatus("AI depth couldn't load on this device, so the photo's light and dark areas are used.", true); return; } S.adj.src = k; }
      if (g === "bg") { S.adj.bg = k; S.adj.cutAuto = true; }
      if (g === "invert") S.adj.invert = k === "dark";
      paintControls(); renderAdj(); rebuild(true);
    });
    const sizeChange = (which) => {
      let w = parseFloat($("cv-w").value), h = parseFloat($("cv-h").value);
      if (!(w >= 3)) w = 3; if (!(h >= 3)) h = 3; w = Math.min(60, w); h = Math.min(60, h);
      if (S.lock && S.img && S.mode !== "words") { const ar = S.img.height / S.img.width; if (which === "w") h = Math.round(w * ar * 4) / 4; else w = Math.round(h / ar * 4) / 4; }
      S.W = w; S.H = h; paintControls(); if ($("cv-full")) $("cv-full").textContent = fullSize(); if (S.mode === "words" && S.from === "shapes") generate(); else rebuild(false);
    };
    $("cv-w").addEventListener("change", () => sizeChange("w"));
    $("cv-h").addEventListener("change", () => sizeChange("h"));
    $("cv-lock").addEventListener("change", (e) => { S.lock = e.target.checked; if (S.lock) sizeChange("w"); });
    $("cv-reset").addEventListener("click", () => goView("tilt"));
    el.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => goView(b.dataset.view)));
    el.querySelectorAll("[data-look]").forEach((b) => b.addEventListener("click", () => { S.look = b.dataset.look; el.querySelectorAll("[data-look]").forEach((x) => x.classList.toggle("on", x === b)); setWood(); }));
    for (const [id, key] of [["cv-name", "name"], ["cv-email", "email"], ["cv-phone", "phone"], ["cv-qty", "qty"], ["cv-notes", "notes"]]) $(id).addEventListener("input", (e) => { S.form[key] = e.target.value; });
    $("cv-send").addEventListener("click", send);
  }

  /* ---------- mount / unmount (the page is redrawn when you navigate) ---------- */
  window.Carve = {
    async mount(container, mode) {
      el = container; if (mode) S.mode = mode;
      await Site.loadThree();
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
