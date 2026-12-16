# Milestone 14A: development environment alignment

Local unpublished record. 7 December 2026.

Status: **INVESTIGATION COMPLETE. NO MIGRATION APPLIED.**

This milestone explains why a valid campaign CSV was not saved. It does not apply migrations, change hosted configuration, delete Owner A, or change application source. Nothing was staged, committed, or pushed.

## Actual topology

The running application is fully local. It is not a mix of local Auth and the hosted database.

| Setting | Endpoint | Used by |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` | Browser client, server client, and session proxy. Signup, sign-in, MFA, and every evidence or MIA call go through this API. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Present. Value not recorded. | Same clients. It is the local publishable key. |
| `MEDIAIQ_SECURITY_DATABASE_URL` | `127.0.0.1:54322`, role `mediaiq_security_writer` | Authentication audit and rate-limit writes in `src/server/auth/audit.ts`. |
| `MEDIAIQ_EVIDENCE_DATABASE_URL` | `127.0.0.1:54322`, role `mediaiq_evidence_writer` | `evidenceSql()` in `src/server/evidence/pool.ts` only. The evidence service does not call it. |
| `SITE_URL` | Absent | Local origin resolution uses the request host. |
| `MEDIAIQ_OPENAI_API_KEY` | Absent | No live provider call is possible. |
| Mailpit | `127.0.0.1:54324` | Local Auth email capture. |

Secrets were not printed. Owner A, `the signed-in owner`, remains in local Auth. The local database has 5 Auth users, 1 evidence row, and 5 MIA requests. The evidence row and the MIA requests are not Owner A's. They were not changed.

Hosted project `the hosted project` was not written. The last read-only check in Milestone 14 still showed 0 Auth users, 0 evidence rows, 0 MIA requests, 0 workspaces, 28 migrations, and no `service_role` grants on the five foundation tables. A further read-only check in this milestone confirmed `private.mia_hold_count` exists there. A repeated full hosted catalog query was not run.

## Intended topology

`docs/submission/architecture.md` describes one local stack: Next.js on port 3000, the Supabase API on `127.0.0.1:54321`, PostgreSQL on `127.0.0.1:54322`, and Mailpit on `127.0.0.1:54324`. Owner-scoped evidence uses the signed-in Supabase client. PostgreSQL takes the owner from `auth.uid()` through `private.current_session_owner()`. The register does not approve a split between Auth and the evidence database.

`.env.example` says the evidence-writer URL is obsolete for owner-scoped evidence and MIA. Those calls use the signed-in session. The direct URL stays refused in production and preview. The security-writer URL is the local audit connection on port 54322. A hosted pooler URL is described only for a later Preview or Production deployment, which is not approved.

The brief Milestone 14 change that pointed the public URL at `the hosted project` while leaving both writer URLs on port 54322 was not that design. It was reverted so signup mail could reach Mailpit. The current public client, Auth, PostgREST, audit writer, and evidence-writer URL all name the local stack again.

## How evidence writes are routed

`insertEvidence` opens `sessionQuery()`. That helper calls PostgREST with the signed-in user's cookies and the publishable key. The RPC is `public.insert_campaign_evidence` with source text, summary, and version arguments. It does not send an owner id.

`evidenceSql()` is not on that path. Tests require the evidence service source to omit it. Changing `MEDIAIQ_EVIDENCE_DATABASE_URL` to the hosted database would not make the upload succeed. The evidence writer also cannot execute the public session functions.

The security writer remains on local PostgreSQL because audit events are a separate server connection, and no hosted writer password has been approved. With the public URL back on the local API, those audit rows are in the same database as the Auth users.

## Root cause

The upload reached the local API. Local history has 24 applied versions and stops at `20261123183000`. `public.insert_campaign_evidence` does not exist. The private functions that do exist still require `p_owner_id`. PostgREST cannot execute the session function the application calls. The service reports that as an unconfirmed upload, and no Owner A row is stored.

That function is created by `20261205233000_verified_session_owner.sql`, which is applied on the hosted project and not on this local database. The hosted project is not the database this session is calling.

## Migration comparison

The repository has 28 migration files. The local history is the first 24, in the same order, with no extra local version. The hosted history is the full 28 and ends at `20261207073000`.

### Missing locally

| Version | File | What the local database therefore lacks |
| --- | --- | --- |
| `20261205233000` | `verified_session_owner.sql` | `private.current_session_owner()`. Public evidence and MIA functions that take the owner from the session. Forced RLS on the five foundation tables. |
| `20261206013000` | `reservation_count_without_bypass.sql` | `NOBYPASSRLS` on the reservation reader and counter. Session-scoped private evidence functions. |
| `20261206023000` | `hold_count_without_row_access.sql` | `private.mia_hold_count` and the hold triggers. The file itself says it was not applied to this local database. |
| `20261207073000` | `revoke_service_role_foundation_privileges.sql` | Removal of `service_role` privileges on the five foundation tables, and the matching default-privilege change. |

### Objects and functions

Local private signatures still take an owner id:

- `private.insert_campaign_evidence(uuid, text, jsonb, text, text)`
- `private.read_campaign_evidence(uuid, uuid)`
- `private.list_campaign_evidence(uuid, integer, timestamptz, uuid)`
- `private.delete_campaign_evidence(uuid, uuid)`
- `private.read_mia_evidence_context(uuid, uuid)`

There is no `public` evidence function and no `private.current_session_owner()`. Hosted development has the public session function. Its hold-count table is present. The earlier hosted acceptance recorded the session-scoped signatures and the owner helper.

### Roles and privileges

Local roles already exist. `mediaiq_evidence_writer` can log in, with connection limit 8, and does not bypass RLS. `mediaiq_security_writer` matches that pattern with the same connection limit. The reservation reader and counter cannot log in and still bypass RLS. Hosted acceptance recorded those two roles with bypass removed.

`postgres` is not a superuser and cannot currently `SET ROLE mediaiq_evidence_owner`, but it has admin option on that role. `supabase_admin` is a local superuser. `service_role` still has 40 privilege entries on the five foundation tables. Hosted has none after `20261207073000`.

### RLS and policies

| Relation | Local RLS | Local forced RLS |
| --- | --- | --- |
| Five public foundation tables | On | Off |
| `private.campaign_evidence`, `private.mia_request`, `private.mia_usage` | On | On |
| `public.audit_events` | On | On |
| `private.audit_event_types` | Off | Off |
| `private.mia_hold_count` | Table absent | Table absent |

`20261205233000` is the file that forces RLS on the foundation tables. The policies it replaces are the owner-id policies. That replacement is inside the migration transaction.

### Extensions and configuration

Local extensions are `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault`, and `uuid-ossp`. The applied audit migration already used `extensions.gen_random_bytes`, so that dependency is present. Hosted extensions were not listed again.

Local Auth is the Supabase stack in `supabase/config.toml`: signup enabled, email confirmation enabled, site URL `http://127.0.0.1:3000`, and Mailpit on port 54324. Hosted Auth settings were not read or changed.

### Local-only source drift

Four already-applied audit files differ from HEAD by replacing `set_config('role', 'none', false)` with `reset role`:

- `20261119151000_fix_telemetry_column_reference.sql`
- `20261119152000_fix_throttle_variable_reference.sql`
- `20261119160000_signed_trusted_audit_events.sql`
- `20261119180000_allow_email_signup_audit_context.sql`

A normal migration apply does not rewrite an already recorded version. Those edits are not a reason to reset the database. The untracked privilege file is the fourth pending version, not a local-only schema change.

No local migration version exists outside the repository list.

## Recommended topology

**Fully local Supabase for this development application.**

Local Auth, the local database, Mailpit, and the local security writer are one project. Owner A already exists there. The approved architecture describes that stack. The evidence-writer URL can stay on the same local database because the upload path does not use it.

Hosted development remains the empty 28-version project. It is the right target for a later hosted integration. It is the wrong target for the current Owner A session. Using it would require new hosted users and hosted mail. Hosted SMTP and Auth settings were not authorized to change.

Mixing local Auth with hosted evidence storage is not supported. A local session JWT is signed for the local API. Hosted PostgREST would not accept it as `auth.uid()` for a hosted user. Pointing only the unused evidence-writer URL at the host would leave the upload on the local API, where the function is still missing. Audit rows would also land in a different database from the Auth user. That split is rejected.

## Local remediation plan

The local database can be brought forward with the existing files. This milestone does not do it.

Apply only these four, in order, to the existing local MediaIQ database:

1. `20261205233000_verified_session_owner.sql`
2. `20261206013000_reservation_count_without_bypass.sql`
3. `20261206023000_hold_count_without_row_access.sql`
4. `20261207073000_revoke_service_role_foundation_privileges.sql`

Use the local Supabase migration command. Do not reset the database. Do not include seed data. Do not pass a hosted reference. Do not repair or rewrite the 24 recorded versions. Do not connect to ports 54329–54334.

Before applying, record the counts again: 5 Auth users, Owner A present, 1 evidence row, 5 MIA requests, 24 versions ending at `20261123183000`. After a successful apply, those counts must be unchanged, the version count must be 28, and `public.insert_campaign_evidence(text, jsonb, text, text)` must exist.

The four files do not delete Auth users or evidence as migration statements. `20261206013000` contains a `DELETE` only inside the body of the delete function. `20261205233000` drops and recreates policies in the same transaction. `20261206023000` grants `mediaiq_evidence_owner` to the migration role with `SET`, then creates the hold table. If a statement fails, that file rolls back. Stop there. Do not mark the version applied by hand.

The reservation reader and counter lose `BYPASSRLS`. Foundation RLS becomes forced. `service_role` loses its foundation-table privileges. Those are the intended security changes. They do not authorize a hosted change.

Owner A stays. The other four local Auth users, the existing evidence row, and the existing MIA requests stay.

## Security implications

- The upload identity is the signed-in user, not the evidence writer and not `service_role`.
- Leaving the local database at 24 versions keeps owner-id private functions and leaves the reservation roles able to bypass RLS. That is the current local state, not the approved session model.
- Applying the four files moves this database to the session-owner model already present on the hosted development project.
- Applying them does not approve production, a hosted writer URL, or a provider key.
- The production evidence pool remains refused for `NODE_ENV=production` and for Vercel production and preview.

## Next.js warning findings

`next.config.ts` enables `cacheComponents` and `partialPrefetching`. Both warnings were reproduced in the development server. They did not stop Owner A from reaching Upload, and they did not change the invalid-file messages. No application code was changed.

### URL data

`/login` awaits `searchParams` in the page function before any `<Suspense>` boundary. The same pattern is in `/signup`. The development overlay names `src/app/(public)/login/page.tsx` line 15 and says `params` or `searchParams` were accessed outside `<Suspense>`. That blocks the instant shell. The sign-in form still submits.

`AuthScreen` does not read the clock or `window`. The hydration text attached to its link is the generic explanation that follows this prerender error.

Proposed fix, not applied: move the `searchParams` read into a child rendered inside `<Suspense>`, and leave the static heading outside it. A regression test should render or inspect the login and signup pages and fail if the page function awaits `searchParams` itself. Re-open both routes in development and confirm the URL-data overlay is gone.

`export const instant = false` is the other remedy named by the overlay. The Suspense split keeps the documented instant-shell behavior, so it is the narrower match.

### Date.now during prerender

`/mfa/enroll`, `/`, and `/upload` log `Date.now()` during prerendering. `/mfa/enroll` attributes it to the page. `/` and `/upload` attribute it to `ProtectedShell` in `src/app/(app)/layout.tsx`. None of those files calls `Date.now()`.

The shared call is `requireAuthPage` or `requireProtectedSession`. Both read the session through `supabase.auth.getClaims()` and `getUser()` after `cookies()`. The only application `Date.now()` calls are in audit signing and the MIA provider timer. Those do not run during these page renders. The session read is what the prerender pass classifies as an unstable current time.

Proposed fix, not applied: at the start of `requireAuthPage` and `requireProtectedSession`, await `connection()` from `next/server` before creating the Supabase client. That is the dynamic-rendering remedy named by the overlay. A regression test should fail if either function reads the session without that call. Re-open `/`, `/upload`, and `/mfa/enroll` in development and confirm the current-time overlay is gone.

Do not cache the session with `"use cache"`. Do not move the authenticator form to the client to silence the warning.

## Remaining blockers

- The four local migrations are not applied. Valid CSV persistence, calculated figures, Guided and Advanced comparison, MIA context, and deletion remain unverified.
- Owner B does not exist. Owner isolation has not been run.
- Owner A and the other local rows must be preserved by any later migration. A database reset would violate that.
- Hosted development is unchanged and empty. It is not the database behind the current session.
- The quality-notes packet gap remains open. No provider call was made.
- The reservation-release HTTP 500 finding was not retested.
- Production remains **NO-GO**.

Milestone 14 stays blocked until the local schema is advanced and the browser checks pass. Milestone 15 should not start from a claim that this alignment was applied.
