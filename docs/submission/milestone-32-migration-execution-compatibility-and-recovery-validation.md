# Milestone 32: Migration Execution Compatibility and Recovery Validation

Milestone outcome: **CONDITIONAL**

Production status: **NO-GO**

The unmodified migration cannot be applied by the established local migration role with its current membership flags. A disposable test proved a single-transaction procedure that uses privileges that role already has, applies the file, and restores those flags before commit. That procedure was not run against port 54322. A separate owner approval is still required before any persistent application. This milestone does not grant that approval.

No live provider request was made. R1 was not retried. R2 and R3 were not sent. No backup of the established database was taken. No deployment or Git operation was performed.

## 1. Executive summary

SHA-256 of `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql` matches the Milestone 31 hash. The file was not edited.

On the established database, `postgres` is not a superuser. It owns schema `private` and has `ADMIN` on `mediaiq_evidence_owner`, but that membership has `INHERIT FALSE` and `SET FALSE`. The function owner has `USAGE` on `private` and does not have `CREATE`. The private function remains executable only by its owner.

On a new PostgreSQL 17 database bound to `127.0.0.1:55437`, a role with those restrictions failed the unmodified file with SQLSTATE `42501`, `must be owner of function refuse_validated_mia_question`. The failure left the original function, owner, ACL, and migration history unchanged. The same role also cannot `SET ROLE` to the function owner.

The function owner itself cannot run `CREATE OR REPLACE` while it lacks `CREATE` on schema `private` (`42501`, `permission denied for schema private`). A container superuser can run the file. `CREATE OR REPLACE` preserved the owner-only ACL. A rolled-back transaction restored the old function. A committed run left the owner, `SECURITY DEFINER`, empty search path, and owner-only ACL in place, and removed the evidence-row update.

The least-privilege procedure that succeeded is not a superuser run. In one transaction the restricted role granted `CREATE` on `private` to the function owner, granted itself `INHERIT` and `SET` on that role, ran the unmodified file as the owner, then revoked `CREATE` and restored `INHERIT FALSE` and `SET FALSE` before commit. After commit, the function no longer overwrites the exchange, and the temporary privileges were gone.

A `pg_dump` of that disposable database restored into a second disposable database with the function owner, ACL, security mode, search path, factual exchange, and refusal behavior intact.

## 2. Repository and migration checksum

**Verified.** Repository root `the repository`, branch `main`. Existing uncommitted work was left in place. The migration file is still untracked. No migration file is later than `20261208172000`, and no other file uses that version.

SHA-256: `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2`

That matches the Milestone 31 hash. The SQL was not changed.

## 3. Actual established local role model

**Verified read-only on container `supabase_db_MediaIQ`, database `postgres`, PostgreSQL 17.12, published port 54322.**

| Role | Superuser | Create role | Create database | Role inherit attribute | Login | Bypass RLS |
|---|---|---|---|---|---|---|
| `postgres` | No | Yes | Yes | Yes | Yes | Yes |
| `supabase_admin` | Yes | Yes | Yes | Yes | Yes | Yes |
| `mediaiq_evidence_owner` | No | No | No | No | No | No |
| `mediaiq_evidence_writer` | No | No | No | No | Yes | No |
| `anon` | No | No | No | Yes | No | No |
| `authenticated` | No | No | No | Yes | No | No |
| `service_role` | No | No | No | Yes | No | Yes |

`postgres` membership in `mediaiq_evidence_owner` is two rows:

| Grantor | Admin | Inherit | Set |
|---|---|---|---|
| `supabase_admin` | Yes | No | No |
| `postgres` | No | No | No |

`pg_has_role` for `postgres` against `mediaiq_evidence_owner`: member true, usage false, set false. `postgres` cannot assume that role.

Schema `private` is owned by `postgres`. `postgres` and `supabase_admin` have `CREATE` on it. `mediaiq_evidence_owner` has `USAGE` and does not have `CREATE`.

Private `refuse_validated_mia_question` is `SECURITY DEFINER`, owner `mediaiq_evidence_owner`, search path `""`, ACL `{mediaiq_evidence_owner=X/mediaiq_evidence_owner}`. Execute is false for `public`, `anon`, `authenticated`, `service_role`, and `mediaiq_evidence_writer`. The body still assigns `latest_question`.

The public wrapper is `SECURITY DEFINER`, same owner, empty search path. Its ACL also grants `authenticated`. It calls `private.current_session_owner()` and raises `28000` when that value is null. This migration does not change the wrapper.

`schema_migrations` contains `20261205233000` and `20261207073000`. It does not contain `20261208172000`. The writer execute grant remains absent.

## 4. PostgreSQL ownership requirements

**Verified by PostgreSQL 17 tests on the disposable database, not by assumption.**

`CREATE OR REPLACE FUNCTION` on an existing function requires the current user to own the function, or to be a superuser. Membership with `INHERIT FALSE` is not enough. The statement also requires `CREATE` on the containing schema. The function owner, connected as itself, received `42501` `permission denied for schema private`.

`ALTER FUNCTION ... OWNER TO mediaiq_evidence_owner`, when the function is already owned by that role, succeeded for a session whose user was that owner even without `CREATE` on the schema. It did not change the body, owner, or ACL. It is not a substitute for the failed replace.

`SET ROLE mediaiq_evidence_owner` requires the `SET` option on the membership, or a superuser session user. The restricted role received `42501` `permission denied to set role "mediaiq_evidence_owner"`.

A superuser can run all three statements in the file without a schema `CREATE` grant to the function owner.

An early `SET ROLE` check that appeared to succeed was invalid: the session user was still the container superuser. The retest logged in as the restricted role and failed as shown above.

## 5. Disposable database identity and isolation evidence

**Verified before any SQL.**

| Check | Result |
|---|---|
| Container | `mediaiq-m32-compat-pg` |
| Image | `postgres:17` |
| Server version | PostgreSQL 17.12 |
| Bind | `127.0.0.1:55437` only |
| Database | `postgres` |
| Port excluded | Not 54322, not 54329–54334, not 55435 |
| Pre-existing evidence table | None |
| Bootstrap user | Container `postgres`, superuser, used only to build the fixture |
| Migration role | `m32_migrator`, not a superuser |

The fixture used synthetic ids. Harbor, R1, and the earlier failed request were not copied. The restricted tests ran with `current_user` `m32_migrator` or with a separate login as `mediaiq_evidence_owner`. They did not run as the container superuser.

The container volume was `2f064169b77183cd706cf367c4d3407dcad6eed4fece64b04864404c82343b91`. It was removed with the container. The protected containers on ports 54329–54334 were still present afterward.

## 6. Restricted-role migration execution result

**Failed. Verified.**

Before the file ran, the effective user was `m32_migrator`, superuser false, member true, usage false, set false, owner `CREATE` false. The original function still assigned `latest_question`. Its ACL was owner-only.

Inside one transaction, the unmodified file failed on `CREATE OR REPLACE`.

After the transaction aborted:

- The function still assigned `latest_question`.
- The owner was still `mediaiq_evidence_owner`.
- `SECURITY DEFINER` and the empty search path remained.
- The ACL was unchanged.
- Writer, `anon`, `authenticated`, `service_role`, and `public` still had no private execute.
- The public wrapper ACL was unchanged.
- Migration history still had no `20261208172000` row.

An autocommit attempt of the `CREATE OR REPLACE` statement as the same role failed with the same SQLSTATE and left the same state.

## 7. Exact SQLSTATE and failure reason

**Verified.**

| Attempt | SQLSTATE | Message |
|---|---|---|
| Restricted role, whole file in a transaction | `42501` | `must be owner of function refuse_validated_mia_question` |
| Restricted role, `CREATE OR REPLACE` alone | `42501` | `must be owner of function refuse_validated_mia_question` |
| Restricted role, `SET ROLE mediaiq_evidence_owner` | `42501` | `permission denied to set role "mediaiq_evidence_owner"` |
| Function owner, `CREATE OR REPLACE` | `42501` | `permission denied for schema private` |

The missing rights for the unmodified file, as the migration role, are ownership of the function for the current user and `CREATE` on schema `private` for the user who replaces the function. `INHERIT FALSE` blocks the membership from counting as ownership. `SET FALSE` blocks assuming the owner. The owner cannot replace the function until it has `CREATE` on `private`.

## 8. Alternative execution strategies

| Alternative | Result | Security effect |
|---|---|---|
| A. Existing superuser | **Passed as a control.** The container superuser ran the file. `supabase_admin` is the established superuser and can do the same without a new grant. | No membership or schema grant changes. Uses an already-superuser operator for one transaction. |
| B. `SET ROLE` with the current flags | **Failed.** `42501`. | No change. The current flags do not allow it. |
| C. Temporary grants in one transaction | **Passed, then privileges were restored before commit.** The restricted role already owns `private` and has `ADMIN` on the function owner. It granted `CREATE` to that owner, granted itself `INHERIT TRUE` and `SET TRUE`, ran the file as the owner, revoked `CREATE`, and set the membership back to `INHERIT FALSE` and `SET FALSE`. | Temporary only if the revoke is in the same transaction. A commit without the revoke would leave `CREATE` and `SET` in place. An attempt to grant `ADMIN` back to the original grantor failed with `0LP01`. The successful grant did not use `ADMIN`. |
| D. Drop `ALTER FUNCTION ... OWNER` | **Not sufficient by itself.** The owner still cannot `CREATE OR REPLACE` without `CREATE` on `private`. The file was not edited. | Avoiding the owner statement would not remove the schema permission failure. |
| E. Privileged operator only | Viable, and broader than C. | No permanent grant, but it depends on `supabase_admin`. |

**Recommended least-privilege option: C, only as one explicitly approved transaction.** It uses privileges the migration role already has. It does not make `postgres` a superuser and does not leave a permanent grant when the revoke is committed with the migration.

The simpler alternative, if the owner does not want the migration role to grant itself `SET` even briefly, is A: `supabase_admin` runs the unmodified file in one transaction.

The disposable membership was one row. The established database has two membership rows. A future run must read both rows after commit and confirm every one still has inherit false and set false.

## 9. CREATE OR REPLACE ACL test results

**Passed on the superuser control, and again after the restricted role ran the file under temporary grants.**

| Point | Private ACL | Evidence overwrite present |
|---|---|---|
| Before replace | `{mediaiq_evidence_owner=X/mediaiq_evidence_owner}` | Yes |
| After `CREATE OR REPLACE`, before commit | Same ACL, owner unchanged | No |
| After `ALTER FUNCTION ... OWNER` | Same ACL, owner unchanged | No |
| After rollback | Same ACL | Yes |
| After commit | Same ACL | No |

Execute after commit remained true for the owner and false for `public`, `anon`, `authenticated`, `service_role`, and `mediaiq_evidence_writer`. The public wrapper kept its `authenticated` grant. No grant was added to make the test pass.

## 10. Ownership and security verification

**Passed after the committed disposable apply.**

- Owner: `mediaiq_evidence_owner`
- `SECURITY DEFINER`: true
- Search path: `""`
- Owner login: false
- Owner `CREATE` on `private`: false
- Restricted role `SET`: false
- Restricted role usage of the owner: false

## 11. Transaction and rollback results

**Passed.**

A restricted-role failure inside a transaction restored nothing because it changed nothing. The original definition remained.

A superuser transaction applied the file, recorded the version, and then rolled back. The overwrite returned, the ACL was unchanged, and the version row was gone.

A later superuser transaction committed the file and the version row. The ACL stayed owner-only.

The temporary-grant transaction that deliberately rolled back restored `SET` false and owner `CREATE` false.

A later single session began a transaction, applied the grants, ran the unmodified file, revoked the grants, and committed. Exit code 0. The post-commit checks in section 10 are that session's result.

These were explicit transactions. This milestone did not claim that an unwrapped autocommit runner is safe. An autocommit failure of the restricted role was safe only because the first statement failed. An autocommit run of the temporary grants would be unsafe if a later statement failed after `GRANT` had committed.

## 12. Logical dump and restore results

**Passed for the disposable database. Not run against port 54322.**

`pg_dump` from the disposable server wrote `/tmp/m32-full.sql` at 13,094 bytes and exited 0. The dump was restored into a new database, `m32_restore`, on that same disposable server. Exit code 0.

The restored private function was owned by `mediaiq_evidence_owner`, `SECURITY DEFINER`, empty search path, owner-only ACL, and did not assign `latest_question`. The public wrapper still granted `authenticated`. `schema_migrations` contained `20261208172000`. The factual exchange was still `What is the total spend?` and `Spend for the file in USD was $20.00 USD.` Usage count was 0. A foreign-owner call returned `not_found`.

A second dump with owner and privilege flags omitted was 10,623 bytes. It was not restored. A recovery dump for this function must keep owners and ACLs. Those flags are the wrong recovery format.

The dump and restore used the disposable superuser. Restore of a full local dump of port 54322 would also need a privileged operator. Roles are cluster-wide; this restore worked because the roles already existed on that server. A restore onto a new server also needs those roles created first.

No established-database dump was taken.

## 13. Migration semantic tests

**Passed on the disposable database after the replacement was committed.**

| Case | Result |
|---|---|
| Recommendation refusal | `refused` and `MIA cannot recommend a campaign or budget change from this evidence.` |
| Repeat on that request | `unchanged` |
| Second request, same recommendation | Refused without changing the factual exchange |
| Foreign owner | `not_found` |
| Existing factual exchange | Question and answer unchanged |
| First refusal on an empty exchange | Question and answer stayed null |
| Completed factual request | Stayed `completed` with its spend reference |
| Usage count | 0 |
| Fixture budget | Unchanged |
| Public wrapper with no session | `28000` `authenticated session is required` |
| Public wrapper as `authenticated` on an already refused request | `unchanged` |

The disposable `current_session_owner` was a test stub that reads a session setting. It is not `auth.uid()`. The wrapper's null-session failure and its call into the private function were the behaviors under test.

## 14. Application compatibility

**Verified. No application file was changed.**

The return columns are unchanged. `persistValidatedRefusal` still accepts only `refused` or `unchanged` and still throws for every other result. The public wrapper is not modified by this migration. Recommendation refusals still happen before a provider client is built. Selection refusals still use the other function.

## 15. Established database read-only verification

**Verified after the disposable work.**

- `20261208172000` is still absent.
- The private function still assigns `latest_question`.
- Owner and ACL are unchanged.
- R1 remains `refused` with references `[]`.
- `aceaa365-7d2f-4d67-99a3-b3fbb838863f` remains `failed` / `result_not_stored`.
- Harbor exchange digest remains `2f9dc58cef3b991b525a0b7c0dcf34b7`.
- Reserved and hold amounts remain zero.
- Spent amounts remain PHP `0.00368192` and USD `0.0000523`.
- One usage row still has an HTTP status.

## 16. Full local test results

| Suite | Result |
|---|---|
| `npm run test:acceptance` unit suite | 267 tests, 266 passed, 1 skipped, 0 failed |
| Skipped unit test | `restores the schema owner only when the runner follows reset role`. The message says this skip is not a pass. |
| Dedicated role-transition suite, run by the acceptance command | 6 passed, 0 skipped, 0 failed |
| `npm run test:persistence` | 1 passed, 0 skipped, 0 failed |
| `npm run test:refusal-exchange` | 1 passed, 0 skipped, 0 failed |
| `npm run lint` | Exit 0 |
| `npx tsc --noEmit` | Exit 0 |
| `npm run build` | Exit 0. Next.js 16.4.6 wrote `.next` and generated 23 pages. `MEDIAIQ_NEXT_DIST_DIR` was unset. |

The acceptance command includes the dedicated role-transition run. A second concurrent role-transition run was not started.

## 17. Files changed

- `docs/submission/milestone-32-migration-execution-compatibility-and-recovery-validation.md`

The migration file was not edited. Temporary experiment scripts were removed and are not part of the repository.

## 18. Remaining risks and unknowns

- The established membership list has two rows. The disposable success used one. A future commit must check both rows.
- A runner that commits each statement separately can leave `CREATE` or `SET` behind if it stops after the grant.
- This milestone did not execute the local Supabase migration CLI, so its transaction wrapper was not observed. The tested mechanism was an explicit transaction.
- `supabase_admin` was not logged in as itself. The container superuser was the superuser control. `supabase_admin` is a superuser on the established database, so the same statements are available to it. That specific login was not opened.
- The disposable session-owner function is a stub.
- No backup of port 54322 exists yet.

## 19. Recommended future execution strategy

Use one transaction as the established `postgres` role. Do not apply the file by itself.

1. Confirm the checksum and that the target is `supabase_db_MediaIQ`, database `postgres`, port 54322.
2. Save the function definition, both private and public ACLs, both membership rows, and `schema_migrations`.
3. Take a full logical dump that preserves owners and ACLs. This milestone does not authorize that dump.
4. Begin a transaction.
5. `GRANT CREATE ON SCHEMA private TO mediaiq_evidence_owner`.
6. `GRANT mediaiq_evidence_owner TO postgres WITH INHERIT TRUE, SET TRUE`. Do not grant `ADMIN`.
7. `SET ROLE mediaiq_evidence_owner`.
8. Run the unmodified migration file.
9. `RESET ROLE`.
10. `REVOKE CREATE ON SCHEMA private FROM mediaiq_evidence_owner`.
11. `GRANT mediaiq_evidence_owner TO postgres WITH INHERIT FALSE, SET FALSE` for each existing membership that must return to those flags.
12. Commit.
13. Confirm the private function no longer assigns `latest_question`, the owner and ACL are unchanged, owner `CREATE` is false, every membership row has inherit false and set false, and the historical rows are unchanged.

If that grant sequence is not acceptable, the alternative is one transaction as `supabase_admin` containing only the unmodified file. That uses a superuser and changes no grants.

Do not use `supabase db push --remote`.

## 20. Exact prerequisites for separate application approval

The owner must approve all of the following before any persistent apply:

- The checksum still matches `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2`.
- The target identity is rechecked.
- A full logical dump of the established database is taken with owners and ACLs preserved, stored outside the repository, and not printed.
- A saved copy of the private function definition and ACL is taken.
- A saved copy of `schema_migrations` is taken.
- The execution choice is explicit: the single-transaction grant procedure, or `supabase_admin`.
- The transaction boundary is explicit. Statement-by-statement autocommit is not acceptable for the grant procedure.
- Post-checks cover the function body, ACL, both membership rows, owner `CREATE`, historical records, and budget totals.
- Rollback before commit is the recovery path if any statement fails. After commit, recovery is the logical dump or a new forward migration that restores the previous function body. The previous body remains in `20261122161000`.

## 21. Milestone outcome

**CONDITIONAL.** The restricted role cannot apply the unmodified file. The ownership requirements and the ACL behavior are now tested. A least-privilege transaction procedure and a superuser procedure both worked on a disposable database, and a disposable dump restored. Neither procedure was applied to a persistent database. Owner approval and an established-database backup are still outstanding.

## 22. Production-readiness status

**NO-GO.** The established function still overwrites the evidence exchange. No live provider validation was run.
