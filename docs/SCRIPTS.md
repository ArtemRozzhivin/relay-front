# NPM Scripts Reference

## Development

```bash
npm run dev          # Start dev server with Turbopack on http://localhost:3001
npm run dev:https    # The same, over HTTPS with a self-signed certificate
npm run build        # Production build
npm run analyze      # Bundle analyzer, served on http://localhost:4000
npm run start        # Start production server on http://localhost:3001
```

**Port 3001, this machine only.** The Relay API holds port 3000, so `dev`, `dev:https` and
`start` pass `-p 3001`. They also pass `-H 127.0.0.1`: Next listens on every interface by
default, which would put the dev server, and its dev-only endpoints, on your network. To open it
from another device on purpose, override it: `npm run dev -- -H 0.0.0.0` (the last `-H` wins).

Start the API and its worker first, in `../relay-api`
([`docs/relay/README.md`](relay/README.md#run-both-locally)), and set
`NEXT_PUBLIC_API_URL` in `.env.local` (copied from `.env.example`). Docker
Compose reads `.env` instead.

**Bundle analysis.** `analyze` runs `next experimental-analyze`, Turbopack's
analyzer: it compiles the app as a production build would, without writing one,
and serves a view of each route's client and server modules, their sizes and
the import chain that pulled each one in. `npm run analyze -- --output` writes
the same report to `.next/diagnostics/analyze` instead of serving it; copy that
folder away to compare two runs. Like `build`, it needs `NEXT_PUBLIC_API_URL`.

---

## Before Commit (Manual)

Run these commands before committing to ensure code quality:

```bash
npm run format       # Format with Prettier
npm run lint:fix     # Auto-fix ESLint issues
```

**Quick fix everything:**

```bash
npm run format && npm run lint:fix
```

**Note:** Git hooks will automatically run these on staged files, but you can run them manually anytime.

---

## The Gate: `npm run verify`

```bash
npm run verify       # format:check → lint → lint:fsd → type-check → test → build
```

One script runs every check, in that order, and stops at the first failure. It is what CLAUDE.md
calls done, what the pre-push hook runs and what CI runs. The build validates
`NEXT_PUBLIC_API_URL` and reads it from `.env.local`; with none (a fresh worktree), set it inline:
`NEXT_PUBLIC_API_URL=http://localhost:3000 npm run verify`.

---

## Code Quality Commands

### Formatting (Prettier)

```bash
npm run format              # Format every file Prettier can parse, configs and .mjs/.mts included
npm run format:check        # The same files, checked without changes (part of verify)
npm run format:staged       # lint-staged on the staged files (the pre-commit hook runs it)
```

`.prettierignore` skips `plop/templates/`: Prettier reads `.hbs` as Glimmer HTML and would
break the TypeScript inside, so the generator templates are formatted by hand.

### Linting (ESLint)

```bash
npm run lint         # ESLint, including FSD import boundaries
npm run lint:fix     # Auto-fix ESLint issues
```

### FSD Architecture (Steiger)

```bash
npm run lint:fsd     # Feature-Sliced Design structural checks
```

### Scaffolding (plop)

```bash
npm run g            # Generate an FSD slice, a hook, an @x API, an endpoint or a test
npm run plop         # The same generator under its own name
```

### Type Checking (TypeScript)

```bash
npm run type-check   # Run TypeScript compiler (no emit)
```

---

## Testing

### Unit Tests (Vitest)

```bash
npm run test             # Run all unit tests once
npm run test:watch       # Run tests in watch mode
npm run test:ui          # Open Vitest UI
npm run test:coverage    # Generate coverage report
npm run contract:update  # Refresh the snapshot of Relay's OpenAPI document
```

The unit tests check every Relay request MSW answers, and every mocked answer, against
`src/shared/api/msw/relay-openapi.json` ([PATTERNS.md](PATTERNS.md#tests)).
`contract:update` fetches it from the running API at
`${RELAY_API_URL:-http://localhost:3000}/docs/openapi.json`: run it when Relay's routes, requests or
answers change, then commit the snapshot.

### E2E Tests (Playwright)

```bash
npm run e2e              # Every journey in Chromium, Firefox and WebKit (axe in Chromium), headless
npm run e2e:ui           # Playwright's UI mode: pick, watch and debug tests
npm run e2e:report       # Open the HTML report of the last run (traces of failed tests)
```

They run against the real stack (the API with `RATE_LIMITS=false`, its worker with
`LLM_PROVIDER=fake`, and the dashboard on 3001 with `NEXT_PUBLIC_TEST_JOB_TYPES=true` in
`.env.local`: restart `npm run dev` after changing it). Playwright reads `.env.local` as Next does,
reuses a dashboard already on 3001 and otherwise starts `npm run dev` itself.
Browsers once per machine: `npx playwright install chromium firefox webkit`. In CI, `.github/workflows/e2e.yml` starts that
stack with `e2e/stack/stack.sh up` (relay-api's images, Postgres, Redis, an S3 store) and runs
the whole suite. Setup, the `E2E_*` switches, CI and how to read a report: README → End-to-end
tests.

---

## Maintenance

```bash
npm run clean            # Clean .next and cache
npm run clean:all        # Remove node_modules and builds
npm run reinstall        # Full cleanup + reinstall dependencies
npm run prepare          # Husky: points Git at .husky/ (npm install and npm ci run it)
```

---

## Git Hooks (Automatic)

Husky installs them: `npm install` runs `prepare`, which sets `core.hooksPath` to `.husky/_`. If
`git config core.hooksPath` prints anything else (say, after `npm install --ignore-scripts`), run
`npm run prepare`. Husky runs each hook with `sh -e`, so the first failing command stops it.

### Pre-commit Hook

**Runs automatically on commit**

- `lint-staged` (Prettier + ESLint) on **staged files only** (fast!)
- `type-check` on the project

### Commit-msg Hook

**Runs automatically on commit** — enforces [Conventional Commits](https://www.conventionalcommits.org) via commitlint:

```bash
git commit -m "feat: add product entity"   # ✅
git commit -m "updated stuff"               # ❌ rejected
```

### Pre-push Hook

**Runs automatically on push** — the full gate, `npm run verify`:

```
format:check → lint → lint:fsd (Steiger) → type-check → test → build
```

### Skip Hooks (Use Carefully!)

```bash
git commit --no-verify -m "chore: work in progress"
git push --no-verify
```

**⚠️ Warning:** Only skip hooks when necessary (e.g., WIP commits, hotfixes). Skipping them only
moves the failure to the pull request: CI runs `npm run verify` and commitlint over every commit
the PR adds, so even a skipped commit needs a Conventional Commits message.

---

## Quick Reference Table

| Command              | When to Use                                                 | Duration |
| -------------------- | ----------------------------------------------------------- | -------- |
| `npm run format`     | Before commit, anytime                                      | ~2-5s    |
| `npm run lint:fix`   | Before commit                                               | ~3-5s    |
| `npm run type-check` | Before push                                                 | ~10-20s  |
| `npm run test`       | Before push, after changes                                  | ~5-15s   |
| `npm run build`      | Before push (hook), CI                                      | ~30-60s  |
| `npm run verify`     | Before push (hook), CI                                      | ~3-6min  |
| `npm run e2e`        | Against the running API; CI runs it on every PR (`e2e.yml`) | ~2min    |

---

## Recommended Workflows

### Daily Development

```bash
# 1. Start the Relay API and worker (in ../relay-api), then the dev server
npm run dev          # on port 3001 (see Development above)

# 2. Make changes...

# 3. Before commit (optional, hooks will do this)
npm run format

# 4. Commit (hooks run automatically)
git add .
git commit -m "feat: new feature"

# 5. Before push (optional: the hook runs it anyway)
npm run verify

# 6. Push (the pre-push hook runs the full gate, build included)
git push
```

### After Merge/Pull

```bash
npm install              # Update dependencies
npm run type-check       # Ensure types are valid
```

### CI/CD Pipeline

```bash
npm ci                   # Clean install
npm run verify           # format:check, lint, lint:fsd, type-check, test, build
```

That is `.github/workflows/ci.yml` on every pull request and push to `main`, on the Node version
in `.nvmrc` (24, the API's; `package.json` `engines` asks for it too). On a pull request it also
runs commitlint over every commit the PR adds, so a commit made with `--no-verify` is caught.
`.github/workflows/e2e.yml` runs the e2e suite on the same events and on demand, against a Relay
stack it starts (README → End-to-end tests → In CI).

```bash
npm run e2e              # E2E, by hand against the running API (RATE_LIMITS=false)
```
