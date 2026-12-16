# Milestone 26: Controlled end-to-end live MIA validation

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
Owner approval covered Harbor evidence, `gpt-6-luna`, the Responses API, R1 then R2 then R3, no retries, and a USD 0.05 hard stop.

## A. Outcome

**FAIL.**

One approved provider request was sent. R1 was received, priced, and stored, then refused because the response could not be checked against the saved evidence. The UI showed that stored refusal. R2 and R3 were not sent. The validated answer chain did not pass.

Production remains **NO-GO**.

## B. Preflight

The plan is `docs/submission/milestone-26-live-validation-preflight.md`. Before the call, reserved and spent were zero, Harbor had no saved exchange, and the server was process `35360` from this repository on port 3000. The signed-in account was the Harbor owner.

## C. Live request results

### R1

Question: `What is the total spend across all campaigns?`

| Check | Result |
| --- | --- |
| Local request | `775f76b0-3717-415c-87d5-fff4ef9e6129` |
| Provider request | `req_38f78c168d0f45fc92ade6414e7b36aa` |
| HTTP status | 200 |
| Transport | `accepted` |
| Model path | The application sent `gpt-6-luna` to `POST https://api.openai.com/v1/responses`. One fetch. |
| Input tokens | 418 |
| Cached input tokens | 0 |
| Output tokens | 21 |
| Other billable tokens | null |
| Stored state | `refused` |
| Stored sentence | That response could not be checked against the saved evidence. |
| Stored references | `[]` |
| UI | `Refusal That response could not be checked against the saved evidence.` |
| Estimated reservation ceiling | USD 0.00055 |
| Provider-priced cost | USD 0.0000523 |
| Reservation | Hold released. Reserved returned to 0. |

The page was submitted once from the performance overview question box. Generate AI Summary was not clicked.

### R2

Not sent. R1 did not pass validation.

### R3

Not sent. R2 was not sent.

## D. Grounding quality

The saved Harbor file still supports USD 20.00. The application did not display that figure from this response. `renderMiaAnswer` refused the provider output as `invalid_response`. The stored reference list is an empty array, so no saved spend reference was retained from the response.

## E. Follow-up integrity

Before the call, Harbor had no latest question or answer. After R1, the latest exchange is the refusal sentence, not a completed spend answer. That exchange is not a valid follow-up for R2. The Milestone 21 request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed` / `result_not_stored` and was not sent again.

## F. Persistence integrity

The refusal row was written and read back. The reference value is a JSON array, and it is empty. The request is not `completed`. The displayed sentence matches the stored sentence. A successful grounded answer was not persisted.

## G. Failure handling

Validation failed closed. No retry was sent. No diagnostic or replacement request was sent. Accounting stayed consistent: the reported usage was priced inside the hold, spent increased by that price, and the hold was released.

## H. Unsupported refusals

The revenue and budget questions were not submitted on the page after R1 failed. Another submit on that control was not used once the live sequence had stopped.

The preflight already ran the current classifier on the Harbor summary. Revenue is `missing_source` before the provider client is read. The budget question is `recommendation` before dispatch. Those paths, and the unit tests that assert no provider call, remain the local proof. They were not repeated as browser submits in this session.

## I. Cost

| Source | Amount |
| --- | ---: |
| Provider-reported usage | 418 input, 0 cached, 21 output |
| Calculated from the stored rates | USD 0.0000523 and PHP 0.00368192 |
| Preflight estimate | not an invoice |
| Hard stop | USD 0.05 |

The calculated cost is under the approved stop. One provider response was received.

## J. Reservation accounting

| Item | Before R1 | After R1 |
| --- | ---: | ---: |
| PHP reserved | 0 | 0 |
| USD reserved | 0 | 0 |
| PHP hold | 0 | 0 |
| USD hold | 0 | 0 |
| PHP spent | 0 | 0.00368192 |
| USD spent | 0 | 0.0000523 |

The two earlier release rows remain. No second hold is open.

## K. Security and data preservation

The question used the signed-in Harbor owner and Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301`. Preserved evidence `629fd841-067c-40dd-a89e-511c5b8dd901` remains. The five original MIA requests remain. Harbor was not deleted.

## L. Authorization audit

No hosted database change, hosted migration, deployment, Git commit, billing-console change, account deletion, or evidence deletion occurred. One approved provider request was sent. R2, R3, and any diagnostic request were not sent.

## M. Limitations

The provider output that failed validation was not retained as a raw body. The stored result is the refusal and an empty reference array. Account entitlement is now observed only for this one short request. A development hydration notice was visible on the evidence page and did not block the question submit.

## N. Final recommendation

**Not validated.**

R1 did not produce a grounded, persisted, displayed spend answer. The follow-up sequence stopped. Production remains **NO-GO**.
