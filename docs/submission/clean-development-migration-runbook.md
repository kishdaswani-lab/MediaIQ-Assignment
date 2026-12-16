# Clean development migration runbook

Local unpublished Milestone 9 runbook. 6 December 2026.

Every step below is for a later milestone. Nothing in this file is authorization to create a project, link a project, push migrations, repair history, or change credentials.

The target is a new empty project. It is not `the preserved project`.

## A. Pre-provisioning

The owner approves, in writing, all of these before anyone creates a project:

1. Project creation in `the hosted organization` (`the hosted organization`), only after the billing page shows the Free plan and a remaining active slot. If the slot is gone, stop. Do not pause or delete `mediaiq-dev`.
2. Plan remains Free for this rehearsal.
3. Region is the specific region `ap-southeast-1`.
4. Compute stays Nano.
5. Backups are accepted as absent. Recovery is rebuild, not restore.
6. Name is `mediaiq-assignment-dev`.

After creation, record the new reference, region, Postgres version, and status from `supabase projects list`. Stop if the name, organization, or region differs. Do not continue against `the preserved project`.

Do not point the Assignment checkout's local `project_id` at the new reference. Local `MediaIQ` remains the existing local stack.

## B. Project verification

A later operator confirms, still read-only:

- The project list contains the new reference and `ACTIVE_HEALTHY`.
- Postgres major version is 17. Record the full version string.
- `supabase_migrations.schema_migrations` is absent, or present and empty. Any applied version is a reason to abort.
- No `mediaiq_%` roles.
- No `public.workspaces`, `public.audit_events`, `private.audit_event_types`, `private.security_attempts`, campaign evidence tables, MIA tables, hold-count table, signing-key table, or `private.current_session_owner()`.
- Supabase-managed roles `anon`, `authenticated`, `authenticator`, `service_role`, and `postgres` exist.
- Auth user, identity, and MFA counts are zero.
- Storage bucket and object counts are zero.
- The CLI target line names `mediaiq-assignment-dev` and the new reference. A human reads that line before any migration.

If any MediaIQ object already exists, the project is not the empty rehearsal. Abort. Do not repair history and do not drop objects.

## C. Migration application

This section names future actions. It is not a command to run now.

The repository order is fixed. All 27 files:

1. `20261118020645_mediaiq_workspace_business_foundation.sql`
2. `20261118055402_foundation_security_hardening.sql`
3. `20261119130000_auth_security_audit.sql`
4. `20261119131500_limit_anonymous_audit_events.sql`
5. `20261119143000_security_role_separation.sql`
6. `20261119151000_fix_telemetry_column_reference.sql`
7. `20261119152000_fix_throttle_variable_reference.sql`
8. `20261119160000_signed_trusted_audit_events.sql`
9. `20261119180000_allow_email_signup_audit_context.sql`
10. `20261121231500_campaign_evidence_private.sql`
11. `20261122003000_campaign_evidence_list.sql`
12. `20261122143000_mia_request_lifecycle.sql`
13. `20261122144600_mia_ledger_privilege_tightening.sql`
14. `20261122150000_mia_ledger_owner_acl.sql`
15. `20261122151000_revoke_mia_trigger_execute.sql`
16. `20261122152000_revoke_public_mia_trigger_execute.sql`
17. `20261122161000_refuse_validated_mia_question.sql`
18. `20261122173000_mia_test_budget.sql`
19. `20261122190000_mia_unpriced_usage_retention.sql`
20. `20261122194500_mia_input_limit_failure.sql`
21. `20261122213000_mia_selection_refusal.sql`
22. `20261122223000_mia_transport_diagnostics.sql`
23. `20261122233000_mia_reservation_reconciliation.sql`
24. `20261123183000_mia_reservation_lookup.sql`
25. `20261205233000_verified_session_owner.sql`
26. `20261206013000_reservation_count_without_bypass.sql`
27. `20261206023000_hold_count_without_row_access.sql`

Future execution rules:

- Use the official Supabase CLI against the captured new reference only.
- The human confirms the target line before the first migration.
- Do not pass an automatic-yes flag.
- Do not include seed data.
- Apply missing versions in timestamp order.
- Record each version the history table shows after a successful apply.
- Stop at the first unexpected error. Do not start the next file.
- File 8 inserts a signing secret generated in the database. That secret is not in Git. The later development environment must receive a copy through an owner-controlled channel. Do not print it in logs, tickets, or this repository.
- `grant usage on schema auth` inside file 25 is a no-op on hosted Supabase for a custom role. The session-owner helper is the supported path. Do not treat a warning on that grant as success or as failure until the helper exists and is owned by `postgres`.
- Expect `service_role` to retain `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` on tables where the migrations do not revoke them. Record that result. Do not treat it as a surprise, and do not revoke it inside the rehearsal unless a separate security approval says so.
- Do not run this sequence against `the preserved project`.

The migration executor must be the hosted `postgres` role used by the CLI, not a runtime role. Confirm the session role before the first file. `SET ROLE` was not tested on the preserved project, and that gap does not transfer proof to the new project. The new project needs its own confirmation.

## D. Post-migration acceptance

Read-only checks after all 27 versions are recorded:

- History contains exactly those 27 versions, in timestamp order, and no others.
- Foundation tables and `public.audit_events` exist. RLS is enabled. FORCE RLS is on for the five foundation tables and for `audit_events`.
- `private.security_attempts` is absent. File 5 drops it.
- `private.audit_event_types` still has the 18 auth catalog rows.
- Campaign evidence, MIA usage, reservation, reconciliation, and hold-count objects exist as defined by files 10 through 27.
- `private.current_session_owner()` exists, is `SECURITY DEFINER`, owned by `postgres`, has an empty `search_path`, and returns `auth.uid()`.
- The signing-key relation exists and has one row. Do not select the secret column.
- Custom roles from the migrations exist, are `NOLOGIN` where the files say so, and the evidence writer is the login role with its connection limit. `mediaiq_migrator` is not one of the 27 files and must not be created.
- Runtime roles cannot execute private MIA and evidence owner functions.
- Reservation reader and counter do not have `BYPASSRLS` after files 26 and 27.
- The hold-count table has no RLS and is not selectable by runtime roles. The two integers are the hold mechanism.
- Policies match the repository definitions, allowing for PostgreSQL deparse.
- `search_path` on MediaIQ functions is empty.
- A synthetic authenticated JWT can read only its own rows through PostgREST. A token for a second test user cannot read the first user's evidence. An invalid token is rejected.
- Evidence totals use exact decimals. A zero-denominator rate is omitted.
- A recommendation question is refused.
- With no provider key, a supported question stays pending provider authorization. It is not answered with invented numbers.

## E. Application integration

Do this only after the database acceptance, in a separate approval, and in a separate environment file. Do not edit the current `.env.local`.

Names to set for the new project, values omitted:

- `NEXT_PUBLIC_SUPABASE_URL` for the new project.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the new project.
- `MEDIAIQ_AUDIT_SIGNING_KEY` and `MEDIAIQ_AUDIT_SIGNING_KEY_ID`, matching the secret created by file 8.
- `MEDIAIQ_RATE_LIMIT_PEPPER`, a new value for this project.
- Auth site URL and redirect URLs for the development app only.
- MFA test users created in this project only.

Leave unset:

- A provider API key.
- Any production evidence database URL until a separate approval. The production gate in the application stays closed.
- Service-role use by the browser.

`MEDIAIQ_SECURITY_DATABASE_URL` and `MEDIAIQ_EVIDENCE_DATABASE_URL`, if a later approval sets them, point at the new project's roles, not at the preserved project and not at port 54322.

## F. Recovery and abort

Abort before any migration if the reference, organization, region, or target line is wrong, if the database is not empty of MediaIQ objects, or if the history table already has versions.

Abort during migration on the first SQL error, a permission error, or a version recorded out of order. Inspect `schema_migrations` read-only. The last recorded version is the last completed file. Later files have not been applied. Earlier files have.

Do not use migration repair to pretend a failed file succeeded. Repair changes history and does not run or undo SQL. Using it on a partial file leaves the catalog and the history in disagreement.

This Free project has no automatic backup. There is nothing to restore. If the partial schema is not worth keeping, the owner may approve deleting that new project and creating another empty one. Deleting a project also deletes any backups it later gains. Do not delete `the preserved project`.

What a rebuild does not preserve: test users, the file 8 signing secret, and any synthetic evidence loaded after the migration. Those are disposable in this rehearsal. Production data must never be loaded here.

Custom-role passwords, Storage object bytes, Vercel variables, and provider keys are not recovered by a database backup even on a later paid project. The development rehearsal avoids that gap by keeping those values synthetic and replaceable.
