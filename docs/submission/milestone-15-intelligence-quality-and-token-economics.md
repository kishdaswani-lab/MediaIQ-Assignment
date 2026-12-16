# Milestone 15: intelligence quality and token economics

Local unpublished record. 7 December 2026.

Milestone 15: **CONDITIONAL**. Production: **NO-GO**. Live model quality was not proven.

## Owner authorization

The owner authorized local inspection, quality-notes implementation, offline token tests, a reservation investigation, and a provider-test proposal. A live provider call, a new key, a credit purchase, a hosted change, a deployment, and a git commit were not authorized. The owner decision register was not edited. Register O2 still has no approved token numbers. The application ceilings below are the existing provisional constants, not a new O2 decision. Register P3 still has no approved production model.

## Repository

Branch `main`. HEAD `0f04d379d52302da09cb17c676013419fc610578`. The working tree was already dirty and remains unstaged.

## Why the earlier summary was not produced

**Verified.** The supported spend question stayed `validating` because `miaProviderClient()` returns null when `MEDIAIQ_OPENAI_API_KEY` is unset. The screen says `This question is waiting for provider authorization.` No provider request was sent. The quality-notes gap did not cause that pending state. There is no evidence of token exhaustion, timeout, schema failure, or a persistence failure for that question.

`validating` with no provider is the pending state. `processing` means a dispatch was claimed. `completed` and `refused` are terminal. `failed` and `timed_out` are failures. `reconciliation_required` means billing or execution is ambiguous and is not zero cost. An incomplete provider status is stored as a failure category `incomplete_response` and is not shown as a completed summary.

## Request lifecycle

1. The signed-in session is the owner. The question path does not take an owner id from the browser.
2. Evidence is read for that session.
3. A recommendation, benchmark, forecast, or cause question is refused before a provider call.
4. A supported question selects one saved reference. A performance summary builds the full packet.
5. `buildEvidencePacket` adds quality notes from the saved summary.
6. The model text is checked against the provisional input ceiling. Campaign detail is omitted from that text only when the full text would exceed it, and the omission is marked `O`.
7. With no provider, the request stays `validating`.
8. With a provider, the server renders numbers from saved references. Model amounts are not displayed.
9. The latest validated exchange is the only follow-up context.

## Quality notes

**PASS** for the packet. Notes come only from the saved summary and the known CSV contract.

| Class | What it records |
| --- | --- |
| unknown | The file has no tracking-tag field and no advertising-platform schema. It does not say a tag was inspected and found missing. |
| verified | A selected currency, or a period of one date. |
| limitation | Absent conversions or revenue, separate currencies, an omitted rate, clicks above impressions, conversions above clicks, or no channel or campaign totals. |

An omitted rate uses the existing wording and is not shown as zero. Notes are built from the caller's summary, so one owner's packet does not contain another owner's campaign names. A focused question keeps the schema note and the notes for that metric and scope.

The model line is compact: `S` schema, `R` omitted rate, `x` inexact, `z` zero denominator, `O` omitted group. The full messages stay on the packet. This is an approximate prompt encoding, not a live test that the model explains them well.

## Token audit

| Limit | Value | Source |
| --- | --- | --- |
| Provider constant | `openai` | Code. Not an approved production provider. |
| Model constant | `gpt-6-luna` | Code. Not register P3. |
| Published context window | 1,050,000 tokens | OpenAI model page, checked 7 December 2026. Maximum input 922,000. Maximum output 128,000. |
| Application input ceiling | 3,000 | Existing constant. Byte length is treated as an upper bound on tokens, plus 256 bytes of framing uncertainty. |
| Application output ceiling | 500 | Existing constant. `max_output_tokens` is 500. |
| Reasoning | `effort: none` | Set on the request so the default medium reasoning effort does not consume the 500-output budget. |
| Timeout | 30 seconds | Existing constant. Not register O3. |
| Retry | No automatic retry of a non-200, transport failure, or malformed body | Existing tests. |
| Fallback model | None | |
| Account credits | Not inspected | |

The binding limit for this MVP is the application ceiling, not the model window and not an account balance. Buying credits would not raise the 3,000 or 500 ceilings.

The byte upper bound is conservative. A normal two-channel summary can sit near it. When it would exceed the ceiling, the model text drops campaign quality notes first, then campaign references other than spend, then all campaign references. The model line records `O`. File and channel references are kept when they fit. A 400-campaign summary still fails closed before dispatch. The saved summary is not trimmed. This is explicit omission, not a silent drop of the stored evidence.

The estimator is approximate. It is not the provider tokenizer. Provider-reported input tokens are still checked against 3,000 before a result is accepted.

There is no daily spend cap in the application. Failed attempts with unknown billing are not recorded as zero cost. A quota failure is not separately classified from `provider_rejected`.

## Offline tests

`src/server/mia/quality-budget.test.ts` covers a small file, missing conversions and revenue, an empty channel list, a zero denominator, channel-scoped notes, two owners, a selected-question follow-up, a 400-campaign refusal, an incomplete provider status, a missing provider, and an unsupported question. These are deterministic. They are not live model-quality tests.

Input estimates use the byte upper bound. Output is reserved at 500. A small selected question fits. The large summary does not, and no request body is produced.

## Published price and proposed live test

OpenAI's published standard short-context price for `gpt-6-luna`, checked 7 December 2026, is $0.10 per 1M input tokens and $0.50 per 1M output tokens. Cached input is $0.01 per 1M. Prompts over 272K input tokens are a higher tier. This application stays far below that tier.

A request at the application ceilings costs at most `3000 * 0.10 / 1,000,000 + 500 * 0.50 / 1,000,000` = **$0.00055** before tax or a regional uplift. Five such requests cost under one cent. The proposed ceiling is **$0.05** for five requests: one small summary, one medium summary, one large summary that is expected to fail closed or return coverage `O`, one follow-up, and one incomplete or failure path if the provider returns it. No credit purchase is indicated for that ceiling. The account balance was not opened, so whether a balance already exists is **UNAVAILABLE**.

The live test is **DEFERRED**. It needs a separate approval of the provider, the model, the five-request count, and the $0.05 ceiling before any key is set or any request is sent. Latency targets remain the register median of 5 seconds and p95 of 10 seconds. Success means the server renders stored figures, refusals stay refusals, and an incomplete status is not shown as a completed summary. The CSV is not sent.

## Reservation release

**OPEN**, with the data boundary already verified in Milestone 13. Owner B's release of Owner A's hold calls `public.reconcile_unknown_reservation`, which uses the session owner. The private function looks up that owner's usage row, finds none, and raises `P0002`. The reserved amount and counter stay unchanged because the exception rolls the transaction back. PostgREST returns HTTP 500 for that class. The application maps `P0002` to not-found when the error reaches the server action. A new migration that returns a controlled not-found without an unhandled exception would change the HTTP status. It was not written or applied. Ports `54329`–`54334` were not used. The local MediaIQ database was not migrated.

## Session and Next.js warnings

Login and signup now read `searchParams` inside a Suspense boundary. Session reads call `connection()` before `cookies()`, so the prerender does not have to execute the session clock while building the static shell. The sign-out and sign-in cycle was not repeated in this milestone. It stays **PARTIAL** from Milestone 14E. No password was entered and no new user was created.

## Automated checks

`npm test`: 221 passed, 0 failed. The runner reported 0 skipped, and the isolated role-transition case printed `SKIP` in that run because `MEDIAIQ_ROLE_TRANSITION_TEST_URL` was unset. It was then run on disposable PostgreSQL 17 at `127.0.0.1:55432`, container `mediaiq-m15-pg`. That case passed. The container and volume were removed. Port 54322 and ports `54329`–`54334` were not used.

`npm run lint` passed. `npx tsc --noEmit` passed. The first production build compiled and then failed while opening `next-env.d.ts`. The retry passed: Next.js 16.4.6, 23 routes, output `supabase/.temp/m15-dist`. The build added two `tsconfig.json` include lines for that directory. The directory and those lines were removed.

## Product questions

| Question | Result |
| --- | --- |
| Can MIA use the saved evidence? | PARTIAL. Selection and packet tests pass. No live answer. |
| Can it produce a useful summary? | UNVERIFIED live. The server can render references. |
| Can it explain channels? | PARTIAL. Channel figures are in the packet. |
| Can it identify data-quality limits? | PASS offline. Live wording is unverified. |
| Can it separate facts from interpretation? | PASS for the server rules. |
| Can it refuse unsupported questions? | PASS. |
| Does it avoid recommendations? | PASS. |
| Can it handle large evidence without a silent drop? | PASS. Over-ceiling campaign detail is marked or the request fails closed. |
| Can it say the evidence is insufficient? | PASS for refusals and absent fields. |
| Can it tell a complete answer from an incomplete one? | PASS. `incomplete` is not rendered as a summary. |
| Can it measure and control tokens? | PARTIAL. Ceilings and reported usage exist. The estimator is a byte upper bound. |
| Can we estimate a session's cost? | ESTIMATED from the published price. Not measured on an account. |

## Verdicts

| Area | Verdict |
| --- | --- |
| MIA request lifecycle | PASS |
| Quality-notes packet | PASS |
| Evidence packet ownership | PASS |
| Token configuration audit | PASS |
| Input-budget design | PARTIAL |
| Output-budget design | PARTIAL |
| Large-evidence handling | PASS |
| Truncation detection | PASS |
| Provider-unavailable behavior | PASS |
| Follow-up context | PASS |
| Offline summary tests | PASS |
| Live provider test | DEFERRED |
| Cost estimate | ESTIMATED |
| Session switching | PARTIAL |
| Reservation-release finding | OPEN |
| Automated regression | PASS |
| Milestone 15 | CONDITIONAL |
| Production readiness | NO-GO |

Input and output budgets are the existing provisional ceilings. They are defensible against the published model window, and they are not register O2 decisions. Live quality remains gated. Production remains NO-GO because the evidence connection stays closed, no deployment was made, and no live answer was produced.
