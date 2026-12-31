/* AMARIOWORKS: writes real solids (STEP, inches): closed, smooth-edged bodies that open in Rhino as polysurfaces. */
(function () {
  "use strict";
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]), dot = (a, b) => a[0] * b[0] + a[1] * b[1], unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const bez = (c, t) => { const s = 1 - t, a = s * s * s, b = 3 * s * s * t, d = 3 * s * t * t, e = t * t * t; return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]]; };

  /* ---------- traced edges -> straight lines and smooth curves (a segment is [a, b] or [a, h1, h2, b]) ---------- */
  function fitCurve(P, t1, t2, tol, out) {      // Schneider's method: the fewest cubic curves that stay within tol
    const n = P.length - 1, d = len(sub(P[n], P[0]));
    if (n < 2 || (P.every((p) => Math.abs((p[0] - P[0][0]) * (P[n][1] - P[0][1]) - (p[1] - P[0][1]) * (P[n][0] - P[0][0])) / (d || 1) < tol * 0.35) && d > 1e-6)) { if (d > 1e-7) out.push([P[0], P[n]]); return; }
    let u = [0]; for (let i = 1; i <= n; i++) u.push(u[i - 1] + len(sub(P[i], P[i - 1]))); u = u.map((v) => v / u[n]); let c, worst, at;
    for (let pass = 0; pass < 5; pass++) {
      let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
      for (let i = 0; i <= n; i++) { const t = u[i], s = 1 - t, b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t, a1 = [t1[0] * b1, t1[1] * b1], a2 = [t2[0] * b2, t2[1] * b2], r = [P[i][0] - P[0][0] * (b0 + b1) - P[n][0] * (b2 + b3), P[i][1] - P[0][1] * (b0 + b1) - P[n][1] * (b2 + b3)]; c00 += dot(a1, a1); c01 += dot(a1, a2); c11 += dot(a2, a2); x0 += dot(a1, r); x1 += dot(a2, r); }
      const D = c00 * c11 - c01 * c01; let l = D > 1e-14 ? (x0 * c11 - x1 * c01) / D : 0, m = D > 1e-14 ? (c00 * x1 - c01 * x0) / D : 0; if (!(l > d * 0.02) || !(m > d * 0.02) || l > d * 3 || m > d * 3) l = m = d / 3;
      c = [P[0], [P[0][0] + t1[0] * l, P[0][1] + t1[1] * l], [P[n][0] + t2[0] * m, P[n][1] + t2[1] * m], P[n]]; worst = 0; at = n >> 1;
      for (let i = 1; i < n; i++) { const e = len(sub(bez(c, u[i]), P[i])); if (e > worst) { worst = e; at = i; } } if (worst < tol) { out.push(c); return; } if (worst > tol * 6) break;
      u = u.map((t, i) => { if (!i || i === n) return t; const q = sub(bez(c, t), P[i]), s = 1 - t, g = [0, 1].map((k) => 3 * (s * s * (c[1][k] - c[0][k]) + 2 * s * t * (c[2][k] - c[1][k]) + t * t * (c[3][k] - c[2][k]))), h = [0, 1].map((k) => 6 * (s * (c[2][k] - 2 * c[1][k] + c[0][k]) + t * (c[3][k] - 2 * c[2][k] + c[1][k]))), z = dot(g, g) + dot(q, h); return z ? Math.min(1, Math.max(0, t - dot(q, g) / z)) : t; }); for (let i = 1; i <= n; i++) if (u[i] < u[i - 1]) u[i] = u[i - 1];
    }
    at = Math.min(n - 1, Math.max(1, at)); const w = Math.min(4, at, n - at), v = unit(sub(P[at + w], P[at - w])); fitCurve(P.slice(0, at + 1), t1, [-v[0], -v[1]], tol, out); fitCurve(P.slice(at), v, t2, tol, out);
  }
  function smoothRun(P, tol, out, ta, tb) { const n = P.length - 1, w = Math.min(4, n); fitCurve(P, ta || unit(sub(P[w], P[0])), tb || unit(sub(P[n - w], P[n])), tol, out); }
  function loop(P, px) {      // P: every point of a traced closed edge, px: the size of one traced step
    const N = P.length, tol = px * 0.34, at = (i) => P[((i % N) + N) % N], w = Math.max(2, Math.min(5, Math.floor(N / 8))), turn = P.map((p, i) => { const a = sub(p, at(i - w)), b = sub(at(i + w), p); return Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], dot(a, b))); });
    let C = []; for (let i = 0; i < N; i++) { if (turn[i] < 0.66) continue; let top = true; for (let k = 1; k <= w; k++) if (turn[(i - k + N) % N] >= turn[i] || turn[(i + k) % N] > turn[i]) { top = false; break; } if (top) C.push(i); }
    const out = [];
    if (!C.length) { const h = N >> 1, a = unit(sub(at(3), at(-3))), b = unit(sub(at(h + 3), at(h - 3))); smoothRun(P.slice(0, h + 1), tol, out, a, [-b[0], -b[1]]); smoothRun([...P.slice(h), P[0]], tol, out, b, [-a[0], -a[1]]); return out; }
    if (C.length === 1) C.push((C[0] + (N >> 1)) % N); C.sort((a, b) => a - b);
    const runs = C.map((s, k) => { const e = k < C.length - 1 ? C[k + 1] : C[0] + N, q = []; for (let i = s; i <= e; i++) q.push(at(i).slice()); const m = q.length > 7 ? q.slice(2, -2) : q, a = m[0], b = m[m.length - 1], L = len(sub(b, a)) || 1; return { q, line: m.every((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L < px * 0.4) ? [a, b] : null }; });
    runs.forEach((r, k) => { const s = runs[(k + 1) % runs.length], p = r.q[r.q.length - 1]; let c = p;      // sharpen the corner where two straight edges meet
      if (r.line && s.line) { const [a, b] = r.line, [d, e] = s.line, u = sub(b, a), v = sub(e, d), D = u[0] * v[1] - u[1] * v[0]; if (Math.abs(D) > 0.2 * len(u) * len(v)) { const t = ((d[0] - a[0]) * v[1] - (d[1] - a[1]) * v[0]) / D, x = [a[0] + u[0] * t, a[1] + u[1] * t]; if (len(sub(x, p)) < px * 3) c = x; } }
      r.q[r.q.length - 1] = c; s.q[0] = c; });
    for (const r of runs) if (r.line) { if (len(sub(r.q[r.q.length - 1], r.q[0])) > 1e-6) out.push([r.q[0], r.q[r.q.length - 1]]); } else smoothRun(r.q, tol, out);
    return out;
  }
  const corners = (S) => S.flatMap((c) => c.length === 2 ? [c[0]] : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => bez(c, i / 8)));
  const area = (S) => { const p = corners(S); let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const ccw = (S) => area(S) < 0 ? S.slice().reverse().map((c) => c.slice().reverse()) : S;
  const poly = (P) => P.map((p, i) => [p, P[(i + 1) % P.length]]);
  function ring(o) {      // a board outline: exact lines and curves
    if (o.ellipse) { const [x, y, a, b] = o.ellipse, n = 8, d = 2 * Math.PI / n, k = 4 / 3 * Math.tan(d / 4), p = (t, q) => [x + a * (Math.cos(t) - q * Math.sin(t)), y + b * (Math.sin(t) + q * Math.cos(t))], S = Array.from({ length: n }, (_, i) => [p(i * d, 0), p(i * d, k), p((i + 1) * d, -k), p((i + 1) * d, 0)]); S.forEach((c, i) => { c[3] = S[(i + 1) % n][0]; }); return S; }
    const S = []; let c = null, first = null; for (const q of o.ops) { let e; if (q[0] === "M") { c = first = [q[1], q[2]]; continue; } if (q[0] === "Z") e = first; else e = q[0] === "L" ? [q[1], q[2]] : [q[3], q[4]]; if (first && len(sub(e, first)) < 1e-6) e = first; if (len(sub(e, c)) > 1e-6) S.push(q[0] === "Q" ? [c, [c[0] + (q[1] - c[0]) * 2 / 3, c[1] + (q[2] - c[1]) * 2 / 3], [e[0] + (q[1] - e[0]) * 2 / 3, e[1] + (q[2] - e[1]) * 2 / 3], e] : [c, e]); c = e; } return S;
  }

  /* ---------- the file ---------- */
  const num = (v) => { const s = (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6).replace(/0+$/, ""); return s; };
  function Step(title) {
    const L = [], had = new Map(), layers = new Map(), add = (s) => { L.push(s); return "#" + L.length; }, same = (s) => { let i = had.get(s); if (!i) had.set(s, (i = add(s))); return i; }, solids = [], txt = (s) => String(s).replace(/[^\x20-\x7e]/g, "-").replace(/'/g, "''").replace(/\\/g, "/");
    const pt = (p) => same(`CARTESIAN_POINT('',(${p.map(num).join()}))`), dir = (p) => { const l = Math.hypot(...p) || 1; return same(`DIRECTION('',(${p.map((v) => num(v / l)).join()}))`); };
    const line = (a, b) => add(`LINE('',${pt(a)},${same(`VECTOR('',${dir([b[0] - a[0], b[1] - a[1], b[2] - a[2]])},1.)`)})`);
    const plane = (p, n) => { const r = Math.abs(n[2]) > 0.9 * Math.hypot(...n) ? [1, 0, 0] : [0, 0, 1], k = (r[0] * n[0] + r[1] * n[1] + r[2] * n[2]) / (n[0] ** 2 + n[1] ** 2 + n[2] ** 2); return add(`PLANE('',${add(`AXIS2_PLACEMENT_3D('',${pt(p)},${dir(n)},${dir(r.map((v, i) => v - n[i] * k))})`)})`); };
    const spline = (P) => add(`B_SPLINE_CURVE_WITH_KNOTS('',3,(${P.map(pt).join()}),.UNSPECIFIED.,.F.,.F.,(4,4),(0.,1.),.UNSPECIFIED.)`);
    // a quarter circle drawn as a curve goes out as a real arc, so its center and radius can be read back
    const v3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), KQ = 0.5522847498;
    const arcOf = (P) => { if (P.length !== 4) return null; const [a, h, g, b] = P, t = v3(h, a, -1), r = Math.hypot(...t) / KQ, c = v3(a, t, 1 / KQ), e = Math.max(1e-6, r * 2e-3); if (!(r > 1e-5) || Math.abs(d3(b, c) - r) > e || d3(g, v3(b, v3(c, b, -1), KQ)) > e || Math.abs(d3(a, b) - r * Math.SQRT2) > e) return null; const o = v3(v3(a, b), c, -1), u = v3(a, o, -1), w = v3(b, o, -1); return { o, r, u, n: [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]] }; };
    const spot = (o, n, u) => add(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(n)},${dir(u)})`);
    function body(name, M = (x, y, z) => [x, y, z], layer = null) {      // M: where the flat drawing sits in space (must not mirror); layer: { name, color } puts the solid on a layer
      const V = new Map(), E = new Map(), faces = [], o = M(0, 0, 0), turn = (a) => { const q = M(...a); return [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; };
      const key = (p) => p.map((v) => Math.round(v * 1e6)).join(), vert = (p) => { const k = key(p); if (!V.has(k)) V.set(k, add(`VERTEX_POINT('',${pt(p)})`)); return V.get(k); };
      const edge = (P, curve) => { const q = !curve && layer && arcOf(P); const k = P.map(key).join(";"), r = P.slice().reverse().map(key).join(";"); if (E.has(k)) return [E.get(k), true]; if (E.has(r)) return [E.get(r), false]; const id = add(`EDGE_CURVE('',${vert(P[0])},${vert(P[P.length - 1])},${curve || (q ? add(`CIRCLE('',${spot(q.o, q.n, q.u)},${num(q.r)})`) : P.length === 2 ? line(P[0], P[1]) : spline(P))},.T.)`); E.set(k, id); return [id, true]; };
      const bound = (list, outer) => add(`${outer ? "FACE_OUTER_BOUND" : "FACE_BOUND"}('',${add(`EDGE_LOOP('',(${list.map(([id, f]) => add(`ORIENTED_EDGE('',*,*,${id},.${f ? "T" : "F"}.)`)).join()}))`)},.T.)`);
      const face = (bounds, surf, same) => faces.push(add(`ADVANCED_FACE('',(${bounds.join()}),${surf},.${same ? "T" : "F"}.)`));
      const up = (S, z) => S.map((c) => edge(c.map((p) => M(p[0], p[1], z)))), back = (l) => l.slice().reverse().map(([id, f]) => [id, !f]);
      const api = {
        edge, bound, face, plane, pt, add,
        flat(outer, holes, z, down) { const b = [outer, ...holes].map((S, i) => bound(!i === !down ? up(S, z) : back(up(S, z)), !i)); face(b, plane(M(outer[0][0][0], outer[0][0][1], z), turn([0, 0, down ? -1 : 1])), true); },      // loops all run anticlockwise
        wall(S, zin, zout) { if (zin === zout) return; const lo = Math.min(zin, zout), hi = Math.max(zin, zout), keep = zin > zout;
          for (const c of S) { const n = c.length - 1, at = (p, z) => M(p[0], p[1], z), a = edge(c.map((p) => at(p, lo))), b = edge(c.map((p) => at(p, hi))), v0 = edge([at(c[0], lo), at(c[0], hi)]), v1 = edge([at(c[n], lo), at(c[n], hi)]), l = [a, v1, [b[0], !b[1]], [v0[0], !v0[1]]], d = sub(c[n], c[0]);
            if (n === 1) face([bound(keep ? l : back(l), true)], plane(at(c[0], lo), turn(keep ? [d[1], -d[0], 0] : [-d[1], d[0], 0])), true);
            else if (layer && arcOf(c.map((p) => at(p, lo)))) { const q = arcOf(c.map((p) => at(p, lo))), z = turn([0, 0, 1]), left = q.n[0] * z[0] + q.n[1] * z[1] + q.n[2] * z[2] > 0; face([bound(keep ? l : back(l), true)], add(`CYLINDRICAL_SURFACE('',${spot(q.o, z, q.u)},${num(q.r)})`), left === keep); }
            else face([bound(keep ? l : back(l), true)], add(`SURFACE_OF_LINEAR_EXTRUSION('',${spline(c.map((p) => at(p, lo)))},${same(`VECTOR('',${dir(turn([0, 0, 1]))},1.)`)})`), keep); } },
        block(outer, holes, z0, z1) { api.flat(outer, holes, z1); api.flat(outer, holes, z0, true); api.wall(outer, z1, z0); for (const h of holes) api.wall(h, z0, z1); },
        done() { const id = add(`MANIFOLD_SOLID_BREP('${txt(name)}',${add(`CLOSED_SHELL('',(${faces.join()}))`)})`); solids.push(id); if (layer) { if (!layers.has(layer.name)) layers.set(layer.name, { color: layer.color, ids: [] }); layers.get(layer.name).ids.push(id); } },
      };
      return api;
    }
    // a carved surface: one smooth sheet through a grid of heights, with flat sides and back
    function relief(name, Z, nx, ny, W, H, zb) {
      const B = body(name), kn = (n) => { const m = n - 3; return { k: Array.from({ length: m + 1 }, (_, i) => i / m), g: Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 1; j <= 3; j++) s += Math.min(m, Math.max(0, i + j - 3)); return s / 3 / m; }) }; }, U = kn(nx), T = kn(ny), knots = (q) => `(${q.k.map((_, i) => i && i < q.k.length - 1 ? 1 : 4).join()})`, vals = (q) => `(${q.k.map(num).join()})`;
      const h = (gx, gy) => { const x = gx * (nx - 1), y = gy * (ny - 1), i = Math.min(nx - 2, x | 0), j = Math.min(ny - 2, y | 0), a = x - i, b = y - j, k = j * nx + i; return (Z[k] * (1 - a) + Z[k + 1] * a) * (1 - b) + (Z[k + nx] * (1 - a) + Z[k + nx + 1] * a) * b; };
      // a smooth sheet dips a little under its highest points: lift it so the top is exactly where it should be
      const g = U.g.map((gx) => T.g.map((gy) => h(gx, gy))); let want = -1e9, got = -1e9; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const v = g[i][j]; if (v > want) want = v; const q = (a, b) => g[Math.min(nx - 1, Math.max(0, a))][Math.min(ny - 1, Math.max(0, b))], row = (a) => (q(a, j - 1) + 4 * q(a, j) + q(a, j + 1)) / 6, s = (row(i - 1) + 4 * row(i) + row(i + 1)) / 6; if (s > got) got = s; }
      const P = U.g.map((gx, i) => T.g.map((gy, j) => [gx * W, gy * H, Math.round((g[i][j] + want - got) * 1e4) / 1e4])), I = P.map((c) => c.map(pt)), surf = add(`B_SPLINE_SURFACE_WITH_KNOTS('',3,3,(${I.map((c) => `(${c.join()})`).join()}),.UNSPECIFIED.,.F.,.F.,.F.,${knots(U)},${knots(T)},${vals(U)},${vals(T)},.UNSPECIFIED.)`);
      const cv = (ids, q) => add(`B_SPLINE_CURVE_WITH_KNOTS('',3,(${ids.join()}),.UNSPECIFIED.,.F.,.F.,${knots(q)},${vals(q)},.UNSPECIFIED.)`), c = [P[0][0], P[nx - 1][0], P[nx - 1][ny - 1], P[0][ny - 1]], d = c.map((p) => [p[0], p[1], zb]);
      const e = [B.edge(P.map((r) => r[0]), cv(I.map((r) => r[0]), U)), B.edge(P[nx - 1], cv(I[nx - 1], T)), B.edge(P.map((r) => r[ny - 1]), cv(I.map((r) => r[ny - 1]), U)), B.edge(P[0], cv(I[0], T))], no = ([id, f]) => [id, !f]; e[2] = no(e[2]); e[3] = no(e[3]);
      B.face([B.bound(e, true)], surf, true); const N = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]], base = d.map((p, i) => B.edge([p, d[(i + 1) % 4]])), post = d.map((p, i) => B.edge([p, c[i]]));
      for (let i = 0; i < 4; i++) B.face([B.bound([base[i], post[(i + 1) % 4], no(e[i]), no(post[i])], true)], B.plane(d[i], N[i]), true); B.face([B.bound(base.slice().reverse().map(no), true)], B.plane(d[0], [0, 0, -1]), true); B.done();
    }
    function file() {
      const app = add("APPLICATION_CONTEXT('automotive design')"); add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`);
      const prod = add(`PRODUCT('${txt(title)}','${txt(title)}','',(${add(`PRODUCT_CONTEXT('',${app},'mechanical')`)}))`); add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(${prod}))`);
      const def = add(`PRODUCT_DEFINITION_SHAPE('','',${add(`PRODUCT_DEFINITION('design','',${add(`PRODUCT_DEFINITION_FORMATION('','',${prod})`)},${add(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`)})`)})`);
      const mm = add("(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))"), dim = add("DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.)"), per = add(`LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(25.4),${mm})`), inch = add(`(CONVERSION_BASED_UNIT('INCH',${per})LENGTH_UNIT()NAMED_UNIT(${dim}))`), rad = add("(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))"), sr = add("(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())"), tol = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-5),${inch},'distance_accuracy_value','')`);
      const ctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${tol}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${inch},${rad},${sr}))REPRESENTATION_CONTEXT('',''))`), ax = add(`AXIS2_PLACEMENT_3D('',${pt([0, 0, 0])},${dir([0, 0, 1])},${dir([1, 0, 0])})`);
      if (layers.size) { const styled = []; for (const [n, { color, ids }] of layers) { const st = add(`PRESENTATION_STYLE_ASSIGNMENT((${add(`SURFACE_STYLE_USAGE(.BOTH.,${add(`SURFACE_SIDE_STYLE('',(${add(`SURFACE_STYLE_FILL_AREA(${add(`FILL_AREA_STYLE('',(${add(`FILL_AREA_STYLE_COLOUR('',${add(`COLOUR_RGB('',${color.map((v) => num(v / 255)).join()})`)})`)}))`)})`)}))`)})`)}))`), mine = ids.map((id) => add(`STYLED_ITEM('color',(${st}),${id})`)); styled.push(...mine); add(`PRESENTATION_LAYER_ASSIGNMENT('${txt(n)}','',(${ids.join()}))`); } add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join()}),${ctx})`); }
      add(`SHAPE_DEFINITION_REPRESENTATION(${def},${add(`ADVANCED_BREP_SHAPE_REPRESENTATION('${txt(title)}',(${[ax, ...solids].join()}),${ctx})`)})`);
      return new Blob([`ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('${txt(title)}'),'2;1');\nFILE_NAME('${txt(title)}.step','${new Date().toISOString().slice(0, 19)}',('AMARIOWORKS'),('AMARIOWORKS'),'','AMARIOWORKS website','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n`, L.map((s, i) => `#${i + 1}=${s};\n`).join(""), "ENDSEC;\nEND-ISO-10303-21;\n"], { type: "model/step" });
    }
    return { body, relief, file };
  }
  window.StepFile = { Step, loop, ring, ccw, area, poly, corners, smoothRun };
})();
