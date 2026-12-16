# Milestone 34: Post-Migration Integrated Acceptance Review

Milestone outcome: **PASS**

Production status: **NO-GO**

The established local database and the application now agree on the corrected refusal behavior. A validated factual answer survives a later local refusal. Follow-up context remains that factual answer. The refusal is stored on its own request.

No provider request was made. No hosted database was changed. No further migration, deployment, or Git operation was performed.

## 1. Executive summary

**Verified.** Migration `20261208172000` is present once. `private.refuse_validated_mia_question` is still owned by `mediaiq_evidence_owner`, still `SECURITY DEFINER`, still has an empty search path, and still has an owner-only ACL. It updates the request. It does not update the evidence exchange and it does not write usage or the budget.

The real classification, response parsing, factual check, and answer rendering produced the deterministic Harbor sentences. Those sentences were then stored through `public.claim_mia_dispatch` and `public.record_mia_attempt_outcome`, with the session owner set the way `private.current_session_owner()` reads it. A later recommendation refusal and a later revenue refusal left that exchange in place. Empty facts were refused without replacing it. A first refusal left an empty exchange empty. A repeat returned `unchanged`. Another owner received `not_found` and could not read the exchange.

The shared budget was not posted. The factual persistence transaction rolled back. A separate committed concurrency fixture was deleted. Harbor, R1, the earlier failed request, usage, and reconciliation match the Milestone 33 baseline.

## 2. Verified repository and runtime state

**Verified.** Repository root `the repository`, branch `main`. Existing uncommitted work was left in place.

The local Next.js process on port 3000 answered `GET /api/health` with 200. That response is process liveness only. The production build used Next.js 16.4.6 and wrote the default `.next` output. `MEDIAIQ_NEXT_DIST_DIR` was unset.

## 3. Applied migration identity and checksum

**Verified.** File `supabase/migrations/20261208172000_preserve_validated_exchange_on_server_refusal.sql`.

SHA-256: `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2`

The file was not edited. Milestone 33 recovery files were not deleted and were not restored over the live database.

## 4. Actual database identity

**Verified through `docker exec` into `supabase_db_MediaIQ`.** Catalog `postgres`, PostgreSQL 17.12, published on port 54322. No host connection string was used. Ports 54329–54334 were not used.

## 5. Post-migration function verification

**Verified.**

| Check | Result |
| --- | --- |
| Owner | `mediaiq_evidence_owner` |
| `SECURITY DEFINER` | enabled |
| Search path | empty (`search_path=""`) |
| Private ACL | `{mediaiq_evidence_owner=X/mediaiq_evidence_owner}` |
| Request update | present |
| Evidence exchange update | absent |
| Usage insert or update | absent |
| Budget write | absent |

The function body mentions `mia_usage` only for the existing refusal guard. It does not insert or update that table.

The application reaches this behavior through `public.refuse_validated_mia_question` and `public.refuse_mia_selection`. The integrated test called those public functions with `request.jwt.claim.sub` set to the disposable session owner. That is the session value `private.current_session_owner()` uses. The browser cookie client was not given a new question.

## 6. Security and ACL verification

**Verified.**

- Private execute is false for `mediaiq_evidence_writer`, `authenticated`, and `anon`.
- Public wrapper execute remains true for `authenticated`.
- Public wrapper still calls `private.current_session_owner()` and still rejects a missing session.
- `mediaiq_evidence_owner` still lacks `CREATE` on schema `private`.
- `postgres` still cannot `SET` or use the evidence-owner role.

## 7. Privilege restoration verification

**Verified.** Both membership rows are unchanged:

| Grantor | ADMIN | INHERIT | SET |
| --- | --- | --- | --- |
| `postgres` | false | false | false |
| `supabase_admin` | true | false | false |

No temporary privilege was added in this milestone.

## 8. Migration-history verification

**Verified.** `supabase_migrations.schema_migrations` contains 29 versions. `20261208172000` appears once. No additional migration was applied.

## 9. Historical record preservation

**Verified before and after the exercise.**

| Record | State |
| --- | --- |
| R1 `775f76b0-3717-415c-87d5-fff4ef9e6129` | `refused`, references `[]`, sentence `That response could not be checked against the saved evidence.` |
| Failed request `aceaa365-7d2f-4d67-99a3-b3fbb838863f` | `failed`, `result_not_stored` |
| Harbor evidence `287359bb-62c6-445b-af8b-4e0c0e6e9301` | source 142 bytes; spend USD 20.00; clicks 300; impressions 1,500; CTR 0.2; Search USD 12.00; Social USD 8.00; revenue absent; conversions absent; file CPC omitted |
| Exchange digest | `2f9dc58cef3b991b525a0b7c0dcf34b7` |

No new Harbor request was created. The saved Harbor exchange was not replaced.

## 10. Positive factual-answer lifecycle results

**Tested and verified** on disposable rows, not on Harbor.

The application functions `selectQuestionContext`, `readProviderResponse`, `factualSubstance`, and `renderMiaAnswer` handled three supported questions. The synthetic provider payload supplied `999.00`. The rendered sentences came from saved evidence:

| Question | Sentence |
| --- | --- |
| What is the total spend across all campaigns? | Spend for the file in USD was $20.00 USD. |
| What is the clicks for the file? | Clicks for the file was 300. |
| What is the spend for Search? | Spend for Search in USD was $12.00 USD. |

Each question was selected, with the expected metric, scope, and evidence id. Revenue, conversions, and file-level CPC stayed absent. `factualSubstance` returned `ready`. Empty facts stayed invalid. The rendering status for each completed sentence was `completed`, and the displayed sentence contained the deterministic value.

Those three sentences were then stored, in order, through `public.claim_mia_dispatch` and `public.record_mia_attempt_outcome`. Each completed write replaced the single exchange slot. That replacement is the existing intended behavior. After the Search answer, the stored exchange was the Search sentence. A second read through `public.read_mia_evidence_context` returned the same sentence. The model value `999.00` was not stored.

This persistence transaction rolled back, so it did not leave usage rows or change the shared spent totals. The provider client used by the test throws if a network call is attempted. No network provider call ran.

## 11. Refusal-persistence integration results

**Tested and verified** against the applied public functions.

| Case | Result |
| --- | --- |
| A. Recommendation after the Search answer | Request stored `refused`. Exchange stayed `Spend for Search in USD was $12.00 USD.` |
| B. Revenue question | Local `refuse_mia_selection` sentence `That metric was not included in the saved evidence.` Exchange unchanged. No provider call. |
| C. First refusal on evidence with an empty exchange | Request refused. `latest_question`, `latest_answer`, and `latest_exchange_at` stayed empty. |
| D. Same refusal repeated | Result code `unchanged`. Empty exchange stayed empty. |
| E. Empty facts after the validated Search answer | Request `refused` with the unchecked-evidence sentence. Search exchange unchanged. |
| F. Other owner | `not_found` on the refusal call. Context read returned zero rows. Owner A's exchange unchanged. |

The recommendation sentence is not eligible follow-up context. The revenue sentence is not eligible. The empty-facts sentence is not eligible. The Search sentence is eligible.

## 12. Empty-facts regression results

**Tested.** A provider payload with `facts: []` does not pass factual validation. Recording that refusal through `public.record_mia_attempt_outcome`, with null exchange fields, left the previous validated exchange unchanged. The ordinary unit file `src/server/mia/empty-facts.test.ts` also passed inside the acceptance suite.

## 13. Follow-up context results

**Verified.** `isRefusalSentence` rejects the recommendation sentence, the missing-metric sentence, and the unchecked-evidence sentence. It accepts the rendered Search sentence. The latest refusal therefore cannot replace the last validated factual context: after the refusals, `public.read_mia_evidence_context` still returned the Search sentence for the owning session.

Failed and invalid outcomes stay out of that exchange because the application passes a null exchange question unless the answer status is answered. The integrated record of empty facts confirmed that database behavior.

## 14. Owner isolation results

**Verified.**

- Owner B could not refuse or read Owner A's disposable evidence.
- A direct browser request to the Harbor evidence URL on `127.0.0.1:3000` redirected to `/login`. That origin does not share the signed-in `localhost` cookie.
- The signed-in `localhost` session could open Harbor evidence.
- The dedicated role-transition suite passed: 6 passed, 0 failed, 0 skipped.
- RLS, grants, and policies were not changed.

**Not tested this milestone.** Sign out was not clicked, so the signed-in local session was left as it was. The sign-out control was visible. The login redirect for an unsigned direct URL was the check that ran.

## 15. Persistence and retrieval results

**Verified.** Completed factual writes update the single exchange slot. Refused outcomes with null exchange fields do not. `public.refuse_validated_mia_question` and `public.refuse_mia_selection` do not update it either. Retrieval through `public.read_mia_evidence_context` returned the owning session's sentence and returned no row for the other owner.

No append-only history was added.

## 16. Browser acceptance results

**Verified, read-only.** The existing signed-in session reloaded `http://localhost:3000/evidence/287359bb-62c6-445b-af8b-4e0c0e6e9301`.

Guided View and Advanced View both showed:

- period 2026-03-01 to 2026-03-02
- impressions 1,500
- clicks 300
- click-through rate 20%
- file spend $20.00 USD
- Search $12.00 USD
- Social $8.00 USD
- conversions absent
- latest question `What is the total spend across all campaigns?`
- latest answer `That response could not be checked against the saved evidence.`

The successful sentence `Spend for the file in USD was $20.00 USD.` was not on the page. Ask MIA stayed disabled because no question was typed. Generate AI Summary was not clicked. Delete evidence was not clicked. Guided View was restored before the tab was unlocked.

A pre-existing hydration notice for `src/components/shell/sidebar-nav.tsx` was visible. It was not changed.

This browser pass did not submit a question, so it does not by itself prove a new positive answer rendering in the browser. Positive rendering was verified through `questionStatus` and the persisted sentences in the integrated test.

## 17. Concurrency test results

**Verified on disposable committed rows, then deleted.**

One session locked the evidence row, waited, and then wrote the clicks sentence into the exchange. During that wait, the other session called `public.refuse_validated_mia_question`. The committed result was the clicks sentence on the evidence row and `refused` on the request. The recommendation sentence was not written onto the evidence.

The concurrent factual writer was a direct exchange assignment, the same columns `record_mia_attempt_outcome` updates after a completed answer. The concurrent sessions did not call `record_mia_attempt_outcome`, because that function posts the shared budget. The sequential transaction did call it, and then rolled back.

## 18. Reservation and usage integrity

**Verified.**

| Item | Before and after |
| --- | --- |
| Reserved PHP and USD | 0 |
| Hold PHP and USD | 0 |
| Spent PHP | `0.00368192000000000000` |
| Spent USD | `0.000052300000000000000000` |
| Usage rows | 3 |
| Usage rows with HTTP status | 1 |
| Reconciliation rows | 2 |

Local refusals created no committed reservation, release, or usage row. The completed-answer claims inside the acceptance transaction would have changed spent totals, and the rollback removed that change. Historical usage rows were not edited.

## 19. Test suite results

| Suite | Result |
| --- | --- |
| Acceptance unit suite | 266 passed, 1 skipped, 0 failed |
| Dedicated role transition | 6 passed, 0 skipped, 0 failed |
| Persistence | 1 passed |
| Refusal exchange | 1 passed |
| Migrated integrated acceptance | 1 passed |

The skipped unit test is `restores the schema owner only when the runner follows reset role`. Its message says to run `npm run test:role-transition` and that the skip is not a pass. That dedicated command passed separately. `npm run test:acceptance` ran the unit suite and then the dedicated suite. Both exits were 0.

The integrated test is `src/server/mia/migrated-acceptance.integration.test.ts`. It runs only when `MEDIAIQ_M34_ACCEPTANCE=1`, so an ordinary `npm test` does not write to port 54322. It was run with that variable set. The synthetic provider throws if called.

Answer-lifecycle, empty-facts, provider reliability, and database security tests are inside the acceptance unit suite and passed there.

## 20. Lint and TypeScript results

**Passed.** `npm run lint` exited 0. `npx tsc --noEmit` exited 0.

## 21. Production build result

**Passed.** `npm run build`, Next.js 16.4.6, 23 generated pages, output directory `.next`. `MEDIAIQ_NEXT_DIST_DIR` was unset. This is a local build, not a deployment.

## 22. Files changed

- `src/server/mia/migrated-acceptance.integration.test.ts` added.
- `docs/submission/milestone-34-post-migration-integrated-acceptance.md` added.

The migration file, Owner Decision Register, historical milestone reports, and existing uncommitted work were not rewritten. No Git staging, commit, or push was performed.

## 23. Disposable record cleanup

**Verified.** The factual and refusal lifecycle used ids under `34343434-3434-4343-8343-3434343434%` inside a transaction that rolled back. The concurrency fixture used:

- evidence `34343434-3434-4343-8343-343434343501`
- request `34343434-3434-4343-8343-343434343502`
- owner `47f8e2d2-e721-448a-bbac-f9460eb2ad33`

Those committed rows were deleted. A following count of `34343434-%` evidence and request ids was 0. Harbor, R1, the failed request, original users, historical usage, reconciliation, and the Milestone 33 backup were not deleted.

## 24. Remaining limitations

- Production remains **NO-GO**.
- No live provider call is authorized, and none was made. R2 and R3 were not sent to a provider.
- The quality-notes packet gap remains. It was not closed.
- The single exchange slot can still be replaced by a later completed factual answer. That is existing behavior. This milestone did not add history.
- The integrated database calls used the public SQL functions with the session claim set, rather than the browser cookie RPC client. The browser was not used to submit a question.
- Sign out was not clicked.
- A pre-existing hydration notice remains on the evidence page.

## 25. Milestone outcome

**PASS.** The corrected function is on the established local database, the application persistence path preserves a validated exchange across later local refusals, and historical Harbor data and accounting match the baseline.

## 26. Production-readiness status

**NO-GO.** Local acceptance does not authorize a hosted database change, a deployment, a provider key, or a live model call.
