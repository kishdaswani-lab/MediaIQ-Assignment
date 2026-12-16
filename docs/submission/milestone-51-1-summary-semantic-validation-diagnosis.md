# Milestone 51.1: Summary Semantic Validation Diagnosis

The live OpenAI body was not kept. MediaIQ rejected it in `readProviderResponse` before any evidence figure was checked. The exact field that failed is **UNKNOWN**. The validator was not relaxed, and no second provider request was sent.

## 1. Whether the original response was recoverable

**Not recoverable.**

Request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66` stores:

| Column | Stored value |
| --- | --- |
| `state` | `refused` |
| `failure_category` | null |
| `rendered_text` | `That response could not be checked against the saved evidence.` (62 bytes) |
| `validated_references` | `[]` |
| `question_text` | null |

`validated_references` is an empty JSON array. It does not contain observations, a reading, comparisons, or limits. The development-server log for `generateMiaSummaryAction` has no response body and no transport diagnostic. The request was sent with `store: false`, and this milestone did not call the provider to try to retrieve it.

The model text cannot be reconstructed from 417 input tokens, 139 output tokens, or the refusal sentence.

The experiment id in the assignment text does not match the stored row. The stored experiment is `6766c87f-07ca-4b0b-8bcb-f5f4d65d5016`. It remains stopped at one of one dispatches.

## 2. Exact validation failure

**Stage: structural rejection. Sub-condition: UNKNOWN.**

The stored sentence is `invalidEvidenceResponseMessage`. That sentence is written only when `acceptProviderResult` sees disposition `invalid`:

```498:509:src/server/mia/service.ts
  if (result.disposition === "invalid" || factualSubstance(result.output) === "invalid") {
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: "refused",
      billing: "reported",
      // ...
      renderedText: invalidEvidenceResponseMessage,
      references: null,
      failureCategory: null,
```

`readProviderResponse` is what produces that disposition for a completed HTTP body:

```530:536:src/server/mia/provider.ts
  const structured = structuredOutput(record.output);
  if (structured === "incomplete") {
    return { disposition: "incomplete", output: null, usage };
  }
  if (structured === "invalid" || factualSubstance(structured) === "invalid") {
    return { disposition: "invalid", output: null, usage };
  }
```

Other outcomes store a different result, so they are ruled out:

| Outcome | What would have been stored |
| --- | --- |
| Incomplete, failed, or unverified provider status | No summary sentence, or a different failure category |
| Provider refusal item | `providerRefusalMessage` |
| Compact body that parses, then misses required codes | `MIA could not use that response as evidence. The summary did not cover the saved channel evidence.` |
| Compact body with a reading that contains a digit, a cause, or a recommendation | A later refusal from `acceptableReading`, not this sentence |
| Grounded compact body | The composed panel document |

`structuredOutput` returns `"invalid"` only when the joined `output_text` parses as JSON that is not an object. It returns `"incomplete"` when no `output_text` exists or the JSON is truncated. `"incomplete"` is not this row.

`factualSubstance` returns `"invalid"` for a compact object when `compactSummaryReady` fails. The bounds are:

- `observations`: 1 to 16 strings, each 1 to 80 characters
- `comparisons`: at most 4 objects with string `left` and `right` and relation `gt`, `lt`, or `eq`
- `reading`: a string of 1 to 240 characters
- `limits`: at most 2 entries, each `conversions` or `revenue`

If the object has neither `observations` nor `reading`, the facts schema is checked instead. An empty or incomplete `facts` array is also `"invalid"`.

Both branches discard `output` before `recordDispatch`. That is why the live body is gone, and why the two branches cannot be separated after the fact.

## 3. Actual versus expected structure

Expected summary object, from `summaryResponseSchema` and the passing Harbor fixture:

| Field | Expected |
| --- | --- |
| `observations` | Short codes such as `f\ts:USD` and `h\tSearch\tk:count`. At least file spend, file clicks, and each channel spend and clicks. |
| `comparisons` | One spend pair and one clicks pair for two channels, using those codes and `gt`, `lt`, or `eq`. |
| `reading` | One sentence naming a channel, with a comparative word and no digits or causal language. |
| `limits` | `conversions` and `revenue` when the file quality notes say those metrics are absent. |

The passing synthetic Harbor fixture is accepted, composed, and still discloses absent conversions and revenue. Invented amounts, unknown channels, false comparisons, and a present metric claimed absent are already rejected by separate tests. A recorded zero is not described as an absent conversion.

The provider schema does not set `minLength` or `maxLength` on observation strings or `reading`. `compactSummaryReady` does. A response can satisfy strict JSON Schema and still be rejected with this exact sentence when an observation is empty or longer than 80 characters, or when `reading` is empty or longer than 240 characters.

If the provider did not enforce the schema, any non-object JSON value or any object that fails `factualSubstance` takes the same path. The live row does not say which of those happened.

## 4. Root cause

**UNKNOWN** for the live body.

What is established:

- The provider returned HTTP 200 with priced usage, and the application classified the structured body as invalid.
- The rejection happened before evidence mapping, comparison checks, and summary composition.
- This is not a TLS failure, a missing-coverage failure, or a saved summary that failed a later wording check.
- The schema and the structural checker disagree on string length. That disagreement is the only way a strict-schema object reaches this sentence.

139 output tokens is large enough for either a compact code object with one over-long string or a body that ignored the schema. Token count is not evidence of which one occurred.

## 5. Proposed correction

Do not widen `compactSummaryReady`. Those bounds keep observations as codes and keep the reading short enough to check.

The smallest contract correction is to add the same bounds to `summaryResponseSchema`:

- observation strings: `minLength` 1, `maxLength` 80
- `reading`: `minLength` 1, `maxLength` 240

That does not accept new claims. It asks the provider to stay inside the bounds the server already enforces.

That change was measured and then reverted. The Harbor summary request grew from 1,900 bytes to 1,959 bytes. The existing 12-channel packet, which fit the input ceiling before the change, no longer fit. Applying it would block some files that are accepted today. It needs an owner decision because the input ceiling is fixed at 3,000 bytes plus 256 bytes of framing.

A separate diagnostic change, also not applied, would record which structural bound failed without storing the model text. The current invalid path stores one sentence and an empty reference array, so the next failure would be just as opaque.

No historical row was edited. No summary was inserted.

## 6. Security and evidence-grounding implications

Server calculations remain the source of displayed figures. The model still may not establish a metric. The live refusal correctly avoided showing an unchecked body. Keeping that body out of the database also means the failure cannot be audited.

Adding schema length bounds does not authorize unsupported metrics. It can make some large evidence files miss the input ceiling, which is a product limit, not a grounding exception.

## 7. Test results

A new test sends a completed compact object with an 81-character observation. `readProviderResponse` returns disposition `invalid` and a null body. Dispatch stores the live refusal sentence and does not store the long observation. Strings of 80 and 240 characters stay structurally ready. A 241-character reading is invalid.

| Check | Result |
| --- | --- |
| `npm test` | **PASS.** 311 tests, 310 pass, 0 fail, 1 skipped |
| Skipped test | Role-transition unit test. It is executed by `npm run test:role-transition`, which was not re-run. |
| Summary synthesis and readiness tests | **PASS.** 13 pass, including the new rejection |
| `npm run lint` | **PASS** |
| `npx tsc --noEmit` | **PASS** |
| Isolated `next build` | **PASS.** Next.js 16.4.6, 23 pages. Dist directory removed. `tsconfig.json` and `next-env.d.ts` restored. |

No provider traffic.

## 8. Remaining owner decisions

1. Whether the next Summary request may include the length bounds in the schema, knowing the Harbor request grows by 59 bytes and the current 12-channel fixture no longer fits.
2. Whether a future invalid response may store a structural reason code, still without the model text.
3. Whether another live Summary is authorized after one of those changes. The stopped experiment cannot be reused.

## 9. Whether another live request is justified

**No.**

The failed dispatch already consumed its one allowed call. The body needed to confirm the field-level cause was not retained. Another call would spend money without a change that either preserves the next structural failure or brings the provider schema into line with the checker. M52 was not started.
