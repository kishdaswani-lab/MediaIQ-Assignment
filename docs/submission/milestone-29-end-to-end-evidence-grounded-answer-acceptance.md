# Milestone 29: End-to-End Evidence-Grounded Answer Acceptance

Milestone outcome: **CONDITIONAL**

Production status: **NO-GO**

No live provider request was made. R1 was not retried. R2 and R3 were not sent. No migration, hosted change, deployment, or Git operation was performed.

The deterministic application path for the three factual questions passed. The milestone is conditional because a new validated answer was not rendered in the signed-in browser, and the existing recommendation-refusal database function can still replace a saved exchange. That function was not changed. Changing it would require a migration, which this milestone does not authorize.

## 1. Executive summary

A synthetic Responses API body for each supported question was parsed by `readProviderResponse`, accepted by `factualSubstance`, resolved by `renderMiaAnswer` against the Harbor calculator output, and stored through `dispatchValidatedRequest`. The saved sentence and reference array were read back. A second read returned the same sentence and did not call the provider again.

The rendered sentences are:

- Total spend: `Spend for the file in USD was $20.00 USD.`
- Clicks: `Clicks for the file was 300.`
- Search spend: `Spend for Search in USD was $12.00 USD.`

The provider client used by the tests does not call `https://api.openai.com`. Under the test runner, the real provider client stays unset unless a test installs one.

## 2. Verified starting state

**Verified.** The repository root is `the repository` on branch `main`. The working tree was already dirty from earlier milestones, including Milestone 28. Those files were left in place. No Milestone 29 document existed before this report.

**Verified.** The local database checked read-only is the assignment container `supabase_db_MediaIQ`. Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` still has a 142-byte source, spend `20.00`, clicks `300`, and impressions `1500`. The calculator on the same CSV agrees: USD 20.00, 300 clicks, Search USD 12.00, Social USD 8.00, impressions 1,500, CTR exact `0.2`, revenue absent, conversions absent, file CPC omitted.

**Verified.** R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` remains `refused` with references `[]`. `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed`. One usage row has an HTTP status. Reserved and hold amounts are zero. Spent amounts remain PHP `0.00368192` and USD `0.0000523`.

The local app was already running. It was not restarted. `GET /api/health` was not required again for this check. The signed-in Harbor page was reloaded.

## 3. Test architecture

**Implemented and tested.** `src/server/mia/answer-lifecycle.test.ts` drives the real functions:

1. `selectQuestionContext`
2. `assessMiaInput`
3. `readProviderResponse` on a fixture with `status: "completed"` and one `output_text` message
4. `factualSubstance`
5. `dispatchValidatedRequest`
6. `readMiaContext`
7. `questionStatus` and `buildPerformancePanels`

The fixture client returns only the parsed fixture. It throws if asked to act as a network client. `NODE_TEST_CONTEXT` keeps `miaProviderClient()` null until the test installs that client. The test asserts the request body does not contain `https://api.openai.com`.

Persistence in that test is an in-memory stand-in for the RPC calls the service makes. It stores the reference argument it receives and updates the exchange only when both exchange fields are strings. That matches the application arguments. The disposable PostgreSQL test still runs the real `record_mia_attempt_outcome` function and now also runs the real `private.read_mia_evidence_context` and `private.read_mia_request` functions.

The fixture evidence id matches Harbor so the reference text is the known id. The test does not write to the Harbor row.

## 4. Question classification

**Tested.** Each question stays in its own words.

| Question | Result |
| --- | --- |
| What is the total spend across all campaigns? | Selected. File spend. One reference. |
| What is the clicks for the file? | Selected. File clicks. One reference. |
| What is the spend for Search? | Selected. Channel spend for Search. One reference. |
| What is the revenue for the file? | Refused locally. `That metric was not included in the saved evidence.` Provider calls: 0. |
| Should we increase the budget? | Refused locally. `MIA cannot recommend a campaign or budget change from this evidence.` Provider calls: 0. |

## 5. Evidence packet

**Tested.** For each selected question the packet carries evidence id `287359bb-62c6-445b-af8b-4e0c0e6e9301` and period `2026-03-01` through `2026-03-02`. The model input does not contain `20.00`, `12.00`, `300`, `1,500`, or a file CPC code `c:USD`. The input bound stays within the 3,000-token ceiling. The output ceiling remains 500.

## 6. Semantic validation

**Tested.** A structurally complete fact with an extra `value: "999.00"` is disposition `completed` and `factualSubstance` `ready`. `{"facts":[],"comparisons":[]}` is disposition `invalid`. The renderer uses the saved amount, not `999.00`.

## 7. Evidence-reference resolution

**Tested.**

- File spend resolves to `$20.00 USD`.
- File clicks resolve to `300`.
- Search spend resolves to `$12.00 USD`.
- A fact whose evidence id is `11111111-1111-4111-8111-111111111111` is refused and the stored sentence does not contain `20.00`.
- The panels built from the same summary show `$20.00 USD`, `$12.00 USD`, `$8.00 USD`, `1,500`, `300`, and `20%` for the exact CTR of `0.2`.

## 8. Persistence

**Tested.** The in-memory ledger receives a JavaScript array, not a JSON string. The first reference keeps `metricId`, `dimension`, and the Harbor evidence id. The request state is `completed` and is tied to the test owner and that evidence id.

**Tested on disposable PostgreSQL.** The existing contract still persists a JSON array, rejects a JSON string, and does not let a failed turn replace the exchange. Owner A cannot read Owner B's context or request. Owner B can read both. Port 55433. Ports 54329–54334 were not used.

A failed validation in the lifecycle test stores a refusal and null references. It does not store a successful sentence.

## 9. Retrieval

**Tested.** `readMiaContext` returns the completed question and sentence. A second call returns the same pair. The reference array remains on the stored request record. The live Harbor retrieval path was not pointed at these fixture rows.

## 10. Rendering

**Tested.** `questionStatus` returns tone `completed` and the exact sentence. That is the function `performance-intelligence.tsx` uses for the status line. `buildPerformancePanels` renders the deterministic figures.

**Not tested in the browser.** A validated synthetic answer was not shown on the signed-in page. Showing it there would require a live provider call or a new test endpoint. Neither is authorized.

## 11. Refresh and continuity

**Tested.** After each answer, `readMiaContext` was called twice. The sentence did not change. The provider-call count did not increase.

**Not tested.** The browser was not refreshed onto a newly saved synthetic answer.

**Verified.** Reloading the Harbor page did not create a request. Harbor still has the same three requests and one HTTP usage row.

## 12. Negative paths

**Tested.**

- Empty facts are disposition `invalid`, stored as the existing evidence-check refusal, with null references.
- After that refusal, the earlier spend sentence remains the exchange.
- A foreign evidence id does not replace that exchange and does not display USD 20.00.
- Revenue and the budget question do not call the provider.
- A model `value` of `999.00` is not the rendered amount.

Empty objects, null facts, missing fields, and malformed comparisons remain covered by `src/server/mia/empty-facts.test.ts`, which ran in the acceptance suite.

## 13. Follow-up context

**Implemented and tested.** `validatedFollowUp` now returns null when the saved answer is a refusal sentence, including the budget-recommendation sentence and the unsupported-question sentences. A later clicks question therefore does not receive `previous_question` from that refusal.

**Tested.** When the exchange is the completed spend sentence, the next Search question's input contains that question and `Spend for the file in USD was $20.00 USD.` It does not contain the other owner id.

**Implemented.** A provider result that is not `answered` no longer sends the question into the exchange fields. An empty-facts refusal and an evidence-id refusal leave the completed spend exchange in place.

**Not changed.** `private.refuse_validated_mia_question` still writes `latest_question` and `latest_answer` for a recommendation refusal. Stopping that write needs a new migration. The application will not use that refusal sentence as follow-up context, but the database function can still replace the stored exchange.

## 14. Owner isolation and security

**Tested on disposable PostgreSQL.** `private.read_mia_evidence_context` and `private.read_mia_request` return Owner B's row to Owner B and return no row to Owner A.

**Tested.** The role-transition suite passed: 6 tests, 0 skipped. It uses its own disposable database and removes that container.

**Verified by inspection, not re-tested as a live session.** Direct URL isolation and sign-out were not repeated as a new authenticated pair in this milestone. An unsigned request to `http://127.0.0.1:3000/performance` was shown in Milestone 28 to redirect to sign-in. This milestone reloaded the signed-in Harbor page and did not sign out.

No RLS policy, grant, or reservation function was edited.

## 15. Reservation and usage accounting

**Verified.** The live budget was read after the tests.

| Field | Value |
| --- | --- |
| PHP reserved / hold | 0 / 0 |
| USD reserved / hold | 0 / 0 |
| PHP spent | `0.00368192` |
| USD spent | `0.0000523` |
| Usage rows with HTTP status | 1 |

These match the Milestone 26 R1 record: HTTP 200, 418 input tokens, 0 cached input tokens, 21 output tokens. No reservation was created or released. The synthetic tests do not write that budget. Their token counts stay in the test ledger.

## 16. Browser acceptance

**Verified.** The signed-in owner reloaded `http://localhost:3000/evidence/287359bb-62c6-445b-af8b-4e0c0e6e9301`. The page showed Search `$12.00 USD`, Social `$8.00 USD`, impressions `1,500`, and clicks `300`. Ask MIA was not clicked. The question box was empty and the button was disabled.

**Not tested.** A new validated MIA sentence was not rendered in that page, and the page was not refreshed onto one. The accessibility snapshot of this reload did not include the historical refusal sentence. The database row for that refusal was not changed.

## 17. Test results

| Check | Result |
| --- | --- |
| `npm run test:acceptance` unit suite | 267 tests, 266 passed, 0 failed, 1 skipped. Exit 0. |
| Skipped test | The role-transition pointer inside the unit suite. It is not a pass. |
| Dedicated role transition | 6 passed, 0 skipped. Exit 0. |
| `npm run test:persistence` | 1 passed, 0 failed. Exit 0. Includes the new owner-read assertions. |

## 18. Lint and TypeScript

**Verified.** `npm run lint` exit 0. `npx tsc --noEmit` exit 0 after removing an unreachable error branch in the new test.

## 19. Production build

**Verified.** `MEDIAIQ_NEXT_DIST_DIR` was unset, so the build uses `.next`. `npm run build` completed on Next.js 16.4.6 and generated 23 pages. This was a local build, not a deployment.

## 20. Files changed

- `src/server/mia/service.ts`
- `src/server/mia/engine.ts`
- `src/server/mia/answer-lifecycle.test.ts`
- `src/server/mia/persistence-contract.integration.test.ts`
- `package.json`
- `docs/submission/milestone-29-end-to-end-evidence-grounded-answer-acceptance.md`

## 21. Known limitations

- The synthetic response is not a live provider response.
- The signed-in page did not display a new validated answer.
- `refuse_validated_mia_question` can still replace the stored exchange. A migration would be required to stop that write.
- Historical R1 remains a refused empty-reference row. It was not reused as a success fixture.

## 22. Milestone outcome

**CONDITIONAL.** The three factual questions pass the real classification, packet, parser, semantic check, evidence resolution, persistence arguments, retrieval, and rendering functions. Owner reads were checked on disposable PostgreSQL. The browser did not show a new validated answer, and the recommendation-refusal database function can still replace a saved exchange.

## 23. Production readiness

Production remains **NO-GO**. A deterministic local lifecycle is not live provider validation and is not a deployment.
