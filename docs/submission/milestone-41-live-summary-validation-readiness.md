# Milestone 41: Live AI Summary validation readiness

**Status: READINESS PASS — LIVE EXPERIMENT NOT AUTHORIZED — EXISTING HARBOR SUMMARY CANNOT BE REDISPATCHED — PRODUCTION NO-GO — RECOVERY CONDITIONAL**

This milestone did not call a provider, did not create an experiment, and did not reserve or spend funds. Milestone 39 and Milestone 40 historical results are unchanged.

## 1. M40 verification

The current code matches the Milestone 40 design, with two tightenings made during this review.

Ask MIA and AI Summary still share `dispatchValidatedRequest`. The summary action is `generateMiaSummaryAction`: the signed-in session reads that owner’s evidence, `ensurePerformanceSummary` opens the one summary row, and a provider call happens only when that row is `validating`. The question is null. The packet is the calculated summary, quality notes, and no CSV. The summary request uses schema `mia_evidence_summary`, model `gpt-6-luna`, `POST https://api.openai.com/v1/responses`, `store: false`, reasoning effort `none`, no retry, a 30-second timeout, a 3,000-byte input ceiling plus 256 framing bytes, and `max_output_tokens` 500.

`composePerformanceSummary` resolves observation codes with `resolveFact`, checks comparisons with `verifyComparison`, renders every figure on the server, and returns no document when a code, relation, reading, or limit is unsupported. File-level conversion and revenue absences are added from the saved quality notes. An incomplete provider status stores no narrative. A summary does not replace the latest question exchange.

Two gaps in the Milestone 40 reading rule were closed here. A digit-free sentence that named no saved channel or campaign, such as “The channels show strong performance overall.”, was accepted. The reading must now include a saved channel or campaign name when one exists. The instruction example `h\tSearch\ti` did not show the unit used on evidence lines. It now shows `h\tSearch\ti:count`. The instruction also tells the model to echo at most eight codes, including file spend and each channel spend, and to use at most one comparison. The server still allows up to 16 observations and four comparisons; the shorter instruction is guidance, not a weaker check.

No provider, model, endpoint, retry, credential, ceiling, or spending limit changed. No migration was added.

## 2. Summary quality

The schema can produce a useful Harbor narrative. The server writes the figures. A supported comparison states which channel spend is greater. The reading can add one campaign-specific interpretation, such as “Search recorded more of the recorded spend than Social.” Limits state that conversions and revenue were not in the file. Observations and the reading are labeled separately.

What it cannot do is also bounded. The reading cannot contain a number, a currency symbol, a cause, a recommendation, a forecast, or a benchmark. One sentence cannot replace the figure list. Campaign rows that the input fitter omits are marked in the packet and are absent from the model text. A response that passes the schema can still be thin if the model returns only one observation; the evaluation below scores that as a product failure even though the application correctly refuses to invent the missing sentences. Cross-currency spend is rejected rather than converted. That is the approved rule.

The one-sentence reading is sufficient for this MVP. A longer essay would spend the output budget and would make unsupported prose easier to hide. The name requirement is the safe improvement. Factual checks were not loosened.

## 3. Output ceiling

The ceiling stays 500 tokens. It was not increased.

ASCII JSON cannot contain more tokens than bytes, because each token contains at least one character. Measured UTF-8 sizes:

| Case | Result |
| --- | --- |
| Harbor summary request body | 1,826 bytes. Plus 256 framing bytes, this is inside the 3,000-byte input ceiling. |
| Harbor available facts | 18. The schema accepts 16. |
| Curated Harbor summary: seven observations, one Search-versus-Social comparison, one reading, both limits | 325 bytes. This cannot reach 500 tokens. |
| All Harbor observations capped at 16, plus that comparison | 508 bytes. A one-byte-per-token tokenizer could exceed 500 tokens. |
| Six short channel names, capped observations, no comparison | 426 bytes. |
| Twelve short channel names, 16 observations | 461 bytes. |
| Schema maximum: 16 long codes, four long comparisons, a 240-character reading, two limits | 2,446 bytes. This would be truncated. |

`readProviderResponse` drops output when provider status is `incomplete`, including a body that also contains text. HTTP 200 is not success. Missing fields, more than 16 observations, a relation outside `gt`/`lt`/`eq`, an unknown code, a causal reading, and a limit name other than `conversions` or `revenue` are rejected.

**The 500-token ceiling is conditionally sufficient.** It is sufficient for the curated Harbor summary and for the short multi-channel cases measured above. It is not sufficient for a maximum-size schema payload, and a full 16-fact Harbor echo plus one comparison sits 8 bytes over the worst-case token bound. The instruction now asks for at most eight observations and one comparison so the expected live response stays in the 325-byte region. No ceiling change is proposed.

## 4. Evaluation framework

Apply this sheet to a captured live summary. A provider HTTP success does not pass any section.

### A. Completeness

- Pass: the narrative states file spend, at least one channel spend, and that conversions and revenue are absent.
- Conditional: file spend is present and one of the channel or absence statements is missing.
- Fail: the page shows a success state without file spend, or it hides the absences.

### B. Numerical accuracy

- Pass: every shown amount matches the saved summary, currencies stay separate, and zero is not used for an absent metric.
- Fail: any displayed amount differs from the saved summary, a model amount is shown, or an absent metric is shown as zero.

### C. Analytical usefulness

- Pass: the reading names a saved channel or campaign and states a pattern that the comparison or the figures support.
- Conditional: the figures are correct and the reading only restates one figure.
- Fail: the reading could describe another campaign, or it adds a recommendation, cause, forecast, or benchmark.

### D. Evidence integrity

- Pass: every observation resolves, every comparison is supported, and the model did not supply the displayed measurements.
- Fail: an unsupported comparison, unknown channel, or unresolved code is shown as a summary.

### E. Reliability

- Pass: provider status is `completed`, server claim checks accept the document, the document is stored, and a reload shows the same narrative. The previous Search exchange is unchanged.
- Fail: status is `incomplete` or the body is partial, validation fails, the save fails, or a failure replaces the Search exchange.

Overall live result:

- Pass only when every section is Pass.
- Conditional when no section is Fail and at least one section is Conditional.
- Fail when any section is Fail, or when the only evidence is HTTP 200.

## 5. Verified evidence

Read-only query of `private.campaign_evidence` `287359bb-62c6-445b-af8b-4e0c0e6e9301` on the local assignment database. The row was not modified.

| Fact | Stored value |
| --- | --- |
| Owner | `the signed-in owner` |
| Source | 142 bytes, MD5 `6b0666e6cf108e3520ec05b4a9e32680`, which is the Harbor CSV with a trailing newline |
| Period | 2026-03-01 through 2026-03-02 |
| Parser / calculation | `monday-csv-1` / `campaign-descriptive-1` |
| Currency source | column |
| File | 1,500 impressions, 300 clicks, CTR exact `0.2`, USD spend `20.00`, file CPC omitted `not_exact` |
| Search | USD `12.00`, 1,000 impressions, 200 clicks, CTR exact `0.2`, CPC exact `0.06` |
| Social | USD `8.00`, 500 impressions, 100 clicks, CTR exact `0.2`, CPC exact `0.08` |
| Campaign | Harbor |
| Conversions | absent |
| Revenue | absent |
| Latest question | `What is the spend for Search?` |
| Summary request | `performance_summary`, state `failed`, `incomplete_response`, rendered text empty |

Experiment `a39e0001-39e0-49e0-89e0-000000000039` is `stopped`, `request_failed`, dispatch count 3 of 3, cap USD 0.01. Budget rates on `private.mia_test_budget` are USD 0.10 uncached input, USD 0.01 cached input, and USD 0.50 output per million tokens. Input ceiling 3,000. Output ceiling 500. Reserved and hold are 0. USD spent is `0.000565100000000000000000`. PHP spent is `0.03978304000000000000`.

Harbor is representative of a small two-channel file with exact spend and absent conversions and revenue. It cannot prove a many-campaign file, mixed currencies, or a live model’s willingness to follow the new schema. The existing Harbor evidence also cannot be the dispatch target: one summary row is allowed per evidence, that row is already `failed`, and `generateMiaSummaryAction` dispatches only a `validating` row. Clicking Generate AI Summary on this evidence returns the old failure and does not call the provider.

## 6. Proposed experiment

This proposal is not approved. Do not create it, upload the file, or click Generate AI Summary under this milestone.

Use a new evidence row, not the historical Harbor row. The signed-in Harbor owner uploads the same 142-byte CSV through the evidence form. That creates a new evidence id and a new `validating` summary row. Then a new approval function, modeled on `public.approve_harbor_experiment()` but bound to that new evidence id and a new experiment id, may be added by a later owner-approved migration. The current approval function returns `already_approved` for the stopped experiment and does not reset it. Direct SQL is not the approval path.

Suggested constants, for a later decision:

| Parameter | Proposed value |
| --- | --- |
| Experiment id | A new id. Do not reuse `a39e0001-39e0-49e0-89e0-000000000039`. |
| Owner | The signed-in Harbor owner, `the signed-in owner`, only if that person approves. |
| Evidence | The new upload of the same Harbor CSV. Not `287359bb-62c6-445b-af8b-4e0c0e6e9301`. |
| User action | One click of Generate AI Summary. No Ask MIA question in the same experiment. |
| Schema | `mia_evidence_summary` |
| Provider / model | `openai` / `gpt-6-luna` |
| Endpoint | `POST https://api.openai.com/v1/responses` |
| Requests | 1 |
| Retry | none |
| Input ceiling | 3,000 bytes plus 256 framing bytes |
| Output ceiling | 500 tokens |
| Timeout | 30,000 ms |
| Reservation | `(3000 * 0.10 + 500 * 0.50) / 1000000 = 0.00055` USD. This is the value `authorize_experiment_dispatch` calculates from the stored rates and ceilings. |
| Experiment cap | USD 0.00055 |
| Global budgets | unchanged: USD 8 and PHP 500 |

The equality check is `actual + open + proposed > max`. A cap of 0.00055 admits one reservation of 0.00055 when nothing is open and nothing has been spent on that new experiment. It does not admit a second call. The measured 1,826-byte request is not the amount reserved. The function reserves the ceiling.

Stop conditions already in the database: a stopped, locked, expired, completed, or proposed experiment is not dispatched; a second slot or a repeated summary identity is refused; unknown billing locks the experiment; actual cost above the reservation stops it; outcome `failed`, `timed_out`, `reconciliation_required`, or `refused` stops it with `request_failed`. An incomplete summary is `failed`. A claim-validation rejection is `refused`. Either one ends this one-request experiment. Do not click again.

Capture, without the API key: local request id, provider request id, HTTP status, provider status, input and output token counts, cached input tokens, actual USD, reservation release, rendered text or the failure sentence, reload of that same text, experiment status, and confirmation that the historical Harbor exchange and failed summary row are unchanged.

Retention: keep the new evidence and its summary row if a later review needs them. Do not delete the original Harbor evidence. Do not spend a second request to replace a failure.

## 7. Accounting and authorization

The stopped experiment cannot authorize another dispatch. `authorize_experiment_dispatch` returns `experiment_stopped` when a stopped row is the only row for that owner and evidence. The Harbor approval function does not insert a second experiment when that id already exists.

A new experiment still requires the session owner, an evidence row owned by that session, and an approval function that inserts fixed limits. The application does not approve by direct SQL. Dispatch authorization runs before `client.respond`. The client is one fetch. Tests on disposable PostgreSQL 17, host port 55436, confirm a fourth dispatch is rejected, unknown and failed usage stay consumed and stopped, spend above the reservation is not clamped, the USD cap uses experiment spend and open reservations, owners are isolated, and two concurrent callers cannot take the same remaining slot twice.

`npm run test:experiment-guardrail`: 9 pass, 0 fail, 0 skipped.

`npm run test:role-transition`: 6 pass, 0 fail, 0 skipped. The ordinary `npm test` skip of the same case is not a pass.

## 8. Recovery

The Milestone 39 condition remains **CONDITIONAL**. `graphql` and `graphql_public` `USAGE` grants are omitted by `pg_dump`. They are created by the Supabase image, including `grant_pg_graphql_access`, and they are not MediaIQ evidence privileges. Neither schema holds an application table. A restore can bring back evidence tables while leaving those platform grants absent. The image recreates the grants on a fresh stack. A custom restore does not, unless a reviewed grant is applied afterward.

Moving recovery to Pass needs a repeated restore on an unprotected disposable database, then a read-only ACL comparison that shows `graphql` and `graphql_public` `USAGE` for `anon`, `authenticated`, and `service_role` match the source, and that `private` and `public` grants still match. That rehearsal was not run here. No grant was applied. The recovery database was not modified.

## 9. Risks

- The live model may ignore the eight-observation instruction and emit a 508-byte echo that the provider truncates. The application will reject it and the one-request experiment will stop.
- A valid but thin summary can pass the server and still fail section C of the evaluation.
- The historical Harbor button looks available and will not perform this test.
- No live summary has succeeded under the compact schema.

## 10. Tests and spend

`npm test`: 293 tests, 292 pass, 0 fail, 1 skipped. The skip is `restores the schema owner only when the runner follows reset role`. It says to run `npm run test:role-transition`, which passed separately with 6 tests and 0 skips.

`npm run lint`: exit 0.

`npx tsc --noEmit`: exit 0.

Provider requests: 0. Additional USD: 0. Additional PHP: 0. The read-only Harbor query did not change spent balances.

## 11. Verdict

**PASS** for this readiness milestone.

Present the section 6 experiment for a separate owner decision. Do not run it as part of this milestone. Do not configure Vercel. A live summary is ready to be proposed only as that one-request test on a new upload of the same file. It is not ready to be clicked on the existing Harbor evidence.
