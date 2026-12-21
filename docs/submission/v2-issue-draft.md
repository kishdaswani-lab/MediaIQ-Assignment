# Approved draft filed as GitHub issue #2: campaign comparison questions for Ask MIA

The approved draft was filed as GitHub issue [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2). The issue is OPEN.

**Title:** Answer exact campaign comparison questions from saved evidence

**Body:**

Ask MIA currently answers exact channel comparison questions such as `Which channel has more clicks?` from the saved evidence. The evaluator sample contains two campaigns, Holiday Gift Guide and Year-End Essentials, and the evidence page already shows campaign totals. A campaign comparison such as `Which campaign has more clicks?` is outside the current selector and is refused.

v2 should add a small set of exact campaign comparison prompts that stay inside the current academic product:

- `Which campaign has more clicks?`
- `Which campaign has more spend?`
- `Which campaign has more conversions?`
- `Which campaign has the higher click-through rate?`

The server should select the two saved campaign figures, refuse the question when a metric is missing or not comparable, and keep the existing review, approval, and one-send safeguards. MediaIQ should continue to render the figures from the stored summary. The model should not invent a campaign total, recommend a budget change, or receive the CSV.

This item does not add unrestricted conversation, a recommendation engine, forecasting, or a later Parser/Analyzer/Humanizer agent architecture. Hosted account creation and the current channel comparison flow already exist and are not this v2 item.
