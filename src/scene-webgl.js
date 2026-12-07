// WebGL scene (three.js): the default implementation of the scene contract
// (see src/SCENE-CONTRACT.md). Same camera model as scene-canvas.js, but lit,
// shadowed and with real geometry. Layout coordinates are mapped to three.js
// with X negated (see V), so the picture matches the canvas scene.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HOME = { yaw: -0.3, pitch: 0.92 };
const SLAB = 0.04; // zone floor height
const Y_EDGE = SLAB + 0.02, Y_PATH = SLAB + 0.035, Y_HALO = SLAB + 0.012;

export function createWebglScene(host, opts) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    throw new Error('WebGL is not available: ' + (err && err.message));
  }
  if (!renderer.getContext()) { renderer.dispose(); throw new Error('WebGL is not available'); }

  let view = opts.view, layout = opts.layout, colors = opts.colors;
  let labelMode = opts.labelMode || 'both';
  const reduce = !!opts.reducedMotion;
  const st = { selected: null, path: [], down: null, affected: [], dim: false, t0: 0 };
  const cam = { yaw: HOME.yaw, pitch: HOME.pitch, dist: 46, tx: 0, tz: 0 };
  const goal = { tx: 0, tz: 0, dist: 46 };
  let W = 1, H = 1, raf = 0, dead = false, dirty = true, lastT = 0;

  // ----- renderer, canvas, overlay -----
  const cv = renderer.domElement;
  cv.className = 'sa-canvas';
  cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', opts.ariaLabel || '3D map');
  cv.style.display = 'block';
  cv.style.touchAction = 'none';
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(cv);
  const overlay = document.createElement('div');
  overlay.className = 'sa-labels';
  Object.assign(overlay.style, { position: 'absolute', left: '0', top: '0', right: '0', bottom: '0', overflow: 'hidden', pointerEvents: 'none' });
  host.appendChild(overlay);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 600);
  const V = (x, y, z) => new THREE.Vector3(-x, y, z);

  // ----- colour helper: resolves any CSS colour through a 2D canvas -----
  const probe = document.createElement('canvas'); probe.width = probe.height = 1;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  const colCache = new Map();
  function col(css) {
    const key = String(css);
    let c = colCache.get(key);
    if (!c) {
      c = new THREE.Color(0x888888);
      if (pctx) {
        pctx.clearRect(0, 0, 1, 1); pctx.fillStyle = '#888'; pctx.fillStyle = key; pctx.fillRect(0, 0, 1, 1);
        const d = pctx.getImageData(0, 0, 1, 1).data;
        c.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace);
      }
      colCache.set(key, c);
    }
    return c;
  }
  const tmp = new THREE.Color();
  const mix = (a, b, t) => tmp.copy(col(a)).lerp(col(b), t).clone();
  function grey(c, t) { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return c.clone().lerp(tmp.setRGB(l, l, l), t); }

  // ----- shared, long-lived resources -----
  const longLived = [];
  const keep = (o) => { longLived.push(o); return o; };
  const boxGeo = keep(new THREE.BoxGeometry(1, 1, 1)); boxGeo.translate(0, 0.5, 0); // base on y = 0
  const cubeGeo = keep(new THREE.BoxGeometry(1, 1, 1));
  const planeGeo = keep(new THREE.PlaneGeometry(1, 1)); planeGeo.rotateX(-Math.PI / 2);
  const sphereGeo = keep(new THREE.SphereGeometry(1, 20, 14));

  function patternTex(fn) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 4;
    const g = c.getContext('2d'); fn(g);
    const t = keep(new THREE.CanvasTexture(c));
    t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const dashTex = patternTex((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 38, 4); });
  const dotTex = patternTex((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 20, 4); });
  const flowTex = patternTex((g) => {
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.45)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 4);
  });
  const KIND = {
    sync: { w: 0.075, tex: null, period: 1 },
    async: { w: 0.075, tex: dashTex, period: 0.55 },
    data: { w: 0.04, tex: dotTex, period: 0.24 },
    deploy: { w: 0.085, tex: dashTex, period: 0.7 },
    link: { w: 0.035, tex: dotTex, period: 0.3 },
  };

  // light rig
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb8b8c8, 1.55);
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  const crossMat = keep(new THREE.MeshBasicMaterial());
  const haloMats = {
    on: keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false })),
    sel: keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false })),
    down: keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false })),
  };
  const packet = new THREE.Group();
  const pCore = new THREE.Mesh(sphereGeo, keep(new THREE.MeshBasicMaterial()));
  const pRim = new THREE.Mesh(sphereGeo, keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide })));
  const pGlow = new THREE.Mesh(sphereGeo, keep(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })));
  pCore.scale.setScalar(0.24); pRim.scale.setScalar(0.3); pGlow.scale.setScalar(0.5);
  packet.add(pRim, pCore, pGlow);
  packet.visible = false; packet.renderOrder = 5;
  [pCore, pRim, pGlow].forEach((m) => { m.renderOrder = 5; });
  scene.add(packet);

  // ----- per-data resources -----
  let content = null; // group holding everything rebuilt by setData
  let own = [];       // geometries / materials / textures to dispose on rebuild
  let recs = {};      // node id -> record
  let zoneRecs = [];
  let edgeRecs = [];
  let pathGroup = null, pathOwn = [];
  let pickables = [];
  const mine = (o) => { own.push(o); return o; };

  function disposeList(list) { list.forEach((o) => o.dispose && o.dispose()); }
  function clearContent() {
    if (content) scene.remove(content);
    disposeList(own); own = []; recs = {}; zoneRecs = []; edgeRecs = []; pickables = [];
    clearPath();
    overlay.textContent = '';
    content = null;
  }
  function clearPath() {
    if (pathGroup) scene.remove(pathGroup);
    disposeList(pathOwn); pathOwn = []; pathGroup = null;
  }

  const at = (id) => layout.nodes[id];

  // flat ribbon on the ground between two layout points; u runs along it in pattern periods
  function ribbon(a, b, y, width, period, mat) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1e-3;
    const nx = (-dz / len) * width / 2, nz = (dx / len) * width / 2;
    const pos = new Float32Array([a.x - nx, y, a.z - nz, a.x + nx, y, a.z + nz, b.x + nx, y, b.z + nz, b.x - nx, y, b.z - nz]);
    for (let i = 0; i < 12; i += 3) pos[i] = -pos[i];
    const u = len / period;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, u, 1, u, 0]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Mesh(g, mat);
    m.material.side = THREE.DoubleSide;
    m.renderOrder = 2;
    return { mesh: m, geo: g };
  }

  const edgeGeoCache = new Map();
  function edgeGeo(w, h, d) {
    const key = w.toFixed(3) + '|' + h.toFixed(3) + '|' + d.toFixed(3);
    let g = edgeGeoCache.get(key);
    if (!g) {
      const b = new THREE.BoxGeometry(w, h, d); b.translate(0, h / 2, 0);
      g = new THREE.EdgesGeometry(b); b.dispose();
      edgeGeoCache.set(key, g); mine(g);
    }
    return g;
  }

  // ----- build -----
  function build() {
    clearContent();
    edgeGeoCache.clear();
    content = new THREE.Group();
    scene.add(content);

    // light / shadow fit to the layout
    const span = Math.max(layout.span, 10), c = layout.center;
    sun.position.copy(V(c.x - span * 0.45, span * 0.9, c.z - span * 0.35));
    sun.target.position.copy(V(c.x, 0, c.z));
    const sc = sun.shadow.camera, r = span * 0.8;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = span * 3;
    sc.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;

    // shadow catcher on the ground (transparent except for shadows)
    const bd = layout.bounds;
    const catcher = new THREE.Mesh(mine(new THREE.PlaneGeometry(1, 1)), mine(new THREE.ShadowMaterial({ opacity: 0.2 })));
    catcher.rotation.x = -Math.PI / 2;
    catcher.scale.set(bd.x1 - bd.x0 + 12, bd.z1 - bd.z0 + 12, 1);
    catcher.position.copy(V((bd.x0 + bd.x1) / 2, 0.001, (bd.z0 + bd.z1) / 2));
    catcher.receiveShadow = true;
    content.add(catcher);

    // zones
    layout.zones.forEach((F) => {
      const w = F.x1 - F.x0, d = F.z1 - F.z0;
      const mat = mine(new THREE.MeshLambertMaterial());
      const slab = new THREE.Mesh(mine(new THREE.BoxGeometry(w, SLAB, d)), mat);
      slab.position.copy(V((F.x0 + F.x1) / 2, SLAB / 2, (F.z0 + F.z1) / 2));
      slab.receiveShadow = true;
      content.add(slab);
      const pts = [[F.x0, F.z0], [F.x1, F.z0], [F.x1, F.z1], [F.x0, F.z1]].map((q) => V(q[0], Y_EDGE, q[1]));
      const lmat = mine(new THREE.LineDashedMaterial({ dashSize: 0.35, gapSize: 0.22 }));
      const line = new THREE.LineLoop(mine(new THREE.BufferGeometry().setFromPoints(pts)), lmat);
      line.computeLineDistances();
      content.add(line);
      // name on the floor
      const tw = Math.max(1.2, Math.min(5.2, w - 0.6)), th = tw / 8;
      const tc = document.createElement('canvas'); tc.width = 1024; tc.height = 128;
      const tex = mine(new THREE.CanvasTexture(tc)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const tmat = mine(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      const xr = F.x1 - 0.3, zc = F.z1 - 0.3 - th / 2, xl = xr - tw, zb = zc - th / 2, zt = zc + th / 2;
      const g = mine(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-xl, Y_EDGE + 0.004, zb, -xr, Y_EDGE + 0.004, zb, -xr, Y_EDGE + 0.004, zt, -xl, Y_EDGE + 0.004, zt]), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      const label = new THREE.Mesh(g, tmat); label.renderOrder = 3;
      content.add(label);
      zoneRecs.push({ F, mat, lmat, tc, tex });
    });

    // edges
    view.edges.forEach((e) => {
      const a = at(e.a), b = at(e.b); if (!a || !b) return;
      const k = KIND[e.kind] || KIND.sync;
      const mat = mine(new THREE.MeshBasicMaterial({ map: k.tex, transparent: true, depthWrite: false }));
      const rb = ribbon(a, b, Y_EDGE, k.w, k.period, mat); mine(rb.geo);
      content.add(rb.mesh);
      edgeRecs.push({ kind: e.kind in KIND ? e.kind : 'sync', mat });
    });

    // nodes
    view.nodes.forEach((n) => {
      const p = at(n.id); if (!p) return;
      const top = mine(new THREE.MeshLambertMaterial());
      const side = mine(new THREE.MeshLambertMaterial());
      [top, side].forEach((m) => { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; });
      const outline = mine(n.dashed || n.ghost ? new THREE.LineDashedMaterial({ dashSize: 0.14, gapSize: 0.09 }) : new THREE.LineBasicMaterial());
      const group = new THREE.Group();
      group.position.copy(V(p.x, 0, p.z));
      const parts = p.replicas || 1, gap = 0.16, w = (p.w - gap * (parts - 1)) / parts;
      const meshes = [];
      for (let i = 0; i < parts; i++) {
        const cx = -p.w / 2 + w / 2 + i * (w + gap); // local x (layout orientation; mirrored by group scale below)
        const mesh = new THREE.Mesh(boxGeo, [side, side, top, side, side, side]);
        mesh.scale.set(w, p.h, p.d); mesh.position.x = -cx;
        mesh.castShadow = true; mesh.receiveShadow = true;
        mesh.userData.id = n.id;
        const ln = new THREE.LineSegments(edgeGeo(w, p.h, p.d), outline);
        ln.computeLineDistances(); ln.position.x = -cx;
        group.add(mesh, ln);
        meshes.push({ mesh, ln, cx, w });
        pickables.push(mesh);
      }
      const halo = new THREE.Mesh(planeGeo, haloMats.on);
      halo.scale.set(p.w + 0.34, 1, p.d + 0.34); halo.position.y = Y_HALO - 0.001; halo.renderOrder = 1; halo.visible = false;
      halo.position.set(-0, Y_HALO, 0);
      group.add(halo);
      content.add(group);

      const el = document.createElement('div');
      el.className = 'sa-label';
      Object.assign(el.style, {
        position: 'absolute', left: '0', top: '0', pointerEvents: 'none', whiteSpace: 'nowrap', textAlign: 'center',
        padding: '1px 4px', border: '1px solid', willChange: 'transform', display: 'none', lineHeight: '1.25', boxSizing: 'border-box',
      });
      const t1 = document.createElement('div'); t1.style.fontWeight = '700';
      const t2 = document.createElement('div'); t2.dir = 'ltr'; t2.style.fontFamily = 'ui-monospace, Consolas, monospace';
      el.append(t1, t2);
      overlay.appendChild(el);
      recs[n.id] = { n, p, group, meshes, top, side, outline, halo, el, t1, t2, cross: null, mode: '', fs: 0, l1: null, l2: null, shown: false };
    });
    paint();
    rebuildPath();
    dirty = true;
  }

  function modeOf(n) {
    if (st.down === n.id) return 'down';
    if (st.path.indexOf(n.id) >= 0) return 'on';
    if (st.selected === n.id) return 'sel';
    if (st.affected.indexOf(n.id) >= 0) return 'hurt';
    if (st.dim) return 'dim';
    return '';
  }
  function setOpacity(m, o) {
    const t = o < 1;
    if (m.transparent !== t) { m.transparent = t; m.needsUpdate = true; }
    m.opacity = o;
  }

  // recolour and re-pose everything from `colors` and `st` (no geometry is rebuilt)
  function paint() {
    hemi.groundColor.copy(mix(colors.floor, colors.ink, 0.35)).lerp(tmp.setRGB(0.75, 0.75, 0.8), 0.6);
    crossMat.color.copy(col(colors.bg));
    haloMats.on.color.copy(col(colors.accent));
    haloMats.sel.color.copy(col(colors.select));
    haloMats.down.color.copy(col(colors.danger));
    packet.children[0].material.color.copy(col(colors.accent));
    packet.children[1].material.color.copy(col(colors.ink));
    packet.children[2].material.color.copy(col(colors.glow || colors.accent));
    flowMats.forEach((m) => m.color.copy(col(colors.accent)));

    zoneRecs.forEach((z) => {
      z.mat.color.copy(col(colors.floor));
      z.lmat.color.copy(col(colors.ink));
      const g = z.tc.getContext('2d'); g.clearRect(0, 0, 1024, 128);
      let fs = 78; g.font = '700 ' + fs + 'px ui-monospace, Consolas, monospace';
      const mw = g.measureText(z.F.name).width; if (mw > 1000) { fs = Math.floor(fs * 1000 / mw); g.font = '700 ' + fs + 'px ui-monospace, Consolas, monospace'; }
      g.fillStyle = colors.muted; g.textAlign = 'right'; g.textBaseline = 'middle'; g.direction = 'ltr';
      g.fillText(z.F.name, 1020, 66);
      z.tex.needsUpdate = true;
    });

    const dimAll = st.dim;
    edgeRecs.forEach((er) => {
      const dv = er.kind === 'deploy' ? colors.deploy : colors.ink;
      er.mat.color.copy(col(dv));
      const base = er.kind === 'deploy' ? 0.7 : er.kind === 'link' ? 0.3 : er.kind === 'data' ? 0.5 : 0.5;
      er.mat.opacity = dimAll ? base * 0.25 : base;
    });

    Object.keys(recs).forEach((id) => {
      const r = recs[id], n = r.n, p = r.p, mode = modeOf(n);
      r.mode = mode;
      const hurt = mode === 'hurt';
      let topC = col(n.color), sideC = col(colors.card);
      if (mode === 'down') { topC = col(colors.danger); sideC = mix(colors.card, colors.danger, 0.3); }
      else if (hurt) { topC = grey(topC, 0.75); sideC = grey(sideC, 0.5); }
      r.top.color.copy(topC); r.side.color.copy(sideC);
      const alpha = mode === 'dim' ? 0.2 : hurt ? 0.55 : n.ghost ? 0.55 : 1;
      setOpacity(r.top, alpha); setOpacity(r.side, alpha);
      const lc = mode === 'on' ? colors.accent : mode === 'sel' ? colors.select : mode === 'down' ? colors.danger : colors.ink;
      r.outline.color.copy(col(lc));
      setOpacity(r.outline, mode === 'dim' ? 0.3 : hurt ? 0.6 : 1);
      r.meshes.forEach((m) => { m.mesh.castShadow = alpha >= 0.99; });
      // pose: selected lifts, down sinks and tilts
      const lift = st.selected === n.id && mode !== 'down' ? 0.12 : mode === 'down' ? -0.1 : 0;
      r.lift = lift;
      r.group.position.y = lift;
      r.group.rotation.z = mode === 'down' ? 0.05 : 0;
      const hm = mode === 'on' ? haloMats.on : mode === 'sel' ? haloMats.sel : mode === 'down' ? haloMats.down : st.selected === n.id ? haloMats.sel : null;
      r.halo.visible = !!hm; if (hm) r.halo.material = hm;
      r.halo.position.y = Y_HALO - lift; // stays on the floor
      // cross on a broken box
      if (mode === 'down' && !r.cross) {
        r.cross = new THREE.Group();
        r.meshes.forEach((m) => {
          const diag = Math.hypot(m.w, p.d) * 0.78, ang = Math.atan2(p.d, m.w);
          [ang, -ang].forEach((a) => {
            const bar = new THREE.Mesh(cubeGeo, crossMat);
            bar.scale.set(diag, 0.05, Math.min(0.2, Math.min(m.w, p.d) * 0.22));
            bar.rotation.y = a; bar.position.set(-m.cx, p.h + 0.03, 0);
            r.cross.add(bar);
          });
        });
        r.group.add(r.cross);
      }
      if (r.cross) r.cross.visible = mode === 'down';
      // label look
      const el = r.el, strong = mode === 'on' || mode === 'sel' || mode === 'down';
      el.className = 'sa-label' + (r.shown ? ' is-shown' : '') + (mode === 'on' ? ' is-on' : '') + (st.selected === n.id ? ' is-sel' : '') +
        (mode === 'down' ? ' is-down' : '') + (mode === 'dim' ? ' is-dim' : '') + (hurt ? ' is-hurt' : '');
      el.style.background = mode === 'on' ? colors.accent : colors.bg;
      el.style.color = mode === 'on' ? colors.onAccent : colors.ink;
      el.style.borderColor = mode === 'down' ? colors.danger : mode === 'sel' ? colors.select : colors.ink;
      el.style.opacity = mode === 'dim' ? '0.28' : hurt ? '0.6' : '1';
      r.strong = strong;
    });
    dirty = true;
  }

  // active path: flowing ribbons per leg; the packet reads st.path every frame
  let flowMats = [];
  function rebuildPath() {
    clearPath(); flowMats = [];
    const ids = st.path.filter((id) => at(id));
    if (ids.length < 2) { packet.visible = false; placePacket(performance.now()); return; }
    pathGroup = new THREE.Group();
    for (let i = 0; i + 1 < ids.length; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: flowTex, transparent: true, depthWrite: false, color: col(colors.accent) });
      const rb = ribbon(at(ids[i]), at(ids[i + 1]), Y_PATH, 0.2, 0.8, mat);
      rb.mesh.renderOrder = 4;
      pathGroup.add(rb.mesh); pathOwn.push(mat, rb.geo); flowMats.push(mat);
    }
    scene.add(pathGroup);
    packet.visible = true;
    placePacket(performance.now());
    dirty = true;
  }
  function pathAnimating() { return !reduce && st.path.filter((id) => at(id)).length > 1; }
  function placePacket(now) {
    const path = st.path.filter((id) => at(id));
    if (path.length < 2) { packet.visible = false; return; }
    const segs = path.length - 1, dur = 650 * segs + 300;
    const t = reduce ? 1 : Math.min(1, (Math.max(0, now - st.t0) % (dur + 1100)) / dur);
    const f = t * segs, si = clamp(Math.floor(f), 0, segs - 1), u = f - si, a = at(path[si]), b = at(path[si + 1]);
    const hop = Math.sin(u * Math.PI) * 0.5;
    packet.position.copy(V(a.x + (b.x - a.x) * u, Math.max(a.h, b.h) + 0.45 + hop, a.z + (b.z - a.z) * u));
    pGlow.scale.setScalar(0.5 + (reduce ? 0 : 0.06 * Math.sin(now / 160)));
    packet.visible = true;
  }

  // ----- camera -----
  function home() {
    goal.tx = layout.center.x; goal.tz = layout.center.z;
    goal.dist = clamp(8 + layout.span * 1.27, 16, 120);
  }
  home(); cam.tx = goal.tx; cam.tz = goal.tz; cam.dist = goal.dist;

  function updateCamera() {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    camera.position.copy(V(cam.tx - cp * sy * cam.dist, sp * cam.dist, cam.tz - cp * cy * cam.dist));
    camera.up.set(0, 1, 0);
    camera.lookAt(V(cam.tx, 0, cam.tz));
    camera.updateMatrixWorld();
  }
  function resize() {
    const r = host.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    // same pixels-per-unit as the canvas scene: f = min(W, 1.25H) * 1.5 / depth
    const f = Math.min(W, H * 1.25) * 1.5;
    camera.fov = (2 * Math.atan(H / 2 / f) * 180) / Math.PI;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, 0, -H * 0.02, W, H); // canvas scene centres at 52% height
    camera.updateProjectionMatrix();
    dirty = true;
  }
  const rect = () => cv.getBoundingClientRect();

  // ----- labels -----
  const v3 = new THREE.Vector3();
  function updateLabels() {
    const ppu = Math.min(W, H * 1.25) * 1.5;
    Object.keys(recs).forEach((id) => {
      const r = recs[id], p = r.p, n = r.n;
      v3.copy(V(p.x, p.h + 0.12 + (r.lift || 0), p.z));
      const depth = -v3.clone().applyMatrix4(camera.matrixWorldInverse).z;
      v3.project(camera);
      const sx = (v3.x * 0.5 + 0.5) * W, sy = (-v3.y * 0.5 + 0.5) * H;
      const fs = clamp((ppu / Math.max(depth, 1)) * 0.34, 9, 15);
      const strong = r.strong;
      let show = depth > 0.6 && v3.z < 1 && sx > -200 && sx < W + 200 && sy > -80 && sy < H + 80;
      if (show && n.minor && fs < 10.5 && !strong) show = false;
      if (!show) { if (r.shown) { r.el.style.display = 'none'; r.shown = false; } return; }
      const l1 = labelMode === 'real' ? n.sub || n.title : n.title;
      const l2 = labelMode === 'both' && fs >= 10.5 && !n.minor ? n.sub || '' : '';
      if (l1 !== r.l1) { r.t1.textContent = l1; r.l1 = l1; }
      if (l2 !== r.l2) { r.t2.textContent = l2; r.t2.style.display = l2 ? 'block' : 'none'; r.l2 = l2; }
      const real = labelMode === 'real';
      r.t1.dir = opts.rtl && !real ? 'rtl' : 'ltr';
      r.t1.style.fontFamily = real ? 'ui-monospace, Consolas, monospace' : 'system-ui, "Segoe UI", Tahoma, sans-serif';
      if (Math.abs(fs - r.fs) > 0.2) { r.fs = fs; r.t1.style.fontSize = fs + 'px'; r.t2.style.fontSize = (fs * 0.82) + 'px'; }
      if (!r.shown) { r.el.style.display = 'block'; r.shown = true; }
      r.el.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-100%)';
      r.el.style.zIndex = String(Math.max(1, 100000 - Math.round(depth * 100)) + (strong ? 100000 : 0));
    });
  }

  // ----- frame loop (renders only when something changed) -----
  function loop(now) {
    if (dead) return;
    const dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
    const k = reduce ? 1 : 1 - Math.pow(0.91, dt * 60);
    const ex = goal.tx - cam.tx, ez = goal.tz - cam.tz, ed = goal.dist - cam.dist;
    if (Math.abs(ex) + Math.abs(ez) + Math.abs(ed) > 1e-4) {
      cam.tx += ex * k; cam.tz += ez * k; cam.dist += ed * k; dirty = true;
      if (Math.abs(ex) + Math.abs(ez) + Math.abs(ed) < 1e-3) { cam.tx = goal.tx; cam.tz = goal.tz; cam.dist = goal.dist; }
    }
    if (pathAnimating()) {
      flowTex.offset.x = -((now / 1000) * 1.1) % 1;
      placePacket(now); dirty = true;
    }
    if (dirty) {
      dirty = false;
      updateCamera();
      renderer.render(scene, camera);
      updateLabels();
    }
    raf = requestAnimationFrame(loop);
  }

  // ----- interaction -----
  const ptrs = new Map();
  let drag = null, pinch = 0;
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); cleanups.push(() => t.removeEventListener(ev, fn, o)); };
  const cleanups = [];
  function pan(dx, dz) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    goal.tx += dx * cy + dz * sy; goal.tz += -dx * sy + dz * cy; cam.tx = goal.tx; cam.tz = goal.tz; dirty = true;
  }
  on(cv, 'pointerdown', (e) => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 };
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); if (drag) drag.moved = 1e6; }
  });
  on(cv, 'pointermove', (e) => {
    const q = ptrs.get(e.pointerId); if (!q) return;
    if (ptrs.size >= 2) {
      q.x = e.clientX; q.y = e.clientY;
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && d > 0) { goal.dist = clamp(goal.dist * (pinch / d), 8, 160); cam.dist = goal.dist; dirty = true; }
      pinch = d; return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; q.x = e.clientX; q.y = e.clientY;
    if (e.shiftKey || e.buttons === 2) pan(-dx * cam.dist * 0.0016, -dy * cam.dist * 0.0016);
    else { cam.yaw += dx * 0.006; cam.pitch = clamp(cam.pitch + dy * 0.005, 0.25, 1.5); dirty = true; }
  });
  const end = (e) => {
    const wasOne = ptrs.size === 1;
    ptrs.delete(e.pointerId); pinch = 0;
    try { cv.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (e.type === 'pointerup' && wasOne && drag && drag.moved < 6) pick(e);
    if (!ptrs.size) drag = null;
  };
  on(cv, 'pointerup', end);
  on(cv, 'pointercancel', end);
  on(cv, 'contextmenu', (e) => e.preventDefault());
  on(cv, 'wheel', (e) => { e.preventDefault(); goal.dist = clamp(goal.dist * (e.deltaY > 0 ? 1.1 : 0.9), 8, 160); }, { passive: false });
  on(cv, 'keydown', (e) => {
    const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', '0': 'reset' }[e.key];
    if (m) { e.preventDefault(); cameraAction(m); }
  });
  on(cv, 'webglcontextlost', (e) => e.preventDefault());
  on(cv, 'webglcontextrestored', () => { dirty = true; });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(e) {
    const r = rect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    updateCamera();
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (opts.onPick) opts.onPick(hit ? hit.object.userData.id : null);
  }
  function cameraAction(a) {
    if (a === 'left') cam.yaw -= 0.2;
    if (a === 'right') cam.yaw += 0.2;
    if (a === 'up') cam.pitch = Math.min(1.5, cam.pitch + 0.12);
    if (a === 'down') cam.pitch = Math.max(0.25, cam.pitch - 0.12);
    if (a === 'in') goal.dist = Math.max(8, goal.dist * 0.85);
    if (a === 'out') goal.dist = Math.min(160, goal.dist * 1.18);
    if (a === 'top') { cam.pitch = 1.5; cam.yaw = 0; }
    if (a === 'reset') { cam.yaw = HOME.yaw; cam.pitch = HOME.pitch; home(); }
    dirty = true;
  }
  function focus(ids, wide) {
    if (!ids || !ids.length) return home();
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    ids.forEach((id) => { const n = at(id); if (!n) return; x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); z0 = Math.min(z0, n.z); z1 = Math.max(z1, n.z); });
    if (x0 === 1e9) return home();
    goal.tx = (x0 + x1) / 2; goal.tz = (z0 + z1) / 2;
    goal.dist = clamp(13 + Math.max(x1 - x0, (z1 - z0) * 1.3) * 1.5, wide ? 28 : 20, 120);
  }

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => resize()); ro.observe(host); }

  build();
  resize();
  raf = requestAnimationFrame(loop);

  return {
    kind: 'webgl',
    element: cv,
    setData(v, l) { view = v; layout = l; build(); },
    setState(s) {
      Object.assign(st, s);
      if (!Array.isArray(st.path)) st.path = [];
      if (!Array.isArray(st.affected)) st.affected = [];
      if (s.path) st.t0 = performance.now();
      paint();
      if (s.path) rebuildPath();
    },
    focus,
    focusPoint(x, z) { goal.tx = x; goal.tz = z; },
    camera: cameraAction,
    getView() { return { x: cam.tx, z: cam.tz, dist: cam.dist, yaw: cam.yaw }; },
    setColors(c) { colors = c; paint(); },
    setLabelMode(m) { labelMode = m; Object.keys(recs).forEach((id) => { recs[id].l1 = recs[id].l2 = null; }); dirty = true; },
    resize,
    destroy() {
      dead = true; cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      cleanups.forEach((f) => f());
      clearContent();
      disposeList(longLived);
      scene.remove(packet);
      renderer.dispose();
      cv.remove(); overlay.remove();
    },
  };
}
