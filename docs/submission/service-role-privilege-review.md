# Service-role privilege review

Local unpublished record. Updated 7 December 2026 for Milestone 11D. The hosted database was not changed.

## Target

Read-only inspection used `the hosted project` only. The project is `mediaiq-assignment-dev` in organization `the hosted organization`, region `ap-southeast-1`, status `ACTIVE_HEALTHY`, PostgreSQL 17.12. The query target line was `Target: project the hosted project`. The connection role was `supabase_read_only_user`.

Repository branch `main`, HEAD `0f04d379d52302da09cb17c676013419fc610578`. The ordered checksum of the original 27 migration files remains `e31da108d45510b261582d70b589b6f1088645b7532fea34c7ef44501d533594`.

## Verified privilege state

All five foundation tables are owned by `postgres`. Row-level security is enabled and forced. `PUBLIC` and `anon` have no table privilege. Every `service_role` privilege below is a direct grant from `postgres`.

| Table | `authenticated` now | `service_role` now | `service_role` after the proposed migration |
| --- | --- | --- | --- |
| `public.workspaces` | `SELECT`, `UPDATE` | all eight privileges | none |
| `public.workspace_members` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | all eight privileges | none |
| `public.businesses` | `SELECT`, `UPDATE` | all eight privileges | none |
| `public.business_members` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | all eight privileges | none |
| `public.industry_taxonomy` | `SELECT` | all eight privileges | none |

The eight privileges are `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN`. `service_role` cannot log in, inherits, is not a superuser, and has `BYPASSRLS`.

## Origin of the existing grants

There is no global table default. `pg_default_acl` for role `postgres` in schema `public` grants all eight privileges to `anon`, `authenticated`, and `service_role`. A separate default for `supabase_admin` in schema `public` grants the same eight privileges, with `supabase_admin` as grantor.

The five tables were created by `postgres`. Their `service_role` grantor is `postgres`, so the `supabase_admin` default did not supply these rows. `20261118020645` revokes the privileges from `public`, `anon`, and `authenticated`, then grants the narrower authenticated set. It does not revoke `service_role`. No later applied migration does either.

MediaIQ public tables are created while the migration session role is `postgres`, except where a file explicitly changes role. Later public tables in this repository are not created under another role. Private tables created as `mediaiq_evidence_owner` do not use the `postgres` public default. That role has no table default ACL.

A disposable PostgreSQL 17 test showed that a global default and a schema-specific default are combined, not substituted. The hosted catalog has no global table default, so the schema-specific `postgres` entry is the complete source for public tables created by `postgres`. Revoking `service_role` from that entry does not change the `supabase_admin` entry. A table created by another role in the test still received `service_role` from that role's own default.

## Application dependencies

No application path uses `service_role` on these tables. Evidence and MIA calls use the publishable key and the signed-in user. The browser client does not reference the tables. The evidence pool does not use a service-role fallback. `src` has no workspace, business, membership, or taxonomy query. There is no Edge Function.

## Dashboard, Data API, and other platform paths

Official Supabase role documentation says dashboard queries execute as `postgres`, not as `dashboard_user` or `service_role`. `postgres` owns these tables, and the proposed migration does not remove owner privileges. The SQL Editor was not clicked, and the Table Editor was not clicked.

The Data API uses `authenticator` and then the JWT role. A secret key becomes `service_role`. Official guidance says that role still needs a grant, and that revoking the grant removes secret-key access. The application does not send that key to these tables. Signed-in requests use `authenticated`, whose grants are unchanged.

Auth and Storage use their own schemas and default ACLs. The proposed default change is limited to role `postgres` in schema `public` and to tables. Migration execution continues as `postgres`.

## Realtime

`supabase_realtime` exists and does not publish every table. No public table is in a publication. Current Realtime delivery does not include these tables.

Official Postgres Changes documentation says a subscriber receives events only when the table is in the publication and the subscriber's role has `SELECT`. `authenticated` keeps `SELECT`. A future `service_role` subscriber would fail that grant check. This review did not add a table to the publication.

## Trigger helpers

`private.statement_runs_as_trusted_creator(text, integer)` is dropped by `20261118055402` and is not present on the hosted database.

The remaining helpers return `trigger`, have an empty `search_path`, are owned by `postgres`, and grant `EXECUTE` to `authenticated` and `service_role`. Each is attached to at least one trigger.

Security invoker: `prevent_self_membership_change`, `grant_workspace_owner_membership`, `grant_business_creator_membership`, `prevent_workspace_owner_change`, `prevent_business_workspace_change`, `protect_workspace_owner_membership`.

Security definer: `enforce_industry_parent`, `enforce_business_industry_pair`, `enforce_business_member_workspace`, `prevent_referenced_industry_delete`. These read foundation rows as the owner and raise exceptions. They do not return those rows to the caller.

On disposable PostgreSQL 17, calling a trigger function as an ordinary statement failed with SQLSTATE `0A000` even after `EXECUTE` was granted. An authenticated insert still fired its trigger. The grants are explicit in the foundation migrations, not an unused default. This migration does not revoke them. Direct execution is not a data path. Attaching one of the security-definer helpers to some other table remains a separate, unused path and is not changed here.

## Final model

`service_role` keeps none of the eight privileges on the five tables. Future public tables created by `postgres` do not receive those `service_role` privileges from the current default. `authenticated` keeps the grants in the table above. Ownership, row-level security, forced row-level security, policies, role attributes, memberships, function bodies, and the evidence and reservation model stay as they are. No new security-definer function is proposed.

`anon` and `authenticated` remain in the `postgres` public-table default. A later migration that creates a public table as `postgres` must still revoke the privileges it does not intend to keep. Tables created by `supabase_admin` in `public` would still receive that role's default, including `service_role`. MediaIQ migrations do not create public tables as `supabase_admin`.

## Proposed migration

`supabase/migrations/20261207073000_revoke_service_role_foundation_privileges.sql`

The Milestone 11C text only revoked the five tables. Its SHA-256 was `d4027fcee451d0ed6f6486a404959506a9f8bc5af86e9044d7d8801f91c16109`. That file had not been applied. Milestone 11D updated the same unapplied file.

Current SHA-256: `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04`

The executable statements revoke all privileges from `service_role` on the five tables, then run:

`alter default privileges for role postgres in schema public revoke all on tables from service_role;`

They do not mention `supabase_admin`, do not grant privileges, and do not change sequences, functions, policies, ownership, or role attributes. Repeating the file removes nothing further.

## Isolated test

Container `mediaiq-pg17-priv-11d`, PostgreSQL 17.12, bound only to `127.0.0.1:55444`. The container was removed after the test. This is not a Supabase integration test. The container's `postgres` role is a superuser; hosted `postgres` is not.

Before the migration, `service_role` held 40 privileges. After two applications it held none. Non-service privileges did not change. `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `CREATE TRIGGER`, and a foreign-key reference as `service_role` returned SQLSTATE `42501`. `VACUUM` as `service_role` warned that permission was denied and skipped the table.

`authenticated` still held the same 13 privileges. Selects, the granted updates, and the granted inserts succeeded. Inserts into `workspaces` and `industry_taxonomy` returned `42501`. The membership trigger changed `member` to `member-fired`. Owners, row-level security, forced row-level security, policies, role attributes, and memberships were unchanged.

A later table created by `postgres` had no `service_role` privilege. `anon` and `authenticated` still received all eight privileges from the remaining default. A table created by a different role still received `service_role` from that role's default. The global and schema-specific defaults combined: global `SELECT` plus schema-specific `INSERT` produced both.

## Application checks

`npm test` reported 212 tests, 212 passed, and 0 failed. The isolated role-transition database case was skipped and was not executed. Lint passed. `npx tsc --noEmit` passed. `npm run build` passed and generated 23 pages.

## Remaining uncertainty

The Table Editor and SQL Editor were not clicked. The documented dashboard connection is `postgres`, whose ownership this change does not remove. A future global default for `postgres` could add table privileges back, because defaults combine. No such global default exists now. `supabase_admin` defaults are intentionally unchanged. Future Realtime publication was not created. Security acceptance of the hosted database is not complete until the owner applies this migration and reviews the result.

The hosted implementation and recovery statements are in `docs/submission/service-role-privilege-hardening-plan.md`.

## Milestone 11E non-superuser rehearsal

Disposable container `mediaiq-pg17-priv-11e`, ID `7d16637dfb5438b5dd14533bfc3e96f4f38dfc06c4d04b32557d45da32426349`, PostgreSQL 17.12, bound only to `127.0.0.1:55445`. Its volume `850539612cd42fd4c19b26ec590b57052d000d3cb0aabe95444d11e3cd14a086` was removed with the container. Both were absent afterward.

The migration checksum was `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04` before execution. The file was not changed.

A bootstrap superuser named `mediaiq_bootstrap` provisioned roles only. The migration file was executed by `cli_login`, which is not a superuser, after `SET SESSION ROLE postgres`. `current_user` was `postgres`, `session_user` was `cli_login`, and `postgres` was not a superuser. The same file was applied a second time without error.

Before: `service_role` held 40 privileges. After both applications: none. `authenticated` held the same 13 privileges. `anon` held none. Owners stayed `postgres`. Row-level security and forced row-level security stayed on. Policies, role attributes, memberships, and the trigger-function ACL did not change.

The `postgres` public-table default lost `service_role` and kept `anon` and `authenticated`. Global table defaults stayed at zero. The `platform_admin` and `supabase_admin` defaults were unchanged. A later table created by `postgres` had no `service_role` grant. A table created by `platform_admin` still received `service_role` from that role's own default.

As non-superuser `app_login`, `service_role` received SQLSTATE `42501` for `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `CREATE TRIGGER`, and a foreign-key reference. Calling the trigger function returned `0A000`. `VACUUM` warned that permission was denied. `authenticated` updated and inserted only where granted, the insert trigger changed `member` to `member-fired`, a row named `hidden` stayed invisible, and the business-member insert was deleted again. Inserts into `workspaces` and `industry_taxonomy` returned `42501`.

The role-transition database test ran against this container and passed. `npm test` reported 213 tests, 213 passed, 0 failed, and 0 skipped.

This is still not a Supabase integration test. Schema `public` is owned by the bootstrap role rather than `pg_database_owner`. The simulated `supabase_admin` is not a superuser. `service_role` was granted `CREATE` on schema `public` so the foreign-key denial could be distinguished from a schema denial. PostgREST, the dashboard, and Realtime were not present. Hosted security acceptance remains incomplete.
