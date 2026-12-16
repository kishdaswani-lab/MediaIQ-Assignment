# Milestone 23: Runtime recovery and reservation reconciliation

Date: 8 December 2026.
Authority: Owner Decision Register version 1.3, unchanged.
No live provider request was sent.

## A. Executive outcome

**CONDITIONAL.**

The assignment development server was identified, stopped, and started again from this repository. It is serving the current source, including the Milestone 22 persistence change. The outstanding hold was identified and left unchanged. The signed-in release on the reservations page was not completed.

Production remains **NO-GO**.

## B. Repository and runtime baseline

Repository: `the repository`.
Branch: `main`. HEAD: `0f04d379d52302da09cb17c676013419fc610578`.
The working tree was already dirty. Nothing was staged or committed. No source file was changed in this milestone.

Local database: container `supabase_db_MediaIQ`, host port `54322`. Protected ports `54329`–`54334` were not used.

Before the restart, port 3000 was held by process `33180`, started 7 December 2026 at 11:51 PM. Its parent `41536` was `next dev`, and both command lines pointed at this repository. That process started before the Milestone 22 persistence change.

That parent and listener were stopped. Port 3000 was free. `npm run dev` was started from this repository with `MEDIAIQ_NEXT_DIST_DIR` unset. The new listener is process `35360`, running `start-server.js` from this repository. Startup reported Next.js 16.4.6, `http://localhost:3000`, and that `.env.local` was loaded. The log did not print a key or a connection string.

Runtime checks after startup:

- `GET /api/health` returned 200 and `{"status":"live","service":"campaign-evidence-explainer","checks":{"process":"ok"}}`.
- `GET /login` returned 200 and the sign-in page.
- `GET /performance` without a session returned 307 to `/login?next=%2Fperformance`.
- The same health check still returned 200 after the production build.

The running source passes references through `validatedReferences`. It does not call `JSON.stringify` on that array.

## C. Reservation investigation

The budget row is the single test-budget singleton. Before and after this milestone it is:

| Field | Value |
| --- | ---: |
| PHP reserved | 0.03872 |
| USD reserved | 0.00055 |
| PHP hold | 0.03872 |
| USD hold | 0.00055 |
| PHP spent | 0 |
| USD spent | 0 |

Those amounts are the worst-case reservation, not a provider charge. With the stored rates, `(3000 × 0.10 + 500 × 0.50) / 1,000,000 = 0.00055` USD and `(3000 × 7.04 + 500 × 35.20) / 1,000,000 = 0.03872` PHP.

Two usage rows have `billing_status = unknown` and `outcome = failed`:

| Request | Evidence | Failure | Reconciled |
| --- | --- | --- | --- |
| `ac0c3199-a5e2-4877-898b-d4762468c007` | preserved evidence `629fd841-067c-40dd-a89e-511c5b8dd901` | `provider_error` | yes, `owner_authorized_unknown_billing_release` |
| `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | Harbor `287359bb-62c6-445b-af8b-4e0c0e6e9301` | `result_not_stored` | no |

The hold counter is `unreconciled_unknown = 1` and `processing_usage = 0`. The only unreconciled unknown usage is the failed R1 row. Its owner is the Harbor evidence owner. Its tokens and actual cost are null. Its state is `failed`, which matches the usage outcome. No second hold and no processing attempt exist.

This is a reservation created when R1 was claimed, then left in place because the save used unknown billing. It is not an invoice and it is not a settled charge.

## D. Reconciliation

A release is the existing outcome for this state. `private.reconcile_unknown_reservation` accepts only `owner_authorized_unknown_billing_release`. It requires the request and usage to belong to the same owner, the usage to be unknown and terminal, exactly one unreconciled unknown attempt, and the passed amounts to equal the current hold. It inserts a reconciliation row, sets reserved and hold to zero, and does not change spent, the usage tokens, or the request row. A repeated call with the same amounts returns the recorded release and does not subtract again.

The signed-in reservations page for `the signed-in owner` showed one eligible row: request `aceaa365-7d2f-4d67-99a3-b3fbb838863f`, billing `unknown`, PHP `0.03872`, USD `0.00055`. The release was not completed. The hold, the counter, the request, and the earlier reconciliation row are unchanged.

No counter was edited directly. No new release path was added.

## E. Code changes

None. The Milestone 22 persistence code was already in the working tree. This milestone did not add a migration or a test.

Existing reservation tests still cover confirmation, a second release, an already recorded release, and a missing or cross-owner release mapped to not-found. They ran inside the acceptance suite.

## F. Persistence verification

`npm run test:persistence` on disposable PostgreSQL 17, port `55433`: 1 passed, 0 failed, 0 skipped. The container was removed. The test still accepts a JSON array, rejects a JSON string and a JSON object, keeps a failed save out of the previous exchange, and denies a cross-owner write. The failed R1 row was not used by that test.

## G. Test results

`npm run test:acceptance`

- Unit suite: 245 tests, 244 passed, 0 failed, 1 skipped. The skip is the live role-transition case inside `npm test`. It is not a pass.
- `acceptance-unit-exit=0`
- Dedicated role-transition suite: 6 passed, 0 failed, 0 skipped.
- `acceptance-role-exit=0`

`npm run test:persistence`: 1 passed, 0 failed, 0 skipped.
`npm run lint`: exit 0.
`npx tsc --noEmit`: exit 0.
`npm run build`: exit 0, default `.next` output.

Disposable containers `mediaiq-persistence-contract-pg` and `mediaiq-role-transition-pg` are not present.

## H. Data preservation

Failed R1 remains `failed` / `result_not_stored`, rendered text absent, tokens absent, and unreconciled. Harbor evidence remains. Preserved evidence remains. The five original MIA request ids remain. The earlier reconciliation for `ac0c3199-a5e2-4877-898b-d4762468c007` remains. No account was created or deleted.

## I. Authorization audit

No provider request, paid usage, hosted database change, migration, deployment, Git commit, account change, or evidence deletion occurred. The local database was read. The reservation function was not executed. The development server process for this repository was restarted.

## J. Final readiness decision

**NOT READY.**

The local application is running the corrected source. Reservation accounting is consistent: one unreconciled unknown usage, one matching hold, and spent still zero. A new MIA claim stays unauthorized while that reserved amount is greater than zero.

A fresh live-validation plan can be written only after this hold is released from the signed-in reservations page, or by an explicit approval of that same lifecycle function. That release does not create provider usage and does not change the failed request. It is not permission to send a provider request. The Milestone 21 approval remains consumed.

Production remains **NO-GO**.
