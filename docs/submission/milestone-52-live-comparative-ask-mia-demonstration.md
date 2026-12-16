# Milestone 52: Live Comparative Ask MIA Validation

Ask MIA answered “Which platform is delivering more clicks?” from the saved Harbor evidence. One question experiment was approved and dispatched once. The completed Summary experiment was not reused.

## 1. Preflight

The local database is `supabase_db_MediaIQ` on port 54322. Migration history is 36, including `20261213120000`. The one-open Summary index remains installed.

Evidence `80567983-9cd9-4716-b4e1-454985f19d74` belongs to `the signed-in owner` and still has 142 source bytes. Summary request `bcf646e7-4738-4557-9847-d69c5f571ca8` remains `completed`, with usage of 296 input tokens, 25 output tokens, and actual cost `0.000042100000000000000000`. The refused request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66` is unchanged. Summary experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` remains `completed`, 1 of 1, stop reason `dispatch_limit`.

No question request existed. USD and PHP reserved and hold amounts were 0. Hold counters were 0. The listener on port 3000 is still process `4468` from the launch that set `NODE_USE_SYSTEM_CA=1` and left `NODE_TLS_REJECT_UNAUTHORIZED` unset.

The existing question path approves one experiment whose permitted question is exactly `Which platform is delivering more clicks?`. Approval does not call the provider. Ask MIA opens a question request and dispatches it when the request is `validating`. Dispatch is limited to the approved provider and model, and a question that does not match the permitted text is rejected before the dispatch row is stored. The displayed numbers come from the saved evidence. A model amount is not used as the answer.

## 2. Question experiment

The signed-in owner clicked **Approve question experiment** once. The page reported “Question experiment approved.”

| Field | Value |
| --- | --- |
| Experiment | `e58d91da-723e-4d1d-b0d3-a90360f9b939` |
| Owner | `the signed-in owner` |
| Evidence | `80567983-9cd9-4716-b4e1-454985f19d74` |
| Purpose | `question` |
| Status at approval | `approved` |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `https://api.openai.com/v1/responses` |
| Dispatches | 0 of 1 |
| Ceiling | USD `0.00055` |
| Permitted question | `Which platform is delivering more clicks?` |

No question request existed yet. Reserved and hold amounts stayed 0. The Summary experiment stayed `completed` at 1 of 1.

## 3. Dispatch

The performance-overview Ask MIA field was submitted once with `Which platform is delivering more clicks?`. The server log shows one `askMiaQuestionAction` for that question, lasting 5,008 ms. There was no retry and no direct provider call.

| Field | Value |
| --- | --- |
| Request | `03f8c6df-fa10-4c7b-8388-222b998337db` |
| Experiment | `e58d91da-723e-4d1d-b0d3-a90360f9b939` |
| Provider request id | `req_ad350b79e4d64f7e8e594b8db7998f44` |
| HTTP status | 200 |
| Transport outcome | `accepted` |
| Delivery state | null |
| Input tokens | 476, cached 0 |
| Output tokens | 152 |
| Actual cost | `0.00012360000000000000` |
| Usage validated | true |
| Latency | 4,521 ms |
| Semantic result | accepted, request `completed`, `failure_category` null |

## 4. Stored answer and references

Question: `Which platform is delivering more clicks?`

Answer: `Clicks for Search was 200. Clicks for Social was 100. Clicks for Search is greater than Clicks for Social. 200 compared with 100. This comparison is only about clicks. It does not show conversions, revenue, or overall performance.`

Stored references, both for this evidence and the period 2026-03-01 through 2026-03-02:

- `clicks`, channel `Search`, unit `count`
- `clicks`, channel `Social`, unit `count`

The answer names Search as greater, reports 200 and 100, and compares those two counts. It does not add a separate sentence that says “twice.” The two-to-one relationship is the recorded comparison `200 compared with 100`. The figures are the saved click counts. The closing sentence limits the comparison to clicks and does not give a cause, a recommendation, or an optimization instruction.

## 5. Product acceptance

Accepted. The answer identifies Search, reports 200 and 100 clicks, and compares those saved counts. It was stored on the question request and on the evidence as the latest exchange. Reload of the evidence page shows the same question and the same answer in Latest exchange. The MIA summary remains on the page. The reference objects stay on the request. The exchange panel shows the question and answer, not a separate reference list.

## 6. Accounting

Verified usage is 476 uncached input tokens at USD 0.10 per million and 152 output tokens at USD 0.50 per million:

`476 * 0.10 / 1000000 + 152 * 0.50 / 1000000 = 0.0001236`

The stored actual cost is `0.00012360000000000000`. Billing is `reported` and the outcome is `completed`. The PHP equivalent at 7.04 and 35.20 per million is `0.00870144`. USD spent moved from `0.000780500000000000000000` to `0.000904100000000000000000`. PHP spent moved from `0.05494720000000000000` to `0.06364864000000000000`. Both differences match this question only.

USD and PHP reserved and hold amounts are 0. Hold counters are 0. No reconciliation row was written because the outcome was a verified completed delivery. The dispatch row records `reserved_usd` `0.00055000000000000000` and `consumed_at` `2026-12-14 14:51:15.921638+00`. The question experiment is `completed`, 1 of 1, stop reason `dispatch_limit`. Actual cost is below USD 0.00055.

The Summary usage and the Summary experiment dispatch count are unchanged.

## 7. Tests

No application code changed. `npm test`: 314 tests, 312 passed, 0 failed, 2 skipped. `npm run lint` passed. `npx tsc --noEmit` passed.

## 8. Limitations

The question experiment has used its one dispatch and cannot be reused. A further question needs a separate authorization. The answer does not say “twice”; it states Search is greater and compares 200 with 100. The exchange panel does not render the stored reference objects as their own list. No recommendation, optimization, or execution feature was added.
