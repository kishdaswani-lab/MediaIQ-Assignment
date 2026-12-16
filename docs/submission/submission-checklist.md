# Submission checklist

Updated for the repository publication milestone. Status labels: VERIFIED COMPLETE, PARTIALLY COMPLETE, OUTSTANDING, UNVERIFIED.

| Item | Status | Evidence |
| --- | --- | --- |
| Owner decision register v1.3 unchanged | VERIFIED COMPLETE | `owner-decision-register.md` was not edited. |
| Seven idea-validation steps documented, with missing primary research labeled | PARTIALLY COMPLETE | `idea-validation.md`. Headings exist. Interviews and re-checked market proof do not. |
| One-page PRD | VERIFIED COMPLETE | `prd.md`. Longer text preserved in `prd-background.md`. |
| Specification and architecture | VERIFIED COMPLETE | `spec.md`, `architecture.md`. Quality-notes gap remains disclosed. |
| Spec revision note | VERIFIED COMPLETE | `spec.md` revision history, 21 November and 5 December 2026. |
| Local screenshots | VERIFIED COMPLETE | `evidence/`. They are not a live deployment. |
| Traceability | VERIFIED COMPLETE | `traceability.md`. |
| Agent instructions | VERIFIED COMPLETE | `AGENTS.md`, `.cursorrules`. |
| README for a public clone | VERIFIED COMPLETE | Repository `README.md`. |
| GitHub Actions run on Node.js 24 | VERIFIED COMPLETE | [CI run 47531648688](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/47531648688) for `ddbe6a5` and [CI run 47531898707](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/47531898707) for `d637aca`: test, lint, typegen, TypeScript, and build all succeeded. Earlier Node.js 20 runs failed before the suite started. |
| Meaningful commits on `main` | VERIFIED COMPLETE | At least five. `git log --oneline` is the current count. |
| Live URL | OUTSTANDING | No verified deployment. See `milestone-55-vercel-deployment-and-academic-acceptance.md`. |
| Hosted environment variables | OUTSTANDING | Not set by this repository. |
| Live application test | OUTSTANDING | No live URL. |
| Live AI answer | PARTIALLY COMPLETE | Local signed-in Summary and Ask MIA calls succeeded. No hosted call has been made. |
| Process liveness check | PARTIALLY COMPLETE | `GET /api/health` returns process liveness only. It is not a database or provider check. No external uptime account is configured. |
| Production deployment plan | PARTIALLY COMPLETE | `production-readiness.md` and `production-release-gates.md`. No deployment was performed. |
| Database security decision package | PARTIALLY COMPLETE | Option B is implemented. An isolated stack verified signed JWTs, owner isolation, and a reservation count that does not read usage rows. Owner A completed browser AAL2 and the evidence workflow. Owner B’s browser stopped at authenticator enrollment. See `final-security-acceptance.md`. It is not a hosted or production approval. |
| Provider comparison | PARTIALLY COMPLETE | `provider-comparison.md`. Public facts were checked on 5 December 2026. No model was selected and no live call was made. |
| Two-minute recording | OUTSTANDING | `two-minute-demo-script.md` is a script. No recording file exists. |
| One-page reflection | PARTIALLY COMPLETE | `reflection.md` is written. It does not claim a deployment. |
| v2 GitHub issue | OUTSTANDING | `v2-issue-draft.md` is a draft. It has not been filed. |
| Production database approval | OUTSTANDING | Baseline remains not approved for production deployment. The readiness package recommends conditional go and does not authorize the hosted push. See `hosted-database-migration-readiness.md` and `production-approval-checklist.md`. |

Do not mark a row complete because a local file describes it. Deployment, live AI, the recording, the reflection, and the v2 issue stay outstanding until direct evidence exists.
