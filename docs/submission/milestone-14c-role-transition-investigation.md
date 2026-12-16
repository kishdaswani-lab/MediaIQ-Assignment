# Milestone 14C: local migration role-transition investigation

Local unpublished record. 7 December 2026.

Status: **INVESTIGATION COMPLETE. NO DATABASE WRITE.**

The existing local database was not modified. The failed migration was not retried. The four migration files were not edited. No hosted database was contacted. Ports 54329–54334 were not used. Nothing was staged, committed, or pushed.

## Root cause

`20261205233000_verified_session_owner.sql` tells `current_user` to grant `mediaiq_mia_reservation_reader` to itself with `SET TRUE, INHERIT FALSE`. PostgreSQL allows that only when `current_user` already has `ADMIN OPTION` on the role, or when `current_user` is a superuser.

The migration runner's `current_user` is `postgres`. `postgres` is not a superuser. It has `ADMIN OPTION` on `mediaiq_evidence_owner`, so the file's first grant is legal. It has no membership in `mediaiq_mia_reservation_reader`, so the second grant fails with `42501`. The migration transaction rolls back. History stays at 24 versions.

This is a missing administrative membership, not a defect in the migration statement and not a partial apply.

## Execution role

Verified from the local catalog and the Milestone 14B error:

| Fact | Evidence |
| --- | --- |
| `current_user` during the failed grant was `postgres` | `postgres` is the only member of `mediaiq_evidence_owner`. A superuser would not receive `42501`. The runner could administer the evidence owner and could not administer the reader. |
| `postgres` is not a superuser | `rolsuper` is false. It can create roles, log in, inherit, and bypass RLS through its own role attribute. Connection limit is unlimited. |
| `supabase_admin` is a local superuser | `rolsuper` is true. It was not the `current_user` of the failed statement. |
| `session_user` was not captured | The failed command did not print `session_user`. Hosted `db push` is documented to connect as a temporary `cli_login_` role and then `SET SESSION ROLE postgres`. That sequence was not re-observed for this local `migration up`. |

`private` is owned by `postgres`. The `postgres` database is owned by `postgres`. Schema `auth` is owned by `supabase_admin`. Schema `public` is owned by `pg_database_owner`.

## Membership graph

Verified read-only on port 54322. Options are `admin_option`, `inherit_option`, and `set_option`.

`postgres` is a member of these MediaIQ roles. The grantor is `supabase_admin`. Admin is true. Inherit is false. Set is false.

- `mediaiq_evidence_owner`
- `mediaiq_evidence_writer`
- `mediaiq_security_owner`
- `mediaiq_security_maintainer`
- `mediaiq_security_operator`
- `mediaiq_security_writer`

`postgres` is not a member of:

- `mediaiq_mia_reservation_reader`
- `mediaiq_mia_reservation_counter`

No other role is a member of the reader or the counter. Both roles still exist, cannot log in, do not inherit, and still have `BYPASSRLS`. Nothing in the applied migration files revokes those memberships entirely. The applied reader file only revokes the `SET` option from `current_user`.

On disposable PostgreSQL 17, `REVOKE SET OPTION` leaves the membership row in place with set false. A missing row is therefore not the normal result of that revoke. Hypothesis, not verified on the local server: the reader and counter were created by a superuser session whose `current_user` was not `postgres`, and the temporary grantee of the original `SET` grant no longer exists. The evidence-owner row does match a verified creation pattern: a superuser session uses `SET ROLE` to a non-superuser, `CREATE ROLE` records admin for that current role, the grantor is the session superuser, and inherit and set are false.

That hypothesis is not required for the repair. The verified gap is that `postgres` lacks admin on the reader and the counter.

## What the four files require

`WITH SET TRUE, INHERIT FALSE` lets the migration assume the role for the following statements and does not make `postgres` inherit that role's privileges. It does not grant admin. The file can issue it only when admin is already held.

| File | Role it must administer | After its own revoke |
| --- | --- | --- |
| `20261205233000_verified_session_owner.sql` | Evidence owner, which already works. Reader, which fails today. | `SET` is revoked from `current_user`. Admin is not revoked. |
| `20261206013000_reservation_count_without_bypass.sql` | Reader again, then evidence owner. | Same `SET` revoke. Also takes `BYPASSRLS` off the reader and counter. |
| `20261206023000_hold_count_without_row_access.sql` | Evidence owner, then the counter. It also grants the evidence owner to the counter. | `SET` is revoked for both. |
| `20261207073000_revoke_service_role_foundation_privileges.sql` | None. It revokes `service_role` table privileges and one default privilege. | No role grant. |

The same grant-then-revoke-set pattern is already used by the applied evidence and security migrations. Those succeed now because `postgres` kept admin on those roles. The reader and counter are the roles for which that leftover admin membership is absent. Any later file with the same grant will fail at the same point until the membership exists.

## Isolated reproduction

Disposable PostgreSQL 17.12 image, container `mediaiq-m14c-pg`, bound only to `127.0.0.1:55432`. It was not the MediaIQ database. The container and its volume were removed after the tests.

Verified there:

| Test | Result |
| --- | --- |
| Non-superuser creates a role, grants `SET`, revokes `SET`, then grants `SET` again | The second grant succeeds. Admin remains after the revoke. |
| Superuser creates a role and a non-superuser without membership runs the failing grant | `42501`, with the same permission text as Milestone 14B. |
| `GRANT role TO migration_role WITH ADMIN OPTION` on PostgreSQL 17 | Admin, inherit, and set all become true. Set true would let the migration role assume the role outside a migration. |
| `GRANT role TO migration_role WITH ADMIN TRUE, INHERIT FALSE, SET FALSE` | Admin is true. Inherit and set stay false. `pg_has_role(..., 'SET')` is false before a migration grant. |
| Role transitions copied from the first three pending files, after that admin grant | Every `GRANT ... WITH SET TRUE`, `SET ROLE`, and `REVOKE SET OPTION` completed. The fourth file has no role grant. |
| After those revokes | Admin remains true. Set is false. `pg_has_role` for both `SET` and `USAGE` is false. |
| A separate runtime role | Cannot set the reader or the counter. |
| Superuser runs the same grant with no prior membership | The grant succeeds. That is a broader execution context than these files assume. |

`SET ROLE` from a superuser session, followed by `CREATE ROLE`, produced one membership: the current non-superuser has admin, inherit is false, set is false, and the grantor is the session superuser. That is the same shape as `postgres`'s existing membership in `mediaiq_evidence_owner`, whose grantor is `supabase_admin`.

## Least-privilege recommendation

Do not edit the four files. Do not run the migration as `supabase_admin`. Do not use bare `WITH ADMIN OPTION`, because PostgreSQL 17 also turns inherit and set on.

The local repair that matches the memberships `postgres` already has on the evidence and security roles is two grants, executed by a superuser such as `supabase_admin`, before `supabase migration up`:

```sql
grant mediaiq_mia_reservation_reader to postgres with admin true, inherit false, set false;
grant mediaiq_mia_reservation_counter to postgres with admin true, inherit false, set false;
```

What this does:

- Lets `postgres` run the migrations' own short-lived `SET` grants.
- Does not let `postgres` assume either role before a migration grants `SET`, or after that migration revokes `SET`.
- Does not make `postgres` inherit the reader's or counter's table privileges.
- Does not grant either role to `authenticated`, `anon`, `service_role`, or `mediaiq_evidence_writer`.
- Leaves `BYPASSRLS` on those two roles until `20261206013000` removes it, which is what that file is for.

`postgres` already bypasses RLS through its own attribute. This grant does not add that. Admin does let `postgres` grant these roles to another role later. That is the same administrative class it already has on `mediaiq_evidence_owner`.

## Effect on the four migrations

After those two memberships exist, the role-transition statements in the first three files can run in timestamp order. The fourth file does not need them. The isolated test covered the grant, `SET ROLE`, and `REVOKE SET OPTION` statements. It did not execute the rest of the migration bodies, so it is not a substitute for a later apply against the real local database.

No correction was applied to port 54322. Existing Auth users, Owner A, the evidence row, the five MIA requests, and the empty workspace set were not changed.

## Required authorization

A later local write still needs a separate owner decision. The decision would need to allow both:

1. The two `GRANT` statements above, on the existing local database only, as `supabase_admin`.
2. `npx --no-install supabase migration up` against `127.0.0.1:54322` only, applying the four already authorized files and no others.

That decision should repeat the Milestone 14B limits: no reset, no hosted target, no edits to the migration files, and no deletion of existing rows. This investigation does not authorize either write.

Production remains **NO-GO**.
