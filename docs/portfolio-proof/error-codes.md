# Relay error codes: what the user sees

Read from `src/shared/config/error-copy.ts` on 2026-12-22 (commit `9617360`). `ERROR_COPY` is declared `satisfies Record<ApiErrorCode, ErrorCopy>`, so the type check fails if any of the 35 codes in `src/shared/config/api-error-codes.ts` has no entry. The sentences come from `resolveErrorCopy` (run on every code), with the shared texts in `src/shared/config/messages.ts`.

| Kind                                  | Codes | What the user sees                                                                                                                                                                   |
| ------------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Own sentence                          |    22 | A fixed sentence (21 different ones). One of them, `IDEMPOTENCY_KEY_REUSED`, is the generic "Something went wrong. Please try again."                                                |
| Relay's message, with an own fallback |     3 | Relay's `error.message`; the fallback below when it is empty                                                                                                                         |
| Rate-limit countdown                  |     1 | "Too many requests — try again in 42 s." counting down from Relay's `Retry-After` (in minutes from 2 minutes on, "… in 2 min"; "Too many requests — try again shortly." without one) |
| Generic message + reference           |     9 | "Something went wrong. Reference: `<request id>`" ("Something went wrong. Please try again." when the answer has no request id)                                                      |
| **Total**                             |    35 |                                                                                                                                                                                      |

A code outside the 35 gets the generic message + reference too (`getErrorCopy` falls back to `INTERNAL_ERROR`). The 35 are the dashboard's own list. Relay's code (`relay-api` at `2ff5303`) also defines `WRONG_PASSWORD`, the `403` of `POST /auth/password` (added 2026-12-15, `docs/relay/api.md`), which the dashboard never calls, so it isn't among them.

| Code                         | What the user sees                                                                                          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `VALIDATION_FAILED`          | Some fields aren't valid.                                                                                   |
| `BAD_REQUEST`                | generic message + reference                                                                                 |
| `IDEMPOTENCY_KEY_REQUIRED`   | generic message + reference                                                                                 |
| `IDEMPOTENCY_KEY_RESERVED`   | generic message + reference                                                                                 |
| `UNAUTHORIZED`               | Your session has ended. Please sign in again.                                                               |
| `INVALID_CREDENTIALS`        | Email or password is incorrect.                                                                             |
| `INVALID_REFRESH_TOKEN`      | Your session has ended. Please sign in again.                                                               |
| `FORBIDDEN`                  | You don't have access to this page.                                                                         |
| `API_KEY_NOT_ALLOWED`        | generic message + reference                                                                                 |
| `API_KEY_SCOPE_MISSING`      | generic message + reference                                                                                 |
| `API_KEYS_DISABLED`          | API keys are turned off on this server.                                                                     |
| `API_KEY_DISABLED`           | This key is switched off on your plan.                                                                      |
| `NOT_FOUND`                  | generic message + reference                                                                                 |
| `JOB_NOT_FOUND`              | This job doesn't exist, or isn't yours.                                                                     |
| `PIPELINE_NOT_FOUND`         | This pipeline doesn't exist, or isn't yours.                                                                |
| `ERROR_REPORT_NOT_FOUND`     | The error report has expired (they're kept 7 days).                                                         |
| `API_KEY_NOT_FOUND`          | This key no longer exists.                                                                                  |
| `EMAIL_ALREADY_REGISTERED`   | An account with this email already exists. Sign in instead?                                                 |
| `JOB_NOT_DEAD_LETTERED`      | Only failed jobs can be retried.                                                                            |
| `JOB_ALREADY_FINISHED`       | This job has already finished.                                                                              |
| `JOB_NOT_CANCELLABLE`        | This step can't be cancelled.                                                                               |
| `PAYLOAD_TOO_LARGE`          | generic message + reference                                                                                 |
| `UNSUPPORTED_MEDIA_TYPE`     | generic message + reference                                                                                 |
| `IDEMPOTENCY_KEY_REUSED`     | Something went wrong. Please try again.                                                                     |
| `UPLOAD_NOT_FOUND`           | The upload didn't finish, or has expired. Please choose the file again.                                     |
| `TOO_MANY_REQUESTS`          | Too many requests — try again in 42 s. (counting down)                                                      |
| `TOO_MANY_UNFINISHED_JOBS`   | Relay's message; fallback "Too many jobs of this type are unfinished. Try again when one of them finishes." |
| `TOO_MANY_RUNNING_PIPELINES` | A pipeline is already running. Wait for it to finish.                                                       |
| `TOO_MANY_UPLOADS`           | You've reached today's upload limit (20 in 24 hours).                                                       |
| `TOO_MANY_API_KEYS`          | Relay's message; fallback "Revoke a key to create a new one."                                               |
| `ALREADY_SUBSCRIBED`         | Your account is already on Pro.                                                                             |
| `NO_SUBSCRIPTION`            | Relay's message; fallback "Stripe has no subscription for this account."                                    |
| `BILLING_DISABLED`           | Billing is off on this server.                                                                              |
| `INTERNAL_ERROR`             | generic message + reference                                                                                 |
| `SERVICE_UNAVAILABLE`        | Can't reach Relay. Check your connection.                                                                   |
