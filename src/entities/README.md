# Entities layer

Relay's business objects: `job`, `pipeline`, `product`, `api-key`, `billing`,
`session`, `upload`. An entity owns its slice of the API (`api`: RTK Query
`injectEndpoints`), its types and hooks (`model`; for `job`, `pipeline` and
`product`, its reaction to socket events too) and its own UI (`ui`), such as the
job status badge.

- **May import from:** `shared`, and another entity only through its `@x` API.
- **Must not import from:** `app`, `_pages`, `widgets`, `features`.
- **Segments:** `api/`, `model/`, `ui/`, plus `lib/` and `config/` as needed.
- **Cross-imports:** a producer exposes a narrow `@x/<consumer>.ts`, imported as
  `@/entities/<producer>/@x/<consumer>`; its root barrel never re-exports `@x`.
- **Public API:** import an entity only through `@/entities/<slice>`.

Scaffold one with `npm run g` → `entity`. Rules: `docs/STRUCTURE.md`.
