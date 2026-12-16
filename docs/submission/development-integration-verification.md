# Development integration verification

Local unpublished Milestone 11 record. 6 December 2026.

## Hosted integration

Milestone 11B created two synthetic confirmed users through Auth and used the password grant. Tokens and passwords were not recorded. Both users were deleted afterward. `auth.users` count returned to 0.

| Test | Result |
| --- | --- |
| Synthetic users A and B | PASS. Auth issued sessions. |
| Missing token | Rejected with HTTP 404. The evidence function is not granted to `anon`, so PostgREST does not expose it. |
| Malformed token | PASS. HTTP 401. |
| Altered signature | PASS. HTTP 401. |
| Wrong signing secret | PASS. HTTP 401. |
| Changed subject with the original signature | PASS. HTTP 401. |
| Expired token | Not run. The JWT signing secret was not retrieved, so a correctly signed expired token was not produced. |
| Service-role insert | PASS. HTTP 403, SQLSTATE 42501. An extra owner id in the summary did not create evidence. |
| A and B insert, list, cross-read, cross-delete, and MIA context | PASS. Each user listed only their own row. B's read and context calls returned no row. B's delete did not remove A's row. |
| Reservation lifecycle | Not run beyond `list_eligible_mia_reservations`, which returned no rows for the new user. Catalog checks confirm the counter cannot read usage rows or the hold table. |

The synthetic evidence rows were deleted by their owning sessions before the users were removed. No provider call was made, and no provider key was configured.

## Application checks

These are local tests. They do not open the hosted development database.

| Check | Result | Category |
| --- | --- | --- |
| `npm test` | 211 passed, 0 failed. The isolated PostgreSQL role-transition test was skipped. | Unit and mocked tests. The isolated database proof passed in Milestone 11A and was not repeated. |
| `npm run lint` | Passed after the correction | Static |
| `npx tsc --noEmit` | Passed | Static |
| `npm run build` | Passed, Next.js 16.4.6 | Production build |

The role-transition suite always checks the migration source. Its database proof runs only when `MEDIAIQ_ROLE_TRANSITION_TEST_URL` points at a local disposable database outside ports 54322 and 54329–54334. That proof passed on PostgreSQL 17 at `127.0.0.1:55441` during Milestone 11A. The container was removed afterward. CI does not set that URL, so it runs the source checks and skips the live proof.

`src/server/evidence/pool.ts` still refuses a hosted evidence connection when `NODE_ENV` is production or `VERCEL_ENV` is production or preview, with the message `evidence writer production connections are not approved`. The file was not changed. `.env.local` was not changed.

## Later development connection names

Not populated. A later approval would need names only: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `MEDIAIQ_SECURITY_DATABASE_URL`, `MEDIAIQ_EVIDENCE_DATABASE_URL`, `MEDIAIQ_AUDIT_SIGNING_KEY`, `MEDIAIQ_AUDIT_SIGNING_KEY_ID`, `MEDIAIQ_RATE_LIMIT_PEPPER`. The provider key stays absent. The signing secret was not generated, because `20261119160000` did not run, and it must not be copied into configuration from a log.
