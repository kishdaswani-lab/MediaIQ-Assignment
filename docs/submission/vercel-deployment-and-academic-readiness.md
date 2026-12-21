# Vercel deployment and academic readiness

**Superseded snapshot.** The sections after Current status record an earlier pre-deployment readiness state. Do not treat those historical outstanding items as the current assignment state.

## Current status

- Production application: [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app)
- Two-minute production recording: VERIFIED COMPLETE
- Evaluator-accessible YouTube playback: VERIFIED COMPLETE, based on successful signed-out incognito playback of [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw)
- GitHub issue [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2): VERIFIED COMPLETE and OPEN

## Historical record

**Live URL:** not created.

**Deployment:** requires user action and explicit approval.

**Hosted AI Summary and Ask MIA:** not verified.

**Academic database:** `mediaiq-academic` (`dbbtclevlbllzofdbbiz`) has 37 applied migrations.

**Academic evaluation of a public application:** no-go until a live URL exists.

This record does not claim a Vercel deployment, a hosted sign-in, or a hosted provider call. The Owner Decision Register v1.3 was not edited. No secret value was recorded.

## Current repository state

| Item | Result | Label |
| --- | --- | --- |
| Publication target | GitHub `main` for `kishdaswani-lab/MediaIQ-Assignment` | Required |
| GitHub `main` before this publication | `d7d9b7b` Merge pull request #1 | Verified |
| Public GitHub repository | `https://github.com/kishdaswani-lab/MediaIQ-Assignment` | Verified |
| GitHub Actions on `d7d9b7b` | CI run 49798191749 succeeded | Verified |
| Vercel project | Not created | Verified |
| Live URL | None | Verified |
| Academic migration history | 37 versions on `dbbtclevlbllzofdbbiz` | Verified |

Untracked leftovers left in place:

- `docs/submission/milestone-56-12-independent-database-recovery.md`
- `scripts/_m47-build-apply.mjs`
- `scripts/m26-preflight-temp.mts`
- `scripts/m36-local-refusal.mjs`
- `src/components/evidence/approve-question-experiment.tsx`

Those leftovers are excluded from local lint and TypeScript. They are not on GitHub `main`.

## Deployment architecture

The application is Next.js 16.4.6 App Router. Vercel is the selected host. Install is `npm ci`. Build is `npm run build`. Node.js is 24. Output is the Next.js build. Provider calls stay in the server module `src/server/mia/provider.ts`. The browser does not receive `MEDIAIQ_OPENAI_API_KEY`.

Evidence and Ask MIA use the signed-in Supabase session. They do not use `MEDIAIQ_EVIDENCE_DATABASE_URL`. That variable remains refused when `NODE_ENV` is `production` and when `VERCEL_ENV` is `production` or `preview`.

`GET /api/health` reports process liveness only.

Authentication email links return through `/auth/confirm/enroll` and `/auth/confirm/recovery`. Production requires an HTTPS `SITE_URL` with no path, query, or credentials.

The provider adapter is OpenAI-shaped, model `gpt-6-luna`, one fetch, `store: false`, no automatic retry. Register P3 and P4 still require separate owner approval before a production provider choice or production key.

## Intended hosted database

| Project | Reference | Role |
| --- | --- | --- |
| `mediaiq-academic` | `dbbtclevlbllzofdbbiz` | Academic application database. 37 migrations applied. |
| `mediaiq-dev` | `fibnrttyhbohxztybwxo` | Existing project. Left unchanged. |
| `mediaiq-assignment-dev` | `asmgwppzjewhvgblvslf` | Paused. Left unchanged. |
| `mediaiq-recovery-validation` | `vuzquzmpmidwctsuxykt` | Paused recovery copy. Left unchanged. |

`private.mia_approved_provider` is still empty on the academic project. The USD price card is still unset. Those two database values are required before a hosted Summary or Ask MIA send can succeed.

## Environment variables

Names only. See `vercel-environment-checklist.md` and `academic-hosted-readiness.md`.

## Local verification in this pass

| Check | Result | Label |
| --- | --- | --- |
| `node scripts/reject-committed-secrets.mjs` | Passed | Verified |
| `npm test` | 314 passed, 0 failed, 2 skipped, 316 total | Verified |
| `npm run lint` | Passed with leftover scripts present | Verified |
| `npx next typegen` | Passed | Verified |
| `npx tsc --noEmit` | Passed with leftover scripts present | Verified |
| `npm run build` | Passed. 23 pages generated. | Verified |
| Academic history query | 37 versions | Verified |
| Vercel build | Not run | Requires user action |
| Hosted authentication | Not tested | Requires user action |
| Hosted AI Summary | Not tested | Requires user action |
| Hosted Ask MIA | Not tested | Requires user action |

## Go / no-go

**No-go** for academic evaluation of a live application.

The academic schema is present. The live URL, hosted authentication, hosted evidence workflow, and hosted AI demonstration are not verified.
