# Production readiness

**Verdict:** preparation only. This repository is not approved for production deployment. The later decision package is `database-security-review.md`, `database-security-options.md`, `provider-comparison.md`, `provider-architecture.md`, and `production-release-gates.md`. Those notes do not apply a security option or select a model.

This note records the 5 December 2026 review of the published Campaign Evidence Explainer. It does not change `docs/submission/owner-decision-register.md` version 1.3. It does not select a provider, apply a migration, or deploy.

The database status remains exactly: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

## Security findings reconfirmed from source

These were checked against the current migration files. No hosted database was queried, and no local catalog was changed.

| Finding | Still present | Impact | Production effect | Safe local fix | Needs |
| --- | --- | --- | --- | --- | --- |
| `mediaiq_migrator` keeps `ADMIN` on roles it creates, with `CREATEROLE` and `BYPASSRLS` | Yes. Role grants in the security and evidence migrations leave that membership in place after the migration transaction. | Persistent authority to administer those roles, not only during a migration window. | A hosted migrator with this membership can change role membership outside a reviewed migration. | No application change removes it. | Owner decision before any hosted role change. |
| `mediaiq_mia_reservation_counter` and `mediaiq_mia_reservation_reader` are `NOLOGIN` and `BYPASSRLS` | Yes. Created in `20261122233000_mia_reservation_reconciliation.sql` and `20261123183000_mia_reservation_lookup.sql`. | `BYPASSRLS` applies to every table those roles can read. Column grants limit the reader. Owner filtering is inside the lookup function and uses the supplied `p_owner_id`. | The direct evidence connection is not a Supabase user session, so `auth.uid()` is not available there. The application must keep passing the authenticated user id. A stolen evidence-writer credential could call the function with another owner's id. | Do not remove `BYPASSRLS` in an unapproved migration. The counter exists to count rows across owners. | Threat-model approval, or a redesigned function, before production. |
| Foundation tables enable row-level security and do not force it | Yes. `20261118020645_mediaiq_workspace_business_foundation.sql` enables RLS. It does not force it. Evidence, MIA, and the authentication audit tables do force RLS. | The table owner bypasses foundation policies. `authenticated` remains subject to them. The migrator also has `BYPASSRLS`, so forcing RLS would not by itself constrain that role. | Workspace and business tables are not the evidence ownership boundary. The product UI does not select a workspace. | Forcing RLS is a schema change and was not applied. | Owner decision if foundation tables will be used in production. |
| Evidence writer is refused in production and preview | Yes. `src/server/evidence/pool.ts` throws before opening `MEDIAIQ_EVIDENCE_DATABASE_URL` when `NODE_ENV` is `production` or `VERCEL_ENV` is `production` or `preview`. | Campaign evidence and MIA cannot read or write in those environments. | A Vercel deployment can build and serve authentication pages, and it cannot serve saved evidence until this gate and the hosted database are both approved. | The gate stays. Lifting it would point production at a database that is not approved. | Separate approval of the hosted evidence role, pooler URL, and the code change that allows the connection. |

Evidence functions are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, and executable by `mediaiq_evidence_writer`. They filter the owner id supplied by the application. Server actions call them only after `requireProtectedSession`. That is the application trust boundary. It is not a database authentication of the caller.

## Application controls added in this review

- `/api/health` returns process liveness only: `status` `live`, the service name, and `checks.process` `ok`. It does not connect to Postgres, Supabase, or a model provider. A 200 response does not mean those dependencies are healthy.
- The session proxy skips `/api/health`, and the path is not a protected application route.
- Responses set `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, and `X-DNS-Prefetch-Control`. `Strict-Transport-Security` is added only when `VERCEL` is `1`.
- A Content-Security-Policy was not added. Next.js serves framework scripts that need a nonce or hash design, and that design was not verified in a browser. An untested policy could block the signed-in UI.

## Dependency audit

`npm audit` on 5 December 2026 reported `cross-spawn` 7.0.6 as critical and `minimatch` 11.0.6–11.0.9 as low. `npm ls cross-spawn` showed the critical package only under `eslint` 9.39.5, a development dependency. The application request path does not spawn shell commands from CSV or question input. The lockfile was not changed. A compatible `npm audit fix` remains available and was not applied in this pass.

## Environment variables

Names only. No values belong in this file or in Git.

| Variable | Purpose | Required | Public or secret | Local source | Production action |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server Supabase API origin | Yes | Public | `.env.local`, from local `supabase status` | Hosted project URL in Vercel |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key | Yes | Public | `.env.local` | Hosted publishable key in Vercel. Do not use the service-role key. |
| `SITE_URL` | Absolute origin for authentication email links | Required in production. Local may omit it. | Server | Omitted locally, which is valid outside production | Public HTTPS origin, no path, query, user, or password |
| `MEDIAIQ_SECURITY_DATABASE_URL` | Authentication audit writer connection | Yes for sign-in audit | Secret | `.env.local`, role `mediaiq_security_writer` | Hosted transaction-pooler URL for that role. Password is created outside SQL. |
| `MEDIAIQ_AUDIT_SIGNING_KEY` | Hex key that signs trusted audit events | Yes | Secret | `.env.local` | New production key in Vercel. The database writer must not be able to read it. |
| `MEDIAIQ_AUDIT_SIGNING_KEY_ID` | Numeric id of the signing key | Yes | Server | `.env.local` | Matching hosted key id |
| `MEDIAIQ_RATE_LIMIT_PEPPER` | Secret mixed into rate-limit subject hashes | Yes | Secret | `.env.local` | New production pepper in Vercel |
| `MEDIAIQ_EVIDENCE_DATABASE_URL` | Evidence and MIA writer connection | Local only | Secret | `.env.local`, role `mediaiq_evidence_writer` | Do not set this for a production deployment until the production connection gate is approved. The current code refuses it in production and preview. |
| `MEDIAIQ_OPENAI_API_KEY` | MIA provider credential | Only after P4 | Secret | Not set in the current local file | Do not create or paste a key until P3 and P4 are approved. |
| `VERCEL` | Set by Vercel. Selects HSTS. | Platform | Platform | Unset locally | Do not invent this value. |
| `VERCEL_ENV` | `production` or `preview` blocks the evidence pool | Platform | Platform | Unset locally | Do not override it to bypass the evidence gate. |

The operator password is not an application variable. Do not add it to Vercel.

Local check on 5 December 2026, names only: the public Supabase pair, both database URLs, the audit key, the key id, and the rate-limit pepper were set. `SITE_URL` and `MEDIAIQ_OPENAI_API_KEY` were absent. `.env.local` remained ignored.

## Deployment sequence

Do not run this sequence until the owner approves deployment and the database gate is closed.

1. Confirm `main` CI is green and the working tree matches the commit to deploy.
2. Confirm the hosted database has the same 24 migrations, the evidence role password exists outside SQL, and the open privilege findings are either accepted or remediated.
3. Set the production variables in the table above. Leave `MEDIAIQ_OPENAI_API_KEY` unset unless P4 is approved. Leave `MEDIAIQ_EVIDENCE_DATABASE_URL` unset until the connection gate is approved.
4. In the hosted Auth project, set the site URL to the same HTTPS origin as `SITE_URL`. Allow redirects to `/auth/confirm/enroll` and `/auth/confirm/recovery`. Enable confirmation and recovery email.
5. Build with `npm run build`. Deploy that commit to Vercel. Do not deploy from a dirty tree.
6. Smoke test, without a model call: `GET /api/health` returns the liveness JSON and `Cache-Control: no-store`. Open `/login` in a private window. Sign-in must reach AAL2 before a protected page. An evidence page must fail closed with the approved production-connection message rather than open a refused database URL.
7. If a provider key is later approved, ask one supported question and one follow-up, then one recommendation, which must be refused. Do not treat a pending state as an answer.
8. Rollback: in Vercel, promote the previous deployment. Do not run a down migration. This milestone adds no migration. If a later migration has been applied, restore the hosted database from a backup taken before that migration, then promote the matching application deployment.

## Monitoring

- The application check is `GET /api/health`. It is process liveness, not a dependency check. The production build prerenders that route as static content because the body is constant. The handler also sets `Cache-Control: no-store`. A static host may still cache that constant body. A stopped deployment still fails the request.
- Vercel deployment and runtime logs are the error log. Do not add a vendor account in this repository.
- An external uptime probe can request `/api/health` every few minutes. Creating that probe needs the owner's monitoring account and the live URL. It is not configured here.
- Provider failures stay in the MIA request record when a call is actually dispatched. No call is dispatched while the provider key is unset.

## Provider readiness

The code path is OpenAI-shaped. `MIA_PROVIDER` is `openai` and `MIA_MODEL` is `gpt-6-luna`. The input ceiling is 3,000 tokens, the output ceiling is 500, and the timeout is 30 seconds. Those constants are implementation values. They are not P3, P4, O2, or O3 approvals.

When `MEDIAIQ_OPENAI_API_KEY` is unset, a supported question stays pending. The server does not invent an answer. A recommendation is refused in application code. The packet does not include the CSV. The server renders numbers from stored evidence. Follow-up context is attached only when a client exists and the request is an evidence question. A timeout stays ambiguous and does not store provider text as an answer.

The approved packet includes quality notes. The builder still does not add that block.

Register A1 lists candidate models. This repository can call only the OpenAI-shaped client. A non-OpenAI candidate needs a new client before it can be selected. No candidate is selected here.

## Database promotion

Required for a future hosted database, in migration filename order: all 24 files under `supabase/migrations/`. Extensions and Supabase roles (`anon`, `authenticated`, `service_role`, `auth.users`) come from the hosted platform, not from this repository. Evidence uses a direct `postgres` connection with `prepare: false`, one connection, and a 5 second statement timeout on the writer role. The local pooler is disabled. A hosted deployment should use the transaction pooler for the security writer, as `.env.example` already says. The evidence URL is not approved for that path yet.

Backup before any hosted migration. There is no down migration in this repository. Rollback of schema is a restore, not a reverse SQL file.

Production database readiness: **not ready**. The privilege findings above are unresolved, and the evidence connection is intentionally refused.
