# Architecture decision records

One file per decision with real trade-offs: new infrastructure, a library replacing another, a
change to the data model or to how the app talks to Relay. Each says the context, the decision, the
alternatives considered and the consequences. Name it `NNNN-title.md` in kebab-case, numbered in
order; an ADR is never rewritten to say something else — a later one supersedes it and says so.

| ADR                                               | Decision                                                                                    | Status   | Date       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------- | ---------- |
| [0001](0001-session-bff-and-memory-token.md)      | Session route handlers own the refresh cookie; the access token stays in memory             | accepted | 2026-12-04 |
| [0002](0002-server-only-session-slice.md)         | The session handlers live in a server-only slice, kept there by a lint rule                 | accepted | 2026-12-04 |
| [0003](0003-socket-as-cache-hint.md)              | The socket is a cache hint: safe patches, batched invalidations, one batcher per tab        | accepted | 2026-12-04 |
| [0004](0004-infinite-queries-for-cursor-lists.md) | Cursor lists are RTK Query infinite queries, keyed by their filters, without `maxPages`     | accepted | 2026-12-04 |
| [0005](0005-browser-upload-via-xhr.md)            | The CSV goes from the browser straight to S3, with XMLHttpRequest for upload progress       | accepted | 2026-12-06 |
| [0006](0006-playwright-for-e2e.md)                | Playwright replaces Cypress: e2e in Chromium, Firefox and WebKit, axe in Chromium           | accepted | 2026-12-09 |
| [0007](0007-contract-checked-msw-answers.md)      | Every mocked Relay request and answer is checked against a committed OpenAPI snapshot       | accepted | 2026-12-09 |
| [0008](0008-host-on-vercel.md)                    | The dashboard is hosted on Vercel, its functions in Frankfurt beside the API                | accepted | 2026-12-16 |
| [0009](0009-visual-identity.md)                   | Relay's own identity: cobalt, an amber signal for moving work, Instrument Sans, flat panels | accepted | 2026-12-18 |
| [0010](0010-per-tab-record-of-product-sends.md)   | Products remember their sends per tab, in session storage, settled against Relay's job list | accepted | 2026-12-21 |
