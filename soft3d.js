/* AMARIOWORKS: draws the 3D previews without the browser's 3D graphics (WebGL), for browsers where that is off or has crashed.
   Takes the same three.js scene and camera, so every designer works unchanged. */
(function () {
  "use strict";
  const DEC = new Float32Array(256), ENC = new Uint8Array(4097); for (let i = 0; i < 256; i++) { const v = i / 255; DEC[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); } for (let i = 0; i <= 4096; i++) { const v = i / 4096; ENC[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
  const pics = new WeakMap();
  function pixels(t) {   // texture -> linear light, at most 1024 px across, read again when the texture changes
    const im = t.image; if (!im || !(im.width || im.naturalWidth) || im.complete === false) return null; const c = pics.get(t); if (c && c.im === im && c.v === t.version) return c;
    const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, k = Math.min(1, 1024 / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k)), cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
    const o = { im, v: t.version, w, h, d: x.getImageData(0, 0, w, h).data }; pics.set(t, o); return o;
  }
  class Soft3D {
    constructor() { this.soft = true; this.domElement = document.createElement("canvas"); this.x = this.domElement.getContext("2d"); this.shadowMap = {}; this.w = 300; this.h = 150; this.cost = 0; this.last = 0; }
    setPixelRatio() {} dispose() {}
    setSize(w, h) { this.w = Math.max(1, Math.round(w)); this.h = Math.max(1, Math.round(h)); }
    render(sc, cam) {   // while turning a heavy scene, draw it smaller, then sharpen when it stops
      const now = performance.now(), moving = now - this.last < 220 && this.cost > 24, full = Math.min(1.5, Math.sqrt(1.3e6 / (this.w * this.h)), Math.max(1, window.devicePixelRatio || 1) + 0.25), k = moving ? Math.max(0.4, Math.min(full, 0.8 * Math.sqrt(30 / this.cost) + 0.15)) : full;
      this.draw(sc, cam, Math.max(1, Math.round(this.w * k)), Math.max(1, Math.round(this.h * k))); const t = performance.now(); if (!moving) this.cost = t - now; this.last = t;
      clearTimeout(this.timer); if (moving) this.timer = setTimeout(() => { if (this.domElement.isConnected) { this.draw(sc, cam, Math.round(this.w * full), Math.round(this.h * full)); } }, 260);
    }
    shadows(light, meshes) {   // how much of the main light reaches every corner; kept until something in the scene changes
      const key = light.uuid + meshes.filter((m) => m.castShadow || m.receiveShadow).map((m) => m.geometry.uuid + m.matrixWorld.elements.slice(12, 15).join()).join("|"); if (key === this.sk) return this.sv;
      const n = 900, c = light.shadow.camera, map = new Float32Array(n * n).fill(9), v = new Map(); c.position.setFromMatrixPosition(light.matrixWorld); c.lookAt(new THREE.Vector3().setFromMatrixPosition(light.target.matrixWorld)); c.updateMatrixWorld(); c.updateProjectionMatrix(); const M = new THREE.Matrix4().copy(c.matrixWorld).invert().premultiply(c.projectionMatrix), depth = (c.far - c.near) / 2, cell = (c.right - c.left) / n;
      const at = (m, push) => { const g = m.geometry, A = g.attributes.position.array, N = g.attributes.normal && g.attributes.normal.array, e = new THREE.Matrix4().multiplyMatrices(M, m.matrixWorld).elements, k = A.length / 3, o = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const f = push && N ? push : 0, x = A[i * 3] + (f && N[i * 3] * f), y = A[i * 3 + 1] + (f && N[i * 3 + 1] * f), z = A[i * 3 + 2] + (f && N[i * 3 + 2] * f); o[i * 3] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * n / 2 + n / 2; o[i * 3 + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * n / 2 + n / 2; o[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } return o; };
      for (const m of meshes) { if (!m.castShadow) continue; const o = at(m, 0), id = m.geometry.index && m.geometry.index.array, T = id ? id.length : o.length / 3; for (let t = 0; t + 2 < T; t += 3) { const a = (id ? id[t] : t) * 3, b = (id ? id[t + 1] : t + 1) * 3, d = (id ? id[t + 2] : t + 2) * 3, x0 = o[a], y0 = o[a + 1], x1 = o[b], y1 = o[b + 1], x2 = o[d], y2 = o[d + 1], ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (!ar) continue; const l = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), q = Math.min(n - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), u = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), w = Math.min(n - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)); for (let y = u; y <= w; y++) for (let x = l; x <= q; x++) { const wa = ((x1 - x - 0.5) * (y2 - y - 0.5) - (x2 - x - 0.5) * (y1 - y - 0.5)) / ar, wb = ((x2 - x - 0.5) * (y0 - y - 0.5) - (x0 - x - 0.5) * (y2 - y - 0.5)) / ar, wc = 1 - wa - wb; if (wa < 0 || wb < 0 || wc < 0) continue; const z = wa * o[a + 2] + wb * o[b + 2] + wc * o[d + 2], k = y * n + x; if (z < map[k]) map[k] = z; } } }
      const bias = cell * 1.6 / depth; for (const m of meshes) { if (!m.receiveShadow || m.geometry.attributes.position.count < 200) continue; const o = at(m, cell * 1.5), k = o.length / 3, L = new Float32Array(k); for (let i = 0; i < k; i++) { const x = Math.floor(o[i * 3]), y = Math.floor(o[i * 3 + 1]), z = o[i * 3 + 2] - bias; let a = 0; for (let j = -1; j <= 1; j++) for (let h = -1; h <= 1; h++) { const X = x + h * 2, Y = y + j * 2; a += X < 0 || Y < 0 || X >= n || Y >= n || map[Y * n + X] > z ? 1 : 0; } L[i] = a / 9; } v.set(m.geometry, L); }
      this.sk = key; return (this.sv = v);
    }
    draw(sc, cam, W, H) {
      const cv = this.domElement; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; this.img = null; } if (!this.img) { this.img = this.x.createImageData(W, H); this.zb = new Float32Array(W * H); }
      const D = this.img.data, zb = this.zb; D.fill(0); zb.fill(0); sc.updateMatrixWorld(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), near = cam.near, eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), dirs = [], hemi = []; let ar = 0, ag = 0, ab = 0, sun = null; const a = new THREE.Vector3(), b = new THREE.Vector3();
      const meshes = []; (function walk(o) { if (!o.visible) return; if (o.isLight) { const c = o.color, i = o.intensity; if (o.isDirectionalLight) { a.setFromMatrixPosition(o.matrixWorld); b.setFromMatrixPosition(o.target.matrixWorld); a.sub(b).normalize(); dirs.push([a.x, a.y, a.z, c.r * i, c.g * i, c.b * i, o.castShadow && !sun]); if (o.castShadow && !sun) sun = o; } else if (o.isHemisphereLight) { a.setFromMatrixPosition(o.matrixWorld).normalize(); const g = o.groundColor; hemi.push([a.x, a.y, a.z, c.r * i, c.g * i, c.b * i, g.r * i, g.g * i, g.b * i]); } else if (o.isAmbientLight) { ar += c.r * i; ag += c.g * i; ab += c.b * i; } } if (o.isMesh) meshes.push(o); for (const k of o.children) walk(k); })(sc);
      const clear = (m) => (Array.isArray(m.material) ? m.material[0] : m.material).transparent ? 1 : 0; meshes.sort((p, q) => clear(p) - clear(q));
      const shade = sun ? this.shadows(sun, meshes) : null;
      const px = new Float64Array(4), py = new Float64Array(4), pq = new Float64Array(4), pu = new Float64Array(4), pv = new Float64Array(4), pr = new Float64Array(4), pg = new Float64Array(4), pb = new Float64Array(4);
      for (const me of meshes) {
        const g = me.geometry, P = g.attributes.position; if (!P) continue; if (!g.attributes.normal) g.computeVertexNormals(); const N = g.attributes.normal.array, A = P.array, U = g.attributes.uv && g.attributes.uv.array, C = g.attributes.color && g.attributes.color.array, n = P.count, e = new THREE.Matrix4().multiplyMatrices(VP, me.matrixWorld).elements, m = me.matrixWorld.elements;
        // the working arrays stay with the shape, and the light on each corner is worked out once and kept until something changes
        const K = (g.soft ||= {}); if (K.n !== n) { K.n = n; K.cx = new Float32Array(n); K.cy = new Float32Array(n); K.cw = new Float32Array(n); K.kept = {}; } const { cx, cy, cw } = K;
        for (let i = 0, k = 0; i < n; i++, k += 3) { const x = A[k], y = A[k + 1], z = A[k + 2]; cx[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; cy[i] = e[1] * x + e[5] * y + e[9] * z + e[13]; cw[i] = e[3] * x + e[7] * y + e[11] * z + e[15]; }
        const lamp = dirs.join() + "|" + hemi.join() + "|" + [ar, ag, ab] + "|" + Array.prototype.join.call(m) + "|" + g.attributes.normal.version + "|" + (g.attributes.color ? g.attributes.color.version : "") + "|" + (shade ? this.sk : "");
        const sh = shade && shade.get(g), idx = g.index && g.index.array, total = idx ? idx.length : n, flipped = me.matrixWorld.determinant() < 0, many = Array.isArray(me.material), parts = many && g.groups.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
        for (const part of parts) {
          const M = many ? me.material[part.materialIndex] : me.material; if (!M || M.visible === false) continue;
          const c = M.color, cr = c.r, cg = c.g, cb = c.b, em = M.emissive, ek = M.emissiveIntensity == null ? 1 : M.emissiveIntensity, er = em ? em.r * ek : 0, eg = em ? em.g * ek : 0, eb = em ? em.b * ek : 0, lit = !M.isMeshBasicMaterial, both = M.side === 2, back = M.side === 1, vc = M.vertexColors && C, T = M.map && U ? pixels(M.map) : null, blend = M.transparent, bias = M.polygonOffset ? 0.9994 : 1, srgb = !M.map || M.map.encoding === THREE.sRGBEncoding;
          let t0 = 1, t1 = 0, t2 = 0, t3 = 0, t4 = 1, t5 = 0; if (T) { if (M.map.matrixAutoUpdate) M.map.updateMatrix(); const q = M.map.matrix.elements; t0 = q[0]; t3 = q[1]; t1 = q[3]; t4 = q[4]; t2 = q[6]; t5 = q[7]; } const wrapS = M.map && M.map.wrapS, wrapT = M.map && M.map.wrapT, flipY = M.map && M.map.flipY;
          const name = part.materialIndex + "|" + [cr, cg, cb, er, eg, eb, lit]; let kept = K.kept[name]; if (!kept || kept.lamp !== lamp) kept = K.kept[name] = { lamp, c: new Float32Array(n * 3), on: new Uint8Array(n) }; const kc = kept.c, on = kept.on;
          const light = (i, s, k) => { if (s === 1 && on[i]) { pr[k] = kc[i * 3]; pg[k] = kc[i * 3 + 1]; pb[k] = kc[i * 3 + 2]; return; } let r = er, gg = eg, bb = eb; const vr = vc ? C[i * 3] : 1, vg = vc ? C[i * 3 + 1] : 1, vb = vc ? C[i * 3 + 2] : 1; if (lit) { let lr = ar, lg = ag, lb = ab; const a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], p = m[0] * a + m[4] * b + m[8] * c, q = m[1] * a + m[5] * b + m[9] * c, w = m[2] * a + m[6] * b + m[10] * c, l = s / (Math.sqrt(p * p + q * q + w * w) || 1), x = p * l, y = q * l, z = w * l; for (const d of dirs) { let v = x * d[0] + y * d[1] + z * d[2]; if (v > 0 && d[6] && sh) v *= sh[i]; if (v > 0) { lr += d[3] * v; lg += d[4] * v; lb += d[5] * v; } } for (const h of hemi) { const v = 0.5 + 0.5 * (x * h[0] + y * h[1] + z * h[2]); lr += h[6] + (h[3] - h[6]) * v; lg += h[7] + (h[4] - h[7]) * v; lb += h[8] + (h[5] - h[8]) * v; } r += cr * vr * lr; gg += cg * vg * lg; bb += cb * vb * lb; } else { r += cr * vr; gg += cg * vg; bb += cb * vb; } pr[k] = r; pg[k] = gg; pb[k] = bb; if (s === 1) { on[i] = 1; kc[i * 3] = r; kc[i * 3 + 1] = gg; kc[i * 3 + 2] = bb; } };
          const tri = (i0, i1, i2) => {   // three corners in 0..3 of the work arrays
            const x0 = px[i0], y0 = py[i0], x1 = px[i1], y1 = py[i1], x2 = px[i2], y2 = py[i2], area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (area === 0) return; const inv = 1 / area;
            let l = Math.ceil(Math.min(x0, x1, x2) - 0.5), rr = Math.floor(Math.max(x0, x1, x2) - 0.5), tp = Math.ceil(Math.min(y0, y1, y2) - 0.5), bt = Math.floor(Math.max(y0, y1, y2) - 0.5); if (l < 0) l = 0; if (tp < 0) tp = 0; if (rr >= W) rr = W - 1; if (bt >= H) bt = H - 1; if (l > rr || tp > bt) return;
            const q0 = pq[i0], q1 = pq[i1], q2 = pq[i2], da = (y1 - y2) * inv, db = (y2 - y0) * inv;
            for (let y = tp; y <= bt; y++) {
              const Y = y + 0.5; let wa = ((x1 - l - 0.5) * (y2 - Y) - (x2 - l - 0.5) * (y1 - Y)) * inv, wb = ((x2 - l - 0.5) * (y0 - Y) - (x0 - l - 0.5) * (y2 - Y)) * inv, o = y * W + l;
              for (let x = l; x <= rr; x++, o++, wa += da, wb += db) {
                const wc = 1 - wa - wb; if (wa < -1e-7 || wb < -1e-7 || wc < -1e-7) continue; const q = wa * q0 + wb * q1 + wc * q2, qz = q * bias; if (qz <= zb[o]) continue;
                const a0 = wa * q0 / q, a1 = wb * q1 / q, a2 = wc * q2 / q; let r = a0 * pr[i0] + a1 * pr[i1] + a2 * pr[i2], gg = a0 * pg[i0] + a1 * pg[i1] + a2 * pg[i2], bb = a0 * pb[i0] + a1 * pb[i1] + a2 * pb[i2], al = 255;
                if (T) { let u = a0 * pu[i0] + a1 * pu[i1] + a2 * pu[i2], v = a0 * pv[i0] + a1 * pv[i1] + a2 * pv[i2]; const f = Math.floor(u), h = Math.floor(v); if (wrapS === 1001) u = u < 0 ? 0 : u > 0.99999 ? 0.99999 : u; else { u -= f; if (wrapS === 1002 && f & 1) u = 1 - u; } if (wrapT === 1001) v = v < 0 ? 0 : v > 0.99999 ? 0.99999 : v; else { v -= h; if (wrapT === 1002 && h & 1) v = 1 - v; } if (flipY) v = 1 - v; const tx = Math.min(T.w - 1, (u * T.w) | 0), ty = Math.min(T.h - 1, (v * T.h) | 0), k = (ty * T.w + tx) * 4, d = T.d; if (srgb) { r *= DEC[d[k]]; gg *= DEC[d[k + 1]]; bb *= DEC[d[k + 2]]; } else { r *= d[k] / 255; gg *= d[k + 1] / 255; bb *= d[k + 2] / 255; } al = d[k + 3]; }
                const j = o * 4, R = ENC[r >= 1 ? 4096 : (r * 4096) | 0], G = ENC[gg >= 1 ? 4096 : (gg * 4096) | 0], B = ENC[bb >= 1 ? 4096 : (bb * 4096) | 0];
                if (blend) { al = al / 255 * M.opacity; if (al <= 0.003) continue; const ba = D[j + 3] / 255, oa = al + ba * (1 - al); D[j] = (R * al + D[j] * ba * (1 - al)) / oa; D[j + 1] = (G * al + D[j + 1] * ba * (1 - al)) / oa; D[j + 2] = (B * al + D[j + 2] * ba * (1 - al)) / oa; D[j + 3] = oa * 255; if (M.depthWrite !== false) zb[o] = qz; }
                else { zb[o] = qz; D[j] = R; D[j + 1] = G; D[j + 2] = B; D[j + 3] = 255; }
              }
            }
          };
          const put = (k, i) => { const q = 1 / cw[i]; px[k] = (cx[i] * q * 0.5 + 0.5) * W; py[k] = (0.5 - cy[i] * q * 0.5) * H; pq[k] = q; if (T) { const u = U[i * 2], v = U[i * 2 + 1]; pu[k] = t0 * u + t1 * v + t2; pv[k] = t3 * u + t4 * v + t5; } };
          const end = Math.min(total, part.start + part.count);
          for (let t = part.start; t + 2 < end; t += 3) {
            const i0 = idx ? idx[t] : t, i1 = idx ? idx[t + 1] : t + 1, i2 = idx ? idx[t + 2] : t + 2, w0 = cw[i0], w1 = cw[i1], w2 = cw[i2], b0 = w0 < near, b1 = w1 < near, b2 = w2 < near; if (b0 && b1 && b2) continue;
            if (!(b0 || b1 || b2)) {
              put(0, i0); put(1, i1); put(2, i2); let front = (px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0]) < 0; if (flipped) front = !front; if (!both && front === back) continue;
              if (px[0] < 0 && px[1] < 0 && px[2] < 0 || px[0] > W && px[1] > W && px[2] > W || py[0] < 0 && py[1] < 0 && py[2] < 0 || py[0] > H && py[1] > H && py[2] > H) continue;
              const s = front ? 1 : -1; light(i0, s, 0); light(i1, s, 1); light(i2, s, 2); tri(0, 1, 2);
            } else {      // the triangle passes behind the camera: cut it at the near plane
              const I = [i0, i1, i2], poly = []; for (let k = 0; k < 3; k++) { const p = I[k], q = I[(k + 1) % 3]; if (cw[p] >= near) poly.push([p, p, 0]); if ((cw[p] >= near) !== (cw[q] >= near)) poly.push([p, q, (near - cw[p]) / (cw[q] - cw[p])]); }
              poly.forEach(([p, q, f], k) => { const mix = (z) => z[p] + (z[q] - z[p]) * f, w = 1 / Math.max(near, mix(cw)); px[k] = (mix(cx) * w * 0.5 + 0.5) * W; py[k] = (0.5 - mix(cy) * w * 0.5) * H; pq[k] = w; if (T) { const u = U[p * 2] + (U[q * 2] - U[p * 2]) * f, v = U[p * 2 + 1] + (U[q * 2 + 1] - U[p * 2 + 1]) * f; pu[k] = t0 * u + t1 * v + t2; pv[k] = t3 * u + t4 * v + t5; } });
              const front = ((px[1] - px[0]) * (py[2] - py[0]) - (px[2] - px[0]) * (py[1] - py[0]) < 0) !== flipped; if (!both && front === back) continue; poly.forEach(([p], k) => light(p, front ? 1 : -1, k)); tri(0, 1, 2); if (poly.length === 4) tri(0, 2, 3);
            }
          }
        }
      }
      this.x.putImageData(this.img, 0, 0);
    }
  }
  window.Soft3D = Soft3D;
})();
