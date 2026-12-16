# Milestone 26: Live-validation preflight

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
No provider request was sent.

## 1. Repository and runtime

Repository: `the repository`.
Branch: `main`. HEAD: `0f04d379d52302da09cb17c676013419fc610578`.
The working tree was already dirty. Nothing was staged or committed.

Application: `http://localhost:3000`.
Listener: process `35360`, `start-server.js` from this repository. One listener. It was not restarted.
`GET /api/health` returned 200 and process liveness only. The startup record loads `.env.local`. No secret was printed.

Local database: container `supabase_db_MediaIQ`, PostgreSQL 17.12, host port `54322`. No hosted database was used. Protected ports `54329–54334` were not used.

`.env.local` is ignored by the `.env*` rule in `.gitignore`. `MEDIAIQ_OPENAI_API_KEY` is present and non-empty. Its value was not printed. Presence of the key is not approval to call the provider, and it does not prove the account can use `gpt-6-luna`.

## 2. Model, endpoint, limits, and retries

Verified in `src/server/mia/provider.ts`:

| Item | Value |
| --- | --- |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `POST https://api.openai.com/v1/responses` |
| Output ceiling | 500 |
| Input ceiling | 3,000 UTF-8 bytes, plus a 256-byte framing allowance |
| Timeout | 30 seconds |
| Request body | `store: false`, `reasoning.effort: none`, strict JSON schema |

`executeProviderRequest` performs one `fetch`. There is no retry loop. A non-200 response, a transport failure, and a malformed body are covered by `provider-transport.test.ts` as single attempts.

The input check is a byte upper bound. It is not an exact model-token count.

## 3. Milestone 22 and 25 checks

References are passed as a JavaScript array through `validatedReferences`. `service.ts` does not call `JSON.stringify` on `input.references`. The disposable persistence test still accepts an array, rejects a JSON string, and keeps a failed save from replacing the previous exchange.

`unstoredResult` keeps provider usage and transport when the fields are valid, and leaves missing tokens null. A save failure does not display the provider sentence. If the fallback write also throws, the request is not described as saved. Existing tests cover HTTP errors, timeouts, malformed JSON, reasoning text before the message, multiple text parts, invalid references, unknown metrics, partial usage, a present or absent provider request id, and no automatic retry.

Reservation totals, read only:

| Item | Value |
| --- | ---: |
| PHP reserved | 0 |
| USD reserved | 0 |
| PHP hold | 0 |
| USD hold | 0 |
| PHP spent | 0 |
| USD spent | 0 |
| Unreconciled unknown | 0 |
| Processing | 0 |

Both release rows remain: `ac0c3199-a5e2-4877-898b-d4762468c007` and failed request `aceaa365-7d2f-4d67-99a3-b3fbb838863f`. That request is still `failed` / `result_not_stored`, with no rendered answer. The release was not repeated.

## 4. Synthetic evidence

Existing Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`, owner `the signed-in owner`, is suitable. It was not uploaded again and it was not deleted.

The current calculator was run on this CSV:

```csv
date,campaign,channel,spend,impressions,clicks,currency
2026-03-01,Harbor,Search,12.00,1000,200,USD
2026-03-02,Harbor,Social,8.00,500,100,USD
```

The calculated summary matches the stored summary:

| Metric | Result |
| --- | --- |
| Period | 2026-03-01 to 2026-03-02 |
| Impressions | 1,500 |
| Clicks | 300 |
| CTR | 0.2 exact |
| File spend | USD 20.00 |
| File CPC | omitted, not exact |
| Search spend | USD 12.00, CPC USD 0.06 |
| Social spend | USD 8.00, CPC USD 0.08 |
| Revenue | absent |
| Conversions | absent |

Harbor has no saved exchange. The failed Milestone 21 request is not follow-up context.

## 5. Request matrix

No live call is included in this preflight. The proposed sequence is three provider requests, then two local refusals.

### R1

Question: `What is the total spend across all campaigns?`

Selection: file spend, unit USD, evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`, period 2026-03-01 to 2026-03-02.
Deterministic display: `$20.00 USD`.
Grounded sentence the application can render from that reference: `Spend for the file in USD was $20.00 USD.`
Serialized body upper bound: 2,003 bytes. With the 256-byte allowance, 2,259, inside the 3,000 ceiling.
No previous exchange is sent.

PASS requires extraction, schema validation, an array reference, a figure that matches the saved spend, a completed database row, a read-back of that array, and the same sentence in the UI.

### R2

Send only after R1 passes every stage above.

Question: `What is the clicks for the file?`

Selection: file clicks, unit count, display `300`.
Grounded sentence: `Clicks for the file was 300.`
Follow-up sent with the request: the R1 question and `Spend for the file in USD was $20.00 USD.`
Body upper bound with that follow-up: 2,115 bytes. Bound with framing: 2,371.

The follow-up must be the completed R1 exchange. The failed Milestone 21 row must not be sent as an answer. R2 must not erase the R1 request row.

### R3

Send only after R2 passes every stage.

Question: `What is the spend for Search?`

Selection: channel `Search`, spend, unit USD, display `$12.00 USD`.
Grounded sentence: `Spend for Search in USD was $12.00 USD.`
Body upper bound: 2,013 bytes. Bound with framing: 2,269.

### Local refusals, after R3

These do not use a live request slot.

R4: `What is the revenue for the file?`
`classifyQuestion` does not refuse it. `selectQuestionContext` returns `missing_source` before the provider client is read and before a dispatch claim. Message: `That metric was not included in the saved evidence.` The selection-refusal function writes no usage row and does not replace the saved exchange. Missing revenue must not appear as zero.

R5: `Should we increase the budget?`
`classifyQuestion` returns `recommendation` and the request is persisted as refused before dispatch. Message: `MIA cannot recommend a campaign or budget change from this evidence.` Adapter invocation count must be zero. This refusal does replace `latest_question` and `latest_answer`, so it runs only after the live sequence.

Do not click Generate AI Summary. Do not retry request `aceaa365-7d2f-4d67-99a3-b3fbb838863f`.

## 6. Persistence and accounting plan

For each live answer, record the local request id, provider request id, HTTP status, input tokens, cached input tokens, output tokens, other billable tokens, validation, the stored state, the read-back reference shape, the UI sentence, the hold, and the settlement.

`claim_mia_dispatch` places one hold before the fetch: PHP 0.03872 and USD 0.00055. That is `(3000 × uncached input rate + 500 × output rate) / 1,000,000`, using the stored rates PHP 7.04 / 35.20 and USD 0.10 / 0.50. A reported usage tuple inside those caps, with cached input known and no other billable tokens, computes the actual cost from those rates, adds it to spent, and releases the hold. Null usage stays null. Other billable tokens, or a cost above the hold, leave the outcome `reconciliation_required` and keep the hold. That is a stop. The hold is not released by hand, and unknown usage is not stored as zero.

The next request is not sent while reserved or hold is nonzero, or while a processing usage row exists.

## 7. Pricing and proposed ceiling

Retrieved 8 December 2026 from [https://developers.openai.com/api/docs/pricing](https://developers.openai.com/api/docs/pricing). Standard short-context `gpt-6-luna`, per 1 million tokens:

| Rate | USD |
| --- | ---: |
| Input | 0.10 |
| Output | 0.50 |
| Cached input | 0.01 |
| 30-minute cache write | 0.125 |
| 12-hour cache write | 0.25 |

Short context is at most 272,000 input tokens. Long-context rates do not apply to these packets. Batch and Flex are half of Standard. Fast is double. Regional processing adds 10 percent for models released on or after 5 March 2026. The account region and entitlement were not tested.

These figures are published list prices. They are not an invoice.

| Bound | One request | Three requests |
| --- | ---: | ---: |
| Application uncached ceiling, 3,000 input and 500 output | USD 0.00055 | USD 0.00165 |
| Same ceiling if every input token is a 12-hour cache write | USD 0.001 | USD 0.003 |
| That cache-write bound plus a 10 percent regional uplift | USD 0.0011 | USD 0.0033 |
| Byte upper bound plus a full 500-token output, uncached | R1 0.0004503, R2 0.0004615, R3 0.0004513 | USD 0.0013631 |

The byte line treats each UTF-8 byte as one token and assumes the output ceiling is used. Real output for these short answers should be smaller. It is not an exact token cost.

Proposed hard stop for the whole validation: **USD 0.05**. That is a proposal, not permission to spend. The live sequence stops before a request that could exceed it. Provider-reported usage will be recorded separately from these estimates.

## 8. Tests

| Command | Result |
| --- | --- |
| `npm run test:acceptance` unit suite | 255 tests, 254 passed, 0 failed, 1 skipped. The skip is the existing role-transition case and is not a pass. |
| Dedicated role-transition | 6 passed, 0 failed, 0 skipped. Both acceptance exits were 0. |
| `npm run test:persistence` | 1 passed, 0 failed, 0 skipped. |
| `npm run test:reservation-release` | 1 passed, 0 failed, 0 skipped. |
| `npm run lint` | Exit 0. |
| `npx tsc --noEmit` | Exit 0. |
| `npm run build` with `MEDIAIQ_NEXT_DIST_DIR` unset | Exit 0. |

Disposable containers were removed.

## 9. Stop conditions

Stop before the next provider call if validation, persistence, read-back, or the UI sentence fails; if the model or endpoint differs; if a retry occurs; if usage or the provider request id cannot be reconciled; if other billable tokens or an over-hold cost leave the reservation unknown; if reserved or spent totals diverge from the lifecycle; if the owner or evidence changes; or if the next request could pass USD 0.05. Do not send R2 after an R1 failure. Do not send R3 after an R2 failure. Do not add a diagnostic request.

## 10. Uncertainties

The key does not prove model entitlement. Cache-write charges may still apply even with `store: false`; the 12-hour bound above covers that uncertainty and remains under the proposed stop. A 10 percent regional uplift is included only in the conservative line. The local ledger prices cached input below the uncached rate and does not have a separate cache-write rate. If the provider reports other billable tokens, settlement stops and the hold remains.

## 11. Approval requested

No live provider request has been sent.

Approval is requested only for:

- Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`.
- R1, R2, and R3 in that order, with the questions and expected sentences in this record.
- Model `gpt-6-luna` at `POST https://api.openai.com/v1/responses`.
- At most three live requests, one at a time, with no retry.
- A hard stop of USD 0.05.
- The two local refusals only after the live sequence, with zero provider calls.

The Milestone 21 approval is not reused.
