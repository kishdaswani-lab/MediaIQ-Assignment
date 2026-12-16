# Milestone 51.4: Summary Attempt Supersession

A refused Summary stays stored. A later attempt can be created only when that attempt is closed, and only one Summary attempt can be open for an evidence file. The migration is prepared and was not applied. No provider request was sent.

## 1. Root cause

`private.mia_request` has one unique index, `mia_request_one_summary_per_evidence_idx`, on `evidence_id` for every `performance_summary` row. `private.open_mia_request` then finds that single row and returns it unchanged, including when its state is `refused`.

The evidence page loads that row. Generate AI Summary is shown only while a Summary is starting or validating. A refused row therefore stays on the screen and no second request can be inserted. The approved experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` never receives a request.

The unique index is the database blocker. The open function and the Generate button follow it. Experiment authorization, reservation accounting, and semantic validation do not by themselves prevent a second attempt.

## 2. Lifecycle design

An evidence file may keep many Summary rows. At most one of them has `attempt_open` true. The database enforces that with `mia_request_one_open_summary_per_evidence_idx`.

A row stays open while it is `submitted`, `validating`, `processing`, `timed_out`, or `reconciliation_required`. It also stays open when usage is unresolved or ambiguous: billing is not `reported`, the outcome is still `processing`, or `delivery_state` is `possibly_sent` or `response_received`. A failed attempt stays open unless billing is `reported` and delivery is `not_sent` or `failed_with_known_outcome`.

A row closes when the outcome is known and terminal:

- `refused` with reported billing, or with no usage row, and delivery is not ambiguous.
- `failed` after a proven not-sent or known provider failure whose billing is reported.
- `completed` with reported billing and delivery that is not ambiguous.

HTTP 200 and delivery state `completed` do not make a refused Summary a successful product result. The request state remains `refused`.

Opening the evidence page does not create a replacement. `open_mia_request` returns the open attempt when one exists. When every Summary is closed, it returns the latest closed attempt with `closed` if an approved Summary experiment still has a dispatch remaining, or `closed_ineligible` otherwise. `public.begin_summary_replacement` is the only insert path for a replacement. It locks the evidence row, checks the closed attempt and the experiment, and inserts a new validating request. It does not dispatch and does not copy usage. Concurrent calls serialize on the evidence lock, and the unique index rejects a second open row.

## 3. Schema change

Prepared file: `supabase/migrations/20261213120000_summary_attempt_supersession.sql`

SHA-256: `EACEC40FF0A2C850BF81B5B382AA5D6A559684B0171813B13B393D0377743C93`

The migration adds `attempt_open`, replaces the one-row Summary index with the one-open-row index, replaces `private.open_mia_request`, and adds `begin_summary_replacement`. Triggers keep `attempt_open` aligned with request state and usage. Existing request state, rendered text, usage, cost, and experiment rows are not rewritten except for the new flag.

Rollback is written in the migration comments. It restores the previous open function and the old unique index only when each evidence file still has one Summary row. A replacement row must be kept by a later approved migration rather than deleted during rollback.

The working database was not migrated. History remains 35, latest version `20261210200000`. The old unique index is still present. Evidence `80567983-9cd9-4716-b4e1-454985f19d74` still has one Summary request, `4852aa22-bfb4-49ed-8bbb-a487e6be8f66`, refused with the same sentence. Experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` remains approved with zero dispatches. Experiment `6766c87f-07ca-4b0b-8bcb-f5f4d65d5016` was not reused.

## 4. Application behavior

Until the migration is applied, `open_mia_request` still returns the refused row as `unchanged`, so the page does not offer a replacement. After it is applied, a closed refusal with a ready experiment sets `replacementEligible`. The overview then shows the refusal and **Start a new summary attempt**. That action creates a new request only. Generate AI Summary remains the dispatch control and is hidden while the refusal is the current attempt. After a replacement exists, reload reads the open attempt, not the old refusal. The previous refusal text is labeled separately in that browser session.

The one-reading Summary contract, prompt, length limits, and 16-fact coverage cap were not changed.

## 5. Accounting

A replacement does not increment `dispatch_count` and does not insert usage. Dispatch still goes through the existing experiment authorization, which counts one dispatch per experiment and blocks an open reservation. A closed attempt's cost stays on its own usage row. An unknown or ambiguous attempt stays open, so supersession cannot bypass its reservation.

## 6. Tests

`npm run test:summary-attempt` on disposable PostgreSQL port 55441: 1 test, 1 pass. It proved the refused row remains readable, the replacement has a different id, reload returns the new attempt, concurrent begins create one open row, pending, timed out, reconciliation, ambiguous, and unknown attempts block a replacement, a reported refusal and a not-sent failure allow one, an exhausted experiment does not, original cost and dispatch count stay unchanged, the new attempt has no usage, and another owner cannot insert a row.

`npm test`: 313 tests, 311 pass, 0 fail, 2 skipped. The skips are the role-transition database case and the summary-attempt case, both of which pass when their scripts run.

Persistence 1 pass. Reservation release 1 pass. Delivery state 1 pass. Experiment guardrails 9 pass. Role transition 6 pass. Summary contract tests passed inside the full suite. Lint passed. `npx tsc --noEmit` passed. Isolated Next.js 16.4.6 build passed; `tsconfig.json` and `next-env.d.ts` were restored and `.next-m514-verify` was removed.

No test called the provider.

## 7. Remaining limitations

The signed-in page cannot create the second attempt until this migration is applied. A known completed Summary also closes its slot, so a later approved experiment can start another attempt after a successful Summary as well as after a refusal. `timed_out` stays open because that outcome is not treated as proven delivery.

## 8. M51.5 readiness

Not ready. Apply the prepared migration only after a separate owner approval. Do not dispatch experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` before that. Comparative Ask MIA was not started.
