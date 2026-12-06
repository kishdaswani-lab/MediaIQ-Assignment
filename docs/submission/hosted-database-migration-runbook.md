# Hosted database migration runbook

This runbook is not authorization to run it. Execute it only after the owner approves a named Supabase project and the conditions in `hosted-database-risk-register.md` pass.

Do not run it against the local MediaIQ database on port 54322, and do not run it against ports 54329–54334.

Placeholders only. Do not paste a database URL, password, or key into this file, a shell transcript that will be committed, or a screenshot.

Accessed 6 December 2026. Command behavior is from [Deploy database migrations](https://supabase.com/docs/guides/deployment/database-migrations) and [CLI reference](https://supabase.com/docs/reference/cli/supabase-db-push).

## Phase A: Pre-migration

Stop if any line is false.

1. The owner has named the Supabase project reference in an approval record outside this repository. This runbook does not contain that reference.
2. The git revision to apply is the published revision the owner named. It contains the 27 files listed in `hosted-database-migration-readiness.md` and does not contain a later unreviewed migration.
3. `src/server/evidence/pool.ts` on that revision still refuses production and preview evidence connections.
4. No Vercel deploy, environment edit, or provider-key change is part of this window.
5. The operator has a maintenance window. The project is unavailable during a dashboard restore. Schema changes take locks. Treat the window as required even when the preflight row counts are zero.
6. The backup in `hosted-database-backup-recovery.md` is complete, stored outside the repository, and recorded with a timestamp.
7. The project plan and PITR status are written down. They are not assumed.
8. `MEDIAIQ_OPENAI_API_KEY` is not required and is not created.
9. The operator can read the CLI `Target:` line and can abort.

## Phase B: Preflight

Link only the approved project. `supabase link` stores project metadata on the operator machine. Do not commit `.supabase`, `.temp`, or a database URL.

```text
supabase link
supabase migration list --remote
supabase db push --dry-run --remote
```

Read the `Target:` line before answering any prompt. If the target is not the approved project, stop. Do not pass `--yes`. Do not pass `--include-seed`. Do not pass `--include-roles` unless a reviewed `supabase/roles.sql` exists. This repository does not use that file for these 27 migrations.

Run `hosted-database-preflight.sql` in the dashboard SQL editor or a direct `psql` session as the migration role. The script is read-only. Expected results before the first apply:

- `server_version` is PostgreSQL 17. The local proof is 17.12. Any other major version is a stop. A higher minor version is an owner decision, not an automatic go.
- `current_user` is `postgres`, or another role the owner has explicitly accepted as the CLI executor. It is not `mediaiq_migrator`. That role is not in this history.
- `anon`, `authenticated`, `authenticator`, `service_role`, and `postgres` exist.
- None of the `mediaiq_%` roles exist, unless a previous push of a prefix of this history is already recorded and the owner is resuming from the next version.
- `to_regclass` for `public.workspaces`, `public.audit_events`, `private.campaign_evidence`, and `private.mia_hold_count` is null on a first apply.
- `supabase_migrations.schema_migrations` is absent or empty on a first apply.
- `extensions.gen_random_bytes(32)` is callable. File 8 needs it.
- `auth.users` count is a number. A count above zero means the project already has accounts. Backup and restore capability for Auth is then mandatory. The CLI dump does not include `auth`.

Abort if the dry run lists any version outside the 27 files, a seed, or a vault change.

## Phase C: Migration

One operator. One push. Timestamp order. Do not edit a file that has started applying.

```text
supabase db push --remote
```

Confirm only after the target line matches the approved project. The CLI applies versions absent from `supabase_migrations.schema_migrations` and inserts each version after that file succeeds.

Abort and do not continue if:

- The target is wrong.
- Any statement returns an error.
- The CLI asks to repair history.
- A role, table, or policy already exists and the history row for that file is absent.
- The session is not the approved executor.

Partial failure: versions already listed as applied stay applied. The failed version is not applied if its transaction rolled back. Do not mark it applied with `supabase migration repair`. Repair changes the history table only and does not run or undo SQL. Use it only when the owner has proved the schema and the history disagree, which is scenario 11 in the rollback section of this file.

Do not rerun successful files by deleting history rows.

## Phase D: Postflight

Run `hosted-database-postflight.sql`. It is read-only. Every `ok` column must be true before any application traffic uses the new schema. A false row is a failed migration even if `db push` exited zero.

Required truths:

- All 27 versions are in `supabase_migrations.schema_migrations`.
- Evidence owner and reservation roles are `NOLOGIN` and not `BYPASSRLS`.
- Evidence writer and security writer are `LOGIN`, not `BYPASSRLS`, and have no password in the inspection output. The script must not select role passwords.
- `private.campaign_evidence` and the MIA tables have RLS enabled and forced.
- The five foundation tables have RLS forced.
- `private.current_session_owner()` is owned by `postgres`, is `SECURITY DEFINER`, has an empty `search_path`, and is not executable by `anon` or `authenticated`.
- `authenticated` cannot execute `private.count_unreconciled_mia_usage()`.
- `service_role` cannot select `private.campaign_evidence`, `private.mia_usage`, `private.mia_reservation_reconciliation`, or `private.mia_hold_count`.
- `private.mia_hold_count` has one row. The two integers are non-negative. The script prints the integers, not owner ids.
- `private.mia_approved_provider` has zero rows.
- `has_schema_privilege` for `mediaiq_evidence_owner` on schema `auth` is false. That is the documented hosted result. True would be a surprise to record, not a success by itself.

## Phase E: Application verification

Do this only after the owner also approves the application configuration. Database postflight does not require a deployment. The evidence gate stays closed until a separate approval.

If the owner approves a non-production application pointed at this host:

1. Sign up, confirm email, enroll TOTP through the application, and enter a current code. AAL2 is the session claim, not a screenshot of the setup key.
2. Upload one synthetic CSV. Save it. Read it back. Guided and Advanced show the same figures.
3. Upload an impossible date. The file is rejected and the saved count does not increase.
4. A second account cannot read, list, or delete the first account's evidence.
5. A supported question stays pending while the provider key is unset. A recommendation is refused.
6. Delete the synthetic evidence. The library, the old address, and the row count agree. No authentication-audit row is required for deletion.
7. Reservation release, if exercised, uses a synthetic hold. It does not call a provider.

Do not use a real customer file.

## Phase F: Acceptance

The migration is accepted only when all of these are true:

- Dry-run target matched the approved project.
- `db push` exited zero and the history has the 27 versions.
- Every postflight `ok` value is true.
- The application checks in Phase E passed, or the owner explicitly defers them because the evidence gate stays closed and no client is pointed at the host.
- The evidence pool still refuses production and preview.
- No provider call was made.
- The backup artifact is still retained.

`db push` exiting zero is not acceptance.

## Failure procedures

Detect a failure from the CLI error, a false postflight row, or an application denial that the local tests did not show.

Immediate action: stop the push, do not deploy, do not open the evidence gate, and keep the backup.

| # | Scenario | Detection | Action |
| --- | --- | --- | --- |
| 1 | Failure before any schema change | History still empty. No `mediaiq_%` role. | Fix the preflight cause. Do not repair history. |
| 2 | Failure after some files | `migration list` shows a prefix. The next file is absent. | Do not drop the applied prefix by hand. Restore the whole project from the pre-migration backup if the prefix is not acceptable, or get owner approval for a forward-fix migration. Do not edit the applied file. |
| 3 | Role creation fails | `CREATE ROLE` error, usually duplicate. | Stop. Identify the existing role. Do not drop a role that owns live objects unless the owner approves a restore. |
| 4 | Function replacement fails | Error in a `CREATE OR REPLACE` file. That version is absent from history if the transaction rolled back. | Rerun only after the cause is fixed in a new migration if the file was not applied. If the file is unedited and the error is environmental, fix the environment and push again. |
| 5 | RLS denies the owner | Postflight policies exist, but the application cannot read its own row. | Stop traffic. Compare `auth.uid()` with the stored owner using a count of mismatches, not a dump of user ids in a ticket. Forward-fix only with owner approval. |
| 6 | `auth.uid()` is null for a signed-in request | PostgREST is not receiving the user JWT, or the request is `anon`. | Stop. This is an application or key configuration fault. Do not grant `anon` access to evidence. |
| 7 | Upload fails | Server error after postflight is true. | Keep the gate diagnosis separate from the schema. Production still refuses the evidence URL by design. |
| 8 | Cross-owner test returns a row | Postflight grants or policies are wrong. | Stop. Treat it as a data-exposure incident. Do not open the project to more users. Restore if a forward-fix cannot be proved before the window ends. |
| 9 | Reservation functions fail | Postflight execute or hold-row check is false. | Stop MIA release. Evidence reads can stay closed. Do not grant the counter `BYPASSRLS`. |
| 10 | Application cannot authenticate | Auth settings or the security-writer connection, not the evidence schema. | Do not restore the database only to fix an environment variable. Confirm Auth still has its users before any restore. |
| 11 | History and schema disagree | A version is recorded and the object is missing, or the object exists and the version is missing. | Stop. `migration repair` only with owner approval and a named version. Repair does not execute SQL. |
| 12 | Restore is required | The prefix or the grants are unsafe and a forward-fix will not finish inside the window. | Follow `hosted-database-backup-recovery.md`. Do not restore over writes that happened after the backup unless those writes are abandoned on purpose. |

Reopen traffic only after the failed check is true and a second operator, or the owner, has read the postflight result.
