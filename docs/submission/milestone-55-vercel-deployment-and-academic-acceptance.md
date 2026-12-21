# Milestone 55: Vercel deployment and academic acceptance

**Superseded snapshot.** The sections after Current status record the pre-deployment academic acceptance state. Do not treat those historical outstanding items as the current assignment state.

## Current status

- Production application: [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app)
- Two-minute production recording: VERIFIED COMPLETE
- Evaluator-accessible YouTube playback: VERIFIED COMPLETE, based on successful signed-out incognito playback of [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw)
- GitHub issue [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2): VERIFIED COMPLETE and OPEN

## Historical record

**Deployment: NOT READY**

**Real AI functionality on a hosted application: FAIL**

**Academic submission: INCOMPLETE**

No Vercel deployment was created. No hosted migration was applied. No hosted provider request was made. The local signed-in AI results from milestones 53 and 54 remain local evidence. They are not a live URL.

The Owner Decision Register v1.3 was not edited.

## Why deployment stopped

The published GitHub commit is `0f04d37` on `main`. That commit does not contain the request-scoped Ask MIA approval, the later migrations, or the current evidence page. `git status` shows a large uncommitted working tree. Publishing it, changing repository visibility, and pushing were not executed because this milestone requires owner confirmation of the exact publication action.

There is no `.vercel` directory and no linked Vercel project. Deploying the current public commit would ship an application that cannot approve a new user-typed question.

Evidence and Ask MIA already use the signed-in Supabase session. They do not need `MEDIAIQ_EVIDENCE_DATABASE_URL`. That variable remains refused in production and preview. Lifting that refusal was not required and was not done.

Local Harbor evidence was not copied to a hosted project.

## Environment classification

The name-only checklist is `vercel-environment-checklist.md`. Public configuration is the Supabase URL and publishable key. Server-only secrets are the security-writer URL, audit signing key, rate-limit pepper, and provider key. `SITE_URL` is server configuration and must be the HTTPS deployment origin. `MEDIAIQ_EVIDENCE_DATABASE_URL` is development-only and must not be set on Vercel. The service-role key and the operator password are not application variables.

Provider calls stay in `src/server/mia/provider.ts`. That file reads `MEDIAIQ_OPENAI_API_KEY` and does not reference `NEXT_PUBLIC_`.

## Hosted migration plan

This is a plan. It is not approval, and it was not executed.

The December readiness note covers 27 files, ending at `20261206023000_hold_count_without_row_access.sql`. A clean hosted database needs those 27 files plus the 10 files below, in filename order. The local database already has the full history. The hosted catalog was not queried.

Four already-published migration files have an uncommitted local change that replaces `select pg_catalog.set_config('role', 'none', false);` with `reset role;`. They are `20261119151000`, `20261119152000`, `20261119160000`, and `20261119180000`. Do not publish or apply that edit until it is reviewed. Applied migration files should not be rewritten after a database has recorded them.

| File | SHA-256 | Effect | Rollback |
| --- | --- | --- | --- |
| `20261207073000_revoke_service_role_foundation_privileges.sql` | `97DBC8E06C5F11167F525B55DC2A052E78D42F86F2DB076DF5E2ED5C8557AB04` | Revokes service-role foundation privileges. | Restore from backup. |
| `20261208172000_preserve_validated_exchange_on_server_refusal.sql` | `A1CE10103FB2EF9147DC35CB367F839FB75F29EB1E0C3D2922107318002C96D2` | Keeps a validated exchange when the server refuses a later question. | Restore from backup. |
| `20261209153000_experiment_dispatch_guardrails.sql` | `EA7110074E13F285B7B6A1D758F190E0BF37058A9B24F72D6C1F6210D84664D6` | Adds experiment tables and dispatch authorization. | Restore from backup. |
| `20261209211500_approve_harbor_experiment.sql` | `2346D87A95A9E356028350BD0015501414483C8201A22692CB9C12D55D8AA7CF` | Adds the Harbor-owner approval function. It does not insert an experiment. | Restore from backup. |
| `20261210010000_approve_bounded_summary_experiment.sql` | `08CED3BA5A436E913FE31A2C51F18DDCACE74A718300517EF5B3A89838706FA1` | Adds one-dispatch summary approval at USD 0.00055. | Restore from backup. |
| `20261210143000_approve_bounded_question_experiment.sql` | `8A3B7229564F6ADF38E61BB3132F6D3072D518DB259DFEE3914E72876EA9FDC0` | Adds the historical fixed clicks-question approval. | Restore from backup. |
| `20261210180000_mia_delivery_state.sql` | `EA2F862D6706528C96BD53F7D6C10C746B4C9520D6F0C92F708CF463EE0315D6` | Records delivery state and refuses release of an ambiguous reservation. | Restore from backup. |
| `20261210200000_purpose_aware_experiment_approval.sql` | `4F76C511BBD30AEC82072B66CBBF5C82F4F2974701F8BD7D87A4F67A9F0DE5B9` | Separates summary and question experiments. | Restore from backup. |
| `20261213120000_summary_attempt_supersession.sql` | `F5F76A90C0B97881EEA3B95182DB530FEA5306171371C58A9E9AC06D09B687B4` | Allows one open summary attempt and keeps a completed summary closed. | Restore from backup. |
| `20261214120000_request_scoped_question_approval.sql` | `2C5DFF62012B58AF580999039F4C5BA56EBEF19D5A58B81DE1387ED7F9E11CBE` | Approves the stored question for one request. A different question needs a new approval. | Restore from backup. The rollback comment in the file is not a down migration. |

Required backup: a hosted backup taken before the first application migration, with a restore drill the owner accepts. This repository has no down migration. Rollback is restore, then promotion of the matching Vercel deployment.

Validation after an approved apply: `supabase migration list` shows local and remote versions aligned. The application role used by signed-in requests remains `authenticated` through the user session. Do not use the service role or a superuser to answer a question. Confirm an owner cannot read another owner's evidence through the application. Do not copy local demonstration rows into the hosted database.

Do not run `supabase db push` until the owner approves the target project, the backup, and these exact files.

## Vercel preparation

Framework is Next.js App Router. `npm run build` is the build. `npm ci` is the install. Output is the Next.js build. Provider calls are server actions, not browser fetches to the model. `GET /api/health` stays process liveness. Authentication callbacks are `/auth/confirm/enroll` and `/auth/confirm/recovery`. Production requires an HTTPS `SITE_URL`.

CI already runs tests, the role-transition test, lint, type generation, TypeScript, and a build with public placeholders. This milestone adds a tracked-file secret-shape check, `scripts/reject-committed-secrets.mjs`. It reports file paths and line numbers, not the matching text. It does not read `.env.local`.

## Monitoring

Availability is `GET /api/health`. It does not check the database, authentication, or the provider. Server errors will appear in Vercel runtime logs after a deployment exists. Failed AI requests, latency, token counts, and cost are stored on the evidence record and shown as Question usage after a real send. The health response and the usage screen do not include the provider key, session tokens, or the CSV. No external uptime account was created. No vendor analytics was added.

## Academic items

| Item | State |
| --- | --- |
| Public GitHub repository | `origin` is `https://github.com/kishdaswani-lab/MediaIQ-Assignment.git`. Visibility was not rechecked in this milestone because the GitHub CLI is not installed. The published history has 15 commits. The current AI workflow is not in that history. |
| GitHub Actions | `.github/workflows/ci.yml` exists. The secret check is local until the workflow is pushed. |
| Five meaningful commits | Met on the published history. The deployment commit does not exist yet. |
| Three meaningful unit tests | Met. The suite last recorded 314 passed and 2 skipped. |
| README | Updated to say there is no verified live URL and to point at this milestone. |
| Live URL | Not created. |
| Two-minute demo | Script only: `two-minute-demo-script.md`. No recording. |
| Reflection | `reflection.md`. |
| v2 issue | Draft only: `v2-issue-draft.md`. Not filed. |

## Evaluator access

An evaluator cannot open a public URL yet. The local path is `mediaiq-evaluator-runbook.md`. Do not give the evaluator the development owner account. After a real deployment, the evaluator creates an account through signup, confirms email, enrolls an authenticator, and uploads their own CSV. That account does not exist yet.

## Owner actions required before a deployment

1. Review the four uncommitted `reset role` edits before they are committed.
2. Confirm the exact commit set and authorize a push to `kishdaswani-lab/MediaIQ-Assignment`.
3. Choose an empty hosted Supabase project, take a backup, and approve the migration list above.
4. Create or link the Vercel project and set the variables in `vercel-environment-checklist.md`. Leave `MEDIAIQ_EVIDENCE_DATABASE_URL` unset.
5. Set the hosted Auth site URL and the two confirmation redirect paths after the deployment origin exists.
6. Create the evaluator account through the hosted signup screen. Do not reuse the local owner.

After those steps, one hosted Summary and one hosted user-typed Ask MIA question can be tested through the browser. Each send is one provider request. An unclear delivery stops the test.

## Acceptance

### Application

`npm run build` passed on Next.js 16.4.6 and generated 23 routes. The output directory was removed. `tsconfig.json` does not keep that directory. The static client output did not contain `MEDIAIQ_OPENAI_API_KEY`. The server bundle still names that variable because the server reads it. This local build is not a deployment. Vercel deployment did not succeed. No live URL loaded. Hosted authentication, evidence access, and hosted owner isolation were not tested.

### AI

Local AI Summary and local Ask MIA work, as recorded in milestones 53 and 54. Hosted generation, hosted approval, a hosted provider call, and hosted persistence were not tested.

### Security

No secret values were added to source. The provider key is not a public variable. Hosted RLS, hosted storage, hosted redirects, and hosted cross-owner denial were not tested. The local session path still checks the signed-in owner.

### Academic

The repository URL exists. The workflow exists locally. Five published commits exist. Unit tests exist. The README exists. The live URL, the recording, and the filed v2 issue do not.
