# Service-role privilege hardening plan

Local unpublished plan. 7 December 2026. The hosted apply is recorded below. Do not run the recovery statements unless the owner authorizes that reversal.

## Proposed file

`supabase/migrations/20261207073000_revoke_service_role_foundation_privileges.sql`

SHA-256 `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04`

The file revokes all privileges from `service_role` on the five foundation tables and revokes `service_role` from the table default for role `postgres` in schema `public`. It was applied to `the hosted project` on 7 December 2026.

## Hosted application

Applied on 7 December 2026 to `the hosted project` only. The recorded version is `20261207073000`. Read-only inspection confirmed `service_role` is absent from the five table ACLs and from the `postgres` public-table default. Other table defaults were unchanged. Details are in `docs/submission/milestone-12-service-role-hardening.md`.

The recovery statements below remain the reverse path. They were not run.

## Recovery

If the owner reverses the change, restore only what this file removes. Run the statements as `postgres`.

```sql
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.workspaces to service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.workspace_members to service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.businesses to service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.business_members to service_role;
grant select, insert, update, delete, truncate, references, trigger, maintain
  on table public.industry_taxonomy to service_role;

alter default privileges for role postgres in schema public
  grant all on tables to service_role;
```

That restoration returns secret-key access and the `TRUNCATE` privilege. It does not change `authenticated` grants, policies, or ownership.

## Security review

The change removes direct `service_role` access to the five existing tables and stops the proven `postgres` default from copying that access onto later public tables. It does not change `supabase_admin` defaults, other schemas, sequences, functions, role attributes, memberships, policies, or ownership. Dashboard queries documented as running as `postgres` keep owner access. Auth and Storage schemas are outside the statement. Migration execution remains `postgres`. Current Realtime publication membership is empty. Authenticated grants and the tested trigger remain usable. No new function or grant is added.

The hosted result stays conditional until the file is applied. The Table Editor was not clicked. A future global default could combine with the schema default. Tables created by `supabase_admin` would still receive that role's default.

## Non-superuser rehearsal

On 7 December 2026 the exact file was applied twice by non-superuser `cli_login` after `SET SESSION ROLE postgres` on disposable PostgreSQL 17.12. `postgres` was not a superuser. Existing `service_role` table privileges dropped from 40 to zero. A later public table created by `postgres` did not receive them. Authenticated grants, ownership, row-level security, policies, and the other grantors' defaults stayed in place. The container and its volume were removed. This rehearsal does not replace a hosted apply.
