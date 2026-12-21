---
routes:
  - /register
page: register
status: real
---

# Create an account

## Purpose

Lets a new person make a Relay account and signs them in straight away, so they land in the
dashboard without a second step.

## Access

Anyone can open it. Someone already signed in never sees the form: they are sent on to the page
named in the link they followed, or to the overview.

## User flows

### Create an account

- **Starts from:** the "No account yet? Create one" link on Sign in, or the address typed in.
- **Goal:** get an account and into the dashboard.
- **Steps:** type an email and a password of at least 8 characters, press **Create account**.
- **Result:** the account exists and the user is signed in. The email is saved without surrounding
  spaces and in lower case, whatever was typed.
- **Next:** the page the visitor wanted before (carried over from Sign in), or the overview.
- **Blocked when:** too many accounts from one address (5 an hour). The attempt over the limit
  blocks registering for a full hour: the button looks disabled and ignores presses for the wait,
  shown in minutes.

### The account was made, but signing in failed

- **Starts from:** Create account, when Relay made the account but the automatic sign-in that
  follows was refused (too many sign-in attempts) or got no answer.
- **Goal:** still get in.
- **Steps:** nothing to do on this page: it moves to Sign in on its own.
- **Result:** Sign in opens with the email filled in and "Your account is ready. Sign in to
  continue." Nothing is retried automatically.
- **Next:** Sign in, then the page the visitor wanted.
- **Blocked when:** —

### The email already has an account

- **Starts from:** Create account with an email that is already registered.
- **Goal:** get in with the existing account.
- **Steps:** follow the "Sign in" link in the message.
- **Result:** Sign in opens, keeping the page the visitor wanted.
- **Next:** as Sign in.
- **Blocked when:** —

### Sign in instead

- **Starts from:** the "Already have an account? Sign in" link under the form.
- **Goal:** use an existing account.
- **Steps:** follow the link.
- **Result:** Sign in opens, keeping the page the visitor wanted.
- **Next:** as Sign in.
- **Blocked when:** —

## What's on the page

On a wide screen (1,024 px and up) the page is split in two. On the left, the Relay logo at the
top, and the form: the title "Create an account", the Email field, the Password field with the hint
"At least 8 characters.", the message of the last failed attempt, and the **Create account**
button. Under the form, the "Already have an account? Sign in" link. The title sits where it does
on Sign in, so moving between the two doesn't shift it, and a message that appears grows the form
downwards; the title stays where it is unless several messages show at once.

On the right, the same quiet panel as on Sign in: "Relay imports and enriches your store’s
catalogue in the background.", the logo's line drawn large, and "Import a catalogue from a CSV",
"AI fills in categories, tags and descriptions" and "Watch every job live" at its stops.

On a narrower screen the panel goes: the logo and that one line about Relay sit above the form.

The logo, the title and the panel are there as soon as the page opens; "Loading..." with a spinner
holds the form's place until the dashboard knows whether a session exists, as on Sign in.

The browser tab reads "Create an account · Relay". A shared link unfolds into a card with the
title, "Create a Relay account to import your catalogue from a CSV, have AI fill in categories,
tags and descriptions, and watch every job live." and the same image as Sign in.

## Fields, filters & statuses

| Name     | Type  | Required | Rules / meaning                                                                                             |
| -------- | ----- | -------- | ----------------------------------------------------------------------------------------------------------- |
| Email    | Field | Always   | An email address. Spaces around it are removed and it is lower-cased before it is sent.                     |
| Password | Field | Always   | At least 8 characters. Saved exactly as typed: spaces count.                                                |
| Return   | —     | Optional | The page to go to once signed in, carried in the address. Kept on the links to Sign in and when moved there |

## States & messages

| State             | When                                                               | What the user sees                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading           | the page opens, until the dashboard knows whether a session exists | the logo, the title and the panel; "Loading..." with a spinner where the form goes                                                                    |
| Creating          | from pressing the button until the account is made and signed in   | the button reads "Creating your account…", looks disabled and ignores presses                                                                         |
| Field error       | the email is empty                                                 | "Enter your email address." under Email                                                                                                               |
| Field error       | the email isn't an email address                                   | "Enter a valid email address." under Email                                                                                                            |
| Field error       | the password is empty                                              | "Enter your password." under Password                                                                                                                 |
| Field error       | the password is shorter than 8 characters                          | "Passwords have at least 8 characters." under Password                                                                                                |
| Error             | the email already has an account                                   | "An account with this email already exists. Sign in instead?" followed by a "Sign in" link                                                            |
| Error             | too many accounts from this address, a wait of 2 minutes or more   | "Too many requests — try again in {M} min." (usually 60), counting down; the button ignores presses until it ends                                     |
| Error             | too many accounts from this address, a wait under 2 minutes        | "Too many requests — try again in {N} s.", counting down; the button ignores presses until it ends                                                    |
| Wait over         | the countdown ends                                                 | the message goes; a screen reader hears "You can try again now."                                                                                      |
| Error             | too many accounts, no wait given                                   | "Too many requests — try again shortly."                                                                                                              |
| Error             | Relay doesn't answer                                               | a pop-up message "Can't reach Relay. Check your connection."; the form stays as it was, with nothing under it                                         |
| Error             | Relay refused a field                                              | Relay's message under that field; one that names no field of the form shows above the button; "Some fields aren't valid." when Relay gives no details |
| Error             | anything unexpected                                                | "Something went wrong. Reference: {reference}"                                                                                                        |
| Moved to Sign in  | the account was made, the automatic sign-in failed                 | Sign in, with "Your account is ready. Sign in to continue." and the email filled in                                                                   |
| Success           | the account was made and signed in                                 | "Loading..." in place of the form, briefly, then the return page or the overview                                                                      |
| Already signed in | the page is opened with a live session                             | the logo, the title and the panel, "Loading..." where the form goes, then the return page or the overview                                             |

## Known limitations

- No password reset, and no email confirmation: an account works as soon as it is made.
- Emails are lower-cased, so `Bob@example.com` and `bob@example.com` are one account.
- Registering is limited to 5 accounts an hour from one address, and the attempt over the limit
  blocks for a full hour. The automatic sign-in that follows counts against the sign-in limit (10 a
  minute), which once deployed is shared by all users of the dashboard.
- The "already exists" message tells anyone that an email has an account. That is Relay's design;
  the hourly limit bounds how many emails one address can test.
- The countdown isn't kept across a reload; Relay still refuses until the wait is over.

## For developers

- **Code:** `src/_pages/register`: `RegisterPage` renders `AuthShell` (`src/widgets/auth-shell`)
  with the title, around `RegisterContent`, which composes `RegisterForm` from
  `src/features/register` and the link. Route file `app/(auth)/register/page.tsx`. As on Sign in,
  `SessionGate` passes `/register` through, the server renders the shell (the `<main>`, the logo,
  the title, the panel about Relay), and the shell's `RedirectIfSignedIn` holds the content back
  until the start-up refresh has answered.
- **Link previews:** as on Sign in; the route file sets `description` (`PAGE_DESCRIPTIONS.REGISTER`)
  and `alternates.canonical` (`ROUTING_PATH.REGISTER`).
- **Data:** `useRegister` (`src/entities/session`): `POST /auth/register` straight to the API
  through RTK Query (no handler, so each user's own address counts against the limit), then the
  sign-in through `/api/session/login`. On a failed sign-in step it has already dispatched
  `emailRemembered`, which Sign in reads. `next` comes from the URL through nuqs; the page builds
  the `/login` link from it with `withSafeReturnPath` (dropped unless `safeReturnPath` accepts it)
  and passes it to the form.
- **Spec:** [`docs/specs/session.md`](../specs/session.md) — §2 Register, Return paths, Copy.
- **Gotchas:**
  - `useRegister` never toasts. Register is an RTK mutation, so a request with no answer gets one
    "Can't reach Relay" toast from `fetchErrorToastMiddleware`, and the form shows nothing inline
    for it. Every other failure is inline: `EMAIL_ALREADY_REGISTERED` with the "Sign in" link,
    `TOO_MANY_REQUESTS` (with `Retry-After` → the countdown, never a retry), `VALIDATION_FAILED`
    under the fields, every other code (`SERVICE_UNAVAILABLE` included) the Reference copy.
  - `step: 'sign-in'` → `router.replace` to the `/login` link, whatever the sign-in's error was.
  - On success the form calls `router.replace(safeReturnPath(next))`, and `RedirectIfSignedIn`
    replaces to the same path: two calls, one destination.
  - No link here points at a dashboard route. One that is added needs no `prefetch={false}`: the
    proxy redirects only page loads, and a prefetch is none in any browser (`Sec-Fetch-Mode: cors`,
    or `Accept: */*` where the browser sends no Fetch Metadata).
  - While creating or blocked the button is `aria-disabled`, never `disabled`, so keyboard focus
    stays on it after a failed attempt and through the wait; `onSubmit` ignores a press or an Enter
    then. The end of the wait is read from a `StatusAnnouncer` mounted with the form.
  - A field error, ours or Relay's, moves focus to the first invalid field once its `aria-invalid`
    and message have rendered (`useFocusFirstInvalid`), so a screen reader reads the error with the
    field. A failure that names no field leaves focus on the button.
