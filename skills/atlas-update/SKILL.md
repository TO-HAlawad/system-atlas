---
name: atlas-update
description: Brings an existing System Atlas map back in line with the code after the system changed, keeping hand-written explanations and reporting exactly what was added, removed or is now stale. Use when an `atlas.json` already exists and someone says the map is out of date, asks to refresh, re-scan, sync or update the architecture map, has added or removed a service, queue, database or provider, or wants the atlas checked against the current code before sharing it.
compatibility: Needs Node.js 18+ and the system-atlas skill installed next to this one (it uses that skill's scripts and references).
---

# Atlas update

An atlas is only useful while it is true. This skill re-checks an existing
model against the code and changes as little as possible.

The scripts and the reference files live in the sibling skill:
`../system-atlas/` relative to this file. Read
`../system-atlas/references/privacy.md` before scanning, and
`../system-atlas/references/model.md` if you need the field definitions. If
that folder is missing, tell the person to install `system-atlas` first.

## Why "as little as possible"

Someone chose those words, that analogy and that grouping, often after a
conversation. A regenerated map throws that away and makes every later diff
unreadable. So: keep ids, keep wording, keep order. Change only what the code
changed.

## Steps

1. **Find the model.** Default `docs/atlas/atlas.json`; otherwise search for
   `*.atlas.json` or `atlas*.json`, and ask if there are several. Read
   `meta` first: it tells you the scope, reader, language and analogy to stay
   consistent with.

2. **Check every piece of evidence.** For each node, edge and journey step
   with `evidence`, open the file at that line. Three outcomes:
   - still says the same thing: leave it;
   - the thing moved: update the `path:line`;
   - the thing is gone: the item is a removal candidate.
   If the project is a git repository, `git log --since=<meta.generatedAt>
   --name-status` (or a diff since the commit that last touched the model)
   narrows where to look. Use it as a hint, not as the whole check.

3. **Look for what is new.** Run the "find the deployable units" and "where
   connections hide" passes from `../system-atlas/references/scanning.md`, and
   compare against the model: new services, stores, queues, providers, routes,
   edges; changed replica counts, ports, limits.

4. **Re-walk the journeys.** Follow each one through the code again. A journey
   breaks when a hop was rerouted (a new gateway, a call moved onto a queue).
   Fix the `path` and the wording of the changed steps only.

5. **Re-read the what-ifs** that involve anything you changed.

6. **Show the change list before writing.** Group it: *added*, *removed*,
   *changed*, *could not verify*. For removals and for anything you are unsure
   about, ask. Removing a part someone still relies on is worse than leaving a
   stale one flagged for a day.

7. **Edit the model in place.** Keep existing ids. Write new nodes in the same
   voice and the same analogy as the rest (see
   `../system-atlas/references/writing.md`). Mark what you could not confirm
   as `"inferred": true`. Set `meta.generatedAt` to today and adjust
   `meta.notes`.

8. **Validate, build, look.**

   `<atlas-skill>` is the full path of the `system-atlas` skill folder, the
   sibling of the folder this file is in.

   ```bash
   node <atlas-skill>/scripts/validate_model.mjs <path>/atlas.json
   node <atlas-skill>/scripts/build_atlas.mjs <path>/atlas.json <path>/atlas.html
   ```

   Open the page if you can, and check the parts you touched.

9. **Report.** The change list as applied, what still needs a human answer, and
   a reminder that nothing was committed.

## When to stop and suggest a fresh atlas

If more than about a third of the parts changed, or the layers themselves no
longer describe the system (it was split, merged or re-platformed), say so and
offer to rebuild with the `system-atlas` skill, reusing the old `meta` choices
and whatever wording still applies.
