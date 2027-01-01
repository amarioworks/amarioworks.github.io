/* AMARIOWORKS flat pack furniture: a catalog of pieces cut from flat sheets that slot, tab and bolt together. Inches; x to the right, y from front to back, z up. */
(function () {
  "use strict";
  const Site = window.Site, esc = Site.esc, KA = 0.5522847498;
  const $ = (id) => el && el.querySelector("#" + id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r2 = (v) => Math.round(v * 100) / 100, inch = (v) => r2(v) + "″", add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), rad = Math.PI / 180;
  const FINISH = { oak: ["White oak", "#c6a275", "oak"], walnut: ["Walnut", "#6b4630", "walnut"], maple: ["Maple", "#e2c9a2", "maple"], cherry: ["Cherry", "#a1603b", "cherry"], ash: ["Ash", "#d8c3a0", "ash"], black: ["Black", "#2a2825"], white: ["White", "#eeebe4"], green: ["Green", "#5f7062"], navy: ["Navy", "#2f3e52"] };
  const SHEET = [46, 94];      // the biggest part: a 4 × 8 ft sheet with 1 inch clear all round
  const SLACK = 0.015;         // how much wider a slot is than the board that goes in it
  let T = 0.75, BOLTS = true;  // board thickness, and whether the joints are bolted or glued
  const bit = () => T >= 0.7 ? 0.125 : 0.0625, boltL = () => T > 0.9 ? 2.5 : 2;

  /* ---------- outlines: lines and curves, always anticlockwise ---------- */
  const halfRound = ([x, y], [a, b], [c, d]) => [[[x + a, y + b], [x + a + KA * c, y + b + KA * d], [x + c + KA * a, y + d + KA * b], [x + c, y + d]], [[x + c, y + d], [x + c - KA * a, y + d - KA * b], [x - a + KA * c, y - b + KA * d], [x - a, y - b]]];
  const circle = (x, y, r) => [...halfRound([x, y], [r, 0], [0, r]), ...halfRound([x, y], [-r, 0], [0, -r])];
  const stadium = (x, y, w, h) => { const r = h / 2, a = w / 2 - r; return [[[x - a, y - r], [x + a, y - r]], ...halfRound([x + a, y], [0, -r], [r, 0]), [[x + a, y + r], [x - a, y + r]], ...halfRound([x - a, y], [0, r], [-r, 0])]; };
  function outline(P, F = {}) {      // P: corners [x, y, radius]. F: what happens along each side: tabs, slots and bolt pockets
    const n = P.length, out = []; let at = null; const to = (p) => { if (at && Math.hypot(p[0] - at[0], p[1] - at[1]) > 1e-6) out.push([at, p]); at = p; }, arcs = (list) => { for (const c of list) { c[0] = at; out.push(c); at = c[c.length - 1]; } };
    const C = P.map(([x, y, r = 0], i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], l1 = Math.hypot(x - a[0], y - a[1]), l2 = Math.hypot(b[0] - x, b[1] - y), u = [(x - a[0]) / l1, (y - a[1]) / l1], v = [(b[0] - x) / l2, (b[1] - y) / l2], turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), h = Math.tan(Math.abs(turn) / 2); let R = r; if (R * h > Math.min(l1, l2) * 0.48) R = Math.min(l1, l2) * 0.48 / h; const k = R * h; return { u, v, turn, R, a: [x - u[0] * k, y - u[1] * k], b: [x + v[0] * k, y + v[1] * k] }; });
    to(C[0].b);
    for (let i = 0; i < n; i++) {
      const d = C[i].v, q = [-d[1], d[0]], o = P[i], W = (s, e) => [o[0] + d[0] * s + q[0] * e, o[1] + d[1] * s + q[1] * e], dir = (k) => [d[0] * k, d[1] * k], inn = (k) => [q[0] * k, q[1] * k], R = bit();
      for (const f of (F[i] || []).slice().sort((a, b) => a.a - b.a)) {
        const { a, b } = f;
        if (f.k === "tab") { const c = 0.06; to(W(a - 2 * R, 0)); arcs(halfRound(W(a - R, 0), dir(-R), inn(R))); to(W(a, -T + c)); to(W(a + c, -T)); to(W(b - c, -T)); to(W(b, -T + c)); to(W(b, 0)); arcs(halfRound(W(b + R, 0), dir(-R), inn(R))); }
        else if (f.k === "slot") { const e = f.d; to(W(a, 0)); to(W(a, e)); arcs(halfRound(W(a + R, e), dir(-R), inn(R))); to(W(b - 2 * R, e)); arcs(halfRound(W(b - R, e), dir(-R), inn(R))); to(W(b, 0)); }
        else { const s = (a + b) / 2, w = 0.14, p = 0.29, r = 0.13, e1 = boltL() - T - 0.5, e2 = e1 + 2 * r, e3 = boltL() - T + 0.15;      // a pocket for a bolt and its nut
          to(W(s - w, 0)); to(W(s - w, e1)); to(W(s - p + r, e1)); arcs(halfRound(W(s - p + r, e1 + r), inn(-r), dir(-r))); to(W(s - w, e2)); to(W(s - w, e3)); to(W(s + w, e3)); to(W(s + w, e2)); to(W(s + p - r, e2)); arcs(halfRound(W(s + p - r, e1 + r), inn(r), dir(r))); to(W(s + w, e1)); to(W(s + w, 0)); }
      }
      const c = C[(i + 1) % n]; to(c.a); if (c.R > 1e-6 && Math.abs(c.turn) > 1e-4) { const k = 4 / 3 * Math.tan(Math.abs(c.turn) / 4) * c.R; out.push([at, [c.a[0] + c.u[0] * k, c.a[1] + c.u[1] * k], [c.b[0] - c.v[0] * k, c.b[1] - c.v[1] * k], c.b]); at = c.b; }
    }
    const z = out[out.length - 1]; z[z.length - 1] = out[0][0]; return out;
  }
  function mortise([x, y], [a, b], L, W) {      // a slot all the way through a face, L along [a, b]; round reliefs at the ends leave square seats
    const R = bit(), h = L / 2, w = W / 2, P = (p, q) => [x + a * p - b * q, y + b * p + a * q], A = (k) => [a * k, b * k], Q = (k) => [-b * k, a * k], out = []; let at = P(-h, -w); const to = (p) => { if (Math.hypot(p[0] - at[0], p[1] - at[1]) > 1e-6) out.push([at, p]); at = p; }, arc = (l) => { for (const c of l) { c[0] = at; out.push(c); at = c[3]; } };
    to(P(h, -w)); arc(halfRound(P(h, -w + R), Q(-R), A(R))); to(P(h, w - 2 * R)); arc(halfRound(P(h, w - R), Q(-R), A(R))); to(P(-h, w)); arc(halfRound(P(-h, w - R), Q(R), A(-R))); to(P(-h, -w + 2 * R)); arc(halfRound(P(-h, -w + R), Q(R), A(-R))); out[out.length - 1][3] = out[0][0]; return out;
  }

  /* ---------- a kit: boards standing in space, and the joints between them ---------- */
  function Kit() {
    const k = { boards: [], bolts: 0, screws: 0, wall: 0, caps: 0, laps: 0, notes: [] };
    const board = (name, kind, o, u, v, P, ex, grain = "u") => { const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], b = { name, kind, o, u, v, n, P, F: {}, H: [], M: [], ex, grain }; k.boards.push(b); return b; };
    const feat = (b, e, c, w, f) => { const p = b.P[e], q = b.P[(e + 1) % b.P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), s = ((c[0] - p[0]) * (q[0] - p[0]) + (c[1] - p[1]) * (q[1] - p[1])) / l; (b.F[e] = b.F[e] || []).push({ a: s - w / 2, b: s + w / 2, ...f }); };
    const cut = (b, c, ax, L) => { b.M.push([c, ax, L]); b.H.push(mortise(c, ax, L + 0.02, T + SLACK)); };
    const layout = (w, bolt) => w < 4.6 ? { tabs: [[w / 2, Math.min(2, w - 1.5)]], bolts: [] } : w < 8 ? (() => { const a = clamp(w / 2 - 1.5, 0.8, 1.6); return { tabs: [[w / 2 - 0.74 - a / 2, a], [w / 2 + 0.74 + a / 2, a]], bolts: bolt ? [w / 2] : [] }; })() : w < 20 ? { tabs: [[w * 0.24, Math.min(3, w * 0.2)], [w * 0.76, Math.min(3, w * 0.2)]], bolts: bolt ? [w / 2] : [] } : { tabs: [0.14, 0.5, 0.86].map((f) => [w * f, 3]), bolts: bolt ? [w * 0.32, w * 0.68] : [] };
    return Object.assign(k, {
      board, feat, cut,
      side(x, name, P, top = 6) { const left = x < k.mid; return Object.assign(board(name, "Sides", [x, 0, 0], [0, 1, 0], [0, 0, 1], P, [left ? -1 : 1, 0, 0], "v"), { x, top }); },
      pair(W, P, top) { k.mid = W / 2; k.A = k.side(0, "Left side", P, top); k.B = k.side(W - T, "Right side", P.map((p) => p.slice()), top); return k; },
      // a board between the two sides: y, z is where its front lower corner sits, a its slope (0 lies flat, 90 stands up), w its width
      span(name, { y, z, a = 0, w, bolt = true, ex, kind, P, r = 0 }) {
        const c = Math.cos(a * rad), s = Math.sin(a * rad), x0 = k.A.x + T, L = k.B.x - x0, lay = layout(w, bolt && BOLTS), b = Object.assign(board(name, kind || (Math.abs(a) < 45 ? "Shelves" : "Rails"), [x0, y, z], [1, 0, 0], [0, c, s], P ? P(L, w) : [[0, 0, r], [L, 0, r], [L, w, r], [0, w, r]], ex || (Math.abs(a) < 45 ? [0, 0, 0] : [0, y > k.deep / 2 ? 0.55 : -0.55, 0])), { L, w, x0, a });
        const on = (d) => [y + c * d - s * T / 2, z + s * d + c * T / 2];
        for (const [d, tw] of lay.tabs) { feat(b, 1, [L, d], tw, { k: "tab" }); feat(b, 3, [0, d], tw, { k: "tab" }); for (const q of [k.A, k.B]) cut(q, on(d), [c, s], tw); }
        for (const d of lay.bolts) { feat(b, 1, [L, d], 0.28, { k: "bolt" }); feat(b, 3, [0, d], 0.28, { k: "bolt" }); for (const q of [k.A, k.B]) q.H.push(circle(...on(d), 0.14)); k.bolts += 2; }
        return b;
      },
      // a board that lies on top of others; the boards below reach up through it with tabs
      cap(name, { x0, x1, y0, y1, z, r = 0.75, round, ex = [0, 0, 1], on = [], kind = "Top" }) {
        const w = x1 - x0, d = y1 - y0, b = board(name, kind, [x0, y0, z], [1, 0, 0], [0, 1, 0], [[0, 0, r], [w, 0, r], [w, d, r], [0, d, r]], ex); if (round) b.round = [w / 2, d / 2, w / 2]; k.caps++;
        for (const [q, e, list, tw] of on) for (const c of list) { const p = q.P[e]; feat(q, e, [c, p[1]], tw, { k: "tab" }); const m = add(add(q.o, q.u, c), q.n, T / 2); cut(b, [m[0] - x0, m[1] - y0], [q.u[0], q.u[1]], tw); }
        return b;
      },
      // screw strips under a top: one is tabbed into the sides, a loose one fills the gap above it, and screws go up through both into the top
      hold(z, ys) { for (const [i, y] of ys.entries()) { const b = k.span(`Top strip ${i + 1}`, { y, z: z - 2 * T, w: 3, bolt: false, kind: "Strips", ex: [0, 0, 0.25] }), s = board(`Strip spacer ${i + 1}`, "Strips", [b.x0 + 0.25, y, z - T], [1, 0, 0], [0, 1, 0], [[0, 0], [b.L - 0.5, 0], [b.L - 0.5, 3], [0, 3]], [0, 0, 0.5]), m = Math.max(2, Math.ceil(b.L / 14)); for (let j = 0; j < m; j++) { const x = 1.5 + (b.L - 3) * j / (m - 1); b.H.push(circle(x, 1.5 + (j % 2 ? 1 : -1) * 0, 0.1)); s.H.push(circle(x - 0.25, 1.5, 0.1)); k.screws++; } } },
      // an upright between two flat boards
      divider(name, lo, hi, x, y0, y1, at = [0.25, 0.75]) { const z0 = lo.o[2] + T, h = hi.o[2] - z0, d = y1 - y0, tw = Math.min(2.5, d * 0.2), b = board(name, "Dividers", [x - T / 2, y0, z0], [0, 1, 0], [0, 0, 1], [[0, 0], [d, 0], [d, h], [0, h]], [0, -0.9, 0], "v"); for (const f of at) { feat(b, 0, [d * f, 0], tw, { k: "tab" }); feat(b, 2, [d * f, h], tw, { k: "tab" }); for (const q of [lo, hi]) cut(q, [x - q.o[0], y0 + d * f - q.o[1]], [0, 1], tw); } return b; },
      // two upright boards that cross: each is slotted halfway, so one slides down over the other
      cross(cx, cy, w, d, h, P) { k.mid = cx; const A = board("Base, side to side", "Base", [cx - w / 2, cy + T / 2, 0], [1, 0, 0], [0, 0, 1], P(w, h), [0, 0, 0], "v"), B = board("Base, front to back", "Base", [cx - T / 2, cy - d / 2, 0], [0, 1, 0], [0, 0, 1], P(d, h), [0, 0, 0.5], "v"), lo = B.P[2][1], m = (lo + h) / 2; feat(A, 6, [w / 2, h], T + SLACK, { k: "slot", d: h - m + 0.01 }); feat(B, 2, [d / 2, lo], T + SLACK, { k: "slot", d: m - lo + 0.01 }); k.laps++; return [A, B]; },
      grid(xs, zs, W, D, H) { const V = xs.map((x, i) => board(`Upright ${i + 1}`, "Uprights", [x, 0, 0], [0, 1, 0], [0, 0, 1], [[0, 0, 0.5], [D, 0, 0.5], [D, H, 0.5], [0, H, 0.5]], [0, 0.6, 0], "v")), S = zs.map((z, i) => board(`Shelf ${i + 1}`, "Shelves", [0, 0, z], [1, 0, 0], [0, 1, 0], [[0, 0, 0.5], [W, 0, 0.5], [W, D, 0.5], [0, D, 0.5]], [0, -0.6, 0])); for (const v of V) for (const s of S) { feat(v, 3, [0, s.o[2] + T / 2], T + SLACK, { k: "slot", d: D / 2 + 0.01 }); feat(s, 2, [v.o[0] + T / 2, D], T + SLACK, { k: "slot", d: D / 2 + 0.01 }); k.laps++; } return [V, S]; },
      done() { for (const b of k.boards) { b.rim = b.round ? circle(...b.round) : outline(b.P, b.F); const X = b.P.map((p) => p[0]), Y = b.P.map((p) => p[1]); b.size = [Math.max(...X) - Math.min(...X) + ((b.F[1] || []).some((f) => f.k === "tab") && b.L ? 2 * T : 0), Math.max(...Y) - Math.min(...Y) + (!b.L && Object.values(b.F).flat().some((f) => f.k === "tab") ? T * (b.kind === "Dividers" ? 2 : 1) : 0)].sort((p, q) => q - p); } return k; },
    });
  }

  /* ---------- shapes the pieces share ---------- */
  // a side that stands on two feet with an opening between them
  const feet = (D, H, { f = 2.6, a = 3, s = 1.2, r = 0.75, y = 0, R = 1 } = {}) => { f = Math.min(f, D * 0.26); s = Math.min(s, D * 0.1); return [[y, 0, 0.25], [y + f, 0, 0.25], [y + f + s, a, R], [y + D - f - s, a, R], [y + D - f, 0, 0.25], [y + D, 0, 0.25], [y + D, H, r], [y, H, r]]; };
  const LEGS = { straight: "Straight", angled: "Angled in", wide: "Wide feet" };
  const legs = (D, H, style, { y = 0, a = H * 0.72, f = 3 } = {}) => { f = Math.min(f, D * 0.24); const e = Math.min(1.4, D * 0.11), q = style === "straight" ? 0 : Math.min(D * 0.14, 4), g = style === "wide" ? q : 0, h = style === "angled" ? q : 0; return [[y + h, 0, 0.25], [y + h + f, 0, 0.25], [y + g + f + e, a, 2], [y + D - g - f - e, a, 2], [y + D - h - f, 0, 0.25], [y + D - h, 0, 0.25], [y + D - g, H, 0], [y + g, H, 0]]; };
  const star = (taper) => (w, h) => { const f = Math.min(3.5, w * 0.2), i = w * taper, a = Math.min(h * 0.3, 7); return [[0, 0, 0.25], [f, 0, 0.25], [Math.min(f + 2.5, w * 0.34), a, Math.min(1.5, w * 0.06)], [Math.max(w - f - 2.5, w * 0.66), a, Math.min(1.5, w * 0.06)], [w - f, 0, 0.25], [w, 0, 0.25], [w - i, h, 0], [i, h, 0]]; };
  // a top on two sides, held from below; the base of most tables and benches
  function table(k, { W, D, H, over = 1, inset = 3, style = "straight", rail = 5, rails = [0.5], shelf = 0, back = 0, hold = true, r = 1, a, f, name = "Top" }) {
    const d = D - 2 * over, h = H - T, P = legs(d, h, style, { y: over, a: a === undefined ? Math.max(h * 0.25, h - rail - 3.5) : a, f }); k.deep = D; k.mid = W / 2; k.A = k.side(inset, "Left side", P, 6); k.B = k.side(W - inset - T, "Right side", P.map((p) => p.slice()), 6);
    const y0 = P[7][0], y1 = P[6][0], dd = y1 - y0, rear = (z, w) => Math.min(...[z, z + w].map((q) => P[5][0] + (y1 - P[5][0]) * q / h)) - 0.7;      // rear: as far back as a board can go at that height
    rails.forEach((q, i) => k.span(rails.length > 1 ? `Rail ${i + 1}` : "Rail", { y: q === 1 ? rear(h - rail, rail) : y0 + (dd - T) * (q === 0.5 && dd < 9 ? 0.72 : q) + T, z: h - rail - (hold ? 0 : 0.02), a: 90, w: rail, ex: [0, 0, -0.25] }));
    if (back) k.span("Back panel", { y: rear(h - rail - 1 - back, back), z: h - rail - 1 - back, a: 90, w: back });
    if (shelf) { const g = style === "angled" ? Math.min(d * 0.14, 4) : 0; k.span("Shelf", { y: over + g + 0.8, z: shelf, w: d - 2 * g - 1.6 }); }
    if (hold) k.hold(h, dd > 30 ? [y0 + 2.5, y1 - 5.5] : dd >= 13 ? [y0 + 1.2, y1 - 3.73 - T] : [y0 + 0.8]);
    const tw = Math.min(3, dd * 0.2); return k.cap(name, { x0: 0, x1: W, y0: 0, y1: D, z: h, r, on: [k.A, k.B].map((q) => [q, 6, [y0 + dd * 0.25, y0 + dd * 0.75], tw]) });
  }
  function onStar(k, { W, D, H, over = 3, taper = 0.1, shape = "round", name = "Top" }) { const h = H - T, w = W - 2 * over, d = D - 2 * over, s = k.cross(W / 2, D / 2, w, d, h, star(taper)), c = (w) => [w * (taper + 0.16), w * (1 - taper - 0.16)]; return k.cap(name, { x0: 0, x1: W, y0: 0, y1: D, z: h, r: shape === "soft" ? Math.min(W, D) * 0.2 : 0.75, round: shape === "round", on: [[s[0], 6, c(w), Math.min(3, w * 0.14)], [s[1], 6, c(d), Math.min(3, d * 0.14)]] }); }
  // sides with shelves between them, and a rail under some shelves so it can't lean
  function shelves(k, { W, D, H, zs, rails = [], depth, P, bolt = () => true, names }) {
    k.deep = D; k.pair(W, P || feet(D, H)); const out = zs.map((z, i) => { const [y, w] = depth ? depth(z) : [0.6, D - 1.2]; return k.span(names ? names[i] : `Shelf ${i + 1}`, { y, z, w, bolt: bolt(i) }); });
    for (const [n, i] of rails.entries()) { const z = zs[i], [y, w] = depth ? depth(z) : [0.6, D - 1.2], h = Math.min(5, z - (i ? zs[i - 1] + T : 0) - 0.3); if (h >= 2.4) k.span(rails.length > 1 ? `Back rail ${n + 1}` : "Back rail", { y: y + w, z: z - h, a: 90, w: h, ex: [0, 0.6, 0] }); }
    return out;
  }
  function seat(k, { W, D, H, sh, slats = 2 }) {      // a chair or a bench with a back
    const b = D * 0.28, P = [[0, 0, 0.25], [2.6, 0, 0.25], [3.8, sh - 5.6, 1.5], [D - b - 1.4, sh - 5.6, 1.5], [D - 2.9, 0, 0.25], [D, 0, 0.25], [D - b * 0.42, sh - 1, 5], [D + 0.4, H, 1], [D - 2.7, H, 1], [D - b, sh, 1.2], [0, sh, 1]]; k.deep = D; k.pair(W, P);
    k.span("Seat", { y: 0.8, z: sh - 0.75 - T, w: D - b - 1, kind: "Seat", ex: [0, -0.2, 0.25] }); for (const [n, y] of [["Front rail", 2.4 + T], ["Back rail", D - b - 1.8]]) k.span(n, { y, z: sh - 0.75 - T - 3.1, a: 90, w: 3.1, bolt: false });
    const p = [D - b * 0.71, sh], q = [D - 1.15, H], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), s = Math.sin(a), w = Math.min(5, (l - 3.5) / slats - 0.8), first = l - 0.8 - slats * w - (slats - 1) * 1.2;
    for (let i = 0; i < slats; i++) { const d = first + i * (w + 1.2); k.span(`Back slat ${i + 1}`, { y: p[0] + c * d + s * T / 2, z: p[1] + s * d - c * T / 2, a: a / rad, w, kind: "Back", ex: [0, 0.6, 0.1] }); }
  }
  function bin(k, { W, D, H, zb = 2.6, wall, lid, P, front }) {      // a box: two sides, front, back and a bottom
    k.deep = D; k.pair(W, P || feet(D, H, { a: 1.6 })); const w = wall || H - zb - T - 0.9, fr = k.span("Front", { y: 0.75 + T, z: zb + T + 0.1, a: 90, w, kind: "Front and back", ex: [0, -0.7, 0] }), bk = k.span("Back", { y: D - 0.75, z: zb + T + 0.1, a: 90, w, kind: "Front and back", ex: [0, 0.7, 0] }), bt = k.span("Bottom", { y: 0.75, z: zb, w: D - 1.5, kind: "Bottom", ex: [0, 0, -0.2] });
    if (front) fr.H.push(front(fr)); if (lid) { const l = k.cap("Lid", { x0: -0.5, x1: W + 0.5, y0: -0.5, y1: D + 0.5, z: H }); l.H.push(stadium((W + 1) / 2, 2.6, 5, 1.25)); for (const i of [0, 1]) { const b = k.board(`Lid strip ${i + 1}`, "Strips", [i ? W - T - 2.8 : T + 0.3, D * 0.2, H - T], [1, 0, 0], [0, 1, 0], [[0, 0], [2.5, 0], [2.5, D * 0.6], [0, D * 0.6]], [0, 0, 0.6], "v"); for (const f of [0.1, 0.5, 0.9]) { b.H.push(circle(1.25, D * 0.6 * f, 0.1)); k.screws++; } } }
    return { fr, bk, bt };
  }
  const even = (a, b, n) => Array.from({ length: n }, (_, i) => n === 1 ? a : a + (b - a) * i / (n - 1));

  /* ---------- the catalog ---------- */
  const CATS = { all: "Everything", seating: "Seating", tables: "Tables", storage: "Storage", bedroom: "Bedroom", kids: "Kids and pets", desk: "Desk and home" };
  const L = { W: "Width", D: "Depth", H: "Height" }, size = (W, D, H) => ({ W, D, H }), LEG = { style: ["Legs", LEGS] }, SHAPE = { shape: ["Top", { round: "Round", square: "Square", soft: "Soft corners" }] };
  // size: [usual, smallest, largest]. more: extra number settings. pick: choices. same: width and depth are one setting
  const ITEMS = {
    chair: { name: "Dining chair", cat: "seating", text: "An everyday chair with a slatted back.", size: size([18, 16, 24], [20, 18, 23], [33, 29, 38]), more: { sh: ["Seat height", 17.5, 15, 19] }, fit: (v) => { v.sh = Math.min(v.sh, v.H - 11); }, make: (k, p) => seat(k, p) },
    lounge: { name: "Lounge chair", cat: "seating", text: "Low, deep and leaned back. Add cushions.", size: size([26, 22, 32], [30, 27, 34], [31, 28, 36]), make: lounge },
    stool: { name: "Slot-together stool", cat: "seating", text: "Two crossed boards and a seat. No hardware at all.", size: size([15, 12, 18], null, [18, 14, 24]), same: true, pick: SHAPE, make: (k, p) => onStar(k, { ...p, over: 1, taper: 0.06, name: "Seat" }) },
    counter: { name: "Counter stool", cat: "seating", text: "Counter height, with a foot rest.", size: size([17, 15, 22], [14, 13, 17], [25, 22, 30]), make: (k, p) => { table(k, { ...p, over: 0.5, inset: 1, rail: 5, rails: [0.5], a: p.H - 9, f: 2.6, style: "wide", name: "Seat", r: 2 }); const g = Math.min((p.D - 1) * 0.14, 4) * 0.28; k.span("Foot rest", { y: 0.5 + g + 0.75 + T, z: p.H * 0.28, a: 90, w: 3, bolt: false }); } },
    bench: { name: "Bench", cat: "seating", text: "For the dining table, a hallway or the end of a bed.", size: size([48, 24, 72], [14, 12, 18], [18, 15, 20]), pick: LEG, make: (k, p) => table(k, { ...p, over: 0.75, inset: 5, rail: 6 }) },
    settle: { name: "Bench with a back", cat: "seating", text: "A chair made wide enough for two or three.", size: size([46, 30, 60], [21, 19, 23], [33, 30, 38]), more: { sh: ["Seat height", 17.5, 15, 19] }, fit: (v) => { v.sh = Math.min(v.sh, v.H - 11); }, make: (k, p) => seat(k, p) },
    step: { name: "Step stool", cat: "seating", text: "Two steps to reach the top shelf.", size: size([17, 14, 22], [16, 15, 20], [18, 14, 22]), make: stepStool },
    coffeex: { name: "Crossed-base coffee table", cat: "tables", text: "Two boards slot together and a top drops on.", size: size([32, 24, 44], null, [16, 13, 20]), same: true, pick: SHAPE, make: (k, p) => onStar(k, { ...p, over: 4, taper: 0.08 }) },
    coffee: { name: "Coffee table with shelf", cat: "tables", text: "A long top with room for books and baskets below.", size: size([44, 30, 56], [22, 18, 30], [17, 15, 21]), pick: LEG, make: (k, p) => table(k, { ...p, over: 1.5, inset: 4, rail: 4.7, shelf: 4, a: 2.6, f: 3 }) },
    side: { name: "Side table", cat: "tables", text: "Small and light, and goes together in a minute.", size: size([18, 14, 24], null, [22, 16, 28]), same: true, pick: SHAPE, make: (k, p) => onStar(k, { ...p, over: 1.75, taper: 0.1 }) },
    console: { name: "Console table", cat: "tables", text: "Slim table for a hallway or behind a sofa.", size: size([48, 30, 66], [13, 12, 18], [31, 26, 36]), pick: LEG, make: (k, p) => table(k, { ...p, over: 0.75, inset: 3, rail: 6, shelf: 7, a: 3.5, f: 2.6 }) },
    desk: { name: "Desk", cat: "tables", text: "A simple desk with a panel across the back.", size: size([48, 36, 66], [24, 20, 30], [29.5, 26, 32]), pick: LEG, make: (k, p) => table(k, { ...p, over: 1, inset: 2, rail: 5, rails: [0.5], back: 9, a: p.H - 18 }) },
    dining: { name: "Dining table", cat: "tables", text: "Seats four to eight on two leg frames.", size: size([72, 48, 90], [36, 30, 42], [29.5, 28, 31]), pick: LEG, make: (k, p) => { table(k, { ...p, over: 3, inset: 9, rail: 6, rails: [0.3, 0.7], a: 9, f: 4.5 }); k.span("Lower rail", { y: p.D / 2 + T / 2, z: 11, a: 90, w: 6, ex: [0, 0, -0.25] }); } },
    rounddining: { name: "Round dining table", cat: "tables", text: "A round table on a crossed base, for two to four.", size: size([42, 32, 46], null, [29.5, 28, 31]), same: true, make: (k, p) => onStar(k, { ...p, over: 6, taper: 0.1 }) },
    bookcase: { name: "Bookcase", cat: "storage", text: "As tall and as wide as your wall allows.", size: size([30, 18, 36], [12, 9, 16], [72, 30, 90]), more: { n: ["Shelves", 5, 2, 8, 1] }, fit: (v) => { v.n = Math.min(v.n, Math.floor((v.H - 6) / 8) + 1); }, make: (k, p) => { const z = even(3.6, p.H - T - 0.9, p.n); shelves(k, { ...p, zs: z, rails: p.n > 3 ? [0, Math.floor(p.n / 2), p.n - 1] : [0, p.n - 1], bolt: (i) => !(i % 2) || i === p.n - 1 }); k.tall = p.H > 40; } },
    leaning: { name: "Sloped bookcase", cat: "storage", text: "Deep at the bottom and slim at the top.", size: size([28, 18, 36], [15, 13, 18], [64, 40, 84]), more: { n: ["Shelves", 5, 3, 7, 1] }, fit: (v) => { v.n = Math.min(v.n, Math.floor((v.H - 8) / 8) + 1); }, make: (k, p) => { const top = 7.5, yf = (z) => (p.D - top) * z / p.H, P = [[0, 0, 0.25], [2.8, 0, 0.25], [4, 2.6, 1], [p.D - 4, 2.6, 1], [p.D - 2.8, 0, 0.25], [p.D, 0, 0.25], [p.D, p.H, 1.5], [p.D - top, p.H, 1.5]]; shelves(k, { ...p, P, zs: even(3.6, p.H - T - 3, p.n), rails: [0, Math.floor(p.n / 2), p.n - 1], depth: (z) => { const y = yf(z + T) + 0.75; return [y, p.D - 0.6 - y]; } }); k.tall = true; } },
    cubes: { name: "Cube shelf", cat: "storage", text: "Boards slot into each other. No tools and no screws.", size: size([44, 20, 70], [14, 10, 16], [44, 20, 70]), more: { c: ["Columns", 3, 1, 5, 1], n: ["Rows", 3, 1, 5, 1] }, fit: (v) => { v.c = clamp(v.c, Math.ceil((v.W - 3) / 24), Math.floor((v.W - 3) / 9)); v.n = clamp(v.n, 1, Math.floor((v.H - 3) / 9)); }, make: (k, p) => { k.grid(even(1.25, p.W - 1.25 - T, p.c + 1), even(1.25, p.H - 1.25 - T, p.n + 1), p.W, p.D, p.H); k.tall = true; } },
    tv: { name: "TV stand", cat: "storage", text: "Open boxes for a TV, a soundbar and everything else.", size: size([58, 36, 72], [16, 14, 20], [20, 15, 26]), more: { c: ["Openings", 3, 2, 4, 1] }, fit: (v) => { v.c = Math.max(v.c, Math.ceil(v.W / 30)); }, make: openings },
    records: { name: "Record stand", cat: "storage", text: "Sized for LPs, with room for a turntable on top.", size: size([32, 18, 48], [15, 14, 18], [24, 19, 30]), more: { c: ["Openings", 3, 1, 4, 1] }, fit: (v) => { v.c = clamp(v.c, Math.ceil(v.W / 30), Math.floor(v.W / 8)); }, make: openings },
    night: { name: "Nightstand", cat: "bedroom", text: "A top for the lamp and two shelves for the rest.", size: size([18, 14, 26], [15, 13, 18], [24, 18, 30]), make: (k, p) => { table(k, { ...p, over: 0.75, inset: 1, rail: 4.7, rails: [1], a: 2.4, shelf: 3.4, hold: true }); k.span("Middle shelf", { y: 1.55, z: 3.4 + T + (p.H - 3.4 - 2 * T) * 0.44, w: p.D - 3.1 }); } },
    shoes: { name: "Shoe rack", cat: "storage", text: "Sloped shelves, so pairs are easy to see and grab.", size: size([30, 20, 40], [13, 12, 15], [24, 14, 48]), more: { n: ["Shelves", 3, 1, 6, 1] }, fit: (v) => { v.n = Math.min(v.n, Math.floor((v.H - 10.8) / 6.5) + 1); }, make: (k, p) => { k.deep = p.D; k.pair(p.W, feet(p.D, p.H, { a: 1.8, r: 2.5 })); const z = even(3.2, p.H - 7.6, p.n); z.forEach((q, i) => k.span(`Shelf ${i + 1}`, { y: 1, z: q, a: 14, w: p.D - 2.4 })); k.span("Top rail", { y: p.D - 0.9, z: p.H - 3.7, a: 90, w: 3, bolt: false }); } },
    wine: { name: "Wine rack", cat: "storage", text: "One bottle to a cell. Slots together without hardware.", size: size([26, 10, 46], [9, 8, 12], [26, 10, 46]), more: { c: ["Across", 5, 2, 9, 1], n: ["Up", 5, 2, 9, 1] }, fit: (v) => { v.c = clamp(v.c, Math.ceil((v.W - 2.75) / 7), Math.floor((v.W - 2.75) / 4.4)); v.n = clamp(v.n, Math.ceil((v.H - 2.75) / 7), Math.floor((v.H - 2.75) / 4.4)); }, make: (k, p) => { k.grid(even(1, p.W - 1 - T, p.c + 1), even(1, p.H - 1 - T, p.n + 1), p.W, p.D, p.H); } },
    wall: { name: "Wall shelf", cat: "storage", text: "Hangs on two screws through its back rail.", size: size([28, 16, 36], [7.5, 6, 11], [22, 11, 40]), more: { n: ["Shelves", 2, 1, 4, 1] }, fit: (v) => { v.n = Math.min(v.n, Math.floor((v.H - 9) / 6.5) + 1); }, make: wallShelf },
    magazine: { name: "Magazine rack", cat: "storage", text: "A slim V for magazines, records or kids' books.", size: size([15, 12, 24], [12, 11, 15], [14, 12, 18]), make: magazine },
    bed: { name: "Platform bed", cat: "bedroom", text: "A slotted frame and a flat deck. No box spring needed.", size: size(null, null, [13, 9, 17]), pick: { mattress: ["Mattress", { twin: "Twin", full: "Full", queen: "Queen", king: "King" }] }, usual: { mattress: "queen" }, make: bed },
    entry: { name: "Entry bench", cat: "bedroom", text: "Sit down for your shoes, and put them underneath.", size: size([40, 24, 60], [15, 13, 18], [18.5, 17, 21]), make: (k, p) => table(k, { ...p, over: 0.75, inset: 1.5, rail: 4.7, shelf: 4, a: 2.6, rails: [1] }) },
    kidtable: { name: "Kids' table", cat: "kids", text: "Low, with soft corners and no hardware on show.", size: size([30, 22, 44], [22, 18, 30], [20, 16, 24]), pick: LEG, make: (k, p) => table(k, { ...p, over: 1, inset: 2.5, rail: 4.7, r: 4 }) },
    kidchair: { name: "Kids' chair", cat: "kids", text: "The dining chair, at the right size for a small person.", size: size([12.5, 11, 16], [14, 13, 16], [22, 19, 27]), more: { sh: ["Seat height", 11, 9, 14] }, fit: (v) => { v.sh = Math.min(v.sh, v.H - 8); }, make: (k, p) => seat(k, { ...p, slats: 1 }) },
    toys: { name: "Toy box", cat: "kids", text: "The lid lifts right off, so there's no hinge to pinch fingers.", size: size([32, 20, 42], [17, 14, 22], [18, 14, 24]), make: (k, p) => bin(k, { ...p, lid: true }) },
    feeder: { name: "Raised pet feeder", cat: "kids", text: "Two bowls at a comfortable height.", size: size([20, 16, 28], [11, 9, 14], [8, 5, 16]), more: { bowl: ["Bowl opening", 6, 4, 8, 0.25] }, make: (k, p) => { const b = Math.min(p.bowl, p.D - 2, p.W / 2 - 2.6), t = table(k, { ...p, over: 0.5, inset: 0.75, rail: clamp(p.H - T - 2.4, 2, 5), rails: [1], hold: false, a: 1.8, f: 2, r: 1.5 }); for (const x of [0.5 + (p.W / 2 - 0.5) / 2 + 0.55, p.W - 0.5 - (p.W / 2 - 0.5) / 2 - 0.55]) t.H.push(circle(x, (p.D - 0.9) / 2 - 0.0, b / 2)); } },
    cat: { name: "Cat house", cat: "kids", text: "A box with a round door, and a lid that lifts off for cleaning.", size: size([17, 15, 24], [16, 14, 20], [16, 14, 20]), make: (k, p) => bin(k, { ...p, lid: true, front: (b) => circle(b.L / 2, b.w * 0.47, Math.min(4, b.w * 0.34, b.L * 0.34)) }) },
    laptop: { name: "Laptop stand", cat: "desk", text: "Lifts the screen up and slopes the keyboard.", size: size([16.5, 13, 20], [10.5, 9.5, 13], [6.5, 5, 9]), make: laptop },
    riser: { name: "Monitor riser", cat: "desk", text: "Brings the screen up and clears space for a keyboard.", size: size([30, 16, 50], [10, 8, 13], [5.5, 4.5, 8]), make: (k, p) => table(k, { ...p, over: 0.5, inset: 1.5, rail: clamp(p.H - T - 1.8, 1.9, 5), rails: [1], hold: false, a: 1.2, f: 2.2, r: 1 }) },
    plant: { name: "Plant stand", cat: "desk", text: "Gets one good plant up into the light.", size: size([12, 9, 18], null, [18, 8, 32]), same: true, pick: SHAPE, make: (k, p) => onStar(k, { ...p, over: 1, taper: 0.06 }) },
    planter: { name: "Planter box", cat: "desk", text: "A long box on feet, with drain holes in the bottom.", size: size([30, 16, 46], [12, 10, 18], [16, 11, 28]), make: (k, p) => { const q = bin(k, { ...p, zb: Math.max(2.6, p.H - 11), P: feet(p.D, p.H, { a: Math.max(1.6, p.H - 12.2) }) }), n = Math.max(2, Math.round(p.W / 9)); for (let i = 0; i < n; i++) q.bt.H.push(circle(3 + (q.bt.L - 6) * i / (n - 1), q.bt.w / 2, 0.25)); k.notes.push("Line it with plastic or paint the inside before adding soil."); } },
  };
  function lounge(k, p) {
    const { W, D, H } = p, P = [[0, 0, 0.25], [3.4, 0, 0.25], [5.4, 7, 3], [D - 11.5, 5.4, 3], [D - 7, 0, 0.25], [D - 3.2, 0, 0.25], [D - 5.4, 10, 4], [D, H, 1.2], [D - 3.6, H, 1.2], [D - 9.6, 13, 2], [0, 15.4, 1.5]]; k.deep = D; k.pair(W, P); const a = Math.atan2(-2.4, D - 9.6) / rad, c = Math.cos(a * rad), s = Math.sin(a * rad), d = 0.8 + T;
    k.span("Seat", { y: 1 + s * d, z: 15.4 + Math.tan(a * rad) * 1 - c * d, a, w: D - 11.6, kind: "Seat", ex: [0, -0.2, 0.25] }); k.span("Front rail", { y: 3 + T, z: 15.4 + Math.tan(a * rad) * 3 - 0.9 - T - 4.75, a: 90, w: 4.6 });
    const A = [D - 7.5, 12], B = [D - 1.8, H], l = Math.hypot(B[0] - A[0], B[1] - A[1]), g = Math.atan2(B[1] - A[1], B[0] - A[0]), n = 3, w = Math.min(4.8, (l - 4.2) / n - 0.7); for (let i = 0; i < n; i++) { const q = l - 0.8 - w - (n - 1 - i) * (w + 0.9); k.span(`Back slat ${i + 1}`, { y: A[0] + Math.cos(g) * q + Math.sin(g) * T / 2, z: A[1] + Math.sin(g) * q - Math.cos(g) * T / 2, a: g / rad, w, kind: "Back", ex: [0, 0.6, 0.1] }); }
  }
  function stepStool(k, { W, D, H }) {
    const y = D - 8.6, h = H - T, m = H / 2 - T, P = [[0, 0, 0.25], [2.4, 0, 0.25], [3.4, 2.2, 1], [D - 3.9, 2.2, 1], [D - 2.9, 0, 0.25], [D - 0.5, 0, 0.25], [D - 0.5, h, 0], [y + 0.5, h, 0], [y + 0.5, m, 0], [0, m, 0]]; k.deep = D; k.mid = W / 2; k.A = k.side(1, "Left side", P); k.B = k.side(W - 1 - T, "Right side", P.map((q) => q.slice()));
    k.span("Upper rail", { y: y + 1.3 + T, z: h - 5.02, a: 90, w: 5 }); k.span("Back rail", { y: D - 1.3, z: h * 0.42 - 2.5, a: 90, w: 5 }); k.span("Front rail", { y: 1.1 + T, z: m - 4.72, a: 90, w: Math.min(4.7, m - 2) });
    k.cap("Top step", { x0: 0, x1: W, y0: y, y1: D, z: h, on: [k.A, k.B].map((q) => [q, 6, [y + 4.3 - 1.9 + 0.55, D - 2.3], 1.7]) }); k.cap("Lower step", { x0: 0, x1: W, y0: -0.5, y1: y + 0.48, z: m, r: 0.5, ex: [0, -0.5, 0.5], on: [k.A, k.B].map((q) => [q, 8, [y * 0.24 + 0.2, y * 0.74], 1.5]) }); k.notes.push("Glue both steps down, even if the rest is bolted.");
  }
  function openings(k, p) {
    const { W, D, H, c } = p, [lo, hi] = shelves(k, { ...p, zs: [3.6, H - T - 0.9], rails: [0, 1], names: ["Bottom", "Top shelf"] }), x0 = T, w = W - 2 * T; for (let i = 1; i < c; i++) k.divider(`Divider ${i}`, lo, hi, x0 + w * i / c, 1, D - 0.6 - T - 0.05);
    if (W > 44) { const z = 3.6; k.span("Front rail", { y: 1.4 + T, z: z - 3.3, a: 90, w: 3, bolt: false }); }
  }
  function wallShelf(k, { W, D, H, n }) { const P = [[0, 0, 2.5], [D, 0, 0.5], [D, H, 0.5], [0, H, 2.5]]; k.deep = D; k.pair(W, P, 2); const z = even(H > 14 || n > 1 ? 1.8 : 1.8, H - 7.2, n); z.forEach((q, i) => k.span(`Shelf ${i + 1}`, { y: 0.75, z: q, w: D - 1.5 })); const b = k.span("Hanging rail", { y: D - 0.5, z: H - 5.4, a: 90, w: 4.7, ex: [0, 0.6, 0] }); for (const f of W > 20 ? [(b.L - 16) / 2, (b.L + 16) / 2] : [b.L / 2 - 4, b.L / 2 + 4]) { b.H.push(circle(f, 2.35, 0.11)); k.wall++; } }
  function magazine(k, { W, D, H }) { const P = [[1.2, 0, 0.25], [3.4, 0, 0.25], [4.2, 1.4, 0.8], [D - 4.2, 1.4, 0.8], [D - 3.4, 0, 0.25], [D - 1.2, 0, 0.25], [D, H, 1.5], [0, H, 1.5]]; k.deep = D; k.pair(W, P); const c = D / 2, w = (H - 5.2) * 0.9; k.span("Bottom", { y: c - 1.55, z: 2.5, w: 3.1, bolt: false }); k.span("Front", { y: c - 1.1, z: 3.9, a: 106, w, kind: "Front and back", ex: [0, -0.7, 0] }); k.span("Back", { y: c + 1.1 + T, z: 3.9 + 0.2, a: 74, w, kind: "Front and back", ex: [0, 0.7, 0] }); }
  function laptop(k, { W, D, H }) { const P = [[0, 0, 0.3], [D, 0, 0.3], [D, H, 0.8], [D - 1.6, H, 0.8], [0, 2.9, 0.6]], a = Math.atan2(H - 2.9, D - 1.6), c = Math.cos(a), s = Math.sin(a), d = 0.75 + T; k.deep = D; k.pair(W, P, 2); const w = (D - 1.6) / c - 2.9; k.span("Platform", { y: 1.9 * c + s * d, z: 2.9 + 1.9 * s - c * d, a: a / rad, w }); k.span("Front lip", { y: 0.75 + T * 0 + 1.05 * c + s * 2.05 - 0.55, z: 2.9 + 1.05 * s - c * 2.05 + 0.0, a: a / rad + 90, w: 1.9, bolt: false, ex: [0, -0.7, 0] }); k.span("Back rail", { y: D - 0.75, z: 0.8, a: 90, w: Math.min(4.7, H - 3.2), ex: [0, 0.6, 0] }); }
  function bed(k, { H, mattress }) {
    const [W, D] = { twin: [39, 75], full: [54, 75], queen: [60, 80], king: [76, 80] }[mattress], h = H - T, n = W > 65 ? 5 : W > 45 ? 3 : 2, xs = even(6, W - 6 - T, n), ys = even(6, D - 6 - T, 5); k.deep = D; k.mid = W / 2; const cx = (W - T) / 2; if (n > 2) xs[(n - 1) / 2] = cx;
    const long = xs.map((x, i) => k.board(`Long rail ${i + 1}`, "Long rails", [x, 1.5, 0], [0, 1, 0], [0, 0, 1], feet(D - 3, h, { f: 5, a: h * 0.28, s: 2, r: 0.5 }), [0, 0, -0.1])), cross = ys.map((y, i) => k.board(`Cross rail ${i + 1}`, "Cross rails", [1.5, y + T, 0], [1, 0, 0], [0, 0, 1], feet(W - 3, h, { f: 3, a: 0.6, s: 0.6, r: 0 }), [0, 0, 0.35])), m = h / 2 + 0.3;
    for (const a of long) for (const b of cross) { k.feat(a, 6, [b.o[1] - T / 2 - 1.5, h], T + SLACK, { k: "slot", d: h - m + 0.01 }); k.feat(b, 2, [a.o[0] + T / 2 - 1.5, 0.6], T + SLACK, { k: "slot", d: m - 0.6 + 0.01 }); k.laps++; }
    const q = n > 2 ? [[0, W / 2], [W / 2, W]] : [[0, W]]; q.forEach(([x0, x1], i) => k.cap(q.length > 1 ? `Deck ${i + 1}` : "Deck", { x0: x0 + (i ? 0.03 : 0), x1: x1 - (q.length > 1 && !i ? 0.03 : 0), y0: 0, y1: D, z: h, r: 0.5, on: [cross[0], cross[2], cross[4]].map((b) => [b, 6, [x0 + (x1 - x0) * (q.length > 1 ? (i ? 0.72 : 0.28) : 0.3) - 1.5, ...(q.length > 1 ? [] : [W * 0.7 - 1.5])], 3]) }));
    k.notes.push(`For a ${mattress} mattress, ${W}″ × ${D}″.`, "Leave the deck loose so the bed comes apart for moving.");
  }

  /* ---------- the piece being designed ---------- */
  let el = null, R = {}, ro = null, timer = 0, kit = null, id = "", S = null; const saved = {}, form = { name: "", email: "", phone: "", notes: "" }; let cat = "all";
  const fresh = (i) => { const q = ITEMS[i], s = { t: 0.75, bolts: true, finish: "oak", qty: 1, v: {} }; for (const k of ["W", "D", "H"]) if (q.size[k]) s.v[k] = q.size[k][0]; for (const k in q.more || {}) s.v[k] = q.more[k][1]; for (const k in q.pick || {}) s.v[k] = (q.usual || {})[k] || Object.keys(q.pick[k][1])[0]; return s; };
  function make(i, s) { const q = ITEMS[i], k = Kit(), p = { ...s.v }; if (q.fit) { q.fit(s.v); Object.assign(p, s.v); } T = s.t; BOLTS = s.bolts; if (q.same) p.D = p.W; q.make(k, p); k.done(); const b = box(k); k.size = b; return k; }
  function box(k) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const b of k.boards) for (const s of b.rim) for (const p of s) for (const z of [0, T]) { const q = at(b, p[0], p[1], z); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); } } return { lo, hi }; }
  const at = (b, x, y, z) => add(add(add(b.o, b.u, x), b.v, y), b.n, z);
  const area = (b) => b.size[0] * b.size[1], sheetsOf = (k, n = 1) => Math.max(1, Math.ceil(k.boards.reduce((a, b) => a + (b.size[0] + 0.5) * (b.size[1] + 0.5), 0) * n / (SHEET[0] * SHEET[1]) / 0.8));
  function partList(k) { const m = new Map(); for (const b of k.boards) { const n = b.name.replace(/^(Left|Right) /, "").replace(/ \d+$/, ""), key = n + "|" + b.size.map(r2).join(); const g = m.get(key) || { name: n.charAt(0).toUpperCase() + n.slice(1), n: 0, size: b.size }; g.n++; m.set(key, g); } return [...m.values()]; }
  const plural = (n, a, b = a + "s") => `${n} ${n === 1 ? a : b}`;
  function hardware(k) { const o = []; if (k.bolts) o.push(`${k.bolts} bolts, 1/4-20 × ${boltL()}″, with nuts`); if (k.screws) o.push(`${k.screws} wood screws, ${k.boards.some((b) => b.name.startsWith("Lid strip")) ? (T > 0.9 ? "1-3/4" : "1-1/4") : T > 0.9 ? "2-3/4" : "2"}″`); if (k.wall) o.push(`${k.wall} wall screws or anchors`); return o; }
  function steps(k) {
    const has = (n) => k.boards.some((b) => b.kind === n || b.name.startsWith(n)), o = [], bolts = k.bolts > 0;
    if (k.laps && !k.A) { if (has("Uprights")) o.push("Lay the uprights down with their slots facing up, and push each shelf into the slots until the edges line up."); else if (has("Long rails")) o.push("Stand the long rails up, and drop the cross rails down into their slots."); else o.push("Stand the first base board up, and slide the second one down over it until both sit flat on the floor."); }
    if (k.A) { if (has("Dividers")) o.push("Stand the dividers in the bottom board, and lower the top shelf onto their tabs."); o.push(`Push the tabs of every rail and shelf into the left side, then press the right side on.${bolts ? " Put a nut in each pocket, and tighten the bolts through the sides." : " Glue each tab, and clamp it until it's dry."}`); }
    if (has("Top strip")) o.push("Lower the top onto the tabs of the sides. Put the loose spacers on the strips, and screw up through both into the top."); else if (has("Lid")) o.push("Screw the strips to the underside of the lid, so it drops in place and can't slide."); else if (has("Deck")) o.push("Lower the deck onto the tabs."); else if (k.caps) o.push("Lower the top onto the tabs. A little glue in the tabs makes it permanent.");
    if (k.wall) o.push("Hang it with screws through the back rail into studs, or use anchors."); if (k.tall) o.push("Fix it to the wall so it can't tip over."); return [...o, ...k.notes];
  }

  /* ---------- 3D ---------- */
  const lin = (c) => new THREE.Color(c).convertSRGBToLinear(), tex = {};
  function wood(name, turn) { const k = name + turn; if (tex[k]) return tex[k]; const t = new THREE.TextureLoader().load(`images/wood-${name}.jpg`, () => draw()); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; t.repeat.set(1 / 34, 1 / 15); if (turn) t.rotation = Math.PI / 2; return (tex[k] = t); }
  function initGL() {
    if (R.r) return; const r = Site.make3D(() => { R = {}; }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.outputEncoding = THREE.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 3000); sc.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7a68, 0.7)); const sun = new THREE.DirectionalLight(0xfff1dc, 0.85); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.1; sc.add(sun, sun.target); const f = new THREE.DirectionalLight(0xdfe9ff, 0.22); f.position.set(1, 0.3, 0.6); sc.add(f);
    Object.assign(R, { r, sc, cam, sun, yaw: -0.6, pitch: 0.3, zoom: 1, apart: 0 });
  }
  function shapeOf(b) { const path = (P, L) => { P.moveTo(...L[0][0]); for (const s of L) s.length === 2 ? P.lineTo(...s[1]) : P.bezierCurveTo(...s[1], ...s[2], ...s[3]); return P; }, s = path(new THREE.Shape(), b.rim); s.holes = b.H.map((h) => path(new THREE.Path(), h)); return s; }
  const V3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
  function build3D(k, s) {
    const g = new THREE.Group(), [, color, tx] = FINISH[s.finish], ply = lin(tx ? "#e0c79c" : color), faces = {}, face = (turn) => faces[turn] = faces[turn] || new THREE.MeshStandardMaterial({ map: tx ? wood(tx, turn) : null, color: tx ? 0xffffff : lin(color), roughness: 0.6 }), edge = new THREE.MeshStandardMaterial({ color: ply, roughness: 0.75 }), ink = new THREE.LineBasicMaterial({ color: tx === "walnut" || s.finish === "black" || s.finish === "navy" ? 0x1a120c : 0x5a4330, transparent: true, opacity: 0.55 });
    for (const b of k.boards) { const geo = new THREE.ExtrudeGeometry(shapeOf(b), { depth: T, bevelEnabled: false, curveSegments: 7 }), m = new THREE.Mesh(geo, [face(b.grain === "v" ? 1 : 0), edge]); m.matrixAutoUpdate = false; m.userData.b = b; m.castShadow = m.receiveShadow = true; g.add(m); const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), ink); e.matrixAutoUpdate = false; e.userData.b = b; g.add(e); }
    return g;
  }
  function place() {      // where each board sits, together or pulled apart
    if (!R.g) return; const { lo, hi } = kit.size, big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), far = R.apart * (big * 0.24 + 4); for (const m of R.g.children) { const b = m.userData.b; if (!b) continue; m.matrix.makeBasis(V3(b.u), V3(b.v), V3(b.n)).setPosition(V3(add(b.o, b.ex, far))); m.matrixWorldNeedsUpdate = true; }
  }
  function draw() {
    if (!R.r || !R.g) return; const { cam, yaw, pitch } = R, { lo, hi } = kit.size, k = 1 + R.apart * 0.5, w = hi[0] - lo[0], d = hi[1] - lo[1], h = hi[2] - lo[2], c = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2, -(lo[1] + hi[1]) / 2), rr = Math.hypot(w, d, h) / 2 * k, a = Math.min(1, cam.aspect), dist = rr / Math.sin(14 * rad) / a * 1.03 * R.zoom;
    cam.position.set(c.x + dist * Math.sin(yaw) * Math.cos(pitch), c.y + dist * Math.sin(pitch), c.z + dist * Math.cos(yaw) * Math.cos(pitch)); cam.near = dist / 50; cam.far = dist * 6; cam.updateProjectionMatrix(); cam.lookAt(c); R.r.render(R.sc, cam);
  }
  function rebuild() {
    const was = JSON.stringify(S.v); kit = make(id, S); if (JSON.stringify(S.v) !== was && el) el.querySelectorAll("[data-v]").forEach((i) => { if (+i.value !== S.v[i.dataset.v]) { i.value = S.v[i.dataset.v]; i.dispatchEvent(new Event("sync")); } }); if (!R.r) return; if (R.g) { R.sc.remove(R.g); R.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    R.g = build3D(kit, S); R.sc.add(R.g); const { lo, hi } = kit.size, big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.6;
    const fl = new THREE.Mesh(new THREE.CircleGeometry(big * 1.6, 48), new THREE.ShadowMaterial({ opacity: 0.16 })); fl.rotation.x = -Math.PI / 2; fl.position.set((lo[0] + hi[0]) / 2, lo[2] - 0.05 - (id === "wall" ? 2 : 0), -(lo[1] + hi[1]) / 2); fl.receiveShadow = true; R.g.add(fl); R.floor = fl;
    R.sun.position.set((lo[0] + hi[0]) / 2 - big * 0.7, big * 1.3, big * 0.9 - lo[1]); R.sun.target.position.set((lo[0] + hi[0]) / 2, 0, -(lo[1] + hi[1]) / 2); const c = R.sun.shadow.camera; c.left = c.bottom = -big; c.right = c.top = big; c.near = 1; c.far = big * 4; c.updateProjectionMatrix(); place(); draw(); summary();
  }
  function glide(to) { const from = R.apart, t0 = performance.now(), own = (glide.n = (glide.n || 0) + 1), go = (t) => { if (own !== glide.n || !R.g) return; const q = clamp((t - t0) / 450, 0, 1); R.apart = from + (to - from) * q * q * (3 - 2 * q); if (R.floor) R.floor.visible = R.apart < 0.05; place(); draw(); if (q < 1) requestAnimationFrame(go); }; requestAnimationFrame(go); }

  /* ---------- the file ---------- */
  const COLORS = { Sides: [176, 128, 82], Shelves: [205, 165, 110], Rails: [150, 105, 70], Top: [215, 180, 130], Strips: [150, 150, 150] };
  async function step() { await Site.loadScript("step.js"); const Q = window.StepFile, F = Q.Step(`AMARIOWORKS ${ITEMS[id].name}`), lay = {}; T = S.t; for (const b of kit.boards) { const f = F.body(b.name, (x, y, z) => { const p = at(b, x, y, z); return [p[0], p[1], p[2]]; }, lay[b.kind] = lay[b.kind] || { name: b.kind, color: COLORS[b.kind] || [190, 145, 95] }); f.block(Q.ccw(b.rim), b.H.map(Q.ccw), 0, T); f.done(); } return F.file(); }
  const shot = () => new Promise((res) => { draw(); R.r.flush(); const cv = R.r.domElement, o = document.createElement("canvas"), k = Math.min(1, 1500 / cv.width); o.width = cv.width * k; o.height = cv.height * k; const x = o.getContext("2d"); x.fillStyle = "#efe9df"; x.fillRect(0, 0, o.width, o.height); x.drawImage(cv, 0, 0, o.width, o.height); o.toBlob(res, "image/jpeg", 0.88); });
  const settings = () => { const q = ITEMS[id], { lo, hi } = kit.size; return { Piece: q.name, Size: `${inch(hi[0] - lo[0])} wide × ${inch(hi[1] - lo[1])} deep × ${inch(hi[2] - lo[2])} high`, ...Object.fromEntries(Object.entries(q.more || {}).map(([k, m]) => [m[0], r2(S.v[k]) + (m[4] === 1 ? "" : "″")])), ...Object.fromEntries(Object.entries(q.pick || {}).map(([k, m]) => [m[0], m[1][S.v[k]]])), "Wood or color": FINISH[S.finish][0], "Board thickness": inch(S.t), "Joined with": kit.bolts ? "Tabs and bolts" : kit.A ? "Tabs and glue" : "Slots and tabs, no hardware" }; };
  async function send() {
    const note = $("fp-note"), say = (m) => { note.textContent = m; note.classList.add("err"); }; if (!form.name.trim()) { $("fp-name").focus(); return say("Please add your name."); } if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) { $("fp-email").focus(); return say("Please add an email address so we can reply."); }
    const btn = $("fp-send"); btn.disabled = true; btn.textContent = "Preparing files…"; Site.loading(true);
    try {
      glide.n = (glide.n || 0) + 1; const keep = [R.yaw, R.pitch, R.zoom, R.apart]; Object.assign(R, { yaw: -0.6, pitch: 0.3, zoom: 1, apart: 0 }); R.floor.visible = true; place(); const a = await shot(); R.apart = 1; R.floor.visible = false; place(); const b = await shot(); [R.yaw, R.pitch, R.zoom, R.apart] = keep; R.floor.visible = R.apart < 0.05; place(); draw();
      const solid = { blob: await step(), name: `${id}-flat-pack.step` }, big = solid.blob.size > 1.5e6 && typeof CompressionStream !== "undefined", files = [{ blob: a, name: `${id}-together.jpg` }, { blob: b, name: `${id}-apart.jpg` }, big ? { blob: await Site.pack([solid]), name: `${id}-flat-pack-step.zip` } : solid];
      Site.sendOrder({ subject: `Flat pack order: ${ITEMS[id].name} from ${form.name.trim()}`, thanks: "flat-pack", files, fields: { "Project type": "Flat pack furniture", ...settings(), "How many": String(S.qty), Name: form.name.trim(), email: form.email.trim(), Phone: form.phone.trim(), "3D file": `${big ? `${id}-flat-pack-step.zip (unzip it first), with ` : ""}${solid.name}: every part as its own solid at true size, standing in place, on layers by type. No part is over ${SHEET[0]}″ × ${SHEET[1]}″. Slots are ${SLACK}″ wider than ${inch(S.t)} board: measure your sheet and adjust if it runs thick or thin. Inside corners have reliefs for a ${bit() === 0.125 ? "1/4" : "1/8"}″ bit`, "Parts for one": partList(kit).map((g) => `${g.n} × ${g.name} ${inch(g.size[0])} × ${inch(g.size[1])}`).join(" | "), "Hardware for one": hardware(kit).join(", ") || "None", Material: `about ${plural(sheetsOf(kit, S.qty), "sheet")} (4 × 8 ft) for ${S.qty}`, "How it goes together": steps(kit).map((s, i) => `${i + 1}. ${s}`).join(" "), Notes: form.notes.trim(), "Files attached": files.map((f) => f.name).join(", ") } });
    } catch (err) { btn.disabled = false; btn.innerHTML = 'Send my order <span class="arr">→</span>'; say(err.message); }
    Site.loading(false);
  }

  /* ---------- the catalog page ---------- */
  const dims = (i) => { const s = ITEMS[i].size; return i === "bed" ? "Twin to king" : `${s.W[0]}″ × ${(s.D || s.W)[0]}″ × ${s.H[0]}″`; };
  function catalog() {
    const list = Object.entries(ITEMS).filter(([, q]) => cat === "all" || q.cat === cat);
    el.innerHTML = `<div class="chips fp-cats" role="group" aria-label="Kind of furniture">${Object.entries(CATS).map(([k, t]) => `<button type="button" class="chip${k === cat ? " on" : ""}" data-cat="${k}" aria-pressed="${k === cat}">${t}<span class="cnt">${k === "all" ? Object.keys(ITEMS).length : Object.values(ITEMS).filter((q) => q.cat === k).length}</span></button>`).join("")}</div>
      <div class="fp-grid">${list.map(([i, q]) => `<a class="fp-card" href="#/design/flatpack/${i}"><span class="fp-pic"><img src="images/flatpack/${i}.webp" alt="" width="480" height="400" loading="lazy"></span><b>${esc(q.name)}</b><span class="fp-text">${esc(q.text)}</span><span class="fp-dims">${dims(i)}</span></a>`).join("")}</div>
      <p class="tool-note" style="margin-top:22px">Don't see what you need? <a href="#/design/furniture">Ask us to draw it</a>.</p>`;
    el.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => { cat = b.dataset.cat; catalog(); }));
  }

  /* ---------- the page for one piece ---------- */
  const range = (k, label, [v, lo, hi, st = 0.5], unit = "″") => `<label class="range"><span>${label}${unit ? " (in)" : ""}</span><output data-u="${unit}">${r2(v)}${unit}</output><input type="range" data-v="${k}" min="${lo}" max="${hi}" step="${st}" value="${r2(v)}"></label>`;
  const chip = (g, k, label, on, color) => `<button type="button" class="chip${on ? " on" : ""}" data-g="${g}" data-k="${k}" aria-pressed="${!!on}">${color ? `<span class="swatch" style="background:${color}"></span>` : ""}${esc(label)}</button>`;
  function summary() {
    const s = $("fp-summary"); if (!s) return; const row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`, { lo, hi } = kit.size;
    s.innerHTML = row("Finished size", `${inch(hi[0] - lo[0])} × ${inch(hi[1] - lo[1])} × ${inch(hi[2] - lo[2])}`) + partList(kit).map((g) => row(`${g.n} × ${esc(g.name)}`, `${inch(g.size[0])} × ${inch(g.size[1])}`)).join("") + row("Hardware", hardware(kit).join("<br>") || "None") + row("Material", `about ${plural(sheetsOf(kit, S.qty), "sheet")} (4 × 8 ft)${S.qty > 1 ? ` for ${S.qty}` : ""}`);
    $("fp-steps").innerHTML = steps(kit).map((t) => `<li>${esc(t)}</li>`).join("");
  }
  function panel() {
    const q = ITEMS[id], sz = ["W", "D", "H"].filter((k) => q.size[k]).map((k) => range(k, q.same && k === "W" ? "Width and depth" : L[k], [S.v[k], ...q.size[k].slice(1)])).join(""), more = Object.entries(q.more || {}).map(([k, m]) => range(k, m[0], [S.v[k], m[2], m[3], m[4]], m[4] === 1 ? "" : "″")).join(""), pick = Object.entries(q.pick || {}).map(([k, m]) => `<div class="adj-label" style="margin:14px 0 8px">${m[0]}</div><div class="chips">${Object.entries(m[1]).map(([v, t]) => chip("v:" + k, v, t, S.v[k] === v)).join("")}</div>`).join("");
    return `<div><h3><i>1</i>Size</h3><div class="sl-two">${sz}${more}</div>${pick}</div>
      <div><h3><i>2</i>Wood or color</h3><div class="chips">${Object.entries(FINISH).map(([k, f]) => chip("finish", k, f[0], S.finish === k, f[1])).join("")}</div></div>
      ${Site.more("fp", "More options", `<div class="adj-label">Board thickness</div><div class="chips">${chip("t", "0.75", "3/4″", S.t === 0.75)}${chip("t", "1", "1″, heavier", S.t === 1)}</div>${kit && kit.A ? `<div class="adj-label" style="margin-top:14px">Hold it together with</div><div class="chips">${chip("bolts", "1", "Bolts, comes apart", S.bolts)}${chip("bolts", "", "Glue, permanent", !S.bolts)}</div>` : ""}`)}
      ${Site.more("fp-box", "Parts and hardware", `<div class="summary" id="fp-summary"></div>`)}${Site.more("fp-how", "How it goes together", `<ol class="fp-steps" id="fp-steps"></ol>`)}`;
  }
  function wirePanel() { Site.numberBoxes($("fp-controls")); summary(); }
  function piece() {
    const q = ITEMS[id], ids = Object.keys(ITEMS).filter((i) => i !== id && ITEMS[i].cat === q.cat).slice(0, 4); S = saved[id] = saved[id] || fresh(id); kit = make(id, S);
    el.innerHTML = `<div class="carve"><div class="carve-stage"><div class="viewer" id="fp-view"><div class="view-tabs" role="group" aria-label="View"><button type="button" data-apart="0" class="on">Together</button><button type="button" data-apart="1">Apart</button></div><div class="viewer-tools"><span class="pill views"><button type="button" data-reset>Reset view</button></span></div></div></div>
      <div class="panel"><div id="fp-controls" style="display:grid;gap:22px">${panel()}</div>
        <div><h3><i>3</i>Send it to us</h3><div style="display:grid;gap:12px">
          <div class="row2"><label class="fld">Name *<input id="fp-name" autocomplete="name" value="${esc(form.name)}"></label><label class="fld">Phone<input id="fp-phone" type="tel" autocomplete="tel" value="${esc(form.phone)}"></label></div>
          <div class="row2"><label class="fld">Email *<input id="fp-email" type="email" autocomplete="email" value="${esc(form.email)}"></label><label class="fld">How many?<input id="fp-qty" type="number" min="1" max="200" step="1" value="${S.qty}"></label></div>
          <label class="fld">Notes (optional)<textarea id="fp-notes" placeholder="Delivery, deadline, changes you'd like…">${esc(form.notes)}</textarea></label>
          <button class="btn" type="button" id="fp-send">Send my order <span class="arr">→</span></button>
          <p class="form-note muted" id="fp-note" style="font-size:13px">We'll check it and email you a price. Nothing is cut until you say yes.</p></div></div></div></div>
      <h2 class="order-q" style="margin-top:44px">More like this</h2><div class="fp-grid">${ids.map((i) => `<a class="fp-card" href="#/design/flatpack/${i}"><span class="fp-pic"><img src="images/flatpack/${i}.webp" alt="" width="480" height="400" loading="lazy"></span><b>${esc(ITEMS[i].name)}</b><span class="fp-dims">${dims(i)}</span></a>`).join("")}</div>`;
    for (const k of ["name", "phone", "email", "notes"]) $("fp-" + k).addEventListener("input", (e) => (form[k] = e.target.value));
    $("fp-qty").addEventListener("input", (e) => { S.qty = clamp(Math.round(+e.target.value) || 1, 1, 200); summary(); }); $("fp-send").addEventListener("click", send);
    const c = $("fp-controls"); c.addEventListener("input", (e) => { const i = e.target, k = i.dataset.v, v = parseFloat(i.value); if (i.type !== "range" || !k || !Number.isFinite(v)) return; S.v[k] = v; clearTimeout(timer); timer = setTimeout(rebuild, 20); });
    c.addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (!b) return; const { g, k } = b.dataset; if (g.startsWith("v:")) S.v[g.slice(2)] = k; else S[g] = g === "t" ? +k : g === "bolts" ? !!k : k; rebuild(); c.innerHTML = panel(); wirePanel(); });
    wirePanel(); initGL(); Object.assign(R, { yaw: -0.6, pitch: 0.3, zoom: 1, apart: 0 }); const v = $("fp-view"); v.prepend(R.r.domElement); ro && ro.disconnect(); ro = new ResizeObserver(() => { const w = v.clientWidth, h = v.clientHeight; R.r.setSize(w, h, false); R.cam.aspect = w / Math.max(1, h); draw(); }); ro.observe(v); rebuild();
    v.querySelectorAll("[data-apart]").forEach((b) => b.addEventListener("click", () => { v.querySelectorAll("[data-apart]").forEach((o) => o.classList.toggle("on", o === b)); glide(+b.dataset.apart); })); v.querySelector("[data-reset]").addEventListener("click", () => { Object.assign(R, { yaw: -0.6, pitch: 0.3, zoom: 1 }); draw(); });
    const pts = new Map(); let pinch = 0; v.style.cursor = "grab";
    v.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; v.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    v.addEventListener("pointermove", (e) => { const p = pts.get(e.pointerId); if (!p) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { R.yaw -= (e.clientX - p[0]) * 0.008; R.pitch = clamp(R.pitch + (e.clientY - p[1]) * 0.007, -0.5, 1.4); draw(); } else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { R.zoom = clamp(R.zoom * pinch / d, 0.3, 2.5); draw(); } pinch = d; } });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; }; v.addEventListener("pointerup", up); v.addEventListener("pointercancel", up); v.addEventListener("wheel", (e) => { e.preventDefault(); R.zoom = clamp(R.zoom * Math.exp(e.deltaY * 0.001), 0.3, 2.5); draw(); }, { passive: false });
  }
  window.FlatPack = {
    mount(target, item) { el = target; id = ITEMS[item] ? item : ""; const h = document.querySelector("#app h1"), d = document.querySelector("#app .desc"), c = document.querySelector("#app .crumbs"); if (id) { if (h) h.textContent = ITEMS[id].name; if (d) d.textContent = `${ITEMS[id].text} Set the size and wood, see it in 3D, and send it to us for a price.`; if (c) c.innerHTML = `<a href="#/tools">Tools</a><span>/</span><a href="#/design/flatpack">Flat pack furniture</a><span>/</span><span>${esc(ITEMS[id].name)}</span>`; piece(); } else catalog(); },
    unmount() { el = null; clearTimeout(timer); glide.n = (glide.n || 0) + 1; ro && ro.disconnect(); },
    _items: ITEMS, _make: (i, v = {}, o = {}) => { const s = { ...fresh(i), ...o }; Object.assign(s.v, v); return make(i, s); }, _step: async (i, v = {}, o = {}) => { const s = fresh(i); Object.assign(s, o); Object.assign(s.v, v); const was = [id, S, kit]; id = i; S = s; kit = make(i, s); const b = await step(); [id, S, kit] = was; return b; }, _state: () => S, _kit: () => kit, _R: () => R, _draw: draw, _place: place,
  };
})();
