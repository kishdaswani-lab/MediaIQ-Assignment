# Milestone 22: MIA persistence contract remediation

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
No live provider request was sent.

## A. Executive outcome

**CONDITIONAL.**

The references type mismatch is fixed in the application, and a failed save now keeps the provider usage and transport fields that were already in memory. Database validation still rejects a non-array. No migration was added.

A fresh live call is not claimable on the current local database until the Milestone 21 unknown reservation is reconciled. The running development server was not restarted, so it is still the process that served the failed request. Production remains **NO-GO**.

## B. Baseline

Repository: `the repository`.
Branch: `main`. HEAD: `0f04d379d52302da09cb17c676013419fc610578`.
The working tree was already dirty from earlier milestones. Those files were left in place. Nothing was staged or committed.

Local database: Docker container `supabase_db_MediaIQ`, PostgreSQL, host port `54322`. Protected ports `54329`–`54334` were not used. No hosted database was contacted.

Before the code change, request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` was `failed` / `result_not_stored`, with the question text present, rendered text null, validated references null, and usage tokens, HTTP status, and provider request id null. Billing status was `unknown`. Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` and preserved evidence `629fd841-067c-40dd-a89e-511c5b8dd901` were present. The five original MIA requests were present. The test budget hold was PHP `0.03872` and USD `0.00055`, with reserved equal to that hold and spent `0`.

## C. Root cause

`recordDispatch` passed `JSON.stringify(input.references)` into `sessionQuery`. That helper does not execute the `::jsonb` text in the template. It sends the template values to `supabase.rpc`. `JSON.stringify` of an array is a JavaScript string, and the RPC JSON body keeps that string as a JSON string. `private.record_mia_attempt_outcome` accepts `p_validated_references jsonb` and raises `22023` when `jsonb_typeof` is not `array`.

That is the Milestone 21 database error: `validated references must be an array`. The check is in `supabase/migrations/20261122223000_mia_transport_diagnostics.sql`. The same check is a table constraint on `private.mia_request.validated_references`.

The fallback after that exception called `recordDispatch` with `emptyUsage()` and no transport. The second write stored `result_not_stored` and discarded the request id, HTTP status, and token counts that were still on the provider result. Null usage was not a report of zero tokens.

## D. Remediation

### References

Original behavior: a validated array was stringified before the RPC, so PostgreSQL received a JSON string and rejected the save.
Root cause: the RPC boundary, not the database function.
Change: `validatedReferences` returns the array or null, and that value is the RPC argument. A round trip through `JSON.stringify` of the RPC arguments keeps an array as an array. An already stringified array stays a string; the application no longer does that.
Database change: none. The array check remains.
Tests: `src/server/mia/persistence-contract.test.ts` and `src/server/mia/persistence-contract.integration.test.ts`.
Verification: the disposable PostgreSQL 17 function accepts a two-element array, an empty array, and null, and rejects both a JSON string and a JSON object.

### Usage on a failed save

Original behavior: the fallback stored the failure category and empty usage.
Root cause: `unstoredResult` now keeps `result.usage` and `result.transport`. Complete token fields use billing `reported`, which is the existing function path that stores the reported tokens and computes a budget-rate cost. Incomplete fields use billing `unknown`, leave missing tokens null, and store no cost.
The screen copy for `result_not_stored` remains “MIA could not save this result. No figure was shown.” It does not say the provider failed, and it does not show a figure.
If the fallback write also throws, the action returns the original `validating` request with no rendered text and no failure category. That does not claim the failure row was saved.

Files: `src/server/mia/service.ts`, `src/server/mia/provider.test.ts`.

## E. Provider metadata preservation

Metadata is taken from the provider result after `executeProviderRequest` returns, before `acceptProviderResult` writes the answer. The usage row already has `provider`, `model`, `http_status`, `provider_request_id`, token columns, `transport_outcome`, and `usage_validated`. Those columns are filled by the same `record_mia_attempt_outcome` call.

A successful answer write stores them with the completed or refused outcome. A failed answer write stores them with `failed` / `result_not_stored` and null rendered text. A transport failure that never received a response still stores null tokens. A timeout is not treated as acceptance.

The raw provider body is not stored and is not shown. Request ids are not copied into the user-facing failure sentence.

The Milestone 21 row was not backfilled. Its request id and token counts remain null because they were not retained.

## F. State lifecycle

From `private.mia_request_transition_guard`:

- `submitted` may become `validating`.
- `validating` may become `processing`, `refused`, or `failed`.
- `processing` may become `completed`, `refused`, `failed`, `timed_out`, or `reconciliation_required`.

`record_mia_attempt_outcome` updates a request only while its state is `processing`, and it updates usage only while the attempt outcome is `processing`. A second write to a terminal attempt returns `usage_updated = false` and leaves the request state and token counts unchanged. The disposable test rejected a direct change from `completed` back to `validating` with `23514`.

`completed` is written only after the result row is updated. `result_not_stored` stays a `failed` outcome, distinct from a provider refusal.

## G. Follow-up behavior

`validatedFollowUp` reads `latest_question`, `latest_answer`, and `latest_exchange_at`. All three must be present. The database writes that exchange only for an `evidence_question` whose outcome is `completed` or `refused`, and only when both the question and the answer are present. A `failed` / `result_not_stored` write does not replace `latest_answer`. The disposable test kept the earlier completed answer after a later failed save that tried to pass a different answer.

A failed request is therefore not sent as the previous turn. Cross-owner context is not read by putting an owner id in the RPC argument; the existing session function filters by the authenticated user. The unit test still drops an incomplete exchange and a foreign exchange.

## H. Cost and usage accounting

Token columns are copied from the provider result. Null stays null. Zero is stored only when the provider reports zero.

When input, cached input, and output are all present, cached input is within input, there is no extra billable count, and the counts are within the 3,000 / 500 caps, billing is `reported`. The database then calculates `actual_cost` from the budget rates already stored for the local test budget. That number is a rate calculation, not a provider invoice. The application placeholder passed for the actual-cost argument is not the stored cost.

When any of those token fields is missing, billing stays `unknown`, `actual_cost` stays null, and the reservation is not released. That matches the existing rule for unknown billing.

No new billing feature was added. No provider call was used to test it.

## I. Security

No policy, grant, or function owner was changed. `private.record_mia_attempt_outcome` still requires the usage row’s `owner_id` to match the caller. A call with another owner’s request raises `P0002` and leaves the request in `processing`. The disposable test covered that case. RLS and the service-role revoke in the existing migrations were not weakened. Ordinary users still cannot write `validated_references` except through the function, and the function still rejects a non-array.

## J. Test results

`npm run test:acceptance`

- Unit suite: 245 tests, 244 passed, 0 failed, 1 skipped. The skip is the live role-transition case inside `npm test`. Its message is “NOT EXECUTED. Run npm run test:role-transition. This skip is not a pass.”
- `acceptance-unit-exit=0`
- Dedicated role-transition suite: 6 passed, 0 failed, 0 skipped.
- `acceptance-role-exit=0`

`npm run test:persistence`

- Disposable PostgreSQL 17 on `127.0.0.1:55433`, container removed afterward.
- 1 passed, 0 failed, 0 skipped.
- The test persists a two-element array, accepts an empty array, rejects a JSON string and a JSON object, keeps null tokens null, keeps a failed save out of the latest answer, refuses a second write to a terminal attempt, denies a cross-owner write, and rejects an illegal state change.

`npm run lint`: exit 0.
`npx tsc --noEmit`: exit 0.
`npm run build`: exit 0, with `MEDIAIQ_NEXT_DIST_DIR` unset. Output stayed on `.next`. `next-env.d.ts` imports `./.next/types/routes.d.ts` and `./.next/types/root-params.d.ts`.

## K. Preserved data

After the work, the failed R1 row is still `failed` / `result_not_stored`, with rendered text null, references null, and usage tokens and request id null. Harbor evidence, preserved evidence, and the five original MIA requests are still present. The budget hold is unchanged at PHP `0.03872` and USD `0.00055`. No account was deleted. No historical row was updated.

## L. Authorization audit

No provider call, paid usage, hosted database change, hosted migration, deployment, Git commit, evidence deletion, or account deletion occurred. The local development database was read. It was not migrated and the failed request was not rewritten. Disposable PostgreSQL for the new test used port `55433` only.

## M. Remaining limitations

The Milestone 21 request still has no provider request id and no token counts. Those values were not recovered.

The test budget still has a reserved hold from that unknown-billing write. `claim_mia_dispatch` returns unauthorized while `php_reserved` or `usd_reserved` is greater than zero. A new live question cannot be reserved until that one reservation is reconciled through the existing reservation control. This milestone did not reconcile it.

The development server that is already running was started before this change. It will keep the old persistence code until it is restarted. It was not restarted here, and it was not used to call the provider.

Live model behavior, follow-up grounding, and the two local refusals from Milestone 21 remain unproven against the provider.

## N. Live retest readiness

The persistence defect no longer requires another code change. A fresh live validation is not ready to start until three conditions are true: the development server is restarted so it loads this code, the existing unknown reservation is reconciled, and the owner approves a new request matrix and cost limit. The Milestone 21 approval is not reusable.

Passing these local tests does not prove a live provider answer.

Production remains **NO-GO**.
