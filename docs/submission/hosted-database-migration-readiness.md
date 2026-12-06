# Hosted database migration readiness

**Recommendation: CONDITIONAL GO.**

This is a readiness recommendation. It is not authorization to apply these migrations to hosted Supabase, and it is not authorization to deploy.

The production sentence remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

Owner decision register version 1.3 is unchanged. No hosted project was connected. No hosted SQL was executed. The hosted catalog, plan, backup status, and Postgres version are unknown and are preflight requirements.

Accessed 6 December 2026.

## What was verified in the repository

Starting and published HEAD at the start of this review: `1f1173af60180d7481a6ae9756ccb01a3de8a70a` on `main`, even with `origin/main`, clean working tree.

`supabase/migrations` contains 27 SQL files. The last is `20261206023000_hold_count_without_row_access.sql`. The previous is `20261206013000_reservation_count_without_bypass.sql`. None of those files were edited for this package.

`src/server/evidence/pool.ts` still throws before opening `MEDIAIQ_EVIDENCE_DATABASE_URL` when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`. There is no service-role fallback in that pool. A missing URL fails closed with "evidence writer is not configured". A hosted environment fails closed with "evidence writer production connections are not approved".

An isolated local Supabase stack, recorded in `final-security-acceptance.md`, applied these 27 files on PostgreSQL 17.12. That result does not prove the hosted project will accept the same files. A fresh local database does not contain an existing hosted migration history, existing Auth users, or a hosted role catalog.

## Recommendation

The migration history is suitable to apply to a hosted Supabase project that is empty of these application objects, is PostgreSQL 17, has a verified backup, and is pushed by the hosted `postgres` role through the Supabase CLI after a human confirms the target. Those conditions are not yet evidenced.

Do not apply the history if any hard condition in `hosted-database-risk-register.md` fails. Do not open the evidence connection, set a provider key, or deploy in the same change.

## Contradiction corrected in supporting notes

`docs/submission/production-readiness.md` and `docs/submission/limitations.md` said the foundation tables enable row-level security and do not force it, and the deployment sequence said 24 migrations. Those sentences described an earlier point in the history.

`20261205233000_verified_session_owner.sql` later runs `ALTER TABLE ... FORCE ROW LEVEL SECURITY` on `public.workspaces`, `public.workspace_members`, `public.businesses`, `public.business_members`, and `public.industry_taxonomy`. The current history is 27 files. The November baseline documents were not rewritten. They remain the record of that earlier rehearsal. This file is the current migration-readiness record.

## Migration inventory

Classifications can overlap. The class column names the dominant change. None of the files is a repeatable script: `CREATE ROLE`, `CREATE TABLE`, and `CREATE POLICY` are not guarded by `IF NOT EXISTS`, except `CREATE SCHEMA IF NOT EXISTS private` in the first file. Supabase records a successful file in `supabase_migrations.schema_migrations` and skips that version on a later push. A failed file is not recorded if its transaction rolls back. Confirm that with `supabase migration list --remote` after any failure. Do not mark a failed version applied.

| # | File | Class | Production implication | Rollback class |
| --- | --- | --- | --- | --- |
| 1 | `20261118020645_mediaiq_workspace_business_foundation.sql` | Mixed: schema, RLS, functions, indexes | Creates `private`. Creates workspace, membership, business, and taxonomy tables with foreign keys to `auth.users`. Enables RLS and revokes default `anon` and `authenticated` grants, then grants a narrow set back to `authenticated`. Policies are not forced until file 25. New empty tables. Short locks. Fails if those names already exist. | Restore only |
| 2 | `20261118055402_foundation_security_hardening.sql` | Function | Replaces creator functions and drops `private.statement_runs_as_trusted_creator`. No table rewrite. | Forward-fix |
| 3 | `20261119130000_auth_security_audit.sql` | Mixed: schema, catalog insert, RLS | Creates audit types, `public.audit_events`, and `private.security_attempts`. Inserts the event-type catalog. Enables and forces RLS on `public.audit_events`. Indexes on an empty table. | Restore only |
| 4 | `20261119131500_limit_anonymous_audit_events.sql` | Function | Replaces the anonymous audit writer. | Forward-fix |
| 5 | `20261119143000_security_role_separation.sql` | Role, security, destructive DDL | Creates `mediaiq_security_owner`, `mediaiq_security_maintainer`, `mediaiq_security_operator`, and `mediaiq_security_writer` with `LOGIN` on the operator and writer. No password is set. Drops `private.security_attempts` and two public functions. Moves ownership of audit tables to the security owner. Fails if a role name exists. | Restore only |
| 6 | `20261119151000_fix_telemetry_column_reference.sql` | Function | Replaces the telemetry writer after a column-name collision. | Forward-fix |
| 7 | `20261119152000_fix_throttle_variable_reference.sql` | Function | Replaces the throttle writer after a variable-name collision. | Forward-fix |
| 8 | `20261119160000_signed_trusted_audit_events.sql` | Mixed: schema, generated secret, function | Creates `private.audit_signing_key` and inserts one active 32-byte secret from `extensions.gen_random_bytes`. The secret is not in the file. Adds `auth_context`. Depends on the `extensions` schema. A restore must keep this row with the application signing key. | Restore only |
| 9 | `20261119180000_allow_email_signup_audit_context.sql` | Function | Allows email-confirmation context for trusted audit. It does not satisfy AAL2. | Forward-fix |
| 10 | `20261121231500_campaign_evidence_private.sql` | Role, schema, RLS | Creates `mediaiq_evidence_owner` (`NOLOGIN`) and `mediaiq_evidence_writer` (`LOGIN`, connection limit 8). No password. Creates `private.campaign_evidence` with a foreign key to `auth.users`, forces RLS, and moves ownership to the evidence owner. | Restore only |
| 11 | `20261122003000_campaign_evidence_list.sql` | Function | Adds owner-scoped listing. | Forward-fix |
| 12 | `20261122143000_mia_request_lifecycle.sql` | Mixed: schema, RLS, index | Creates MIA request, usage, and approved-provider tables. Forces RLS. Does not insert a provider. Indexes on empty tables. | Restore only |
| 13 | `20261122144600_mia_ledger_privilege_tightening.sql` | Security | Revokes owner-held privileges the ledger must not keep. Usage cannot be deleted. | Forward-fix |
| 14 | `20261122150000_mia_ledger_owner_acl.sql` | Security | Applies the owner ACL while the evidence owner is the current role. | Forward-fix |
| 15 | `20261122151000_revoke_mia_trigger_execute.sql` | Security | Revokes trigger-function execute from the writer API. | Forward-fix |
| 16 | `20261122152000_revoke_public_mia_trigger_execute.sql` | Security | Revokes public execute on those trigger functions. | Forward-fix |
| 17 | `20261122161000_refuse_validated_mia_question.sql` | Function | Provider-free refusal path and a narrow reader. | Forward-fix |
| 18 | `20261122173000_mia_test_budget.sql` | Mixed: schema, catalog insert | Creates the singleton test budget. Prices stay null. Ceilings are PHP 500 and USD 8. Does not authorize a provider. | Restore only |
| 19 | `20261122190000_mia_unpriced_usage_retention.sql` | Function | Keeps provider-reported token counts when a cost cannot be reconciled. | Forward-fix |
| 20 | `20261122194500_mia_input_limit_failure.sql` | Function | Terminal pre-dispatch failure. No usage row and no reservation. | Forward-fix |
| 21 | `20261122213000_mia_selection_refusal.sql` | Function | Persists an evidence-selection refusal before dispatch. | Forward-fix |
| 22 | `20261122223000_mia_transport_diagnostics.sql` | Schema, function | Adds diagnostic columns on `private.mia_usage`. On an empty table the lock is short. On a populated table this is an `ACCESS EXCLUSIVE` lock. | Restore or forward-fix |
| 23 | `20261122233000_mia_reservation_reconciliation.sql` | Role, schema | Creates `mediaiq_mia_reservation_counter` as `NOLOGIN` with `BYPASSRLS`. File 26 removes that attribute. | Restore only |
| 24 | `20261123183000_mia_reservation_lookup.sql` | Role, function | Creates `mediaiq_mia_reservation_reader` as `NOLOGIN` with `BYPASSRLS`. File 26 removes that attribute. Does not call reconciliation. | Restore only |
| 25 | `20261205233000_verified_session_owner.sql` | Security, function | Option B. Public evidence functions take the owner from `private.current_session_owner()`. Replaces policies. Forces RLS on the five foundation tables. Grants `USAGE` on schema `auth` to custom roles. On hosted Supabase that grant does not take effect. See the role section. The file comment still says the counter keeps `BYPASSRLS`. Files 26 and 27 change that. | Restore only |
| 26 | `20261206013000_reservation_count_without_bypass.sql` | Security, function | `ALTER ROLE ... NOBYPASSRLS` on the reader and counter. Replaces count and evidence functions. Adds counter select policies that file 27 drops. | Restore only |
| 27 | `20261206023000_hold_count_without_row_access.sql` | Security, trigger | Creates `private.mia_hold_count` with two integers, backfills from the previous count function, adds row triggers, drops the counter select policies, and revokes runtime execute on private MIA and evidence functions. The hold table has no RLS. Protection is ownership plus revoked grants. Requires `SET ROLE` to the evidence owner, so the executor must be able to assume that role. | Restore only |

No file truncates Auth users, campaign evidence that already belongs to a customer, or Storage objects. The destructive statements drop objects this history itself created (`private.security_attempts` and replaced functions) or drop policies that the same history replaces. On a database that already has those names from a partial or manual apply, the same statements can destroy that existing state. That is why the preflight must show the names absent, or the history must already match a reviewed prefix.

Lock risk on a fresh project is low because the tables are created empty and later `ALTER TABLE` statements touch those empty tables. Lock risk is not low if the hosted project already has rows in `public.audit_events`, `private.mia_usage`, or `private.campaign_evidence`. The preflight count queries are the stop check. A non-zero application-table count means a maintenance window and a backup restore drill, not an online push.

`CREATE INDEX` in this history is on tables created in the same history. It is not `CONCURRENTLY`, so it takes a lock. On empty tables that lock is brief.

## Supabase-managed assumptions

Verified from current official documentation, not from the hosted catalog.

| Claim | Source | Implication | Still unverified on the host |
| --- | --- | --- | --- |
| A new project has `postgres`, `anon`, `authenticator`, `authenticated`, and `service_role`. `postgres` is the default admin role. `anon` is unsigned API access. `authenticated` is signed-in API access. `authenticator` validates the JWT and changes into the other role. `service_role` bypasses RLS. | [Postgres Roles](https://supabase.com/docs/guides/database/postgres/roles), accessed 6 December 2026 | Migrations must not create these roles. Custom roles in this history use other names. | The hosted attributes of these roles. Local `postgres` was not a superuser and had `BYPASSRLS`. |
| `service_role` has `BYPASSRLS`. A missing table grant still returns `42501` before RLS. A secret key uses `service_role` and bypasses policies. | [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [API keys](https://supabase.com/docs/guides/getting-started/api-keys), accessed 6 December 2026 | Evidence tables must keep `service_role` grants revoked. The application must not use a secret key for ordinary evidence. | Whether the hosted `service_role` has grants on these tables after a push. Postflight checks it. |
| `GRANT USAGE ON SCHEMA auth` from `postgres` to a custom role completes and changes nothing. `postgres` is not a superuser and cannot become `supabase_auth_admin`. The supported pattern is a `SECURITY DEFINER` function owned by `postgres`, in a private schema, with an empty `search_path`, returning only `auth.uid()`. | [Permission errors when granting custom roles access to the auth schema](https://supabase.com/kb/troubleshooting/permission-errors-when-granting-custom-roles-access-to-the-auth-schema-9e32e7), accessed 6 December 2026 | File 25's grant on schema `auth` is a no-op on hosted Supabase. `private.current_session_owner()`, owned by the migration role and executed by the evidence owner, matches the documented workaround. Do not transfer that function to `authenticated` or to the evidence owner. | Whether this hosted image emits the documented warning and whether `has_schema_privilege` stays false. |
| A `SECURITY DEFINER` function created by a migration is owned by `postgres` and bypasses RLS. Default execute includes `anon` unless revoked. `search_path` must be empty and names must be schema-qualified. | [Database functions](https://supabase.com/docs/guides/database/functions), accessed 6 December 2026 | Every definer function in this history sets `search_path = ''`. Public evidence functions are then revoked from `public` and granted to `authenticated`. Postflight must prove the private helpers are not executable by `anon` or `authenticated`. | Hosted function owners after the push. |
| `supabase db push --remote` applies files not present in `supabase_migrations.schema_migrations`, in timestamp order, and inserts the version after success. It asks for confirmation and prints a target. `--include-seed` must not be used on production. Direct dashboard edits desynchronize history. | [Deploy database migrations](https://supabase.com/docs/guides/deployment/database-migrations) and [CLI `db push`](https://supabase.com/docs/reference/cli/supabase-db-push), accessed 6 December 2026 | The executor is the hosted database role used by the CLI, which is `postgres` for a linked project. The files `GRANT` custom roles to `current_user` with `SET` before `SET ROLE`. That matches `postgres`. It does not match a role that cannot assume the owner it just created. | The linked project ref, the role shown as `current_user`, and any existing history rows. |
| Default `supabase db dump` excludes `auth` and `storage`, and excludes data and custom roles unless flags say otherwise. | [CLI `db dump`](https://supabase.com/docs/reference/cli/supabase-db-push), accessed 6 December 2026 | A schema-only dump is not an Auth backup and is not a custom-role-password backup. | Whether this project's plan has a dashboard backup. |

`mediaiq_migrator` is not created by these 27 files. It was a local rehearsal identity. Hosted `db push` does not create it. Do not invent that role on the host. The persistent `ADMIN` membership described in the November baseline applies to that rehearsal role, not to a role this history creates by that name.

`auth.uid()` returns the JWT `sub`, and it returns null when the token has no `sub`. Policies in this history compare the session id with the owner column. They do not use `auth.uid() is null` as an allow branch. Official RLS guidance says that allow branch would expose every row. Source: the same Row Level Security page.

Foreign keys to `auth.users` are checked as the owner of `auth.users`, not as the evidence role. The evidence migration states that this was not executed on the database where the comment was written. The later isolated Supabase apply did insert evidence for an Auth user. That is local evidence, not hosted evidence.

## Option B on a host

The application path is: Supabase Auth issues a signed session, the server client sends that user JWT, PostgREST verifies it and sets `authenticated`, `auth.uid()` reads the verified `sub`, and RLS plus the definer functions refuse a caller-supplied owner. Server actions call `requireProtectedSession` before evidence changes. The evidence pool does not use `service_role`.

That design is compatible with the documented hosted roles. Compatibility is not a hosted test.

`private.current_session_owner()` stays owned by `postgres` because that is the role that can read `auth.uid()` for a custom role. `EXECUTE` is limited to `mediaiq_evidence_owner`. `authenticated` must not own it and must not be able to replace it.

`mediaiq_evidence_owner` owns `private.mia_hold_count` and can change the two integers. The role is `NOLOGIN`. Runtime roles are not granted membership that lets them assume it. The integers are not owner identifiers. This remains a residual risk, not a reason to rewrite the migration during this milestone.

The reservation reader and counter are `NOLOGIN` and, after file 26, do not have `BYPASSRLS`. After file 27 the counter cannot select usage, reconciliation, or the hold table. The count function returns the two integers and is executable by the evidence owner.

Private MIA functions can still accept an owner UUID. Public wrappers pass the session identity, and `list_eligible_mia_reservations(uuid)` rejects an argument that is not the session. Runtime execute is revoked. A later `GRANT EXECUTE` to `authenticated` would reopen the argument. That grant is an operational prohibition, not a new migration.

Local `service_role` had `BYPASSRLS` and no privilege on the evidence, usage, reconciliation, or hold tables. Hosted `service_role` was not inspected. Postflight checks the grants. Do not claim they are already true on the host.

## Production gate, left closed

Opening the gate would be a later code change that removes the production and preview refusal, plus a hosted connection string for `mediaiq_evidence_writer` stored only in the deployment environment. That change needs all of the following, and this milestone does none of them:

- A separate owner approval after postflight passes.
- The writer password created outside SQL and stored as a secret. The migrations do not set it. A `LOGIN` role without a password is not proof that it cannot connect.
- `MEDIAIQ_EVIDENCE_DATABASE_URL` using that role, not `postgres`, not `service_role`, and not the security writer.
- Network restriction to the application runtime. The exact Supabase network-control screen depends on the plan and was not inspected.
- Statement timeout and connection limit 8, which the evidence migration already sets on the role.
- No provider key. Database migration and the pending-question path do not need one.

`MEDIAIQ_SECURITY_DATABASE_URL` is a different connection, for `mediaiq_security_writer`. Sign-in audit needs it. It is not the evidence gate. Setting it is still a production configuration change and is not done here. The signing key generated in file 8 must match `MEDIAIQ_AUDIT_SIGNING_KEY`. Reading that secret out of the database is an authorized post-migration operation. It must not be printed in CI logs or committed.

## Provider

Database migration does not call a provider. `private.mia_approved_provider` is created empty. With `MEDIAIQ_OPENAI_API_KEY` unset, a supported question stays pending and a recommendation is refused. That behavior was verified in the local browser. The quality-notes packet gap stays open and is not part of this migration.

Provider selection, terms, a production key, and a live benchmark remain separate gates.

## Monitoring

Nothing in this repository sends database telemetry to a third party, and this milestone does not enable a Supabase add-on or an uptime account.

During the migration window the signals are the CLI exit code, the preflight and postflight result sets, and the Supabase dashboard's database logs if the operator is already entitled to them. The dashboard log product was not configured here. `GET /api/health` remains process liveness. It does not prove that the database, Auth, or a provider is up.

Proposed thresholds, not implemented:

- Abort if any postflight `ok` value is false. That is a page-level incident, not a warning.
- Abort if the CLI reports a lock wait longer than the maintenance window. There is no in-repo lock alarm.
- After a later deployment, an authentication failure spike or an evidence error that is not the approved production-refusal message is a high severity incident. The evidence refusal message in production is expected until the gate is opened.
- Disk, CPU, memory, and connection alerts belong to the platform plan. Their existence on this project was not verified. Do not buy an add-on as part of this milestone.

Incident handling during the window is the runbook failure table. Preserve the CLI transcript with secrets removed, the postflight result, and the backup timestamp. User communication is the owner's decision. There are no production users served by this repository today.

## What must stay disabled

- Hosted migration, until the owner authorizes a named project after the preflight conditions pass.
- `supabase db push --include-seed`.
- Evidence connection in production and preview.
- Service-role and secret keys in the browser and in the evidence pool.
- Provider key, model selection, and provider terms.
- Vercel changes and deployment.
- Any edit to the 27 migration files as a shortcut around a failed push.

The execution procedure is `hosted-database-migration-runbook.md`. Backup limits are `hosted-database-backup-recovery.md`. Inspection SQL is `hosted-database-preflight.sql` and `hosted-database-postflight.sql`. Risks are `hosted-database-risk-register.md`. The owner list is `production-approval-checklist.md`.
