# MediaIQ Campaign Evidence Explainer
## Evaluator Task Walkthrough

**Application:** MediaIQ Academic Assignment

**Production URL:** https://mediaiq-assignment.vercel.app

**Purpose:** Guide evaluators through account registration, security checks, evidence upload, calculated performance, AI Summary, and Ask MIA.

Open https://mediaiq-assignment.vercel.app. Register at https://mediaiq-assignment.vercel.app/signup and sign in at https://mediaiq-assignment.vercel.app/login. Complete the account and security steps first. The performance intelligence tasks use evidence that belongs to the account you create.

## 1. Create Your Evaluator Account and Verify Security

Register your own account. Use an email address you control. Evidence is owner-scoped, so another account's files will not appear in your workspace.

Email confirmation and authenticator verification are separate security steps. Confirming the email proves control of the address. Enrolling and later entering a time-based one-time password proves control of the authenticator. A password alone does not grant access to protected workspace data.

### Register

1. Open https://mediaiq-assignment.vercel.app.
2. Go to https://mediaiq-assignment.vercel.app/signup.
3. Create an account with an email address you control and a password you keep private.
4. Submit **Create account**.

### Confirm the email

1. Open the confirmation message sent to that address.
2. Follow the confirmation link.
3. Return to the application only after the email is confirmed.

Until the email is confirmed, MediaIQ keeps the account away from authenticator setup and from the workspace.

### Enroll a TOTP authenticator

After email confirmation, MediaIQ requires an authenticator before any workspace is available. SMS codes are not used.

1. Open https://mediaiq-assignment.vercel.app/mfa/enroll if the application does not already send you there.
2. Choose **Create authenticator setup**.
3. Add the account in Google Authenticator, Microsoft Authenticator, Apple Passwords, or 1Password. Scan the setup code, or type the manual setup key.
4. Enter the current six-digit code from that authenticator.
5. Choose **Verify and finish setup**.

### Sign in and complete the MFA challenge

1. Choose **Sign out**.
2. Sign in again at https://mediaiq-assignment.vercel.app/login with the same email and password.
3. When MediaIQ asks for the authenticator code, enter the current six-digit code and choose **Verify**.
4. Confirm that the protected workspace opens and that the header shows your email.

If you stop after the password, the workspace stays closed. MediaIQ asks for the authenticator code before it opens protected pages.

### Security expectations

- Keep the password, QR code, setup secret, and one-time codes private.
- Do not share those values with another evaluator, in chat, or in a screenshot that leaves your control.
- Each evaluator enrolls one authenticator on the account that evaluator created.

## 2. Purpose of this walkthrough

This walkthrough evaluates the Campaign Evidence Explainer with one prepared campaign dataset.

The application demonstrates two intelligence capabilities:

1. **AI Summary:** Produces a readable explanation of saved performance evidence, including observations, comparisons, and limitations.
2. **Ask MIA:** Answers supported questions using facts selected from the saved evidence and independently verified by MediaIQ.

The academic implementation uses controlled question patterns. Use the exact question wording in this guide. A question with different wording may be refused even when its intended meaning seems similar.

## 3. Upload the evaluator sample and open your evidence

Download the supplied sample:

https://raw.githubusercontent.com/kishdaswani-lab/MediaIQ-Assignment/main/docs/submission/evaluator-sample-campaign.csv

Repository copy: [evaluator-sample-campaign.csv](./evaluator-sample-campaign.csv)

The file contains Search and Social rows for Holiday Gift Guide and Year-End Essentials. The reporting period is **2026-12-01 to 2026-12-07**.

Each evaluator uploads this file into their own account. Evidence is owner-scoped. Your account sees the record created by your upload.

1. Stay signed in with the account you created in section 1.
2. Open https://mediaiq-assignment.vercel.app/upload.
3. Upload `evaluator-sample-campaign.csv`.
4. Open the evidence record created by that upload. You can also open **Performance** and choose the file that your account now owns.
5. Use that record for every later Summary and Ask MIA task in this walkthrough.

The application should display the saved performance overview, channel and campaign panels, the MIA Summary area, and the Ask MIA question area.

## 4. Task A: Inspect the saved performance evidence

Begin with the Performance overview. Confirm that the saved file contains:

| Metric | Expected value |
|---|---:|
| Period | 2026-12-01 to 2026-12-07 |
| Impressions | 315,000 |
| Clicks | 25,200 |
| Click-through rate | 8% |
| Conversions | 2,520 |
| PHP spend | PHP 31,500 |
| PHP revenue | PHP 113,400 |
| Campaigns | 2 |
| Channels | 2 |

Open the channel performance panel and compare the saved values:

| Metric | Search | Social |
|---|---:|---:|
| Impressions | 189,000 | 126,000 |
| Clicks | 18,900 | 6,300 |
| Click-through rate | 10% | 5% |
| Conversions | 1,890 | 630 |
| PHP spend | PHP 18,900 | PHP 12,600 |
| PHP revenue | PHP 75,600 | PHP 37,800 |

**Evaluation objective:** Confirm that the application displays the saved evidence and keeps currency labels visible. Spend and revenue are expressed in PHP.

## 5. Task B: Review the AI Summary

Find the MIA summary in the Performance overview panel.

A newly uploaded file may not yet have a saved summary. Opening the page displays a saved Summary when one exists. Opening the page does not generate a summary and does not send an AI request. **Generate AI Summary** is a separately authorized provider operation. Use the approval and generate steps in `mediaiq-evaluator-runbook.md` when you need a new summary, and send that request only when you intend to authorize one provider call.

When a summary is saved for this sample, it should contain:

- **Observed:** Saved file and channel metrics.
- **Comparison:** Evidence-verified differences between Search and Social.
- **Focus:** The metric selected by the AI, resolved against the saved data by MediaIQ.
- **Limits:** Relevant missing or unavailable evidence, where applicable.

The model returns only a dimension and a metric. MediaIQ then verifies the saved facts and writes the narrative. For this sample, a complete summary includes these facts:

- File clicks: 25,200.
- Search clicks: 18,900.
- Social clicks: 6,300.
- Search spend: PHP 18,900.
- Social spend: PHP 12,600.
- Search conversions: 1,890.
- Social conversions: 630.
- Search spend is 60 percent of file spend.
- Social spend is 40 percent of file spend.

The focus sentence depends on the dimension and metric selected for that summary. MediaIQ writes that focus from the saved evidence.

## 6. Task C: Ask MIA supported questions

Ask MIA answers questions about specific saved metrics and controlled comparisons. Use one question at a time on the evidence record created by your upload.

### Supported comparison prompts

| Exact question | Expected result | Live verification |
|---|---|---|
| `Which channel has more clicks?` | Search has more clicks: 18,900 versus 6,300. | Verified in a live production send. |
| `Which channel has the higher click-through rate?` | Search has the higher CTR: 10% versus 5%. | Supported test prompt. This CTR question has not been independently live-verified. |

The clicks question is the comparison verified in a live production send. The CTR question is a supported evaluator test.

Use exact capitalization for saved channel names: `Search` and `Social`.

## 7. How to submit and authorize a question

For each new question:

1. Enter the exact question in **Ask about performance overview**.
2. Click **Review question**.
3. If the question is supported, inspect the Question approval section.
4. Review the evidence, question, one-dispatch limit, and USD 0.00055 maximum cost.
5. Click **Approve this question**.
6. Click **Send this question** once.
7. Wait for the result. Leave **Send this question** alone while it is processing.

Reviewing a question does not authorize a provider request. Approval is specific to the reviewed question. A Summary approval does not authorize an Ask MIA question, and an Ask MIA approval does not authorize a Summary request.

Each approval permits one provider dispatch. A new question requires its own authorization.

After completion, inspect **Latest exchange**. Reload the page and confirm that the saved question and answer remain available.

**Question usage** shows the recorded tokens, provider request information, and actual cost for that evaluator's own send. Read those values from your own Question usage record. Do not copy token counts or cost from another request. The USD 0.00055 limit is a ceiling, not the actual cost.

## 8. Task D: Test intentional refusals

MIA refuses requests that go beyond the evidence or the academic system's permitted scope.

| Exact question | Expected behavior |
|---|---|
| `Why did Search get more clicks than Social?` | Refuses a causal explanation. |
| `What should we do to improve performance?` | Refuses a recommendation. |
| `What is the industry average click-through rate?` | Refuses an external benchmark. |
| `What will Search performance be next quarter?` | Refuses a prediction. |
| `Which channel has more impressions?` | Refuses this comparison because it is outside the current supported channel-comparison patterns. |

A refusal is an expected safeguard. Unsupported or classified questions should not be sent to the provider.

## 9. How to evaluate persistence and evidence grounding

After a successful answer:

1. Check the answer against the figures in Task A.
2. Confirm that the answer refers to the requested metric and scope.
3. Confirm that it does not introduce an unrelated metric, unsupported cause, recommendation, or forecast.
4. Reload the evidence page.
5. Confirm that the saved exchange remains available.

For the live-verified clicks comparison, the saved answer identifies Search at 18,900 clicks and Social at 6,300 clicks, then verifies that Search is higher. A new account produces that saved answer only after its own authorized send on the evidence created by its upload.

The Summary and Ask MIA results are stored separately. A new Summary does not overwrite the previous Ask MIA exchange.

## 10. Evaluation completion checklist

- [ ] Open https://mediaiq-assignment.vercel.app and create an evaluator account at https://mediaiq-assignment.vercel.app/signup with an email address you control.
- [ ] Confirm the email.
- [ ] Enroll a TOTP authenticator and finish setup with the six-digit code.
- [ ] Sign out, sign back in, and complete the authenticator challenge.
- [ ] Confirm access to the protected workspace.
- [ ] Download the evaluator sample CSV and upload it on that account.
- [ ] Open the evidence record created by the upload.
- [ ] Verify file-level totals and the reporting period 2026-12-01 to 2026-12-07.
- [ ] Inspect Search and Social channel metrics.
- [ ] Review the saved MIA Summary, generating one only when you authorize that provider call.
- [ ] Submit `Which channel has more clicks?` or `Which channel has the higher click-through rate?`.
- [ ] Review and approve the question before sending.
- [ ] Verify the result against the saved evidence.
- [ ] Read actual cost and token usage from your own Question usage record.
- [ ] Reload and confirm persistence.
- [ ] Observe an intentional refusal for an unsupported request.

## 11. Evaluation conclusion

The Campaign Evidence Explainer demonstrates a controlled evidence-intelligence workflow:

1. The evaluator creates an account, confirms the email, and completes authenticator verification.
2. The evaluator uploads the sample CSV. MediaIQ stores a calculated evidence summary owned by that account.
3. AI Summary selects a metric and dimension for analysis.
4. MediaIQ verifies the selected facts and generates the summary narrative.
5. Ask MIA selects evidence for a supported question and verifies the resulting answer.
6. Requests, references, outcomes, and provider usage are recorded.

MediaIQ retains responsibility for factual verification, evidence boundaries, and persistence. Opening a page does not start an AI request.
