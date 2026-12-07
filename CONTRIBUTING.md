# Contributing

## How the pieces fit

```
skills/
  system-atlas/          the main skill (this folder must work when copied alone)
    SKILL.md             the flow: scan, interview, model, build, check
    references/          loaded by the agent when a step needs them
    scripts/             validate, build, export (plain Node, no dependencies)
      lib/               shared by the scripts and by the page
    assets/
      atlas-template.html   BUILT FILE: the page with an empty slot for the model
      starter.atlas.json    the shape a new model starts from
      example.atlas.json    BUILT FILE: copy of examples/demo/atlas.json
  atlas-update/          SKILL.md only; uses ../system-atlas
  atlas-trace/           SKILL.md only; uses ../system-atlas
src/                     source of the page
  app.js                 tabs, panel, journeys, what-ifs, flat views, exports
  layout.js              model -> positions (no coordinates in the model)
  scene-webgl.js         default 3D scene (three.js)
  scene-canvas.js        fallback 3D scene, and the reference for the contract
  SCENE-CONTRACT.md      the interface both scenes implement
  i18n.js                interface strings
  template.html          markup and CSS (themes are CSS variables)
tools/build-template.mjs bundles src/ into the template
examples/demo/           a fictional system, and its built page
tests/                   node --test
```

The two built files are committed, so that the skill works straight from a
clone with no build step. After changing anything under `src/`, or the demo
model, run:

```bash
npm run build && npm run demo && npm test
```

and commit the results with your change.

## Rules of the road

- **The page never touches the network.** No CDN, no fonts, no analytics. A
  test checks the built page for external resources.
- **Model text is untrusted.** It is written from whatever a scan found.
  Everything goes through `esc()` / `rich()` in `app.js`. Never assign model
  text to `innerHTML` any other way.
- **The scripts have no dependencies** and run on Node 18+. Keep it that way:
  people install a skill by copying a folder.
- **The model has no coordinates.** If a picture looks wrong, improve
  `layout.js` or the modelling guidance, do not add position fields.
- **Both scenes implement the same contract.** A feature that changes what the
  scene shows goes into `SCENE-CONTRACT.md` first, then into both.
- **The demo is fictional.** Never put a real system's names, hosts or paths in
  this repository.

## Adding an interface language

Copy the `en` block in `src/i18n.js`, translate the values, add it under its
language tag, rebuild. Right-to-left languages work when the model sets
`"direction": "rtl"`.

## Adding a theme

Add a `[data-theme="name"]` block of CSS variables in `src/template.html`, add
the name to `THEMES` in `src/app.js` and in
`skills/system-atlas/scripts/lib/validate.mjs`, and mention it in
`references/model.md` and `references/interview.md`.

## Changing a skill

Skills are instructions for a model, so test them the way they are used: run
the skill on a real repository that is not the demo, read what it asked and
what it produced, and change the wording that led it astray. Explain *why* in
the skill text rather than adding rules in capitals.
