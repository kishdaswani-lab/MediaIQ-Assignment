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

MIA is implemented. A supported question is sent only when a provider client exists and the local experiment authorizes the dispatch. The Harbor experiment produced two live answers and then stopped when a summary response hit the 500-token output ceiling. A recommendation request is refused by the server. Milestone 40 validates Ask MIA and AI Summary with synthetic provider responses and does not add a live call. The approved packet includes quality notes from the saved summary. The screen lists those notes. The model text uses short tokens for them.

## Deployment status

There is no verified live URL. Vercel is the selected host. The repository is not linked to a Vercel project, and this tree has not been deployed. Evidence and Ask MIA use the signed-in Supabase session. They do not use `MEDIAIQ_EVIDENCE_DATABASE_URL`, and that variable stays refused in production and preview. The academic database is `mediaiq-academic`. See [docs/submission/academic-deployment-recommendation.md](docs/submission/academic-deployment-recommendation.md). Deployment still needs separate owner approval. The current readiness record is [docs/submission/academic-hosted-readiness.md](docs/submission/academic-hosted-readiness.md).

`GET /api/health` reports process liveness only. Saved AI usage and cost appear on the evidence page after a real send. Those checks are not an external uptime monitor.

## Academic documents

- [Submission index](docs/submission/academic-submission.md)
- [One-page PRD](docs/submission/prd.md)
- [Idea validation](docs/submission/idea-validation.md)
- [Traceability](docs/submission/traceability.md)
- [Local demonstration](docs/submission/local-demonstration-closeout.md)
- [Limitations](docs/submission/limitations.md)
- [Checklist](docs/submission/submission-checklist.md)
- [Evaluator runbook](docs/submission/mediaiq-evaluator-runbook.md)
- [Vercel environment checklist](docs/submission/vercel-environment-checklist.md)
- [Academic deployment recommendation](docs/submission/academic-deployment-recommendation.md)
- [Academic hosted readiness](docs/submission/academic-hosted-readiness.md)
- [Two-minute demo script](docs/submission/two-minute-demo-script.md)
- [Reflection](docs/submission/reflection.md)

## GitHub Actions

The workflow is [.github/workflows/ci.yml](.github/workflows/ci.yml). On pull requests and pushes to `main` it uses Node.js 24 and runs `npm ci`, `npm test`, `npm run lint`, `npx next typegen`, `npx tsc --noEmit`, and `npm run build`. Node.js 24 matches the type-stripping flag used by `npm test`. The build uses public placeholder Supabase values. It does not deploy and it does not call a model provider. The run for `d7d9b7b` completed successfully: [CI run 49798191749](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/49798191749).

## Implemented walkthrough

1. Create an account with email and password, confirm the email address, enroll an authenticator app, and sign in.
2. Upload one UTF-8 CSV with the columns `date`, `campaign`, `channel`, `spend`, `impressions`, and `clicks`. Optional columns are `conversions`, `revenue`, and `currency`. An invalid CSV is rejected in full. Nothing from that file is stored or sent to the model. Counts and money stay exact decimal text. Rates are omitted when the divisor is zero or when the rate is not exact. The application does not convert currency.
3. Open Performance. That page is the saved-evidence library for this account. The Overview page does not show evidence-derived figures.
4. Open one evidence record and ask MIA. When a provider call is dispatched, the model receives the calculated summary, the question, and, when one exists, the latest validated exchange. It does not receive the CSV. Without a provider key, a supported question stays pending and no answer is invented. The server checks references before showing a figure. A performance summary uses a compact code schema. The server still renders every figure from the saved summary.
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

Public repository: [https://github.com/kishdaswani-lab/MediaIQ-Assignment](https://github.com/kishdaswani-lab/MediaIQ-Assignment).

Recorded again on 19 December 2026 on the local working tree with the untracked leftover scripts still present:

- `npm test`: 316 tests, 314 passed, 0 failed, 2 skipped.
- `npm run lint`: passed.
- `npx next typegen`: passed.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed.

The two skipped tests are live database cases that stay skipped unless their disposable URLs are set. The leftover scripts remain untracked and are excluded from lint and TypeScript. Those leftovers are not on GitHub `main`.

The 19 December 2026 production build generated 23 pages. This local build does not validate deployment, hosted Supabase, production credentials, or production database security.

A signed-in browser walkthrough on `http://127.0.0.1:3000` verified upload, whole-file rejection, exact decimal display in Guided and Advanced views, the owner-scoped library, a provider-free pending question, recommendation refusal, and deletion of that demonstration evidence. The recorded evidence index is `docs/submission/local-demonstration-closeout.md`. Later, the Harbor experiment recorded two live answers and one rejected summary. Those results are in `docs/submission/milestone-39-controlled-live-mia-validation.md`. Milestone 40 does not add another live call. The evidence page lists quality notes from the saved summary. The model packet sends those notes as short tokens and names the tokens in the instructions. It does not send the CSV.

`npm test` includes the authentication policy tests, the audit-signature tests, the security-writer test, a security-migration file test, the evidence parser, calculation, action, service, and pool tests, the evidence display and performance-panel tests, the MIA tests, and the reservation-release test. Automated provider tests are mocked. `npm test` does not call a live model provider, and it does not run the SQL scripts under `supabase/tests/`. Those SQL scripts are local transaction tests. Do not point them at a database that holds evidence you need to keep.

`src/server/auth/writer.test.ts` runs under `npm test`. It is excluded from the TypeScript program because Node loads it with an explicit `.ts` import. The same exclusion covers the other directly loaded `.ts` tests.

Run `npx next typegen` before `npx tsc --noEmit`. GitHub Actions runs those checks and `npm run build`. It does not run the SQL scripts under `supabase/tests/`. The workflow has no production credentials and does not migrate a database.

## Database migration evidence and security limitations

Migration `20261209153000_experiment_dispatch_guardrails.sql`, SHA-256 `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6`, is applied once on the local assignment database in container `supabase_db_MediaIQ`, catalog `postgres`, port 54322. It adds the experiment tables and `public.authorize_experiment_dispatch`. It does not insert an experiment. The application calls that function before any provider request. `authenticated` cannot execute `public.claim_mia_dispatch(uuid)`. Migration `20261209211500_approve_harbor_experiment.sql`, SHA-256 `2346D87A95A9E356028350BD0015501414483C8201A22692CB9C12D55D8AA7CF`, is applied once on that same local database. It defines `public.approve_harbor_experiment()` for the signed-in Harbor owner and does not grant `authenticated` insert on the experiment table. The Harbor evidence page calls that function. This is not a hosted migration and not a production deployment. Migration `20261210010000_approve_bounded_summary_experiment.sql`, SHA-256 `08CED3BA5A436E913FE31A2C51F18DDCACE74A718300517EF5B3A89838706FA1`, is applied once on that same local database. It defines a one-dispatch, USD 0.00055 approval function and does not insert an experiment by itself. Migration `20261210143000_approve_bounded_question_experiment.sql`, SHA-256 `8A3B7229564F6ADF38E61BB3132F6D3072D518DB259DFEE3914E72876EA9FDC0`, is applied once on that same local database. It adds one fixed clicks-comparison approval and does not insert an experiment by itself. The later local execution approved one experiment and made one provider attempt. That attempt stored no HTTP response and no answer. The stored record does not prove the provider never received it. Milestone 44 classifies later transport failures without making another provider call. Migration `20261210180000_mia_delivery_state.sql`, SHA-256 `EA2F862D6706528C96BD53F7D6C10C746B4C9520D6F0C92F708CF463EE0315D6`, is applied once on that same local database. It records delivery state and refuses to release an ambiguous reservation. It does not rewrite the historical request. A later signed-in summary on a new copy of the Harbor file failed during TLS, before the request was sent. No summary text was stored, and the reservation was released. Ask MIA was not dispatched again. Migration `20261210200000_purpose_aware_experiment_approval.sql`, 23,342 bytes, SHA-256 `4F76C511BBD30AEC82072B66CBBF5C82F4F2974701F8BD7D87A4F67A9F0DE5B9`, is not applied. Disposable tests show one summary experiment and one Ask MIA experiment can be approved on the same evidence without changing a locked experiment. The working database still uses the earlier functions.

Earlier migrations were rehearsed on disposable PostgreSQL 17.12. The November record is `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md`. Its status remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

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
