# Foundation reconciliation owner decisions

Local unpublished Milestone 8B decision note. Nothing in this file authorizes a migration, a history repair, a schema change, a backup, a role change, a grant change, a plan change, or a new project.

Repository `main` at `0f04d379d52302da09cb17c676013419fc610578`. Hosted candidate `the preserved project` (`the preserved project`, `ap-southeast-1`). Development candidate only.

## Recommended path

Use Path B for the first real apply of all 27 migrations: a new empty development project, created only after a separate owner approval. Leave this database unchanged until then.

Path A is justified for this database later, and only as a history record of the first four versions. The objects match those files. Replaying the files is not safe. Path A does not authorize `supabase db push`.

Path C is rejected. Replacing the schema is destructive and this project has no listed backup.

## Decisions that still need the owner

1. Whether to create a second development project, and on which plan. The published Free allowance is two active projects. This account's remaining quota was not queried. Creating a project and changing a plan are not approved.
2. Whether this project's first four versions may later be recorded as applied without executing their SQL. Eligible versions, and no others:
   - `20261118020645`
   - `20261118055402`
   - `20261119130000`
   - `20261119131500`
3. Whether any later migration, starting at `20261119143000`, may be applied. That is a separate authorization. It is not granted here.
4. Backup. The CLI backup list is empty and PITR is off. A full migration or a schema replacement remains unsafe without a recovery point. An empty Auth and Storage catalog is not a backup. Creating a backup or enabling PITR is not approved.
5. `service_role` still has `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` on the five foundation tables. This matches current Supabase default privileges plus the foundation migration, which revokes those privileges from `anon` and `authenticated` but not from `service_role`. RLS does not control `TRUNCATE`. Revoking it needs a separate security approval. History reconciliation would not remove it.

## Explicit limit

No migration is authorized. No schema change is authorized. No migration history write is authorized. Successful inspection and the existing local CLI link metadata are not approval to migrate.

Owner decision register v1.3 remains the product authority and was not edited.
