---
name: atlas-trace
description: Traces one concrete flow through the code (a user action, an API call, a webhook, a background job, a deploy) and adds it to an existing System Atlas map as a step-by-step journey, or works out what happens when one part fails and adds it as a what-if scenario. Use when an `atlas.json` exists and someone asks "what happens when a user does X", "trace this request", "add a journey / flow / scenario to the map", "what breaks if Y goes down", or wants a specific endpoint or feature walked through on the map.
compatibility: Needs Node.js 18+ and the system-atlas skill installed next to this one (it uses that skill's scripts and references).
---

# Atlas trace

Adds one journey, or one what-if, to an existing atlas. Small and precise: it
reads the code path for real and writes down exactly what it found.

Scripts and references live in the sibling skill, `../system-atlas/` relative
to this file. Read `../system-atlas/references/privacy.md` first. If there is
no model yet, use the `system-atlas` skill instead.

## Adding a journey

1. **Pin down the flow.** You need a start (who does what, or which event
   fires) and an end (what the user sees, or what state changed). If the
   request is vague ("the login flow"), ask one question: which client, and
   the happy path or a particular failure?

2. **Read the model** (`docs/atlas/atlas.json` by default): its `meta`
   (language, reader, analogy), the node ids, and one existing journey to match
   its voice and step size.

3. **Trace it in the code**, hop by hop, following "Tracing a journey" in
   `../system-atlas/references/scanning.md`. Keep `path:line` for each hop.
   Include the checks along the way (auth, validation, rate limits) and the
   background work that continues after the answer is sent.

4. **Reconcile with the map.** The trace often finds things the map lacks:
   - a part that is not a node yet: add it, in the right layer, with evidence;
   - a connection that is not an edge yet: add it, with the right `kind`;
   - a hop the map shows differently: the code wins. Fix the edge and tell the
     person, since other journeys may rely on it.

5. **Write the steps.** Six to ten, each with `path`, `title`, `plain`,
   `detail` and `evidence`, in the model's language and analogy. Follow
   `../system-atlas/references/writing.md`. Mark any hop you could not follow
   and say why in its `detail`.

6. **Validate, build, look.**

   `<atlas-skill>` is the full path of the `system-atlas` skill folder, the
   sibling of the folder this file is in.

   ```bash
   node <atlas-skill>/scripts/validate_model.mjs <path>/atlas.json
   node <atlas-skill>/scripts/build_atlas.mjs <path>/atlas.json <path>/atlas.html
   ```

   A warning that two consecutive ids in a `path` have no edge means step 4 is
   not finished. Open the page at `#tab=journey&j=<id>` if you can and play it.

7. **Report**: the journey in one line per step, what you added to the map
   besides the journey, and anything you could not follow.

## Adding a what-if

1. Identify the part to switch off. Read its edges in the model, then confirm
   in the code how each caller behaves when it is unavailable: does it wait,
   time out, retry, fall back, or queue the work? Look for timeouts, retry
   settings, circuit breakers, dead-letter queues, cache fallbacks and the
   number of replicas.
2. Write the scenario as in "What-ifs" in
   `../system-atlas/references/scanning.md`: `affected`, `breaks`, `survives`,
   each as what a user would notice.
3. Mark it `"inferred": true`. It is a reading of the design. Only if the
   person tells you it was tested (a game day, an incident), record that in
   `evidence` and leave `inferred` off.
4. Validate, build, and check it at `#tab=fail&down=<node id>`.

## Keep it small

One request, one journey or scenario. Do not rewrite other journeys, rename
nodes or re-theme the map while you are here. If the trace shows the map is
badly out of date, say so and suggest the `atlas-update` skill.
