# Milestone 11 closeout

Local unpublished record. 6 December 2026.

## Verdict

Milestone 11B migration execution is complete. All 27 versions are recorded on `the hosted project`.

Security acceptance remains conditional. Milestone 11E applied the unapplied service-role migration twice as a non-superuser `postgres` role on disposable PostgreSQL 17.12. Existing `service_role` privileges were removed, and a later public table created by `postgres` did not receive them. The file was not applied to the hosted project.

Integration acceptance is partial. Owner isolation passed with two synthetic users. The expired-token case was not run because the JWT signing secret was not retrieved. Reservation lifecycle behavior was not exercised beyond an empty eligible list and the catalog boundaries.

The milestone is not fully accepted.

## Acceptance

| Criterion | Result |
| --- | --- |
| Exact target verified | PASS. `the hosted project` only. |
| Pre-migration baseline | PASS. Empty of MediaIQ history and objects. |
| 27 migrations applied | PASS. The corrected sixth file and the following 21 files were applied on 6 December 2026. |
| All 27 versions recorded | PASS. No extra versions. |
| Schema, function, role, RLS, session owner, writer, reservation | CONDITIONAL. Private evidence boundaries match the migrations. `service_role` foundation-table privileges remain. |
| Auth, JWT, owner isolation | Owner isolation PASS. Expired-token test not run. Missing token returned 404 because the function is not granted to `anon`. |
| `npm test` | PASS. 211 tests. The isolated role-transition database test was skipped because its disposable database had been removed. |
| Lint, TypeScript, build | PASS. |
| Production evidence gate | Closed. Unchanged. |
| Provider calls | None. |
| Existing project and protected databases | Untouched. |

## Recovery

Backup list for `the hosted project` is empty. PITR is off. `walg_enabled` is true and is not a restorable backup. The partial schema can be rebuilt only by a later approved repair of the migration files and a continued push, or by an owner-approved project reset. This milestone did not reset the project. No customer data was loaded.

## Milestone 11A

The source correction is recorded in `docs/submission/migration-role-transition-correction.md`. Read-only inspection on 6 December 2026 confirmed scenario A: versions `20261118020645` through `20261119143000` only, `20261119151000` absent, and `private.record_auth_telemetry` still without `chosen_event_type`. `mediaiq_security_owner` does not have CREATE on `private`.

## Decision required

Migration execution for the 27 recorded versions is complete. Security acceptance remains conditional after Milestone 11D. The prepared file is `20261207073000_revoke_service_role_foundation_privileges.sql`. It revokes `service_role` on the five foundation tables and from the `postgres` default for future public tables. It was not applied. Hosted privileges and defaults are unchanged.

## Next milestone

Decide whether to apply `20261207073000_revoke_service_role_foundation_privileges.sql` on `the hosted project`. That decision is separate from this review. Do not treat it as permission to change private evidence grants, `supabase_admin` defaults, or the production evidence connection.
