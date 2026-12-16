# Milestone 51.2: Summary Contract Redesign

The Summary contract now asks the model for one bounded reading. The server supplies every displayed metric, comparison, and absence note. Schema length limits and the local shape check use the same constants. No provider request was sent.

## 1. Existing contract

Before this change, a Summary asked the model for observations, comparisons, a reading, and limits. `summaryResponseSchema` allowed unrestricted strings for observations and the reading. Local structural validation then required each observation to be 1–80 characters and the reading to be 1–240 characters. The model was also expected to echo metric codes that the server had already calculated.

The live request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66` returned HTTP 200. Input tokens were 417, output tokens were 139, and the recorded cost was USD 0.0001112. The body was not retained. The application stored exactly: “That response could not be checked against the saved evidence.”

| Role | Previous fields |
| --- | --- |
| Model-generated | observations, comparisons, reading, limits |
| Server-computed | file, channel, and campaign totals; exact rates; quality notes |
| Validator-required | observation count and length, comparison shape, reading length, required evidence codes |
| Persisted | composed panel JSON on success, or the generic refusal sentence; `validated_references` |
| Displayed | panel narrative built from the composed document |

Question requests still use the facts-and-comparisons schema. That schema was not simplified.

## 2. Exact structural mismatch

The provider schema and the local validator did not share length bounds. A completed object could satisfy the schema and still fail `compactSummaryReady` when an observation or reading was outside 1–80 or 1–240 characters. Both failures discarded the body and stored the same sentence, so the exact failing field on the live response remains **UNKNOWN**.

Putting `minLength` and `maxLength` on the old observation and reading fields was measured and not kept. That attempt grew the Harbor request from 1,900 bytes to 1,959 bytes, and the existing 12-channel packet no longer fit the input ceiling. The validator was not weakened to make the old schema fit.

## 3. Proposed and implemented contract

The preferred design fits the approved Summary architecture. `docs/submission/spec.md` already requires the server to render every displayed number from saved evidence. The model reading is explanatory text. It is not a source of metric values.

Implemented response:

```json
{ "reading": "Search recorded more of the recorded spend than Social." }
```

`reading` is a string of 12 to 240 characters. `SUMMARY_READING_MIN_LENGTH` and `SUMMARY_READING_MAX_LENGTH` are the only length constants. `summaryResponseSchema` and `summaryReadingShape` both use them. Any key other than `reading` is `invalid_response_shape`.

| Role | Current fields |
| --- | --- |
| Model-generated | `reading` only |
| Server-computed | required spend and click facts, two-channel comparisons, exact share and multiple sentences, conversion and revenue absence notes |
| Validator-required | the same 12–240 reading bound, then a direction that matches a server comparison, then coverage of the required facts |
| Persisted | panel JSON whose numbers come from the server, or a fixed refusal sentence; `failure_category` holds the internal code for a Summary refusal |
| Displayed | Observed, Comparison, Reading, and Limits panels |

The model cannot override those observations. A response that includes amounts, extra metric arrays, or a facts payload is rejected before composition. Displayed amounts such as `$20.00`, `$12.00`, and `$8.00` are rendered by `renderMiaAnswer` and the server comparison sentences.

A two-channel reading must name both channels and say which recorded scope is larger or smaller. The direction is checked against `authoritativeComparison`. Spend is the default metric. The words click or clicks select the click comparison. A single-scope “only” reading is accepted when the file does not have exactly two channels. Digits are rejected except when they are part of a saved channel or campaign name. The reading may not contain a currency symbol, a cause, a recommendation, a forecast, a benchmark, an efficiency claim, profit, ROI, ROAS, conversion, or revenue.

Limits are taken only from saved quality notes. Absent conversions and revenue stay disclosed. A present conversion count is not described as absent.

Instructions still name the short quality tokens: S, U, D, A, V, M, R, x, z, C, H, P, and O.

## 4. Request packet sizes

The input ceiling remains 3,000 bytes plus 256 framing bytes. The output ceiling remains 500 tokens. Neither limit was raised.

| Evidence | Request body | Body plus 256 framing | Within ceiling |
| --- | ---: | ---: | --- |
| Harbor, two channels | 1,238 bytes | 1,494 | yes |
| Existing 12-channel case | 2,058 bytes | 2,314 | yes |

Harbor was 1,900 bytes under the previous schema. Both sizes are locked in `summary-readiness.test.ts`.

The 12-channel packet fits. A Summary of that file still cannot be composed: the required fact list is longer than 16, so the result is `missing_evidence_coverage`. That coverage cap was not raised.

## 5. Validation rules

`summaryReadingShape` rejects, in order:

| Code | Condition |
| --- | --- |
| `invalid_response_shape` | value is not an object, or it has a key other than `reading` |
| `missing_required_field` | `reading` is absent |
| `invalid_field_type` | `reading` is not a string |
| `invalid_field_length` | length is outside 12–240 |

`inspectReading` and `assessPerformanceSummary` then apply:

| Code | Condition |
| --- | --- |
| `unsupported_claim` | digits or currency symbols outside a saved name, a forbidden claim word, an unknown capitalized word, or no comparable direction |
| `contradictory_comparison` | both directions, no “than”, a spend comparison without one currency, or a direction that disagrees with the saved comparison |
| `missing_evidence_coverage` | no required facts, more than 16 required facts, an unavailable fact, or a required comparison the server cannot verify |

There is no truncation of an overlong reading. The response is rejected.

User-facing sentences stay fixed:

- Structural codes use “That response could not be checked against the saved evidence.”
- `missing_evidence_coverage` uses “MIA could not use that response as evidence. The summary did not cover the saved channel evidence.”
- `unsupported_claim` uses “MIA could not use that response as evidence. The summary included a claim the saved file does not support.”
- `contradictory_comparison` uses “MIA could not use that response as evidence. The summary disagreed with the saved comparison.”

The model reading is not copied into the refusal. Question refusals still store `failure_category` null and the previous structural sentence.

For a Summary refusal, the internal code is stored in the existing `failure_category` column. No migration was applied. The existing `private.sync_usage_delivery_state` trigger runs after `failure_category` changes. When that category is one of these new codes and `transport_outcome` is `accepted`, `private.mia_delivery_state` returns `completed`. The M51 row is unchanged because its `failure_category` is still null. A future Summary refusal will therefore receive `delivery_state` `completed` through that existing trigger. The SQL functions were not edited. A separate column would be required if these diagnostics must stay out of `failure_category`; that change is not proposed as a migration in this milestone.

## 6. Evidence-grounding guarantees

The server builds the required facts: file spend when there is one currency, file clicks, single-campaign spend when there is one currency, and each channel’s spend and clicks. For exactly two channels it also builds the click comparison and, when both channels share that currency, the spend comparison. Shares and exact multiples are calculated with the existing decimal helpers. A zero denominator is omitted. A recorded zero is shown as zero. Missing conversions and revenue are stated from quality notes.

The reading cannot introduce a numeral that is not part of a saved name. The Harbor fixture reading contains no digits and no amounts. The composed overview still states file spend `$20.00`, Search `$12.00`, Social `$8.00`, a 60 percent and 40 percent split, Search clicks as 2 times Social clicks, and the absence of conversions and revenue.

## 7. Synthetic tests

`summary-document.test.ts`, `summary-readiness.test.ts`, and `provider.test.ts` cover the required cases. All 34 tests in those files passed.

| Case | Result |
| --- | --- |
| Valid Harbor reading | Composed document includes server spend, clicks, share, click multiple, the reading, and absent conversions and revenue |
| Missing `reading` | `missing_required_field` |
| Empty reading | `invalid_field_length` |
| 241-character reading | `invalid_field_length`; provider output is discarded; the stored sentence is the structural refusal |
| 12-channel coverage | `missing_evidence_coverage` while the input packet still fits |
| ROI and efficiency | `unsupported_claim` |
| Conversion or revenue wording | `unsupported_claim` |
| Social spend described as greater than Search on Harbor | `contradictory_comparison` |
| Recorded zero clicks | “Clicks for the file was 0.” Conversions are not described as zero |
| Absent conversions and revenue | Limits name both absences; the model cannot supply those counts |
| Harbor packet | 1,238 bytes |
| 12-channel packet | 2,058 bytes |
| Model amount `999999` | Refused and absent from the persisted values |
| Extra observation key | `invalid_response_shape` |
| Numeric `reading` | `invalid_field_type` |

A valid reading cannot replace the server observations. The persisted references are the server fact list.

## 8. Regression results

| Check | Result |
| --- | --- |
| `npm test` | 311 tests, 310 pass, 0 fail, 1 skipped |
| Summary structural, coverage, and refusal tests | Included in the 34 passing tests above and in the full suite |
| Persistence | 1 pass |
| Reservation release | 1 pass |
| Delivery state | 1 pass |
| Experiment guardrails | 9 pass |
| Role transition | 6 pass, including the case skipped by `npm test` |
| `npm run lint` | pass, after the isolated build directory was removed |
| `npx tsc --noEmit` | pass |
| Isolated `next build` | pass, Next.js 16.4.6, output directory `.next-m512-verify` |

The skipped `npm test` case is “restores the schema owner only when the runner follows reset role”. It is not executed by the unit runner. `npm run test:role-transition` executed it and it passed.

`tsconfig.json` and `next-env.d.ts` were restored from the copies taken before the build. `.next-m512-verify` was removed. A lint run that overlapped the build reported errors inside that directory; the lint run after removal passed with no findings.

No assertion was weakened. No provider request was sent. No experiment was created or approved. No historical request, usage, or accounting row was modified. No migration was applied. Nothing was staged, committed, or deployed.

## 9. Remaining uncertainty

The body of request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66` is still not recoverable. The field that failed the old validator remains **UNKNOWN**. The new contract removes the schema-versus-validator length gap that could have produced that sentence, and it removes the model’s copies of the metric arrays. It cannot prove which old field was out of range.

Experiment `6766c87f-07ca-4b0b-8bcb-f5f4d65d5016` remains stopped at one of one dispatches. It must not be retried.

## 10. Whether another live Summary is justified

Another live Summary is not justified by this milestone. The new contract is proven with synthetic responses only. The original model text is still unknown, so a live call would be a new experiment, not a diagnosis of request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66`. This milestone does not authorize that experiment.

Comparative Ask MIA was not started.
