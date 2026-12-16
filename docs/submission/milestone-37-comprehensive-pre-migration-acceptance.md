# Milestone 37: Comprehensive experiment-control engineering, remediation, and pre-migration acceptance

Milestone outcome: **PASS**

Migration decision: **READY FOR SEPARATE MILESTONE 38 AUTHORIZATION**

Production status: **NO-GO**

The experiment controls and the corrected application driver are verified on disposable PostgreSQL 17. The migration file was not changed. It was not applied to the established assignment database. Milestone 37 does not authorize that application.

No provider request was made. No experiment row was inserted. No experiment is active.

## 1. Executive summary

The live three-question validation cannot be authorized by a signed-in user, a present API key, or a submitted question. The server now asks `public.authorize_experiment_dispatch` before any provider call. That function, in one transaction, requires an approved experiment for the session owner and the request's evidence, consumes one of three persistent dispatch slots, and reserves the existing worst-case amount only when recorded experiment spend, open experiment exposure, and the proposed reservation stay within USD 0.01.

A fourth authorization fails before network access. The same request, and the same question text on a new request id, cannot take another slot. Concurrent claims cannot share the last slot or the same remaining balance. Unknown usage locks the experiment. Clearing a hold does not restore a slot or reactivate the experiment.

The earlier authenticated path through `public.claim_mia_dispatch` is removed from the application allowlist and revoked by the migration. Until the owner applies that migration, the running application calls a function that does not exist and fails closed. That failure is not an active experiment.

## 2. Starting baseline

**Verified.** Repository root `the repository`, branch `main`. Existing uncommitted work was left in place. No stage, commit, or push.

The established database was inspected read-only through `docker exec` into `supabase_db_MediaIQ`, catalog `postgres`, PostgreSQL 17.12, published port 54322.

| Check | Result |
|---|---|
| Migration history | 29 versions |
| `20261208172000` | Present once |
| File SHA-256 of `20261208172000` | `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2` |
| `20261209153000` | Absent |
| `private.mia_experiment` | Absent |
| Harbor digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` |
| Historical R1 | `refused` |
| Earlier failed request | `failed` / `result_not_stored` |
| Reserved / hold | 0 / 0 |
| Spent USD / PHP | `0.0000523` / `0.00368192` |
| Usage / reconciliation rows | 3 / 2 |

Milestone 36 left the application budget at USD 8. That ceiling is unchanged. The USD 0.01 limit belongs only to an experiment row.

## 3. Complete architecture findings

**Verified in code and on disposable PostgreSQL.**

Calculations stay in the application and in the existing reservation function. The model does not supply display numbers. The provider packet does not include the CSV. Quality notes still come from the saved summary.

`private.claim_mia_dispatch` remains the reservation primitive. It locks the budget, refuses while a usage row is `processing` or a reservation is already open, and refuses when reserved spend plus the worst-case amount exceeds the application ceiling. The experiment function calls it only after the experiment checks succeed, in the same transaction. A false claim inserts no dispatch slot.

The authoritative reservation is still:

`(max_input_tokens * usd_per_million_uncached_input + max_output_tokens * usd_per_million_output) / 1000000`

With the stored rates, 3,000 input units and 500 output units, that amount is USD 0.00055. The 3,000 figure is the application byte ceiling, not a token count. Three reservations at that bound are USD 0.00165, which is inside USD 0.01. The experiment does not replace this formula with a hardcoded amount.

Historical global `usd_spent` is not charged to the experiment. Historical unknown-usage rows that are not linked to `private.mia_experiment_dispatch` do not lock a new experiment.

## 4. Provider dispatch path inventory

**Verified by source search.**

The only network call is `executeProviderRequest` in `src/server/mia/provider.ts`. It performs one `fetch` to `https://api.openai.com/v1/responses`, with one timeout and no retry.

The only caller of `client.respond` is `dispatchValidatedRequest` in `src/server/mia/service.ts`. Evidence questions and performance summaries both use that function. It calls `claimDispatch`, which selects from `public.authorize_experiment_dispatch`. A false result returns before `client.respond`.

Local paths that never reach the provider:

- Recommendation, benchmark, prediction, and causal classification persist a validated refusal first.
- A missing source metric persists a selection refusal first.
- Oversized input and other pre-dispatch failures call `public.fail_mia_request_before_dispatch`.

`src/server/db/session-query.ts` no longer accepts `claim_mia_dispatch` as an application RPC name. Direct SQL by the database owner can still call `private.claim_mia_dispatch`. That call reserves money. It does not call the provider. After the migration, `authenticated` cannot execute `public.claim_mia_dispatch(uuid)`.

## 5. Existing reservation and accounting analysis

**Verified.** The application budget, rates, and historical spend stay on `private.mia_test_budget`. Unknown billing does not release the existing hold. Reported usage within the reservation records the actual cost and releases the hold. Actual usage above the hold remains the existing reconciliation case and is not clamped.

The experiment adds a separate ledger:

- `dispatch_count` counts consumed authorizations.
- `private.mia_experiment_dispatch.reserved_usd` stores the proposed reservation for that request.
- Reported `actual_cost` on usage rows linked to those requests is experiment spend.
- A linked usage row that is processing, unknown, missing, or without `actual_cost` remains open exposure.
- `reported` and `non_billable` usage are not open exposure.

The invariant checked under row locks is:

`recorded experiment actual cost + open experiment exposure + proposed reservation <= experiment max_usd`

A null rate or a reported row with a null actual cost rejects the authorization as uncertain.

## 6. Root causes of the gaps

1. The application budget of USD 8 cannot enforce a USD 0.01 experiment.
2. `public.claim_mia_dispatch` could reserve a request without consuming an experiment slot. The application allowlist exposed that function.
3. There was no persistent experiment identity, approval state, or dispatch count.
4. A new request id could repeat the same question and consume another slot.
5. An expired experiment row was treated as blocking even when a newer approved row existed.
6. Unknown usage was not a distinct locked state, so a later hold release could be mistaken for permission to continue.
7. Disposable proof had covered transaction rollback, not backup restore and reapplication of the same file.

## 7. Implementation changes

**Implemented.**

- Migration `supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql`.
- `claimDispatch` now calls `public.authorize_experiment_dispatch`.
- The application RPC map no longer names `claim_mia_dispatch`.
- The migration revokes `public.claim_mia_dispatch(uuid)` from `public`, `anon`, `authenticated`, `service_role`, and `mediaiq_evidence_writer`.
- Regression tests use the authorization function and assert that local refusals call neither function.
- Disposable suite `npm run test:experiment-guardrail` applies the migration file itself.

No experiment row is seeded. The client cannot supply an experiment id. The server locks the session owner's rows for the request's evidence.

## 8. Experiment-control design

**Implemented and tested on disposable PostgreSQL.**

`private.mia_experiment` statuses are `proposed`, `approved`, `active`, `completed`, `stopped`, `locked`, and `expired`. A partial unique index allows one `approved` or `active` row per owner and evidence.

The first successful authorization moves `approved` to `active` and increments `dispatch_count`. The dispatch row is inserted only after `private.claim_mia_dispatch` returns true. A later failure raises and rolls the claim back. A committed slot is not returned when a reservation is released, usage is unknown, or persistence fails after dispatch.

| Condition | Result code | Slot |
|---|---|---|
| Approved or active, checks pass | `authorized` | Consumed |
| No approved or active row | `experiment_not_approved` | No |
| Stopped or completed | `experiment_stopped` | No |
| Count already at the maximum | `dispatch_limit_reached` | No |
| Cap would be exceeded | `spend_limit_reached` | No, experiment stopped |
| Linked unknown usage | `unknown_usage_reconciliation_required` | No, experiment locked |
| Same request or same question already dispatched | `already_dispatched` | No |
| Global reservation already open | `reservation_already_open` | No |
| Session owner is not the request owner | `owner_mismatch` | No |
| Ambiguous, expired-only, or uncertain rates | `invalid_experiment` | No |

Result codes stay on the server. They are not evidence answers. A missing session raises SQLSTATE `28000`.

## 9. Three-dispatch enforcement

**Tested.** On disposable PostgreSQL, the first, second, and third distinct questions authorize. The fourth is rejected with `dispatch_limit_reached` before any provider call. After the third usage is settled, the experiment is `completed`. A new connection sees `experiment_stopped`.

A pre-dispatch failure does not increment the count. Releasing a reservation does not decrement it. The count is a table column, so a process restart, browser refresh, or new session does not reset it.

## 10. USD 0.01 aggregate spending enforcement

**Tested.** The cap is `max_usd` on the experiment row. Tests used USD 0.01.

- Zero recorded spend and one reservation authorize.
- Three reservations at USD 0.00055 stay within the cap.
- Open exposure plus the next reservation is included.
- A request that would pass the cap stops the experiment with `spend_limit` and consumes no slot.
- Historical spend of USD 0.0000523 is not included.
- Actual usage equal to the reservation leaves the experiment active.
- Actual usage above the reservation is stored as written and stops the experiment with `spend_above_reservation`. It is not clamped.

## 11. Atomic reservation behavior

**Tested.** Authorization locks the budget, evidence, request, and experiment rows, then calls the existing claim. The slot insert and count increment are in that same transaction. If the claim returns false, no slot is inserted. If the approved model does not match, the function raises and the claim rolls back.

The existing global hold remains. Two concurrent authorizations cannot both succeed while one reservation is open, even when two experiment slots remain. One result is `authorized`. The other is `reservation_already_open`.

## 12. Idempotency

**Tested.**

- The same request id returns `already_dispatched` and does not create a second usage row.
- Two concurrent sessions with the same request id produce one authorization and one `already_dispatched`.
- A new request id with the same question text and request type returns `already_dispatched`.
- A different question can use a remaining slot.
- The function uses the session owner. A client-supplied experiment id is not an argument.

A request whose dispatch status is uncertain is not retried by the adapter. The slot stays consumed.

## 13. Concurrency

**Tested with separate database sessions.**

- Two slots remaining: one authorization, one `reservation_already_open`, count 1.
- One slot remaining: one authorization, one `dispatch_limit_reached`.
- No slots remaining: both `dispatch_limit_reached`.
- Same request id: one authorization, one `already_dispatched`, one usage row.
- Fourth attempt while the third hold is open: `dispatch_limit_reached`.

## 14. Unknown-usage behavior

**Tested.** A linked usage outcome other than a settled reported cost locks the experiment with status `locked` and stop reason `unknown_usage`. Covered cases include timeout, failed outcome, missing reported actual cost, and usage that remains unresolved.

The dispatch slot stays consumed. The reservation is not treated as zero spend. A later release of the hold still returns `unknown_usage_reconciliation_required`. Reconciliation does not set the experiment back to `approved` or `active`.

Historical unknown-usage rows that are not experiment dispatch rows do not lock a different approved experiment.

## 15. Stop and approval lifecycle

**Implemented and tested.** Nothing becomes approved because a session exists. Proposed, expired, and missing rows do not authorize. An expired sibling does not block a newer approved row for the same evidence. Stopped, completed, and locked rows do not authorize. Spend above the cap or above the reservation stops the experiment. The third settled dispatch completes it. No row was inserted on the established database, so no experiment is active.

## 16. Owner isolation and security

**Tested on disposable PostgreSQL.**

- Another owner cannot authorize against the first owner's request.
- Another owner cannot consume the first owner's slots.
- Forced row-level security on both new tables uses `owner_id = private.current_session_owner()` for `mediaiq_evidence_owner`.
- Functions are `SECURITY DEFINER` with an empty search path and owner `mediaiq_evidence_owner`.
- `authenticated` can execute `public.authorize_experiment_dispatch(uuid)` and, after the migration, cannot execute `public.claim_mia_dispatch(uuid)`.
- `anon`, `service_role`, and `mediaiq_evidence_writer` cannot execute the new functions.
- The private function is not granted to `authenticated`.
- A missing session raises `28000`.
- The disposable role grants on stub tables are test-only and are not in the migration.

The database owner can still call `private.claim_mia_dispatch` directly. That is not an authenticated application path and does not reach the provider.

## 17. Migration design

**Implemented. Not applied to port 54322.**

File: `supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql`

SHA-256: `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6`

The earlier hash `19AD362A50F95F085CADFA5D2370F1BCBB34CB1017DFC938E99789FFF1A52759` belongs to the pre-remediation file and must not be used.

The version sorts after `20261208172000` and does not edit that file. New objects:

- `private.mia_experiment`
- `private.mia_experiment_dispatch`
- `private.stop_experiment_after_usage`
- `private.authorize_experiment_dispatch(uuid, uuid)`
- `public.authorize_experiment_dispatch(uuid)`

Changed privilege: `EXECUTE` on the existing `public.claim_mia_dispatch(uuid)` is revoked from the runtime roles named above. The function body is not replaced.

The migration assumes `public.claim_mia_dispatch(uuid)` already exists, which it does on the established database. It does not seed an experiment, change rates, or change the application ceiling.

## 18. Disposable migration application

**Tested.** `npm run test:experiment-guardrail` starts PostgreSQL 17 in container `mediaiq-experiment-guardrail-pg` on port 55436, applies the migration file, and removes the container. Ports 54322 and 54329–54334 were not used.

Nine tests passed, zero failed, zero skipped:

- Fourth dispatch rejected and slots kept.
- Unknown or failed dispatch kept and stopped.
- Actual usage above the reservation stored and not clamped.
- Cap uses experiment spend and open reservations only.
- Unapproved, expired, proposed, and pre-dispatch requests take no slot.
- Owners are isolated.
- Concurrent claims do not double-allocate.
- Equal reservation stays active, and a repeated question is rejected.
- Backup restore and reapply.

The synthetic provider is not installed on this path. The suite fails if authorization is treated as a network call. Application tests that reach `client.respond` use a throwing provider and assert it is not called when authorization fails.

## 19. Rollback and recovery verification

**Tested.** The suite writes `pg_dump` of the pre-migration `private` and `auth` schemas inside the disposable container, applies the file, drops those schemas and `public.authorize_experiment_dispatch`, restores the dump, and checks that `private.mia_experiment` is gone while `private.claim_mia_dispatch(uuid, uuid)` remains. It then reapplies the same file and checks that the table exists and `authenticated` still cannot execute `public.claim_mia_dispatch(uuid)`.

The established database was not dumped, restored, or migrated by this disposable suite. The Milestone 33 recovery files were not used or modified.

## 19A. Schema privilege and corrected driver

**Verified on disposable PostgreSQL only. Not applied to port 54322.**

Schema `public` on the established database is owned by `pg_database_owner`. `postgres` owns the database and can grant `CREATE` on `public`. `mediaiq_evidence_owner` has `USAGE` and does not have `CREATE`. Schema `private` is owned by `postgres`. Creating `public.authorize_experiment_dispatch` requires schema `CREATE`. There is no narrower privilege for one new function. The wrapper remains owned by `mediaiq_evidence_owner` so its `SECURITY DEFINER` body does not run as `postgres`.

The migration file is unchanged. The driver grants `CREATE` on `private` and `public` to `mediaiq_evidence_owner` only, as `postgres`, before `SET LOCAL ROLE`. It revokes both after `RESET ROLE`, in the same transaction. `GRANT TRIGGER` stays after `SET LOCAL ROLE` and is revoked before the role reset. `authenticated`, `anon`, `service_role`, and `mediaiq_evidence_writer` do not receive `CREATE`.

| Artifact | SHA-256 |
|---|---|
| Migration file | `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6` |
| Reviewed driver `apply-reviewed.sql` | `A11CAADE13E701E898FAC93F0092B654796E7DA50A3103E2B4684EAAAD9367C5` |

The stale recovery-folder `apply.sql` was not executed. It remains prohibited because its `GRANT TRIGGER` precedes `SET LOCAL ROLE`.

Disposable container `mediaiq-m38-privilege-pg`, image `public.ecr.aws/supabase/postgres:17.12.0.000`, bound only to `127.0.0.1:55441`, used non-superuser `postgres`, `public` owned by `pg_database_owner`, and `private` owned by `postgres`.

| Disposable case | Result |
|---|---|
| Injected exception after the migration statements and before `COMMIT` | Exit 3. Wrapper absent, experiment table absent, both `CREATE` grants absent, trigger privilege absent, history 29 |
| Corrected driver | `COMMIT`. History 30. Version once. Experiment rows 0. Both functions owned by `mediaiq_evidence_owner`, `SECURITY DEFINER`, empty search path |
| Execute rights | `authenticated` can execute the public wrapper. `anon`, `service_role`, and `mediaiq_evidence_writer` cannot. `authenticated` cannot execute the private function or `public.claim_mia_dispatch(uuid)` |
| Privileges after commit | No `CREATE` on `public` or `private` for the owner. No `TRIGGER` on `mia_usage`. Memberships restored |
| Second execution | `migration already recorded`, exit 3. Prior commit unchanged |
| Restore of the pre-apply dump, then the same driver | History returned to 29 with no experiment table. The second successful apply reproduced the committed result |

This container was removed. It was not the established database.

## 20. Full test results

| Suite | Result | Status |
|---|---|---|
| Unit acceptance | 270 passed, 1 skipped, 0 failed | Re-run after remediation |
| Role transition, dedicated, disposable | 6 passed, 0 failed, 0 skipped | Re-run after the driver correction |
| Persistence | 1 passed | Re-run after remediation |
| Refusal exchange | 1 passed | Re-run after remediation |
| Experiment guardrail, port 55436 | 9 passed, 0 failed, 0 skipped | Disposable dispatch, idempotency, concurrency, cap, unknown usage, backup restore |
| Privilege driver, port 55441 | Injected rollback, commit, rejected reapply, restore and reapply | Disposable only |
| Integrated acceptance | 1 passed earlier in Milestone 37 | Not repeated |
| Lint | Passed | Re-run |
| TypeScript | Passed | Re-run |
| Production build | Passed | Re-run |

The unit skip is `restores the schema owner only when the runner follows reset role`. The message says to run `npm run test:role-transition`. That dedicated run passed all 6 tests. The skip is not a pass of that case.

The integrated acceptance file calls `public.claim_mia_dispatch` directly as the database owner and rolls the transaction back. It was not run again after the independent-review edits because that established-database command was declined. Those edits do not change that test file or the function on port 54322. The earlier Milestone 37 execution passed 1 test. This is the one required suite not repeated in the final pass.

`MEDIAIQ_NEXT_DIST_DIR` was unset. The build used Next.js 16.4.6, compiled 23 routes, and wrote `.next`. It was not deployed.

## 21. Independent review findings

Reviewed after the first green guardrail run:

1. `public.claim_mia_dispatch` was still executable by `authenticated`, so a reservation could bypass the slot counter.
2. An expired sibling returned `invalid_experiment` even when an approved row existed.
3. Unknown usage was not distinct from an ordinary stop, and a hold release could look like permission to continue.
4. A new request id with the same question text could consume another slot.
5. Disposable proof had a transaction rollback and did not restore a backup or reapply the file.
6. The disposable installer created the public claim wrapper before the private claim function existed, so the suite could not start.

No additional bypass was found in application source. `client.respond` has one caller. That caller waits for `authorize_experiment_dispatch`.

## 22. Remediation performed

**Implemented, tested, and re-run.**

- Removed `claim_mia_dispatch` from the application RPC map.
- Revoked runtime execution of `public.claim_mia_dispatch(uuid)` in the migration.
- Added status `locked` and stop reason `unknown_usage`.
- Stopped an expired sibling from blocking a newer approved row.
- Rejected a repeated question identity with `already_dispatched`.
- Added disposable backup, restore, and reapply of the same file.
- Created the disposable public claim wrapper only after the private claim function exists.
- Re-ran the guardrail suite: 9 passed. Re-ran acceptance, role transition, persistence, refusal exchange, lint, TypeScript, and the production build.

## 23. Historical data preservation

**Verified read-only after the disposable and regression runs.**

| Record | State |
|---|---|
| Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301` digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` |
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | `refused` |
| Failed request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed` / `result_not_stored` |
| Reserved / hold | 0 / 0 |
| Spent USD / PHP | `0.0000523` / `0.00368192` |
| Usage / reconciliation | 3 / 2 |
| History | 29, including `20261208172000` once |
| `20261209153000` and `private.mia_experiment` | Absent |

No historical request, usage, or evidence row was updated. Disposable rows were removed with the disposable container.

## 24. Files changed for this milestone

These are the Milestone 37 files. Other uncommitted files were already in the working tree and were preserved.

- `supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql`
- `src/server/mia/service.ts`
- `src/server/db/session-query.ts`
- `src/server/auth/role-transition-migration.test.ts`
- `src/server/mia/experiment-guardrail.integration.test.ts`
- `scripts/experiment-guardrail-database.mjs`
- `package.json`
- Provider, selection, lifecycle, empty-facts, and panel tests that now expect the authorization function
- `docs/submission/milestone-37-controlled-experiment-guardrails.md` from the first pass
- `docs/submission/milestone-38-evidence/apply-prefix.sql` and `apply-suffix.sql`, the reviewed driver
- `docs/submission/milestone-37-comprehensive-pre-migration-acceptance.md` this report

## 25. Remaining limitations

- The migration is not on the established database. Disposable verification does not install it there. The running application fails closed until a separately authorized Milestone 38 applies the reviewed driver.
- The stale `apply.sql` must not be used. The reviewed driver hash is `A11CAADE13E701E898FAC93F0092B654796E7DA50A3103E2B4684EAAAD9367C5`.
- No experiment row exists. Approval of a row is a later owner action and is not part of applying the migration.
- The integrated acceptance suite was not repeated after the final edits.
- Direct execution of `private.claim_mia_dispatch` by its owner bypasses the slot counter and still cannot reach the provider by itself.
- The global reservation hold still allows only one open reservation at a time.
- Account availability of `gpt-6-luna` was not tested. Public rates were not rechecked by a provider call.
- A 200 response from `GET /api/health` reports process liveness only.
- Production remains NO-GO. Three live questions were not sent.

## 26. Exact migration package identity

| Item | Value |
|---|---|
| File | `supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql` |
| SHA-256 | `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6` |
| Target, when separately approved | Container `supabase_db_MediaIQ`, catalog `postgres`, PostgreSQL 17.12, port 54322 |
| Required predecessor | `20261208172000` once, history 29, version `20261209153000` absent |
| Reviewed driver | `a local recovery copy (apply-reviewed.sql)` |
| Reviewed driver SHA-256 | `A11CAADE13E701E898FAC93F0092B654796E7DA50A3103E2B4684EAAAD9367C5` |
| Disposable behavior proof | Port 55436, 9 passed, backup restored, file reapplied |
| Disposable privilege proof | Port 55441, injected rollback, commit, rejected reapply, restore and reapply |
| Established database | Not migrated. History remains 29 |

The procedure below is recorded for a later milestone. **Milestone 37 does not authorize it, and it was not executed.**

1. Recompute the migration hash and require `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6`.
2. Reassemble the driver from `apply-prefix.sql`, the migration bytes, and `apply-suffix.sql`. Require `A11CAADE13E701E898FAC93F0092B654796E7DA50A3103E2B4684EAAAD9367C5`.
3. Confirm container `supabase_db_MediaIQ`, catalog `postgres`, PostgreSQL 17.12, host port 54322, history 29, and no experiment table.
4. Run that one script as `postgres` with `ON_ERROR_STOP=1`.
5. Do not run the stale `apply.sql`. Do not insert an experiment row. If a statement fails, stop without a different privilege sequence.

## 27. Final pre-migration acceptance verdict

| Area | Classification |
|---|---|
| Experiment authorization, three-dispatch limit, cap, idempotency, concurrency, unknown-usage lock, owner isolation | Implemented and verified on disposable port 55436 |
| Public-schema `CREATE`, rollback, restore, and reapply | Verified on disposable port 55441 with the reviewed driver |
| Role transition | 6 passed on a disposable database |
| Application regression, lint, TypeScript, production build | Tested in Milestone 37. Not a statement about the established database |
| Established database | Read-only confirmation only. History 29. Migration absent. Not modified by the corrected driver |
| Live provider requests and an active experiment | Not authorized and not done |
| Production | NO-GO |

**PASS — READY FOR SEPARATE MILESTONE 38 AUTHORIZATION.**

Milestone 37 accepts the disposable migration, the corrected driver, and the security results. It does not apply them to the established database and does not authorize that application.
