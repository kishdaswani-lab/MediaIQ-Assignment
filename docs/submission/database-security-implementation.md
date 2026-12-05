# Database security implementation

**Status:** implemented in this repository. Session tokens were tested through PostgREST on isolated Supabase project `mediaiqm5auth`. Not applied to the existing local MediaIQ database. Not applied to hosted Supabase. Not approved for production. The Auth and JWT record is `supabase-auth-integration-verification.md`.

The owner approved Option B: database-enforced identity from a verified Supabase user JWT, temporary migration privileges, and database-enforced owner isolation. Register version 1.3 was not changed.

The production baseline sentence is unchanged: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

## Previous architecture

Owner-scoped evidence and MIA functions took `p_owner_id` from the application. They set `mediaiq.evidence_owner_id` from that value. Forced row-level security matched that setting. `mediaiq_evidence_writer` could execute the functions. A connection with that login could pass another owner's id. `auth.uid()` was not the evidence identity.

## Identity flow

1. The user signs in with Supabase. Protected routes still require a confirmed email, verified TOTP, and an AAL2 session.
2. Server actions call `requireProtectedSession()` before evidence or MIA work.
3. The database call uses `createClient` from `src/utils/supabase/server.ts`. That client sends the session cookie. The application does not build a JWT and does not set `request.jwt.claim.sub`.
4. Supabase verifies the access token and sets the database role to `authenticated`. `auth.uid()` is the verified user id.
5. Public functions in `20261205233000_verified_session_owner.sql` require a non-null `auth.uid()`, then call the existing private functions with that id. They do not accept an owner argument.
6. Evidence, MIA request, MIA usage, and reservation-reconciliation policies now match `owner_id` to `auth.uid()`. The old GUC is not an authorization input.

The service-role key is not used. The evidence-writer pool remains in `src/server/evidence/pool.ts` and still throws in production and preview. Owner-scoped services do not call it.

## Runtime roles

| Role | Login | Superuser | Create role | Create database | Bypass RLS | Owner-scoped execute |
| --- | --- | --- | --- | --- | --- | --- |
| `authenticated` | No | No | No | No | No | Public session functions only |
| `mediaiq_evidence_writer` | Yes, if a password is provisioned | No | No | No | No | None after this migration |
| `mediaiq_evidence_owner` | No | No | No | No | No | Owns the definer functions |
| `service_role` | No | No | No | No | No | No execute on the new public evidence functions |
| `mediaiq_mia_reservation_reader` | No | No | No | No | Yes, retained | Lookup only, and the lookup requires `auth.uid()` |
| `mediaiq_mia_reservation_counter` | No | No | No | No | Yes, retained | Count function only, granted to the evidence owner |

`authenticated` cannot assume `mediaiq_evidence_owner`. The writer cannot assume `authenticated`. The writer is not a member of another role. Migration credentials are not stored in the application environment. `mediaiq_migrator` is still not created by a migration. Runtime roles are not granted membership in it.

The reader and counter no longer have `BYPASSRLS`. `20261206013000_reservation_count_without_bypass.sql` gives the counter a select policy so its two-integer function can see every usage row. The lookup is owned by `mediaiq_evidence_owner` and rejects an owner id that is not the session identity. Neither reservation role can log in.

`mediaiq_evidence_owner` and the reservation reader receive `USAGE` on schema `auth` and `EXECUTE` on `auth.uid()`. They do not receive table privileges on `auth.users`.

## Row-level security

Campaign evidence, MIA request, MIA usage, and reservation reconciliation keep forced row-level security. Their policies for `mediaiq_evidence_owner` use `auth.uid()`. Foundation tables `workspaces`, `workspace_members`, `businesses`, `business_members`, and `industry_taxonomy` are now forced as well. Forcing them does not remove `BYPASSRLS` from a migrator. The singleton test-budget policies still allow the evidence owner to see that one shared row. That table is not per-owner evidence.

## Functions

Public session functions are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with an empty `search_path` and schema-qualified references. `EXECUTE` is granted to `authenticated` and revoked from `public`, `anon`, `service_role`, and `mediaiq_evidence_writer`.

Private functions still have an owner argument so existing definitions did not have to be copied. The writer cannot execute them. A call that passes a different owner than `auth.uid()` fails the forced policy. The reservation lookup rejects that mismatch inside the function because that role bypasses row-level security.

Deletion still removes one evidence row. Related MIA rows follow the existing foreign key. The exchange columns are on the evidence row and leave with it.

## Credentials

`MEDIAIQ_EVIDENCE_DATABASE_URL` is obsolete for owner-scoped operations. The production refusal in `pool.ts` stays. An operator can delete the local value later. This milestone did not read or change `.env.local`. The authentication-audit writer is unchanged and is not an evidence identity.

## Isolated test

Protected ports recorded before the test, and not contacted: `54329` through `54334`, plus the running local stack on `54321`–`54324` and `54322` (`supabase_db_MediaIQ`). The historical rehearsal notes also name `54330` and `54333`.

The test created container `mediaiq_optionb_20261205` and volume `mediaiq_optionb_20261205`, published only on `127.0.0.1:54340`. It applied every migration, including the new file, then removed the container and the volume. Results: 25 migrations applied and 22 security checks passed. Script: `scripts/isolated-owner-security.mjs`.

Covered: owner A insert, read, and list; owner B cannot read, list, or delete A's row; A's delete removes A's row; B cannot read A's MIA context; the writer cannot execute the session insert, read the table, or become `authenticated`; a direct table update is denied; a private insert for a different owner than `auth.uid()` is denied; an empty user id is rejected; `authenticated` cannot log in or assume the evidence owner; the service role cannot execute the session insert; campaign evidence forces row-level security.

JWT signature, expiry, and an altered subject were rejected by PostgREST on the isolated Supabase stack. See `supabase-auth-integration-verification.md`. A cross-owner usage seed was counted as two unreconciled unknown rows and one processing row, then removed. No hosted database was used.

## Rollback

On a database where this migration has been applied, rollback is a new forward migration: drop the public functions from this file, restore the previous `mediaiq.evidence_owner_id` policies, and grant `EXECUTE` on the private functions to `mediaiq_evidence_writer` only if the owner explicitly returns to that design. Do not edit the historical migration files. Do not apply either direction to hosted Supabase without a separate approval.

## Production gate

`src/server/evidence/pool.ts` still refuses the writer URL when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`. A passing isolated test does not open that gate.

Before a hosted migration, the owner still needs: approval to apply the migration files to hosted Supabase, a reviewed hosted role catalog including `service_role`, confirmation that PostgREST is the only path that sets the user claim, and the existing provider, key, and deployment approvals. The quality-notes packet gap is unchanged. Reservation `BYPASSRLS` is removed in `20261206013000`. The counter's broad select policy remains, limited to that nologin role.
