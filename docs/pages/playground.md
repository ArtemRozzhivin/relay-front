---
routes:
  - /playground
page: playground
status: real
---

# Playground

## Purpose

Lets anyone with an account start two kinds of test job — a mock job that sleeps and can fail on
purpose, and a fake charge — to see how Relay retries, reports progress, cancels, and runs a
request exactly once. Useful in a demo; it isn't part of the store catalog story.

## Access

Any signed-in user, whatever their role, from **Playground** in the navigation (under
Developers, before API keys). Each person's test jobs are their own. Signed-out visitors are sent to Sign in, and come
back here afterwards.

The page exists only in a dashboard built with test jobs on, as it is for local runs, tests and
demos. A production dashboard is built with them off, because sellers never need test jobs: there
the navigation has no **Playground**, and its address shows [Page not found](not-found.md)
instead, with the browser tab reading "Page not found · Relay" (though the address still answers as
an ordinary page, not as a missing one). Relay itself must have test jobs on as well, or it refuses
both kinds.

## User flows

### Start a mock job

- **Starts from:** the "Mock job" card.
- **Goal:** watch a job run, fail and retry, report progress, or be cancelled.
- **Steps:** change Duration, Steps, Failure rate or Max attempts if you like (they start at 5000
  ms, 10 steps, 0 and 5) → **Submit mock job**.
- **Result:** "Job submitted." under the form, with the job's status (Waiting, Running, Retrying,
  Done, Failed…) and its progress, both following the job live, and **Open the job**.
- **Next:** **Open the job** to see how many attempts it has had and its latest error, and to
  cancel it; or submit another.
- **Blocked when:** a value is out of range (the field says so and nothing is sent); more than 60
  job requests in a minute from this account (the wait shows and counts down). Every `POST /jobs`
  counts: submits and resends here, refused ones, and imports started elsewhere, in any tab.

### Start a charge

- **Starts from:** the "Charge" card.
- **Goal:** see a payment recorded exactly once, even when a worker dies halfway.
- **Steps:** type a Reference (an order number, say); change Amount, Delay or Max attempts if you
  like → **Submit charge**.
- **Result:** as for a mock job. If the job ends Done after a retry that found the payment already
  made, "Charged exactly once: a retry found this payment already made, so Relay didn't charge it
  again." is highlighted.
- **Next:** **Open the job**; with a long Delay, try cancelling it there after the payment went
  through.
- **Blocked when:** as for a mock job.

### Send the same request again

- **Starts from:** **Send the same request again**, under a submitted job.
- **Goal:** see that Relay never starts the same request twice.
- **Steps:** read the hint under it ("It carries the same Idempotency-Key, so Relay answers with
  this job instead of starting another.") → press it ("Sending…" while it runs; it keeps focus,
  ignores presses, and screen readers hear "Sending…").
- **Result:** Relay answers with the same job instead of a new one: "Relay already had this
  request; here is the same job." is highlighted, and **Open the job** still leads to that job.
- **Next:** —
- **Blocked when:** another request from this card is on its way; the wait after too many job
  requests.

### Try again after no answer

- **Starts from:** a submit that got no answer (connection lost, or a server failure).
- **Goal:** start the job without starting it twice.
- **Steps:** read the message → press the submit button again without changing the values. This
  works after a reload too, in the same tab: type the same values again.
- **Result:** the job, or, if Relay had received the first try, that same job with "Relay already
  had this request; here is the same job."
- **Next:** —
- **Blocked when:** — (changing a value first makes it a new request, which may start a second
  job if the first try did reach Relay).

## What's on the page

The title "Playground", with "Start test jobs to watch retries, progress and cancelling. Relay
accepts up to 60 job requests a minute from your account, resends and refused ones included." Below
it, a note: **Test jobs share
the queue with real work** — "Mock jobs and charges wait in the same queue, for the same workers,
as imports, image batches and pipeline summaries. While a long test job runs it holds a worker, so
real work may start later." Then two cards side by side (stacked on narrow screens): **Mock job**
and **Charge**, each with its form, its submit button and, once something was submitted, the
result under the form.

The browser tab reads "Playground · Relay".

## Fields, filters & statuses

| Name            | Type   | Required | Rules / meaning                                                                                                                                                                                                      |
| --------------- | ------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duration (ms)   | Field  | Always   | Mock job. A whole number from 0 to 60,000; starts at 5000. "Enter a whole number of milliseconds from 0 to 60,000."                                                                                                  |
| Steps           | Field  | Always   | Mock job. A whole number from 1 to 100; starts at 10. The sleep is split into this many steps, each reported as progress. "Enter a whole number of steps from 1 to 100."                                             |
| Failure rate    | Field  | Always   | Mock job. A number from 0 (never) to 1 (always), decimals allowed ("0,3" reads as 0.3, for comma-decimal keypads); starts at 0. The chance each attempt fails on purpose. "Enter a number from 0 to 1, such as 0.3." |
| Amount (cents)  | Field  | Always   | Charge. A whole number of cents above 0; starts at 1999. "Enter a whole number of cents above 0."                                                                                                                    |
| Reference       | Field  | Always   | Charge. Marked "(required)", and empty at first, with no sample value in it. Spaces around it are dropped; 1–200 characters. "Enter a reference." / "Use 200 characters or fewer."                                   |
| Delay (ms)      | Field  | Always   | Charge. How long it keeps running after the payment is recorded: a whole number from 0 to 60,000; starts at 0. "Enter a whole number of milliseconds from 0 to 60,000."                                              |
| Max attempts    | Field  | Always   | Both cards. How many times Relay tries before the job counts as failed: a whole number from 1 to 20; starts at 5. "Enter a whole number of attempts from 1 to 20."                                                   |
| Status (result) | Status | —        | The submitted job's status, live: **Waiting**, **Retrying**, **Running**, **Stopping…**, **Done**, **Failed** or **Cancelled**, as on the job's own page.                                                            |

## States & messages

| State                      | When                                                                                         | What the user sees                                                                                                                                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Submitting                 | A submit is on its way                                                                       | The button reads "Submitting…", looks disabled and ignores presses; a second click, or Enter held down, starts nothing. The card's previous result stays, dimmed, until the new job replaces it; if this submit fails, it goes  |
| Field errors               | A value is out of range                                                                      | The message under each field; nothing is sent                                                                                                                                                                                   |
| Field errors from Relay    | Relay refuses a value the form let through                                                   | Relay's message under the field; one it can't place shows above the button; "Some fields aren't valid." when Relay names no field                                                                                               |
| Success                    | A job was started                                                                            | "Job submitted.", the job's type and live status and progress, **Open the job** ("Its page shows how many attempts it has had and its latest error, and lets you cancel it."), **Send the same request again**                  |
| Same job                   | Relay had already received this request                                                      | "Relay already had this request; here is the same job." highlighted, with that job                                                                                                                                              |
| Charged exactly once       | A charge ended Done after a retry found the payment already made                             | "Charged exactly once: a retry found this payment already made, so Relay didn't charge it again." highlighted                                                                                                                   |
| Too many requests, waiting | More than 60 job requests in a minute, from any tab; resends, refused ones and imports count | "Too many requests — try again in {n} s." in both cards, counting down; both submit buttons and **Send the same request again** look disabled and ignore presses until it ends                                                  |
| Wait over                  | The countdown ends                                                                           | The message goes; a screen reader hears "You can try again now." once, for both cards                                                                                                                                           |
| Too many requests, no wait | Relay refuses without saying how long to wait                                                | "Too many requests — try again shortly."; the button stays usable                                                                                                                                                               |
| No answer                  | The connection failed, or Relay failed on its side                                           | "Can't reach Relay. Check your connection." (or "Something went wrong. Reference: {reference}"), then "Relay may have received it anyway. Submit the same values again: if it did, you'll get that job back, not a second one." |
| Resend failed              | **Send the same request again** got no answer, or was refused                                | The plain error above the submit button, without "Relay may have received it anyway…": resending the same request is always safe. The job's result stays                                                                        |
| Request mix-up             | Relay saw the same request id with other values                                              | "Something went wrong. Please try again."; the next submit is a fresh request                                                                                                                                                   |
| Unexpected failure         | Anything else                                                                                | "Something went wrong. Reference: {reference}"                                                                                                                                                                                  |

Screen readers hear each answer once, politely, from a region the card keeps: "Job submitted." or
"Relay already had this request; here is the same job.", even when it repeats the last one, and
"Charged exactly once: …" when that highlight appears later. A change of the submitted job's
status is read out once ("Job status: Done"); progress updates aren't. Each card is one landmark,
named by its title. To screen readers, **Open the job** and **Send the same request again** also
name the job's type ("Open the job (Mock job)"), so the two cards' results can be told apart.

## Known limitations

- A mock job's failures are random: with a failure rate between 0 and 1, how many attempts fail
  differs from run to run.
- The exactly-once highlight on a charge shows only when a worker really died halfway through it;
  the playground can't make that happen.
- Leaving or reloading the page clears the results; the jobs themselves stay, in Jobs. A submit
  that got no answer is remembered in the tab until one with the same values gets an answer, so
  the same values after a reload still bring back that job instead of starting a second one.
- Test jobs show in Jobs and Failed jobs beside real work, and nothing marks them as tests apart
  from their type (Mock job, Charge). Where test jobs are off, those made earlier still show there,
  but the Type filters no longer offer Mock job or Charge.
- The dashboard's switch and Relay's are set apart: a dashboard with test jobs on, beside a Relay
  with them off, shows the page, and Relay refuses every submit, its message about the job's type
  showing above the button.

## For developers

- **Code:** `src/_pages/playground` — `PlaygroundPage` (a server component) with the shared-queue
  note, composing `SubmitTestJob` from `features/submit-test-job`: one `MockJobForm` and one
  `ChargeJobForm`. Both run `useTestJobForm` (react-hook-form + Zod over `useTestJobSubmission`)
  with their own schema, defaults, server-field map and request (`model/test-job-forms.ts`,
  `model/submit-test-job.schema.ts`), render their fields with `TestJobFields`, and sit in a
  `TestJobCard`, with `SubmittedTestJob` for the result. Route file:
  `app/(dashboard)/playground/page.tsx`. Nav entry: `src/widgets/app-shell/config/nav-items.ts`.
- **Flag:** `NEXT_PUBLIC_TEST_JOB_TYPES` (`"true"` or `"false"`, default `false`), read once in
  `src/shared/config/env.ts` and exposed as `TEST_JOB_TYPES_ENABLED`. Off, the route file calls
  `notFound()` (shown inside the dashboard layout by `app/(dashboard)/not-found.tsx`) and titles
  itself `PAGE_TITLES.NOT_FOUND` (the 404 answers `200`: see
  [not-found.md](not-found.md#for-developers)), the nav entry (`testJobTypesOnly`) is filtered out
  by `visibleNavItems`, and `pickableJobTypes()` (`src/entities/job`) drops `MOCK` and `CHARGE`
  from the Jobs and Failed jobs filters. It is built into the bundle, so it is set before
  `next build`. The API's own switch is `TEST_JOB_TYPES` (off by default): without it,
  `POST /jobs` answers `400 VALIDATION_FAILED` for both types. Vitest runs with the flag on
  (`vitest.config.mts`); tests of the off state mock `TEST_JOB_TYPES_ENABLED`.
- **Data:** `POST /jobs` through `useSubmitJob` (`entities/job`), which invalidates `{Job,'LIST'}`
  and upserts `getJob` from the answer, or from a newer `job.updated` that landed before it. The
  result reads the job with `useJob(id)`: the upserted entry, so no `GET`, then kept current by
  `job.updated` from the socket, which reads the job once as it starts and once as it ends (R6:
  the event lacks its times). The submit itself reads it only when events may have been missed
  while it was out ([`realtime.md`](../specs/realtime.md#an-event-before-the-answer)): an early
  event's times are read only for a view that shows them, such as the job's page.
- **Spec:** [`docs/specs/job-actions.md`](../specs/job-actions.md) — cancelling a mock job or a
  charge (safe points, a charge whose payment went through).
- **Gotchas:**
  - One `Idempotency-Key` per submit (`useIdempotencyKey`). After a failure the key is kept with
    the request it was sent with: a submit with the same values reuses it, different values get a
    new one, so the key never goes out with another body (`422 IDEMPOTENCY_KEY_REUSED`). It is
    dropped after success and after `IDEMPOTENCY_KEY_REUSED`. Until then, the card's
    `{ request, key }` is also kept in `sessionStorage` (`relay.test-job-intent.<type>`,
    `lib/kept-intent.ts`), written before the `POST`, so a reload, or a reload during the request,
    followed by the same values still sends that key; without storage (private mode, a full quota)
    it is kept in memory only. "Send the same request again" resends the answered request with its
    own key on purpose, to show `replayed: true`.
  - Double submits: the submit buttons are `aria-disabled`, never `disabled`, so keyboard focus
    stays on them after a failed attempt and through a wait. A ref guard ignores a press or an
    Enter while a request runs or the wait blocks, including the render before the busy state, and
    the button ignores a double click's second click (`event.detail > 1`), which a fast local
    answer would otherwise let through as a new submit. For the same reason the form cancels a
    held Enter's repeats (`keydown` with `event.repeat`), in a field or on the button.
  - The `429` wait (`useRetryAfterCountdown`) is held by `SubmitTestJob` and shared by both cards:
    they post to the same route, whose counter the wait is about. Its end is read from one
    `StatusAnnouncer` there, not one per card. `MOCK` and `CHARGE` have no per-account cap.
  - The result's message is read from `SubmissionAnnouncer`, a status region mounted with the
    card, outside the result: it empties when a request goes out and fills when its answer lands
    (keyed per answer), so the same message twice is read twice; the visible text isn't in it. A
    re-submit keeps the previous result, `aria-busy` and dimmed, until its answer replaces it, or
    removes it if it fails. A mock job's progress row is held until the job is final, so its first
    progress report moves nothing below it; a charge reports no progress, so holds none.
  - Inputs are text fields (`inputMode` numeric or decimal); the schema trims them and turns them
    into numbers, so an empty field fails instead of becoming 0. The ranges mirror the API's
    (`relay-api` `src/jobs/jobs.schema.ts`), whole numbers included.
  - Every failure shows in the card (`handledCodes` is `EVERY_ERROR_CODE`, `@/shared/api`); only a network failure also
    toasts, from the error middleware.
