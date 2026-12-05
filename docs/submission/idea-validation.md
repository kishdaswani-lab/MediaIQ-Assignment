# Idea validation

MediaIQ: Campaign Evidence Explainer, in the context of the longer MediaIQ platform.

The assignment brief requires seven idea-validation steps and does not name them. `MEDIA IQ Documentation.docx` already records a seven-part validation activity. This note uses that structure because it is the historical framework, it covers the brief's user, problem, market, and differentiation requirements, and it avoids inventing a second set of step names.

The archive is not re-verified here. Statistics, survey names, community posts, and competitor descriptions below are claims recorded in that document. They were not checked against the cited publications or threads during this reconciliation. They are not new research.

Labels:

- **Recorded:** written in the legacy archive or the current product reference.
- **Verified:** confirmed from the repository, the 20 November 2026 roadmap, or a completed local test.
- **Assumption:** a current product decision without external proof.
- **Hypothesis:** a claim that still needs research.
- **Missing:** research this note does not contain.

## 1. Problem validation

**Recorded:** The archive cites secondary sources for lack of analysis time, incomparable data, unclear KPIs, and too much data. It also records practitioner themes: manual campaign analysis, misleading comparisons, platform metrics that do not match commercial results, weak diagnosis, fragmented funnel measurement, and reporting that does not explain a change. The named sources include a Supermetrics marketing-data report, a Nielsen global marketing survey, a State of PPC report, AdExchanger and DISQO research, and individual community posts. Those citations were not re-checked.

**Verified:** The current product principle is to preserve the source, validate it, calculate in the application, and interpret only what the evidence supports. The Overview page does not show evidence figures. Performance is the saved-evidence library. Intelligence, Commercial, Audience, Cross-Media, Reports, and Media Planner state that their module data is not connected. The Intelligence page says it will not invent a recommendation.

**Assumption:** The Monday problem is narrower than the full platform problem: a marketer can receive an invented figure when asking for an explanation of one campaign export.

**Missing:** No new interviews or observed work sessions were added. The archive's secondary citations are not treated as proof of frequency, cost, or that every marketer has the problem.

## 2. Target user validation

**Recorded:** The archive names a performance marketer or media buyer as the primary user, with agencies, growth managers, and senior marketing leaders as secondary users. The current reference splits the experience into an experienced marketer and an entrepreneur or non-specialist, and it says those needs are hypotheses informed by desk research, not primary validation.

**Verified:** Guided View and Advanced View exist in the application as two presentations. The reference requires both to use the same calculations.

**Assumption:** The Monday user is one authenticated marketer with a CSV export. The MVP does not enforce free, core, intelligence, or pro entitlements.

**Missing:** No validated persona, buying role, or primary user study. The archive's user list and the reference's two experience levels are not the same research result. Both remain hypotheses.

## 3. Competitive analysis

**Recorded:** The archive names Supermetrics, Adverity, Madgicx, and Triple Whale as products that each cover part of the space, and it proposes differentiation through contextual benchmarking, campaign-configuration awareness, commercial intelligence, and full-funnel recommendations. No feature matrix, pricing, or win/loss evidence is included.

**Verified:** None of those products has been reviewed in this reconciliation. No connector to an advertising platform is implemented.

**Assumption:** A general chatbot is a relevant alternative for the Monday workflow because it can explain an export without preserving or validating it. Spreadsheets and platform reports are the other obvious alternatives. This is not a completed competitive study.

**Hypothesis:** The useful difference is traceable calculation, not a broader dashboard.

**Missing:** Independent competitor research, pricing, and switching evidence.

## 4. Solution validation

**Recorded:** The archive's proposed solution included benchmarking, commercial and customer-value analysis, historical configuration tracking, full-funnel analysis, and tactical and strategic recommendations. Its design-thinking section framed the long-term experience as reporting, intelligence, recommendations, and planning.

**Verified:** The approved Monday workflow is only: authenticate, upload one CSV, validate, calculate descriptive metrics, show the evidence, and let MIA explain or refuse. The four pillars, Recommendation Engine, and AI Media Planner are direction, not implementation.

**Assumption:** Showing a refusal for a missing metric is a valid demonstration of the larger evidence rule.

**Missing:** No usability test of this workflow.

## 5. Technical feasibility

**Recorded:** The archive said an initial prototype could use file upload, standardized processing, deterministic metrics, an AI workflow, and a web UI, without direct advertising APIs.

**Verified:** The repository has a Next.js application, Supabase authentication, mandatory authenticator MFA, and protected routes. Campaign CSV parsing, exact-decimal calculation, campaign-evidence and MIA migrations, owner deletion, and a MIA question path are present. A signed-in local browser demonstration of that Monday workflow is recorded in `docs/submission/local-demonstration-closeout.md`. It is not a hosted deployment, a usability study, or a live model benchmark. Commercial, Audience, Cross-Media, Intelligence, Reports, and Media Planner remain unconnected screens. Applied migrations must not be rewritten. The summary view shows stored monetary values and exact rates at their stored scale. Inexact rates and zero-denominator rates are omitted, and no rounding scale is applied. A production provider and model are not selected.

**Assumption:** CSV parsing, server-side arithmetic, and one model call fit the Monday scope. Feasibility is not deployment authorization. The historical open list in the specification review is not the current decision record. `specification-review.md` is not in this Assignment repository. Current approvals are in the owner decision register version 1.3. Parser refinements, exact decimal sums, and atomic deletion are approved. Rate-rounding precision and recommendation display remain deferred. The Monday MVP does not display recommendations.

**Approved direction:** The provisional upload limits are 1 MiB and 2,000 data rows. The upload-size limit itself is not undecided.

**Missing:** No hosted deployment and no selected production model provider. Vercel's actual request-size limit still needs technical verification against the approved 1 MiB cap. Local unit tests are not a hosted walkthrough and they are not the live benchmark. Configuring or deploying Vercel is not authorized by this feasibility note.

## 6. Commercial viability

**Recorded:** The archive discussed subscription tiers and said willingness to pay still required interviews and prototype testing. It did not establish market size. The current reference uses Free, Core, Intelligence, and Pro as the entitlement direction. The archive also used Essential, Intelligence, Pro, and separate premium add-ons. Those names conflict. The active direction is the reference's four tiers. The older names stay in the archive only.

**Verified:** No payment processing exists. The reference says not to add it for the submission unless separately approved.

**Assumption:** The Monday build is a graded product demonstration, not a priced offer.

**Missing:** Willingness to pay, price tests, and market size.

## 7. Validation outcome

**Recorded:** The archive's outcome was to proceed to a prototype and to primary user validation, with the product proposition, adoption, and commercial viability still hypotheses.

**Recorded:** Product reference v1.1 adds an exploratory post-Pro portfolio for broader paid, owned, and earned sources, distinct measurement methods, and creative intelligence. Its impact and complexity ratings are hypotheses. They are not user-demand evidence and they are not a committed sequence.

**Decision for this submission:** Proceed with the Campaign Evidence Explainer only. Keep the long-term platform and the post-Pro portfolio in the product reference. Do not treat secondary citations or the preliminary ratings as completed market proof, and do not describe future pillars, recommendations, planning, or post-Pro methods as built.
