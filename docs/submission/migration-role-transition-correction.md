# Migration role-transition correction

Local unpublished Milestone 11A record. 6 December 2026.

Repository `main` remains `0f04d379d52302da09cb17c676013419fc610578`. The correction is uncommitted. Ordered migration manifest SHA-256 after the correction: `e31da108d45510b261582d70b589b6f1088645b7532fea34c7ef44501d533594`.

## Root cause

Hosted `db push` connects as a temporary `cli_login_` role and immediately runs `SET SESSION ROLE postgres`. Schema `private` is owned by `postgres`.

`SET LOCAL ROLE` executed inside a `DO` block stays in force until the transaction ends. The installed CLI 3.2.0 then inspects each top-level statement. After `RESET ROLE`, `SET ROLE NONE`, or the other forms in its role-reset check, it runs `SET SESSION ROLE postgres` before the next statement. A `select pg_catalog.set_config('role', 'none', ...)` call is not one of those forms.

Both `set_config('role', 'none', false)` and `set_config('role', 'none', true)` were executed on PostgreSQL 17 with a non-owner login role. Each one made `current_user` the login role. The following `REVOKE CREATE ON SCHEMA` failed with `42501`. `RESET ROLE` alone did the same. `RESET ROLE` followed by `SET SESSION ROLE` for the schema owner succeeded, which is the CLI sequence.

The revoke did not fail because `mediaiq_security_owner` kept the transaction role after a successful reset. The reset returned to the login role, and the runner did not restore `postgres`.

## Correction

In these four unapplied files, the `set_config('role', 'none', false)` statement is now `reset role`:

- `20261119151000_fix_telemetry_column_reference.sql`
- `20261119152000_fix_throttle_variable_reference.sql`
- `20261119160000_signed_trusted_audit_events.sql`
- `20261119180000_allow_email_signup_audit_context.sql`

Function bodies, grants, revokes, owners, RLS, `SECURITY DEFINER`, and empty `search_path` settings are unchanged. CREATE is still granted only for the owner-executed function change and revoked afterward. Schema ownership is unchanged. No privilege was added to `postgres`, `service_role`, or an application role.

Files 1–5, which are already recorded, were not edited. No other migration contained `set_config('role'`.

## Tests

`src/server/auth/role-transition-migration.test.ts` checks that all 27 files avoid `set_config('role'` and that every role change is followed by a top-level `reset role`. It also checks that the four corrected revokes stay after that reset and that the telemetry, throttle, signing, and email-context changes remain.

With `MEDIAIQ_ROLE_TRANSITION_TEST_URL` set to a local disposable PostgreSQL 17, the same file proved:

- both `set_config` forms and bare `reset role` end as the login role and fail the revoke with `42501`;
- `reset role` plus the runner's `SET SESSION ROLE` restores the schema owner and the revoke succeeds;
- the replacement function stays owned by the restricted role, `SECURITY DEFINER`, with an empty `search_path`, and its body contains `chosen_event_type`;
- CREATE is absent after the revoke;
- the schema owner cannot assume the restricted role after the SET option is revoked;
- an ordinary runtime role cannot create in the schema or assume the restricted role.

`npm test`: 212 passed, 38 suites, 0 failed. Lint passed. `npx tsc --noEmit` passed. `npm run build` passed on Next.js 16.4.6. The disposable container was removed. Ports 54322 and 54329–54334 were not used.

## Role-transition audit

| Migration | Role transition | Privileged operation after it | Risk | Result |
| --- | --- | --- | --- | --- |
| 20261118020645 through 20261119131500 | None | Normal migration DDL | None | Unchanged |
| 20261119143000 | Top-level `set role` and `reset role` | Revokes after `reset role` | Low. The CLI recognizes `reset role`. | Unchanged |
| 20261119151000, 20261119152000, 20261119160000, 20261119180000 | `SET LOCAL ROLE` inside `DO` | Schema revokes | This was the hosted failure. | Corrected to `reset role` |
| Evidence and MIA files through 20261206023000 | Top-level `set role` and `reset role` | Owner DDL between those statements | Low. The runner recognizes the reset. | Unchanged |
| 20261205233000 | `SET ROLE` inside a `DO`, then top-level `reset role` | Later `FORCE ROW LEVEL SECURITY` after the reset | Low. The reset is already a separate recognized statement. | Unchanged |

## Hosted read-only state

Target line: `project the hosted project`. Database `postgres`, server version 17.12, inspection role `supabase_read_only_user`.

Recorded versions are only `20261118020645`, `20261118055402`, `20261119130000`, `20261119131500`, and `20261119143000`. `20261119151000` is absent. `private.record_auth_telemetry` is owned by `mediaiq_security_owner`, is `SECURITY DEFINER`, has an empty `search_path`, and does not contain `chosen_event_type`. `mediaiq_security_owner` does not have CREATE on `private`, whose owner is `postgres`. Campaign evidence, the signing-key table, and `private.current_session_owner()` are absent.

This is scenario A. The failed transaction rolled back. No partial telemetry change remains.

## Recovery plan

Do not repair history. Do not reset or drop the project. Do not edit the five recorded files.

The installed CLI compares migration versions in filename order. The five recorded versions are the first five local files. The remaining files are pending. Because file 6 was not inserted into `supabase_migrations.schema_migrations`, the corrected statement list can be applied as a normal pending migration. A new later migration cannot supply the telemetry change ahead of file 6.

Milestone 11B applied that continuation. The target line was `project the hosted project`. All 22 pending files, beginning with the corrected sixth migration, completed. The telemetry function now contains `chosen_event_type`. No history repair was used.

## Approval still required

Approve the continuation push to `the hosted project` only. No other project, no history repair, and no database reset are part of that decision.
