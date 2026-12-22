---
routes:
  - /
page: overview
status: partial
---

# Overview

## Purpose

The first page a signed-in seller sees: what is moving through their catalogue right now and what
needs a look. Four figures (products in the store, AI products used this month, jobs running now
and jobs that failed for good, with a line saying they wait for a retry), the latest import with
enrichment drawn as a track, and the newest jobs. This doc also describes the frame every dashboard
page shares (the navigation, the connection badge and the user menu), since that frame has no page
of its own.

## Access

Signed-in users, whatever their role. A signed-out visitor who opens it, or any other dashboard
page, is sent to Sign in, and comes back to the page they asked for after signing in.

## User flows

### Follow the latest pipeline

- **Starts from:** the overview, "Latest pipeline".
- **Goal:** see how the latest import with enrichment is doing.
- **Steps:** read the track: **Import** splits into **AI enrichment** and **Images**, which meet at
  the **Summary**, each with its name and short status; the stage at work is amber. Beside the
  title, the pipeline's status; under it, when it started; once it has finished, how many products
  were imported, enriched and given images, and how many rows were invalid. Press **View pipeline**
  for everything else.
- **Result:** the track moves on its own while the pipeline runs; **View pipeline** opens the
  Pipeline page.
- **Next:** Pipeline.
- **Blocked when:** no pipeline runs and the latest one finished more than a week ago: one line
  says when it finished, with **View pipeline** and **Start an import**; none of the account's five
  newest imports has a pipeline: "No pipeline yet" and **Start an import**.

### Start an import

- **Starts from:** the overview: **New import** at the top right, or **Start an import** in "Latest
  pipeline" when nothing recent is there.
- **Goal:** upload a product catalog.
- **Steps:** press either button.
- **Result:** the New import page opens.
- **Next:** New import.
- **Blocked when:** —

### Look at recent jobs

- **Starts from:** the overview, "Recent activity".
- **Goal:** see what Relay ran last.
- **Steps:** read the 20 newest jobs; open one from its type, or its pipeline from **View
  pipeline**; press **View all jobs** for the full list.
- **Result:** the Job details, Pipeline or Jobs page opens.
- **Next:** Job details, Pipeline or Jobs.
- **Blocked when:** —

### Check the failed jobs

- **Starts from:** the overview, the "Failed jobs" figure.
- **Goal:** know whether anything failed for good, and retry it.
- **Steps:** read the count and the line under it; press the figure.
- **Result:** the Failed jobs page opens, where they can be retried.
- **Next:** Failed jobs.
- **Blocked when:** —

### See what is running

- **Starts from:** the overview, the "Jobs running now" figure.
- **Goal:** see which jobs are being worked on.
- **Steps:** read the count; press the figure.
- **Result:** the Jobs page opens, showing running jobs only.
- **Next:** Jobs.
- **Blocked when:** —

### Check the plan

- **Starts from:** the overview, the "AI products this month" figure.
- **Goal:** know how much of this month's AI allowance is used, and when it resets.
- **Steps:** read "{used} of {limit}" and the reset date; press the figure for the other limits,
  upgrading or managing the plan.
- **Result:** the Billing page opens.
- **Next:** Billing.
- **Blocked when:** the plan can't be loaded: the two plan figures read "—" ("Not available" to
  screen readers) until **Retry** brings them back.

### Browse the products

- **Starts from:** the overview, the "Products in the store" figure.
- **Goal:** see the catalog Relay built.
- **Steps:** read how many products the store holds against the plan's limit; press the figure.
- **Result:** the Products page opens.
- **Next:** Products.
- **Blocked when:** —

### Move between screens

- **Starts from:** any dashboard page.
- **Goal:** reach another screen.
- **Steps:** pick a screen's entry in the navigation; administrators also see All API keys,
  and a dashboard built with test jobs on also lists Playground. The entry for the screen being
  shown is highlighted, also on a page below it (a single job highlights Jobs). On a page below
  another (a job, a pipeline, Billing, API keys), the trail at the top of the page leads back up.
- **Result:** that screen opens.
- **Next:** —
- **Blocked when:** —

### Sign out of every device

- **Starts from:** the user menu (the email at the top right of every dashboard page).
- **Goal:** end the session here and everywhere else.
- **Steps:** open the menu, choose **Sign out (all devices)**. Under it the menu says "Ends your
  session here and on every other device. Other devices are signed out within 15 minutes."
- **Result:** this browser is signed out at once, every other tab of it too, and every other device
  can no longer renew its session.
- **Next:** Sign in.
- **Blocked when:** — (it always signs this browser out, even when nothing answers).

### Open the account

- **Starts from:** the user menu, or the Account entry in the navigation.
- **Goal:** see the account's details.
- **Steps:** choose **Account**.
- **Result:** the Account page opens.
- **Next:** Account.
- **Blocked when:** —

## What's on the page

Under the "Overview" heading, with "What is moving through your catalogue right now, and what
needs a look." and **New import** on the right, come:

- **Figures**: four in one panel, divided by lines (two by two on a narrow screen), each a link.
  **Products in the store** ("{n} of {limit}", the plan's name under it) leads to Products; **AI
  products this month** ("{n} of {limit}", "Resets on {date}" under it) to Billing; **Jobs running
  now** (with an amber dot while any run) to Jobs, showing running jobs only; **Failed jobs** (in
  red when there are any, with "They won’t run again until you retry them." under it, or "Nothing
  to retry.") to Failed jobs.
- **Latest pipeline**, while a pipeline runs or for a week after it finished: its status beside the
  title, "Started {time ago}" under it, **View pipeline**, and the four stages drawn as a track; once
  finished, its counts under the track. Otherwise a single line that invites a new import.
- **Recent activity**: the 20 newest jobs, with **View all jobs**.

Each part loads, fails and retries on its own, so one that can't load leaves the others working.
Everything on the page updates by itself while the live updates are connected. There are no charts
or trends: Relay doesn't provide them.

The browser tab reads "Overview · Relay".

### App shell

Every dashboard page sits in the same frame:

- **Skip to content** — the first thing the keyboard reaches; hidden until focused, it jumps past
  the navigation and the header to the page itself.
- **Navigation** — on the left: the Relay logo, which leads to the overview, then the entries in
  groups. First, with no label, Overview, Pipelines, Jobs and **Failed jobs**, which shows how many jobs failed
  for good (nothing when there are none). Then **Catalogue** (Products, Imports, New
  import), **Developers** (Playground, API keys), **Settings** (Billing, Account) and, for an account
  with the Admin role only, **Admin** (All API keys). **Playground** appears only in a dashboard
  built with test jobs on, never in production. On a screen too short for every entry, the entries
  scroll on their own under the logo. On a narrow screen (under 768 px) the navigation is a bar
  across the top: the logo and a **Menu** button, which shows the groups in a list below it; the
  list closes once an entry is chosen or the page changes.
- **Plan meter** — at the foot of the navigation (not on a narrow screen): the plan ("Free plan" or
  "Pro plan"), "{used} of {limit}" and a bar for "AI products this month", red once over the limit.
  It leads to Billing, and shows nothing until the plan has loaded.
- **Trail** — at the top left, on a page below another only: **Jobs** / Job on a job, **Imports** /
  Pipeline on a pipeline, and the navigation group then the page on Billing (Settings / Billing)
  and API keys (Developers / API keys). The parent is a link when it is a page of its own.
- **Connection badge** — at the top right, how the live updates are doing: **Live** with an amber
  dot, **Reconnecting…** with a grey one that pulses (still, when the system asks for less motion)
  or **Offline** in red. It shows nothing before the live updates have connected for the first
  time. When the header row doesn't fit (a phone, or a page zoomed in a lot), it wraps onto a second
  line rather than pushing the badge off the screen.
- **Theme toggle** — switches between the light and the dark look; screen readers hear it as "Dark
  theme", pressed or not.
- **User menu** — the first letter of the account's email in a circle, then the email (on a
  phone-sized screen only the letter, which screen readers still name with the email); when opened, the email again with the role (User or Admin),
  **Account**, and **Sign out (all devices)** with its explanation.
- **Sign-out warning** — at the top of the page area, above the page, only when a sign-out in this
  tab couldn't finish and the tab came back signed in (for example, reloaded once the dashboard's
  server was reachable again): "We couldn't finish signing you out on this device. Reconnect and
  sign out again.", or the warning about the other devices. It shows once: if Sign in already
  showed it, it doesn't show here, and the next visit doesn't show it again.
- **Page area** — every page starts the same way: its title, a line on what the page is for and,
  on the right, the page's main action (New import on Products and Imports). The content keeps to
  the left, at most 1,200 px wide, so a wide screen leaves its spare room on the right. Lists sit in
  a framed panel, their filters at its top and **Load more** at its foot.

## Fields, filters & statuses

| Name                     | Type   | Required    | Rules / meaning                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------ | ------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Started                  | Field  | Conditional | In "Latest pipeline": how long ago the pipeline started ("2 days ago"), the date and time on hover or focus                                                                                                                                                                                                                                                                       |
| Pipeline status          | Status | Conditional | Beside "Latest pipeline": Running, Completed, Completed with errors or Failed                                                                                                                                                                                                                                                                                                     |
| Track                    | Status | Conditional | The four stages, Import, then AI enrichment and Images side by side, then Summary, each with its state as on the Pipeline page: a batch stage that runs reads "{done} of {total} batches" ("{done} batches so far" while images are still being made), every other state its name. The stage at work and the line into it are amber. No buttons: retries are on the Pipeline page |
| Pipeline counts          | Field  | Conditional | Under the track once the pipeline has finished with its import done: Products imported, Invalid rows, Products enriched, Images processed                                                                                                                                                                                                                                         |
| Products in the store    | Field  | Always      | "{n} of {limit}": the store's products against the plan's limit, the limit in red past it; the plan's name ("Free plan" or "Pro plan") under it. A link to Products                                                                                                                                                                                                               |
| AI products this month   | Status | Always      | "{used} of {limit}": products sent to the AI model this month, of the plan's allowance, the limit in red past it (after a move to Free). "Resets on {date}": the 1st of next month, in UTC. A link to Billing                                                                                                                                                                     |
| Jobs running now         | Field  | Always      | How many jobs are running, up to "100+", with an amber dot while any are. A link to Jobs, showing running jobs only                                                                                                                                                                                                                                                               |
| Failed jobs              | Field  | Always      | How many jobs failed for good and wait in Failed jobs, exact, in red when there are any, with "They won’t run again until you retry them." under it ("It won’t run again until you retry it." for one, "Nothing to retry." for none). A link to Failed jobs                                                                                                                       |
| Recent activity          | Table  | Conditional | The 20 newest jobs of any type and status, newest first, with the same columns as the Jobs page: Type (a link to the job), Status, Progress, Attempts, Created, Pipeline (**View pipeline**). No **Load more**: **View all jobs** opens the full list                                                                                                                             |
| Connection: Live         | Status | —           | Live updates are connected: lists and pages change on their own as jobs move                                                                                                                                                                                                                                                                                                      |
| Connection: Reconnecting | Status | —           | The connection dropped after having worked, and the dashboard is trying again. Pages stay as they were until it is back                                                                                                                                                                                                                                                           |
| Connection: Offline      | Status | —           | The browser is offline, or reconnecting has failed for 30 seconds. Pages don't update on their own until it is back                                                                                                                                                                                                                                                               |
| Connection: (nothing)    | Status | —           | Live updates haven't connected yet, or aren't running                                                                                                                                                                                                                                                                                                                             |
| Role                     | Status | —           | User or Admin, as the account had it when this browser last renewed its session (at most 15 minutes ago)                                                                                                                                                                                                                                                                          |
| Navigation entry         | —      | —           | Highlighted when its screen, or a page below it, is shown. When two entries fit (API keys under Account), the closer one is lit                                                                                                                                                                                                                                                   |
| Failed jobs (navigation) | Status | Conditional | Beside the Failed jobs entry: how many jobs failed for good, exact. Not shown when there are none                                                                                                                                                                                                                                                                                 |
| Plan meter               | Status | Conditional | At the foot of the navigation: "Free plan" or "Pro plan", "{used} of {limit}" and a bar for AI products this month, red once over the limit. A link to Billing; not on a narrow screen                                                                                                                                                                                            |

## States & messages

Each part has its own states; one part's error or loading never hides another.

| State                                    | When                                                                                                                                                       | What the user sees                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading (figures)                        | the overview opens, until each figure is known                                                                                                             | under each label, a placeholder for its figure and for the line under the two plan figures (two lines for the reset date on a phone, where it wraps); the "Failed jobs" figure keeps room for its line from the start; screen readers hear "Loading figures…"                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Loading (pipeline)                       | the overview opens, until the latest pipeline is known                                                                                                     | placeholders shaped like a finished pipeline: its status, the track's labels and line, and its four counts, left out once its import is known not to have succeeded; screen readers hear "Loading the latest pipeline…"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Loading (activity)                       | the overview opens, until the jobs arrive                                                                                                                  | placeholder rows in "Recent activity"; screen readers hear "Loading jobs…"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Empty (pipeline)                         | none of the five newest imports has a pipeline                                                                                                             | one line: "No pipeline yet. Import a catalogue with “Import and enrich” and follow its stages here." and **Start an import**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Not recent (pipeline)                    | no pipeline runs and the latest one finished more than a week ago                                                                                          | one line: "No pipeline is running. The last one finished {time ago}." with **View pipeline** and **Start an import**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| No failed jobs                           | no job has failed for good                                                                                                                                 | the "Failed jobs" figure reads 0, in ink, with "Nothing to retry." under it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Empty (activity)                         | the account has no jobs                                                                                                                                    | "No jobs yet" — "Your newest jobs show up here as they run."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Error (figures)                          | a figure can't be loaded and none was shown yet                                                                                                            | that figure reads "—" ("Not available" to screen readers); under the figures, "Couldn’t load every figure." with the error: "Something went wrong. Please try again.", "Can't reach Relay. Check your connection." or "Too many requests — try again in {N} s." ("… in {M} min." for 2 minutes or more; counting down, and **Retry** can't be pressed until it ends; then, or when no wait is given, "Too many requests — try again shortly."), "Reference: {reference}" with a copy button when Relay gave one, and **Retry**, which asks again for every figure missing. While a missing figure is asked again, it keeps "—" and the error stays as it is, so screen readers don't hear it again until it changes |
| Error after loading (figures)            | a figure already shown, a count of 0 included, can't be refreshed                                                                                          | the figure keeps its value, with no error                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Error (pipeline, activity)               | that part's data can't be loaded                                                                                                                           | in that part only: the same messages, reference and **Retry**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Error after loading (pipeline, activity) | a part that already shows its data can't refresh it                                                                                                        | the data stays, with the error and **Retry** under it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Loading                                  | any dashboard page opens or is reloaded, until the session is known                                                                                        | "Loading..." with a spinner over the whole page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Error                                    | the page opens and Relay, or the dashboard's own server, doesn't answer                                                                                    | a full page headed "Can't reach Relay" (the tab reads the same): "Can't reach Relay. Check your connection." with a **Retry** button, which tries again and, if that fails too, comes back with focus on **Retry**; never the Sign in page                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Signed out                               | no session, or it has ended                                                                                                                                | "Loading..." briefly, then Sign in; after signing in, back to the page that was asked for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Signing out                              | from choosing **Sign out (all devices)** until it is done: at most 35 s, after any session renewal or sign-out already running in another tab has finished | the menu stays open and the entry reads "Signing out…", disabled, as does every other sign-out button in the tab; screen readers hear "Signing out…" once; then Sign in                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Sign-out not finished                    | this browser signed out, but the dashboard's own server didn't confirm it                                                                                  | Sign in, with "We couldn't finish signing you out on this device. Reconnect and sign out again." If a reload signs the tab back in, the same warning shows above the dashboard page instead. Once either way                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Other devices not signed out             | this browser signed out, but Relay didn't confirm that the other devices were                                                                              | Sign in, with "You're signed out here, but we couldn't sign out your other devices. Sign in and sign out again to end them." Once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Signed out elsewhere                     | the user signed out in another tab of this browser                                                                                                         | Sign in, with no message                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Session ended                            | the session could no longer be renewed (expired, or signed out on another device)                                                                          | Sign in, with "Your session has ended. Please sign in again."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Retry** in a part loads that part again. The figures ("At a glance"), "Latest pipeline" and
"Recent activity" are announced to screen readers by their names; the track as "Pipeline stages"
and the activity table as "Jobs". A change of the pipeline's status is read out once, politely
("Pipeline status: Completed").

## Known limitations

- Relay has no statistics, so the overview never shows jobs in the last 24 hours, a success rate,
  average durations, AI spend, trends, a throughput chart or queue depth. That is why the page is
  `partial`.
- "Latest pipeline" is the newest one among the account's five newest imports, not a read of
  Relay's list of pipelines: after five imports with **Import only** in a row, it says "No pipeline
  yet" even though an older pipeline exists. Its page is still reachable from that import's job.
- The running count stops at 100: past that it reads "100+". The failed count is exact; the
  Failed jobs page has it by reason.
- "Jobs running now" counts running jobs only, not those waiting their turn: Relay lists jobs by one
  status at a time.
- Recent activity shows the 20 newest jobs only; older ones are on the Jobs page.
- After a reload, each part loads once and then once more when the live updates connect, since
  anything that changed in between would otherwise be missed.
- Signing out reaches other devices within 15 minutes, not at once: a device that already has a
  session keeps it until it would next renew it.
- If Relay is down while signing out, this browser is still signed out, but other devices are not.
  Sign in says so; signing in and out again once Relay answers ends them.
- If the dashboard's own server can't be reached, or fails, while signing out, a reload once it is
  back signs the user in again. A warning says so, on Sign in or at the top of the dashboard after
  that reload; signing out again fixes it.
- A role changed in Relay shows here, and in what the navigation offers, only after the next
  renewal (within 15 minutes).

## For developers

- **Code:** `src/_pages/overview`: `StatStrip` (`useOverviewFigures` in `model`: `useGetBilling`
  with `allowanceView` from `src/entities/billing`, `useJobs({ status: 'RUNNING' }, { limit: 100 })`
  counted with `formatCappedCount`, and `useDeadLetterCounts()`'s `total`; `failedJobsNote` in
  `lib`), `LatestPipeline` (`useCurrentPipeline` from `src/features/find-current-pipeline`,
  `RelayTrack` and `RelayTrackSkeleton` from `src/widgets/pipeline-stages`, `isPipelineRecent` and
  `pipelineFacts` in `lib`) and
  `RecentActivity` (`JobsTable` from `src/widgets/jobs-table`, `limit: 20`,
  `showLoadMore={false}`). Copy, the count limit and the one-week window are in `config`. Route
  file `app/(dashboard)/page.tsx`; `app/(dashboard)/layout.tsx` wraps every dashboard route in
  `RequireSession` (`src/app/providers`) and `AppShell` (`src/widgets/app-shell`).
- **Data:** a first load sends six GETs, each on its route's 300-a-minute budget every tab shares:
  `GET /jobs?type=import.csv&limit=5` (the lookup), then `GET /pipelines/:id` (skipped when no
  import has a pipeline), `GET /jobs?limit=20`, `GET /jobs?status=RUNNING&limit=100`,
  `GET /jobs/dead-letters/counts` (one cached request for the figure, the sidebar's count and
  an unfiltered Failed jobs page) and `GET /billing` (shared with the sidebar's plan meter). `GET /billing` is read
  on every mount, never from the cache alone, and again when an import or AI batch succeeds (R10)
  and on every socket `connect`. The import job the track reads is the one the lookup followed
  (`useCurrentPipeline`'s `importJob`), so it costs no request of its own. No polling: the realtime
  provider invalidates tags. Every `{Job,'LIST'}` invalidation refetches the three job lists once
  each, and `{Job,'DEAD_LETTERS'}` the failed count, only when a job joins or leaves the dead
  letters (R5); R8 refetches the pipeline while it runs, and every socket `connect` (the first one
  after a reload too) refetches all of them once
  ([`docs/specs/realtime.md`](../specs/realtime.md) §1). A first read of the pipeline that job
  events overtook, and that is still unfinished, is read again, up to 3 times
  ([`realtime.md`](../specs/realtime.md#what-an-answer-or-a-first-read-can-miss)). A remount
  within a minute reads the cache.
- **App shell:** `AppNav` reads `NAV_GROUPS` in `config/nav-items.ts` (`ROUTING_PATH`, and
  `PAGE_TITLES` for the labels, the same names the route files' `metadata.title` and the user menu's
  Account entry use; each group is a `ul` named by its label), filters entries by `roles` against
  the viewer's role, drops the `testJobTypesOnly` one (Playground) unless `TEST_JOB_TYPES_ENABLED`
  and any group left empty (`visibleNavGroups`), and marks the active one with
  `aria-current` (`page` on its own route, `true` below it; the longest matching `href` wins). Below
  `md` its **Menu** button (inside the `nav` landmark, `aria-expanded`/`aria-controls`) shows or
  hides the list; the open state holds the path it was opened on, so a link click or any change of
  path closes it. From `md` up the button is hidden, the list always shows, and it scrolls inside
  the sticky aside (`min-h-0 flex-1 overflow-y-auto`) under the logo row. The Failed jobs count
  (`useFailedJobsCount`) reads the same unfiltered `useDeadLetterCounts()` as the overview's failed
  figure, so they share one cached request. `PlanMeter` reads `useGetBilling` and renders nothing
  until it has an answer. `Breadcrumbs` reads `breadcrumbsFor(pathname, NAV_GROUPS)`: a job and a
  pipeline have fixed parents (`config/breadcrumbs.ts`: Jobs and Pipelines), a page one level under `/settings` takes its nav group's label, anything else
  has no trail. `ConnectionBadge` reads
  `selectSocketStatus` inside a `role="status"` region that stays mounted while empty. `UserMenu`
  reads `selectViewer` and signs out with `useSignOut` from `src/features/sign-out`, the same hook
  as `SignOutButton` (the account page). The hook's in-flight flag is module-level, read through
  `useSyncExternalStore`: one sign-out per tab, and every control shows "Signing out…" while it
  runs. `AppShell` renders `SignOutAnnouncer` outside the header: a `StatusAnnouncer` that reads
  "Signing out…" for any sign-out control in the tab, since a control's own renamed label isn't
  read out. `StatusAnnouncer` carries `aria-live` as well as `role="status"`, because Radix's modal
  menu `aria-hidden`s everything but `[aria-live]` while it is open. `AppShell` also renders
  `IncompleteSignOutNotice` in a `Container` between the header and the page; with nothing pending
  it renders nothing.
- **Shell data:** the shell reads the session and socket-status slices. Sign-out: `useEndSession`
  (`src/entities/session`) → `POST /api/session/logout`, then `router.replace('/login')`. When it
  resolves `{ cookieCleared: false }` ("We couldn't finish signing you out on this device…") or
  `{ cookieCleared: true, revoked: false }` ("…we couldn't sign out your other devices…"), the kind
  alone is kept in `sessionStorage` (this tab only, never the URL or the store), so it survives the
  full page load Next falls back to when its server is down. `IncompleteSignOutNotice`, on
  `/login` and in the shell, shows it: the first to mount takes it, once.
- **Spec:** [`docs/specs/pipeline.md`](../specs/pipeline.md) (the stages and the track);
  [`docs/specs/billing.md`](../specs/billing.md) (the plan, its limits and usage);
  [`docs/specs/realtime.md`](../specs/realtime.md) (what refetches live, the badge);
  [`docs/specs/session.md`](../specs/session.md) — §3 Start-up, §7 Sign out, §9 Guarding routes,
  Copy.
- **Gotchas:**
  - The figures show an error only for a figure they can't show: a figure already shown keeps its
    value after a failed refresh (a count of 0 too: the running list's `hasData`, or the failed
    counts' answer, tells it from one never read), like the sidebar's plan meter. A figure never
    read stays missing while it is asked again, so its `role="alert"` row stays mounted instead of
    being read out on every refetch. Their one **Retry** asks again for every missing figure, so it
    waits out the longest Retry-After among them.
  - "Latest pipeline" is one `section` whose contents swap between the placeholder, the track and
    the one-line invitation, so its name and a focus rescued by **Retry** hold. The pipeline and
    activity parts show their data and their error together after a failed refresh, and the error
    alone only when they have nothing to show.
  - Nothing arrives above the figures, and their placeholders are as tall as what replaces them:
    the "Failed jobs" figure holds, invisibly, the room of its longest line from the start, and the
    reset date's placeholder is two lines on a phone, where the date wraps. So the figures never
    move on a cold load, with failed jobs or without. The pipeline's placeholder is as tall as a
    finished pipeline, its counts left out when the import is known not to have succeeded. What
    still moves the content below it: an account with no recent pipeline (the one line is
    shorter), and a pipeline whose import succeeded but which still runs (no counts until it
    finishes).
  - A new screen adds its entry with one line in `config/nav-items.ts` (`roles: ['ADMIN']` for an
    admin screen, `testJobTypesOnly: true` for one that needs test jobs).
  - On sign-out `RequireSession` sees the status change and sends the user to `/login?next=…`
    while the sign-out control sends them to `/login`; either way they land on Sign in.
  - The loader and "Can't reach Relay" come from `SessionGate` in `src/app/providers`, which never
    renders a page on the server.
