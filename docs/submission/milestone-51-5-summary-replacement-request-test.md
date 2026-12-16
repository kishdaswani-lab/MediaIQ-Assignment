# Milestone 51.5: Signed-in Summary Replacement Request Test

One replacement Summary request was created through the signed-in owner page. It was not dispatched. No provider request was sent.

## 1. Preflight

Local migration history is 36. The latest recorded version is `20261213120000`, name `summary_attempt_supersession`. The unique index `mia_request_one_open_summary_per_evidence_idx` is present. The old one-summary index is absent.

Evidence `80567983-9cd9-4716-b4e1-454985f19d74` belongs to owner `the signed-in owner` and still stores 142 source bytes. Before the replacement, its only Summary request was `4852aa22-bfb4-49ed-8bbb-a487e6be8f66`, refused, `attempt_open` false, with the sentence `That response could not be checked against the saved evidence.`

Experiment `94ee254e-6a6f-4744-bdbd-7edef500e984` was approved, with `dispatch_count` 0 and `max_dispatches` 1. No Summary attempt for this evidence was open. `private.mia_hold_count` has `unreconciled_unknown` 0 and `processing_usage` 0.

## 2. Signed-in request

The page was opened as `the signed-in owner` at `http://localhost:3000/evidence/80567983-9cd9-4716-b4e1-454985f19d74`. It showed the historical refusal and the control `Start a new summary attempt`, with the explanation that the saved refusal stays on the file and the new attempt is not sent until Generate AI Summary is chosen.

The first two clicks called `beginSummaryReplacementAction` and returned `{ "ok": false, "kind": "unavailable", "message": "The MIA request could not be completed." }`. They created no row. The signed-in query gate listed `open_mia_request` and did not list `begin_summary_replacement`, so those clicks never reached PostgreSQL. The gate now includes `begin_summary_replacement` with `p_evidence_id`, `p_idempotency_key`, and `p_payload_fingerprint`.

After that registration, one click of `Start a new summary attempt` created the request. Generate AI Summary was not clicked. Ask MIA, both approval controls, and Delete evidence were not used.

## 3. New request

New request: `bcf646e7-4738-4557-9847-d69c5f571ca8`

| Check | Result |
| --- | --- |
| Owner | `the signed-in owner` |
| Evidence | `80567983-9cd9-4716-b4e1-454985f19d74` |
| State | `validating` |
| `attempt_open` | true |
| Rendered text | empty |
| Usage row | none |
| Open Summary rows for this evidence | 1 |

`private.mia_request` has no experiment column. The replacement function inserts a request only when this owner and evidence have an approved or active Summary experiment with a dispatch remaining. That experiment remains `94ee254e-6a6f-4744-bdbd-7edef500e984`, status `approved`, `dispatch_count` 0, `max_dispatches` 1, `stop_reason` empty.

The historical request `4852aa22-bfb4-49ed-8bbb-a487e6be8f66` is still refused, `attempt_open` false, with the same sentence. Its usage row is still billing `reported`, outcome `refused`, delivery empty, and actual cost `0.00011120000000000000`. The new request has no usage row and did not copy that cost.

The action log shows `beginSummaryReplacementAction` only. No provider call was made.

## 4. Safeguards

On the signed-in page, the validating request replaced the refusal as the current Summary. Advanced view shows `Shared summary request bcf646e7-4738-4557-9847-d69c5f571ca8`. The same session also showed `Previous summary attempt: That response could not be checked against the saved evidence.`

`Start a new summary attempt` was no longer on the page. Generate AI Summary was shown and was not used. After reload, the page again shows the new request as the current attempt, including that same request id in Advanced view. It does not show the old refusal as the current Summary, and it does not offer another start control. The previous-attempt sentence is session state and is not part of the reloaded server render. The refused row remains stored and readable.

A second signed-in start was not available after the validating request existed. The second-attempt, other-owner, and unresolved-attempt checks were run on disposable PostgreSQL at `127.0.0.1:55442`, then that container was removed. They used disposable owners and evidence, not the Harbor file.

- A second `begin_summary_replacement` for the same closed evidence returned the validating request with result `attempt_open`. One open row remained.
- A different owner received `not_found`. The first owner's row count stayed 2.
- A failed attempt whose delivery is `possibly_sent` stayed open. Begin returned that same request with `attempt_open`.
- A failed attempt with no closing usage row stayed open. Begin returned that same request with `attempt_open`.
- The original refused sentence remained readable after the replacement.

## 5. Usage trigger on disposable PostgreSQL

This was not run on the working database. No Harbor usage or accounting row was updated.

After the migration transaction, `TRIGGER` on `private.mia_request` and `private.mia_usage` was false for `mediaiq_evidence_owner`. Both triggers were present.

A usage update on a closed refusal that had no second open attempt changed its delivery to `possibly_sent`. The request stayed refused, kept its sentence, and `attempt_open` became true. That is the eligibility recalculation.

A usage update that would reopen the original refusal while a validating replacement was already open failed with `unique_violation` on `mia_request_one_open_summary_per_evidence_idx`. The update rolled back. Delivery stayed empty, `attempt_open` stayed false, and the refusal sentence stayed in place.

## 6. Checks

`npm test`: 314 tests, 312 passed, 0 failed, 2 skipped. `npm run lint` passed. `npx tsc --noEmit` passed.

No experiment was dispatched. OpenAI was not contacted. No other experiment was created. No duplicate evidence was uploaded. No additional migration was applied. Hosted databases were not changed. Nothing was staged, committed, or pushed.

The replacement request remains `validating`. It is ready for a later, separate decision to generate the summary.
