# Features layer

One user action each, with its form or confirmation, its model hook and its
copy: `sign-in`, `cancel-job`, `create-api-key`, `start-import`, … Names are
flat (`features/cancel-job`, never `features/jobs/cancel`).

- **May import from:** `entities`, `shared`.
- **Must not import from:** `app`, `_pages`, `widgets`, or another feature.
- **Segments:** `ui/` and `model/`, plus `api/`, `lib/` and `config/` as needed.
- **Public API:** import a feature only through `@/features/<slice>`.

`session-server` is the exception: the session route handlers, the only code
that runs on the Next server, with an ESLint guard that keeps client code out
(`docs/STRUCTURE.md` → Server code).

Scaffold one with `npm run g` → `feature`.
