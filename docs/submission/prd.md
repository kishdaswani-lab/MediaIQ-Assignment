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
- A local experiment gate: at most three provider authorizations and USD 0.01 of experiment exposure, separate from the application budget. The Harbor experiment was approved through the evidence page and is now stopped after three dispatches. It is not a production provider selection.
- Owner deletion of the source text, summary, and latest exchange together, only after the database confirms. The control is `Delete evidence`.

## Success criteria

A valid file shows totals that match the calculation. An invalid file stores nothing. A missing metric is refused. Another user cannot read the evidence. No production provider is selected by this PRD. A live answer and deployment need separate authorization.

## Exclusions

Live connectors, Excel, benchmarks, recommendations, the AI Media Planner, audience, commercial, and cross-media modules, budget optimization, forecasting, billing, campaign execution, and the post-Pro portfolio.

## Current limits

A local demonstration exists. The Harbor evidence page approved one experiment and received two live answers. A revenue question was refused locally. The later summary dispatch reached the 500-token ceiling, was rejected, and stopped the experiment. Milestone 40 adds a compact summary schema and synthetic validation. It did not call the provider. Quality notes are built from the saved summary and shown on the evidence page. Migrations `20261209153000` and `20261209211500` are applied on the local assignment database only. This is not a hosted deployment or a production provider selection. Milestone 42 added a separate one-dispatch approval function on the local database and used it for one new summary request. That live summary was stored and was not a useful product summary. One comparative Ask MIA request was attempted after the question migration was applied locally. It stored no HTTP response and no answer, and the record does not prove the provider never received it. Milestone 44 classifies later transport failures in application tests and does not make another provider call. Milestone 45 made one signed-in summary request on a new Harbor copy. It failed during TLS before the request was sent, stored no summary, and released the reservation. The comparative question was not sent. Milestone 43 rejects a summary that does not cover the saved channel evidence. The improved summary behavior is synthetic. The stored Milestone 42 summary remains the thin result. Milestone 46 prepares, and does not apply, a purpose-aware approval migration. It also records narrower TLS failure categories without disabling certificate checks. No provider call was made.
