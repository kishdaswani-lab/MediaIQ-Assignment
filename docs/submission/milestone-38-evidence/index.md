# Milestone 38 evidence index

This index records evidence that was produced. It does not include a hosted demonstration.

| Evidence | Result |
|---|---|
| Migration file | `supabase/migrations/20261209153000_experiment_dispatch_guardrails.sql` |
| Migration SHA-256 | `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6` |
| Reviewed driver | `a local recovery copy (apply-reviewed.sql)` |
| Driver SHA-256 | `A11CAADE13E701E898FAC93F0092B654796E7DA50A3103E2B4684EAAAD9367C5` |
| Pre-migration backup | `a local recovery copy (m38-gate-before.dump)` |
| Backup SHA-256 | `0DFCD4F666692D53913BA24DD25FE2C357AE701B6DE27B491507F7BB455D2D7A` |
| Backup restore | Disposable PostgreSQL 17.12 on `127.0.0.1:55442`, history 29, Harbor digest unchanged. Container removed after verification. |
| Execution | `COMMIT`, exit 0, on `supabase_db_MediaIQ`, catalog `postgres`, port 54322 |
| History after commit | 30. Version `20261209153000` once |
| Experiment rows | 0 |
| Integrated acceptance | 2 passed, 0 failed, 0 skipped, against port 54322 |
| Experiment guardrails | 9 passed, 0 skipped, disposable port 55436 |
| Role transition | 6 passed, 0 skipped |
| Unit acceptance | 270 passed, 1 skipped, 0 failed. The skip is the role-transition pointer. The dedicated suite ran that case. |
| Harbor digest after tests | `2f9dc58cef3b991b525a0b7c0dcf34b7` |

No screenshots were captured in this milestone. No provider log exists because no provider request was made.

The hosted demonstration for Milestone 40, after a separate hosting approval, needs authenticated access, a valid CSV upload, an invalid-file rejection, campaign and channel totals, one evidence-grounded question, one unsupported refusal, and owner deletion. Those steps were not recorded here.

## Milestone 39 preparation

The live experiment is not approved and was not run. The preparation record is `docs/submission/milestone-39-controlled-live-mia-validation.md`.

| Evidence | Result |
|---|---|
| Database recheck | History 30, one `20261209153000`, zero experiment rows, Harbor digest unchanged, reserved and hold zero |
| Proposed questions | Harbor campaign spend, Search channel spend, file revenue refusal |
| Provider call | None |
| Experiment row | None created |
| Four isolated suites | 17 passed, 0 failed, 0 skipped |
| Unit acceptance | 270 passed, 1 skipped, 0 failed |
| Integrated acceptance | 2 passed, 0 failed, 0 skipped, then Harbor digest unchanged |
| Lint, TypeScript, build | Passed. Next.js 16.4.6, 23 routes, `.next`, `MEDIAIQ_NEXT_DIST_DIR` unset |
