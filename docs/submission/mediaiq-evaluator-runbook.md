# MediaIQ evaluator runbook

This runbook is for an evaluator using MediaIQ in a browser. Open https://mediaiq-assignment.vercel.app. Create your own account. Upload the evaluator sample CSV into that account. Evidence is owner-scoped, so another person's files will not appear.

The evaluator walkthrough is `evaluator-task-walkthrough.md`. Complete account signup, email confirmation, authenticator enrollment, sign-in, and the MFA challenge before the performance intelligence tasks.

MediaIQ calculates what one uploaded campaign file contains and can ask the AI to read that saved evidence. It does not run campaigns, change a budget, recommend a marketing action, or fill in a metric the file does not contain.

A genuine AI Summary or Ask MIA send contacts the provider and costs money. Each approval allows one provider request and a maximum of USD 0.00055. The approval screen states that limit before anything is sent. Approving does not send the request. Opening a page does not start an AI request.

## 1. Production access

Open https://mediaiq-assignment.vercel.app. Register at https://mediaiq-assignment.vercel.app/signup and sign in at https://mediaiq-assignment.vercel.app/login.

## 2. Account, email, and authenticator

Create your own account. Finish this section before uploading evidence or opening Summary and Ask MIA.

1. Open https://mediaiq-assignment.vercel.app/signup and enter your own email and password.
2. Confirm the email from the message the project sends.
3. Enroll an authenticator app when the page asks for one. Use Google Authenticator, Microsoft Authenticator, Apple Passwords, or 1Password.
4. Finish enrollment with the current six-digit code.
5. Sign out, then sign in at https://mediaiq-assignment.vercel.app/login.
6. Complete the authenticator challenge. A password alone does not open the workspace. The header then shows your email.

Keep the password, QR code, setup secret, and one-time codes private.

## 3. Upload the evaluator sample

1. Download the sample from https://raw.githubusercontent.com/kishdaswani-lab/MediaIQ-Assignment/main/docs/submission/evaluator-sample-campaign.csv.
2. The repository copy is [evaluator-sample-campaign.csv](./evaluator-sample-campaign.csv).
3. Open https://mediaiq-assignment.vercel.app/upload and upload that file from your account.
4. Open the evidence record created by your upload. Use that record for Summary and Ask MIA.
5. You only see your own files.

After upload, the calculated figures are:

| Item | Value |
| --- | --- |
| Period | 2026-12-01 to 2026-12-07 |
| Impressions | 315,000 |
| Clicks | 25,200 |
| Click-through rate | 8% |
| Conversions | 2,520 |
| PHP spend | PHP 31,500 |
| PHP revenue | PHP 113,400 |
| Search | 189,000 impressions, 18,900 clicks, 10% CTR, 1,890 conversions, PHP 18,900 spend, PHP 75,600 revenue |
| Social | 126,000 impressions, 6,300 clicks, 5% CTR, 630 conversions, PHP 12,600 spend, PHP 37,800 revenue |

Search has more clicks and the higher click-through rate. Spend and revenue stay labeled in PHP.

## 4. Summary generation instructions

Opening the evidence page loads a saved summary when one exists. That load does not call the provider. The page says: "This is the saved summary. Opening this page does not generate a new one."

**Generate AI Summary** is absent while that saved summary is the current result.

To generate a new summary:

1. Click **Approve summary experiment**. The page says approval allows one provider request and a USD 0.00055 cap, and that approving does not generate the summary.
2. Reload the page.
3. Click **Start a new summary attempt**. This still does not call the provider. The page then says an AI summary has not been generated.
4. Click **Generate AI Summary** once. The button changes to "Generating summary…" and then the saved narrative replaces it.
5. Reload. The same narrative remains, and **Generate AI Summary** is gone again.

Do not click Generate more than once for the same attempt. A failed or ambiguous send is not retried automatically.

A newly uploaded evaluator sample may not yet have a saved summary. Generate one only when you intend to authorize that provider call.

## 5. How to enter a new Ask MIA question

1. On Performance overview, use **Ask about performance overview**.
2. Type the question yourself.
3. Click **Review question**. The button says "Checking this question…" and then stops. Review does not call the provider.

Supported comparison prompts for the evaluator sample:

- `Which channel has more clicks?` Search has more clicks: 18,900 versus 6,300. This clicks question has been verified in a live production send.
- `Which channel has the higher click-through rate?` Search has the higher CTR: 10% versus 5%. This CTR question is a supported test prompt. It has not been independently live-verified.

If the question cannot be answered from the saved file, the page shows a refusal and does not offer a provider send. Examples include a request for a recommendation, a forecast, a cause, or a comparison outside the supported patterns, such as `Which channel has more impressions?`.

## 6. How to review and approve a request

After review, **Question approval** shows:

- The evidence id.
- The question you typed.
- The operation: Ask MIA answers that question from the saved evidence.
- Dispatch limit: 1 provider request.
- Maximum cost: USD 0.00055.
- The statement that this approval covers only this question and does not send it.

Click **Approve this question** once. The button changes to **Question approved**. **Send this question** stays disabled until that approval succeeds.

A different question needs its own review and its own approval. An approval cannot be reused after its one send.

## 7. How to dispatch the real provider request

Click **Send this question** once. The button says "Sending question…". Wait until it finishes. Do not click it again.

This is the step that contacts the provider and can incur cost, up to the USD 0.00055 cap shown on the approval.

## 8. How to verify the saved result

**Latest exchange** shows the question and the answer.

For `Which channel has more clicks?`, the saved answer identifies Search at 18,900 clicks and Social at 6,300 clicks, then verifies that Search is higher.

For `Which channel has the higher click-through rate?`, the expected result is Search at 10% and Social at 5%, with Search higher. That CTR prompt is a supported test. Live production verification currently covers the clicks question.

Reload the page. The same question and answer remain under **Latest exchange**. The approval form is gone because that request has already been sent.

## 9. How to inspect actual usage and cost

After the answer is saved, **Question usage** on the same page shows the recorded cost, input tokens, output tokens, provider request id, and dispatch count. These are the recorded amounts, not the USD 0.00055 ceiling.

Read actual cost and token usage from your own Question usage record. Do not copy those values from another request.

**Reservations** should say "No eligible reservation is waiting for reconciliation." That page releases a held amount. It does not show a completed request's token counts. Use **Question usage** for the completed cost.

## 10. How to recognize a refusal or unsupported question

A refusal appears in the question area and does not start a provider send. The wording states the limit, for example that MIA cannot recommend a campaign or budget change, cannot explain a cause, or cannot answer from this evidence. An omitted rate is not shown as zero.

## 11. Known limitations

- Each question approval allows one provider request and USD 0.00055. Summary approvals are separate and use the same cap.
- The application answers supported questions about the saved file, including which of two channels has more clicks or the higher click-through rate. It does not answer an arbitrary marketing question.
- One open question approval can exist for a file. Finish or wait for that approval before approving another question on the same file.
- Opening a page never sends a new summary or a new question by itself.
- **Question usage** shows the latest question for that file. An earlier question remains in the database but is not the usage block on screen.
- Commercial, Audience, Cross-Media, Intelligence, Media Planner, and Reports are not part of this evidence workflow.

## 12. Troubleshooting steps

- If the header does not show your email, finish signup, email confirmation, and authenticator enrollment on https://mediaiq-assignment.vercel.app.
- If **Send this question** stays disabled, the question has not been approved. Click **Approve this question** and wait for **Question approved**.
- If review says the question cannot be answered, do not approve it and do not expect a provider call.
- If a send stays on "Sending question…" or the result is unclear, do not click Send again. Reload once. If **Latest exchange** and **Question usage** show a completed answer and a provider request id, the send finished. If they do not, stop and report that state.
- If the app does not load, reopen https://mediaiq-assignment.vercel.app in a fresh browser session.
