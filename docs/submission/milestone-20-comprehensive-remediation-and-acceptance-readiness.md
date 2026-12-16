# Milestone 20: Comprehensive remediation and acceptance readiness

Date: 8 December 2026.
Repository: `the repository`.
Branch: `main`. HEAD: `0f04d379d52302da09cb17c676013419fc610578`.
The working tree was already dirty from earlier milestones. Nothing was staged, committed, or pushed.
Authority: Owner Decision Register version 1.3, unchanged.
Production remains **NO-GO**.

Academic recommendation: **CONDITIONALLY READY**.

## 1. Executive summary

The local assignment application remains the Campaign Evidence Explainer. This milestone inspected the current code and the local database, then fixed three confirmed defects:

- `next-env.d.ts` pointed at a deleted temporary build directory.
- The authenticator verification page still read `searchParams` outside `<Suspense>`, which is the same Next.js prerender failure previously logged for sign-in.
- The ordinary test command can still skip the live role-transition case. `npm run test:acceptance` and CI now run that case as its own required command.

The reservation HTTP 500 was traced and left unchanged. It is PostgREST’s response to an intentional `P0002`. The application path already returns “The MIA request was not found.” and does not release another owner’s hold.

No live provider call, hosted migration, deployment, account change, or original-data deletion was made.

## 2. Baseline and repository state

Local database, identified before any SQL and used read-only: container `supabase_db_MediaIQ`, database `postgres`, PostgreSQL 17.12, host port **54322**. Ports 54329–54334 were not used. The disposable role-transition database remained on `127.0.0.1:55432` and was removed by the test script.

Preserved data after inspection: 1 evidence row and 5 MIA request rows. Neither belongs to Owner A or Owner B. Those counts were not changed.

| Area | Current state | Evidence | Classification |
| --- | --- | --- | --- |
| Account isolation | Anonymous and AAL1 sessions are redirected. Owner A and Owner B sessions were observed in Milestone 19. | `policy.test.ts`; Milestone 19 browser record | Verified with limitation |
| Evidence ownership | One preserved row. Another signed-in account receives the same not-found screen as a missing row. | Milestone 19 browser check; `evidence-ui.test.ts` | Verified with limitation |
| MIA request ownership | Five preserved requests belong to another account. Session functions filter by `current_session_owner()`. | Local catalog read; `20261205233000_verified_session_owner.sql` | Verified with limitation |
| Reservation ownership | Cross-owner lookup raises `P0002` before any hold update. The application maps that to not-found. Direct PostgREST can return HTTP 500. | Reconciliation migration; `service.ts`; Milestone 18/19 | Verified with limitation |
| CSV validation | Invalid files are rejected in full by the parser tests. | `evidence.test.ts`, executed in this milestone | Verified |
| Evidence calculations | Exact decimals. Zero-denominator and inexact rates are omitted, not shown as zero. | Evidence and panel tests, executed | Verified |
| Exact decimal handling | Stored and displayed amounts are not rounded by the display tests. | `evidence-ui.test.ts`, executed | Verified |
| MIA response extraction | Message `output_text` only. Reasoning is ignored. Invalid JSON is incomplete. | `response-reliability.test.ts`, executed | Verified |
| MIA input limits | UTF-8 byte length plus 256 against the 3,000-unit ceiling. Not an exact token count. | `provider.ts`; packet tests, executed | Verified |
| MIA failure handling | Save failure, timeout, refusal, and provider failure stay distinct. Provider text is not kept after a failed save. | `provider.test.ts`, executed | Verified |
| Provider authorization | No live call in this milestone. `private.mia_approved_provider` was not given a row. | Milestone 16 remains the only live run | Verified with limitation |
| Evidence deletion | Confirmation copy is unchanged. No original row was deleted. | Deletion tests; row count still 1 | Verified with limitation |
| Automated test coverage | Ordinary suite skips one live database test and says that skip is not a pass. The acceptance command runs it. | This milestone’s test output | Verified with limitation |
| Documentation and traceability | Current spec, architecture, and limitations describe the byte ceiling. Historical milestones were not rewritten. | Those files; this record | Verified with limitation |
| Build and runtime health | Lint, typecheck, and the default production build passed. A browser extension attribute causes a hydration warning that is not application HTML. | This milestone’s commands; dev-server log | Verified with limitation |

## 3. Milestone 19 evidence carried forward

Milestone 19 is not rewritten. It recorded Owner A sign-out, Owner B sign-in as `the second local account`, an empty Owner B library, not-found for another account’s preserved evidence, and Owner B sign-out. That browser evidence still stands. This milestone did not repeat the credentialed session.

## 4. Issue register and decisions

### A. Reservation cross-owner release

Path: the reservations screen calls `reconcileMiaReservationAction`. The server calls `public.reconcile_unknown_reservation` through the database session, not from the browser. The public function is security definer, `search_path` empty, and uses `private.current_session_owner()`. The private function selects the usage row only when `usage.owner_id = p_owner_id`. A miss raises `P0002` with `mia usage attempt was not found` before the hold update. The transaction rolls back.

The application maps `P0002` to `not_found` and the sentence “The MIA request was not found.” It maps `22023` to invalid. It does not say whether another owner has a reservation.

PostgREST turns that unhandled `P0002` into HTTP 500. That is the platform’s generic exception mapping. The supported release path does not use a browser RPC.

No migration was added. Returning a success-shaped row, or changing the SQLSTATE, would either look like a completed call or break the application’s `P0002` mapping. The hold-update statements remain after the not-found exception, so a denied release does not change the hold. `private.mia_hold_count` has no grants. Reservation reader and counter roles do not bypass row-level security.

### B. Test-suite completeness

`npm test` still skips the live role-transition case when `MEDIAIQ_ROLE_TRANSITION_TEST_URL` is unset. The skip text says it is not a pass. Making that case depend on Docker for every unit run would make ordinary development fail without Docker.

`npm run test:role-transition` provisions disposable PostgreSQL 17, runs the case, and removes the container. `npm run test:acceptance` runs the ordinary suite and then that command, and it exits non-zero if either fails. CI now runs `npm run test:role-transition` after `npm test`. A green unit job alone is not the acceptance result.

### C. MIA response extraction

The current adapter reads only `output_text` on `message` items, joins every part and every message, and ignores reasoning. Empty, truncated, and invalid JSON are not completed answers. A recommendation field is refused and not displayed. A failed save records `result_not_stored` and does not keep provider text. Tests for those fixtures passed in this run. No new extraction defect was found, so the parser was not changed and no live call was made.

### D. Input ceiling and payload quality

The check remains UTF-8 bytes of the request body plus a 256-byte allowance, compared with 3,000. Output remains `max_output_tokens` 500. Missing metrics are not sent as zero. Separate currencies stay separate. A packet that cannot fit is refused before a provider call. Campaign names omitted from the model text are marked. The ceilings were not raised and no tokenizer was added. Existing packet tests passed.

### E. Ownership and sessions

Evidence, MIA, and reservation functions used by the application take the session owner from `private.current_session_owner()`. Authenticated may execute the public reservation function. `anon` and `service_role` may not. `service_role` has no table privileges on `public` or `private` in this local database. `service_role` still has the platform `BYPASSRLS` attribute. Without table privileges, that attribute does not grant a read of campaign evidence. This milestone did not change role attributes.

### F. CSV and calculations

The executed parser and display tests cover rejection of invalid files, exact amounts, omitted rates, and multi-currency counts. No new calculation defect was found. No parser change was made.

### G. Local database security

Migration history has 28 versions, including `20261207073000`. `private.current_session_owner` and both reservation functions are security definer with an empty `search_path`. `campaign_evidence`, `mia_request`, `mia_usage`, and `mia_test_budget` have row-level security enabled and forced. MediaIQ reservation roles do not bypass row-level security.

The working tree already contains uncommitted `reset role` corrections in four previously applied migration files. Those files were not edited again. They have not been applied to a hosted project by this milestone. Hosted databases that already applied the older `set_config('role', 'none')` text are unchanged.

### H. Runtime and UI

The dev-server hydration diff is a `data-smart-converter-loaded` attribute on `<body>`. That attribute is not in the application layout. It comes from software in the browser. The warning was not suppressed.

Sign-in and sign-up already read `searchParams` inside `<Suspense>`. Authenticator verification did not. It now uses the same boundary, so the prerender does not read the URL in the page shell. The dev server was not restarted, so this page was not clicked again after the change. The regression test checks the source structure.

### I. Documentation

Historical milestone files were not edited to strengthen later results. This file is the Milestone 20 record.

## 5. Changes made

| File | Change |
| --- | --- |
| `src/app/(public)/mfa/verify/page.tsx` | Read the URL inside `<Suspense>`. |
| `next-env.d.ts` | Point the generated route types at `.next`, not the deleted temporary build directory. |
| `tsconfig.json` | Remove the temporary build directory from `include` after a build inherited a stale dist setting. |
| `package.json` | Add `test:acceptance`. |
| `scripts/acceptance-verification.mjs` | Run the ordinary suite and the role-transition suite, and fail if either fails. |
| `.github/workflows/ci.yml` | Run the role-transition suite after the unit tests. |
| `src/components/reservations/reservation-release.test.ts` | Lock the `P0002` not-found contract. |
| `src/server/ops/ops.test.ts` | Require the three public URL pages to keep search parameters inside `<Suspense>`. |
| `docs/submission/milestone-20-comprehensive-remediation-and-acceptance-readiness.md` | This record. |

No migration file was created. No hosted database was changed.

## 6. Test results

`npm run test:acceptance` on 8 December 2026, exit 0.

Ordinary suite inside that command:

| Result | Count |
| --- | ---: |
| Tests | 237 |
| Passed | 236 |
| Failed | 0 |
| Skipped | 1 |

The skipped test is `restores the schema owner only when the runner follows reset role`, with the message that the skip is not a pass.

Role-transition suite inside that command:

| Result | Count |
| --- | ---: |
| Passed | 6 |
| Failed | 0 |
| Skipped | 0 |

The disposable container `mediaiq-role-transition-pg` was absent afterward.

Lint: exit 0.
Typecheck: exit 0.
Production build, after clearing the stale `MEDIAIQ_NEXT_DIST_DIR` value: exit 0, Next.js 16.4.6, 23 routes. `next-env.d.ts` and `tsconfig.json` include stayed on `.next`.

## 7. Security review

- Anonymous access to protected routes is denied by the route policy tests.
- Cross-owner evidence denial was observed in Milestone 19 and is covered by the not-found presentation test.
- Cross-owner reservation release is owner-filtered and raises `P0002` before the hold changes.
- Public reservation execute is granted to `authenticated` only.
- `service_role` has no `public` or `private` table grants in the local database.
- Reservation reader and counter roles do not bypass row-level security.
- The preserved evidence row and five request rows remain.
- No secret was printed.

## 8. Acceptance matrix

| Acceptance area | Outcome | Evidence | Remaining gap |
| --- | --- | --- | --- |
| Authentication | PASS | Route policy tests | None in the local policy |
| Session switching | CONDITIONAL | Milestone 19 browser observation | Not repeated in this milestone |
| Evidence ownership | CONDITIONAL | Milestone 19 direct URL; not-found test | Owner A has no remaining evidence row |
| MIA request ownership | CONDITIONAL | Session-owner SQL; five preserved rows are not Owner B’s | No new cross-owner browser request |
| Reservation ownership | CONDITIONAL | `P0002` before hold update; application not-found | Direct PostgREST can still return HTTP 500 |
| CSV validation | PASS | Executed parser tests | Browser upload was not repeated |
| Calculations | PASS | Executed exact-decimal tests | None found |
| Evidence presentation | PASS | Guided and Advanced tests use the same figures | Not re-clicked in the browser |
| MIA extraction | PASS | Executed fixture tests | No new live response |
| MIA grounding | CONDITIONAL | Refusal tests; Milestone 16 live responses were refused | A grounded live answer has not been accepted |
| MIA failure handling | PASS | Executed save, timeout, and refusal tests | No new live failure |
| Input ceiling | PASS | Executed byte-boundary tests | Not an exact tokenizer count, by design |
| Evidence deletion | CONDITIONAL | Confirmation test; original row remains | No new synthetic delete in the browser |
| RLS and grants | CONDITIONAL | Local catalog read on port 54322 | `service_role` retains platform `BYPASSRLS` without table grants |
| Test suite | CONDITIONAL | Acceptance command runs the security test; ordinary `npm test` still skips it | CI change is local until the workflow is pushed |
| Build | PASS | Lint, typecheck, and default production build | None |
| Documentation | CONDITIONAL | This record and the current spec | Register quality-note numbers remain unapproved |

## 9. Known limitations

- Formal academic acceptance is not claimed. A grounded live MIA answer has not been produced. Milestone 16’s two HTTP 200 responses were refused by evidence checking.
- The five-request live test in Milestone 19 is a proposal. It is not authorized.
- `private.mia_approved_provider` has no approval row. None was inserted.
- Direct PostgREST reservation release can return HTTP 500. The application action does not.
- `npm test` by itself still reports one skipped security test. Use `npm run test:acceptance` when the security case must run.
- The hydration warning from `data-smart-converter-loaded` is outside the application.
- Production is not authorized.

## 10. Authorization audit

| Action | Occurred |
| --- | --- |
| Hosted database change | No |
| Provider request | No |
| Paid usage | No |
| Deployment | No |
| Git commit, stage, or push | No |
| Original evidence or request deletion | No |
| Account creation or deletion | No |
| Protected ports 54329–54334 | No |

## 11. Final recommendation

**CONDITIONALLY READY** for academic review of the local Campaign Evidence Explainer.

It is not ready for formal acceptance until a separately approved live test shows one grounded answer, one coverage-limited answer, one follow-up, and one recommendation refused without a provider call. It is not a production release.

The smallest next milestone is that controlled live test, using the Milestone 19 proposal, after the owner approves the provider configuration. Do not combine it with deployment or a hosted migration.
