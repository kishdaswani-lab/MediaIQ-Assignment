# Final local security acceptance

Status: TESTED ON A NEW ISOLATED LOCAL SUPABASE STACK. BROWSER AAL2 WAS NOT COMPLETED. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

The production sentence remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

This note records Milestone 6. It does not change `docs/submission/owner-decision-register.md` version 1.3. It does not describe hosted Supabase, a hosted `service_role`, or a live provider call.

## What was verified

A fresh isolated Supabase project applied all 27 migration files, ending at `20261206023000_hold_count_without_row_access.sql`. PostgreSQL reported version 17.12. Two synthetic users signed up through Auth, confirmed through the isolated mailbox, and signed in. PostgREST accepted their user JWTs. Missing, malformed, wrongly signed, expired, and altered-subject tokens returned HTTP 401. A service-role bearer on the session insert returned HTTP 403. Direct table access returned HTTP 404.

Owner A’s stored `owner_id` matched the authenticated user. An extra owner argument was not accepted as an identity. Owner B’s read of Owner A’s evidence returned HTTP 200 and an empty array. Owner B’s library did not list Owner A’s evidence. Owner B’s MIA context read was empty. Owner B’s delete did not remove Owner A’s row. These checks used the authenticated JWTs. They were not repeated in a second browser.

`npm test` passed 207 tests in 36 suites. That run is the unit and mocked application suite. It is not the isolated database run and it is not a browser run.

## Reservation counter

`mediaiq_mia_reservation_reader` and `mediaiq_mia_reservation_counter` are `NOLOGIN` and do not have `BYPASSRLS`. The counter’s table-wide select policies are dropped. The counter has no `SELECT`, `INSERT`, `UPDATE`, or `DELETE` on `private.mia_usage`, `private.mia_reservation_reconciliation`, or `private.mia_hold_count`.

`private.mia_hold_count` stores two integers: unreconciled unknown usage, and processing usage. Row triggers on the changed usage or reconciliation row adjust those integers. `private.count_unreconciled_mia_usage()` returns only those integers. It is `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, and executable by that role. `authenticated`, `anon`, `service_role`, the evidence writer, the reader, and the counter cannot execute it.

On the isolated database, with a session identity set and the evidence-owner role, the integers moved `0,0` to `1,0` after one unknown failed row, to `2,1` after a processing row, to `1,1` after reconciling the failed row, and to `1,0` after the processing row left the processing outcome. The transaction was rolled back. The same script denied the counter’s reads and updates, and denied `authenticated` from assuming the counter after the session user was changed to `authenticator`.

A separate overlapping two-connection race was not executed. The trigger updates the single hold row, so PostgreSQL locks that row for the update. That is the concurrency mechanism. It was not timed under load.

Residual: `mediaiq_evidence_owner` owns the hold table, so that nologin role can change the two integers. Ordinary runtime roles cannot assume it. The integers are not owner identifiers.

## Private MIA owner arguments

Private MIA functions that take an owner UUID still have that argument. Public wrappers pass the session identity. `list_eligible_mia_reservations(uuid)` rejects an argument that is not the session identity. Runtime roles cannot execute the private MIA or evidence function signatures. Removing every private body in this pass would have rewritten the reservation and quota path. The grants are the control. A later `GRANT EXECUTE` to `authenticated` would reopen the argument, so those grants must stay revoked.

## Session helper

`private.current_session_owner()` is `SECURITY DEFINER`, `search_path` empty, and owned by `postgres`, the migration role. Its body returns `auth.uid()` only. `mediaiq_evidence_owner` cannot keep `USAGE` on schema `auth` in this image, so the helper cannot be owned by that role. `authenticated` must not own it, because the request runs as `authenticated` and an owner can replace the function. `EXECUTE` is granted to `mediaiq_evidence_owner` and revoked from `anon`, `authenticated`, `service_role`, the writer, the reader, and the counter. `authenticated` is not a member of `postgres` or the counter. The helper was not transferred.

## Local role facts

These facts are from the isolated stack only.

| Role | Login | Superuser | Create DB | Create role | Bypass RLS |
| --- | --- | --- | --- | --- | --- |
| `anon` | No | No | No | No | No |
| `authenticated` | No | No | No | No | No |
| `authenticator` | Yes | No | No | No | No |
| `service_role` | No | No | No | No | Yes |
| `postgres` | Yes | No | Yes | Yes | Yes |
| `mediaiq_evidence_owner` | No | No | No | No | No |
| `mediaiq_evidence_writer` | Yes | No | No | No | No |
| `mediaiq_mia_reservation_reader` | No | No | No | No | No |
| `mediaiq_mia_reservation_counter` | No | No | No | No | No |
| `mediaiq_security_writer` | Yes | No | No | No | No |

`service_role` had no table privileges on campaign evidence, usage, reconciliation, or the hold table. The application evidence path uses the verified session, not `service_role`. This does not describe a hosted `service_role`.

`authenticated` has `USAGE` on schema `private` because foundation helpers are granted to that role. It cannot select the evidence or MIA tables.

## Browser

On `http://localhost:3206`, a new synthetic account received the check-email message. The mailbox confirmation returned HTTP 303 and the link host was the isolated API. Password login landed on authenticator enrollment. Opening `/upload` left that route and finished on enrollment. The setup key was not created and is not in the screenshots.

The six-digit authenticator code was not entered. AAL2, evidence upload, exact-decimal screens, Guided and Advanced agreement, the library, MIA pending and refusal, deletion, and a second browser owner were not repeated on this stack. Earlier local demonstration screenshots remain the record of those product behaviors. They were not reproduced against this migration.

## Production gate

`src/server/evidence/pool.ts` still refuses `MEDIAIQ_EVIDENCE_DATABASE_URL` when `NODE_ENV` is production or `VERCEL_ENV` is production or preview. No provider call was made. The quality-notes packet gap is unchanged.

## Production migration prerequisites

1. Owner approval to apply the migration history, including `20261206023000_hold_count_without_row_access.sql`, to the hosted database.
2. A hosted catalog check of `service_role`, `authenticator`, and the migration role. This local matrix is not that check.
3. Confirmation that hosted custom roles still cannot use schema `auth`, or a reviewed replacement for `private.current_session_owner()`.
4. No grant of the reservation counter, the evidence owner, or private MIA functions to `authenticated` or `anon`.
5. The evidence writer URL remains refused until that approval. Provider selection, provider keys, and deployment stay gated.
