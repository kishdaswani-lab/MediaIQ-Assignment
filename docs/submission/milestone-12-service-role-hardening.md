# Milestone 12: service-role hardening migration

Local unpublished record. 7 December 2026.

## Authorization and target

The owner authorized one migration push to `the hosted project` only, then read-only verification. The project is `mediaiq-assignment-dev`, organization `the hosted organization`, region `ap-southeast-1`. It was `ACTIVE_HEALTHY` on PostgreSQL 17.12 before the push. The CLI target line was `Target: project the hosted project`.

Repository branch `main`, HEAD `0f04d379d52302da09cb17c676013419fc610578`.

## Migration

`supabase/migrations/20261207073000_revoke_service_role_foundation_privileges.sql`

SHA-256 before and after the push: `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04`.

The file revokes all privileges from `service_role` on the five foundation tables and revokes `service_role` from the table default for role `postgres` in schema `public`.

## Preflight

Verified before the write:

- Remote history contained exactly the previous 27 versions, from `20261118020645` through `20261206023000`.
- A dry run named only `20261207073000_revoke_service_role_foundation_privileges.sql`.
- Each foundation table was owned by `postgres`, with row-level security and forced row-level security on.
- Each ACL included `service_role=arwdDxtm/postgres`.
- `authenticated` had `arwd` on the member tables, `rw` on `workspaces` and `businesses`, and `r` on `industry_taxonomy`.
- The `postgres` public-table default included `anon`, `authenticated`, and `service_role`.
- No global table default was present.

Policy counts before the push were 2, 4, 2, 4, and 1 for `workspaces`, `workspace_members`, `businesses`, `business_members`, and `industry_taxonomy`.

## Hosted result

`supabase db push --yes --skip-vault --remote=the hosted project` applied that one file. The CLI reported `Applying migration 20261207073000_revoke_service_role_foundation_privileges.sql` and finished on project `the hosted project`. The CLI environment label was `unverified`. That label is not a second project.

## Verification

Read-only inspection after the push:

- History contains 28 versions. `20261207073000` appears once. It is the only version added.
- `service_role` is absent from all five table ACLs, so it has none of `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, or `MAINTAIN`.
- `authenticated` ACL letters are unchanged.
- Owners, row-level security, forced row-level security, and policy counts are unchanged.
- The `postgres` public-table default is `postgres`, `anon`, and `authenticated`. `service_role` is no longer in it.
- Every other table default ACL is unchanged, including `supabase_admin` in `public`, `postgres` in `storage`, and the auth, graphql, extensions, and realtime defaults.
- No global table default appeared.

No probe table was created. Future-table behavior remains the isolated PostgreSQL 17 result from Milestone 11E, not a new hosted test.

Trigger definitions were not counted again. The applied file contains no trigger statement. Policies, owners, and row-level security were compared with the pre-push snapshot.

## Backup decision

Verified on 7 December 2026 for `the hosted project`: region `ap-southeast-1`, `pitr_enabled` false, `backups` empty, `walg_enabled` true. `walg_enabled` is not a restorable backup. No backup or PITR setting was changed, and no plan upgrade was made.

The Free plan was previously observed. Today's project list and backup list do not return a plan name, so the plan is not restated as a newly verified fact.

This remains an operational-readiness concern. It is a production NO-GO until a recovery strategy is approved and verified. This record does not claim that a backup exists or that recovery was tested.

## Verdicts

Development: the authorized privilege migration is applied and the hosted catalog matches it.

Production: not ready. This project is the development database. The production evidence connection stays closed. Empty backups and disabled PITR are a production NO-GO.

## Boundaries

No other hosted project was written. No migration history was repaired or reset. No application row was inserted, updated, or deleted. No provider call was made. No deployment was made. Ports `54322` and `54329`–`54334` were not used. Nothing was staged, committed, or pushed.
