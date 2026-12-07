// Auto-layout: turns a model with no coordinates into positions on a floor plan.
//
// Layers in the "main" lane become rows, front to back, in the order they are
// listed. Layers with lane "left" or "right" become columns beside the rows.
// Inside a row, nodes are ordered by the average position of their neighbours
// (barycentre), so a database ends up behind the service that owns it.
//
// Units are abstract "metres". x runs left to right, z runs front to back.

const SIZES = {
  s: [1.05, 0.9, 0.6],
  m: [1.35, 1.1, 0.9],
  l: [2.6, 1.15, 1.0],
  xl: [4.6, 1.2, 1.2],
};
const KIND_SHAPE = {
  database: { h: 0.55, w: 0.85, d: 0.85 },
  cache: { h: 0.65 },
  queue: { h: 0.5, w: 1.5 },
  storage: { h: 0.65 },
  client: { h: 0.65 },
  person: { h: 0.65 },
  external: { h: 0.65 },
  tool: { h: 0.7 },
  edge: { h: 0.55 },
  gateway: { h: 1.25 },
};
const GAP_X = 0.5;
const GAP_ROW = 1.25;
const MAX_PER_ROW = 13;
const SIDE_GAP = 2.2;
const SIDE_STEP = 2.0;

export function nodeBox(node) {
  const base = SIZES[node.size] || SIZES.m;
  const k = KIND_SHAPE[node.kind] || {};
  let w = base[0] * (k.w || 1);
  const d = base[1] * (k.d || 1);
  const h = node.size === 'xl' || node.size === 'l' ? Math.max(base[2], k.h || 0) : k.h || base[2];
  const replicas = Math.max(1, Math.min(6, node.replicas | 0 || 1));
  if (replicas > 1 && node.size !== 'xl' && node.size !== 'l') w = w * (0.75 + 0.45 * replicas);
  return { w, d, h, replicas };
}

export function computeLayout(model, extra) {
  const nodes = model.nodes.concat((extra && extra.nodes) || []);
  const edges = model.edges.concat((extra && extra.edges) || []);
  const layers = model.layers;
  const pos = {};
  const neighbours = {};
  nodes.forEach((n) => { neighbours[n.id] = []; });
  edges.forEach((e) => {
    if (neighbours[e.from] && neighbours[e.to]) { neighbours[e.from].push(e.to); neighbours[e.to].push(e.from); }
  });
  const byLayer = {};
  layers.forEach((l) => { byLayer[l.id] = []; });
  nodes.forEach((n) => { (byLayer[n.layer] || (byLayer[n.layer] = [])).push(n); });

  // ----- main lane: rows -----
  const rows = [];
  layers.filter((l) => !l.lane || l.lane === 'main').forEach((l) => {
    const list = byLayer[l.id] || [];
    if (!list.length) return;
    const parts = Math.ceil(list.length / MAX_PER_ROW);
    const per = Math.ceil(list.length / parts);
    for (let i = 0; i < parts; i++) rows.push({ layer: l.id, nodes: list.slice(i * per, (i + 1) * per) });
  });

  let z = 0;
  rows.forEach((row, ri) => {
    const depth = Math.max.apply(null, row.nodes.map((n) => nodeBox(n).d));
    if (ri > 0) z += rows[ri - 1].depth / 2 + GAP_ROW + depth / 2;
    row.depth = depth; row.z = z;
  });

  const placeRow = (row, useAll) => {
    const want = (n, i) => {
      const xs = neighbours[n.id].map((id) => pos[id]).filter((p) => p && p.main && (useAll || p.row !== row)).map((p) => p.x);
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    };
    const items = row.nodes.map((n, i) => ({ n, i, box: nodeBox(n), want: want(n, i) }));
    const known = items.filter((it) => it.want !== null);
    if (known.length) {
      // nodes with no placed neighbour keep their place between the ones that have
      items.forEach((it, i) => {
        if (it.want !== null) return;
        let prev = null, next = null;
        for (let j = i - 1; j >= 0; j--) if (items[j].want !== null) { prev = items[j].want; break; }
        for (let j = i + 1; j < items.length; j++) if (items[j].want !== null) { next = items[j].want; break; }
        it.want = prev === null ? next - 0.01 : next === null ? prev + 0.01 : (prev + next) / 2;
      });
      items.sort((a, b) => a.want - b.want || a.i - b.i);
    }
    // pack left to right without overlap, then centre on the wanted positions
    let x = 0;
    items.forEach((it, i) => {
      if (i === 0) x = 0; else x += items[i - 1].box.w / 2 + GAP_X + it.box.w / 2;
      it.x = x;
    });
    const width = items[items.length - 1].x - items[0].x;
    let shift = -width / 2;
    if (known.length) {
      const diffs = items.map((it) => it.want - it.x).sort((a, b) => a - b);
      shift = diffs[Math.floor(diffs.length / 2)];
      // spread toward wanted x where there is room, keeping order and gaps
      items.forEach((it) => { it.x += shift; });
      for (let pass = 0; pass < 3; pass++) {
        for (let i = items.length - 1; i >= 0; i--) {
          const max = i === items.length - 1 ? Infinity : items[i + 1].x - (items[i + 1].box.w / 2 + GAP_X + items[i].box.w / 2);
          if (items[i].want > items[i].x) items[i].x = Math.min(items[i].want, max);
        }
        for (let i = 0; i < items.length; i++) {
          const min = i === 0 ? -Infinity : items[i - 1].x + (items[i - 1].box.w / 2 + GAP_X + items[i].box.w / 2);
          if (items[i].want < items[i].x) items[i].x = Math.max(items[i].want, min);
        }
      }
      shift = 0;
    }
    items.forEach((it) => {
      pos[it.n.id] = { x: it.x + shift, z: row.z, w: it.box.w, d: it.box.d, h: it.box.h, replicas: it.box.replicas, main: true, row };
    });
    row.nodes = items.map((it) => it.n);
  };
  rows.forEach((row) => placeRow(row, false));
  for (let pass = 0; pass < 2; pass++) rows.forEach((row) => placeRow(row, true));

  // centre the whole main block on x = 0
  let mx0 = Infinity, mx1 = -Infinity;
  Object.keys(pos).forEach((id) => { mx0 = Math.min(mx0, pos[id].x - pos[id].w / 2); mx1 = Math.max(mx1, pos[id].x + pos[id].w / 2); });
  if (mx0 === Infinity) { mx0 = 0; mx1 = 0; }
  const cx = (mx0 + mx1) / 2;
  Object.keys(pos).forEach((id) => { pos[id].x -= cx; });
  mx0 -= cx; mx1 -= cx;
  const mz0 = rows.length ? rows[0].z : 0, mz1 = rows.length ? rows[rows.length - 1].z : 0;

  // ----- side lanes: columns -----
  const placeSide = (lane, sign) => {
    let col = 0;
    layers.filter((l) => l.lane === lane).forEach((l) => {
      const list = (byLayer[l.id] || []).slice();
      if (!list.length) return;
      const x = (sign < 0 ? mx0 : mx1) + sign * (SIDE_GAP + col * 2.5);
      // Keep the listed order (a pipeline reads top to bottom), but slide the
      // whole column so it sits beside the rows it talks to.
      const wants = [];
      list.forEach((n) => neighbours[n.id].forEach((id) => { const p = pos[id]; if (p && p.main) wants.push(p.z); }));
      const items = list.map((n) => ({ n }));
      const span = (items.length - 1) * SIDE_STEP;
      let start = (mz0 + mz1) / 2 - span / 2;
      if (wants.length && span <= mz1 - mz0 + 2) {
        const mid = wants.reduce((a, b) => a + b, 0) / wants.length;
        start = Math.max(mz0 - 1, Math.min(mz1 + 1 - span, mid - span / 2));
      }
      items.forEach((it, i) => {
        const b = nodeBox(it.n);
        pos[it.n.id] = { x, z: start + i * SIDE_STEP, w: b.w, d: b.d, h: b.h, replicas: b.replicas, main: false, lane };
      });
      col++;
    });
  };
  placeSide('left', -1);
  placeSide('right', 1);

  // nodes whose layer is unknown: park them at the back so nothing is lost
  let stray = 0;
  nodes.forEach((n) => {
    if (pos[n.id]) return;
    const b = nodeBox(n);
    pos[n.id] = { x: mx0 + stray * 1.9, z: mz1 + 3, w: b.w, d: b.d, h: b.h, replicas: b.replicas, main: false, stray: true };
    stray++;
  });

  // ----- zones and bounds -----
  const bound = (ids, pad) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    ids.forEach((id) => {
      const p = pos[id]; if (!p) return;
      x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2);
      z0 = Math.min(z0, p.z - p.d / 2); z1 = Math.max(z1, p.z + p.d / 2);
    });
    if (x0 === Infinity) return null;
    return { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
  };
  const zones = (model.zones || []).map((zn) => {
    const b = bound(nodes.filter((n) => n.zone === zn.id).map((n) => n.id), 0.75);
    return b ? Object.assign({ id: zn.id, name: zn.name }, b) : null;
  }).filter(Boolean);
  const bounds = bound(nodes.map((n) => n.id), 1.2) || { x0: -5, x1: 5, z0: -5, z1: 5 };
  const out = {};
  Object.keys(pos).forEach((id) => {
    const p = pos[id];
    out[id] = { x: round(p.x), z: round(p.z), w: round(p.w), d: round(p.d), h: round(p.h), replicas: p.replicas };
  });
  return {
    nodes: out,
    zones,
    bounds,
    center: { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 },
    span: Math.max(bounds.x1 - bounds.x0, (bounds.z1 - bounds.z0) * 1.3),
  };
}

function round(v) { return Math.round(v * 1000) / 1000; }
