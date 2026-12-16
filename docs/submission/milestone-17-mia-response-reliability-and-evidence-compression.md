# Milestone 17: MIA response reliability and evidence compression

Local record. 8 December 2026.

Decision: **conditional**. Production: **NO-GO**.

The offline repair is in the local assignment repository. No live provider call was made. The two Milestone 16 response bodies were not stored, so their exact JSON cannot be reconstructed.

## 1. Starting state

Milestone 16 sent two synthetic requests to `gpt-6-luna` through `POST https://api.openai.com/v1/responses`. Both returned HTTP 200 and were recorded as `completed`. The application then refused both with `That response could not be checked against the saved evidence.` and rendered no figure. The medium North summary produced no request because the model text exceeded the 3,000-byte input ceiling. The 400-campaign summary produced no request. The budget recommendation was refused in application code. Measured spend was $0.0001367. Ceilings stayed 3,000 input and 500 output. No retry was used.

## 2. Root cause

The raw provider bodies from those two calls were not retained. This record does not invent them.

The user-visible sentence is `refusalText.invalid_response` in `renderMiaAnswer` (`src/server/mia/engine.ts`). The service stores that sentence when a completed provider result does not become an answered panel or an answered question (`acceptProviderResult` in `src/server/mia/service.ts`). No figure is rendered unless a reference resolves against the saved summary.

`readProviderResponse` (`src/server/mia/provider.ts`) is the only parser of the Responses payload. Before this milestone it returned `completed` whenever `status` was `completed` and no refusal item was present, including when no usable JSON object could be read. `renderMiaAnswer` then received `null`. `parseModelResponse(null)` treats `null` as an empty fact list, which has no sentences and no specific refusal, so the screen shows the generic sentence.

The same sentence is also used when a fact fails shape checks, when the fact list is empty, and when a follow-up reference is outside the one selected fact. Those branches were not recorded separately.

The Responses API reference describes `output` as a list of items. A message item has `type: "message"` and content parts of type `output_text` (`text`) or `refusal`. A reasoning item can also carry `text`, with type `reasoning_text` or `summary_text`. The old extractor returned the first string `text` on any item. A reasoning string, or the first fragment of a JSON value split across parts, could not satisfy the schema. That failure was still labeled `completed`.

The small call reported 19 output tokens. A schema-valid fact reference, with metric, dimension, period, unit, and evidence id, is larger than that count. That call was therefore not a complete fact reference. It is compatible with an empty fact list, non-JSON text, or a short object that failed the shape check. Those shapes all reached the same sentence.

The follow-up reported 67 output tokens, which is large enough for about one fact reference. That can fail the exact selected-reference check or the shape check. The stored result does not say which. Both calls had a measurable usage object and no extra billable total, so the rejection was not an authentication failure or a missing usage record.

The behavior is determined by the response shape. It is not random. Any later response with the same shape would follow the same path.

## 3. Source files changed

- `src/server/mia/provider.ts`
- `src/server/mia/provider.test.ts`
- `src/server/mia/selection.test.ts`
- `src/server/mia/quality-budget.test.ts`
- `src/server/mia/response-reliability.test.ts`
- `package.json`
- `docs/submission/spec.md`
- `docs/submission/architecture.md`
- `docs/submission/limitations.md`

`src/server/mia/service.ts` and `src/server/mia/engine.ts` were not changed. Owner checks, request states, and the refusal sentences stay where they were. No migration was added.

## 4. Response handling

`outputText` now reads only `output_text` parts on items whose type is `message`, and it joins every such part. Reasoning text is ignored. A refusal item still forces disposition `refused` and an empty output. The refusal string is not stored as the answer.

A completed status with no JSON object, invalid JSON, a non-object, or a missing `facts` or `comparisons` array is disposition `incomplete`, not `completed`. An object that carries `recommendation`, `cause`, `causalClaim`, `benchmark`, or `prediction` is still returned so `renderMiaAnswer` can refuse it. The model wording is not shown.

An empty fact list remains `completed` at the provider boundary and is still refused by the renderer, because a provider response with no reference is not an evidence answer. HTTP 200 is not treated as an answer. A non-empty body is not treated as intelligence until a reference resolves.

There is still one fetch in `executeProviderRequest`. There is no retry.

## 5. Evidence compression

The saved summary is unchanged. The model text does not contain amounts or the CSV.

Each included scope is one line. `f` is the file, `h` is a channel, and `g` is a campaign. Metric codes are `i`, `k`, `n`, `t`, `s`, `r`, `c`, `p`, and `m`, and the unit follows a colon. Instructions tell the model to return the schema's metric names and to copy the evidence id and period. A scope line with no metric code means no sendable reference. It does not mean zero.

Every channel name is still present. Campaigns whose references are not in the fitted text are not named. The quality line then carries an `O.campaign` omission token. Currencies stay on separate codes. Absent conversions, revenue, and rates stay in the quality notes and are not written as zero.

Question selection still sends one fact. A follow-up still adds only the latest validated question and answer.

If the fitted text plus the 256-byte framing allowance is still over 3,000, `miaModelRequest` returns null and the existing input-limit failure is stored. The ceiling was not raised.

## 6. Packet size

The medium North file is three rows, Search, Social, and Display, one campaign, with conversions and revenue. Milestone 16 created no request for it.

After this change the same file produces a request. The byte upper bound is 2,435 for the body and 534 for the evidence text. Instructions are 583 bytes. With the 256-byte framing allowance the total is 2,691, inside 3,000. The text names all three channels and North. It does not contain `10.00`. The saved summary still has one campaign and three channels.

A 400-campaign summary keeps all 400 campaigns on the saved packet. If a model request is created, the text must carry the campaign omission token and must not contain those campaign names. A channel name of 4,000 characters still produces no request and does not call the provider.

## 7. Evidence integrity

Packet construction does not rewrite the summary. Tests compare the summary JSON before and after. Amounts are not sent to the model. The renderer still prints the saved figure for a resolved reference and drops a planted amount. Missing conversions and revenue are notes, not zeroes. USD and EUR stay separate, and a comparison across them is rejected. An impossible click count remains a count-order note.

## 8. Regression results

`npm test`: 232 passed, 0 failed. The isolated role-transition case printed SKIP because `MEDIAIQ_ROLE_TRANSITION_TEST_URL` was unset. It did not run, and it did not fail.

`npm run lint`: passed.

`npx tsc --noEmit`: passed.

`npx next build` with output under `supabase/.temp/m17-dist`: passed on Next.js 16.4.6, 23 routes. The temporary output and the two `tsconfig.json` include lines added for it were removed. No provider request was made by these checks.

The new tests cover a valid message, split `output_text` parts, a reasoning item, an explicit refusal, empty and missing output, an unexpected shape, malformed JSON, an incomplete status, an invalid schema, and a recommendation inside the model object. They also cover the small, medium, multi-channel, absent-field, multi-currency, omitted-rate, count-order, follow-up, selected-question, and over-ceiling packets.

## 9. Security review

Owner filtering is unchanged. Two evidence ids built from the same summary do not appear in each other's packet. The provider and service sources do not contain `service_role` or `console.`. A planted secret in reasoning text is not present on the parsed result. Provider refusal prose is not stored as the answer. No new database privilege and no service-role fallback was added.

## 10. Remaining limitations

The original two response bodies cannot be replayed. A model that returns an empty fact list is still refused, which is intended, and it still produces no narrative summary from the saved totals. The model must cite references; the application does not invent the narrative when it does not.

These stay open:

1. A cross-owner reservation release still returns HTTP 500 for `P0002`. The hold is unchanged. No migration was applied.
2. The sign-out and sign-in cycle from Milestone 14E has not been repeated.
3. Production remains NO-GO.

## 11. Proposed second live test

This is a proposal. It is not authorization to call the provider.

Cases, at most five requests, no retries, model `gpt-6-luna`, endpoint `POST https://api.openai.com/v1/responses`, input ceiling 3,000, output ceiling 500:

1. Small Spring file, full summary. A resolved reference must render the saved figure. An empty or unusable response must not render a figure.
2. Medium North file, full summary. The packet must name Search, Social, Display, and North. The same render rule as case 1.
3. A 400-campaign summary. Either no request is created, or the request marks campaign omission and does not include the campaign names. The saved summary stays complete.
4. A follow-up for Search click-through rate. The packet contains the previous validated exchange and not the CSV. Only the selected reference may be rendered.
5. `Should we increase the budget?` No provider call. The recommendation refusal is shown.

Worst case at the 7 December 2026 short-context rates, using the cache-write input rate and the output ceiling for five requests: **$0.003125**. Proposed hard stop: **$0.05**. Stop on authentication failure, unmeasurable usage, or a next request that could pass $0.05. Do not buy credits. Do not change billing. The Milestone 16 approval does not cover this run.

## 12. Acceptance

| Item | State |
| --- | --- |
| Rejection point in code | Established. Exact Milestone 16 JSON is unavailable. |
| Message extraction and incomplete output | Implemented. Verified offline. |
| Refusal of recommendations and malformed output | Implemented. Verified offline. |
| Medium packet inside the existing ceiling | Implemented. Verified offline. Body 2,435. |
| Oversized packet fails or is explicitly partial | Implemented. Verified offline. |
| Follow-up context | Implemented. Verified offline. |
| Automated checks | 232 passed, 0 failed. Lint and typecheck passed. Build passed. Isolated database role test skipped. |
| Live provider behavior after the repair | Not run. Blocked on a new approval. |
| Production | NO-GO. |

Milestone 17 is not fully accepted. The offline defects that made an unusable HTTP 200 look like a checked answer, and that kept the medium file from being sent, are fixed and tested. Acceptance of live answer quality needs the separate test above.
