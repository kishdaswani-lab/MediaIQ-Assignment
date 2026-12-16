# Milestone 53: Live AI Summary and Ask MIA Functional Verification

The signed-in Harbor evidence page was inspected before any new provider request. One fresh Summary was generated through the normal controls. The requested Ask MIA question was not submitted, because the signed-in approval path cannot authorize it.

Evidence: `80567983-9cd9-4716-b4e1-454985f19d74`. Owner session: `the signed-in owner` (`the signed-in owner`). Page: `http://localhost:3000/evidence/80567983-9cd9-4716-b4e1-454985f19d74`.

## Summary behaviour

Opening the evidence automatically displayed the previously saved Summary. The narrative began “Observed. Spend for the file in USD was $20.00 USD.” and included the earlier reading, “The recorded scope for Search is larger than for Social.” **Generate AI Summary** was not on the page. **Start a new summary attempt** was not on the page either. The completed Summary experiment had already used its one dispatch, so the completed result was only being displayed.

The file figures on that page matched the expected evidence: impressions 1,500, clicks 300, click-through rate 20%, USD spend $20.00, Search 1,000 impressions and $12.00, Social 500 impressions and $8.00. Conversions were described as not included. Revenue was absent. Quality notes still omit file CPC and Harbor CPC because those rates are not exact decimals.

A fresh attempt is supported, but not by clicking the completed Summary. The signed-in path was:

1. **Approve summary experiment** once. The page reported “Summary experiment approved.” The control states that approval allows one provider request and a USD 0.00055 cap, and that approving does not generate the summary.
2. Reload. **Start a new summary attempt** then appeared, with the note “The saved refusal stays on this file. A new attempt is separate and is not sent until you choose Generate AI Summary.”
3. **Start a new summary attempt** once. This did not call the provider. The displayed Summary was replaced by “An AI summary has not been generated. Generate AI Summary starts AI processing for this file.” That is the distinct state when the current attempt has no saved Summary.
4. **Generate AI Summary** once, on the performance overview. All four panel buttons changed to “Generating summary…” and were disabled. One `generateMiaSummaryAction` completed in 3,265 ms. It was not repeated.

The completed result returned to the page and remained after a reload. Advanced view names the shared request `19c05f33-5902-4ff1-8133-52d90b5afb25`. Guided and Advanced views show the same figures. The reading is “The recorded Search scope is larger than the recorded Social scope.” The surrounding text, composed from the saved evidence, says file spend was $20.00 USD, file clicks were 300, Search spend was $12.00 USD and 60 percent of file spend with 200 clicks, and Social spend was $8.00 USD and 40 percent of file spend with 100 clicks. Limits state that conversions and revenue were not in the saved file. No conversion or revenue amount was invented.

The owner interface does not show the provider request id, token counts, or the recorded cost. A superuser database read was not used. The actual ledger cost is therefore not reported here. The approval control’s ceiling for this attempt is USD 0.00055, which is inside the authorized USD 0.001 cap. That ceiling is not the recorded cost.

## Ask MIA behaviour

The question “Which channel has the higher click-through rate?” was not submitted.

Before any question click, the existing question experiment `e58d91da-723e-4d1d-b0d3-a90360f9b939` was already completed, 1 of 1, stop reason `dispatch_limit`. Its permitted question is exactly “Which platform is delivering more clicks?” The **Approve question experiment** control still on the page only approves that same question. It says approval allows one provider request and a USD 0.00055 cap, and that approving does not send the question. Approving it would not authorize the click-through-rate question.

The application’s comparison selector accepts only “which channel/platform has more / is delivering more / is delivering better on clicks or spend.” It does not select a higher click-through rate. Search and Social each have a 20% click-through rate on the evidence page (200/1,000 and 100/500), so the evidence supports an equal result, but the signed-in question path cannot authorize or select that question.

No Ask MIA control was clicked. No question experiment was approved in this verification. No `askMiaQuestionAction` was issued. The latest exchange is still the earlier clicks answer and was unchanged after the Summary reload.

## Accounting and safety

| Check | Result |
| --- | --- |
| Summary provider dispatches in this verification | 1 (`generateMiaSummaryAction`, 3,265 ms) |
| Ask MIA provider dispatches | 0 |
| Retries | 0 |
| New Summary request shown in the interface | `19c05f33-5902-4ff1-8133-52d90b5afb25` |
| Provider request id, input tokens, output tokens, recorded cost | Not shown to the signed-in owner |
| Summary ceiling stated by the approval control | USD 0.00055 |
| Reservations | “No eligible reservation is waiting for reconciliation.” |
| Latest exchange | Unchanged: “Which platform is delivering more clicks?” with the saved 200 versus 100 answer |
| Historical rows edited | No |
| Other owner used | No |

The earlier Summary request `bcf646e7-4738-4557-9847-d69c5f571ca8` is no longer the request named on the page. The new attempt replaced what the page displays. This verification did not edit that earlier request, the refused request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66`, or the completed question request.

## Quality findings

The completed Summary is long. Each panel repeats the same Observed, Comparison, Reading, and Limits text. Guided view does not show the “Evidence:” lines. Advanced view does, including “Shared summary request 19c05f33-5902-4ff1-8133-52d90b5afb25”.

Loading is clear: “Generating summary…”. Completion replaces that with the saved narrative and removes **Generate AI Summary**. A failure state was not produced.

The fresh-summary path is easy to miss. A completed Summary has no generate button. A new attempt also requires a new approval after the previous experiment is finished, then **Start a new summary attempt**, then **Generate AI Summary**. The start-button copy still says “The saved refusal stays on this file” after a completed Summary, which does not describe the completed result the page had just been showing.

Ask MIA remains available as an empty, disabled field until text is entered. The approval control cannot authorize a click-through-rate comparison. Suggestion buttons only fill a spend question; they were not used.

A pre-existing hydration warning still appears on the evidence page. It did not block the Summary.

## Final verdict

AI Summary: **PASS WITH LIMITATIONS**

The new Summary is saved, evidence-grounded, consistent with the Harbor figures, and still present after reload. The limitation is that a completed Summary is not regenerated by one button, and the signed-in screen does not show the provider request id, token counts, or recorded cost.

Ask MIA: **FAIL**

The requested question was not sent. The only question the signed-in approval control can authorize is “Which platform is delivering more clicks?”, and that experiment is already consumed. No second attempt was made.
