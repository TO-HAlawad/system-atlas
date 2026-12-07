# Writing the explanations

The picture gets attention; the words do the teaching. Each part and each step
is explained twice, and the two texts have different jobs.

## `plain`: for someone who has never seen this system

- One or two sentences. Say what the part *does for whom*, not what it *is*.
  "Knows every customer: who you are and what you may do" teaches more than
  "authentication and authorisation service".
- No term the reader has not met. If you need one, it belongs in the glossary
  too.
- Present tense, active voice, concrete nouns. Short sentences.
- No file names, ports or library names. Those go in `detail`.
- When a design choice has a reason, give it: "There are three of them so the
  desk is never empty." Reasons are what people remember.

## `detail`: for someone about to open the code

- What it owns, how it is reached (protocol, port, path prefix, queue name),
  the rules that would surprise you, the limits (rate, size, expiry).
- Use the exact identifiers from the code in backticks, so they can be searched.
- Say what it does *not* do when that is the surprising part: "Holds no
  business data."
- Two to four sentences. This is a signpost into the code, not a copy of it.

## Journey steps

- `title`: a short sentence with a subject and a verb. "The clerk checks the
  whiteboard", not "Cache lookup".
- Call out the moment the pattern changes: "Something different happens here:
  the order desk does not wait." That contrast is the lesson of most systems.
- End the journey where the user sees a result, then add the background work as
  further steps titled "Meanwhile: …".

## Choosing an analogy

An analogy gives the reader one picture to hang thirty parts on. It works when
the *shape* of the picture matches the shape of the system. Pick by shape:

| The system is mostly… | An analogy that fits |
|---|---|
| One entry point handing work to specialists, each with its own data | A restaurant (waiter, cooks, each with a notebook) or a shop with a back office |
| Stages that pass work along | A factory line, a postal sorting centre |
| Many clients, routing and hand-offs | An airport, a train network |
| Events that many parties react to | A newsroom, a town noticeboard |
| Layers of approval and rules | A government office, a bank branch |
| Storage and retrieval | A library, a warehouse |

How to use it well:

- Map the five to eight most important parts onto the picture and keep each
  mapping fixed everywhere: if the queue is "the note tray", it is the note
  tray in every node, step and glossary entry.
- Give each node its analogy name in `name` and its real name in `real`. The
  reader sees both together and learns the translation.
- Do not force it. A part with no natural counterpart keeps a plain descriptive
  name. A strained analogy teaches the wrong thing.
- State where the picture breaks, once, if it would mislead ("unlike a real
  waiter, there are three identical ones").
- For `expert` readers, skip the analogy: `name` is a readable form of the real
  name and `meta.analogy` is left out.
- Pick something the reader's culture knows. A restaurant, a shop, a post
  office and a library travel well.

## Language

Write the content in the language chosen in the interview: every text field,
including `detail`, journey steps, what-ifs, guides, notes and the glossary,
not only the plain ones. The checks cannot tell which language a text is in,
so read it through once before building. Keep technical
identifiers exactly as they are in the code, whatever the language. For
right-to-left languages set `meta.direction` to `rtl`; identifiers in backticks
are kept left-to-right automatically.

Write the way a patient colleague would explain it at a whiteboard: plain, a
little warm, never cute. Avoid jokes that will not survive translation.

## Honesty in wording

- "Reads the `books` table" (seen) versus "probably reads…" (not seen). If it
  is the second, mark the item `inferred` and write it plainly; do not hedge in
  the text and leave the flag off.
- When you are unsure how a caller behaves on failure (is the call awaited?
  is there a try/catch?), open the caller and look before writing the what-if.
  If you still cannot tell, say so in the text.
- Use numbers only when you read them: replica counts, limits, ports,
  timeouts. A wrong number is worse than "several".
- What-ifs describe what the design implies. The page says so; your wording
  should not claim more ("the checkout fails", not "we observed the checkout
  failing").
