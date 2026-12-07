// Canvas 2D scene: the fallback when WebGL is not available, and the reference
// implementation of the scene contract (see src/SCENE-CONTRACT.md).
// A tiny software 3D projection: painter's algorithm, no libraries.

const FACES = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 3, 7, 4]]; // 1 = top

export function createCanvasScene(host, opts) {
  const cv = document.createElement('canvas');
  cv.className = 'sa-canvas';
  cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', opts.ariaLabel || '3D map');
  host.appendChild(cv);
  const ctx = cv.getContext('2d');

  let view = opts.view, layout = opts.layout, colors = opts.colors;
  let labelMode = opts.labelMode || 'both';
  const reduce = !!opts.reducedMotion;
  const st = { selected: null, path: [], down: null, affected: [], dim: false, t0: 0 };
  const HOME = { yaw: -0.3, pitch: 0.92 };
  const cam = { yaw: HOME.yaw, pitch: HOME.pitch, dist: 46, tx: 0, tz: 0 };
  const goal = { tx: 0, tz: 0, dist: 46 };
  let W = 0, H = 0, DPR = 1, raf = 0, dead = false;
  const bb = {};

  function home() {
    goal.tx = layout.center.x; goal.tz = layout.center.z;
    goal.dist = clamp(8 + layout.span * 1.27, 16, 120);
  }
  home(); cam.tx = goal.tx; cam.tz = goal.tz; cam.dist = goal.dist;

  function resize() {
    const r = host.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  function P(x, y, z) {
    const dx = x - cam.tx, dz = z - cam.tz;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy;
    const y2 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;
    const depth = Math.max(z2 + cam.dist, 1), f = Math.min(W, H * 1.25) * 1.5 / depth;
    return { x: W / 2 + x1 * f, y: H * 0.52 - y2 * f, d: depth, f };
  }
  const at = (id) => layout.nodes[id];

  function modeOf(n) {
    if (st.down === n.id) return 'down';
    if (st.path.indexOf(n.id) >= 0) return 'on';
    if (st.selected === n.id) return 'sel';
    if (st.affected.indexOf(n.id) >= 0) return 'hurt';
    if (st.dim) return 'dim';
    return '';
  }
  function drawBox(n, mode) {
    const p = at(n.id); if (!p) return;
    const parts = p.replicas || 1, gap = 0.16, w = (p.w - gap * (parts - 1)) / parts, xs = [];
    for (let i = 0; i < parts; i++) xs.push(p.x - p.w / 2 + w / 2 + i * (w + gap));
    xs.sort((a, b) => P(b, 0, p.z).d - P(a, 0, p.z).d);
    let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    ctx.globalAlpha = mode === 'dim' ? 0.2 : mode === 'hurt' ? 0.5 : n.ghost ? 0.85 : 1;
    xs.forEach((cx) => {
      const x0 = cx - w / 2, x1 = cx + w / 2, z0 = p.z - p.d / 2, z1 = p.z + p.d / 2, h = p.h;
      const c = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], [x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]].map((q) => P(q[0], q[1], q[2]));
      FACES.map((f, i) => ({ i, f, d: (c[f[0]].d + c[f[1]].d + c[f[2]].d + c[f[3]].d) / 4 })).sort((a, b) => b.d - a.d).forEach((fc) => {
        ctx.beginPath();
        fc.f.forEach((k, j) => { if (j) ctx.lineTo(c[k].x, c[k].y); else ctx.moveTo(c[k].x, c[k].y); });
        ctx.closePath();
        ctx.fillStyle = mode === 'down' ? (fc.i === 1 ? colors.danger : colors.bg) : (fc.i === 1 ? n.color : colors.card);
        ctx.fill();
        ctx.lineWidth = mode === 'on' || mode === 'sel' ? 3 : 1.4;
        ctx.strokeStyle = mode === 'on' ? colors.accent : mode === 'sel' ? colors.select : colors.ink;
        ctx.setLineDash(n.dashed || n.ghost ? [5, 4] : []);
        ctx.stroke();
      });
      c.forEach((q) => { minx = Math.min(minx, q.x); miny = Math.min(miny, q.y); maxx = Math.max(maxx, q.x); maxy = Math.max(maxy, q.y); });
      if (mode === 'down') {
        ctx.setLineDash([]); ctx.strokeStyle = colors.bg; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(c[4].x, c[4].y); ctx.lineTo(c[6].x, c[6].y); ctx.moveTo(c[5].x, c[5].y); ctx.lineTo(c[7].x, c[7].y); ctx.stroke();
      }
    });
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    bb[n.id] = [minx, miny, maxx, maxy];
  }
  function floorLine(a, b, s) {
    const pa = P(a.x, 0.02, a.z), pb = P(b.x, 0.02, b.z);
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.globalAlpha = s.a; ctx.setLineDash(s.dash || []); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  function label(n, mode) {
    const pn = at(n.id); if (!pn) return;
    const p = P(pn.x, pn.h + 0.12, pn.z);
    const fs = Math.max(9, Math.min(15, p.f * 0.34));
    const strong = mode === 'on' || mode === 'sel' || mode === 'down';
    if (n.minor && fs < 10.5 && !strong) return;
    const l1 = labelMode === 'real' ? n.sub || n.title : n.title;
    const l2 = labelMode === 'both' && fs >= 10.5 && !n.minor ? n.sub : '';
    ctx.globalAlpha = mode === 'dim' ? 0.28 : mode === 'hurt' ? 0.6 : 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const f1 = '700 ' + fs + 'px system-ui, "Segoe UI", Tahoma, sans-serif', f2 = (fs * 0.82) + 'px ui-monospace, Consolas, monospace';
    ctx.font = f1; const w1 = ctx.measureText(l1).width;
    ctx.font = f2; const w2 = l2 ? ctx.measureText(l2).width : 0;
    const w = Math.max(w1, w2) + 8, h = fs * (l2 ? 2.25 : 1.3) + 2;
    ctx.fillStyle = mode === 'on' ? colors.accent : colors.bg; ctx.fillRect(p.x - w / 2, p.y - h, w, h);
    ctx.strokeStyle = colors.ink; ctx.lineWidth = 1; ctx.strokeRect(p.x - w / 2, p.y - h, w, h);
    ctx.fillStyle = mode === 'on' ? colors.onAccent : colors.ink;
    if (l2) { ctx.font = f2; ctx.direction = 'ltr'; ctx.fillText(l2, p.x, p.y - 2); ctx.font = f1; ctx.direction = opts.rtl ? 'rtl' : 'ltr'; ctx.fillText(l1, p.x, p.y - fs * 1.05 - 2); }
    else { ctx.font = f1; ctx.direction = opts.rtl && labelMode !== 'real' ? 'rtl' : 'ltr'; ctx.fillText(l1, p.x, p.y - 2); }
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    if (dead) return;
    const k = reduce ? 1 : 0.09;
    cam.tx += (goal.tx - cam.tx) * k; cam.tz += (goal.tz - cam.tz) * k; cam.dist += (goal.dist - cam.dist) * k;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    layout.zones.forEach((F) => {
      const fp = [[F.x0, F.z0], [F.x1, F.z0], [F.x1, F.z1], [F.x0, F.z1]].map((q) => P(q[0], 0, q[1]));
      ctx.beginPath(); fp.forEach((q, i) => { if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.closePath();
      ctx.fillStyle = colors.floor; ctx.fill(); ctx.strokeStyle = colors.ink; ctx.lineWidth = 2; ctx.setLineDash([10, 6]); ctx.stroke(); ctx.setLineDash([]);
      const fl = P(F.x1 - 0.3, 0, F.z1 - 0.35); ctx.font = '700 12px ui-monospace, Consolas, monospace'; ctx.fillStyle = colors.muted;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.direction = 'ltr'; ctx.fillText(F.name, fl.x, fl.y);
    });
    const dimAll = st.dim;
    view.edges.forEach((e) => {
      const a = at(e.a), b = at(e.b); if (!a || !b) return;
      const s = { c: colors.ink, w: 1.2, a: dimAll ? 0.1 : 0.34 };
      if (e.kind === 'async') s.dash = [6, 5];
      if (e.kind === 'data') { s.w = 1; s.dash = [2, 4]; }
      if (e.kind === 'deploy') { s.c = colors.deploy; s.dash = [8, 4]; s.a = dimAll ? 0.12 : 0.5; }
      if (e.kind === 'link') { s.dash = [1, 7]; s.a = dimAll ? 0.05 : 0.22; }
      floorLine(a, b, s);
    });
    for (let i = 0; i + 1 < st.path.length; i++) { const a = at(st.path[i]), b = at(st.path[i + 1]); if (a && b) floorLine(a, b, { c: colors.accent, w: 4, a: 1 }); }
    const ns = view.nodes.filter((n) => at(n.id)).sort((a, b) => P(at(b.id).x, 0, at(b.id).z).d - P(at(a.id).x, 0, at(a.id).z).d);
    ns.forEach((n) => drawBox(n, modeOf(n)));
    ns.forEach((n) => label(n, modeOf(n)));
    const path = st.path.filter((id) => at(id));
    if (path.length > 1) {
      const segs = path.length - 1, dur = 650 * segs + 300;
      const t = reduce ? 1 : Math.min(1, (Math.max(0, now - st.t0) % (dur + 1100)) / dur);
      const f = t * segs, si = Math.max(0, Math.min(segs - 1, Math.floor(f))), u = f - si, a = at(path[si]), b = at(path[si + 1]);
      const hop = Math.sin(u * Math.PI) * 0.5, p = P(a.x + (b.x - a.x) * u, Math.max(a.h, b.h) * 0.5 + 0.5 + hop, a.z + (b.z - a.z) * u);
      const r = Math.max(6, p.f * 0.2);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fillStyle = colors.accent; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = colors.ink; ctx.stroke();
    }
    raf = requestAnimationFrame(draw);
  }

  // ----- interaction -----
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (e.shiftKey || e.buttons === 2) pan(-dx * cam.dist * 0.0016, -dy * cam.dist * 0.0016);
    else { cam.yaw += dx * 0.006; cam.pitch = clamp(cam.pitch + dy * 0.005, 0.25, 1.5); }
  });
  cv.addEventListener('pointerup', (e) => { if (drag && drag.moved < 6) pick(e); drag = null; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => { e.preventDefault(); goal.dist = clamp(goal.dist * (e.deltaY > 0 ? 1.1 : 0.9), 8, 160); }, { passive: false });
  cv.addEventListener('keydown', (e) => {
    const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', '0': 'reset' }[e.key];
    if (m) { e.preventDefault(); camera(m); }
  });
  function pan(dx, dz) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    goal.tx += dx * cy + dz * sy; goal.tz += -dx * sy + dz * cy; cam.tx = goal.tx; cam.tz = goal.tz;
  }
  function pick(e) {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null;
    view.nodes.forEach((n) => {
      const b = bb[n.id], p = at(n.id); if (!b || !p || x < b[0] || x > b[2] || y < b[1] || y > b[3]) return;
      const d = P(p.x, 0, p.z).d; if (!best || d < best.d) best = { id: n.id, d };
    });
    if (opts.onPick) opts.onPick(best ? best.id : null);
  }
  function camera(a) {
    if (a === 'left') cam.yaw -= 0.2; if (a === 'right') cam.yaw += 0.2;
    if (a === 'up') cam.pitch = Math.min(1.5, cam.pitch + 0.12); if (a === 'down') cam.pitch = Math.max(0.25, cam.pitch - 0.12);
    if (a === 'in') goal.dist = Math.max(8, goal.dist * 0.85); if (a === 'out') goal.dist = Math.min(160, goal.dist * 1.18);
    if (a === 'top') { cam.pitch = 1.5; cam.yaw = 0; }
    if (a === 'reset') { cam.yaw = HOME.yaw; cam.pitch = HOME.pitch; home(); }
  }
  function focus(ids, wide) {
    if (!ids || !ids.length) return home();
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    ids.forEach((id) => { const n = at(id); if (!n) return; x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); z0 = Math.min(z0, n.z); z1 = Math.max(z1, n.z); });
    if (x0 === 1e9) return home();
    goal.tx = (x0 + x1) / 2; goal.tz = (z0 + z1) / 2;
    goal.dist = clamp(13 + Math.max(x1 - x0, (z1 - z0) * 1.3) * 1.5, wide ? 28 : 20, 120);
  }

  resize(); raf = requestAnimationFrame(draw);

  return {
    kind: 'canvas',
    element: cv,
    setData(v, l) { view = v; layout = l; },
    setState(s) { Object.assign(st, s); if (s.path) st.t0 = performance.now(); },
    focus,
    focusPoint(x, z) { goal.tx = x; goal.tz = z; },
    camera,
    getView() { return { x: cam.tx, z: cam.tz, dist: cam.dist, yaw: cam.yaw }; },
    setColors(c) { colors = c; },
    setLabelMode(m) { labelMode = m; },
    resize,
    destroy() { dead = true; cancelAnimationFrame(raf); cv.remove(); },
  };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
