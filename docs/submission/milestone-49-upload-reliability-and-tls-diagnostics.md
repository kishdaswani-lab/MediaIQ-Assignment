# Milestone 49: Upload Reliability and Provider TLS Diagnostics

This milestone is local engineering. It makes one upload form unable to submit the same file again after success, and it keeps the safe TLS error name and code available for investigation. It does not send a provider request, change TLS verification, change the database, or delete evidence.

## 1. Objective and scope

Implemented and tested:

- A per-form upload state machine with a synchronous guard.
- A completed success state that identifies the created evidence and opens it.
- A known-failure retry, and a block after an unconfirmed result.
- Safe extraction of the top-level error name and code and the first nested cause name and code.
- A server diagnostic line that contains only those identifiers, the existing classification, the transport stage, and the delivery state.
- Local classification tests. No live TLS connection and no provider endpoint.

Verified read-only:

- Both Harbor evidence rows, the unsent duplicate request, the M47 lock, the budget, and migration history.
- The signed-in Delete evidence control is present in the application and was not used.

Proposed, not implemented:

- Four nullable diagnostic columns. Persistence needs a migration, so M49 does not add them.

Not done: no provider call, no experiment, no retry, no schema change, no deletion, no budget change, no commit, and no change to TLS verification.

## 2. Upload state-machine findings

The upload page renders `CampaignUploadForm`. Submission calls `uploadEvidenceAction` through `submitUpload`. There is no separate upload API.

The previous form stored `pending` and a lock ref. Both were cleared in `finally` after every result, including success. The selected file stayed in place, and the button became enabled again. The success message rendered after the button.

The new form keeps one gate per component instance. The phases are `idle`, `uploading`, `success`, `error`, and `unconfirmed`.

| Phase | Submit | What the user sees |
| --- | --- | --- |
| `idle` | Allowed when a file is selected | File picker, currency field, and Upload evidence |
| `uploading` | Rejected | Status text, and the button is disabled and marked busy |
| `success` | Rejected | The evidence id is the link target, with “Open this evidence”. The file and the upload button are removed. The page then navigates to `/evidence/{id}` |
| `error` | Allowed as a deliberate retry | The server or client message stays visible. The file remains so the user can correct it |
| `unconfirmed` | Rejected | The confirmation warning and a link to the evidence library. The upload button is removed |

`begin()` updates the gate before any `await`. A second call while the phase is `uploading`, `success`, or `unconfirmed` returns false and does not call the action. An unknown thrown result becomes `unconfirmed`, so a retry cannot create a second row when the first result is ambiguous. A validation result, including `currency_required`, stays `error` because that path returns before evidence is inserted.

The current product stayed on `/upload` after success. M49 keeps that success view and then navigates to the new evidence page. The link remains if navigation has not finished. The form does not use `useEffect`.

A browser check of `http://localhost:3000/upload`, signed in as the existing owner, showed the idle form with Upload evidence disabled and no file selected. No file was submitted, because a real upload would create another evidence row.

## 3. Duplicate-submit root cause

The two Harbor rows are not one overlapping in-flight request. They are two completed submissions of the same selected file.

| Evidence | Created | Role |
| --- | --- | --- |
| `68769d71-4181-4dc1-8ccc-ed6bcafaf53c` | 2026-12-11 14:08:52.793967+00 | First upload. This is the duplicate |
| `df693ac8-6daf-48ff-ac21-32afa64eb353` | 2026-12-11 14:09:40.688817+00 | Second upload. This is the primary evidence used for the M47 Summary |

The server actions completed in 445ms and 152ms. The gap between the rows is about 48 seconds. After the first success, the form cleared its lock, left the file selected, and enabled Upload evidence again. A later click created the second row. The duplicate request `54c4344f-68ac-45f9-8acf-934bb021e860` is the summary initialization for the first row. It was never dispatched.

No database uniqueness rule was added. The duplicate is a form-state gap, and the form now closes that gap for one form instance. A fresh visit to `/upload` can still save another file on purpose.

## 4. Code changes

Implemented in:

- `src/components/evidence/contracts.ts`: `beginUpload`, `finishUpload`, and `createUploadGate`.
- `src/components/evidence/upload-form.tsx`: the form uses that gate.
- `src/components/evidence/evidence-ui.test.ts`: rapid submit, success, retry, and unconfirmed tests.
- `src/server/mia/provider.ts`: safe identifier extraction, `TransportDiagnostic`, and one diagnostic line.
- `src/server/mia/transport-classification.test.ts`: preservation, nesting, cycles, and the diagnostic line.

`classifyTransportFailure` still returns the same delivery state, stage, and failure category. The diagnostic object is not copied onto the provider result, so it is not stored in `failure_category` and is not sent to the browser. `recordDispatch`, reservation release, cost accounting, and the experiment lock are unchanged.

The diagnostic line is written with `process.stderr.write` only when `NODE_TEST_CONTEXT` is unset. The line is `transportDiagnosticLine`, whose keys are `event`, `errorName`, `errorCode`, `causeName`, `causeCode`, `failureCategory`, `stage`, and `delivery`. A value is kept only when it matches `^[A-Za-z][A-Za-z0-9_]{0,80}$`. Messages, stacks, headers, and keys do not match that pattern and are dropped. The walk stops at five objects and records objects it has already seen, so a cycle cannot loop.

## 5. Rapid double-submit test evidence

`createUploadGate` is the same gate the form uses. The test starts one submit, holds the action open, and calls `begin()` again before the promise resolves. The second call is rejected. The action runs once. After the result is success, another `begin()` is rejected. The success snapshot contains evidence id `11111111-1111-4111-8111-111111111111`.

The form source navigates with `router.push` to `/evidence/{id}`, shows “Open this evidence”, clears the selected file, and resets the file input. A validation failure allows a second call. An `unconfirmed` result and a thrown action do not. The thrown message `socket closed` is not present in the machine state.

## 6. TLS error preservation findings

The M47 failure remains `provider_not_sent_tls_trust`, `not_sent`, and `tls`. Its exact OpenSSL code was not stored and cannot be recovered from the server log. The new diagnostic applies to a future failure. It does not reconstruct request `379314f5-710c-43f4-99b8-e91a627e923d`.

Classification already walked `code`, `name`, and `cause` for at most five objects. It then discarded the winning code. M49 keeps the safe values from that same walk:

- depth 0 supplies `errorName` and `errorCode`
- the first later frame with a safe name supplies `causeName`
- the first later frame with a safe code supplies `causeCode`

A trust code nested under `cause.cause` is still the cause code. A code deeper than five frames is not read, and the result stays `possibly_sent` / `provider_delivery_unknown`, as before.

## 7. Safe diagnostic fields

| Field | Where it lives now | User visible |
| --- | --- | --- |
| `errorName`, `errorCode`, `causeName`, `causeCode` | Classification result and the stderr diagnostic line | No |
| `failureCategory` | Existing request field and the diagnostic line | Yes, through the existing failure sentence |
| `stage`, `delivery` | Existing usage fields and the diagnostic line | Delivery state already drives the existing sentence |

The failure sentence does not receive the raw code. `explainMiaFailure` returns an unmatched category string when the category is not lowercase words and digits. An OpenSSL code would therefore be shown if it were stored in `failure_category`. M49 does not put it there.

The diagnostic line test captured stderr for one thrown fetch. The line contained `mia_transport_diagnostic` and `UNABLE_TO_VERIFY_LEAF_SIGNATURE`. It did not contain the message `secret chain` or the test key. The provider result JSON did not contain the code. The fetch ran once.

## 8. Classification behavior

Delivery rules are unchanged.

| Condition | Category | Delivery | Stage |
| --- | --- | --- | --- |
| `CERT_HAS_EXPIRED` | `provider_not_sent_tls_expired` | `not_sent` | `tls` |
| `ERR_TLS_CERT_ALTNAME_INVALID` | `provider_not_sent_tls_hostname` | `not_sent` | `tls` |
| `ERR_TLS_HANDSHAKE_TIMEOUT` | `provider_not_sent_tls_handshake` | `not_sent` | `tls` |
| `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `CERT_SIGNATURE_FAILURE`, `UNABLE_TO_GET_ISSUER_CERT`, `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` | `provider_not_sent_tls_trust` | `not_sent` | `tls` |
| `ERR_SSL_UNSUPPORTED_PROTOCOL`, `ERR_SSL_VERSION_TOO_LOW`, `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`, `WRONG_VERSION_NUMBER` | `provider_not_sent_tls_protocol` | `not_sent` | `tls` |
| A TLS code containing `PROXY` | `provider_not_sent_tls_proxy` | `not_sent` | `tls` |
| Another `ERR_TLS` or `CERT_` code | `provider_not_sent_tls` | `not_sent` | `tls` |
| `ENOTFOUND`, `EAI_AGAIN`, `ENODATA` | `provider_not_sent_dns` | `not_sent` | `dns` |
| `ECONNREFUSED` | `provider_not_sent_refused` | `not_sent` | `connection_refused` |
| `UND_ERR_CONNECT_TIMEOUT` | `provider_not_sent_connect_timeout` | `not_sent` | `connection_timeout` |
| `ECONNRESET`, `EPIPE`, `ECONNABORTED`, `UND_ERR_SOCKET` | `provider_delivery_unknown_reset` | `possibly_sent` | `connection_reset` |
| `UND_ERR_HEADERS_TIMEOUT`, `UND_ERR_BODY_TIMEOUT`, `AbortError` | `provider_delivery_unknown_timeout` | `possibly_sent` | `response_timeout` |
| `EPROTO`, a missing code, a non-error value, or a code beyond five causes | `provider_delivery_unknown` | `possibly_sent` | `unknown` |

The original safe code is on the diagnostic even when the delivery state is `possibly_sent`. `EPROTO` is an example: the category stays ambiguous, and `causeCode` is `EPROTO`. No classification path retries the fetch.

## 9. Persistence limitations

Existing columns cannot store the raw code safely.

- `failure_category` is free text and is user-visible. An uppercase code would be shown.
- `delivery_state` allows `not_sent`, `possibly_sent`, `response_received`, `completed`, and `failed_with_known_outcome`.
- `transport_stage` allows the stage names already used above, not an OpenSSL code.
- `transport_outcome` allows `network`, `http_rejected`, `malformed_response`, `timeout`, and `accepted`.

No migration was applied. The safe code is preserved in the process diagnostic line for a future failure. It is not in the database.

Proposed migration, for a later owner decision:

Add four nullable text columns on `private.mia_usage`: `transport_error_name`, `transport_error_code`, `transport_cause_name`, and `transport_cause_code`. Each value is null or matches `^[A-Za-z][A-Za-z0-9_]{0,80}$`. The server writes them only from `TransportDiagnostic`. They are not selected into the evidence page and are not passed to `explainMiaFailure`. Historical rows stay null, because the M45 and M47 codes were never captured.

## 10. Duplicate evidence inventory

Read on local database `postgres` through the existing `supabase_db_MediaIQ` container. The statements were selects. No row was updated or deleted.

Both rows belong to owner `the signed-in owner`.

| Check | Duplicate `68769d71-4181-4dc1-8ccc-ed6bcafaf53c` | Primary `df693ac8-6daf-48ff-ac21-32afa64eb353` |
| --- | --- | --- |
| Bytes | 142 | 142 |
| MD5 | `6b0666e6cf108e3520ec05b4a9e32680` | `6b0666e6cf108e3520ec05b4a9e32680` |
| SHA-256 | `1fa616e126986498a41522da1183f15cead7e3c83c7348df8db043b4f00a0554` | `1fa616e126986498a41522da1183f15cead7e3c83c7348df8db043b4f00a0554` |
| Parser / calculation | `monday-csv-1` / `campaign-descriptive-1` | same |
| Latest question and answer | absent | absent |
| Request | `54c4344f-68ac-45f9-8acf-934bb021e860`, `performance_summary`, `validating`, no failure category, no rendered text | `379314f5-710c-43f4-99b8-e91a627e923d`, `failed`, `provider_not_sent_tls_trust` |
| Usage | 0 | 1 row, attempt 1, `not_sent`, `tls`, `network`, no HTTP response, no provider request id, no actual cost, billing `unknown` |
| Experiment | 0 | `6e5a13a9-078f-4697-b6f5-c70f92779dfe`, purpose `summary`, locked, dispatch 1 of 1, USD cap `0.00055`, stop `unknown_usage` |
| Reservation or hold | none | released once; no open hold |

`private.mia_request.evidence_id` references `private.campaign_evidence` with delete action `c` (cascade). `private.mia_experiment` has no foreign key to evidence. Deleting the duplicate through the owner function would remove that evidence row and cascade the validating request. It would not remove an experiment, a usage row, or a budget amount, because none exist for that evidence.

## 11. Owner-facing deletion instructions

The duplicate was not deleted. The signed-in Delete evidence action is available on an evidence page the owner can open. It is safe for the duplicate: the owner function deletes only that owner’s row, the only dependent row is the unsent validating request, and the cascade removes that request. Spend, the primary evidence, and the locked M47 experiment are separate.

When the owner chooses to remove it:

1. Sign in at `http://localhost:3000` as `the signed-in owner`.
2. Open `http://localhost:3000/evidence/68769d71-4181-4dc1-8ccc-ed6bcafaf53c`.
3. Confirm this is the earlier file, created 2026-12-11 14:08:52 UTC. It has the same Harbor totals as the other file and does not have the failed Summary experiment.
4. Leave `http://localhost:3000/evidence/df693ac8-6daf-48ff-ac21-32afa64eb353` in place. That later file, created 2026-12-11 14:09:40 UTC, holds the locked Summary experiment and the not-sent usage row.
5. Choose Delete evidence.
6. Confirm with the exact sentence `Delete this evidence permanently? This cannot be undone.`
7. The screen also says the stored source text, calculated summary, and latest validated exchange are removed together. For this duplicate, the database additionally cascades the unsent validating request. There is no saved exchange.

Do not delete the primary evidence. Its experiment row would remain, because experiments do not reference evidence with a foreign key, and its usage row records the not-sent outcome.

## 12. Regression and accounting checks

Verified after the code change, by select:

- Migration history is 35. The maximum version is `20261210200000`.
- Both Harbor rows still have 142 bytes and the checksums above.
- Request `54c4344f-68ac-45f9-8acf-934bb021e860` is still `validating` and has no usage.
- Experiment `6e5a13a9-078f-4697-b6f5-c70f92779dfe` is locked at dispatch 1, purpose `summary`, stop `unknown_usage`.
- Request `379314f5-710c-43f4-99b8-e91a627e923d` is `failed`, `provider_not_sent_tls_trust`, delivery `not_sent`, stage `tls`.
- Reconciliation for that request is one row: PHP released `0.03872`, USD released `0.00055`, reason `owner_authorized_unknown_billing_release`.
- Total reconciliation rows: 5.
- Budget: PHP spent `0.04415488000000000000`, USD spent `0.000627200000000000000000`, PHP reserved `0.00000000000000000000`, USD reserved `0.00000000000000000000`, PHP hold `0`, USD hold `0`.

Historical experiments:

| Id | Evidence | Status | Dispatches | Stop |
| --- | --- | --- | --- | --- |
| `a39e0001-39e0-49e0-89e0-000000000039` | `287359bb-62c6-445b-af8b-4e0c0e6e9301` | stopped | 3 of 3 | `request_failed` |
| `8231bbf4-635d-4da7-9cca-76ad220fce35` | `d95a1de7-308d-41cc-a64d-be4de6532622` | completed | 1 of 1 | `dispatch_limit` |
| `c43a0001-43a1-443a-83a1-c43a000143a1` | `d95a1de7-308d-41cc-a64d-be4de6532622` | locked | 1 of 1 | `unknown_usage` |
| `6a138a66-09a6-4d24-9042-4e809e693ee0` | `817ea33e-bb2a-4469-a16d-6c334c00d932` | locked | 1 of 1 | `unknown_usage` |

M42 request `ed94de84-9dd0-49b9-81fa-1890adf44174` is still `completed`. M45 request `8c005825-fb02-4748-b141-79ce86f42c1f` is still `failed`, `provider_not_sent_tls`, delivery `not_sent`, stage `tls`. No provider request was sent while these rows were read.

## 13. Full test results

| Check | Result |
| --- | --- |
| `npm test` | 309 tests, 308 passed, 1 skipped, 0 failed |
| Skipped unit case | `restores the schema owner only when the runner follows reset role` is not executed inside `npm test`. It says to run `npm run test:role-transition` |
| `npm run test:role-transition` | 6 passed, 0 failed |
| `npm run test:persistence` | 1 passed, 0 failed |
| `npm run test:reservation-release` | 1 passed, 0 failed |
| `npm run test:delivery-state` | 1 passed, 0 failed |
| `npm run test:experiment-guardrail` | 9 passed, 0 failed |
| Upload interaction tests | Passed inside `npm test` (`evidence-ui.test.ts`) |
| TLS classification tests | Passed inside `npm test` (`transport-classification.test.ts`) |
| `npm run lint` | Passed |
| `npx tsc --noEmit` | Passed |
| Isolated `next build` | Passed, Next.js 16.4.6, output directory `.next-m49-verify` |

The isolated build rewrote `tsconfig.json` include paths to that directory. Those paths were restored to `.next/types` and `.next/dev/types`. `next-env.d.ts` still imports `./.next/types/routes.d.ts` and `./.next/types/root-params.d.ts`. The `.next-m49-verify` directory was removed. `MEDIAIQ_NEXT_DIST_DIR` was not left set.

No test assertion was removed. The existing provider-source check still rejects `console.` in `provider.ts`. The diagnostic line uses `process.stderr.write` of the safe JSON only.

## 14. Remaining TLS root-cause uncertainty

The M47 trust failure is still unexplained at the certificate level. The stored category proves that one of the six trust codes was present within five cause levels, and that expiry, hostname mismatch, and handshake timeout were not the winning code. The exact code, the certificate chain, and the reason Node’s bundled trust store rejected the peer are unknown.

M49 does not enable the Windows certificate store, does not disable verification, and does not open a connection to the provider. A proxy that presents an untrusted certificate would still classify as trust, so interception is neither confirmed nor ruled out. The next real failure can record the safe code on stderr. That line does not exist for the failure that already happened.

## 15. Future owner decisions

1. Apply the four-column usage migration if the safe code must survive a process restart. Until then, the code exists only in the server diagnostic line for a new failure.
2. Delete duplicate evidence `68769d71-4181-4dc1-8ccc-ed6bcafaf53c` through the signed-in page, using the steps in section 11, or leave it.
3. Authorize a separate non-billable inspection if the trust failure must be identified. That decision is not part of M49. Another live Summary or Ask MIA dispatch is not justified by this milestone.

## Completion

A successful upload from the same form cannot be submitted again. A rapid second `begin()` does not call the server. Success and error states are distinct, and an unconfirmed result blocks retry. Safe TLS names and codes are preserved in memory and in the diagnostic line. Raw messages and secrets are excluded. Delivery state, dispatch count, reservation, and cost behavior are unchanged. The duplicate is accounted for and still present. No provider request was sent, and the working database was not modified.
