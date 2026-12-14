# Widgets layer

Blocks built from features, entities and shared UI and used by more than one
page: `app-shell` (the signed-in layout), `jobs-table`, `dead-letters-table`,
`pipeline-stages`.

- **May import from:** `features`, `entities`, `shared`.
- **Must not import from:** `app`, `_pages`, or another widget.
- **Segments:** `ui/`, plus `model/`, `api/`, `lib/` and `config/` as needed.
- **Public API:** import a widget only through `@/widgets/<slice>`.

Keep a block in its page until a second page needs it, then move it here.
`app-shell` is the exception: the dashboard layout (`app/(dashboard)/layout.tsx`)
uses it rather than a page.

Scaffold one with `npm run g` → `widget`.
