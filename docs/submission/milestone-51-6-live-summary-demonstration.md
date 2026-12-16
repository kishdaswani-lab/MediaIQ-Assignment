# Milestone 51.6: Live AI Summary Demonstration

One live Summary was generated for the Harbor evidence through the signed-in page. The provider response was accepted, stored, and shown again after reload. Ask MIA was not started.

## 1. Preflight

The local database is `supabase_db_MediaIQ` on port 54322, database `postgres`. Migration history is 36. Version `20261213120000` (`summary_attempt_supersession`) is recorded. `public.begin_summary_replacement` and `mia_request_one_open_summary_per_evidence_idx` are installed.

The supplied original request id `4852aa22-bfb4-49f9-8acf-934bb021e860` is not the stored id. The stored refused request is `4852aa22-bfb4-49ed-8bbb-a487e6be8f66`. It was not modified. It remains refused, `attempt_open` false, with the sentence `That response could not be checked against the saved evidence.` Its usage is still 417 input tokens, 139 output tokens, billing `reported`, outcome `refused`, and actual cost `0.00011120000000000000`.

| Record | Result |
| --- | --- |
| Evidence `80567983-9cd9-4716-b4e1-454985f19d74` | Owner `the signed-in owner`, 142 source bytes |
| Replacement `bcf646e7-4738-4557-9847-d69c5f571ca8` | `validating`, `attempt_open` true, same owner and evidence, no usage row |
| Experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` | `summary`, `approved`, `openai`, `gpt-6-luna`, `https://api.openai.com/v1/responses`, 0 of 1 dispatches, ceiling `0.00055` |
| Other approved experiments on this evidence | 0 |
| Open Summary attempts | 1, the replacement |
| Holds | `unreconciled_unknown` 0, `processing_usage` 0 |

The listener on port 3000 is still process `4468`, started at 22:15:49 on 13 Dec 2026 from the server launch that set `NODE_USE_SYSTEM_CA=1`, left `NODE_TLS_REJECT_UNAUTHORIZED` unset, and found no insecure `NODE_OPTIONS`. That process has not been replaced.

The M51.2 contract is unchanged in the current code. The provider schema and `summaryReadingShape` require one `reading` string of 12–240 characters and reject any other key. Invalid readings, extra keys, unsupported claims, and contradictory comparisons are rejected. Server facts and comparisons are composed after the reading is accepted. Required coverage stays at most 16 facts. The locked Harbor Summary body is 1,238 bytes, 1,494 bytes with the 256-byte framing allowance, under the 3,000-byte ceiling.

No second replacement was created and no file was uploaded.

## 2. Dispatch

Signed in as `the signed-in owner`, one click of **Generate AI Summary** called `generateMiaSummaryAction` once. It finished in 4,764 ms. There was no retry and no direct provider call.

| Field | Value |
| --- | --- |
| Request | `bcf646e7-4738-4557-9847-d69c5f571ca8` |
| Experiment | `94ee254e-6a6f-4744-bdbd-7edef500e984` |
| Provider request id | `req_53fcd40d18ad472e840e35a8fd58a0aa` |
| HTTP status | 200 |
| Transport outcome | `accepted` |
| Delivery state | null |
| Transport stage | null |
| Input tokens | 296, cached 0 |
| Output tokens | 25 |
| Other billable tokens | null |
| Usage validated | true |
| Estimated reservation | `0.00055000000000000000` |
| Actual cost | `0.000042100000000000000000` |
| Latency | 4,383 ms |
| Semantic result | accepted, request `completed`, `failure_category` null |
| Model reading | `The recorded scope for Search is larger than for Social.` |

## 3. Rendered Summary

The stored performance-overview narrative is:

Observed. Spend for the file in USD was $20.00 USD. Clicks for the file was 300. Spend for Harbor in USD was $20.00 USD. Spend for Search in USD was $12.00 USD. Clicks for Search was 200. Spend for Social in USD was $8.00 USD. Clicks for Social was 100. Comparison. Spend for Search in USD is greater than Spend for Social in USD. $12.00 USD compared with $8.00 USD. Clicks for Search is greater than Clicks for Social. 200 compared with 100. Search spend is 60 percent of file spend. Social spend is 40 percent of file spend. Search clicks are 2 times Social clicks. Reading. The recorded scope for Search is larger than for Social. Limits. Conversions were not in the saved file. Cost per conversion is not available from this evidence. Revenue was not in the saved file. Revenue and revenue per spend are not available from this evidence.

The page shows that narrative under **MIA summary**. Channel, campaign, and funnel panels show the server-owned sentences for those scopes. Advanced view shows `Shared summary request bcf646e7-4738-4557-9847-d69c5f571ca8`.

## 4. Product acceptance

Accepted. The response has one reading and was stored as a completed Summary. The reading names Search and Social and says the recorded Search scope is larger, which agrees with the saved spend and click comparisons. The displayed amounts and comparisons are the server sentences: file spend USD 20.00, file clicks 300, Search USD 12.00 and 60 percent, Social USD 8.00 and 40 percent, Search clicks 200, Social clicks 100, and Search clicks twice Social clicks. Limits disclose that conversions and revenue were not in the file. The reading contains no digits, causes, recommendations, ROI, or profitability claims.

Reload of `http://localhost:3000/evidence/80567983-9cd9-4716-b4e1-454985f19d74` shows the same **MIA summary** and the same request id. The request remains on evidence `80567983-9cd9-4716-b4e1-454985f19d74` and owner `the signed-in owner`.

## 5. Accounting

Verified usage is 296 uncached input tokens at USD 0.10 per million and 25 output tokens at USD 0.50 per million:

`296 * 0.10 / 1000000 + 25 * 0.50 / 1000000 = 0.0000421`

The stored actual cost is `0.000042100000000000000000`. Billing is `reported` and the outcome is `completed`. The PHP equivalent at 7.04 and 35.20 per million is `0.00296384`. USD spent moved from `0.000738400000000000000000` to `0.000780500000000000000000`. PHP spent moved from `0.05198336000000000000` to `0.05494720000000000000`. Both differences match the new usage.

USD reserved, USD hold, PHP reserved, and PHP hold are 0. Hold counters remain 0. No reconciliation row was written for this request because the outcome was a verified completed delivery, not a release. The dispatch row records the proposal `reserved_usd` `0.00055000000000000000` and `consumed_at` `2026-12-14 14:41:56.944362+00`. The experiment is `completed`, 1 of 1, stop reason `dispatch_limit`. Actual cost is below the USD 0.00055 ceiling. The historical refusal usage was not changed. No open Summary attempt remains.

## 6. Tests

No application code changed. `npm test`: 314 tests, 312 passed, 0 failed, 2 skipped. `npm run lint` passed. `npx tsc --noEmit` passed.

## 7. M52 readiness

The saved Summary is ready to ground a later question. This milestone did not start Ask MIA. No question experiment is approved for this evidence. The Summary experiment has used its one dispatch and cannot be reused. A comparative question needs a separate authorization and its own approved question experiment.
