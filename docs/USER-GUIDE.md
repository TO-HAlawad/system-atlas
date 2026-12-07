# System Atlas by H-Log: user guide

System Atlas turns a codebase into an interactive map of how the system works.
You talk to your coding agent; it reads the project, asks a few questions and
produces one HTML file you can open offline.

- [Before you start](#before-you-start)
- [Install](#install)
- [Your first map](#your-first-map)
- [Reading the map](#reading-the-map)
- [Keeping the map true](#keeping-the-map-true)
- [Sharing a map](#sharing-a-map)
- [Editing a map by hand](#editing-a-map-by-hand)
- [Troubleshooting](#troubleshooting)
- [Support](#support)

## Before you start

You need:

- a coding agent that supports skills (for example Claude Code);
- Node.js 18 or newer (`node --version`);
- a modern browser to open the result.

Your project can be written in any language: the agent reads the code, and the
Node.js scripts only turn its description into the page. Testing so far has
been on web projects in TypeScript. Other stacks should work but have had less
use, so check what the agent marks as assumed.

## Install

### Claude Code plugin (recommended)

Inside Claude Code:

```
/plugin marketplace add TO-HAlawad/system-atlas
/plugin install system-atlas@system-atlas
```

### Copy the skills yourself

Download or clone the repository, then copy the three folders in `skills/` into
your skills folder. Keep them side by side: two of them use the scripts of the
third.

macOS and Linux:

```bash
mkdir -p ~/.claude/skills
cp -r skills/system-atlas skills/atlas-update skills/atlas-trace ~/.claude/skills/
```

Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills"
Copy-Item -Recurse skills\system-atlas, skills\atlas-update, skills\atlas-trace "$HOME\.claude\skills\"
```

To install for one project only, use `.claude/skills/` inside that project.
Start a new agent session afterwards.

## Your first map

Open your project in the agent and say what you want:

> Map how this system works.

What happens next:

1. **A quick look.** The agent finds the apps, services and data stores.
2. **First questions.** What to cover, who will read it, which language, and
   whether anything lives outside this folder (a CDN, a payment provider,
   another repository).
3. **A closer read.** It records every part and the file it was seen in.
4. **Second questions.** It shows what it found. You correct it, pick the
   request flows ("journeys") you care about, choose an analogy, and say
   whether the map will leave your team.
5. **The result.** `docs/atlas/atlas.json` (the description) and
   `docs/atlas/atlas.html` (the map). Open the HTML file in your browser.

In a hurry? Say "use the defaults" and it skips the questions.

**Tips for a better first result**

- Name the reader: "for a new developer", "for my business partner".
- Name the flows you care about: "show what happens at checkout".
- Say what is outside the repository, even if you are unsure. The agent marks
  it as an assumption.
- Correct mistakes at the second round of questions; it costs one sentence
  there and a rebuild later.

## Reading the map

### Tabs

| Tab | What it does |
|---|---|
| Map | The whole system. Click a part to read about it. |
| Journeys | Follow one request step by step, or press Play. |
| What if it breaks | Switch a part off and see what stops and what keeps working. |
| Guides | How-to pages, such as running the system locally. |
| Words | A glossary. |

Guides and Words appear only when the map has them.

### Views

- **3D**: the default. A mini-map in the corner shows where you are.
- **Diagram**: the same map flat, with arrows.
- **Outline**: everything as text, searchable.
- **Who talks to whom**: a table of every connection.

**Simple / Both / Technical** changes how much detail is shown. You can also
switch the theme and export the map as JSON, Mermaid, Markdown or plain text.

### Controls

| Action | Mouse or touch | Keyboard |
|---|---|---|
| Rotate (3D) | drag | arrow keys, with the scene focused |
| Move | Shift-drag or right-drag (3D), drag (Diagram) | arrow keys (Diagram) |
| Zoom | wheel or pinch | `+` and `-` |
| Reset the view | Reset button | `0` |
| Read about a part | click it | search box, then Enter |
| Previous or next journey step | the step buttons | left and right arrows |
| Fullscreen | Fullscreen button | `F` to enter, `Esc` to leave |

Fullscreen shows three columns: an **explorer** (parts by layer, or by source
file), the map, and the explanation panel.

The address bar keeps your place, so you can bookmark or send a link such as
`atlas.html#tab=journey&j=checkout&s=3` to someone who has the same file.

## Keeping the map true

After the code changes, say:

> The atlas is out of date. Update it.

The agent checks each recorded file, looks for new parts, shows you what it
would add, remove or change, and keeps your wording.

To add one flow or one failure:

> What happens when a user resets their password? Add it to the atlas.
>
> What breaks if Redis goes down?

Failure scenarios are predictions from reading the design, and the page says
so. They are not test results.

## Sharing a map

A map shows how your system is laid out. That helps a newcomer, and it would
help an attacker. Read it before it leaves your team.

If it will be shared outside, tell the agent during the questions, or build it
yourself without file paths:

```bash
node <skill-folder>/scripts/build_atlas.mjs atlas.json atlas-public.html --strip-evidence
```

`--strip-evidence` removes the recorded file paths from the page. It does not
rewrite text, so check names, hostnames and notes yourself. Send the HTML only;
`atlas.json` still holds the paths.

System Atlas does not read secret files such as `.env` or private keys, and
the build stops if the description contains something that looks like a token,
a private key or a URL with a password. That check only knows common shapes.

## Editing a map by hand

`atlas.json` is plain JSON with no coordinates. Change a name or a sentence,
then rebuild:

```bash
node <skill-folder>/scripts/validate_model.mjs atlas.json
node <skill-folder>/scripts/build_atlas.mjs atlas.json atlas.html
```

`<skill-folder>` is where the `system-atlas` skill is installed. The format is
described in
[model.md](../skills/system-atlas/references/model.md).

## Troubleshooting

| Problem | Try |
|---|---|
| The agent does not use the skill | Say "use the system-atlas skill". Check that the folders are in your skills folder and start a new session. |
| `node` is not recognised | Install Node.js 18 or newer, then open a new terminal. |
| The build prints errors | The message names the field. Fix it in `atlas.json`, or paste the output to the agent. |
| The 3D view looks simpler than expected | WebGL is not available, so the Canvas view is used. `?scene=canvas` after the file name forces it on purpose. |
| The picture is crowded | Ask for a smaller scope, or one overview map plus one per area. |
| A part is wrong | Tell the agent what is true. It updates the description and rebuilds. |

## Support

- Questions and bugs: open an issue on
  [GitHub](https://github.com/TO-HAlawad/system-atlas/issues).
- Email: [kontakt@hlog-studio.com](mailto:kontakt@hlog-studio.com)
- Website: [hlog-studio.com](https://hlog-studio.com)

---

System Atlas by H-Log. Copyright (c) 2026 Hekmat Alawad. MIT License.
