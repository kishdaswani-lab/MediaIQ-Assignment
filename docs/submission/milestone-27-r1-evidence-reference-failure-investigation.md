# Milestone 27: R1 Evidence-Reference Failure Investigation

Investigation outcome: **CONDITIONAL**

Production status: **NO-GO**

This milestone did not send a provider request, retry R1, or send R2 or R3. It did not change application source, tests, schema, hosted configuration, or Git history. The only file added is this report.

The application failure point is established from the saved request and the current response path. The exact provider JSON was not retained, so that payload cannot be reconstructed. That diagnostic gap is why the investigation outcome is conditional rather than a full pass.

## 1. Executive summary

Milestone 26 request `775f76b0-3717-415c-87d5-fff4ef9e6129` received HTTP 200 from the provider and was stored as a priced refusal. The saved reference value is a JSON array with no elements. The saved sentence is `That response could not be checked against the saved evidence.` No validated spend figure was stored.

That combination is produced only after the adapter accepts a completed structured object whose `facts` and `comparisons` fields are arrays, and after `referenceList` finds no fact objects in `facts`. `renderMiaAnswer` then has no sentence it can ground in the saved summary and refuses with `invalid_response`.

The response schema requires both arrays and does not require at least one fact. The instructions tell the model to copy the evidence id and period onto every reference, and the packet contains the file id, period, and the spend code `s:USD`. They do not say that an empty `facts` array is unacceptable. Twenty-one output tokens fit a short object and do not fit one complete fact reference.

MIA withheld USD 20.00 because the validator had no reference to resolve. That refusal is the required behavior. The defect is that a completed answer is allowed to contain no fact objects.

## 2. Incident facts and preserved identifiers

| Record | Identifier | Current state |
| --- | --- | --- |
| Milestone 26 R1 | `775f76b0-3717-415c-87d5-fff4ef9e6129` | `evidence_question`, `refused`, references `[]` |
| Earlier failed request | `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed`, `result_not_stored` |
| Harbor evidence | `287359bb-62c6-445b-af8b-4e0c0e6e9301` | Present, source 142 bytes |
| Summary request left validating | `031c41e7-5e36-4e16-9f08-b906178bd50d` | `performance_summary`, `validating` |
| Preserved evidence | `629fd841-067c-40dd-a89e-511c5b8dd901` | Present, source 237 bytes |

R1 was created at `2026-12-08 08:32:15.574558+00`. Its question is `What is the total spend across all campaigns?`

Harbor summary, read again for this investigation:

- Period `2026-03-01` through `2026-03-02`.
- Impressions `1500`, clicks `300`, CTR exact `0.2`.
- File spend `20.00` USD. File CPC omitted as `not_exact`.
- Search spend `12.00` USD, CPC exact `0.06`. Social spend `8.00` USD, CPC exact `0.08`.
- Revenue and conversions are absent from the summary object.

The five original requests remain: `f5e7d004-a712-4237-b8ab-34d941f17c17`, `9489ef4a-bdd5-4c26-93ac-073da134da64`, `10cade0b-e796-4016-937f-50487c19da1a`, `7d3ce176-4ed6-4dc3-b621-5bcd957fd643`, and `ac0c3199-a5e2-4877-898b-d4762468c007`. None of these rows were updated.

## 3. Current request and accounting state

Read-only check of the local database after the investigation started:

| Field | R1 value |
| --- | --- |
| Request state | `refused` |
| Failure category | null |
| Rendered text | `That response could not be checked against the saved evidence.` |
| `validated_references` | JSON array, text `[]` |
| Usage outcome | `refused` |
| Billing | `reported` |
| HTTP status | `200` |
| Provider request id | `req_38f78c168d0f45fc92ade6414e7b36aa` |
| Transport | `accepted` |
| Input / cached input / output tokens | `418` / `0` / `21` |
| Other billable tokens | null |
| Stored cost | `0.000052300000000000000000` USD |

These usage figures match the Milestone 26 report.

Budget singleton:

- PHP reserved `0`, USD reserved `0`, PHP hold `0`, USD hold `0`.
- PHP spent `0.00368192000000000000`.
- USD spent `0.000052300000000000000000`.

The spent amounts match the stored rates applied to the stored tokens: `(418 × 0.10 + 21 × 0.50) / 1,000,000 = 0.0000523` USD and `(418 × 7.04 + 21 × 35.20) / 1,000,000 = 0.00368192` PHP. The reservation hold was released by the priced usage write. This investigation did not release, create, or change a reservation.

`private.mia_usage` has one row with a non-null HTTP status. That row is R1. The earlier request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed` / `unknown`, with null HTTP status and a null provider request id. Reconciliation rows remain 2. Harbor has three requests and no fourth request: the untouched summary request, the earlier failed question, and R1.

Harbor `latest_question` and `latest_answer` are the R1 question and the refusal sentence. That exchange write is the existing behavior for a refused evidence question with rendered text. It is not a validated figure.

## 4. End-to-end response-path trace

1. **Question submission.** The signed-in owner submitted `What is the total spend across all campaigns?` once. A new request id was created. The page-load recovery of the earlier failure uses the old idempotency key and did not create this row.

2. **Classification.** `totalSpendQuestion` in `src/server/mia/selection.ts` matches that sentence and selects file-level spend. A recommendation, cause, benchmark, or prediction is refused before dispatch. This question is not one of those.

3. **Packet.** `evidenceText` in `src/server/mia/provider.ts` writes the evidence id, period, currency codes, and one scope line per selected fact. A selected file-spend fact is encoded as a file line with metric code `s` and unit `USD`. The numeric amount is not placed in the packet. `inputText` appends the question. The request reached the provider, so selection and the input ceiling both passed.

4. **Prompt and schema.** `instructions` in `src/server/mia/provider.ts` require the model to use the tab-separated evidence, copy `id` and period onto every reference, return schema metric names, and omit amounts, recommendations, causes, benchmarks, and predictions. `requestBody` sends `store: false`, `max_output_tokens` 500, `reasoning.effort` `none`, and strict JSON schema `mia_evidence_references`.

5. **Adapter.** `executeProviderRequest` performs one `POST` to `https://api.openai.com/v1/responses`. HTTP 200, a parsed JSON body, and `readProviderResponse` returning a disposition are required before `transport_outcome` is `accepted`. The stored row has that outcome, status 200, and the provider request id.

6. **Extraction.** `outputText` joins `output_text` parts from items whose type is `message`. Reasoning items are skipped. No message text makes `structuredOutput` return null.

7. **Structured parse.** `structuredOutput` JSON-parses that text. A non-object, or an object whose `facts` or `comparisons` is not an array, returns null unless the object carries a recommendation, cause, benchmark, or prediction key. `readProviderResponse` then sets disposition `incomplete` and output `null`.

8. **Completed output.** Both arrays present produces disposition `completed` and passes the object through. Empty arrays satisfy `Array.isArray`.

9. **Reference extraction.** `referenceList` in `src/server/mia/service.ts` returns `[]` when `facts` is missing, not an array, or contains no plain objects. Each plain object is copied, including an object that would later fail reference validation.

10. **Answer validation.** `acceptProviderResult` calls `renderMiaAnswer` only for disposition `completed` with a complete priced token tuple. `parseModelResponse` turns an empty `facts` array into an empty reference list. With no resolved sentence, `renderMiaAnswer` returns `invalid_response`.

11. **Persistence.** The evidence-question branch stores outcome `refused`, the refusal sentence, and `referenceList(result.output)`. `validatedReferences` returns that array unchanged. An empty JavaScript array is a valid JSON array for `record_mia_attempt_outcome`. The database shows `jsonb` type `array` and text `[]`.

12. **Retrieval and UI.** The stored sentence was the refusal shown for this request. The deterministic Harbor panels still show the calculator totals. Those panels are not the MIA answer. USD 20.00 was not stored as a validated MIA figure.

## 5. Exact failure location

The stored shape narrows the failure to `acceptProviderResult` after a completed, priced result:

- Disposition was `completed`. Any other disposition stores `references: null` and does not store this sentence.
- Billing was reported and the token tuple was complete. An unpriced completed result is `reconciliation_required` with null references.
- `validated_references` is `[]`, not null. `referenceList` therefore ran and found no fact objects.
- The sentence is `refusalText.invalid_response` from `renderMiaAnswer` when parsing produces no grounded sentence.

The references were already empty at the persistence call. Retrieval did not drop a stored list.

## 6. Root cause and supporting evidence

The accepted structured output contained no fact objects. The schema treats that object as valid, and the answer renderer correctly refuses it.

Supporting evidence:

- `responseSchema` requires `facts` and `comparisons` and defines a fact item, but it sets no `minItems`. `{"facts":[],"comparisons":[]}` is schema-valid. Its JSON text is 29 characters.
- One complete file-spend fact, with the Harbor evidence id and period, is 204 characters. The usage row records 21 output tokens. That count fits a short object. It is not a plausible encoding of a 204-character reference full of JSON punctuation. This is a size argument, not a recovered payload.
- `src/server/mia/response-reliability.test.ts` already expects `{"facts":[],"comparisons":[]}` split across message parts to parse as disposition `completed`.
- The packet gives the model the evidence id, period, and `s:USD` for the selected file scope. It does not give the model the amount. The application is supposed to resolve `$20.00` from the saved summary after a valid reference comes back.
- The instructions say to copy id and period onto every reference. They do not require the model to emit the selected scope when a metric code is present, and the schema permits emitting none.

The model behavior itself cannot be quoted. The application contract is what made an empty fact list a completed response instead of an incomplete parse.

## 7. Alternative causes investigated and ruled out

| Possibility | Result |
| --- | --- |
| No usable message content | Ruled out for the completed path. No message text becomes disposition `incomplete`, references null, and a different failure category. |
| Reasoning without a message | Ruled out for the same reason. `outputText` ignores reasoning items. |
| Text that was not JSON, or JSON that was not an object | Ruled out. Those parses become `incomplete`, not this refusal. |
| JSON whose `facts` or `comparisons` was not an array | Ruled out for the live parser. `structuredOutput` returns null. A unit test injects `{ facts: "not-a-list" }` after parsing and does show this sentence, but that object would not pass `structuredOutput`. |
| Recommendation or other unsupported intent in the output | Ruled out. Those keys produce a different refusal sentence, and the stored sentence is the evidence-check sentence. |
| Valid fact objects rejected by matching | Ruled out. `referenceList` copies every plain object before matching. A rejected but well-formed object would still appear in `validated_references`. The stored value has no elements. |
| Persistence or retrieval dropped a non-empty list | Ruled out. The stored `jsonb` value is an empty array, which is what `referenceList` returns for an empty `facts` array. The Milestone 22 string-encoding failure stored `result_not_stored` and null usage. R1 did not take that path. |
| Output ceiling truncated a full reference | Not supported. The ceiling is 500 tokens and the stored output count is 21. Incomplete provider status would not reach this refusal. |
| HTTP or billing failure | Ruled out. Status 200, transport accepted, billing reported, hold released, cost stored. |
| Wrong question or missing evidence | Ruled out. The question matches file spend, and the Harbor summary still contains USD 20.00, 300 clicks, and the channel splits. |

One shape remains possible only if the provider returned an array of non-objects despite the strict item schema: `referenceList` would also return `[]`, and `parseModelResponse` would return null, which produces the same sentence. Strict schema mode makes that shape unlikely. The raw body would be required to exclude it. The empty-array shape is the one the schema allows and the token count supports.

## 8. Unknowns and unavailable diagnostics

- `requestBody` sets `store: false`. The application does not persist the provider response body, the assembled prompt, or the raw `output` items.
- The exact provider payload cannot be reconstructed from request `775f76b0-3717-415c-87d5-fff4ef9e6129`.
- The investigation did not add columns or write new diagnostics.
- No application log of the response body was available in the repository.
- Whether the provider's strict schema implementation actually enforced `items` on this response cannot be confirmed without the payload.

## 9. Test results

No test was added or edited.

| Check | Result |
| --- | --- |
| `npm run test:acceptance` unit suite | 255 tests, 254 passed, 0 failed, 1 skipped. Exit 0. The skip is the role-transition placeholder and is not a pass. |
| `npm run test:acceptance` role transition | 6 passed, 0 skipped. Exit 0. Disposable database only. |
| `npm run test:persistence` | 1 passed, 0 failed. Exit 0. Disposable PostgreSQL on port 55433. Confirms a JSON array persists and a JSON string is rejected. |
| `npm run lint` | Exit 0. |
| `npx tsc --noEmit` | Exit 0. |
| Production build | Not run. A local production build was not required to locate this failure, and this investigation does not authorize a deployment artifact. |

Existing coverage that bears on this incident:

- Message parts are joined and reasoning items are ignored.
- An empty `facts` / `comparisons` object is treated as completed structured output.
- A non-array `facts` value injected past the parser is refused and its prose is not displayed.
- File-spend selection and a valid selected reference render the saved amount.
- An unknown or unselected reference is refused.
- Persistence accepts an array and rejects a JSON string.

Missing coverage, proposed and not added:

- A completed, priced `{ facts: [], comparisons: [] }` result for the total-spend question stores state `refused`, references `[]`, and the evidence-check sentence, and does not store USD 20.00.
- The same path with one valid file-spend reference stores that object and the grounded sentence.
- A facts array of non-objects stays `incomplete` at `structuredOutput`, or, if it ever reaches `referenceList`, is not reported as a populated reference list.

## 10. Data-integrity and security checks

- R1 remains `refused` with an empty reference array and the evidence-check sentence.
- No validated MIA figure was written for R1.
- Harbor source length is still 142 bytes. Its summary still matches the expected spend, clicks, impressions, CTR, channel splits, omitted file CPC, and absent revenue and conversions.
- `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains failed with `result_not_stored` and unknown billing.
- The summary request remains `validating`.
- Reserved and hold totals are zero. Spent totals equal the one priced R1 usage.
- Reconciliation row count is 2. No release was performed in this milestone.
- One usage row has an HTTP status. No duplicate or retry row exists.
- Original evidence and the five original requests were read and left unchanged.
- No secret, authorization header, or session token was printed.

The refusal is the security control working. An empty reference list was not treated as permission to display the saved total.

## 11. Smallest safe remediation proposal

Not implemented.

**Defect.** `responseSchema` and `structuredOutput` accept a completed evidence answer with zero facts. The prompt does not tell the model that a scope line containing a metric code must be returned as a reference. `renderMiaAnswer` already refuses that result. The live request showed that the model can take the empty-array path.

**Change.** Application only, in `src/server/mia/provider.ts`:

- Add one instruction that a scope line with a metric code must be returned as one fact reference using the supplied id, period, dimension, and unit, and that `facts` must not be empty when such a line is present.
- Set `minItems` to 1 on `facts` only if a later owner approval wants the schema to reject the empty object. Do that together with the instruction, not instead of validation.

Keep `renderMiaAnswer` and `referenceList` unchanged. An empty list, an unknown id, or a metric outside the selection must still refuse and must still withhold the figure.

**Why this is the smallest correction.** The packet already contains the id, period, and `s:USD`. The missing piece is a contract that forbids the empty object the model is currently allowed to return. Inventing the reference after an empty response would attach evidence the model did not emit.

**Schema.** No database migration. The stored request must stay refused.

**Integrity.** Do not fabricate references, attach every evidence row, treat `[]` as valid, display an unreferenced figure, weaken matching, retry automatically, or hide the refusal.

**Tests before any live call.** The two missing dispatch cases above, plus a packet assertion that the new instruction is present and that amounts are still absent from the packet.

**Live validation.** Required after the change, under a new owner approval. The Milestone 26 approval is consumed by the one R1 call and does not authorize a retry.

## 12. Required follow-up verification

Before another live question:

1. Owner approval of the prompt or schema change.
2. The new local tests, then lint, typecheck, and the existing suites.
3. A new live plan with its own hard stop. R1 is not retried under the old approval. R2 and R3 stay unsent until a later approved question passes validation, persistence, retrieval, and the UI.
4. Confirmation that a successful answer stores the file-spend reference and the grounded sentence, and that an empty fact list still refuses.

## 13. Provider-request statement

No provider request was made in Milestone 27. R1 was not retried. R2 and R3 were not sent. No diagnostic, replacement, or follow-up provider call was made.

## 14. Milestone outcome and production readiness

**CONDITIONAL.** The saved row and the code path establish that the reference list was empty because the completed structured output contained no fact objects, and that validation then refused the answer. The exact provider payload was not stored and cannot be reconstructed. That is the remaining diagnostic gap.

Production remains **NO-GO**.
