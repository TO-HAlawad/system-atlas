// System Atlas viewer. One page, one embedded JSON model, no network.
import { computeLayout } from './layout.js';
import { createCanvasScene } from './scene-canvas.js';
import { createWebglScene } from './scene-webgl.js';
import { makeT } from './i18n.js';
import { toMermaid, toMarkdown, toText } from '../skills/system-atlas/scripts/lib/export.mjs';

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const THEMES = ['paper', 'midnight', 'blueprint', 'brutalist'];
const THEME_NAMES = { paper: 'Paper', midnight: 'Midnight', blueprint: 'Blueprint', brutalist: 'Brutalist' };

// Model text is untrusted (it is written from whatever a scan found), so it is
// always escaped. Only two bits of markup are understood: `code` and **bold**.
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function rich(s) {
  return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
}

function boot() {
  const raw = $('#atlas-data').textContent;
  let model;
  try { model = JSON.parse(raw); } catch (e) { document.body.innerHTML = '<p style="padding:2rem;font:16px system-ui">This atlas has no model in it yet. Build it with <code>build_atlas.mjs</code>.</p>'; return; }
  const meta = model.meta || {};
  const t = makeT(meta.language);
  const rtl = meta.direction === 'rtl';
  const html = document.documentElement;
  html.lang = meta.language || 'en'; html.dir = rtl ? 'rtl' : 'ltr';
  document.title = meta.title || 'System Atlas';

  model.journeys = model.journeys || []; model.failures = model.failures || []; model.guides = model.guides || []; model.glossary = model.glossary || []; model.zones = model.zones || [];
  const layerIndex = {}; model.layers.forEach((l, i) => { layerIndex[l.id] = i; });
  const byId = {}; model.nodes.forEach((n) => { byId[n.id] = n; });
  let ghost = null; // { nodes, edges } while a guide previews additions
  const get = (id) => byId[id] || (ghost && ghost.nodes.filter((n) => n.id === id)[0]);
  const allEdges = () => model.edges.concat(ghost ? ghost.edges : []);

  const saved = readStore();
  const st = {
    tab: 'map', view: saved.view || '3d', level: saved.level || (meta.audience === 'expert' ? 'tech' : meta.audience === 'beginner' ? 'simple' : 'both'),
    theme: THEMES.includes(saved.theme) ? saved.theme : THEMES.includes(meta.theme) ? meta.theme : 'paper',
    sel: null, j: 0, s: 0, fail: null, guide: 0, playing: false, query: '',
  };
  let hl = { selected: null, path: [], down: null, affected: [], dim: false };
  let layout = computeLayout(model);
  let scene = null, playTimer = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- colours ----------
  function colors() {
    const cs = getComputedStyle(html), v = (k) => cs.getPropertyValue('--' + k).trim();
    return { bg: v('bg'), floor: v('floor'), card: v('card'), ink: v('ink'), muted: v('muted'), accent: v('accent'), onAccent: v('on-accent'), select: v('select'), danger: v('danger'), deploy: v('deploy'), glow: v('accent'), layers: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => v('l' + i)) };
  }
  function layerColor(layerId, col) {
    const l = model.layers[layerIndex[layerId]] || {};
    if (/^#[0-9a-fA-F]{6}$/.test(l.color || '')) return l.color;
    const m = /^l([1-8])$/.exec(l.color || '');
    return col.layers[m ? m[1] - 1 : (layerIndex[layerId] || 0) % 8];
  }
  function buildView() {
    const col = colors();
    const mk = (n, isGhost) => ({ id: n.id, color: layerColor(n.layer, col), title: n.name, sub: n.real || '', minor: n.kind === 'database' || n.size === 's', dashed: n.kind === 'external', ghost: !!isGhost });
    return {
      nodes: model.nodes.map((n) => mk(n, false)).concat(ghost ? ghost.nodes.map((n) => mk(n, true)) : []),
      edges: allEdges().map((e) => ({ a: e.from, b: e.to, kind: e.kind || 'sync' })),
    };
  }

  // ---------- shell ----------
  html.dataset.theme = st.theme; html.dataset.level = st.level;
  $('#sa-title').textContent = meta.title || '';
  $('#sa-sub').textContent = [meta.subtitle, meta.generatedAt ? t('generated') + ': ' + meta.generatedAt : ''].filter(Boolean).join(' · ');
  const tabs = [['map', t('tabMap')], ['journey', t('tabJourney')], ['fail', t('tabFail')]];
  if (model.guides.length) tabs.push(['guides', t('tabGuides')]);
  if (model.glossary.length) tabs.push(['words', t('tabWords')]);
  $('#sa-tabs').innerHTML = tabs.map((x, i) => `<button class="sa-chip" data-tab="${x[0]}" aria-pressed="false">${i + 1} · ${esc(x[1])}</button>`).join('');
  $('#sa-views').innerHTML = [['3d', t('view3d')], ['diagram', t('viewDiagram')], ['outline', t('viewOutline')], ['matrix', t('viewMatrix')]].map((x) => `<button class="sa-seg" data-view="${x[0]}" aria-pressed="false">${esc(x[1])}</button>`).join('');
  $('#sa-views').setAttribute('aria-label', t('views'));
  $('#sa-levels').innerHTML = [['simple', t('levelSimple')], ['both', t('levelBoth')], ['tech', t('levelTech')]].map((x) => `<button class="sa-seg" data-level="${x[0]}" aria-pressed="false">${esc(x[1])}</button>`).join('');
  $('#sa-levels').setAttribute('aria-label', t('level'));
  $('#sa-theme').innerHTML = THEMES.map((x) => `<option value="${x}">${THEME_NAMES[x]}</option>`).join('');
  $('#sa-theme').value = st.theme; $('#sa-theme').setAttribute('aria-label', t('theme'));
  $('#sa-export').innerHTML = `<option value="">${esc(t('export'))}…</option>` + [['json', t('exJson')], ['mermaid', t('exMermaid')], ['markdown', t('exMarkdown')], ['text', t('exText')]].map((x) => `<option value="${x[0]}">${esc(x[1])}</option>`).join('');
  $('#sa-export').setAttribute('aria-label', t('export'));
  $('#sa-search').placeholder = t('search'); $('#sa-search').setAttribute('aria-label', t('search'));
  $('#sa-nodes').innerHTML = model.nodes.map((n) => `<option value="${esc(n.name)}">${esc(n.real || '')}</option>`).join('');
  $('#sa-scenebar').innerHTML = [['left', '⟲', 'camLeft'], ['right', '⟳', 'camRight'], ['up', '▲', 'camUp'], ['down', '▼', 'camDown'], ['in', '＋', 'camIn'], ['out', '－', 'camOut']].map((b) => `<button class="sa-btn sa-ico" data-cam="${b[0]}" aria-label="${esc(t(b[2]))}" title="${esc(t(b[2]))}">${b[1]}</button>`).join('') +
    `<button class="sa-btn" data-cam="top">${esc(t('camTop'))}</button><button class="sa-btn" data-cam="reset">${esc(t('camReset'))}</button><span class="sa-hint">${esc(t('sceneHint'))}</span>`;
  $('#sa-foot').innerHTML = (meta.notes || []).map((n) => `<p>${rich(n)}</p>`).join('') +
    `<p class="sa-made">${esc(t('madeWith'))}${model.nodes.some((n) => n.inferred) ? ' · ' + esc(t('inferredCount', { n: model.nodes.filter((n) => n.inferred).length })) : ''}</p>`;
  const panel = $('#sa-panel'), host = $('#sa-scene'), alt = $('#sa-alt');

  function legend() {
    const col = colors();
    $('#sa-legend').innerHTML = model.layers.filter((l) => model.nodes.some((n) => n.layer === l.id)).map((l) => `<span><i style="background:${layerColor(l.id, col)}"></i>${esc(l.name)}</span>`).join('') +
      `<span class="sa-lg"><b class="k-sync"></b>${esc(t('legendSync'))}</span><span class="sa-lg"><b class="k-async"></b>${esc(t('legendAsync'))}</span><span class="sa-lg"><b class="k-data"></b>${esc(t('legendData'))}</span>` +
      (allEdges().some((e) => e.kind === 'deploy') ? `<span class="sa-lg"><b class="k-deploy"></b>${esc(t('legendDeploy'))}</span>` : '');
  }

  // ---------- scene ----------
  function startScene() {
    const opts = { view: buildView(), layout, colors: colors(), rtl, reducedMotion: reduce, labelMode: labelMode(), ariaLabel: t('sceneAria'), onPick };
    try { if (/[?&]scene=canvas/.test(location.search)) throw new Error('canvas requested'); scene = createWebglScene(host, opts); }
    catch (e) { $$('canvas, .sa-labels', host).forEach((x) => x.remove()); scene = createCanvasScene(host, opts); $('#sa-fallback').hidden = false; $('#sa-fallback').textContent = t('fallback'); }
    html.dataset.scene = scene.kind;
  }
  function labelMode() { return st.level === 'simple' ? 'plain' : st.level === 'tech' ? 'real' : 'both'; }
  function onPick(id) {
    if (!id) return;
    if (st.tab === 'fail') { st.fail = id; render(); return; }
    showNode(id);
  }
  function apply(next, focusIds, wide) {
    hl = Object.assign({ selected: null, path: [], down: null, affected: [], dim: false }, next);
    if (scene) { scene.setState(hl); if (focusIds !== undefined) scene.focus(focusIds, wide); }
    if (focusIds !== undefined && st.view === 'diagram' && pz) { plan = planSvg(false); fitPlan(focusIds, wide); }
    drawAlt(); drawMini(); markExplorer();
  }
  function setGhost(g) {
    const had = !!ghost; ghost = g || null;
    if (!had && !ghost) return;
    layout = computeLayout(model, ghost || undefined);
    if (scene) scene.setData(buildView(), layout);
    plan = null; pz = null; pzGoal = null;
    legend();
  }

  // ---------- panel pieces ----------
  const plainBox = (s) => (s ? `<div class="sa-plain"><span class="sa-tag">${esc(t('plainTag'))}</span>${rich(s)}</div>` : '');
  const techBox = (s, ev) => (s || (ev && ev.length) ? `<div class="sa-tech"><span class="sa-tag">${esc(t('techTag'))}</span>${rich(s || '')}${ev && ev.length ? `<p class="sa-ev">${esc(t('seenIn'))}: ${ev.map((e) => `<code>${esc(e)}</code>`).join(' ')}</p>` : ''}</div>` : '');
  const nodeBtn = (id) => { const n = get(id); return n ? `<button class="sa-link" data-node="${esc(id)}">${esc(n.name)}</button>` : esc(id); };
  const kindName = (k) => t({ sync: 'kSync', async: 'kAsync', data: 'kData', deploy: 'kDeploy', link: 'kLink' }[k || 'sync']);

  function showNode(id) {
    const n = get(id); if (!n) return;
    st.sel = id; stopPlay();
    if (st.tab !== 'map') { st.tab = 'map'; setGhost(null); markTabs(); }
    const links = allEdges().filter((e) => e.from === id || e.to === id).map((e) => {
      const other = e.from === id ? e.to : e.from;
      return `<tr><td>${esc(e.from === id ? t('sendsTo') : t('receivesFrom'))}</td><td>${nodeBtn(other)}</td><td>${esc(kindName(e.kind))}${e.label ? ` · <span class="sa-mono">${esc(e.label)}</span>` : ''}</td></tr>`;
    }).join('');
    const inJ = model.journeys.map((j, ji) => ({ j, ji, si: j.steps.findIndex((s) => s.path.indexOf(id) >= 0) })).filter((x) => x.si >= 0);
    const layer = model.layers[layerIndex[n.layer]];
    panel.innerHTML = `<p><button class="sa-btn" data-back="1">${rtl ? '→' : '←'} ${esc(t('back'))}</button></p>` +
      `<h2>${esc(n.name)} <span class="sa-real" dir="ltr">${esc(n.real || '')}</span></h2>` +
      `<p class="sa-sub">${esc(layer ? layer.name : '')}${n.replicas > 1 ? ` · ×${n.replicas} ${esc(t('replicas'))}` : ''}${n.inferred ? ` · <span class="sa-badge">${esc(t('assumed'))}</span>` : ''}</p>` +
      plainBox(n.plain) + techBox(n.detail, n.evidence) +
      (links ? `<h3>${esc(t('talksTo'))}</h3><table><tbody>${links}</tbody></table>` : '') +
      (inJ.length ? `<h3>${esc(t('partOf'))}</h3><div class="sa-picks">${inJ.map((x) => `<button class="sa-chip" data-goj="${x.ji}" data-gos="${x.si}">${esc(x.j.name)}</button>`).join('')}</div>` : '') +
      `<p><button class="sa-btn" data-break="${esc(id)}">${esc(t('breakIt'))}</button></p>`;
    apply({ selected: id }, [id], true);
    saveHash();
  }

  function viewMap() {
    setGhost(null); st.sel = null;
    const a = meta.analogy || {};
    panel.innerHTML = (a.name ? `<h2>${esc(a.name)}</h2>` : `<h2>${esc(meta.title || '')}</h2>`) + plainBox(a.plain) +
      `<p>${esc(t('mapIntro'))}</p><table><thead><tr><th>${esc(t('layerCol'))}</th><th>${esc(t('whatCol'))}</th><th>${esc(t('countCol'))}</th></tr></thead><tbody>` +
      model.layers.map((l) => { const c = model.nodes.filter((n) => n.layer === l.id).length; return c ? `<tr><td><i class="sa-dot" style="background:${layerColor(l.id, colors())}"></i>${esc(l.name)}</td><td>${rich(l.plain || '')}</td><td>${c}</td></tr>` : ''; }).join('') + '</tbody></table>' +
      `<p>${esc(t('clickHint'))}${model.journeys.length ? ` <button class="sa-btn" data-go="journey">${esc(t('goJourney'))}</button>` : ''}</p>`;
    apply({}, null);
  }

  function viewJourney() {
    setGhost(null);
    if (!model.journeys.length) { panel.innerHTML = `<h2>${esc(t('tabJourney'))}</h2><p class="sa-sub">${esc(t('noJourneys'))}</p>`; return apply({}, null); }
    st.j = Math.max(0, Math.min(model.journeys.length - 1, st.j));
    const J = model.journeys[st.j]; st.s = Math.max(0, Math.min(J.steps.length - 1, st.s));
    const S = J.steps[st.s], last = st.s === J.steps.length - 1;
    panel.innerHTML = `<h2>${esc(t('pickJourney'))}</h2><div class="sa-picks">${model.journeys.map((x, i) => `<button class="sa-chip" data-j="${i}" aria-pressed="${i === st.j}">${esc(x.name)}</button>`).join('')}</div>` +
      (J.plain ? plainBox(J.plain) : '') +
      `<div class="sa-dots" role="group" aria-label="${esc(t('steps'))}">${J.steps.map((x, i) => `<button data-s="${i}"${i === st.s ? ' aria-current="step"' : ''} aria-label="${esc(t('step'))} ${i + 1}">${i + 1}</button>`).join('')}</div>` +
      `<h2>${st.s + 1}. ${esc(S.title)}</h2><p class="sa-trail" dir="ltr">${S.path.map((id) => esc((get(id) || {}).real || id)).join(' → ')}</p>` +
      plainBox(S.plain) + techBox(S.detail, S.evidence) +
      `<div class="sa-stepnav"><button class="sa-btn" data-step="-1"${st.s === 0 ? ' disabled' : ''}>${esc(t('prev'))}</button><button class="sa-btn sa-primary" data-step="1"${last ? ' disabled' : ''}>${esc(t('next'))}</button>` +
      `<button class="sa-btn" data-play="1" aria-pressed="${st.playing}">${st.playing ? '❚❚ ' + esc(t('pause')) : '▶ ' + esc(t('play'))}</button><button class="sa-btn" data-step="0">${esc(t('restart'))}</button>` +
      `<span class="sa-count">${esc(t('step'))} ${st.s + 1} ${esc(t('of'))} ${J.steps.length}</span></div>` + (last ? `<p class="sa-sub">${esc(t('journeyDone'))}</p>` : '');
    apply({ path: S.path.slice(), dim: true }, S.path);
    saveHash();
  }
  function stopPlay() { st.playing = false; clearTimeout(playTimer); }
  function tick() {
    clearTimeout(playTimer); if (!st.playing) return;
    const J = model.journeys[st.j], S = J.steps[st.s];
    playTimer = setTimeout(() => {
      if (st.s >= J.steps.length - 1) { st.playing = false; } else st.s++;
      viewJourney(); tick();
    }, 2600 + S.path.length * 650);
  }

  function failureFor(id) {
    const authored = model.failures.filter((f) => f.node === id)[0];
    if (authored) return authored;
    const callers = [];
    model.edges.forEach((e) => { if (e.to === id && e.required !== false && e.kind !== 'link' && e.kind !== 'deploy' && e.kind !== 'async' && callers.indexOf(e.from) < 0) callers.push(e.from); });
    return { node: id, affected: callers, estimated: true };
  }
  function viewFail() {
    setGhost(null);
    const F = st.fail && get(st.fail) ? failureFor(st.fail) : null, n = F ? get(F.node) : null;
    let body = `<p class="sa-sub">${esc(t('failHint'))}</p>`;
    if (F) {
      body = `<h2>${esc(n.name)} <span class="sa-real" dir="ltr">${esc(n.real || '')}</span></h2>`;
      if (F.estimated) body += `<div class="sa-warn">${esc(F.affected.length ? t('estimated') : t('estimatedNone'))}</div>`;
      else body += `<h3>${esc(t('breaks'))}</h3><div class="sa-warn">${rich(F.breaks)}</div>` + (F.survives ? `<h3>${esc(t('survives'))}</h3><div class="sa-ok">${rich(F.survives)}</div>` : '');
      if (n.replicas > 1) body += `<p class="sa-sub">${esc(t('hasCopies', { n: n.replicas }))}</p>`;
      if (F.affected.length) body += `<h3>${esc(t('affectedList'))}</h3><p>${F.affected.map(nodeBtn).join(' · ')}</p>`;
      if (!F.estimated && F.inferred !== false) body += `<p class="sa-sub">${esc(t('predicted'))}</p>`;
    }
    panel.innerHTML = `<h2>${esc(t('failTitle'))}</h2><p>${esc(t('failPick'))}</p><div class="sa-picks">` +
      model.failures.map((f) => { const x = get(f.node); return x ? `<button class="sa-chip" data-f="${esc(f.node)}" aria-pressed="${f.node === st.fail}">${esc(x.name)}</button>` : ''; }).join('') +
      `<button class="sa-chip" data-f="" aria-pressed="false">${esc(t('failAllOn'))}</button></div>` + body;
    if (F) apply({ down: F.node, affected: F.affected.slice() }, [F.node].concat(F.affected), true); else apply({}, null);
    saveHash();
  }

  function block(b) {
    if (b.type === 'text') return `<p>${rich(b.text)}</p>`;
    if (b.type === 'warn') return `<div class="sa-warn">${rich(b.text)}</div>`;
    if (b.type === 'code') return `<pre dir="ltr">${esc(b.text)}</pre>`;
    if (b.type === 'steps') return `<ol class="sa-check">${b.items.map((x) => `<li>${rich(x)}</li>`).join('')}</ol>`;
    if (b.type === 'table') return `<table><thead><tr>${b.head.map((h) => `<th>${rich(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${rich(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    return '';
  }
  function viewGuides() {
    st.guide = Math.max(0, Math.min(model.guides.length - 1, st.guide));
    const G = model.guides[st.guide];
    setGhost(G.ghost ? { nodes: G.ghost.nodes || [], edges: G.ghost.edges || [] } : null);
    panel.innerHTML = `<h2>${esc(t('guidesTitle'))}</h2><div class="sa-picks">${model.guides.map((g, i) => `<button class="sa-chip" data-g="${i}" aria-pressed="${i === st.guide}">${esc(g.title)}</button>`).join('')}</div>` +
      `<h2>${esc(G.title)}</h2>` + plainBox(G.plain) + (G.ghost ? `<p class="sa-sub">${esc(t('ghostNote'))}</p>` : '') + (G.blocks || []).map(block).join('');
    const path = G.ghost && G.ghost.path ? G.ghost.path.slice() : [];
    const focus = path.length ? path : G.focus && G.focus.length ? G.focus : null;
    apply({ path }, focus, true);
    saveHash();
  }
  function viewWords() {
    setGhost(null);
    panel.innerHTML = `<h2>${esc(t('wordsTitle'))}</h2>` + (model.glossary.length ? `<dl>${model.glossary.map((g) => `<dt>${esc(g.term)}</dt><dd>${rich(g.meaning)}</dd>`).join('')}</dl>` : `<p class="sa-sub">${esc(t('noWords'))}</p>`);
    apply({}, null);
  }

  const VIEWS = { map: viewMap, journey: viewJourney, fail: viewFail, guides: viewGuides, words: viewWords };
  function markTabs() {
    $$('#sa-tabs .sa-chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === st.tab)));
    $$('#sa-views .sa-seg').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === st.view)));
    $$('#sa-levels .sa-seg').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.level === st.level)));
  }
  function render() {
    if (!VIEWS[st.tab] || (st.tab === 'guides' && !model.guides.length)) st.tab = 'map';
    markTabs();
    if (st.tab === 'map' && st.sel && get(st.sel)) showNode(st.sel); else VIEWS[st.tab]();
  }
  function setTab(tab) { stopPlay(); st.tab = tab; st.sel = null; render(); saveHash(); }

  // ---------- flat views: diagram, outline, matrix ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  function planSvg(mini) {
    const b = layout.bounds, pad = mini ? 0.4 : 1.6, sc = mini ? 1 : 46;
    const X = (x) => (x - b.x0 + pad) * sc, Y = (z) => (z - b.z0 + pad) * sc;
    const w = (b.x1 - b.x0 + pad * 2) * sc, h = (b.z1 - b.z0 + pad * 2) * sc;
    const col = colors();
    const mode = (id) => (hl.down === id ? 'down' : hl.path.indexOf(id) >= 0 ? 'on' : hl.selected === id ? 'sel' : hl.affected.indexOf(id) >= 0 ? 'hurt' : hl.dim ? 'dim' : '');
    let s = `<svg xmlns="${SVGNS}" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" class="${mini ? 'sa-mini-svg' : 'sa-plan'}" ${mini ? 'preserveAspectRatio="xMidYMid meet"' : `role="img" aria-label="${esc(meta.title || '')}"`}>`;
    if (!mini) s += `<defs><marker id="sa-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>`;
    layout.zones.forEach((z) => {
      s += `<rect class="sa-zone" x="${X(z.x0)}" y="${Y(z.z0)}" width="${(z.x1 - z.x0) * sc}" height="${(z.z1 - z.z0) * sc}"/>`;
      if (!mini) s += `<text class="sa-zname" x="${X(z.x1) - 8}" y="${Y(z.z1) - 8}" text-anchor="end" direction="ltr">${esc(z.name)}</text>`;
    });
    const edgeLine = (a, c, cls) => {
      const p = layout.nodes[a], q = layout.nodes[c]; if (!p || !q) return '';
      if (mini) return `<line class="${cls}" x1="${X(p.x)}" y1="${Y(p.z)}" x2="${X(q.x)}" y2="${Y(q.z)}"/>`;
      // stop at the box border so the arrowhead is visible
      const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz) || 1;
      const cut = (n) => Math.min(Math.abs(dx) > 1e-6 ? (n.w / 2) / Math.abs(dx / len) : Infinity, Math.abs(dz) > 1e-6 ? (n.d / 2) / Math.abs(dz / len) : Infinity);
      const c1 = Math.min(cut(p), len / 2), c2 = Math.min(cut(q) + 0.06, len / 2);
      return `<line class="${cls}" marker-end="url(#sa-arr)" x1="${X(p.x + dx / len * c1)}" y1="${Y(p.z + dz / len * c1)}" x2="${X(q.x - dx / len * c2)}" y2="${Y(q.z - dz / len * c2)}"/>`;
    };
    allEdges().forEach((e) => { s += edgeLine(e.from, e.to, `sa-e k-${e.kind || 'sync'}${hl.dim ? ' is-dim' : ''}`); });
    for (let i = 0; i + 1 < hl.path.length; i++) s += edgeLine(hl.path[i], hl.path[i + 1], 'sa-e is-on');
    model.nodes.concat(ghost ? ghost.nodes : []).forEach((n) => {
      const p = layout.nodes[n.id]; if (!p) return;
      const m = mode(n.id), isGhost = ghost && ghost.nodes.indexOf(n) >= 0;
      const cls = `sa-n${m ? ' is-' + m : ''}${n.kind === 'external' ? ' is-ext' : ''}${isGhost ? ' is-ghost' : ''}`;
      const x = X(p.x - p.w / 2), y = Y(p.z - p.d / 2), ww = p.w * sc, hh = p.d * sc;
      if (mini) { s += `<rect class="${cls}" x="${x}" y="${y}" width="${ww}" height="${hh}" fill="${layerColor(n.layer, col)}"/>`; return; }
      s += `<g class="${cls}" data-node="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.name)}${n.real ? ', ' + esc(n.real) : ''}">` +
        `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="3"/><rect class="sa-n-top" x="${x}" y="${y}" width="${ww}" height="7" fill="${layerColor(n.layer, col)}"/>` +
        `<text class="sa-n-t" x="${x + ww / 2}" y="${y + hh / 2 + (st.level === 'both' ? -1 : 5)}" text-anchor="middle">${esc(clip(st.level === 'tech' ? n.real || n.name : n.name, ww / 6.2))}</text>` +
        (st.level === 'both' && n.real ? `<text class="sa-n-s" x="${x + ww / 2}" y="${y + hh / 2 + 13}" text-anchor="middle" direction="ltr">${esc(clip(n.real, ww / 5.6))}</text>` : '') +
        (n.replicas > 1 ? `<text class="sa-n-r" x="${x + ww - 5}" y="${y + 19}" text-anchor="end" direction="ltr">×${n.replicas}</text>` : '') + '</g>';
    });
    return { svg: s + '</svg>', X, Y, sc, pad, b, w, h };
  }
  function clip(s, max) { s = String(s); max = Math.max(4, Math.floor(max)); return s.length > max ? s.slice(0, max - 1) + '…' : s; }

  function drawAlt() {
    if (st.view === '3d') return;
    if (st.view === 'diagram') {
      plan = planSvg(false);
      alt.innerHTML = `<div class="sa-pan" tabindex="0" aria-label="${esc(t('diagramAria'))}">${plan.svg}</div>`;
      if (!pz) fitPlan(null);
      applyPz();
      return;
    }
    if (st.view === 'outline') {
      const q = st.query.trim().toLowerCase();
      const hit = (n) => !q || [n.name, n.real, n.plain, n.detail].join(' ').toLowerCase().indexOf(q) >= 0;
      const parts = model.layers.map((l) => {
        const ns = model.nodes.filter((n) => n.layer === l.id && hit(n)); if (!ns.length) return '';
        return `<section><h3><i class="sa-dot" style="background:${layerColor(l.id, colors())}"></i>${esc(l.name)}</h3><ul class="sa-tree">` + ns.map((n) => {
          const outs = model.edges.filter((e) => e.from === n.id).map((e) => `${esc((get(e.to) || {}).name || e.to)} <small>(${esc(kindName(e.kind))})</small>`);
          return `<li class="${hl.selected === n.id ? 'is-sel' : ''}${hl.down === n.id ? ' is-down' : ''}${hl.path.indexOf(n.id) >= 0 ? ' is-on' : ''}"><button class="sa-link" data-node="${esc(n.id)}">${esc(n.name)}</button> <span class="sa-real" dir="ltr">${esc(n.real || '')}</span>${n.replicas > 1 ? ` <small>×${n.replicas}</small>` : ''}` +
            `<div class="sa-plain-line">${rich(n.plain || '')}</div><div class="sa-tech-line">${rich(n.detail || '')}</div>${outs.length ? `<div class="sa-out">→ ${outs.join(', ')}</div>` : ''}</li>`;
        }).join('') + '</ul></section>';
      }).join('');
      alt.innerHTML = `<div class="sa-scroll sa-pad"><h2>${esc(t('outlineTitle'))}</h2>${parts || `<p class="sa-sub">${esc(t('noMatch'))}</p>`}</div>`;
      return;
    }
    const used = model.nodes.filter((n) => model.edges.some((e) => e.from === n.id || e.to === n.id));
    const mark = { sync: '●', async: '◌', data: '▪', deploy: '▲', link: '·' };
    alt.innerHTML = `<div class="sa-scroll sa-pad"><h2>${esc(t('matrixTitle'))}</h2><p class="sa-sub">${esc(t('matrixHint'))} ● ${esc(t('kSync'))} · ◌ ${esc(t('kAsync'))} · ▪ ${esc(t('kData'))} · ▲ ${esc(t('kDeploy'))}</p><table class="sa-matrix"><thead><tr><th></th>` +
      used.map((n) => `<th><span>${esc(n.name)}</span></th>`).join('') + '</tr></thead><tbody>' +
      used.map((a) => `<tr><th><button class="sa-link" data-node="${esc(a.id)}">${esc(a.name)}</button></th>` + used.map((b) => {
        const es = model.edges.filter((e) => e.from === a.id && e.to === b.id);
        return `<td${a.id === b.id ? ' class="sa-diag"' : ''}${es.length ? ` title="${esc(a.name)} → ${esc(b.name)}: ${esc(es.map((e) => kindName(e.kind) + (e.label ? ' (' + e.label + ')' : '')).join(', '))}"` : ''}>${es.map((e) => mark[e.kind || 'sync']).join('')}</td>`;
      }).join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  // The diagram is moved like the 3D scene: drag to pan, wheel or pinch to
  // zoom. pz is the centre and width of the visible window, in SVG units.
  let plan = null, pz = null, pzGoal = null, pzRaf = 0;
  function altAspect() { const r = alt.getBoundingClientRect(); return r.width > 0 ? r.height / r.width : 0.7; }
  function applyPz() {
    const svg = $('.sa-plan', alt); if (!svg || !pz) return;
    const vh = pz.w * altAspect();
    svg.setAttribute('viewBox', `${(pz.cx - pz.w / 2).toFixed(2)} ${(pz.cy - vh / 2).toFixed(2)} ${pz.w.toFixed(2)} ${vh.toFixed(2)}`);
  }
  function clampPz(v) {
    if (!plan) return v;
    const full = Math.max(plan.w, plan.h / altAspect());
    v.w = Math.max(plan.sc * 5, Math.min(full * 1.6, v.w));
    v.cx = Math.max(0, Math.min(plan.w, v.cx)); v.cy = Math.max(0, Math.min(plan.h, v.cy));
    return v;
  }
  function glidePz(target) {
    pzGoal = clampPz(target);
    if (!pz || reduce) { pz = pzGoal; pzGoal = null; applyPz(); return; }
    cancelAnimationFrame(pzRaf);
    const step = () => {
      if (!pzGoal) return;
      ['cx', 'cy', 'w'].forEach((k) => { pz[k] += (pzGoal[k] - pz[k]) * 0.2; });
      if (Math.abs(pzGoal.cx - pz.cx) + Math.abs(pzGoal.cy - pz.cy) + Math.abs(pzGoal.w - pz.w) < 0.5) { pz = pzGoal; pzGoal = null; applyPz(); return; }
      applyPz(); pzRaf = requestAnimationFrame(step);
    };
    pzRaf = requestAnimationFrame(step);
  }
  function fitPlan(ids, wide) {
    if (!plan) plan = planSvg(false);
    const a = altAspect();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    (ids || []).forEach((id) => { const n = layout.nodes[id]; if (!n) return; x0 = Math.min(x0, plan.X(n.x - n.w / 2)); x1 = Math.max(x1, plan.X(n.x + n.w / 2)); y0 = Math.min(y0, plan.Y(n.z - n.d / 2)); y1 = Math.max(y1, plan.Y(n.z + n.d / 2)); });
    if (x0 === Infinity) return glidePz({ cx: plan.w / 2, cy: plan.h / 2, w: Math.max(plan.w, plan.h / a) });
    const m = plan.sc * (wide ? 3.2 : 2.2);
    glidePz({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: Math.max(x1 - x0 + m * 2, (y1 - y0 + m * 2) / a, plan.sc * 9) });
  }
  function zoomPz(f, px, py) {
    if (!pz) return; pzGoal = null;
    const r = alt.getBoundingClientRect(), vh = pz.w * altAspect();
    const fx = px === undefined ? 0.5 : (px - r.left) / r.width, fy = py === undefined ? 0.5 : (py - r.top) / r.height;
    const ax = pz.cx + (fx - 0.5) * pz.w, ay = pz.cy + (fy - 0.5) * vh;
    const next = clampPz({ cx: pz.cx, cy: pz.cy, w: pz.w * f }), k = next.w / pz.w;
    pz = clampPz({ cx: ax - (fx - 0.5) * pz.w * k, cy: ay - (fy - 0.5) * vh * k, w: next.w }); applyPz();
  }
  function panPz(dxPx, dyPx) {
    if (!pz) return; pzGoal = null;
    const r = alt.getBoundingClientRect(), u = pz.w / (r.width || 1);
    pz = clampPz({ cx: pz.cx - dxPx * u, cy: pz.cy - dyPx * u, w: pz.w }); applyPz();
  }
  function planCam(a) {
    const r = alt.getBoundingClientRect(), sx = r.width * 0.18, sy = r.height * 0.18;
    if (a === 'in') zoomPz(0.8); else if (a === 'out') zoomPz(1.25);
    else if (a === 'left') panPz(sx, 0); else if (a === 'right') panPz(-sx, 0);
    else if (a === 'up') panPz(0, sy); else if (a === 'down') panPz(0, -sy);
    else fitPlan(null);
  }
  const pts = new Map(); let pdrag = null, pinch = 0;
  alt.addEventListener('pointerdown', (e) => {
    const pan = e.target.closest('.sa-pan'); if (!pan || st.view !== 'diagram') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { pan.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    if (pts.size === 1) pdrag = { x: e.clientX, y: e.clientY, moved: 0 };
    else if (pts.size === 2) { const v = Array.from(pts.values()); pinch = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); pdrag = { x: 0, y: 0, moved: 99 }; }
  });
  alt.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !pdrag) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const v = Array.from(pts.values()), d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
      if (pinch > 0 && d > 0) zoomPz(pinch / d, (v[0].x + v[1].x) / 2, (v[0].y + v[1].y) / 2);
      pinch = d; return;
    }
    const dx = e.clientX - pdrag.x, dy = e.clientY - pdrag.y;
    pdrag.moved += Math.abs(dx) + Math.abs(dy); pdrag.x = e.clientX; pdrag.y = e.clientY;
    if (pdrag.moved >= 6) { panPz(dx, dy); alt.classList.add('is-grabbing'); }
  });
  const pEnd = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId); alt.classList.remove('is-grabbing');
    if (e.type === 'pointerup' && pdrag && pdrag.moved < 6) {
      const hit = document.elementFromPoint(e.clientX, e.clientY), g = hit && hit.closest ? hit.closest('g[data-node]') : null;
      if (g) onPick(g.dataset.node);
    }
    if (!pts.size) pdrag = null;
  };
  alt.addEventListener('pointerup', pEnd); alt.addEventListener('pointercancel', pEnd);
  alt.addEventListener('wheel', (e) => { if (st.view !== 'diagram' || !e.target.closest('.sa-pan')) return; e.preventDefault(); zoomPz(e.deltaY > 0 ? 1.12 : 0.89, e.clientX, e.clientY); }, { passive: false });

  let mini = null;
  function drawMini() {
    const box = $('#sa-mini');
    if (st.view !== '3d') { box.hidden = true; return; }
    box.hidden = false;
    mini = planSvg(true);
    $('#sa-mini-map').innerHTML = mini.svg + '<i class="sa-mini-cam" id="sa-mini-cam"></i>';
  }
  function miniCam() {
    const dot = $('#sa-mini-cam'), svg = $('.sa-mini-svg');
    if (dot && svg && scene && mini && st.view === '3d') {
      const v = scene.getView(), r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
      if (vb.width && r.width) {
        const k = Math.min(r.width / vb.width, r.height / vb.height), ox = (r.width - vb.width * k) / 2, oy = (r.height - vb.height * k) / 2;
        dot.style.left = (ox + mini.X(v.x) * k) + 'px'; dot.style.top = (oy + mini.Y(v.z) * k) + 'px';
        const size = Math.max(10, Math.min(r.width, v.dist * 0.55 * k)); dot.style.width = size + 'px'; dot.style.height = size * 0.7 + 'px';
      }
    }
    requestAnimationFrame(miniCam);
  }
  $('#sa-mini-map').addEventListener('click', (e) => {
    const svg = $('.sa-mini-svg'); if (!svg || !scene || !mini) return;
    const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = Math.min(r.width / vb.width, r.height / vb.height);
    const ox = (r.width - vb.width * k) / 2, oy = (r.height - vb.height * k) / 2;
    scene.focusPoint((e.clientX - r.left - ox) / k / mini.sc + mini.b.x0 - mini.pad, (e.clientY - r.top - oy) / k / mini.sc + mini.b.z0 - mini.pad);
  });

  function setView(v) {
    st.view = v; html.dataset.view = v;
    host.hidden = v !== '3d'; $('#sa-scenebar').hidden = v !== '3d' && v !== 'diagram'; alt.hidden = v === '3d';
    $$('#sa-scenebar [data-cam="top"]').forEach((b) => { b.hidden = v !== '3d'; });
    const hint = $('#sa-scenebar .sa-hint'); if (hint) hint.textContent = t(v === 'diagram' ? 'planHint' : 'sceneHint');
    markTabs(); drawAlt(); drawMini();
    if (v === '3d' && scene) scene.resize();
    writeStore();
  }

  // ---------- fullscreen and explorer ----------
  // The page fills the window itself (works inside frames too); the browser's
  // own fullscreen is asked for on top of that and may be refused.
  const explorer = $('#sa-explorer'), exBody = $('#sa-ex-body');
  let full = false, native = false, exOpen = saved.explorer !== false && window.innerWidth > 900, exMode = saved.exMode === 'files' ? 'files' : 'parts';
  const item = (n) => `<button type="button" class="sa-ex-item" dir="auto" data-ex="${esc(n.id)}"><i class="sa-dot" style="background:${layerColor(n.layer, colors())}"></i>${esc(n.name)}<span class="sa-real" dir="ltr">${esc(n.real || '')}</span></button>`;
  function fileTree() {
    const root = { dirs: {}, files: {} };
    const add = (ev, id) => {
      const parts = String(ev).replace(/:\d+(-\d+)?$/, '').split(/[\\/]+/).filter(Boolean);
      if (!parts.length || !byId[id]) return;
      let at = root;
      parts.slice(0, -1).forEach((d) => { at = at.dirs['/' + d] || (at.dirs['/' + d] = { dirs: {}, files: {} }); });
      const f = '/' + parts[parts.length - 1];
      (at.files[f] || (at.files[f] = new Set())).add(id);
    };
    model.nodes.forEach((n) => (n.evidence || []).forEach((ev) => add(ev, n.id)));
    model.edges.forEach((e) => (e.evidence || []).forEach((ev) => add(ev, e.from)));
    const draw = (dir) => Object.keys(dir.dirs).sort().map((d) => `<details open><summary dir="ltr">📁 ${esc(d.slice(1))}</summary>${draw(dir.dirs[d])}</details>`).join('') +
      Object.keys(dir.files).sort().map((f) => `<details><summary class="sa-ex-file">${esc(f.slice(1))} <small>${dir.files[f].size}</small></summary>${Array.from(dir.files[f]).map((id) => item(byId[id])).join('')}</details>`).join('');
    const tree = draw(root);
    return tree ? `<div dir="ltr">${tree}</div>` : `<p class="sa-sub">${esc(t('noFiles'))}</p>`;
  }
  function drawExplorer() {
    $$('#sa-ex-modes .sa-seg').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ex_mode === exMode)));
    exBody.innerHTML = exMode === 'files' ? fileTree() : model.layers.map((l) => {
      const ns = model.nodes.filter((n) => n.layer === l.id);
      return ns.length ? `<details open><summary>${esc(l.name)} <small>${ns.length}</small></summary>${ns.map(item).join('')}</details>` : '';
    }).join('');
    markExplorer();
  }
  function markExplorer() {
    if (!full) return;
    $$('.sa-ex-item', exBody).forEach((b) => {
      const id = b.dataset.ex;
      b.classList.toggle('is-down', hl.down === id);
      b.classList.toggle('is-on', hl.path.indexOf(id) >= 0);
      b.classList.toggle('is-sel', hl.selected === id);
      b.classList.toggle('is-hurt', hl.affected.indexOf(id) >= 0);
    });
  }
  function layoutFull() {
    explorer.hidden = !(full && exOpen);
    html.classList.toggle('sa-full', full);
    html.classList.toggle('sa-explore', full && exOpen);
    const b = $('#sa-full'), x = $('#sa-ex-toggle');
    b.textContent = full ? '✕ ' + t('exitFull') : '⛶ ' + t('fullscreen');
    b.setAttribute('aria-pressed', String(full));
    x.hidden = !full; x.textContent = '☰ ' + t('explorer'); x.setAttribute('aria-pressed', String(exOpen));
    if (full && exOpen) drawExplorer();
    requestAnimationFrame(() => { if (scene && st.view === '3d') scene.resize(); applyPz(); });
  }
  function setFull(on) {
    if (on === full) return;
    full = on;
    if (on) {
      const req = html.requestFullscreen || html.webkitRequestFullscreen;
      if (req) { try { const r = req.call(html); if (r && r.catch) r.catch(() => {}); } catch (e) { /* refused: the page layout is enough */ } }
    } else if (document.fullscreenElement || document.webkitFullscreenElement) {
      const out = document.exitFullscreen || document.webkitExitFullscreen;
      try { const r = out.call(document); if (r && r.catch) r.catch(() => {}); } catch (e) { /* already out */ }
    }
    native = false;
    layoutFull();
  }
  const onNative = () => {
    const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (active) native = true; else if (native && full) setFull(false);
  };
  document.addEventListener('fullscreenchange', onNative);
  document.addEventListener('webkitfullscreenchange', onNative);
  $('#sa-ex-modes').innerHTML = [['parts', t('exParts')], ['files', t('exFiles')]].map((x) => `<button type="button" class="sa-seg" data-ex_mode="${x[0]}">${esc(x[1])}</button>`).join('');
  $('#sa-ex-modes').addEventListener('click', (e) => { const b = e.target.closest('[data-ex_mode]'); if (!b) return; exMode = b.dataset.ex_mode; drawExplorer(); writeStore(); });
  $('#sa-ex-close').setAttribute('aria-label', t('exitExplorer'));
  explorer.setAttribute('aria-label', t('explorer'));
  const toggleExplorer = () => { exOpen = !exOpen; layoutFull(); writeStore(); };
  $('#sa-ex-toggle').addEventListener('click', toggleExplorer);
  $('#sa-ex-close').addEventListener('click', toggleExplorer);
  $('#sa-full').addEventListener('click', () => setFull(!full));
  exBody.addEventListener('click', (e) => { const b = e.target.closest('[data-ex]'); if (!b) return; onPick(b.dataset.ex); if (window.innerWidth <= 900) toggleExplorer(); });
  document.addEventListener('keydown', (e) => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && full) setFull(false);
    else if (e.code === 'KeyF') { e.preventDefault(); setFull(!full); }
  });
  layoutFull();

  // ---------- events ----------
  $('#sa-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('#sa-views').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  $('#sa-levels').addEventListener('click', (e) => {
    const b = e.target.closest('[data-level]'); if (!b) return;
    st.level = b.dataset.level; html.dataset.level = st.level; if (scene) scene.setLabelMode(labelMode()); markTabs(); drawAlt(); writeStore();
  });
  $('#sa-theme').addEventListener('change', (e) => {
    st.theme = e.target.value; html.dataset.theme = st.theme; writeStore();
    requestAnimationFrame(() => { if (scene) { scene.setColors(colors()); scene.setData(buildView(), layout); scene.setState(hl); } legend(); drawAlt(); drawMini(); if (full && exOpen) drawExplorer(); if (st.tab === 'map' && !st.sel) viewMap(); });
  });
  $('#sa-export').addEventListener('change', (e) => {
    const k = e.target.value; e.target.value = ''; if (!k) return;
    const name = String(meta.system || 'atlas').replace(/[^A-Za-z0-9_-]+/g, '-');
    if (k === 'json') download(name + '.atlas.json', JSON.stringify(model, null, 2), 'application/json');
    if (k === 'mermaid') download(name + '.mmd', toMermaid(model), 'text/plain');
    if (k === 'markdown') download(name + '.md', toMarkdown(model), 'text/markdown');
    if (k === 'text') download(name + '.txt', toText(model), 'text/plain');
  });
  const search = $('#sa-search');
  search.addEventListener('input', () => {
    st.query = search.value;
    const exact = model.nodes.filter((n) => n.name === search.value)[0];
    if (exact) { showNode(exact.id); if (st.view !== '3d') drawAlt(); return; }
    if (st.view === 'outline') drawAlt();
  });
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const q = search.value.trim().toLowerCase(); if (!q) return;
    const n = model.nodes.filter((x) => [x.name, x.real].join(' ').toLowerCase().indexOf(q) >= 0)[0];
    if (n) showNode(n.id);
  });
  $('#sa-scenebar').addEventListener('click', (e) => { const b = e.target.closest('[data-cam]'); if (!b) return; if (st.view === 'diagram') planCam(b.dataset.cam); else if (scene) scene.camera(b.dataset.cam); });
  function act(e) {
    const b = e.target.closest('[data-node],[data-back],[data-go],[data-j],[data-s],[data-step],[data-play],[data-f],[data-g],[data-break],[data-goj]'); if (!b) return;
    const d = b.dataset;
    if (d.goj !== undefined) { stopPlay(); st.tab = 'journey'; st.j = +d.goj; st.s = +d.gos; st.sel = null; render(); }
    else if (d.node !== undefined) showNode(d.node);
    else if (d.back) { st.sel = null; setTab('map'); }
    else if (d.go) setTab(d.go);
    else if (d.j !== undefined) { stopPlay(); st.j = +d.j; st.s = 0; viewJourney(); }
    else if (d.s !== undefined) { stopPlay(); st.s = +d.s; viewJourney(); }
    else if (d.step !== undefined) { stopPlay(); st.s = d.step === '0' ? 0 : st.s + (+d.step); viewJourney(); }
    else if (d.play) { st.playing = !st.playing; if (st.playing && st.s >= model.journeys[st.j].steps.length - 1) st.s = 0; viewJourney(); tick(); }
    else if (d.f !== undefined) { st.fail = d.f || null; viewFail(); }
    else if (d.g !== undefined) { st.guide = +d.g; viewGuides(); }
    else if (d.break !== undefined) { st.fail = d.break; setTab('fail'); }
  }
  panel.addEventListener('click', act);
  alt.addEventListener('click', act);
  alt.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('g[data-node]')) { e.preventDefault(); act(e); return; }
    if (st.view !== 'diagram') return;
    const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', '0': 'reset' }[e.key];
    if (m) { e.preventDefault(); planCam(m); }
  });
  document.addEventListener('keydown', (e) => {
    if (st.tab !== 'journey' || /^(INPUT|SELECT|TEXTAREA|CANVAS)$/.test(e.target.tagName) || (e.target.closest && e.target.closest('.sa-pan'))) return;
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === fwd) { stopPlay(); st.s++; viewJourney(); } else if (e.key === back) { stopPlay(); st.s--; viewJourney(); }
  });
  window.addEventListener('hashchange', () => { stopPlay(); st.sel = null; readHash(); render(); });
  window.addEventListener('resize', () => { if (scene) scene.resize(); applyPz(); });
  if (window.ResizeObserver) new ResizeObserver(() => { if (scene && st.view === '3d') scene.resize(); }).observe(host);

  // ---------- small state helpers ----------
  function readStore() { try { return JSON.parse(localStorage.getItem('system-atlas') || '{}') || {}; } catch (e) { return {}; } }
  function writeStore() { try { localStorage.setItem('system-atlas', JSON.stringify({ view: st.view, level: st.level, theme: st.theme, explorer: exOpen, exMode })); } catch (e) { /* private mode */ } }
  function saveHash() {
    const p = ['tab=' + st.tab];
    if (st.tab === 'map' && st.sel) p.push('node=' + st.sel);
    if (st.tab === 'journey' && model.journeys[st.j]) p.push('j=' + model.journeys[st.j].id, 's=' + (st.s + 1));
    if (st.tab === 'fail' && st.fail) p.push('down=' + st.fail);
    if (st.tab === 'guides' && model.guides[st.guide]) p.push('g=' + model.guides[st.guide].id);
    try { history.replaceState(null, '', '#' + p.join('&')); } catch (e) { /* file:// in some browsers */ }
  }
  function readHash() {
    const h = {}; location.hash.replace(/^#/, '').split('&').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) h[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    if (VIEWS[h.tab]) st.tab = h.tab;
    if (h.node && byId[h.node]) st.sel = h.node;
    if (h.j) { const i = model.journeys.findIndex((j) => j.id === h.j); if (i >= 0) { st.j = i; st.s = Math.max(0, (parseInt(h.s, 10) || 1) - 1); } }
    if (h.down && byId[h.down]) st.fail = h.down;
    if (h.g) { const i = model.guides.findIndex((g) => g.id === h.g); if (i >= 0) st.guide = i; }
  }
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---------- go ----------
  legend(); startScene(); readHash(); setView(st.view); render(); requestAnimationFrame(miniCam);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
