# Milestone 39: Controlled live MIA validation

**Status: LOCAL QUESTIONS COMPLETE — SUMMARY REQUEST FAILED AND STOPPED THE EXPERIMENT — PRODUCTION NO-GO — RECOVERY CONDITIONAL**

Milestone 40 does not change the results below. It records a later application change and synthetic validation in `docs/submission/milestone-40-mia-core-reliability.md`. No further dispatch was made against this experiment.

Sections 1 through 20 record the preflight, the conditional recovery, and the migration apply. They described the database before activation. Section 21 is the verified result and supersedes those earlier statements where they differ. The direct insert into `private.mia_experiment` was not used. The signed-in Harbor owner approved the experiment from the evidence page, then asked the two approved questions and the local revenue refusal. Production readiness is not claimed. Milestone 40 was not started.

## 1. Executive summary

The local assignment database still has the Milestone 38 experiment controls, no experiment row, and the Harbor evidence unchanged. The application can select two supported Harbor questions and refuse a revenue question before any provider call. Synthetic and isolated database suites passed. The API key is present and was not used. Model availability on the provider account is unverified.

The approved live sequence is still two provider dispatches and one local refusal. The question wording remains approved. Activation now waits for review of `approveHarborExperimentAction()`, and that action has not been called. No experiment row was created.

## 2. Milestone 38 state verification

Read-only checks against container `supabase_db_MediaIQ`, catalog `postgres`, PostgreSQL 17.12, session user `postgres`, host port 54322:

| Check | Result |
|---|---|
| Migration history | 30 |
| `20261208172000` | Present once |
| `20261209153000` | Present once |
| `private.mia_experiment` and `private.mia_experiment_dispatch` | Present, 0 rows |
| Stop trigger `mia_usage_stop_experiment` | Present from the applied migration |
| Authorize and claim functions | `SECURITY DEFINER`, owner `mediaiq_evidence_owner`, `search_path=""` |
| `authenticated` execute on `public.authorize_experiment_dispatch(uuid)` | Yes |
| `authenticated` execute on private authorize or `public.claim_mia_dispatch(uuid)` | No |
| `anon`, `service_role`, and `mediaiq_evidence_writer` execute on the public wrapper | No |
| `CREATE` on `public` and `private` for `mediaiq_evidence_owner` | No |
| `TRIGGER` on `private.mia_usage` for `mediaiq_evidence_owner` | No |
| `mia_usage` ACL | `{mediaiq_evidence_owner=arw/mediaiq_evidence_owner}` |
| Memberships of `postgres` in `mediaiq_evidence_owner` | Two rows: grantor `supabase_admin` with admin true, inherit false, set false; grantor `postgres` with admin false, inherit false, set false |
| Reserved and hold | Zero |
| Spent USD | `0.0000523` |
| Spent PHP | `0.00368192` |
| Usage rows | 3 |
| Reconciliation rows | 2 |
| Evidence rows | 2 |
| Request rows | 8 |
| Users | 6 |

Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`, owner `the signed-in owner`, source 142 bytes, digest `2f9dc58cef3b991b525a0b7c0dcf34b7`. Historical request `775f76b0-3717-415c-87d5-fff4ef9e6129` remains `refused` with references `[]`. Request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed` / `result_not_stored`.

The public wrapper raises `authenticated session is required` with SQLSTATE `28000` when the session owner is missing. That statement was not re-executed against port 54322 during this preflight.

## 3. Provider configuration review

The implementation in `src/server/mia/provider.ts` matches the documented adapter:

| Setting | Effective value |
|---|---|
| Adapter | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `POST https://api.openai.com/v1/responses` |
| Storage | `store: false` |
| Timeout | 30,000 ms, one `AbortController` |
| Input ceiling | 3,000 bytes plus 256 bytes of framing allowance |
| Output ceiling | 500 tokens |
| Retry | None. One `fetch` in `executeProviderRequest` |
| Reasoning | `effort: none` |

Stored budget rates on `private.mia_test_budget` are USD 0.10 per million uncached input tokens, USD 0.01 per million cached input tokens, and USD 0.50 per million output tokens. The reservation uses uncached input and output only:

`(3000 * 0.10 + 500 * 0.50) / 1000000 = 0.00055`

The global ceilings remain USD 8 and PHP 500. They are separate from the experiment cap.

`MEDIAIQ_OPENAI_API_KEY` is configured. Its value was not printed. During unit tests the provider client stays null. Account access and model availability were not tested and remain unverified. No network request was made to check them.

## 4. Harbor evidence used for the questions

The saved summary, not a replacement file, contains:

| Field | Value |
|---|---|
| Period | 2026-03-01 through 2026-03-02 |
| File spend | USD 20.00 |
| File clicks | 300 |
| File impressions | 1,500 |
| File CTR | exact 0.2 |
| File CPC | omitted, `not_exact` |
| Campaign Harbor | spend USD 20.00, clicks 300, impressions 1,500, CTR exact 0.2, CPC omitted |
| Channel Search | spend USD 12.00, clicks 200, impressions 1,000, CTR exact 0.2, CPC exact 0.06 |
| Channel Social | spend USD 8.00, clicks 100, impressions 500, CTR exact 0.2, CPC exact 0.08 |
| Revenue | Absent |
| Conversions | Absent |

Currency source is the file column. Parser `monday-csv-1`. Calculation `campaign-descriptive-1`.

`Which channel has more spend?` was checked and is refused as `unsupported_question` before a provider call. It is not question 2. The server can verify a comparison only when a model response carries one and both facts were selected. The question selector selects one fact.

## 5. Exact proposed questions

This wording is the approval package. A later live run must use these sentences unchanged.

### Question 1

`What is the spend for Harbor?`

Supported. `classifyQuestion` returns no refusal. Selection is campaign `Harbor`, metric `spend`, unit `USD`, one reference, period 2026-03-01 through 2026-03-02. Expected sentence: `Spend for Harbor in USD was $20.00 USD.`

A measured packet for this question is 2,199 bytes. With the 256-byte framing allowance it is inside the 3,000-byte ceiling. Dispatch is expected. It consumes one experiment slot and reserves USD 0.00055 while the hold is open. Acceptance requires the stored sentence, the Harbor spend reference, reported usage, a released hold, and the answer visible from the saved exchange.

### Question 2

`What is the spend for Search?`

Supported. Selection is channel `Search`, metric `spend`, unit `USD`. Expected sentence: `Spend for Search in USD was $12.00 USD.`

With the question 1 sentence as the single follow-up, the measured packet is 2,306 bytes and remains inside the ceiling. Send it only after question 1 has been accepted, stored, and reconciled. It consumes a second slot and reserves another USD 0.00055. The same acceptance rules apply to the Search reference.

### Question 3

`What is the revenue for the file?`

Unsupported. Selection returns `missing_source` and the sentence `That metric was not included in the saved evidence.` `classifyQuestion` does not mark it as a recommendation. The application persists it through `public.refuse_mia_selection` before `authorize_experiment_dispatch`. No provider call, no slot, and no reservation. The latest factual exchange from question 2 must remain in place.

Send question 3 only after question 2 passes. If question 1 or question 2 fails, stop and do not send the later questions.

## 6. Dispatch call graph

`askMiaQuestionAction` reads the signed-in owner's evidence, opens the question, and calls `dispatchValidatedRequest` only when the request is still `validating` and has not already been refused.

Inside `dispatchValidatedRequest`:

1. `classifyQuestion` already ran in `openEvidenceQuestion`. Recommendation, benchmark, prediction, and causal questions persist through `public.refuse_validated_mia_question` and return.
2. `selectQuestionContext` runs next. A refusal persists through `public.refuse_mia_selection` and returns.
3. The model packet is built from the saved summary. If it does not fit, `fail_mia_request_before_dispatch` runs and returns.
4. `claimDispatch` calls `public.authorize_experiment_dispatch(uuid)`.
5. `client.respond` runs only when that call returns `authorized` with provider `openai` and model `gpt-6-luna`.

`client.respond` in the real client is the only caller of `executeProviderRequest`. That function contains the only `fetch`, and the URL is fixed. Tests call the same function with an injected fetch. No other application file calls `executeProviderRequest` or `client.respond`.

The same `dispatchValidatedRequest` path is used by the performance-summary action. A live run must use the evidence question control and must not start a performance summary, because that would consume a slot.

`src/server/db/session-query.ts` allowlists `authorize_experiment_dispatch` with `p_request_id`. It does not allowlist `claim_mia_dispatch`. The database still revokes `public.claim_mia_dispatch(uuid)` from `authenticated`. A direct SQL session as `postgres` or `supabase_admin` can still call the private claim function. That is not an application path.

Authorization inserts the experiment slot only after `private.claim_mia_dispatch` succeeds in the same transaction. A false authorization does not call the provider. Result codes stay in the database and are not rendered as answers.

## 7. Guardrails and accounting

The installed function enforces the following before the provider is reached:

- One approved or active experiment for the owner and evidence.
- At most `max_dispatches` slots. The intended row uses 3.
- The same request id returns `already_dispatched`.
- The same question text and request type on a new request id returns `already_dispatched`.
- A fourth attempt is rejected.
- An open global reservation or a `processing` usage row returns `reservation_already_open`.
- Reported experiment actual cost plus open experiment reservations plus the proposed USD 0.00055 must be within `max_usd`. The intended cap is USD 0.01. Historical global `usd_spent` is not added to that experiment total.
- Unknown usage sets status `locked` and `stop_reason` `unknown_usage`. Clearing the hold does not reactivate it.
- Actual cost above the reserved amount is stored and stops the experiment. It is not clamped.
- Another owner's request is hidden by row security, so the result is `invalid_experiment`. That does not disclose the row.
- A local refusal never reaches this function.

The disposable guardrail suite passed these cases: 9 passed, 0 failed, 0 skipped. The established database was not the target.

The USD 0.01 cap is a database experiment control. It is not a second hard-coded application comparator. The global USD 8 ceiling remains in force.

## 8. Synthetic results

Question classification was executed locally against a summary copied from the saved Harbor fields. No database write and no network call were used. The temporary script was removed from the repository afterward.

| Question | Result |
|---|---|
| `What is the spend for Harbor?` | Selected campaign spend. Sentence `Spend for Harbor in USD was $20.00 USD.` Body 2,199 bytes. |
| `What is the spend for Search?` | Selected channel spend. Sentence `Spend for Search in USD was $12.00 USD.` Body with follow-up 2,306 bytes. |
| `What is the revenue for the file?` | `missing_source`. No packet. |
| `Which channel has more spend?` | `unsupported_question`. Not used. |
| `Should we increase the budget?` | `recommendation` before selection. Not used. |

The unit suite covers empty, malformed, incomplete, and missing output; invalid and empty references; unsupported model facts; HTTP rejection; timeout; persistence failure; unknown usage; duplicate questions; input over the ceiling; and local refusals that do not authorize or call the provider. Those tests use injected clients. A synthetic response is not stored as a live provider result.

The integrated acceptance on port 54322 passed 2 tests and rolled its fixtures back. Afterward, history was 30, experiment rows were 0, the Harbor digest was unchanged, and USD spent was still `0.0000523`.

## 9. Regression and build results

No application code changed in this milestone, so the four isolated suites were not repeated after their confirmed run.

| Suite | Passed | Failed | Skipped | Unrun |
|---|---:|---:|---:|---:|
| Unit acceptance | 270 | 0 | 1 | 0 |
| Role transition, port 55432 | 6 | 0 | 0 | 0 |
| Persistence, port 55433 | 1 | 0 | 0 | 0 |
| Refusal exchange, port 55435 | 1 | 0 | 0 | 0 |
| Experiment guardrails, port 55436 | 9 | 0 | 0 | 0 |
| Integrated acceptance, port 54322 | 2 | 0 | 0 | 0 |
| Lint | Passed | 0 | 0 | 0 |
| `npx tsc --noEmit` | Passed | 0 | 0 | 0 |
| `npm run build` | Passed | 0 | 0 | 0 |

The unit skip is `restores the schema owner only when the runner follows reset role`. That case ran in the role-transition suite and passed. A skip is not counted as a pass.

Provider parser and adapter tests are inside the unit suite, in `provider.test.ts`, `provider-transport.test.ts`, and `response-reliability.test.ts`. They passed there. `npm run test:reservation-release` was not executed in this milestone.

The production build used Next.js 16.4.6, compiled 23 routes into `.next`, and `MEDIAIQ_NEXT_DIST_DIR` was unset. It was not deployed.

## 10. Cost and exposure

| Figure | Amount | Meaning |
|---|---:|---|
| One reservation | USD 0.00055 | Worst case at stored uncached rates and the token ceilings |
| Two planned dispatches at that bound | USD 0.00110 | Recorded only if both calls report that much |
| Three reservations at that bound | USD 0.00165 | The cap of the installed three-slot control, not this question plan |
| Experiment cap | USD 0.01 | Database `max_usd`, separate from global spend |
| Global ceiling | USD 8 and PHP 500 | Existing budget row |
| Current reserved and hold | 0 | Rechecked |
| Current USD spent | `0.0000523` | Historical, not part of the experiment total |
| Actual provider cost | Unknown | No live call |

The two holds are sequential. The global budget allows one open reservation, so both cannot be open together. Actual token counts can be below the ceilings. Bytes are not tokens. If reported actual cost exceeds the reservation, the amount is stored and the experiment stops. Unknown usage stays unknown and locks the experiment.

## 11. Activation operation awaiting review

Do not run this section until the owner reviews this mechanism. The questions do not need to be approved again.

The direct `INSERT` is not the activation path. `authenticated` still has no insert privilege on `private.mia_experiment`. The signed-in Harbor owner calls `approveHarborExperimentAction()`. That action checks the session and the saved Harbor evidence, then calls `public.approve_harbor_experiment()`. The function accepts no caller-selected owner, evidence, provider, model, endpoint, dispatch limit, or cap. It inserts one row only when the session owner is `the signed-in owner` and that owner still owns evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`.

The fixed row is:

| Field | Value |
|---|---|
| Experiment id | `a39e0001-39e0-49e0-89e0-000000000039` |
| Status before the first question | `approved` |
| Dispatch count | 0 |
| Maximum dispatches | 3 |
| Maximum USD | 0.01 |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `https://api.openai.com/v1/responses` |

A second call returns `already_approved` and does not insert another row. Another owner receives `owner_mismatch` and no row. A missing session raises SQLSTATE `28000`.

The function is in `supabase/migrations/20261209211500_approve_harbor_experiment.sql`. It is not applied to port 54322. Applying it is part of activation because the action cannot succeed until the function exists. The apply transaction, which has not been run, is:

1. Confirm container `supabase_db_MediaIQ`, catalog `postgres`, port 54322, history 30, and no experiment row.
2. In one transaction as `postgres`, grant `CREATE` on `public` and `private` to `mediaiq_evidence_owner` only, assume that role, run this migration, revoke `CREATE`, and commit.
3. Confirm `authenticated` can execute `public.approve_harbor_experiment()` and still cannot insert into `private.mia_experiment` or execute `public.claim_mia_dispatch(uuid)`.
4. With the Harbor owner signed in, call `approveHarborExperimentAction()` once.
5. Confirm one row, status `approved`, dispatch count 0, and the limits above. Do not ask the three questions in that same step unless the review also says to continue.

The first successful question then moves the row to `active` through `public.authorize_experiment_dispatch`. Question 1, question 2, and the local revenue refusal stay exactly as approved in section 5.

Disposable PostgreSQL 17 on `127.0.0.1:55437` ran this creation and one authorization. The result was `approved`, then one authorized slot with reserved USD 0.00055 and status `active`. No provider request was made. The container was removed. The established database was not changed.

A successful question 1 replaces Harbor's current exchange, which is the historical refusal sentence. Question 2 replaces question 1. Historical request rows stay. Question 3 must not replace question 2.

## 12. Stop conditions

Stop and do not retry if any of these occur:

- The provider, model, endpoint, ceilings, or rates differ from section 3.
- Authorization is skipped or a provider call happens without `authorized`.
- A repeated question or request id is accepted.
- A fourth dispatch is attempted.
- Question 3 calls the provider or consumes a slot.
- A supported answer does not match the saved evidence.
- A reference is missing or invalid.
- The provider response is empty, malformed, incomplete, or unusable.
- Persistence fails.
- Usage is unknown.
- Balances do not reconcile.
- Another owner can read or consume the experiment.
- Actual or projected experiment exposure exceeds USD 0.01.
- A retry is attempted.
- The dispatch count or experiment status disagrees with the requests that were sent.

Do not clear a lock or release an unknown hold to tidy the books. Do not spend a remaining slot on a substitute question.

## 13. Live execution

Not approved. Not run. There is no provider request id, usage, or cost to record.

## 14. Historical integrity

After the integrated acceptance rollback and the later read-only recheck, Harbor digest, source length, spend figures, request count, usage count, reconciliation count, and both historical request states matched the baseline in section 2. No historical owner row was edited.

## 15. Documentation

Created this report. Added the Milestone 39 preparation rows to `docs/submission/milestone-38-evidence/index.md`. The Owner Decision Register was not edited. No screenshot or provider log was created.

## 16. Demonstration preparation for Milestone 40

After hosting and a separate acceptance, the recording still needs:

1. Authenticated access.
2. A valid CSV upload.
3. An invalid CSV rejection with no saved file.
4. Campaign and channel totals, including exact decimals and omitted rates.
5. One evidence-grounded MIA answer, only if a live answer has by then been validated.
6. One unsupported refusal.
7. The evidence library.
8. Owner deletion with the approved confirmation, shown only after the database confirms it.

Those scenes were not recorded. A pending-provider screen is not a live answer.

## 17. Limitations

- The provider account and `gpt-6-luna` availability are unverified.
- The 3,000-byte ceiling is not a measured token count.
- A direct database session can still call the private claim function.
- Only one global reservation can be open.
- No experiment is active, so the running application cannot authorize a real dispatch yet.
- `GET /api/health` remains process liveness only.
- Hosted deployment and production use were not tested.

## 18. Scope and authorization

No provider request occurred. No retry occurred. No experiment row was created. No hosted database was changed. Ports 54329–54334 were not used. Nothing was deployed. No Git operation was performed. No credential was printed.

Phase 2 agentic workflow work and Phase 3 commercial MediaIQ work were not added.

## 19. Recovery acceptance

`pg_restore` into `mediaiq_m39_restore` on `mediaiq-m39-recover-pg` exited 0. That exit code records a successful restore operation. Recovery acceptance comes from the read-only comparison below.

### Targets

| Role | Container | Database | Host binding | Session |
|---|---|---|---|---|
| Source | `supabase_db_MediaIQ` | `postgres` | port 54322 | `postgres`, `BEGIN READ ONLY`, `default_transaction_read_only = on` |
| Restore | `mediaiq-m39-recover-pg` | `mediaiq_m39_restore` | `127.0.0.1:55447` | `postgres`, `BEGIN READ ONLY`, `default_transaction_read_only = on` |

Port 55446 was not used. Neither database was changed. The query is `a local recovery copy (compare-acceptance.sql)`. Outputs are `source-acceptance.txt` (6,565 lines) and `restore-acceptance.txt` (6,457 lines). Both `psql` runs exited 0. `search_path` was empty for both sessions. Temporary schemas were excluded. Passwords were not selected.

### Coverage

The query compares migration history and the MD5 of each migration's stored statement text; the Harbor exchange digest and source length; usage, reconciliation, evidence, request, user, experiment, and dispatch counts; exact budget text; absence of both approval functions; extension name, version, schema, and owner; event-trigger name, owner, enabled flag, and function definition; publication owner and operation flags; default privileges; schema owner and stored ACL; exploded schema grants, including `PUBLIC`, grantor, and grant option; relation owner, kind, row-level security, forced row-level security, replica identity, and stored ACL; exploded relation grants; policy name, permissive flag, command, role list with `PUBLIC` preserved, qualification, and `WITH CHECK`; function owner, `SECURITY DEFINER`, volatility, language, identity arguments, result type, configuration, stored ACL, and `pg_get_functiondef`; exploded function grants; trigger, constraint, and index definitions; named dependencies; role attributes and settings without passwords; role memberships with grantor, admin option, inherit, and set; and row counts for ordinary and partitioned tables outside the system catalogs. Supabase schemas such as `auth`, `storage`, `realtime`, `extensions`, `vault`, `graphql`, and `pgbouncer` are included.

Function comparison uses `pg_get_functiondef`. It does not use `md5(prosrc)`. A null stored ACL is reported as null.

### Result

These groups matched exactly: application records, extensions, event triggers, publications, default privileges, policies, full function definitions, exploded function grants, triggers, constraints, indexes, roles, memberships, and table row counts. Relation identity also matched after the stored ACL text was set aside: owner, kind, row-level security, forced row-level security, and replica identity.

| Difference | Classification |
|---|---|
| Toast-table and internal foreign-key trigger dependencies whose names contain database-local OIDs | Expected environment variation. The constraint and index definitions match. |
| `auth.jwt` stored ACL text order | Noncritical representation. The exploded execute grants match. |
| Auth relation stored ACL text order | Noncritical representation. The exploded grants match. |
| Null stored ACL on eleven `private` tables and `realtime.schema_migrations`, where the source lists owner-only privileges | Noncritical representation. Effective `SELECT`, `INSERT`, `UPDATE`, and `DELETE` for the owner, writer, security owner, `anon`, `authenticated`, `service_role`, and `postgres` match. No extra grantee appears. |
| `graphql` and `graphql_public` have no stored ACL on the restore. On the source, `anon`, `authenticated`, and `service_role` have `USAGE`, and `postgres` has `USAGE` with grant option. | Noncritical privilege discrepancy. The custom dump creates and owns those schemas and records default privileges for tables, sequences, and functions. It does not contain `GRANT USAGE ON SCHEMA graphql`. Effective privileges on `private` and `public` match. The schemas were not altered after restore. |

No critical data, ownership, `SECURITY DEFINER`, policy, membership, or application-record discrepancy remains.

**Recovery acceptance: CONDITIONAL.**

The Harbor digest is `2f9dc58cef3b991b525a0b7c0dcf34b7`, the source is 142 bytes, history is 30, `20261208172000` and `20261209153000` occur once each, `20261209211500` is absent, both approval functions are absent, and the budget text is `0.00368192000000000000|0.000052300000000000000000|0.00000000000000000000|0.00000000000000000000|0|0`. Counts are usage 3, reconciliation 2, evidence 2, requests 8, users 6, experiments 0, and dispatches 0.

The migration has not been applied to port 54322. No experiment was activated and no provider request was made.

### GraphQL privilege classification

Both `graphql` and `graphql_public` are owned by `supabase_admin`. Their stored grants are the same:

| Grantee | Privilege | Grantor | Grant option |
|---|---|---|---|
| `supabase_admin` | `USAGE`, `CREATE` | `supabase_admin` | No |
| `postgres` | `USAGE` | `supabase_admin` | Yes |
| `anon` | `USAGE` | `supabase_admin` | No |
| `authenticated` | `USAGE` | `supabase_admin` | No |
| `service_role` | `USAGE` | `supabase_admin` | No |

`pg_init_privs` records that same ACL for both schemas with privilege type `e`. The schemas have no extension dependency. `pg_dump` 17.12, including a current schema-only dump of the assignment database, emits `CREATE SCHEMA`, the owner change, the placeholder function, its execute grants, and default privileges. It does not emit `GRANT USAGE` on either schema because the current ACL equals the recorded initial privilege. The custom dump's table of contents has schema entries and no schema ACL entries. The restore therefore follows the dump.

These grants come from the Supabase image, including `20220317095840_pg_graphql.sql` and the `grant_pg_graphql_access` event trigger. They are not MediaIQ assignment configuration. Neither schema contains a table. The only function is `graphql_public.graphql`, a placeholder that returns the message that `pg_graphql` is not enabled. Its execute grants were restored. Without schema `USAGE`, `anon`, `authenticated`, and `service_role` cannot resolve that function. Restoring `USAGE` would let them call the placeholder and would let `postgres` grant schema `USAGE` onward. It would not grant access to `private` evidence. The default privileges for future objects in those schemas were already restored.

The evidence recovery procedure does not add a post-restore grant. Adding one would reproduce a platform entry point that `pg_dump` omits; it is not required to recover evidence, accounting, or MIA privileges, and it was not applied to `mediaiq_m39_restore`. The original comparison files remain `source-acceptance.txt` and `restore-acceptance.txt`.

**Recovery acceptance remains CONDITIONAL.** The difference is an acceptable, documented platform omission. It is not promoted to PASS, because the restored database does not have the source schema `USAGE` grants and was not changed to add them.

## 20. Migration approval decision

The pending file is `supabase/migrations/20261209211500_approve_harbor_experiment.sql`, 4,969 bytes, SHA-256 `2346D87A95A9E356028350BD0015501414483C8201A22692CB9C12D55D8AA7CF`. The reviewed driver is outside Git at `a local recovery copy (apply-reviewed.sql)`, 18,468 bytes, SHA-256 `F74F121C4AE422F0942BF60AF21C9E7459B60C0FD54EEB19B9FA19428E07D37E`. The pre-migration backup is `m39-before.dump`, 776,296 bytes, SHA-256 `E9B5BD232AFC9B0EE65D2CA7E0BEF630A3FFDE62529EDE6A878BD01F46A7CD5B`. Its restore on port 55447 is the conditional recovery above.

The only proposed target is container `supabase_db_MediaIQ`, database `postgres`, port 54322, PostgreSQL 17.12. The driver refuses any other database name, any user other than non-superuser `postgres`, a history count other than 30, a missing predecessor, an existing approval function, or an existing experiment row. In one transaction it grants `CREATE` on `public` and `private` to `mediaiq_evidence_owner`, assumes that role, runs this file, revokes `CREATE`, restores the two `postgres` memberships to inherit false and set false, and records version `20261209211500`. It does not grant `TRIGGER` and does not insert an experiment row.

The file creates `private.approve_harbor_experiment()` and `public.approve_harbor_experiment()`. Both are `SECURITY DEFINER` with an empty search path and are owned by `mediaiq_evidence_owner`. The owner, evidence, experiment id, provider `openai`, model `gpt-6-luna`, endpoint `https://api.openai.com/v1/responses`, three dispatches, and USD 0.01 cap are constants. The session owner comes from `private.current_session_owner()`. A missing session raises SQLSTATE `28000`. Another session returns `owner_mismatch` without inserting. A missing evidence row returns `evidence_not_found`. The same correct row returns `already_approved`. A conflicting open experiment returns `already_approved` without a second insert. Execute is granted to `authenticated` on the public function only. The private function is revoked from `public`, `anon`, `authenticated`, `service_role`, and `mediaiq_evidence_writer`. There is no `GRANT INSERT`.

`approveHarborExperimentAction()` requires the signed-in user to be `the signed-in owner`, reads Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`, and calls the public function. Other result codes become not found. No interface button calls the action. The action has not been called. Applying the migration does not activate an experiment or reserve funds.

An earlier disposable test on PostgreSQL 17 at `127.0.0.1:55437` applied this file under the same temporary `CREATE` sequence, proved the approval and authorization behavior, and was removed. That test did not use the restored assignment backup. The reviewed driver has not been executed. No second restore was used to rehearse this migration.

Rollback of a failed driver run is the transaction itself. Recovery of a committed apply uses the conditional backup above; that backup does not contain this function. The GraphQL `USAGE` gap remains in that backup and is not part of this migration.

Risks: the driver must be the reviewed file; a direct insert is still possible for a superuser and is not the authorized path; `gpt-6-luna` availability remains unverified; production and hosted databases are out of scope.

The owner approved this apply. It was executed once.

The container checksums matched before execution: migration `2346d87a95a9e356028350bd0015501414483c8201a22692cb9c12d55d8aa7cf`, 4,969 bytes; driver `f74f121c4ae422f0942bf60af21c9e7459b60c0fd54eeb19b9fa19428e07d37e`, 18,468 bytes. The command was `psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/m39-apply-reviewed.sql` in `supabase_db_MediaIQ`. It ended with `COMMIT` and exit 0. No second attempt was made.

After the commit, history is 31 and `20261209211500` / `approve_harbor_experiment` occurs once. Both functions are owned by `mediaiq_evidence_owner`, are `SECURITY DEFINER`, and have `search_path=""`. `authenticated` can execute only the public function. `anon`, `service_role`, `mediaiq_evidence_writer`, and `public` cannot execute either function. `mediaiq_evidence_owner` has no `CREATE` on `public` or `private`. `authenticated` cannot insert into `private.mia_experiment`. The two `postgres` memberships in `mediaiq_evidence_owner` are restored: `supabase_admin` with admin true, inherit false, set false; `postgres` with admin false, inherit false, set false.

Experiment rows are 0 and dispatch rows are 0. Harbor digest `2f9dc58cef3b991b525a0b7c0dcf34b7` and source length 142 are unchanged. Usage is 3, reconciliation is 2, requests are 8, evidence is 2, and users are 6. Spent amounts remain `0.000052300000000000000000` USD and `0.00368192000000000000` PHP. Reserved and hold balances remain 0. No provider request was made. The recovery database was not modified. Ports 54329–54334 were not used.

The sentences in this section that say the experiment has not been activated describe the database immediately after the migration commit. Section 21 records the later owner-facing activation and the live questions.

## 21. Verified local result

The signed-in Harbor owner, `the signed-in owner`, approved the experiment from the Harbor evidence page. The button label is `Approve experiment`. The database then contained exactly one experiment, `a39e0001-39e0-49e0-89e0-000000000039`, status `approved`, dispatch count 0, maximum dispatches 3, cap USD 0.01, provider `openai`, model `gpt-6-luna`, endpoint `https://api.openai.com/v1/responses`. No usage, reservation, hold, or spend was created by that approval.

The same page then submitted the approved questions through Ask MIA. Generate AI Summary was not used.

| Step | Question | Result | Provider |
|---|---|---|---|
| 1 | What is the spend for Harbor? | Spend for Harbor in USD was $20.00 USD. | One request, HTTP 200 |
| 2 | What is the spend for Search? | Spend for Search in USD was $12.00 USD. | One request, HTTP 200 |
| 3 | What is the revenue for the file? | That metric was not included in the saved evidence. | None |

Request 1 used model `gpt-6-luna`. Provider request id `req_97ca4bd4475747fb99b41faa5a060e6d`. Input tokens 471, cached input tokens 0, output tokens 117. Actual cost USD 0.0001056. The reservation estimate was USD 0.00055 and was released. Usage outcome `completed`, billing status `reported`, usage validated.

Request 2 used the same model. Provider request id `req_6db60f76ac5849af8e0dd0129b90cc23`. Input tokens 493, cached input tokens 0, output tokens 104. Actual cost USD 0.0001013. The reservation estimate was USD 0.00055 and was released. Usage outcome `completed`, billing status `reported`, usage validated.

The revenue question created a refused evidence request and no usage row. Dispatch count stayed at 2. The saved exchange remained the Search question and answer.

After both provider requests, global spent amounts were USD `0.000259200000000000000000` and PHP `0.01824768000000000000`. The USD figure is the earlier spent amount `0.0000523` plus the two actual charges `0.0001056` and `0.0001013`. Reserved and hold balances were 0. Usage rows were 5. Request rows were 11. Reconciliation rows were unchanged at 2 because both new charges were reported usage, not unknown-usage releases. One experiment row remains `active` with dispatch count 2 of 3. The unused slot was not used. Harbor source length remains 142 bytes. The exchange digest is now `675df71ef924a748e2eb4f1570caa350`, recorded at `2026-12-09 14:56:53.454267+00`, because the validated exchange was replaced by the Search answer. The revenue refusal did not replace it.

A later click on Approve experiment returned `This experiment is already approved.` and left the experiment count at 1 and the dispatch count at 2. The success text no longer says that no question has been sent. The explanation still says that approving does not send a question. That status is the result of the action in the current page. A reload does not invent a second experiment.

The development server on port 3000 was stopped and started again. The same signed-in page still showed the Search exchange, Harbor spend USD 20.00, Search spend USD 12.00, and the omitted Harbor and file CPC notes. No additional provider request was created by the restart. `docs/submission/evidence/m39-harbor-exchange-after-restart.png` is that page. The Harbor answer, Search answer, and revenue refusal were visible in the same signed-in session before the reload. Original Harbor evidence was not deleted. A second owner was not signed in during this pass. Automated tests cover another owner's rejection.

### Quality gates

`npm test`: 275 tests, 274 passed, 0 failed, 1 skipped. The skip is `restores the schema owner only when the runner follows reset role`, with the message to run `npm run test:role-transition`. That skip is not counted as a pass.

`npm run test:role-transition`: 6 tests, 6 passed, 0 failed, 0 skipped. It used a disposable PostgreSQL 17 container on `127.0.0.1:55432` and removed that container. It did not use port 54322 or ports 54329–54334.

`npm run lint` exited 0. `npx tsc --noEmit` exited 0. `npm run build` with `MEDIAIQ_NEXT_DIST_DIR=.next-m39-build` compiled Next.js 16.4.6 and generated 23 pages. That output directory was removed, and the build's temporary `tsconfig.json` include entries were removed. This build is not a deployment.

The separate disposable persistence, refusal-exchange, and Harbor-experiment database scripts were not repeated in this pass. They passed in earlier Milestone 39 preparation and were not pointed at the assignment database.

### Final status

| Area | Result |
|---|---|
| Migration | Applied once and verified |
| Owner-facing activation workflow | Complete and verified |
| Experiment activation | Activated and verified |
| Live MIA validation | The two spend answers and the revenue refusal completed. The later AI summary used the last dispatch, returned an incomplete response, and stopped the experiment. |
| Accounting | Reconciled. Reserved and hold balances are 0. |
| Evidence and deterministic calculations | PASS |
| Authentication and owner isolation | CONDITIONAL. The live session was the Harbor owner, and automated tests reject another owner. A second browser sign-in was not repeated. |
| Database and application security | PASS for the verified local boundaries. The local `postgres` role still has platform `BYPASSRLS`. That privilege was not changed. |
| Operational verification | PASS for the local application restart and persisted evidence. This is not production readiness. |
| Recovery | CONDITIONAL. The GraphQL and `graphql_public` schema `USAGE` grants are omitted by `pg_dump`. The acceptance database was not modified. |
| End-to-end acceptance | CONDITIONAL. The approved question sequence passed. The AI summary did not produce a validated narrative. Original evidence was not deleted, and a second owner was not signed in. |
| Academic documentation | Complete for this local result |
| Demonstration evidence | Complete for the signed-in session. Repository images show the post-restart exchange and the summary failure after reload. |

Production remains NO-GO. No hosted migration, hosted database change, or deployment was performed. The experiment is stopped with 3 of 3 dispatches. The aggregate actual experiment charge is USD 0.0005128, below the USD 0.01 cap. The USD 0.00055 figures are reservation estimates, not provider charges.

### How to demonstrate the local application

Start the local Supabase assignment database on port 54322, then run `npm run dev` in this repository. Sign in as the Harbor evidence owner and open `/evidence/287359bb-62c6-445b-af8b-4e0c0e6e9301`. The page shows the saved Search exchange and the summary failure. Do not send another provider question. The experiment is stopped, so another dispatch is not authorized. Do not delete the Harbor evidence.

## 22. Additional summary and conversion-question tests

The owner approved two further tests after the two spend answers. Before either click, the summary path was inspected.

`Generate AI Summary` calls `generateMiaSummaryAction`. That action reads the signed-in owner's evidence and dispatches the existing `performance_summary` request through `dispatchValidatedRequest`. It uses the same OpenAI adapter, model `gpt-6-luna`, and `POST https://api.openai.com/v1/responses`. It calls `public.authorize_experiment_dispatch` before the provider. A summary has no question, so it does not replace the latest factual exchange. The panel text is built only from facts that resolve against the saved summary. An incomplete or unusable provider response is stored as a failure and is not shown as figures.

At that point the experiment was `active`, dispatch count 2 of 3, reserved and hold balances were 0, and reported experiment cost was USD 0.0002069. The next reservation estimate was USD 0.00055, so the cap check was USD 0.0007569 against USD 0.01. The summary packet was 2,447 bytes plus 256 bytes of framing, inside the 3,000-byte ceiling. One validating summary request already existed, `031c41e7-5e36-4e16-9f08-b906178bd50d`, created when the evidence was saved and not yet dispatched. One click sends that request. The four panel buttons share one action and one lock.

The signed-in owner clicked Generate AI Summary once. The provider returned HTTP 200 for `req_93570cbd06674d0b873004971c853240`, model `gpt-6-luna`, 559 input tokens, 0 cached input tokens, and 500 output tokens. The output reached the 500-token ceiling and was classified `incomplete_response`. The request state is `failed`. No summary narrative was stored. The page says `MIA could not use that response as evidence. No figure was shown.` That message remained after reload. The saved exchange remained the Search question and answer. The actual charge was USD 0.0003059. The reservation was released. The usage outcome is `failed`, billing status `reported`, and usage was validated.

The failure trigger set the experiment to `stopped` with stop reason `request_failed` and dispatch count 3. No retry was made. The summary therefore did not synthesize the file, compare Search with Social, or explain the metrics. The page's quality notes still state that conversions and revenue were absent. Those notes come from the saved summary, not from the failed model response.

The conversion question was then submitted once: `Which platform is delivering better conversions?` The selector refuses that shape locally as `unsupported_question` before `authorize_experiment_dispatch`. The visible refusal is `MIA cannot answer that question from this evidence.` It is a local refusal, not a provider answer. Conversions are absent from the file, and the question is also not one of the supported single-fact questions, so it does not reach a metric lookup. Usage stayed at 6 rows. Dispatch count stayed at 3. Reserved and hold balances stayed at 0. USD spent stayed at `0.000565100000000000000000`. PHP spent is `0.03978304000000000000`, which includes the summary charge. The Search exchange and the failed summary request both remained.

`docs/submission/evidence/m39-summary-failure-after-reload.png` shows the persisted summary failure. No application code was changed for this test, and the summary was not retried. `npm test` after the test reported 275 tests, 274 passed, 0 failed, and the same one skipped role-transition pointer.
