# Foundation migration reconciliation

Local unpublished Milestone 8B assessment. This file is not authorization to migrate, repair history, or change the hosted project.

Inspection date: 6 December 2026.

Repository: `main` at `0f04d379d52302da09cb17c676013419fc610578`, matching `origin/main` at the start of this inspection. Owner decision register v1.3 was not modified.

## Hosted target

| Item | Verified value |
| --- | --- |
| Name | the preserved project |
| Reference | the preserved project |
| Organization slug | the hosted organization |
| Region | ap-southeast-1 |
| Status | ACTIVE_HEALTHY |
| Database | postgres |
| Engine metadata | 17.12.0.000 |
| `version()` | PostgreSQL 17.12 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit |
| Encoding | UTF8 |
| Collation and ctype | en_US.UTF-8 |
| Inspection role | `supabase_read_only_user` (`session_user` and `current_user`) |
| CLI target label | `production` |

The CLI label means the project's primary database. It is not MediaIQ production approval. The authenticated project list contained this reference and no other project. Every hosted call used `--remote=the preserved project` after that check. SQL ran only with `supabase db query --read-only`.

## First four migration files

1. `20261118020645_mediaiq_workspace_business_foundation.sql`
2. `20261118055402_foundation_security_hardening.sql`
3. `20261119130000_auth_security_audit.sql`
4. `20261119131500_limit_anonymous_audit_events.sql`

The repository has 27 migration files. `supabase_migrations.schema_migrations` does not exist. None of the 27 versions is recorded.

Working-tree line endings: files 1 and 2 are CRLF. Files 3 and 4 are LF. Git index text for all four is LF (`text=auto`).

## What a repeat would do

None of the four files is safe to execute again on this project.

- File 1 uses `create schema if not exists`, then unconditional `create table`, `create index`, `create trigger`, and `create policy`. Those statements would fail on the existing objects. `create or replace function` would overwrite the current bodies, including the hardened file 2 bodies.
- File 2 drops `private.statement_runs_as_trusted_creator(text, integer)`, which is already absent, so the drop would fail. Its new triggers already exist.
- File 3 creates tables that already exist and inserts the 18 catalog keys that already exist.
- File 4 replaces one function, which is repeatable, then creates a trigger that already exists.

`create or replace` is the only repeatable statement class. A full replay is not idempotent.

## Comparison method

Tables, columns, constraints, indexes, RLS, policies, triggers, function signatures, function bodies, owners, `search_path`, security mode, grants, default privileges, comments, and the audit-type seed were read from the catalog and compared with the SQL. Function bodies were compared by MD5 with the source between `$$` markers. PostgreSQL deparse is not required to match the source text character for character.

Classifications:

- EXACT MATCH: stored definition matches the migration result, including a body whose only stored difference is CRLF versus LF.
- FUNCTIONALLY EQUIVALENT: same behavior, with a non-material catalog rendering difference.
- DRIFTED, MISSING, EXTRA, and UNKNOWN are unused for MediaIQ objects in the final four-file result. Platform objects are listed separately and are not migration drift.

## Object matrix

| Migration | Object | Expected definition | Actual definition | Classification | Security difference | Recommended action |
| --- | --- | --- | --- | --- | --- | --- |
| 20261118020645 | schema `private` | Owner `postgres`. `USAGE` to `authenticated` and `service_role`. No `PUBLIC` usage. | Same ACL. | EXACT MATCH | None. | Eligible for history without replay. |
| 20261118020645 | `public.workspaces` | Columns `id uuid` PK default `gen_random_uuid()`, `name text` not null, `owner_user_id uuid` null FK `auth.users`, `created_at timestamptz` not null default `pg_catalog.now()`. Owner `postgres`. RLS on. FORCE off. `authenticated` has `SELECT`, `UPDATE` only. | Same columns and constraints. Default renders as `now()`. RLS on, FORCE off, owner `postgres`. Same `authenticated` grants. | FUNCTIONALLY EQUIVALENT | `service_role` retains `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`. See the privilege section. | No schema correction. Separate privilege decision. |
| 20261118020645 | `public.workspace_members` | `id`, `workspace_id` not null FK, `user_id` not null FK `auth.users`, `role`, `status`, `created_at`. Unique `(workspace_id, user_id)`. Checks for Admin/Member/Viewer and Active/Invited/Suspended. RLS on, FORCE off. `authenticated` has select, insert, update, delete. | Same. Unnamed FKs are `*_fkey`. Checks render with `= ANY (ARRAY[...])`. Default renders as `now()`. | FUNCTIONALLY EQUIVALENT | Same `service_role` remainder. | No schema correction. |
| 20261118020645 | `public.industry_taxonomy` | `id`, `industry_name` not null, nullable `parent_industry_id` self-FK, nullable `taxonomy_version`. Check `parent_industry_id is distinct from id`. RLS on, FORCE off. `authenticated` has `SELECT` only. | Same. | FUNCTIONALLY EQUIVALENT | Same `service_role` remainder. | No schema correction. |
| 20261118020645 | `public.businesses` | Thirteen columns from the file, currency check `^[A-Z]{3}$`, FKs to workspace and taxonomy. RLS on, FORCE off. `authenticated` has `SELECT`, `UPDATE`. | Same column order, nullability, and check. Default renders as `now()`. | FUNCTIONALLY EQUIVALENT | Same `service_role` remainder. | No schema correction. |
| 20261118020645 | `public.business_members` | `id`, `business_id` FK, `user_id` FK `auth.users`, role Admin/Analyst/Viewer, status Active/Invited/Suspended, unique pair. RLS on, FORCE off. Full DML for `authenticated`. | Same. | FUNCTIONALLY EQUIVALENT | Same `service_role` remainder. | No schema correction. |
| 20261118020645 | Secondary indexes | Seven named btree indexes in the file. | All seven exist with the same columns. Primary-key indexes also exist. | EXACT MATCH | None. | No change. |
| 20261118020645 | Thirteen foundation policies | Names, `authenticated`, commands, and `USING` / `WITH CHECK` expressions in the file. No insert or delete policy on workspaces, businesses, or taxonomy. | Same 13 names, roles, and commands. Expressions are the canonical deparse, with column qualification and `AS uid`. | FUNCTIONALLY EQUIVALENT | None. | No change. |
| 20261118020645 | Nine foundation triggers | The file's before-row triggers on membership, taxonomy, workspace owner, business update, workspace change, industry delete, industry pair, and business-member workspace. | All nine enabled. Event sets match. Catalog orders `OR` events canonically. | EXACT MATCH | None. | No change. |
| 20261118020645 | Ten unreplaced private functions | `set_business_updated_at`, four `has_*` helpers, three `enforce_*` functions, `prevent_workspace_owner_change`, `prevent_business_workspace_change`, `prevent_referenced_industry_delete`. Signatures, language, volatility, security mode, empty `search_path`, owner `postgres`, and execute grants from the file. | Bodies match the file bytes. `has_*` execute is `postgres` and `authenticated` only. Trigger functions also grant `service_role`. Definer flags match. `search_path=""`. | EXACT MATCH | None. | No change. |
| 20261118020645 | Comments | Table, column, constraint, policy, and creator-function comments in the file. | All 23 comments match the file text. | EXACT MATCH | None. | No change. |
| 20261118055402 | `private.prevent_self_membership_change()` | Replaced body uses `pg_trigger_depth()`, not `statement_runs_as_trusted_creator`. Invoker, empty `search_path`. | Body matches file 2. Trigger depth is present. The old helper call is absent. | EXACT MATCH | None. | No change. |
| 20261118055402 | `private.statement_runs_as_trusted_creator(text, integer)` | Dropped. | Absent. | EXACT MATCH | None. | Do not recreate it. |
| 20261118055402 | `private.grant_workspace_owner_membership()` | After-insert invoker trigger function. Execute to `authenticated` and `service_role`. | Body, owner, security, and grants match. | EXACT MATCH | None. | No change. |
| 20261118055402 | `private.grant_business_creator_membership()` | After-insert invoker trigger function. | Body and grants match. | EXACT MATCH | None. | No change. |
| 20261118055402 | `private.protect_workspace_owner_membership()` | Before update/delete invoker trigger function. | Body and grants match. | EXACT MATCH | None. | No change. |
| 20261118055402 | Three hardening triggers | `workspaces_grant_owner_membership`, `businesses_grant_creator_membership`, `workspace_members_protect_owner`. | All three enabled and pointed at those functions. | EXACT MATCH | None. | No change. |
| 20261118055402 | `public.create_workspace(text)` | Hardened body inserts the workspace only. Membership is left to the trigger. Definer, empty `search_path`, execute only for `authenticated`. | Body matches file 2. It does not insert into `workspace_members`. ACL is `postgres` and `authenticated`. | EXACT MATCH | `service_role` cannot execute it. | No change. |
| 20261118055402 | `public.create_business(uuid, text, text, text, uuid, uuid, text, text, text, text)` | Hardened body inserts the business only. Same security and grant shape. | Body, signature, and ACL match. | EXACT MATCH | `service_role` cannot execute it. | No change. |
| 20261119130000 | `private.audit_event_types` | `event_type text` PK, `module text` not null. No RLS. Revoke from `public`, `anon`, `authenticated`, and `service_role`. | Same columns. Owner `postgres`. RLS off. Owner-only ACL. | EXACT MATCH | None. | No change. |
| 20261119130000 | Audit-type seed | Eighteen `auth.*` types, module `auth`. | Those eighteen rows and no others. | EXACT MATCH | None. | No change. |
| 20261119130000 | `public.audit_events` | Twelve columns, named FKs, five named checks, three indexes, RLS on and FORCE on. `authenticated` has `SELECT` only. | Same columns, names, checks, indexes, RLS, and FORCE. `now()` and `'{}'::jsonb` defaults. `authenticated` has `SELECT` only. | FUNCTIONALLY EQUIVALENT | `service_role` has no privilege, matching the file's revoke. | No schema correction. |
| 20261119130000 | `audit_events_select_own` | `SELECT` to `authenticated` where `actor_user_id = auth.uid()`. | Same role and command. Deparse adds `AS uid`. | FUNCTIONALLY EQUIVALENT | None. | No change. |
| 20261119130000 | `private.prevent_audit_mutation()` | Invoker trigger function, empty `search_path`. The file does not revoke `PUBLIC`. | Body matches after CRLF normalization. `proacl` is null, so the default `PUBLIC` execute remains. Schema `private` has no `PUBLIC` usage. | EXACT MATCH | `authenticated` has schema usage, so default execute applies. The function only raises. | Accept the file's omission. |
| 20261119130000 | `audit_events_immutable` | Before update or delete, enabled. | Enabled. Catalog event order is delete or update. | EXACT MATCH | None. | No change. |
| 20261119130000 | `private.security_attempts` | Identity `bigint` always, `action`, `subject_hash`, `created_at` default `pg_catalog.now()`. Lookup index. No grants to API roles. | Identity always. Default renders as `now()`. Owner-only ACL. RLS off. Index matches. | FUNCTIONALLY EQUIVALENT | None. | No schema correction. |
| 20261119130000 | `private.security_attempts_id_seq` | Identity sequence created by the column. | Owned by `postgres`. | FUNCTIONALLY EQUIVALENT | Owner-only. | Do not treat it as an extra table. |
| 20261119130000 | `public.record_security_event(text, text, text, text, jsonb, text, text)` | Definer, empty `search_path`, two trailing defaults `null`. Execute for `anon` and `authenticated` only. | Body matches after CRLF normalization. Defaults are `NULL::text`. Default count 2. ACL is `postgres`, `anon`, `authenticated`. | EXACT MATCH | `service_role` cannot execute it. | No change. |
| 20261119130000 | `public.consume_security_attempt(text, text)` | Definer, empty `search_path`. Execute for `anon` and `authenticated` only. | Body and ACL match after CRLF normalization. | EXACT MATCH | `service_role` cannot execute it. | No change. |
| 20261119131500 | `private.limit_anonymous_audit_events()` | Invoker, empty `search_path`. Execute revoked from `public`, `anon`, `authenticated`, and `service_role`. | Body matches after CRLF normalization. ACL is owner-only. | EXACT MATCH | Runtime roles cannot execute it. The trigger still fires as the table owner. | No change. |
| 20261119131500 | `audit_events_limit_anonymous` | Before insert, enabled. | Enabled and pointed at that function. | EXACT MATCH | None. | No change. |

Zero rows in `workspaces`, `workspace_members`, `businesses`, `business_members`, `industry_taxonomy`, `audit_events`, and `security_attempts`. The seed table has 18 rows.

Later MediaIQ objects are absent: `public.campaign_evidence`, `private.mia_usage`, `private.mia_hold_count`, `private.audit_signing_key`, `private.current_session_owner()`, and every `mediaiq_%` role. That absence is expected. Files 5 through 27 have not been applied. File 5 would drop `security_attempts`, `record_security_event`, and `consume_security_attempt`.

## Migration summary

Counts below are catalog objects: schema, table, secondary index, policy, trigger, function, the audit seed set, the identity sequence, and the helper file 2 drops. Comments were checked and match, and they are not counted again.

| Migration | Exact matches | Equivalent | Drifted | Missing | Extra | Overall |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 20261118020645 | 27 | 18 | 0 | 0 | 0 | FUNCTIONALLY EQUIVALENT |
| 20261118055402 | 10 | 0 | 0 | 0 | 0 | EXACT MATCH |
| 20261119130000 | 10 | 4 | 0 | 0 | 0 | FUNCTIONALLY EQUIVALENT |
| 20261119131500 | 2 | 0 | 0 | 0 | 0 | EXACT MATCH |

File 1 exact objects are the schema, seven secondary indexes, nine triggers, and ten functions. Its equivalent objects are the five tables and thirteen policies. File 2 exact objects are six functions, three triggers, and the confirmed absence of `statement_runs_as_trusted_creator`. File 3 exact objects are `audit_event_types`, the seed, three functions, one trigger, and four indexes. Its equivalent objects are `audit_events`, its policy, `security_attempts`, and the identity sequence. File 4 exact objects are one function and one trigger.

The equivalent results are catalog rendering: `pg_catalog.now()` stored as `now()`, `IN` checks stored as `ANY`, unnamed foreign-key names, policy deparse, and the identity sequence PostgreSQL creates for `generated always as identity`. No security predicate differs.

Platform objects outside the four files: extensions `pg_stat_statements` 1.11, `pgcrypto` 1.3, `plpgsql` 1.0, `supabase_vault` 0.3.2, and `uuid-ossp` 1.1; `public.rls_auto_enable()`; and the enabled event triggers `ensure_rls`, `issue_graphql_placeholder`, `issue_pg_cron_access`, `issue_pg_graphql_access`, `issue_pg_net_access`, `pgrst_ddl_watch`, and `pgrst_drop_watch`. These are Supabase-managed. They are not MediaIQ drift.

## Origin

Function bodies from files 1 and 2 match the working-tree CRLF bytes. Bodies from files 3 and 4 match the repository LF text with CRLF stored. Comments match the file text. The hardened function bodies are present and the dropped helper is absent.

PostgreSQL does not retain a creation timestamp or an executor identity for these objects. There is no migration history row. Original object creation method cannot be established from available evidence.

The definitions are consistent with these four repository files having been executed. They are not consistent with an unrelated hand-built schema. That consistency is not proof that the Supabase CLI, the SQL editor, or `psql` was the tool.

## `service_role` TRUNCATE

`service_role` has `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` on `workspaces`, `workspace_members`, `businesses`, `business_members`, and `industry_taxonomy`. It does not have `SELECT`, `INSERT`, `UPDATE`, or `DELETE` on those tables. `anon` has none of those privileges. `authenticated` has only the DML named in file 1.

The grant is table-specific in `pg_class.relacl`. It is not inherited through a role membership. `postgres` is a member of `service_role` with the admin option, and `authenticator` is a member without it. Membership does not create this ACL entry. `PUBLIC` has no table privilege on these relations.

Current default privileges for tables created by `postgres` in `public` are:

- `postgres`: all table privileges.
- `anon`, `authenticated`, and `service_role`: `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` only.

That is the documented Supabase remainder after Data API exposure grants are removed. Official description: [Securing your API](https://supabase.com/docs/guides/api/securing-your-api), read 6 December 2026. The five foundation ACLs match that default plus file 1's revoke from `public`, `anon`, and `authenticated`, and its later grants to `authenticated`. File 1 does not revoke `service_role` on those tables.

File 3 does revoke `service_role` on `audit_events`, `audit_event_types`, and `security_attempts`. Those three objects do not have the `service_role` remainder.

Classification: expected Supabase-managed behavior, left in place by the repository because the foundation grants never revoke it. It is not an unexplained extra grant and it is not a reason to reject the definition match.

Risk: RLS does not apply to `TRUNCATE`. `service_role` also has `BYPASSRLS` and is `NOLOGIN`. A session that can assume it can empty those five tables. PostgREST does not use `TRUNCATE`. This inspection did not test `SET ROLE`.

Recommended action: separate owner-approved remediation if this privilege is unwanted. Do not hide it inside history reconciliation. A fresh apply of file 1 on a project with the same defaults would produce the same remainder.

## Backup and counts

`supabase backups list --remote=the preserved project` returned region `ap-southeast-1`, `walg_enabled` true, `pitr_enabled` false, and `backups` empty. No backup was created. `walg_enabled` is not a restorable backup.

Aggregate counts: Auth users 0, identities 0, MFA factors 0, MFA AMR claims 0, storage buckets 0, storage objects 0. No identities were listed. An empty project is not a recovery point.

Plan, compute size, and GitHub connection were not returned by the project list. The dashboard's Free, Nano, and no-GitHub statements remain unverified. The empty backup list is directly verified and does not by itself prove the plan.

Official Free plan terms, read 6 December 2026 from [billing](https://supabase.com/docs/guides/platform/billing-on-supabase) and [pricing](https://supabase.com/pricing): two active free projects across organizations where the account is Owner or Administrator, and free projects pause after a week of inactivity. This account's remaining free-project quota was not queried.

## Path assessment

### Path A: reconcile history

Viable for a later, separately authorized metadata write. The four files' resulting objects are present and match. No schema correction is required before recording those versions. Recording them is not justified by names alone. It is justified by signatures, bodies, policies, constraints, grants, RLS, triggers, comments, and the seed.

Do not replay the four files. Do not record versions from `20261119143000` onward. History reconciliation does not remove `service_role` `TRUNCATE` and does not create a backup.

### Path B: new empty development project

This is the safest place to apply all 27 files, because the apply can start from an empty migration history. This project stays unchanged. A second free project may fit the published two-project allowance, but that quota was not inspected and must not be assumed. A new free project would also have no daily backup and could pause after inactivity. Paid backup settings require a plan change, which is not authorized. No project was created.

### Path C: replace the schema

NO-GO. Dropping the foundation would be destructive, there is no backup and no down migration, and a partial drop would leave an inconsistent catalog. The 18 seed rows and zero user rows do not make that safe. No destructive script was prepared.

## Future history design

This is documentation only. It is not a command and it is not authorized.

1. The only eligible versions are `20261118020645`, `20261118055402`, `20261119130000`, and `20261119131500`.
2. They are eligible because their final objects match this report and replaying them would fail on existing objects.
3. No object needs a schema correction first. The `service_role` remainder is a separate security decision.
4. Exclude every later version. File `20261119143000` drops objects that are still present.
5. Before any history write, repeat this read-only comparison. Abort if a body, policy, grant, seed count, or RLS flag differs.
6. After a history write, read the history catalog and confirm exactly those four versions, in timestamp order, with no others.
7. Abort if the tool would execute SQL, if the target reference differs, or if this comparison is no longer current.
8. Do not continue into the fifth migration in that same step.

`SET ROLE` as hosted `postgres` was not tested. Catalog attributes show `postgres` can log in, is not a superuser, and has `CREATEDB`, `CREATEROLE`, and `BYPASSRLS`. That is not proof that a future migration session can create objects.

## Unknowns

- Which client executed the four files.
- Whether the project plan is Free and whether compute is Nano.
- Whether GitHub integration is absent.
- Whether a future CLI session as `postgres` can apply file 5.
- Whether any backup exists outside the CLI backup list. The list itself is empty.
- A restore has not been demonstrated.

## Execution declaration

No hosted schema, migration history, role, grant, row, backup, credential, Vercel setting, or application configuration was changed. The production evidence connection was not opened. The local MediaIQ database and ports 54329–54334 were not used.
