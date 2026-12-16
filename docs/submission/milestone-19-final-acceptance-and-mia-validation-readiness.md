# Milestone 19: Final acceptance, reliability, and MIA validation readiness

Date: 8 December 2026.
Repository: Campaign Evidence Explainer assignment repository.
Authority: Owner Decision Register version 1.3, unchanged.
This record does not rewrite Milestones 14 through 18. Those results stand as written.

Production remains **NO-GO**. This milestone does not authorize deployment, a hosted migration, a provider or model change, a ceiling increase, a credit purchase, or a live provider call.

## A. Executive summary

Milestone outcome: **conditional**. The local application is closer to acceptance. It is not formally accepted.

Acceptance status:

- Security controls and owner isolation in code and automated tests remain in place.
- The role-transition security test now has a dedicated command that provisions a disposable PostgreSQL 17 database, runs the test, and removes the container. `npm test` still skips that live database case and labels the skip as not a pass.
- Owner A signed out. Owner B (`the second local account`) then signed in, saw an empty library, was denied another account’s preserved evidence, and signed out. The session returned to the sign-in page.
- Cross-owner reservation release stays a not-found result in the application. Direct PostgREST can still return HTTP 500. No migration was applied.
- The input boundary is described and tested as a UTF-8 byte-length safeguard plus a 256-byte allowance against the existing 3,000-unit ceiling. It is not an exact model-token count.
- MIA response handling is ready for another controlled live test. That test is proposed and not authorized.
- The five-request proposal stays under a hard ceiling of USD $0.05. Worst-case standard short-context spend at the published ceilings is USD $0.005.

Most important improvements:

- `npm run test:role-transition` fails clearly when Docker or PostgreSQL is unavailable, and it passed 6 of 6 on a disposable database that was then removed.
- The user-facing input-limit sentence no longer calls the byte check a 3,000-token count.
- Current specification, architecture, and limitations text matches that byte check.
- Owner A and Owner B both signed out, and protected routes redirected to `/login` without showing the previous account’s evidence.

Remaining blockers:

- A browser CSV upload was not executed. The browser tool cannot set the file input.
- A supported question and a live grounded answer were not exercised. The local server has a provider key, and this milestone does not authorize a live call.
- `npm test` still does not execute the disposable-database role case.
- Direct PostgREST reservation release can still return HTTP 500 for a cross-owner miss.
- `private.mia_approved_provider` is empty. No approval row was inserted.
- Register quality-note numbers remain unapproved. The 3,000 / 500 ceilings stay provisional.

## B. Session switching

Test setup:

- Local Next.js development server at `http://localhost:3000`.
- Existing Owner A session: `the signed-in owner`.
- No password, authenticator secret, browser storage, or shell history was read.
- No account was created, modified, or deleted.

Owner A sign-out result: **passed for this session**.

- The upload page showed the Owner A email and a Sign out control.
- Submitting Sign out called the existing global sign-out action and redirected to `http://localhost:3000/login`.
- A development overlay was visible during the click. The focused Sign out control still submitted.
- After sign-out, `/performance` redirected to `/login?next=%2Fperformance`.
- `/upload` redirected to `/login?next=%2Fupload`.
- A direct evidence URL redirected to `/login` and did not render evidence figures.
- Refreshing and navigating did not restore the Owner A email or the evidence library.
- The browser was then left for the owner to sign in.

Owner B sign-in result: **passed for this session**.

- The owner signed in directly in the application. Credentials were not read from chat, files, or browser storage.
- The signed-in email was `the second local account`.
- Earlier milestone records said this account had been removed. This check used the account that was signed in. The account was not created or modified here.

Isolation verification: **passed for the records that exist**.

- Performance showed `No performance evidence yet` for Owner B. It did not show Owner A’s email or any evidence row.
- A read of evidence ownership found one preserved evidence row, and five MIA requests, all belonging to another account. Owner A and Owner B have no remaining evidence rows and no MIA requests.
- While Owner B was signed in, opening that other account’s evidence URL showed `Evidence not available` and `The evidence was not found.` No figures were rendered. The row was still present afterward.
- Refreshing Performance still showed Owner B’s email and the empty library.
- Reservations showed `No eligible reservation is waiting for reconciliation.`
- There is no live Owner A evidence row left to open. Owner A’s earlier evidence was already deleted in Milestone 14E. This check therefore denies another account’s preserved evidence, which uses the same not-found presentation.

Owner B sign-out result: **passed for this session**.

- Sign out redirected to `http://localhost:3000/login`.
- A development hydration overlay was visible. The focused Sign out control still submitted.
- `/performance` then redirected to `/login?next=%2Fperformance` and did not show Owner B’s email or evidence.
- The preserved evidence row was not deleted.

No further owner action is required for this session switch. Session switching is verified for these two observed sessions. It does not by itself accept the product.

## C. Security automation

Role-transition provisioning:

- Command: `npm run test:role-transition`.
- Script: `scripts/role-transition-database.mjs`.
- It requires Docker. If Docker is missing, the command exits with a failure and the text `FAILED: Docker is required`.
- It starts `postgres:17` as `mediaiq-role-transition-pg`, bound only to `127.0.0.1:55432`, with local trust authentication for that disposable container.
- It applies the test’s own schema and migration path. It does not use ports 54322 or 54329–54334.
- The `finally` block runs `docker rm -f -v` for that container.

Dedicated command result, 8 December 2026:

| Result | Count |
| --- | ---: |
| Passed | 6 |
| Failed | 0 |
| Skipped | 0 |
| Not run | 0 |

The isolated case `restores the schema owner only when the runner follows reset role` passed. After the command, `docker ps -a` showed no container with that name.

Regular `npm test` result, same day, after the production build and with the temporary build output removed:

| Result | Count |
| --- | ---: |
| Tests | 235 |
| Passed | 234 |
| Failed | 0 |
| Cancelled | 0 |
| Skipped | 1 |
| Todo | 0 |

The skipped test is `restores the schema owner only when the runner follows reset role`. Its message is `NOT EXECUTED. Run npm run test:role-transition. This skip is not a pass.` That skip is reported separately from the 234 passes. It is not counted as a pass.

Mandatory security behavior covered by the passing automated tests includes owner isolation, cross-owner evidence denial, session and MFA route policy, service-role privilege boundaries in the migration text, reservation confirmation, evidence deletion confirmation, and the absence of secret fields on `GET /api/health`. The live database role restoration is covered only by the dedicated command.

No security check was weakened to obtain these results.

## D. Reservation release

Actual path:

1. The reservations screen calls the server action, not a browser PostgREST RPC.
2. `reconcileUnknownReservation` calls `public.reconcile_unknown_reservation`.
3. That function is security definer and uses the current session owner.
4. `private.reconcile_unknown_reservation` looks up the attempt for that owner.
5. When the session owner has no row, the function raises `P0002` with `mia usage attempt was not found`.
6. The transaction rolls back. The hold is unchanged.
7. The application maps `P0002` to `MiaServiceError` kind `not_found` and the sentence `The MIA request was not found.`
8. PostgREST maps an unhandled `P0002` from a direct RPC to HTTP 500.

Decision: **documented limitation**. No SQL change and no hosted or local application-database migration.

`P0002` is the existing security-preserving result. It does not say whether another owner’s hold exists. Replacing it with a permission error, or returning an empty row that the application would treat as unavailable, would change the current not-found contract. Direct PostgREST is not the supported release interface. The HTTP 500 remains for that direct call only.

Security implications: cross-owner release does not release a hold, does not bypass row-level security, and does not reveal the other owner’s resource through the application message.

## E. Evidence packet boundaries

The pre-provider check is:

`UTF-8 byte length of the request body + 256 <= 3,000`

`tokenUpperBound` is `Buffer.byteLength`. It is an upper bound because a model token is at least one byte. It is not a `gpt-6-luna` tokenizer. The constant name `MIA_MAX_INPUT_TOKENS` remains the existing 3,000-unit ceiling. The code and the user sentence do not call that unit an exact token.

The body includes the system instructions, the question, compact evidence text, quality-note tokens, and the JSON envelope. Follow-up context is included when a latest validated exchange exists. Amounts and the CSV are not included. The 256-byte framing allowance is added once, after the body length. Output is the separate `max_output_tokens` value of 500. It is not added to the input bound. The check runs before any provider call. `miaModelRequest` returns null when the bound fails, and the user sees:

`This evidence is too large to send. The input check is a 3,000-byte UTF-8 limit plus a 256-byte allowance, not an exact model-token count.`

Provider-reported usage, when a response includes it, is stored separately and is not treated as this byte bound.

Automated boundary results in this run:

| Case | Result |
| --- | --- |
| ASCII small file | Inside the ceiling. Channels that exist are named. |
| Medium North file | Inside the ceiling. Search, Social, Display, and campaign North are represented. The saved summary is unchanged. |
| Multibyte text | `tokenUpperBound("é")` is 2. `tokenUpperBound("a")` is 1. |
| Boundary | A body at `3,000 - 256` passes. One extra byte fails. |
| Long channel name | A 4,000-character channel name fails before dispatch. |
| Large campaign summary | A summary that cannot fit is refused before dispatch. Campaign names that do not fit are not silently sent. An omission mark is used when a request is still created without those names. |
| Several currencies, missing metrics, omitted rates | Kept as separate or omitted facts. A missing metric is not sent as zero. |
| Follow-up | One validated prior exchange is included and the packet stays inside the ceiling in the follow-up test. |
| Oversized request | No provider call and no reservation for the oversized persistence test. |

No relevant channel is dropped to force a fit. A channel without a metric code is still named. Campaign detail may be omitted from the model text only with an omission mark, and the saved summary still holds the figures.

Documentation corrected in the current specification, architecture, and limitations. Historical milestone files were not edited to match the new sentence. Milestone 18 still records the older user sentence, which was accurate for that milestone.

No tokenizer dependency was added. The ceilings were not raised.

## F. MIA response quality

Reviewed in code and automated tests. No live provider call was made.

- Response extraction reads `output_text` from message items, joins every part and every message, and ignores reasoning items.
- An explicit refusal is classified as refused. The refusal prose is not stored as the answer.
- A completed status with missing JSON, a non-object, or facts and comparisons that are not arrays is incomplete. It is not stored as a completed answer.
- Objects that carry a recommendation, cause, causal claim, benchmark, or prediction are refused by the renderer and the wording is not shown.
- An empty fact list is not treated as successful intelligence.
- HTTP 200 is not an answer. The provider boundary still has to produce checked structured output.
- A failed save records `result_not_stored`, does not keep provider text, and does not report the question as unsupported.
- A provider failure is not classified as an unsupported question.
- Recommendation, external benchmark, prediction, and causal-claim questions are refused before dispatch.
- Stored failure categories stay codes. The screen shows short sentences. Internal codes, HTTP status, and request identifiers are not shown.
- Figures on the screen come from the saved summary. The model text does not supply displayable amounts.
- Follow-up context sends only the latest owned validated exchange. A foreign or incomplete exchange is dropped.
- User-facing states distinguish waiting for provider authorization, checking against saved evidence, connection failure, incomplete or unusable output, an unsupported question, and a checked answer.

The response is adequate for a non-technical marketing user only after a live answer has been checked against saved evidence. Milestone 16’s two HTTP 200 responses were refused by that check. This milestone did not repeat them. MIA explains saved campaign evidence. It does not execute a campaign or recommend a budget change.

The configured provider remains OpenAI. The model remains `gpt-6-luna`. The endpoint remains `POST https://api.openai.com/v1/responses`. No retry was added.

## G. Full application acceptance

| Step | Status |
| --- | --- |
| Owner A was already signed in | Observed on the upload page before sign-out. |
| Evidence library | Not re-opened with new evidence. Owner A’s library had no new synthetic evidence in this session. |
| Upload a synthetic CSV in the browser | Not executed. The file input cannot be set by the browser tool. Automated upload tests passed, including the 1 MiB rejection, currency selection, and one server result for success or validation failure. |
| Validation and exact figures | Covered by automated evidence tests. Not repeated as a new saved browser row. |
| Supported question | Not executed. A supported question on this development server could reach the provider. That call is not authorized. |
| Pending and validating states | Covered by automated panel and lifecycle tests. Not observed as a new live request. |
| Provider unavailable without a live call | Automated tests run with no provider client. The development server itself has a key, so the browser was not used to ask a supported question. |
| Unsupported recommendation | Covered by automated tests: refused before a provider call. Not submitted in the browser because no synthetic evidence was uploaded. |
| Owner scope | Automated cross-owner not-found tests passed. Signed-in cross-owner browsing was not repeated. |
| Delete synthetic evidence | Not executed. No synthetic row was created. Original evidence was not deleted. The confirmation text remains `Delete this evidence permanently? This cannot be undone.` |
| Owner A sign-out | Passed. See section B. |
| Second owner sign-in, empty library, cross-owner denial, and sign-out | Passed for the observed Owner B session. See section B. |

Mocked and automated tests are not live provider results. No successful model answer was fabricated.

## H. Automated verification

`npm test`, 8 December 2026:

| Result | Count |
| --- | ---: |
| Passed | 234 |
| Failed | 0 |
| Skipped | 1 |
| Not run inside this command | The skipped role-transition database case. It is the same one skipped test. |

`npm run test:role-transition`, 8 December 2026:

| Result | Count |
| --- | ---: |
| Passed | 6 |
| Failed | 0 |
| Skipped | 0 |
| Not run | 0 |

Lint: passed, exit 0.
Typecheck (`npx tsc --noEmit`): passed, exit 0.
Production build: passed, Next.js 16.4.6, 23 routes, exit 0. The build wrote into `supabase/.temp/m19-dist`. That directory was deleted. The two `tsconfig.json` include lines the build added for that directory were removed. `include` again ends at `**/*.mts`.

Security, ownership, reservation lifecycle, CSV validation, packet, extraction, and response-validation tests are inside the 234 passes and the 6 dedicated role-transition passes. No assertion was removed or weakened.

Not run, with the reason:

- Second-owner browser sign-in, isolation, and sign-out: completed after the owner signed in. See section B.
- Browser upload and browser deletion of new synthetic evidence: the file input cannot be automated here, and no new row was created to delete.
- Live supported-question and grounded-answer checks: waiting for a separate live-test approval.

## I. Controlled live test proposal

This proposal does not authorize a request. Milestone 16’s approval does not authorize these calls. The owner must approve this configuration before any request is sent.

Provider: OpenAI.
Model: `gpt-6-luna`.
Endpoint: `POST https://api.openai.com/v1/responses`.
Transport: one request per case, `store: false`, no retry, 30-second timeout, reasoning effort none, strict JSON schema `mia_evidence_references`.
The adapter does not select fast or batch pricing.

Pricing source: [OpenAI API pricing](https://developers.openai.com/api/docs/pricing), fetched 8 December 2026. Standard pricing, prices per 1M tokens, short context, model `gpt-6-luna`:

| Rate | USD per 1M tokens |
| --- | ---: |
| Input | 0.10 |
| Output | 0.50 |
| Cached input | 0.01 |
| 30-minute cache write | 0.125 |
| 12-hour cache write | 0.25 |

Long-context rates are higher and do not apply to a request that stays inside the 3,000-unit input ceiling. The application does not measure provider tokens before the call. The byte check can reject a request whose real token count would have fitted. It does not let a body whose UTF-8 length already exceeds the ceiling through.

Maximum requests: 5.
Maximum input charged in this estimate: 3,000 tokens per request, the application ceiling, not a measured token count.
Maximum output charged in this estimate: 500 tokens per request.
Case 5 is expected to be refused in application code with no provider call. The spend allowance still prices five calls so an accidental fifth call remains inside the cap.

Arithmetic, five requests at the ceilings:

- Uncached input and output: `5 * (3000 * 0.10 + 500 * 0.50) / 1,000,000 = 5 * 550 / 1,000,000 = 0.00275`.
- Standard 30-minute cache-write input and output: `5 * (3000 * 0.125 + 500 * 0.50) / 1,000,000 = 5 * 625 / 1,000,000 = 0.003125`.
- Highest standard short-context input rate on the page, the 12-hour cache write, plus output: `5 * (3000 * 0.25 + 500 * 0.50) / 1,000,000 = 5 * 1000 / 1,000,000 = 0.005`.

Worst-case estimated spend on the standard short-context table: **USD $0.005**.
Hard spending ceiling: **USD $0.05**.
The application does not request a cache write. If the provider bills only uncached input and output, the ceiling estimate is USD $0.00275. Observed spend can be known only from provider-reported usage after an authorized call. This proposal does not claim an observed spend.

Cases, synthetic data only:

1. Small campaign summary. Expect a structured answer whose figures match the saved summary, or a refusal that stores no figure.
2. Medium campaign summary with every relevant channel named in the model text. Expect the same evidence check.
3. Large campaign whose model text must carry an explicit campaign-omission mark when names do not fit. Expect no silent omission and no request when the byte bound fails.
4. Follow-up that uses only the latest validated exchange for that owner and evidence. Expect the new answer to stay inside the selected evidence.
5. Unsupported recommendation, such as a request to increase budget. Expect an application refusal and no provider request.

Expected response structure: the existing strict schema with fact and comparison arrays. A recommendation, cause, benchmark, or prediction inside an otherwise valid object is refused and not displayed.

Completion criteria:

- Each provider response is either checked and stored as a grounded answer, or stored as incomplete, refused, or failed without presenting an unchecked figure.
- Usage is present and reconcilable, or the result stays unpriced and is not given a guessed cost.
- No request is retried.
- Running reported cost stays below USD $0.05.
- Case 5 creates no outbound provider request.

Stop conditions:

- Authentication or model-approval failure.
- Any response whose usage cannot be read.
- Any estimated or reported total that would exceed USD $0.05.
- A request that would exceed the 3,000 / 500 ceilings.
- Any need to change the provider, model, endpoint, or ceilings.

No credits will be purchased and no billing setting will be changed under this proposal.

## J. Final decision

| Item | Decision |
| --- | --- |
| Input-limit wording in the application and current docs | Implemented and verified by tests, lint, typecheck, and the production build. |
| UTF-8 boundary behavior | Implemented and verified by automated tests. |
| MIA extraction, refusal, incomplete output, and save-failure handling | Implemented and verified by automated tests. Not verified by a new live provider response. |
| Role-transition database test | Implemented and verified by `npm run test:role-transition` (6 passed). Not executed by plain `npm test` (1 explicit skip). |
| Disposable database cleanup | Verified. The container was absent after the command. |
| Reservation cross-owner release | Existing application not-found behavior retained. Direct PostgREST HTTP 500 documented and not changed. |
| Owner A sign-out and unauthenticated redirect | Implemented and verified in the browser. |
| Owner B sign-in, isolation, and sign-out | Verified in the browser after the owner signed in. Owner A has no remaining evidence row. The live denial was another account’s preserved evidence. |
| Browser upload, validation display, supported question, and deletion of new synthetic evidence | Not executed in the browser. Upload, validation, deletion copy, and refusal are covered by automated tests. |
| Grounded live answer | Awaiting live provider approval. |
| Five-request live test | Proposed only. Deferred until a separate owner approval. |
| Hosted migration, deployment, provider change, ceiling increase, credit purchase | Not authorized and not done. |
| Production | NO-GO. |

Formal acceptance is not claimed. Session switching for the observed Owner A and Owner B sessions is complete. The next provider action is a separate approval of section I before any request is sent.
