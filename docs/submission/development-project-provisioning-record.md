# Development project provisioning record

Local unpublished Milestone 10 verification. 6 December 2026.

This record does not authorize a migration, a schema change, a credential change, or a production connection.

## Owner authorization

The owner approved one Free project and later reported that it was created manually with the official Supabase CLI. The approved password is the project's database password until it is rotated or the project is deleted. It is not an application runtime credential. It was not read, printed, or copied into this repository.

## Project identity

Verified from `supabase projects list` on 6 December 2026. The list contains two projects. Only the new reference was used for database inspection.

| Item | Verified value |
| --- | --- |
| Name | mediaiq-assignment-dev |
| Reference | the hosted project |
| Organization ID | the hosted organization |
| Region | ap-southeast-1 |
| Status | ACTIVE_HEALTHY |
| Created | 2026-12-06T11:56:46.829302Z |
| Engine metadata | PostgreSQL 17, version 17.12.0.002, release channel ga |
| `version()` | PostgreSQL 17.12 on x86_64-pc-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit |
| Database name | postgres |
| Encoding | UTF8 |
| Collation and ctype | en_US.UTF-8 |
| Inspection role | supabase_read_only_user, for both current_user and session_user |

The preserved project remains in the list as `the preserved project`, reference `the preserved project`, region `ap-southeast-1`, status `ACTIVE_HEALTHY`. No command in this verification used that reference. Its metadata was not compared beyond the project list.

The CLI labels the new project's primary database `production`. That is the platform environment name, not MediaIQ production approval.

## Plan, compute, and backups

| Item | Result |
| --- | --- |
| Plan | UNKNOWN. The project list has no plan field. |
| Compute | UNKNOWN. The project list has no compute field. `postgres-config get` returned no config overrides. An empty override list does not identify Nano. |
| PITR | Off. `pitr_enabled` is false. |
| Backup list | Empty. |
| `walg_enabled` | True. This is not a restorable backup. |

No plan, compute, backup, or PITR setting was changed. The empty backup list is consistent with a new Free project and also with a new paid project before its first daily backup. It does not prove the plan.

## Database baseline

The read-only query used `supabase db query --read-only` against `the hosted project` only, with an isolated working directory. The repository `supabase/config.toml` and the existing link file were not modified.

| Check | Result |
| --- | --- |
| `supabase_migrations.schema_migrations` | Absent. A count against that table failed with `42P01` because the relation does not exist. |
| Schema `private` | Absent. |
| `public` tables, views, and materialized views | None. |
| Public policies | 0. |
| Public user triggers | 0. |
| MediaIQ roles | None. |
| MediaIQ functions | None. `public.rls_auto_enable()` is also absent. |
| `public.workspaces`, `public.audit_events`, `private.audit_event_types`, `private.security_attempts`, `public.campaign_evidence`, `private.mia_usage`, `private.mia_hold_count`, `private.current_session_owner()` | All absent. |

Platform extensions present: `pg_stat_statements` 1.11, `pgcrypto` 1.3, `plpgsql` 1.0, `supabase_vault` 0.3.2, `uuid-ossp` 1.1. These are Supabase-managed, not MediaIQ objects.

## Auth and Storage

Aggregate counts only. No identities or object contents were read.

| Count | Value |
| --- | --- |
| Auth users | 0 |
| Auth identities | 0 |
| MFA factors | 0 |
| MFA AMR claims | 0 |
| Storage buckets | 0 |
| Storage objects | 0 |

## Standard roles

Observed attributes. Nothing was changed.

| Role | Login | Superuser | Bypass RLS | Inherit | Create role | Create DB |
| --- | --- | --- | --- | --- | --- | --- |
| anon | no | no | no | yes | no | no |
| authenticated | no | no | no | yes | no | no |
| authenticator | yes | no | no | no | no | no |
| service_role | no | no | yes | yes | no | no |
| postgres | yes | no | yes | yes | yes | yes |
| supabase_admin | yes | yes | yes | yes | yes | yes |
| supabase_auth_admin | yes | no | no | no | yes | no |
| supabase_storage_admin | yes | no | no | no | yes | no |
| supabase_read_only_user | yes | no | yes | yes | no | no |

`postgres` is not a superuser and has `CREATEDB` and `CREATEROLE`. That catalog shape was not tested with `SET ROLE`. It is not proof that a later migration session can apply all 27 files.

## Migration readiness

The new database is empty of MediaIQ objects and has no migration history. It is a suitable target for a separately authorized rehearsal of all 27 files, in timestamp order, against reference `the hosted project` only.

That rehearsal is not authorized by this record. Before it starts, a person must read the CLI target line and confirm the reference. The data must stay synthetic. There is no listed backup and PITR is off, so a failed rehearsal is rebuilt or discarded, not restored. Do not use this database for production evidence.

## Unknowns

- Organization plan and whether this project is on the Free plan.
- Compute size, including whether it is Nano.
- Whether the first backup will ever be produced. The current list is empty.
- Whether hosted `postgres` can execute the later migrations. Catalog attributes were read. A migration session was not opened.
- Sales tax or any charge created by the manual project creation. This verification did not open billing.

## Unchanged

No migration, DDL, DML, role change, grant change, credential change, environment-file change, Vercel change, deployment, or provider call was made. The local database on port 54322 and ports 54329–54334 were not used. Owner decision register v1.3 was not edited. Nothing was staged or committed.
