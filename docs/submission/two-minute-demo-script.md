# Two-minute production recording storyboard and narration script

This document is the two-minute storyboard and narration script for recording the hosted production application at https://mediaiq-assignment.vercel.app. Editing this script does not itself create a video recording.

The recording uses one independently created evaluator account and the evaluator sample CSV. The production URL stays visible in the browser. Passwords, email confirmation links, authenticator QR codes, setup secrets, and one-time codes stay off camera.

Prepare the recording account before the take:

1. Create the account at https://mediaiq-assignment.vercel.app/signup.
2. Confirm the email and enroll the authenticator.
3. Download the sample from https://raw.githubusercontent.com/kishdaswani-lab/MediaIQ-Assignment/main/docs/submission/evaluator-sample-campaign.csv.
4. Sign in, complete the MFA challenge, and upload that CSV on the evaluator account.
5. Generate and save an AI Summary for that recording account if the recording will show a saved Summary.
6. If the recording will show a saved Ask MIA answer, complete the review, approval, and one send of `Which channel has more clicks?` before the take, or perform those steps on camera without revealing secrets.

The evaluator walkthrough is `evaluator-task-walkthrough.md`. The operating steps are in `mediaiq-evaluator-runbook.md`.

## Storyboard and narration

**0:00 — Open on the production application**

On screen: the browser address bar shows `https://mediaiq-assignment.vercel.app`. The MediaIQ sign-in page is visible. No password is typed on camera.

Narration: "This is MediaIQ, the Campaign Evidence Explainer. It reads one uploaded campaign file, calculates the saved evidence, and uses that evidence for an AI Summary and for Ask MIA."

**0:18 — Enter the evaluator workspace**

On screen: cut to the signed-in workspace after the authenticator check. The address bar still shows the production application. The header shows the evaluator email. Do not show the password, the confirmation email, the QR code, the setup key, or the six-digit code.

Narration: "I created this evaluator account myself. After email confirmation and authenticator verification, the workspace opens. Evidence on this account belongs to this owner only."

**0:34 — Show the uploaded sample**

On screen: Performance, then the evidence record created by uploading `evaluator-sample-campaign.csv`. Show the reporting period 2026-12-01 to 2026-12-07.

Narration: "I uploaded the evaluator sample campaign file on this account. MediaIQ validated the file and saved the calculated evidence."

**0:48 — Show the calculated metrics**

On screen: Performance overview, then Channel performance. Show 315,000 impressions, 25,200 clicks, 8% CTR, 2,520 conversions, PHP 31,500 spend, and PHP 113,400 revenue. Then show Search at 189,000 impressions, 18,900 clicks, 10% CTR, 1,890 conversions, PHP 18,900 spend, and PHP 75,600 revenue. Show Social at 126,000 impressions, 6,300 clicks, 5% CTR, 630 conversions, PHP 12,600 spend, and PHP 37,800 revenue.

Narration: "These figures come from the file. Search has 18,900 clicks and a 10% click-through rate. Social has 6,300 clicks and a 5% click-through rate. Spend and revenue stay in PHP."

**1:10 — Show the saved AI Summary**

On screen: show the MIA summary only if one has been generated and saved for this recording account. If a saved summary is present, show the sentence that opening the page does not generate a new one.

Narration: "The AI Summary explains the saved evidence. MediaIQ checks the selected facts and writes the narrative from those facts. Opening this page shows the saved summary. It does not generate another one."

**1:28 — Ask MIA the live-verified clicks question**

On screen: Ask about performance overview. Use `Which channel has more clicks?`. If the answer is already saved, open Latest exchange. If the recording includes a new send, show Review question, Approve this question, and one Send this question, then wait for the result.

Narration: "Ask MIA answers supported questions from the saved evidence. This demonstration uses the live-verified question: Which channel has more clicks? Search has more clicks than Social, 18,900 versus 6,300."

**1:46 — Show persistence**

On screen: reload the evidence page. Latest exchange still shows `Which channel has more clicks?` and the saved answer. If Question usage is visible, read the recorded cost and tokens from this account's own record.

Narration: "After a reload, the saved question and answer are still here. MediaIQ keeps the evidence, the summary, and the latest exchange with this account."

**1:56 — Close**

On screen: remain on the production evidence page. The address bar still shows `https://mediaiq-assignment.vercel.app`.

Narration: "That is the academic workflow: one owned campaign file, calculated evidence, a grounded summary, and a supported Ask MIA question checked against the saved figures."
