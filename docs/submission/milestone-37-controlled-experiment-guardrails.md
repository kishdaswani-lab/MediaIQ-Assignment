# Milestone 37: Controlled Experiment Guardrails and Dispatch Authorization Controls

Milestone outcome: **CONDITIONAL**

Dispatch-limit enforcement: **implemented and tested on disposable PostgreSQL. Not installed on the established database.**

Spend-cap enforcement: **implemented and tested on disposable PostgreSQL. Not installed on the established database.**

Concurrency: **tested. One open reservation still blocks a second claim. Slots are not double-allocated.**

Live-validation readiness: **CONDITIONALLY READY**

Production status: **NO-GO**

No provider request was made. The migration below was not applied to the established database. No experiment row was inserted, and none was approved or activated.

## 1. Executive summary

The existing reservation protects one in-flight request and stops at the USD 8 application ceiling. It has no experiment identity, no persistent dispatch counter, and no USD 0.01 experiment cap. Those controls cannot be stored in a process variable or in an existing free-text field.

The application now calls `public.authorize_experiment_dispatch` before any provider call. That function, in the new migration, locks the experiment, consumes one dispatch slot, and calls the existing `private.claim_mia_dispatch` in the same transaction. A fourth slot, a spend projection above the experiment cap, an unknown-usage row, or a stopped experiment returns a server result code and does not reach the provider adapter. Local refusals return before that call.

The migration was applied only to a disposable PostgreSQL 17 database, then exercised, including a rollback. `private.mia_experiment` does not exist on the established database. Until the owner approves and applies the migration, the running application fails closed: the authorization function is absent, so dispatch cannot succeed and cannot call the provider. That is not the same as the three-dispatch counter being active.

## 2. Starting baseline

Repository root `the repository`, branch `main`. Existing uncommitted work was left in place.

The established database is catalog `postgres` in `supabase_db_MediaIQ`, PostgreSQL 17.12, port 54322. Migration history remains 29 versions. `20261208172000` is present once. `20261209153000` is absent. `private.mia_experiment` is absent.

Harbor digest remains `2f9dc58cef3b991b525a0b7c0dcf34b7`. Historical R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` remains refused. `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains failed / `result_not_stored`. Reserved and hold remain 0. USD spent remains 0.0000523. PHP spent remains 0.00368192. Usage rows remain 3. Reconciliation rows remain 2.

The provider adapter is unchanged: `openai`, `gpt-6-luna`, `POST https://api.openai.com/v1/responses`, `store: false`, one fetch, no retry, no fallback, 30-second timeout, 3,000-byte input ceiling plus 256 framing bytes, 500 output tokens.

`private.claim_mia_dispatch` locks the singleton budget, refuses a second claim while any usage row is `processing` or reserved amount is above zero, and reserves the worst case from the stored rates:

`(max_input_tokens × uncached input rate + max_output_tokens × output rate) / 1,000,000`

With the stored rates and ceilings of 3,000 and 500, that worst case is USD 0.00055. The application ceiling checked by that function remains USD 8. Unknown billing does not release the hold.

## 3. Dispatch-path investigation

Both authenticated entry points, the evidence question and the performance summary, call `dispatchValidatedRequest` in `src/server/mia/service.ts`. That function is the only application caller of `miaProviderClient().respond`. `executeProviderRequest` performs one fetch and is reached only from that client.

The order inside `dispatchValidatedRequest` is:

1. Return immediately unless the request is `validating`.
2. Classify the question. A local refusal is stored through `refuse_mia_selection` or `refuse_validated_mia_question` and returns before a client exists.
3. Build the packet.
4. If no provider client is configured, return without a network call.
5. Load follow-up context from the saved exchange. Refusal sentences are not follow-up context.
6. Refuse an oversized packet through `fail_mia_request_before_dispatch`, before authorization.
7. Call `public.authorize_experiment_dispatch`.
8. Call the provider only when that call returns `authorized = true` and the provider and model are `openai` / `gpt-6-luna`.
9. Record usage through the existing outcome function. The migration trigger then stops the experiment when the outcome requires it.

There is no retry wrapper, fallback model, second endpoint, queue, or background dispatch. `public.claim_mia_dispatch` still exists and still reserves against the USD 8 ceiling. The application no longer calls it. A direct SQL call to that older function would reserve without consuming an experiment slot, and it would still not send HTTP by itself. The provider adapter has no other application route.

## 4. Experiment-control design

Proposed experiment identity, documented only. It was not inserted:

| Field | Value |
| --- | --- |
| Experiment id | `f37a0001-36c0-4e37-8a01-000000000037` |
| Owner | `the signed-in owner` |
| Evidence | `287359bb-62c6-445b-af8b-4e0c0e6e9301` |
| Status to be inserted later | `approved`, and only by a separate owner action |
| Maximum dispatches | 3 |
| Maximum USD | 0.01 |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `https://api.openai.com/v1/responses` |

The server does not accept an experiment id from the client. It locks the rows for the session owner and the request's evidence. More than one `approved` or `active` row is `invalid_experiment`. Zero such rows is `experiment_not_approved`, or `experiment_stopped` when a stopped or completed row is all that remains.

Statuses are `proposed`, `approved`, `active`, `completed`, `stopped`, and `expired`. Opening Ask MIA does not create or approve a row. The first successful authorization moves `approved` to `active` and increments `dispatch_count`. A later stop does not return the row to `approved`. A new experiment requires a new row and a new explicit approval. There is no reset button.

The dispatch slot is inserted only after `claim_mia_dispatch` succeeds, in the same transaction. A timeout, malformed response, missing usage, persistence failure, or reservation release does not delete that row or decrement the counter. A refusal or input-ceiling failure before authorization creates no slot.

The cap is:

`experiment recorded actual spend + open experiment reservations + proposed reservation <= experiment max_usd`

Recorded spend is the sum of reported `actual_cost` on usage rows linked to that experiment. Historical application spend is not included. Open exposure includes a linked processing row, unknown billing, or missing usage. Unknown billing is not treated as zero. The proposed reservation is the existing budget formula, not a hardcoded 0.00055. If the rates or the sum are missing, authorization returns `invalid_experiment`.

If actual cost is stored above the reserved amount, the trigger sets `stopped` / `spend_above_reservation` and leaves the stored actual cost unchanged.

Unknown usage, a failed or timed-out outcome, a reconciliation-required outcome, a provider refusal, or non-billable usage sets `stopped`. Releasing the hold afterward does not make the experiment `active` again.

Result codes returned to the server, and not shown as evidence answers, are: `authorized`, `experiment_not_approved`, `experiment_stopped`, `dispatch_limit_reached`, `spend_limit_reached`, `reservation_already_open`, `unknown_usage_reconciliation_required`, `invalid_experiment`, `owner_mismatch`, and `already_dispatched`.

The same request id is the idempotency key. `mia_experiment_dispatch.request_id` is the primary key. A second authorization for that request returns `already_dispatched` and does not call the provider.

## 5. Implementation

Application files:

- `src/server/mia/service.ts` now authorizes through `public.authorize_experiment_dispatch` instead of `public.claim_mia_dispatch`.
- `src/server/db/session-query.ts` registers that RPC.
- Tests that represent a successful authorization now recognize the new call. Refusal tests assert that neither the old claim nor the new authorization runs.

The existing claim, outcome, refusal, and budget functions were not replaced. The USD 8 ceiling was not changed.

Migration file, not applied to port 54322:

`supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql`

SHA-256: `19AD362A50F95F085CADFA5D2370F1BCBB34CB1017DFC938E99789FFF1A52759`

It adds `private.mia_experiment`, `private.mia_experiment_dispatch`, `private.authorize_experiment_dispatch`, `public.authorize_experiment_dispatch`, and an after-update trigger on `private.mia_usage`. Both functions are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with an empty search path. The private function is not executable by `authenticated` or `mediaiq_evidence_writer`. The public function is executable by `authenticated` and raises SQLSTATE `28000` without a session. Tables have forced row-level security for the evidence owner. No historical row is updated.

## 6. Test evidence

Disposable PostgreSQL 17 on `127.0.0.1:55436`, container `mediaiq-experiment-guardrail-pg`, removed afterward. Seven tests passed, none skipped.

| Case | Result |
| --- | --- |
| First, second, and third authorizations | `authorized`. Counter becomes 1, then 2, then 3. |
| Same request repeated | `already_dispatched`. Counter stays 1. One usage row. |
| Second request while the first hold is open | `reservation_already_open`. Counter unchanged. |
| Fourth request, including after a new database connection | Rejected. Counter stays 3. |
| Reservation amount | Equals `(3000 × 0.10 + 500 × 0.50) / 1,000,000`. |
| Release after a priced completion | Counter does not decrease. |
| Unknown usage | Status `stopped`, actual cost null, hold remains above zero, slot remains, later request rejected. |
| Hold cleared after unknown usage | Experiment stays stopped. |
| A different approved experiment | Can authorize. The stopped experiment's counter stays 1. |
| Actual cost 0.00090 above the 0.00055 reservation | Stored as 0.00090. Status `spend_above_reservation`. |
| Historical unknown usage and USD spent 0.0000523, cap exactly 0.00055 | Authorized. Historical spend is outside the experiment sum. |
| Proposed reservation above a 0.00054 cap | `spend_limit_reached`, counter 0, no usage row, status stopped. |
| No row, or only `proposed` | `experiment_not_approved`. |
| `expired` | `invalid_experiment`. |
| Request already `refused` | `invalid_experiment`, counter 0, evidence exchange unchanged. |
| Other owner | `owner_mismatch`, counter unchanged. |
| Missing session | SQLSTATE `28000`. |
| Two concurrent requests, two slots left | One `authorized`, one `reservation_already_open`. Counter 1. |
| Two concurrent requests, one slot left | One `authorized`, one `dispatch_limit_reached`. Counter 1. |
| Two concurrent requests, no slots left | Both `dispatch_limit_reached`. |
| Two concurrent calls, one request id | One `authorized`, one `already_dispatched`. One usage row. |

The global budget still allows only one open reservation. Two concurrent authorizations therefore do not both receive a slot. That existing lock was not weakened.

Unit tests show the revenue question, the budget question, and an oversized packet do not call `authorize_experiment_dispatch` or the provider.

## 7. Security review

The public wrapper takes only the request id. The owner comes from `private.current_session_owner()`. A mismatched request owner returns `owner_mismatch` and does not increment a counter. Another owner cannot spend the first experiment's slots.

On the disposable database, `authenticated` cannot select `private.mia_experiment`. `mediaiq_evidence_writer` cannot execute the private function. `authenticated` can execute the public wrapper. The private function is security definer, owned by `mediaiq_evidence_owner`, with an empty search path. Forced RLS policies keep experiment rows to that session owner. The migration does not grant table access to `authenticated`.

Client-supplied owner ids are not part of the authorization call.

## 8. Historical data preservation

Read after the disposable tests:

| Record | State |
| --- | --- |
| Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301` | Digest `2f9dc58cef3b991b525a0b7c0dcf34b7` |
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | `refused` |
| `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed` / `result_not_stored` |
| USD reserved / hold | 0 / 0 |
| USD spent | 0.0000523 |
| PHP spent | 0.00368192 |
| Usage rows | 3 |
| Reconciliation rows | 2 |

No historical reservation was released.

## 9. Automated checks

| Suite | Result |
| --- | --- |
| Acceptance unit | 270 passed, 1 skipped, 0 failed |
| Dedicated role transition | 6 passed, 0 skipped |
| Persistence | 1 passed |
| Refusal exchange | 1 passed |
| Integrated acceptance | 1 passed |
| Experiment guardrails | 7 passed, 0 skipped |
| Lint | Passed |
| TypeScript | Passed |
| Production build | Passed. Next.js 16.4.6, 23 pages, output `.next`. `MEDIAIQ_NEXT_DIST_DIR` unset |

The skipped unit test is `restores the schema owner only when the runner follows reset role`. The skip is not a pass. The dedicated role-transition suite ran that test and it passed. The file-count assertion is now 30 because the unapplied migration file exists. The original 27-migration manifest is unchanged.

No test called the live provider.

## 10. Migration proposal

Existing tables cannot represent an experiment, a persistent dispatch counter, or experiment-scoped spend without overloading unrelated columns. A process counter would reset on restart. The USD 8 ceiling is not the experiment cap.

The proposed migration is the file in section 5. It does not edit `claim_mia_dispatch` or `record_mia_attempt_outcome`. The new authorization calls the existing claim after the experiment checks, under the same budget lock. The usage trigger stops the experiment after the existing outcome update. It does not release an unknown hold and does not decrement a slot.

Rollback on disposable PostgreSQL removed `private.mia_experiment` before the committed test apply. Recovery of the established database, if the migration is later applied and must be undone, is a new migration or a restore from a backup taken before that apply. This milestone did not take a new backup and did not apply the file.

Applying `20261209153000` to port 54322 or to a hosted database needs a separate owner approval. Approval of this report is not that approval. After a future apply, the owner must still insert the documented experiment as `approved` before any live request. This milestone does not do that insert.

## 11. Remaining limitations

Implemented and tested on disposable PostgreSQL:

- Three-dispatch counter and fourth-dispatch rejection.
- Atomic slot consumption with the existing reservation.
- USD experiment cap using actual spend, open reservations, and the existing worst-case formula.
- Unknown-usage stop that survives a later hold release.
- Idempotency for one request id.
- Owner and session checks.
- Local refusals consuming no slot.

Verified on the established database:

- Historical Harbor, R1, failed request, usage, and reconciliation are unchanged.
- The new migration is not applied.
- The application path now asks for the new function, so a provider call cannot succeed there until the function exists.

Not tested:

- Account availability of `gpt-6-luna`.
- A live R1, R2, or R3.
- The authorization function on the established database, because it is not installed there.

Blocked until a separate approval:

- Applying the migration.
- Inserting and approving experiment `f37a0001-36c0-4e37-8a01-000000000037`.
- Sending any provider request.

`public.claim_mia_dispatch` remains a SQL entry that does not consult the experiment counter. The application does not use it to reach the provider.

## 12. Final verdict

**CONDITIONALLY READY**

The controls work on disposable PostgreSQL, and the application will not dispatch without them. They are not active on the established database until the migration is approved and applied, and the documented experiment is separately approved. Production remains **NO-GO**. This milestone does not authorize a provider request.
