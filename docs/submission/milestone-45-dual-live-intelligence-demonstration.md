# Milestone 45: Dual live intelligence demonstration

Date: 10 December 2026. One signed-in AI Summary request was dispatched. It failed during TLS before the HTTP request was sent. Ask MIA was not dispatched. Nothing was committed, pushed, or deployed.

## Overall verdict

**The dual demonstration did not pass.**

| Area | Verdict |
| --- | --- |
| Summary API lifecycle | Recorded. One dispatch, TLS failure classified `not_sent`, no retry. |
| Summary product usefulness | Fail. No summary text was produced. |
| Summary persistence | Pass for the failure. Reload shows the same saved sentence and does not send again. |
| Ask MIA API lifecycle | Not dispatched. The approved function cannot create the required experiment. |
| Ask MIA answer quality | Not demonstrated. |
| Ask MIA persistence | Not applicable. No answer was stored. |
| Security | The signed-in path was used. The `SET ROLE` membership remains and was not changed. It does not give the signed-in user a new privilege. |
| Accounting | No new spend. The unsent summary hold was released once. |
| Recovery | Conditional. |
| Production readiness | **NO-GO**. |

## Security

### Role membership

`postgres` is not a superuser. It has `BYPASSRLS` and can log in. `mediaiq_evidence_owner` cannot log in and does not bypass RLS.

Two memberships exist:

| Member | Granted role | Grantor | Admin | Inherit | Set |
| --- | --- | --- | --- | --- | --- |
| `postgres` | `mediaiq_evidence_owner` | `supabase_admin` | true | false | false |
| `postgres` | `mediaiq_evidence_owner` | `postgres` | false | false | true |

The second row is the M44 migration grant. `INHERIT` is false, so `postgres` does not receive the owner role’s privileges automatically. `SET` is true, so a session already connected as `postgres` can run `SET ROLE mediaiq_evidence_owner`.

That membership is not used by the application. Ask MIA and AI Summary use the signed-in cookie, `currentSession()`, and `supabase.rpc`. `authenticated`, `anon`, `service_role`, and `mediaiq_evidence_writer` are not members of `mediaiq_evidence_owner`. The writer role remains denied the evidence and question functions.

`postgres` already inherits `authenticated`, so it can execute the public functions granted to `authenticated`, and it already bypasses RLS. The extra `SET` option does not create a privilege the local database administrator lacked. It is not required after the migration has been applied. It was not revoked, because this assignment does not authorize a role change.

A later, separate approval could remove only the M44 grant. The prepared statement, not executed, is:

```sql
REVOKE mediaiq_evidence_owner FROM postgres GRANTED BY postgres;
```

The `supabase_admin` membership should stay until that grant is reviewed on its own.

### Functions and RLS

The summary and question approval functions are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with an empty `search_path`. They take the owner from `private.current_session_owner()` (`auth.uid()`). A different owner is `owner_mismatch`. An unauthenticated session raises SQLSTATE 28000. The caller cannot choose the provider, model, endpoint, cap, or question.

RLS remains forced on the evidence and MIA tables. The signed-in page showed only the Harbor owner’s evidence. No RLS policy was disabled. No service-role or superuser session was used for the upload, approval, summary click, or reservation release.

## Backup

Taken before the new upload and before either experiment change.

`a local recovery copy (m45-before.dump)`

818,355 bytes. SHA-256 `3B1BE7DD03A7F246B2DE8E26DBB5F047A5ADEC1F38B602CD35ECF5F3136AC924`.

`pg_restore -l` listed a custom-format PostgreSQL 17.12 archive with 1,143 TOC entries. It was not restored. History at that point was 34, including `20261210180000`.

## AI Summary

### Evidence

The exact Harbor source was recovered from the stored evidence text, not rewritten. It is 142 bytes, MD5 `6b0666e6cf108e3520ec05b4a9e32680`.

The signed-in owner `the signed-in owner` (`the signed-in owner`) uploaded it through the application. New evidence:

`817ea33e-bb2a-4469-a16d-6c334c00d932`

Saved totals: spend USD 20.00, clicks 300, Search USD 12.00 and 200 clicks, Social USD 8.00 and 100 clicks. Conversions and revenue are absent. The older evidence rows were not changed.

### Experiment

Approved through `public.approve_bounded_summary_experiment` from the evidence page.

| Field | Value |
| --- | --- |
| Experiment | `6a138a66-09a6-4d24-9042-4e809e693ee0` |
| Evidence | `817ea33e-bb2a-4469-a16d-6c334c00d932` |
| Owner | `the signed-in owner` |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `POST https://api.openai.com/v1/responses` |
| Dispatch maximum | 1 |
| Cap | USD 0.00055 |
| Status before the request | `approved`, dispatch 0 |

The page said “Summary experiment approved.”

### Request

One click of Generate AI Summary. Request `8c005825-fb02-4748-b141-79ce86f42c1f`.

| Field | Value |
| --- | --- |
| State | `failed` |
| Failure category | `provider_not_sent_tls` |
| Transport outcome | `network` |
| Delivery state | `not_sent` |
| Transport stage | `tls` |
| HTTP status | none |
| Provider request ID | none |
| Input, cached input, and output tokens | null |
| Actual cost | null |
| Experiment after | `locked`, dispatch 1, `unknown_usage` |

The adapter classified a TLS or certificate error before request transmission. No HTTP response was stored. The raw error code was not retained. The request was not repeated.

### What the page shows

On the evidence page, and again after reload:

“MIA did not send this question. No evidence answer was saved.”

No campaign summary, channel comparison, spend share, or click multiple was rendered. Generate AI Summary is not offered again. Reload did not create a second request. Dispatch count stayed 1.

Product verdict: **fail**. The failure was handled safely. It is not a useful summary.

### Reservation

The signed-in Reservations page listed request `8c005825-fb02-4748-b141-79ce86f42c1f` for USD 0.00055. One release returned:

“Reserved funds were released. PHP reserved is now 0. USD reserved is now 0. PHP spent remains 0.04415488. USD spent remains 0.0006272.”

The reconciliation row is recorded once, reason `owner_authorized_unknown_billing_release`, USD 0.00055. Reserved and hold are zero. Spent is unchanged at `0.000627200000000000000000`.

## Ask MIA

Not dispatched.

The required experiment is `c44a0001-44a1-444a-84a1-c44a000144a1` on evidence `d95a1de7-308d-41cc-a64d-be4de6532622`. That experiment does not exist.

`private.approve_bounded_question_experiment` refuses evidence that already has a `locked` or `stopped` experiment. M43 `c43a0001-43a1-443a-83a1-c43a000143a1` is locked on that evidence. The same function’s prepared id for this evidence is `c43a0001-43a1-443a-83a1-c43a000143a1`, not `c44a0001-44a1-444a-84a1-c44a000144a1`.

The signed-in Approve question experiment button was used once. The page reported “The evidence was not found.” That is the action’s message for every result other than `approved` or `already_approved`. The database result is the locked-experiment refusal. No experiment row was inserted. The question was not typed and Ask MIA was not clicked.

Creating `c44a0001` would require a new approved function or a direct insert. Neither was authorized. The question was not sent under another id.

## Historical integrity

| Record | State |
| --- | --- |
| M39 `a39e0001-39e0-49e0-89e0-000000000039` | `stopped`, dispatch 3, `request_failed` |
| M42 `8231bbf4-635d-4da7-9cca-76ad220fce35` | `completed`, dispatch 1, `dispatch_limit` |
| M43 `c43a0001-43a1-443a-83a1-c43a000143a1` | `locked`, dispatch 1, `unknown_usage` |
| M43 request `2701acd9-5741-4a49-9818-3ac164058a42` | `failed`, `provider_unreachable`, `network`; delivery columns still null |
| M43 reconciliation | still `already_recorded` |
| Evidence rows before this work | unchanged hashes and owners |
| Requests | 15, one of which is the new failed summary |
| USD spent | `0.000627200000000000000000` |
| USD reserved and hold | 0 |

`postgres` can still `SET ROLE` to `mediaiq_evidence_owner`. That membership was not altered.

## Tests

No synthetic test contacted the provider.

| Command | Result |
| --- | --- |
| `npm test` | 305 tests, 304 pass, 1 skipped. The skip is the role-transition database case. |
| `npm run test:role-transition` | 6 pass |
| `npm run test:delivery-state` | 1 pass |
| `npm run test:persistence` | 1 pass |
| `npm run test:reservation-release` | 1 pass |
| `npm run test:experiment-guardrail` | 9 pass |
| `npm run test:summary-experiment` | 1 pass |
| `npm run lint` | pass |
| `npx tsc --noEmit` | pass |
| Isolated `next build` | pass, Next.js 16.4.6, dist `.next-m45-verify`, then removed |

Ask MIA comparative checks and the summary semantic checks remain inside `npm test`. They use mocked responses.

## Recovery and production

Recovery stays **conditional**. The new backup was listed and not restored. The `graphql` and `graphql_public` USAGE gap is unchanged.

Production and Vercel remain **NO-GO**.

## Remaining blockers

- Ask MIA cannot be approved as `c44a0001-44a1-444a-84a1-c44a000144a1` on evidence `d95a1de7-308d-41cc-a64d-be4de6532622` with the installed function. A new approval function would need a separate owner decision. M43 must stay locked.
- The summary request failed before HTTP. Another summary needs a new evidence row or a new experiment approval. This experiment is locked at one dispatch and must not be reset.
- The TLS failure shows the request was not sent. It does not identify the certificate or network cause. No connectivity probe was authorized.
- `postgres` still has `SET` on `mediaiq_evidence_owner`. Removal needs a separate approval.
- Full database restore is unproven.

No git stage, commit, or push was made.
