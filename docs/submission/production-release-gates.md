# Production release gates

**Status:** release criteria. Deployment is not authorized. No gate below is a production approval.

The owner’s rule for this milestone is that deployment waits until the database security choice is resolved and verified. Vercel was not changed.

| Gate | State | Why |
| --- | --- | --- |
| Database architecture chosen | IMPLEMENTED LOCALLY | The owner approved Option B. `20261205233000_verified_session_owner.sql` is in the repository. It was not applied to hosted Supabase or to the existing local database. |
| Privilege remediation approved and applied | PARTIAL | The evidence writer lost `EXECUTE` on owner functions. Reservation reader and counter are `NOLOGIN` and no longer have `BYPASSRLS`. The global count is a two-integer security-definer function. This is not applied to a hosted database. |
| Owner isolation tested on a database | TESTED ON ISOLATED SUPABASE | Two Auth users and signed access tokens were tested through PostgREST on project `mediaiqm5auth`. Invalid, expired, and altered tokens were rejected. The stack was then removed. See `supabase-auth-integration-verification.md`. |
| Migration baseline approved for production | BLOCKED | The sentence remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT. |
| Runtime credentials least-privileged | LOCAL DESIGN ONLY | Owner evidence calls use the signed-in Supabase session. The writer URL is not that path. The production writer gate remains closed. The authentication-audit writer is unchanged. |
| Production evidence connection may be enabled | BLOCKED | `src/server/evidence/pool.ts` still refuses production and preview. That refusal stays. |
| Provider and model approved | REQUIRES OWNER APPROVAL | P3. The comparison recommends `gpt-6-luna` and does not select it. |
| Provider terms accepted | REQUIRES OWNER APPROVAL | P4. Default retention is documented. It is not accepted. |
| API key stored for production | BLOCKED | No key is created or stored by this milestone. |
| Live request and response test | UNVERIFIED | No provider call was made. |
| Cost safeguards approved | REQUIRES OWNER APPROVAL | Illustrative prices are in `provider-comparison.md`. O2, O3, and a spend cap are not approved. The code ceilings are not those decisions. |
| Hosted database available | BLOCKED | Hosted Supabase was not contacted. |
| Vercel variables set | BLOCKED | No production environment was changed. Names are listed in `production-readiness.md`. |
| Auth redirect URLs on the hosted project | BLOCKED | Not configured. Required paths remain `/auth/confirm/enroll` and `/auth/confirm/recovery`. |
| Production build | COMPLETE for the current commit’s local and CI build | A green build is not a deployment. |
| Smoke tests and private-window check | BLOCKED | No live URL. |
| Monitoring | PARTIALLY COMPLETE | `GET /api/health` is process liveness only. It does not prove the database or a provider. |
| Rollback | REQUIRES OWNER APPROVAL before it can be rehearsed | Application rollback is the previous Vercel deployment. Schema rollback is a backup restore. Neither was rehearsed on a host. |

## Order

1. Owner chooses the database architecture.
2. The chosen design is applied only on a disposable database and the tests in `database-security-options.md` pass.
3. The owner approves the production database baseline.
4. The owner decides P3, P4, and whether default retention is acceptable.
5. Only after those gates are complete is a deployment request in scope.

This document does not ask for deployment authorization.
