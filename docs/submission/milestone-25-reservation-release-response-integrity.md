# Milestone 25: Reservation release response integrity and final local acceptance

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
No provider request was sent. The Milestone 24 release was not repeated.

## A. Executive outcome

**PASS.**

A numeric zero from a committed reservation release is now a successful balance. A database rejection, a missing row, and an unreadable response stay distinct, and an unreadable response does not send a second release. Reserved and spent totals on the local database are unchanged from the Milestone 24 result. The Milestone 22 references contract still holds.

Production remains **NO-GO**.

## B. Root cause

`public.reconcile_unknown_reservation` returns `php_reserved`, `usd_reserved`, `php_spent`, and `usd_spent` as PostgreSQL `numeric`. The signed-in path calls that function through PostgREST. JSON delivers a numeric zero as the JavaScript number `0`. A zero with scale can also arrive as the text `0.00000`.

`decimalText` accepted only a string that matched the decimal pattern. The number `0` failed that check, so the service treated the row as unusable and threw the generic unavailable error. The page then showed “The MIA request could not be completed.” The database transaction had already committed. The string `"0"` would have been accepted. The failure was the type check, not a later truthiness test on a parsed zero. The string `"0"` is truthy in JavaScript.

`sessionQuery` also dropped a non-array object and returned no rows. A bare number, `false`, or `null` is still not a row.

The database function was not changed. It still returns `reconciled = true` with the post-release balances, including zero, and it does not change spent totals or the historical request.

## C. Remediation

- `interpretReservationRelease` accepts a boolean `reconciled` value of true, a boolean `already_recorded` value, and each balance as either exact decimal text or a finite number whose plain decimal form round-trips. Numeric zero and `0.00000` become `"0"`. `null`, `undefined`, `false`, an empty result, a non-decimal string, and an object balance are rejected.
- A definite SQL rejection (`P0002`, `22023`, `23514`, `42501`, `28000`) is returned without another release call. `P0002` stays not found. `22023` stays “The reservation cannot be released.”
- Any other failed response, or a successful response that cannot be interpreted, is followed by one read of `list_eligible_mia_reservations`. If that request is still eligible, the action says the reserved amount is unchanged. If it is not, the action says the result could not be confirmed and that another release will not be sent automatically. Neither branch calls the release function again.
- The Reservations page refreshes after success or an unconfirmed result. A resolved or unconfirmed result cannot submit again. After the list becomes empty, the status from that action remains visible. A fresh visit with nothing waiting shows “No eligible reservation is waiting for reconciliation.”
- A single JSON object from the RPC is kept as one row. A bare zero is not.

Regression coverage is in `src/server/mia/reservation-release-response.test.ts`, `src/components/reservations/reservation-release.test.ts`, and `src/server/mia/reservation-release.integration.test.ts`.

## D. Reservation state

Read-only checks before and after this milestone, on container `supabase_db_MediaIQ`, host port `54322`, PostgreSQL 17.12:

| Accounting item | Value |
| --- | ---: |
| PHP reserved | 0 |
| USD reserved | 0 |
| PHP hold | 0 |
| USD hold | 0 |
| PHP spent | 0 |
| USD spent | 0 |
| Unreconciled unknown | 0 |
| Processing | 0 |
| Reconciliation rows | 2 |

Request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed` / `result_not_stored`. Its usage remains `failed` / `unknown`, with input tokens and actual cost null. Both existing release rows remain: that request, and `ac0c3199-a5e2-4877-898b-d4762468c007`. No third release row was created.

The signed-in Reservations page for the Harbor account now shows that no eligible reservation is waiting. It does not show the generic MIA failure, and it does not offer another release. The release button was not clicked.

Zero spent is the stored reservation total. It is not proof that the provider did not process the failed request, and the internal release is not a refund.

## E. Idempotency

The live function was not modified. On disposable PostgreSQL 17, port `55434`, the extracted function:

- Rejects two unreconciled unknown rows with `22023` and leaves the hold in place.
- Rejects reported billing with `22023`.
- Rejects another owner, before a release row exists, with `P0002`.
- Releases once, returns reserved `0`, and leaves the seeded spent amounts unchanged.
- Returns `already_recorded` on the second call, keeps a single release row, and does not subtract again.
- Rejects another owner after the row exists with `22023` and does not add a row.

The application does not call the function a second time to interpret a bad response.

## F. Security

Owner identity for the public function still comes from the authenticated session. The action does not accept an owner id. The client-supplied request id and amounts are the eligible row’s values. Missing usage for that owner still raises `P0002` and is shown as not found. After a release row exists, a different owner does not match that row and does not create another one.

No policy, grant, search path, or function owner was changed. `anon` remains without execute on the public release function. The direct PostgREST error for a deliberate `P0002` is unchanged.

## G. UI behavior

A successful result, including reserved and spent values of zero, uses the existing success sentence and names each balance. An already recorded release says that no further reserved amount was released. A database rejection uses its existing message. An unchanged hold says the release was not completed and the reserved amount is unchanged. An unreadable outcome says to refresh and that another release will not be sent automatically. Those messages do not include SQL text or function names.

The button stays disabled after success and after an unconfirmed result. A genuine rejection can be submitted again only by another explicit click. Nothing in the page retries by itself.

## H. Milestone 22 persistence regression

`npm run test:persistence`: 1 passed, 0 failed, 0 skipped, on disposable PostgreSQL 17 port `55433`. The container was removed. A JavaScript references array still persists, a JSON string is still rejected, and a failed save still stays out of the previous exchange.

## I. Tests

| Command | Result |
| --- | --- |
| `npm run test:acceptance` unit suite | 255 tests, 254 passed, 0 failed, 1 skipped. The skip is the existing role-transition case that says it is not a pass. |
| `npm run test:acceptance` role-transition | 6 passed, 0 failed, 0 skipped. `acceptance-unit-exit=0`, `acceptance-role-exit=0`. |
| `npm run test:reservation-release` | 1 passed, 0 failed, 0 skipped. Container `mediaiq-reservation-release-pg` was removed. |
| `npm run test:persistence` | 1 passed, 0 failed, 0 skipped. |
| `npm run lint` | Exit 0. |
| `npx tsc --noEmit` | Exit 0. |
| `npm run build` with `MEDIAIQ_NEXT_DIST_DIR` unset | Exit 0. Next.js 16.4.6 compiled and generated 23 pages. |

The dev server on port 3000 is still process `35360`, `start-server.js` from this repository. `GET /api/health` returned 200 and process liveness only. The server was not restarted.

## J. Data preservation

Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` and preserved evidence `629fd841-067c-40dd-a89e-511c5b8dd901` were present before the code change. The five original MIA request ids were present. They were not deleted or updated. The failed R1 request was not marked completed and was not given provider usage. No account was created or deleted.

## K. Authorization audit

No provider call, paid usage, hosted database change, hosted migration, deployment, Git commit, account change, evidence deletion, or second reservation release occurred. Local source, tests, and this record were updated. Nothing was staged.

## L. Final recommendation

**READY FOR FRESH LIVE-VALIDATION PLAN.**

A new claim is no longer blocked by the Milestone 21 hold, and a later release that returns a zero balance will be reported as success. Preparing that plan still requires its own request list, cost limit, and explicit approval. The Milestone 21 approval is not reusable. This milestone does not authorize a provider request.

Production remains **NO-GO**.
