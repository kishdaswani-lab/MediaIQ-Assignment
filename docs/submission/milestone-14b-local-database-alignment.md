# Milestone 14B: local database alignment

Local unpublished record. 7 December 2026.

Status: **FAIL. NO MIGRATION APPLIED.**

The owner authorized four pending files on the existing local MediaIQ database. The local migration runner rejected the first file. The transaction rolled back. History, roles, and existing rows are unchanged. The command was not retried. Hosted databases were not contacted.

## Authorization and target

The owner authorized only:

1. `20261205233000_verified_session_owner.sql`
2. `20261206013000_reservation_count_without_bypass.sql`
3. `20261206023000_hold_count_without_row_access.sql`
4. `20261207073000_revoke_service_role_foundation_privileges.sql`

Target: the existing local database published on `127.0.0.1:54322`, database `postgres`, container `supabase_db_MediaIQ`. PostgreSQL 17.12. `supabase migration list` reported `Target: local stack (127.0.0.1:54322)`. Ports 54329–54334 had no listeners and were not used.

Repository root `the repository`, branch `main`, HEAD `0f04d379d52302da09cb17c676013419fc610578`. The working tree was already dirty. The four migration files were not edited. Nothing was staged, committed, or pushed.

## File hashes

| File | SHA-256 |
| --- | --- |
| `20261205233000_verified_session_owner.sql` | `e93c4b8cde6b1f227805a4a0bf64f840eeaa2b7dafe6d561cc47260a8c241a68` |
| `20261206013000_reservation_count_without_bypass.sql` | `abc3727adec26e34d08bf4c225b57ea6a439c30566cc978e026a886eb39e1333` |
| `20261206023000_hold_count_without_row_access.sql` | `b0352b3f1b4fccb02654c33850a0832063153aacb803d497414ea6fd3242ed6c` |
| `20261207073000_revoke_service_role_foundation_privileges.sql` | `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04` |

The privilege-file hash matches the hash already applied on the hosted development project. This run did not apply it locally.

## Pre-migration baseline

Local history had exactly these 24 versions, and no others. The four named files were the only pending versions.

`20261118020645`, `20261118055402`, `20261119130000`, `20261119131500`, `20261119143000`, `20261119151000`, `20261119152000`, `20261119160000`, `20261119180000`, `20261121231500`, `20261122003000`, `20261122143000`, `20261122144600`, `20261122150000`, `20261122151000`, `20261122152000`, `20261122161000`, `20261122173000`, `20261122190000`, `20261122194500`, `20261122213000`, `20261122223000`, `20261122233000`, `20261123183000`.

`private.current_session_owner()` was absent. `public.insert_campaign_evidence(text, jsonb, text, text)` was absent. `private.mia_hold_count` was absent. The five foundation tables had RLS enabled and not forced. `mediaiq_mia_reservation_reader` and `mediaiq_mia_reservation_counter` could not log in and still had `BYPASSRLS`. `postgres` had admin option on `mediaiq_evidence_owner` only. No membership row granted admin option on the reservation reader or counter.

| Record | Identifier |
| --- | --- |
| Auth users | 5 |
| Owner A | `the signed-in owner`, `the signed-in owner` |
| Other users | `83729590-4a8e-4729-847a-b14bede71c40`, `7fbdd56b-b745-4dd8-813e-bbc7ef546299`, `47f8e2d2-e721-448a-bbac-f9460eb2ad33`, and one pre-existing account `434bbcea-1fc7-48f9-8a1c-be3148caf3a2` |
| Workspaces | 0 |
| Evidence | 1 row, `629fd841-067c-40dd-a89e-511c5b8dd901`, owner `47f8e2d2-e721-448a-bbac-f9460eb2ad33` |
| MIA requests | 5 rows, all owned by `47f8e2d2-e721-448a-bbac-f9460eb2ad33`: `f5e7d004-a712-4237-b8ab-34d941f17c17`, `9489ef4a-bdd5-4c26-93ac-073da134da64`, `10cade0b-e796-4016-937f-50487c19da1a`, `7d3ce176-4ed6-4dc3-b621-5bcd957fd643`, `ac0c3199-a5e2-4877-898b-d4762468c007` |

## Migration execution

Command: `npx --no-install supabase migration up`.

The runner reported `Target: local stack (127.0.0.1:54322)` and started `20261205233000_verified_session_owner.sql`. It stopped with:

`ERROR: permission denied to grant role "mediaiq_mia_reservation_reader" (SQLSTATE 42501)`

`Only roles with the ADMIN option on role "mediaiq_mia_reservation_reader" may grant this role.`

The failing statement is the file's second grant:

`grant mediaiq_mia_reservation_reader to current_user with set true, inherit false`

The migration role can administer `mediaiq_evidence_owner`. It cannot administer `mediaiq_mia_reservation_reader`. That reader role has no admin membership row. A superuser can grant it, but this runner is not acting as that superuser. The file was not edited to change the grant. History was not repaired. The command was not run again.

The same statement blocks the three later files, because `migration up` applies pending files in order and this file did not record a version.

## Post-failure state

| Check | Result |
| --- | --- |
| Migration count | 24. Latest `20261123183000`. None of the four versions was recorded. |
| `private.current_session_owner()` | Still absent. |
| Reader `BYPASSRLS` | Still true. |
| Auth users | The same 5 ids, including Owner A. |
| Workspaces | 0. |
| Evidence | The same row `629fd841-067c-40dd-a89e-511c5b8dd901`. |
| MIA requests | The same 5 ids. |

No existing row was deleted.

## Application checks

Not resumed. The upload path still has no `public.insert_campaign_evidence`. Signing in again would not change that. Owner A was not asked to re-authenticate. No CSV was submitted after the failed migration. No calculation comparison was possible.

## Hosted databases

No hosted command was issued. No hosted migration, user, evidence row, Auth setting, or SMTP setting was changed.

## Verdicts

| Area | Verdict |
| --- | --- |
| Local database alignment | **FAIL** |
| Owner A authentication | **UNVERIFIED** after this attempt. The account still exists. |
| Valid evidence upload | **UNVERIFIED**. Not retried. The missing public function remains the earlier failure. |
| Calculation display | **UNVERIFIED** |
| Invalid CSV rejection | **UNVERIFIED** in this run. The earlier browser rejections were before this migration attempt. |
| Milestone 14 overall | **BLOCKED** |

## Remaining blocker

The local migration runner cannot execute `grant mediaiq_mia_reservation_reader to current_user`. Applying the four files needs a runner that already has admin option on that role, or a separate owner decision to grant that admin option without rewriting the migration. Neither was done here.

Production remains **NO-GO**.
