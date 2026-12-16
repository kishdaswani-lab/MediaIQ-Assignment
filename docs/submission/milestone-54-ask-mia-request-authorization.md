# Milestone 54: Ask MIA request authorization

Ask MIA now approves the question the signed-in owner typed. The approval is bound to that stored request. It allows one provider send and a USD 0.00055 cap. A different question needs a new review and a new approval.

The older control that could approve only "Which platform is delivering more clicks?" is no longer on the evidence page. That function remains for the earlier experiment records. New approvals copy the question from the stored request. The caller cannot supply a different question to the approval function.

## What changed

Reviewing a question saves it and checks it against the evidence. It does not call the provider. **Question approval** then shows the evidence id, the question, the operation, the one-dispatch limit, and the USD 0.00055 maximum. **Approve this question** creates the experiment. **Send this question** is the only provider step.

A click-through-rate comparison of two channels is now a supported question. Equal rates stay equal. The saved answer uses the calculated rates. A model comparison that picks a winner when the rates are equal is not the sentence that is saved.

Summary and Ask MIA stay separate. Opening an evidence page still loads a saved summary and does not generate a new one.

Local migration `20261214120000_request_scoped_question_approval.sql` is applied on the local database only. It adds `approved_request_id`, replaces the permitted-question check so a request-scoped question can be stored, and adds the owner-checked approval and read functions. It does not update historical usage or requests. Rollback is to drop the new functions and index, restore the previous permitted-question check only when every `approved_request_id` is null, drop that column, and restore the previous trigger function. Historical rows are not deleted.

## AI Summary

The Harbor page still loads the saved summary for `80567983-9cd9-4716-b4e1-454985f19d74`. The page says this is the saved summary and that opening the page does not generate a new one. **Generate AI Summary** is not shown for that completed summary. No new Summary provider request was made in this milestone. The visible figures remain the Harbor file: USD 20, 300 clicks, Search USD 12 and 200 clicks, Social USD 8 and 100 clicks, with conversions and revenue absent.

A new summary is still possible through **Approve summary experiment**, **Start a new summary attempt**, and then **Generate AI Summary**. Those steps were not repeated.

## Ask MIA

The owner typed "Which channel has the higher click-through rate?" and clicked **Review question**. That action finished in 215 ms and did not call the provider. After reload, the approval panel still showed that question, evidence `80567983-9cd9-4716-b4e1-454985f19d74`, one provider request, and USD 0.00055.

**Approve this question** ran once for request `eedaabcf-1c9b-4e31-a894-624731dd3dff`. **Send this question** then ran once. `dispatchApprovedQuestionAction` completed in 3,788 ms. It was not repeated.

The saved answer is: "Click-through rate for Search was 20%. Click-through rate for Social was 20%. Click-through rate for Search is equal to Click-through rate for Social. 20% compared with 20%. Neither channel has the higher click-through rate. This comparison is only about click-through rate. It does not show conversions, revenue, or overall performance."

That answer remained after reload. Search is 200/1,000 and Social is 100/500, so both rates are 20%. The answer does not invent conversions, revenue, a cause, or a recommendation.

A second fixture in the automated test, with Search at 20% and Social at 8%, selects Search as greater. The workflow is not hardcoded to an equal Harbor result.

## Real-world verification

| Item | Value |
| --- | --- |
| Origin | Signed-in page at `http://localhost:3000` as `the signed-in owner` |
| Review | One `askMiaQuestionAction`, 215 ms, no provider call |
| Approval | One `approveQuestionRequestAction` |
| Dispatch | One `dispatchApprovedQuestionAction`, 3,788 ms |
| Request | `eedaabcf-1c9b-4e31-a894-624731dd3dff` |
| Provider request | `req_69d26ea4c3914270b44625ec973114ef` |
| Input tokens | 544 |
| Output tokens | 150 |
| Recorded cost | USD 0.00012940000000000000 |
| Dispatches | 1 of 1 |
| Ceiling | USD 0.00055 |
| Reservations | No eligible reservation is waiting for reconciliation |

The recorded cost is below the USD 0.001 verification limit. No second provider call was made. No new Summary call was made.

## Evaluator readiness

An evaluator can sign in, open their evidence, read a saved summary, type a new supported question, approve that question, send it once, and read the saved answer and recorded cost. The steps are in `docs/submission/mediaiq-evaluator-runbook.md`. They do not need Cursor or a database console.

The question must be one the evidence can support. Approval is one request at a time, with one send and a USD 0.00055 cap. A genuine send costs money.

## Verdicts

AI Summary: **PASS WITH LIMITATIONS**

The saved summary loads, is distinguished from generation, and stays evidence-grounded. A new generation was not sent again in this milestone. Starting one still takes an approval, a new attempt, and **Generate AI Summary**.

Ask MIA: **PASS**

The typed question was approved, sent once through the signed-in page, answered as equal 20% click-through rates, saved with that evidence, and still present after reload.

Evaluator readiness: **READY WITH LIMITATIONS**

The evaluator can run the workflow without Cursor. The limits are the supported question shapes, the one-send and USD 0.00055 cap, and the separate summary path.
