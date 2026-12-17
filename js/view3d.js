/* The Engineer’s Toolbox: a small 3D viewer for the insert and holder decoders.
 *
 * No library needed: meshes are flat-shaded triangles drawn into a pixel
 * buffer with a depth buffer (so holes and overlapping parts draw correctly),
 * rendered at twice the screen resolution and scaled down for smooth edges.
 *
 *   const v = WR.view3d.viewer(hostElement);
 *   v.set(mesh, 'caption text');          // mesh from WR.view3d.insertMesh / holderMesh
 *
 * Drag to rotate, wheel or pinch to zoom, arrow keys and +/- when focused.
 * Units are millimetres; +Z is up.
 */
(function (WR) {
  'use strict';
  const RAD = Math.PI / 180;

  /* =====================================================================
   * Mesh building
   * A mesh is { tris: [[p, q, r, colour, shine]], lines: [[p, q, colour]] }
   * with points [x, y, z] and colours [r, g, b] (0–255).
   * ===================================================================== */
  const mesh = () => ({ tris: [], lines: [] });
  const fan = (m, poly, col, sh = 0.3) => { for (let i = 1; i < poly.length - 1; i++) m.tris.push([poly[0], poly[i], poly[i + 1], col, sh]); };
  // Join two closed rings of equal length (or a ring and a single centre point) with triangles
  function band(m, A, B, col, sh = 0.3) {
    const n = A.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (B.length === 1) { m.tris.push([A[i], A[j], B[0], col, sh]); continue; }
      m.tris.push([A[i], A[j], B[j], col, sh], [A[i], B[j], B[i], col, sh]);
    }
  }
  const ring = (m, pts, col) => pts.forEach((p, i) => m.lines.push([p, pts[(i + 1) % pts.length], col]));
  const at = (pts2, z) => pts2.map(p => [p[0], p[1], z]);

  // Convex polygon (2D, CCW) extruded from z0 to z1; tf maps local points to world
  function prism(m, poly, z0, z1, col, o = {}) {
    const tf = o.tf || (p => p), sh = o.shine ?? 0.3;
    const lo = at(poly, z0).map(tf), hi = at(poly, z1).map(tf);
    fan(m, hi, o.top || col, sh); fan(m, lo.slice().reverse(), col, sh);
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      fan(m, [lo[i], lo[j], hi[j], hi[i]], o.side || col, sh);
    }
    if (o.edge) {
      ring(m, hi, o.edge); ring(m, lo, o.edge);
      if (!o.smooth) poly.forEach((_, i) => m.lines.push([lo[i], hi[i], o.edge]));
    }
  }
  const circle = (r, n = 32, cx = 0, cy = 0, a0 = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(a0 + i * 2 * Math.PI / n), cy + r * Math.sin(a0 + i * 2 * Math.PI / n)]);
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

  function hull(pts) { // convex hull, CCW (monotone chain)
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }

  /* ---------- insert outline ---------- */
  // Sharp corner points of a shape from its interior angles and side lengths (as in the SHAPE table),
  // centred and scaled so the inscribed circle is ic. Returns { V, nose } (nose = index of smallest angle).
  function shapeCorners(angles, sides, ic) {
    let x = 0, y = 0, h = 0; const P = [];
    angles.forEach((a, i) => { x += sides[i] * Math.cos(h * RAD); y += sides[i] * Math.sin(h * RAD); P.push([x, y]); h += 180 - a; });
    const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cy = P.reduce((s, p) => s + p[1], 0) / P.length;
    let dmin = Infinity;
    P.forEach((p, i) => { // distance from centre to each side
      const q = P[(i + 1) % P.length], dx = q[0] - p[0], dy = q[1] - p[1];
      dmin = Math.min(dmin, Math.abs((p[0] - cx) * dy - (p[1] - cy) * dx) / Math.hypot(dx, dy));
    });
    const k = ic / 2 / dmin;
    const V = P.map(p => [(p[0] - cx) * k, (p[1] - cy) * k]);
    const nose = angles.reduce((b, a, i) => (a < angles[b] ? i : b), 0);
    // P[i] is the corner *after* side i, which has angle angles[i]
    return { V, nose };
  }

  // Outline offset inwards by off, with corner radius rho: same point count for any off,
  // so the top, bottom and chipbreaker rings line up. K arc steps per corner, SUB steps per side.
  function outline(V, off, rho, K = 6, SUB = 10) {
    const n = V.length, out = [];
    const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
    const corners = V.map((v, i) => {
      const din = nrm(V[(i + n - 1) % n], v), dout = nrm(v, V[(i + 1) % n]);
      const nin = [din[1], -din[0]], nout = [dout[1], -dout[0]];
      const turn = Math.acos(Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1])));
      const half = (Math.PI - turn) / 2;
      let bx = -(nin[0] + nout[0]), by = -(nin[1] + nout[1]); const bl = Math.hypot(bx, by); bx /= bl; by /= bl;
      const d = (off + rho) / Math.sin(half), c = [v[0] + bx * d, v[1] + by * d], a0 = Math.atan2(nin[1], nin[0]);
      return Array.from({ length: K + 1 }, (_, k) => { const a = a0 + turn * k / K; return [c[0] + rho * Math.cos(a), c[1] + rho * Math.sin(a)]; });
    });
    corners.forEach((arc, i) => {
      out.push(...arc);
      const a = arc[K], b = corners[(i + 1) % n][0];
      for (let s = 1; s < SUB; s++) out.push([a[0] + (b[0] - a[0]) * s / SUB, a[1] + (b[1] - a[1]) * s / SUB]);
    });
    return out;
  }

  // Inscribed circle for a shape whose size code (longest cutting edge, mm) is l
  function icFromEdge(angles, sides, l) {
    if (!angles) return l;
    const { V } = shapeCorners(angles, sides, 1);
    const Lmax = Math.max(...V.map((p, i) => Math.hypot(V[(i + 1) % V.length][0] - p[0], V[(i + 1) % V.length][1] - p[1])));
    return l / Lmax;
  }

  const GOLD = [214, 170, 72], GOLD_D = [150, 112, 40], HOLE = [70, 60, 40];
  const STEEL = [126, 134, 146], STEEL_D = [104, 111, 122], BLACK = [28, 30, 34];

  /* Insert. g = { angles, sides (null for round), ic, t, r, clr (deg), hole: 0 none | 1 plain | 2 countersunk,
   *               chip: 0 none | 1 top | 2 both, edge: [r,g,b] }
   * Built centred on the inscribed circle, bottom at z = 0. Returns { m, V, nose, top } */
  function insertMesh(g, m = mesh()) {
    const { ic, t } = g, off = t * Math.tan((g.clr || 0) * RAD), rad = Math.max(g.r || 0, 0.02);
    let O, B, I, IB, V = null, nose = -1;
    if (!g.angles) {
      O = circle(ic / 2, 96); B = circle(ic / 2 - off, 96); I = circle(ic / 2 * 0.74, 96); IB = I;
    } else {
      ({ V, nose } = shapeCorners(g.angles, g.sides, ic));
      const w = ic * 0.13;
      O = outline(V, 0, rad); B = outline(V, off, Math.max(rad - off, 0.02));
      I = outline(V, w, Math.max(rad - w, 0.02)); IB = outline(V, off + w, Math.max(rad - off - w, 0.02));
    }
    const ang = O.map(p => Math.atan2(p[1], p[0]));
    const hr = (R, z) => ang.map(a => [R * Math.cos(a), R * Math.sin(a), z]);
    const rh = ic * (g.hole === 2 ? 0.16 : 0.2), rc = ic * 0.26;
    const topIn = g.hole ? hr(g.hole === 2 ? rc : rh, t) : [[0, 0, t]];
    const botIn = g.hole ? hr(rh, 0) : [[0, 0, 0]];
    const O3 = at(O, t), B3 = at(B, 0);
    // top face
    if (g.chip) { const I3 = at(I, t); band(m, O3, I3, GOLD, 0.6); band(m, I3, topIn, GOLD_D, 0.25); ring(m, I3, BLACK); }
    else band(m, O3, topIn, GOLD, 0.6);
    // bottom face (faces down)
    if (g.chip === 2) { const J3 = at(IB, 0); band(m, B3, J3, GOLD, 0.6); band(m, J3, botIn, GOLD_D, 0.25); ring(m, J3, BLACK); }
    else band(m, B3, botIn, GOLD, 0.5);
    // sides
    band(m, O3, B3, GOLD, 0.6);
    // hole
    if (g.hole === 1) band(m, topIn, botIn, HOLE, 0.1);
    if (g.hole === 2) { const mid = hr(rh, t * 0.5); band(m, topIn, mid, HOLE, 0.1); band(m, mid, botIn, HOLE, 0.1); ring(m, mid, BLACK); }
    if (g.hole) { ring(m, topIn, BLACK); ring(m, botIn, BLACK); }
    ring(m, O3, 'acc'); ring(m, B3, BLACK);
    return { m, V, nose, top: O };
  }

  /* Holder. h = { kind: 'turn' | 'bore', clamp, kr, hand, H, B (shank), D (bar), ins (insert g) } */
  function holderMesh(h) {
    const m = mesh(), ins = h.ins;
    const built = insertMesh(ins, mesh());
    // Canonical frame: feed along -X, workpiece at +Y. Main edge leaves the nose at κr to the feed.
    const kr = h.kr * RAD, u = [-Math.cos(kr), -Math.sin(kr)];
    let rot = 0, P = [0, 0];
    if (built.V) {
      const V = built.V, k = built.nose, n = V.length, e1 = [V[(k + 1) % n][0] - V[k][0], V[(k + 1) % n][1] - V[k][1]];
      rot = Math.atan2(u[1], u[0]) - Math.atan2(e1[1], e1[0]);
      P = V[k];
    } else { P = h.hand === 'N' ? [0, ins.ic / 2] : [-ins.ic / 2 * Math.SQRT1_2, ins.ic / 2 * Math.SQRT1_2]; }
    const c = Math.cos(rot), s = Math.sin(rot);
    const Pr = built.V ? [P[0] * c - P[1] * s, P[0] * s + P[1] * c] : P;
    // canonical -> world: turning R is the identity; L mirrors; boring bars run along Y
    const bore = h.kind === 'bore', L = h.hand === 'L';
    const map = bore ? (L ? (x, y) => [y, -x] : (x, y) => [-y, -x]) : (L ? (x, y) => [-x, y] : (x, y) => [x, y]);
    const place = (x, y) => { const xr = x * c - y * s - Pr[0], yr = x * s + y * c - Pr[1]; return map(xr, yr); };
    const top2 = built.top.map(p => place(p[0], p[1]));
    const minY = Math.min(...top2.map(p => p[1]));
    const W = bore ? h.D : h.B, side = h.hand === 'N' ? 0 : (L ? 1 : -1) * (bore ? h.D / 2 + 0.08 * h.D : h.B / 2 + 0.2 * h.B);
    const T = [side, -minY + (bore ? 0.03 : 0.06) * W];
    const zTop = bore ? h.D / 2 : h.H, zIns = zTop - ins.t;
    const tf = p => { const q = place(p[0], p[1]); return [q[0] + T[0], q[1] + T[1], p[2] + zIns]; };
    built.m.tris.forEach(tr => m.tris.push([tf(tr[0]), tf(tr[1]), tf(tr[2]), tr[3], tr[4]]));
    built.m.lines.forEach(l => m.lines.push([tf(l[0]), tf(l[1]), l[2]]));
    const insTop = top2.map(p => [p[0] + T[0], p[1] + T[1]]);
    const ctr = tf([0, 0, ins.t]), noseW = [T[0], T[1]];

    // body
    const len = 2 * W;
    if (bore) {
      // round bar, ending behind the head; the head is the bar with a flat ground down to the insert seat
      const R = h.D / 2, y0 = Math.min(-0.2 * R, Math.min(...insTop.map(p => p[1])) - 0.15 * R);
      prism(m, circle(R, 40), -len, y0, STEEL, { tf: p => [p[0], p[2], p[1] + R], edge: BLACK, smooth: true, shine: 0.45 });
      const cxy = insTop.reduce((a, p) => [a[0] + p[0] / insTop.length, a[1] + p[1] / insTop.length], [0, 0]);
      const shrunk = insTop.map(p => [cxy[0] + (p[0] - cxy[0]) * 0.9, cxy[1] + (p[1] - cxy[1]) * 0.9]);
      prism(m, hull([[-R * 0.95, y0 - 0.01], [R * 0.95, y0 - 0.01], ...shrunk]), R * 0.2, zIns, STEEL_D, { edge: BLACK });
    } else {
      prism(m, rect(-h.B / 2, -len, h.B / 2, 0), 0, h.H, STEEL, { edge: BLACK, shine: 0.45 });
      const cxy = insTop.reduce((a, p) => [a[0] + p[0] / insTop.length, a[1] + p[1] / insTop.length], [0, 0]);
      const shrunk = insTop.map(p => [cxy[0] + (p[0] - cxy[0]) * 0.92, cxy[1] + (p[1] - cxy[1]) * 0.92]);
      const head = hull([[-h.B / 2, -h.B * 0.25], [h.B / 2, -h.B * 0.25], ...shrunk]);
      prism(m, head, 0, zIns, STEEL_D, { edge: BLACK });
    }

    // clamping
    const dir = (() => { const dx = ctr[0] - noseW[0], dy = ctr[1] - noseW[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; })();
    const ic = ins.ic;
    if (h.clamp === 'S') {
      prism(m, circle(ic * 0.15, 24, ctr[0], ctr[1]), zTop - ins.t * 0.5, zTop + 0.05, BLACK, { shine: 0.5 });
      prism(m, circle(ic * 0.06, 6, ctr[0], ctr[1]), zTop + 0.05, zTop + 0.06, [10, 10, 10], { shine: 0 });
    } else if (h.clamp === 'C' || h.clamp === 'M' || h.clamp === 'D') {
      const Lc = h.clamp === 'C' ? ic * 1.05 : ic * 0.8, w = ic * 0.38, s0 = h.clamp === 'C' ? -ic * 0.15 : ic * 0.05;
      const px = [-dir[1], dir[0]];
      const p = (a, b) => [ctr[0] + dir[0] * a + px[0] * b, ctr[1] + dir[1] * a + px[1] * b];
      const foot = [p(s0, -w / 2), p(s0 + Lc, -w / 2), p(s0 + Lc, w / 2), p(s0, w / 2)];
      const ord = hull(foot), zc = zTop + Math.max(1.6, ins.t * 0.45);
      prism(m, ord, zTop, zc, STEEL, { edge: BLACK, shine: 0.5 });
      const sc = p(s0 + Lc * 0.62, 0);
      prism(m, circle(w * 0.3, 20, sc[0], sc[1]), zc, zc + 0.8, BLACK, { shine: 0.5, edge: [20, 20, 20], smooth: true });
    } else if (h.clamp === 'P' && !bore) {
      // lever-clamp screw, behind the insert on the head
      const sc = [ctr[0] + dir[0] * ic * 0.85, ctr[1] + dir[1] * ic * 0.85];
      prism(m, circle(ic * 0.13, 20, sc[0], sc[1]), zIns, h.H + 0.2, BLACK, { shine: 0.5, smooth: true });
    }
    return m;
  }

  /* =====================================================================
   * Viewer
   * ===================================================================== */
  const VIEWS = { iso: [-0.6, 0.55], top: [0, 1.5], front: [0, 0.02], side: [-1.5708, 0.02] };
  function viewer(host, opts = {}) {
    host.classList.add('v3d');
    host.innerHTML = `<div class="v3d-stage"><canvas tabindex="0" role="img"></canvas>
      <div class="v3d-bar">${Object.keys(VIEWS).map(k => `<button type="button" class="btn sm" data-view="${k}">${k === 'iso' ? '3D' : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
      <p class="v3d-cap"></p>`;
    const cv = host.querySelector('canvas'), cap = host.querySelector('.v3d-cap'), ctx = cv.getContext('2d');
    const buf = document.createElement('canvas'), bctx = buf.getContext('2d');
    const init = opts.view || VIEWS.iso, views = Object.assign({}, VIEWS, { iso: init });
    let yaw = init[0], pitch = init[1], zoom = 1, M = null, ctrx = [0, 0, 0], radius = 1, img, zb, px32, raf = 0, label = '';

    // Preset views glide there (shortest way round) unless the visitor asked for reduced motion
    let tween = 0, shown = '';
    function setView(k) {
      const [ty, tp] = views[k] || init;
      cancelAnimationFrame(tween);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { yaw = ty; pitch = tp; draw(); return; }
      const y0 = yaw, p0 = pitch, dy = Math.atan2(Math.sin(ty - y0), Math.cos(ty - y0)), t0 = performance.now();
      const step = now => {
        const t = Math.min(1, (now - t0) / 450), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        yaw = y0 + dy * e; pitch = p0 + (tp - p0) * e; draw();
        if (t < 1) tween = requestAnimationFrame(step);
      };
      tween = requestAnimationFrame(step);
    }
    function set(m, text, aria) {
      M = m; label = aria || text || '';
      if (text !== shown) { shown = text; cv.classList.remove('m-in'); void cv.offsetWidth; cv.classList.add('m-in'); } // a new model settles in
      cap.textContent = text || '';
      cv.setAttribute('aria-label', label + '. Drag to rotate, scroll or pinch to zoom.');
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      m.tris.forEach(t => t.slice(0, 3).forEach(p => { for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } }));
      ctrx = lo.map((v, i) => (v + hi[i]) / 2);
      radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 || 1;
      draw();
    }

    function draw() { if (!raf) raf = requestAnimationFrame(render); }
    function render() {
      raf = 0;
      const cssW = cv.clientWidth, cssH = cv.clientHeight;
      if (!M || !cssW || !cssH) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2), ss = dpr >= 2 ? 2 : 2; // always 2× the CSS size
      const W = Math.round(cssW * ss), H = Math.round(cssH * ss);
      if (buf.width !== W || buf.height !== H) { buf.width = W; buf.height = H; img = bctx.createImageData(W, H); px32 = new Uint32Array(img.data.buffer); zb = new Float32Array(W * H); }
      px32.fill(0); zb.fill(0);
      const css = getComputedStyle(host), acc = parseCol(css.getPropertyValue('--acc')) || [77, 148, 255];
      const fov = 30 * RAD, f = (Math.min(W, H) / 2) / Math.tan(fov / 2), dist = radius / Math.sin(fov / 2) * (opts.fit || 0.95) / zoom;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cx0 = W / 2, cy0 = H / 2;
      // world -> view: x right, y up, d forward
      const view = p => {
        const x = p[0] - ctrx[0], y = p[1] - ctrx[1], z = p[2] - ctrx[2];
        const x1 = x * cy - y * sy, y1 = x * sy + y * cy;
        return [x1, y1 * sp + z * cp, dist + y1 * cp - z * sp];
      };
      const L = norm([-0.45, 0.62, -0.64]);
      for (const t of M.tris) {
        const a = view(t[0]), b = view(t[1]), c = view(t[2]);
        if (a[2] < 0.1 || b[2] < 0.1 || c[2] < 0.1) continue;
        let n = cross(sub(b, a), sub(c, a)); const nl = Math.hypot(...n); if (nl < 1e-12) continue;
        n = n.map(v => v / nl);
        if (dot(n, a) > 0) n = n.map(v => -v);
        const V = norm(a.map(v => -v)), Hh = norm([L[0] + V[0], L[1] + V[1], L[2] + V[2]]);
        const diff = Math.max(0, dot(n, L)), spec = Math.pow(Math.max(0, dot(n, Hh)), 28) * t[4];
        const k = 0.3 + 0.7 * diff;
        const col = t[3].map(v => Math.min(255, Math.round(v * k + 255 * spec)));
        tri(a, b, c, col, W, H, f, cx0, cy0);
      }
      for (const l of M.lines) {
        const a = view(l[0]), b = view(l[1]);
        if (a[2] < 0.1 || b[2] < 0.1) continue;
        line(a, b, l[2] === 'acc' ? acc : l[2], W, H, f, cx0, cy0);
      }
      bctx.putImageData(img, 0, 0);
      const DW = Math.round(cssW * dpr), DH = Math.round(cssH * dpr);
      if (cv.width !== DW || cv.height !== DH) { cv.width = DW; cv.height = DH; }
      ctx.clearRect(0, 0, DW, DH); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(buf, 0, 0, DW, DH);
    }

    function tri(a, b, c, col, W, H, f, cx0, cy0) {
      const ax = cx0 + f * a[0] / a[2], ay = cy0 - f * a[1] / a[2], az = 1 / a[2];
      const bx = cx0 + f * b[0] / b[2], by = cy0 - f * b[1] / b[2], bz = 1 / b[2];
      const qx = cx0 + f * c[0] / c[2], qy = cy0 - f * c[1] / c[2], qz = 1 / c[2];
      const area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
      if (Math.abs(area) < 1e-6) return;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, qx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, qx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, qy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, qy)));
      const pix = (255 << 24 | col[2] << 16 | col[1] << 8 | col[0]) >>> 0, inv = 1 / area, e = -1e-4;
      for (let y = y0; y <= y1; y++) {
        const py = y + 0.5;
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const w0 = ((bx - px) * (qy - py) - (by - py) * (qx - px)) * inv; if (w0 < e) continue;
          const w1 = ((qx - px) * (ay - py) - (qy - py) * (ax - px)) * inv; if (w1 < e) continue;
          const w2 = 1 - w0 - w1; if (w2 < e) continue;
          const z = w0 * az + w1 * bz + w2 * qz, i = y * W + x;
          if (z > zb[i]) { zb[i] = z; px32[i] = pix; }
        }
      }
    }
    function line(a, b, col, W, H, f, cx0, cy0) {
      const ax = cx0 + f * a[0] / a[2], ay = cy0 - f * a[1] / a[2], az = 1 / a[2];
      const bx = cx0 + f * b[0] / b[2], by = cy0 - f * b[1] / b[2], bz = 1 / b[2];
      const n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))) + 1;
      const pix = (255 << 24 | col[2] << 16 | col[1] << 8 | col[0]) >>> 0;
      for (let s = 0; s <= n; s++) {
        const t = s / n, x = Math.round(ax + (bx - ax) * t - 0.5), y = Math.round(ay + (by - ay) * t - 0.5), z = (az + (bz - az) * t) * 1.004;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          const i = Y * W + X; if (z >= zb[i]) px32[i] = pix;
        }
      }
    }

    // interaction
    const pts = new Map(); let pinch = 0;
    cv.addEventListener('pointerdown', e => { cancelAnimationFrame(tween); cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) pinch = spread(); });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const [ox, oy] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { yaw -= (e.clientX - ox) * 0.01; pitch = clamp(pitch + (e.clientY - oy) * 0.01, -1.5, 1.5); draw(); }
      else if (pts.size === 2) { const d = spread(); if (pinch) { zoom = clamp(zoom * d / pinch, 0.4, 6); draw(); } pinch = d; }
    });
    const up = e => { pts.delete(e.pointerId); pinch = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.pow(1.0015, -e.deltaY), 0.4, 6); draw(); }, { passive: false });
    cv.addEventListener('dblclick', () => { zoom = 1; setView('iso'); });
    cv.addEventListener('keydown', e => {
      const k = { ArrowLeft: () => (yaw += 0.15), ArrowRight: () => (yaw -= 0.15), ArrowUp: () => (pitch = clamp(pitch + 0.15, -1.5, 1.5)), ArrowDown: () => (pitch = clamp(pitch - 0.15, -1.5, 1.5)), '+': () => (zoom = clamp(zoom * 1.15, 0.4, 6)), '=': () => (zoom = clamp(zoom * 1.15, 0.4, 6)), '-': () => (zoom = clamp(zoom / 1.15, 0.4, 6)) }[e.key];
      if (k) { e.preventDefault(); k(); draw(); }
    });
    host.querySelector('.v3d-bar').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { zoom = 1; setView(b.dataset.view); } });
    function spread() { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
    if (window.ResizeObserver) new ResizeObserver(draw).observe(cv);
    return { set, draw };
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function parseCol(s) {
    s = (s || '').trim();
    const m = s.match(/^#([0-9a-f]{6})$/i); if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
    return null;
  }

  WR.view3d = { viewer, insertMesh, holderMesh, icFromEdge, mesh, prism, circle };
})(window.WR = window.WR || {});
