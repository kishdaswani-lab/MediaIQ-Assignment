# Hosted database preflight results

**Development recommendation: CONDITIONAL GO.**

**Production recommendation: NO-GO.**

This is an inspection of `the preserved project`, reference `the preserved project`. It is a development candidate. It is not an approved production database, and this note does not authorize a migration.

The CLI project list returned one project, and that project is this reference. Queries used `supabase db query --read-only --remote=the preserved project`. The session role was `supabase_read_only_user`. No DDL, DML, backup, or `db push` was run.

`supabase/.temp/linked-project.json` now names this project. It stores the reference and name only. It is gitignored. A later CLI command in this checkout can resolve this project. That file is not migration authorization.

The CLI labels the target `production`. That means the project's primary database, not a preview branch. It is not a MediaIQ production approval.

## Identity

| Field | Result |
| --- | --- |
| Name | the preserved project |
| Reference | the preserved project |
| Organization id | `the hosted organization` |
| Region | `ap-southeast-1` (Southeast Asia, Singapore) |
| Status | `ACTIVE_HEALTHY` |
| Created | 2026-11-17 |
| Database | `postgres` |
| Version | PostgreSQL 17.12, `aarch64-unknown-linux-gnu` |
| Engine metadata | `17.12.0.000`, release channel `ga` |
| Encoding | UTF8 |
| Collation | `en_US.UTF-8` |
| Inspection role | `supabase_read_only_user`, login, `BYPASSRLS`, not superuser |
| Plan and compute | Not returned by `projects list`. The dashboard report of Free and Nano was not confirmed or contradicted by the API fields received. |
| GitHub connection | Not read by a CLI command. The dashboard report of no connection was not contradicted. |

## Dashboard comparison

| Dashboard observation | Inspection |
| --- | --- |
| Free plan | UNKNOWN from the API |
| Nano compute | UNKNOWN from the API |
| No migrations | PASS for CLI history. `supabase_migrations.schema_migrations` is absent. |
| No GitHub connection | UNKNOWN |
| No backups | PASS. `backups list` returned an empty backup list and `pitr_enabled` false. `walg_enabled` is true, which is not a restorable backup. |

## What already exists

No `mediaiq_%` roles. No campaign evidence, MIA, hold-count, or audit-signing-key tables.

These objects are already present, with zero user rows except 18 catalog rows in `private.audit_event_types`:

- `public.workspaces`, `workspace_members`, `businesses`, `business_members`, `industry_taxonomy`: RLS on, FORCE RLS off, owner `postgres`, zero rows.
- `public.audit_events`: RLS on and forced, zero rows.
- `private.audit_event_types`: RLS off, 18 rows.
- `private.security_attempts`: RLS off, zero rows.
- Foundation and early audit functions, owned by `postgres`, with `search_path=""`. Several are `SECURITY DEFINER`, including `public.create_workspace`, `public.create_business`, `public.record_security_event`, and `public.consume_security_attempt`.
- Foundation policies for `authenticated`, and the foundation triggers plus `audit_events_immutable` and `audit_events_limit_anonymous`.
- `public.rls_auto_enable`, a platform function, `SECURITY DEFINER`, `search_path=pg_catalog`.

`authenticated` has the expected table privileges on those foundation tables. `anon` has none of those table privileges. `service_role` does not have `SELECT`, `INSERT`, `UPDATE`, or `DELETE` on them. It does have `TRUNCATE`, `TRIGGER`, `REFERENCES`, and `MAINTAIN`. `service_role` also has `BYPASSRLS`. `TRUNCATE` is not limited by RLS.

`auth.users`, `auth.identities`, `auth.mfa_factors`, and `auth.mfa_amr_claims` are all count 0. `storage.buckets` and `storage.objects` are count 0.

`extensions.gen_random_bytes(integer)` exists. `pgcrypto` 1.3 is installed. The generator was not called.

Schema owners: `auth` and `storage` are `supabase_admin`. `public` is `pg_database_owner`. `private` and `extensions` are `postgres`.

`postgres` is login, not superuser, `CREATEDB`, `CREATEROLE`, and `BYPASSRLS`. `authenticator` is a member of `anon`, `authenticated`, and `service_role`, without admin option. `postgres` has admin option on those three roles. This inspection did not run as `postgres` and did not test `SET ROLE`.

## Migration comparison

History table: absent. Objects from the start of the history: present. A push of all 27 files would try file 1 first and fail on `CREATE TABLE` for names that already exist. File 5, which drops `private.security_attempts`, would not be reached.

| Versions | Hosted history | Objects | Assessment |
| --- | --- | --- | --- |
| 20261118020645 through 20261119131500 | Absent | Foundation, audit catalog, `security_attempts`, and `limit_anonymous_audit_events` are present. Names and security attributes match those files. Function bodies were not text-compared. | Object conflict. Not safe to replay. |
| 20261119143000 through 20261206023000 | Absent | Security roles, evidence, MIA, hold count, and `current_session_owner` are absent. `security_attempts` is still present, so file 5 has not been applied. | Not applied. Blocked by the earlier conflict. |

## Gates

| Gate | Result |
| --- | --- |
| Project identity | PASS |
| Database version | PASS. PostgreSQL 17.12. |
| Migration history | FAIL. Objects exist and `schema_migrations` does not. |
| Existing objects | FAIL for a full push. |
| Migration executor | PASS for the catalog attributes of `postgres`. The inspection role was `supabase_read_only_user`. `SET ROLE` was not tested. |
| Managed roles | PASS. They match the documented hosted roles. |
| Auth preservation | PASS for current data. There are no Auth users, factors, or Storage objects. |
| Backup | FAIL. No backup is listed and PITR is off. |
| Recovery | FAIL. There is no demonstrated restore path. |
| Security catalog | PASS for the early foundation shape. FORCE RLS is not yet applied. `service_role` can `TRUNCATE` the foundation tables. |
| Prepared preflight file | NOT RUN verbatim. Equivalent read-only checks were run. `gen_random_bytes` was not called. |
| Application gate | PASS. The production evidence pool was not changed and still refuses production and preview. |

## Backup

`supabase backups list --remote=the preserved project` returned region `ap-southeast-1`, `walg_enabled` true, `pitr_enabled` false, and an empty backup list. No backup was created. A default CLI dump would still exclude `auth` and `storage`. Nothing was dumped.

## Development and production

This project can remain the development candidate only if the owner reconciles the existing foundation and audit objects with migration history before any push. A blind `supabase db push` is a NO-GO.

A future production project needs a separate approval. This Free-plan candidate has no listed backup and no PITR. It must not receive production evidence, a provider key, or a deployment.

Owner decision register v1.3 was not edited. These notes are local and unpublished.
