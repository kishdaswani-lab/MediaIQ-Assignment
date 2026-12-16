# Milestone 30: Refusal Persistence Integrity and Migration Readiness

Milestone outcome: **PASS**

Production status: **NO-GO**

Labels: investigated, designed, implemented, tested, and verified on a disposable database. **Not applied** to the established local database or any hosted database. **Awaiting owner approval** before that migration is applied anywhere else.

No live provider request was made. R1 was not retried. R2 and R3 were not sent. No deployment or Git operation was performed.

## 1. Executive summary

`private.refuse_validated_mia_question` records a recommendation, benchmark, prediction, or causal refusal on the request row and then copies that refusal onto `private.campaign_evidence.latest_question`, `latest_answer`, and `latest_exchange_at`. That second write replaces a previously validated factual exchange.

The replacement in `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql` keeps the request update and removes the evidence-row update. A prior factual sentence stays on the evidence row. The refusal stays on its own `mia_request` row. The function writes no usage row and does not touch reservation totals.

The replacement was applied only to a disposable PostgreSQL 17 container on `127.0.0.1:55435`, database `postgres`, container `mediaiq-refusal-exchange-pg`. That container and its volume were removed after the test. The established function on `supabase_db_MediaIQ` still contains the exchange assignment. `supabase_migrations.schema_migrations` has no row for `20261208172000`.

## 2. Verified repository and database starting state

**Verified.** The repository root is `the repository` on branch `main`. The working tree was already dirty from earlier milestones. Those files were left in place.

**Verified before any write.** On `supabase_db_MediaIQ`, published port 54322:

- `private.refuse_validated_mia_question` is `SECURITY DEFINER`, owner `mediaiq_evidence_owner`, `search_path=""`, and its body still assigns `latest_question = current_question`.
- Version `20261208172000` is not in `supabase_migrations.schema_migrations`.
- R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` is `refused`, references `[]`, sentence `That response could not be checked against the saved evidence.`
- `aceaa365-7d2f-4d67-99a3-b3fbb838863f` is `failed`.
- Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` has a 142-byte source, spend `20.00`, clicks `300`.
- Reserved and hold amounts are zero. Spent amounts are PHP `0.00368192` and USD `0.0000523`. One usage row has an HTTP status.

The same read-only checks were repeated after the disposable test. The established function still replaces the exchange, and version `20261208172000` is still absent.

## 3. Existing refusal persistence function and caller trace

**Investigated.**

1. `classifyQuestion` returns `recommendation`, `external_benchmark`, `prediction`, or `causal_claim`.
2. `openEvidenceQuestion` calls `persistValidatedRefusal` only for those four codes, before provider dispatch.
3. `refusalAttempt` calls `public.refuse_validated_mia_question(evidence_id, request_id, code)`.
4. The public wrapper resolves the owner with `private.current_session_owner()` and calls `private.refuse_validated_mia_question(owner, evidence, request, code)`.
5. The private function requires a non-null owner, evidence id, and request id, and a known refusal code. It locks the owned evidence row and the owned request. It refuses only an `evidence_question` in `validating` with a question and no usage row. A request that is already `refused` returns `unchanged`.
6. It updates that request to `refused`, sets the server sentence, and stores `[{"kind":"server_refusal","code":...}]`. It does not insert `mia_usage`.
7. The applied function then updates the evidence exchange unconditionally. That is the defect.
8. The return row is `request_id`, `state`, `result_code`, `rendered_text`. The application accepts only `refused` or `unchanged` with state `refused` and a sentence. `not_found` becomes a not-found error. Any other result throws, so the UI does not report success.
9. Question status shows the request's rendered text as a refusal. Follow-up context reads the evidence exchange and rejects refusal sentences, the unsupported-question sentence, and the ambiguous-question sentence.

Revenue and other selection refusals use `private.refuse_mia_selection`. That function already leaves the evidence exchange unchanged. Empty facts and malformed provider output use `record_mia_attempt_outcome` with a null question, so that path does not write the exchange.

## 4. Exact root cause

**Verified.** The defect is the database function contract. The applied function treats the single evidence exchange as replaceable by a server refusal. The update targets the evidence row for that owner, not a prior request id. The request history is not deleted. The factual sentence on `latest_answer` is what is lost.

This is not a caller passing the wrong request id, and it is not the selection-refusal or empty-facts path.

## 5. Current persistence semantics

**Verified on the established database.** One evidence row holds one exchange: `latest_question`, `latest_answer`, and `latest_exchange_at`. Each interaction is a `mia_request` row. Follow-up reads the evidence exchange. A completed factual outcome writes that exchange only when both the question and the answer are non-null. The applied recommendation function always writes it.

## 6. Intended persistence contract

**Designed.**

- A validated factual answer on the evidence row survives a later local refusal.
- The refusal is stored on its own request row.
- An invalid provider response does not write the exchange. The application already passes a null question for that case.
- A failed or unconfirmed write throws. The UI does not show an unsaved answer as saved.
- Follow-up uses only a completed factual exchange. Refusal sentences are not prior answers.
- Another owner cannot update or read the request. The public wrapper uses the session owner.
- The refusal function creates no usage row and does not change reserved, hold, or spent totals.
- Historical rows, including R1 and the earlier failed request, are not rewritten.

## 7. Design alternatives considered

| Option | Trade-off |
|---|---|
| Stop this function from updating the evidence exchange | Smallest change. Request history remains the interaction record. The evidence exchange remains the last validated answer. A first question that is a recommendation leaves the exchange empty; the refusal is still on the request. |
| Update the exchange only when it is null | Preserves a later factual answer, but a first refusal would still be stored as the evidence exchange and could be mistaken for a validated answer. |
| Add separate validated-answer columns | Distinguishes the two ideas in the schema, and requires a broader migration than this defect needs. |
| Match refusal sentences in SQL | Duplicates the application sentence list inside the database and is brittle. |

## 8. Selected correction and rationale

**Selected and implemented.** The first option. `CREATE OR REPLACE` keeps the request update, the owner checks, the state checks, the usage guard, and the return shape, and deletes the `campaign_evidence` update.

The latest interaction is the `mia_request` row. The last validated factual answer is the evidence exchange, written only by a completed factual outcome. They are no longer the same write.

A repeated call on an already refused request returns `unchanged` and does not insert a second row. A second new request can be refused separately. Neither call changes the factual exchange.

## 9. Migration contents and security review

**Designed and implemented. Not applied to the established database.**

File: `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql`

The next migration timestamp after the existing history is `20261208172000`. The file replaces one function, sets its comment, and sets the owner to `mediaiq_evidence_owner`. It does not drop columns or tables, rewrite rows, or change other functions.

Security review:

- `SECURITY DEFINER` remains necessary because the function updates `private` tables for the authenticated session through the existing public wrapper.
- `search_path` is empty. Tables and built-ins are schema-qualified.
- The public wrapper still rejects a missing session and passes `private.current_session_owner()`, not a client-supplied owner.
- The private function still checks `owner_id` on the evidence row and the request row.
- `CREATE OR REPLACE` preserves the grants from `20261122161000`: execute for `mediaiq_evidence_writer` only. Public, `anon`, `authenticated`, and `service_role` stay revoked. This migration does not grant any new role.
- RLS is not bypassed beyond the existing definer function. No table privilege is added for `service_role`.

## 10. Disposable database identity and isolation evidence

**Verified before the migration was applied.**

- Container `mediaiq-refusal-exchange-pg`, image `postgres:17`, published `127.0.0.1:55435`.
- Database name `postgres`. Server version starts with `17.`.
- Port 55435 is not 54322 and is not in 54329–54334.
- `private.campaign_evidence` did not exist before the fixture was created.
- The fixture is disposable owner and evidence ids, not Harbor and not R1.

## 11. Migration test results

**Tested.** `npm run test:refusal-exchange`: 1 test, 1 pass, 0 fail, 0 skipped.

| Case | Result |
|---|---|
| A. Completed factual request and evidence exchange | Sentence and spend reference remain after later refusals |
| B. Recommendation refusal | Request `refused`, `server_refusal` reference, factual exchange unchanged |
| C. Revenue selection refusal | `missing_source` sentence on its request; factual exchange unchanged; this path does not call the provider |
| D. Empty facts and malformed references | Covered by the application lifecycle and persistence suites, which refuse without replacing the exchange. This SQL function is not that path |
| E. Foreign owner | `not_found`; Owner A's exchange unchanged |
| F. Repeated refusal | Same request returns `unchanged`. A second request is refused. The factual exchange stays |
| First refusal with an empty exchange | Exchange stays null. The refusal is only on the request |
| G. Concurrent sessions | Not simulated. The corrected function has no evidence-row update, so it cannot overwrite a factual exchange regardless of timing. Both this function and the outcome function lock the evidence row |
| H. Accounting | `mia_usage` count stayed 0. Reserved, spent, and hold amounts stayed at the fixture values |

## 12. Application integration changes

**Verified. No caller change was required.** The return columns are unchanged. `persistValidatedRefusal` still calls `public.refuse_validated_mia_question`. `not_found` and any result other than `refused` or `unchanged` still throw. Follow-up still rejects refusal sentences. Provider invalid responses still pass a null question into the outcome function. Local refusal tests use a provider client that throws if invoked.

## 13. Regression test results

**Tested.**

- Acceptance unit suite: 267 tests, 266 passed, 1 skipped, 0 failed. The skip is `restores the schema owner only when the runner follows reset role`, with the message that it is not a pass until `npm run test:role-transition` runs.
- Role-transition suite: 6 passed, 0 skipped, 0 failed.
- Persistence suite: 1 passed, 0 skipped, 0 failed. It includes the owner-scoped read of another owner's exchange.
- Refusal-exchange suite: 1 passed, 0 skipped, 0 failed.

## 14. Owner isolation results

**Tested.** Owner B's call against Owner A's evidence and request returns `not_found`. The persistence suite confirms Owner A receives no row for Owner B's exchange and request.

## 15. Reservation and usage integrity

**Tested on the disposable fixture.** The refusal function inserted no usage row and left reserved, hold, and spent amounts unchanged. No reservation was created or released.

## 16. Established local database read-only verification

**Verified after the disposable test.** The established function still assigns `latest_question`. Version `20261208172000` is not applied. R1, the earlier failed request, Harbor source length, spend, clicks, reserved and hold zeros, spent amounts, and the single HTTP usage row match the starting check. No write was issued against that database.

## 17. Lint, TypeScript, and production build results

**Verified.** `npm run lint` exit 0. `npx tsc --noEmit` exit 0. `npm run build` exit 0 with `MEDIAIQ_NEXT_DIST_DIR` unset. Next.js 16.4.6 wrote the production build to `.next` and generated 23 pages. This was a local build, not a deployment.

## 18. Files changed

- `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql`
- `src/server/mia/refusal-exchange.integration.test.ts`
- `scripts/refusal-exchange-database.mjs`
- `package.json` (`test:refusal-exchange` only)
- `docs/submission/milestone-30-refusal-persistence-integrity-and-migration-readiness.md`

## 19. Remaining limitations

The established database still runs the old function until the owner approves applying this migration. Until then, a recommendation refusal on that database can still replace a saved exchange.

A recommendation that is the first question leaves the evidence exchange empty. The refusal is visible on the request, not as a validated answer.

A two-session race was not executed. The corrected function cannot overwrite the exchange because it no longer updates that row.

The quality-notes packet gap is unchanged. Production remains NO-GO.

## 20. Required owner approval before applying the migration

Applying `20261208172000_preserve_validated_exchange_on_server_refusal.sql` to `supabase_db_MediaIQ` or to any hosted database requires a separate owner approval. This milestone does not grant that approval.

## 21. Milestone outcome

**PASS.** The defect is the evidence-exchange update inside `private.refuse_validated_mia_question`. The replacement preserves the request refusal and leaves a validated exchange in place. Owner isolation and reservation totals hold. The migration is ready for review and is not applied to the established or hosted databases.

## 22. Production-readiness status

**NO-GO.** The local and hosted databases still have the old function. No live provider validation was run.
