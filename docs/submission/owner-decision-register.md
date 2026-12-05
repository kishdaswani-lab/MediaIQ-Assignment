# MediaIQ: Owner Decision Register

**Campaign Evidence Explainer | Version 1.3**

**Approval date:** 21 November 2026

**Status:** Product decisions below are recorded as approved or still pending. Owner approval of this register does not authorize implementation.

## Version history

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 21 November 2026 | First register. Every recommendation was pending. Its A1–A7 labels covered candidates, a 450-call run, a spend cap, a 90-point threshold, an unset latency limit, production selection, and provider terms. |
| 1.1 | 21 November 2026 | Rebuilt the A-series to match the approvals actually given. Marked D1–D4, C1–C10, and M1–M5 approved, including the later currency clarification. Marked O1–O10 as approved directions with numeric and mechanism details still pending. Recorded the MIA usage-intelligence principle. Moved live benchmark execution, the spend cap, production model selection, and provider-term acceptance to separate pending IDs. |
| 1.2 | 21 November 2026 | Recorded Vercel as the selected Monday hosting target in O1. Deployment readiness checks, account configuration, environment changes, production database changes, GitHub changes, and deployment remain separately unauthorized. No other decision ID was reopened. |
| 1.3 | 21 November 2026 | Approved the five parser refinements and duplicate-header rejection (C11), exact decimal spend and revenue sums (C12), and atomic deletion mechanics (D5). Deferred rate-rounding. Excluded recommendation display from the Monday MVP while keeping M3 as a later direction. Documentation approval still does not authorize implementation. |

## Status labels

- **Approved:** The product decision is made.
- **Approved direction, details pending:** The direction is made. A number, mechanism, or presentation is not.
- **Pending owner decision:** No decision is made.
- **Requires separate authorization:** A later explicit approval is required before that action. Approval of this register is not that authorization.

## Authorization boundary

Owner approval of product decisions and specification content does not authorize implementation.

These actions remain separately gated:

- Live benchmark API requests and a benchmark spending cap.
- Provider API key creation or configuration, and acceptance of provider terms.
- Production provider and model selection.
- Application code and tests.
- Database migrations, tables, RLS policies, and other database changes.
- Environment-variable changes.
- Vercel account configuration, deployment, and a live release. Vercel is the selected host. That selection is not authorization to configure or deploy it.
- Git commits, pushes, and repository settings.

## 1. Data storage, retention and deletion

| ID | Decision | Recorded decision | Status |
| --- | --- | --- | --- |
| D1 | Evidence storage | Store decoded CSV text and the calculated summary together. Do not store a second normalized-row copy. Do not use Supabase Storage for the MVP. | Approved |
| D2 | Retention | Keep each evidence record until its owner deletes it. No automatic expiry in the Monday MVP. | Approved |
| D3 | Deletion | The owner can immediately and irreversibly delete the source text, summary, and latest validated exchange together. | Approved |
| D4 | Deletion audit | Do not modify the existing authentication audit architecture for this MVP. A separate evidence-deletion audit event can be considered later. | Approved |
| D5 | Deletion mechanics | Delete the source text, summary, and latest validated exchange in one database transaction. Show success only after the database confirms completion. If the transaction fails, leave all three intact and show a failure. The control label is `Delete evidence`. The confirmation is `Delete this evidence permanently? This cannot be undone.` | Approved |

D5 supplements D1–D4. It does not change the authentication audit architecture.

## 2. CSV validation and calculation rules

| ID | Decision | Recorded decision | Status |
| --- | --- | --- | --- |
| C1 | Date format | Accept `YYYY-MM-DD` only. Reject other formats. | Approved |
| C2 | Campaign and channel | Non-empty after trimming. Case-sensitive grouping. 200-character maximum. | Approved |
| C3 | Counts | Impressions, clicks, and supplied conversions are non-negative integers. Reject decimals and negatives. | Approved |
| C4 | Money fields | Spend and supplied revenue are non-negative dot-decimals. Reject currency symbols, thousands separators, and negatives. | Approved |
| C5 | Blank cells | Ignore fully empty rows. Reject a missing required value and a missing value in a supplied optional column. | Approved |
| C6 | Currency | Use the rules in the currency clarification below. Never combine or convert spend or revenue across currencies. | Approved |
| C7 | Duplicate rows | Aggregate repeated date, campaign, and channel combinations. Do not reject them for being repeated. | Approved |
| C8 | Unknown columns | Reject a header outside the supported fields. | Approved |
| C9 | Campaign breakdown | Include campaign totals beside channel totals. | Approved |
| C10 | Upload limits | Provisional limits are 1 MiB and 2,000 data rows, subject to Vercel's request limit. That limit is not yet confirmed. | Approved |
| C11 | Parser refinements | A `YYYY-MM-DD` value must be a real calendar date. Quoted fields and escaped double quotes are supported. Headers are trimmed and matched without regard to case. Invalid UTF-8 is rejected and is not transcoded. A file with no usable data rows, after empty rows are ignored, is rejected. Two headers that become identical after trim and case normalization reject the file. | Approved |
| C12 | Exact decimal sums | Spend and revenue are aggregated as exact decimals, not binary floating-point values. Source precision is preserved. Monetary totals are not rounded early. `10.10 + 0.20` is `10.30`. | Approved |

Whole-file rejection and UTF-8, including a leading BOM, stay in force. No new CSV column is added. The approved currency input is the existing optional `currency` column, or a user selection at upload when that column is absent.

### Currency clarification (C6)

1. If a valid `currency` column exists, use its row-level values.
2. If the column is absent and monetary fields are present, ask the user to select a currency during upload. Spend is a required monetary field, so a valid file without a `currency` column requires that selection. The selected code applies to the file's money amounts. It is not written back as a pretended source column.
3. If a `currency` column exists but a data row has a missing or invalid code, reject the entire file.
4. Never infer currency from symbols, account location, or numerical amounts.
5. If a file has no monetary fields, no currency selector is required. That case does not arise for this contract, because `spend` is required.
6. Keep multiple currencies separate. Do not automatically convert or combine spend or revenue across currencies.

A valid code is three letters `A`–`Z`. Counts and CTR may still be reported for the whole file. Money rates are reported inside one currency group.

**Deferred.** A fixed rate-rounding rule is not approved. Do not use a six-digit rule. Display a calculated rate only when it is exact under the approved calculation. Omit a rate that would require rounding. A zero denominator still omits the rate. Display precision can be revisited later.

## 3. MIA response behavior and evidence validation

| ID | Decision | Recorded decision | Status |
| --- | --- | --- | --- |
| M1 | Factual answers | MIA returns structured evidence references. The server resolves and renders factual numbers. Ignore model-supplied numeric values. | Approved |
| M2 | Interpretations | Allow a comparison only when the server resolves both references, confirms matching units, and verifies the comparison against stored values. | Approved |
| M3 | Recommendations | Longer-term direction: allow a clearly labeled recommendation only when it cites at least one valid evidence reference. No predictions, causal claims, budget changes, or execution actions. The Monday MVP does not display recommendations. Recommendation types and rendering are deferred. | Approved as a later direction. Excluded from Monday scope. |
| M4 | Follow-up context | Retain only the latest validated question and server-rendered answer. The calculated summary remains the source of truth. | Approved |
| M5 | Unsupported questions | Refuse questions that need an unavailable metric, an unsupported period, mixed-currency aggregation, or an external benchmark. Keep the calculated evidence visible. | Approved |

## 4. AI provider, benchmark and economics

The version 1.0 A-series is retired. These IDs replace it.

| ID | Decision | Recorded decision | Status |
| --- | --- | --- | --- |
| A1 | Candidate set | GPT-6 Luna, Claude Haiku 5.5, GPT-6.1 Terra, GPT-6.2 Sol, and Claude Sonnet 5.5. Astra is only a possible separately authorized follow-up if every initial candidate fails. | Approved |
| A2 | Benchmark design | 30 fixed cases, three repetitions, five candidates, 450 planned calls. The same evidence, questions, instructions, and output schema. Six categories. Human-written expected answers and human scoring. | Approved |
| A3 | Scoring framework | Weights 35, 25, 20, 15, and 5. Minimum weighted score 90/100. Zero critical failures. Valid structured output. Every evidence reference resolves. Critical failures are fabricated metrics, invalid references, unsupported causal claims, missing data treated as zero, failure to refuse, and prior model answers treated as evidence. | Approved |
| A4 | Latency targets | Median response no more than 5 seconds. p95 no more than 10 seconds. Measure end-to-end provider response, including structured output. Separate application and network overhead where feasible. | Approved |
| A5 | Usage planning assumption | 50 MIA questions per active subscriber per month, for forecasting only. Workspace illustrations: 5 subscribers = 250; 10 = 500; 25 = 1,250; 50 = 2,500. Not a hard cap, a subscription entitlement, or a pricing commitment. | Approved |
| A6 | Token cost profiles | Light 1,000/250, standard 3,000/500, heavy 6,000/1,000, for forecasting only. Actual benchmark cost uses provider-reported tokens and current billing. Include billable failed attempts and approved retries. Record non-billable failures. Do not treat an ambiguous provider outcome as zero cost. | Approved |
| A7 | Model selection framework | Verify ID, snapshot, and price on the day of the run. Remove critical failures and scores below 90. Compare passing models on measured cost per equivalent completed supported task and correctly refused unsupported task. Prefer quality-to-cost balance, not the highest raw score. One production provider and model. No runtime fallback. The owner separately approves the production choice and the data-use terms. | Approved |

### Pending items that version 1.0 had placed in the A-series

| ID | Decision | Status |
| --- | --- | --- |
| P1 | Authorization to run the live benchmark and send provider API requests. | Pending owner decision. Requires separate authorization. |
| P2 | Maximum benchmark spend cap, and stopping the run when it is reached. | Pending owner decision. Requires separate authorization before any spend. |
| P3 | Final production provider and model. | Pending owner decision. Requires separate authorization. |
| P4 | Acceptance of the selected provider's data-use, retention, and processing terms, and creation of a production API key. | Pending owner decision. Requires separate authorization. |

A1–A7 do not authorize P1–P4.

## 5. Operational safeguards and deployment

| ID | Decision | Recorded decision | Status |
| --- | --- | --- | --- |
| O1 | Hosting | Vercel is the selected hosting target for the Monday MVP. Deployment readiness still requires confirmation of request-size limits against the approved 1 MiB upload limit, environment-variable handling, compatibility with the existing Next.js application, production Supabase connectivity and authentication configuration, and GitHub Actions and deployment workflow requirements. | Approved. Selecting Vercel does not authorize account configuration, environment-variable changes, production database changes, GitHub changes, or deployment. No live deployment has been performed. |
| O2 | Token limits | Set maximum input tokens, output tokens, and follow-up context from benchmark evidence. | Approved direction, details pending. No numbers are set. |
| O3 | Request duration | Set a maximum request duration and a stale-request age. An ambiguous provider outcome must not automatically start another call. | Approved direction, details pending. No numbers are set. |
| O4 | Concurrency | Prevent simultaneous requests from consuming the same remaining workspace allowance. The direction is an atomic reservation or an equivalent database-enforced control. | Approved direction, details pending. It is not implemented. Until it exists, the lifecycle name is `allowance_checked`, not a completed `quota_reserved` hold. |
| O5 | Retry policy | Only bounded retries of confirmed-safe failures. Never automatically retry an ambiguous outcome without verified provider idempotency or a confirmed provider request status. | Approved direction, details pending. The maximum retry count is not set. |
| O6 | Quota settlement | Keep the product question record separate from provider cost. Define which outcomes consume a question allowance and how any future reservation is held and reconciled. | Approved direction, details pending. The consumption and settlement rules are not set. There is no default hard monthly question cap. |
| O7 | Provider failure protection | Define a failure threshold and a pause duration for repeated provider failures. Already calculated evidence stays visible during an outage. | Approved direction, details pending. The threshold and duration are not set. |
| O8 | Fair use | Do not impose a hard monthly MIA question cap by default. Defer restrictive per-user limits until observed usage supports a policy. Package-level usage and capacity inform later limits. | Approved |
| O9 | Usage visibility and alerts | Track volume, complexity, tokens, cost, latency, response quality, concurrency, and business coverage. Users see usage appropriate to their role. Administrators can understand usage by user and business when authorized. Alerts cover approaching capacity and unusual usage. Do not expose raw prompts, CSV contents, secrets, or sensitive provider details. | Approved direction, details pending. Alert thresholds and the final presentation are not set. |
| O10 | Cancellation | Defer user-facing cancellation from the Monday MVP. Provide a clear processing state, a bounded duration, and safe timeout handling. A later cancellation design needs its own lifecycle, quota rule, provider support, race handling, and audit requirements. | Approved |

## 6. MIA usage intelligence

**Approved direction, details pending.** Package-specific capabilities and capacity are not set. This section does not invent them.

- MIA is an included intelligence capability, not a pay-per-question feature.
- There is no hard monthly question cap by default.
- Subscription packages may later define different analytical capability, expected usage, and processing capacity. Those package designs are not approved here.
- Usage measurement begins at launch and tracks interaction volume, analytical complexity, token consumption, cost, latency, response quality, concurrency, and business coverage.
- Pro customers, especially agencies and conglomerates, need capacity designed around multiple businesses, datasets, users, and simultaneous interactions. The capacity numbers are not set.
- Fair-use controls protect reliability. They should not unnecessarily restrict legitimate usage.
- Package entitlements should change from observed usage and commercial evidence.
- The 50-question figure in A5 is a planning scenario only. It is not the commercial cap.
- Usage telemetry does not authorize training models on customer data or conversations. That use needs separate governance and consent.
- The product usage ledger and the AI provider cost ledger stay separate. One question is not one fixed provider cost.

## 7. Decisions already established and not reopened

- One authenticated CSV upload workflow.
- Server-side parsing and deterministic application-side calculations.
- Whole-file rejection when validation fails.
- UTF-8, including a leading BOM.
- User-level evidence ownership.
- Existing AAL2, TOTP, authorization, and audit architecture remain unchanged.
- No spend or revenue aggregation across different currencies.
- One AI provider for the MVP, with a visible error if it is unavailable.
- Follow-up questions may reuse the same evidence record.
- No raw CSV is sent to the model.
- The model does not become the source of factual values.
- The four-pillar platform and the post-Pro portfolio remain outside this assignment.

## 8. Current status

Register version 1.3 records the owner decisions. The product decisions in this register are approved. Implementation still requires separate explicit authorization. The provider benchmark, provider selection, production terms, and deployment remain separately gated.
