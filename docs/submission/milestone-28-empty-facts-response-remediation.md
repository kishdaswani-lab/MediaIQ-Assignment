# Milestone 28: Empty-Facts Response Remediation

Milestone outcome: **PASS**

Production status: **NO-GO**

No provider request was made. R1 was not retried. R2 and R3 were not sent. No migration, hosted change, deployment, or Git operation was performed.

## 1. Executive summary

A completed factual answer now requires at least one structurally complete fact. An empty `facts` array, a missing `facts` array, a non-array `facts` value, and a malformed fact are classified as invalid. They are stored as a refusal with the existing sentence `That response could not be checked against the saved evidence.` The reference column is null, and the saved exchange is not replaced.

Comparisons may still be empty. Evidence matching is unchanged. Revenue and budget-recommendation questions are still refused before a provider call. The historical R1 row remains refused with its empty reference array.

## 2. Milestone 27 root cause

Milestone 26 request `775f76b0-3717-415c-87d5-fff4ef9e6129` returned HTTP 200. The adapter treated a structured object with an empty `facts` array as disposition `completed`. `referenceList` persisted `[]`. `renderMiaAnswer` then refused because it had no fact to resolve, and USD 20.00 was not shown as an MIA answer.

The schema required `facts` and `comparisons` to be arrays and allowed zero facts. The prompt did not forbid that empty array.

## 3. Original defect and code path

Confirmed in the current tree before this change:

1. `structuredOutput` in `src/server/mia/provider.ts` accepted any JSON object whose `facts` and `comparisons` fields were arrays, including empty arrays.
2. `readProviderResponse` returned disposition `completed` for that object.
3. `acceptProviderResult` in `src/server/mia/service.ts` called `renderMiaAnswer` and stored `referenceList`, which copies fact objects and returns `[]` when none exist.
4. `renderMiaAnswer` produced `invalid_response` only after that completed path.

No message text and invalid JSON were already disposition `incomplete`. That part was not the R1 defect.

Question handling, unchanged by this milestone:

- Total spend, file clicks, and an unambiguous channel spend question select one saved reference and can be sent to the provider.
- Revenue that is absent from the summary is a selection refusal (`missing_source`) before the provider client.
- A recommendation, cause, benchmark, or prediction is refused in `openEvidenceQuestion` before dispatch.

## 4. Chosen semantic validation rule

`factualSubstance` in `src/server/mia/engine.ts` returns one of three results:

- `intent` when the object carries a recommendation, cause, benchmark, or prediction key. The existing refusal classifier still handles it.
- `ready` when `facts` contains at least one structurally complete fact and every comparison, if any, is structurally complete. An empty `comparisons` array is ready.
- `invalid` for a missing `facts` array, an empty `facts` array, a non-array `facts` value, a malformed fact, a missing or non-array `comparisons` field, or a malformed comparison.

A structurally complete fact has a known metric, a dimension of `file`, `channel`, or `campaign`, a string dimension value, a period with start and end, a string unit, and a string evidence id. It does not prove that the saved summary supports the fact. `renderMiaAnswer` still does that.

The provider JSON schema now sets `minItems` to 1 on `facts`. `comparisons` has no minimum. The instructions say a factual answer must include at least one fact and that an empty `facts` array is not an answer. Amounts remain excluded from the packet.

## 5. Implementation details and changed files

| File | Change |
| --- | --- |
| `src/server/mia/engine.ts` | Added `factualSubstance` and exported the existing invalid-response sentence. |
| `src/server/mia/provider.ts` | Split unusable text from a JSON object. Empty or malformed facts become disposition `invalid`. Schema `minItems` and the instruction sentence were added. |
| `src/server/mia/service.ts` | A priced `invalid` result is stored as `refused`, with the existing sentence, null references, and a null question so the exchange is not replaced. Unknown usage still goes to `reconciliation_required` before that check, so an unpriced result does not release the hold. |
| `src/server/mia/empty-facts.test.ts` | New regression file. |
| `src/server/mia/response-reliability.test.ts` | Empty facts are invalid. A joined message must be a complete fact to be completed. |
| `src/server/mia/provider.test.ts` | Empty-facts persistence expectations now require null references. |
| `src/server/mia/provider-transport.test.ts` | The transport-acceptance fixture uses one complete fact. |
| `package.json` | The new test file is in the unit suite. |
| `docs/submission/milestone-28-empty-facts-response-remediation.md` | This report. |

`referenceList` and `renderMiaAnswer` still perform evidence matching. They are not used to accept an empty fact list.

## 6. Error classification

| Situation | Classification |
| --- | --- |
| No message text | Disposition `incomplete`. Stored as failed, `incomplete_response`. |
| Invalid JSON | Disposition `incomplete`. |
| JSON that is not an object, missing `facts`, empty `facts`, non-array `facts`, or a malformed fact or comparison | Disposition `invalid`. Priced usage is stored as `refused` with `That response could not be checked against the saved evidence.` References are null. |
| Facts that do not match the saved evidence | Existing evidence refusal. The answer is not completed. |
| Structurally complete facts that resolve | Eligible for the existing renderer. |
| Unsupported or missing-metric question | Selection refusal before the provider client. |
| Recommendation | `openEvidenceQuestion` refusal before dispatch. |

No new owner-facing sentence was added. Unpriced completed or invalid output remains `reconciliation_required` with unknown billing.

## 7. Evidence-reference integrity

The change does not invent a reference, attach every evidence row, or copy the Harbor id into an empty response. An empty array is not stored as the reference list for a new invalid response. Periods, currencies, metrics, and dimensions are not inferred. Absent revenue and conversions stay absent. Omitted file CPC is not shown as zero. A model-supplied amount is ignored; the renderer uses the saved summary only after the reference resolves.

The historical R1 row was not rewritten. Its empty array remains the record of that request.

## 8. Regression tests added

`src/server/mia/empty-facts.test.ts` covers:

- Empty `facts`, missing `facts`, null `facts`, `facts` as an object, an empty object, empty facts with extra metadata, a JSON array, and a JSON string. None are disposition `completed`.
- Invalid JSON and a response with no message stay `incomplete`.
- An empty fact, a missing metric, a non-string metric, a missing evidence id, a missing or partial period, an unknown dimension, an unknown metric, and a non-string unit.
- One Harbor file-spend fact renders `$20.00 USD` and ignores a conflicting `value`.
- A different evidence id, an unknown metric, a different period, and EUR against a USD file are refused. File CPC stays omitted and is not `$0`.
- A valid fact with `comparisons: []` renders. A supported Search-greater-than-Social comparison renders. A malformed comparison is invalid. A false comparison does not produce the unsupported sentence.
- Total spend, file clicks, and Search spend select and render the saved figures. The schema requires one fact and does not require a comparison.
- Revenue and `Should we increase the budget?` refuse with a provider client that throws if called. The call count stays zero.
- A valid reference is passed to persistence as an array. An empty-facts result stores null references, the invalid-response sentence, and null exchange fields, and does not include `20.00`.

## 9. Complete test results

| Check | Result |
| --- | --- |
| `npm run test:acceptance` unit suite | 262 tests, 261 passed, 0 failed, 1 skipped. Exit 0. |
| Skipped test | The role-transition placeholder inside the unit suite. It says to run `npm run test:role-transition`. It is not a pass. |
| `npm run test:acceptance` role transition | 6 passed, 0 skipped. Exit 0. Disposable database only. The script removes that container. |
| `npm run test:persistence` | 1 passed, 0 failed. Exit 0. Disposable PostgreSQL on port 55433. A JSON array persists, a JSON string is rejected, and a failed turn does not replace the exchange. |
| `npm run lint` | Exit 0. |
| `npx tsc --noEmit` | Exit 0. |

Protected ports 54329–54334 were not used.

## 10. Production build

`MEDIAIQ_NEXT_DIST_DIR` was unset. `next.config.ts` therefore uses `.next`.

`npm run build` completed with Next.js 16.4.6. TypeScript during the build finished, and 23 pages were generated. This was a local build, not a deployment.

## 11. Local runtime verification

The local app responded to `GET /api/health` with process liveness only.

Verified in the browser:

- `http://127.0.0.1:3000/performance` redirected to `http://127.0.0.1:3000/login?next=%2Fperformance`. That host does not share the signed-in cookie.
- The signed-in Harbor page at `http://localhost:3000/evidence/287359bb-62c6-445b-af8b-4e0c0e6e9301` loaded for the Harbor owner.
- The MIA status was `Refusal That response could not be checked against the saved evidence.`
- The deterministic panels showed Search `$12.00 USD`, Social `$8.00 USD`, impressions `1,500`, and clicks `300`.
- No Ask MIA button was clicked. The R1 text was already in the overview box and was not submitted again.

Revenue and the budget recommendation were not submitted in the browser. A recommendation refusal would replace Harbor's saved exchange. The automated tests call those paths with a provider client that throws, and the client was not called. After the page view, Harbor still had 3 requests and one usage row with an HTTP status.

## 12. Database and accounting integrity

Read-only check after the code change and again after the page view:

| Record | State |
| --- | --- |
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | `refused`, references JSON `[]`, invalid-response sentence |
| Earlier request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed`, `result_not_stored` |
| Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301` | Source 142 bytes, spend `20.00`, clicks `300` |
| Harbor requests | 3 |
| Usage rows with an HTTP status | 1 |
| PHP and USD reserved | 0 |
| PHP and USD hold | 0 |
| PHP spent | `0.00368192` |
| USD spent | `0.0000523` |

No reservation was created or released. No request row was updated.

## 13. Provider-call confirmation

No live provider request was made. The tests use an in-process client. R1 was not retried. R2 and R3 remain unsent.

## 14. Remaining limitations

- The raw provider body for R1 was not retained and was not reconstructed.
- This local correction does not change the stored R1 row. A future live question needs a new owner approval.
- The schema `minItems` constraint is sent to the provider only on a future authorized call. It was not exercised against the live API.
- Production deployment was not performed.

## 15. Milestone outcome

**PASS.** Empty factual responses are no longer accepted as completed answers. Valid answers still require references that resolve against saved evidence. Incident records remain intact. Required local checks passed. The one skipped unit test is the known role-transition pointer, and the dedicated role-transition command passed.

## 16. Production readiness

Production remains **NO-GO**. A local acceptance pass does not authorize deployment.
