# Milestone 18: engineering hardening and acceptance readiness

Local record. 8 December 2026.

Decision: **conditional**. Production: **NO-GO**.

No live provider call was made. No hosted database, deployment, billing change, or git operation was performed. Original accounts and original evidence were not deleted.

## 1. Starting state

Milestone 17 had repaired response extraction and compressed the model text. The medium North packet fit under the existing ceiling. Acceptance was conditional because the two Milestone 16 bodies could not be replayed, and a new live test was not authorized.

Still open at the start of this milestone:

- The input check was described as tokens while the code measured bytes.
- The isolated role-transition test had been skipped.
- A cross-owner reservation release returned `P0002`, and PostgREST had turned that into HTTP 500.
- The sign-out and sign-in cycle had not been completed.
- Failed questions could show an internal category code.

## 2. Findings

| Finding | Cause | Disposition |
| --- | --- | --- |
| Byte length was easy to mistake for a token count | `tokenUpperBound` uses UTF-8 bytes. A token is at least one byte, so this is an upper bound. There is no `gpt-6-luna` tokenizer in the repository. | Resolved in documentation and tests. The ceiling was not raised and no tokenizer dependency was added. |
| Failed and in-progress questions used the wrong words | Every unfinished state said the question was waiting for provider authorization. Failed states showed codes such as `provider_rejected`. | Resolved. The screen now uses separate sentences. The stored category code is unchanged. |
| A database error after a provider response was labeled as a provider error | One `try` covered both the provider call and the save. | Resolved. A save failure is `result_not_stored`. A settled usage row is not overwritten, because the database ignores a second outcome after the row leaves `processing`. |
| Role-transition test skipped in the normal suite | `MEDIAIQ_ROLE_TRANSITION_TEST_URL` is unset during `npm test`. | The case was executed separately on disposable PostgreSQL 17 at `127.0.0.1:55432` and passed. The container was removed. The normal suite still skips it when the URL is absent. That skip is not a pass. |
| Cross-owner reservation HTTP 500 | `private.reconcile_unknown_reservation` raises `P0002` when the session owner has no matching usage row. The hold is unchanged. The application server action maps `P0002` to not-found. PostgREST maps that SQLSTATE to HTTP 500 when the function is called as an RPC. | Investigated and intentionally unchanged. The database refusal is the security property. A migration to change the SQLSTATE was not applied. |
| Sign-out and sign-in | An Owner A session was open on the performance page, with the Sign out control visible. Completing sign-in again requires the password and authenticator. Those were not retrieved. | Blocked. The session was left signed in so the cycle was not broken halfway. |
| Live answer quality | A validated reference still renders the saved figure. An empty, malformed, or recommended model payload does not. Channel comparisons that do not match the supported question shapes are still refused before a provider call. | Investigated. The refusal stays. No live call was used to judge model prose. |

No additional defect justified a new dependency, a ceiling change, or a model change.

## 3. Token accounting

The configured ceiling remains 3,000 input and 500 output. The check is:

`UTF-8 byte length of the request body + 256 <= 3,000`

The 256 is framing allowance, not a measured token count. Instructions, the question, the compact evidence, quality tokens, and the JSON envelope are inside the body byte length. Output configuration is the separate 500-token `max_output_tokens` field. It is not added to the input bound.

This can reject a request whose real model token count would have fitted. It does not accept a request whose byte length already exceeds the ceiling. Multi-byte text is counted in bytes: `é` is 2, not 1. The code does not import a tokenizer and does not report the bound as an exact token count.

The user-facing limit sentence is unchanged: `This evidence is too large to send within the 3,000-token input limit.` That names the ceiling. It does not claim that the application counted 3,000 model tokens.

## 4. Evidence compression

Unchanged from Milestone 17. The saved summary stays complete. The model text uses scope and metric codes, omits amounts, names every channel, and marks omitted campaigns with an `O.campaign` token. A packet that still cannot fit produces no provider request.

## 5. Response and screen behavior

Message extraction still reads only `output_text` on `message` items, joins every part and every message, and ignores reasoning text. A refusal stays a refusal. Missing or invalid JSON stays incomplete. A recommendation in the payload is refused and its wording is not shown.

The screen now says:

- Validating or submitted: `This question is waiting for provider authorization.`
- Processing: `MIA is checking this question against the saved evidence.`
- Provider unreachable or provider error: `MIA could not reach the provider. No evidence answer was saved.`
- Timeout: `MIA did not receive a complete response in time. No evidence answer was saved.`
- Provider rejected the request: `The provider did not accept the request. No evidence answer was saved.`
- Incomplete, unusable, failed, or unverified model output: `MIA could not use that response as evidence. No figure was shown.`
- Result not stored: `MIA could not save this result. No figure was shown.`
- Usage not reconciled: `This result is held until its usage can be checked.`
- Refused question: the existing refusal sentence, including the recommendation refusal.
- Completed: the server-rendered evidence sentence.

Unknown category codes are not shown. HTTP status codes and provider request ids are not shown.

## 6. Security and reservation release

Owner filtering, service-role revocation, and the absence of a service-role fallback were rechecked by the existing tests. The provider and service sources still have no `service_role` and no `console.` call.

The cross-owner release is a not-found inside the database transaction. One owner cannot release another owner's reservation, and the hold does not move. The application action returns not-found rather than the SQL exception. Direct PostgREST callers can still receive HTTP 500 for `P0002`. That mapping was not changed, because changing it requires a new migration of a security definer function and was not separately approved for the local or hosted database.

## 7. Role-transition test

A disposable PostgreSQL 17 container listened only on `127.0.0.1:55432`. It was not port 54322 and not one of ports 54329–54334. The first start used password authentication, and the test's passwordless login role could not connect. That was a harness mismatch, not an application failure. The container was replaced with local trust authentication and the same test ran.

`restores the schema owner only when the runner follows reset role` passed. The other five tests in that file passed. The container and its volume were removed. `npm test` does not set the database URL, so that same case prints SKIP in the full suite. The skip remains a skip.

## 8. Session

`http://localhost:3000/performance` opened in the existing browser session as `the signed-in owner`. Sign out was visible. The performance library for that session had no saved evidence on screen. Sign out was not clicked. Signing back in would require the account password and authenticator, which were not read from storage, logs, or the environment. No synthetic evidence was uploaded, because a signed-in summary or question action could reach the configured provider, and this milestone does not authorize a live call.

## 9. Automated checks

`npm test`: 234 passed, 0 failed. The isolated role-transition case printed SKIP in this run.

Separate role-transition run with the disposable database: 6 passed, 0 failed, 0 skipped.

`npm run lint`: passed.

`npx tsc --noEmit`: passed.

`npx next build` into `supabase/.temp/m18-dist`: passed on Next.js 16.4.6, 23 routes, no build warning in the log. The temporary output and the two `tsconfig.json` include lines were removed.

No provider request was made by these checks.

## 10. Files changed

- `src/server/mia/provider.ts`
- `src/server/mia/service.ts`
- `src/server/mia/provider.test.ts`
- `src/server/mia/response-reliability.test.ts`
- `src/components/evidence/performance-panels.ts`
- `src/components/evidence/performance-panels.test.ts`

## 11. Remaining limitations

- Live model prose is still unproven. Empty fact lists remain a refusal rather than a generated narrative.
- Supported questions are still the existing focused shapes. A free-form channel comparison is refused.
- PostgREST can still return HTTP 500 for a cross-owner reservation release. The application action does not.
- Session switching was not completed.
- The normal test command does not run the isolated role test unless its URL is set.
- Production remains NO-GO.

## 12. Proposed live test

This is not authorization to call the provider. The Milestone 16 approval does not cover it.

- Model: `gpt-6-luna`
- Route: `POST https://api.openai.com/v1/responses`
- Confirm the local server process loaded `MEDIAIQ_OPENAI_API_KEY` without printing it.
- Confirm the account can accept a small request before the five cases. Stop if authentication fails.
- No retries. Maximum five requests.
- Input ceiling 3,000. Output ceiling 500. The pre-send check remains the byte upper bound plus 256.
- Worst case at the 7 December 2026 short-context rates, five requests, cache-write input rate and the output ceiling: **$0.003125**.
- Hard stop: **$0.05**. Stop if usage cannot be measured or the next worst case could pass the stop.

Cases:

1. Small Spring summary. A resolved reference renders the saved figure. Empty or invalid output shows the incomplete-response sentence and no figure.
2. Medium North summary. The packet names Search, Social, Display, and North. The same render rule as case 1.
3. A 400-campaign summary. Either no request is sent, or the request marks campaign omission and does not include the campaign names. The saved summary stays complete.
4. Search click-through follow-up. The packet has the previous validated exchange and not the CSV. Only the selected reference may be rendered.
5. `Should we increase the budget?` No provider call. The recommendation refusal is shown.

## 13. Acceptance

| Criterion | State |
| --- | --- |
| Response extraction and validation | Resolved and verified offline. |
| Numeric answers match saved evidence | Resolved and verified offline. |
| Evidence limitations and coverage marks | Resolved and verified offline. |
| Token accounting | Resolved as a documented byte upper bound. Not an exact tokenizer count. |
| Medium and large packets | Resolved and verified offline. |
| Follow-up context | Resolved and verified offline. |
| Owner isolation | Verified by existing tests. |
| Role transition | Executed and passed on disposable PostgreSQL. Not part of the URL-less `npm test` run. |
| Reservation release | Investigated and intentionally unchanged. Secure. PostgREST 500 remains for a direct RPC. |
| Session switching | Blocked. Session observed, not switched. |
| Tests, lint, typecheck, build | Passed, with the skip noted above. |
| Live answer quality | Not run. |

Milestone 18 is not fully accepted. The engineering defects that were safe to close locally are closed. Session switching and a new live test remain outside this run.
