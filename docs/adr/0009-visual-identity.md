# 0009 · Relay's own visual identity: cobalt, an amber signal, Instrument Sans

- **Status:** accepted
- **Date:** 2026-12-18
- **Decided by:** the developer

## Context

The dashboard was built on the template's look: shadcn's neutral greys, Geist Sans, a purple
link colour, pill buttons and floating sections with a lot of air between them. The developer's
verdict: "it feels raw and like a demo… pages feel empty, a lot of space, simple", while the
structure and the flows are right. Nothing in the look said what Relay is (catalogue operations
for online stores: import a CSV, enrich it with AI, catch and retry what failed), and nothing told
work that is moving apart from work that is done, the thing a person most often looks for.

The tokens already lived in one place (`src/app/styles/globals.css`, Tailwind v4 `@theme`), every
text pair was checked by a contrast test, and the UI kit read them through names, so the look could
change without touching what the pages do.

## Decision

A new identity, landed as a foundation first and then page by page:

- **Colour.** The token names stay; their values move to OKLCH. Cobalt is the brand: primary
  buttons, links, the focus ring, the current sidebar entry. Amber (`signal`, `signal-text`)
  **means work is moving** and nothing else: a running or retrying status, the Live dot, a running
  progress bar. Done stays green and failed red, retuned to sit with cobalt. Light and dark both
  pass the contrast test, which now covers the signal and sidebar pairs.
- **Type.** Instrument Sans (variable, with its width axis) replaces Geist Sans; Geist Mono stays
  for what is literally code (SKUs, ids, file names, keys). One scale: page titles 24/30 semibold
  and a little narrow, sections 15/20, body 14/20, secondary 13/18; tabular figures for numbers.
- **Mark.** "Split and merge": a cobalt tile in which a path leaves a white node, splits in two and
  meets again at an amber one, the shape of an import that fans out to AI enrichment and images
  and meets at the summary. It is the `Logo` lockup, the favicon
  (`app/icon.svg`, a 32 px PNG fallback) and the Apple touch icon.
  - _Note, 2026-12-21:_ the mark is also drawn large in the brand panel of Sign in and Register.
    It is the one exception to amber meaning moving work: the logo's end node and its large
    drawing on Sign in and Register.
  - _Note, 2026-12-21:_ the link-preview image (`app/opengraph-image.tsx`) shows the favicon's
    mark, "Relay" and the site's one line on the light background. It is set in Geist, the font
    Next bundles for these images, since Instrument Sans would need a network fetch at build time
    or a font file in the repo.
- **Shell and surfaces.** The sidebar groups its entries (Catalogue, Developers, Settings, Admin)
  under quiet sentence-case labels, shows the Failed jobs count, and ends with a plan meter; the
  top bar holds breadcrumbs on nested pages, the Live dot, the theme toggle and the account menu.
  Pages open with a compact `PageHeader` (title, one-line description, status, actions), keep to
  a left-aligned column of at most 1,200 px, and put content in one flat `Panel` style: a 1 px
  line, 10 px corners, no shadow. Radius follows hierarchy (controls 6, panels 10, dialogs 14);
  shadows are for overlays only.

The rules a contributor follows are in [`docs/PATTERNS.md` → Styling & Typography](../PATTERNS.md#styling--typography).

## Alternatives considered

- **Refine the current look.** Keep shadcn's greys and Geist, tighten the spacing and add panels.
  Cheapest, and it would fix the emptiness, but it keeps a look shared with every other shadcn app
  and gives running work no colour of its own.
- **A dark-first console.** A near-black canvas with one bright accent, dense monospace data, in
  the style of infrastructure dashboards. It suits a developer audience, but Relay's main reader is
  a catalogue manager as much as a developer, and a dark-first palette makes the light theme an
  afterthought. It is also one of the commonest generated looks.

## Consequences

- **Amber is reserved.** A new status, banner or chart colour can't use amber unless the thing it
  marks is in progress; a finished bar is the quiet tone, whatever its outcome.
- **One surface style.** `Panel`, `Card` and `SectionCard` look the same; a new section reuses
  them rather than adding a shadow or a new radius. List widgets put Load more in a `PanelFooter`,
  so their page wraps them in a `Panel`.
- **Shell reads.** The sidebar now asks for the first page of dead letters (shared with the
  overview's Failed jobs card) and for `GET /billing` once per dashboard visit. Both are read-only,
  in the 300-a-minute bucket, and invalidated by the same events as before.
- **A different font file.** Instrument Sans is self-hosted by `next/font` like Geist was; the
  width axis comes from the same file, so the titles cost no extra request.
- **Pages follow.** This change gives every page the header, the panels and the new primitives;
  each page's deeper layout (the overview's stat strip, the pipeline's stage track, denser
  products and billing) comes in its own pull request.
