# Academic deployment recommendation

**Status: database schema applied. Live deployment still requires separate approval.**

This note is for the Week 4 academic assignment. It does not authorize a Vercel deployment, a Git push, hosted Auth changes, or secret provisioning.

The previous plan to apply migrations 5 through 37 to `mediaiq-dev` is withdrawn. That project, `mediaiq-assignment-dev`, and `mediaiq-recovery-validation` stay unchanged.

## Architecture

Keep the current application.

- Next.js on Vercel.
- Supabase Auth with email confirmation and TOTP.
- Owner-scoped evidence and MIA through the signed-in session.
- Deterministic CSV calculation in the application.
- Real AI Summary and Ask MIA through the existing OpenAI-shaped provider path.
- Saved summaries and answers reloaded from the database.

The current sign-in path fail-closes unless the authentication audit writer succeeds. A hosted academic deployment therefore still needs the audit writer objects and the four server secrets that path already uses.

## Academic project

The academic database is `mediaiq-academic` (`dbbtclevlbllzofdbbiz`) in `ap-southeast-1`. On 19 December 2026 its migration history contained all 37 versions, ending at `20261214120000`.

Do not use `mediaiq-recovery-validation` as the application database. Do not unpause `mediaiq-assignment-dev` for this assignment. Do not apply further migrations to `mediaiq-dev`.

Free plan: two active projects. `mediaiq-dev` and `mediaiq-academic` are the active pair. `mediaiq-recovery-validation` and `mediaiq-assignment-dev` remain paused.

Vercel Hobby is sufficient for a public academic URL. The AI provider is pay-per-request. One Summary and one Ask MIA question are each capped in the application at USD 0.00055.

## Environment variables

Set on Vercel:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SITE_URL`
- `MEDIAIQ_SECURITY_DATABASE_URL`
- `MEDIAIQ_AUDIT_SIGNING_KEY`
- `MEDIAIQ_AUDIT_SIGNING_KEY_ID`
- `MEDIAIQ_RATE_LIMIT_PEPPER`
- `MEDIAIQ_OPENAI_API_KEY`

Leave unset:

- `MEDIAIQ_EVIDENCE_DATABASE_URL`

Do not set the service-role key or the operator password.

## Remaining hosted steps, after separate approval

1. Keep GitHub `main` aligned with the corrected migration files already applied to `mediaiq-academic`.
2. Provision the security-writer password, matching audit signing key, rate-limit pepper, and provider key. Do not print them.
3. Insert the approved provider row and the USD price card on `mediaiq-academic` only, after a separate database approval.
4. Import `kishdaswani-lab/MediaIQ-Assignment` into Vercel Hobby. Production branch `main`. Node.js 24. Build command `npm run build`.
5. Enter the eight environment variables in the Vercel dashboard.
6. Deploy. Record the HTTPS origin.
7. Set `SITE_URL` to that origin. Set the academic Auth Site URL to the same origin. Allow `/auth/confirm/enroll` and `/auth/confirm/recovery`.
8. Open the live URL in a private browser. Create an evaluator account. Confirm email. Enroll an authenticator.
9. Upload the Harbor CSV. Confirm the calculated figures. Generate one AI Summary. Ask `Which channel has the higher click-through rate?`. Confirm the answer and evidence references. Reload and confirm the saved results remain.

The current readiness record is `academic-hosted-readiness.md`.
