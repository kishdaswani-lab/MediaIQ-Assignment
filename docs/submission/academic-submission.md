# Academic submission: Campaign Evidence Explainer

This package describes the Monday Campaign Evidence Explainer only. It does not describe the full MediaIQ marketing-intelligence platform as a completed product. No institution-specific rubric was in the repository. The package was reviewed against general expectations for an academic software project: problem, scope, requirements, architecture, security, implementation, tests, demonstration, and limitations.

## Authority

| Question | Authority |
| --- | --- |
| Owner approvals and open decisions | `owner-decision-register.md`, version 1.3. This file is not edited by the submission package. |
| Functional requirements | `spec.md`, which follows the register. |
| Product requirements and exclusions | `prd.md`, the one-page statement. `prd-background.md` preserves the longer 5 December text. |
| Architecture | `architecture.md`. |
| Problem and idea validation, including what was not researched | `idea-validation.md`. |
| What the local browser demonstration showed | `local-demonstration-closeout.md` and `evidence/index.md`. |
| Requirement-to-evidence map | `traceability.md`. |
| Limits, production concerns, and later ideas | `limitations.md`. |
| Security rehearsal and open privilege findings | `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md`. |

The README explains how to run the application. It is not a substitute for the register.

## Product

An authenticated marketer uploads one campaign CSV. The server validates the whole file, calculates descriptive totals, and shows those totals with their limits. MIA can be asked about that evidence. The server renders figures from the stored summary. It refuses a recommendation request. The owner can delete the source text, summary, and latest exchange together.

The Monday MVP does not execute campaigns, display recommendations, optimize a budget, forecast, use external benchmarks, connect to live marketing platforms, accept Excel, or include the AI Media Planner, full audience, commercial, or cross-media modules, billing, or the post-Pro portfolio.

## What was implemented and demonstrated

The local demonstration on `http://127.0.0.1:3000` covered signup confirmation, verified TOTP, an AAL2 session, a synthetic CSV, currency selection, an invalid date rejection, exact decimals in Guided and Advanced views, channel and campaign totals, both rate-omission rules, an owner-scoped library, a provider-free pending question, a recommendation refusal, and owner-confirmed deletion. Unrelated evidence, users, and the provider-approval row were preserved. The authentication audit count did not change.

Automated tests cover additional parser, calculation, authorization, and mocked MIA cases. They do not call a live model. Details and statuses are in `traceability.md`.

## What remains outside the demonstration

Later local demonstrations generated a saved AI Summary and a comparative Ask MIA answer from Harbor evidence. Those results are local. The academic database has the application schema. Hosted deployment and a live URL were not demonstrated. Quality notes come from the saved summary, appear on the evidence page, and are sent to the model as short tokens. Production privilege decisions in the PostgreSQL baseline remain open. The full platform remains future direction.

## How to read the package

1. `prd.md` for the problem, user, and exclusions.
2. `idea-validation.md` for what is recorded, verified, assumed, or missing.
3. `owner-decision-register.md` for decisions. Do not treat pending items as approved.
4. `spec.md` and `architecture.md` for behavior and structure.
5. `traceability.md` for the evidence behind each material requirement.
6. `local-demonstration-closeout.md` and `evidence/index.md` for the browser result.
7. `limitations.md` before making a production or research claim.
8. `database-security-review.md` and `database-security-options.md` before a database decision.
9. `provider-comparison.md` and `provider-architecture.md` before a provider decision.
10. `production-release-gates.md` for what still blocks deployment.
11. `submission-checklist.md` for the review state.
12. `academic-deployment-recommendation.md` and `academic-hosted-readiness.md` for the academic hosting path.
