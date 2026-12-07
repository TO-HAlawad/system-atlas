# The interview

Two short rounds. Round 1 before the deep scan, round 2 after it. Every
question has a default; mark it as recommended so a busy person can accept it.
Ask at most four questions at a time, and make each one about one thing: a
numbered question that hides three sub-questions gets one of them answered. Skip any question the conversation or the
quick scan has already answered, and say what you assumed instead.

Fill the gaps in the wording with what the quick scan found. A question that
names real things from their project gets a better answer than a generic one.

## Round 1: what map, for whom

Ask these after the quick scan and before reading in depth.

**1. Scope.** What should the map cover?
- *The whole system as it runs* (default when the repository holds deployment
  files, or several apps): everything from the user's device to the database,
  plus what sits around it.
- *Only this repository's code*: modules and how they call each other.
- *One area*: name it (for example "checkout" or "the ingestion pipeline").

Offer the options that fit what you saw. If the repository is one small app,
do not offer "one area".

**2. Reader.** Who will read it?
- *Someone new to the project who can code* (default): both plain and technical
  text, technical names on the labels.
- *Someone non-technical* (founder, client, support): plain words first, a
  strong analogy, fewer parts. With `audience: "beginner"` the page opens at the
  Simple level, which keeps file paths out of sight (they are still in the file).
- *The team itself, as reference*: technical first, every part, evidence
  everywhere, minimal analogy.

This sets `meta.audience` (`beginner`, `mixed`, `expert`) and how much you
group and simplify.

**3. Language.** What language should the explanations be in? Default: the
language the person is writing to you in. Technical names stay as they are in
the code. The page chrome is translated for English and Arabic (right-to-left
is supported); other languages get English buttons with content in the chosen
language. Set `meta.language` and `meta.direction`.

**4. What lives outside this folder?** Ask only if the scan suggests there is
something: "I can see the API and the workers here. Is there anything that is
part of the running system but not in this repository, such as a separate
front-end repo, a CDN or DNS provider, a payment or email provider, or a deploy
pipeline elsewhere?" Default: only what the code references.

This is the question people most often forget they know the answer to, and the
answer most often changes the map.

## Round 2: confirm and choose

Ask these after the deep scan, with findings in hand. Start by showing a short
summary of what you found: layers and part counts, in five or six lines. Then:

**5. Did I get the parts right?** "Here is what I found: … Anything missing,
wrong, or that should be left out?" Default: looks right.

Include your two or three weakest assumptions as direct questions ("I think
`reports-worker` is no longer deployed; is that right?"). One correction here
saves a rebuild. Ask only what this person could know. A product owner can say
whether the system is live or which provider they pay; they cannot say whether
a call is awaited. Keep technical doubts out of the questions: mark them
`inferred` and list them at hand-over for whoever maintains the code.

**6. Journeys.** Propose three to six concrete journeys you can actually trace,
named the way a user would describe them ("A customer places an order", not
"POST /orders"). Let them pick several. Default: the three that together touch
the most parts, including one write and one background job if they exist, plus
the deploy path if the reader is a developer.

**7. Analogy.** Offer one that fits the shape of this system, and "none" (see
writing.md for how to choose). Default: the one you recommend for beginner and
mixed readers; none for expert readers.

**8. Sensitive details.** "This map will show service names, ports, hostnames
and file paths. Is it for inside the team, or will it be shared wider?"
- *Inside the team* (default): keep real names.
- *Shared wider*: replace hostnames, account ids, internal domains and IP
  addresses with generic stand-ins, leave out the "run it locally" guide if it
  reveals internal tooling, and build with `--strip-evidence` so file paths are
  not in the page (see privacy.md).

## Optional, only if it matters

Do not ask these by default. Use the defaults and mention them at hand-over, so
the person can change them afterwards in one line.

- **Look**: theme `paper` (light, default), `midnight` (dark), `blueprint`,
  `brutalist`. The reader can also switch in the page.
- **Extras**: guides ("run it locally", "add a new component") when the
  repository documents them; glossary always for beginner and mixed readers.
- **Text exports**: Mermaid, Markdown or plain text, if they mention a README,
  wiki or chat.
- **Where to save**: `docs/atlas/` by default.

## Fast path

If the person wants no questions: scope = whole system if deployment files
exist, otherwise this repository; reader = newcomer who can code; language =
theirs; three journeys; your recommended analogy; real names kept; theme
`paper`; output in `docs/atlas/`. State these choices in the hand-over.

## If you cannot ask at all

Some runs have no person to ask (a scheduled job, a pipeline). Use the fast
path, write the assumptions into `meta.notes`, and keep going.
