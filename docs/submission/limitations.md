# Known limitations and future work

This note separates limits of the Campaign Evidence Explainer demonstration from production concerns and from later product ideas. It does not change `docs/submission/owner-decision-register.md`.

## Demonstrated MVP limits

These are true of the completed local demonstration.

- The Harbor evidence page produced two live answers on the local assignment database: Harbor spend and Search spend. The revenue question was refused before a provider call, and that refusal left the Search exchange in place. A later summary request returned HTTP 200 with 500 output tokens and was rejected as incomplete. That failure stopped the experiment. The summary row remains failed, and the one-summary rule does not open another attempt for that evidence. Milestone 41 prepares a separate live test and does not run it. Milestone 42 applied `20261210010000` locally and made one new summary request on a new copy of the Harbor file. That response was persisted and was too thin to pass as a product summary. Ask MIA was not sent to the provider. Synthetic tests show that a compact summary can be rendered from a controlled response. They do not show that the live model will produce that response. With the provider key unset, a supported question stays pending: “This question is waiting for provider authorization.” Milestone 43 keeps that stored summary unchanged. A later summary is accepted only when it covers the saved file and channel spend and clicks, and the two-channel comparisons, and it states the absent conversion and revenue limits. That rule is proven with synthetic responses. It has not been demonstrated with a new live provider request. Migration `20261210143000` is applied on the local database. One clicks-comparison attempt returned no HTTP response, so no answer was stored. The stored record does not prove the request never left the application. Milestone 44 classifies later transport errors by observable stage and keeps an ambiguous failure locked. Migration `20261210180000` is applied on the local database. An ambiguous reservation can no longer be released there. The historical M43 hold had already been released. A later signed-in summary on a new Harbor copy failed during TLS before the request was sent. No useful summary was stored. The approved question function cannot create a second question experiment on evidence that already has a locked experiment, so the proposed Ask MIA experiment was not created. Database recovery remains conditional. Milestone 46 prepares migration `20261210200000` so a later approved call can create a separate summary experiment and a separate Ask MIA experiment without reopening a locked one. That file is not applied. The M45 TLS failure remains stored only as `provider_not_sent_tls`; the specific certificate error was not retained.
- The Search question was sent after the Harbor answer and used that saved exchange as follow-up context. The packet builder attaches only the latest validated exchange. Automated tests cover that attachment. This was one local experiment, not a production follow-up suite.
- The recommendation refusal is a server-written refusal. It is not a recommendation engine and it is not a model recommendation.
- Quality notes are included in the model packet from the saved summary. The model text uses short scope and metric codes. It does not include amounts. The input check is a UTF-8 byte upper bound plus a 256-byte allowance against the 3,000-unit ceiling, not an exact model-token count. A summary that exceeds that ceiling omits campaign detail from the model text and records that omission. A channel without sendable references is still named. The screen still shows omission reasons, including a zero denominator and a rate that is not an exact decimal.
- The demonstration used one synthetic file. It did not exercise every rejection rule in the browser. The other rules are covered by automated tests where the traceability matrix says so.
- Screenshot 01 shows a signed-in protected page. It does not display the AAL claim.
- Screenshot 02 shows the save banner and still shows the earlier currency warning. It is not the decimal evidence.

## Production and deployment concerns

These are not closed by the local demonstration.

- The academic project `mediaiq-academic` has the 37-file evidence schema. `mediaiq-dev` was not migrated. The academic provider-approval row and USD price card are still unset, so a hosted Summary or Ask MIA send is not yet possible.
- No Vercel deployment was performed. Vercel is the selected host in register O1. That selection does not authorize deployment. There is no live URL.
- Vercel’s request-size limit has not been checked against the provisional 1 MiB upload cap (register C10).
- No production provider or model is selected (P3). Provider terms and a production key are not accepted (P4). The live benchmark is not authorized (P1, P2).
- The database baseline remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT. Option B was tested on a new isolated Supabase stack. Signed user tokens worked through PostgREST. The reservation counter no longer has `BYPASSRLS` and no longer has a table-wide select policy. The global count is two integers on `private.mia_hold_count`. Owner A completed browser AAL2 on that stack. Owner B’s browser stopped at authenticator enrollment. See `final-security-acceptance.md`.
- A hosted migration readiness package is in `hosted-database-migration-readiness.md`. The recommendation is conditional go. It does not authorize a hosted connection. The hosted catalog, plan, and backups were not inspected.
- `GET /api/health` is process liveness. It does not prove that the database, authentication, or a model provider is available.
- Open security decisions, recorded in `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md`, with later repository changes:
  - `mediaiq_migrator` retains `ADMIN` on roles it created.
  - The November baseline gave the reservation reader and counter `BYPASSRLS`. `20261206013000_reservation_count_without_bypass.sql` removes it. `20261206023000_hold_count_without_row_access.sql` drops the counter’s row select and keeps the count as two integers.
  - Private MIA functions can still take an owner UUID. Runtime roles cannot execute those private signatures. Public wrappers pass the session identity.
  - Foundation row-level security is enabled. `20261205233000_verified_session_owner.sql` also forces it on the five foundation tables. Earlier notes that said it was not forced described the history before that file. Evidence row-level security is enabled and forced.

Evidence deletion did not change the authentication audit count. Register D4 says the authentication audit architecture is not modified for this MVP. A separate evidence-deletion audit event is a later consideration, not current behavior.

## Later product direction

These are outside the Monday MVP. They are not missing pieces of the demonstration.

- Displayed recommendations (M3), budget changes, forecasting, and external benchmarks.
- The four intelligence pillars, the AI Media Planner, audience, commercial, and cross-media modules.
- Excel upload, live marketing connectors, and campaign execution.
- Billing, subscription entitlements, and the post-Pro portfolio.
- Rate-rounding. No rounding scale is approved. Inexact rates are omitted.
- Numeric token, duration, retry, pause, and alert thresholds (O2, O3, O5, O7, O9).
- Quota reservation and allowance settlement (O4, O6). There is no default hard monthly question cap.
- User-facing cancellation (O10).
- Primary user research, pricing research, and a usability study. `docs/submission/idea-validation.md` labels the archive’s secondary citations as recorded and not re-checked.
