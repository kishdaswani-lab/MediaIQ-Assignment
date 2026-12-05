# Production release gates

**Status:** release criteria. Deployment is not authorized. No gate below is a production approval.

The owner’s rule for this milestone is that deployment waits until the database security choice is resolved and verified. Vercel was not changed.

| Gate | State | Why |
| --- | --- | --- |
| Database architecture chosen | REQUIRES OWNER APPROVAL | Options A, B, and C are in `database-security-options.md`. The recommendation is Option B. It is not adopted. |
| Privilege remediation approved and applied | BLOCKED | No new migration was added or applied. Migrator `ADMIN` and reservation `BYPASSRLS` remain as reviewed. |
| Owner isolation tested on a database | UNVERIFIED | Unit tests check the server action’s user id. A direct login as the writer was not tested. |
| Migration baseline approved for production | BLOCKED | The sentence remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT. |
| Runtime credentials least-privileged | BLOCKED | The writer login is still a cross-owner function gateway. |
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
