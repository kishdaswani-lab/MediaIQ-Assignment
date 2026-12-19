# Specification: Campaign Evidence Explainer

**Status:** Implementation specification for owner review. Owner approval of product decisions and specification content does not authorize implementation.

**Register:** `docs/submission/owner-decision-register.md`, version 1.3, approval date 21 November 2026.

**Labels:** Approved. Approved direction, details pending. Pending owner decision. Requires separate authorization.

This is the Monday Campaign Evidence Explainer only. The four intelligence pillars, the Recommendation Engine, the AI Media Planner, and the post-Pro portfolio in `docs/MediaIQ_Product_Reference_for_Cursor_v1.1.md` are outside this specification. That product-reference file is not present in this Assignment repository.

## Revision history

| Date | Review | Result |
| --- | --- | --- |
| 21 November 2026 | Owner decision register reached version 1.3. | This specification follows that register. Parser refinements (C11), exact decimal sums (C12), atomic deletion (D5), and the exclusion of recommendation display are included. Rate-rounding stays deferred. |
| 5 December 2026 | Local implementation and browser demonstration were compared with this specification. The register was not changed. | Step 5 still states the approved packet, including quality notes. The current packet builder does not add a separate quality-notes block. The screen shows omission reasons. That gap is not closed here. No live provider answer, live follow-up, or deployment was demonstrated. |
| 5 December 2026 | Production-readiness review. The register was not changed. | No product rule changed. `/api/health` reports process liveness only. Security headers were added. The evidence connection remains refused in production and preview. The quality-notes gap remains open. Database promotion remains unapproved. |
| 5 December 2026 | Option B identity implementation. The register was not changed. | Owner-scoped database calls use the verified Supabase session and `auth.uid()`. The quality-notes gap remains open. No hosted migration, live provider answer, or deployment was performed. |
| 9 December 2026 | Quality-note closure review. The register was not changed. | The packet and the evidence page use the same saved-summary notes. The model text keeps the short tokens, and the instructions name each token. Campaign detail that does not fit the existing input ceiling is marked omitted. No live provider request was made. |
| 19 December 2026 | Academic assignment review against the current local application. The register was not changed. | Evidence and MIA use the signed-in session. Request-scoped question approval is in the local application. Local Summary and Ask MIA demonstrations exist. No live URL exists. Hosted `mediaiq-dev` does not yet have the evidence schema. The academic project `mediaiq-academic` has the 37-file schema. |

Approved decisions in the register remain the authority. This history records review. It does not approve new product decisions.

## 1. Product scope

**Approved.** An authenticated marketing user uploads one campaign-performance CSV. The application validates the whole file, calculates descriptive evidence, shows that evidence and its limits, and lets MIA explain, compare, or refuse from that evidence. The Monday MVP does not display recommendations.

MIA is an included intelligence capability, not a pay-per-question feature. **Approved direction, details pending:** there is no hard monthly question cap by default. The figure of 50 questions per active subscriber per month is a forecasting illustration only (register A5). It is not a subscription entitlement. Package capability and capacity are not designed in this specification.

Guided and Advanced views may change wording. They show the same figures.

## 2. User workflow

**Approved.**

1. The user reaches the feature only after the existing AAL2 session and a verified TOTP factor.
2. The user uploads one `.csv` file. If the file has spend and no `currency` column, the user selects one three-letter currency before calculation. That selection is upload input, not a new CSV column.
3. The server parses and validates the file. An invalid file returns the defect and stops. No evidence record is stored and the model is not called.
4. A valid file is calculated in application code. The page shows the summary, the quality notes derived from that summary, channel totals, and campaign totals. Guided and Advanced show the same note text.
5. The user asks a question. The approved packet is the summary, quality notes, the question, and, when one exists, the latest validated exchange. It does not include the CSV. The packet builder adds quality notes from the saved summary. The model text uses short scope and metric codes, and short tokens for those notes. It does not include amounts. The input check is a UTF-8 byte upper bound plus a 256-byte allowance against the 3,000-unit ceiling. It is not an exact model-token count. Provider-reported usage is stored separately when a response includes it. When the full text would exceed that ceiling, campaign detail is omitted from the model text and the omission is marked. A channel that is not given metric codes is still named. The saved summary is unchanged.
6. The model returns references. The server resolves them and renders facts, verified comparisons, or a refusal. The Monday MVP does not display a recommendation.
7. A follow-up uses the same evidence record. The summary remains the source of numbers.

## 3. CSV contract and rejection rules

**Approved** (register C1–C10). Whole-file rejection. No new column. The parser package is an implementation choice. It is not a product decision.

Approved and not reopened:

- Dates use `YYYY-MM-DD` only. Other shapes are rejected.
- Required headers are `date`, `campaign`, `channel`, `spend`, `impressions`, and `clicks`. Optional headers are `conversions`, `revenue`, and `currency`.
- A header outside that list is rejected. A fully empty row is ignored. A missing required value, or a missing value in a supplied optional column, rejects the file.
- Campaign and channel values are non-empty after trimming, case-sensitive when grouped, and at most 200 characters.
- Counts are non-negative integers. Money values are non-negative dot-decimals. Currency symbols, thousands separators, and negatives are rejected.
- Repeated date, campaign, and channel rows are summed.
- The file is UTF-8, and a leading BOM is allowed.
- A currency code is three letters `A`–`Z`. A missing or invalid code in a present `currency` column rejects the file. `usd` is not a valid code under that rule.

**Approved** (register C11). These refinements supplement C1–C10. They do not weaken them.

- A value that matches `YYYY-MM-DD` must also be a real calendar date. `2026-02-31`, `2026-13-01`, and `2025-02-29` are rejected. `2024-02-29` is accepted.
- Bytes that are not valid UTF-8 are rejected. UTF-16 is not transcoded. A leading BOM is removed before the header is matched, so it is not part of the first header name.
- Headers are trimmed and matched without regard to case. Campaign and channel values are not case-folded.
- Two headers that become the same name after trim and case normalization reject the file.
- A quoted field may contain commas and line breaks. A doubled quote inside a quoted field is one quote. An unclosed quote, or a row whose field count differs from the header, rejects the file.
- A file with no accepted data rows, including a header-only file, is rejected.

A file that fails an approved rule is rejected in full. Nothing is stored and the model is not called.

## 4. Evidence storage, ownership, retention, and deletion

**Approved** (register D1–D4). The evidence owner is the authenticated user id. Store the decoded CSV text and the calculated summary, with parser and calculation versions. Do not store a second copy of normalized rows. Do not use Supabase Storage.

Keep the record until that owner deletes it. Deletion removes the text, the summary, and the latest validated exchange together, immediately and irreversibly. Do not change the authentication audit tables for this MVP. Do not write the file text, the summary, or the exchange into a log.

**Approved** (register D5). Deletion is one database transaction. The screen does not say the record was deleted before the database confirms success. Success removes the source text, summary, and latest validated exchange together. Failure leaves all three intact and shows a failure. The control label is `Delete evidence`. The confirmation is `Delete this evidence permanently? This cannot be undone.` No authentication audit row is added or changed.

Nullable business and import-version columns are not part of D1. They are not added by this specification.

Reads, questions, and deletes filter by the owner on the server. A second user receives the same not-found result as a missing record.

## 5. Calculation and currency rules

**Approved.** The application is the only calculator. Formulas are descriptive, not a proprietary score.

- Sum impressions, clicks, and, when supplied, conversions as integers. CTR is clicks divided by impressions when impressions are greater than zero. A zero denominator omits the rate. It is not stored as zero.
- Spend, and revenue when supplied, are summed only inside one currency.
- CPC, cost per conversion, and revenue per spend exist only inside one currency group, and only when the divisor is greater than zero.
- Channel totals and campaign totals use the same rules.
- The file period is the minimum and maximum accepted date. There is one period.

**Approved** (register C3, C4, C6, and C12). Counts are non-negative integers. Money values are non-negative dot-decimals. Spend and revenue are summed as exact decimals inside one currency. Binary floating point is not used for those sums. Source precision is preserved. Totals are not rounded early. `10.10` plus `0.20` is `10.30`. A money rate is never formed from more than one currency. A zero denominator omits the rate. The omitted rate is not stored or shown as zero.

**Deferred.** No fixed rate-rounding rule is approved. A six-digit rule is not adopted. Display a calculated rate only when it is exact. Omit a rate that would require rounding. Display precision can be revisited later.

**Approved** currency path (register C6):

- A valid `currency` column supplies the row code. A missing or invalid code rejects the file.
- No `currency` column means the user must select one code, because `spend` is required. Do not invent a code from symbols, place, or amounts.
- Two or more codes never produce a combined spend or revenue total, and the product does not convert them.

## 6. Structured MIA response and server resolution

**Approved** (register M1, M2, M4, and M5). The model returns structured evidence references. The server resolves them and renders factual numbers from the stored summary. Comparisons are shown only when the server checks both references, the units, and the relation. The Monday product may explain performance, compare channels and campaigns, explain a missing metric, and refuse an unsupported question. The calculated summary stays visible.

**Approved exclusion** (register M3, version 1.3). M3 remains the later direction for a labeled, evidence-linked recommendation that does not predict, assert a cause, change a budget, or execute. The Monday MVP does not display recommendations. Recommendation types and rendering are deferred.

**Governing rule.** The model never supplies an authoritative or displayable numeric value. The server renders every displayed factual number from a validated evidence reference and the stored summary. The server does not parse model prose to decide whether a numeral is trustworthy. Model-written text cannot introduce a numerical claim.

The server can enforce a fact, a comparison, and a refusal reason. It cannot prove that arbitrary prose contains no causal claim, prediction, or implied explanation. Free-form interpretation or recommendation prose is therefore not described as evidence-validated.

**Approved and enforceable now:**

| Item | Model may return | Server validates | Server renders | Dropped when |
| --- | --- | --- | --- | --- |
| Fact | `metricId`, `dimension` (`file`, `channel`, or `campaign`), `dimensionValue`, `period`, `unit`, `evidenceId`. No amount and no prose. | The tuple exists on the owned summary for that metric, dimension, period, and unit. | The server's own wording and the stored amount. | The reference does not resolve. |
| Comparison | Two fact references and `gt`, `lt`, or `eq`. No prose and no amounts. | Both references resolve, the units match, and the relation is true for the stored amounts. | The server's own comparison sentence and the two stored amounts. | Either reference fails, the units differ, or the relation is false. |
| Refusal | `reason`: `missing_metric`, `unsupported_period`, `mixed_currency`, or `external_benchmark`. No prose. | The reason matches the question and the summary. | A server-written refusal. The summary stays on screen. | The reason does not match. The item is then a validation failure, not a fabricated answer. |

A schema-invalid object, a timeout, or a provider error is a visible validation failure. No model text is shown. It does not become the latest validated exchange. A response that contains no renderable fact, comparison, or refusal is the same kind of visible failure. One failed reference does not by itself turn a supported question into a refusal. A network failure is not shown as proof that the provider never received the request. The screen says the question was not sent only when the transport error establishes that, and otherwise says the application could not confirm delivery. The category and transport stage stay off the screen.

A missing metric may be explained from the summary, including when the summary already marks it not supplied. That explanation is not a recommendation. Model-written recommendation prose is not displayed. A request for a recommendation, a prediction, a cause, a budget change, or an execution action is refused or omitted. It is not shown as a recommendation.

## 7. Follow-up context

**Approved** (register M4). Store and send only the latest validated question and the server-rendered answer. That answer is context. It is not parsed for a number to display. A new question creates a new request id even when the text matches an older question.

## 8. Provider integration boundary

**Pending owner decision** and **requires separate authorization** (register P3 and P4). No production provider or model is selected. Candidates and the selection framework are approved (A1 and A7). There is no runtime fallback provider. A provider failure shows a visible error and leaves the calculated evidence on screen.

The benchmark design, scoring, latency targets, and planning profiles are approved (A2–A6). Running the benchmark, spending money on it, creating a key, and accepting data-use terms are not approved (P1–P4).

## 9. Usage intelligence and the two ledgers

**Approved direction, details pending.** See the register section on MIA usage intelligence.

The product usage ledger records questions, status, the authenticated user, request id, and whether an allowance unit was consumed. That consumption rule is not set (O6). The Monday ledger does not require a workspace id. The AI cost ledger records each provider attempt, tokens, estimated cost, actual cost, and retries. One question is not one fixed provider cost. Neither ledger is a hard question cap.

Telemetry does not authorize training on customer data or conversations.

## 10. Idempotency and request lifecycle

**Approved direction, details pending.**

Every submission has a request id and an idempotency key scoped to the authenticated user and the request type, plus a safe payload fingerprint. The Monday product has no workspace selector, and evidence ownership is the user id. The key is not scoped to a workspace, and a missing workspace does not block upload, calculation, a question, or deletion. This does not invent a workspace architecture. A future allowance design may name a workspace, but that design is not specified here (O4, O6).

On the local assignment database, a provider dispatch also requires `public.authorize_experiment_dispatch`. The same request id, and the same question text on a new request id, cannot take a second experiment slot. The experiment allows at most three dispatch authorizations and an aggregate exposure of USD 0.01. That cap is separate from the USD 8 application budget. Unknown usage locks the experiment and does not restore the slot. On the local assignment database, the Harbor owner approved one experiment through the evidence page. Two supported questions received live answers, a revenue question was refused before a provider call, and the third dispatch was an incomplete performance summary that stopped the experiment. This control is not deployed. A later local function, `public.approve_bounded_summary_experiment(uuid)`, can approve one new evidence record for one dispatch and USD 0.00055. It does not reopen the stopped Harbor experiment. A complete summary must cover the saved channel evidence. The server refuses a response that omits those observations instead of storing it as successful. `public.approve_bounded_question_experiment(uuid)` is installed by migration `20261210143000`. It approves only the question “Which platform is delivering more clicks?” for one dispatch and USD 0.00055, and the installed function refuses when that evidence already has a locked or stopped experiment. Migration `20261210200000` prepares a replacement that can approve one open summary experiment and one open question experiment on the same evidence without reopening a locked experiment. That file is tested on disposable PostgreSQL 17 and is not applied to the assignment database.

The same key and the same fingerprint do not start a second provider call. A resubmission returns the processing status, `reconciliation_required`, the original validated result, or the recorded refusal or failure. A different fingerprint with the same key is rejected. An internal key does not prove provider-side idempotency.

Monday states are `submitted`, `validating`, `processing`, `completed`, `refused`, `failed`, `timed_out`, and `reconciliation_required`. After `validating`, Monday proceeds directly to `processing`, `refused`, or `failed`. `cancelled` is not in the Monday MVP (O10). `allowance_checked` and `quota_reserved` are reserved for a future workspace allowance architecture. Monday does not check or reserve a workspace allowance (O4).

`reconciliation_required` means a provider call may have started and execution or billing cannot be confirmed. It does not automatically lead to another provider call. An ambiguous outcome is not recorded as zero cost.

`completed` and `refused` are terminal. A completed request is not automatically reprocessed.

## 11. Monday safeguards and later operational controls

**Approved** Monday safeguards. These follow decisions the register already made. They do not wait for a quota design, and they do not create a hard question cap.

- AAL2, a verified TOTP factor, and an owner filter on upload, read, question, and delete.
- Whole-file validation and deterministic calculation before any model call. The model does not receive the CSV.
- The structured response contract, server-rendered facts, and refusal of unsupported questions.
- One provider. A provider failure leaves the calculated evidence visible. There is no second provider.
- The same user-scoped idempotency key and fingerprint do not start another provider call.
- An ambiguous provider outcome becomes `reconciliation_required`. It is not treated as zero cost and it does not automatically start another call (O3, O5).
- A clear processing state. User-facing cancellation is not in this MVP (O10).
- MIA remains an included capability. Fifty questions per subscriber is a planning illustration, not a cap (A5, O8).

**Approved direction, details pending.** These are not Monday acceptance gates until their missing details are decided. This specification does not invent those details.

| Control | What stays pending |
| --- | --- |
| Quota reservation and advanced allowance concurrency (O4) | The atomic reservation, or equivalent database control, is not specified. `quota_reserved` is not a Monday state. There is no allowance to reserve, because there is no default hard cap. |
| Allowance settlement (O6) | Which outcomes consume a question unit, and how a future hold is reconciled with provider cost, are not set. The two ledgers stay separate. |
| Token ceilings (O2) | Input, output, and follow-up context numbers are not set. |
| Duration and stale age (O3) | The numbers are not set. The ambiguous-outcome rule above is already mandatory. |
| Retry count and the safe-error list (O5) | Bounded retries of confirmed-safe failures are the direction. The count and the detailed error list are not set. Provider-side idempotency is not verified. |
| Provider pause (O7) | The failure count and pause duration are not set. Evidence staying visible is already mandatory. |
| Usage alerts (O9) | What is tracked is the direction. Thresholds and presentation are not set. Package capacity is not set. |

The Monday MVP does not make recursive model calls, unbounded tool calls, or autonomous agent loops, and it does not execute a campaign or budget change.

## 12. Authentication, isolation, and audit

**Approved.** Reuse `requireProtectedSession`. Protected actions require AAL2 and a verified TOTP factor. The proxy is only an early redirect. Workspace membership is not evidence access and is not business access. The authentication audit design is unchanged (D4). Secrets stay on the server. Logs omit the CSV, the prompt, and secrets.

## 13. Errors and an unavailable provider

**Approved.** Validation errors name the column or row defect and do not call the model. Provider, schema, and reference failures show a visible message. The calculated summary remains. A refusal is a finished answer, not an outage.

## 14. Acceptance criteria and tests

**Approved** as criteria for a later, separately authorized test pass. Repository unit tests now cover parts of parsing, exact decimal calculation, session checks, deletion confirmation, and MIA reference resolution. They do not execute every case in this list, they do not call a live provider, and they are not the benchmark. Display tests expect stored amounts and exact rates to keep their scale. An inexact rate stays omitted rather than rounded.

### Required without a live provider

- A valid file with two channels, two campaigns, and one repeated date, campaign, and channel produces the integer counts and the per-currency spend totals. Guided and Advanced show the same figures.
- A file with `USD` and `EUR` spend shows both currencies and no combined spend or revenue. Clicks may still be totaled for the file.
- Zero impressions omit CTR. Zero clicks omit CPC. The omitted rate is not stored or shown as zero. A rate that would need rounding is not displayed under a substitute rounding rule.
- These files are rejected in full, with no stored evidence and no model call: a date that is not `YYYY-MM-DD`; `2026-02-31`; a negative or decimal count; a currency symbol or thousands separator; an unknown header; two headers that match after trim and case folding; an unclosed quote; a row with the wrong field count; invalid UTF-8; a header-only file; `usd` in a present currency column.
- `10.10` plus `0.20` of spend in one currency displays `10.30`. A rate that is not exact is omitted. It is not rounded to six digits or to any other unapproved scale.
- An anonymous or AAL1 caller cannot upload, read, question, or delete.
- A second authenticated user receives the same not-found result as a missing record for read, question, and delete.
- A successful delete is shown only after the database confirms the transaction. It removes that owner's source text, summary, and latest exchange together. A failed transaction leaves all three in place and shows a failure. The control reads `Delete evidence`.
- A fixture with a model-supplied amount, an unknown metric, a wrong evidence id, and one valid reference renders only the server's wording and the stored amount for the valid reference. No numeral from the model is displayed. A schema-invalid fixture displays no model text. A recommendation fixture displays no recommendation. A wholly unresolved fixture does not replace the latest validated exchange.

### Requires a separately authorized provider

These cases are not required for the parser, calculator, authorization, or deletion tests. They wait for P1–P4 and a selected model.

- A live provider response follows the schema, and the server still renders stored amounts rather than model numbers.
- Latency is measured against the approved median of 5 seconds and p95 of 10 seconds (A4).
- The 30-case benchmark is scored by a person. This specification does not run it.

## 15. Deployment and release

**Approved** host (register O1, version 1.2): Vercel is the selected deployment target. **Deployment readiness remains pending:** confirm Vercel's request-size limit against the approved 1 MiB upload, environment-variable handling, compatibility with this Next.js application, production Supabase connectivity and authentication configuration, and the GitHub Actions workflow. **Requires separate authorization:** Vercel account configuration, environment-variable changes, a production Supabase project, database changes, GitHub changes, and deployment. No Vercel project is configured by this specification. No live deployment has been performed, and no live URL exists.

## Specification questions still open

- Rate display precision remains deferred. No rounding scale is selected.
- Recommendation types and rendering remain deferred. The Monday MVP does not display recommendations. M3 stays a later direction.
- Numeric token, duration, retry, pause, and alert thresholds (O2, O3, O5, O7, O9).
- The reservation mechanism and allowance-consumption rule (O4, O6). They are not Monday evidence scope and they are not a hard cap.
- Benchmark spend cap and permission to send live benchmark calls (P1, P2).
- Production model and provider terms (P3, P4).
- Parser package. The CSV rejection rules above do not wait on that package.
