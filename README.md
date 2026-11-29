# MediaIQ

## What MediaIQ is

MediaIQ is a media intelligence application. The implemented product is the Campaign Evidence Explainer. A signed-in user uploads one campaign CSV. The server validates the whole file, calculates descriptive totals, and shows those totals with their limits.

MIA, the Media Intelligence Assistant, answers factual questions from one saved evidence record. It can explain a supported figure, compare supported metrics and periods, cite the evidence it used, and identify a question the evidence does not support. It does not plan, recommend, forecast, predict, or execute campaign changes. MIA is opened from that evidence record. The separate Intelligence page is not MIA.

The four intelligence pillars, Recommendation Engine, and AI Media Planner are not part of this application.

## Implemented walkthrough

1. Create an account with email and password, confirm the email address, enroll an authenticator app, and sign in.
2. Upload one UTF-8 CSV with the columns `date`, `campaign`, `channel`, `spend`, `impressions`, and `clicks`. Optional columns are `conversions`, `revenue`, and `currency`. An invalid CSV is rejected in full. Nothing from that file is stored or sent to the model. Counts and money stay exact decimal text. Rates are omitted when the divisor is zero. The application does not convert currency.
3. Open Performance. That page is the saved-evidence library for this account. The Overview page does not show evidence-derived figures.
4. Open one evidence record and ask MIA. The model receives the calculated summary and the question. It does not receive the CSV. The server checks references before showing a figure. `MEDIAIQ_OPENAI_API_KEY` is required only for a live provider-backed question.
5. Delete that evidence. Deletion removes the stored file text, summary, and latest exchange together.
6. Open Reservations to release an eligible reserved hold. Releasing the hold does not prove that the provider received the request, billed it, or settled it. Unknown provider billing does not by itself record a charge.
7. Open Settings to manage the authenticator factor.

## Unconnected pages

Commercial, Audience, Cross-Media, Intelligence, Reports, and Media Planner state that their data is not connected. They are not working analytics modules or integrations.

## Authentication and access

A password alone does not open the workspace. Protected pages require a confirmed email, a verified TOTP factor, and an authenticator assurance level 2 session. Password reset changes the password and still requires the authenticator. Public pages are login, signup, password reset, and the MFA screens. Authentication email links return through `/auth/confirm/enroll` and `/auth/confirm/recovery`.

## Installation and local setup

Node.js 20 or newer and npm are required. Docker is required for the local Supabase stack. `npm test`, `npm run lint`, `npx next typegen`, and `npx tsc --noEmit` can run without Docker or a completed `.env.local`. A live evidence and MIA walkthrough needs the local stack and server credentials.

```bash
npm install
```

Copy `.env.example` to `.env.local` and replace the placeholders. `.env.local` stays untracked. After the local stack is running, `npx supabase status` shows the project URL and publishable key for the two `NEXT_PUBLIC_` variables. Do not commit real keys.

```bash
npx supabase start
npm run dev
```

The local Auth configuration uses `http://127.0.0.1:3000`. `SITE_URL` can stay empty during local development. The local API listens on port 54321, the database on port 54322, and Studio on port 54323. The local database container is `supabase_db_MediaIQ`. Do not reset that database as part of ordinary startup.

No seed data is supplied. `[db.seed]` is disabled in `supabase/config.toml`. `npx supabase start` is the documented local startup command.

`MEDIAIQ_EVIDENCE_DATABASE_URL` must authenticate as `mediaiq_evidence_writer`, the role created by the campaign evidence migration. That migration does not set the role password. This repository does not yet provide a verified local password-provisioning procedure for that role. `docs/security/credential-provisioning.md` describes a separate security-writer procedure, and that procedure is explicitly untested. Neither procedure is a verified runbook.

The application refuses `MEDIAIQ_EVIDENCE_DATABASE_URL` when `NODE_ENV` is `production`, and when `VERCEL_ENV` is `production` or `preview`. Campaign evidence and MIA cannot use that connection in those environments until that restriction is deliberately changed.

## Automated validation

Recorded for this submission:

- `npm test`: 150 tests passed, 23 suites, zero failures.
- `npm run lint`: passed with no findings.
- `npx next typegen`: passed.
- `npx tsc --noEmit`: passed.

`npm run build` passed. Next.js 16.4.6 completed the production build, its TypeScript check passed, and it generated 22 static pages. The only reported warning was npm's `Unknown env config "devdir"`. No application build errors were reported. This local build does not validate deployment, hosted Supabase, production credentials, or production database security.

`npm test` includes the authentication policy tests, the audit-signature tests, the security-writer test, a security-migration file test, the evidence parser and calculation tests, the MIA tests, and the reservation-release test. Automated provider tests are mocked. `npm test` does not call a live model provider, and it does not run the SQL scripts under `supabase/tests/`. Those SQL scripts are local transaction tests. Do not point them at a database that holds evidence you need to keep.

`src/server/auth/writer.test.ts` runs under `npm test`. It is excluded from the TypeScript program because Node loads it with an explicit `.ts` import. The same exclusion covers the other directly loaded `.ts` tests.

Run `npx next typegen` before `npx tsc --noEmit`. GitHub Actions, in `.github/workflows/ci.yml`, runs `npm ci`, `npm test`, `npm run lint`, `npx next typegen`, and `npx tsc --noEmit` on pulls and on pushes to `main`. It does not run `npm run build` or the SQL tests. The workflow has no production credentials and does not migrate a database.

## Database migration evidence and security limitations

All 24 current working-tree migrations were rehearsed on fresh disposable PostgreSQL 17.12 environments. The current record is `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md`. Its status is: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

`docs/security/postgres-17-tested-migration-baseline.md` is historical. Its hashes for migrations 5, 8, and 10 are stale relative to the newer baseline. No hosted Supabase migration was applied or verified.

Working-tree migration revisions must not be applied to a database that may already have applied older versions without an explicit migration or deployment decision. Schema changes for a fresh database belong in a new file under `supabase/migrations/`. Evidence is owned by the authenticated user, not by workspace membership. Workspace membership and business membership are separate.

These architecture decisions remain open:

- `mediaiq_migrator` retains persistent `ADMIN` membership on roles it created.
- `mediaiq_mia_reservation_reader` and `mediaiq_mia_reservation_counter` have `BYPASSRLS`.
- Foundation tables have row-level security enabled and not forced.

A later disposable test passed both the owner-A and owner-B scenarios. Owner A saw only owner A's eligible reservation, and the separate owner-B case returned that eligible row only to owner B. `private.list_eligible_mia_reservations` filters using the supplied `p_owner_id`. It does not independently authenticate the caller. The application session supplies the authenticated user id. The test does not approve reader `BYPASSRLS`.

## Production and deployment status

Local validation and the disposable PostgreSQL rehearsal are not production approval. Hosted Supabase permissions and deployment have not been approved or verified. This repository does not contain a completed production deployment.

The application is a Next.js App Router project. A deployment still needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the hosted project, a public HTTPS `SITE_URL` with no path or query, redirect URLs for `/auth/confirm/enroll` and `/auth/confirm/recovery`, and confirmation and recovery email from the hosted project. `MEDIAIQ_SECURITY_DATABASE_URL` must use `mediaiq_security_writer`, with its password provisioned outside migration SQL. `MEDIAIQ_AUDIT_SIGNING_KEY`, `MEDIAIQ_AUDIT_SIGNING_KEY_ID`, and `MEDIAIQ_RATE_LIMIT_PEPPER` are server-only. The operator password is not an application environment variable and must not be set on Vercel. `MEDIAIQ_OPENAI_API_KEY` is server-only. There is no second model provider. `MEDIAIQ_EVIDENCE_DATABASE_URL` remains unused in production and preview.

A production process must set a valid HTTPS `SITE_URL`. Local HTTP is accepted only for `localhost` and `127.0.0.1` outside production. Local development rate limits share one client identity, `local`. A Vercel deployment uses one validated address from `x-vercel-forwarded-for` and rejects the attempt when that address is missing or invalid.
