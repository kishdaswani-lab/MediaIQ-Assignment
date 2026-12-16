# MediaIQ evaluator runbook

This runbook is for an evaluator using MediaIQ in a browser. It does not require Cursor, source access, or a database console. There is no verified public URL in this repository yet. When a deployment URL is published, use that address. Until then, a local run uses `http://localhost:3000`.

MediaIQ calculates what one uploaded campaign file contains and can ask the AI to read that saved evidence. It does not run campaigns, change a budget, recommend a marketing action, or fill in a metric the file does not contain.

A genuine AI Summary or Ask MIA send contacts the provider and costs money. Each approval allows one provider request and a maximum of USD 0.00055. The approval screen states that limit before anything is sent. Approving does not send the request.

## 1. Local environment prerequisites

A hosted evaluator does not need Docker. A local run needs:

- Docker Desktop running.
- The local database container `supabase_db_MediaIQ` on port `54322`. Do not reset it.
- Dependencies installed in the repository.

## 2. Startup commands

Hosted use starts at the published site URL. For a local run, in the repository root:

```powershell
if (Test-Path Env:NODE_TLS_REJECT_UNAUTHORIZED) { Remove-Item Env:NODE_TLS_REJECT_UNAUTHORIZED }
$env:NODE_USE_SYSTEM_CA = "1"
npm run dev
```

Leave that window open. The local app listens on port 3000. Open `http://localhost:3000`, not `http://127.0.0.1:3000`.

## 3. Sign-in instructions

Create your own account. Do not reuse a development account and do not use a shared login.

1. Open the published site, or `http://localhost:3000` for a local run.
2. Choose sign up and enter your own email and password.
3. Confirm the email from the message the project sends.
4. Enroll an authenticator app when the page asks for one.
5. Sign in. A password alone does not open the workspace. The header then shows your email.

## 4. Evidence selection instructions

1. Upload one campaign CSV from your account, or choose **Performance** and open a file that account already owns.
2. You only see your own files.
3. The Harbor figures below are an example from a past local file. They show what the application calculates. They are not another person's evidence, and a new account will not contain that file until you upload the same CSV.

The past local Harbor file was dated **13 Dec 2026, 13:33 UTC**.

On Harbor, the calculated figures are:

| Item | Value |
| --- | --- |
| Period | 2026-03-01 to 2026-03-02 |
| Spend | $20.00 USD |
| Impressions | 1,500 |
| Clicks | 300 |
| Search | $12.00 USD, 1,000 impressions, 200 clicks, click-through rate 20% |
| Social | $8.00 USD, 500 impressions, 100 clicks, click-through rate 20% |
| Conversions | Not in the file |
| Revenue | Not in the file |

Search and Social have the same click-through rate. Neither is higher. File CPC is omitted because it is not an exact decimal. It is not shown as zero.

## 5. Summary generation instructions

Opening the evidence page loads a saved summary when one exists. That load does not call the provider. The page says: "This is the saved summary. Opening this page does not generate a new one."

**Generate AI Summary** is absent while that saved summary is the current result.

To generate a new summary:

1. Click **Approve summary experiment**. The page says approval allows one provider request and a USD 0.00055 cap, and that approving does not generate the summary.
2. Reload the page.
3. Click **Start a new summary attempt**. This still does not call the provider. The page then says an AI summary has not been generated.
4. Click **Generate AI Summary** once. The button changes to "Generating summary…" and then the saved narrative replaces it.
5. Reload. The same narrative remains, and **Generate AI Summary** is gone again.

Do not click Generate more than once for the same attempt. A failed or ambiguous send is not retried automatically.

The current Harbor page already has a saved summary. A new summary was not generated for this runbook check.

## 6. How to enter a new Ask MIA question

1. On Performance overview, use **Ask about performance overview**.
2. Type the question yourself. Do not rely on a prepared question.
3. Click **Review question**. The button says "Checking this question…" and then stops. Review does not call the provider.

For Harbor, type exactly:

`Which channel has the higher click-through rate?`

If the question cannot be answered from the saved file, the page shows a refusal and does not offer a provider send. Examples include a request for a recommendation, a forecast, a cause, or a metric the file does not contain, such as conversions or revenue.

## 7. How to review and approve a request

After review, **Question approval** shows:

- The evidence id.
- The question you typed.
- The operation: Ask MIA answers that question from the saved evidence.
- Dispatch limit: 1 provider request.
- Maximum cost: USD 0.00055.
- The statement that this approval covers only this question and does not send it.

Click **Approve this question** once. The button changes to **Question approved**. **Send this question** stays disabled until that approval succeeds.

A different question needs its own review and its own approval. An approval cannot be reused after its one send.

## 8. How to dispatch the real provider request

Click **Send this question** once. The button says "Sending question…". Wait until it finishes. Do not click it again.

This is the step that contacts the provider and can incur cost, up to the USD 0.00055 cap shown on the approval.

## 9. How to verify the saved result

**Latest exchange** shows the question and the answer. For the Harbor click-through-rate question, the saved answer is:

"Click-through rate for Search was 20%. Click-through rate for Social was 20%. Click-through rate for Search is equal to Click-through rate for Social. 20% compared with 20%. Neither channel has the higher click-through rate. This comparison is only about click-through rate. It does not show conversions, revenue, or overall performance."

Reload the page. The same question and answer remain under **Latest exchange**. The approval form is gone because that request has already been sent.

## 10. How to inspect actual usage and cost

After the answer is saved, **Question usage** on the same page shows the recorded cost, input tokens, output tokens, provider request id, and dispatch count. These are the recorded amounts, not the USD 0.00055 ceiling.

For the Harbor click-through-rate send they are:

| Item | Recorded value |
| --- | --- |
| Request | `eedaabcf-1c9b-4e31-a894-624731dd3dff` |
| Provider request | `req_69d26ea4c3914270b44625ec973114ef` |
| Input tokens | 544 |
| Output tokens | 150 |
| Recorded cost | USD 0.00012940000000000000 |
| Dispatches | 1 of 1 |

**Reservations** should say "No eligible reservation is waiting for reconciliation." That page releases a held amount. It does not show a completed request's token counts. Use **Question usage** for the completed cost.

## 11. Expected behavior for the Harbor CTR question

Search is 200 clicks out of 1,000 impressions, which is 20%. Social is 100 clicks out of 500 impressions, which is also 20%. The answer must say the rates are equal and that neither channel is higher. It must not invent conversions, revenue, a cause, or a recommendation.

## 12. How to recognize a refusal or unsupported question

A refusal appears in the question area and does not start a provider send. The wording states the limit, for example that MIA cannot recommend a campaign or budget change, cannot explain a cause, or cannot answer from this evidence. Quality notes separately say when conversions or revenue were not in the file. An omitted rate is not shown as zero.

## 13. Known limitations

- Each question approval allows one provider request and USD 0.00055. Summary approvals are separate and use the same cap.
- The application answers supported questions about the saved file, including which of two channels has more clicks, more spend, or the higher click-through rate. It does not answer an arbitrary marketing question.
- One open question approval can exist for a file. Finish or wait for that approval before approving another question on the same file.
- Opening a page never sends a new summary or a new question by itself.
- **Question usage** shows the latest question for that file. An earlier question remains in the database but is not the usage block on screen.
- Commercial, Audience, Cross-Media, Intelligence, Media Planner, and Reports are not part of this evidence workflow.

## 14. Troubleshooting steps

- If the header does not show your email, finish signup, email confirmation, and authenticator enrollment. On a local run, use `http://localhost:3000` rather than `http://127.0.0.1:3000`.
- If **Send this question** stays disabled, the question has not been approved. Click **Approve this question** and wait for **Question approved**.
- If review says the question cannot be answered, do not approve it and do not expect a provider call.
- If a send stays on "Sending question…" or the result is unclear, do not click Send again. Reload once. If **Latest exchange** and **Question usage** show a completed answer and a provider request id, the send finished. If they do not, stop and report that state.
- If the app does not load, confirm Docker, the database container on port 54322, and `npm run dev` are running. Do not disable TLS certificate checks.
