# Scene contract

A scene draws the 3D map. There are two: `scene-webgl.js` (default) and
`scene-canvas.js` (fallback, and the reference implementation). `app.js` talks
to both through the same interface and never knows which one it got.

```js
createXScene(host, opts) -> scene | throws
```

`host` is an empty `<div>` with `position: relative` and a fixed height. The
scene appends its own canvas (and any overlay) inside it and must fill it.
`createWebglScene` must **throw** when WebGL is not available, so the caller
can fall back to the canvas scene.

## opts

| Field | Meaning |
|---|---|
| `view` | What to draw. See below. |
| `layout` | Output of `computeLayout()` in `layout.js`: `nodes[id] = {x, z, w, d, h, replicas}`, `zones[] = {id, name, x0, x1, z0, z1}`, `bounds`, `center {x, z}`, `span`. The ground is the plane `y = 0`. A box sits on it, centred on `(x, z)`, `w` wide on x, `d` deep on z, `h` tall. `replicas > 1` means: draw that many boxes side by side along x inside the same `w`. |
| `colors` | Resolved theme colours, all CSS colour strings: `bg`, `floor`, `card` (box sides), `ink` (outlines, text), `muted`, `accent` (active path), `onAccent`, `select`, `danger`, `deploy`, `glow`. |
| `rtl` | `true` when titles are right-to-left text. |
| `reducedMotion` | `true`: no animation; jump straight to the end state. |
| `labelMode` | `'both'`, `'plain'` or `'real'`. |
| `ariaLabel` | Text for the canvas `aria-label`. |
| `onPick(id \| null)` | Call when the user clicks or taps a node (a click, not a drag). `null` for empty space. |

## view

```js
{
  nodes: [{ id, color, title, sub, minor, dashed, ghost }],
  edges: [{ a, b, kind }]   // kind: 'sync' | 'async' | 'data' | 'deploy' | 'link'
}
```

- `color`: top colour of the box (CSS string).
- `title`: plain-language name. `sub`: the real technical name (always left-to-right, monospace).
- `minor`: small node (a database, for example). Its label may be hidden when zoomed out.
- `dashed`: outside the system. Draw with a dashed outline or a lighter look.
- `ghost`: does not exist yet (a "what if we add this" preview). Draw translucent.
- Edge kinds must look different from each other: `sync` solid, `async` dashed,
  `data` dotted and thin, `deploy` in `colors.deploy`, `link` very faint.

## Returned scene

| Member | Meaning |
|---|---|
| `kind` | `'webgl'` or `'canvas'`. |
| `element` | The canvas element (focusable, `tabindex="0"`). |
| `setData(view, layout)` | Replace everything drawn. Called when ghost nodes are added or removed. Keep the camera where it is. |
| `setState(partial)` | Merge into the highlight state, see below. |
| `focus(ids \| null, wide)` | Glide the camera to frame these nodes. `null` frames the whole map. `wide` keeps more context. |
| `focusPoint(x, z)` | Glide the camera target to a ground point (used by the mini-map). |
| `camera(action)` | `'left' 'right' 'up' 'down' 'in' 'out' 'top' 'reset'`. |
| `getView()` | `{ x, z, dist, yaw }` of the camera target, for the mini-map. |
| `setColors(colors)` | Theme changed. Recolour without rebuilding the camera. |
| `setLabelMode(mode)` | Switch which names the labels show. |
| `resize()` | The host changed size. |
| `destroy()` | Stop the loop, remove listeners and DOM. |

## Highlight state

```js
{ selected: id | null, path: [id, ...], down: id | null, affected: [id, ...], dim: boolean }
```

- `path`: the active journey step. Highlight these nodes and the legs between
  consecutive ids in `colors.accent`, and animate one "packet" travelling along
  the legs in order, looping with a short pause. A new `path` restarts it.
  Consecutive ids need not share an edge in `view.edges`.
- `selected`: outline in `colors.select`.
- `down`: this node is broken. Make it unmistakable (`colors.danger`, a cross).
- `affected`: nodes hurt by the broken one. Faded, but still readable.
- `dim`: everything that is not on the path, selected, down or affected fades far back.

## Input

Drag to orbit, shift-drag or right-drag to pan, wheel or pinch to zoom, arrow
keys / `+` / `-` / `0` on the focused canvas. Do not hijack page scroll on touch
unless the gesture started on the canvas (`touch-action: none` on the canvas).
