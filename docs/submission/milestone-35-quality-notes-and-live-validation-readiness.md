# Milestone 35: Quality-Notes Closure and Live-Validation Readiness

Milestone outcome: **PASS**

Quality-notes verdict: **PASS**. The original packet gap is **CLOSED**.

Live-validation readiness: **CONDITIONALLY READY**. This is not permission to send a request.

Production status: **NO-GO**

No provider request was made. No migration, deployment, hosted change, or Git operation was performed.

## 1. Executive summary

The sentence repeated after Milestone 15, that the packet builder has no quality-notes block, does not describe the current code. `buildQualityNotes` derives notes from the saved summary. The model text already included a `quality` line. Two real gaps remained: the model instructions named only some of those tokens, and the evidence page did not list the notes.

Both are now closed. The instructions name every token. Guided and Advanced show the same note text. Notes are not stored as a separate database column. They are recomputed from the saved summary. Absent values stay absent. Omitted rates stay omitted. A packet that cannot fit the existing ceiling is not sent.

The adapter is ready for a separate owner decision. Account availability of `gpt-6-luna` was not tested, because this milestone forbids a provider call. A successful live answer on Harbor would replace the current refusal sentence in the single exchange slot. The historical request row would remain refused.

## 2. Baseline

**Confirmed.** Repository root `the repository`, branch `main`. Existing uncommitted work was left in place.

The local app on port 3000 was already running. `GET /api/health` is process liveness only. The database checked by `docker exec` into `supabase_db_MediaIQ` is catalog `postgres`, PostgreSQL 17.12, port 54322. Migration history is 29 versions, including `20261208172000` once. Ports 54329–54334 were not used.

Milestone 14 and the 5 December specification history said the packet had no quality-notes block. Milestone 15 implemented the notes and recorded a packet PASS. Later milestones repeated the older sentence. This review used the current source, not that repeated sentence.

## 3. Quality-notes investigation

### Original gap and root cause

**Confirmed.** The approved specification, step 5, requires the packet to include quality notes and not the CSV. The 5 December review said `evidenceText` did not write that block.

**Current code before this milestone.** `buildEvidencePacket` called `buildQualityNotes`. `evidenceText` wrote a `quality` line of short tokens. The saved summary was not trimmed. Campaign notes and campaign references that do not fit are dropped from the model text only, and an `O` token records the omission. `miaModelRequest` returns null when the byte ceiling still fails, so no partial packet is dispatched.

**What was still incomplete.**

- The instructions named `S`, `R`, `x`, `z`, and `O` only. `U`, `D`, `A`, `V`, `M`, `C`, `H`, and `P` were sent without a definition.
- The evidence page showed some of the same facts in other words, such as "This file did not include conversions." It did not list the quality notes, including the schema limit, count order, and omitted-rate notes, as one shared list.

Notes are not a stored column. Upload calculation stores the summary. Packet construction and the page recompute the notes from that summary. A question does not create a second copy.

### Intended behavior

A note is a limit of the file, not a recommendation and not an application error. Missing revenue or conversions are not zero. An omitted rate is not zero. A tracking-tag column is not part of the approved CSV contract. A file that adds one is rejected. The schema note says the campaign CSV has no tracking-tag field. It does not say a tag was inspected.

### Completeness matrix

| Quality-note area | Expected behavior | Actual behavior | Test evidence | Status |
| --- | --- | --- | --- | --- |
| Tracking tag | Valid files record the schema limit. An extra tracking column is rejected. The note does not say tracking was implemented. | `schema_scope` on every valid summary. `tracking_tag` header returns `unknown_header`. | `quality-budget.test.ts` | Verified |
| One currency column | No selected-currency note. Amounts stay in that currency. | `currency_selected` is absent when `currencySource` is `column`. | `quality-budget.test.ts` | Verified |
| Selected currency | Note that the file had spend and no currency column. | `currency_selected` when the parser option supplies the currency. | `quality-budget.test.ts` | Verified |
| Missing currency | Whole-file rejection. No inferred currency. | `currency_required` when no column and no selection. | `quality-budget.test.ts`, existing parser tests | Verified |
| Invalid currency or date | Whole-file rejection. | Invalid date `2026-02-31` is rejected. Invalid currency remains a parser rejection. | `quality-budget.test.ts`, `evidence.test.ts` | Verified |
| Several currencies | Spend is not added across currencies. | Two currency totals. No combined `20.00`. `separate_currencies` note. | `quality-budget.test.ts` | Verified |
| One date | The note says the period is one date. | `single_date` when start equals end. | `quality-budget.test.ts` | Verified |
| Several dates | The period is the saved start and end. No single-date note. | Harbor-style two-day file has no `single_date` note. | `quality-budget.test.ts` | Verified |
| Conversions and revenue absent | Notes say they were not in the file. They are not zero. | `conversions_absent` and `revenue_absent`. Messages do not contain `0`. | `quality-budget.test.ts` | Verified |
| Explicit zero | Zero stays zero. The absent notes are not added. | Conversions `"0"` and revenue `"0.00"` do not produce the absent notes. | `quality-budget.test.ts` | Verified |
| Blank optional cell | Whole-file rejection. | Blank campaign and blank optional cells return `missing_value`. | `quality-budget.test.ts`, `evidence.test.ts` | Verified |
| Exact rate | No omission note for that rate. | File CTR `0.2` has no file CTR omission. | `quality-budget.test.ts` | Verified |
| Zero denominator | Omitted, not shown as zero. | Note text is "Omitted because the denominator is zero." | `quality-budget.test.ts` | Verified |
| Inexact rate | Omitted, not rounded. | Harbor file CPC and campaign CPC use "not an exact decimal." | Browser read of Harbor; calculation tests | Verified |
| Count order | Clicks above impressions, or conversions above clicks, are reported. A valid order is not. | `clicks_above_impressions` and `conversions_above_clicks` only when the counts cross. | `quality-budget.test.ts` | Verified |
| Empty channel or campaign totals | A limitation note. | `no_channels` when the channel list is empty. | `quality-budget.test.ts` | Verified |
| Packet omission | Saved notes remain. Model text marks the omitted group. Over-ceiling dispatch does not happen. | `O.campaign` when a reduced packet still fits. `miaModelRequest` is null when it does not. | `quality-budget.test.ts` | Verified |

### Packet size

**Verified.** The check is UTF-8 bytes plus 256 bytes of framing, compared with the 3,000 ceiling. It is not a provider token count. Output remains `max_output_tokens` 500.

A longer first draft of the token legend pushed the two-campaign follow-up to 3,076 bytes and the request was refused before dispatch. The legend was shortened. The same follow-up then measured 2,724 body bytes, 20 bytes under the ceiling. The ceiling was not raised.

Harbor's page notes, read in the browser, are the schema limit, absent conversions, absent revenue, file CPC omitted as not exact, and Harbor campaign CPC omitted as not exact. Search and Social CPC stay exact, so they are not omission notes.

### Guided and Advanced

**Verified in the browser** on Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`. The Quality notes list sits outside the view toggle, so Guided and Advanced showed the same five notes. The list says the notes are limits, not recommendations. Ask MIA was not clicked. Generate AI Summary was not clicked. Delete evidence was not clicked. The latest answer remained the original refusal sentence.

The Advanced View control was still selected when the browser lock ended. The notes did not change between the two views.

### Corrections

- `src/server/evidence/quality-notes.ts` holds the note builder. `engine.ts` re-exports it.
- `src/components/evidence/quality-notes.tsx` renders that list on the upload summary and the evidence page.
- The model instructions name every quality token and say absent or omitted is not zero.
- A coverage omission says "campaign quality notes" or "campaign references" instead of calling both quality notes.
- Regression cases were added to `src/server/mia/quality-budget.test.ts`.

No schema, migration, ceiling, model, or endpoint change was made.

## 4. Provider adapter review

**Inspected. Not called.**

| Item | Current code |
| --- | --- |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `POST https://api.openai.com/v1/responses` |
| Authentication | `Authorization: Bearer` from `MEDIAIQ_OPENAI_API_KEY` when the variable is non-empty |
| Key | Present and non-empty. The value was not printed and was not used. |
| Body | `store: false`, `max_output_tokens: 500`, `reasoning.effort: none`, strict JSON schema `mia_evidence_references` |
| Retry | One `fetch`. No retry loop. Transport, non-200, and malformed body tests expect one call. |
| Timeout | 30 seconds, then `timeout` |
| Parsing | Structured facts only. Empty facts, prose, and provider refusals are not answers. |
| Usage | Input, cached input, output, and unexplained extra tokens. Missing fields stay null. |
| Reservation | Claim before dispatch. Unknown or unpriced usage is not released as zero. |
| Persistence | Completed answers store server-rendered text. A JSON string of references is not accepted. Refusal does not replace a validated exchange. |

Tests run with `NODE_TEST_CONTEXT`, so `miaProviderClient()` is null unless a test installs a throwing or scripted client.

## 5. End-to-end lifecycle

1. The signed-in session is the owner. The browser does not supply an owner id.
2. Evidence is read for that session. Another owner gets not-found.
3. `classifyQuestion` refuses a recommendation, benchmark, forecast, or cause before a provider call.
4. A supported question selects one saved reference. The packet includes the notes for that scope.
5. `assessMiaInput` measures UTF-8 bytes plus 256. Over the ceiling, no request body is dispatched.
6. `claim_mia_dispatch` opens the reservation only after that check and only for an approved provider and model.
7. `executeProviderRequest` performs one POST.
8. HTTP status, `x-request-id` when it matches the allowed pattern, and token usage are captured.
9. `readProviderResponse` accepts a completed structured body. Empty facts are invalid.
10. `factualSubstance` and `renderMiaAnswer` resolve values from the saved summary. Model amounts are not displayed.
11. `record_mia_attempt_outcome` stores the result. The exchange updates only for a completed answer with both question and answer.
12. Reported usage within the caps spends the computed amount and releases the hold. Unknown billing stays `reconciliation_required` and does not write the exchange.
13. A later `refuse_validated_mia_question` or `refuse_mia_selection` updates the request only.
14. Follow-up context is the latest exchange when the answer is not a refusal sentence.

If the provider has already accepted the HTTP call and usage is missing or inconsistent, the reservation stays open for reconciliation. The screen does not show a fabricated figure.

## 6. Historical failure analysis

| Record | What happened | Current handling |
| --- | --- | --- |
| `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | The provider accepted the call. Persistence rejected references sent as a JSON string. State remains `failed` / `result_not_stored`. | The application passes a JSON array. The database rejects a string. Unknown usage stays for reconciliation. |
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | HTTP 200, usage recorded, no usable facts. The screen shows the refusal sentence and references `[]`. | Empty facts are invalid. The sentence is not a successful spend answer. A later local refusal does not replace a validated exchange. This request itself remains refused. |

Milestones 27 through 34 are unchanged by this review. The corrected refusal function is still the applied function. The integrated acceptance test passed again on the established database and rolled back its disposable rows.

## 7. Cost model

Public OpenAI pricing consulted on 9 December 2026, without an account session:

- Standard short-context input: USD 0.10 per million tokens.
- Standard short-context output: USD 0.50 per million tokens.
- Cached input: USD 0.01 per million. Not used in the estimate.
- Cache writes: USD 0.125 per million. Not used in the estimate.
- Prompts over 272,000 input tokens use a higher tier. This application stays under that tier.

The local budget row stores the same uncached USD rates, 0.10 and 0.50. That is the rate the reservation math uses. It is not an account invoice.

Planning maximum for one request at the application ceilings, with no cache and no regional uplift:

`3000 * 0.10 / 1000000 + 500 * 0.50 / 1000000 = 0.00055` USD.

Three requests: `0.00165` USD.

Earlier figures:

- `0.00055` is this one-request ceiling.
- `0.00275` is five such requests, the Milestone 15 proposal size.
- `0.005` is not the product of the current ceilings. It is not used here.
- Milestone 15 also named a `0.05` approval cushion for five requests. That was a cushion, not the calculated price.

This proposal does not assume cached input. Actual cost is whatever the provider usage record says. Unknown usage is not estimated as zero.

## 8. Proposed live-validation sequence

**PROPOSED ONLY. NOT EXECUTED. OWNER APPROVAL REQUIRED.**

Dataset: Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301`, if it is still the current file. Expected evidence: spend USD 20.00, impressions 1,500, clicks 300, CTR 0.2, Search USD 12.00, Social USD 8.00, revenue absent, conversions absent, file CPC omitted.

Before any provider call, run the local revenue question and the local budget question. They must refuse with no provider call and must leave the exchange digest `2f9dc58cef3b991b525a0b7c0dcf34b7` unchanged.

Then, only after a new approval:

1. R1: "What is the total spend across all campaigns?" Expected sentence: `Spend for the file in USD was $20.00 USD.`
2. R2, only if R1 is validated, stored, and visible: "What is the clicks for the file?" Expected: `Clicks for the file was 300.`
3. R3, only if R2 is validated, stored, and visible: "What is the spend for Search?" Expected: `Spend for Search in USD was $12.00 USD.`

Model `gpt-6-luna`. Endpoint `POST https://api.openai.com/v1/responses`. `store: false`. No retry. Input ceiling 3,000 bytes plus 256 framing. Output ceiling 500 tokens. Maximum provider requests: **3**. Hard stop: **USD 0.01** of new recorded spend above the current `0.0000523`, or any unknown-usage state, whichever comes first.

A successful R1 replaces the single evidence exchange. The old R1 request row stays `refused`. The owner must accept that replacement before the first call. Do not retry R1's historical request id.

Stop on the first failed question. Do not continue. Do not release a reservation whose usage is unknown.

## 9. Test results

| Check | Result |
| --- | --- |
| Acceptance unit suite, after the legend was shortened | 270 passed, 1 skipped, 0 failed |
| Dedicated role transition | 6 passed, 0 skipped, 0 failed |
| Persistence | 1 passed |
| Refusal exchange | 1 passed |
| Integrated acceptance | 1 passed |
| Quality-note tests inside the unit suite | 14 passed in `quality-budget.test.ts` |
| Provider transport and reservation tests | Passed inside the unit suite |
| Lint | Passed |
| TypeScript | Passed |
| Production build | Passed. Next.js 16.4.6. 23 pages. Output `.next`. `MEDIAIQ_NEXT_DIST_DIR` unset. |

The skipped test is `restores the schema owner only when the runner follows reset role`. The skip is not a pass. The dedicated role-transition command passed it.

The first unit run in this milestone failed two follow-up tests because the longer legend crossed the input ceiling. That was corrected by shortening the legend, not by raising the ceiling. The unit suite was run again and passed.

## 10. Data and security preservation

Harbor, R1, the earlier failed request, original users, historical usage, reconciliation rows, and the Milestone 33 backup were not modified. The integrated test's disposable rows were rolled back or deleted by that test. Owner isolation and reservation tests passed. No grant, policy, or migration change was made.

## 11. Files changed

- `src/server/evidence/quality-notes.ts`: note builder moved here so the page and the packet share it.
- `src/server/mia/engine.ts`: re-exports that builder.
- `src/server/mia/provider.ts`: token legend completed; coverage wording distinguishes notes from references.
- `src/components/evidence/quality-notes.tsx`: shared note list.
- `src/components/evidence/summary-view.tsx` and `performance-intelligence.tsx`: show that list.
- `src/server/mia/quality-budget.test.ts`: completeness and legend tests.
- `docs/submission/spec.md`, `AGENTS.md`, `.cursorrules`, `README.md`, `docs/submission/provider-architecture.md`: current description updated. Historical milestone reports were not rewritten.
- `docs/submission/milestone-35-quality-notes-and-live-validation-readiness.md`: this record.

## 12. Remaining limitations

- Account availability of `gpt-6-luna` is unknown. No call was made to find out.
- Public price is not an invoice. Cache writes and regional uplift are excluded from the estimate on purpose.
- The input check remains a byte ceiling. A follow-up on the two-campaign sample now has about 20 bytes of room. A larger file still fails closed.
- A successful live answer replaces the one exchange slot.
- Production deployment, hosted database use, and a provider call remain unauthorized.
- The evidence tab was left on Advanced View.

## 13. Final verdict

Quality notes: **PASS**. Gap **CLOSED**.

Live validation: **CONDITIONALLY READY**. Separate owner approval is required before any request. The condition is that the owner accepts the exchange replacement, the three-request maximum, the USD 0.01 hard stop, the no-retry rule, and the fact that account availability is still unverified.

Production: **NO-GO**.
