# Milestone 13: hosted security acceptance

Local unpublished record. 7 December 2026.

## Scope and authorization

This milestone inspected the hosted development database and tested behavior that could not be tested there without a write. It did not apply a migration, change roles, grants, policies, functions, project settings, backups, or application code, and it did not create or delete hosted users or rows.

Hosted writes were not authorized. The only database mutations were inside a disposable Supabase stack, project id `mediaiqm13accept`, on ports `56421` and `56422`. That stack was stopped with `--no-backup`. No volume named for that project remained. The existing local MediaIQ database stayed on port `54322`. Ports `54329`–`54334` were not used.

## Target identity

Verified before the read-only queries:

- Project `mediaiq-assignment-dev`
- Reference `the hosted project`
- Organization `the hosted organization`
- Region `ap-southeast-1`
- Status `ACTIVE_HEALTHY`
- PostgreSQL `17.12`
- CLI target line `Target: project the hosted project`
- Query role `supabase_read_only_user`

The project list also returned the older project `the preserved project`. This milestone did not query or change that project.

Repository branch `main`, HEAD `0f04d379d52302da09cb17c676013419fc610578`. The working tree remains uncommitted. The Milestone 12 file hash is still `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04`.

## Migration history

Hosted history contains these 28 versions, in order, and no others:

`20261118020645`, `20261118055402`, `20261119130000`, `20261119131500`, `20261119143000`, `20261119151000`, `20261119152000`, `20261119160000`, `20261119180000`, `20261121231500`, `20261122003000`, `20261122143000`, `20261122144600`, `20261122150000`, `20261122151000`, `20261122152000`, `20261122161000`, `20261122173000`, `20261122190000`, `20261122194500`, `20261122213000`, `20261122223000`, `20261122233000`, `20261123183000`, `20261205233000`, `20261206013000`, `20261206023000`, `20261207073000`.

The local migration directory contains the same 28 filenames. A migration push was not run, including a dry run. Pending status is the comparison of those filenames with the hosted version list.

Hosted counts: `auth.users` 0, `private.campaign_evidence` 0, `private.mia_request` 0. There was no existing synthetic account to reuse.

## Hosted JWT results

Requests used the project reference above. Tokens and keys are not recorded.

| Request | HTTP | Safe code | Meaning |
| --- | --- | --- | --- |
| Evidence read with no API key and no bearer | 401 | none | Gateway rejection. |
| Evidence read with the anon key and no bearer | 401 | `42501` | The anon role is accepted and then lacks `EXECUTE`. This is not JWT validation. |
| Evidence read with the anon key as the bearer | 401 | `42501` | A valid anon credential does not become a user session. |
| Malformed bearer | 401 | `PGRST301` | PostgREST rejected the JWT. |
| Bearer signed with the wrong secret | 401 | `PGRST301` | Invalid signature. |
| Anon JWT with the subject replaced and the old signature kept | 401 | `PGRST301` | A modified subject does not authenticate. |
| Anon JWT with `role` changed to `service_role` and the old signature kept | 401 | `PGRST301` | A modified role does not authenticate. |
| Expired bearer signed with the wrong secret | 401 | `PGRST301` | Signature failure. This does not prove expiry handling. |
| Three-part bearer with a garbage signature | 401 | `PGRST301` | Invalid JWT. |
| Auth user endpoint with no bearer | 401 | none | No session. |
| Auth user endpoint with a malformed, wrongly signed, tampered, or wrong-secret expired bearer | 403 | none | Not a user session. |
| Auth user endpoint with the anon key as the bearer | 403 | none | The anon credential is not a user session. |

A correctly signed expired user JWT was not produced. The hosted signing secret was not retrieved. That case is unverified on the host.

## Roles and memberships

| Role | Login | Superuser | Inherit | Create DB | Create role | Bypass RLS | Connection limit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `anon` | No | No | Yes | No | No | No | none |
| `authenticated` | No | No | Yes | No | No | No | none |
| `authenticator` | Yes | No | No | No | No | No | none |
| `service_role` | No | No | Yes | No | No | Yes | none |
| `postgres` | Yes | No | Yes | Yes | Yes | Yes | none |
| `mediaiq_evidence_owner` | No | No | No | No | No | No | none |
| `mediaiq_evidence_writer` | Yes | No | No | No | No | No | 8 |
| `mediaiq_mia_reservation_reader` | No | No | No | No | No | No | none |
| `mediaiq_mia_reservation_counter` | No | No | No | No | No | No | none |
| `mediaiq_security_owner` | No | No | No | No | No | No | none |
| `mediaiq_security_maintainer` | No | No | No | No | No | No | none |
| `mediaiq_security_operator` | Yes | No | No | No | No | No | 2 |
| `mediaiq_security_writer` | Yes | No | No | No | No | No | 8 |

`authenticated` is not a member of `mediaiq_evidence_owner`, `mediaiq_mia_reservation_counter`, or `postgres`. The evidence writer is not a member of the evidence owner. `postgres` can no longer assume `mediaiq_evidence_owner` (`set` is false). `authenticator` can assume `anon`, `authenticated`, and `service_role` only with `set`, and it does not inherit those roles.

## Functions

Public evidence and MIA functions are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with an empty `search_path`. `EXECUTE` is granted to `authenticated` and not to `anon`, `service_role`, or `mediaiq_evidence_writer`. Their argument lists do not include an owner id. `create_workspace` and `create_business` are owned by `postgres`, are `SECURITY DEFINER`, have an empty `search_path`, and are granted to `authenticated` only among the runtime roles checked.

`private.current_session_owner()` is owned by `postgres`, is `SECURITY DEFINER`, has an empty `search_path`, and returns through `auth.uid()`. `EXECUTE` is granted to `mediaiq_evidence_owner` and not to `anon`, `authenticated`, `service_role`, the writer, the reader, or the counter. The public wrappers call it and pass that value into the private functions.

Private evidence, MIA, reservation, audit, telemetry, and throttle functions checked here are not executable by `anon`, `authenticated`, `service_role`, the writer, the reader, or the counter, except the foundation trigger helpers and `has_*` helpers noted below. The private functions that still accept an owner UUID are executable by `mediaiq_evidence_owner`.

`private.record_trusted_auth_event`, `private.record_auth_telemetry`, `private.consume_auth_throttle`, `private.rotate_audit_signing_key`, and `private.guard_trusted_audit_insert` are owned by `mediaiq_security_owner`. Runtime roles cannot execute them. No audit or telemetry call was made, so this is a grant check rather than a behavioral rejection.

Foundation trigger helpers such as `private.enforce_industry_parent()` remain executable by `authenticated` and, for the trigger functions, `service_role`. That grant was left in place in Milestone 11D because those functions return `trigger`. This milestone did not call them.

## Tables, RLS, and privileges

`service_role` has no table privilege on the five foundation tables or on the inspected `private` tables. The foundation ACLs still grant `authenticated` the same letters recorded after Milestone 12. Owners, row-level security, forced row-level security, and policy counts for those five tables are unchanged: 2, 4, 2, 4, and 1.

Evidence and MIA policies for select, insert, update, and delete compare `owner_id` with `private.current_session_owner()` and are limited to `mediaiq_evidence_owner`. `private.campaign_evidence`, `private.mia_request`, `private.mia_usage`, `private.mia_reservation_reconciliation`, and `private.mia_test_budget` have row-level security and forced row-level security. `private.mia_hold_count` and `private.audit_event_types` do not. Their ACLs name only the owning MediaIQ role. `authenticated` cannot select evidence, usage, or the hold table. The reservation reader has no column privilege on `private.mia_test_budget`. The counter cannot select usage, reconciliation, or the hold table.

`private.audit_events` is not present. `to_regclass` returned null.

Hosted budget state, read only: all six price columns are null, approved providers are 0, reserved and spent are zero, and the hold counters are `0,0`. A claim cannot authorize dispatch until a separate decision supplies a price card and one approved provider.

`src/server/evidence/pool.ts` still refuses a hosted evidence connection when `NODE_ENV` is production or `VERCEL_ENV` is production or preview, with the message `evidence writer production connections are not approved`. The file was not changed.

## Owner isolation

Hosted end-to-end isolation is unverified. There are no users and no evidence rows, and this milestone could not create them.

The disposable stack applied the same 28 migrations and then used two synthetic confirmed users. Results:

- Each insert stored `owner_id` equal to that user's id.
- An extra `p_owner_id` argument returned HTTP 404 and did not change the stored owner.
- Owner B's read, library, and MIA context calls did not return Owner A's row.
- Owner B's delete returned HTTP 200 and left Owner A's row in place.
- The evidence table URL returned HTTP 404.
- A service-role bearer on the session insert returned HTTP 403.

## Reservation lifecycle

Not run on the host. On the disposable stack, prices and one approved provider were inserted only as test fixtures. Those values were not written to the hosted project.

| Check | Result |
| --- | --- |
| Open a summary request | HTTP 200, result `created` |
| Repeat the same request | HTTP 200, result `unchanged`, same request id |
| Owner B opens Owner A's evidence | HTTP 200, result `not_found` |
| First claim | HTTP 200, `authorized` true. Reserved and hold amounts were positive and equal. Counters became `1,1` because the new row is both `processing` and `unknown`. |
| Second claim while that row is outstanding | HTTP 200, `authorized` false |
| Owner B claims Owner A's request | HTTP 200, `authorized` false |
| Record a failed unknown attempt with a timeout | HTTP 200. Counters became `1,0`. |
| Eligible list | Owner A received one row. Owner B received none. |
| Owner B releases Owner A's hold | HTTP 500. Reserved amount and the unknown counter were unchanged. |
| Owner A releases the same hold | HTTP 200, `reconciled` true, `already_recorded` false. Reserved, spent, and the unknown counter were zero. |
| Owner A repeats the release | HTTP 200, `already_recorded` true, reserved stayed zero. |
| Rolled-back usage insert | Counter unchanged |
| Delta below zero | Check constraint `mia_hold_count_nonnegative_check`. Counter unchanged. |
| Two overlapping unknown inserts | Both committed. The counter increased by exactly 2. |
| `authenticated` assumes the counter | Permission denied, after the session user was changed to `authenticator`. |

The numeric ceiling branch was not the branch that refused the second claim. The outstanding processing row refused it first. One claim reserved `350` PHP and `3.5` USD, which is inside the fixed ceilings of `500` PHP and `8` USD. No time-based hold expiry was found. Release is the reconciliation function.

## Security acceptance matrix

| Requirement | Hosted method | Isolated method | Expected | Actual | Status |
| --- | --- | --- | --- | --- | --- |
| JWT validation | Invalid, tampered, and wrong-secret bearers | Same classes, plus a real session token | Invalid tokens do not authenticate | Hosted evidence reads returned `PGRST301`. Isolated invalid tokens returned HTTP 401. | PASS |
| Expired token rejection | Wrong-secret expired bearer only | Correctly signed expired user JWT | Expired token is rejected | Hosted result is only a signature failure. Isolated result was HTTP 401. | PARTIAL |
| Owner from the authenticated session | Function arguments and `current_session_owner()` definition | Insert compared with `auth.uid()` | Stored owner is the session user | Hosted functions take no owner argument. Isolated stored owner matched the user. A supplied owner id was rejected. | PASS |
| Cross-owner evidence isolation | Catalog policies. No rows to call. | Two users, read and list | Owner B does not receive Owner A's row | Isolated reads and lists stayed empty across owners. Hosted call not run. | PARTIAL |
| Evidence deletion authorization | Policy expression | Owner B delete, then Owner A read | Owner B cannot remove Owner A's row | Isolated delete left the row. Hosted call not run. | PARTIAL |
| MIA context isolation | Public function has no owner argument | Owner B context read | No cross-owner context | Isolated response was an empty array. Hosted call not run. | PARTIAL |
| Service-role table restrictions | ACL and `has_table_privilege` | Service-role insert | No foundation or evidence table path | Hosted service-role table grants were empty. Isolated insert returned HTTP 403. | PASS |
| Function execution boundaries | `has_function_privilege` | Direct table URL and role assumption | Runtime roles cannot call private evidence or counter functions | Hosted private evidence execute was false. Isolated table URL returned HTTP 404. Counter assumption was denied. | PASS |
| `SECURITY DEFINER` safety | Owner, `search_path`, and session helper | Session owner matched the user | Public wrappers use the session, not a caller owner id | Hosted definitions match that shape. Isolated behavior matched. | PASS |
| RLS and forced RLS | Catalog | Not repeated for every policy | Sensitive tables force RLS | Evidence, MIA, reconciliation, and budget tables force RLS. Hold count and audit event types do not, and their grants are owner-only. | PARTIAL |
| Reservation reader and counter isolation | Table and column privileges | Counter role assumption | Neither role can read the usage rows | Hosted privileges were false. Isolated assumption was denied. | PASS |
| Reservation lifecycle | Not run | Open, claim, fail, release, repeat | One owner can complete a hold and a second release does not subtract again | Isolated sequence passed. Hosted prices are null, so a hosted claim would not authorize. | PARTIAL |
| Concurrency and counter consistency | Singleton and check constraint exist | Two overlapping inserts and a negative delta | Counter stays consistent and cannot go below zero | Isolated counter increased by 2. The negative delta was rejected and rolled back. | PARTIAL |
| Audit and telemetry authorization | Execute grants | Not called | Runtime roles cannot execute the writers | Hosted execute was false. No rejected call was captured. | PARTIAL |
| Production evidence connection stays closed | Source inspection of `pool.ts` | Not a production process | Production and preview refuse the connection | The refusal and message are still present. The file was not changed. | PASS |

A catalog match is not treated as a behavioral pass. Rows that need a user session are `PARTIAL` where the hosted call was not available and the isolated call passed.

## Findings

No critical or high finding was confirmed.

### Low

Cross-owner reservation release returns HTTP 500. On the disposable stack, Owner B called `reconcile_unknown_reservation` for Owner A's active hold. The HTTP status was 500. The reserved amount and the unknown counter were the same after the call as before it. Owner A then released the hold once. The data boundary held. The status is still an unhandled client failure rather than a controlled refusal. Confirmed on the disposable stack only. Remediation would be a new migration that raises a client error code. That needs a separate owner decision. It was not implemented.

### Informational

- `private.mia_hold_count` and `private.audit_event_types` do not enable row-level security. Current grants name only the owning role. A later grant would expose `mia_hold_count` without a policy. The table stores two integers, not owner identifiers.
- A processing row with unknown billing increments both hold counters. That matches the trigger. The eligible list stayed empty until the row left the processing outcome.
- `anon` and `authenticated` remain in the `postgres` public-table default. Milestone 12 removed `service_role` from that default only.
- Foundation trigger-helper `EXECUTE` grants remain for `authenticated` and `service_role`.
- The hosted price card is empty and no provider is approved. A claim cannot authorize a dispatch until a separate decision supplies both.
- `postgres` membership in the MediaIQ owner roles does not include `SET`. Later migrations that need that role have to grant it inside the migration, as the current files do.

## Tests run

Hosted read-only catalog queries against `the hosted project` covered migration versions, role attributes, memberships, function owners and execute grants, table ACLs, policies, and the budget counters. The non-mutating HTTP checks are the JWT table above.

Disposable Supabase `mediaiqm13accept`: 44 checks passed and 0 failed. The final line was `RESULT pass=44 fail=0`. PostgreSQL on that stack was the Supabase local database after all 28 migrations. The expected constraint and permission errors in the log were the negative-counter rejection and the denied counter assumption.

`npm test`, lint, and `tsc` were not rerun. Application source was not changed.

## Tests not run

- Hosted correctly signed expired JWT. The signing secret was not retrieved.
- Hosted user session, cross-owner evidence calls, or reservation mutations. No synthetic users remain, and creating them was not authorized.
- The numeric ceiling branch as a separate refusal. The outstanding-reservation lock returned first.
- A time-based hold expiry. No such mechanism was found.
- A behavioral audit or telemetry rejection.
- Dashboard SQL Editor or Table Editor.
- A production process, deployment, or provider call.

## Verdicts

Hosted development security: **CONDITIONAL PASS**. The catalog, grants, forced row-level security on the owner tables, and invalid-token rejection match the intended model. End-to-end owner isolation and a correctly signed expired token were not repeated on the host.

Reservation lifecycle: **CONDITIONAL PASS**. The disposable stack completed the lifecycle, the idempotent release, the cross-owner denial, the concurrent counter, and the non-negative check. The hosted project was not mutated, and the cross-owner release status is HTTP 500.

Application integration readiness: **CONDITIONAL GO**. The development security model is sufficient to start application integration. The next milestone still needs its own authorization before it creates hosted users or rows. This conditional go is not permission to change grants, apply another migration, or open the production evidence connection.

Production readiness: **NO-GO**. The production evidence connection remains closed. Backup and PITR limitations from Milestone 12 are unchanged: `pitr_enabled` was false, `backups` was empty, and `walg_enabled` true is not a restorable backup. The Free plan remains previously observed. No recovery test was run.

## Boundaries

No hosted migration was applied. No hosted row or user was inserted, updated, or deleted. No other hosted project was queried. No history was repaired or reset. No provider call or deployment was made. Nothing was staged, committed, or pushed.
