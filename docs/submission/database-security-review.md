# Database security review

Current reservation and session behavior is recorded in `final-security-acceptance.md`. The table below includes the November baseline. Where a later migration changes a row, that acceptance note is the current record.

This review compares the approved Campaign Evidence Explainer with the PostgreSQL roles and policies in this repository. It does not approve production.

**Status:** review of the design before Option B, plus the Milestone 6 result below. The implemented design is `database-security-implementation.md`. The historical threat text was not rewritten. The new migration was not applied to hosted Supabase.

**Milestone 7, still not a hosted migration.** The 27-file history was reviewed for a hosted push. The recommendation is conditional go, recorded in `hosted-database-migration-readiness.md`. It is not authorization to connect to hosted Supabase. File `20261205233000_verified_session_owner.sql` forces row-level security on the five foundation tables. Earlier notes that said those tables were not forced are historical.

**Milestone 6, isolated stack only.** The counter no longer has a policy that selects every usage or reconciliation row. `private.mia_hold_count` stores the two quota integers. Triggers maintain them from the changed row. `private.current_session_owner()` remains owned by the migration role and returns `auth.uid()` only. Private MIA owner arguments remain, and runtime roles cannot execute those private functions. Owner A completed browser AAL2. Owner B’s browser stopped at authenticator enrollment. Local `service_role` has `BYPASSRLS` and no privilege on the evidence, usage, reconciliation, or hold tables. That is not a hosted catalog check.

**Retrieved from this repository on 5 December 2026.** No hosted database was queried. No local database catalog was changed. Findings below come from migration files, SQL tests, and application source. The 6 December isolated checks are in `final-security-acceptance.md`.

The production baseline sentence remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

## Findings

| # | Finding | Still true | Evidence |
| --- | --- | --- | --- |
| 1 | `mediaiq_migrator` retains `ADMIN` on roles it created, with `CREATEROLE` and `BYPASSRLS`. `SET` and `INHERIT` on the reservation reader are false. | Yes, as recorded by the disposable rehearsal and locked by the SQL test. The role is not created by a migration file. It is the migration identity used to apply the files. | `docs/security/postgres-17-tested-migration-baseline-2026-11-26.md`. `supabase/tests/mia_reservation_lookup.sql` expects one `postgres`-granted membership of `mediaiq_migrator` in `mediaiq_mia_reservation_reader` with `admin_option` and without `inherit_option` or `set_option`. |
| 2 | Reservation reader and counter are `NOLOGIN` and `BYPASSRLS`. | No. `20261206013000_reservation_count_without_bypass.sql` sets `NOBYPASSRLS`. `20261206023000_hold_count_without_row_access.sql` removes the counter’s table select. They remain `NOLOGIN`. | The November files created them with `bypassrls`. The later migrations remove the bypass and the row read. The current test is `final-security-acceptance.md`. |
| 3 | Reservation lookup filters `p_owner_id` and does not authenticate the caller. | The owner argument is still present and is rejected when it is not the session identity. Runtime roles cannot execute the private function. | `20261206013000` keeps the argument, compares it with the session, and moves ownership to `mediaiq_evidence_owner`. |
| 4 | Foundation tables enable RLS and do not force it. | Yes. | `supabase/migrations/20261118020645_mediaiq_workspace_business_foundation.sql` enables RLS on `workspaces`, `workspace_members`, `industry_taxonomy`, `businesses`, and `business_members`. That file does not force RLS. |
| 5 | Evidence, MIA, and audit tables force RLS. | Yes for the evidence table, the MIA tables created with `force row level security`, and `public.audit_events`, `private.audit_signing_key`, and the security tables in `20261119143000_security_role_separation.sql`. | `20261121231500_campaign_evidence_private.sql` forces RLS on `private.campaign_evidence`. Later MIA migrations force RLS on request, usage, approved-provider, test-budget, and reconciliation tables. |
| 6 | Production and preview refuse the evidence connection. | Yes. | `src/server/evidence/pool.ts`, `hostedEvidenceConnectionsBlocked()`. |
| 7 | The model packet has no separate quality-notes block. | Yes. | `evidenceText` in `src/server/mia/provider.ts` writes identifiers, period, currencies, channels, campaigns, and reference rows. It does not write a quality-notes block. `docs/submission/spec.md` step 5 still requires that block. |
| 8 | The provider client is OpenAI-shaped. | Yes. | `executeProviderRequest` posts to `https://api.openai.com/v1/responses` with a bearer token. `MIA_PROVIDER` is `openai`. `MIA_MODEL` is `gpt-6-luna`. Those constants are not P3 or P4. |

`mediaiq_evidence_owner` and `mediaiq_evidence_writer` are created `nobypassrls` and `nocreaterole` in `20261121231500_campaign_evidence_private.sql`. The writer is the login. The owner is `NOLOGIN`. Table privileges are revoked from the writer. The writer receives `EXECUTE` on the evidence functions. Those functions are `SECURITY DEFINER`, owned by `mediaiq_evidence_owner`, with `search_path = ''`. Each sets the transaction-local GUC `mediaiq.evidence_owner_id` from `p_owner_id` and then touches rows whose `owner_id` matches that value. Policies on `private.campaign_evidence` allow `mediaiq_evidence_owner` only while that GUC matches `owner_id`.

## Principals

| Principal | What it is in this repository |
| --- | --- |
| Browser user | Holds the Supabase session cookie. Cannot query `private` tables. |
| Next.js server | Checks AAL2, then calls evidence functions with `session.user.id`. |
| Supabase Auth | Issues the session. `auth.uid()` is not the evidence-function identity. |
| `mediaiq_evidence_writer` | Login used by `MEDIAIQ_EVIDENCE_DATABASE_URL`. `EXECUTE` only on the approved functions. No table privileges. `NOBYPASSRLS`. |
| `mediaiq_evidence_owner` | `NOLOGIN` owner of the evidence functions and table. Subject to forced RLS. |
| `mediaiq_mia_reservation_reader` | `NOLOGIN`, `BYPASSRLS`. Owns the lookup function. Column `SELECT` only. |
| `mediaiq_mia_reservation_counter` | `NOLOGIN`, `BYPASSRLS`. Used to count reservations across owners. |
| `mediaiq_migrator` | Migration identity. `CREATEROLE`, `BYPASSRLS`, persistent `ADMIN` on created roles, `SET` false on the reader. |
| `postgres` | Grantor of that creator `ADMIN` membership in the rehearsal. |
| `anon`, `authenticated`, `service_role` | Supabase roles. Evidence table privileges are revoked from them. |
| `mediaiq_security_writer` | Separate login for the authentication audit. Not an evidence role. |

## Data

| Data | Where it lives | Sent to a model |
| --- | --- | --- |
| Decoded CSV text | `private.campaign_evidence` source text | No. `evidenceText` does not include it. |
| Calculated summary | JSON on the evidence row, then reference rows in the packet | Reference identifiers only, not a second copy of the CSV. |
| Questions and the latest validated exchange | MIA request row; follow-up lines in the packet when a client exists | Yes, the question and the previous server-rendered answer. |
| Reservation rows and counters | `private.mia_usage`, `private.mia_request`, budget and reconciliation tables | No. |
| Authentication audit | `public.audit_events` and private security tables | No. |

## Trust boundary

The browser is outside the database. The server is inside the trust boundary for owner identity: the database accepts the UUID the server passes. Forced RLS limits the evidence-owner role to the GUC set by that function. It does not check that the UUID is the Supabase user who owns the connection, because the connection is a shared login.

```mermaid
flowchart LR
  browser[Browser session] --> server[Next.js AAL2 check]
  server --> writer[evidence_writer login]
  writer --> fn[SECURITY DEFINER function]
  fn --> guc[Transaction GUC from p_owner_id]
  guc --> table[Forced RLS on evidence rows]
```

## Threats

Likelihood assumes the URL stays in server environment variables, is not logged, and the application keeps passing `session.user.id`. Impact assumes the leaked credential can open a Postgres session as the writer.

### Threat A: leaked evidence-writer URL

| Item | Assessment |
| --- | --- |
| Preconditions | The connection string is copied from the host, a log, or a backup. |
| Impact | The caller can execute the writer’s functions. Those functions take an owner UUID. The caller can pass another user’s UUID and read, insert, or delete that user’s evidence, and can list that user’s eligible reservations. The writer has no direct table `SELECT`. Forced RLS does not stop this path, because the definer sets the GUC that the policy checks. |
| `BYPASSRLS` | The writer does not have it. The lookup function owner does. Executing the lookup runs as that owner, so the bypass applies inside the function, limited by the function body and the reader’s column grants. |
| Likelihood | Low while the secret is unshared. The damage on leak is not low. |
| Severity | High for a commercial CSV store. |
| Existing mitigation | No table grants. Forced RLS. `search_path = ''`. Application uses the session user id. Production currently refuses the connection. |
| Residual risk | Any holder of the writer URL can impersonate any owner id the functions accept. |
| Recommended control | Do not enable the production connection until the owner chooses an architecture in `database-security-options.md`. |
| Test | Against a disposable database only: connect as the writer, call read and delete with owner B’s id, and expect either rejection or the documented acceptance of that risk. This milestone did not run that test. |

### Threat B: compromised application server

| Item | Assessment |
| --- | --- |
| Preconditions | The server process, its environment, or its deploy artifact is controlled by an attacker. |
| Impact | Same as Threat A, plus the Supabase session secret and the audit signing key if those are in the same process. |
| Likelihood | Low for this MVP’s hosting, and not reduced by RLS once the server is the identity authority. |
| Severity | High. |
| Existing mitigation | AAL2 before the action. Functions still trust the parameter. |
| Residual risk | Database-enforced identity is not present on the direct connection. |
| Recommended control | The preferred option moves owner identity to a context the writer cannot forge. Until that exists, rotating the writer password does not protect a server that is already compromised. |
| Test | Code inspection of the action that passes `session.user.id`, plus a database test that a second id is rejected. Only the code inspection was done here. |

### Threat C: migration role left in place

| Item | Assessment |
| --- | --- |
| Preconditions | `mediaiq_migrator` can still log in, or its password remains where an operator can use it, after migrations finish. |
| Impact | `CREATEROLE` and `ADMIN` can change membership of roles it created. `BYPASSRLS` skips policies on tables that role can read. The rehearsal recorded `SET` false on the reader, so the migrator is not shown assuming that role. |
| Likelihood | Depends on whether the hosted project leaves this login usable. That hosted state was not inspected. |
| Severity | High if the login remains usable. Not a runtime application privilege. |
| Existing mitigation | Application roles are separate. The evidence writer is not the migrator. |
| Residual risk | Persistent `ADMIN` is outside the migration window. |
| Recommended control | After a hosted migration, revoke `ADMIN` or disable the login until the next reviewed migration. Confirm with a catalog query. |
| Test | The existing SQL test encodes the current `ADMIN` membership. A future approved change needs the opposite assertion. Neither was executed in this milestone. |

### Threat D: foundation RLS not forced

| Item | Assessment |
| --- | --- |
| Preconditions | A role that owns the foundation tables, or a superuser, reads them. |
| Impact | The owner bypasses RLS unless it is forced or the role has `BYPASSRLS` already. The rehearsal owner is `mediaiq_migrator`, which has `BYPASSRLS`, so forcing RLS would not constrain that role. `authenticated` is already subject to the policies. Evidence writers have no grants on these tables. The product UI does not select a workspace. |
| Likelihood | Low for the evidence MVP. |
| Severity | Medium for foundation data. Low for campaign evidence. |
| Existing mitigation | Policies for `authenticated`. No evidence-writer grants. |
| Residual risk | A later grant to the table owner would bypass unforced RLS. |
| Recommended control | Force RLS when foundation tables are in the production threat model. Re-test `authenticated` policies. Do not expect it to constrain a `BYPASSRLS` migrator. |
| Test | Disposable database: owner without `BYPASSRLS` sees no rows under forced RLS unless a policy matches. Not run here. |

`FORCE ROW LEVEL SECURITY` applies to the table owner. It does not apply to superusers or `BYPASSRLS` roles. Evidence functions are already forced and are owned by `mediaiq_evidence_owner`, which does not bypass RLS. Their policies match the GUC the function sets, so forcing RLS is part of the current evidence design rather than a break.

### Threat E: function privileges

| Item | Assessment |
| --- | --- |
| Preconditions | A role with `EXECUTE`, or a `search_path` injection into a definer function. |
| Impact | Evidence functions run as the owner and then apply the GUC filter. An empty `search_path` blocks object-name injection through the path. It does not validate that `p_owner_id` is the session user. |
| Likelihood | Low for path injection. Certain for owner impersonation once `EXECUTE` is held. |
| Severity | High for impersonation. Low for path injection on the inspected functions. |
| Existing mitigation | `SECURITY DEFINER`, `search_path = ''`, `EXECUTE` granted to the writer and revoked from `PUBLIC` in the evidence migration’s revoke pattern. |
| Residual risk | Impersonation through the parameter. |
| Recommended control | Keep the empty `search_path`. Stop trusting a caller-supplied owner id, or document acceptance of that trust. |
| Test | Disposable database: a temporary object in `public` is not resolved by the function. Not run here. |

### Threat F: credential concentration

| Item | Assessment |
| --- | --- |
| Preconditions | One host holds the evidence URL, the security-writer URL, the audit signing key, and, later, a provider key. |
| Impact | Evidence and audit credentials are different roles, which limits a single URL. The evidence URL alone is enough for Threat A. The reservation reader has no login; its power is reached through `EXECUTE`. |
| Likelihood | Ordinary for a small server deployment. |
| Severity | High if the evidence URL leaks. The split already reduces audit exposure. |
| Existing mitigation | Separate roles and environment variables. Production evidence URL is refused. |
| Residual risk | The runtime evidence login is still a cross-owner gateway. |
| Recommended control | Keep migration credentials off the application. Keep the audit signer out of the database. Do not add the provider key until P4. |
| Test | Configuration review. Done for names only. Values were not printed. |

## What was not verified

No catalog query ran against the local Supabase database or any hosted database in this milestone. The SQL tests that encode the migrator membership were not executed. Application unit tests show that server actions pass the session user id. They do not show that a direct database session is unable to pass a different id.
