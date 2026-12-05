# Requirements traceability: Campaign Evidence Explainer

Authority for a product decision is `docs/submission/owner-decision-register.md`, version 1.3. The specification states the approved behavior. This matrix records how the current repository and the local demonstration relate to that behavior. A stronger status is not used when the evidence is narrower.

Statuses:

- **IMPLEMENTED AND BROWSER-VERIFIED** — the local signed-in demonstration showed it. See `docs/submission/local-demonstration-closeout.md` and `docs/submission/evidence/index.md`.
- **IMPLEMENTED AND AUTOMATED-TEST-VERIFIED** — unit tests cover it. The browser demonstration did not exercise that case.
- **DOCUMENTED BUT NOT DEMONSTRATED** — specified, without a test or browser result recorded here.
- **APPROVED BUT NOT IMPLEMENTED** — the register approves it and the Monday path does not complete it.
- **DEFERRED** — explicitly later than the Monday MVP.
- **OPEN OWNER DECISION** — still pending in the register.
- **KNOWN GAP** — approved text and the current implementation differ.

## CSV and validation

| ID | Requirement | Source | Implementation | Test or demonstration | Status |
| --- | --- | --- | --- | --- | --- |
| C1, C11 | Accept only real `YYYY-MM-DD` dates | Register C1, C11; `spec.md` §3 | `src/server/evidence/parse-campaign-csv.ts` | `evidence.test.ts`: “accepts a leap day and rejects impossible dates”. Browser: `mediaiq-demo-05-invalid-csv.png` rejected `2024-13-40` and the closeout records that nothing was stored. | IMPLEMENTED AND BROWSER-VERIFIED |
| C2 | Campaign and channel trim, case-sensitive grouping, 200-character maximum | Register C2 | `src/server/evidence/types.ts` (`MAX_LABEL_LENGTH`); parser and `calculate-evidence.ts` | `evidence.test.ts`: “keeps campaign and channel text case-sensitive”; “keeps Spring and spring as distinct campaigns”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| C3 | Counts are non-negative integers | Register C3 | `parse-campaign-csv.ts` | `evidence.test.ts`: “rejects decimal and negative counts”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| C4, C12 | Money is a non-negative dot-decimal and sums are exact | Register C4, C12 | `src/server/evidence/decimal.ts`; `calculate-evidence.ts` | `evidence.test.ts`: “adds 10.10 and 0.20 as 10.30”; “sums unequal spend scales through the file total”. Browser: `$10.125 USD`, `$10.30 USD`, `$20.425 USD` in screenshots 03, 04, and 06. | IMPLEMENTED AND BROWSER-VERIFIED |
| C5 | Ignore empty rows; reject a missing required or supplied-optional value | Register C5 | `parse-campaign-csv.ts` | `evidence.test.ts`: “rejects missing required and optional values”; “rejects a blank revenue cell”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| C6 | Currency column, or one selected code when the column is absent. Never infer or convert. | Register C6; `spec.md` §5 | `parse-campaign-csv.ts`; `src/components/evidence/upload-form.tsx` | `evidence.test.ts`: “reads currency from the column…”; “applies an upload currency only when the column is absent”. Browser: the first submit without a currency was rejected; USD then saved the file. Screenshot 02. | IMPLEMENTED AND BROWSER-VERIFIED for the missing-column path. Column path is IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. |
| C6 | Do not combine spend or revenue across currencies | Register C6 | `calculate-evidence.ts` | `evidence.test.ts`: “keeps each currency separate”; “keeps file counts exact across currencies”. The demonstration file had one currency. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| C7 | Aggregate repeated date, campaign, and channel rows | Register C7 | `calculate-evidence.ts` | `evidence.test.ts`: “sums integers, channels, campaigns, and the exact decimal total”. The demonstration file had no repeated key. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| C8, C11 | Reject unknown headers and duplicate normalized headers | Register C8, C11 | `parse-campaign-csv.ts` | `evidence.test.ts`: “rejects unknown, duplicate, and missing headers”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| C9 | Campaign totals beside channel totals | Register C9 | `calculate-evidence.ts`; `src/components/evidence/performance-panels.ts` | `evidence.test.ts` calculation cases. Browser: screenshots 04 and 06. | IMPLEMENTED AND BROWSER-VERIFIED |
| C10 | Provisional limits of 1 MiB and 2,000 data rows | Register C10 | `MAX_CSV_BYTES`, `MAX_DATA_ROWS` in `types.ts` | `evidence.test.ts`: “rejects files over the provisional size and row limits”. Vercel’s request limit is not confirmed. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. Hosted request-size check is OPEN. |
| C11 | UTF-8, leading BOM, quoted fields, no transcoding | Register C11; `spec.md` §3 | `parse-campaign-csv.ts` | `evidence.test.ts`: “accepts a leading UTF-8 BOM”; “rejects invalid UTF-8”; “accepts a quoted comma”; “rejects unclosed quotes and the wrong field count”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| — | Whole-file rejection stores nothing and does not call a model | Register §7; `spec.md` §3 | `src/server/evidence/actions.ts` returns before insert on parser failure | `evidence.test.ts`: “returns no source text when a later row makes the file invalid”. Browser: invalid date, evidence count unchanged in the closeout. | IMPLEMENTED AND BROWSER-VERIFIED |

## Evidence calculation and display

| ID | Requirement | Source | Implementation | Test or demonstration | Status |
| --- | --- | --- | --- | --- | --- |
| — | The application is the only calculator | `spec.md` §5; `architecture.md` | `calculate-evidence.ts` | `evidence.test.ts` calculation cases. Display tests do not recompute stored rates into a rounded scale. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| — | Omit a zero-denominator rate. Do not show it as zero. | Register, deferred rate note; `spec.md` §5 | `decimal.ts` `rateFromCounts` | `evidence.test.ts`: “calculates exact rates and omits a zero denominator or an inexact rate”. Browser: Social click-through rate in screenshots 04 and 06. | IMPLEMENTED AND BROWSER-VERIFIED |
| — | Omit a rate that is not exact. No rounding scale. | Register, deferred rate note | `decimal.ts` | Same calculation test. Browser: “Omitted because the rate is not an exact decimal.” Screenshots 03 and 04. | IMPLEMENTED AND BROWSER-VERIFIED |
| — | Guided and Advanced show the same figures | `spec.md` §1; `prd.md` | `performance-panels.ts`; `src/components/shell/view-mode-toggle.tsx` | `performance-panels.test.ts`: “gives Guided and Advanced the same metric values”. Browser: screenshots 03, 04, and 06. | IMPLEMENTED AND BROWSER-VERIFIED |

## Authentication and ownership

| ID | Requirement | Source | Implementation | Test or demonstration | Status |
| --- | --- | --- | --- | --- | --- |
| — | Confirmed email, verified TOTP, and AAL2 before protected pages | Register §7; `spec.md` §2 and §12 | `src/server/auth/policy.ts`; `src/proxy.ts`; `src/server/auth/actions.ts` | `policy.test.ts`: anonymous, AAL1, missing TOTP, and AAL2 cases. Browser: the demonstration account reached protected pages after confirmation and TOTP. Screenshot 01 does not display the AAL claim. The closeout records the session check. No confirmation-link screenshot is included because those links carry tokens. | IMPLEMENTED AND BROWSER-VERIFIED, with that screenshot limit |
| — | Owner-scoped list, read, and write | Register §7; `spec.md` §4 | `src/server/evidence/service.ts`; `actions.ts`; `private.insert_campaign_evidence` and `private.read_campaign_evidence` in `supabase/migrations/20261121231500_campaign_evidence_private.sql` | `service.test.ts` and `actions.test.ts` reject another owner. Browser: the demonstration library listed only that account’s file while another evidence row existed. Screenshot 08. | IMPLEMENTED AND BROWSER-VERIFIED for the library. Cross-account not-found is IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. |
| D1 | Store decoded CSV text and the calculated summary. No second normalized copy. No Supabase Storage. | Register D1 | `private.campaign_evidence` in the evidence migration; `insertEvidence` in `service.ts` | `service.test.ts` checks the insert arguments and that reads do not return source text to the page model. The closeout records that the stored source began with the CSV header before deletion. | IMPLEMENTED AND BROWSER-VERIFIED for storage and later removal. The page does not display the raw CSV. |

## MIA

| ID | Requirement | Source | Implementation | Test or demonstration | Status |
| --- | --- | --- | --- | --- | --- |
| M1 | The server renders numbers from stored evidence. Model amounts are ignored. | Register M1; `spec.md` §6 | `src/server/mia/engine.ts` | `engine.test.ts`: “resolves saved facts and ignores a model-supplied amount”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| M2 | Comparisons require two resolved references, matching units, and a true relation | Register M2 | `engine.ts` | `engine.test.ts`: “checks comparisons against the same displayed values”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED |
| M3 | Monday MVP does not display recommendations | Register M3 | `engine.ts` refusal sentence | `mia.test.ts` matches the refusal sentence. Browser: screenshot 07. | IMPLEMENTED AND BROWSER-VERIFIED as a refusal. Recommendation display is DEFERRED. |
| M4 | Latest validated question and server-rendered answer only | Register M4 | `provider.ts` `inputText`; `service.ts` `validatedFollowUp` | `provider.test.ts`: “MIA follow-up context”. Browser: a local refusal was stored as the latest exchange and a later pending question did not replace it. No live follow-up was dispatched. | Packet attachment is IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. A live follow-up is DOCUMENTED BUT NOT DEMONSTRATED. |
| M5 | Refuse an unavailable metric, unsupported period, mixed currency, or external benchmark, and keep the evidence visible | Register M5 | `src/server/mia/selection.ts`; `engine.ts` | `selection.test.ts` refusal cases; `engine.test.ts`: “refuses a cause, a recommendation, and an external benchmark”. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. The browser refusal was the recommendation sentence, not every M5 reason. |
| — | Do not send the CSV to the model | Register §7; `spec.md` §11 | `provider.ts` `evidenceText` uses the summary packet. `service.ts` returns before dispatch when `miaProviderClient()` is null. | `engine.test.ts`: “builds a packet from the saved summary and leaves source text out”. Browser: no provider call was made. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. The browser showed the pending state, not a captured outbound packet. |
| — | Supported question with no provider key stays pending | Implementation of the unavailable-provider rule | `service.ts`; `performance-panels.ts` | Browser: screenshot 06. | IMPLEMENTED AND BROWSER-VERIFIED. This is not an AI answer. |
| — | Quality notes in the model packet | `spec.md` §2 step 5; `architecture.md` | UI omission text in `performance-panels.ts`. `evidenceText` has no quality-notes block. | Inspected in source. Not closed in this documentation phase. | KNOWN GAP |

## Retention and deletion

| ID | Requirement | Source | Implementation | Test or demonstration | Status |
| --- | --- | --- | --- | --- | --- |
| D2 | Keep the record until the owner deletes it | Register D2 | No expiry job in the evidence path | The demonstration record remained until the confirmed delete. | IMPLEMENTED AND BROWSER-VERIFIED for the absence of automatic expiry in that session. |
| D3, D5 | One transaction removes source text, summary, and latest exchange. Success only after the database confirms. Label `Delete evidence`. Confirmation text is exact. | Register D3, D5; `spec.md` §4 | `src/components/evidence/delete-evidence.tsx`; `deleteEvidence` in `service.ts`; `private.delete_campaign_evidence` | `evidence-ui.test.ts`: “sends the approved confirmation”. `service.test.ts`: “returns true only when delete confirms the requested id”. Browser: screenshots 09, 10, and 11. The closeout records the row’s absence afterward. | IMPLEMENTED AND BROWSER-VERIFIED for the success path. The failed-transaction path is IMPLEMENTED AND AUTOMATED-TEST-VERIFIED. |
| D4 | Do not change the authentication audit for this deletion | Register D4 | `delete_campaign_evidence` deletes the evidence row and does not insert an audit event | The closeout records 38 audit events before and after deletion. | IMPLEMENTED AND BROWSER-VERIFIED |
| — | Preserve unrelated evidence, users, and provider approval | Demonstration constraint | Owner filter on delete | Closeout: original evidence fingerprint unchanged, four users, one unchanged approval row. | IMPLEMENTED AND BROWSER-VERIFIED |

## Security claims

| Claim | Source | Evidence | Status |
| --- | --- | --- | --- |
| Evidence RLS is enabled and forced | `architecture.md`; migration `20261121231500_campaign_evidence_private.sql` | `enable row level security` and `force row level security` on `private.campaign_evidence`. | IMPLEMENTED AND AUTOMATED-TEST-VERIFIED by migration source. Not a production approval. |
| Evidence functions are `SECURITY DEFINER` and filter `p_owner_id` | Evidence migration | `insert_campaign_evidence`, `read_campaign_evidence`, `delete_campaign_evidence`. They do not authenticate the caller. | IMPLEMENTED. Caller authentication is an OPEN production decision. The application passes the session user id. |
| Foundation RLS is enabled and not forced | `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md` | Baseline finding. | OPEN. Not changed by this package. |
| Migrator retains `ADMIN` | Same baseline | Baseline finding. | OPEN. |
| Reservation reader and counter had `BYPASSRLS` | November baseline | `20261206013000` removes it on a fresh install. | CLOSED IN THE REPOSITORY. Not applied to hosted Supabase. |
| Production deployment | Register O1, P3, P4 | No hosted project and no live URL are claimed. | NOT DEMONSTRATED. |

## Not in this MVP

Displayed recommendations, budget optimization, forecasting, external benchmarks, live connectors, Excel, the AI Media Planner, audience, commercial, and cross-media intelligence, billing, and the post-Pro portfolio are **DEFERRED** or outside the assignment. The unconnected screens state that their data is not connected. `idea-validation.md` §5 records that.
