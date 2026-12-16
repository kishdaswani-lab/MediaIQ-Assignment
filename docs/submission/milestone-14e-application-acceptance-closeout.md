# Milestone 14E: application acceptance closeout

Local unpublished record. 7 December 2026.

Milestone 14: **CONDITIONAL**. Production: **NO-GO**. Milestone 15 continues in `milestone-15-intelligence-quality-and-token-economics.md`.

## 1. Owner authorization

The owner authorized local application acceptance on the already aligned MediaIQ database at `127.0.0.1:54322`. That included Owner A, one synthetic Owner B created through signup, Mailpit confirmation, a pause for authenticator enrollment, one synthetic CSV for each owner, calculations, isolation, MIA without a live provider, application deletion, cleanup of only this continuation's synthetic data, automated checks, and this record.

No hosted project was contacted. No migration, role, or grant change was made. No database was reset. Ports `54329`–`54334` were not used. No provider key was added and no live provider call was made. Nothing was staged, committed, or pushed. The owner decision register was not edited.

## 2. Repository branch and HEAD

Branch `main`. Published HEAD `0f04d379d52302da09cb17c676013419fc610578`. The working tree was already dirty and stayed unstaged. Application source was not changed in this continuation. The production build temporarily added two `tsconfig.json` include lines for an isolated output directory. Those lines and the output directory were removed after the build.

## 3. Local environment identity

The public client points at the local API `127.0.0.1:54321`. The security and evidence database URLs point at `127.0.0.1:54322` on database `postgres`, container `supabase_db_MediaIQ`. Mailpit is `127.0.0.1:54324`. The app is `http://localhost:3000` and `http://127.0.0.1:3000`. Those two hosts do not share cookies, so Owner A stayed on localhost and Owner B used `127.0.0.1`.

`GET /api/health` returned process liveness only: `{"status":"live","service":"campaign-evidence-explainer","checks":{"process":"ok"}}`. `MEDIAIQ_OPENAI_API_KEY` is absent. `SITE_URL` is absent. No secret value is recorded here.

## 4. Preflight and data-preservation baseline

Before the new evidence uploads, local history was 28 versions, latest `20261207073000`. The four migration hashes were unchanged from Milestone 14D. Auth users were the five original accounts, including Owner A `the signed-in owner`. Evidence was one row, `629fd841-067c-40dd-a89e-511c5b8dd901`, owner `47f8e2d2-e721-448a-bbac-f9460eb2ad33`. MIA requests were five, all on that same owner:

- `f5e7d004-a712-4237-b8ab-34d941f17c17`
- `9489ef4a-bdd5-4c26-93ac-073da134da64`
- `10cade0b-e796-4016-937f-50487c19da1a`
- `7d3ce176-4ed6-4dc3-b621-5bcd957fd643`
- `ac0c3199-a5e2-4877-898b-d4762468c007`

Workspaces were 0. Businesses were 0. The first performance load after the earlier migrations showed `The evidence request could not be completed.` A reload showed `No performance evidence yet`. Privileges were already correct, so that first message is recorded as a stale render.

## 5. Owner A authentication results

**PASS.** Owner A was already signed in at `http://localhost:3000` as `the signed-in owner` and opened the workspace. No password was entered again and no authenticator secret was read. A signed-out visit to `http://127.0.0.1:3000/upload` redirected to `/login?next=%2Fupload` before Owner B existed.

## 6. Valid CSV upload and persistence evidence

**PASS.** Owner A uploaded the spring file through the upload form. The file is 179 bytes. SHA-256 `fdf265eb60c81ef3c64db1eae5ec3e90800f6af115bed590e04a6d4f823a7a9d`. The screen said `Evidence saved`. The stored row was `7628b864-7a93-4a4a-a6a6-147236d11c14`, owner `the signed-in owner`, source length 179. The pre-existing evidence row was unchanged at that time. The upload also created MIA request `e6d0ca95-63a2-465b-b2b7-0deaf634976f` in state `validating` for that evidence. No provider key was present and no provider log line was produced.

Owner B later uploaded the harbor file, 180 bytes, SHA-256 `20bb7c90d86ba0a59394df483fa56b8d0de68ea905af04631ab521429142e75b`. Stored row `1a790590-c14a-4c38-89b3-83097dce0b43`, owner `bba290c0-ed2b-41b8-a715-0c04b1d5ccee`, source length 180. Both rows were later deleted through the application, as recorded in section 16.

## 7. Campaign and channel calculation comparison

**PASS.** The server stored the figures and both views showed the same money.

Spring, Owner A. Period `2024-03-01` to `2024-03-02`. Records 2. Impressions 1500. Clicks 350. Conversions 15. Spend `15.00` USD. Revenue `70.00` USD. File CTR, CPC, and revenue per spend were omitted because the rate is not an exact decimal. File CPA was exact at `1`. Search: CTR `0.25` shown as `25%`, CPC `0.04`, CPA `1`, revenue per spend `5` shown as `5x`. Social: CTR `0.2` shown as `20%`, CPC `0.05`, CPA `1`, revenue per spend `4` shown as `4x`. Guided and Advanced showed the same amounts. The campaign matched the file and omitted the same inexact file-level rates.

Harbor, Owner B. Period `2024-04-01` to `2024-04-02`. Records 2. Impressions 3000. Clicks 600. Conversions 12. Spend `30.00` USD. Revenue `120.00` USD. File and both channels: CTR `0.2` shown as `20%`, CPC `0.05`, CPA `2.5`, revenue per spend `4` shown as `4x`. The screen showed Search `$20.00 USD` and `$80.00 USD`, Social `$10.00 USD` and `$40.00 USD`, and funnel counts 3,000, 600, and 12. Omitted rates were not shown as zero.

## 8. Eight invalid CSV results

**PASS.** Each file was rejected with `This file was not saved` and the expected message. No extra evidence row was stored.

| File | Result |
| --- | --- |
| Impression `1.5` | `Impressions must be a whole number.` |
| Spend `-1` | `Spend must be zero or greater.` |
| Date `2026-02-31` | `The date must be a real calendar date in YYYY-MM-DD form.` |
| Unclosed quote | `The file could not be read as CSV.` |
| Duplicate spend header | `A header is duplicated.` |
| Header only | `The file has no usable data rows.` |
| Empty file | `The file has no header row.` |
| Missing clicks | `A required header is missing.` |

Empty and header-only first timed out in an automated loop because they did not show `Checking the file` before the error. Both messages were then confirmed on the page. Missing clicks used a real click.

## 9. Owner B signup and MFA results

**PASS.** Owner B `the second local account` was created through the signup form. Mailpit held the confirmation message. The confirmation link landed on localhost, which was Owner A's cookie jar, so that tab showed Owner A. The email was confirmed. Owner B then signed in on `http://127.0.0.1:3000` and reached `/mfa/enroll`. The owner completed enrollment. The account had one verified factor and the workspace was open. The password, confirmation token, and authenticator secret are not recorded. The password was later treated as potentially exposed. It was not retrieved, stored, or rotated. The account had already been removed, so no credential change was made.

Auth id before cleanup: `bba290c0-ed2b-41b8-a715-0c04b1d5ccee`.

## 10. Two-owner positive and negative isolation results

**PASS.** While both files existed:

- Owner A's library listed only the `14:40` spring file. It did not list Harbor or the pre-existing row.
- Owner B's library listed only the `14:59` harbor file.
- Owner B's evidence page showed Harbor figures, not Spring.
- Owner A opening Harbor id `1a790590-c14a-4c38-89b3-83097dce0b43` saw `Evidence not available` and `The evidence was not found`, still signed in as Owner A, with no delete control.
- Owner B opening spring id `7628b864-7a93-4a4a-a6a6-147236d11c14` saw the same not-found result, still signed in as Owner B, with no delete control.
- Owner A opening the pre-existing id `629fd841-067c-40dd-a89e-511c5b8dd901` also saw not found and no delete control.

## 11. Identifier-substitution tests

**PASS** for the browser identifier test that was performed. Supplying the other owner's evidence id in the evidence URL did not reveal the file, did not offer deletion, and did not show an internal error. The screen has no owner-id field. A separate forged delete call was not posted. The public delete function is session-scoped and deletes only when the row owner is the session owner. That path was not given a cross-owner id from the missing-evidence page.

## 12. Session-switching results

**PARTIAL.** The two live sessions were on different hosts and did not show each other's libraries or evidence pages. A signed-out visit to `/upload` redirected to login before Owner B existed.

The full cycle of signing Owner A out, signing Owner B in, signing Owner B out, and signing Owner A back in was not repeated after both records existed. After Owner B's deletion, the Sign out control could not be clicked because the full-page development overlay intercepted it. A second sign-in was not attempted, and no password or one-time code was invented.

After deletion, the primary performance content said `The evidence was deleted.` and `No performance evidence yet`. The accessibility tree still contained the previous Harbor page text. The database row was already gone. That leftover text matches the hydration overlay described in section 18, not a stored Harbor record.

## 13. MIA evidence-context results

**PARTIAL.** No provider call was made.

Owner A asked `What is the total spend across all campaigns?` twice. Both requests stayed `validating`. The screen said `Question pending` and `This question is waiting for provider authorization.` Stored requests `66bae63b-b74f-4b09-80b9-6620d969496b` and `0205f7d4-f126-46e0-a594-a325d1a8620b` belonged to Owner A and the spring evidence id. No model answer was shown. The summary still said an AI summary had not been generated. Generate AI Summary was not clicked.

Owner B's recommendation question was stored and refused on the Harbor page. Owner B could not open Owner A's evidence, and Owner A could not open Owner B's evidence, so neither question page received the other file.

`buildEvidencePacket` still returns the evidence id, period, currency codes, channels, campaigns, and available and unavailable facts. Follow-up context could not be observed as a model answer because the provider is unauthorized. Offline tests cover the packet and refusal behavior. They are not a substitute for the browser result above.

## 14. Unsupported-question results

**PASS.** Owner A and Owner B each asked `Should we increase the budget?` The screen refused with `MIA cannot recommend a campaign or budget change from this evidence.` Owner A's refusal was request `83d1783e-c2fd-4392-9183-719751752ec9`, state refused, tied to the spring evidence. The latest validated exchange stayed that refusal. No recommendation, budget figure, or external benchmark was invented.

## 15. Quality-notes gap status

**PASS** as an open-gap inspection. The gap remains. The packet builder has no quality-notes block. It was not implemented. This record does not claim the gap is closed.

## 16. Evidence deletion results

**PASS.** Both deletes used the application. The confirmation was `Delete this evidence permanently? This cannot be undone.` The button label was `Delete evidence`. The screen claimed success only after the database row was gone, and the page moved to `/performance?deleted=1` with `The evidence was deleted.`

Owner B deleted Harbor first. The database then held the original row and the spring row. Owner B's MIA rows for Harbor were gone. Owner A's spring MIA rows remained. Owner A then deleted Spring. The database then held only `629fd841-067c-40dd-a89e-511c5b8dd901`. Neither owner was offered a delete control on the other owner's id. The pre-existing evidence row and its five MIA requests were not deleted. The cross-owner reservation path was not opened.

## 17. Known reservation finding

The Milestone 13 finding remains open. Owner B releasing Owner A's reservation returned HTTP 500 while the reserved amount and counter stayed unchanged. That path was not invoked and was not changed. It stays Low and open.

## 18. Next.js warning status

The warnings remain. `/login` and `/signup` await `searchParams` outside Suspense. Protected pages report `Date.now()` during prerender through the session read in `src/app/(app)/layout.tsx`. The evidence page showed a hydration overlay at `src/app/(app)/evidence/[id]/page.tsx`. No code change was made. The feedback form was not opened.

## 19. Automated test results

**PASS.**

- `npm test`: 213 passed, 0 failed, 0 skipped. This run included the role-transition suite. `migration role transition on an isolated database` passed.
- The disposable database was PostgreSQL 17 on `127.0.0.1:55432`, container `mediaiq-m14e-pg`, trust authentication, database `postgres`. `MEDIAIQ_ROLE_TRANSITION_TEST_URL` was set only for that process. The container and its volume were removed afterward. Port 54322 and ports `54329`–`54334` were not used.
- `npx tsc --noEmit` passed.
- Production build passed. Next.js 16.4.6, 23 routes, output `supabase/.temp/m14e-dist`. The build added two `tsconfig.json` include lines for that directory. The directory and those lines were removed.
- `npm run lint` first failed with 138 errors and 64 warnings because it scanned that build directory. After the directory was removed, lint passed with no findings. That failure is the same isolated-output issue as Milestone 14D. It is not an application-source failure.

## 20. Browser test results

**PASS** for the workflow that was exercised: Owner A workspace, spring upload, eight invalid files, Guided and Advanced figures, Owner B signup, confirmation, enrollment, Harbor upload, both libraries, both cross-owner evidence URLs, both recommendation refusals, Owner A's pending spend question, and both application deletes.

**PARTIAL** for the post-deletion sign-out, as recorded in section 12. The Sign out click was intercepted by the page overlay.

## 21. Synthetic data cleanup results

**PASS** for the data this continuation created.

Application deletion removed both synthetic evidence rows and their MIA requests. No workspace or business row was created. The application has no account-deletion screen, so Owner B's Auth user `bba290c0-ed2b-41b8-a715-0c04b1d5ccee` was removed with one targeted local delete of that user id after the evidence was already gone. That was not a broad administrative wipe. Owner A and the other four original users were not deleted.

## 22. Post-cleanup database verification

After cleanup:

- Auth users: the original five ids only. Owner A `the signed-in owner` remains. Owner B is gone.
- Evidence: only `629fd841-067c-40dd-a89e-511c5b8dd901`, owner `47f8e2d2-e721-448a-bbac-f9460eb2ad33`.
- MIA requests: the original five ids listed in section 4. Count 5.
- Workspaces: 0.
- Migration versions: 28.
- No grant or role statement was run in this continuation.

## 23. Remaining risks and blockers

- Session sign-out after both records existed was not completed.
- The quality-notes block is still absent from the model packet.
- The cross-owner reservation release still returns HTTP 500. It was not retested.
- Next.js prerender and hydration warnings remain.
- The post-delete accessibility tree still contained the previous evidence page while the database row was gone.
- Production evidence connection stays closed. Backup and recovery limits from Milestone 12 are unchanged.

## 24. Milestone 14 final verdict

**CONDITIONAL.** Owner authentication, valid and invalid CSV, calculations, two-owner isolation, identifier reads, recommendation refusal, pending provider state, application deletion, synthetic cleanup, and automated checks passed on the local stack. The full sign-out and sign-in cycle did not. The quality-notes gap and the reservation finding remain open. Milestone 14 is not COMPLETE.

## 25. Milestone 15 readiness recommendation

**CONDITIONAL GO.** The local MVP workflow has enough evidence to continue on the documented gaps. It is not a production start, and it does not close the quality-notes gap, the reservation finding, or the Next.js warnings.

## 26. Production

Production remains **NO-GO**. No deployment was made. No production project was accessed. `MEDIAIQ_EVIDENCE_DATABASE_URL` stays refused in production and preview. `GET /api/health` remains process liveness only.
