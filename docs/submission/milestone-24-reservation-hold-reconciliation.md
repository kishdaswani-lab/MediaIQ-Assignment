# Milestone 24: Reservation hold reconciliation and live-validation readiness

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
No provider request was sent.

## A. Executive outcome

**CONDITIONAL.**

The approved hold was released through the signed-in Reservations page. Reserved and hold totals are zero. Spent remains zero. The failed request is unchanged. The page then showed “The MIA request could not be completed.” A second call was not made.

Production remains **NO-GO**.

## B. Baseline

Repository: `the repository`.
Branch: `main`. HEAD: `0f04d379d52302da09cb17c676013419fc610578`.
The working tree was already dirty. Nothing was staged or committed. No application source was changed.

Local database: container `supabase_db_MediaIQ`, host port `54322`.
Application listener: process `35360`, `start-server.js` from this repository. `GET /api/health` returned 200 and process liveness only.

## C. Function and hold, verified before the write

`private.reconcile_unknown_reservation(uuid, uuid, numeric, numeric, text)` is owned by `mediaiq_evidence_owner`, `SECURITY DEFINER`, with an empty `search_path`. The live definition matches the migration.

The reason argument must be the text `owner_authorized_unknown_billing_release`. It is not a boolean. Any other reason raises `22023`. That text is the function’s required condition. It does not itself record a new owner decision.

The function locks the singleton budget, requires the request and the usage row to belong to the same owner, requires unknown billing and a terminal outcome, requires the request state to match that outcome, and requires exactly one unreconciled unknown attempt. The passed amounts must equal the current hold, and reserved must equal hold. It then inserts one reconciliation row and sets reserved and hold to zero. It stores the spent totals it observed and raises if spent changed or reserved is not zero. It does not update `private.mia_request` or `private.mia_usage`. An exception aborts the function’s transaction. A second call with the same owner, amounts, and reason returns `already_recorded = true` and does not subtract again.

`public.reconcile_unknown_reservation` takes the owner from the authenticated session. The Reservations action sends the amounts shown for the eligible request and the reason constant. The page states that the release does not establish whether the provider received or billed the request.

Before the write, request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` was `failed` / `result_not_stored`, billing `unknown`, tokens and actual cost null, and it had no release row. Its owner `the signed-in owner` matches Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`. PHP reserved and hold were `0.03872`. USD reserved and hold were `0.00055`. Spent was `0`. Those amounts equal the stored ceiling for 3,000 input tokens and 500 output tokens. The hold counter was 1 unreconciled unknown and 0 processing. The earlier release for `ac0c3199-a5e2-4877-898b-d4762468c007` was already present.

## D. Approved operation and result

The owner approved one release: the signed-in Reservations page, that request only, PHP `0.03872` and USD `0.00055`.

The page showed that single row for `the signed-in owner`. The confirmation was checked and Release reserved funds was clicked once. The server log records one `reconcileMiaReservationAction` with those arguments. `POST /reservations` returned 200.

After that call:

| Field | Before | After |
| --- | ---: | ---: |
| PHP reserved | 0.03872 | 0 |
| USD reserved | 0.00055 | 0 |
| PHP hold | 0.03872 | 0 |
| USD hold | 0.00055 | 0 |
| PHP spent | 0 | 0 |
| USD spent | 0 | 0 |
| Unreconciled unknown | 1 | 0 |
| Processing | 0 | 0 |

A reconciliation row now exists for `aceaa365-7d2f-4d67-99a3-b3fbb838863f`, owner `the signed-in owner`, reason `owner_authorized_unknown_billing_release`, released `0.03872` PHP and `0.00055` USD, with observed spent `0`. The request remains `failed` / `result_not_stored`, with no rendered answer. Usage remains `failed` / `unknown`, with null tokens and null actual cost.

The page still listed the request and showed “The MIA request could not be completed.” The action maps a returned amount that is not decimal text, including a numeric zero, to that generic message. The database write had already committed. A second release was not sent.

This release does not refund a provider charge and does not invent usage.

## E. Preservation

Harbor evidence remains. Preserved evidence `629fd841-067c-40dd-a89e-511c5b8dd901` remains. The five original MIA request ids remain. The earlier reconciliation row remains. No account was created or deleted.

## F. Persistence and runtime

`npm run test:persistence`: 1 passed, 0 failed, 0 skipped, on disposable PostgreSQL 17 port `55433`. The container was removed. The references-array contract still holds. No code change was made, so the acceptance suite, lint, typecheck, and production build were not run again.

## G. Authorization audit

No provider request, hosted change, migration, deployment, Git operation, account change, or evidence deletion occurred. One approved local release was executed through the signed-in page. The counters were not edited by hand.

## H. Readiness

**CONDITIONALLY READY** to prepare a fresh live-validation plan. A new claim is no longer blocked by this reserved hold. The plan still needs its own request list, cost limit, and explicit approval. The Milestone 21 approval is not reusable. The reservations page did not display a successful release, so that confirmation copy should be corrected before it is treated as the operator record of this release.

Production remains **NO-GO**.
