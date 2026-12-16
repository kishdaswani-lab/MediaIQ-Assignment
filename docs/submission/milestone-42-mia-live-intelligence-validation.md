# Milestone 42: MIA live intelligence product validation

**Status: MIGRATION APPLIED — AI SUMMARY LIVE REQUEST CONSUMED AND STORED — PRODUCT SUMMARY FAIL — ASK MIA NOT DISPATCHED — PRODUCTION NO-GO — RECOVERY CONDITIONAL**

This record does not change the Milestone 39, 40, or 41 findings. The stopped Harbor experiment and the original Harbor evidence remain as those milestones recorded them.

## Baseline

Before the migration, local `supabase_db_MediaIQ` was database `postgres`, user `postgres`, PostgreSQL 17.12, host port 54322. History was 31. `public.approve_bounded_summary_experiment(uuid)` was absent. One experiment existed: `a39e0001-39e0-49e0-89e0-000000000039`, stopped, 3 of 3, cap USD 0.01, stop reason `request_failed`. Global USD spent was `0.000565100000000000000000`. Reserved and hold were zero. Evidence count was 2, request count 12, usage count 6.

The original Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` was 142 bytes, MD5 `6b0666e6cf108e3520ec05b4a9e32680`. Its summary request `031c41e7-5e36-4e16-9f08-b906178bd50d` remained `failed` / `incomplete_response` with empty rendered text.

Stored rates were USD 0.10 uncached input and USD 0.50 output per million tokens, with ceilings of 3,000 input bytes and 500 output tokens. The enforced reservation is `(3000 × 0.10 + 500 × 0.50) / 1,000,000 = USD 0.00055`.

## Migration

The authorized file is `supabase/migrations/20261210010000_approve_bounded_summary_experiment.sql`, 4,746 bytes, SHA-256 `08CED3BA5A436E913FE31A2C51F18DDCACE74A718300517EF5B3A89838706FA1`.

The apply script is `a local temporary file (m42-apply.sql)`, 13,411 bytes, SHA-256 `EEAA0158566A955E6D8802694EB995C44E4AEE3D9E7D57B870A41957E7AF5582`. Its embedded SQL matched the repository file byte for byte, including the evidence-row `FOR UPDATE`. The script was not modified after authorization and was executed once. It committed.

After application:

- History is 32. Version `20261210010000` is recorded once as `approve_bounded_summary_experiment`.
- Both functions are owned by `mediaiq_evidence_owner`, are `SECURITY DEFINER`, and use `search_path=""`.
- `authenticated` can execute only the public function. `anon`, `service_role`, `mediaiq_evidence_writer`, and callers of the private function cannot.
- `CREATE` on `public` and `private` is not held by `mediaiq_evidence_owner`. Postgres cannot use or set that role.
- The partial unique index `mia_experiment_one_open` is unchanged.
- The migration created no experiment, reservation, or usage row. Historical counts and the USD balance were unchanged at commit.

The pre-migration backup remains `a local recovery copy (m42-before.dump)`, 784,279 bytes, SHA-256 `9BE5C8F474FE0A3AE3A052056EE27D4082FCB15219BE076897C88319002F62D5`. Globals are `m42-globals.sql`, 11,455 bytes, SHA-256 `0EC00176750793FB47DC58D3C72850D66B34395A7F21C530261E3175A9CC8F59`. Recovery stays **CONDITIONAL** because `pg_dump` omits the platform `USAGE` grants on `graphql` and `graphql_public`. No restore was repeated and no speculative grant was applied.

## Approval behaviour

The public function takes only an evidence id. Provider, model, endpoint, one dispatch, and USD 0.00055 are constants. It refuses a missing session, a missing evidence row, a different owner, and the historical Harbor evidence id. A second call for evidence that already has a matching experiment returns `already_approved` and does not insert another row. The evidence row is locked with `FOR UPDATE` before that decision.

Disposable PostgreSQL 17 on `127.0.0.1:55439` showed two concurrent calls returning `approved` and `already_approved` for one row. `npm run test:summary-experiment` on port 55438 passed the owner, historical-evidence, one-dispatch, and USD 0.00055 checks. Those runs did not use port 54322 or ports 54329–54334.

## Test 1: AI Summary

The signed-in owner `the signed-in owner` uploaded the exact 142-byte Harbor CSV through `http://localhost:3000/upload`.

| Item | Value |
|---|---|
| New evidence | `d95a1de7-308d-41cc-a64d-be4de6532622` |
| Owner | `the signed-in owner` |
| Source | 142 bytes, MD5 `6b0666e6cf108e3520ec05b4a9e32680` |
| Period | 2026-03-01 through 2026-03-02 |
| File spend | USD 20.00 |
| File clicks | 300 |
| Search | USD 12.00, 200 clicks, 1,000 impressions |
| Social | USD 8.00, 100 clicks, 500 impressions |
| Conversions and revenue | absent |
| File CPC | omitted, `not_exact` |

The original evidence and its failed summary were not changed.

The same session clicked **Approve summary experiment**. The application created experiment `8231bbf4-635d-4da7-9cca-76ad220fce35`: status `approved`, provider `openai`, model `gpt-6-luna`, endpoint `https://api.openai.com/v1/responses`, maximum one dispatch, cap USD 0.00055, dispatch count 0. No reservation was open. The stopped experiment was still 3 of 3.

One click of **Generate AI Summary** ran. The request was not repeated.

| Item | Value |
|---|---|
| Request | `ed94de84-9dd0-49b9-81fa-1890adf44174` |
| Provider request | `req_7ed9e82cf1f34879bee85f2514c72c86` |
| HTTP status | 200 |
| Provider and model | openai, gpt-6-luna |
| Input / cached / output tokens | 401 / 0 / 44 |
| Actual USD | `0.000062100000000000000000` |
| PHP from stored rates | `0.00437184` |
| Outcome | completed, billing `reported` |
| Experiment after | `completed`, dispatch 1 of 1, `dispatch_limit` |
| Reserved at dispatch | USD 0.00055, later released |
| Global USD spent after | `0.000627200000000000000000` |
| Reserved and hold after | zero |

The stored PHP rates are 7.04 uncached input and 35.20 output per million tokens. `401 × 7.04 / 1,000,000 + 44 × 35.20 / 1,000,000 = 0.00437184`, which is the change in `php_spent`.

Rendered text, reloaded from the evidence page:

> Observed. Spend for the file in USD was $20.00 USD. Reading. Harbor is named in the evidence. Limits. Conversions were not in the saved file. Cost per conversion is not available from this evidence. Revenue was not in the saved file. Revenue and revenue per spend are not available from this evidence.

The overview panel shows that text. The channel, campaign, and conversion panels say: “This panel has no validated narrative in the shared summary.” No question was saved. The latest-exchange section remains empty.

### Summary scorecard

| Dimension | Result |
|---|---|
| Completeness | Fail. One file-spend sentence. No channel observations and no Search-versus-Social comparison. |
| Accuracy | Pass for the single shown figure, USD 20.00. |
| Comparison | Fail. No comparison was produced. |
| Interpretation | Fail. “Harbor is named in the evidence” names the campaign and does not say anything about the campaign. |
| Limitations | Pass. Missing conversions and revenue are explicit. |
| Integrity | Pass. No invented figure, recommendation, or causal claim was shown. |
| Persistence | Pass. The text reloaded through the evidence page. |
| User value | Fail. A campaign owner does not get a useful summary. |

**Test 1 verdict: FAIL as a product summary.** The provider call and the application path succeeded. The content is not a useful intelligence result. The authorized request is consumed. It was not retried.

## Test 2: Ask MIA

Clicks are available by channel: Search 200 and Social 100. The prepared question is:

`Which platform is delivering more clicks?`

No Ask MIA provider request was made. The completed summary experiment has used its only dispatch. `authorize_experiment_dispatch` treats a completed experiment with no active row as `experiment_stopped`. `approve_bounded_summary_experiment` sees the existing row and returns `already_approved` instead of creating a second experiment. A comparative request therefore cannot be sent on this evidence until the owner authorizes a separate experiment that does not alter `8231bbf4-635d-4da7-9cca-76ad220fce35` or the stopped M39 experiment.

Synthetic coverage for the comparison is in `src/server/mia/ask-mia-core.test.ts` and `src/server/mia/selection.test.ts`. Those tests do not call a provider. They select Search and Social clicks, reject a reversed comparison, and keep an unsupported question local.

**Test 2 verdict: NOT RUN.** This is not a product pass and not a product fail of a live answer.

### Separate approval required before any Ask MIA call

- Question: `Which platform is delivering more clicks?`
- Evidence: `d95a1de7-308d-41cc-a64d-be4de6532622`
- Owner: `the signed-in owner`
- Experiment: a new id, not `8231bbf4-635d-4da7-9cca-76ad220fce35` and not `a39e0001-39e0-49e0-89e0-000000000039`
- Provider and model: openai, `gpt-6-luna`
- Endpoint: `POST https://api.openai.com/v1/responses`
- Input ceiling: 3,000 bytes plus 256 framing bytes
- Output ceiling: 500 tokens
- Timeout: 30 seconds
- Retry policy: none
- Requests: one
- Reservation and cap, from the stored rates: USD 0.00055
- The current approval function cannot create that second experiment. Authorizing the spend also requires authorizing a new experiment row.

## Tests

| Suite | Result |
|---|---|
| `npm test` | 296 tests, 295 pass, 0 fail, 1 skipped |
| Skipped unit test | “restores the schema owner only when the runner follows reset role.” The message says to run `npm run test:role-transition`. The skip is not a pass. |
| `npm run test:role-transition` | 6 pass, 0 skip |
| `npm run test:persistence` | 1 pass |
| `npm run test:reservation-release` | 1 pass |
| `npm run test:refusal-exchange` | 1 pass |
| `npm run test:experiment-guardrail` | 9 pass |
| `npm run test:harbor-experiment` | 1 pass |
| `npm run test:summary-experiment` | 1 pass |
| `npm run lint` | exit 0 |
| `npx tsc --noEmit` | exit 0 |
| Production build | exit 0, isolated output directory removed, `tsconfig.json` restored |

No synthetic test called a provider.

## Viability

The application can upload evidence, calculate it, approve one bounded summary experiment, call the provider once, validate a small response, store it, and reload it. The live summary does not explain the campaign. Ask MIA comparative intelligence was not demonstrated with a live request. The two core capabilities have not both been shown to be useful. Production and Vercel remain **NO-GO**.
