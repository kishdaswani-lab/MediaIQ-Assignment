# Milestone 44: Ask MIA transport reliability

Date: 10 December 2026. No live provider request was made. Nothing was committed, pushed, or deployed. The delivery-state migration was applied once to the local database on 10 December 2026. The execution record is at the end of this file.

## 1. Executive verdict

**CONDITIONAL PASS for engineering readiness. NOT a live demonstration. A future live Ask MIA test is not yet authorized.**

The M43 request can be reconstructed through the application catch that recorded it. The stored evidence does not establish whether the provider received the request, and it does not establish a DNS, TLS, connection, or sandbox root cause. The application now classifies later transport errors by observable stage, keeps an ambiguous outcome from being treated as “not sent,” and maps those categories to safe sentences. The signed-in application path does not use the M43 superuser session. Exact decimal comparison is covered by tests. Dispatch remains one-shot in the existing guards.

`20261210180000` is now applied once on the local database. An ambiguous hold can no longer be released there. A new live request is still not authorized. Recovery of the database remains conditional. Production and Vercel remain **NO-GO**.

## 2. M43 failure reconstruction

Evidence `d95a1de7-308d-41cc-a64d-be4de6532622`, owner `the signed-in owner`, experiment `c43a0001-43a1-443a-83a1-c43a000143a1`, request `2701acd9-5741-4a49-9818-3ac164058a42`.

What the records and the earlier execution establish:

1. The browser click was not the dispatch. Auto-review blocked that UI action.
2. `mediaiq_evidence_writer` cannot execute `public.read_campaign_evidence` (SQLSTATE 42501). That denial is an existing restriction. It is not a reason to grant the writer those functions.
3. The one dispatch was an operator script. It connected as local `postgres`, set `request.jwt.claim.sub` to the approved owner, and called the application open and dispatch functions. That path is not in `actions.ts`, `service.ts`, or `session-query.ts`.
4. The script finished in about 2.8 seconds. That is shorter than the 30-second abort, so the failure was not the application timeout.
5. `executeProviderRequest` caught a fetch error that was not `AbortError`. The code then in force stored transport `network` and failure category `provider_unreachable`, with `http_response_received` false.
6. The error object was not stored. There is no saved error code, DNS result, TLS alert, socket state, or byte count.
7. The database row is still `failed` / `provider_unreachable` / `network`, with no HTTP status, no provider request id, null tokens, unknown billing, and null actual cost.
8. The experiment is still `locked`, dispatch count 1, stop reason `unknown_usage`.
9. A later `reconcile_unknown_reservation` call, reason `owner_authorized_unknown_billing_release`, released the USD 0.00055 hold. Spent did not change. Reserved and hold are zero. That release assumed no usage. The stored transport evidence does not prove that assumption.

The signed-in page reload showed no saved question. No answer text was stored. The request was not retried in M44.

## 3. What is known and unknown about delivery

| Question | Result |
| --- | --- |
| Did the application attempt one fetch? | Yes. One dispatch is recorded. |
| Was an HTTP response stored? | No. |
| Was a provider request id stored? | No. |
| Did the 30-second timeout fire? | No. The script ended in about 2.8 seconds. |
| Did DNS fail? | Unknown. The error code was not kept. |
| Was a TCP connection opened? | Unknown. |
| Did TLS complete? | Unknown. |
| Were request bytes transmitted? | Unknown. |
| Could the provider have received the request? | Yes. The evidence does not rule it out. |

Delivery state for this historical request, under the M44 model: **`possibly_sent`**. The stored category was not rewritten. A later reader of the old category must not treat `provider_unreachable` as proof of non-delivery. The screen copy for that category now says MIA could not confirm whether the provider received the question.

## 4. Root cause

**Not established.**

The only proven failure point is the fetch catch in `executeProviderRequest`. The previous classifier turned every non-abort fetch error into `provider_unreachable` and discarded the error code. That loss of information is an application defect, and it is corrected for later requests. It does not identify why that particular fetch failed. Inventing DNS, a certificate error, or a sandbox block would go beyond the evidence.

## 5. Transport classification

`classifyTransportFailure` reads `error.code`, `error.name`, and the same fields on `cause`, up to five levels. It does not copy `error.message`.

| Observable condition | Delivery | Stage | Failure category | Connection | Transmission |
| --- | --- | --- | --- | --- | --- |
| `ENOTFOUND`, `EAI_AGAIN`, `ENODATA` | `not_sent` | `dns` | `provider_not_sent_dns` | false | not started |
| `ECONNREFUSED` | `not_sent` | `connection_refused` | `provider_not_sent_refused` | false | not started |
| `UND_ERR_CONNECT_TIMEOUT` | `not_sent` | `connection_timeout` | `provider_not_sent_connect_timeout` | false | not started |
| TLS or certificate codes | `not_sent` | `tls` | `provider_not_sent_tls` | unknown | not started |
| `AbortError` | `possibly_sent` | `response_timeout` | `provider_delivery_unknown_timeout` | unknown | unknown |
| `ECONNRESET`, `EPIPE`, `ECONNABORTED`, `UND_ERR_SOCKET` | `possibly_sent` | `connection_reset` | `provider_delivery_unknown_reset` | unknown | unknown |
| Header or body timeout codes | `possibly_sent` | `response_timeout` | `provider_delivery_unknown_timeout` | unknown | unknown |
| Any other fetch error, including the M43 shape | `possibly_sent` | `unknown` | `provider_delivery_unknown` | unknown | unknown |
| HTTP status outside 2xx | `failed_with_known_outcome` | `http_error` | existing rejection category | response received | completed |
| Unusable or incomplete body | `failed_with_known_outcome` | `invalid_body` or incomplete | existing validation category | response received | completed |
| Validated usage | `completed` | accepted path | none | response received | completed |
| Response without usable usage | `response_received` | `usage_unavailable` | unknown billing | response received | completed |

Fetch does not report a partial write. A failure while writing is therefore `possibly_sent` unless a code above proves the connection never started. There is no automatic retry.

User-facing copy:

- `provider_not_sent…`: “MIA did not send this question. No evidence answer was saved.”
- `provider_delivery_unknown…`, `provider_unreachable`, `provider_error`, and `timeout`: “MIA could not confirm whether the provider received this question. No evidence answer was saved, and the question was not sent again.”

The category, stage, request id, and HTTP status are not interpolated into that sentence.

## 6. Diagnostic schema and privacy

`delivery_state` and `transport_stage` are separate nullable columns. They are not written by expanding `transport_outcome`, because that check constraint only allows the original outcomes.

Migration applied once to local port 54322. The execution record below has the verification. The file is:

`supabase/migrations/20261210180000_mia_delivery_state.sql`

- Size: 10,890 bytes.
- SHA-256: `EA2F862D6706528C96BD53F7D6C10C746B4C9520D6F0C92F708CF463EE0315D6`.
- Applied target: local `supabase_db_MediaIQ`, database `postgres`, port 54322 only.
- Adds nullable `private.mia_usage.delivery_state` and `private.mia_usage.transport_stage` with closed check lists.
- Adds an after-update trigger on `failure_category` that derives those columns. It does not backfill historical rows.
- Replaces `private.list_eligible_mia_reservations` and `public.reconcile_unknown_reservation` so a `provider_not_sent…` failure may be released and a `provider_delivery_unknown…`, `provider_unreachable`, `provider_error`, `timeout`, or network/timeout outcome may not. The refusal is SQLSTATE 22023, message `the provider may have received the request`.
- An already-reconciled row still returns through the private function before that refusal, so a second call stays idempotent.
- Does not change `record_mia_attempt_outcome`’s argument list.
- Grants and then revokes `CREATE` on `public` and `private` around the role change. `TRIGGER` is granted only long enough to create the trigger and is then revoked.
- Private helper functions are executable by `mediaiq_evidence_owner` only.
- Comments state that the columns are not rendered.

The customer request reader does not return these columns. Diagnostics are not stored in the user-visible error field. No provider secret is written.

Disposable proof: `npm run test:delivery-state` on PostgreSQL 17, container `mediaiq-delivery-state-pg`, port 55439. One synthetic request became `possibly_sent` / `connection_reset` and the release was rejected. Changing that synthetic category to `provider_not_sent_dns` then released it and stored `not_sent` / `dns`. Port 55439 is outside 54329–54334. The container was removed. The working database was not used.

## 7. Authentication and permission findings

The normal path is `askMiaQuestionAction` → `currentSession()` → `snapshot.userId` → `supabase.rpc` with the signed-in cookie. `session-path.test.ts` checks that `actions.ts`, `service.ts`, and `session-query.ts` do not contain `MEDIAIQ_EVIDENCE_DATABASE_URL`, `set_config`, `set role`, or `request.jwt.claim.sub`.

`public.approve_bounded_question_experiment` is executable by `authenticated` only. `anon`, `public`, `service_role`, and `mediaiq_evidence_writer` are denied. The private functions are not granted to those roles. RLS and owner checks stay in the functions. A caller-supplied owner UUID is not an authorization argument.

`mediaiq_evidence_writer` remains denied `EXECUTE` on the evidence read. That is the intended writer boundary. The M43 operator session was local `postgres` with a manually set JWT claim. It bypassed the cookie session. It was not application code, and it is not adopted.

Owner isolation already proven on disposable databases: `npm run test:experiment-guardrail` includes the owner-isolation case, and `npm run test:summary-experiment` refuses a foreign owner. An unauthenticated caller has no session and does not reach the RPC. A second live browser sign-in was not performed in M44, because the running page is wired to the real provider.

## 8. Superuser workaround

The workaround was an operator script outside the repository’s application path. It is not normalized into the architecture. The application was not changed to accept an owner claim, disable RLS, grant the writer the question functions, or open a superuser pool for Ask MIA.

The signed-in path still cannot be demonstrated by clicking the live Harbor page without a real provider call. That click remains out of scope until a separate live approval.

## 9. Monetary precision

Stored rates are unchanged: input USD 0.10, cached input USD 0.01, and output USD 0.50 per million tokens. The reservation ceiling stays USD 0.00055, from `(3000 × 0.10 + 500 × 0.50) / 1,000,000`. The 256 framing bytes are an input-size allowance, not an extra charge.

`sameDecimalAmount` compares canonical decimal text. Trailing fractional zeros compare equal. `0.00000000000000000000` equals `0`. `0.000550000` equals `0.00055`. `0.0005500001` does not. A nonzero remainder is not rounded to zero. The M43 string comparison against `"0"` was in the operator script, not in this comparison. Database amounts stay `numeric`. No rate or cap was rewritten.

## 10. Experiment state and idempotency

Unchanged rules, confirmed in the existing guards and tests:

- One validating request can be claimed once. A second claim does not dispatch.
- There is no automatic retry after a timeout or a network error.
- Unknown billing still stops and locks the experiment.
- A locked or completed experiment is not returned to `approved`.
- A new question needs a new approved experiment.
- M39 `a39e0001-39e0-49e0-89e0-000000000039` remains `stopped`, dispatch 3, `request_failed`.
- M42 `8231bbf4-635d-4da7-9cca-76ad220fce35` remains `completed`, dispatch 1, `dispatch_limit`.
- M43 `c43a0001-43a1-443a-83a1-c43a000143a1` remains `locked`, dispatch 1, `unknown_usage`.

Concurrent approval and dispatch checks remain in `test:summary-experiment` and `test:experiment-guardrail`. Those suites do not apply `20261210180000` and do not touch the historical rows.

The new release rule is installed on port 54322. The earlier M43 hold had already been released before this migration. A future ambiguous failure on this database is refused by `public.reconcile_unknown_reservation`. The historical M43 reconciliation still returns `already_recorded`.

## 11. Synthetic transport results

`npm test` includes `transport-classification.test.ts`, `provider-transport.test.ts`, and `decimal-amount.test.ts`. The transport file mocks `fetch` and covers DNS, refusal, connect timeout, TLS, reset, header timeout, abort, the generic M43-shaped error, HTTP 400, 401, 429, and 500 with one fetch each, a missing request id, an invalid body, and an incomplete response with null tokens. HTTP 429 and 500 do not retry. A present request id stays in the adapter result and is not placed in the user sentence.

Duplicate submission and “no longer validating” are covered by `provider-transport.test.ts`. Persistence, reservation release, and refusal exchanges passed in their disposable suites earlier in this milestone. The delivery-state suite is the new reservation rule.

No test opened `https://api.openai.com`.

## 12. Mocked application workflow

The success path is the existing Ask MIA synthetic test: Search 200 clicks against Social 100 clicks, Search identified as more clicks, and no efficiency, revenue, or ROI sentence. The failure path is the mocked fetch plus `explainMiaFailure`: no answer text, no retry, and the “could not confirm” sentence for an ambiguous error.

A signed-in browser click on `http://localhost:3000` was not used. That page would send a real provider request. The mocked proof is the server and panel tests, not a second browser demonstration.

## 13. Recovery

Recovery stays **CONDITIONAL**.

M44 did not restore either backup. It did not reset the database. The earlier restore gap remains: the tested restore path omitted `USAGE` on `graphql` and `graphql_public`. A dump checksum is not a successful restore. The backups were left where M43 recorded them.

## 14. Remaining risks

- The local release guard is now installed. A future live dispatch still needs a separate approval and a new experiment.
- The M43 request may have reached the provider. Its hold is already released. M44 does not reverse that historical release and does not invent usage.
- A generic fetch error still cannot prove transmission. The new category says so instead of hiding it.
- The live signed-in click is unproven with the new classifier because proving it on the running app would be a live call.
- Full database restore is unproven.

## 15. Conditions for a future live test

Do not run this test under this execution. The delivery migration is applied and verified. A live request still needs a separate explicit owner approval.

The migration check is complete: `20261210180000_mia_delivery_state.sql`, SHA-256 `EA2F862D6706528C96BD53F7D6C10C746B4C9520D6F0C92F708CF463EE0315D6`, size 10,890 bytes, is recorded once on local port 54322. History is 34. The new columns exist and are null on historical usage. `public.reconcile_unknown_reservation` classifies `provider_unreachable` as not releasable and still returns `already_recorded` for the M43 reconciliation row.

A separate approval must still name:

| Item | Value |
| --- | --- |
| Experiment | A new id, proposed `c44a0001-44a1-444a-84a1-c44a000144a1`. Do not insert it before approval. Do not reuse or reset `c43a0001-43a1-443a-83a1-c43a000143a1`. |
| Evidence | `d95a1de7-308d-41cc-a64d-be4de6532622` |
| Owner | `the signed-in owner`, taken from the signed-in session |
| Question | `Which platform is delivering more clicks?` |
| Provider | OpenAI, model `gpt-6-luna`, `POST https://api.openai.com/v1/responses` |
| Dispatch | One. Zero retries. Timeout 30 seconds. |
| Ceilings | 3,000 input bytes plus 256 framing bytes. Output 500 tokens. |
| Reservation and maximum spend | USD 0.00055 exactly |
| Rates | USD 0.10 / 0.01 / 0.50 per million tokens, unchanged |
| If `not_sent` is proven | The existing release may run. No answer is shown. |
| If delivery is `possibly_sent` | Do not retry, do not release, do not store zero usage, keep the lock, and tell the owner the provider may have received the request. |
| If a response arrives | Validate it. Render Search 200 and Social 100 only when the saved evidence supports that comparison. Do not add efficiency, revenue, or ROI. |
| How to verify | Read the request row, usage delivery columns, experiment lock, and budget. The screen must match the stored state after reload. |

Expected evidence figures remain Search 200 clicks and USD 12.00, Social 100 clicks and USD 8.00, total USD 20.00, conversions absent, revenue absent.

Historical rows after the migration: history 34, the three experiments unchanged, request `2701acd9-5741-4a49-9818-3ac164058a42` still `provider_unreachable` / `network` with null delivery columns, spent `0.000627200000000000000000`, reserved zero, hold zero.

## 16. Execution on 10 December 2026

The owner authorized one local application of the file above. No other migration was applied. No experiment was created. No provider was contacted.

### Migration and target

| Check | Result |
| --- | --- |
| File | `supabase/migrations/20261210180000_mia_delivery_state.sql` |
| Size | 10,890 bytes |
| SHA-256 | `EA2F862D6706528C96BD53F7D6C10C746B4C9520D6F0C92F708CF463EE0315D6` |
| Container | `supabase_db_MediaIQ` |
| Image | `public.ecr.aws/supabase/postgres:17.12.0.000` |
| Database | `postgres` |
| Server | PostgreSQL 17.12, published on port 54322 |
| Hosted Supabase | Not used |
| History before | 33. Latest version `20261210143000`. `20261210180000` absent. |
| History after | 34. `20261210180000`, name `mia_delivery_state`, recorded once. Recorded body 10,890 bytes. |

The apply ran in one transaction. The precheck required the historical experiments, the M43 request, the M43 reconciliation row, the evidence and request counts, and the budget. The postcheck required the new columns, the trigger, the function owner, denied execute for `authenticated` and `mediaiq_evidence_writer` on the private helpers, revoked `CREATE`, and unchanged history rows. The transaction committed.

### Backup

| Backup | Path | Size | SHA-256 |
| --- | --- | --- | --- |
| M44, before this migration | `a local recovery copy (m44-before.dump)` | 807,420 bytes | `E9079ECBE34FB60554B6B090EC1C1DAE70DE13C9C9060BCC19850422445BB5FB` |
| M43, unchanged | `a local recovery copy (m43-before.dump)` | 797,996 bytes | `D4AF75EBAF17E1A4369849715570C8A0583329C3C059927E422DBAA0C2048597` |
| M42, unchanged | `a local recovery copy (m42-before.dump)` | 784,279 bytes | `9BE5C8F474FE0A3AE3A052056EE27D4082FCB15219BE076897C88319002F62D5` |

`pg_restore -l` listed the M44 archive before it was copied out: custom format, gzip, 1,131 TOC entries, dumped from PostgreSQL 17.12 by pg_dump 17.12. It was not restored.

### Schema and functions

`private.mia_usage.delivery_state` and `transport_stage` exist and are nullable. Every existing usage row still has both columns null. The M43 request was not rewritten: `failed`, `provider_unreachable`, transport `network`.

Called as `mediaiq_evidence_owner`, without writing a row:

| Input | Release permitted | Delivery | Stage |
| --- | --- | --- | --- |
| `provider_unreachable`, `network` | false | `possibly_sent` | `unknown` |
| `provider_delivery_unknown`, `network` | false | | |
| `provider_error`, `timeout` | false | | |
| `timeout`, `timeout` | false | | |
| `provider_not_sent_dns`, `network` | true | `not_sent` | `dns` |
| `provider_rejected`, `http_rejected` | | `failed_with_known_outcome` | |

`public.reconcile_unknown_reservation` remains executable by `authenticated` and not by `anon`. Its owner is `mediaiq_evidence_owner` and its search path is empty. `TRIGGER` on `private.mia_request` is not held by that role after the trigger was created. `CREATE` on `public` and `private` is revoked.

The approved file grants `mediaiq_evidence_owner` to `postgres` with `SET` true and `INHERIT` false, and it does not revoke that membership. After application, `postgres` can `SET ROLE` to `mediaiq_evidence_owner`. That residual membership is reported and was not changed, because removing it would be a change outside the approved file.

### Release checks

Disposable PostgreSQL 17, port 55439, `npm run test:delivery-state`: a synthetic `provider_delivery_unknown_reset` row became `possibly_sent` / `connection_reset`, and reconcile raised SQLSTATE 22023. Changing that synthetic category to `provider_not_sent_dns` released it and stored `not_sent` / `dns`. No historical row was used.

Local database: with the M43 owner in `request.jwt.claim.sub`, `public.reconcile_unknown_reservation` for request `2701acd9-5741-4a49-9818-3ac164058a42`, PHP 0.03872, USD 0.00055, and reason `owner_authorized_unknown_billing_release` returned `reconciled` true and `already_recorded` true. Reserved stayed zero. Spent stayed `0.000627200000000000000000`. That call was rolled back. The budget and the three reconciliation rows were unchanged afterward.

No new experiment or request was inserted. Experiment `c44a0001-44a1-444a-84a1-c44a000144a1` does not exist.

### Historical integrity and accounting

| Record | After |
| --- | --- |
| M39 `a39e0001-39e0-49e0-89e0-000000000039` | `stopped`, dispatch 3, `request_failed` |
| M42 `8231bbf4-635d-4da7-9cca-76ad220fce35` | `completed`, dispatch 1, `dispatch_limit` |
| M43 `c43a0001-43a1-443a-83a1-c43a000143a1` | `locked`, dispatch 1, `unknown_usage` |
| Experiments | 3 |
| Requests | 14 |
| Evidence | 3 |
| USD spent | `0.000627200000000000000000` |
| USD reserved | 0 |
| USD hold | 0 |

### Tests

No test contacted the provider.

| Command | Result |
| --- | --- |
| `npm test` | 305 tests, 304 pass, 1 skipped. The skip is the role-transition database case. |
| `npm run test:role-transition` | 6 pass |
| `npm run test:delivery-state` | 1 pass |
| `npm run test:persistence` | 1 pass |
| `npm run test:reservation-release` | 1 pass |
| `npm run test:experiment-guardrail` | 9 pass |
| `npm run test:refusal-exchange` | 1 pass |
| `npm run lint` | pass |
| `npx tsc --noEmit` | pass |
| Isolated `next build` | pass, Next.js 16.4.6, dist `.next-m44-apply`, then removed |

### Provider calls and git

Zero provider calls. No connectivity probe. No retry. No deployment.

No git stage, commit, or push.

### Recovery and remaining blockers

Recovery stays **CONDITIONAL**. This backup was not restored. The `graphql` and `graphql_public` USAGE gap is unchanged.

Remaining blockers for a live request:

- A new experiment and one dispatch still require a separate owner approval. M43 stays locked.
- Whether the M43 request reached the provider is still unknown. Its hold was already released before this migration, and that historical release was not reversed.
- `postgres` retains `SET` on `mediaiq_evidence_owner` because the approved migration grants it and does not revoke it.
- A full restore is still unproven.
- The signed-in browser click was not repeated, because that click would be a live provider request.
