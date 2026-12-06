# Hosted database backup and recovery

No backup was taken for this milestone. No hosted project was opened. Plan, retention, and PITR status are unknown until the owner records them.

Accessed 6 December 2026.

## What official documentation establishes

[Database Backups](https://supabase.com/docs/guides/platform/backups), accessed 6 December 2026:

- Pro projects: daily backups for 7 days. Team: 14 days. Enterprise: up to 30 days.
- Free projects are not given those automatic backups. The same page says free projects should export with `supabase db dump` and keep off-site copies. The Supabase FAQ [Does Supabase automatically back up my database on the Free plan?](https://supabase.com/kb/faqs/platform/free-plan-backups), updated 2026-10-30, says the same: no automatic backups on Free.
- Restoring a dashboard backup makes the project inaccessible. Downtime depends on database size. The page does not publish a fixed duration.
- Deleting a project permanently removes its backups.
- Daily backups do not store passwords for custom roles. After a restore, custom-role passwords must be reset.
- Database backups do not include Storage API objects. This product does not store the CSV in Storage. A restore still does not bring back Storage objects deleted after the backup.
- Subscriptions and replication slots, other than the Realtime slot Supabase handles, must be dropped before restore and recreated after. This product does not add a replication slot in its migrations. The operator still checks the dashboard before a restore.
- PITR is an add-on for Pro, Team, and Enterprise. It is not included by default. WAL files are backed up at two-minute intervals by default. [Manage Point-in-Time Recovery usage](https://supabase.com/docs/guides/platform/manage-your-usage/point-in-time-recovery) lists 7, 14, and 28 day retention as paid add-on tiers. Pricing on that page is not an instruction to buy it.

[CLI `db dump`](https://supabase.com/docs/reference/cli/supabase-db-push), accessed 6 December 2026:

- The default dump excludes Supabase-managed schemas, including `auth` and `storage`, and excludes data and custom roles.
- `--data-only`, `--schema`, and `--role-only` change that scope.
- Restoring a dump onto a new project can reapply default privileges that grant `anon` and `authenticated` more than the dump intended. The CLI page shows revoking those default privileges before restore. That revoke is a recovery step, not part of the preflight script.

A dashboard project restore and a CLI logical dump are different tools. Neither was executed here.

## What a backup does not cover

| Item | In a full project restore | In a default `db dump` |
| --- | --- | --- |
| Postgres tables in `public` and `private` | Yes, as part of the project backup | Schema only, unless `--data-only` or a schema flag is used |
| `auth` users, factors, and sessions | Yes, if the platform backup includes the database | No. The CLI excludes `auth` |
| Custom role passwords | No. Reset them after restore | Only if `--role-only` is used. Treat that file as a secret |
| Storage objects | No | No |
| Vercel environment variables | No | No |
| Provider keys | No | No |
| Auth site URL, email templates, and redirect URLs | No. Those are project settings | No |
| The signing key inside `private.audit_signing_key` | Yes, it is a table row | Only in a data dump of `private` |

## Proposed targets

These are proposals. They are not owner-approved RPO or RTO.

- Before any hosted migration, the recovery point is the backup taken immediately before `db push`. Writes during the window are frozen, so the proposed pre-migration RPO is zero lost writes relative to that backup.
- If the project stays on daily backups after launch, the platform RPO is up to about one day. That is a property of the plan, not a number this repository can tighten.
- If PITR is later purchased, the documented worst case published with the feature materials is about two minutes. Do not claim that interval until the add-on is enabled on this project.
- Do not publish a numeric RTO. The restore duration is not measured. The proposed gate is: the maintenance window must be at least as long as a restore drill measured on a non-production project, plus one hour, and the owner must accept that measurement. If no drill has been run, a populated project is not ready.

## Pre-migration backup

1. Record the plan name, the latest dashboard backup time if one exists, and whether PITR is enabled. If the plan is Free, there is no automatic backup to record.
2. If `auth.users` count from the preflight is greater than zero, require a platform backup or PITR that can restore `auth`. A CLI dump is not that backup.
3. From the operator machine, after `supabase link` to the approved project, write dumps outside the repository:

```text
supabase db dump --remote --role-only -f <outside-repo>/roles.sql
supabase db dump --remote --schema public,private -f <outside-repo>/schema.sql
supabase db dump --remote --data-only --schema public,private -f <outside-repo>/data.sql
```

4. Confirm each file exists and is non-empty. `roles.sql` and `data.sql` are secrets. Do not commit them. Do not paste them into chat or CI logs.
5. Store them in an access-controlled location the owner names. Encryption at rest is required for the role and data files. This repository does not choose the storage product.
6. Record the file sizes, the UTC time, and the git revision. Do not record passwords or the audit signing secret.
7. If a dashboard backup exists, start the migration only after that backup time is before the dump and the operator knows which control restores it.

`supabase db dump --remote` does not ask for confirmation and prints the target. Read the target before trusting the file.

## Backup verification

- Schema dump contains `private.campaign_evidence` only if that table already exists. On a first migration it should not. Its absence before the push is correct.
- Role dump, if the custom roles do not yet exist, should not invent `mediaiq_` roles. Their absence before the push is correct.
- A dump that contains a connection string or a JWT is a handling incident. Do not commit it. Rotate any credential that was exposed.
- Do not restore this dump onto the local MediaIQ database or onto ports 54329–54334.

A restore drill onto a new, empty, non-production project is the verification that the dump can be read. That drill needs its own owner approval. It is not part of this milestone. Until it exists, say "backup files were taken" only after the operator takes them, and do not say "restore was proved".

## Restore procedure

Use this only when the runbook says restore, and only for the approved project.

1. Stop application traffic. Confirm no new evidence writes are being accepted. The production evidence gate already refuses those writes if the application is in production or preview. A non-production client pointed at the host must be stopped by the operator.
2. Decide the recovery point: the pre-migration platform backup, or a PITR time before the failed statement. Do not pick a time after users have written data you intend to keep.
3. If any user write happened after the backup, list what will be lost: Auth signups, evidence rows, and audit rows created after that point. The owner accepts that loss in writing before the restore. Do not restore over those writes by habit.
4. Drop non-Realtime replication slots if the dashboard instructs it.
5. Restore from the dashboard. Expect the project to be unavailable.
6. After restore, reset every custom-role password. The daily backup does not keep them. Put the new secrets only in the secret store.
7. Re-check Auth site URL and redirect URLs. A database restore does not document those settings as restored.
8. Run `hosted-database-preflight.sql` if the restore returned to the pre-migration state. The 27 versions should be absent. Run `hosted-database-postflight.sql` only if the chosen recovery point already included the migration.
9. Do not retry `db push` until the history and the objects agree.

A forward-fix is preferable when the failure is a wrong grant that a new migration can revoke, the data is intact, and the window can hold the review. A restore is preferable when ownership, policies, or a partial object set cannot be explained before the window ends. A forward-fix leaves the backup's later writes in place. A restore removes them.

## Roles

| Role | Responsibility |
| --- | --- |
| Owner | Approves the project, the window, the data-loss acceptance, and the restore decision |
| Operator | Takes the dumps, reads the CLI target, runs the push, and runs the SQL files |
| Reviewer | Reads postflight before traffic resumes. Can be the owner |

This repository does not name a person for those roles.

## Post-restore validation

- Project accepts a dashboard connection.
- Auth user count matches the recovery point the owner chose. Compare counts, not email addresses, in the written record.
- Migration history matches that recovery point.
- Custom-role passwords were reset and the old ones no longer connect.
- Evidence gate is still closed.
- No provider key was added.
