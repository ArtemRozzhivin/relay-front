---
routes:
  - /login
page: login
status: real
---

# Sign in

## Purpose

Lets a person with a Relay account into the dashboard. It is also where the dashboard sends anyone
whose session has ended, and where a new account lands when it couldn't be signed in automatically.

## Access

Anyone can open it. Someone already signed in never sees the form: they are sent on to the page
named in the link they followed, or to the overview.

A signed-out visitor who opens any dashboard page is sent here, and goes back to that page after
signing in.

## User flows

### Sign in

- **Starts from:** the dashboard sending a signed-out visitor here, the "Sign in" link on Create an
  account, or the address typed in.
- **Goal:** get into the dashboard.
- **Steps:** type the email and the password, press **Sign in**.
- **Result:** signed in. The email is used without surrounding spaces and in lower case, whatever
  was typed.
- **Next:** the page the visitor was sent away from, filters included, or the overview. A return
  address that points outside the dashboard is ignored: they land on the overview.
- **Blocked when:** too many attempts from one address (10 a minute). The button looks disabled and
  ignores presses for the wait shown, which counts down.

### Sign in again after the session ended

- **Starts from:** the dashboard, when the session could no longer be renewed: it expired, the user
  signed out on another device, or the account is gone.
- **Goal:** carry on where they were.
- **Steps:** as Sign in. "Your session has ended. Please sign in again." shows above the form.
- **Result:** signed in.
- **Next:** the page they were on.
- **Blocked when:** as Sign in.

When the user signed out in another tab of the same browser, they land here too, with no message:
they did it themselves.

### Finish signing in to a new account

- **Starts from:** Create an account, when the account was made but the automatic sign-in failed
  (too many attempts, or Relay not answering).
- **Goal:** sign in to the new account.
- **Steps:** the email is already filled in, and "Your account is ready. Sign in to continue." shows
  above the fields. Type the password and press **Sign in**.
- **Result:** signed in.
- **Next:** the page the visitor wanted before creating the account, or the overview.
- **Blocked when:** as Sign in.

### Create an account instead

- **Starts from:** the "No account yet? Create one" link under the form.
- **Goal:** register.
- **Steps:** follow the link.
- **Result:** Create an account opens.
- **Next:** after registering, the same page the visitor wanted from here.
- **Blocked when:** —

## What's on the page

On a wide screen (1,024 px and up) the page is split in two. On the left, the Relay logo at the
top, and the form: the title "Sign in"; a notice when the session has ended or a new account is
ready, and a warning when the sign-out just before couldn't finish, here or on the other devices.
The warning shows once, and only in the tab that signed out. It is still there if that tab had to
be reloaded before the warning could show, for example because the dashboard's own server was
unreachable at the time. Then the Email and Password fields, the message of the last failed
attempt, and the **Sign in** button. Under the form, the "No account yet? Create one" link. A
message that appears grows the form downwards; the title stays where it is unless several messages
show at once.

On the right, a quiet panel says what Relay does: "Relay imports and enriches your store’s
catalogue in the background." Under it, the logo's line drawn large, splitting in two and meeting
again at its amber point, with what happens after signing in at its stops: "Import a catalogue from
a CSV", "AI fills in categories, tags and descriptions" and "Watch every job live". The panel is
the same on Create an account.

On a narrower screen the panel goes: the logo and that one line about Relay sit above the form.

The logo, the title and the panel are there as soon as the page opens. Until the dashboard knows
whether a session exists, "Loading..." with a spinner holds the form's place, so the title doesn't
move when the form takes over.

The browser tab reads "Sign in · Relay". A link to the page pasted into a chat or a post unfolds
into a card: the title, "Sign in to your dashboard. Relay imports and enriches your store’s
catalogue in the background." and a wide image of the logo, "Relay" and that same line. Search
engines file every address of this page, whatever return path it carries, as `/login`.

## Fields, filters & statuses

| Name     | Type  | Required | Rules / meaning                                                                                               |
| -------- | ----- | -------- | ------------------------------------------------------------------------------------------------------------- |
| Email    | Field | Always   | An email address. Spaces around it are removed and it is lower-cased before it is sent.                       |
| Password | Field | Always   | At least 8 characters. Sent exactly as typed: spaces count.                                                   |
| Return   | —     | Optional | The page to go to after signing in, carried in the address. Kept when switching to Create an account and back |

## States & messages

| State             | When                                                                                   | What the user sees                                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Loading           | the page opens, until the dashboard knows whether a session exists                     | the logo, the title and the panel; "Loading..." with a spinner where the form goes                                                                    |
| Signing in        | from pressing the button until Relay answers (at most 15 seconds)                      | the button reads "Signing in…", looks disabled and ignores presses                                                                                    |
| Field error       | the email is empty                                                                     | "Enter your email address." under Email                                                                                                               |
| Field error       | the email isn't an email address                                                       | "Enter a valid email address." under Email                                                                                                            |
| Field error       | the password is empty                                                                  | "Enter your password." under Password                                                                                                                 |
| Field error       | the password is shorter than 8 characters                                              | "Passwords have at least 8 characters." under Password                                                                                                |
| Error             | the email or the password is wrong (one message for both: it never says which)         | "Email or password is incorrect."                                                                                                                     |
| Error             | too many attempts, a wait under 2 minutes                                              | "Too many requests — try again in {N} s.", counting down; the button ignores presses until it ends                                                    |
| Error             | too many attempts, a wait of 2 minutes or more                                         | "Too many requests — try again in {M} min.", counting down; the button ignores presses until it ends                                                  |
| Wait over         | the countdown ends                                                                     | the message goes; a screen reader hears "You can try again now."                                                                                      |
| Error             | too many attempts, no wait given                                                       | "Too many requests — try again shortly."                                                                                                              |
| Error             | Relay, or the dashboard's own server, doesn't answer                                   | "Can't reach Relay. Check your connection."                                                                                                           |
| Error             | Relay refused a field                                                                  | Relay's message under that field; one that names no field of the form shows above the button; "Some fields aren't valid." when Relay gives no details |
| Error             | anything unexpected                                                                    | "Something went wrong. Reference: {reference}"                                                                                                        |
| Notice            | the session ended (expired, signed out on another device, account gone)                | "Your session has ended. Please sign in again."                                                                                                       |
| Notice            | a new account was made but its automatic sign-in failed                                | "Your account is ready. Sign in to continue." and the email filled in                                                                                 |
| Warning           | this browser was just signed out, but the dashboard's own server didn't confirm it     | "We couldn't finish signing you out on this device. Reconnect and sign out again."                                                                    |
| Warning           | this browser was just signed out, but Relay didn't confirm that the other devices were | "You're signed out here, but we couldn't sign out your other devices. Sign in and sign out again to end them."                                        |
| Success           | signed in                                                                              | "Loading..." in place of the form, briefly, then the return page or the overview                                                                      |
| Already signed in | the page is opened with a live session                                                 | the logo, the title and the panel, "Loading..." where the form goes, then the return page or the overview                                             |

## Known limitations

- No password reset and no "forgot password".
- Emails are lower-cased, so `Bob@example.com` and `bob@example.com` are one account.
- Attempts are limited to 10 sign-ins a minute from one address. Once deployed, every sign-in goes
  through the dashboard's own server, so that limit is shared by all users of the dashboard.
- The countdown isn't kept across a reload; Relay still refuses until the wait is over.

## For developers

- **Code:** `src/_pages/login`: `LoginPage` renders `AuthShell` (`src/widgets/auth-shell`) with
  the title, around `LoginContent`, which composes `SignInForm` from `src/features/sign-in`, the
  notices and the link. Route file `app/(auth)/login/page.tsx`. `SessionGate` passes `/login`
  through, so the server renders the shell: the `<main>`, the logo, the title and the panel about
  Relay. The shell wraps `LoginContent` in `RedirectIfSignedIn`, which keeps the loader in its
  place until the start-up refresh has answered (a `<Suspense>` fallback in the built HTML, since
  it reads `next`), then renders it for a signed-out visitor and sends a signed-in one on.
  `LoginContent` renders `IncompleteSignOutNotice` from `src/features/sign-out`, which takes this tab's last sign-out
  outcome once. The outcome's kind waits in `sessionStorage` (this tab only, never the URL or the
  store), so it survives a full page load; the app shell renders the same notice, and the first to
  mount shows it.
- **Link previews:** the route file sets `description` (`PAGE_DESCRIPTIONS.LOGIN`) and
  `alternates.canonical` (`ROUTING_PATH.LOGIN`, so `/login?next=…` counts as `/login`); the root
  layout adds the site name, the card type and `metadataBase`, and `app/opengraph-image.tsx` is the
  image. The panel's line and the site description are one string, `SITE_STATEMENT`
  (`src/shared/config/site.ts`).
- **Data:** `useSignIn` (`src/entities/session`) posts to the app's own `/api/session/login`
  (`SESSION_ROUTES.LOGIN`), never to the API. The page reads `endReason`, the form
  `rememberedEmail`, from the session slice; `next` comes from the URL through nuqs. No RTK Query
  cache is read or written.
- **Spec:** [`docs/specs/session.md`](../specs/session.md) — §1 Sign in, Return paths, Copy.
- **Gotchas:**
  - On success the form calls `router.replace(safeReturnPath(next))`, and `RedirectIfSignedIn`
    replaces to the same path when the status turns `signed-in`: two calls, one destination.
  - Every failure is shown inline; nothing toasts (the request is a plain `fetch`, not an RTK
    mutation). The form maps `INVALID_CREDENTIALS`, `TOO_MANY_REQUESTS` (with `Retry-After` → the
    countdown), `SERVICE_UNAVAILABLE` and no answer to their copy, `VALIDATION_FAILED` to the
    fields, and every other code, `FORBIDDEN` included, to the Reference copy.
  - The register link carries `next` only when `safeReturnPath` accepts it (`withSafeReturnPath`
    from `@/shared/lib`, which the register page uses for its link back).
  - No link here points at a dashboard route. One that is added needs no `prefetch={false}`: the
    proxy redirects only page loads, and a prefetch is none in any browser (`Sec-Fetch-Mode: cors`,
    or `Accept: */*` where the browser sends no Fetch Metadata).
  - The session-ended and account-ready notices are `role="alert"`, like the sign-out warning: they
    arrive already filled when the form replaces the loader, and a `role="status"` inserted that way
    is not read out.
  - The error line is a `role="alert"` announced once when it appears; the countdown inside it is
    `aria-live="off"`, so a screen reader doesn't read every tick. The end of the wait is read from a
    `StatusAnnouncer` mounted with the form.
  - While signing in or blocked the button is `aria-disabled`, never `disabled`, so keyboard focus
    stays on it after a failed attempt and through the wait; `onSubmit` ignores a press or an Enter
    then.
  - A field error, ours or Relay's, moves focus to the first invalid field once its `aria-invalid`
    and message have rendered (`useFocusFirstInvalid`), so a screen reader reads the error with the
    field. A failure that names no field leaves focus on the button.
