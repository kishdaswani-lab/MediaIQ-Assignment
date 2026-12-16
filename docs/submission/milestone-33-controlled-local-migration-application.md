# Milestone 33: Controlled Local Migration Application, Security Verification and Post-Migration Acceptance

Milestone outcome: **PASS**

Production status: **NO-GO**

The migration `20261208172000` is applied once on the established local assignment database. Temporary privileges were restored before commit. Historical Harbor, R1, and budget rows are unchanged.

No hosted database was changed. No provider request was made. No deployment or Git operation was performed.

## 1. Executive summary

The reviewed refusal migration is now the live function on the local assignment database. `private.refuse_validated_mia_question` still records a local refusal on the request. It no longer writes `latest_question`, `latest_answer`, or `latest_exchange_at`.

The PostgreSQL catalog name is `postgres`. The database runs in container `supabase_db_MediaIQ`, published on port 54322. There is no catalog named `MediaIQ`. That container, port, migration history, and Harbor evidence identify the assignment database used in the earlier reviews.

A full custom-format dump was taken first and restored on a disposable PostgreSQL 17 server. The preferred non-superuser procedure then applied the unmodified file in one transaction. A first attempt rolled back because a pre-commit text comparison of the search path was wrong. The database was unchanged after that rollback. The corrected check committed. Post-commit inspection matches the expected owner, ACL, and history.

## 2. Exact authorization scope

**Applied.** One migration, `20261208172000_preserve_validated_exchange_on_server_refusal.sql`, on the local assignment database reached through container `supabase_db_MediaIQ`.

Not done: additional migrations, hosted changes, provider calls, deployment, or Git operations.

## 3. Verified repository state

**Verified.** Root `the repository`, branch `main`. Existing uncommitted work was left in place. The migration file was not edited.

## 4. Migration filename and checksum

**Verified before and after application.**

SHA-256: `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2`

The version is unique. The predecessor on the database was `20261207073000`. The version was absent before the successful commit.

## 5. Target database identity

**Verified through `docker exec` into `supabase_db_MediaIQ`, not by a host connection string.**

| Item | Value |
|---|---|
| Container | `supabase_db_MediaIQ` |
| Image | `public.ecr.aws/supabase/postgres:17.12.0.000` |
| Published port | 54322 |
| Catalog name | `postgres` |
| Current user for the migration | `postgres` |
| PostgreSQL | 17.12 |
| Superuser | No |
| Other catalogs on that server | `_supabase`, `storage_vectors`, templates |

Port 54322 on this container is the established assignment database. The migration was not sent to `_supabase`, `storage_vectors`, a hosted project, or ports 54329–54334.

## 6. Pre-migration role and privilege baseline

**Verified and saved.**

`postgres` is not a superuser. It can create roles and databases, inherits by its own role attribute, can log in, and has `BYPASSRLS`. `supabase_admin` is a superuser. `mediaiq_evidence_owner` is not a superuser, cannot log in, and does not have `BYPASSRLS`. `mediaiq_evidence_writer` can log in and does not have `BYPASSRLS`.

Membership of `postgres` in `mediaiq_evidence_owner`:

| Grantor | Admin | Inherit | Set |
|---|---|---|---|
| `postgres` | No | No | No |
| `supabase_admin` | Yes | No | No |

Schema `private` is owned by `postgres`. The function owner had usage and did not have `CREATE`. `pg_has_role` usage and set were both false.

The private function was `SECURITY DEFINER`, owner `mediaiq_evidence_owner`, search path empty, ACL owner-only, and it still assigned `latest_question`. The public wrapper granted `authenticated` and resolved the owner with `private.current_session_owner()`, which raises `28000` when the session is missing.

Snapshots are in `docs/submission/milestone-33-evidence/`.

## 7. Backup location, format, checksum, and verification

**Verified. Not stored in the Git repository.**

| File | Format | Bytes | SHA-256 |
|---|---|---|---|
| `a local recovery copy (m33-postgres-before.dump)` | `pg_dump` custom | 747,927 | `C9B33A90B07DFA8D02DC171A25AC6952266BE6E6AE07814465D541C15D01A7DE` |
| `a local recovery copy (m33-globals-before.sql)` | `pg_dumpall --globals-only` | 11,455 | `C7A13AAADF77E2488AFF95AE8ADD4D300F4B1798E0303E1FD530C9E629B4A555` |

Both commands exited 0. The custom dump's table of contents includes the private function owned by `mediaiq_evidence_owner`, its comment, and its ACL, plus the public wrapper and its ACL. The globals file holds role definitions and must stay outside Git.

**Restore tested.** Container `mediaiq-m33-restore-pg` used the same PostgreSQL 17.12 image and port `127.0.0.1:55438`. Restoring as the container's non-superuser `postgres` stopped because it could not assume `supabase_admin`. Restoring as disposable `supabase_admin` then stopped on a missing `supabase_realtime_admin` role. That role was created only on the disposable server. The retry exited 0.

The restored database had 28 migration versions, the predecessor present, this migration absent, the private function still containing the old exchange assignment, the owner-only ACL, Harbor at 142 bytes with spend `20.00`, clicks `300`, impressions `1500`, CTR `0.2`, exchange digest `2f9dc58cef3b991b525a0b7c0dcf34b7`, and R1 `refused` with references `[]`. The disposable container was removed afterward. The established database was not restored over.

## 8. Original function and ACL snapshots

**Saved before the write.**

- `docs/submission/milestone-33-evidence/private-function-before.sql`
- `docs/submission/milestone-33-evidence/public-wrapper-before.sql`
- `docs/submission/milestone-33-evidence/baseline-before.txt`
- `docs/submission/milestone-33-evidence/private-function-after.sql`

The private ACL before and after is `{mediaiq_evidence_owner=X/mediaiq_evidence_owner}`. The wrapper ACL before and after includes `authenticated`.

## 9. Exact execution method

**Applied with the preferred procedure.** The session user was `postgres`, not a superuser. `supabase_admin` was not used to apply the migration. It was used only for the rolled-back behavior fixture, because `postgres` does not have insert permission on the evidence tables.

The unmodified file was executed with `\i` after `SET LOCAL ROLE mediaiq_evidence_owner`. The driver is `docs/submission/milestone-33-evidence/apply.sql`.

## 10. Transaction sequence

**Applied.**

The first transaction reached `CREATE FUNCTION`, `COMMENT`, and `ALTER FUNCTION`, then a pre-commit check compared `proconfig::text` with the literal `search_path=""`. The stored value is the array element `search_path=""`, whose text form is escaped, so the comparison raised `private function check failed`. `COMMIT` did not run. A new session showed the old function, 28 history rows, both membership rows unchanged, and owner `CREATE` false.

The check was changed to compare the `proconfig` array. The migration file was not changed. The second transaction committed.

That committed transaction:

1. Checked catalog `postgres`, user `postgres`, non-superuser, 28 versions, predecessor present, new version absent.
2. Saved both membership rows, the wrapper hash, the Harbor digest, and the budget counts.
3. Granted `CREATE` on schema `private` to `mediaiq_evidence_owner`.
4. Granted `mediaiq_evidence_owner` to `postgres` with inherit true and set true, without granting admin.
5. Set the local role to `mediaiq_evidence_owner`.
6. Ran the unmodified migration.
7. Reset the role.
8. Revoked `CREATE`.
9. Granted the membership back with inherit false and set false.
10. Inserted history version `20261208172000`.
11. Checked memberships, schema privilege, function, wrapper, history, Harbor, R1, the failed request, and accounting.
12. Committed.

## 11. Temporary privilege changes

**Applied only inside the committed transaction.**

- `CREATE` on schema `private` for `mediaiq_evidence_owner`.
- Inherit true and set true on the membership granted by `postgres`.

Admin was not granted. The `supabase_admin` membership row was not the target of the grant.

## 12. Evidence that all temporary privileges were restored

**Verified before commit and again after commit.**

| Check | After commit |
|---|---|
| Grantor `postgres` | Admin no, inherit no, set no |
| Grantor `supabase_admin` | Admin yes, inherit no, set no |
| Owner `CREATE` on `private` | No |
| `pg_has_role` set | No |
| `pg_has_role` usage | No |
| `postgres` `BYPASSRLS` | Still yes, as before |
| `service_role` `BYPASSRLS` | Still yes, as before |

No new bypass attribute was added.

## 13. Migration application result

**Applied once.** History count is 29. Version `20261208172000` appears once, named `preserve_validated_exchange_on_server_refusal`. No other version was added.

## 14. Post-migration function definition and security

**Verified.**

| Property | Result |
|---|---|
| Signature | `private.refuse_validated_mia_question(uuid, uuid, uuid, text)` |
| Return | `request_id`, `state`, `result_code`, `rendered_text` |
| Owner | `mediaiq_evidence_owner` |
| Security | `SECURITY DEFINER` |
| Search path | empty |
| Request update | Present |
| `latest_question` assignment | Absent |

## 15. ACL and effective privilege verification

**Verified.**

Private function execute: owner yes; `public`, `anon`, `authenticated`, `service_role`, and `mediaiq_evidence_writer` no.

Public wrapper execute: `authenticated` yes. Its definition hash matched the pre-migration wrapper inside the transaction, and its ACL text is unchanged.

No table privilege was granted by this migration.

## 16. Migration-history result

**Verified.** `20261207073000` remains the previous row. `20261208172000` is the only newer row.

## 17. Historical data-integrity results

**Verified.**

| Record | After commit |
|---|---|
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | `refused`, references `[]`, sentence `That response could not be checked against the saved evidence.` |
| `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed`, `result_not_stored` |
| Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301` | 142 bytes, spend `20.00`, clicks `300`, impressions `1500`, CTR `0.2` |
| Harbor channels | Search spend `12.00`, Social spend `8.00` |
| Revenue and conversions | Absent |
| File CPC | Omitted, `not_exact` |
| Exchange digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` |

The stored Harbor exchange is still the question `What is the total spend across all campaigns?` and the R1 refusal sentence. The migration did not invent a USD 20.00 answer.

## 18. Reservation and usage integrity

**Verified.** Reserved and hold amounts remain zero. Spent amounts remain PHP `0.00368192` and USD `0.0000523`. Usage rows remain 3, with 1 HTTP status. Reconciliation rows remain 2. No reservation was created or released.

## 19. Behavioral acceptance results

**Tested on the applied function, then rolled back.** `postgres` cannot insert into the evidence tables, so the fixture ran as `supabase_admin` with `request.jwt.claim.sub` set to the Harbor owner. That lets row security see the fixture. The script ended with `ROLLBACK`. A following read found zero synthetic rows and the same Harbor digest.

| Case | Result |
|---|---|
| A. Factual exchange, then recommendation refusal | Request `refused`. Exchange question and answer unchanged |
| B. First refusal on an empty exchange | Exchange stayed null |
| C. Same request refused again | `unchanged`, original recommendation sentence kept |
| D. Revenue selection refusal | `That metric was not included in the saved evidence.` Factual exchange unchanged. No provider call |
| E. Other owner | `not_found` |
| H. Usage and budget | Unchanged during the fixture |

## 20. Owner isolation and follow-up context

**Tested for the database function. Follow-up selection remains the application rule.**

The foreign-owner call returned `not_found` and did not change the fixture exchange. `validatedFollowUp` still rejects refusal sentences, the unsupported-question sentence, and the ambiguous-question sentence. Those checks are in the existing application tests, which passed. Harbor's saved exchange is still the refusal sentence, so it is not a completed factual follow-up.

The browser was not used. Submitting a question on the Harbor page could write a request. The live function was tested with the rolled-back fixture instead.

## 21. Application test results

| Suite | Result |
|---|---|
| Acceptance unit suite | 267 tests, 266 passed, 1 skipped, 0 failed |
| Skipped test | `restores the schema owner only when the runner follows reset role`. That skip is not a pass |
| Dedicated role-transition suite | 6 passed, 0 skipped |
| Persistence | 1 passed, 0 skipped |
| Refusal-exchange | 1 passed, 0 skipped |

The acceptance command ran the dedicated role-transition suite after the unit suite.

## 22. Lint and TypeScript results

**Verified.** `npm run lint` exit 0. `npx tsc --noEmit` exit 0.

## 23. Production build result

**Verified.** `npm run build` exit 0. Next.js 16.4.6 wrote `.next` and generated 23 pages. `MEDIAIQ_NEXT_DIST_DIR` was unset. This was a local build, not a deployment.

## 24. Recovery readiness

**Verified.** The pre-migration dump and globals file are still at the paths and checksums in section 7. The before and after function files are in `docs/submission/milestone-33-evidence/`. The migration checksum is unchanged.

Do not restore that dump over the established database unless a later approval says to. A reversal of the function body would be a new migration, not an edit of `20261208172000`.

## 25. Files changed

- `docs/submission/milestone-33-controlled-local-migration-application.md`
- `docs/submission/milestone-33-evidence/baseline-before.txt`
- `docs/submission/milestone-33-evidence/private-function-before.sql`
- `docs/submission/milestone-33-evidence/private-function-after.sql`
- `docs/submission/milestone-33-evidence/public-wrapper-before.sql`
- `docs/submission/milestone-33-evidence/migration-sha256.txt`
- `docs/submission/milestone-33-evidence/apply.sql`
- `docs/submission/milestone-33-evidence/behavior-rollback.sql`

The recovery dump is outside the repository. The migration SQL file was not edited.

## 26. Remaining limitations

The Harbor exchange is still the historical refusal sentence. This migration does not rewrite it into a factual answer.

The first transaction's check was wrong and rolled back. Only the second transaction committed.

A full restore needs the Supabase image, a superuser, and the platform role `supabase_realtime_admin`. The disposable test created that role and restored successfully. Restoring as ordinary `postgres` does not.

Production remains NO-GO. No live provider validation was run.

## 27. Milestone outcome

**PASS.** The exact migration is applied once. Privileges match the baseline. The refusal function no longer overwrites a validated exchange. Historical rows and accounting match the baseline.

## 28. Production-readiness status

**NO-GO.** The change is local only. Hosted databases were not modified, and no live provider answer was validated.
