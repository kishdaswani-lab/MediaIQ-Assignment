# Milestone 31: Migration Review and Application Readiness

Milestone outcome: **CONDITIONAL**

Production status: **NO-GO**

The migration was not applied to any database during this review. Separate owner approval is still required before any application. This review does not grant that approval.

No live provider request was made. R1 was not retried. R2 and R3 were not sent. No deployment or Git operation was performed.

## 1. Executive summary

The file `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql` replaces `private.refuse_validated_mia_question`. Its function body matches the function on the established local database except that it removes the update of `campaign_evidence.latest_question`, `latest_answer`, and `latest_exchange_at`. The request update, owner checks, state checks, usage guard, and return shape stay. The migration contains no table insert, update, or delete.

That behavioral change is the correct isolated correction. The file is not ready to apply until two checks that this review could not execute are demonstrated on a disposable database:

- `CREATE OR REPLACE` leaves the established function ACL unchanged.
- The role that will apply the file can replace a function owned by `mediaiq_evidence_owner`.

The established `postgres` login is not a superuser. Its membership in `mediaiq_evidence_owner` has inherit false and set false. That owner role does not have `CREATE` on schema `private`. Earlier owner changes grant `SET` before `ALTER FUNCTION ... OWNER`. This file does not. An apply as `postgres` may fail. A failed statement inside one migration transaction would roll back. That path was not executed.

## 2. Verified repository and working-tree state

**Verified.** Repository root `the repository`, branch `main`. The working tree was already dirty from earlier milestones, including the untracked Milestone 30 migration and report. Those files were not reset or overwritten. This review adds only this document.

**Verified.** The Milestone 30 report exists. It does not record a checksum, so there was no prior hash to compare. This review hashed the current file.

**Verified.** The established database is container `supabase_db_MediaIQ`, database `postgres`, PostgreSQL 17.12, published port 54322. Version `20261208172000` is absent from `supabase_migrations.schema_migrations`. The latest applied versions at or after `20261205` are `20261205233000`, `20261206013000`, `20261206023000`, and `20261207073000`.

## 3. Migration identity and checksum

**Verified.**

| Item | Value |
|---|---|
| Filename | `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql` |
| SHA-256 | `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2` |
| Statements | `CREATE OR REPLACE FUNCTION`, `COMMENT ON FUNCTION`, `ALTER FUNCTION ... OWNER` |

No other migration file uses version `20261208172000`. No migration file is later.

## 4. Complete SQL review

**Verified by reading the file, not its comments.**

The only replaced function is `private.refuse_validated_mia_question(uuid, uuid, uuid, text)`. Parameters are `p_owner_id`, `p_evidence_id`, `p_request_id`, and `p_refusal_code`. The return table is `request_id uuid`, `state text`, `result_code text`, `rendered_text text`.

The body reads `private.campaign_evidence`, `private.mia_request`, and `private.mia_usage`. It locks the owned evidence row and the owned request with `FOR UPDATE`. It writes only `private.mia_request`, and only when that request is an owned `evidence_question` in `validating`, has a question, and has no usage row. The write sets `state` to `refused`, the server sentence, a `server_refusal` reference object, `failure_category` null, and `completed_at`.

Branches:

- Null owner, evidence, or request raises `22023`.
- An unknown refusal code raises `22023`.
- Missing evidence or a request that is not an owned evidence question returns `not_found` and writes nothing.
- An already refused request returns `unchanged` and writes nothing.
- A request that is not `validating`, has no question, or already has a usage row returns `not_refusable` and writes nothing.
- A successful update returns `refused` and the server sentence.

There is no `INSERT`, `DELETE`, or `UPDATE` of `campaign_evidence`. There is no write to `mia_usage`, `mia_test_budget`, or `mia_reservation_reconciliation`. There is no change to policies, roles, or table grants. The comment text changes. `ALTER FUNCTION ... OWNER TO mediaiq_evidence_owner` names the current owner.

The request update trigger `mia_request_transition_guard` allows `validating` to `refused` and does not write the evidence row. It does not recreate the removed exchange update.

The function runs in the caller's transaction. The migration file itself is three statements. This review did not execute them.

## 5. Current versus replacement function comparison

**Verified.** The live definition was read with `pg_get_functiondef`. It matches the body in `20261122161000_refuse_validated_mia_question.sql`. The replacement matches that body with the evidence update removed.

| Area | Current function | Proposed replacement |
|---|---|---|
| Signature | `private.refuse_validated_mia_question(uuid, uuid, uuid, text)` | Same |
| Request update | Sets the owned validating request to `refused` with the server sentence and `server_refusal` reference | Same |
| Evidence-row update | Sets `latest_question`, `latest_answer`, and `latest_exchange_at` | No update of those columns |
| Owner validation | Evidence and request must belong to `p_owner_id` | Same |
| Request status | `refused`, `unchanged`, or `not_refusable` | Same |
| Return contract | Four columns: request id, state, result code, rendered text | Same |
| Error behavior | `22023` for null ids or an unknown code | Same |
| Reservation effects | No usage insert and no budget update | Same |

The comment text also changes. That does not change execution. No other behavioral difference was found.

## 6. Function security review

**Verified on the established function and in the migration text.**

| Property | Established function | Migration |
|---|---|---|
| Security mode | `SECURITY DEFINER` | `SECURITY DEFINER` |
| Owner | `mediaiq_evidence_owner` | `ALTER FUNCTION ... OWNER TO mediaiq_evidence_owner` |
| Search path | `""` | `set search_path = ''` |
| Schema qualification | `private` tables and `pg_catalog` calls | Same |
| Signature | Four arguments | Unchanged |

`mediaiq_evidence_owner` is not a superuser and does not have `BYPASSRLS`. The migration does not grant `BYPASSRLS` to any role. `service_role` and `postgres` already have `BYPASSRLS` on this database. That is existing platform state, not a change in this file.

Referenced objects in the replacement are schema-qualified. The public wrapper is not modified.

## 7. Execution grant and ACL review

**Verified for the current database. Not verified after replacement.**

Current private-function ACL: `{mediaiq_evidence_owner=X/mediaiq_evidence_owner}`.

| Role | Execute on private function | Execute on public wrapper |
|---|---|---|
| `public` | No | No |
| `anon` | No | No |
| `authenticated` | No | Yes |
| `service_role` | No | No |
| `mediaiq_evidence_writer` | No | No |

`20261205233000_verified_session_owner.sql` revokes `EXECUTE` on private functions from `mediaiq_evidence_writer` and grants the public wrapper to `authenticated`. The Milestone 30 statement that the writer grant from `20261122161000` is still present does not match this database.

The new file contains no `GRANT` and no `REVOKE`. PostgreSQL documents that `CREATE OR REPLACE FUNCTION` does not change existing ownership or permissions. This review did not execute the replacement, so preservation of the ACL is **not verified**. The file does not grant `anon`, `authenticated`, or `service_role` on the private function, and it grants no table privilege.

## 8. Owner validation and RLS review

**Verified in source. The foreign-owner result was not re-executed on the established database.**

`public.refuse_validated_mia_question(uuid, uuid, text)` is unchanged. It is `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with an empty search path. It reads `private.current_session_owner()`, raises `28000` when that value is null, and passes that session owner into the private function. The caller does not supply an owner id.

The private function still requires the evidence row and the request row to belong to that owner. A call with another owner's id returns `not_found` without writing. Milestone 30 exercised that return on a disposable superuser session. This review did not repeat it.

The migration does not alter policies. Existing RLS on `campaign_evidence` and `mia_request` remains the session-owner policies from `20261205233000`. The definer function still runs as its owner, which is the existing model. This file does not weaken those policies and does not add a `service_role` path.

## 9. Migration ordering and compatibility

**Verified.**

- The version is unique and sorts after the latest applied migration, `20261207073000`.
- `private.refuse_validated_mia_question` already exists with the same signature.
- No later file recreates or drops it.
- The replacement does not reference an object introduced after `20261208172000`.
- The application calls `public.refuse_validated_mia_question` and accepts only `refused` or `unchanged` with state `refused` and a sentence. `not_found` and every other result still throw. The return shape is compatible.
- `src/server/db/session-query.ts` maps the public function to evidence id, request id, and code. That mapping still matches the wrapper.

`supabase/tests/mia_refusal_retrieval.sql` in the working tree calls the private function as `mediaiq_evidence_writer` and expects an empty exchange to stay empty. Writer execute is already false on the established database, so that test is not evidence of the live privilege path. The application path is the public wrapper.

## 10. Historical data integrity checks

**Verified read-only, before and after the review queries.**

| Record | State |
|---|---|
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | `refused`, references `[]`, sentence `That response could not be checked against the saved evidence.` |
| `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed`, `result_not_stored` |
| Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301` | Source 142 bytes, spend `20.00`, clicks `300` |
| Harbor exchange digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` at the start and the end of the review |
| Budget | Reserved and hold amounts are zero. Spent amounts are PHP `0.00368192` and USD `0.0000523` |
| Usage | One row has an HTTP status |

The live function still contains `latest_question = current_question`. No historical row was rewritten.

## 11. Milestone 30 test-evidence assessment

**Verified by reading the test, not by re-running it.**

`npm run test:refusal-exchange` creates container `mediaiq-refusal-exchange-pg` on `127.0.0.1:55435`, database `postgres`, PostgreSQL 17. It builds empty tables, applies the replacement as the container superuser, and calls the private function as that superuser.

What that test proves:

- The replacement body does not change an existing factual `latest_question` or `latest_answer`.
- A recommendation refusal is stored on the request with a `server_refusal` reference.
- A repeated call on the same request returns `unchanged`.
- A second new request can also be refused without changing the factual exchange.
- A first refusal on an empty exchange leaves that exchange null.
- A foreign owner receives `not_found`.
- `private.refuse_mia_selection` for `missing_source` stores the revenue sentence and leaves the factual exchange in place. That is the selection function, which already omitted the exchange update.
- The fixture usage count stays 0 and the fixture budget numbers stay unchanged.

What it does not prove:

- Application caller behavior. The test does not call `public.refuse_validated_mia_question` or `persistValidatedRefusal`.
- The established ACL. The function is created fresh and executed as superuser. Writer, `anon`, `authenticated`, and `service_role` privileges after replacement are not asserted.
- Empty facts or malformed provider references. Those use `record_mia_attempt_outcome` with a null question, which is covered by the application lifecycle tests, not by this SQL function.
- A two-session race. Removing the evidence update means this function can no longer overwrite the exchange at any time. A completed factual write can still be overwritten by a later completed factual write because the evidence row has one exchange slot. This review does not claim that every concurrency case is resolved.

## 12. Independent disposable test results

**Not completed.** An empty PostgreSQL 17 container named `mediaiq-m31-review-pg` was started on `127.0.0.1:55436` so the ACL and non-superuser apply path could be tested. The migration was not applied to it. The container and its volume were removed. Port 55436 is not 54322 and is not in 54329–54334.

Because that apply did not run, preservation of the ACL and success of `ALTER FUNCTION ... OWNER` for a non-superuser member without `SET` remain **not verified**.

## 13. Application caller compatibility

**Verified. No application change is required for the return contract.**

- Recommendation, benchmark, prediction, and causal refusals still call the public wrapper before any provider client is constructed.
- The four server sentences are unchanged in the replacement.
- Revenue and other selection refusals still use `public.refuse_mia_selection`.
- Each refusal remains its own request row.
- Follow-up still requires a question, an answer, and an exchange time, and still rejects refusal sentences, the unsupported-question sentence, and the ambiguous-question sentence.
- Invalid provider output still records a refusal with a null question, so `record_mia_attempt_outcome` does not write the exchange.
- After a future apply, a recommendation that follows a validated answer would leave that answer on the evidence row. A recommendation that is the first question would leave the exchange empty. The refusal would still be on the request. No code change is required for that result.

No direct incompatibility was found. No application file was edited.

## 14. Exact future application plan

**Not executed. Requires separate owner approval.**

1. Recompute SHA-256 of `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql` and require `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2`.
2. Confirm the target is container `supabase_db_MediaIQ`, database `postgres`, PostgreSQL 17.12, published port 54322. Stop if the container, database, or port differs.
3. Confirm `supabase_migrations.schema_migrations` does not contain `20261208172000` and that `20261207073000` is the latest applied version.
4. Save `pg_get_functiondef` for the private function and the public wrapper.
5. Save `proacl`, owner, `prosecdef`, `proconfig`, and `has_function_privilege` for `public`, `anon`, `authenticated`, `service_role`, and `mediaiq_evidence_writer`.
6. Take a recovery copy before any apply. None exists now. See section 15.
7. On a new disposable PostgreSQL 17, reproduce the established owner, the owner-only ACL, and a non-superuser applier with inherit false and set false. Apply this file in one transaction. Require the ACL to be unchanged and the evidence update to be gone. If that applier cannot run the file, stop. Do not edit this migration without a separate approval.
8. Apply only to the confirmed local database, in one transaction, through the local migration runner. Do not use `supabase db push --remote`. Do not apply to a hosted project. Do not apply statement by statement outside a transaction.
9. Compare the new private definition with the saved definition. The only body change must be the removed evidence update.
10. Compare owner, security mode, search path, and ACL with the saved baseline. Stop if any grant appears for `anon`, `authenticated`, `service_role`, or `mediaiq_evidence_writer` on the private function.
11. Read R1, the earlier failed request, and Harbor. Their states, references, sentences, source length, spend, and clicks must be unchanged.
12. Prove owner isolation with new disposable rows, or with the disposable result from step 7. Do not use Harbor for a write test.
13. Read reserved, hold, and spent amounts and the usage-row count. They must match the pre-application values.
14. Exercise a local recommendation refusal only on disposable evidence, with a provider client that throws if invoked. Confirm the server sentence and confirm a prior factual exchange on that disposable row is unchanged.
15. If the migration transaction fails, the old function must remain. If an applied function is wrong, restore the previous body with a new forward migration taken from `20261122161000`. Do not edit an applied migration file.

## 15. Backup and recovery assessment

**Verified: no local backup is present.**

The only catalog relation whose name contains `backup` is `pg_catalog.pg_stat_progress_basebackup`. That is a progress view, not a saved backup. `pg_dump` 17.12 is installed in the database container, so a logical dump can be taken. This review did not take one. No point-in-time recovery configuration was found for the local database. The hosted backup note from 6 December 2026 says no hosted backup was taken and does not establish a local backup.

Before application, save at least the function definition, the ACL, and a logical dump of the local database. Keep that dump outside the repository and do not print its connection information. Function-level recovery is the previous body in `20261122161000`, applied later as a new migration if the owner approves a reversal. That is not a substitute for a dump.

## 16. Remaining risks and unknowns

- ACL preservation after `CREATE OR REPLACE` is not verified by execution.
- Success of this file when run as the local `postgres` role is not verified. That role is not a superuser, does not inherit `mediaiq_evidence_owner`, and cannot set that role. The owner lacks `CREATE` on schema `private`.
- The single evidence exchange can still be replaced by a later completed factual outcome. This migration removes only the refusal overwrite.
- A two-session test was not run.
- The quality-notes packet gap is unchanged.

## 17. Files changed

- `docs/submission/milestone-31-migration-review-and-application-readiness.md`

The migration file was not modified. No second migration was created. No application source was modified.

## 18. Explicit statement that no persistent database was modified

**Verified.** All established-database statements were reads. `schema_migrations` still has no `20261208172000`. The live function still assigns `latest_question`. The Harbor exchange digest is unchanged. The disposable container received no migration and was removed. Hosted databases were not contacted. Ports 54329–54334 were not used.

## 19. Milestone outcome

**CONDITIONAL.** The SQL change is limited to removing the evidence-exchange overwrite, and the current security boundary was read and compared. The file is not approved for application until a disposable run proves ACL preservation and a successful apply by the role that will run it. Owner approval remains required after that demonstration.

## 20. Production-readiness status

**NO-GO.** The established database still has the old function. No live provider validation was run.
