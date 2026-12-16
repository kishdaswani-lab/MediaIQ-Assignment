# Milestone 14: development application integration

Local unpublished record. 7 December 2026.

Status when this file was first written: **BLOCKED**. The earlier hosted sign-in attempt stopped at authenticator enrollment. The continuation below opened Owner A's workspace on the local Auth service. A valid CSV was submitted and was not saved. Invalid CSV files were rejected in the browser. Campaign calculations, owner isolation, MIA context, and deletion were not completed. Those criteria were not lowered.

Current status after Milestone 14E: **CONDITIONAL**. The local acceptance closeout is `milestone-14e-application-acceptance-closeout.md`. Valid CSV, calculations, two-owner isolation, MIA without a provider, and application deletion were later verified on the aligned local stack. Session sign-out after both records existed was not completed. Production remains **NO-GO**.

## Authorization and target

The owner authorized application integration against `mediaiq-assignment-dev` only.

- Reference `the hosted project`
- Organization `the hosted organization`
- Region `ap-southeast-1`
- PostgreSQL 17.12, status healthy before the work

No other hosted project was queried or changed. No migration, schema change, backup change, deployment, or provider call was made.

Repository branch `main`, HEAD `0f04d379d52302da09cb17c676013419fc610578`. Application source was not changed. Nothing was staged, committed, or pushed.

## Preflight

Hosted history contained the same 28 versions recorded in Milestone 12 and Milestone 13, ending at `20261207073000`. Counts before any write: Auth users 0, evidence rows 0, MIA requests 0, workspaces 0.

The local environment file was present. Before this milestone the public Supabase URL was the loopback API on port `54321`. `MEDIAIQ_SECURITY_DATABASE_URL` and `MEDIAIQ_EVIDENCE_DATABASE_URL` were loopback PostgreSQL on port `54322`. `MEDIAIQ_OPENAI_API_KEY` was absent. `SITE_URL` was absent. The audit signing key and rate-limit pepper were present. Their values are not recorded here.

`src/server/evidence/pool.ts` still refuses a hosted evidence connection when `NODE_ENV` is production or `VERCEL_ENV` is production or preview. The browser evidence path uses the signed-in user's Supabase session, not that pool and not a service-role client.

## What was integrated

The public Supabase URL and publishable key in `.env.local` were changed to the development project `the hosted project URL`. The security-writer and evidence-writer database URLs were left on the local database. No hosted database password was added. The local development server was restarted on `http://127.0.0.1:3000` so it loaded that file.

No application code was added or changed.

## Authentication results

| Check | Result | Status |
| --- | --- | --- |
| Signup form | Submitted `m14.owner.a@example.com`. The screen said to check the inbox. Hosted Auth rejected that address as invalid and created no user. The screen uses the same message for a rejected signup. | Implemented and verified for the generic message. The account was not created. |
| Further public signups | Hosted Auth returned `over_email_send_rate_limit`. | Blocked for additional public signups during this run. |
| Synthetic users | Two confirmed users were created with the Auth admin API, which this milestone allows. No email was required. | Implemented. Not the signup form. |
| Invalid password | The sign-in form showed `Email or password is incorrect.` | Verified in the browser. |
| Valid sign-in | Owner A reached `Set up an authenticator`. The workspace did not open. | Verified in the browser. |
| Authenticator enrollment | The setup button was used. Completing it needs the current 6-digit code from the setup key. That step was not completed. | Blocked. |
| Upload while signed in without AAL2 | `/upload` returned to `/mfa/enroll`. | Verified. AAL2 was not bypassed. |
| Sign out | The account returned to `/login`. | Verified. |
| Signed-out upload | `/upload` returned to `/login?next=%2Fupload`. | Verified. |
| Session expiry | Not exercised with an expired session. | Unverified. |
| Owner B browser session | Not signed in. Owner isolation in the browser was not run. | Blocked. |

A development overlay reported a hydration warning in `src/components/auth/auth-screen.tsx`. Sign-in and sign-out still completed. It was not changed.

## CSV, calculations, isolation, MIA, and deletion

Not run through the application. The authenticator gate stops the upload page, the evidence page, and the question screen. No synthetic CSV was submitted. No evidence row was created. No workspace was created.

The existing unit tests still cover CSV rejection, exact decimal display, owner-scoped service calls with a test double, and refusal of a recommendation question. Those tests are not this milestone's browser result. They do not use the hosted project.

The model packet builder still returns available and unavailable facts and does not add a separate quality-notes block. That approved gap remains open. No live model request was made. The UI was not reached, so it did not display a fabricated answer.

The Milestone 13 cross-owner reservation release still returns HTTP 500 on the disposable stack while leaving the hold unchanged. This milestone did not open the reservation screen and did not call `reconcile_unknown_reservation`. The finding stays open. No reservation fix was authorized.

## Security checks that were reached

- The browser client uses the publishable key. Source inspection shows no service-role client in the browser modules.
- A password session cannot open `/upload`.
- A signed-out request cannot open `/upload`.
- The evidence writer URL remains a server environment variable on the local database. It was not printed and was not sent to the browser.
- No provider key is configured.

## Automated checks

| Check | Result |
| --- | --- |
| `npm test` | 212 passed, 0 failed. The disposable role-transition database case did not run because `MEDIAIQ_ROLE_TRANSITION_TEST_URL` is absent. |
| `npm run lint` | Passed. |
| `npx tsc --noEmit` | Passed. |
| `npm run build` | Passed. Next.js 16.4.6, 23 routes. |

These checks do not replace the hosted browser upload.

## Synthetic data and cleanup

| Record | Identifier | Cleanup |
| --- | --- | --- |
| Owner A | `the signed-in owner`, `a removed local account` | Deleted. HTTP 200. |
| Owner B | `the second local account`, `a removed local account` | Deleted. HTTP 200. No browser session was created. |
| Evidence, MIA requests, workspaces | None created | None to delete. |

Read-only inspection after deletion, target `the hosted project`: Auth users 0, evidence rows 0, MIA requests 0, workspaces 0, migration count 28, latest version `20261207073000`, `service_role` foundation-table grants 0. The preflight baseline was also zero users. No unrelated user was deleted.

The local database on port `54322` was not migrated or reset. Auth rate-limit and audit calls from the sign-in attempt use the existing local security writer. That is the configured application path. Its rows were not inspected and were not treated as hosted evidence.

## Continuation after manual authentication

This section is the 7 December 2026 continuation. The earlier sections above stay as the record of the first run. Nothing in this continuation was staged, committed, or pushed. Application source was not changed.

### Previously completed

- Hosted migration history was already 28 versions, ending at `20261207073000`.
- The first run exercised the hosted sign-in gate, the AAL2 redirect, sign-out, and the generic signup message.
- The two hosted synthetic users from that run were deleted. Hosted counts returned to zero.
- `npm test`, lint, TypeScript, and the production build had passed on that run.

### What changed for this continuation

Mailpit on `127.0.0.1:54324` was already running, and local Auth on `127.0.0.1:54321` was already running. The public Supabase URL and publishable key in `.env.local` were pointed back at that local API so the application signup mail would be captured by Mailpit. Hosted Auth, SMTP, redirects, and schema were not changed. The development server was restarted on port 3000. `MEDIAIQ_OPENAI_API_KEY` remains absent.

The owner completed signup and authenticator enrollment manually for `the signed-in owner`. The password and authenticator secret were not read or recorded.

### Workspace

`http://localhost:3000/` opened as Overview for `the signed-in owner`. `/upload` stayed on the upload screen and did not return to enrollment or sign-in. That session is the local API, not `the hosted project`.

`the second local account` does not exist on the local Auth service. Owner B was not created. Isolation was not run.

### CSV uploads

A synthetic file named `m14-spring.csv` was submitted through the upload form. It has two rows: Spring/Search on 2024-03-01 and Spring/Social on 2024-03-02, with currency `USD` in the file. The screen said `Upload not confirmed` and `The evidence could not be confirmed. Refresh the list before submitting the file again.` No evidence row was stored for Owner A.

Independent totals for that file, calculated before the screen was read: 2 records, period 2024-03-01 through 2024-03-02, 1,500 impressions, 350 clicks, 15 conversions, spend `15.00` USD, revenue `70.00` USD. Search CTR `0.25`, CPC `0.04`, cost per conversion `1`, revenue per spend `5`. Social CTR `0.2`, CPC `0.05`, cost per conversion `1`, revenue per spend `4`. The file CTR and CPC are not exact decimal ratios, so they should be omitted. These figures were not shown, because the summary was not saved.

The local database has 24 migration versions and its latest version is `20261123183000`. `public.insert_campaign_evidence` is not present there. The hosted project has that function. No migration was applied to either database.

Invalid files were submitted through the same form. Each one showed `This file was not saved` and no Owner A evidence row was created:

| File | Message |
| --- | --- |
| Missing `clicks` header | `A required header is missing.` |
| Impression value `1.5` | `Impressions is not a non-negative integer.` |
| Spend value `-1` | `Spend is not a non-negative dot-decimal amount.` |
| Date `2026-02-31` | `A date is not a real calendar date in YYYY-MM-DD form.` |
| Unclosed quote | `A quoted field is not closed.` |
| Empty file | `The file has no header row.` |
| Duplicate `spend` header | `Two headers match after trim and case normalization.` |
| Header only | `The file has no usable data rows.` |

The local database still has one pre-existing evidence row and five pre-existing MIA requests. Neither belongs to Owner A. They were not read in the browser, deleted, or changed. Owner A's evidence count is 0. The Performance page for Owner A said `The evidence list could not be loaded` and `The evidence request could not be completed.` It did not display the pre-existing row.

Zero-denominator rates, Guided and Advanced comparison, and exact on-screen amounts were not tested. There was no saved summary to compare.

### Owner isolation, MIA, and deletion

Not run. Owner B has no account. Owner A has no saved evidence to read, question, or delete. No recommendation was requested. No live provider call was made.

`buildEvidencePacket` still returns the evidence id, period, currency codes, channel names, campaign names, and available and unavailable facts. It still has no quality-notes field. That gap remains open. The question screen was not reached, so the interface did not present a live answer.

The reservation-release HTTP 500 path was not opened or called.

### Next.js development overlay

The running development server reported `Next.js encountered URL data during prerendering or a navigation` for `/login` and `/signup`. It also reported `Date.now()` during prerendering for `/`, `/upload`, and `/mfa/enroll`. The overlay points at `src/components/auth/auth-screen.tsx` and `src/app/(app)/layout.tsx`. Owner A still reached Overview and Upload, and the invalid-file messages still rendered. No code change was made. The feedback form was not opened.

### Hosted post-check

Read-only query of `the hosted project` after this continuation: Auth users 0, evidence rows 0, MIA requests 0, workspaces 0, migration count 28, latest version `20261207073000`, `service_role` grants on the five foundation tables 0. No hosted user or evidence was created. No hosted setting was changed.

### Cleanup

Owner A remains in the local Auth service because the acceptance tests are not finished and that account was just enrolled. No Owner A evidence was created, so none was deleted. The pre-existing local evidence row and MIA requests were left in place. Hosted synthetic data from the first run remains deleted. The continuation did not leave hosted rows.

### Automated checks on this continuation

`npm test` passed: 212 tests, 0 failed, 0 skipped. The disposable role-transition case did not run because `MEDIAIQ_ROLE_TRANSITION_TEST_URL` is absent. `npm run lint` passed. `npx tsc --noEmit` passed. The production build was not run again while the development server was using `.next`. The previous build, Next.js 16.4.6 with 23 routes, remains the last production-build result. Application source was unchanged.

### Verdict

Development application integration: **BLOCKED**. Owner A's workspace opened on the local API. Invalid CSV rejection was verified in the browser. Saving evidence, showing calculated figures, comparing Guided and Advanced views, isolating two owners, asking MIA, and deleting evidence were not verified. The local database does not contain the evidence functions, and migrating it was not authorized. The hosted project has those functions and has no users.

Milestone 15 should not start from a claim that Milestone 14 passed.

Production: **NO-GO**. The production evidence connection stays closed. Backup and recovery limitations from Milestone 12 are unchanged.

## Milestone 14E result

The local database was already aligned by Milestone 14D. Milestone 14E used that stack. Owner A and a new Owner B completed a valid CSV, calculated figures, library and identifier isolation, a recommendation refusal, a pending supported question, and application deletion of each synthetic file. Owner B's Auth user was then removed with one targeted local delete because the application has no account-deletion screen. The five original users, the original evidence row, and the five original MIA requests remain. Migration history remains 28 versions.

The sign-out control after deletion was intercepted by the development overlay, so the full sign-out and sign-in cycle was not repeated. The quality-notes packet gap and the reservation-release HTTP 500 finding remain open. The detailed classifications are in `docs/submission/milestone-14e-application-acceptance-closeout.md`.

Milestone 14: **CONDITIONAL**. Milestone 15 readiness: **CONDITIONAL GO** for remaining documented gaps. Production: **NO-GO**.

## Boundaries

No migration was pushed. No schema, policy, role, or backup setting was changed. No other hosted project was written. No deployment was made. No live AI provider call was made. Ports `54329`–`54334` were not used. Nothing was staged, committed, or pushed.
