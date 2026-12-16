# Milestone 46: Provider TLS reliability and multi-experiment approval

Date: 10 December 2026. Engineering and synthetic verification only. No provider call, no working-database migration, no new experiment, and no commit.

## 1. Executive verdict

**Engineering ready for two separate owner decisions. Not a live demonstration.**

The M45 summary request remains `provider_not_sent_tls`, delivery `not_sent`, stage `tls`. The stored row does not contain the Node or OpenSSL error code, and the dev-server log does not contain it. The exact TLS cause is not established. Certificate validation stays enabled. The adapter now records a narrower category when a future failure exposes one of the mapped codes.

Summary and Ask MIA can be approved independently on the same evidence in disposable PostgreSQL 17. The change is migration `20261210200000_purpose_aware_experiment_approval.sql`. It is not applied to port 54322. M39, M42, M43, and M45 are unchanged. Experiment `c44a0001-44a1-444a-84a1-c44a000144a1` was not created.

Production and Vercel remain **NO-GO**. Recovery remains **CONDITIONAL**.

## 2. M45 TLS failure reconstruction

| Item | Stored value |
| --- | --- |
| Evidence | `817ea33e-bb2a-4469-a16d-6c334c00d932` |
| Owner | `the signed-in owner` |
| Experiment | `6a138a66-09a6-4d24-9042-4e809e693ee0` |
| Request | `8c005825-fb02-4748-b141-79ce86f42c1f` |
| Failure category | `provider_not_sent_tls` |
| Delivery | `not_sent` |
| Stage | `tls` |
| HTTP status | none |
| Provider request id | none |
| Token usage and actual cost | null |
| Experiment | locked, dispatch 1, `unknown_usage` |

The reservation was already released. Spent is still `0.000627200000000000000000` USD. Reserved and hold are zero. This milestone did not reopen the experiment or change the row.

The classifier that handled the failure mapped every TLS-family code to the single category `provider_not_sent_tls`. That mapping is why the subtype cannot be recovered from the database.

## 3. Confirmed TLS root cause

**Not established.**

What the investigation can support:

- The application source has no custom TLS agent and no `rejectUnauthorized: false`.
- Node in this session is v24.21.0 with OpenSSL 3.5.8. Global `fetch` is the Node/undici implementation. The provider adapter uses that `fetch` and does not install a dispatcher.
- `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`, `NODE_EXTRA_CA_CERTS`, `NODE_TLS_REJECT_UNAUTHORIZED`, `SSL_CERT_FILE`, and `NODE_OPTIONS` are absent from the agent shell and are not set by name in `.env.local`. Values were not printed.
- The M45 process environment and the raw error code were not retained. No OpenAI request was made to reproduce the failure.

Missing CA certificates, an incomplete chain, hostname mismatch, expiry, protocol mismatch, interception, and a proxy failure are all still possible. None is selected as the cause.

## 4. Transport corrections

`classifyTransportFailure` still treats a TLS-family error as delivery `not_sent`, stage `tls`, and transmission not started. It now chooses a category from the error code only. It does not copy the error message.

| Code | Category |
| --- | --- |
| `CERT_HAS_EXPIRED` | `provider_not_sent_tls_expired` |
| `ERR_TLS_CERT_ALTNAME_INVALID` | `provider_not_sent_tls_hostname` |
| `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `CERT_SIGNATURE_FAILURE`, `UNABLE_TO_GET_ISSUER_CERT`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` | `provider_not_sent_tls_trust` |
| `ERR_SSL_UNSUPPORTED_PROTOCOL`, `ERR_SSL_VERSION_TOO_LOW`, `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`, `WRONG_VERSION_NUMBER` | `provider_not_sent_tls_protocol` |
| `ERR_TLS_HANDSHAKE_TIMEOUT` | `provider_not_sent_tls_handshake` |
| A TLS-family code containing `PROXY` | `provider_not_sent_tls_proxy` |
| Any other `ERR_TLS` or `CERT_` code, including the historical generic case | `provider_not_sent_tls` |

Protocol and issuer codes that previously fell through to `possibly_sent` are now `not_sent` because they occur before an HTTP request. Generic `EPROTO` stays `possibly_sent`, because that code is not specific to a handshake that definitely preceded transmission.

The screen still uses the existing sentence for every `provider_not_sent` prefix: “MIA did not send this question. No evidence answer was saved.” The category, certificate details, and stack are not shown. Ambiguous failures still use the “could not confirm” sentence. There is no automatic retry.

The prepared migration replaces `private.mia_transport_stage` so every `provider_not_sent_tls%` category maps to stage `tls`. The installed function on port 54322 still maps only the exact category `provider_not_sent_tls` to `tls`. A new suffix would be `not_sent` with stage `unknown` until that migration is applied. `private.mia_release_permitted` already treats every `provider_not_sent%` category as releasable, so the new suffixes do not weaken the ambiguous-delivery guard.

## 5. Runtime and environment requirements

The provider call remains one `fetch` to `POST https://api.openai.com/v1/responses`, model `gpt-6-luna`, timeout 30 seconds, no retry, and no fallback. Certificate and hostname checks stay at the Node default. No local CA path is hard-coded. No environment variable was added.

External connectivity was not tested and is not claimed to be fixed.

## 6. Delivery-state behavior

Unchanged on the working database: `not_sent`, `possibly_sent`, `response_received`, `completed`, and `failed_with_known_outcome`. The M45 row is still `not_sent` / `tls`. The delivery-state guard was not edited. Disposable test `npm run test:delivery-state`: 1 pass.

## 7. Multi-purpose approval architecture

The old partial unique index `mia_experiment_one_open` blocks two open experiments on the same owner and evidence. It does not by itself block a new experiment after one is locked. The installed functions do:

- Question approval returns `invalid_experiment` when any experiment on the evidence is stopped or locked, and its prepared id for evidence `d95a1de7-308d-41cc-a64d-be4de6532622` is the existing M43 id.
- Summary approval returns `already_approved` for the first experiment on the evidence when the limits match, including a locked or completed experiment.
- Dispatch rejects more than one open experiment on the evidence and, when none are open, treats a locked experiment as `unknown_usage_reconciliation_required`.

The prepared functions keep the same signatures. The caller still supplies only an evidence id or a request id. Provider, model, endpoint, question text, dispatch count, and the USD 0.00055 cap stay fixed in the function.

Each new experiment stores `purpose` as `summary` or `question`. Historical rows are not updated, so their purpose stays null. One open experiment is allowed per owner, evidence, and purpose. Untyped open experiments stay unique. A locked, completed, or stopped row is not returned as `already_approved` and is not updated.

For evidence `d95a1de7-308d-41cc-a64d-be4de6532622`, the question function inserts `c44a0001-44a1-444a-84a1-c44a000144a1` only when that id is absent. It does not update M43. Summary ids are `gen_random_uuid()`. A caller cannot choose one.

Dispatch selects the open experiment whose purpose matches the request: a null question is `summary`, and any other question text is `question`. The question experiment must carry the same permitted question. Two different open purposes are valid. Two open experiments of the same purpose are rejected.

The application budget still allows one open hold at a time. Each experiment has its own dispatch count and USD 0.00055 cap. They do not share those limits. A second dispatch waits until the first hold is closed.

## 8. Database constraints and migration proposal

| Item | Value |
| --- | --- |
| File | `supabase/migrations/20261210200000_purpose_aware_experiment_approval.sql` |
| Size | 23,342 bytes |
| SHA-256 | `4F76C511BBD30AEC82072B66CBBF5C82F4F2974701F8BD7D87A4F67A9F0DE5B9` |
| Predecessor on port 54322 | `20261210180000` |
| Applied to port 54322 | No |

Objects in the file:

- Adds nullable `private.mia_experiment.purpose` and `mia_experiment_purpose_check` (`summary`, `question`, or null).
- Drops `mia_experiment_one_open`.
- Creates `mia_experiment_one_open_purpose` and `mia_experiment_one_open_untyped`.
- Replaces `private.approve_bounded_summary_experiment(uuid)`, `private.approve_bounded_question_experiment(uuid)`, and `private.authorize_experiment_dispatch(uuid, uuid)`.
- Replaces `private.mia_transport_stage(text, text)`.

The public wrappers, their `authenticated` execute grants, function owners, `SECURITY DEFINER`, and empty `search_path` stay in place. The file grants `CREATE` and a `SET` membership only for its own `SET ROLE`, then runs `reset role` and revokes `CREATE`. It does not revoke the membership, matching the applied M44 file. It does not update existing experiment rows and contains no provider call.

Security effect: no new execute grant for `anon`, `authenticated`, or `service_role` on private functions. RLS policies are unchanged.

Data effect: none until a later session calls an approval function. Existing rows keep a null purpose.

Compatibility: locked M43 and M45 do not block a new experiment of a different purpose, and they are not reused for their own purpose. A null-purpose locked row does not count as an open summary or an open question.

Backup before any future apply: a custom-format dump of `supabase_db_MediaIQ`, database `postgres`, taken outside the repository, verified by size and SHA-256, before the file is applied. M46 did not take a new dump because it did not apply the file.

Rollback: on disposable PostgreSQL the file was applied inside a transaction and the transaction was aborted. The `purpose` column was absent afterward and `current_user` was `postgres`. Forward recovery on a database where the file has been applied is to keep the file as applied; there is no down migration. The working database does not need a rollback.

## 9. Security and role membership

`postgres` is not a superuser. It has `BYPASSRLS` and `INHERIT`. `mediaiq_evidence_owner` is `NOLOGIN`, has no bypass, and does not inherit.

Two memberships of `mediaiq_evidence_owner` for `postgres`:

- Grantor `supabase_admin`: admin true, inherit false, set false.
- Grantor `postgres`: admin false, inherit false, set true.

The second grant comes from the applied M44 migration, which grants the membership so it can `SET ROLE` and does not revoke it. `authenticated`, `anon`, `service_role`, and `mediaiq_evidence_writer` are not members of `mediaiq_evidence_owner`. No other role was found with that membership.

The application path reads the signed-in cookie, calls `currentSession()`, and uses `sessionQuery()` (`supabase.rpc`). `noteSessionOwner` checks that the id is a UUID. It does not set a JWT claim. The approval SQL functions take no owner argument and read `auth.uid()`. `src/server/mia/session-path.test.ts` passed inside `npm test`.

The membership is redundant for ordinary local administration because `postgres` already bypasses RLS and inherits `authenticated`. It is not required after a migration returns from `SET ROLE`, because each migration that needs the role grants it. It is not an application privilege path. It would matter to an operator session that assumes the membership already exists before a migration’s own `GRANT`.

This statement was not executed:

`REVOKE mediaiq_evidence_owner FROM postgres GRANTED BY postgres;`

That precise statement is the one that would remove only the M44 grant. A `REVOKE` without `GRANTED BY` can also remove the `supabase_admin` membership. Removing the membership is not required for the next live test. It is a separate decision. It is likely safe for the application and for a later migration that grants the role itself. It was not applied.

## 10. Owner isolation

On disposable PostgreSQL 17, port 55440:

- Owner B’s approval of Owner A’s evidence returned `owner_mismatch`.
- An empty JWT claim raised `28000`.
- Setting `mediaiq.evidence_owner_id` to Owner B while the JWT subject was Owner A created the experiment for Owner A.
- `anon` cannot execute the public question approval function. `authenticated` can. The private function remains security definer with an empty `search_path`.
- The existing experiment-guardrail suite also passed its owner-isolation case: 9 tests, 0 failures.

## 11. Experiment and accounting invariants

Disposable proof, not the working database:

- M39 stayed stopped at 3 dispatches. M42 stayed completed at 1. M43 stayed locked at 1. M45 stayed locked at 1.
- A new summary approval on the M45 evidence returned a different id. A new question approval on the M43 evidence returned `c44a0001-44a1-444a-84a1-c44a000144a1`.
- Repeating either approval returned `already_approved` for the same new id.
- Both purposes coexisted on the M43 evidence. The completed M42 row was not reused.
- Concurrent summary approvals produced one open summary. Concurrent question approvals produced one open question.
- A locked summary whose purpose is `summary` made dispatch return `unknown_usage_reconciliation_required` and left the row locked.
- After the first synthetic hold was closed, the question experiment reserved its own exact `0.00055` USD. The summary reservation also compared equal to `0.00055` USD. Each experiment’s dispatch count was 1.

The working database after this milestone: history 34, version `20261210180000`, 4 experiments, 15 requests, 9 usage rows, spent `0.000627200000000000000000`, reserved 0, hold 0, no `c44` row, and no `purpose` column.

## 12. Synthetic transport tests

`src/server/mia/transport-classification.test.ts` passed inside `npm test`. It covers DNS, connection refused, connect timeout, the TLS categories above, reset, header timeout, abort, HTTP 400, 401, 429, and 500, an invalid body, and an incomplete body. Not-sent cases say the question was not sent. Possibly-sent cases say delivery could not be confirmed. The response body and the test key are not copied into the result. Each HTTP status used one fetch.

No test connected to OpenAI. No real provider certificate was used.

## 13. Multi-experiment concurrency

`npm run test:multi-experiment` on PostgreSQL 17, container `mediaiq-multi-experiment-pg`, port 55440: 1 test, 1 pass. The container was removed. The test included the transaction rollback described above and the concurrent approvals. Two concurrent calls for the same purpose returned `approved` and `already_approved`, with one open row.

## 14. Mocked Summary workflow

The signed-in browser was not used. Approving through the running app would call the functions installed on port 54322 and could create a real experiment. Those functions still cannot create a second open summary beside the locked M45 experiment.

The existing mocked summary tests passed in `npm test`. `summary-document.test.ts` requires the rendered Harbor summary to say Search spend is 60 percent of file spend, Social spend is 40 percent of file spend, and Search clicks are 2 times Social clicks, and it refuses a summary that claims conversions or revenue when those metrics are absent. That is the application rendering path. It does not create an experiment and it does not call the provider.

## 15. Mocked Ask MIA workflow

The browser was not used for the same reason. The installed question function still refuses evidence that already has a locked experiment.

`ask-mia-core.test.ts` passed in `npm test`. The clicks comparison renders Search 200 compared with Social 100, and revenue, cost-per-conversion, and revenue-per-spend questions are refused. Reload behavior for an already stored answer remains covered by the existing persistence and lifecycle tests. Persistence: 1 pass. Refusal exchange: 1 pass. Reservation release: 1 pass.

## 16. Recovery assessment

**CONDITIONAL.** No restore was run. The earlier tested restore still omitted `USAGE` on `graphql` and `graphql_public`. A dump checksum does not prove those grants. A corrected restore was not re-proven here, because a vanilla PostgreSQL 17 container does not reproduce the Supabase schema grants the earlier restore missed. Nothing was restored over port 54322.

## 17. Remaining risks

- The next live summary can fail at TLS again. The new categories help only after the failure, and only when the code is one of the mapped codes. They do not repair the connection.
- Until `20261210200000` is applied, Ask MIA cannot be approved on evidence that already has M43, and a new summary is not approved beside the locked M45 experiment.
- The application still shows “The evidence was not found.” for approval results other than `approved` and `already_approved`.
- Only one budget hold can be open. The two future live requests must run one at a time.
- The `postgres` `SET ROLE` membership remains.
- Recovery is not proven.

## 18. Exact future approval requirements

Do not execute these as part of M46. They are three separate decisions.

### Apply the migration

Apply only `supabase/migrations/20261210200000_purpose_aware_experiment_approval.sql`, 23,342 bytes, SHA-256 `4F76C511BBD30AEC82072B66CBBF5C82F4F2974701F8BD7D87A4F67A9F0DE5B9`, to local container `supabase_db_MediaIQ`, database `postgres`, port 54322, after a fresh backup. Expected history before apply is 34. Expected version after apply is `20261210200000`, once. Do not update M39, M42, M43, or M45.

### Summary retest

After that apply, the signed-in owner calls `public.approve_bounded_summary_experiment` for a fresh Harbor evidence row, or for `817ea33e-bb2a-4469-a16d-6c334c00d932` if the owner explicitly accepts another experiment on that evidence. The function returns the new experiment id. The caller does not choose it. M45 experiment `6a138a66-09a6-4d24-9042-4e809e693ee0` must stay locked.

One dispatch, zero retries, 30-second timeout, 3,000 input bytes plus 256 framing bytes, 500 output tokens, maximum reservation and spend USD 0.00055, provider `openai`, model `gpt-6-luna`, `POST https://api.openai.com/v1/responses`.

### Ask MIA test

After the same apply, the signed-in owner calls `public.approve_bounded_question_experiment` with evidence `d95a1de7-308d-41cc-a64d-be4de6532622`. The prepared id is `c44a0001-44a1-444a-84a1-c44a000144a1`. The question is exactly “Which platform is delivering more clicks?”. M43 stays locked. The same provider limits apply. This call was not made.

## Tests

| Check | Result |
| --- | --- |
| `npm test` | 305 tests, 304 pass, 1 skip, 0 fail. The skip is the role-transition case that runs under `npm run test:role-transition`. |
| `npm run test:role-transition` | 6 pass |
| `npm run test:delivery-state` | 1 pass |
| `npm run test:multi-experiment` | 1 pass |
| `node scripts/summary-experiment-database.mjs` | 1 pass |
| `npm run test:experiment-guardrail` | 9 pass |
| `npm run test:persistence` | 1 pass |
| `npm run test:reservation-release` | 1 pass |
| `npm run test:refusal-exchange` | 1 pass |
| `npm run lint` | pass |
| `npx tsc --noEmit` | pass |
| Isolated `next build` | pass, Next.js 16.4.6, dist `.next-m46-verify`, then removed. `tsconfig.json` and `next-env.d.ts` were restored. |

No live provider call was made.
