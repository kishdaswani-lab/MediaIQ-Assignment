# Milestone 48: Provider Transport Root Cause

This milestone diagnoses the M47 Summary TLS failure and accounts for the duplicate Harbor upload. It does not send a provider request, change TLS verification, change the database, or delete evidence.

## 1. Objective and restrictions

The work stayed inside the local application and the local Node runtime. No HTTP request was sent to the provider. No experiment was created or approved. The failed M47 request was not retried. The provider, model, endpoint, timeout, and token ceilings were not changed. Certificate and hostname verification remain enabled. `NODE_TLS_REJECT_UNAUTHORIZED` was not set. No certificate was installed, and the Windows trust store was not modified. No migration was applied. No reservation, usage row, or historical record was changed. Secrets, cookies, authorization headers, and certificate contents are not recorded here.

## 2. Exact M47 failure evidence

The signed-in Summary dispatch is request `379314f5-710c-43f4-99b8-e91a627e923d` on evidence `df693ac8-6daf-48ff-ac21-32afa64eb353`.

| Field | Stored value |
| --- | --- |
| Failure category | `provider_not_sent_tls_trust` |
| Delivery state | `not_sent` |
| Transport stage | `tls` |
| Transport outcome | `network` |
| HTTP response | none |
| HTTP status | none |
| Provider request id | none |
| Tokens | none |
| Actual cost | none |
| Estimated cost | none |
| Usage validated | false |
| Billing status | `unknown` |
| Outcome | `failed` |
| Attempt | 1 |
| Summary text | none |
| Experiment | `6e5a13a9-078f-4697-b6f5-c70f92779dfe`, locked, dispatch 1, `unknown_usage` |

The reservation was released once. The reconciliation reason is `owner_authorized_unknown_billing_release`, for PHP 0.03872 and USD 0.00055. Spend is unchanged: USD `0.000627200000000000000000` and PHP `0.04415488000000000000`. Reserved amounts and holds are zero.

The development server log records `generateMiaSummaryAction` for this evidence in 550ms, then the later reservation release. It does not record an error name, error code, or cause.

## 3. Provider request path

1. The signed-in evidence page calls `generateMiaSummaryAction` from `Generate AI Summary`.
2. The action uses the signed-in session, reads that owner's evidence, and dispatches the already validated summary request.
3. `executeProviderRequest` calls the global `fetch` against `https://api.openai.com/v1/responses`. The source does not install a custom TLS agent or dispatcher.
4. A thrown fetch error is passed to `classifyTransportFailure`. There is no retry.
5. `transportErrorCodes` reads `code` and `name`, then follows `cause`, for at most five objects. It does not read `message`.
6. `tlsFailureCategory` maps the collected codes to one failure category.
7. The adapter returns `not_sent`, stage `tls`, outcome `network`, no HTTP metadata, and empty usage. Those fields are what the database stored.
8. The evidence page calls `explainMiaFailure`. Every category that starts with `provider_not_sent` renders: "MIA did not send this question. No evidence answer was saved." The raw code is not shown. Reloading the evidence page showed that same sentence.

## 4. Original error preservation

The stored category proves that one of these codes was present on `code` or `name` within five cause levels:

- `UNABLE_TO_VERIFY_LEAF_SIGNATURE`
- `DEPTH_ZERO_SELF_SIGNED_CERT`
- `SELF_SIGNED_CERT_IN_CHAIN`
- `CERT_SIGNATURE_FAILURE`
- `UNABLE_TO_GET_ISSUER_CERT`
- `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`

The winning code is then discarded. It is not a database column and it is not in the server log. The original low-level code for request `379314f5-710c-43f4-99b8-e91a627e923d` is **UNKNOWN**.

Expiry, hostname mismatch, and handshake timeout are checked first. Their categories were not stored, so those codes were not present. Protocol codes and a code containing `PROXY` are checked only after the trust family. They were not the winning classification. A proxy or security product that presents an untrusted or self-signed certificate would still fall in the trust family, so that possibility is not confirmed and is not ruled out.

`provider_not_sent_tls_trust` is a family of six trust conditions, not one verified OpenSSL code.

| Classification | Source condition | Delivery |
| --- | --- | --- |
| `provider_not_sent_tls_expired` | `CERT_HAS_EXPIRED` | `not_sent`, stage `tls` |
| `provider_not_sent_tls_hostname` | `ERR_TLS_CERT_ALTNAME_INVALID` | `not_sent`, stage `tls` |
| `provider_not_sent_tls_handshake` | `ERR_TLS_HANDSHAKE_TIMEOUT` | `not_sent`, stage `tls` |
| `provider_not_sent_tls_trust` | `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `DEPTH_ZERO_SELF_SIGNED_CERT`, `SELF_SIGNED_CERT_IN_CHAIN`, `CERT_SIGNATURE_FAILURE`, `UNABLE_TO_GET_ISSUER_CERT`, or `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` | `not_sent`, stage `tls` |
| `provider_not_sent_tls_protocol` | `ERR_SSL_UNSUPPORTED_PROTOCOL`, `ERR_SSL_VERSION_TOO_LOW`, `ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION`, or `WRONG_VERSION_NUMBER` | `not_sent`, stage `tls` |
| `provider_not_sent_tls_proxy` | a TLS-family code containing `PROXY` | `not_sent`, stage `tls` |
| `provider_not_sent_tls` | another `ERR_TLS*` or `CERT_*` code | `not_sent`, stage `tls` |
| `provider_delivery_unknown` | a code such as `EPROTO`, a missing code, or a trust code nested more than five causes deep | `possibly_sent` |
| `provider_delivery_unknown_reset` | `ECONNRESET`, `EPIPE`, `ECONNABORTED`, or `UND_ERR_SOCKET` | `possibly_sent` |
| `provider_delivery_unknown_timeout` | abort, header timeout, or body timeout | `possibly_sent` |

## 5. Runtime and environment

The application server is the Node process started by `npm run dev` on 10 December 2026. It is still running. The server process is `C:\Program Files\nodejs\node.exe` executing Next.js `start-server.js`. A Turbopack worker is a child of that server. The provider call runs in that Node server. No route sets an Edge runtime. Next.js is 16.4.6. The operating system is Windows 11 Home, version 10.0.26300. The Node binary is v24.21.0 with OpenSSL 3.5.8.

The server command line does not include `--use-system-ca` or `--use-openssl-ca`. The application source does not configure a custom TLS agent, dispatcher, or CA bundle.

This shell does not have `NODE_EXTRA_CA_CERTS`, `NODE_USE_SYSTEM_CA`, `NODE_OPTIONS`, `HTTPS_PROXY`, `HTTP_PROXY`, `ALL_PROXY`, `NO_PROXY`, `SSL_CERT_FILE`, `SSL_CERT_DIR`, or `NODE_TLS_REJECT_UNAUTHORIZED`. WinHTTP is direct. The current user proxy setting is disabled. The server process environment block was not dumped, and `.env.local` was not opened. The Next.js log says `.env.local` is loaded. Milestone 46 recorded that the proxy and CA names above are not present by name in that file. This milestone does not reprint any value from it.

## 6. Trust-store behavior

For this Node binary, with no system-CA flag, `tls.getCACertificates("default")` is the bundled store: 121 certificates. The Windows system store, read locally and compared by certificate fingerprint, has 56 unique certificates. Thirty of those fingerprints are not in the bundled store. Certificate names and contents were not recorded.

Node is therefore not using the Windows trust store unless a process flag or variable turns that on. The running server command does not turn it on. Whether the M47 peer certificate was signed by one of those thirty system-only certificates is **UNKNOWN**. That would require the missing OpenSSL code or a certificate chain, and this milestone did not open a TLS connection.

## 7. Root cause

**UNKNOWN.** The verified fact is a pre-send TLS trust failure in one of the six codes above. Expiry, hostname mismatch, and handshake timeout are ruled out by the stored category. The specific trust code, and whether the peer was an intercepted certificate or an issuer Node does not bundle, was not retained.

## 8. Smallest safe corrective action

No TLS setting was changed. Switching Node to the Windows trust store would be a guess. Disabling verification would be unsafe.

The diagnostic gap is that classification keeps the family and drops the code. Putting that code in the database would require a migration, which this milestone does not authorize. A future owner decision can allow a log or column that stores only the matched safe code, not the error message and not certificate material. That would explain a later failure. It cannot reconstruct request `379314f5-710c-43f4-99b8-e91a627e923d`.

## 9. Tests

`src/server/mia/transport-classification.test.ts` now locks the six trust codes, a nested cause, a code carried on the outer error, a cause nested too deeply to classify, protocol, generic `EPROTO`, and one thrown fetch. That fetch is called once, classified `not_sent` / `provider_not_sent_tls_trust`, and does not copy the error message or the test key.

`npm test`: 307 tests, 306 passed, 1 skipped, 0 failed. The skip is the existing role-transition case that points to its own script.

`npm run lint` passed. `npx tsc --noEmit` passed.

`npm run build` with an isolated output directory passed on Next.js 16.4.6. The build rewrote `tsconfig.json` and `next-env.d.ts` to mention that directory. Both files were restored, and the build directory was removed. No provider request was used.

## 10. Duplicate evidence

Both rows belong to owner `the signed-in owner`. Both are 142 bytes and MD5 `6b0666e6cf108e3520ec05b4a9e32680`, the same identity as the Harbor fixture.

| Record | State |
| --- | --- |
| `df693ac8-6daf-48ff-ac21-32afa64eb353` | primary evidence, one locked Summary experiment, one failed request |
| `68769d71-4181-4dc1-8ccc-ed6bcafaf53c` | duplicate evidence, no experiment, no saved question or answer |
| `54c4344f-68ac-45f9-8acf-934bb021e860` | validating summary request on the duplicate, no failure category, no usage row, no reservation |

`private.mia_request.evidence_id` references `private.campaign_evidence` with `ON DELETE CASCADE`. `private.mia_experiment.evidence_id` has no foreign key. The duplicate has no usage row and no experiment, so the signed-in delete would remove the evidence and, through the cascade, the unsent request. It would not change spend or an open hold.

Nothing was deleted.

The owner-facing steps, when an owner later chooses to remove only the duplicate, are:

1. Sign in as `the signed-in owner` at `http://localhost:3000`.
2. Open `http://localhost:3000/evidence/68769d71-4181-4dc1-8ccc-ed6bcafaf53c`.
3. Choose `Delete evidence`.
4. Confirm with `Delete this evidence permanently? This cannot be undone.`

The screen says the source text, calculated summary, and latest exchange are removed together. The database also cascades the request. Do not use that control on the primary evidence. The primary row has the locked experiment, the failed request, and the usage row that records the not-sent outcome.

## 11. Why the file was uploaded twice

The development log shows two successful `POST /upload` calls. The actions took 445ms and 152ms. The saved timestamps are 14:08:52 UTC and 14:09:40 UTC. The gap is between two completed submits, not one slow request.

The upload form disables the button only while `pending` is true. The submit lock is cleared in `finally` after the action returns. A successful result does not clear the selected file and does not disable the button. The success text and evidence summary are rendered after the button, so they can sit below the visible area. A later click submits the same selected file again and creates a second evidence row. Page load of each new evidence also creates its validating summary request. Only the second evidence was approved and dispatched.

## 12. Data integrity

A read-only check during this milestone found:

- 35 migration versions, maximum `20261210200000`
- both Harbor rows unchanged in owner, size, and MD5
- the M47 experiment still locked at one dispatch with `unknown_usage`
- the M47 request still `provider_not_sent_tls_trust` and delivery `not_sent`
- one reconciliation row for that request
- USD spent `0.000627200000000000000000`, reserved and hold zero
- PHP spent `0.04415488000000000000`, reserved and hold zero

The historical M39, M42, M43, and M45 experiment rows were not modified. This milestone's tests do not connect to the working database, and no database statement here was a mutation.

## 13. Remaining owner decisions

- Whether to delete only the duplicate evidence through the signed-in page.
- Whether a later milestone may record the matched safe TLS code, without the error message or certificate material.
- Whether a later milestone may make one non-billable TLS inspection that records only that code. This milestone does not authorize the connection.
- Whether Node should use the Windows trust store. That is not justified until the missing code shows the peer certificate is trusted by Windows and not by Node's bundle.

## 14. Future live test

Another Summary or Ask MIA request is not justified. The last request did not leave the machine, and the specific trust failure is still unknown. A live request would repeat the failure or, if the environment changed, would spend a new reservation without explaining this one.
