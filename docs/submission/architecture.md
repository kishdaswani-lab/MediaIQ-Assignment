# Architecture notes: Campaign Evidence Explainer

These notes describe the Monday upload and explanation flow. The four-pillar platform and the post-Pro measurement portfolio in `docs/MediaIQ_Product_Reference_for_Cursor_v1.1.md` are not part of this flow. That product-reference file is not present in this Assignment repository. Product decisions are in `docs/submission/owner-decision-register.md`. Approval of those decisions does not authorize implementation. No provider or model is selected, and no benchmark has been run.

## Existing application

The App Router lives under `src/app`. Public authentication screens are under `(public)`. Protected module screens are under `(app)`. `src/proxy.ts` refreshes the session and applies an early route decision. Protected layouts call `requireProtectedSession`, which checks verified claims and the TOTP factor again. Evidence and MIA server actions use that same protected-session check before a change.

Browser and server Supabase clients read `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The service-role key is not part of that pair. Security events use a separate server-side database connection and a signing key that the database writer cannot read. Campaign evidence uses a separate server-side evidence-writer connection. That connection is refused when `NODE_ENV` is `production`, and when `VERCEL_ENV` is `production` or `preview`. `GET /api/health` reports process liveness and does not open that connection. Response headers are set from `src/server/ops/security-headers.ts`. The deployment sequence and open database findings are in `docs/submission/production-readiness.md`.

**Implemented in this repository.** Authentication with verified TOTP and AAL2 route checks. Foundation tables for workspaces, workspace membership, businesses, business membership, industry taxonomy, and authentication audit events. Workspace membership does not grant business access, and the product UI does not select a workspace or business. `private.campaign_evidence` stores decoded CSV text and the calculated summary for the authenticated user, with row-level security enabled and forced. Parsed rows are not stored, and Supabase Storage is not used. MIA request, usage, reservation, and reconciliation objects are migrated. `private.mia_approved_provider` is created empty, and no migration inserts a production provider or model. The application also contains CSV parsing, exact decimal calculation, the Performance evidence library, the evidence record page, owner deletion, and a MIA question path that resolves references on the server. Guided and Advanced view state is in-memory client state. It changes presentation only. Both views use the same calculated summary.

**Approved Monday architecture that is not completed.** A selected production provider and model, a live benchmark, and production terms remain separately gated. The application contains one OpenAI client path and provisional token and timeout constants. Those constants are not register decisions O2 or O3, and they are not approval of P3 or P4. Vercel remains the selected host. No live deployment or live URL exists. `scripts/provision-local-env.mjs` can set the local evidence-writer and security-writer passwords for the running `supabase_db_MediaIQ` container and write an untracked `.env.local`. That script is local only. `docs/security/credential-provisioning.md` remains an untested interactive procedure for the security roles and is not a production runbook.

**Deferred or outside this flow.** Recommendation display remains excluded. M3 stays a later direction. The four intelligence pillars, the Recommendation Engine, the AI Media Planner, Excel upload, live connectors, subscription billing, and the post-Pro portfolio are outside this flow. Quota reservation, a hard monthly question cap, and user-facing cancellation are not Monday behavior. No rate-rounding scale is approved. The calculator omits a rate that is not exact. The summary view shows stored monetary values and exact rates at their stored scale. Inexact rates and zero-denominator rates are omitted. No rounding scale is applied.

## Upload and processing flow

1. The protected page accepts one CSV from the authenticated user.
2. A server action confirms the session and factor, then reads the file. The provisional limits are 1 MiB and 2,000 data rows. They stay subject to Vercel's request limit, which is not yet confirmed. Vercel is the selected host. That selection does not authorize deployment.
3. The parser applies the approved CSV contract in `docs/submission/spec.md`, including real calendar dates, quoted fields, header trim and case-insensitive matching, rejection of duplicate normalized headers, invalid UTF-8, and files with no usable data rows. An approved-rule failure rejects the file in full.
4. Failure returns validation messages and stops.
5. Success stores the decoded CSV text and the calculated summary under the authenticated user identifier. User-level ownership is approved. A second normalized-row copy and Supabase Storage are not used. If the file has spend and no currency column, calculation waits for the user's selected currency.
6. The page renders the summary. A model call happens only after that summary exists and only when the user asked a question.

## Validation and calculation

The server is the only calculator. Client-side previews, if added later, cannot become the stored result. Counts are integers. Spend and revenue use exact decimal sums (register C12). No rate-rounding scale is approved. A rate is stored only when it is exact, and a rate that would need rounding is omitted from the calculation. Divide-by-zero omits the rate. The summary view shows those stored amounts and exact rates at their stored scale, and it omits an inexact or zero-denominator rate. No rounding scale is applied. Spend and revenue are not summed or converted across currencies. Campaign totals are included with channel totals. The formulas are in `docs/submission/spec.md`.

## Evidence supplied to MIA

The approved model request contains:

- the calculated summary
- the quality notes
- the question
- the latest validated question and server-rendered answer, when one exists
- the required response labels

The current packet builder sends the calculated summary, the question, and the latest validated exchange when one exists. It does not add a separate quality-notes block. The evidence screen shows omission reasons such as a zero denominator or a rate that is not an exact decimal. Those UI notes are not the same as a quality-notes block in the model packet. This is an implementation gap. It does not change the register, and a local walkthrough must not claim that the model receives quality notes.

The model request does not contain the service credential, the model key, the audit signing key, or another owner's records. The submitted file is kept apart from the prompt so the original rows stay recoverable. Retention until the owner deletes the record is approved (register D2). The exact table layout is not an approved implementation.

## AI response flow

No production provider or model is selected. When one is later authorized, the server sends the packet to that one provider and waits for a bounded response. The model never supplies a displayable number. The server renders every factual number from a validated reference and the stored summary. It does not parse model prose for a trustworthy numeral. A comparison is shown only when the server checks both references, the units, and the relation (register M2). The Monday MVP does not display a recommendation. M3 remains a later direction, and recommendation types and rendering are deferred. An unsupported question is a server-written refusal. A timeout, schema failure, or provider error is a visible failure. The calculated summary remains visible either way.

The latest validated question and the server-rendered answer are retained as follow-up context (register M4). That exchange is not the source of the figures. A full transcript is not stored. The calculated summary remains the source of the figures. The submitted file stays stored separately and is not copied into the prompt. User-facing cancellation is deferred from the Monday MVP (register O10).

## Storage and ownership

The MVP owner is the authenticated user. That ownership boundary is approved. Owner-scoped evidence and MIA calls go through the signed-in Supabase server client. PostgreSQL uses `auth.uid()` from that verified session. On this Supabase image the evidence-owner role cannot use schema `auth` directly, so the session functions call `private.current_session_owner()`, which returns only that id and stays owned by the migration role. The reservation count is two integers maintained by row triggers. The counter role does not read usage rows. The request does not send an owner id as the authorization argument. A query that trusts a caller-supplied owner id is a defect. Business and import-version columns are not part of the approved Monday storage decision. The record is kept until the owner deletes the text, summary, and latest exchange together (D3, D5). Deletion is one database transaction. The screen does not claim success before the database confirms it. Success removes all three. Failure leaves all three intact and shows a failure. The control label is `Delete evidence`. The authentication audit tables are not changed. A question's idempotency key is scoped to the authenticated user and the request type. It is not scoped to a workspace. The Monday UI does not select a workspace.

Submitted source text is not overwritten by a later interpretation or a later upload. A new upload creates a new record. MIA is an included capability. There is no default hard monthly question cap. The 50-question figure is a planning illustration only.

## Error handling

Validation errors name the column or row defect. Authorization failures use the existing protected-route behavior. Model and storage failures use a generic message and a server log that excludes file contents and secrets. The user can tell an invalid file from a stored file whose explanation is temporarily unavailable.

## Deployment dependencies

The running local stack is Next.js on port 3000, Supabase API on `127.0.0.1:54321`, Postgres on `127.0.0.1:54322`, and Mailpit on `127.0.0.1:54324`. Vercel is the selected hosting target for the Monday MVP (register O1). A public release still depends on a separately configured production Supabase project, hosted environment variables, a model provider and key, and a GitHub Actions workflow. Those dependencies are not configured. Selecting Vercel does not authorize a Vercel account, environment-variable changes, production database changes, GitHub changes, or deployment. The hosted migration package in `hosted-database-migration-readiness.md` recommends conditional go and does not authorize the push. Resend is the recommended production email provider and is not configured. Cloudflare Turnstile and authenticator-loss recovery are planned and are not part of this MVP.

No deployment has been run. No live URL exists.
