# Product requirements: Campaign Evidence Explainer

**Product:** MediaIQ Campaign Evidence Explainer. **Assistant:** MIA. **Status:** Monday MVP requirements. Register: `owner-decision-register.md` v1.3. Approval of this PRD does not authorize implementation. The longer background note is `prd-background.md`.

## User

A marketing user with one campaign CSV who must explain what that file supports. Guided and Advanced wording may differ. The figures must not.

## Problem

A campaign export records what was measured. A general explanation can add causes, benchmarks, and results the file never contained. The user then cannot tell a calculated fact from an invention.

## Solution

The signed-in user uploads one CSV. The server validates the whole file, calculates descriptive evidence, and shows channel and campaign totals with their limits. If spend has no currency column, the user selects one code. MIA may explain or compare from that evidence, name a missing metric, or refuse. It does not display a recommendation.

## Differentiating angle

The application calculates. MIA explains from that calculation. An unsupported figure is refused rather than estimated. Scoring, weights, and optimization are outside this MVP.

## MVP scope

- Email confirmation, verified TOTP, and an AAL2 session.
- One owner-scoped CSV. Invalid files are rejected in full.
- Exact decimal totals. Rates are omitted when the denominator is zero or the rate is not exact.
- Guided and Advanced views of the same figures.
- Questions grounded in the saved summary. The CSV is not sent to the model.
- Owner deletion of the source text, summary, and latest exchange together, only after the database confirms. The control is `Delete evidence`.

## Success criteria

A valid file shows totals that match the calculation. An invalid file stores nothing. A missing metric is refused. Another user cannot read the evidence. No production provider is selected by this PRD. A live answer and deployment need separate authorization.

## Exclusions

Live connectors, Excel, benchmarks, recommendations, the AI Media Planner, audience, commercial, and cross-media modules, budget optimization, forecasting, billing, campaign execution, and the post-Pro portfolio.

## Current limits

A local demonstration exists. It did not produce a live model answer or a deployment. The approved model packet includes quality notes. The current builder does not add that block.
