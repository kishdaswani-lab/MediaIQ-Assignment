# Milestone 51.3: Live Summary Contract Validation

The signed-in owner approved one new Summary experiment. The provider was not called. The existing refused Summary request still occupies the only Summary slot for this evidence, and the evidence page does not offer Generate AI Summary.

**Result: BLOCKED before dispatch.**

## 1. Preflight

The accepted preflight used evidence `80567983-9cd9-4716-b4e1-454985f19d74`, owner `the signed-in owner`. The file is the Harbor fixture: 142 bytes, MD5 `6b0666e6cf108e3520ec05b4a9e32680`, SHA-256 `1FA616E126986498A41522DA1183F15CEAD7E3C83C7348DF8DB043B4F00A0554`. Totals are USD 20, 1,500 impressions, and 300 clicks. Search is USD 12 / 1,000 / 200. Social is USD 8 / 500 / 100. Conversions and revenue are absent.

No second copy was uploaded. Migration history remained 35 with no pending migration. USD spent before approval was `0.000738400000000000000000`. Reserved and hold amounts were zero.

The local server process remained `4468`, started with `NODE_USE_SYSTEM_CA=1`, `NODE_TLS_REJECT_UNAUTHORIZED` unset, and `NODE_OPTIONS` unset.

## 2. Experiment approval

The signed-in owner `the signed-in owner` opened `http://localhost:3000/evidence/80567983-9cd9-4716-b4e1-454985f19d74` and clicked **Approve summary experiment** once. The page reported “Summary experiment approved.”

| Field | New experiment | Consumed M51 experiment |
| --- | --- | --- |
| ID | `94ee254e-6a6f-4744-bdbd-7edef500e984` | `6766c87f-07ca-4b0b-8bcb-f5f4d65d5016` |
| Purpose | `summary` | `summary` |
| Status | `approved` | `stopped` |
| Dispatches | 0 of 1 | 1 of 1 |
| Cost ceiling | USD 0.00055 | USD 0.00055 |
| Provider | `openai` | `openai` |
| Model | `gpt-6-luna` | `gpt-6-luna` |
| Endpoint | `https://api.openai.com/v1/responses` | `https://api.openai.com/v1/responses` |
| Stop reason | null | `request_failed` |

The consumed experiment was not reused. It is the only other experiment on this evidence. No other experiment is open. No question experiment was approved.

Immediately before the dispatch attempt, USD reserved was `0`, USD hold was `0`, and PHP reserved and hold were `0`. The only Summary request on this evidence was still `4852aa22-bfb4-49ed-8bbb-a487e6be8f66`.

## 3. Why dispatch did not happen

`private.mia_request` allows one `performance_summary` row per evidence through `mia_request_one_summary_per_evidence_idx`. `private.open_mia_request` finds that row and returns it unchanged when the fingerprint matches. The stored row is `refused`.

The evidence page loads that request through `initializeMiaSummaryAction`. `presentSummary` classifies a refused request as `refused`. Generate AI Summary is rendered only for `initializing`, `initialization_failed`, or `awaiting_provider` while the state is `validating`. The button was not on the page.

`generateMiaSummaryAction` calls the provider only when the opened request state is `validating`. Opening this evidence again returns the refused request, so that action would not send a provider request even if it were invoked.

No retry, direct provider call, request deletion, or historical-row edit was used. Ask MIA was not clicked.

## 4. Provider request

Not sent.

There is no new request ID, provider request ID, HTTP status, delivery state, token count, model reading, or rendered Summary from this milestone. The development server log shows the evidence page load and no call to the provider.

The historical refusal remains: “That response could not be checked against the saved evidence.” Its `failure_category` is still null. Its usage is still 417 input tokens, 139 output tokens, and actual cost USD 0.0001112.

## 5. Product acceptance

Not met. The redesigned one-reading contract was not exercised against a live response. Reload still shows the earlier Summary refusal.

## 6. Accounting

Unchanged by this milestone. USD spent remains `0.000738400000000000000000`. Reserved and hold amounts remain zero. The new experiment has consumed no dispatch and holds no reservation. No reconciliation was required. No ambiguous reservation was created.

## 7. Tests

No application code changed, and the live request was not sent. The regression suite was not run again for this blocked dispatch. The last full run, from the contract change, was 311 tests, 310 pass, 0 fail, and 1 skipped, with the role-transition script, persistence, reservation, delivery-state, and experiment-guardrail scripts passing.

## 8. M52 readiness

**Not ready.** A live accepted Summary has not been saved. Comparative Ask MIA was not started.

The approved experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` remains approved with zero dispatches. It must not be dispatched by a script, a direct provider call, or a change to the historical refused request.
