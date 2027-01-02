/* AMARIOWORKS public site: reads content.json (text) and gallery.json (built from the photos folder). */
(function () {
  const VER = ((document.currentScript && document.currentScript.src.match(/[?&]v=(\w+)/)) || [])[1] || "";      // changes with every update, so browsers never mix old and new files
  const Site = window.Site = {
    content: null,
    gallery: { categories: [] },
    edit: false,             // the on-site editor was removed; content is changed in content.json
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
  // folders can hold photos and videos
  const PLAY = `<span class="play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>`;
  const countText = (list) => { const v = list.filter((p) => p.video).length, n = list.length - v; return [n ? `${n} photo${n > 1 ? "s" : ""}` : "", v ? `${v} video${v > 1 ? "s" : ""}` : ""].filter(Boolean).join(", "); };
  const photoCount = (cat) => cat.items.reduce((n, i) => n + i.photos.length, 0);

  /* text the site needs, for content.json files made before these sections existed */
  const DEFAULTS = {
    carving: {
      title: "Turn a photo into a wood carving",
      text: "Upload a photo of a person, pet, place or logo and see it as a 3D carved panel in seconds. Pick the size and wood, then send it to us and we'll carve it on our CNC.",
    },
    carvePage: {
      title: "Carving designer",
      text: "Upload a picture or start with a blank board. Add text and shapes, move them where you want, and turn the 3D preview to see how it will look. When it looks right, send it to us. We'll reply with a price and timeline.",
    },
    orderPage: {
      title: "Custom order",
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
    c.shop = c.shop && typeof c.shop === "object" ? c.shop : {};
    c.shop.title ||= "Shop"; c.shop.intro ||= "Ready-to-order pieces in standard sizes."; if (!Array.isArray(c.shop.products)) c.shop.products = [];
    for (const p of c.shop.products) {
      p.id ||= String(p.name || "product").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      p.options = (p.options || []).map((o) => {
        if (typeof o !== "string") return o;                      // "Size: Small 8x12 = 45 | Large 12x18 = 70"
        const i = o.indexOf(":"); if (i < 1) return null;
        const choices = o.slice(i + 1).split("|").map((part) => { const j = part.lastIndexOf("="), label = (j >= 0 ? part.slice(0, j) : part).trim(); return label ? { label, price: j >= 0 ? part.slice(j + 1).trim() : "" } : null; }).filter(Boolean);
        return choices.length ? { name: o.slice(0, i).trim(), choices } : null;
      }).filter(Boolean);
    }
    c.plans = c.plans && typeof c.plans === "object" ? c.plans : {};
    c.plans.title ||= "Woodworking plans"; c.plans.intro ||= "Build it yourself. Free plans and detailed paid plans are on the way.";
    for (const k of ["free", "paid"]) if (!Array.isArray(c.plans[k])) c.plans[k] = [];
    if (!Array.isArray(c.featured)) c.featured = [];
    c.hero.tags ||= "Custom furniture · Cabinetry · CNC carving · Handmade gifts";
  }

  /* ---------- routing ---------- */
  // #/  #/about  #/work/Category  #/work/Category/Item  #/carving  #/order  #/order/Thing  #/thanks
  function parseRoute() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    if (parts[0] === "work" && parts[1]) return { view: parts[2] ? "item" : "category", cat: parts[1], item: parts[2] };
    if (parts[0] === "work") return { view: "work" };
    if (parts[0] === "carving") return { view: "carving" };
    if (parts[0] === "design" && DESIGN_PAGES[parts[1]]) return { view: "design", kind: parts[1], item: parts[2] || "", code: parts[3] || "" };
    if (parts[0] === "tools") return { view: "tools" };
    if (parts[0] === "plans") return { view: "plans" };
    if (parts[0] === "invoice") return { view: "invoice" };
    if (parts[0] === "shop") return parts[1] ? { view: "product", id: parts[1] } : { view: "shop" };
    if (parts[0] === "order" || parts[0] === "quote") {
      if (ORDER_ALIAS[parts[1]]) parts[1] = ORDER_ALIAS[parts[1]];
      if (parts[1] && !ORDER_CATS.some((c) => c.k === parts[1])) return { view: "order", cat: "other", like: parts[1] };   // old links: #/order/Dining Tables
      return { view: "order", cat: parts[1] || "", like: parts[2] || "" };
    }
    if (parts[0] === "thanks") return { view: "thanks", what: parts[1] || "" };
    return { view: "home", anchor: parts[0] };
  }

  /* ---------- views ---------- */
  // our work, beside the headline: the photos/Homepage folders, or the first photo of each project, or "coming soon" tiles
  function heroWork() {
    const home = Site.homeItems.slice(0, 9), picks = featuredPhotos();
    const tiles = home.length ? home.map((it, i) => ({ attr: `data-home="${i}"`, src: it.photos[0].thumb, a: it.title, b: it.photos.length > 1 ? countText(it.photos) : "", v: it.photos[0].video, clip: it.photos[0].video ? it.photos[0].src : "", s: it.sample }))
      : picks.map((p) => ({ attr: `data-feat="${esc(p.path)}"`, src: p.thumb, a: p.cat === p.item ? p.cat : p.item, b: p.cat === p.item ? "" : p.cat, v: p.video }));
    const n = tiles.length || 5;
    return `<div class="hero-work" aria-label="${esc(Site.content.work.title)}">
        <div class="hero-work-head"><b>${esc(Site.content.work.title)}</b><a href="#/work">See all projects <span class="arr">→</span></a></div>
        <div class="feats n${n}${n > 5 ? " many" : ""}${tiles.length && (tiles[0].clip || n === 5) ? " lead" : ""}">${tiles.length ? tiles.map((q) => `
          <a class="feat${q.s ? " sketch" : ""}" href="#/work" ${q.attr}>${q.clip ? `<video class="auto" src="${esc(Site.img(q.clip))}" poster="${esc(Site.img(q.src))}" muted loop playsinline preload="auto" aria-label="${esc(q.a)}"></video>` : `<img src="${esc(Site.img(q.src))}" alt="${esc(q.a)}">${q.v ? PLAY : ""}`}<span class="feat-cap"><b>${esc(q.a)}</b>${q.b ? `<i>${esc(q.b)}</i>` : ""}</span></a>`).join("") : Array(5).fill(`<a class="feat ph" href="#/work">${shopPh}</a>`).join("")}</div>
      </div>`;
  }

  function hero() {
    const h = Site.content.hero;
    const tags = String(h.tags || "").trim();
    return `<section class="hero" data-section="hero">
      <div class="hero-media" data-image="hero.image"><img src="${esc(Site.img(h.image))}" alt="" fetchpriority="high"></div>
      <div class="wrap hero-inner fade-in">
        <div class="hero-copy">
        ${t("hero.eyebrow", "div", "eyebrow")}
        <h1 data-edit="hero.title" style="white-space:pre-line">${esc(h.title)}</h1>
        ${t("hero.text", "p", "lead")}
        <div class="hero-actions">
          <a class="btn" href="#/order">${t("hero.button")} <span class="arr">→</span></a>
          <a class="btn ghost" href="#/shop">Shop ready-made pieces</a>
        </div>
        ${tags.length || Site.edit ? t("hero.tags", "div", "hero-tags") : ""}
        </div>
        ${heroWork()}
      </div>
    </section>`;
  }

  function categoryCard(c) {
    return `<a class="card" href="#/work/${enc(c.name)}" data-sort="categories" data-id="${esc(c.name)}">
      <div class="card-img">${c.cover ? `<img src="${esc(Site.img(c.cover))}" alt="" loading="lazy">` : `<div class="card-empty">Photos coming soon</div>`}</div>
      <div class="card-body"><h3>${esc(c.name)}</h3><span class="card-meta">${countText(c.items.flatMap((i) => i.photos))}</span></div>
    </a>`;
  }

  function itemCard(c, i) {
    return `<a class="card" href="#/work/${enc(c.name)}/${enc(i.name)}" data-sort="items" data-id="${esc(i.name)}">
      <div class="card-img">${i.cover ? `<img src="${esc(Site.img(i.cover))}" alt="" loading="lazy">` : `<div class="card-empty">Photos coming soon</div>`}</div>
      <div class="card-body"><h3>${esc(i.name)}</h3><span class="card-meta">${countText(i.photos)}</span></div>
    </a>`;
  }


  const sections = {
    carving: () => `<div class="wrap reveal"><div class="promo">
        <div>
          <span class="kicker">New · Try it now</span>
          ${t("carving.title", "h2")}
          ${t("carving.text", "p")}
          <ol class="promo-steps"><li><b>01</b>Upload a photo, or add text and shapes</li><li><b>02</b>Choose the size and wood</li><li><b>03</b>Turn the 3D preview, then send it to us</li></ol>
          <a class="btn" href="#/carving">Open the carving designer <span class="arr">→</span></a>
        </div>
        <div class="promo-art"><img src="images/sample-mountain.svg" alt="Mountain scene carved in wood" loading="lazy"></div>
      </div></div>`,
    instagram: () => {
      const s = Site.content.site;
      const handle = (s.instagram || "").replace(/^@/, "").trim();
      const url = `https://www.instagram.com/${enc(handle)}/`;
      const placeholder = !s.instagramFeed, IG = ["plane", "dovetails", "medallion", "woods", "slat", "catch-tray"];
      return `<div class="wrap reveal">
        <div class="section-head"><div><span class="kicker">@${esc(handle)}</span>${t("instagram.title", "h2")}</div>${t("instagram.text", "p")}</div>
        <div class="ig-grid" id="ig-grid">${placeholder ? IG.map((n) => `<a class="ig-tile" href="${url}" target="_blank" rel="noopener" aria-label="Instagram"><img src="images/sample-${n}.svg" alt="" loading="lazy"></a>`).join("") : ""}</div>
        ${handle ? `<p class="ig-follow"><a class="btn ghost" href="${url}" target="_blank" rel="noopener">Follow @${esc(handle)} on Instagram</a></p>` : ""}
      </div>`;
    },
    about: () => `<div class="wrap about-grid reveal">
        <div class="about-img" data-image="about.image"><img src="${esc(Site.img(Site.content.about.image))}" alt="" loading="lazy"></div>
        <div class="about-text"><span class="kicker">About</span>${t("about.title", "h2")}<div class="body" data-edit="about.text">${esc(Site.content.about.text)}</div></div>
      </div>`,
    process: () => `<div class="wrap reveal">
        <div class="section-head"><div><span class="kicker">Process</span>${t("process.title", "h2")}</div></div>
        <ol class="steps">${Site.content.process.steps.map((s, n) => `<li class="step" data-step="${n}"><div class="step-img"><img src="${esc(Site.img(s.image || `images/step-${n + 1}.svg`))}" alt="" loading="lazy" onerror="this.parentNode.remove()"></div>
          ${t(`process.steps.${n}.title`, "h3")}${t(`process.steps.${n}.text`, "p")}</li>`).join("")}</ol>
        ${slot("steps")}
      </div>`,
    quote: () => `<div class="wrap reveal"><div class="cta">
        <span class="kicker">Let's build it</span>
        ${t("quote.title", "h2")}
        ${t("quote.text", "p")}
        <div class="hero-actions"><a class="btn" href="#/order">Start a custom order <span class="arr">→</span></a><a class="btn ghost" href="#/shop">Visit the shop</a></div>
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
      ${photoCount(cat) ? "" : `<div class="empty-state">Photos of finished work are coming soon.</div>`}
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
          <img src="${esc(Site.img(p.thumb))}" ${p.w ? `width="${p.w}" height="${p.h}"` : ""} alt="${esc(item.name)}" loading="lazy">${p.video ? PLAY : ""}
        </figure>`).join("")}</div>
      ${item.photos.length ? "" : `<div class="empty-state">No photos here yet.</div>`}
      ${slot("item-tools")}
      <div class="page-cta"><a class="btn" href="#/order/${guessOrderCat(cat.name + " " + item.name)}/${enc(item.name)}">Order something like this <span class="arr">→</span></a></div>
      ${others.length ? `<div class="siblings"><h2>More ${esc(cat.name)}</h2><div class="cards">${others.map((i) => itemCard(cat, i).replace(/data-sort="items"/, "")).join("")}</div></div>` : ""}
    </div>`;
  }

  /* ---------- order page: pick a category, then a form made for it ---------- */
  const PICS = { furniture: "table", carving: "mountain", slat: "slat", sign: "house-number", handmade: "tray", repair: "refinish", other: "woods", "#/carving": "mountain", "#/design/slat": "slat", "#/design/sign": "house-number", "#/design/board": "cutting-board", "#/design/flatpack": "flatpack", "#/design/mantel": "mantel", "#/design/furniture": "drawing" };
  const cardPic = (k) => PICS[k] ? `<span class="oc-img"><img src="images/sample-${PICS[k]}.svg" alt="" loading="lazy" onerror="this.parentNode.remove()"></span>` : "";
  const ORDER_CATS = [
    { k: "furniture", title: "Furniture, cabinetry & built-ins", text: "Tables, desks, benches, shelving, kitchens, vanities, closets and built-ins.", icon: "M4 10h16M6 10v8M18 10v8M4 7h16v3H4z", link: "#/design/furniture", badge: "Get a drawing",
      fields: [["What is it?", "select", ["Dining table", "Coffee table", "Desk", "Bed", "Bench", "Shelving / bookcase", "Dresser", "Kitchen cabinets", "Bathroom vanity", "Closet", "Built-in / media wall", "Other"]], ["Size", "text", "e.g. 84″ W × 40″ D × 30″ H, or wall length and ceiling height"], ["Wood or color", "text", "Walnut, white oak, painted white, not sure…"], ["Style", "select", ["Not sure yet", "Modern / flat panel", "Shaker", "Traditional / raised panel", "Rustic", "Open shelving"]], ["Finish", "select", ["Not sure yet", "Natural oil / clear", "Stained", "Painted"]]] },
    { k: "carving", title: "Wood carvings", text: "Portraits, pets, places and logos. Use a photo, or build your own.", icon: "M4 18l5-6 4 4 3-3 4 5M4 4h16v16H4zM9 9h.01", design: "#/carving", fields: [["Size", "text", "e.g. 16″ × 12″"], ["Wood", "text", "Not sure is fine"]] },
    { k: "slat", title: "Slat walls", text: "Wavy or straight slat walls, cut to fit your room and TV.", icon: "M4 4v16M8 4v16M12 4v16M16 4v16M20 4v16", design: "#/design/slat", fields: [["Wall size", "text", "e.g. 120″ wide × 96″ high"], ["TV size", "text", "e.g. 65 inch, or none"], ["Wood or color", "text", "Not sure is fine"]] },
    { k: "sign", title: "Signs & engraving", text: "Business signs, house numbers, names, plaques and engraved gifts.", icon: "M3 7h18v9H3zM12 16v5M8 11h8", design: "#/design/sign",
      fields: [["Text to carve", "text", "Exactly as it should read"], ["Size", "text", "e.g. 24″ × 8″"], ["Where will it hang?", "select", ["Indoors", "Outdoors"]], ["Wood", "text", "Not sure is fine"]] },
    { k: "handmade", title: "Cutting boards & gifts", text: "Cutting boards, serving trays, boxes and personalized gifts.", icon: "M5 6h11a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H5zM19 10h2", design: "#/design/board",
      fields: [["Item", "select", ["Cutting board", "End-grain butcher block", "Serving tray / charcuterie board", "Box", "Other gift"]], ["Quantity", "number", "1"], ["Personalization", "text", "Names, initials, a date… (optional)"], ["Wood", "text", "Walnut, maple, cherry, mix…"]] },
    { k: "repair", title: "Repair & refinishing", text: "Fix, restore or refinish furniture you already own.", icon: "M14 6l4 4-9 9H5v-4zM13 7l4 4",
      fields: [["What needs work?", "text", "Broken leg, water marks, new finish…"], ["Piece & size", "text", "e.g. oak dining chair"]] },
    { k: "other", title: "Something else", text: "Have an idea that doesn't fit a box? Tell us about it.", icon: "M12 5v14M5 12h14",
      fields: [["Dimensions", "text", "Approximate is fine"], ["Wood", "text", "Not sure is fine"]] },
  ];
  const ORDER_ALIAS = { cabinetry: "furniture" };
  function guessOrderCat(name) {
    const n = name.toLowerCase();
    if (/cabinet|kitchen|vanit|built|closet/.test(n)) return "furniture";
    if (/carv|portrait|relief/.test(n)) return "carving";
    if (/sign|engrav|plaque/.test(n)) return "sign";
    if (/board|tray|gift|handmade|box/.test(n)) return "handmade";
    if (/repair|refinish|restor/.test(n)) return "repair";
    if (/table|desk|bed|bench|shelf|furniture|chair|dresser/.test(n)) return "furniture";
    return "other";
  }
  const icon = (d) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  function contactLines() {
    const s = Site.content.site;
    return `<div class="contact-lines">
      ${s.email ? `<span class="em">${esc(s.email)}</span>` : ""}
      ${s.phone ? `<a href="tel:${esc(s.phone.replace(/[^\d+]/g, ""))}">${esc(s.phone)}</a>` : ""}
      ${s.area ? `<span class="muted">${esc(s.area)}</span>` : ""}
    </div>`;
  }
  function orderIntro() {
    return `<span class="kicker">Order</span>
      <h1 data-edit="orderPage.title">${esc(Site.content.orderPage.title)}</h1>
      ${t("orderPage.text", "p")}`;
  }
  function orderPage(r) {
    const cat = ORDER_CATS.find((c) => c.k === (ORDER_ALIAS[r.cat] || r.cat));
    if (!cat) {
      return `<div class="page wrap fade-in">
        <div class="order-head">${orderIntro()}</div>
        <h2 class="order-q">What would you like made?</h2>
        <div class="order-cats">${ORDER_CATS.map((c) => c.design ? `
          <div class="order-cat hot">${cardPic(c.k)}
            <span class="oc-icon">${icon(c.icon)}</span>
            <span class="oc-title">${esc(c.title)} <em>Design it</em></span>
            <span class="oc-text">${esc(c.text)}</span>
            <span class="oc-links"><a class="btn small" href="${c.design}">${c.designLabel || "Design it in 3D →"}</a><a class="oc-alt" href="${c.alt || "#/order/" + c.k}">or just describe it</a></span>
          </div>` : `
          <a class="order-cat${c.link ? " hot" : ""}" href="${c.link || "#/order/" + c.k}">${cardPic(c.k)}
            <span class="oc-icon">${icon(c.icon)}</span>
            <span class="oc-title">${esc(c.title)}${c.link ? ` <em>${c.badge || "3D preview"}</em>` : ""}</span>
            <span class="oc-text">${esc(c.text)}</span>
            <span class="oc-go">${c.badge ? "Request a drawing" : c.link ? "Open the designer" : "Start"} →</span>
          </a>`).join("")}</div>
        <div class="order-contact">${contactLines()}</div>
      </div>`;
    }
    const field = ([label, type, opt]) => type === "select"
      ? `<label>${esc(label)}<select name="${esc(label)}">${opt.map((o) => `<option>${esc(o)}</option>`).join("")}</select></label>`
      : `<label>${esc(label)}<input name="${esc(label)}" type="${type}" ${type === "number" ? `min="1" value="${esc(opt)}"` : `placeholder="${esc(opt)}"`}></label>`;
    return `<div class="page wrap fade-in"><div class="split">
      <div class="intro">
        <nav class="crumbs"><a href="#/order">Custom order</a><span>/</span><span>${esc(cat.title)}</span></nav>
        <h1>${esc(cat.title)}</h1>
        <p>${esc(cat.text)} Add photos, sketches or inspiration pictures so we know exactly what you have in mind.</p>
        ${contactLines()}
        <div class="next-steps">
          <div><b>1</b><span>We read your request and look at your photos.</span></div>
          <div><b>2</b><span>We reply with questions, drawings or a price.</span></div>
          <div><b>3</b><span>Once you approve, we build it in our shop.</span></div>
        </div>
        <p style="margin-top:28px"><a class="btn ghost small" href="#/order">← Choose a different category</a></p>
      </div>
      <form class="form" id="order-form" novalidate>
        <input type="hidden" name="Project type" value="${esc(cat.title)}">
        ${r.like ? `<input type="hidden" name="Similar to" value="${esc(r.like)}"><div class="full like-note">Similar to <b>${esc(r.like)}</b> from our work</div>` : ""}
        <label>Name <span class="req">*</span><input name="Name" required autocomplete="name"></label>
        <label>Phone<input name="Phone" type="tel" autocomplete="tel"></label>
        <label>Email <span class="req">*</span><input name="email" type="email" required autocomplete="email"></label>
        <label>Town / city<input name="Location" autocomplete="address-level2"></label>
        ${cat.fields.map(field).join("")}
        <label>Budget<select name="Budget"><option>Not sure yet</option><option>Under $500</option><option>$500 – $2,000</option><option>$2,000 – $5,000</option><option>$5,000 – $15,000</option><option>$15,000+</option></select></label>
        <label>When do you need it?<input name="Timeline" placeholder="No rush / by a certain date"></label>
        <label class="full">Tell us about it <span class="req">*</span><textarea name="Details" required placeholder="What it's for, where it will go, style, anything that matters to you…"></textarea></label>
        <div class="full">
          <div class="fld" style="margin-bottom:8px">Photos, sketches or inspiration${cat.k === "repair" ? " (please add a few of the piece)" : " (optional)"}</div>
          <div class="drop" id="order-drop" role="button" tabindex="0"><b>Add pictures</b>: tap to choose, or drag them here<small>Up to 6 images. We'll shrink big phone photos automatically.</small></div>
          <div class="pbar order-pbar" id="order-pbar" hidden><i></i></div>
          <div class="thumbs" id="order-thumbs"></div>
        </div>
        <div class="full form-actions"><button class="btn" type="submit">Send request <span class="arr">→</span></button><span class="muted">This website sends it to us for you. We'll reply to the email you enter above.</span></div>
        <p class="form-note muted full" hidden></p>
      </form>
    </div></div>`;
  }

  /* ---------- work page: every photo, filtered by category ---------- */
  let workFilter = "All";
  function workPhotos() {
    const out = [];
    for (const c of Site.gallery.categories) for (const i of c.items) for (const p of i.photos) out.push({ ...p, cat: c.name, item: i.name, catKey: c.name, itemName: i.name, desc: [c.description, i.description].filter(Boolean).join(" ") });
    return out;
  }
  // the home page shows hand-picked favorites: list their file names under "featured" in content.json.
  // With nothing picked, it shows the first photo of each project.
  function featuredPhotos() {
    const all = workPhotos(), picks = (Site.content.featured || []).map((n) => all.find((p) => p.file === n || p.path === n)).filter(Boolean);
    if (picks.length) return picks.slice(0, 9);
    const seen = new Set(), out = [];
    for (const p of all) { const k = p.cat + "/" + p.item; if (!seen.has(k)) { seen.add(k); out.push(p); } }
    return out.slice(0, 5);
  }
  let workQuery = "";
  function workList() {
    const q = workQuery.trim().toLowerCase();
    return workPhotos().filter((p) => (workFilter === "All" || p.cat === workFilter) && (!q || [p.cat, p.item, p.desc, p.file].join(" ").toLowerCase().includes(q)));
  }
  function workResults() {
    const anyPhotos = Site.gallery.categories.some(photoCount), list = workList();
    if (!anyPhotos) {
      const q = workQuery.trim().toLowerCase(), cats = Site.gallery.categories.filter((c) => (workFilter === "All" || c.name === workFilter) && (!q || [c.name, ...c.items.map((i) => i.name)].join(" ").toLowerCase().includes(q)));
      return `${cats.length ? `<div class="cards">${cats.map(categoryCard).join("")}</div>` : ""}<div class="empty-state" style="margin-top:18px">${cats.length ? "Photos of finished projects are coming soon." : "No categories match that search."}</div>`;
    }
    if (!list.length) return `<div class="empty-state">No projects match “${esc(workQuery.trim())}”. Try another word, or pick a different category.</div>`;
    let n = 0; const groups = [];
    for (const p of list) { let g = groups[groups.length - 1]; if (!g || g.cat !== p.cat) groups.push((g = { cat: p.cat, photos: [] })); g.photos.push([p, n++]); }
    return groups.map((g) => `
      <section class="work-group">
        <h2><a href="#/work/${enc(g.cat)}">${esc(g.cat)}</a> <span class="cnt">${g.photos.length}</span></h2>
        <div class="photos work-grid">${g.photos.map(([p, i]) => `
          <figure class="photo" data-wn="${i}">
            <img src="${esc(Site.img(p.thumb))}" ${p.w ? `width="${p.w}" height="${p.h}"` : ""} alt="${esc(p.item)}" loading="lazy">${p.video ? PLAY : ""}
            <figcaption><span>${esc(p.cat === p.item ? p.cat : p.item)}</span>${p.cat === p.item ? "" : `<a href="#/work/${enc(p.cat)}/${enc(p.item)}">More →</a>`}</figcaption>
          </figure>`).join("")}</div>
      </section>`).join("");
  }
  function workPage() {
    const anyPhotos = Site.gallery.categories.some(photoCount);
    const cats = Site.gallery.categories.filter((c) => photoCount(c) || !anyPhotos);
    if (workFilter !== "All" && !cats.some((c) => c.name === workFilter)) workFilter = "All";
    return `<div class="page wrap fade-in">
      <span class="kicker">All projects</span>
      <h1 data-edit="work.title">${esc(Site.content.work.title)}</h1>
      ${t("work.text", "p", "desc")}
      <div class="work-bar">
        <label class="work-search">${icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4")}<input type="search" id="work-search" placeholder="Search projects: table, walnut, kitchen…" value="${esc(workQuery)}" autocomplete="off" aria-label="Search projects"></label>
        <div class="chips" role="tablist">${["All", ...cats.map((c) => c.name)].map((n) => `<button type="button" class="chip${n === workFilter ? " on" : ""}" data-wf="${esc(n)}">${esc(n)}${anyPhotos ? ` <span class="cnt">${n === "All" ? workPhotos().length : photoCount(Site.findCategory(n))}</span>` : ""}</button>`).join("")}</div>
      </div>
      <div id="work-results">${workResults()}</div>
      <div class="page-cta"><a class="btn" href="#/order">Start a custom order <span class="arr">→</span></a><a class="btn ghost" href="#/shop">Visit the shop</a></div>
    </div>`;
  }
  document.addEventListener("input", (e) => {
    if (e.target.id !== "work-search") return;
    workQuery = e.target.value; const box = document.getElementById("work-results"); if (box) box.innerHTML = workResults();
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-wf]");
    if (!b || Site.route.view !== "work") return;
    workFilter = b.dataset.wf; Site.render();
  });


  /* ---------- tools page: the designers plus a few handy shop calculators ---------- */
  const TOOL_LINKS = [
    ["#/carving", "Carving designer", "Upload a picture, add text and shapes, and see it as a 3D carving.", "M4 18l5-6 4 4 3-3 4 5M4 4h16v16H4zM9 9h.01"],
    ["#/design/slat", "Slat wall designer", "Shape a wavy slat wall around your TV and see it in 3D.", "M4 4v16M8 4v16M12 4v16M16 4v16M20 4v16"],
    ["#/design/mantel", "Fireplace mantel designer", "Get mantel designs made to fit your fireplace, with built-ins and paneling around it.", "M3 6h18M5 6v14M19 6v14M5 10h14M9 20v-6h6v6M3 20h18"],
    ["#/design/flatpack", "Flat pack furniture", "A catalog of chairs, tables, shelves and more. Pick one, set the size and order it.", "M4 7l8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4"],
    ["#/design/sign", "Sign designer", "Text, lettering, shape and wood for a carved sign.", "M3 7h18v9H3zM12 16v5M8 11h8"],
    ["#/design/board", "Cutting board designer", "Size, woods, pattern and engraving.", "M5 6h11a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H5zM19 10h2"],
    ["#/design/furniture", "Furniture & cabinetry drawing request", "Send a description and pictures, get a drawing back to approve.", "M4 10h16M6 10v8M18 10v8M4 7h16v3H4z"],
  ];
  const WOOD_GUIDE = [
    ["Walnut", "#6b4630", "Deep chocolate brown", "1,010", "Statement tables, desks, carvings"],
    ["Cherry", "#a1603b", "Warm red-brown that darkens with age", "950", "Furniture, boxes, carvings"],
    ["White oak", "#c6a275", "Light tan with strong grain", "1,350", "Tables, cabinets, outdoor signs"],
    ["Hard maple", "#e2c9a2", "Pale cream, very smooth", "1,450", "Cutting boards, worktops, drawers"],
    ["Ash", "#d8c3a0", "Light with bold, open grain", "1,320", "Chairs, benches, painted or stained work"],
  ];
  function toolsPage() {
    return `<div class="page wrap fade-in">
      <span class="kicker">Tools</span>
      <h1>Design and planning tools</h1>
      <p class="desc">Design a piece in 3D, or use the quick calculators to plan a project before you order.</p>
      <h2 class="order-q">Design in 3D</h2>
      <div class="order-cats">${TOOL_LINKS.map(([href, title, text, ic]) => `<a class="order-cat hot" href="${href}">${cardPic(href)}<span class="oc-icon">${icon(ic)}</span><span class="oc-title">${esc(title)}</span><span class="oc-text">${esc(text)}</span></a>`).join("")}</div>
      <h2 class="order-q" style="margin-top:44px">Quick calculators</h2>
      <div class="tools-grid">
        <section class="tool-card" id="tool-table">
          <h3>What size table do I need?</h3>
          <div class="row2"><label class="fld">People to seat<input id="tt-seats" type="number" min="2" max="16" step="1" value="6"></label>
          <label class="fld">Shape<select id="tt-shape"><option value="rect">Rectangle</option><option value="round">Round</option></select></label></div>
          <div class="summary" id="tt-out"></div>
          <p class="tool-note">Based on about 24″ of table edge per person and 36″ of walking room around the table.</p>
          <a class="oc-alt" href="#/design/furniture">Build this table in 3D →</a>
        </section>
        <section class="tool-card" id="tool-bf">
          <h3>Board foot calculator</h3>
          <div class="row3"><label class="fld">Thickness (in)<input id="bf-t" type="number" min="0.25" step="0.25" value="1"></label><label class="fld">Width (in)<input id="bf-w" type="number" min="1" step="0.5" value="8"></label><label class="fld">Length (ft)<input id="bf-l" type="number" min="1" step="0.5" value="8"></label></div>
          <div class="row3"><label class="fld">Boards<input id="bf-n" type="number" min="1" step="1" value="4"></label><label class="fld">Extra for waste (%)<input id="bf-x" type="number" min="0" max="100" step="5" value="15"></label><label class="fld">Price per bd ft ($)<input id="bf-p" type="number" min="0" step="0.25" placeholder="optional"></label></div>
          <div class="summary" id="bf-out"></div>
          <p class="tool-note">One board foot is a piece 1″ thick, 12″ wide and 12″ long.</p>
        </section>
        <section class="tool-card wide" id="tool-wood">
          <h3>Which wood should I pick?</h3>
          <div class="wood-table">${WOOD_GUIDE.map(([n, c, look, janka, use]) => `<div class="wood-row"><span class="wood-chip" style="background:${c} url(images/wood-${n.split(" ").pop().toLowerCase()}.jpg) center / cover"></span><b>${n}</b><span>${look}</span><span class="wood-hard"><i style="width:${Math.round(parseInt(janka.replace(",", "")) / 1450 * 100)}%"></i><em>${janka}</em></span><span>${use}</span></div>`).join("")}</div>
          <p class="tool-note">The bar shows hardness (Janka, in pounds-force). Higher means it resists dents better. Every board is different, so colors vary.</p>
        </section>
      </div>
      <div class="page-cta"><a class="btn" href="#/order">Start a custom order <span class="arr">→</span></a></div>
    </div>`;
  }
  function wireTools() {
    const $ = (id) => document.getElementById(id), row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    const ft = (inches) => { const f = Math.floor(inches / 12), i = Math.round(inches - f * 12); return i === 12 ? `${f + 1}′` : i ? `${f}′ ${i}″` : `${f}′`; };
    const table = () => {
      const n = Math.min(16, Math.max(2, parseInt($("tt-seats").value) || 2)), round = $("tt-shape").value === "round";
      if (round) { const d = Math.max(36, Math.ceil(n * 24 / Math.PI / 6) * 6); $("tt-out").innerHTML = row("Table", `about ${d}″ across`) + row("Room needed", `at least ${ft(d + 72)} × ${ft(d + 72)}`) + (n > 8 ? row("Tip", "Over 8 people, a rectangle usually fits a room better") : ""); }
      else { const sides = Math.ceil((n - 2) / 2), L = Math.max(36, sides * 24), W = n <= 4 ? 36 : n <= 8 ? 40 : 44; $("tt-out").innerHTML = row("Table", `about ${L}″ long × ${W}″ wide`) + row("Seating", `${sides} on each side, 1 at each end`) + row("Room needed", `at least ${ft(L + 72)} × ${ft(W + 72)}`); }
    };
    const bf = () => {
      const v = (id) => parseFloat($(id).value) || 0, each = v("bf-t") * v("bf-w") * v("bf-l") / 12, total = each * Math.max(1, v("bf-n")), buy = total * (1 + v("bf-x") / 100), p = v("bf-p");
      $("bf-out").innerHTML = row("Each board", each.toFixed(2) + " bd ft") + row("All boards", total.toFixed(1) + " bd ft") + row("To buy, with extra", buy.toFixed(1) + " bd ft") + (p ? row("Lumber cost", "$" + (buy * p).toFixed(2)) : "");
    };
    if (!$("tt-seats")) return;
    for (const id of ["tt-seats", "tt-shape"]) $(id).addEventListener("input", table);
    for (const id of ["bf-t", "bf-w", "bf-l", "bf-n", "bf-x", "bf-p"]) $(id).addEventListener("input", bf);
    table(); bf();
  }

  /* ---------- shop: ready-made pieces with set sizes (edited in edit mode, stored in content.json) ---------- */
  const money = (v) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return isFinite(n) && n > 0 ? n : 0; };
  const fmtMoney = (n) => "$" + (Math.round(n * 100) % 100 ? n.toFixed(2) : Math.round(n));
  Site.findProduct = (id) => Site.content.shop.products.find((p) => p.id === id);
  function productFrom(p) {   // lowest total across the option groups, or 0 when no prices are set
    const groups = (p.options || []).map((o) => o.choices.map((c) => money(c.price)));
    if (!groups.some((g) => g.some(Boolean))) return 0;
    return groups.reduce((sum, g) => sum + Math.min(...g), 0);
  }
  const shopPh = `<div class="shop-ph">${icon("M4 18l5-6 4 4 3-3 4 5M4 4h16v16H4zM9 9h.01")}<span>Photo coming soon</span></div>`;
  function shopPage() {
    const sh = Site.content.shop, list = sh.products;
    return `<div class="page wrap fade-in">
      <span class="kicker">Shop</span>
      <h1 data-edit="shop.title">${esc(sh.title)}</h1>
      <p class="desc" data-edit="shop.intro">${esc(sh.intro)}</p>
      ${list.length ? `<div class="shop-grid" id="shop-grid">${list.map((p) => { const from = productFrom(p); return `
        <a class="shop-card" href="#/shop/${enc(p.id)}" data-id="${esc(p.id)}">
          <div class="shop-img">${p.image ? `<img src="${esc(Site.img(p.image))}" alt="" loading="lazy">` : shopPh}</div>
          <div class="shop-body"><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p>
            <span class="shop-price">${from ? "From " + fmtMoney(from) : (p.options || []).map((o) => `${o.choices.length} ${o.name.toLowerCase()}${o.choices.length > 1 && !/s$/i.test(o.name) ? "s" : ""}`).slice(0, 2).join(" · ")}</span></div>
        </a>`; }).join("")}</div>` : `<div class="empty-state">${Site.edit ? "No products yet. Use “Add a product” below." : "New pieces are coming soon."}</div>`}
      <div class="page-cta"><p class="muted" style="margin:0 0 14px">Want something made just for you?</p><a class="btn ghost" href="#/order">Start a custom order <span class="arr">→</span></a></div>
    </div>`;
  }
  function productPage(r) {
    const i = Site.content.shop.products.findIndex((p) => p.id === r.id), p = Site.content.shop.products[i];
    if (!p) return `<div class="page wrap"><div class="empty-state">That piece isn't in the shop anymore. <a href="#/shop">See the shop</a>.</div></div>`;
    return `<div class="page wrap fade-in">
      <nav class="crumbs"><a href="#/shop">Shop</a><span>/</span><span>${esc(p.name)}</span></nav>
      <div class="product">
        <div class="product-img" id="product-img">${p.image ? `<img src="${esc(Site.img(p.image))}" alt="">` : shopPh}</div>
        <div class="product-info">
          <div><h1 data-edit="shop.products.${i}.name">${esc(p.name)}</h1><p class="desc" style="margin-top:12px" data-edit="shop.products.${i}.text">${esc(p.text)}</p></div>
          <div id="product-options" style="display:grid;gap:18px"></div>
          <div class="opt-group"><b>How many?</b><div class="stepper" style="width:max-content"><button type="button" id="pq-minus" aria-label="One fewer">−</button><input id="pq" type="number" inputmode="numeric" min="1" max="50" value="1" aria-label="Quantity"><button type="button" id="pq-plus" aria-label="One more">+</button></div></div>
          <div class="product-total"><span id="product-pick"></span><b id="product-price"></b></div>
          <form id="product-form" novalidate style="display:grid;gap:12px">
            <label class="fld">Engraving or special requests (optional)<textarea name="notes" placeholder="Names, a date, a logo, gift wrap, deadline…"></textarea></label>
            <div class="row2"><label class="fld">Name *<input name="name" autocomplete="name" required></label><label class="fld">Phone<input name="phone" type="tel" autocomplete="tel"></label></div>
            <label class="fld">Email *<input name="email" type="email" autocomplete="email" required></label>
            <button class="btn" type="submit">Request this piece <span class="arr">→</span></button>
            <p class="form-note muted" id="product-note" style="font-size:13px">No payment is taken here. We'll email you to confirm the details, price and timing.</p>
          </form>
        </div>
      </div>
    </div>`;
  }
  function wireProduct(r) {
    const p = Site.findProduct(r.id), box = document.getElementById("product-options"); if (!p || !box) return;
    const pick = (p.options || []).map(() => 0), q = document.getElementById("pq");
    const qty = () => Math.min(50, Math.max(1, parseInt(q.value) || 1));
    const draw = () => {
      box.innerHTML = (p.options || []).map((o, gi) => `<div class="opt-group"><b>${esc(o.name)}</b><div class="chips">${o.choices.map((c, ci) => `<button type="button" class="chip${pick[gi] === ci ? " on" : ""}" data-g="${gi}" data-c="${ci}">${esc(c.label)}${money(c.price) ? ` · ${fmtMoney(money(c.price))}` : ""}</button>`).join("")}</div></div>`).join("");
      box.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { pick[+b.dataset.g] = +b.dataset.c; draw(); }));
      const chosen = (p.options || []).map((o, gi) => o.choices[pick[gi]]).filter(Boolean), each = chosen.reduce((n, c) => n + money(c.price), 0);
      document.getElementById("product-pick").textContent = [chosen.map((c) => c.label).join(" · "), qty() > 1 ? "× " + qty() : ""].filter(Boolean).join("  ");
      document.getElementById("product-price").textContent = each ? fmtMoney(each * qty()) : "Price on request";
    };
    Site.redrawProduct = draw;
    document.getElementById("pq-minus").addEventListener("click", () => { q.value = Math.max(1, qty() - 1); draw(); });
    document.getElementById("pq-plus").addEventListener("click", () => { q.value = Math.min(50, qty() + 1); draw(); });
    q.addEventListener("input", draw);
    draw();
    const form = document.getElementById("product-form"), note = document.getElementById("product-note");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form)), say = (m) => { note.textContent = m; note.classList.add("err"); };
      if (!f.name.trim()) { form.name.focus(); return say("Please add your name."); }
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) { form.email.focus(); return say("Please add an email address so we can reply."); }
      const chosen = (p.options || []).map((o, gi) => [o.name, o.choices[pick[gi]]]).filter(([, c]) => c), each = chosen.reduce((n, [, c]) => n + money(c.price), 0);
      const btn = form.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Sending…"; Site.loading(true);
      try {
        Site.sendOrder({ subject: `Shop order: ${p.name} (${chosen.map(([, c]) => c.label).join(", ")}) from ${f.name.trim()}`, thanks: "shop",
          fields: { "Project type": "Shop order", Product: p.name, ...Object.fromEntries(chosen.map(([n, c]) => [n, c.label + (money(c.price) ? ` (${fmtMoney(money(c.price))})` : "")])), Quantity: String(qty()), "Listed price": each ? fmtMoney(each * qty()) : "Not listed", Name: f.name.trim(), email: f.email.trim(), Phone: f.phone.trim(), "Engraving / requests": f.notes.trim() } });
      } catch (err) { btn.disabled = false; btn.innerHTML = 'Request this piece <span class="arr">→</span>'; say(err.message); }
      Site.loading(false);
    });
  }

  /* ---------- plans: a placeholder until plans are ready (add them under "plans" in content.json) ---------- */
  function plansPage() {
    const pl = Site.content.plans;
    const card = (p, paid) => `<${p.link ? `a href="${esc(p.link)}"` : "div"} class="shop-card">
        <div class="shop-img">${p.image ? `<img src="${esc(Site.img(p.image))}" alt="" loading="lazy">` : shopPh}</div>
        <div class="shop-body"><h3>${esc(p.name)}</h3><p>${esc(p.text || "")}</p><span class="shop-price">${paid ? (money(p.price) ? fmtMoney(money(p.price)) : "Price coming soon") : "Free"}</span></div>
      </${p.link ? "a" : "div"}>`;
    const SOON = ["step-stool", "planter", "wall-shelf", "desk", "bookcase", "coffee-table"];
    const soon = (paid) => [0, 1, 2].map((n) => `<div class="shop-card soon"><div class="shop-img"><img src="images/sample-${SOON[n + (paid ? 3 : 0)]}.svg" alt="" loading="lazy"></div><div class="shop-body"><h3>${paid ? "Detailed plan" : "Free plan"}</h3><p>${paid ? "Full drawings, cut list and step-by-step instructions." : "A simple project to download and build."}</p><span class="shop-price">${paid ? "Coming soon" : "Free · coming soon"}</span></div></div>`).join("");
    return `<div class="page wrap fade-in">
      <span class="kicker">Plans</span>
      <h1>${esc(pl.title)}</h1>
      <p class="desc">${esc(pl.intro)}</p>
      <h2 class="order-q">Free plans</h2>
      <div class="shop-grid">${pl.free.length ? pl.free.map((p) => card(p, false)).join("") : soon(false)}</div>
      <h2 class="order-q" style="margin-top:44px">Plans to buy</h2>
      <div class="shop-grid">${pl.paid.length ? pl.paid.map((p) => card(p, true)).join("") : soon(true)}</div>
      <div class="page-cta"><p class="muted" style="margin:0 0 14px">Looking for a plan for something specific?</p><a class="btn ghost" href="#/order/other">Tell us what you'd like <span class="arr">→</span></a></div>
    </div>`;
  }

  function thanksPage(r) {
    const j = Site.outbox;
    if (j && j.state !== "sent") {
      const bad = j.state === "failed";
      return `<div class="wrap thanks fade-in" aria-live="polite">
      <div class="tick${bad ? " bad" : ""}">${bad ? "!" : '<div class="spin" style="margin:0"></div>'}</div>
      <h1>${bad ? "It didn't go through yet." : "Sending your request…"}</h1>
      <p>${bad ? "Our email service isn't answering. Your request is still here, so keep this page open and try again. If it keeps happening, send it to us by email instead." : j.state === "slow" ? "Still going. This can take up to two minutes, so please keep this page open." : "This can take a moment. You can look around the site while it sends, just keep it open."}</p>
      <div class="hero-actions" style="justify-content:center">${bad ? `<button type="button" class="btn" data-resend>Try again</button>${j.args.files.length ? `<button type="button" class="btn ghost" data-savefiles>1. Save my files</button>` : ""}<a class="btn ghost" href="${esc(mailLink(j.args))}">${j.args.files.length ? "2. Email it and attach them" : "Email it instead"}</a>` : `<a class="btn ghost" href="#/work">See our work while you wait</a>`}</div>${bad && Site.content.site.phone ? `<p class="muted">Or call or text us: <a href="tel:${esc(Site.content.site.phone.replace(/[^\d+]/g, ""))}">${esc(Site.content.site.phone)}</a></p>` : ""}
    </div>`;
    }
    return `<div class="wrap thanks fade-in">
      <div class="tick">✓</div>
      <h1>Thanks, we got it.</h1>
      <p>${r.what === "carving" ? "Your carving design is on its way to us." : r.what === "sign" ? "Your sign design is on its way to us." : r.what === "slat-wall" ? "Your slat wall design is on its way to us." : r.what === "mantel" ? "Your fireplace design is on its way to us." : r.what === "flat-pack" ? "Your flat pack order is on its way to us." : r.what === "cutting-board" ? "Your cutting board design is on its way to us." : r.what === "shop" ? "Your order request is on its way to us. We'll email you to confirm the details and price." : r.what === "drawing" ? "Your request is on its way to us. We'll email you a drawing to review before anything is built." : r.what === "furniture" || r.what === "cabinetry" ? "Your concept is on its way to us." : "Your request is on its way to us."} We'll get back to you within two business days, usually sooner.</p>
      <p class="muted">Haven't heard from us by then? ${Site.content.site.email ? `Our email is <b>${esc(Site.content.site.email)}</b>` : ""}${Site.content.site.phone ? `, or call <a href="tel:${esc(Site.content.site.phone.replace(/[^\d+]/g, ""))}">${esc(Site.content.site.phone)}</a>` : ""}.</p>
      <div class="hero-actions" style="justify-content:center"><a class="btn" href="#/work">See our work</a><a class="btn ghost" href="#/">Back to home</a></div>
    </div>`;
  }

  /* ---------- carving page (the designer itself lives in assets/carve.js) ---------- */
  function carvingPage() {
    return `<div class="page wrap fade-in">
      <span class="kicker">Picture, text or shapes → 3D carving</span>
      <h1 data-edit="carvePage.title">${esc(Site.content.carvePage.title)}</h1>
      ${t("carvePage.text", "p", "desc")}
      <div id="carve-app"><div class="viewer"><div class="viewer-empty"><div><div class="spin"></div>Loading the designer…</div></div></div></div>
    </div>`;
  }

  const DESIGN_PAGES = {
    slat: { kicker: "Design your slat wall", title: "Slat wall designer", slats: true, text: "Set your wall size, add a TV or anything else that's there if you need to, then shape the slats into waves, ripples or your own curve, or import a 3D model for them to follow. When it looks right, send it to us for a price." },
    sign: { kicker: "Design your sign", title: "Sign & engraving designer", text: "Set the size, type your text, pick the lettering and wood, and see your sign in 3D. Add a logo, or import a photo of a sign you like and change it. When it looks right, send it to us for a price." },
    furniture: { kicker: "Furniture, cabinetry & built-ins", title: "Request a drawing", concept: true, text: "Tell us what you want and add reference pictures and photos of the space it's going in. We'll draw it up and email you a drawing to review. Nothing is built until you approve it." },
    cabinet: { kicker: "Furniture, cabinetry & built-ins", title: "Request a drawing", concept: true, text: "Tell us what you want and add reference pictures and photos of the space it's going in. We'll draw it up and email you a drawing to review. Nothing is built until you approve it." },
    flatpack: { kicker: "Flat pack furniture", title: "Flat pack furniture", flat: true, text: "Pick a piece, change the size and wood, and see it in 3D. Every part is cut from flat sheets, so it ships flat and goes together with slots, tabs and a few bolts." },
    mantel: { kicker: "Design your fireplace", title: "Fireplace mantel designer", mantel: true, text: "Enter your fireplace size and get mantel designs made to fit it, with bookcases, cabinets and paneling around it. Change anything you like, then send it to us for a price." },
    board: { kicker: "Design your board", title: "Cutting board designer", text: "Pick the size, shape and woods, add a juice groove or an engraving, and see your board in 3D. When it looks right, send it to us for a price." },
  };
  function designPage(r) {
    const d = DESIGN_PAGES[r.kind];
    return `<div class="page wrap fade-in">
      <nav class="crumbs"><a href="#/order">Custom order</a><span>/</span><span>${esc(d.title)}</span></nav>
      <span class="kicker">${esc(d.kicker)}</span>
      <h1>${esc(d.title)}</h1>
      <p class="desc">${esc(d.text)}</p>
      <div id="design-app" data-kind="${r.kind}"><div class="viewer"><div class="viewer-empty"><div><div class="spin"></div>Loading the designer…</div></div></div></div>
    </div>`;
  }
  function mountDesigner(kind, item, code) {
    const d = DESIGN_PAGES[kind];
    if (d.flat) return openTool("design-app", "flatpack.js", (el) => window.FlatPack.mount(el, item, code));
    if (d.mantel) return openTool("design-app", "mantel.js", (el) => window.Mantel.mount(el, item));
    if (d.slats) return openTool("design-app", "slats.js", (el) => window.Slats.mount(el));
    if (d.concept) return openTool("design-app", "concept.js", (el) => window.Concept.mount(el, kind), false);
    return openTool("design-app", "designers.js", (el) => window.Designers.mount(el, kind));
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
    return s.email ? `https://formsubmit.co/${s.email.trim()}` : "";
  };
  Site.shrinkImage = async function (file, max = 1600, quality = 0.8) {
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
  function previewNote() {      // the preview can't send email: say so where it can't be missed
    let d = document.getElementById("pv-note"); if (!d) { d = document.createElement("div"); d.id = "pv-note"; d.setAttribute("role", "alert"); document.body.appendChild(d); }
    d.innerHTML = `<b>Not sent. This is only the preview.</b><span>To send a real request, use the live site:</span><a class="btn small" href="https://amarioworks.github.io/${esc(location.hash)}" target="_blank" rel="noopener">Open the live site</a><button type="button" aria-label="Close">✕</button>`;
    d.querySelector("button").addEventListener("click", () => d.remove());
  }
  Site.pack = async function (files) {      // a normal .zip, so big files send quickly
    const crcT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), parts = [], dir = []; let at = 0; const num = (...f) => { const o = []; for (const [v, n] of f) for (let i = 0; i < n; i++) o.push(Math.floor(v / 2 ** (8 * i)) & 255); return new Uint8Array(o); }, d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, day = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    for (const f of files) {
      const raw = new Uint8Array(await f.blob.arrayBuffer()), z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()), name = new TextEncoder().encode(f.name); let c = 0xffffffff; for (let i = 0; i < raw.length; i++) c = crcT[(c ^ raw[i]) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0;
      const info = [[20, 2], [0, 2], [8, 2], [time, 2], [day, 2], [c, 4], [z.length, 4], [raw.length, 4], [name.length, 2], [0, 2]]; parts.push(num([0x04034b50, 4], ...info), name, z); dir.push(num([0x02014b50, 4], [20, 2], ...info, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name); at += 30 + name.length + z.length;
    }
    const size = dir.reduce((a, x) => a + x.length, 0); return new Blob([...parts, ...dir, num([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])], { type: "application/zip" });
  };
  const byGmail = (u) => /^https:\/\/script\.google\.com\//.test(u);
  Site.sendOrder = function ({ subject, fields, files = [], thanks = "" }) {
    const own = Site.orderEndpoint(), mail = (Site.content.site.email || "").trim(), endpoint = byGmail(own) ? (mail ? `https://formsubmit.co/${mail}` : "") : own;      // our own Gmail sender first when it is set up, the form service behind it
    if (!endpoint && !own) throw new Error("No email address is set for this website yet.");
    if (window.__SITE_DATA__) { previewNote(); throw new Error("Not sent: this is only the preview. Use the live site to send."); }
    if (Site.edit) throw new Error("Sending is turned off while editing. Open the site without ?edit to test it.");
    const total = files.reduce((n, f) => n + f.blob.size, 0);
    if (total > Site.MAX_ATTACH) throw new Error(`The attachments are too big to email (${(total / 1048576).toFixed(1)} MB). Remove a picture or two and try again.`);
    if (files.length && typeof DataTransfer === "undefined") throw new Error("This browser can't attach files. Please email us the pictures instead.");
    if (Site.outbox && (Site.outbox.state === "sending" || Site.outbox.state === "slow")) throw new Error("Your last request is still sending. Please wait a moment and try again.");
    const form = document.createElement("form");
    form.method = "POST"; form.action = endpoint; form.enctype = "multipart/form-data"; form.hidden = true; form.acceptCharset = "UTF-8";
    const add = (name, value) => { const i = document.createElement("input"); i.type = "hidden"; i.name = name; i.value = value; form.appendChild(i); };
    add("_subject", subject);
    add("_template", "table");
    add("_captcha", "false");
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7), page = "#/thanks/" + (thanks || "order"), next = location.origin + location.pathname.replace(/[^/]*$/, "");
    add("_next", `${next}sent.html?k=${id}`);
    for (const [k, v] of Object.entries(fields)) if (v != null && String(v).trim() !== "") add(k, String(v));
    if (fields.email) add("_replyto", fields.email);
    files.forEach((f, n) => {
      const inp = document.createElement("input"); inp.type = "file"; inp.name = `attachment${n + 1}`;
      const dt = new DataTransfer(); dt.items.add(new File([f.blob], f.name, { type: f.blob.type || "application/octet-stream" }));
      inp.files = dt.files; form.appendChild(inp);
    });
    // Send in the background, in a frame nobody sees, so the customer isn't stuck waiting. The email service opens our own
    // sent.html when it is done, and only then do we say it arrived.
    const box = document.createElement("iframe"); box.name = "aw-send-" + id; box.title = "Sending"; box.setAttribute("aria-hidden", "true"); box.tabIndex = -1; box.className = "send-frame";
    const job = (Site.outbox = { id, page, state: "sending", args: { subject, fields, files, thanks } }); let odd = 0;
    const slow = setTimeout(() => set("slow"), 15000); let late = 0;
    const stop = () => { clearTimeout(slow); clearTimeout(late); clearTimeout(odd); window.removeEventListener("message", hear); };
    const set = (st) => { if (job.state === "sent" || job.state === st || (job.state === "failed" && st !== "sent")) return; job.state = st; if (st === "sent") { stop(); setTimeout(() => { box.remove(); form.remove(); }, 0); } showOutbox(); };
    const hear = (e) => { if (e.origin === location.origin && e.data && e.data.awSent === id) set("sent"); };
    window.addEventListener("message", hear);
    box.addEventListener("load", () => { let at = null; try { at = box.contentWindow.location.href; } catch (err) { /* the email service's own page */ } if (at && !/^https?:/.test(at)) return; clearTimeout(odd); odd = setTimeout(() => { job.shown = true; set("failed"); }, 12000); });      // it answered with a page of its own, such as a robot check: the retry has to show it
    job.open = () => { stop(); form.target = "_self"; form.querySelector('[name="_next"]').value = location.origin + location.pathname + page; Site.outbox = null; form.submit(); };
    const service = () => { if (job.state === "sent") return; if (!endpoint) return set("failed"); late = setTimeout(() => set("failed"), 100000); document.body.append(box, form); form.target = box.name; form.submit(); };
    if (byGmail(own)) viaGmail(own, job.args).then((ok) => (ok ? set("sent") : service())); else service();
    location.hash = page; showOutbox();
  };
  async function viaGmail(url, { subject, fields, files }) {      // our own sender: a small script in the shop's Google account that emails the request, and answers when it has
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 90000);
    try {
      const b64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = no; r.readAsDataURL(b); });
      const body = JSON.stringify({ from: "amarioworks", subject, replyTo: fields.email || "", fields: Object.entries(fields).filter(([, v]) => v != null && String(v).trim() !== "").map(([k, v]) => [k, String(v)]), files: await Promise.all(files.map(async (f) => ({ name: f.name, type: f.blob.type || "application/octet-stream", data: await b64(f.blob) }))) });
      const r = await fetch(url, { method: "POST", body, signal: stop.signal, redirect: "follow" }); return !!(await r.json()).ok;
    } catch { return false; } finally { clearTimeout(t); }
  }
  function mailLink({ subject, fields, files }) {      // the same request as an ordinary email, for when nothing else works
    let text = Object.entries(fields).filter(([k, v]) => v != null && String(v).trim() !== "" && !/^(3D files?|How it hangs|Files attached)$/.test(k)).map(([k, v]) => `${k}: ${String(v).slice(0, 220)}`).join("\n"); if (text.length > 1400) text = text.slice(0, 1400) + "…";
    return `mailto:${(Site.content.site.email || "").trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent((files.length ? "(Please attach the saved file amarioworks-request.zip)\n\n" : "") + text)}`;
  }
  async function saveFiles(files) { const b = files.length === 1 || typeof CompressionStream === "undefined" ? files : [{ blob: await Site.pack(files), name: "amarioworks-request.zip" }]; for (const f of b) { const a = document.createElement("a"), u = URL.createObjectURL(f.blob); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); } }
  // as soon as someone starts on their contact details, open the line to the email service and fetch the 3D file writer
  document.addEventListener("focusin", (e) => { const i = e.target; if (window.__SITE_DATA__ || !i.matches || !i.matches('input[type="email"], input[autocomplete="name"], input[autocomplete="tel"]')) return;
    const n = Date.now(); if (n - (Site.warmed || 0) > 8000) { Site.warmed = n; document.querySelectorAll("link[data-warm]").forEach((l) => l.remove()); const l = document.createElement("link"); l.rel = "preconnect"; l.href = "https://formsubmit.co"; l.dataset.warm = "1"; document.head.appendChild(l); }
    if (/^#\/(design|carving)/.test(location.hash)) { loadScript("step.js").catch(() => null); } });
  // tell the customer how it's going: on the thank-you page, or in a small note if they moved on
  function showOutbox() {
    const j = Site.outbox, old = document.getElementById("send-note"); if (old) old.remove(); if (!j) return;
    if (parseRoute().view === "thanks") { if (Site.route && Site.route.view === "thanks") { const y = scrollY; Site.render(); window.scrollTo({ top: y, left: 0, behavior: "instant" }); } return; }
    const d = document.createElement("div"); d.id = "send-note"; d.setAttribute("role", "status");
    d.innerHTML = j.state === "sent" ? "<b>✓ Sent. Thank you!</b>" : j.state === "failed" ? `<b>Your request didn't go through yet.</b><a class="btn small" href="${j.page}">Finish sending</a>` : `<div class="spin"></div><b>Sending your request… keep the site open.</b>`;
    document.body.appendChild(d); if (j.state === "sent") setTimeout(() => d.remove(), 6000);
  }
  document.addEventListener("click", (e) => {
    const j = Site.outbox, again = e.target.closest("[data-resend]"), save = e.target.closest("[data-savefiles]"); if (!j || !j.args) return;
    if (again && j.state === "failed" && j.shown && !byGmail(Site.orderEndpoint())) { again.disabled = true; j.open(); } else if (again && j.state === "failed") { Site.outbox = null; document.querySelectorAll(".send-frame").forEach((f) => f.remove()); Site.sendOrder(j.args); } else if (save) saveFiles(j.args.files).catch(() => null);
  });
  window.addEventListener("hashchange", () => { const j = Site.outbox; if (j && j.state === "sent") { if (parseRoute().view !== "thanks") Site.outbox = null; } else if (j && parseRoute().view !== "thanks") setTimeout(showOutbox, 0); else { const n = document.getElementById("send-note"); if (n) n.remove(); } });
  window.addEventListener("beforeunload", (e) => { const j = Site.outbox; if (j && (j.state === "sending" || j.state === "slow")) { e.preventDefault(); e.returnValue = ""; } });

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
      const bar = form.querySelector("#order-pbar"), label = drop.innerHTML;
      if (files.length) bar.hidden = false;
      for (const [i, f] of files.entries()) {
        if (pics.length >= 6) { showNote("Up to 6 pictures. Remove one to add another."); break; }
        drop.innerHTML = `<b>Adding picture ${i + 1} of ${files.length}…</b>`;
        bar.firstElementChild.style.width = Math.round(i / files.length * 100 + 8) + "%";
        try {
          const { blob } = await Site.shrinkImage(f);
          pics.push({ blob, name: `reference-${pics.length + 1}.jpg`, url: URL.createObjectURL(blob) });
        } catch (err) { showNote(err.message || `Couldn't read ${f.name}`, true); }
        bar.firstElementChild.style.width = Math.round((i + 1) / files.length * 100) + "%";
        drawThumbs();
      }
      drop.innerHTML = label;
      setTimeout(() => { bar.hidden = true; bar.firstElementChild.style.width = "0"; }, 400);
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
        btn.disabled = true; btn.textContent = "Sending…"; Site.loading(true);
        Site.sendOrder({
          subject: `New order request: ${fields["Project type"]} from ${fields.Name}`,
          fields, files: pics.map((p) => ({ blob: p.blob, name: p.name })),
        }); Site.loading(false);
      } catch (err) {
        btn.disabled = false; btn.innerHTML = 'Send request <span class="arr">→</span>'; Site.loading(false);
        showNote(err.message, true);
      }
    });
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#theme-toggle")) return;
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("aw-theme", next); } catch (err) { /* private mode: the choice just won't be remembered */ }
    window.dispatchEvent(new Event("themechange"));
  });
  Site.stageColor = () => getComputedStyle(document.documentElement).getPropertyValue("--stage-2").trim() || "#e4dfd7";
  // Number boxes: every slider in the designers is shown as a box to type in, with its unit. The slider stays in the page,
  // hidden, and does the work, so whatever listens to it keeps listening.
  // settings most people never touch sit in a fold-out that remembers whether it was open
  const unfolded = new Set();
  Site.more = (key, label, html, open) => `<details class="more" data-more="${key}"${open || unfolded.has(key) ? " open" : ""}><summary>${label}</summary><div class="more-in">${html}</div></details>`;
  document.addEventListener("toggle", (e) => { const k = e.target.dataset && e.target.dataset.more; if (k && e.target.isConnected) unfolded[e.target.open ? "add" : "delete"](k); }, true);
  Site.numberBoxes = (root) => {
    for (const r of (root || document).querySelectorAll('.range input[type="range"]:not([data-boxed])')) {
      r.dataset.boxed = "1";
      const lab = r.closest(".range"), out = lab.querySelector("output"), txt = out ? out.textContent.trim() : "", names = r.dataset.names ? r.dataset.names.split("|") : null;
      if (out) out.hidden = true;
      lab.classList.add("boxed");
      let typing = false; const push = (v) => { typing = true; r.value = v; r.dispatchEvent(new Event("input", { bubbles: true })); typing = false; };
      if (names) {
        const sel = document.createElement("select"); sel.className = "numbox-sel";
        sel.innerHTML = names.map((n, i) => `<option value="${+r.min + i}"${+r.min + i === +r.value ? " selected" : ""}>${esc(n)}</option>`).join("");
        sel.addEventListener("change", () => push(sel.value)); r.addEventListener("input", () => { sel.value = r.value; }); r.before(sel); continue;
      }
      const pct = txt.endsWith("%"), k = pct ? 100 : 1, unit = pct || (out && out.dataset.u === "%") ? "%" : out && out.dataset.u === "°" ? "°" : /″$/.test(txt) ? "in" : /×$/.test(txt) ? "×" : "", step = +r.step || 0.01, whole = Number.isInteger(step);
      const tidy = (v) => String(+(v * k).toFixed(pct ? 1 : 3)), wrap = document.createElement("span"), box = document.createElement("input");
      wrap.className = "numbox"; box.type = "number"; box.inputMode = "decimal"; box.min = tidy(+r.min); box.max = tidy(+r.max); box.step = whole ? step : "any";
      box.value = tidy(+r.value); box.title = `${box.min} to ${box.max}${unit ? " " + unit : ""}`; if (+r.min < 0) box.inputMode = "text";
      if (!whole) r.step = "any";                                   // keep exactly what was typed
      box.addEventListener("input", () => { const v = parseFloat(box.value) / k; if (v >= +r.min - 1e-9 && v <= +r.max + 1e-9) push(v); });
      box.addEventListener("change", () => { let v = parseFloat(box.value) / k; if (!(v === v)) v = +r.value; v = Math.min(+r.max, Math.max(+r.min, v)); push(v); box.value = tidy(+r.value); });
      box.addEventListener("keydown", (e) => {   // arrow keys nudge by a sensible amount
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault();
        const v = Math.min(+r.max, Math.max(+r.min, Math.round((+r.value + (e.key === "ArrowUp" ? step : -step)) / step) * step)); push(v); box.value = tidy(v);
      });
      // dragging the slider snaps to neat steps and fills in the box; typing in the box moves the slider and keeps the exact number
      r.addEventListener("input", () => { if (typing) return; if (!whole) r.value = +(Math.round(+r.value / step) * step).toFixed(6); box.value = tidy(+r.value); }, true);
      r.addEventListener("sync", () => { box.value = tidy(+r.value); });
      wrap.append(box); if (unit) { const u = document.createElement("i"); u.textContent = unit; wrap.append(u); }
      r.before(wrap);
    }
  };
  // moving a 3D view sideways. shift() goes after cam.lookAt and slides the camera without turning it; lim keeps the piece from being lost off the edge
  Site.shift = (R, cam, tgt, lim) => { R.look = cam.position.distanceTo(tgt); if (R.pan && !R.still) { R.pan.clampLength(0, lim); cam.position.add(R.pan); } };
  // two fingers, a right or middle drag, or shift and drag move the view. The Move button makes a plain drag do it
  Site.panner = (view, get, draw, reset) => {
    let mode = false; const by = (dx, dy) => { const R = get(), cam = R.cam; if (!cam || !R.look) return; cam.updateMatrixWorld(); const u = 2 * R.look * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, view.clientHeight), e = cam.matrixWorld.elements; R.pan = R.pan || new THREE.Vector3(); R.pan.x += (e[4] * dy - e[0] * dx) * u; R.pan.y += (e[5] * dy - e[1] * dx) * u; R.pan.z += (e[6] * dy - e[2] * dx) * u; draw(); };
    const on = (e) => mode || e.shiftKey || (e.buttons & 6) > 0;
    const b = document.createElement("button"); b.type = "button"; b.className = "pan-btn"; b.textContent = "Move"; b.title = "Drag to move the view instead of turning it. Two fingers or a right-click drag work any time."; b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => { mode = !mode; b.classList.toggle("on", mode); b.setAttribute("aria-pressed", String(mode)); view.classList.toggle("moving", mode); });
    view.classList.remove("moving"); if (reset) { view.querySelectorAll(".pan-btn").forEach((o) => o.remove()); reset.before(b); } view.addEventListener("contextmenu", (e) => e.preventDefault()); view.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); });
    return { on, one: (e, dx, dy) => { if (!on(e)) return false; by(dx, dy); return true; }, two: (dx, dy) => by(dx / 2, dy / 2) };
  };
  // redraw while a slider moves: as often as the device can keep up. If one redraw takes longer than `slow`, wait for a pause in the drag instead
  Site.live = (fn, slow = 350) => {
    let t = 0, busy = false, next = null, cost = 0, end = 0;
    const plan = () => { if (busy || !next) return; if (cost > slow) { clearTimeout(t); t = setTimeout(go, 160); } else if (!t) t = setTimeout(go, Math.max(0, Math.min(120, cost * 0.35) - (performance.now() - end))); };
    const go = async () => { t = 0; const a = next; next = null; if (!a) return; busy = true; const s = performance.now(); try { await fn(...a); } catch (err) { console.error(err); } end = performance.now(); cost = end - s; busy = false; plan(); };
    const call = (...a) => { next = next ? a.map((v, i) => next[i] === false ? false : v) : a; plan(); }; call.stop = () => { clearTimeout(t); t = 0; next = null; }; return call;
  };
  // width and height boxes get a slider too
  Site.addSliders = (root, ids) => {
    for (const id of ids) {
      const box = root.querySelector("#" + id); if (!box || box.dataset.slid) continue; box.dataset.slid = "1";
      const s = document.createElement("input"); s.type = "range"; s.className = "size-slide"; s.min = box.min; s.max = box.max; s.step = Math.max(0.25, +box.step || 0.5); s.value = box.value; s.setAttribute("aria-label", box.closest("label") ? box.closest("label").textContent.trim() : "Size");
      s.addEventListener("input", () => { box.value = s.value; box.dispatchEvent(new Event("live", { bubbles: true })); }); s.addEventListener("change", () => { box.value = s.value; box.dispatchEvent(new Event("change", { bubbles: true })); });
      box.addEventListener("change", () => setTimeout(() => (s.value = box.value), 0)); box.after(s);
    }
  };
  Site.syncSliders = (root) => root && root.querySelectorAll(".size-slide").forEach((s) => { s.value = s.previousElementSibling.value; });
  let navCount = 0;   // pages visited since the site opened, so Back never leaves the site
  window.addEventListener("hashchange", () => { navCount = Math.max(0, navCount + 1); });
  document.addEventListener("click", (e) => { if (e.target.closest("#nav-back")) { if (navCount > 0) { navCount -= 2; history.back(); } else location.hash = "#/"; } });

  /* ---------- thin loading bar across the top of the page ---------- */
  let loadCount = 0;
  Site.loading = (on) => {
    loadCount = Math.max(0, loadCount + (on ? 1 : -1));
    const b = document.getElementById("page-progress"); if (b) b.hidden = loadCount === 0;
  };

  Site.loadScript = (src) => loadScript(src);

  /* ---------- carving designer loader ---------- */
  // One loader for every tool: shares downloads, gives up on a stalled one, tries again, and never remembers a failure.
  const scripts = new Map(), V = VER;
  function fetchScript(src, ms) {
    return new Promise((ok, fail) => {
      const s = document.createElement("script"), end = (fn, v) => { clearTimeout(t); s.onload = s.onerror = null; fn(v); }, t = setTimeout(() => { s.remove(); end(fail, new Error("it took too long")); }, ms);
      s.src = src; s.async = true; s.onload = () => end(ok); s.onerror = () => { s.remove(); end(fail, new Error("the connection dropped")); }; document.head.appendChild(s);
    });
  }
  function loadScript(src) {
    if (scripts.has(src)) return scripts.get(src);
    const local = !/^https?:/.test(src), url = local && V ? `${src}?v=${V}` : src, tries = [[url, 40000], [local ? `${src}?r=${Date.now()}` : url, 20000], ...(src === "three.min.js" ? [["https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js", 20000]] : [[url, 30000]])];
    const job = (async () => { Site.loading(true); let last; try {
      let won = false; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // the second copy starts after 4 seconds (or right away if the first fails) and whichever arrives first wins
      const first = fetchScript(...tries[0]).then(() => { won = true; }), second = local ? Promise.race([wait(4000), first.catch(() => {})]).then(() => won ? undefined : fetchScript(...tries[1])) : first;
      try { await Promise.any([first, second]); won = true; return; } catch (err) { last = (err.errors && err.errors[0]) || err; }
      await fetchScript(...tries[2]);
    } catch (err) { throw last || err; } finally { Site.loading(false); } })();
    scripts.set(src, job); job.catch(() => scripts.delete(src)); return job;
  }
  Site.loadThree = async () => { await Promise.all([window.THREE ? null : loadScript("three.min.js"), window.Soft3D ? null : loadScript("soft3d.js")]); if (!window.THREE) throw new Error("the 3D engine didn't start"); };
  // Start 3D. Asks the browser's graphics first, then again with lighter settings, and otherwise draws it ourselves.
  let noGL = false;
  // Dragging and sliders can ask for many redraws in one screen refresh: draw once with the latest. flush() draws right now (for pictures).
  const calm = (r) => { const now = r.render.bind(r); let sc = null, cam = null, id = 0; const go = () => { id = 0; if (sc) { const a = sc, b = cam; sc = cam = null; now(a, b); } }; r.render = (a, b) => { sc = a; cam = b; if (!id) id = requestAnimationFrame(go); }; r.flush = () => { cancelAnimationFrame(id); go(); }; return r; };
  Site.make3D = (reset) => calm(start3D(reset));
  const start3D = (reset) => {
    if (!noGL) {
      const say = console.error; console.error = () => {};      // the 3D library logs every refusal; we handle it
      try {
        for (const o of [{ antialias: true }, { antialias: false, powerPreference: "low-power" }]) {
          try {
            const g = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, alpha: true, ...o }), c = g.domElement;
            c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setTimeout(() => { if (!g.getContext().isContextLost()) return; noGL = true; reset(); if (c.isConnected) Site.render(); }, 600); });
            return g;
          } catch (err) { /* try the next way */ }
        }
      } finally { console.error = say; }
      noGL = true;
    }
    return new window.Soft3D();
  };
  // open a designer; if anything goes wrong, say so and offer to try again instead of loading forever
  async function openTool(id, file, go, three = true) {
    const el = document.getElementById(id); if (!el) return; const here = () => document.getElementById(id) === el, slow = setTimeout(() => { const d = here() && el.querySelector(".viewer-empty div"); if (d && el.querySelector(".spin")) d.innerHTML = `<div class="spin"></div>Still loading. Your connection looks slow…`; }, 6000);
    try { await Promise.all([loadScript(file), three ? Site.loadThree() : null]); if (here()) await go(el); }
    catch (err) {
      console.error(file, err); if (!here()) return; 
      el.innerHTML = `<div class="empty-state"><p style="margin:0 0 14px">The designer couldn't load (${esc(err.message)}).</p><button type="button" class="btn" data-retry>Try again</button></div>`;
      el.querySelector("[data-retry]").addEventListener("click", () => { el.innerHTML = `<div class="viewer"><div class="viewer-empty"><div><div class="spin"></div>Loading the designer…</div></div></div>`; openTool(id, file, go, three); });
    } finally { clearTimeout(slow); }
  }
  // fetch the 3D engine and tools quietly in the background once a page with links to them is open
  let warmed = false;
  Site.warmTools = () => { if (warmed || (navigator.connection && navigator.connection.saveData)) return; warmed = true; const go = () => { for (const f of ["three.min.js", "soft3d.js", "carve.js", "slats.js", "designers.js"]) { const l = document.createElement("link"); l.rel = "prefetch"; l.as = "script"; l.href = V ? `${f}?v=${V}` : f; document.head.appendChild(l); } }; window.requestIdleCallback ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 1200); };
  const mountCarving = () => openTool("carve-app", "carve.js", (el) => window.Carve.mount(el));

  /* ---------- render ---------- */
  let lastView = "";
  Site.render = function () {
    const r = (Site.route = parseRoute());
    const app = document.getElementById("app");
    let html;
    if (r.view === "home") html = home();
    else if (r.view === "order") html = orderPage(r);
    else if (r.view === "carving") html = carvingPage(r);
    else if (r.view === "work") html = workPage();
    else if (r.view === "design") html = designPage(r);
    else if (r.view === "thanks") html = thanksPage(r);
    else if (r.view === "tools") html = toolsPage();
    else if (r.view === "shop") html = shopPage();
    else if (r.view === "plans") html = plansPage();
    else if (r.view === "invoice") html = `<div id="inv-app"><div class="page wrap"><div class="empty-state"><div class="spin"></div>Loading…</div></div></div>`;
    else if (r.view === "product") html = productPage(r);
    else {
      const cat = Site.findCategory(r.cat);
      const item = r.view === "item" && Site.findItem(cat, r.item);
      html = !cat ? notFound() : r.view === "item" ? (item ? itemPage(cat, item) : notFound()) : categoryPage(cat);
    }
    if (window.Carve && r.view !== "carving") window.Carve.unmount();
    if (window.Slats) window.Slats.unmount();
    if (window.FlatPack) window.FlatPack.unmount();
    if (window.Designers) window.Designers.unmount();
    if (window.Concept) window.Concept.unmount();
    if (window.Mantel) window.Mantel.unmount();
    app.innerHTML = html;
    // home page clips start by themselves, silently; people who turned animations off get a still picture instead
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) app.querySelectorAll("video.auto").forEach((v) => { v.muted = true; v.play().catch(() => {}); });
    const hn = document.getElementById("hdr-nav"); if (hn) hn.hidden = r.view === "home";
    bindGlobals();
    wireOrderForm();
    if (r.view === "carving") mountCarving();
    if (r.view === "invoice") openTool("inv-app", "invoice.js", (el) => window.Invoice.mount(el, Site.content.site), false);
    const it = document.getElementById("invoice-tab"); if (it) it.hidden = Site.content.site.invoiceTab === false;
    if (r.view === "design") mountDesigner(r.kind, r.item, r.code);
    if (r.view === "tools") wireTools();
    if (r.view === "tools" || r.view === "order") Site.warmTools();
    if (r.view === "product") wireProduct(r);
    document.querySelectorAll(".nav a").forEach((a) => {
      const h = a.getAttribute("href").replace(/^#\/?/, "");
      a.classList.toggle("on", !!h && ((h === "work" && (r.view === "category" || r.view === "item")) || h === r.view || h === r.anchor));
    });
    document.title = r.view === "invoice" ? `Invoice maker · ${Site.content.site.name}` : r.view === "carving" ? `Carving designer · ${Site.content.site.name}` : r.view === "order" ? `Custom order · ${Site.content.site.name}` : r.view === "work" ? `Our work · ${Site.content.site.name}` : `${Site.content.site.name} · ${Site.content.site.tagline}`;
    const viewKey = r.view + (r.mode || "") + (r.cat || "") + (r.item || "");
    if (r.view === "home" && r.anchor) document.getElementById(r.anchor)?.scrollIntoView();
    else if (viewKey !== lastView) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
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
      if (el.dataset.bindHref === "mailto") { el.href = "#/order"; el.title = "Send us a request"; }   // opens our form, never the visitor's own email app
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
    const im = lb.querySelector("img"), vd = lb.querySelector("video");
    vd.pause(); im.hidden = !!p.video; vd.hidden = !p.video;
    if (p.video) { vd.poster = Site.img(p.thumb); vd.src = Site.img(p.src); vd.play().catch(() => {}); } else { vd.removeAttribute("src"); im.src = Site.img(p.src); }
    lb.querySelector(".lb-count").textContent = `${lbIndex + 1} / ${lbList.length}`;
  }
  document.addEventListener("click", (e) => {
    const fig = e.target.closest(".photo");
    if (!fig || Site.edit || e.target.closest("a")) return;
    if (Site.route.view === "item") {
      const item = Site.findItem(Site.findCategory(Site.route.cat), Site.route.item);
      lbList = item.photos; showLb(+fig.dataset.n);
    } else if (Site.route.view === "work") {
      lbList = workList(); showLb(+fig.dataset.wn);
    } else return;
    lb.hidden = false; document.body.style.overflow = "hidden";
  });
  document.addEventListener("click", (e) => {   // a featured tile on the home page opens its own photos
    const a = e.target.closest("[data-home]"), it = a && Site.homeItems[+a.dataset.home];
    if (!it) return;
    e.preventDefault(); lbList = it.photos; showLb(0); lb.hidden = false; document.body.style.overflow = "hidden";
  });
  const closeLb = () => { lb.querySelector("video").pause(); lb.hidden = true; document.body.style.overflow = ""; };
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
  lb.addEventListener("touchstart", (e) => { touchX = e.target.closest("video") ? null : e.touches[0].clientX; }, { passive: true });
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
    Site.loading(true);
    if (window.__SITE_DATA__) {
      Site.content = window.__SITE_DATA__.content;
      Site.gallery = window.__SITE_DATA__.gallery;
    } else {
      [Site.content, Site.gallery] = await Promise.all([load("content.json"), load("gallery.json").catch(() => ({ categories: [] }))]);
    }
    // photos/Homepage is special: each folder inside it is one featured tile on the home page, titled with the folder's name
    const pretty = (n, file) => { let t = String(n).replace(/^\d+[\s._)-]+/, ""); if (file) t = t.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " "); return t.trim() || String(n); };
    // pictures with "(sample)" in the file name get a tag, and step aside by themselves once the folder has a real picture
    for (const c of Site.gallery.categories || []) {
      for (const i of c.items) {
        i.photos.forEach((p) => (p.sample = /\(sample\)/i.test(p.path || p.file)));
        if (!/^home ?page$/i.test(c.name.trim()) && i.photos.some((p) => !p.sample) && i.photos.some((p) => p.sample)) {
          i.photos = i.photos.filter((p) => !p.sample);
          if (/\(sample\)/i.test(i.cover || "")) { i.cover = i.photos[0].thumb; i.coverFile = i.photos[0].file; }
        }
        i.sample = /\(sample\)/i.test(i.coverFile || "");
      }
      const shown = c.items.filter((i) => i.photos.length), real = shown.find((i) => !i.sample);
      if (/\(sample\)/i.test(c.cover || "") && real) c.cover = real.cover;
      c.sample = !!shown.length && !real;
    }
    const named = (n, photos) => ({ title: n.replace(/\s*\(sample\)\s*/i, " ").trim(), sample: /\(sample\)/i.test(n), photos });   // "(sample)" in the name puts a small tag on the tile
    const hc = (Site.gallery.categories || []).find((c) => /^home ?page$/i.test(c.name.trim()));
    Site.homeItems = [];
    if (hc) {
      Site.gallery.categories = Site.gallery.categories.filter((c) => c !== hc);
      for (const it of hc.items) {
        if (it.name === hc.name) for (const p of it.photos) Site.homeItems.push(named(pretty(p.file, true), [p]));
        else if (it.photos.length) Site.homeItems.push(named(pretty(it.name), it.photos));
      }
    }
    Site.content.hidden ||= [];
    ["order", "covers", "descriptions"].forEach((k) => (Site.content[k] ||= {}));
    applyDefaults(Site.content);
    window.addEventListener("hashchange", Site.render);
    Site.render();
    Site.loading(false);
  }
  start().catch((err) => {
    console.error(err);
    document.getElementById("app").innerHTML = `<div class="page wrap"><h1>Couldn't load the site</h1><p class="muted">${esc(err.message)}</p></div>`;
  });
})();
