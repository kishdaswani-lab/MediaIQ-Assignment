# Known limitations and future work

This note separates limits of the Campaign Evidence Explainer demonstration from production concerns and from later product ideas. It does not change `docs/submission/owner-decision-register.md`.

## Demonstrated MVP limits

These are true of the completed local demonstration.

- No live provider answer was produced. With the provider key unset, a supported question stayed pending: “This question is waiting for provider authorization.”
- No live model follow-up was sent. The packet builder can attach the latest validated exchange, and automated tests cover that attachment. The demonstration did not dispatch a follow-up to a provider.
- The recommendation refusal is a server-written refusal. It is not a recommendation engine and it is not a model recommendation.
- Quality notes are an implementation gap. The approved specification and architecture include quality notes in the model packet. The current packet builder does not add a separate quality-notes block. The screen does show omission reasons, including a zero denominator and a rate that is not an exact decimal.
- The demonstration used one synthetic file. It did not exercise every rejection rule in the browser. The other rules are covered by automated tests where the traceability matrix says so.
- Screenshot 01 shows a signed-in protected page. It does not display the AAL claim.
- Screenshot 02 shows the save banner and still shows the earlier currency warning. It is not the decimal evidence.

## Production and deployment concerns

These are not closed by the local demonstration.

- No hosted Supabase project was used.
- No Vercel deployment was performed. Vercel is the selected host in register O1. That selection does not authorize deployment.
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
