# Milestone 36: Final Live-Validation Authorization Preflight

Milestone outcome: **CONDITIONAL**

Live-validation readiness: **CONDITIONALLY READY**

Production status: **NO-GO**

**PROPOSED ONLY. NOT EXECUTED. OWNER APPROVAL REQUIRED.**

No provider request was made. No authentication test, retry, migration, deployment, hosted change, or Git operation was performed. This document does not authorize R1, R2, or R3.

## A. Executive summary

The local preconditions for a three-question Harbor experiment still hold. The established database is PostgreSQL 17.12 on port 54322. Migration `20261208172000` is applied once and its file hash is unchanged. Harbor's deterministic summary and exchange digest match the expected baseline. The historical refused request and the earlier failed request are unchanged. Local revenue and budget refusals used the application classification and the public database functions, made zero provider calls, and left the digest, usage, reservations, and spend unchanged after rollback.

The adapter is `openai` / `gpt-6-luna`, `POST https://api.openai.com/v1/responses`, `store: false`, one fetch, no retry, and no fallback model. The input check remains 3,000 bytes plus 256 framing bytes. Output remains 500 tokens. `MEDIAIQ_OPENAI_API_KEY` is present and non-empty. Its value was not read into this report and was not used. Account availability of `gpt-6-luna` was not tested.

The planning ceiling is USD 0.00055 per request and USD 0.00165 for three requests. The application does not contain a USD 0.01 comparator. Its stored ceiling is USD 8. A fourth request would still be claimable after three successful reconciliations. Unknown billing does leave the reservation in place, and the next claim is refused while `usd_reserved` is above zero. The three-request maximum and the USD 0.01 stop are therefore approval rules for the executor, not a database gate. That is why this milestone is CONDITIONAL and the experiment is CONDITIONALLY READY, not PASS and not production-ready.

## B. Baseline

Repository root: `the repository`. Branch: `main`. The working tree was already dirty (105 status lines before this report). Those changes were left in place. Nothing was staged, committed, reset, or pushed.

The database checked by `docker exec` into `supabase_db_MediaIQ` is catalog `postgres`, PostgreSQL 17.12. The listener used for this preflight is the established assignment database on port 54322. Ports 54329–54334 were not used. Hosted databases were not used.

Migration history: 29 versions. `20261208172000` appears once. File SHA-256 of `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql`:

`A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2`

No migration was applied.

Provider constants in `src/server/mia/provider.ts` match the approved proposal. `executeProviderRequest` performs one `fetch` to the responses endpoint and returns on network, timeout, HTTP rejection, or malformed JSON. There is no retry loop, no second endpoint, and no fallback model. `requestBody` sets `store: false`, `max_output_tokens` 500, and `reasoning.effort` `none`. Dispatch checks the byte ceiling before `claimDispatch`. A persistence failure records `result_not_stored` and does not return a displayable answer. A failed outcome does not write the evidence exchange. The exchange write still requires `evidence_question`, outcome `completed` or `refused`, and both exchange fields non-null. A later completed factual answer replaces the single current exchange. That replacement is the existing behavior, not a new one.

## C. Historical preservation

Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`:

| Field | Observed |
| --- | --- |
| Source size | 142 bytes |
| File spend | USD 20.00 |
| Impressions | 1,500 |
| Clicks | 300 |
| CTR | exact 0.2 |
| Search spend | USD 12.00 |
| Social spend | USD 8.00 |
| Revenue | absent |
| Conversions | absent |
| File CPC | omitted, `not_exact` |
| Harbor campaign CPC | omitted, `not_exact` |
| Period | 2026-03-01 through 2026-03-02 |
| Quality notes | 5, recomputed from the saved summary |
| Exchange digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` |
| Current answer | `That response could not be checked against the saved evidence.` |

Historical R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` remains `refused`. References remain `[]`. The rendered sentence is unchanged. Failure category is null.

Earlier request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed` / `result_not_stored`. Rendered text is empty. No answer was inserted.

Accounting, read after the rolled-back refusal exercise:

| Record | Observed |
| --- | --- |
| USD reserved | 0 |
| USD hold | 0 |
| USD spent | 0.0000523 |
| PHP spent | 0.00368192 |
| Uncached input rate | USD 0.10 per million |
| Output rate | USD 0.50 per million |
| USD ceiling | 8 |
| PHP ceiling | 500 |
| Usage rows | 3 |
| Usage rows with HTTP status | 1 |
| Processing usage rows | 0 |
| Usage rows with `billing_status = unknown` | 2 |
| Reconciliation rows | 2 |
| Requests still `validating` | 2 |
| Requests `processing` | 0 |

The two unknown-billing usage rows are historical. Each already has an `owner_authorized_unknown_billing_release` reconciliation that released USD 0.00055, and reserved and hold are zero. They are not an open hold. This milestone did not release them again and did not change spent totals. The two validating requests have no usage rows and were not modified. They do not block a claim, because the claim lock looks for `processing` usage and `usd_reserved > 0`.

No `m36-` request row remains. The refusal transaction rolled back.

## D. Local refusal results

Both questions were classified by the application and persisted through the public functions inside one transaction that rolled back. A throwing provider was installed. The exercise never reached dispatch.

| Question | Classification | Path | Sentence |
| --- | --- | --- | --- |
| What is the revenue for the file? | unsupported, `missing_source` | `public.refuse_mia_selection` | That metric was not included in the saved evidence. |
| Should we increase the budget? | unsupported, `recommendation` | `public.refuse_validated_mia_question` | MIA cannot recommend a campaign or budget change from this evidence. |

Provider calls: 0. Usage rows stayed 3. Reconciliation rows stayed 2. USD spent stayed 0.0000523. Reserved and hold stayed 0. Digest before and after the in-transaction writes, and again after rollback: `2f9dc58cef3b991b525a0b7c0dcf34b7`. Both sentences are refusal sentences, so they are not factual follow-up context.

`private.refuse_validated_mia_question` remains owned by `mediaiq_evidence_owner`, `SECURITY DEFINER`, with `search_path=""`. Authenticated and `mediaiq_evidence_writer` do not have execute on the private function. `public.refuse_validated_mia_question` still grants execute to `authenticated`. A call without a session raises `authenticated session is required`, and the installed function still contains SQLSTATE `28000`. Grants, policies, roles, and function bodies were not changed.

The integrated acceptance suite, run against this database and rolled back, still shows that follow-up selection uses a completed validated factual exchange and that a later local refusal does not replace it.

## E. Provider configuration

| Setting | Effective value |
| --- | --- |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Method | POST |
| Endpoint | `https://api.openai.com/v1/responses` |
| Storage | `store: false` |
| Retry | none |
| Fallback model | none |
| Alternate endpoint | none |
| Timeout | 30 seconds |
| Input ceiling | 3,000 bytes plus 256 framing bytes |
| Output ceiling | 500 tokens |
| Maximum proposed requests | 3, an approval rule |
| `MEDIAIQ_OPENAI_API_KEY` | present and non-empty |

The key was not sent. No authentication request was made. This preflight does not establish that the account can call `gpt-6-luna`.

One fetch is the whole transport. Timeout uses `AbortController`. The body is refused locally when the byte ceiling fails, before claim and before fetch. Output is capped with `max_output_tokens`. Structured parsing accepts only the schema object. Empty facts and invalid facts do not become an evidence answer. References are checked against the saved summary. Displayed amounts come from the deterministic summary. Provider errors, timeouts, and malformed bodies are failure categories, not factual sentences. Missing usage is not stored as zero. Tokens above the 3,000 / 500 ceilings, or usage that cannot be priced, become `reconciliation_required` / `unreconciled_billing`, and the rendered answer is cleared. HTTP status and `x-request-id` are kept when the response is usable and the request id matches the sanitizer. A result that cannot be stored is `failed` / `result_not_stored` and does not overwrite a prior validated exchange.

## F. Cost calculation

Public Standard short-context rates for `gpt-6-luna`, read from the provider pricing pages on 9 December 2026 without an account session:

- Input: USD 0.10 per million tokens.
- Output: USD 0.50 per million tokens.
- Cached input: USD 0.01 per million tokens.
- Cache write: USD 0.125 per million tokens.

The local budget row stores the same uncached input and output rates. The planning estimate uses only those two rates. It does not apply a cache read, a cache write, Batch, Flex, Fast, a regional uplift, or long-context pricing. `store: false` is not evidence that the provider will omit a cache-write charge.

The 3,000 figure in the estimate is a planning token ceiling. The application input check is bytes, not tokens. 3,000 bytes are not asserted to be 3,000 tokens.

Formula:

`(input_tokens × input_price / 1,000,000) + (output_tokens × output_price / 1,000,000)`

At the planning ceilings:

- Input: 3,000 × 0.10 / 1,000,000 = USD 0.00030.
- Output: 500 × 0.50 / 1,000,000 = USD 0.00025.
- One request: USD 0.00055.
- Three requests: USD 0.00165.

The claim function reserves the same worst case: `(max_input_tokens × uncached input rate + max_output_tokens × output rate) / 1,000,000` = USD 0.00055. It refuses another claim while any usage row is `processing`, while `usd_reserved` is above zero, or while reserved plus spent plus that worst case would pass the stored ceiling. The stored USD ceiling is 8, not 0.01.

USD 0.00165 is the three-request planning estimate. It is not actual provider usage, not recorded spend, and not a reservation. Current recorded spend remains USD 0.0000523 from the historical reported request. Current reservation is zero. The two historical unknown-usage rows are already reconciled. No new spend occurred during this milestone.

The obsolete five-request figure USD 0.00275 and the obsolete three-request figure USD 0.005 are not this estimate.

### Hard stop

The proposed experiment stops at three provider requests, at USD 0.01 of new recorded spend, on the first failure, and on any new unknown-usage state. There is no retry and no replacement request.

What the application enforces before the next dispatch:

- An open hold or `usd_reserved > 0` blocks the next claim.
- A `processing` usage row blocks the next claim.
- Unknown billing does not release the hold, so the next claim stays blocked.
- Reported usage above the reserved hold, or above the token ceilings, is stored as `reconciliation_required` with no answer, and the hold stays.
- Spend above the USD 8 ceiling is not accepted as reported spend.

What the application does not enforce:

- A counter at USD 0.01. Three capped requests cannot record more than USD 0.00165, which is under USD 0.01, but a fourth successful request is still inside the USD 8 ceiling.
- A maximum of three requests. The executor must not send a fourth request.
- Stop-on-first-failure across later questions. The executor must not send R2 after a failed R1, or R3 after a failed R2.

Because the USD 0.01 gate is not in the application, this preflight does not receive PASS. The experiment can still be approved as a procedure: the executor sends at most three requests, stops on the first failure, and stops if a reservation remains open. The budget schema was not changed.

## G. Proposed experiment

Complete the local revenue and budget refusals before any live request. Do not send those two questions again during the live sequence. They must not consume a provider request and must not change the Harbor exchange. If either local refusal fails, do not send R1.

Then, only after a separate owner approval:

1. R1: `What is the total spend across all campaigns?`
   Expected answer: `Spend for the file in USD was $20.00 USD.`
   Expected reference: Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301`, file scope, spend, USD, period 2026-03-01 through 2026-03-02.
   Accept only if the provider response is usable, facts and references validate, the value is the deterministic USD 20.00, the exact sentence is stored, usage is recorded, the reservation is reconciled, and the stored answer is visible in the UI.
   If R1 fails, stop. Do not send R2 or R3.

2. R2: `What is the clicks for the file?`
   Expected answer: `Clicks for the file was 300.`
   Send R2 only if R1 was accepted, validated, persisted, retrieved, and visible.
   Expected reference: the same evidence, file scope, clicks, count 300, same period.
   If R2 fails, stop. Do not send R3.

3. R3: `What is the spend for Search?`
   Expected answer: `Spend for Search in USD was $12.00 USD.`
   Send R3 only if R2 passed every acceptance requirement.
   Expected reference: the same evidence, Search channel, spend, USD 12.00, same period.

No fourth request.

A successful R1 replaces Harbor's single current factual exchange. That slot now holds the historical refusal sentence. A successful R2 replaces the R1 exchange. A successful R3 replaces the R2 exchange. Historical R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` stays refused. Request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` stays failed. Request history is not deleted. This milestone does not add a backup exchange or append-only history.

## H. Failure handling

Stop the sequence on the first failed request. Do not retry a request whose provider usage is unknown. Do not release an unknown-usage reservation because no answer was saved. Do not present a provider failure as a factual answer. Existing request states used below are `validating`, `processing`, `completed`, `refused`, `failed`, `timed_out`, and `reconciliation_required`. No new status is proposed.

| Failure | Provider may have received it | Usage may be incurred | HTTP status | Provider request id | Token usage | Persisted | Answer saved | Reservation | Reconciliation | Later owner action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Local unsupported question, before dispatch | No | No | Not applicable | Not applicable | None | Own request, `refused` | Refusal sentence only | Never claimed | No | None for accounting |
| Input ceiling, `failBeforeDispatch` | No | No | Not applicable | Not applicable | None | `failed`, input-limit category | No | Never claimed | No | None |
| Claim refused because a hold or processing row exists | No | No | Not applicable | Not applicable | None | Stays `validating` | No | Existing hold unchanged | Already required if the hold is unknown | Owner decides before another dispatch |
| Unapproved model after claim | The configured endpoint is not called | No provider usage | Not applicable | Not applicable | Recorded as empty, non-billable | `failed`, `unapproved_model` | No | Released as non-billable | No | Stop |
| Network or thrown provider error | Uncertain | Unknown | Unknown | Unknown | Unknown | `failed` or `timed_out`, `provider_error` or `provider_unreachable` | No | Stays open | Required; do not release | Stop and wait |
| Timeout | Uncertain | Unknown | Unknown unless a response arrived | Unknown unless captured | Unknown | `timed_out`, `timeout` | No | Stays open | Required | Stop and wait |
| HTTP rejection | Yes | Unknown | Known when status is 100–599 | Known when the header sanitizes | Unknown | `failed`, `provider_rejected` | No | Stays open | Required | Stop and wait |
| Malformed or incomplete response | Yes | Unknown until usage parses | Known on an HTTP response | Known when captured | Unknown if usage is missing | `failed`, `provider_response_unusable` or incomplete category | No | Stays open when billing is unknown | Required when billing is unknown | Stop and wait |
| Provider refusal or invalid facts | Yes | Known only if usage is complete and within ceilings | Known | Known when captured | Known only when priced | `refused`; invalid facts use the invalid-evidence sentence | Refusal sentence, not a factual amount | Released only when billing is `reported` | Required when usage is unknown | Stop; do not continue |
| Empty facts | Yes | Same as a completed response | Known | Known when captured | Known only when priced | `refused` or invalid path; exchange fields stay null | No factual answer | Released only when priced | Required when unknown | Stop |
| Value differs from the deterministic summary | Yes | Known only when priced | Known | Known when captured | Known only when priced | `refused` if the renderer rejects it | No matching factual sentence | Released only when priced | Required when unknown | Stop |
| Usage missing, over ceiling, or above the hold | Yes | Yes, amount unknown to the app | Known | Known when captured | Incomplete or over the cap | `reconciliation_required`, `unreconciled_billing` | No | Stays open | Required | Stop; do not release |
| Persistence failure after a usable response | Yes | May already be incurred | May be known | May be known | May be known | `failed`, `result_not_stored` when the failure row is written | No | Depends on whether usage was recorded | Required if usage is unknown | Stop; do not display an answer |
| UI cannot show the stored answer | The request already finished | Already recorded if dispatch succeeded | Already recorded if captured | Already recorded if captured | Already recorded if priced | Stored row is authoritative | Only if state is `completed` and the text is stored | Must already be reconciled for a displayed answer | If not reconciled, do not treat the screen as success | Stop |
| New recorded spend reaches USD 0.01 | The requests already sent may have been received | Yes | Per request | Per request | Per request | Per request | Only for accepted factual answers | Must be reconciled before another claim | Required for any unknown row | Stop. The app will not stop at 0.01 by itself |

Authentication failure and model unavailability appear as HTTP rejection or a provider error. They stop the sequence. An ambiguous HTTP status is stored as a network failure with unknown billing, and the hold remains.

## I. Test results

Compared with the Milestone 35 baseline. A skipped test is not a pass. The one skip is disclosed. No test was allowed to call the live provider.

| Suite | Result |
| --- | --- |
| Acceptance unit suite | 270 passed, 1 skipped, 0 failed |
| Dedicated role-transition suite | 6 passed, 0 skipped, 0 failed |
| Persistence integration | 1 passed |
| Refusal-exchange integration | 1 passed |
| Integrated acceptance (`MEDIAIQ_M34_ACCEPTANCE=1`, rolled back) | 1 passed |
| Quality-note coverage | Inside the unit suite, including `quality-budget.test.ts` |
| Provider response and transport | Inside the unit suite, mocks only |
| Reservation and accounting | Inside the unit suite |
| Lint | Passed |
| TypeScript `npx tsc --noEmit` | Passed |
| Production build | Passed. Next.js 16.4.6. 23 pages. Output `.next`. `MEDIAIQ_NEXT_DIST_DIR` was unset |

The skipped unit test is `restores the schema owner only when the runner follows reset role`. Its message says to run `npm run test:role-transition` and that the skip is not a pass. The dedicated role-transition suite executed that test and it passed.

## J. Final owner approval statement

**PROPOSED ONLY. NOT EXECUTED. OWNER APPROVAL REQUIRED.**

Approve or decline this experiment as a whole:

- At most three provider requests, in order: R1 total spend, R2 file clicks, R3 Search spend.
- Model `gpt-6-luna`. Endpoint `POST https://api.openai.com/v1/responses`. `store: false`.
- No retries, no fallback model, no fourth request, no authentication probe.
- Stop on the first failure and on any unknown-usage or open-reservation state.
- Hard stop at USD 0.01 of new recorded spend. This is a ceiling, not a target. The application ceiling remains USD 8, so the executor must enforce USD 0.01 and the three-request limit.
- Planning bound: USD 0.00055 per request, USD 0.00165 for three requests, using 3,000 input tokens and 500 output tokens as a planning assumption.
- A successful R1 replaces Harbor's current exchange. R2 replaces R1. R3 replaces R2. Historical request rows stay as they are.
- No production deployment.

Expected answers, if accepted:

- `Spend for the file in USD was $20.00 USD.`
- `Clicks for the file was 300.`
- `Spend for Search in USD was $12.00 USD.`

Account availability of the model is not established.

## K. Final readiness verdict

**CONDITIONALLY READY**

The condition is the owner's explicit approval of the procedural limits above, including the Harbor exchange replacement, and acceptance that `gpt-6-luna` availability on the account is unverified. The local evidence, refusals, adapter, and accounting checks passed. Production remains **NO-GO**.

This milestone does not authorize execution.
