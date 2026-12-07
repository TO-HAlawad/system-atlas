# System Atlas by H-Log

Agent skills that scan a codebase and build an **interactive 3D map and
simulation of how the system works**: what the parts are, how a request travels
through them, and what happens when one breaks.

You ask your coding agent to map the project. It looks at the code, asks you a
few questions, and gives you **one HTML file** that opens offline in any
browser.

Open [`examples/demo/atlas.html`](examples/demo/atlas.html) to see one. It maps
a made-up online bookshop.

![System Atlas showing the demo bookshop in 3D](docs/screenshot.png)

**New here? Read the [user guide](docs/USER-GUIDE.md).**

## What is in the page

| | |
|---|---|
| **3D scene** | Lit boxes on a floor plan, orbit / pan / zoom, click any part. WebGL, with an automatic Canvas fallback. |
| **2D diagram** | The same map flat, with arrows; drag to move, wheel to zoom. Prints well. |
| **Mini-map** | Shows where the camera is. Click to jump. |
| **Fullscreen** | The map fills the screen (button or `F`), with an explorer sidebar listing the parts by layer or by source file, and the explanation panel kept beside it. |
| **Outline** | Everything as searchable text, for screen readers and quick reading. |
| **Who talks to whom** | A table of every connection. |
| **Journeys** | Step through or play a request, with a packet moving along the route. |
| **What if it breaks** | Switch a part off and see what fades. Works for any part, not only the written-up ones. |
| **Guides and glossary** | "Run it locally", "add a component", and the words a newcomer needs. |
| **Two voices** | Every part and step explained in plain words and in technical terms, with the file it was seen in. Switch between Simple / Both / Technical. |
| **Exports** | The model as JSON, a Mermaid diagram, a Markdown document, a plain-text map. |
| **Themes and languages** | Four themes. Content in any language; interface in English and Arabic, with right-to-left support. |

No server, no account, no network request. The file contains everything.

## The skills

| Skill | Use it to |
|---|---|
| [`system-atlas`](skills/system-atlas/SKILL.md) | Build a map from scratch. Scans, interviews you in two short rounds, writes the model, builds the page. |
| [`atlas-update`](skills/atlas-update/SKILL.md) | Bring an existing map back in line after the code changed, keeping your wording. |
| [`atlas-trace`](skills/atlas-trace/SKILL.md) | Trace one flow or one failure through the code and add it to the map. |

The agent writes a small JSON **model** of your system (no coordinates, no
styling). A bundled script checks it and turns it into the page; the layout is
computed from the structure. That keeps the result consistent, and means you
can edit the JSON by hand and rebuild.

## Install

You need Node.js 18 or newer (the skills run three small scripts with it).

**Claude Code, as a plugin**

```
/plugin marketplace add TO-HAlawad/system-atlas
/plugin install system-atlas@system-atlas
```

**Any agent that reads skills from a folder**

Copy the three folders inside [`skills/`](skills/) into your agent's skills
folder (for Claude Code: `~/.claude/skills/` for all projects, or
`.claude/skills/` inside one project). Keep them next to each other:
`atlas-update` and `atlas-trace` use the scripts in `system-atlas`.

## Use

In your project, ask in your own words:

> Map how this system works.
>
> Explain this codebase to a new developer with a 3D map.
>
> What happens when a user resets their password? Add it to the atlas.
>
> The atlas is out of date, we added a search service.

The first run asks what to cover, who will read it, which language, and which
journeys to trace. Every question has a default, and "just use the defaults"
works. You get `docs/atlas/atlas.json` and `docs/atlas/atlas.html`.

## What it reads, and what it does not

- It reads code, config and deployment files inside your project.
- It does **not** read secret files (`.env`, keys, kubeconfig, state files) and
  it records only the *names* of settings, never values. The build refuses a
  model that contains something shaped like a token, a private key or a URL
  with a password.
- It does not call your running system or your cloud account unless you ask.
- Every part of the map carries the file it was seen in, or is marked as an
  assumption. What-if scenarios are marked as predictions unless you say they
  were tested.

The page shows how your system is laid out. Read it before sharing it outside
your team. Details: [`skills/system-atlas/references/privacy.md`](skills/system-atlas/references/privacy.md).

## Use the scripts yourself

```bash
node skills/system-atlas/scripts/validate_model.mjs my.atlas.json
node skills/system-atlas/scripts/build_atlas.mjs my.atlas.json my.html
node skills/system-atlas/scripts/export_atlas.mjs my.atlas.json --format mermaid
```

The model format is described in
[`skills/system-atlas/references/model.md`](skills/system-atlas/references/model.md).
Add `?scene=canvas` to a page's address to force the Canvas renderer.

## Work on System Atlas

```bash
npm install
npm run build   # src/ -> skills/system-atlas/assets/atlas-template.html
npm run demo    # rebuild examples/demo/atlas.html
npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how the pieces fit.

## Licence and credits

Copyright (c) 2026 Hekmat Alawad. Released under the [MIT License](LICENSE).

**System Atlas by H-Log** is a product of [H-Log Studio](https://hlog-studio.com),
created by Hekmat Alawad. The built page includes
[three.js](https://threejs.org) (MIT); see
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

[Website](https://hlog-studio.com) ·
[kontakt@hlog-studio.com](mailto:kontakt@hlog-studio.com) ·
[Instagram](https://www.instagram.com/hlog.studio/) ·
[Legal notice](https://hlog-studio.com/legal/impressum) ·
[Privacy policy](https://hlog-studio.com/legal/datenschutz)
