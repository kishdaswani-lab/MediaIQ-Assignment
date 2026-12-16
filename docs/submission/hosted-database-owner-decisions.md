# Hosted database owner decisions

Inspection target: `the preserved project`, reference `the preserved project`, region `ap-southeast-1`. Development candidate only. No migration is authorized.

## Development decision

CONDITIONAL GO for keeping this project as the development target. NO-GO for applying all 27 migrations now.

The database is PostgreSQL 17.12 and has no Auth users, MFA factors, Storage objects, or campaign evidence. It already has the foundation and early audit objects, and it has no `supabase_migrations.schema_migrations` table. `db push` would fail on the first existing table, or would be unsafe if history were marked applied without a definition review.

The owner needs to choose one reconciliation path before any hosted SQL change:

1. Review a definition diff of the existing foundation and audit objects against files `20261118020645` through `20261119131500`. Only after that review, decide whether those four versions may be recorded as already applied without replaying them. Do not record later versions. File `20261119143000` drops `private.security_attempts`.
2. Or approve a new empty development project and leave this database unchanged.
3. Or approve a maintenance plan that replaces this schema. That plan must be a separate written decision. This inspection does not include that SQL.

Do not run `supabase db push`, `supabase migration repair`, or `supabase db reset` until that choice is made.

## Production decision

NO-GO for using this project as production.

Before any production migration, a different approval must name the production project and show a restorable backup. This project currently has no listed backup and PITR is off. Plan and compute size were not returned by the project API. The dashboard description of Free and Nano was not independently confirmed.

These remain unauthorized:

- Opening the production evidence connection.
- Creating database passwords.
- Setting a provider key or selecting a model.
- Changing Vercel or deploying.
- Editing owner decision register version 1.3.
- Treating the CLI label `production` as product approval. That label means the project's primary database.

## Accepted residuals, if development use continues

- `service_role` has `BYPASSRLS` and `TRUNCATE` on the existing foundation tables. It does not have `SELECT`, `INSERT`, `UPDATE`, or `DELETE` on those tables.
- The inspection did not text-compare function bodies with the migration files.
- `SET ROLE` from `postgres` to a role it creates was not executed.
- No restore drill exists.

## Local link

`supabase/.temp/linked-project.json` names this reference. It is gitignored and contains no password. It does not authorize a push.
