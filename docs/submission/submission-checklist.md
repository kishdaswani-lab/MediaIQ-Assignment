# Submission checklist

This is the assignment-readiness checklist for the Campaign Evidence Explainer. Statuses are VERIFIED COMPLETE, PARTIALLY COMPLETE, OUTSTANDING, and NEEDS VERIFICATION. A row is not complete merely because a document describes it.

Verified on 21 December 2026 against the repository, the public GitHub repository, production URL `https://mediaiq-assignment.vercel.app`, and [CI run 25](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/50801616163) for commit `e0f4676e87813f274c6e5c61e9fc82c08bffadc9`.

## Phase 1: Validate and Define

| Item | Status | Evidence |
| --- | --- | --- |
| Seven idea-validation steps | PARTIALLY COMPLETE | [idea-validation.md](idea-validation.md) documents all seven steps. Primary interviews and re-verification of the legacy secondary-source claims remain gaps. |
| User, problem, and market evidence | PARTIALLY COMPLETE | The problem and target user are recorded. Market statistics in the archive were not independently re-checked. No interviews were conducted for this submission. |
| Differentiating angle | VERIFIED COMPLETE | [prd.md](prd.md) and the application both keep calculation in MediaIQ and refuse unsupported figures. |
| One-page PRD | VERIFIED COMPLETE | [prd.md](prd.md) exists. The longer background remains in [prd-background.md](prd-background.md). |

## Phase 2: Spec and Architecture

| Item | Status | Evidence |
| --- | --- | --- |
| Architecture notes | VERIFIED COMPLETE | [architecture.md](architecture.md) exists. |
| Specification | VERIFIED COMPLETE | [spec.md](spec.md) exists. |
| Agent instructions | VERIFIED COMPLETE | `AGENTS.md` and `.cursorrules` exist. |
| Spec revision following review | VERIFIED COMPLETE | [spec.md](spec.md) revision history includes the 21 November 2026 register alignment and later review notes. |

## Phase 3: Build

| Item | Status | Evidence |
| --- | --- | --- |
| Application scaffold and usable UI | VERIFIED COMPLETE | Next.js application with signup, MFA, upload, Performance, evidence, and MIA screens. Production sign-in page loads at [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app). |
| Core AI capability | VERIFIED COMPLETE | Production Ask MIA answered `Which channel has more clicks?` with Search 18,900 and Social 6,300. Production AI Summary completed and persisted. |
| At least five meaningful commits | VERIFIED COMPLETE | `main` contains more than five commits, including `20464c2`. |
| At least three unit tests | VERIFIED COMPLETE | `npm test` runs a multi-file unit suite under `src/`. [CI run 25](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/50801616163) executed that suite successfully. |
| Secrets review and input validation | VERIFIED COMPLETE | CI runs `scripts/reject-committed-secrets.mjs`. CSV upload uses whole-file validation. `.env.local` is untracked. |

## Phase 4: Deploy

| Item | Status | Evidence |
| --- | --- | --- |
| GitHub Actions workflow | VERIFIED COMPLETE | [.github/workflows/ci.yml](../../.github/workflows/ci.yml). [CI run 25](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/50801616163) for `e0f4676e87813f274c6e5c61e9fc82c08bffadc9` succeeded. |
| Live hosting | VERIFIED COMPLETE | [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app) serves the production sign-in page. |
| Environment configuration | VERIFIED COMPLETE | The hosted application uses the academic Supabase environment and serves authenticated production behavior. |
| Live application testing | VERIFIED COMPLETE | Production Ask MIA and AI Summary succeeded and persisted. Evaluator walkthrough and sample CSV are published. |
| Basic monitoring or analytics | PARTIALLY COMPLETE | [GET /api/health](https://mediaiq-assignment.vercel.app/api/health) returns process liveness only. Saved AI usage appears on the evidence page after a send. No external uptime monitor is configured. |

## Phase 5: Document and Reflect

| Item | Status | Evidence |
| --- | --- | --- |
| README | VERIFIED COMPLETE | Repository [README.md](../../README.md) describes the hosted product, production URL, and evaluator materials. |
| Actual two-minute demo recording | VERIFIED COMPLETE | The demo is a two-minute, silent, captioned production walkthrough. The local video file is `recordings/mediaiq-two-minute-production-demo.mp4`. The YouTube URL is [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw). The accompanying WebVTT caption file exists locally at `recordings/mediaiq-two-minute-production-demo.vtt`. Both recording files remain untracked. |
| One-page reflection | VERIFIED COMPLETE | [reflection.md](reflection.md) is the academic reflection for the hosted product. |
| One GitHub issue for a v2 improvement | VERIFIED COMPLETE | Issue [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2) is open with the approved title `Answer exact campaign comparison questions from saved evidence`. |

## Pre-submission checks

| Item | Status | Evidence |
| --- | --- | --- |
| Live URL works in an incognito session | VERIFIED COMPLETE | A public fetch of [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app) returned the sign-in page without an existing session. |
| GitHub repository is publicly accessible | VERIFIED COMPLETE | [https://github.com/kishdaswani-lab/MediaIQ-Assignment](https://github.com/kishdaswani-lab/MediaIQ-Assignment) is public. |
| All required deliverables exist | VERIFIED COMPLETE | PRD, validation, spec, architecture, application, CI, live URL, README, reflection, the two-minute demo recording, signed-out YouTube playback, and GitHub issue [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2) exist. |
| No secrets are exposed | VERIFIED COMPLETE | CI secret scan is part of [run 25](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/50801616163). Evaluator docs do not include credentials or provider keys. |
| Evaluator-accessible demo playback | VERIFIED COMPLETE | Successful signed-out incognito playback of [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw). |

## Outstanding assignment requirements

- Primary user research and independent re-checking of legacy market citations remain incomplete.
- External uptime monitoring beyond process liveness is not configured.
- The local MP4 and WebVTT recording files remain untracked.
