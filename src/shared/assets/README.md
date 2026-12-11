# Shared assets

Static assets reusable across the app — icons and images with **no business
meaning**. Domain-specific imagery belongs to the slice that owns it.

## SVGs as React components

The `turbopack.rules` entry in `next.config.ts` runs every `*.svg` import
through `@svgr/webpack` (Turbopack builds both `npm run dev` and
`npm run build`), so an icon imports as a component:

```tsx
import Logo from '@/shared/assets/icons/logo.svg';

<Logo className="size-6" />;
```

A query doesn't change that: `logo.svg?url` is still a component, not a URL.
For a file URL (`<img src>`, `background-image`), put the file in `public/`
and use its path (`/icons/logo.svg`).

Type declarations for `*.svg` imports live in `@/shared/lib/svg.d.ts`.
Drop icons in `icons/` and raster images in `images/`.
