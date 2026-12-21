# MediaIQ Campaign Evidence Explainer

MediaIQ's submitted product is the Campaign Evidence Explainer. It explains one uploaded campaign CSV from calculated evidence. It is not the full MediaIQ marketing-intelligence platform.

**Production application:** [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app)

**Public repository:** [https://github.com/kishdaswani-lab/MediaIQ-Assignment](https://github.com/kishdaswani-lab/MediaIQ-Assignment)

## Problem and user

A marketing user has one campaign CSV and needs to explain what that file supports. A general explanation can add causes, benchmarks, and results the file never measured.

The target user is an authenticated marketer who uploads that export, reviews the calculated figures, and asks evidence-grounded questions about the saved result.

## Differentiating angle

The application calculates the evidence. MIA can explain or compare from that saved evidence, or refuse a figure the file does not support. The academic MVP does not display recommendations, optimize a budget, forecast, or execute a campaign.

## Working MVP features

- Sign-up, email confirmation, TOTP authenticator enrollment, and an AAL2 session.
- One owner-scoped CSV upload. An invalid file is rejected in full.
- Exact decimal totals for the file, channels, and campaigns. Zero-denominator and inexact rates are omitted.
- Guided and Advanced views of the same figures.
- AI Summary grounded in the saved summary. The model selects a dimension and metric. MediaIQ verifies the facts and writes the narrative.
- Ask MIA questions about the saved summary. The CSV is not sent to the model.
- Review, approval, and one provider send for each Summary or Ask MIA request.
- Owner deletion of the source text, summary, and latest exchange together.

Commercial, Audience, Cross-Media, Intelligence, Reports, and Media Planner state that their data is not connected. They are not working analytics modules.

## Hosted production use

Open [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app). Create your own account, confirm the email, enroll an authenticator, and upload your own CSV.

Evaluator materials:

- [Evaluator task walkthrough](docs/submission/evaluator-task-walkthrough.md)
- [Evaluator runbook](docs/submission/mediaiq-evaluator-runbook.md)
- [Evaluator sample CSV](docs/submission/evaluator-sample-campaign.csv)
- Direct sample download: [evaluator-sample-campaign.csv](https://raw.githubusercontent.com/kishdaswani-lab/MediaIQ-Assignment/main/docs/submission/evaluator-sample-campaign.csv)

The hosted application uses the academic Supabase environment. Production Ask MIA has answered `Which channel has more clicks?` with Search at 18,900 clicks and Social at 6,300 clicks. Production AI Summary has completed and persisted its result.

## Technology and architecture

Next.js 16 App Router, React 19, TypeScript, and Supabase Auth. Campaign evidence uses the signed-in user's verified session. PostgreSQL applies that identity through `auth.uid()`. The hosted MIA path uses the configured OpenAI-compatible provider and the application model `gpt-6-luna`.

- [Architecture notes](docs/submission/architecture.md)
- [Specification](docs/submission/spec.md)
- [Owner decision register](docs/submission/owner-decision-register.md), version 1.3

## Authentication and security

A password alone does not open the workspace. Protected pages require a confirmed email, a verified TOTP factor, and an authenticator assurance level 2 session. Password reset changes the password and still requires the authenticator. Public pages are login, signup, password reset, and the MFA screens. Authentication email links return through `/auth/confirm/enroll` and `/auth/confirm/recovery`.

Evidence belongs to the authenticated owner. Reads, questions, and deletes filter by that owner.

## GitHub Actions

The workflow is [.github/workflows/ci.yml](.github/workflows/ci.yml). On pull requests and pushes to `main` it uses Node.js 24 and runs `npm ci`, a committed-secret scan, `npm test`, the role-transition security test, `npm run lint`, `npx next typegen`, `npx tsc --noEmit`, and `npm run build`. The build uses public placeholder Supabase values. CI does not deploy and does not call a model provider.

The latest successful run is [CI run 25](https://github.com/kishdaswani-lab/MediaIQ-Assignment/actions/runs/50801616163) for commit `e0f4676e87813f274c6e5c61e9fc82c08bffadc9`.

## Installation and local development

Hosted evaluation uses the production URL above. Local development is a separate path.

Node.js 24 and npm are required. Docker is required for the local Supabase stack. `npm test`, `npm run lint`, `npx next typegen`, and `npx tsc --noEmit` can run without Docker or a completed `.env.local`. A local evidence and MIA walkthrough needs the local stack and server credentials.

```bash
npm install
```

Copy `.env.example` to `.env.local` and replace the placeholders. `.env.local` stays untracked. After the local stack is running, `npx supabase status` shows the project URL and publishable key for the two `NEXT_PUBLIC_` variables. Do not commit real keys.

```bash
npx supabase start
npm run dev
```

The local Auth configuration uses `http://127.0.0.1:3000`. `SITE_URL` can stay empty during local development. The local API listens on port 54321, the database on port 54322, and Studio on port 54323. Do not reset the local database as part of ordinary startup.

No seed data is supplied. `npx supabase start` is the documented local startup command. `scripts/provision-local-env.mjs` is a local-only procedure for the running local database container. It writes `.env.local` without printing secrets and refuses to overwrite an existing `.env.local`.

## Academic documents

- [Submission index](docs/submission/academic-submission.md)
- [One-page PRD](docs/submission/prd.md)
- [Idea validation and product research](docs/submission/idea-validation.md)
- [Architecture](docs/submission/architecture.md)
- [Specification](docs/submission/spec.md)
- [Evaluator walkthrough](docs/submission/evaluator-task-walkthrough.md)
- [Evaluator runbook](docs/submission/mediaiq-evaluator-runbook.md)
- [Evaluator sample CSV](docs/submission/evaluator-sample-campaign.csv)
- [Two-minute demo script](docs/submission/two-minute-demo-script.md)
- [Two-minute production demo](https://www.youtube.com/watch?v=KgwrjNBFGVw)
- [v2 GitHub issue #2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2)
- [Reflection](docs/submission/reflection.md)
- [Submission checklist](docs/submission/submission-checklist.md)
- [Limitations](docs/submission/limitations.md)

The two-minute production recording is VERIFIED COMPLETE. It is a silent, captioned production walkthrough. The local video file is `recordings/mediaiq-two-minute-production-demo.mp4`. The YouTube URL is [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw). The accompanying WebVTT caption file exists locally at `recordings/mediaiq-two-minute-production-demo.vtt`. Both recording files remain untracked, so they are not publicly accessible from this repository.

Evaluator-accessible YouTube playback is VERIFIED COMPLETE. The verification method was successful signed-out incognito playback of [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw).

The GitHub v2 issue is VERIFIED COMPLETE and OPEN: [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2), `Answer exact campaign comparison questions from saved evidence`.

## Known limitations and future scope

- Ask MIA recognizes controlled question patterns. A differently worded question may be refused.
- Channel comparison questions currently support two-channel comparisons for selected metrics.
- Mixed-currency amounts are not combined.
- Missing conversions or revenue are not treated as zero.
- `GET /api/health` reports process liveness only. It does not check the database, authentication, or a model provider.
- The local recording files `recordings/mediaiq-two-minute-production-demo.mp4` and `recordings/mediaiq-two-minute-production-demo.vtt` remain untracked.
- Primary user interviews and independently re-checked market evidence are not part of this submission.

Future academic-scope work can add a more complete evidence export or additional exact, evidence-grounded question forms. Recommendations, forecasting, live marketing connectors, billing, and the later platform modules remain outside this MVP.
