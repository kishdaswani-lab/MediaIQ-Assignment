# Database security options

**Status:** Option B is implemented and was exercised through Supabase Auth and PostgREST on isolated project `mediaiqm5auth`. It is not applied to the existing local database and not applied to hosted Supabase. It is not a production approval. The comparison below is the decision record. The integration record is `supabase-auth-integration-verification.md`.

This note compares ways to close the risks in `database-security-review.md`. It does not change `docs/submission/owner-decision-register.md`. It does not enable `MEDIAIQ_EVIDENCE_DATABASE_URL` in production.

## Recommendation

Adopt **Option B**, and include the migration-window control from Option A.

Option B is preferred because a leaked evidence-writer URL can today pass another owner’s UUID and use the `SECURITY DEFINER` functions. Forced RLS checks a GUC that those functions set from that UUID. The database does not know which Supabase user opened the server connection.

The owner approved Option B for local implementation. The application calls public functions through the signed-in Supabase session. Those functions use the verified session and do not take an owner id. A direct evidence-writer login no longer has `EXECUTE`. Signed tokens, rejected tokens, and owner isolation were tested through PostgREST on an isolated Supabase stack. See `supabase-auth-integration-verification.md`. That test is not a hosted catalog review.

Until that test passes, or until the owner explicitly accepts Option C’s residual risk, the production evidence connection should stay refused.

## Option A: minimal privilege correction

Keep the application-supplied owner id. Remove persistent migrator administration. Review `FORCE` table by table. Tighten `EXECUTE` to the functions the writer already needs.

| Dimension | Analysis |
| --- | --- |
| Owner isolation | Still the UUID argument. The server remains the authority. |
| Credential compromise | A leaked writer URL can still act for every owner the functions accept. |
| RLS | Evidence and MIA stay forced. Foundation RLS can be forced without stopping a `BYPASSRLS` migrator. |
| Migration privileges | `ADMIN` and login exist only while a reviewed migration runs. |
| Function security | Keep `search_path = ''` and writer-only `EXECUTE`. |
| Application changes | None to the identity path. |
| Migration changes | Catalog changes after the current 24 files. Not written into `supabase/migrations/`. |
| Testing | Repeat the current SQL privilege tests, then assert that steady-state migrator `ADMIN` is absent. |
| Operational cost | One extra enable and disable step around each migration. |
| Compatibility | The local MVP behavior stays. |
| Residual risk | Threat A remains. |

Choose A only if the owner accepts that a stolen writer URL is an application compromise, not a database bug. That acceptance should be written down before deployment. This review does not recommend that acceptance for stored CSV text.

## Option B: database-enforced identity

Evidence statements run in a request where the owner id is `auth.uid()` or an equivalent claim set by the platform, not by the evidence login.

The Next.js server already has the user session through the Supabase SSR client. The supported place for that session to become `auth.uid()` is a user-scoped Supabase request, after the platform sets the JWT claims and switches to `authenticated`. It is not the current `postgres` connection string.

| Dimension | Analysis |
| --- | --- |
| Owner isolation | Policies and functions use `auth.uid()`. A function that still accepts `p_owner_id` must reject any value other than `auth.uid()`. |
| Credential compromise | Stealing the publishable key does not grant cross-owner SQL. Stealing a service-role key still would. The evidence-writer password would no longer be a cross-owner gateway. |
| RLS | Forced RLS remains. Policies change from the GUC to `auth.uid()`. `BYPASSRLS` stays off the runtime role. |
| Migration privileges | Same windowed migrator control as Option A. |
| Function security | Definer functions keep an empty `search_path`. The reservation lookup also takes `auth.uid()` rather than a free UUID, or it is removed from the runtime login. |
| Application changes | Evidence and MIA actions call the database through the user-scoped server client. The shared writer pool stops being the production path. |
| Migration changes | Replace GUC policies and function signatures. Reservation reader `BYPASSRLS` is removed or confined to a job the application server cannot execute. |
| Testing | Two real sessions, owner A and owner B, on a disposable database. Owner A’s JWT cannot read, delete, or reserve owner B’s rows. A SQL session that only has the runtime role cannot `set_config` the JWT claim. |
| Operational cost | No writer password to rotate for evidence. Session and RLS bugs become the new failure mode. Hosted Supabase Auth must be the same project as the database. |
| Compatibility | Local behavior can be preserved, but the connection code changes. The production gate stays until those tests pass. |
| Residual risk | A forged claim, if the runtime role can set it. A service-role key, if one is later introduced. This repository does not use the service-role key in the browser client. |

Assumption that must be confirmed before any migration: on the chosen Supabase path, `authenticated` cannot change `request.jwt.claim.sub` or `request.jwt.claims` for the rest of the transaction. If that test fails, Option B is not met by pointing the current writer URL at `auth.uid()`.

## Option C: narrow gateway, current trust kept

This is mostly the current design.

- Runtime login: `mediaiq_evidence_writer`, `NOBYPASSRLS`, no table privileges, `EXECUTE` only.
- Definer owner: `mediaiq_evidence_owner`, forced RLS, empty `search_path`.
- Reservation reader and counter: `NOLOGIN`, `BYPASSRLS`, not assumable by the writer. Their power is reached only through functions.
- Migrator: not used by the application.
- Identity: `p_owner_id` from the server.

| Dimension | Analysis |
| --- | --- |
| Owner isolation | Application filter plus GUC policies. |
| Credential compromise | Bounded to the functions, and unbounded across owners. |
| RLS | Effective against direct table access. Not effective against a definer call with a chosen UUID. |
| Migration privileges | Unchanged unless Option A is added. |
| Function security | Already tightened on the inspected functions. |
| Application changes | None. |
| Migration changes | None required to keep today’s behavior. |
| Testing | The unit tests already check the session id in actions. They are not a direct-login test. |
| Operational cost | Rotate the writer password. Keep it out of logs. Restrict the database network. |
| Compatibility | Highest. It is the current MVP. |
| Residual risk | Threat A. |

Option C is the fallback if Option B’s claim test fails and the owner still wants a deployment. It is not the recommended target.

## Comparison

| Question | A | B | C |
| --- | --- | --- | --- |
| Stops a leaked writer URL from choosing another owner | No | Yes, if the claim test passes | No |
| Removes steady-state migrator `ADMIN` | Yes | Yes, with the same window | Only if A is added |
| Requires an application connection change | No | Yes | No |
| Requires a new applied migration | Yes | Yes | No |
| Safe to deploy before the disposable tests | No | No | Only with an explicit residual-risk acceptance |

A fourth option, one database role per user, was rejected. It isolates owners, and it is a poor fit for a pooled Next.js server, password rotation, and this MVP’s size.

## Preferred target state

Not applied.

1. Evidence SQL runs as the Supabase user session. `auth.uid()` is the only owner id.
2. Functions reject a supplied id that is not `auth.uid()`.
3. `private.campaign_evidence` stays forced-RLS. Policies match `auth.uid()`.
4. The runtime role has no `BYPASSRLS`, no table privileges, and no `CREATEROLE`.
5. Reservation lookup uses the same identity. The reader’s `BYPASSRLS` is not available to the application login.
6. `mediaiq_migrator` has no login and no `ADMIN` between migrations.
7. `MEDIAIQ_EVIDENCE_DATABASE_URL` stays unused in production until the tests below pass. The current refusal in `src/server/evidence/pool.ts` stays.

## Remediation sequence

Do not apply this sequence in this milestone.

1. Take a backup of any database that already has evidence. There is no down migration.
2. On a new disposable database, apply the existing 24 files, then a new proposal file that is not yet in `supabase/migrations/`.
3. Prove `authenticated` cannot forge the JWT claim.
4. Prove owner A cannot read, delete, or reserve owner B’s evidence.
5. Prove a runtime role has no `ADMIN`, `CREATEROLE`, or `BYPASSRLS`.
6. Prove definer functions still use `search_path = ''`.
7. Prove foundation `FORCE`, if included, still allows the `authenticated` policies the product needs.
8. Only then ask to change the production connection gate.

Rollback is a restore of the backup, then the application build that still refuses the production evidence URL. Do not delete evidence rows as a rollback.

## Proposal sketch

The following is not a migration file and must not be copied into `supabase/migrations/` until the owner approves Option B and the claim test.

```sql
-- PROPOSAL. NOT APPLIED. NOT APPROVED.
-- Illustrates the identity check only. It is not sufficient by itself.
-- The runtime role must also be unable to set the JWT claim.

-- create or replace function private.read_campaign_evidence(...)
-- ...
-- if p_owner_id is distinct from auth.uid() then
--   raise exception 'owner mismatch';
-- end if;
```

A complete rewrite of every evidence and reservation function belongs in that future file, after the claim test. Writing it now would look like an approved migration.

## Verification queries for that future file

Run on a disposable database only. Do not point them at ports 54329–54334 or at hosted Supabase.

- `select rolbypassrls, rolcreaterole, rolcanlogin from pg_roles where rolname = 'mediaiq_evidence_writer';` expects false, false, true.
- Membership of the runtime role in `mediaiq_migrator` expects zero rows.
- Two sessions: owner A’s token reads one row; owner B’s token reads zero rows for that id.
- `set_config('request.jwt.claim.sub', '<other user>', true)` as the runtime role, then `select auth.uid();`, expects the original user or an error, not the other user.
- `show search_path` inside each definer function expects empty.
- Delete still removes one owner’s source text, summary, and latest exchange together, and leaves the other owner’s rows.

## Tests this milestone did not run

No database session was opened. The regression list above is the required proof. Application unit tests do not satisfy it.
