/*
  Edit mode — open your site with ?edit at the end of the address.
  Click text to change it, drag the ⠿ handles to reorder, add or remove photos,
  then "Save & publish". Changes are saved to your GitHub repository in one
  commit, and the site rebuilds itself in about a minute.
*/
(function () {
  const Site = window.Site;
  const esc = Site.esc;
  const STORE = "woodshop-editor";
  const API = "https://api.github.com";

  const state = {
    conn: loadConn(),         // { repo: "owner/name", token, branch }
    uploads: new Map(),       // repo path -> Blob
    deletes: new Set(),       // repo paths of files to remove
    folderDeletes: new Set(), // repo folders to remove completely
    dirty: false,
    saving: false,
  };

  function loadConn() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
  }
  function saveConn() {
    try { localStorage.setItem(STORE, JSON.stringify(state.conn)); } catch {}
  }
  function guessRepo() {
    const m = location.hostname.match(/^([\w-]+)\.github\.io$/i);
    if (!m) return "";
    const first = location.pathname.split("/").filter(Boolean)[0];
    return `${m[1]}/${first && !first.includes(".") ? first : location.hostname}`;
  }

  /* ---------- styles ---------- */
  const css = `
  body.editing { padding-bottom: 92px; }
  body.editing [data-edit], body.editing [data-edit-desc] { outline: 1.5px dashed color-mix(in srgb, var(--accent) 55%, transparent); outline-offset: 4px; border-radius: 4px; cursor: text; min-width: 2em; }
  body.editing [data-edit]:focus, body.editing [data-edit-desc]:focus { outline: 2px solid var(--accent); background: color-mix(in srgb, var(--accent) 7%, transparent); }
  body.editing [data-edit-desc]:empty::before { content: "Add a description…"; color: var(--muted); }
  body.editing .is-hidden > *:not(.ed-bar) { opacity: .35; }
  body.editing .photos { columns: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(46%, 180px), 1fr)); gap: 12px; }
  body.editing .photo { margin: 0; aspect-ratio: 1; cursor: default; }
  body.editing .photo img { width: 100%; height: 100%; object-fit: cover; }
  body.editing .photo.is-cover { box-shadow: 0 0 0 3px var(--accent); }
  .ed-bar { display: flex; align-items: center; gap: 8px; max-width: 1180px; margin: -24px auto 24px; padding: 0 var(--gutter); font: 700 12px var(--sans); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .ed-bar .ed-label { flex: 1; }
  .ed-btn { font: 600 13px var(--sans); border: 0; border-radius: 99px; padding: 8px 13px; background: var(--paper-2); color: var(--ink); cursor: pointer; box-shadow: inset 0 0 0 1px var(--line); white-space: nowrap; text-transform: none; letter-spacing: 0; }
  .ed-btn:hover { background: var(--card); }
  .ed-btn.primary { background: var(--accent); color: var(--accent-ink); box-shadow: none; }
  .ed-btn.danger { color: #b3261e; }
  .ed-btn:disabled { opacity: .45; cursor: default; }
  .ed-handle { touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; }
  .ed-chip { position: absolute; z-index: 3; display: flex; gap: 6px; }
  .ed-chip button { width: 38px; height: 38px; border-radius: 50%; border: 0; background: rgba(20,15,10,.72); color: #fff; font-size: 17px; cursor: pointer; display: grid; place-items: center; backdrop-filter: blur(4px); }
  .ed-chip button.on { background: var(--accent); }
  .ed-chip.tl { top: 8px; left: 8px; } .ed-chip.tr { top: 8px; right: 8px; } .ed-chip.br { bottom: 10px; right: 10px; }
  .ed-chip .ed-wide { width: auto; padding: 0 14px; border-radius: 99px; font: 600 13px var(--sans); }
  .card .ed-chip.tl { top: 10px; left: 10px; }
  .drag-source { opacity: .25; }
  .drag-ghost { position: fixed; z-index: 200; pointer-events: none; opacity: .92; box-shadow: 0 18px 40px rgba(0,0,0,.3); border-radius: 12px; overflow: hidden; transform-origin: 0 0; }
  .edit-slot { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
  .ed-drop { width: 100%; border: 2px dashed var(--line); border-radius: var(--radius); padding: 26px 18px; text-align: center; color: var(--ink-2); cursor: pointer; margin-bottom: 18px; }
  .ed-drop.over { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .ed-drop b { color: var(--accent); }
  .ed-toolbar { position: fixed; z-index: 90; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; gap: 8px; background: var(--ink); color: var(--paper); padding: 8px 8px 8px 16px; border-radius: 99px; box-shadow: 0 12px 34px rgba(0,0,0,.28); width: max-content; max-width: calc(100vw - 20px); }
  .ed-toolbar .ed-status { font: 600 13px var(--sans); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .ed-toolbar .ed-btn { background: rgba(255,255,255,.1); color: var(--paper); box-shadow: none; }
  .ed-toolbar .ed-btn.primary { background: var(--accent); color: var(--accent-ink); }
  .ed-dot { width: 8px; height: 8px; border-radius: 50%; background: #7bc47f; flex: none; }
  .ed-dot.dirty { background: #f0b04a; }
  @media (max-width: 520px) { .ed-toolbar .ed-hide-sm { display: none; } }
  .ed-modal { position: fixed; inset: 0; z-index: 150; background: rgba(15,11,8,.55); display: grid; place-items: center; padding: 16px; }
  .ed-panel { background: var(--paper); color: var(--ink); width: min(520px, 100%); max-height: 90vh; overflow: auto; border-radius: 20px; padding: 22px; box-shadow: 0 20px 60px rgba(0,0,0,.35); }
  .ed-panel h2 { font-size: 26px; margin-bottom: 6px; }
  .ed-panel h3 { font: 700 12px var(--sans); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); margin: 22px 0 10px; }
  .ed-panel label { display: grid; gap: 5px; font-size: 13px; font-weight: 700; color: var(--ink-2); margin-bottom: 12px; }
  .ed-panel input { font: 16px var(--sans); color: var(--ink); background: var(--card); border: 1.5px solid var(--line); border-radius: 10px; padding: 11px 12px; width: 100%; }
  .ed-panel .hint { font-size: 13px; color: var(--muted); font-weight: 500; }
  .ed-panel .row { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; margin-top: 18px; }
  .ed-msg { font-size: 14px; margin-top: 8px; }
  .ed-toast { position: fixed; z-index: 160; left: 50%; top: 78px; transform: translateX(-50%); background: var(--ink); color: var(--paper); padding: 12px 18px; border-radius: 12px; font: 600 14px var(--sans); box-shadow: 0 10px 30px rgba(0,0,0,.25); max-width: calc(100vw - 32px); }
  `;

  /* ---------- small UI helpers ---------- */
  function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function toast(msg, ms = 4200) {
    const el = h(`<div class="ed-toast">${esc(msg)}</div>`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }
  function ask(message, { input = false, ok = "OK", danger = false, value = "" } = {}) {
    return new Promise((resolve) => {
      const m = h(`<div class="ed-modal"><form class="ed-panel" style="width:min(420px,100%)">
        <p style="font-size:17px;font-weight:600;margin:0 0 14px">${esc(message)}</p>
        ${input ? `<label><input id="ed-ask-input" value="${esc(value)}" autocomplete="off"></label>` : ""}
        <div class="row" style="margin-top:6px">
          <button type="button" class="ed-btn" data-r="cancel">Cancel</button>
          <button type="submit" class="ed-btn ${danger ? "danger" : "primary"}">${esc(ok)}</button>
        </div></form></div>`);
      const done = (v) => { m.remove(); resolve(v); };
      m.querySelector("form").onsubmit = (e) => { e.preventDefault(); done(input ? m.querySelector("input").value : true); };
      m.querySelector('[data-r="cancel"]').onclick = () => done(input ? null : false);
      m.addEventListener("click", (e) => { if (e.target === m) done(input ? null : false); });
      document.body.appendChild(m);
      (m.querySelector("input") || m.querySelector('[type="submit"]')).focus();
    });
  }
  function markDirty() { state.dirty = true; updateToolbar(); }
  function changeCount() {
    return state.uploads.size + state.deletes.size + state.folderDeletes.size;
  }
  const cleanName = (s) => s.replace(/[\/\\:*?"<>|#%]/g, "").replace(/\s+/g, " ").trim();

  /* ---------- toolbar ---------- */
  let toolbar;
  function buildToolbar() {
    toolbar = h(`<div class="ed-toolbar">
      <span class="ed-dot"></span><span class="ed-status"></span>
      <button class="ed-btn ed-hide-sm" data-act="settings">Shop info</button>
      <button class="ed-btn primary" data-act="save">Save & publish</button>
      <button class="ed-btn" data-act="exit" aria-label="Leave edit mode">✕</button>
    </div>`);
    toolbar.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "settings") openSettings();
      if (act === "save") save();
      if (act === "exit") exitEdit();
    });
    document.body.appendChild(toolbar);
    updateToolbar();
  }
  function updateToolbar() {
    if (!toolbar) return;
    const n = changeCount();
    toolbar.querySelector(".ed-status").textContent = state.saving ? "Publishing…" :
      state.dirty ? (n ? `${n} photo change${n === 1 ? "" : "s"} + edits` : "Unsaved changes") : "Editing · all saved";
    toolbar.querySelector(".ed-dot").classList.toggle("dirty", state.dirty);
    toolbar.querySelector('[data-act="save"]').disabled = state.saving || !state.dirty;
  }
  async function exitEdit() {
    if (state.dirty && !(await ask("You have unsaved changes. Leave edit mode and lose them?", { ok: "Leave", danger: true }))) return;
    state.dirty = false;
    if (window.__SITE_DATA__) { location.reload(); return; }
    const url = new URL(location.href); url.searchParams.delete("edit");
    location.href = url.toString();
  }

  /* ---------- settings / connection panel ---------- */
  function openSettings(focusConnect) {
    const s = Site.content.site;
    const c = state.conn;
    const m = h(`<div class="ed-modal"><div class="ed-panel" role="dialog" aria-label="Shop info">
      <h2>Shop info</h2>
      <p class="hint">Shown in the header, footer and contact section.</p>
      <label>Shop name<input data-k="name" value="${esc(s.name)}"></label>
      <label>Tagline<input data-k="tagline" value="${esc(s.tagline)}"></label>
      <label>Email<input data-k="email" type="email" value="${esc(s.email)}"></label>
      <label>Phone<input data-k="phone" type="tel" value="${esc(s.phone)}"></label>
      <label>Service area<input data-k="area" value="${esc(s.area)}"></label>
      <label>Quote form address <span class="hint">Optional. Paste your Formspree form URL so requests arrive by email without opening the visitor's mail app.</span><input data-k="formEndpoint" placeholder="https://formspree.io/f/…" value="${esc(s.formEndpoint)}"></label>
      <label>Instagram username<input data-k="instagram" placeholder="amarioworks" value="${esc(s.instagram)}" autocapitalize="off" autocorrect="off"></label>
      <label>Instagram feed address <span class="hint">Optional. Paste your Behold feed URL (https://feeds.behold.so/…) to show your latest posts on the home page.</span><input data-k="instagramFeed" placeholder="https://feeds.behold.so/…" value="${esc(s.instagramFeed)}" autocapitalize="off" autocorrect="off"></label>
      <h3 id="ed-connect">Publishing connection</h3>
      <p class="hint">Saved only on this device. See the setup guide for how to create the key.</p>
      <label>GitHub repository<input data-c="repo" placeholder="username/repository" value="${esc(c.repo || guessRepo())}" autocapitalize="off" autocorrect="off"></label>
      <label>Access key (token)<input data-c="token" type="password" placeholder="github_pat_…" value="${esc(c.token || "")}" autocapitalize="off" autocorrect="off"></label>
      <div class="ed-msg hint"></div>
      <div class="row">
        ${c.token ? `<button class="ed-btn danger" data-act="forget">Disconnect this device</button>` : ""}
        <button class="ed-btn" data-act="test">Test connection</button>
        <button class="ed-btn primary" data-act="done">Done</button>
      </div>
    </div></div>`);
    const msg = m.querySelector(".ed-msg");
    const readConn = () => {
      state.conn.repo = m.querySelector('[data-c="repo"]').value.trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$|\/$/g, "");
      const tok = m.querySelector('[data-c="token"]').value.trim();
      if (tok !== state.conn.token) { state.conn.token = tok; delete state.conn.branch; }
      saveConn();
    };
    m.addEventListener("click", async (e) => {
      if (e.target === m) e.target.querySelector('[data-act="done"]').click();
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "forget") { state.conn = {}; saveConn(); m.remove(); toast("This device is disconnected."); }
      if (act === "test") {
        readConn(); msg.textContent = "Checking…";
        try { await connect(true); msg.textContent = `✓ Connected to ${state.conn.repo} (${state.conn.branch}).`; }
        catch (err) { msg.textContent = "✕ " + err.message; }
      }
      if (act === "done") {
        let changed = false;
        m.querySelectorAll("[data-k]").forEach((i) => {
          if (s[i.dataset.k] !== i.value.trim()) { s[i.dataset.k] = i.value.trim(); changed = true; }
        });
        readConn();
        m.remove();
        if (changed) { markDirty(); Site.render(); }
      }
    });
    document.body.appendChild(m);
    if (focusConnect) m.querySelector("#ed-connect").scrollIntoView();
  }

  /* ---------- GitHub API ---------- */
  async function gh(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      headers: {
        Authorization: `Bearer ${state.conn.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
        ...(opts.headers || {}),
      },
    });
    if (!res.ok) {
      let detail = ""; try { detail = (await res.json()).message; } catch {}
      const err = new Error(
        res.status === 401 ? "The access key isn't valid (it may have expired)." :
        res.status === 404 ? "Repository not found, or the key doesn't have access to it." :
        res.status === 403 ? "The key doesn't have permission to change this repository (needs Contents: Read and write)." :
        `GitHub said: ${detail || res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : opts.raw ? res.text() : res.json();
  }

  async function connect(force) {
    if (!state.conn.repo || !state.conn.token) throw new Error("Add your repository and access key first.");
    if (state.conn.branch && !force) return;
    const repo = await gh(`/repos/${state.conn.repo}`);
    if (repo.permissions && !repo.permissions.push) throw new Error("This key can read the repository but not change it.");
    state.conn.branch = repo.default_branch;
    saveConn();
  }

  async function loadLatestContent() {
    // Read content.json straight from the repository so edits never start
    // from an older copy that hasn't finished publishing yet.
    try {
      await connect();
      const text = await gh(`/repos/${state.conn.repo}/contents/content.json?ref=${state.conn.branch}`, { headers: { Accept: "application/vnd.github.raw+json" }, raw: true });
      const latest = JSON.parse(text);
      Object.assign(Site.content, latest);
      ["order", "covers", "descriptions"].forEach((k) => (Site.content[k] ||= {}));
      Site.content.hidden ||= [];
    } catch (err) {
      if (state.conn.token) toast("Couldn't reach GitHub: " + err.message, 6000);
    }
  }

  function blobToBase64(blob) {
    return new Promise((ok, fail) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(",")[1]);
      r.onerror = fail;
      r.readAsDataURL(blob);
    });
  }

  function syncOrderIntoContent() {
    const c = Site.content, cats = Site.gallery.categories;
    c.order = { "": cats.map((x) => x.name) };
    c.covers = {};
    for (const cat of cats) {
      c.order[cat.name] = cat.items.filter((i) => !i.key.endsWith("/*")).map((i) => i.name);
      for (const item of cat.items) {
        c.order[item.key] = item.photos.map((p) => p.file);
        if (item.coverFile) c.covers[item.key] = item.coverFile; else delete c.covers[item.key];
      }
    }
  }

  async function save() {
    if (state.saving) return;
    if (window.__SITE_DATA__ && !state.conn.token) {
      toast("This is a preview. On your real site, Save publishes your changes.", 5000);
      return;
    }
    if (!state.conn.token || !state.conn.repo) { openSettings(true); toast("Connect to GitHub once, then press Save again."); return; }
    state.saving = true; updateToolbar();
    try {
      await connect();
      syncOrderIntoContent();
      await commitAll();
      state.uploads.clear(); state.deletes.clear(); state.folderDeletes.clear();
      Site.gallery.categories.forEach((c) => c.items.forEach((i) => i.photos.forEach((p) => delete p.pending)));
      state.dirty = false;
      toast("Saved! Your live site will update in about 1–2 minutes.", 6000);
    } catch (err) {
      console.error(err);
      toast("Not saved: " + err.message, 8000);
    } finally {
      state.saving = false; updateToolbar();
    }
  }

  async function commitAll(retry = true) {
    const R = `/repos/${state.conn.repo}`;
    const ref = await gh(`${R}/git/ref/heads/${state.conn.branch}`);
    const head = ref.object.sha;
    const commit = await gh(`${R}/git/commits/${head}`);
    const entries = [];

    // folders being removed entirely (deleted items/categories)
    let existing = null;
    if (state.folderDeletes.size || state.deletes.size) {
      const tree = await gh(`${R}/git/trees/${commit.tree.sha}?recursive=1`);
      existing = new Set(tree.tree.filter((t) => t.type === "blob").map((t) => t.path));
    }
    const deletions = new Set(state.deletes);
    if (existing) {
      for (const folder of state.folderDeletes)
        for (const p of existing) if (p.startsWith(folder + "/")) deletions.add(p);
    }
    for (const path of deletions) {
      if (state.uploads.has(path)) continue;
      if (existing && !existing.has(path)) continue; // already gone
      entries.push({ path, mode: "100644", type: "blob", sha: null });
    }

    // new photos, a few at a time
    const uploads = [...state.uploads];
    for (let i = 0; i < uploads.length; i += 4) {
      const batch = await Promise.all(uploads.slice(i, i + 4).map(async ([path, blob]) => {
        const b = await gh(`${R}/git/blobs`, { method: "POST", body: JSON.stringify({ content: await blobToBase64(blob), encoding: "base64" }) });
        return { path, mode: "100644", type: "blob", sha: b.sha };
      }));
      entries.push(...batch);
    }

    // text, order, covers
    entries.push({ path: "content.json", mode: "100644", type: "blob", content: JSON.stringify(Site.content, null, 2) + "\n" });

    const tree = await gh(`${R}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: commit.tree.sha, tree: entries }) });
    const n = uploads.length, d = deletions.size;
    const msg = ["Update site from edit mode", n && `add ${n} photo${n > 1 ? "s" : ""}`, d && `remove ${d} file${d > 1 ? "s" : ""}`].filter(Boolean).join(", ");
    const created = await gh(`${R}/git/commits`, { method: "POST", body: JSON.stringify({ message: msg, tree: tree.sha, parents: [head] }) });
    try {
      await gh(`${R}/git/refs/heads/${state.conn.branch}`, { method: "PATCH", body: JSON.stringify({ sha: created.sha }) });
    } catch (err) {
      // someone (or the phone app) changed the repo a moment ago — rebuild on top of it once
      if (retry && (err.status === 422 || err.status === 409)) return commitAll(false);
      throw err;
    }
  }

  /* ---------- photos ---------- */
  async function shrinkImage(file, max = 2400) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch {
      bmp = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error(`Can't read ${file.name}`)); i.src = URL.createObjectURL(file); });
    }
    const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, max / Math.max(w0, h0));
    const w = Math.round(w0 * k), hh = Math.round(h0 * k);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = hh;
    cv.getContext("2d").drawImage(bmp, 0, 0, w, hh);
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.88));
    return { blob, w, h: hh };
  }

  function uniqueName(item, original) {
    let base = (original.replace(/\.[^.]+$/, "") || "photo").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "photo";
    if (/^(img|image|photo|dsc|pxl)-?\d*$/.test(base) || base.length < 3) base = item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36).slice(-4);
    const taken = new Set(item.photos.map((p) => p.file));
    let name = base + ".jpg", n = 2;
    while (taken.has(name)) name = `${base}-${n++}.jpg`;
    return name;
  }

  async function addPhotos(item, files) {
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
    if (!list.length) return;
    toast(`Adding ${list.length} photo${list.length > 1 ? "s" : ""}…`, 2000);
    for (const f of list) {
      try {
        const { blob, w, h: hh } = await shrinkImage(f);
        const file = uniqueName(item, f.name);
        const path = `${item.folder}/${file}`;
        state.uploads.set(path, blob);
        state.deletes.delete(path);
        Site.pendingImages[path] = URL.createObjectURL(blob);
        item.photos.push({ file, path, src: path, thumb: path, w, h: hh, pending: true });
        if (!item.coverFile) { item.coverFile = file; item.cover = path; }
      } catch (err) { toast(err.message || `Couldn't add ${f.name}`); }
    }
    refreshCovers();
    markDirty(); Site.render();
  }

  function deletePhoto(item, file) {
    const i = item.photos.findIndex((p) => p.file === file);
    if (i < 0) return;
    const [p] = item.photos.splice(i, 1);
    if (p.pending) state.uploads.delete(p.path); else state.deletes.add(p.path);
    if (item.coverFile === file) { item.coverFile = item.photos[0]?.file || null; }
    refreshCovers();
    markDirty(); Site.render();
  }

  // move a photo into another category/type (it is re-saved there and removed from here on Save & publish)
  async function movePhoto(item, file) {
    const targets = [];
    for (const c of Site.gallery.categories) for (const i of c.items) if (i !== item && !i.key.endsWith("/*")) targets.push(i);
    if (!targets.length) { toast("First make a category and a type for it on the home page (Our Work section)."); return; }
    const target = await new Promise((done) => {
      const m = h(`<div class="ed-modal"><div class="ed-panel" role="dialog" aria-label="Move photo">
        <h2>Move this photo to…</h2>
        <div class="ed-move-list">${targets.map((i, n) => `<button class="ed-btn" data-n="${n}">${esc(i.key.split("/")[0])} › ${esc(i.name)}</button>`).join("")}</div>
        <div class="row"><button class="ed-btn" data-n="-1">Cancel</button></div></div></div>`);
      m.addEventListener("click", (e) => {
        const b = e.target.closest("[data-n]");
        if (!b && e.target !== m) return;
        m.remove(); done(b && +b.dataset.n >= 0 ? targets[+b.dataset.n] : null);
      });
      document.body.appendChild(m);
    });
    if (!target) return;
    const i0 = item.photos.findIndex((p) => p.file === file), p = item.photos[i0];
    if (!p) return;
    toast("Moving photo…", 1500);
    try {
      let blob = p.pending ? state.uploads.get(p.path) : null;
      if (!blob) { const res = await fetch(Site.img(p.src)); if (!res.ok) throw new Error("Couldn't read that photo."); blob = await res.blob(); }
      const { blob: small, w, h: hh } = await shrinkImage(new File([blob], p.file, { type: blob.type || "image/jpeg" }));
      const name = uniqueName(target, p.file), path = `${target.folder}/${name}`;
      if (p.pending) state.uploads.delete(p.path); else state.deletes.add(p.path);
      state.uploads.set(path, small); state.deletes.delete(path);
      Site.pendingImages[path] = URL.createObjectURL(small);
      item.photos.splice(i0, 1);
      if (item.coverFile === file) item.coverFile = item.photos[0]?.file || null;
      target.photos.push({ file: name, path, src: path, thumb: path, w, h: hh, pending: true });
      if (!target.coverFile) target.coverFile = name;
      refreshCovers(); markDirty(); Site.render();
      toast(`Moved to ${target.name}. Press Save & publish when you're done.`, 4500);
    } catch (err) { toast(err.message || "Couldn't move that photo."); }
  }

  function refreshCovers() {
    for (const cat of Site.gallery.categories) {
      for (const item of cat.items) {
        const p = item.photos.find((x) => x.file === item.coverFile) || item.photos[0];
        item.cover = p ? p.thumb : null;
      }
      cat.cover = cat.items.find((i) => i.cover)?.cover || null;
    }
  }

  async function replaceSiteImage(field) {
    const file = await pickFiles(false);
    if (!file || !file[0]) return;
    const { blob } = await shrinkImage(file[0], 2400);
    const path = `assets/img/${field.split(".")[0]}-${Date.now().toString(36)}.jpg`;
    const old = Site.get(Site.content, field);
    if (old && /^assets\/img\/.+-[a-z0-9]+\.jpg$/.test(old) && !old.endsWith("/hero.jpg") && !old.endsWith("/about.jpg")) {
      if (state.uploads.has(old)) state.uploads.delete(old); else state.deletes.add(old);
    }
    state.uploads.set(path, blob);
    Site.pendingImages[path] = URL.createObjectURL(blob);
    const [a, b] = field.split(".");
    Site.content[a][b] = path;
    markDirty(); Site.render();
  }

  function pickFiles(multiple = true) {
    return new Promise((ok) => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = "image/*"; inp.multiple = multiple;
      inp.onchange = () => ok(inp.files);
      inp.click();
    });
  }

  /* ---------- folders (categories / items) ---------- */
  async function askName(question, existing) {
    const raw = await ask(question, { input: true, ok: "Create" });
    if (raw == null) return null;
    const name = cleanName(raw);
    if (!name) return null;
    if (existing.some((x) => x.toLowerCase() === name.toLowerCase())) { toast(`"${name}" already exists.`); return null; }
    return name;
  }
  function newItem(cat, name) {
    return { name, key: `${cat.name}/${name}`, folder: `photos/${cat.name}/${name}`, description: "", cover: null, coverFile: null, photos: [] };
  }
  async function addCategory() {
    const name = await askName("Name of the new category (e.g. Handmade):", Site.gallery.categories.map((c) => c.name));
    if (!name) return;
    const cat = { name, key: name, description: "", cover: null, items: [] };
    const first = await askName(`First type of item inside "${name}" (e.g. Cutting Boards):`, []);
    if (!first) return;
    cat.items.push(newItem(cat, first));
    Site.gallery.categories.push(cat);
    markDirty();
    location.hash = `#/work/${encodeURIComponent(name)}/${encodeURIComponent(first)}`;
    toast("Now add photos — empty folders aren't saved.");
  }
  async function addItem(cat) {
    const name = await askName(`New type of item in "${cat.name}":`, cat.items.map((i) => i.name));
    if (!name) return;
    cat.items.push(newItem(cat, name));
    markDirty();
    location.hash = `#/work/${encodeURIComponent(cat.name)}/${encodeURIComponent(name)}`;
    toast("Now add photos — empty folders aren't saved.");
  }
  async function deleteItem(cat, item) {
    if (!(await ask(`Delete "${item.name}" and all ${item.photos.length} of its photos from the site?`, { ok: "Delete", danger: true }))) return;
    item.photos.forEach((p) => (p.pending ? state.uploads.delete(p.path) : state.deletes.add(p.path)));
    if (!item.key.endsWith("/*")) state.folderDeletes.add(item.folder);
    cat.items.splice(cat.items.indexOf(item), 1);
    delete Site.content.descriptions[item.key];
    if (!cat.items.length) {
      Site.gallery.categories.splice(Site.gallery.categories.indexOf(cat), 1);
      state.folderDeletes.add(`photos/${cat.name}`);
    }
    refreshCovers(); markDirty();
    location.hash = cat.items.length ? `#/work/${encodeURIComponent(cat.name)}` : "#/work";
  }
  async function deleteCategory(cat) {
    const n = cat.items.reduce((s, i) => s + i.photos.length, 0);
    if (!(await ask(`Delete the whole "${cat.name}" category (${cat.items.length} types, ${n} photos)?`, { ok: "Delete", danger: true }))) return;
    cat.items.forEach((i) => i.photos.forEach((p) => p.pending && state.uploads.delete(p.path)));
    state.folderDeletes.add(`photos/${cat.name}`);
    Site.gallery.categories.splice(Site.gallery.categories.indexOf(cat), 1);
    markDirty(); location.hash = "#/work";
  }

  /* ---------- drag to reorder (mouse + touch) ---------- */
  function makeSortable(container, selector, axis, onDrop) {
    container.querySelectorAll(selector).forEach((el) => {
      const handle = el.querySelector(".ed-handle");
      if (!handle) return;
      handle.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); });
      handle.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        const r = el.getBoundingClientRect();
        const offX = e.clientX - r.left, offY = e.clientY - r.top;
        const ghost = el.cloneNode(true);
        ghost.classList.add("drag-ghost");
        const scale = axis === "y" ? Math.min(1, 360 / r.width) : 1;
        Object.assign(ghost.style, { width: r.width + "px", height: r.height + "px", left: r.left + "px", top: r.top + "px", transform: `scale(${scale})` });
        document.body.appendChild(ghost);
        el.classList.add("drag-source");
        const idsOf = () => [...el.parentElement.querySelectorAll(":scope > " + selector)].map((x) => x.dataset.id);
        const before = idsOf().join("\n");
        let lastY = e.clientY, raf;
        const move = (ev) => {
          if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) moved = true;
          lastEv = { clientX: ev.clientX, clientY: ev.clientY };
          ghost.style.left = ev.clientX - offX * scale + "px";
          ghost.style.top = ev.clientY - offY * scale + "px";
          lastY = ev.clientY;
          const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(selector);
          if (!under || under === el || under.parentElement !== el.parentElement) return;
          // take the hovered item's place (stable: after the move the pointer is over our own slot)
          const sibs = [...el.parentElement.children];
          const forward = sibs.indexOf(el) < sibs.indexOf(under);
          under.parentElement.insertBefore(el, forward ? under.nextSibling : under);
        };
        let moved = false, lastEv = null;
        const scroll = () => {
          // scroll the page when dragging near the top/bottom edge (only once the drag has really started)
          const edge = 70, H = window.innerHeight;
          if (moved && lastEv) {
            const dy = lastY < edge ? -12 : lastY > H - edge - 80 ? 12 : 0;
            if (dy) { window.scrollBy(0, dy); move(lastEv); }
          }
          raf = requestAnimationFrame(scroll);
        };
        raf = requestAnimationFrame(scroll);
        const up = () => {
          cancelAnimationFrame(raf);
          document.removeEventListener("pointermove", move);
          document.removeEventListener("pointerup", up);
          document.removeEventListener("pointercancel", up);
          ghost.remove(); el.classList.remove("drag-source");
          const ids = idsOf();
          if (ids.join("\n") !== before) onDrop(ids);
        };
        document.addEventListener("pointermove", move);
        document.addEventListener("pointerup", up);
        document.addEventListener("pointercancel", up);
      });
    });
  }
  const reorder = (arr, ids, keyOf) => { const map = new Map(arr.map((x) => [keyOf(x), x])); const out = ids.map((id) => map.get(id)).filter(Boolean); arr.splice(0, arr.length, ...out, ...arr.filter((x) => !ids.includes(keyOf(x)))); };

  // the real typed text (innerText would return CSS-uppercased text for labels)
  function readText(el) {
    let out = "";
    (function walk(node) {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) out += n.nodeValue;
        else if (n.nodeName === "BR") out += "\n";
        else {
          const block = /^(DIV|P)$/.test(n.nodeName);
          if (block && out && !out.endsWith("\n")) out += "\n";
          walk(n);
        }
      }
    })(el);
    return out.replace(/\u00a0/g, " ").replace(/\n$/, "");
  }

  /* ---------- decorate the page after every render ---------- */
  const SECTION_NAMES = { work: "Our work", carving: "Carving promo", instagram: "Instagram", about: "About", process: "Process", quote: "Call to action" };

  function decorate(route) {
    // editable text
    document.querySelectorAll("#app [data-edit], #app [data-edit-desc]").forEach((el) => {
      el.contentEditable = "plaintext-only";
      if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
      el.spellcheck = true;
      el.addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !["hero.title", "about.text"].includes(el.dataset.edit) && !el.dataset.editDesc) { e.preventDefault(); el.blur(); }
      });
      el.addEventListener("input", () => {
        const val = readText(el);
        if (el.dataset.edit) {
          const keys = el.dataset.edit.split("."), last = keys.pop();
          keys.reduce((o, k) => o[k], Site.content)[last] = val;
        } else {
          const key = el.dataset.editDesc;
          const trimmed = val.trim();
          if (trimmed) Site.content.descriptions[key] = trimmed; else delete Site.content.descriptions[key];
          const cat = Site.findCategory(route.cat);
          const target = route.view === "item" ? Site.findItem(cat, route.item) : cat;
          if (target) target.description = trimmed;
        }
        markDirty();
      });
      el.addEventListener("paste", (e) => {
        if (el.contentEditable === "plaintext-only") return;
        e.preventDefault();
        document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      });
    });

    // replaceable photos (hero, about)
    document.querySelectorAll("#app [data-image]").forEach((box) => {
      const chip = h(`<div class="ed-chip br"><button class="ed-wide">Replace photo</button></div>`);
      chip.onclick = () => replaceSiteImage(box.dataset.image);
      box.appendChild(chip);
    });

    if (route.view === "home") decorateHome();
    if (route.view === "category") decorateCategory(Site.findCategory(route.cat));
    if (route.view === "item") {
      const cat = Site.findCategory(route.cat);
      decorateItem(cat, Site.findItem(cat, route.item));
    }
  }

  function decorateHome() {
    const c = Site.content;
    const app = document.getElementById("app");
    app.querySelectorAll('[data-sort="sections"]').forEach((sec) => {
      const id = sec.dataset.id, hidden = c.hidden.includes(id);
      const bar = h(`<div class="ed-bar">
        <button class="ed-btn ed-handle" aria-label="Drag to move section">⠿ Move</button>
        <span class="ed-label">${SECTION_NAMES[id] || id}${hidden ? " · hidden" : ""}</span>
        <button class="ed-btn" data-a="up" aria-label="Move up">↑</button>
        <button class="ed-btn" data-a="down" aria-label="Move down">↓</button>
        <button class="ed-btn" data-a="hide">${hidden ? "Show" : "Hide"}</button>
      </div>`);
      bar.addEventListener("click", (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (!a) return;
        const i = c.sections.indexOf(id);
        if (a === "up" && i > 0) c.sections.splice(i - 1, 0, c.sections.splice(i, 1)[0]);
        else if (a === "down" && i < c.sections.length - 1) c.sections.splice(i + 1, 0, c.sections.splice(i, 1)[0]);
        else if (a === "hide") c.hidden = hidden ? c.hidden.filter((x) => x !== id) : [...c.hidden, id];
        else return;
        markDirty(); Site.render();
        document.getElementById(id)?.scrollIntoView({ block: "start" });
      });
      sec.prepend(bar);
    });
    makeSortable(app, '[data-sort="sections"]', "y", (ids) => { c.sections = ids; markDirty(); Site.render(); });

    // categories
    const grid = app.querySelector('[data-sort-group="categories"]');
    if (grid) {
      grid.querySelectorAll(".card").forEach(addCardHandle);
      makeSortable(grid, '[data-sort="categories"]', "x", (ids) => { reorder(Site.gallery.categories, ids, (x) => x.name); markDirty(); Site.render(); });
    }
    const slot = app.querySelector('[data-slot="categories"]');
    if (slot) {
      const b = h(`<button class="ed-btn">+ New category</button>`);
      b.onclick = addCategory; slot.appendChild(b);
    }

    // process steps
    const steps = app.querySelector('[data-slot="steps"]');
    if (steps) {
      const add = h(`<button class="ed-btn">+ Add step</button>`);
      const rm = h(`<button class="ed-btn">Remove last step</button>`);
      add.onclick = () => { c.process.steps.push({ title: "New step", text: "Describe this step." }); markDirty(); Site.render(); };
      rm.onclick = () => { if (c.process.steps.length > 1) { c.process.steps.pop(); markDirty(); Site.render(); } };
      steps.append(add, rm);
    }
  }

  function addCardHandle(card) {
    card.style.position = "relative";
    card.appendChild(h(`<div class="ed-chip tl"><button class="ed-handle" aria-label="Drag to reorder">⠿</button></div>`));
  }

  function decorateCategory(cat) {
    if (!cat) return;
    const app = document.getElementById("app");
    const grid = app.querySelector('[data-sort-group="items"]');
    grid.querySelectorAll(".card").forEach(addCardHandle);
    makeSortable(grid, '[data-sort="items"]', "x", (ids) => { reorder(cat.items, ids, (x) => x.name); refreshCovers(); markDirty(); Site.render(); });
    const slot = app.querySelector('[data-slot="items"]');
    const add = h(`<button class="ed-btn">+ New type in ${esc(cat.name)}</button>`);
    const del = h(`<button class="ed-btn danger">Delete category</button>`);
    add.onclick = () => addItem(cat);
    del.onclick = () => deleteCategory(cat);
    slot.append(add, del);
  }

  function decorateItem(cat, item) {
    if (!item) return;
    const app = document.getElementById("app");
    const slot = app.querySelector('[data-slot="upload"]');
    const drop = h(`<div class="ed-drop" role="button" tabindex="0"><b>Add photos</b> — tap to choose, or drag them here.<br><span class="muted" style="font-size:14px">Drag ⠿ to reorder · ★ sets the thumbnail</span></div>`);
    drop.onclick = async () => { const f = await pickFiles(true); if (f) addPhotos(item, f); };
    ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
    drop.addEventListener("drop", (e) => { e.preventDefault(); addPhotos(item, e.dataTransfer.files); });
    slot.appendChild(drop);

    const grid = app.querySelector('[data-sort-group="photos"]');
    grid.querySelectorAll(".photo").forEach((fig) => {
      const file = fig.dataset.id;
      fig.appendChild(h(`<div class="ed-chip tl"><button class="ed-handle" aria-label="Drag to reorder">⠿</button></div>`));
      const tools = h(`<div class="ed-chip tr">
        <button data-a="cover" class="${file === item.coverFile ? "on" : ""}" aria-label="Use as thumbnail" title="Use as thumbnail">★</button>
        <button data-a="move" aria-label="Move to another category" title="Move to another category">⇄</button>
        <button data-a="del" aria-label="Delete photo" title="Delete photo">🗑</button></div>`);
      tools.addEventListener("click", async (e) => {
        const a = e.target.closest("[data-a]")?.dataset.a;
        if (a === "cover") { item.coverFile = file; refreshCovers(); markDirty(); Site.render(); }
        if (a === "move") movePhoto(item, file);
        if (a === "del" && (await ask("Delete this photo?", { ok: "Delete", danger: true }))) deletePhoto(item, file);
      });
      fig.appendChild(tools);
    });
    makeSortable(grid, '[data-sort="photos"]', "x", (ids) => { reorder(item.photos, ids, (x) => x.file); markDirty(); Site.render(); });

    const tools = app.querySelector('[data-slot="item-tools"]');
    const del = h(`<button class="ed-btn danger">Delete “${esc(item.name)}”</button>`);
    del.onclick = () => deleteItem(cat, item);
    tools.appendChild(del);
  }

  // dropping photos anywhere on an item page adds them there
  document.addEventListener("dragover", (e) => { if (Site.edit && Site.route.view === "item") e.preventDefault(); });
  document.addEventListener("drop", (e) => {
    if (!Site.edit || Site.route.view !== "item" || e.target.closest(".ed-drop")) return;
    e.preventDefault();
    const cat = Site.findCategory(Site.route.cat);
    const item = Site.findItem(cat, Site.route.item);
    if (item && e.dataTransfer.files.length) addPhotos(item, e.dataTransfer.files);
  });
  window.addEventListener("beforeunload", (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });

  /* ---------- start ---------- */
  /* ---------- owner sign-in: nothing can be edited until a working access key is entered ---------- */
  function signIn() {
    return new Promise((done) => {
      const m = h(`<div class="ed-modal"><div class="ed-panel" role="dialog" aria-label="Owner sign-in">
        <h2>Owner sign-in</h2>
        <p class="hint">Only the site owner can edit this website. Paste your GitHub access key to continue. It's remembered on this device only.</p>
        <label>Access key<input data-c="token" type="password" placeholder="github_pat_…" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
        <div class="ed-msg hint"></div>
        <div class="row">
          <button class="ed-btn" data-act="cancel">Back to site</button>
          <button class="ed-btn primary" data-act="go">Sign in</button>
        </div>
      </div></div>`);
      const input = m.querySelector("input"), msg = m.querySelector(".ed-msg");
      const go = async () => {
        const tok = input.value.trim();
        if (!tok) { msg.textContent = "Paste your access key first."; return; }
        state.conn.repo = state.conn.repo || guessRepo();
        state.conn.token = tok; delete state.conn.branch;
        msg.textContent = "Checking…";
        try {
          await connect(true);
          saveConn(); m.remove(); done(true);
        } catch (err) {
          state.conn.token = ""; saveConn();
          msg.textContent = "✕ " + err.message;
        }
      };
      m.addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]")?.dataset.act;
        if (act === "go") go();
        if (act === "cancel") done(false);
      });
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      document.body.appendChild(m);
      setTimeout(() => input.focus(), 50);
    });
  }

  Site.startEditor = async function () {
    document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
    if (!window.__SITE_DATA__ && !(state.conn.token && state.conn.repo)) {
      if (!(await signIn())) {
        location.replace(location.pathname + location.hash);
        return new Promise(() => {}); // stop here; the page is reloading without ?edit
      }
    }
    Site.edit = true;
    document.body.classList.add("editing");
    if (!window.__SITE_DATA__) await loadLatestContent();
    Site.afterRender.push(decorate);
    buildToolbar();
    if (!state.conn.token && !window.__SITE_DATA__) setTimeout(() => openSettings(true), 300);
  };
  Site.editorState = state; // for troubleshooting in the browser console
})();
