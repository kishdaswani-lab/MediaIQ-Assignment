# Milestone 43: MIA summary quality and comparative validation

Status: SUMMARY ENGINEERING PASS — SUMMARY SYNTHETIC PASS — SUMMARY LIVE NOT RUN — QUESTION MIGRATION APPLIED LOCALLY — ASK MIA EXPERIMENT APPROVED — ASK MIA PROVIDER ATTEMPT FAILED BEFORE HTTP — ASK MIA ANSWER NOT PASSED — RESERVATION RELEASED — REGRESSION PASS — RECOVERY CONDITIONAL — PRODUCTION NO-GO.

M42 remains incomplete. Its stored summary was technically valid and not useful enough to pass. This report does not change that verdict or those measurements.

The sections before “Execution on 10 December 2026” record the engineering result. That execution applied the local migration and made one provider attempt. The attempt failed before an HTTP response. Historical evidence, the stopped M39 experiment, and the completed M42 experiment were left unchanged.

## Executive verdict

| Area | Verdict |
| --- | --- |
| Summary engineering | Pass. A response that omits required channel evidence is refused and is not stored as a complete summary. |
| Summary synthetic acceptance | Pass. Harbor-shaped evidence renders spend, clicks, exact shares, the click multiple, and the absent conversion and revenue limits. |
| Summary live demonstration | Not run. The consumed M42 request was not repeated. |
| Ask MIA engineering | Pass. The approval migration is applied once on local port 54322. |
| Ask MIA synthetic acceptance | Pass. The clicks comparison is rendered from saved evidence and unsupported outcome questions are refused. |
| Ask MIA live demonstration | Fail. One attempt was recorded as a network failure. No answer was stored. |
| Security and accounting | Pass for the applied function and the released reservation. Global spent is unchanged. |
| Recovery | Conditional. The `graphql` and `graphql_public` USAGE grant gap was not closed. |
| Production and deployment | No-go. Nothing was deployed. |

The two-capability live demonstration is not complete.

## M42 continuity

The authoritative M42 record remains `docs/submission/milestone-42-mia-live-intelligence-validation.md`.

- Experiment `8231bbf4-635d-4da7-9cca-76ad220fce35` is still completed, one dispatch of one, cap USD 0.00055.
- Request `ed94de84-9dd0-49b9-81fa-1890adf44174` is still completed. Its rendered summary is still 506 bytes and still has no channel observation.
- Provider request `req_7ed9e82cf1f34879bee85f2514c72c86` was not repeated. Actual cost remains USD 0.0000621 on that attempt.
- Experiment `a39e0001-39e0-49e0-89e0-000000000039` is still stopped, three dispatches of three, cap USD 0.01.
- Evidence remains three rows. Global USD spent remains `0.000627200000000000000000`. Reserved is zero. Hold is zero.
- Before execution, migration history was 32 and `20261210143000` was not recorded. After execution, history is 33 and that version is recorded once.

The reloaded M42 text is still the file-spend observation, the reading “Harbor is named in the evidence.”, and the server-added conversion and revenue limits.

## Defect analysis

The saved Harbor summary contains Search spend USD 12.00, Social spend USD 8.00, Search clicks 200, and Social clicks 100. Those facts were in the deterministic summary and in the model packet. They were absent from the stored narrative because the server accepted any non-empty set of valid observation codes.

The model returned one file-spend code and the reading “Harbor is named in the evidence.” That reading passed the earlier rule: it named the campaign, had no digits, and did not use a banned cause or recommendation word. Comparisons were optional. Panels are created only from the codes the model echoes, so only the overview panel received the narrative. The channel, campaign, and funnel panels stayed empty while the request was stored as completed.

The instructions also asked for at most one comparison. That guidance allowed a response with no channel clicks and no comparison to be treated as success. The failure was the acceptance rule, not persistence or reload.

### Implementation

`composePerformanceSummary` now requires, before a compact summary can be stored:

- file spend, when the file has one currency
- file clicks
- campaign spend, when the file has one campaign
- spend and clicks for every channel, when that set fits in the 16-observation schema
- one spend comparison and one clicks comparison when the file has exactly two channels

A larger required set is rejected rather than stored with silent omissions. Unknown codes, a false comparison, a digit in the reading, and an efficiency, profit, or ROI claim are still rejected. The reading must say which recorded amount is larger or smaller, so “Harbor is named in the evidence.” is no longer enough.

The server calculates the sentences. For this Harbor file the exact results are Search 60 percent of file spend, Social 40 percent of file spend, and Search clicks are 2 times Social clicks. A rate that is not exact is omitted. The model does not supply those figures. Missing conversions and revenue remain limits, not zeros.

If the response misses the required coverage, the stored result is a refusal: “MIA could not use that response as evidence. The summary did not cover the saved channel evidence.” It is not a completed summary. The historical M42 row is not updated. That evidence already has its one summary, so this rule applies to a later request.

## Summary synthetic evidence

The Harbor file used by the tests is the same two-row file: Search USD 12.00 and 200 clicks, Social USD 8.00 and 100 clicks, file USD 20.00 and 300 clicks, conversions absent, revenue absent.

A coverage-complete synthetic response renders:

- Spend for the file in USD was $20.00 USD.
- Search spend is 60 percent of file spend.
- Social spend is 40 percent of file spend.
- Search clicks are 2 times Social clicks.
- The reading names Search and says it recorded more spend than Social, without a digit in the model reading.
- Both absence limits are present.
- The same narrative is on the channel panel after a reload-shaped read.

The M42-shaped response, file spend only and “Harbor is named in the evidence.”, composes to null. An invented channel, a reversed comparison, a cause, and “Search is more efficient than Social.” are rejected. A recorded click value of zero is shown as zero. Absent conversions are not shown as zero.

Input remains inside the existing ceiling. The measured Harbor summary request body is 1,900 bytes. The configured ceilings are unchanged: 3,000 input units, 256 framing bytes, and 500 output tokens.

## Ask MIA synthetic evidence

“Which platform is delivering more clicks?” selects the two saved click references. The server comparison is Search greater than Social, 200 compared with 100. The rendered answer says the comparison is only about clicks and does not claim efficiency, revenue, or profit.

These questions are refused from the Harbor summary because the metric is absent:

- Which platform is delivering better conversions?
- What is the revenue for the file?
- What is the cost per conversion for Search?
- What is the revenue per spend for the file?

One channel does not produce a two-channel comparison. An incomplete provider response is recorded as failed with empty rendered text. A second dispatch of the same approved question returns `already_dispatched`. A different question on that experiment raises `question_not_approved` and does not consume the dispatch.

No synthetic test called the provider.

## Question experiment migration

File: `supabase/migrations/20261210143000_approve_bounded_question_experiment.sql`

- SHA-256: `8A3B7229564F6ADF38E61BB3132F6D3072D518DB259DFEE3914E72876EA9FDC0`
- Size: 7,062 bytes
- Target if later approved: local container `supabase_db_MediaIQ`, database `postgres`, port 54322 only
- Status before execution: not applied. History was 32. The execution section records the later application.

Effects if applied:

- Adds nullable `permitted_question` to `private.mia_experiment`. Existing rows stay null.
- The only allowed non-null value is “Which platform is delivering more clicks?”
- Adds `public.approve_bounded_question_experiment(uuid)`. The caller chooses the evidence id and cannot choose the question, provider, model, endpoint, dispatch count, or cap.
- The function locks the evidence row, refuses historical evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`, refuses a stopped or locked experiment, and inserts one approved row only when no approved or active row exists.
- It does not update or delete an existing experiment.
- For evidence `d95a1de7-308d-41cc-a64d-be4de6532622`, the inserted id would be `c43a0001-43a1-443a-83a1-c43a000143a1`.
- A before-insert trigger rejects a dispatch whose question is not the permitted question.
- Both functions are `SECURITY DEFINER`, `search_path` empty, owned by `mediaiq_evidence_owner`. Execute is granted to `authenticated` on the public function only.

Disposable PostgreSQL 17 on port 55438 proved one approved row, a second call returning `already_approved`, a stopped experiment returning `invalid_experiment`, the historical evidence returning `historical_evidence`, the wrong question rejected without consuming a dispatch, the approved question authorized once, the repeat question `already_dispatched`, and two concurrent approvals producing one row. The M39-shaped stopped row in that disposable database was not modified.

Applying the file does not insert an experiment, reserve funds, or call a provider. Calling the function after it is applied would insert the experiment and still would not call the provider.

## Approval state

Two owner decisions are required before any live request. Neither is authorized by this milestone.

### 1. Apply the question migration

Apply only `20261210143000_approve_bounded_question_experiment.sql`, SHA-256 `8A3B7229564F6ADF38E61BB3132F6D3072D518DB259DFEE3914E72876EA9FDC0`, to local `supabase_db_MediaIQ`, database `postgres`, port 54322. Take a new backup of the current database first and keep it outside the repository. Do not restore it over the working database as part of the apply. Do not apply it to a hosted database.

### 2. Live Ask MIA request

This request was not approved by the engineering milestone. The execution section records the later owner-authorized attempt.

- Question: Which platform is delivering more clicks?
- Evidence: `d95a1de7-308d-41cc-a64d-be4de6532622`
- Owner: `the signed-in owner`
- Experiment, after the migration and the approval call: `c43a0001-43a1-443a-83a1-c43a000143a1`
- Approval action: `public.approve_bounded_question_experiment` for that evidence. It inserts one approved experiment. It does not send the question.
- Provider: `openai`
- Model: `gpt-6-luna`
- Endpoint: `POST https://api.openai.com/v1/responses`
- Dispatches: 1
- Retries: 0
- Timeout: 30 seconds
- Input ceiling: 3,000 bytes plus 256 framing bytes
- Output ceiling: 500 tokens
- Maximum reservation and spend: USD 0.00055
- Stored rates checked on the local budget row: uncached input USD 0.10 per million, cached input USD 0.01 per million, output USD 0.50 per million. `(3000 × 0.10 + 500 × 0.50) / 1,000,000 = 0.00055`.
- An incomplete or failed response is stored as failed, with no answer text, and the reservation is released. It is not stored as a valid answer.
- A different question cannot use this experiment.

### 3. Later live summary, separate from Ask MIA

The improved summary has not had a live demonstration. The M42 evidence cannot take a second summary. A live proof needs a new upload of the same Harbor file, a new one-dispatch summary experiment from the already applied summary function, and a separate provider approval. That upload was not created. The ceilings and USD 0.00055 cap would be the same unless the stored rates change. Do not treat the synthetic summary as a live pass.

## Recovery

Recovery stays conditional. `pg_dump` still does not preserve the required `graphql` and `graphql_public` USAGE grants in the tested restore path. This milestone did not restore a backup, did not change grants, and did not use ports 54329–54334. Backup existence is not a successful recovery.

## Tests

`npm test`: 298 tests, 297 pass, 0 fail, 1 skipped. The skip remains the role-transition case that must be run with `npm run test:role-transition`.

`npm run test:role-transition`: 6 pass, 0 fail. The new migration applies on that disposable database.

`npm run test:summary-experiment`: pass on disposable port 55438, including the new question approval and concurrency checks.

`npm run test:persistence`: 1 pass. `npm run test:reservation-release`: 1 pass. `npm run test:refusal-exchange`: 1 pass. `npm run test:experiment-guardrail`: 9 pass.

`npx tsc --noEmit` and `npm run lint` pass. `src/server/mia/summary-ceiling.check.ts` is excluded from the TypeScript program and from ESLint because it imports `.ts` extensions and is not application source.

The isolated production build with `MEDIAIQ_NEXT_DIST_DIR=.next-m43-build` completed on Next.js 16.4.6. The temporary dist directory was removed, and `tsconfig.json` does not keep that dist include.

These disposable runs did not change the assignment database.

## Execution on 10 December 2026

The owner authorized one local migration and, after it was verified, one Ask MIA request. No second provider request was made. Nothing was deployed, committed, or pushed.

### Separate verdicts

| Result | Verdict |
| --- | --- |
| Migration application | Pass. The approved file was applied once to the local database. |
| Ask MIA experiment approval | Pass. The approval function returned the approved experiment id. |
| Ask MIA provider dispatch | Fail. The application recorded one network failure and received no HTTP response. |
| Ask MIA answer quality | Not passed. No answer text was stored. |
| Persistence and reload | Pass for the failed outcome. The reloaded page shows no saved question and no click answer. |
| Accounting and reservation release | Pass. The unknown hold was released through the existing reconciliation function. Spent did not change. |
| Regression tests | Pass on the suites run after the attempt. |
| Recovery | Conditional. The backup was not restored, and the `graphql` grant gap remains. |
| Production readiness | No-go. |

### 1. Migration file

SHA-256 `8A3B7229564F6ADF38E61BB3132F6D3072D518DB259DFEE3914E72876EA9FDC0` and size 7,062 bytes were confirmed for `supabase/migrations/20261210143000_approve_bounded_question_experiment.sql` before application. The same hash and size were confirmed for the copy applied inside the container.

### 2. Backup

Fresh backup, taken before application and not restored:

- Path: `a local recovery copy (m43-before.dump)`
- Size: 797,996 bytes
- SHA-256: `D4AF75EBAF17E1A4369849715570C8A0583329C3C059927E422DBAA0C2048597`

The earlier M42 backup remains at `a local recovery copy (m42-before.dump)`, 784,279 bytes, SHA-256 `9BE5C8F474FE0A3AE3A052056EE27D4082FCB15219BE076897C88319002F62D5`.

### 3. Database target

Container `supabase_db_MediaIQ`, database `postgres`, PostgreSQL 17.12, published port 54322. The connection was the local database. No hosted project was changed.

### 4. Migration result

The file applied in one transaction. History advanced from 32 to 33. Version `20261210143000` is recorded once. Applying it did not insert an experiment or call the provider.

### 5. Function security

`public.approve_bounded_question_experiment(uuid)`, `private.approve_bounded_question_experiment(uuid)`, and `private.enforce_permitted_question()` are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with `search_path` empty. Execute on the public function is granted to `authenticated` and not to `anon`, `public`, `service_role`, or `mediaiq_evidence_writer`. The private functions are not executable by those roles. `mediaiq_evidence_owner` does not have `CREATE` on `private`. `postgres` cannot `SET ROLE` to that owner.

### 6. Experiment

The approval function, called with the Harbor owner claim, returned `c43a0001-43a1-443a-83a1-c43a000143a1`. The stored row belonged to owner `the signed-in owner` and evidence `d95a1de7-308d-41cc-a64d-be4de6532622`. Before dispatch it was `approved`, with dispatch count 0, one dispatch allowed, cap USD 0.00055, provider `openai`, model `gpt-6-luna`, and endpoint `https://api.openai.com/v1/responses`.

### 7–11. The one provider attempt

Question: “Which platform is delivering more clicks?”

The stored rates were still USD 0.10, USD 0.01, and USD 0.50 per million tokens, with ceilings 3,000 and 500, so the reservation ceiling remained USD 0.00055. The application opened request `2701acd9-5741-4a49-9818-3ac164058a42` and dispatched it once through `dispatchValidatedRequest`.

The stored outcome is `failed`, failure category `provider_unreachable`. Transport outcome is `network`. No HTTP response was received, so there is no HTTP status and no provider request identifier. Input, cached input, and output tokens are null. Billing is `unknown` and actual cost is null. No answer text was stored. This is not a product-quality pass. The request was not repeated.

### 12. Persistence and reload

The signed-in evidence page was reloaded at `http://localhost:3000/evidence/d95a1de7-308d-41cc-a64d-be4de6532622`. It showed “No question has been saved for this evidence.” It did not show a Search or Social click answer. The stored M42 summary remained the thin overview text.

### 13. Accounting

The experiment is `locked`, dispatch count 1 of 1, stop reason `unknown_usage`. The open hold was USD 0.00055 and PHP 0.03872. `public.reconcile_unknown_reservation` released that hold once. Reserved and hold are zero. Global USD spent remains `0.000627200000000000000000`. Requests are 14. Usage rows are 8. Evidence rows remain 3.

### 14. Historical integrity

M39 `a39e0001-39e0-49e0-89e0-000000000039` remains stopped, dispatch count 3, stop reason `request_failed`. M42 `8231bbf4-635d-4da7-9cca-76ad220fce35` remains completed, dispatch count 1, stop reason `dispatch_limit`. Request `ed94de84-9dd0-49b9-81fa-1890adf44174` remains completed and its rendered summary remains 506 bytes. Those rows were not edited.

### 15. Tests after the attempt

`npm test`: 298 tests, 297 pass, 0 fail, 1 skipped. The skip remains the role-transition case.

`npm run test:role-transition`: 6 pass. `npm run test:summary-experiment`: 1 pass, including the question approval and concurrency checks. `npm run test:persistence`: 1 pass. `npm run test:reservation-release`: 1 pass. `npm run test:refusal-exchange`: 1 pass. `npm run test:experiment-guardrail`: 9 pass, including owner isolation. Summary semantic checks and Ask MIA comparative checks are inside `npm test` (`summary-document.test.ts`, `summary-readiness.test.ts`, and `ask-mia-core.test.ts`).

`npx tsc --noEmit` passed. `npm run lint` passed after the generated `.next-m43-build` output was ignored in the same way as `.next`. The isolated production build with `MEDIAIQ_NEXT_DIST_DIR=.next-m43-verify` completed on Next.js 16.4.6. That directory was removed. `tsconfig.json` and `next-env.d.ts` were restored so they do not point at it.

These disposable runs used ports 55432–55438. They did not call the provider and did not use ports 54329–54334.

### 16–18. Recovery, production, and Git

Recovery remains conditional. Neither backup was restored, and the `graphql` and `graphql_public` USAGE gap was not closed. Nothing was deployed to Vercel or a hosted database. The working tree was not staged, committed, or pushed.

The two-capability live demonstration remains incomplete. The improved summary has still not had a live retest.

## Academic boundary

The Owner Decision Register was not edited. Production readiness is not claimed. Synthetic coverage is not a live provider demonstration.
