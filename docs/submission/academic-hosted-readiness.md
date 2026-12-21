# Academic hosted readiness

**Superseded snapshot.** The sections after Current status record the 19 December 2026 hosted-readiness state. Do not treat those historical outstanding items as the current assignment state.

## Current status

- Production application: [https://mediaiq-assignment.vercel.app](https://mediaiq-assignment.vercel.app)
- Two-minute production recording: VERIFIED COMPLETE
- Evaluator-accessible YouTube playback: VERIFIED COMPLETE, based on successful signed-out incognito playback of [https://www.youtube.com/watch?v=KgwrjNBFGVw](https://www.youtube.com/watch?v=KgwrjNBFGVw)
- GitHub issue [#2](https://github.com/kishdaswani-lab/MediaIQ-Assignment/issues/2): VERIFIED COMPLETE and OPEN

## Historical record

**Date:** 19 December 2026

**Live URL:** not created.

**Deployment:** requires separate approval.

**Owner Decision Register:** version 1.3, unchanged.

This note records the academic database state and the remaining deployment requirements. Publication of the corrected migrations and these notes is a separate Git step. This note does not authorize a Vercel project, hosted Auth changes, secret provisioning, or a live provider call.

## Academic database

| Item | Result |
| --- | --- |
| Project | `mediaiq-academic` |
| Reference | `dbbtclevlbllzofdbbiz` |
| Region | `ap-southeast-1` |
| Status | `ACTIVE_HEALTHY` |
| Migration history | 37 versions, ending at `20261214120000` |
| Evidence rows | 0 |
| Experiment rows | 0 |

The three earlier projects were not migrated in this work:

| Project | Reference | Status |
| --- | --- | --- |
| `mediaiq-dev` | `fibnrttyhbohxztybwxo` | `ACTIVE_HEALTHY` |
| `mediaiq-assignment-dev` | `asmgwppzjewhvgblvslf` | `INACTIVE` |
| `mediaiq-recovery-validation` | `vuzquzmpmidwctsuxykt` | `INACTIVE` |

Migrations 29 through 37 on the academic project include hosted ownership wrappers. Function bodies, table definitions, policies, grants, and triggers are otherwise the same as the previously published files. Those corrected files belong on GitHub `main` so the public repository matches the academic database.

## Local verification on 19 December 2026

| Check | Result |
| --- | --- |
| Local migration files | 37, from `20261118020645` through `20261214120000` |
| `npm test` | 316 tests, 314 passed, 0 failed, 2 skipped |
| `npm run lint` | Passed with the preserved leftover scripts still present |
| `npx next typegen` | Passed |
| `npx tsc --noEmit` | Passed with the preserved leftover scripts still present |
| `npm run build` | Passed. 23 pages generated. |

The two skipped tests are live database cases that stay skipped unless their disposable URLs are set.

Untracked leftovers kept in place and left out of lint and TypeScript:

- `scripts/m26-preflight-temp.mts`
- `scripts/m36-local-refusal.mjs`
- `scripts/_m47-build-apply.mjs`
- `src/components/evidence/approve-question-experiment.tsx`
- `docs/submission/milestone-56-12-independent-database-recovery.md`

Those leftovers are not part of the publication set.

## Publication set

Do not rewrite history.

The public repository needs:

- The nine corrected migration files, `20261208172000` through `20261214120000`
- `package.json` Node.js `24.x` engines field
- `tsconfig.json` and `eslint.config.mjs` leftover-script excludes, if those leftovers remain in the working tree
- This readiness note and the matching academic deployment notes
- README and checklist updates that still say there is no live URL

Do not publish `.env.local`, database passwords, signing keys, peppers, provider keys, or the untracked leftover scripts.

The academic database has already applied the corrected files. Those applied versions will not re-run. A later empty project would need the corrected files.

## Vercel configuration, not created

Create the project only after separate approval.

| Setting | Value |
| --- | --- |
| Repository | `kishdaswani-lab/MediaIQ-Assignment` |
| Production branch | `main` |
| Framework | Next.js |
| Node.js | 24 |
| Install | `npm ci` |
| Build | `npm run build` |
| Plan | Hobby |

There is no `vercel.json`. `GET /api/health` remains process liveness only.

## Environment variables

Names only. Enter values in the Vercel dashboard. Do not paste them into Git, chat, or logs.

Set:

- `NEXT_PUBLIC_SUPABASE_URL` for project `dbbtclevlbllzofdbbiz`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SITE_URL` after the HTTPS origin exists
- `MEDIAIQ_SECURITY_DATABASE_URL`
- `MEDIAIQ_AUDIT_SIGNING_KEY`
- `MEDIAIQ_AUDIT_SIGNING_KEY_ID` = `1`
- `MEDIAIQ_RATE_LIMIT_PEPPER`
- `MEDIAIQ_OPENAI_API_KEY`

Leave unset:

- `MEDIAIQ_EVIDENCE_DATABASE_URL`
- service-role key
- operator password

`MEDIAIQ_AUDIT_SIGNING_KEY` must be the 64-character lowercase hex encoding of the 32-byte secret already stored for key id 1. The writer role cannot read that secret.

## Secure provisioning steps, not performed

1. In an interactive database session on `mediaiq-academic` only, set the `mediaiq_security_writer` password with a prompt. Do not put the password on a command line, in a SQL file, or in chat.
2. Build `MEDIAIQ_SECURITY_DATABASE_URL` from that password and the hosted transaction-pooler host. Copy the host from the academic project dashboard.
3. Read the existing key-id-1 secret through a privileged academic session, encode it as lowercase hex, and store it only as `MEDIAIQ_AUDIT_SIGNING_KEY`. Do not rotate the key unless a later approval says to.
4. Generate `MEDIAIQ_RATE_LIMIT_PEPPER` locally and store it only in Vercel.
5. Place the owner-supplied provider key only in `MEDIAIQ_OPENAI_API_KEY`.
6. After the HTTPS origin exists, set `SITE_URL` and the academic Auth Site URL to that origin. Allow `/auth/confirm/enroll` and `/auth/confirm/recovery`. Enable confirmation and recovery email.

## Remaining blockers for the live evaluator journey

- Vercel project, environment values, and deployment are not authorized.
- Writer password, signing key, pepper, and provider key are not provisioned on Vercel.
- Hosted Auth Site URL and redirects are not set.
- `private.mia_approved_provider` has 0 rows. Dispatch requires one `openai` / `gpt-6-luna` row.
- The academic price card is unset. A claim cannot reserve cost until the USD prices are supplied.
- Register P3 and P4 still require separate approval before a production provider choice or production key.
- The two-minute recording and the filed v2 issue remain outstanding.
