# Product requirements background

This file preserves the longer PRD text from 5 December 2026. The one-page requirements statement is `prd.md`. This background is not a second set of decisions.

# Product requirements: Campaign Evidence Explainer

**Product:** MediaIQ. **Assistant:** MIA (Media Intelligence Assistant), a provisional name. **Document status:** Monday submission MVP. This is the one-page PRD. Owner approval of this PRD does not authorize implementation. The decision record is `docs/submission/owner-decision-register.md`.

**Implementation note, 5 December 2026.** A local implementation and a signed-in browser demonstration now exist. They are indexed in `docs/submission/academic-submission.md`. This PRD remains the requirements statement. A live provider answer, a live follow-up, and deployment were not part of that demonstration.

## Description

MediaIQ's long-term platform and the exploratory post-Pro portfolio are defined in `docs/MediaIQ_Product_Reference_for_Cursor_v1.1.md`. That product-reference file is not present in this Assignment repository. This PRD covers only the Monday submission.

MediaIQ will preserve source data, validate it, and interpret only coherent datasets. This MVP lets an authenticated marketer upload campaign-performance data, see metrics the application calculates from that file, and ask MIA questions about that evidence. MIA's wording can be plain or more detailed. The figures do not change with the wording.

## Target user

A marketing user who has a campaign export and must explain what it supports. Guided and Advanced views may change the wording. They must not change the numbers. Entitlements for free, core, intelligence, and pro experiences are approved direction and are outside this MVP.

## Problem

A campaign export states what was measured. A general explanation can add results, causes, and benchmarks that were never measured. The user then has to discover which sentences are facts.

## Value proposition

The user gets an explanation whose figures come from a visible calculation of the uploaded file, together with an explicit list of what the file cannot support.

## Differentiating angle

The application calculates. MIA explains and compares. The Monday MVP does not display recommendations. An unsupported figure is refused rather than estimated. Proprietary scoring, weights, and optimization logic are not part of this MVP and must not be simulated.

## Core journey

1. The user signs in and completes authenticator verification.
2. The user uploads one campaign-performance CSV.
3. The application validates the file. If spend is present and the currency column is absent, the user selects one currency. The application retains the decoded file and shows the calculated evidence, including channel and campaign totals, and its data-quality limits.
4. The user asks MIA a question.
5. MIA explains or compares from that evidence, names a missing metric, or refuses the figure. It does not display a recommendation.

## MVP functionality

- Authenticated access through the existing session and MFA controls.
- One CSV upload owned by the signed-in user.
- Validation messages for missing columns, non-numeric measures, invalid calendar dates, malformed quoting, duplicate normalized headers, invalid UTF-8, and a file with no usable data rows. A file that fails an approved whole-file rule is rejected.
- Descriptive totals and rates calculated by the application, with campaign totals as well as channel totals.
- A currency selection when the file has spend and no currency column. Mixed currencies are not combined.
- A question box whose answers cite that evidence and refuse missing metrics.
- Permanent deletion by the owner of their own evidence. The source text, calculated summary, and latest validated exchange are deleted together in one database transaction. The control label is `Delete evidence`. The confirmation is `Delete this evidence permanently? This cannot be undone.` Success is reported only after the database confirms completion. The existing session and MFA checks still apply.
- Guided and Advanced presentations of the same evidence.

## Out of scope

Live connectors, Excel, scheduled imports, the full import-version model, benchmarks, audience and commercial facts, cross-media measurement, the Recommendation Engine, the AI Media Planner, budget optimization, payments, SMS or email codes as an MFA alternative, and authenticator-loss recovery. Also outside this PRD: the post-Pro portfolio, including SEO, organic social, email, CRM response intelligence, multi-touch attribution, marketing mix modeling, share of voice, share of investment, creative and messaging intelligence, and any execution or write-back into another marketing system.

## Success criteria

An authenticated user can upload a valid CSV and see totals that match the file. An invalid file is rejected without an analysis. A question about a metric that was not present is refused. A second user cannot read the first user's evidence. The existing protected routes still require authenticator assurance level 2. MIA is included. The planning figure of 50 questions per subscriber per month is not a hard cap. No provider or model is selected. Implementation, a live benchmark, and deployment still need separate authorization.
