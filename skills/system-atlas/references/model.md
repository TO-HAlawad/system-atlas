# The model: `atlas.json`

One JSON file describes the system. It has no coordinates, colours or sizes in
pixels: the page lays everything out from the structure. Start from
`assets/starter.atlas.json`. A complete, larger example is in
`assets/example.atlas.json`.

Contents: top level · meta · layers · zones · nodes · edges · journeys ·
failures · guides · glossary · text formatting · when the picture looks wrong

## Top level

```json
{
  "atlas": 1,
  "meta": { },
  "layers": [ ],
  "zones": [ ],
  "nodes": [ ],
  "edges": [ ],
  "journeys": [ ],
  "failures": [ ],
  "guides": [ ],
  "glossary": [ ]
}
```

`atlas`, `meta.title`, `layers` and `nodes` are required. Everything else is
optional, though a model with no `edges` and no `journeys` is a list, not a map.

Ids (`id` of layers, zones, nodes, journeys, guides) start with a letter and
use only letters, digits, `-` and `_`. They are never shown; pick short stable
ones (`ordersDb`, not `node17`), because journeys and links refer to them.

## meta

| Field | Meaning |
|---|---|
| `title` | Page heading. "How Acme Checkout works". Required. |
| `subtitle` | One line under it: what this is, and where it was built from. |
| `system` | Short machine name, used for export file names. |
| `generatedAt` | Date as `YYYY-MM-DD`. Use today's date. |
| `language` | Language tag of the content: `en`, `ar`, `de`, … |
| `direction` | `ltr` or `rtl`. |
| `theme` | `paper`, `midnight`, `blueprint` or `brutalist`. |
| `audience` | `beginner`, `mixed` or `expert`. Sets the starting detail level. |
| `analogy` | `{ "name": "…", "plain": "…" }`. The opening picture. Optional. |
| `notes` | List of short caveats shown in the footer: what was assumed, what was left out, where code and docs disagree. |

## layers

Layers are the rows of the map, **listed in the order a request travels**: the
first one is at the front, the last at the back.

```json
{ "id": "services", "name": "Specialists (services)", "plain": "Each one does a single job." }
```

| Field | Meaning |
|---|---|
| `id`, `name` | Required. The name appears in the legend and the outline. |
| `plain` | One sentence saying what this layer is. |
| `lane` | `main` (default), `left` or `right`. Side lanes are columns beside the rows, for things that are not on the request path: shared helpers, outside companies, the delivery pipeline. |
| `color` | Optional. `l1` … `l8` (theme colours) or `#rrggbb`. Without it, layers take theme colours in order. |

Typical main lane, front to back: people → front door → web apps → API or
gateway → services → data. Typical side lanes: shared tools and outside
companies on the right, delivery on the left. Use what fits; a data pipeline
might be sources → ingest → transform → store → serve.

Three to seven main layers reads well. Nodes in a side lane keep the order you
list them in, so list a pipeline in pipeline order.

## zones

A zone draws a floor under a set of nodes, to show a boundary: a cluster, a
VPC, a cloud account, "our servers".

```json
{ "id": "cluster", "name": "Kubernetes · namespace: production" }
```

Nodes join it with `"zone": "cluster"`. Use one or two zones at most. A node
outside every zone reads as "outside our system".

## nodes

One node is one box.

```json
{
  "id": "orders",
  "layer": "services",
  "kind": "service",
  "name": "Order desk",
  "real": "orders-svc",
  "plain": "Turns a basket into an order and follows it until it is delivered.",
  "detail": "Creates orders, reserves stock through the catalogue, then publishes `order.placed`.",
  "replicas": 2,
  "zone": "cluster",
  "evidence": ["services/orders/src/place-order.ts:17"]
}
```

| Field | Meaning |
|---|---|
| `id`, `layer`, `name` | Required. `name` is the plain-language name on the label. |
| `real` | The technical name as it appears in the code or the manifest. Shown in monospace under the name. Without an analogy, `name` can be a readable form of it ("Orders service") and `real` the exact identifier. |
| `plain` | One or two sentences a newcomer understands. |
| `detail` | The same thing for an engineer: responsibilities, port, protocol, notable rules. |
| `kind` | `service`, `worker`, `gateway`, `frontend`, `database`, `cache`, `queue`, `storage`, `edge` (CDN, ingress, load balancer), `client`, `person`, `external`, `tool`, `job`, `other`. Sets the box shape; `external` is drawn dashed. |
| `size` | `s`, `m` (default), `l`, `xl`. Use `xl` for the one thing everything passes through, `l` for a few important parts. Most nodes need no size. |
| `replicas` | Number of running copies, when more than one. Drawn as that many boxes. |
| `zone` | Zone id. |
| `evidence` | List of `path:line` (or `path`) where this was seen. |
| `inferred` | `true` when there is no evidence: it was assumed, or the person said so. |

Every node needs `evidence` or `"inferred": true`.

Evidence is `path:line` when you have the line in front of you, and plain
`path` otherwise. Do not spend effort hunting for line numbers, and never
guess one. Only cite a file you actually opened.

Choosing a kind: a human is `person` when they act on the system from outside
it (a developer pushing code) and `client` when they are the user of the
running product (a visitor in a browser, a mobile app). A scheduled task is
`job`, whether it is its own process or a timer inside another one. A single
application with no separate services is still worth mapping: its modules
become the nodes (see "When there is little to go on" in scanning.md).

## edges

```json
{ "from": "orders", "to": "queue", "kind": "async", "label": "order.placed", "evidence": ["services/orders/src/place-order.ts:58"] }
```

| Field | Meaning |
|---|---|
| `from`, `to` | Required node ids. Direction is who starts the conversation: caller → callee, publisher → queue → consumer, service → its database, webhook sender → receiver. |
| `kind` | `sync` (default): asks and waits. `async`: leaves a message. `data`: reads or writes a store. `deploy`: pipeline, alerts. `link`: only a reference. |
| `label` | A few words: an event name, "reserve stock", "webhook". |
| `required` | `false` when the caller carries on without it (cache with fallback, fire-and-forget). Used by the what-if estimate. |
| `evidence`, `inferred` | As for nodes, but optional: an edge without either is accepted. Add evidence when you have it, and set `"inferred": true` on any connection you are guessing. |

A queue is a node. Model "A publishes, B consumes" as two edges: `A → queue`
and `queue → B`, both `async`.

## journeys

```json
{
  "id": "checkout",
  "name": "A shopper buys a book",
  "steps": [
    {
      "path": ["shopper", "cdn", "ingress", "storefront", "gateway"],
      "title": "The shopper presses 'Buy'",
      "plain": "The basket goes to the head clerk by the usual route.",
      "detail": "`POST /v1/orders` with the basket id. The gateway validates the body and the session.",
      "evidence": ["apps/storefront/src/checkout.ts:40"]
    }
  ]
}
```

- `path` is the route of this step: node ids in travel order. The page lights
  them up, draws the legs and sends a packet along them. A step can be one node
  (`["gateway"]`) when something happens inside it.
- Consecutive ids in a path should be connected by an edge. **Either direction
  counts**, because an answer travels back along the edge the question went
  out on: with an edge `web → api`, the path `["api", "web"]` is fine and
  needs no second edge. The validator warns when
  they are not; that warning usually means a missing edge.
- `title` is what happens, as a short sentence. `plain` and `detail` as for
  nodes.

## failures

```json
{
  "node": "queue",
  "affected": ["notify", "shipping", "search"],
  "breaks": "Emails and courier bookings wait. Search results go stale.",
  "survives": "Browsing, sign-in and baskets work normally: none of them use the tray.",
  "inferred": true
}
```

`node` is what is switched off. `affected` are the nodes that fade. `breaks`
and `survives` say what a user would notice. `inferred: true` unless it was
tested (then put how in `evidence`). For a node with no written scenario, the
page shows its direct callers and says it is an estimate.

## guides

Free-form how-to pages shown in their own tab. Two are worth writing when the
repository documents them: running it locally, and adding a new component.

```json
{
  "id": "run-local",
  "title": "Run it on your laptop",
  "plain": "One sentence on why you would do this.",
  "focus": ["gateway", "cache"],
  "blocks": [
    { "type": "text", "text": "A paragraph." },
    { "type": "steps", "items": ["Start the helpers: `docker compose up -d`", "…"] },
    { "type": "code", "text": "npm install\nnpm run dev" },
    { "type": "table", "head": ["Group", "Port"], "rows": [["Web", "3000"]] },
    { "type": "warn", "text": "Something to be careful about." }
  ]
}
```

`focus` frames those nodes in the scene. A guide can also preview things that
do not exist yet:

```json
"ghost": {
  "nodes": [ { "id": "newSvc", "layer": "services", "kind": "service", "name": "New specialist", "real": "reviews-svc", "plain": "…" } ],
  "edges": [ { "from": "gateway", "to": "newSvc" } ],
  "path": ["gateway", "newSvc"]
}
```

Ghost nodes are drawn see-through and are placed by the same layout. Only copy
commands that are in the repository's own documentation or scripts; do not
invent setup steps.

## glossary

```json
{ "term": "Replica", "meaning": "A twin of the same program. If one falls over, the others keep going." }
```

Eight to fifteen terms a newcomer will meet in this system. Tie each to the
analogy when there is one.

## Text formatting

Every text field is shown as plain text. Two bits of markup work everywhere:
`` `code` `` for names, paths and commands, and `**bold**` for the one phrase
that matters. HTML is not rendered; it shows up as typed.

## When the picture looks wrong

The layout comes from the structure, so fix the structure.

| What you see | Change |
|---|---|
| One very long row | Split the layer in two by role (for example "core services" and "background workers"), or group look-alikes into one node. |
| A node far from what it talks to | It may be in the wrong layer, or an edge is missing. |
| Databases not behind their services | The data layer should come right after the services layer, and each database needs its `data` edge. |
| A side column far taller than the map | Move part of it to the other side, or into its own layer with another `lane`. |
| Lines criss-crossing everywhere | Reorder nodes within the layer to follow the order of the layer before, or check for edges that should be `link`. |
| Everything the same size | Give the single choke point `size: "xl"`. |
| Too many labels to read | Too many nodes for one map. See "Big systems" in scanning.md. |
