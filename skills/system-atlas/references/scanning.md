# Scanning a system

Two passes. The quick scan takes minutes and feeds the interview. The deep scan
follows the answers and produces the model. Read [privacy.md](privacy.md)
first.

Contents: quick scan · deep scan · where connections hide · tracing a journey ·
what-ifs · big systems · when there is little to go on

## Quick scan (before the interview)

Goal: know the rough shape. Do not read source files in depth yet.

1. **Top level.** List the root, then one or two levels down. Note the names of
   apps, services, packages, and infrastructure folders.
2. **Read the short documents**: README, `ARCHITECTURE*`, `docs/` index,
   `CONTRIBUTING`, `CLAUDE.md` / `AGENTS.md`. They tell you what the authors
   think the system is. Treat it as a claim to verify, not as fact.
3. **Find the deployable units.** Each of these usually means one box:

   | Look for | It tells you |
   |---|---|
   | `docker-compose*.yml` | Services, databases, queues, ports, who depends on whom |
   | `Dockerfile*` | One deployable per file |
   | `k8s/`, `helm/`, `kustomization.yaml`, `*.yaml` with `kind: Deployment` | Services, replicas, ingress hosts, config maps |
   | `*.tf`, `pulumi.*`, `cdk.*`, `serverless.yml`, `template.yaml` (SAM) | Cloud resources: queues, buckets, functions, databases |
   | `wrangler.toml`, `vercel.json`, `netlify.toml`, `fly.toml`, `render.yaml`, `Procfile`, `app.yaml` | Platform-hosted apps and their bindings |
   | Workspace files: `pnpm-workspace.yaml`, `package.json` workspaces, `nx.json`, `turbo.json`, `Cargo.toml` workspace, `go.work`, `settings.gradle`, `*.sln` | The list of apps and shared packages |
   | `.github/workflows/`, `.gitlab-ci.yml`, `Jenkinsfile`, `azure-pipelines.yml` | The delivery pipeline |
   | `nginx.conf`, `Caddyfile`, ingress manifests, API gateway config | The front door and its routing |

4. **Count.** How many services, data stores, front-ends, external providers?
   This decides whether you will need to group.

You now know enough to ask round 1.

## Deep scan (after round 1)

Work outside-in, the way a request travels. For each layer, find the parts,
then find what each part talks to.

1. **Who uses it.** Kinds of user and client: browser, mobile app, admin,
   other systems calling in, scheduled jobs. Usually `inferred`, since users
   are not in the code; say so.
2. **The front door.** DNS/CDN, load balancer, ingress, API gateway, reverse
   proxy. Read the routing rules: host and path to service.
3. **Front-ends.** Each web or mobile app, and which backend address it calls
   (look for base-URL config, proxies, server-side fetches).
4. **Entry services.** The API, the BFF, the gateway. Read the bootstrap file
   and the route table. Note middleware that every request passes: auth, rate
   limits, validation.
5. **Internal services and workers.** For each: what it owns, how it is
   reached (HTTP, gRPC, queue, cron), how many copies run.
6. **Data.** Databases, caches, search indexes, object storage. For each, which
   service owns it. Shared databases are an important finding: show them.
7. **Messaging.** Queues, topics, event buses, schedulers. Who publishes, who
   consumes, the queue or topic names.
8. **Outside companies.** Payment, email, SMS, auth providers, AI APIs, maps,
   analytics. Include inbound webhooks: they are edges pointing in.
9. **Delivery.** From a developer's commit to a running copy: repository, CI,
   registry, deploy step, secret store, alerting.
10. **Things that look like parts but are not.** Dead services, experiments,
    examples. Check whether anything deploys or calls them before including.

Keep a working list as you go: part, kind, where seen (`path:line`), talks to.
That list is the model, nearly.

## Where connections hide

Folder names give you the boxes. The lines between them take more care. Search
for these, since each is a connection someone wrote down:

- **Environment variable names** ending in `_URL`, `_HOST`, `_ENDPOINT`,
  `_QUEUE`, `_TOPIC`, `_BUCKET`, `_DSN`, `_URI` in config templates,
  manifests and code. Names only.
- **Client construction**: HTTP clients with a base URL, gRPC stubs, SDK
  clients (`new S3Client`, `Stripe(`, `createClient(`), ORM data sources,
  `amqp`, `kafka`, `redis`, `nats` connects.
- **Service discovery names** in manifests: `http://orders:8080`,
  `orders.default.svc`, compose service names used as hosts.
- **Route tables and proxies**: path prefix to upstream.
- **Message patterns**: `publish(`, `emit(`, `send(` with a topic or pattern
  name, and the matching `@Subscribe`, `@MessagePattern`, `consume(`,
  `on('…')` handlers.
- **Network policies and security groups**: they state who may talk to whom,
  which is direct evidence of an edge (or of its absence).
- **Schedulers**: cron expressions, `schedule:` triggers.
- **Webhooks**: routes named `webhook`, signature-verification code.

Decide each edge's kind as you record it: `sync` (asks and waits: HTTP, gRPC,
SQL through another service), `async` (leaves a message: queue, topic, event),
`data` (reads or writes a store), `deploy` (pipeline, alerting), `link` (a mere
reference, such as a product page linking to a separate app).

Mark an edge `"required": false` when the caller clearly carries on without it:
a cache read with a fallback, a fire-and-forget log.

## Tracing a journey

Pick the entry point (a page load, a button, a webhook, a cron tick) and follow
the code hop by hop until the response returns and the background work ends.

For each hop record: which parts, in order; what happens, in one sentence; the
file and line where the hop is made.

Split into a new step whenever the kind of thing happening changes: reaching
the door, routing, the app calling the API, checks, a cache look-up, the call to
a service, the database read, the answer returning, the background work. Six to
ten steps is typical. One step can pass through several parts (`path` is a
list): "browser → CDN → ingress → web app" is one step, not three.

Include the checks. "The gateway verifies the session and the CSRF token" is
the kind of step a newcomer never finds on their own.

If you cannot follow a hop (dynamic dispatch, code in another repository), say
so in that step's `detail` rather than smoothing it over.

## What-ifs

For the parts whose failure is most instructive (the gateway, the queue, the
cache, a shared service, an outside provider, one database), reason from the
edges:

- Who calls it and waits? They fail or degrade: these go in `affected`.
- Who only leaves it messages? They usually carry on; the work piles up.
- Is there a fallback (cache miss falls through, retry with back-off, several
  copies)? Then say what gets slower rather than what stops.
- What does not touch it at all? Say what keeps working. This half matters as
  much as the first: it shows why the system is built in pieces.

Write `breaks` and `survives` as what a user would notice. Mark each
`"inferred": true`. Five to eight scenarios are plenty; the page estimates the
rest from the edges and labels them as estimates.

## Big systems

Above roughly 60 parts the picture stops being readable. Options, in order of
preference:

1. **Group look-alikes** into one part and say so in its `detail`: "14 queue
   consumers, one per event type; see `workers/`".
2. **Drop a layer of detail** that the chosen reader does not need (individual
   databases for a non-technical reader: one "data" part per domain).
3. **Split**: one overview atlas where each area is a single part, and one
   atlas per area. Name them `atlas.json`, `atlas-payments.json`, and mention
   the siblings in `meta.notes`.

Ask before splitting; it changes what the person gets.

## When there is little to go on

- **A single app, no infrastructure files.** Map the inside instead: entry
  points, modules or layers, the data store, external calls. Layers become
  "routes / services / data access / storage". That is still a useful map.
- **A library or CLI.** Parts are the public entry points, the core modules and
  what they read or write (files, network, stdin). Journeys are typical
  invocations.
- **Infrastructure only** (Terraform, no app code). Parts are resources grouped
  by role; edges come from references between resources and from IAM policies.
- **A front-end only.** Parts are pages or features, state stores, and the
  backend endpoints they call (as external parts, `inferred`).

In all of these, tell the person what kind of map they are getting before you
build it.
