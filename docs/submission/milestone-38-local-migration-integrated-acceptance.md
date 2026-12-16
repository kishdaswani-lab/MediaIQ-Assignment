# Milestone 38: Approved local migration and integrated acceptance

## 1. Executive outcome

Milestone status: **PASS — READY FOR MILESTONE 39**

The reviewed experiment-dispatch migration committed once on the established local assignment database. Historical evidence and accounting are unchanged. No experiment row exists. No provider request was made. Production remains **NO-GO**.

## 2. Exact target identity

| Item | Verified value |
|---|---|
| Container | `supabase_db_MediaIQ` |
| Catalog | `postgres` |
| PostgreSQL | 17.12 |
| Session user | `postgres`, not a superuser |
| Host port | `54322` maps to container port `5432` |
| Schema `private` owner | `postgres` |
| Schema `public` owner | `pg_database_owner` |

Ports 54329–54334 were not used.

## 3. Migration and driver checksums

| Artifact | SHA-256 |
|---|---|
| `supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql` | `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6` |
| `a local recovery copy (apply-reviewed.sql)` | `A11CAADE13E701E898FAC93F0092B654796E7DA50A3103E2B4684EAAAD9367C5` |

Immediately before execution, the driver text matched a fresh assembly of the current prefix, the migration bytes, and the suffix. The embedded migration hash matched the file. The driver has one `BEGIN`, one `COMMIT`, and `ON_ERROR_STOP`. `CREATE` on `private` and `public` is granted before `SET LOCAL ROLE`. `GRANT TRIGGER` is after that role change and is revoked before `RESET ROLE`. Both `CREATE` grants are revoked after the reset. The suffix aborts if prohibited `CREATE` remains or if version `20261209153000` is already recorded. The stale `apply.sql` was not executed.

The owner approved this exact target, migration, and driver after the preflight backup restore.

## 4. Backup and recovery evidence

| File | Bytes | SHA-256 |
|---|---:|---|
| `a local recovery copy (m38-gate-before.dump)` | 749,185 | `0DFCD4F666692D53913BA24DD25FE2C357AE701B6DE27B491507F7BB455D2D7A` |
| `a local recovery copy (m38-gate-globals.sql)` | 11,455 | `395890E432C56AC6366A9ACF3F756FF1A90E49303FBDFBD47F941A7A39ABEE4D` |

Before the write, `pg_restore` of the custom dump into disposable PostgreSQL 17.12 at `127.0.0.1:55442` exited 0. The restored database had history 29, no `20261209153000`, no experiment table, Harbor digest `2f9dc58cef3b991b525a0b7c0dcf34b7`, 142 source bytes, the same spend figures, usage 3, reconciliation 2, and 6 users. That disposable container was removed. The backup files remain. The established database was not restored over.

Disposable port 55441, from the Milestone 37 driver proof, had already shown an injected pre-commit failure rolls back, a second run is rejected, and a restored pre-migration database accepts the same driver once. Those results were not repeated as a destructive test of port 54322.

## 5. Migration execution result

Command, after the hash and identity checks:

`docker exec -i supabase_db_MediaIQ psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f /tmp/m38-apply-reviewed.sql`

The container copies of the migration and driver matched the approved hashes. Starting state was history 29, predecessor once, new version absent, experiment table absent, and public authorize function absent.

`psql` exit code 0. The output ended in `COMMIT`.

## 6. Resulting migration history

History is 30. `20261209153000` is present once, named `experiment_dispatch_guardrails`. `20261208172000` remains once.

## 7. Schema and permission verification

Inspected from the PostgreSQL catalogs after commit.

| Object | Result |
|---|---|
| `private.mia_experiment` | Present, owner `mediaiq_evidence_owner`, row security forced, 0 rows |
| `private.mia_experiment_dispatch` | Present, same owner, row security forced, 0 rows |
| `mia_usage_stop_experiment` | Present beside the existing `mia_usage_hold_count` trigger |
| `private.authorize_experiment_dispatch(uuid, uuid)` | Owner `mediaiq_evidence_owner`, `SECURITY DEFINER`, empty search path, owner-only execute |
| `public.authorize_experiment_dispatch(uuid)` | Same owner and security mode, empty search path, execute for the owner and `authenticated` |
| `private.stop_experiment_after_usage()` | Same owner and security mode, empty search path, owner-only execute |
| `public.claim_mia_dispatch(uuid)` | Owner unchanged, execute no longer granted to `authenticated` or `anon` |

`authenticated` can execute the public wrapper. `anon`, `service_role`, and `mediaiq_evidence_writer` cannot. `authenticated` cannot execute the private authorize function. `mediaiq_evidence_owner` does not have `CREATE` on `public` or `private` and does not have `TRIGGER` on `mia_usage`. `authenticated` does not have `CREATE` on `public`.

Membership of `postgres` in `mediaiq_evidence_owner`: grantor `postgres` is admin no, inherit no, set no. Grantor `supabase_admin` is admin yes, inherit no, set no.

## 8. Historical data integrity

Compared after the migration and again after the acceptance tests.

| Record | After tests |
|---|---|
| Harbor digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` |
| Harbor size | 142 bytes |
| Clicks, impressions, CTR, file spend | 300, 1500, 0.2, 20.00 |
| Search and Social spend | 12.00 and 8.00 |
| R1 | refused, references `[]`, "That response could not be checked against the saved evidence." |
| Failed request | `failed` / `result_not_stored` |
| Reserved, hold, USD spent, PHP spent | 0, 0, `0.0000523`, `0.00368192` |
| Usage, reconciliation, evidence, requests, users | 3, 2, 2, 8, 6 |
| Experiment rows | 0 |

## 9. Integrated application acceptance

Command, against container `supabase_db_MediaIQ`:

`MEDIAIQ_M34_ACCEPTANCE=1` and the migrated acceptance test.

Result: 2 passed, 0 failed, 0 skipped.

The first test preserved a validated factual exchange through later local recommendation and revenue refusals, rejected a model value of `999` in favor of the stored figures, isolated a foreign owner, and left Harbor and the accounting baseline unchanged.

The second test, in one transaction that rolled back, authorized three distinct questions, rejected the same request id and the same question text, rejected a fourth question with `experiment_stopped` after the third settled, and rejected another owner. Row security hides the other owner's request, so the code is `invalid_experiment` rather than a confirmation that the row exists. The fixture count was 0 afterward and USD spent remained `0.0000523`.

## 10. Experiment guardrail results

`npm run test:experiment-guardrail` on disposable port 55436: 9 passed, 0 failed, 0 skipped. That suite covers the fourth-slot rejection, unknown usage, unclamped actual spend, the USD 0.01 cap, unapproved and expired rows, owner isolation, concurrency, idempotency, backup restore, and reapply. It does not call the live provider.

The reservation at the stored rates remains USD 0.00055. Three reservations are USD 0.00165. The experiment cap is USD 0.01. The application ceiling remains USD 8.

## 11. Role-transition and persistence results

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Unit acceptance | 270 | 0 | 1 |
| Dedicated role transition | 6 | 0 | 0 |
| Persistence | 1 | 0 | 0 |
| Refusal exchange | 1 | 0 | 0 |
| Experiment guardrail | 9 | 0 | 0 |
| Integrated acceptance | 2 | 0 | 0 |

The unit skip is `restores the schema owner only when the runner follows reset role`. It tells the runner to use `npm run test:role-transition`. That dedicated run passed all 6 tests, including the isolated-database case. The skip is not a pass of that case.

## 12. Lint, TypeScript, and build

Lint passed. `npx tsc --noEmit` passed. `npm run build` passed with `MEDIAIQ_NEXT_DIST_DIR` unset. Next.js 16.4.6 wrote `.next` and listed 23 routes. It was not deployed.

## 13. Documentation changes

Updated from the installed behavior:

- `docs/submission/architecture.md` records the authorize-before-dispatch gate.
- `docs/submission/spec.md` records the three-slot and USD 0.01 experiment controls as local and inactive.
- `docs/submission/prd.md` records the local gate and that migration `20261209153000` is on the local database only.
- `README.md` records the applied local migration and states that it is not a hosted or production deployment.
- `docs/submission/milestone-38-evidence/index.md` lists the checksums and test results.

The Owner Decision Register was not edited.

## 14. Independent review

The catalog, not the script text, confirms owners, definer mode, empty search paths, and the revoked claim execute grant. `client.respond` is still reached only from `dispatchValidatedRequest`, and that function calls `public.authorize_experiment_dispatch` first. The unit suite that passed in this milestone asserts local refusals call neither claim nor authorize.

Another owner's request is not visible under row security, so the public function returns `invalid_experiment`. That is a refusal without a slot. It does not disclose the other owner's row.

No material security or data-integrity defect remained after the foreign-owner assertion was aligned with that catalog behavior.

## 15. Remaining limitations

- No experiment row is approved or active. A live question still needs a separate approval.
- `gpt-6-luna` account availability was not tested. No provider request was made.
- The migration is not applied to a hosted database. There is no deployment.
- `GET /api/health` remains process liveness only.
- The database owner can still call `private.claim_mia_dispatch` directly. That path does not reach the provider.
- Only one global reservation can be open at a time.
- The hosted demonstration for Milestone 40 was not recorded.

## 16. Scope and authorization confirmation

No live provider request or retry occurred. No experiment was created or activated on the established database. No hosted database was changed. Ports 54329–54334 were not touched. No deployment occurred. No Git operation occurred. No credentials were printed.

## 17. Final status

**PASS — READY FOR MILESTONE 39**

Milestone 39 is not started. A live MIA validation needs its own approval. Production remains **NO-GO**.
