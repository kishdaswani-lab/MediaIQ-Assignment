# Milestone 40: MIA core reliability and AI Summary completion

**Status: APPLICATION BEHAVIOUR PASS — SYNTHETIC VALIDATION ONLY — LIVE SUMMARY NOT DEMONSTRATED — PRODUCTION NO-GO — RECOVERY CONDITIONAL**

Milestone 39 remains the live record. This milestone did not call a provider, did not dispatch the stopped Harbor experiment, and did not change spend.

## 1. Baseline

Ask MIA and AI Summary are two actions on one path. `generateMiaSummaryAction` and `askMiaQuestionAction` both reach `dispatchValidatedRequest`. Both use the OpenAI adapter, model `gpt-6-luna`, `POST https://api.openai.com/v1/responses`, `store: false`, one fetch, no retry, a 30-second timeout, a 3,000-byte input ceiling plus 256 framing bytes, and `max_output_tokens` 500.

Before this change, both requests used the same long instruction and the same fact schema. A fact copies metric, dimension, period, unit, and evidence id. The Milestone 39 summary returned HTTP 200 with exactly 500 output tokens and status incomplete. The application stored `failed` / `incomplete_response`, showed no narrative, released the reservation, and the usage trigger stopped experiment `a39e0001-39e0-49e0-89e0-000000000039` at dispatch count 3 of 3. That rejection was correct. The packet was inside the input ceiling. The failure was the output schema, not a bad HTTP status.

Ask MIA already resolved figures on the server. The two live answers were Harbor spend `$20.00 USD` and Search spend `$12.00 USD`. A revenue question and the later platform question were refused before a provider call. A refusal does not replace the latest validated exchange. Those historical rows were not modified here.

## 2. Ask MIA root cause

The question path did not have a calculation defect in the two live answers. The remaining product gap was classification. “Which platform is delivering better conversions?” did not match a single-fact template, so it was `unsupported_question` even though conversions are absent. It still did not call the provider. Follow-up context was already limited to the latest validated exchange for that owner and evidence. A previous answer is context, not a measurement.

## 3. AI Summary root cause

The summary asked the model to emit full fact objects for every observation. A useful file-level synthesis filled the shared 500-token ceiling before the JSON finished. `readProviderResponse` drops incomplete output, so no partial summary was stored. The ceiling was not raised.

## 4. Architecture changes

Questions still use `mia_evidence_references` and the full fact schema. The output ceiling stays 500.

A summary request uses shorter instructions and schema `mia_evidence_summary`. The model returns observation codes copied from the evidence lines, up to four comparisons (`gt`, `lt`, `eq`), one reading, and up to two limit names (`conversions`, `revenue`). It does not return amounts, ids, or periods.

`composePerformanceSummary` resolves every code with `resolveFact`, checks every comparison with `verifyComparison`, and rejects the whole summary when any code, relation, reading, or limit is unsupported. The reading cannot contain a digit, a currency symbol, a causal word, a recommendation, or a capitalized name that is not a saved channel or campaign. File-level conversion and revenue absences are added from the saved quality notes even when the model omits them. A false absence claim rejects the summary. The panel text is server sentences plus that reading. The old facts-array summary shape still builds a panel document, so earlier summary tests keep their path.

An unsupported question that names conversions or revenue, when that metric is absent from the file, is now `missing_source`: “That metric was not included in the saved evidence.” Template questions and recommendation, benchmark, prediction, and causal refusals are unchanged. The refusal is persisted before `authorize_experiment_dispatch`.

No provider, model, endpoint, retry, fallback, credential, or spending limit changed. No migration was added. An application-only schema change was sufficient.

## 5. Files

Changed application files:

- `src/server/mia/provider.ts`
- `src/server/mia/engine.ts`
- `src/server/mia/summary-document.ts`
- `src/server/mia/service.ts`
- `src/server/mia/selection.ts`
- `src/server/mia/summary-document.test.ts`
- `src/server/mia/ask-mia-core.test.ts`
- `package.json`

Documentation: this file, `architecture.md`, `spec.md`, `prd.md`, `limitations.md`, `README.md`, and a pointer at the top of the Milestone 39 report. Historical Milestone 39 measurements were not rewritten. The owner decision register and applied migrations were not edited.

## 6. Tests

`npm test`: 289 tests, 288 pass, 0 fail, 1 skipped. The skip is `restores the schema owner only when the runner follows reset role` in `role-transition-migration.test.ts`. Its message says the skip is not a pass and to run `npm run test:role-transition`.

`npm run lint`: exit 0.

`npx tsc --noEmit`: exit 0.

`npm run build` with `MEDIAIQ_NEXT_DIST_DIR=.next-m40-build`: Next.js 16.4.6 compiled and generated 23 routes, exit 0. The build added that directory to `tsconfig.json` include. Those two lines were removed and the directory was deleted. The `tsconfig.json` hash matches the pre-build hash `52CC8BCF66070AB811D2E8AF2939FED57AAFE512A03AF1B4F99C2BAA0E505839`.

Disposable PostgreSQL 17 suites, host ports 55432–55437, not the assignment database and not ports 54329–54334:

| Command | Result |
| --- | --- |
| `npm run test:role-transition` | 6 pass, 0 skip |
| `npm run test:persistence` | 1 pass |
| `npm run test:reservation-release` | 1 pass |
| `npm run test:refusal-exchange` | 1 pass |
| `npm run test:experiment-guardrail` | 9 pass |
| `npm run test:harbor-experiment` | 1 pass |

`npm run test:acceptance` was not run as a wrapper because it repeats `npm test` and `test:role-transition`, which both already passed.

## 7. Journeys verified

Verified through the application functions with an injected provider client. No network call.

Ask MIA: Harbor spend `$20.00 USD`, file clicks `300`, Search spend `$12.00 USD`, a model amount `999999` dropped, revenue and conversions refused as missing, a recorded zero shown as `0`, a budget recommendation classified locally, a previous answer kept as context and not as the measurement, empty and malformed facts rejected, a foreign evidence id refused, a thrown provider stored as `failed` with no exchange text, and a local refusal stored without a provider call.

AI Summary: a Harbor synthesis with file and channel sentences, a supported Search-versus-Social comparison, a digit-free reading, and explicit conversion and revenue limits. The same JSON reloads through `panelInsights`. Invented channels, false comparisons, causal or recommendation readings, digits, and a false absence claim return no document. Empty, malformed, and 500-token incomplete output is not a successful summary. A completed synthetic summary persists rendered server sentences and does not set the question exchange.

## 8. Security and owner isolation

The session owner is still the authorization identity. Summary and question dispatches still call `authorize_experiment_dispatch` before the client. A reference whose evidence id is not the requested evidence is refused. Two concurrent synthetic question dispatches record two request ids. Disposable experiment tests still isolate owners, reject a fourth dispatch, and stop on unknown or over-reservation usage. No guard was weakened. No role, grant, or policy changed.

## 9. Persistence and accounting

A summary records `question` null, so it does not replace the latest factual exchange. A failed or incomplete summary stores no narrative. A refusal still uses the existing refusal functions and does not overwrite a validated exchange. Accounting functions were not changed. This milestone created no usage, reservation, or experiment row.

## 10. Backup and recovery

No schema change. The Milestone 39 recovery conclusion stays **CONDITIONAL**. `pg_dump` still omits `graphql` and `graphql_public` USAGE grants. That is platform privilege state, not a MediaIQ table. No backup was taken and no restore was repeated.

## 11. What this does and does not show

Implemented and verified with synthetic responses: compact summary generation, server-side claim checks, incomplete-response rejection, local missing-metric refusal, exchange preservation, and the existing experiment gate.

Implemented but not fully verified: live model behaviour under the new summary schema. No live summary has succeeded.

Known limitations: the 500-token ceiling remains. A summary the model cannot finish inside that ceiling is still a failure. The reading is one constrained sentence, not an open essay. Campaign detail that does not fit the input ceiling is still omitted from the model text and marked. Currencies are not converted.

Deferred: another live provider test. It needs a new experiment and separate owner approval. The stopped experiment has no remaining slot.

Future: production provider selection, hosted deployment, and recommendations. Those stay outside this MVP.

## 12. Provider usage

Provider requests during Milestone 40: 0. Additional USD spend: 0. Additional PHP spend: 0. Credentials, model, endpoint, and ceilings were not changed.

Milestone 39 historical spend is unchanged: experiment actual USD 0.0005128 from the two answers and the rejected summary. Global USD 0.0005651 includes the earlier historical charge. This milestone did not re-read the live database.

## 13. Verdict

**PASS** for the Milestone 40 assignment: synthetic Ask MIA and AI Summary application behaviour, regression tests, and documentation. This pass does not mean a live AI Summary succeeded.

## 14. Vercel readiness

**NO-GO.** Do not start Vercel configuration. Production provider selection is still unapproved, the only live summary failed, recovery remains conditional, and no hosted migration is approved. A later live summary test is a separate owner decision and is not a deployment step.
