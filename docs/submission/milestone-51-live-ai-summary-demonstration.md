# Milestone 51: First Live MediaIQ AI Summary

One signed-in Summary dispatch was sent to OpenAI. The provider accepted it and returned HTTP 200 with priced usage. MediaIQ rejected the structured output because it could not be checked against the saved evidence. No useful summary was saved. The request was not retried. Ask MIA was not started.

Product demonstration: **FAIL** at semantic validation.

## 1. TLS correction verification

**PASS** for the local process configuration. This check does not, by itself, prove that the provider was reachable.

Before the upload, the process serving `http://localhost:3000` was Node running `next/dist/server/lib/start-server.js` with:

- `NODE_USE_SYSTEM_CA=1`
- `NODE_TLS_REJECT_UNAUTHORIZED` unset
- `NODE_OPTIONS` containing no `--use-openssl-ca`, TLS, reject, or insecure token
- no custom TLS agent and no `rejectUnauthorized: false` on the provider fetch
- the provider key read only from server-side `MEDIAIQ_OPENAI_API_KEY`

The later live request completed a handshake and returned HTTP 200. That response is the evidence of provider connectivity. No separate connectivity probe was made.

## 2. Runtime and security configuration

**PASS.**

| Control | Result |
| --- | --- |
| Provider | `openai` |
| Model | `gpt-6-luna` |
| Endpoint | `https://api.openai.com/v1/responses` |
| Dispatch path | Signed-in `generateMiaSummaryAction` |
| Certificate and hostname checks | Left enabled |
| Windows trust store | Not changed |
| Retries | Zero |
| Direct provider script, service role, or forged session | Not used |

## 3. Preflight results

**PASS.**

| Check | Result |
| --- | --- |
| Migration history | 35 versions, maximum `20261210200000` |
| Pending migration file | None |
| M39, M42, M43, M45, M47 experiments | Unchanged |
| M47 experiment `6e5a13a9-078f-4697-b6f5-c70f92779dfe` | Locked, one dispatch |
| M47 request `379314f5-710c-43f4-99b8-e91a627e923d` | `provider_not_sent_tls_trust`, delivery `not_sent` |
| M47 reservation release | One row, unchanged |
| Duplicate evidence `68769d71-4181-4dc1-8ccc-ed6bcafaf53c` | Absent |
| Primary M47 evidence `df693ac8` | Intact |
| Open experiments and holds before this work | Zero |
| USD spent before this work | `0.000627200000000000000000` |
| USD reserved, USD hold, PHP reserved, PHP hold | Zero |

## 4. Evidence details

**PASS.** One new upload through the signed-in form. The file was `harbor.csv`, 142 bytes. The form then showed “Evidence saved” and opened the evidence page. It was not submitted a second time.

| Field | Value |
| --- | --- |
| Evidence ID | `80567983-9cd9-4716-b4e1-454985f19d74` |
| Owner | `the signed-in owner` (`the signed-in owner`) |
| Size | 142 bytes |
| MD5 | `6b0666e6cf108e3520ec05b4a9e32680` |
| SHA-256 | `1fa616e126986498a41522da1183f15cead7e3c83c7348df8db043b4f00a0554` |
| Currency source | Column, USD |
| Uploaded | 13 Dec 2026, 13:33 UTC |

| Metric | Total | Search | Social |
| --- | ---: | ---: | ---: |
| Spend | 20.00 USD | 12.00 USD | 8.00 USD |
| Impressions | 1,500 | 1,000 | 500 |
| Clicks | 300 | 200 | 100 |

File CTR is the exact decimal `0.2`. Search spend is 60 percent of the file and Social is 40 percent. Search clicks are twice Social clicks. Conversions and revenue are absent. Channel CPC values are exact (`0.06` and `0.08`). File CPC is omitted as not exact. The source file was not edited.

## 5. Experiment approval

**PASS.** One click of “Approve summary experiment”. The page then said “Summary experiment approved.”

| Field | Value |
| --- | --- |
| Experiment ID | `6766c87f-07ca-4b0b-8bcb-f5f4d65d5016` |
| Purpose | `summary` |
| Status at approval | `approved` |
| Evidence | `80567983-9cd9-4716-b4e1-454985f19d74` |
| Owner | Session owner `the signed-in owner` |
| Provider / model | `openai` / `gpt-6-luna` |
| Endpoint | `https://api.openai.com/v1/responses` |
| Dispatch limit | 1, count 0 at approval |
| Maximum cost | USD 0.00055 |
| Other open experiment | None |
| Reservation before dispatch | USD reserved 0, USD hold 0 |

The locked M47 experiment was not reused. No question experiment was approved.

## 6. Live request details

**PASS** for a single dispatch. **FAIL** as a useful summary.

“Generate AI Summary” was clicked once. The button changed to “Generating summary…”. The server action finished in 5.1 seconds. It was not clicked again.

| Field | Value |
| --- | --- |
| Request ID | `4852aa22-bfb4-49ed-8bbb-a487e6be8f66` |
| Request type | `performance_summary` |
| Dispatch count | 1 of 1 |
| Experiment status | `stopped` |
| Stop reason | `request_failed` |
| Attempt | 1 |
| Latency | 4,464 ms |

## 7. Actual provider outcome

The transport succeeded. The saved interpretation did not.

| Field | Value |
| --- | --- |
| Transport outcome | `accepted` |
| HTTP response received | true |
| HTTP status | 200 |
| Provider request ID | `req_25ff31af834f4138ad966c1e823e8875` |
| Usage validated | true |
| Delivery state | null |
| Transport stage | null |
| TLS diagnostic | None. No `mia_transport_diagnostic` line was written. |
| Input tokens | 417 |
| Cached input tokens | 0 |
| Output tokens | 139 |
| Estimated reservation | USD 0.00055 |
| Actual cost | USD `0.00011120000000000000` |
| Billing status | `reported` |
| Usage outcome | `refused` |
| Request state | `refused` |
| Failure category | null |

The parser accepted a completed provider payload and priced usage, then classified the structured body as invalid. Invalid output is discarded before it is stored. The application wrote the existing validation sentence and did not keep the model body.

## 8. Summary content and quality assessment

**FAIL.**

Stored text, 62 bytes:

> That response could not be checked against the saved evidence.

After reload, the signed-in page shows “Summary refusal” and the same sentence. That is the validation result, not an interpretation of Harbor.

The required observations were not saved: total spend and clicks, the 60/40 spend split, the click difference, and the limit that conversions and revenue are absent. The stored sentence also does not claim ROI, ROAS, profitability, revenue performance, conversion performance, cost efficiency, causation, or an external benchmark. Those claims are absent because the model text was not retained, not because a reviewed summary passed the quality bar.

The quality check was not weakened or bypassed. No summary text was inserted by hand.

## 9. Persistence and reload verification

**PASS** for the refusal record. **FAIL** for a useful summary.

Reload of `http://localhost:3000/evidence/80567983-9cd9-4716-b4e1-454985f19d74` as `the signed-in owner` showed the same owner, the Harbor totals, and “That response could not be checked against the saved evidence.” The database row matches that sentence.

## 10. Token usage and exact cost

**PASS.** The recorded cost matches the published rates.

- Input: `417 * 0.10 / 1,000,000 = 0.0000417`
- Output: `139 * 0.50 / 1,000,000 = 0.0000695`
- Actual: `0.0001112`

USD spent moved from `0.000627200000000000000000` to `0.000738400000000000000000`. The difference is `0.0001112`. PHP spent stayed `0.04415488000000000000`.

## 11. Reservation reconciliation

**PASS.** No manual release was required. Billing was `reported`, so this was not an unknown or ambiguous reservation.

| Point | USD reserved | USD hold | Open holds | Unreconciled unknown |
| --- | ---: | ---: | ---: | ---: |
| Before dispatch | 0 | 0 | 0 | 0 |
| After the request | 0 | 0 | 0 | 0 |

Processing usage is 0. Reconciliation rows remain 5. The signed-in Reservations page says “No eligible reservation is waiting for reconciliation.” All reservations and holds are zero.

## 12. Automated test results

| Check | Result |
| --- | --- |
| `npm test` | **PASS.** 310 tests, 309 pass, 0 fail, 1 skipped |
| Skipped test | Role-transition unit test, not executed there. It says to run `npm run test:role-transition`. |
| `npm run test:role-transition` | **PASS.** 6 pass, 0 fail |
| `npm run test:persistence` | **PASS.** 1 pass |
| `npm run test:reservation-release` | **PASS.** 1 pass |
| `npm run test:delivery-state` | **PASS.** 1 pass |
| `npm run test:experiment-guardrail` | **PASS.** 9 pass |
| Summary, upload, TLS, and reservation unit tests | Included in `npm test`. **PASS** |
| `npm run lint` | **PASS** |
| `npx tsc --noEmit` | **PASS** after a type-only annotation in `local-trust-fixture.test.ts`. The first run failed on `getCACertificates` and `Error.code`, which Node 24 provides and the installed type package does not name. The assertions were not changed. The fixture test was run again: 1 pass. |
| Isolated `next build` | **PASS.** Next.js 16.4.6, compiled, TypeScript finished, 23 static pages. Dist directory `.next-m51-verify` was removed. `tsconfig.json` and `next-env.d.ts` were restored to their pre-build contents. |

`MODULE_TYPELESS_PACKAGE_JSON` warnings were printed. They are not test failures. `"type": "module"` was not added.

## 13. Remaining blockers

The provider call itself is no longer blocked by TLS. The product blocker is semantic validation.

- The model body was not stored, so the exact missing fields cannot be quoted.
- The experiment is stopped at its one allowed dispatch.
- This authorization does not allow another Summary request.
- Ask MIA was not run.

No database migration, deployment, historical rewrite, or Git commit was made.

## 14. M52 readiness

**NOT READY.**

M51 did not produce a useful, evidence-grounded summary. A comparative Ask MIA question was not approved and was not sent. M52 needs a separate authorization. It should not start from this failed Summary, and this request must not be repeated under the M51 limit.
