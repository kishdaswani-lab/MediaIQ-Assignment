# Milestone 14D: local role repair and database alignment

Local unpublished record. 7 December 2026.

Status: **LOCAL DATABASE ALIGNED. MILESTONE 14 REMAINS BLOCKED.**

The two authorized role memberships were granted, and the four authorized migrations were applied to the existing local MediaIQ database. Existing users and application rows were preserved. Owner A’s browser session was not exercised after the repair, so upload, calculation display, invalid-file rejection, Owner B isolation, MIA context, and owner-scoped deletion remain unverified.

Production remains NO-GO. Nothing was staged, committed, or pushed. No hosted project was contacted or modified. Ports 54329–54334 were not used.

## 1. Owner authorization

The owner authorized two membership grants, executed by `supabase_admin`, and then exactly these four migrations, in timestamp order, on the existing local database:

1. `20261205233000_verified_session_owner.sql`
2. `20261206013000_reservation_count_without_bypass.sql`
3. `20261206023000_hold_count_without_row_access.sql`
4. `20261207073000_revoke_service_role_foundation_privileges.sql`

The authorization included post-migration verification and the previously authorized Owner A application tests. It did not authorize another database, migration, role change, deployment, or provider call.

## 2. Local database target

| Item | Confirmed value |
| --- | --- |
| Host | `127.0.0.1` |
| PostgreSQL port | `54322` |
| Database | existing local MediaIQ database `postgres` |
| Container | `supabase_db_MediaIQ` |
| Engine | PostgreSQL 17.12 |
| Migration command | `npx --no-install supabase migration up` |
| Target line | `local stack (127.0.0.1:54322)` |

`postgres` is not a superuser. `supabase_admin` is a local superuser and was used only for the two authorized grants. The migration runner remained the non-superuser local Supabase command.

## 3. Repository

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `0f04d379d52302da09cb17c676013419fc610578` |

The working tree was already dirty and was left unstaged. The Owner Decision Register version 1.3 was read and was not edited. `AGENTS.md`, `.cursorrules`, and the Milestone 14A, 14B, and 14C records were read before any write.

## 4. Preflight

Preflight matched the Milestone 14B and 14C baseline.

- Local Supabase was the existing MediaIQ stack on port 54322.
- Migration history contained exactly 24 versions, ending at `20261123183000`.
- The four named files were the only pending migrations.
- Their SHA-256 values matched the Milestone 14C record.
- Protected ports 54329–54334 were outside the target.
- The public application client remained on the local API host `127.0.0.1:54321`.
- `MEDIAIQ_ROLE_TRANSITION_TEST_URL` was not pointed at this database.

The application dev server on port 3000 was already running and was left running. The production build used a separate output directory so it would not replace the dev server’s `.next` output.

## 5. Original role graph

Before the grants, the graph matched Milestone 14C.

`postgres` was a member of `mediaiq_evidence_owner`, `mediaiq_evidence_writer`, `mediaiq_security_owner`, `mediaiq_security_maintainer`, `mediaiq_security_operator`, and `mediaiq_security_writer`. Each of those rows had grantor `supabase_admin`, admin true, inherit false, and set false.

`mediaiq_security_operator` was a member of `mediaiq_security_maintainer`, with grantor `postgres`, admin false, inherit false, and set true.

`mediaiq_mia_reservation_reader` and `mediaiq_mia_reservation_counter` had no membership rows. Both existed, could not log in, did not inherit, and still had `BYPASSRLS` until the second migration. `supabase_admin` could grant both roles. The two grants do not make either role a member of `postgres`, so they do not create a cycle. The authorized options do not turn on inherit or set.

## 6. Role grants

Executed as `supabase_admin` after confirming `current_user` was `supabase_admin` and `rolsuper` was true:

```sql
GRANT mediaiq_mia_reservation_reader
TO postgres
WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;

GRANT mediaiq_mia_reservation_counter
TO postgres
WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
```

Both statements returned `GRANT ROLE`.

Immediate result for the `supabase_admin` rows:

| Membership | Admin | Inherit | Set |
| --- | --- | --- | --- |
| `postgres` member of reservation reader | true | false | false |
| `postgres` member of reservation counter | true | false | false |

`pg_has_role` for `SET` was false for `postgres` and for `authenticated` on both roles. The six existing evidence and security memberships were unchanged. No other membership was added by these two statements.

The later migrations add a second membership row for each of the reader, the counter, and the evidence owner. The grantor of each second row is `postgres`, and admin, inherit, and set are all false. That is the migration’s own `GRANT ... WITH SET TRUE` followed by `REVOKE SET OPTION`. `pg_has_role(..., 'SET')` remains false. `postgres` still does not inherit those roles.

## 7. Migration files and hashes

SHA-256, unchanged after application:

| File | SHA-256 |
| --- | --- |
| `20261205233000_verified_session_owner.sql` | `e93c4b8cde6b1f227805a4a0bf64f840eeaa2b7dafe6d561cc47260a8c241a68` |
| `20261206013000_reservation_count_without_bypass.sql` | `abc3727adec26e34d08bf4c225b57ea6a439c30566cc978e026a886eb39e1333` |
| `20261206023000_hold_count_without_row_access.sql` | `b0352b3f1b4fccb02654c33850a0832063153aacb803d497414ea6fd3242ed6c` |
| `20261207073000_revoke_service_role_foundation_privileges.sql` | `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04` |

The files were not edited.

## 8. Migration execution

`npx --no-install supabase migration up` exited 0. The target was `local stack (127.0.0.1:54322)`. It applied only the four authorized files, in timestamp order, and reported `Migrations applied`.

Each version is recorded once. The catalog has 28 versions and 28 distinct versions. The latest version is `20261207073000`. No fifth migration was applied. History was not repaired by hand.

## 9. Post-migration security verification

### Session ownership

`private.current_session_owner()` exists. Its owner is `postgres`. It is `SECURITY DEFINER`. Its search path is empty. Execute is granted to `mediaiq_evidence_owner`. `authenticated`, `anon`, `service_role`, and `mediaiq_evidence_writer` cannot execute it.

The public evidence functions are:

- `public.insert_campaign_evidence(text, jsonb, text, text)`
- `public.read_campaign_evidence(uuid)`
- `public.list_campaign_evidence(integer, timestamptz, uuid)`
- `public.delete_campaign_evidence(uuid)`
- `public.read_mia_evidence_context(uuid)`

Each is owned by `mediaiq_evidence_owner`, is `SECURITY DEFINER`, and has an empty search path. The insert signature has no owner argument. Its body calls `current_session_owner`. `authenticated` can execute the four evidence functions. `anon`, `service_role`, and `mediaiq_evidence_writer` cannot.

The older private insert that accepts `p_owner_id uuid` still exists. `authenticated` and `mediaiq_evidence_writer` cannot execute it. The private evidence policies on `campaign_evidence`, `mia_request`, `mia_usage`, and `mia_reservation_reconciliation` use `current_session_owner`.

### Reservation roles

Both reservation roles cannot log in, do not inherit, and no longer have `BYPASSRLS`.

Neither the counter nor the reader can select `private.mia_usage`, `private.mia_reservation_reconciliation`, or `private.mia_hold_count`. `authenticated` and `mediaiq_evidence_writer` also cannot select those tables. The counter select policies created by the second migration are absent after the third migration, which drops them. The owner policies remain.

### Hold count

`private.mia_hold_count` exists and is owned by `mediaiq_evidence_owner`. Row level security is off on that table, which is the design in the third migration: access is limited by ownership and grants, and the count is maintained by trigger functions. The table ACL names only `mediaiq_evidence_owner`. Runtime roles have no direct row privilege.

### Service-role hardening

`service_role` has no privilege entries on `workspaces`, `workspace_members`, `businesses`, `business_members`, or `industry_taxonomy`.

`postgres` default privileges for tables in `public` now name `anon`, `authenticated`, and `postgres`. `service_role` is no longer in that table default. `postgres` defaults for functions and sequences still include `service_role`. `supabase_admin` defaults in `public` are unchanged and still include `service_role` for tables, functions, and sequences. No global default-privilege row was introduced.

### Existing security configuration

The five foundation tables remain owned by `postgres`. Row level security is on, and force row level security is now on, as the first migration specifies. `private.campaign_evidence`, `private.mia_request`, `private.mia_usage`, and `private.mia_reservation_reconciliation` still have both row level security and force row level security.

The evidence-owner and security-role memberships that existed before the grants still have the same grantor and the same admin, inherit, and set flags. The extra false/false/false rows described above come from the migrations’ temporary set grants.

## 10. Existing data preservation

Counts and identifiers after the migrations match the pre-write baseline.

Auth users, five:

| User id | Account |
| --- | --- |
| `the signed-in owner` | Owner A, `the signed-in owner` |
| `434bbcea-1fc7-48f9-8a1c-be3148caf3a2` | Pre-existing personal account. The email is not repeated here. |
| `47f8e2d2-e721-448a-bbac-f9460eb2ad33` | `mediaiq-test@example.com` |
| `7fbdd56b-b745-4dd8-813e-bbc7ef546299` | `mediaiq-refresh-test@example.com` |
| `83729590-4a8e-4729-847a-b14bede71c40` | `demo.explainer.20261205@example.com` |

Evidence remains one row: `629fd841-067c-40dd-a89e-511c5b8dd901`, owner `47f8e2d2-e721-448a-bbac-f9460eb2ad33`.

MIA requests remain five, all owned by that same evidence owner:

- `10cade0b-e796-4016-937f-50487c19da1a`
- `7d3ce176-4ed6-4dc3-b621-5bcd957fd643`
- `9489ef4a-bdd5-4c26-93ac-073da134da64`
- `ac0c3199-a5e2-4877-898b-d4762468c007`
- `f5e7d004-a712-4237-b8ab-34d941f17c17`

Workspaces remain 0. Businesses remain 0. No user or application row was deleted or recreated.

## 11. Owner A authentication

Unverified in this milestone.

The local app was still running, and its public client was still the local API. A browser tab titled Performance was already open at `http://localhost:3000/performance`. Opening the upload page for the authorized Owner A test was blocked by the review gate, and the approval card was skipped. No password or authenticator code was entered. The session was not reconfirmed.

## 12. Valid upload persistence

Unverified. `m14-spring.csv` was not uploaded after the schema repair. No new evidence row was created by this milestone. The public insert function now exists in the database. Its visibility through the local HTTP schema cache was not separately checked, because that check would have used the local publishable key.

## 13. Calculation comparison

Not compared on screen. The independent expected result, calculated before any upload, remains:

Campaign file: 2 records, 2024-03-01 through 2024-03-02, 1,500 impressions, 350 clicks, 15 conversions, spend 15.00 USD, revenue 70.00 USD.

Search: CTR 0.25, CPC 0.04, cost per conversion 1, revenue per spend 5.

Social: CTR 0.2, CPC 0.05, cost per conversion 1, revenue per spend 4.

File CTR `350/1500` and file CPC `15/350` are not exact at the approved display precision and must be omitted. File cost per conversion `15/15` is 1. File revenue per spend `70/15` is not exact and must be omitted. An omitted rate must not appear as zero.

## 14. Invalid CSV results

Not retested after alignment. The eight cases remain the required retest: missing `clicks` header, impression `1.5`, spend `-1`, date `2026-02-31`, unclosed quote, empty file, duplicate `spend` header, and header only. Each must be rejected with no new evidence row.

## 15. Automated tests

| Check | Result |
| --- | --- |
| `npm test` | 212 passed, 0 failed. The runner summary printed 0 skipped. The isolated role-transition suite printed `SKIP` because `MEDIAIQ_ROLE_TRANSITION_TEST_URL` is unset. It was not pointed at port 54322 or at a hosted database. |
| `npm run lint` | Passed after the isolated build directory was removed. An earlier run reported 138 errors and 64 warnings, all inside `supabase/.temp/m14d-dist`, which ESLint scanned because the production build had written there. |
| `npx tsc --noEmit` | Passed. |
| Production build | Passed. Next.js 16.4.6, 23 app routes, output isolated at `supabase/.temp/m14d-dist`. That directory was deleted afterward. The build added two `tsconfig.json` include entries for that directory; those entries were removed. The dev server was not stopped. |

These checks do not show that the browser upload, calculation screen, or invalid-file rejection passed.

## 16. Remaining blockers

- Owner A must sign in through the normal screen if the local session is no longer active. Password entry and authenticator enrollment stay manual.
- The valid `m14-spring.csv` upload, retrieval, and displayed totals are unverified.
- The eight invalid CSV cases are unverified after the schema repair.
- Owner B was not created. Cross-owner isolation is unverified.
- MIA evidence-context behavior, without a live provider, is unverified.
- Owner-scoped deletion is unverified.
- The quality-notes packet gap remains open.
- Production and preview use of `MEDIAIQ_EVIDENCE_DATABASE_URL` remains refused.

## 17. Hosted projects

No hosted Supabase project was queried or modified. Hosted SMTP and Auth settings were not changed. No deployment and no live provider call were made.

## 18. Protected environments

Ports 54329–54334 were not opened or modified. The local database was not reset, dropped, recreated, or truncated. No disposable PostgreSQL container was created for this milestone.

## 19. Verdicts

| Area | Verdict |
| --- | --- |
| Role repair | PASS |
| Local migration alignment | PASS |
| Session ownership | PASS |
| Reservation role security | PASS |
| Service-role hardening | PASS |
| Existing data preservation | PASS |
| Owner A authentication | UNVERIFIED |
| Valid upload persistence | UNVERIFIED |
| Calculation display | UNVERIFIED |
| Invalid CSV rejection | UNVERIFIED |
| Milestone 14 overall | BLOCKED |

Milestone 14 can continue. The local schema blocker that stopped the valid upload is repaired. It remains incomplete until Owner A’s upload and retrieval, the invalid CSV retest, Owner B isolation, MIA evidence context, and owner-scoped deletion are verified. Production remains NO-GO.
