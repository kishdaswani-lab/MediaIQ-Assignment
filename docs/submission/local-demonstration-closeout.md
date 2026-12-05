# Local demonstration closeout: Campaign Evidence Explainer

This note records the local browser demonstration of the Monday Campaign Evidence Explainer. It is not production approval, and it does not change `docs/submission/owner-decision-register.md`.

The demonstration used `http://127.0.0.1:3000` and the local Supabase database on `127.0.0.1:54322`. The provider key was unset. No live provider call was made.

## Demonstrated and browser-verified

- Account confirmation, verified TOTP, and an AAL2 session for the demonstration account.
- A valid synthetic CSV, including rejection when no currency had been selected, then a successful save after one currency was selected.
- Whole-file rejection of a CSV whose date was not a real `YYYY-MM-DD` date. That file was not stored.
- Exact stored amounts in Guided and Advanced views, including `$10.125 USD`, `$10.30 USD`, and `$20.425 USD`.
- Omission of a zero-denominator rate and of a rate that is not an exact decimal.
- An owner-scoped Performance library that listed only the demonstration file.
- A supported question left pending with “This question is waiting for provider authorization.”
- Refusal of a recommendation request: “MIA cannot recommend a campaign or budget change from this evidence.”
- Deletion of only that demonstration evidence through the Delete evidence confirmation. The library then said “The evidence was deleted.” Opening the old address said “The evidence was not found.”

## Automated-test verified only

Authentication policy, audit signatures, evidence calculation, display formatting, MIA selection, mocked provider transport, and reservation release are covered by `npm test`. Those tests do not replace the browser walkthrough, and the mocked provider tests are not a live model call. The SQL scripts under `supabase/tests/` were not run against this database.

## Not demonstrated

- A live provider answer.
- A live model follow-up. Dispatch returns before a model request when the provider key is unset, so no previous exchange was attached to a live call.
- Provider dispatch to a network endpoint.
- Production deployment.
- Hosted database operation.

## Known implementation gap

The evidence screen shows omission reasons. The current model packet does not include a separate quality-notes block. The approved specification still lists quality notes in the packet. This walkthrough does not show that the model receives quality notes.

## Production security decisions still open

The local walkthrough does not resolve these decisions:

- `mediaiq_migrator` retains `ADMIN` on roles it created.
- `mediaiq_mia_reservation_reader` and `mediaiq_mia_reservation_counter` have `BYPASSRLS`.
- Evidence and reservation functions filter a supplied owner id and do not authenticate the caller themselves.
- Foundation row-level security is enabled and not forced.

The database baseline remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

## Deletion outcome

The demonstration row was removed through the application confirmation flow. Its source text, calculated summary, and latest exchange left with that row. Direct checks afterward found:

- no demonstration evidence row
- no MIA request row left for the demonstration account
- one remaining evidence row, the original row, with the same content fingerprint as immediately before deletion
- four authentication users
- one unchanged provider-approval row, `openai` / `gpt-6-luna`
- 38 authentication audit events, the same count as before deletion

Evidence deletion does not write an authentication audit event. The five MIA request rows that remain belong to the original evidence row.

## Screenshot index

Copies used for submission are in `docs/submission/evidence/`. Each copy matches the original capture byte for byte. The originals remain in `C:\Users\Kish\AppData\Local\Temp\cursor\screenshots\`. None shows a password, TOTP secret, connection string, or provider key. Captions and limitations are in `docs/submission/evidence/index.md`.

| File | What it supports |
| --- | --- |
| `mediaiq-demo-01-aal2-session.png` | Signed-in protected Overview for the demonstration account. It does not itself display the AAL claim. The AAL2 session was checked in the database. |
| `mediaiq-demo-02-valid-upload-guided.png` | “Evidence saved” for `demo-launch.csv`. The decimal summary is below this capture. The currency panel still shows the earlier “needs a currency” note. |
| `mediaiq-demo-03-advanced-decimals.png` | Advanced file totals: `$20.425 USD`, `$20.250 USD`, and the inexact revenue-per-spend omission. Search `$10.125 USD` is partly visible. |
| `mediaiq-demo-04-channel-decimals.png` | Advanced channel rows: Search `$10.125 USD` and Social `$10.30 USD`, with the zero-denominator and inexact omissions. |
| `mediaiq-demo-05-invalid-csv.png` | Rejection of `broken-date.csv`: the date is not a real calendar date. |
| `mediaiq-demo-06-mia-pending.png` | Guided view of the same amounts, and “Question pending. This question is waiting for provider authorization.” |
| `mediaiq-demo-07-recommendation-refused.png` | The recommendation refusal, with the saved channel figures still visible. |
| `mediaiq-demo-08-library.png` | The demonstration account’s library before deletion: one file, USD, 2024-03-01 to 2024-03-02. |
| `mediaiq-demo-09-delete-confirm.png` | The confirmation “Delete this evidence permanently? This cannot be undone.” before the confirm click. |
| `mediaiq-demo-10-deleted-library.png` | “The evidence was deleted.” and an empty library for the demonstration account. |
| `mediaiq-demo-11-deleted-missing.png` | The deleted address shows “The evidence was not found.” |

Submission copies: `docs/submission/evidence/`. Originals: `C:\Users\Kish\AppData\Local\Temp\cursor\screenshots\`.

## Checks run for this closeout

On 5 December 2026:

- `npm test`: 202 tests, 34 suites, 0 failures.
- `npm run lint`: passed with no findings.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed on Next.js 16.4.6, 22 pages. npm reported `Unknown env config "devdir"`.

No application source was changed for these checks. Documentation-only edits do not require a further application change.

A later documentation pass reran `npm run lint`, `npx tsc --noEmit`, and `npm run build`. Those three passed again. `npm test` was not rerun in that pass. The result above remains the latest test-suite run.
