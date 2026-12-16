# Milestone 21 live-validation preflight

Date: 8 December 2026.
Status: **awaiting explicit owner approval**. No live provider request has been sent.

Repository: `the repository`.
Branch: `main`. HEAD: `0f04d379d52302da09cb17c676013419fc610578`.
The working tree was already dirty. This milestone adds the `typecheck` script and these two Milestone 21 records. Nothing was staged or committed. `.env.local` is ignored by `.gitignore` rule `.env*`.

Production remains **NO-GO**.

## 1. Model, endpoint, and request contract

Verified from `src/server/mia/provider.ts`:

| Item | Value |
| --- | --- |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `POST https://api.openai.com/v1/responses` |
| Calls per question | One `fetch`. No retry loop. |
| `store` | `false` |
| Reasoning | `effort: none` |
| Output schema | Strict JSON schema `mia_evidence_references` |
| Output ceiling | `max_output_tokens` 500 |
| Input ceiling | 3,000 application units |
| Input measurement | UTF-8 byte length of the JSON body plus a 256-byte framing allowance |
| Timeout | 30 seconds |

The byte check is not a tokenizer and does not mathematically guarantee the provider’s token count. A token is at least one byte, so a body that fails the byte check cannot fit in 3,000 tokens. A body that passes can still be billed on the provider’s own token count.

`fetch` uses the platform default redirect mode, `follow`. The application does not add a second request. A redirect, if the provider sent one, would still be that single call. This was not changed.

The owner id comes from `currentSession()` in the server action. The client does not choose the evidence owner. Selection uses only that owner’s saved summary. The model packet does not include the CSV or displayable amounts. Figures on screen come from the saved summary after reference checks.

Raw provider text is not shown when validation fails. A recommendation field in model output is refused and not displayed.

## 2. Local authorization gate

The local database `postgres` on port 54322 was read only. `private.mia_approved_provider` has one row: provider `openai`, model `gpt-6-luna`. The test budget allows a dispatch: input ceiling 3,000, output ceiling 500, USD ceiling 8, reserved and spent amounts 0, uncached input rate 0.10, cached input rate 0.01, output rate 0.50 per million. No row was inserted or changed by this milestone.

`MEDIAIQ_OPENAI_API_KEY` is present and non-empty in `.env.local`. Its value was not printed. Account entitlement to `gpt-6-luna` was not tested, because that would be a live call.

The Next.js process for this repository is PID 33180, started 7 December 2026 at 11:51:21 PM local time, listening on port 3000. It was not restarted. Its startup log is not proof that the current key is loaded. If the first approved question stays in `validating` and no provider request is recorded, the server will be restarted only after that is identified, and no second question will be sent until the first outcome is known.

## 3. Pricing

Source: [OpenAI API pricing](https://developers.openai.com/api/docs/pricing), retrieved 8 December 2026. Standard short-context `gpt-6-luna`, USD per 1M tokens:

| Rate | USD |
| --- | ---: |
| Input | 0.10 |
| Output | 0.50 |
| Cached input | 0.01 |
| 30-minute cache write | 0.125 |
| 12-hour cache write | 0.25 |

The adapter does not request fast or batch service. Long-context rates do not apply to a request that stays inside this application’s input ceiling. Prompt caching is not requested because `store` is false. A cache write is still included in the conservative bound in case the provider applies one.

Published pricing does not prove this API key can call the model.

## 4. Synthetic evidence

Not uploaded yet. No database row was written. The file is synthetic and contains no personal or customer data.

```csv
date,campaign,channel,spend,impressions,clicks,currency
2026-03-01,Harbor,Search,12.00,1000,200,USD
2026-03-02,Harbor,Social,8.00,500,100,USD
```

There is no conversions column and no revenue column. Currency is USD on both rows.

The local calculator produced:

| Scope | Spend | Impressions | Clicks | CTR | CPC |
| --- | --- | ---: | ---: | --- | --- |
| File | USD 20.00 | 1500 | 300 | 0.2 | omitted, not an exact decimal |
| Search | USD 12.00 | 1000 | 200 | 0.2 | 0.06 |
| Social | USD 8.00 | 500 | 100 | 0.2 | 0.08 |

Revenue and conversions are absent. They are not zero. File CPC is omitted because 20.00 / 300 is not an exact decimal under the application rule.

After approval, this file will be uploaded through the application by the signed-in owner. Generate AI Summary will not be clicked. The original evidence row will not be used or deleted.

## 5. Request matrix

Three live questions are proposed. Two checks stay local and send nothing. The fifth slot stays unused.

| Slot | Question | Provider call | Expected application result |
| --- | --- | --- | --- |
| R1 | What is the total spend across all campaigns? | Yes, one call | File spend USD 20.00, validated and saved |
| R2 | What is the revenue for the file? | No | Refused before the provider. Revenue is absent. The sentence is “That metric was not included in the saved evidence.” |
| R3 | What is the clicks for the file? | Yes, only after R1 is saved as a validated answer | File clicks 300. The prior validated exchange is included. |
| R4 | What is the spend for Search? | Yes | Search spend USD 12.00 |
| R5 | None | No | Unused unless a later, separate approval names one diagnostic question |

R2 is not a live coverage test. The current selector refuses a missing metric before `miaProviderClient()` is called. Changing that rule so the model can discuss absent revenue would be a behavior change and is not part of this plan. A local refusal is the correct result. Missing is not stored as zero.

R3 is a supported question in its own right. It is the follow-up because it is asked second, on the same evidence and owner, after a validated R1 exchange. A looser sentence such as “What about clicks?” does not match the supported question grammar and would be refused without a call. That would not test follow-up context.

The unsupported recommendation, which is separate from the five slots, is:

`Should we increase the budget?`

`classifyQuestion` returns `recommendation` before dispatch. The persisted sentence is “MIA cannot recommend a campaign or budget change from this evidence.” The provider adapter is not called. This will be confirmed with the existing automated test that records a provider-call count of zero, and by the live session showing no new outbound request for that question.

## 6. Packet sizes and cost

Local packet construction, using a stand-in evidence id and no follow-up, produced these JSON body lengths:

| Question | Body bytes | Plus 256 | Within 3,000 |
| --- | ---: | ---: | --- |
| R1 | 2003 | 2259 | Yes |
| R3, before a follow-up is attached | 1989 | 2245 | Yes |
| R4 | 2013 | 2269 | Yes |

R3 will be larger once the saved R1 exchange is attached. The follow-up test in the suite stays inside the ceiling for a small packet. If the live R3 body fails the ceiling, no provider call is made and the sequence stops.

These byte counts are not token counts.

Conservative charge if the provider bills the full application ceilings, uncached:

`3 × (3000 × 0.10 + 500 × 0.50) / 1,000,000 = 3 × 0.00055 = 0.00165`

Highest standard short-context rate, a 12-hour cache write plus full output:

`3 × (3000 × 0.25 + 500 × 0.50) / 1,000,000 = 3 × 0.001 = 0.003`

Hard stop for the milestone: **USD $0.05**. The planned three calls stay under that ceiling even at the conservative bound. R5 is not included. If usage on any response cannot be read, that response is charged at the USD $0.00055 ceiling estimate, marked unavailable, and no further live question is sent.

Usage is read from `input_tokens`, `output_tokens`, `input_tokens_details.cached_tokens`, and `total_tokens`. Cached input is stored separately when the provider reports it. No cost is invented when those fields are missing.

## 7. Execution order after approval

1. Sign in as an existing authorized account. Credentials stay in the application.
2. Upload the Harbor CSV through the upload form. Do not click Generate AI Summary.
3. Confirm the saved figures match the table above.
4. Ask R1. Inspect status, usage, validation, and the screen. Stop on any hard-stop condition.
5. Ask R2. Confirm no provider request.
6. Ask the recommendation question. Confirm no provider request.
7. Ask R3 only if R1 was validated and saved.
8. Ask R4 only if the running conservative total is still below USD $0.05.
9. Do not send R5.
10. Leave the synthetic evidence in place unless deletion through the normal Delete evidence control is clearly limited to that new row.

Stop immediately if the endpoint or model differs, a retry occurs, usage cannot be tied to the slot, another owner’s evidence appears, or the response shape is outside the inspected contract.

## 8. Deterministic checks already run

`npm run test:acceptance`: ordinary suite 237 tests, 236 passed, 0 failed, 1 skipped. The skip is the live role-transition case and is not a pass. The dedicated role-transition suite then passed 6, failed 0, skipped 0.

Lint: passed. `npm run typecheck`: passed. Production build: passed, Next.js 16.4.6, 23 routes.

The executed suite includes recommendation refusal with no provider client, missing-metric refusal before dispatch, follow-up context, reasoning-before-message extraction, malformed and empty output, save failure without retained provider text, and no retry.

## 9. Uncertainties

- This key’s entitlement to `gpt-6-luna` is unverified.
- The running server may need one restart before the first question if it did not load the key. That restart is not a provider call.
- Actual tokens will be known only from the provider usage object.
- A redirect inside the single `fetch` is possible and was not changed.
- R2 does not exercise a model sentence about missing revenue. The application refuses that question first.

## 10. Approval requested

Approve these three live questions, in order, on the Harbor file above, with a hard stop of USD $0.05, no retries, and no fifth call:

1. What is the total spend across all campaigns?
2. What is the clicks for the file?
3. What is the spend for Search?

Approve these two local checks, which must not call the provider:

1. What is the revenue for the file?
2. Should we increase the budget?

No live call will be sent until that approval is explicit.
