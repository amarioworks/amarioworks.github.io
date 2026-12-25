/* AMARIOWORKS public site: reads content.json (text) and gallery.json (built from the photos folder). */
(function () {
  const Site = window.Site = {
    content: null,
    gallery: { categories: [] },
    edit: new URLSearchParams(location.search).has("edit"),
    pendingImages: {},       // repo path -> local preview URL (edit mode, before publish)
    afterRender: [],
    route: { view: "home" },
  };

  /* ---------- helpers ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
  const enc = (s) => encodeURIComponent(s);
  Site.esc = esc; Site.get = get; Site.enc = enc;
  Site.img = (src) => (src && Site.pendingImages[src]) || src || "";
  const t = (path, tag = "span", cls = "") => `<${tag} ${cls ? `class="${cls}"` : ""} data-edit="${path}">${esc(get(Site.content, path))}</${tag}>`;
  Site.t = t;
  const slot = (name) => (Site.edit ? `<div class="edit-slot" data-slot="${name}"></div>` : "");

  Site.findCategory = (name) => Site.gallery.categories.find((c) => c.name === name);
  Site.findItem = (cat, name) => cat && cat.items.find((i) => i.name === name);
  const photoCount = (cat) => cat.items.reduce((n, i) => n + i.photos.length, 0);

  /* text the site needs, for content.json files made before these sections existed */
  const DEFAULTS = {
    carving: {
      title: "Turn a photo into a wood carving",
      text: "Upload a photo of a person, pet, place or logo and see it as a 3D carved panel in seconds. Pick the size and wood, then send it to us and we'll carve it on our CNC.",
    },
    carvePage: {
      title: "Carving designer",
      text: "Upload a photo, choose a style, size and wood, and turn the 3D preview to see how your carving will look. When it looks right, send it to us. We'll reply with a price and timeline.",
    },
    orderPage: {
      title: "Start an order",
      text: "Tell us what you'd like made. Add photos, sketches or inspiration pictures so we know exactly what you have in mind. We reply within two business days.",
    },
    quote: {
      title: "Have something in mind?",
      text: "Furniture, cabinetry, a carved sign or a one-of-a-kind gift: tell us about it and we'll take it from there.",
    },
  };
  function applyDefaults(c) {
    for (const [k, v] of Object.entries(DEFAULTS)) {
      c[k] = c[k] && typeof c[k] === "object" ? c[k] : {};
      for (const [kk, vv] of Object.entries(v)) if (c[k][kk] == null || c[k][kk] === "") c[k][kk] = vv;
    }
    c.sections ||= ["work", "carving", "instagram", "about", "process", "quote"];
    if (!c.sections.includes("carving")) {
      const i = c.sections.indexOf("work");
      c.sections.splice(i >= 0 ? i + 1 : 0, 0, "carving");
    }
    c.hero.tags ||= "Custom furniture · Cabinetry · CNC carving · Handmade gifts";
  }

  /* ---------- routing ---------- */
  // #/  #/about  #/work/Category  #/work/Category/Item  #/carving  #/order  #/order/Thing  #/thanks
  function parseRoute() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    if (parts[0] === "work" && parts[1]) return { view: parts[2] ? "item" : "category", cat: parts[1], item: parts[2] };
    if (parts[0] === "carving") return { view: "carving" };
    if (parts[0] === "order" || parts[0] === "quote") return { view: "order", what: parts[1] || "" };
    if (parts[0] === "thanks") return { view: "thanks", what: parts[1] || "" };
    return { view: "home", anchor: parts[0] };
  }

  /* ---------- views ---------- */
  function hero() {
    const h = Site.content.hero;
    const tags = String(h.tags || "").trim();
    return `<section class="hero" data-section="hero">
      <div class="hero-media" data-image="hero.image"><img src="${esc(Site.img(h.image))}" alt="" fetchpriority="high"></div>
      <div class="wrap hero-inner fade-in">
        ${t("hero.eyebrow", "div", "eyebrow")}
        <h1 data-edit="hero.title" style="white-space:pre-line">${esc(h.title)}</h1>
        ${t("hero.text", "p", "lead")}
        <div class="hero-actions">
          <a class="btn" href="#/order">${t("hero.button")} <span class="arr">→</span></a>
          <a class="btn ghost" href="#/carving">Design a carving</a>
        </div>
        ${tags.length || Site.edit ? t("hero.tags", "div", "hero-tags") : ""}
      </div>
    </section>`;
  }

  function categoryCard(c) {
    return `<a class="card" href="#/work/${enc(c.name)}" data-sort="categories" data-id="${esc(c.name)}">
      <div class="card-img">${c.cover ? `<img src="${esc(Site.img(c.cover))}" alt="" loading="lazy">` : `<div class="card-empty">No photos yet</div>`}</div>
      <div class="card-body"><h3>${esc(c.name)}</h3><span class="card-meta">${photoCount(c)} photos</span></div>
    </a>`;
  }

  function itemCard(c, i) {
    return `<a class="card" href="#/work/${enc(c.name)}/${enc(i.name)}" data-sort="items" data-id="${esc(i.name)}">
      <div class="card-img">${i.cover ? `<img src="${esc(Site.img(i.cover))}" alt="" loading="lazy">` : `<div class="card-empty">No photos yet</div>`}</div>
      <div class="card-body"><h3>${esc(i.name)}</h3><span class="card-meta">${i.photos.length} photos</span></div>
    </a>`;
  }

  // decorative carved-relief artwork for the carving promo
  const promoArt = `<svg viewBox="0 0 400 400" aria-hidden="true">
    <defs>
      <radialGradient id="pg" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#e2a06b"/><stop offset=".55" stop-color="#a4642f"/><stop offset="1" stop-color="#4a2a14"/></radialGradient>
      <filter id="emb" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur in="SourceAlpha" stdDeviation="3" result="b"/><feSpecularLighting in="b" surfaceScale="6" specularConstant=".9" specularExponent="18" lighting-color="#ffd9b0" result="s"><feDistantLight azimuth="225" elevation="38"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feComposite in="SourceGraphic" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".8" k4="0"/></filter>
    </defs>
    <rect x="40" y="40" width="320" height="320" rx="22" fill="url(#pg)" filter="url(#emb)"/>
    <g filter="url(#emb)" fill="#7a4420" opacity=".95">
      <ellipse cx="200" cy="168" rx="62" ry="74"/>
      <path d="M96 352c8-64 52-104 104-104s96 40 104 104z"/>
    </g>
    <g fill="none" stroke="#f0c08f" stroke-opacity=".25" stroke-width="2"><path d="M60 300 Q200 250 340 300"/><path d="M60 320 Q200 270 340 320"/></g>
  </svg>`;

  const sections = {
    work: () => {
      const cats = Site.gallery.categories.filter((c) => Site.edit || photoCount(c));
      return `<div class="wrap reveal">
        <div class="section-head"><div><span class="kicker">Portfolio</span>${t("work.title", "h2")}</div>${t("work.text", "p")}</div>
        <div class="cards" data-sort-group="categories">${cats.map(categoryCard).join("")}</div>
        ${cats.length ? "" : `<div class="empty-state">${Site.edit ? "Add a category below, then open it to add photos." : "New photos coming soon."}</div>`}
        ${slot("categories")}
      </div>`;
    },
    carving: () => `<div class="wrap reveal"><div class="promo">
        <div>
          <span class="kicker">New · Try it now</span>
          ${t("carving.title", "h2")}
          ${t("carving.text", "p")}
          <ol class="promo-steps"><li><b>01</b>Upload any photo</li><li><b>02</b>Choose the size and wood</li><li><b>03</b>Turn the 3D preview, then send it to us</li></ol>
          <a class="btn" href="#/carving">Open the carving designer <span class="arr">→</span></a>
        </div>
        <div class="promo-art">${promoArt}</div>
      </div></div>`,
    instagram: () => {
      const s = Site.content.site;
      const handle = (s.instagram || "").replace(/^@/, "").trim();
      const url = `https://www.instagram.com/${enc(handle)}/`;
      const placeholder = !s.instagramFeed && (Site.edit || window.__SITE_DATA__);
      return `<div class="wrap reveal">
        <div class="section-head"><div><span class="kicker">@${esc(handle)}</span>${t("instagram.title", "h2")}</div>${t("instagram.text", "p")}</div>
        <div class="ig-grid" id="ig-grid">${placeholder ? Array.from({ length: 6 }, (_, n) => `<a class="ig-tile ig-ph" href="${url}" target="_blank" rel="noopener">${n === 0 ? "Your latest posts will show here" : ""}</a>`).join("") : ""}</div>
        ${handle ? `<p class="ig-follow"><a class="btn ghost" href="${url}" target="_blank" rel="noopener">Follow @${esc(handle)} on Instagram</a></p>` : ""}
      </div>`;
    },
    about: () => `<div class="wrap about-grid reveal">
        <div class="about-img" data-image="about.image"><img src="${esc(Site.img(Site.content.about.image))}" alt="" loading="lazy"></div>
        <div class="about-text"><span class="kicker">About</span>${t("about.title", "h2")}<div class="body" data-edit="about.text">${esc(Site.content.about.text)}</div></div>
      </div>`,
    process: () => `<div class="wrap reveal">
        <div class="section-head"><div><span class="kicker">Process</span>${t("process.title", "h2")}</div></div>
        <ol class="steps">${Site.content.process.steps.map((s, n) => `<li class="step" data-step="${n}">
          ${t(`process.steps.${n}.title`, "h3")}${t(`process.steps.${n}.text`, "p")}</li>`).join("")}</ol>
        ${slot("steps")}
      </div>`,
    quote: () => `<div class="wrap reveal"><div class="cta">
        <span class="kicker">Let's build it</span>
        ${t("quote.title", "h2")}
        ${t("quote.text", "p")}
        <div class="hero-actions"><a class="btn" href="#/order">Start an order <span class="arr">→</span></a><a class="btn ghost" href="#/carving">Design a carving</a></div>
      </div></div>`,
  };

  function home() {
    const c = Site.content;
    const visible = c.sections.filter((id) => sections[id] && (Site.edit || !c.hidden.includes(id)));
    return hero() + visible.map((id) =>
      `<section class="section${c.hidden.includes(id) ? " is-hidden" : ""}" id="${id}" data-section="${id}" data-sort="sections" data-id="${id}">${sections[id]()}</section>`
    ).join("");
  }

  function crumbs(cat, item) {
    return `<nav class="crumbs"><a href="#/work">Work</a><span>/</span>${item ? `<a href="#/work/${enc(cat.name)}">${esc(cat.name)}</a><span>/</span><span>${esc(item.name)}</span>` : `<span>${esc(cat.name)}</span>`}</nav>`;
  }

  function categoryPage(cat) {
    return `<div class="page wrap fade-in">
      ${crumbs(cat)}
      <h1>${esc(cat.name)}</h1>
      <p class="desc" data-edit-desc="${esc(cat.key)}">${esc(cat.description)}</p>
      <div class="cards" data-sort-group="items">${cat.items.filter((i) => Site.edit || i.photos.length).map((i) => itemCard(cat, i)).join("")}</div>
      ${slot("items")}
    </div>`;
  }

  function itemPage(cat, item) {
    const others = cat.items.filter((i) => i !== item && i.photos.length);
    return `<div class="page wrap fade-in">
      ${crumbs(cat, item)}
      <h1>${esc(item.name)}</h1>
      <p class="desc" data-edit-desc="${esc(item.key)}">${esc(item.description)}</p>
      ${slot("upload")}
      <div class="photos" data-sort-group="photos">${item.photos.map((p, n) => `
        <figure class="photo${p.file === item.coverFile ? " is-cover" : ""}" data-n="${n}" data-sort="photos" data-id="${esc(p.file)}">
          <img src="${esc(Site.img(p.thumb))}" ${p.w ? `width="${p.w}" height="${p.h}"` : ""} alt="${esc(item.name)}" loading="lazy">
        </figure>`).join("")}</div>
      ${item.photos.length ? "" : `<div class="empty-state">No photos here yet.</div>`}
      ${slot("item-tools")}
      <div class="page-cta"><a class="btn" href="#/order/${enc(item.name)}">Order something like this <span class="arr">→</span></a></div>
      ${others.length ? `<div class="siblings"><h2>More ${esc(cat.name)}</h2><div class="cards">${others.map((i) => itemCard(cat, i).replace(/data-sort="items"/, "")).join("")}</div></div>` : ""}
    </div>`;
  }

  /* ---------- order page ---------- */
  const ORDER_TYPES = ["Custom furniture", "Cabinetry / built-ins", "Carving / sign", "Cutting board / handmade gift", "Repair / refinishing", "Something else"];
  function contactLines() {
    const s = Site.content.site;
    return `<div class="contact-lines">
      ${s.email ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ""}
      ${s.phone ? `<a href="tel:${esc(s.phone.replace(/[^\d+]/g, ""))}">${esc(s.phone)}</a>` : ""}
      ${s.area ? `<span class="muted">${esc(s.area)}</span>` : ""}
    </div>`;
  }
  function orderPage(r) {
    const types = [...new Set([...ORDER_TYPES.slice(0, -1), ...Site.gallery.categories.flatMap((c) => c.items.filter((i) => i.photos.length).map((i) => i.name)), ORDER_TYPES.at(-1)])];
    const pre = r.what && !types.includes(r.what) ? [r.what, ...types] : types;
    return `<div class="page wrap fade-in"><div class="split">
      <div class="intro">
        <span class="kicker">Order</span>
        <h1 data-edit="orderPage.title">${esc(Site.content.orderPage.title)}</h1>
        ${t("orderPage.text", "p")}
        ${contactLines()}
        <div class="next-steps">
          <div><b>1</b><span>We read your request and look at your photos.</span></div>
          <div><b>2</b><span>We reply with questions, drawings or a price.</span></div>
          <div><b>3</b><span>Once you approve, we build it in our shop.</span></div>
        </div>
        <p style="margin-top:28px"><a class="btn ghost small" href="#/carving">Want a carving from a photo? Try the designer →</a></p>
      </div>
      <form class="form" id="order-form" novalidate>
        <label class="full">What would you like made? <span class="req">*</span><select name="Project type" required>
          ${pre.map((x) => `<option${x === r.what ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
        <label>Name <span class="req">*</span><input name="Name" required autocomplete="name"></label>
        <label>Phone<input name="Phone" type="tel" autocomplete="tel"></label>
        <label>Email <span class="req">*</span><input name="email" type="email" required autocomplete="email"></label>
        <label>Town / city<input name="Location" autocomplete="address-level2"></label>
        <label>Size / dimensions<input name="Dimensions" placeholder="e.g. 84″ W × 40″ D × 30″ H"></label>
        <label>Wood preference<input name="Wood" placeholder="Walnut, white oak, not sure…"></label>
        <label>Budget<select name="Budget"><option>Not sure yet</option><option>Under $500</option><option>$500 – $2,000</option><option>$2,000 – $5,000</option><option>$5,000 – $15,000</option><option>$15,000+</option></select></label>
        <label>When do you need it?<input name="Timeline" placeholder="No rush / by a certain date"></label>
        <label class="full">Tell us about it <span class="req">*</span><textarea name="Details" required placeholder="What it's for, where it will go, style, finish, anything that matters to you…"></textarea></label>
        <div class="full">
          <div class="fld" style="margin-bottom:8px">Photos, sketches or inspiration (optional)</div>
          <div class="drop" id="order-drop" role="button" tabindex="0"><b>Add pictures</b>: tap to choose, or drag them here<small>Up to 6 images. We'll shrink big phone photos automatically.</small></div>
          <div class="thumbs" id="order-thumbs"></div>
        </div>
        <input class="hp" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="full form-actions"><button class="btn" type="submit">Send request <span class="arr">→</span></button><span class="muted">Sent straight to ${esc(Site.content.site.name)} by email.</span></div>
        <p class="form-note muted full" hidden></p>
      </form>
    </div></div>`;
  }

  function thanksPage(r) {
    return `<div class="wrap thanks fade-in">
      <div class="tick">✓</div>
      <h1>Thanks, we got it.</h1>
      <p>${r.what === "carving" ? "Your carving design is on its way to us." : "Your request is on its way to us."} We'll get back to you within two business days, usually sooner.</p>
      <div class="hero-actions" style="justify-content:center"><a class="btn" href="#/work">See our work</a><a class="btn ghost" href="#/">Back to home</a></div>
    </div>`;
  }

  /* ---------- carving page (the designer itself lives in assets/carve.js) ---------- */
  function carvingPage() {
    return `<div class="page wrap fade-in">
      <span class="kicker">Photo → 3D carving</span>
      <h1 data-edit="carvePage.title">${esc(Site.content.carvePage.title)}</h1>
      ${t("carvePage.text", "p", "desc")}
      <div id="carve-app"><div class="viewer"><div class="viewer-empty"><div><div class="spin"></div>Loading the designer…</div></div></div></div>
    </div>`;
  }

  function notFound() {
    return `<div class="page wrap"><h1>Not found</h1><p><a href="#/work">Back to our work</a></p></div>`;
  }

  /* ---------- sending orders by email (FormSubmit, or your own form address) ---------- */
  // Files are attached to the email. FormSubmit allows about 10 MB in total per message.
  Site.MAX_ATTACH = 9.5 * 1024 * 1024;
  Site.orderEndpoint = () => {
    const s = Site.content.site;
    if (s.formEndpoint) return s.formEndpoint;
    return s.email ? `https://formsubmit.co/${encodeURIComponent(s.email)}` : "";
  };
  Site.shrinkImage = async function (file, max = 1800, quality = 0.84) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch {
      bmp = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error(`Can't read ${file.name}`)); i.src = URL.createObjectURL(file); });
    }
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", quality));
    return { blob, canvas: cv, w: cv.width, h: cv.height };
  };
  Site.sendOrder = function ({ subject, fields, files = [], thanks = "" }) {
    const endpoint = Site.orderEndpoint();
    if (!endpoint) throw new Error("No email address is set for this website yet.");
    if (window.__SITE_DATA__) throw new Error("This is a preview, so nothing is sent. On your live site this emails you.");
    if (Site.edit) throw new Error("Sending is turned off while editing. Open the site without ?edit to test it.");
    const total = files.reduce((n, f) => n + f.blob.size, 0);
    if (total > Site.MAX_ATTACH) throw new Error(`The attachments are too big to email (${(total / 1048576).toFixed(1)} MB). Remove a picture or two and try again.`);
    if (files.length && typeof DataTransfer === "undefined") throw new Error("This browser can't attach files. Please email us the pictures instead.");
    const form = document.createElement("form");
    form.method = "POST"; form.action = endpoint; form.enctype = "multipart/form-data"; form.hidden = true; form.acceptCharset = "UTF-8";
    const add = (name, value) => { const i = document.createElement("input"); i.type = "hidden"; i.name = name; i.value = value; form.appendChild(i); };
    add("_subject", subject);
    add("_template", "table");
    add("_captcha", "false");
    add("_next", location.origin + location.pathname + "#/thanks" + (thanks ? "/" + thanks : ""));
    for (const [k, v] of Object.entries(fields)) if (v != null && String(v).trim() !== "") add(k, String(v));
    if (fields.email) add("_replyto", fields.email);
    files.forEach((f, n) => {
      const inp = document.createElement("input"); inp.type = "file"; inp.name = `attachment${n + 1}`;
      const dt = new DataTransfer(); dt.items.add(new File([f.blob], f.name, { type: f.blob.type || "application/octet-stream" }));
      inp.files = dt.files; form.appendChild(inp);
    });
    document.body.appendChild(form);
    form.submit();
  };

  function wireOrderForm() {
    const form = document.getElementById("order-form");
    if (!form) return;
    const note = form.querySelector(".form-note"), thumbs = form.querySelector("#order-thumbs"), drop = form.querySelector("#order-drop");
    const pics = [];   // { blob, name, url }
    const showNote = (msg, err) => { note.hidden = !msg; note.textContent = msg || ""; note.classList.toggle("err", !!err); };
    const drawThumbs = () => {
      thumbs.innerHTML = pics.map((p, i) => `<div class="thumb"><img src="${p.url}" alt=""><button type="button" data-rm="${i}" aria-label="Remove">×</button></div>`).join("");
    };
    const addFiles = async (list) => {
      const files = [...list].filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(f.name));
      for (const f of files) {
        if (pics.length >= 6) { showNote("Up to 6 pictures. Remove one to add another."); break; }
        try {
          const { blob } = await Site.shrinkImage(f);
          pics.push({ blob, name: `reference-${pics.length + 1}.jpg`, url: URL.createObjectURL(blob) });
        } catch (err) { showNote(err.message || `Couldn't read ${f.name}`, true); }
      }
      drawThumbs();
    };
    const pick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.multiple = true; i.onchange = () => addFiles(i.files); i.click(); };
    drop.addEventListener("click", pick);
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("over"));
    drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); });
    thumbs.addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { pics.splice(+b.dataset.rm, 1); drawThumbs(); } });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (form.querySelector('[name="_honey"]').value) return;
      for (const el of form.querySelectorAll("[required]")) {
        if (!el.value.trim()) { el.focus(); showNote("Please fill in the fields marked *.", true); return; }
      }
      const email = form.querySelector('[name="email"]');
      if (!/^\S+@\S+\.\S+$/.test(email.value)) { email.focus(); showNote("Please check your email address.", true); return; }
      const fields = {};
      for (const el of form.querySelectorAll("input:not([type=file]):not(.hp), select, textarea")) fields[el.name] = el.value.trim();
      fields["Pictures attached"] = String(pics.length);
      const btn = form.querySelector('button[type="submit"]');
      try {
        btn.disabled = true; btn.textContent = "Sending…";
        Site.sendOrder({
          subject: `New order request: ${fields["Project type"]} from ${fields.Name}`,
          fields, files: pics.map((p) => ({ blob: p.blob, name: p.name })),
        });
      } catch (err) {
        btn.disabled = false; btn.innerHTML = 'Send request <span class="arr">→</span>';
        showNote(err.message, true);
      }
    });
  }

  /* ---------- carving designer loader ---------- */
  let carveLoading = null;
  function loadScript(src) {
    return new Promise((ok, fail) => {
      if ([...document.scripts].some((s) => s.src.endsWith(src))) return ok();
      const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => fail(new Error("Couldn't load " + src));
      document.body.appendChild(s);
    });
  }
  async function mountCarving() {
    const el = document.getElementById("carve-app");
    if (!el) return;
    try {
      carveLoading ||= loadScript("carve.js");
      await carveLoading;
      if (document.getElementById("carve-app") === el) window.Carve.mount(el);
    } catch (err) {
      el.innerHTML = `<div class="empty-state">The carving designer couldn't load (${esc(err.message)}). Please refresh the page.</div>`;
    }
  }

  /* ---------- render ---------- */
  let lastView = "";
  Site.render = function () {
    const r = (Site.route = parseRoute());
    const app = document.getElementById("app");
    let html;
    if (r.view === "home") html = home();
    else if (r.view === "order") html = orderPage(r);
    else if (r.view === "carving") html = carvingPage();
    else if (r.view === "thanks") html = thanksPage(r);
    else {
      const cat = Site.findCategory(r.cat);
      const item = r.view === "item" && Site.findItem(cat, r.item);
      html = !cat ? notFound() : r.view === "item" ? (item ? itemPage(cat, item) : notFound()) : categoryPage(cat);
    }
    if (window.Carve && r.view !== "carving") window.Carve.unmount();
    app.innerHTML = html;
    bindGlobals();
    wireOrderForm();
    if (r.view === "carving") mountCarving();
    document.querySelectorAll(".nav a").forEach((a) => {
      const h = a.getAttribute("href").replace(/^#\/?/, "");
      a.classList.toggle("on", !!h && ((h === "work" && (r.view === "category" || r.view === "item" || r.anchor === "work")) || h === r.view || h === r.anchor));
    });
    document.title = r.view === "carving" ? `Carving designer · ${Site.content.site.name}` : r.view === "order" ? `Start an order · ${Site.content.site.name}` : `${Site.content.site.name} · ${Site.content.site.tagline}`;
    const viewKey = r.view + (r.cat || "") + (r.item || "");
    if (r.view === "home" && r.anchor) document.getElementById(r.anchor)?.scrollIntoView();
    else if (viewKey !== lastView) window.scrollTo(0, 0);
    lastView = viewKey;
    reveal();
    Site.afterRender.forEach((fn) => fn(r));
  };

  function reveal() {
    const els = document.querySelectorAll(".reveal:not(.in)");
    if (Site.edit || !("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((list) => list.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((e) => io.observe(e));
  }

  function bindGlobals() {
    document.querySelectorAll("[data-bind]").forEach((el) => {
      const v = get(Site.content, el.dataset.bind) || "";
      el.textContent = v;
      if (el.dataset.bindHref === "mailto") el.href = "mailto:" + v;
      if (el.dataset.bindHref === "tel") el.href = "tel:" + v.replace(/[^\d+]/g, "");
      if (el.dataset.bindHref) el.hidden = !v;
    });
    const ig = document.getElementById("footer-ig"), h = (Site.content.site.instagram || "").replace(/^@/, "").trim();
    if (ig) { ig.hidden = !h; ig.href = `https://www.instagram.com/${enc(h)}/`; ig.textContent = `Instagram · @${h}`; }
  }

  /* ---------- instagram feed (Behold JSON feed URL in Shop info) ---------- */
  let igCache = null;
  Site.afterRender.push(async () => {
    const grid = document.getElementById("ig-grid");
    const feed = Site.content.site.instagramFeed;
    if (!grid || !feed) return;
    try {
      if (!igCache || igCache.feed !== feed) {
        const res = await fetch(feed);
        if (!res.ok) throw new Error(res.status);
        igCache = { feed, data: await res.json() };
      }
      const d = igCache.data;
      const posts = (Array.isArray(d) ? d : d.posts || []).slice(0, 12);
      grid.innerHTML = posts.map((p) => {
        const src = (p.sizes && p.sizes.medium && p.sizes.medium.mediaUrl) || (p.mediaType === "VIDEO" ? p.thumbnailUrl : p.mediaUrl) || p.thumbnailUrl;
        return src ? `<a class="ig-tile" href="${esc(p.permalink)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="${esc(String(p.prunedCaption || p.caption || "Instagram post").slice(0, 120))}" loading="lazy"></a>` : "";
      }).join("");
    } catch (err) {
      console.warn("Instagram feed:", err);
      grid.innerHTML = "";
    }
  });

  /* ---------- lightbox ---------- */
  const lb = document.querySelector(".lightbox");
  let lbList = [], lbIndex = 0;
  function showLb(i) {
    lbIndex = (i + lbList.length) % lbList.length;
    const p = lbList[lbIndex];
    lb.querySelector("img").src = Site.img(p.src);
    lb.querySelector(".lb-count").textContent = `${lbIndex + 1} / ${lbList.length}`;
  }
  document.addEventListener("click", (e) => {
    const fig = e.target.closest(".photo");
    if (!fig || Site.edit || Site.route.view !== "item") return;
    const item = Site.findItem(Site.findCategory(Site.route.cat), Site.route.item);
    lbList = item.photos; lb.hidden = false; document.body.style.overflow = "hidden";
    showLb(+fig.dataset.n);
  });
  const closeLb = () => { lb.hidden = true; document.body.style.overflow = ""; };
  lb.querySelector(".lb-close").onclick = closeLb;
  lb.querySelector(".lb-prev").onclick = () => showLb(lbIndex - 1);
  lb.querySelector(".lb-next").onclick = () => showLb(lbIndex + 1);
  lb.addEventListener("click", (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener("keydown", (e) => {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLb();
    if (e.key === "ArrowLeft") showLb(lbIndex - 1);
    if (e.key === "ArrowRight") showLb(lbIndex + 1);
  });
  let touchX = null;
  lb.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) showLb(lbIndex + (dx < 0 ? 1 : -1));
    touchX = null;
  });

  // re-clicking a link to the current hash should still scroll there
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#/"]');
    if (a && a.getAttribute("href") === location.hash) setTimeout(Site.render);
  });

  /* ---------- menu ---------- */
  document.querySelector(".menu-btn").addEventListener("click", (e) => {
    const open = document.body.classList.toggle("menu-open");
    e.currentTarget.setAttribute("aria-expanded", open);
  });
  document.querySelector(".nav").addEventListener("click", () => document.body.classList.remove("menu-open"));

  /* ---------- start ---------- */
  document.getElementById("year").textContent = new Date().getFullYear();
  async function load(file) {
    const res = await fetch(file + "?v=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error(file + " " + res.status);
    return res.json();
  }
  async function start() {
    if (window.__SITE_DATA__) {
      Site.content = window.__SITE_DATA__.content;
      Site.gallery = window.__SITE_DATA__.gallery;
    } else {
      [Site.content, Site.gallery] = await Promise.all([load("content.json"), load("gallery.json").catch(() => ({ categories: [] }))]);
    }
    Site.content.hidden ||= [];
    ["order", "covers", "descriptions"].forEach((k) => (Site.content[k] ||= {}));
    applyDefaults(Site.content);
    if (Site.edit) {
      await new Promise((ok, fail) => {
        const s = document.createElement("script");
        s.src = "editor.js"; s.onload = ok; s.onerror = fail;
        document.body.appendChild(s);
      });
      await Site.startEditor();
      applyDefaults(Site.content);   // the editor reloads content.json from GitHub
    }
    window.addEventListener("hashchange", Site.render);
    Site.render();
  }
  start().catch((err) => {
    console.error(err);
    document.getElementById("app").innerHTML = `<div class="page wrap"><h1>Couldn't load the site</h1><p class="muted">${esc(err.message)}</p></div>`;
  });
})();
