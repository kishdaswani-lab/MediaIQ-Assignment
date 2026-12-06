# MediaIQ Campaign Evidence Explainer

MediaIQ's submitted product is the Campaign Evidence Explainer. It is not the full MediaIQ platform.

## Problem and user

A marketing user has one campaign CSV and needs to explain what that file supports. A general explanation can add causes, benchmarks, and results the file never measured.

## Differentiating angle

The application calculates the evidence. MIA can explain or compare from that evidence, or refuse a figure the file does not support. The Monday MVP does not display recommendations, optimize a budget, forecast, or execute a campaign.

## MVP features

- Sign-in with a confirmed email, verified TOTP, and an AAL2 session.
- One owner-scoped CSV upload. An invalid file is rejected in full.
- Exact decimal totals for the file, channels, and campaigns. Zero-denominator and inexact rates are omitted.
- Guided and Advanced views of the same figures.
- MIA questions about the saved summary. The CSV is not sent to the model.
- Owner deletion of the source text, summary, and latest exchange together.

Commercial, Audience, Cross-Media, Intelligence, Reports, and Media Planner state that their data is not connected. They are not working analytics modules.

## Technology

Next.js 16 App Router, React 19, TypeScript, and Supabase Auth. Campaign evidence uses that user's verified session. PostgreSQL applies the session identity through `auth.uid()`. The provider path is OpenAI-shaped and is inactive unless `MEDIAIQ_OPENAI_API_KEY` is set. No production model is selected. The isolated Auth test is [docs/submission/supabase-auth-integration-verification.md](docs/submission/supabase-auth-integration-verification.md).

## Architecture

Authentication, CSV validation, calculation, storage, MIA, and deletion are described in [docs/submission/architecture.md](docs/submission/architecture.md). The approved behavior is [docs/submission/spec.md](docs/submission/spec.md). Owner decisions are [docs/submission/owner-decision-register.md](docs/submission/owner-decision-register.md), version 1.3.

## Screenshots

The local demonstration screenshots and their limits are in [docs/submission/evidence/index.md](docs/submission/evidence/index.md). They show `http://127.0.0.1:3000`. They are not a live deployment.

## AI capability

MIA is implemented. A supported question is sent only when a provider client exists. In the local demonstration the provider key was unset, so the question stayed pending: "This question is waiting for provider authorization." A recommendation request was refused by the server. No live model answer and no live follow-up were demonstrated. The approved packet includes quality notes. The current builder does not add that separate block. The screen still shows omission reasons.

## Deployment status

This repository has no live URL. Vercel is the selected host in the decision register. That selection is not a deployment. Hosted environment variables are not configured by this repository. There is no production monitoring. The hosted database readiness package recommends conditional go and is not authorization to migrate: [hosted-database-migration-readiness.md](docs/submission/hosted-database-migration-readiness.md).

## Academic documents

- [Submission index](docs/submission/academic-submission.md)
- [One-page PRD](docs/submission/prd.md)
- [Idea validation](docs/submission/idea-validation.md)
- [Traceability](docs/submission/traceability.md)
- [Local demonstration](docs/submission/local-demonstration-closeout.md)
- [Limitations](docs/submission/limitations.md)
- [Checklist](docs/submission/submission-checklist.md)

## GitHub Actions

The workflow is [.github/workflows/ci.yml](.github/workflows/ci.yml). On pull requests and pushes to `main` it uses Node.js 24 and runs `npm ci`, `npm test`, `npm run lint`, `npx next typegen`, `npx tsc --noEmit`, and `npm run build`. Node.js 24 matches the type-stripping flag used by `npm test`. The build uses public placeholder Supabase values. It does not deploy and it does not call a model provider. The run for `ddbe6a5` completed successfully: [CI run 47531648688](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/47531648688). Earlier runs on Node.js 20 exited before the suite started.

## Implemented walkthrough

1. Create an account with email and password, confirm the email address, enroll an authenticator app, and sign in.
2. Upload one UTF-8 CSV with the columns `date`, `campaign`, `channel`, `spend`, `impressions`, and `clicks`. Optional columns are `conversions`, `revenue`, and `currency`. An invalid CSV is rejected in full. Nothing from that file is stored or sent to the model. Counts and money stay exact decimal text. Rates are omitted when the divisor is zero or when the rate is not exact. The application does not convert currency.
3. Open Performance. That page is the saved-evidence library for this account. The Overview page does not show evidence-derived figures.
4. Open one evidence record and ask MIA. When a provider call is dispatched, the model receives the calculated summary, the question, and, when one exists, the latest validated exchange. It does not receive the CSV. Without a provider key, a supported question stays pending and no answer is invented. The server checks references before showing a figure.
5. Delete that evidence. Deletion removes the stored file text, summary, and latest exchange together.
6. Open Reservations to release an eligible reserved hold. Releasing the hold does not prove that the provider received the request, billed it, or settled it. Unknown provider billing does not by itself record a charge.
7. Open Settings to manage the authenticator factor.

## Unconnected pages

Commercial, Audience, Cross-Media, Intelligence, Reports, and Media Planner state that their data is not connected. They are not working analytics modules or integrations.

## Authentication and access

A password alone does not open the workspace. Protected pages require a confirmed email, a verified TOTP factor, and an authenticator assurance level 2 session. Password reset changes the password and still requires the authenticator. Public pages are login, signup, password reset, and the MFA screens. Authentication email links return through `/auth/confirm/enroll` and `/auth/confirm/recovery`.

## Installation and local setup

Node.js 24 and npm are required. `npm test` passes `--experimental-strip-types`, and the Node.js 20 runner rejected that command before any test ran. Docker is required for the local Supabase stack. `npm test`, `npm run lint`, `npx next typegen`, and `npx tsc --noEmit` can run without Docker or a completed `.env.local`. A live evidence and MIA walkthrough needs the local stack and server credentials.

```bash
npm install
```

Copy `.env.example` to `.env.local` and replace the placeholders. `.env.local` stays untracked. After the local stack is running, `npx supabase status` shows the project URL and publishable key for the two `NEXT_PUBLIC_` variables. Do not commit real keys.

```bash
npx supabase start
npm run dev
```

The local Auth configuration uses `http://127.0.0.1:3000`. `SITE_URL` can stay empty during local development. `next.config.ts` sets `allowedDevOrigins` to `127.0.0.1` so the Next.js development server will load its client resources for that host. That setting applies to the development server. It is not a production origin allow-list. The local API listens on port 54321, the database on port 54322, and Studio on port 54323. The local database container is `supabase_db_MediaIQ`. The database pooler stays disabled. Its configured port is 54328 so that setting cannot use the protected disposable database ports 54329 through 54334. Do not reset that database as part of ordinary startup.

No seed data is supplied. `[db.seed]` is disabled in `supabase/config.toml`. `npx supabase start` is the documented local startup command.

`MEDIAIQ_EVIDENCE_DATABASE_URL` must authenticate as `mediaiq_evidence_writer`, the role created by the campaign evidence migration. That migration does not set the role password. `scripts/provision-local-env.mjs` is a local-only procedure for the running `supabase_db_MediaIQ` container. It sets the evidence-writer and security-writer passwords through the local `postgres` role, copies the existing audit signing key, generates the rate-limit pepper, and writes `.env.local` without printing those values. It refuses to overwrite an existing `.env.local`. It does not set a provider key. `docs/security/credential-provisioning.md` remains a separate, untested interactive procedure for the security roles and is not a production runbook.

The application refuses `MEDIAIQ_EVIDENCE_DATABASE_URL` when `NODE_ENV` is `production`, and when `VERCEL_ENV` is `production` or `preview`. Campaign evidence and MIA cannot use that connection in those environments until that restriction is deliberately changed.

## Automated validation

Recorded for this submission. The same commands were run again on 5 December 2026 while publishing the repository:

- `npm test`: 202 tests passed, 34 suites, zero failures.
- `npm run lint`: passed with no findings.
- `npx next typegen`: passed.
- `npx tsc --noEmit`: passed.

`npm run build` passed. Next.js 16.4.6 completed the production build, its TypeScript check passed, and it generated 22 static pages. The only reported warning was npm's `Unknown env config "devdir"`. No application build errors were reported. This local build does not validate deployment, hosted Supabase, production credentials, or production database security.

A signed-in browser walkthrough on `http://127.0.0.1:3000` verified upload, whole-file rejection, exact decimal display in Guided and Advanced views, the owner-scoped library, a provider-free pending question, recommendation refusal, and deletion of that demonstration evidence. The recorded evidence index is `docs/submission/local-demonstration-closeout.md`. Live provider dispatch, a live model answer, and a live follow-up were not tested. The evidence UI shows omitted-rate reasons. The current model packet does not add a separate quality-notes block, so this walkthrough does not show that the model receives quality notes. The approved specification still lists quality notes in the packet. That difference is an implementation gap.

`npm test` includes the authentication policy tests, the audit-signature tests, the security-writer test, a security-migration file test, the evidence parser, calculation, action, service, and pool tests, the evidence display and performance-panel tests, the MIA tests, and the reservation-release test. Automated provider tests are mocked. `npm test` does not call a live model provider, and it does not run the SQL scripts under `supabase/tests/`. Those SQL scripts are local transaction tests. Do not point them at a database that holds evidence you need to keep.

`src/server/auth/writer.test.ts` runs under `npm test`. It is excluded from the TypeScript program because Node loads it with an explicit `.ts` import. The same exclusion covers the other directly loaded `.ts` tests.

Run `npx next typegen` before `npx tsc --noEmit`. GitHub Actions runs those checks and `npm run build`. It does not run the SQL scripts under `supabase/tests/`. The workflow has no production credentials and does not migrate a database.

## Database migration evidence and security limitations

All 24 current working-tree migrations were rehearsed on fresh disposable PostgreSQL 17.12 environments. The current record is `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md`. Its status is: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

`docs/security/postgres-17-tested-migration-baseline.md` is historical. Its hashes for migrations 5, 8, and 10 are stale relative to the newer baseline. No hosted Supabase migration was applied or verified.

Working-tree migration revisions must not be applied to a database that may already have applied older versions without an explicit migration or deployment decision. Schema changes for a fresh database belong in a new file under `supabase/migrations/`. Evidence is owned by the authenticated user, not by workspace membership. Workspace membership and business membership are separate.

These architecture decisions remain open, except where a later migration closed the November reservation finding:

- `mediaiq_migrator` retains persistent `ADMIN` membership on roles it created.
- The November baseline recorded `BYPASSRLS` on the reservation reader and counter. Later migrations remove that bypass. The counter no longer selects usage rows. The count is two integers. See `docs/submission/final-security-acceptance.md`.
- Foundation tables have row-level security enabled and not forced.

A later disposable test passed both the owner-A and owner-B scenarios. Owner A saw only owner A's eligible reservation, and the separate owner-B case returned that eligible row only to owner B. Private reservation functions still receive an owner argument. Runtime roles cannot execute those private signatures. Public wrappers pass the session identity. The November test does not approve the old reader `BYPASSRLS`.

## Production and deployment status

Local validation and the disposable PostgreSQL rehearsal are not production approval. Hosted Supabase permissions and deployment have not been approved or verified. This repository does not contain a completed production deployment.

The application is a Next.js App Router project. It is not deployed. The executable sequence, environment-variable names, rollback, and open database findings are in [docs/submission/production-readiness.md](docs/submission/production-readiness.md). The security alternatives, provider comparison, and release gates are in [docs/submission/database-security-options.md](docs/submission/database-security-options.md), [docs/submission/provider-comparison.md](docs/submission/provider-comparison.md), and [docs/submission/production-release-gates.md](docs/submission/production-release-gates.md). None of those notes selects a model or applies a database change.

`GET /api/health` returns process liveness only. It does not check the database or a model provider. Responses set `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, and `X-DNS-Prefetch-Control`. `Strict-Transport-Security` is added when Vercel sets `VERCEL=1`.

A deployment still needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the hosted project, a public HTTPS `SITE_URL` with no path or query, redirect URLs for `/auth/confirm/enroll` and `/auth/confirm/recovery`, and confirmation and recovery email from the hosted project. `MEDIAIQ_SECURITY_DATABASE_URL` must use `mediaiq_security_writer`, with its password provisioned outside migration SQL. `MEDIAIQ_AUDIT_SIGNING_KEY`, `MEDIAIQ_AUDIT_SIGNING_KEY_ID`, and `MEDIAIQ_RATE_LIMIT_PEPPER` are server-only. The operator password is not an application environment variable and must not be set on Vercel. `MEDIAIQ_OPENAI_API_KEY` is server-only. There is no second model provider. `MEDIAIQ_EVIDENCE_DATABASE_URL` remains unused in production and preview.

A production process must set a valid HTTPS `SITE_URL`. Local HTTP is accepted only for `localhost` and `127.0.0.1` outside production. Local development rate limits share one client identity, `local`. A Vercel deployment uses one validated address from `x-vercel-forwarded-for` and rejects the attempt when that address is missing or invalid.
