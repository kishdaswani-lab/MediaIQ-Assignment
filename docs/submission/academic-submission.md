# Academic submission: Campaign Evidence Explainer

This package describes the Campaign Evidence Explainer only. It does not describe the full MediaIQ marketing-intelligence platform as a completed product.

**Production application:** [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app)

**Public repository:** [https://github.com/kishdaswani-lab/MediaIQ-Assignment](https://github.com/kishdaswani-lab/MediaIQ-Assignment)

## Authority

| Question | Authority |
| --- | --- |
| Owner approvals and open decisions | [owner-decision-register.md](owner-decision-register.md), version 1.3. This file is not edited by the submission package. |
| Functional requirements | [spec.md](spec.md), which follows the register. |
| Product requirements and exclusions | [prd.md](prd.md), the one-page statement. [prd-background.md](prd-background.md) preserves the longer 5 December text. |
| Architecture | [architecture.md](architecture.md). |
| Problem and idea validation, including what was not researched | [idea-validation.md](idea-validation.md). |
| Evaluator procedure | [evaluator-task-walkthrough.md](evaluator-task-walkthrough.md) and [mediaiq-evaluator-runbook.md](mediaiq-evaluator-runbook.md). |
| Evaluator sample | [evaluator-sample-campaign.csv](evaluator-sample-campaign.csv). |
| Requirement-to-evidence map | [traceability.md](traceability.md). |
| Limits and later ideas | [limitations.md](limitations.md). |
| Assignment readiness | [submission-checklist.md](submission-checklist.md). |

The README explains the public product and how to run a local copy. It is not a substitute for the register.

## Product

An authenticated marketer uploads one campaign CSV. The server validates the whole file, calculates descriptive totals, and shows those totals with their limits. MIA can be asked about that evidence. The server renders figures from the stored summary. It refuses a recommendation request. The owner can delete the source text, summary, and latest exchange together.

The academic MVP does not execute campaigns, display recommendations, optimize a budget, forecast, use external benchmarks, connect to live marketing platforms, accept Excel, or include the AI Media Planner, full audience, commercial, or cross-media modules, billing, or the post-Pro portfolio.

## Local development and testing

Local development uses the repository, Node.js 24, and a local Supabase stack. Automated tests cover parser, calculation, authorization, and mocked MIA cases. Earlier local browser demonstrations covered signup, TOTP, upload, exact decimals, Guided and Advanced views, refusals, and deletion. Those local records remain in [local-demonstration-closeout.md](local-demonstration-closeout.md) and [evidence/index.md](evidence/index.md). Local results are not a substitute for the hosted application.

## Hosted production deployment

The hosted application is [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app). It uses the academic Supabase environment. Evaluators create their own accounts, confirm email, enroll an authenticator, and upload [evaluator-sample-campaign.csv](evaluator-sample-campaign.csv) into that owner-scoped account.

The published evaluator pack is commit `20464c2`. [CI run 23](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/50648313549) for that commit succeeded.

## Live-proven Ask MIA and Summary results

Production Ask MIA has answered `Which channel has more clicks?`. Search returned 18,900 clicks and Social returned 6,300 clicks. Production AI Summary has completed successfully and persisted its result.

`Which channel has the higher click-through rate?` remains a supported evaluator test. It is not recorded here as a separately live-verified production send.

## Unconnected modules and future direction

Commercial, Audience, Cross-Media, Intelligence, Reports, and Media Planner state that their data is not connected. Recommendations, forecasting, connectors, billing, and the later platform modules remain future direction.

The two-minute script is [two-minute-demo-script.md](two-minute-demo-script.md). The two-minute production recording is VERIFIED COMPLETE. It is a silent, captioned production walkthrough. The local video file is `recordings/mediaiq-two-minute-production-demo.mp4`. The YouTube URL is [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw). The accompanying WebVTT caption file exists locally at `recordings/mediaiq-two-minute-production-demo.vtt`. Both recording files remain untracked, so they are not publicly accessible from this repository.

Evaluator-accessible YouTube playback is VERIFIED COMPLETE. The verification method was successful signed-out incognito playback of [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw).

The GitHub v2 issue is VERIFIED COMPLETE and OPEN: [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2), `Answer exact campaign comparison questions from saved evidence`.

## How to read the package

1. [prd.md](prd.md) for the problem, user, and exclusions.
2. [idea-validation.md](idea-validation.md) for what is recorded, verified, assumed, or missing.
3. [owner-decision-register.md](owner-decision-register.md) for decisions. Do not treat pending items as approved.
4. [spec.md](spec.md) and [architecture.md](architecture.md) for behavior and structure.
5. [evaluator-task-walkthrough.md](evaluator-task-walkthrough.md) for the hosted evaluator journey.
6. [traceability.md](traceability.md) for the evidence behind each material requirement.
7. [limitations.md](limitations.md) before making a research claim.
8. [submission-checklist.md](submission-checklist.md) for the current readiness state.
9. [reflection.md](reflection.md) for the academic reflection.
