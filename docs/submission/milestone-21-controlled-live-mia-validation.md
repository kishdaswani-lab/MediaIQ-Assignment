# Milestone 21: Controlled live MIA validation

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
The owner approved exactly three live questions, in order, and two local refusals. That approval was not treated as permission to send any other request.

## A. Outcome

**FAIL.** R1 was sent once. The provider response was accepted by the application transport check, then the database rejected the save because the validated references were not a JSON array. The screen showed no figure. R2 and R3 were not sent. The two local refusals were not asked.

One live provider request was made. Token usage, HTTP status, provider request id, and cost were not retained, so the spend cannot be reconciled from stored evidence. No further live question was sent.

Production remains **NO-GO**. A failed live call is not academic acceptance.

## B. Preflight

Unchanged from `docs/submission/milestone-21-live-validation-preflight.md`, except the owner numbering used here: R1 is total spend, R2 is file clicks, R3 is Search spend.

Adapter: OpenAI `gpt-6-luna`, `POST https://api.openai.com/v1/responses`, one call, no retry, `store: false`. Input check: UTF-8 body bytes plus 256, against 3,000. Output ceiling: 500. Hard stop: USD $0.05. Three ceiling-sized uncached calls: USD $0.00165. Twelve-hour cache-write bound: USD $0.003. One ceiling-sized uncached call: USD $0.00055. One ceiling-sized twelve-hour cache-write call: USD $0.001.

## C. Execution

Owner A was signed in. The Harbor CSV was uploaded through the evidence form. Evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` was saved. The page showed 1 March 2026 to 2 March 2026, 1,500 impressions, 300 clicks, CTR 20%, USD spend $20.00, file CPC omitted, Search spend $12.00 with CPC $0.06, Social spend $8.00 with CPC $0.08, and no conversions. Upload opened a performance-summary request and did not dispatch it. Generate AI Summary was not clicked.

R1 was submitted once, only in the performance-overview question box: `What is the total spend across all campaigns?`

| Slot | Question | Sent | HTTP | Request ID | Input | Output | Estimated cost | Validation | Persisted |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| R1 | What is the total spend across all campaigns? | Yes, once | Not stored | Not stored | Not stored | Not stored | Unavailable; ceiling USD $0.00055 uncached | Not completed | Failed |
| R2 | What is the clicks for the file? | No |  |  |  |  |  | Not run | No |
| R3 | What is the spend for Search? | No |  |  |  |  |  | Not run | No |
| Local | What is the revenue for the file? | No |  |  |  |  | 0 | Not run in the session | No |
| Local | Should we increase the budget? | No |  |  |  |  | 0 | Not run in the session | No |

Stored rows for this evidence:

| Request | Type | State | Failure | Provider | Model | Latency | Usage validated | Billing |
| --- | --- | --- | --- | --- | --- | ---: | --- | --- |
| `031c41e7-5e36-4e16-9f08-b906178bd50d` | performance_summary | validating |  |  |  |  |  | No usage row. Not dispatched. |
| `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | evidence_question | failed | `result_not_stored` | openai | gpt-6-luna | 3,378 ms | false | unknown |

The question row has empty rendered text, null token counts, null costs, null HTTP status, null transport outcome, and null provider request id. The screen said: “Question failed. MIA could not save this result. No figure was shown.”

The database log for that save is `validated references must be an array` (`22023`) from `private.record_mia_attempt_outcome`. That exception is raised only when `p_validated_references` is present and `jsonb_typeof` is not `array`. The transport path records `result_not_stored` only after `acceptProviderResult` throws, and only when the transport outcome was `accepted`. The fallback write then stored empty usage and omitted the transport fields. The token counts and request id that were in memory for the accepted response were not written.

The references value is passed through the session RPC as `JSON.stringify(...)`. The `::jsonb` text in that call is not executed by the RPC adapter. A stringified array is sent as a JSON string, so Postgres sees a string and rejects it. A null references value passes the check, which is why the fallback row was saved.

R2 and R3 were not sent because R1 was not validated and saved, and because usage could not be reconciled. The local refusals were not asked. Asking them would write a new latest exchange, and the live sequence had already stopped.

## D. Grounding quality

Not observed. No model sentence was saved or displayed. The calculator totals on the page are the deterministic evidence totals, not a model answer. HTTP 200 was not available to treat as success, and no prose was shown.

## E. Follow-up integrity

Not observed. R2 was not sent, so the saved spend exchange was never used as a follow-up. The latest exchange remained empty because the failed save did not write a question or answer.

## F. Cost

Observed token usage: unavailable. Observed stored cost: none. The usage row has null input, cached input, output, and other billable tokens, and null estimated and actual cost.

This execution charges the stop ledger with the ceiling for the one call whose usage was lost: USD $0.00055 if the call was uncached at the published 8 December 2026 short-context rates, or USD $0.001 if the full input ceiling was billed as a 12-hour cache write. Those figures are ceilings, not a provider invoice. The hard stop is USD $0.05. Because the actual usage cannot be tied to a provider request id, no further live question was sent.

## G. Unsupported recommendation refusal

Not exercised in this session. The sequence stopped after the R1 save failure. The existing automated test still classifies `Should we increase the budget?` as a recommendation and returns before a provider call. That test is not a substitute for the approved in-session check.

## H. Data and security

Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` remains. It was not deleted. Preserved evidence `629fd841-067c-40dd-a89e-511c5b8dd901` is still present. The five original MIA request ids remain. No account was created or deleted. The provider key, authorization header, cookies, and raw provider body were not recorded.

## I. Limitations

The live answer for total spend was not validated. Clicks, Search spend, the missing-revenue refusal, and the budget-recommendation refusal were not exercised in this session. The performance-summary request is still `validating` and has no provider usage. The references serialization defect is in the current session RPC path. It was not changed during this run, and it was not retried.

## J. Authorization audit

No hosted database change, migration, deployment, Git operation, billing change, or original evidence or account deletion occurred. One approved live request was sent. No retry and no parallel call occurred. Generate AI Summary was not clicked.

## K. Recommendation

Live MIA integration **failed** this controlled run. Academic acceptance stays conditional. Production remains **NO-GO**.

## Next action

Do not send R2, R3, or another copy of R1 until the owner authorizes a code change and a new live run. The save path needs to pass validated references as a JSON array. After that change, a new execution still needs its own approval, a fresh cost ledger, and the same three-question cap.
