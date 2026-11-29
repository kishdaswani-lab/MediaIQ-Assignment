# PostgreSQL 17.12 tested migration baseline, 2026-11-26

**TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.**

This document records one disposable local rehearsal of the MediaIQ-Assignment working tree. It does not replace or edit `docs/security/postgres-17-tested-migration-baseline.md`. That older file remains historical evidence. Its hashes for migrations 5, 8, and 10 are stale relative to the files tested here.

No hosted Supabase or Vercel target was contacted. No secret values were read. Creating this file did not rerun migrations, change database objects, or modify migration or application source.

## Status

All 24 working-tree migrations passed the local rehearsal below. Each migration committed in its own transaction. `supabase/tests/security_role_separation.sql` passed and rolled back. The post-migration structural and privilege audit result was **PASS WITH FINDINGS**.

Three privilege exceptions remain pending architecture approval. They are recorded below as current implementation characteristics, not as approved production security decisions. Hosted preflight is still required. Local rehearsal success is not hosted deployment approval.

## Disposable database

| Item | Value |
|---|---|
| Container | `mediaiq_pg17_rehearsal_2152` |
| Volume | `mediaiq_pg17_rehearsal_2152_data` |
| Engine | PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) |
| Database | `postgres` |
| Local port | `127.0.0.1:54333` |
| Migration identity | `mediaiq_migrator` |
| Authentication | Local trust authentication |
| Stubs | Local Supabase stubs for `anon`, `authenticated`, `service_role`, `auth.users`, and `auth.uid()` |

This was not a hosted Supabase test. The migration role was not a superuser. It had `CREATEROLE` and `BYPASSRLS`, owned schema `public`, and had `CREATE` on database `postgres`.

Exactly 24 migration files were present. Each SHA-256 below was verified against the working-tree bytes before any migration ran. All 24 then committed. Stderr was empty for every migration. No warning, error, or unexpected notice appeared.

`supabase/tests/security_role_separation.sql` ran as `mediaiq_migrator` with `ON_ERROR_STOP`. Its output was `BEGIN`, `DO`, `DO`, `ROLLBACK`, plus the script notice `security role separation checks completed; rolling back`.

## Migration inventory

| # | Migration | SHA-256 |
|---|---|---|
| 1 | `20261118020645_mediaiq_workspace_business_foundation.sql` | `c42b3b7985b992f7838bb087f8bfe30047f4f164ef4b49e5f96274e72762b0b3` |
| 2 | `20261118055402_foundation_security_hardening.sql` | `4ccdcc85f642b1ba55e1dd3729b8f8cd7845ff3cab62af003953caf93d5c8d45` |
| 3 | `20261119130000_auth_security_audit.sql` | `0a22d061adb552ee7b0cafc74fd6a29327d22827125e1cf05a3022634b4c11f6` |
| 4 | `20261119131500_limit_anonymous_audit_events.sql` | `bab6c1ff68df87fe14f6ad219beab6dce289494c285fe7ff0001654be18c8313` |
| 5 | `20261119143000_security_role_separation.sql` | `2dfab2e3244554dbed8b816ec283819fa23678bd420fcb78dfbeea6d5bc8ae5c` |
| 6 | `20261119151000_fix_telemetry_column_reference.sql` | `b13f9e00d9aea9012befdc8fadaa36d621654e945de615088cd52faee4d54736` |
| 7 | `20261119152000_fix_throttle_variable_reference.sql` | `6c6c501c326c74fb5f29bbcb8ea5e0438b7978acfec0db61ce6bb189ff1c1269` |
| 8 | `20261119160000_signed_trusted_audit_events.sql` | `7bedebf92a9ac870820bf20bca7c22d743dced4a4b96def59a14e798dbc5770c` |
| 9 | `20261119180000_allow_email_signup_audit_context.sql` | `40c8009620c29c9d0486c043c2bb2c99ffea57725ed012e3dd43ed0fd3215f62` |
| 10 | `20261121231500_campaign_evidence_private.sql` | `38bfd0ec99d2d72b352dcb5e90aa52f2bb7dac3586213004c4a33b41d5f65681` |
| 11 | `20261122003000_campaign_evidence_list.sql` | `b2c90060bdfd80e06ae27c680612c6664090c3673b514589b1d98124e867b515` |
| 12 | `20261122143000_mia_request_lifecycle.sql` | `34ab1af86da66bd27d97d56fd11c2f123f45cc27d1717fd793e2957a39bcd30f` |
| 13 | `20261122144600_mia_ledger_privilege_tightening.sql` | `57edca173eb0ef7edee3fbf7211f15a367f031d8ef78032a3a41c37422f4a8b8` |
| 14 | `20261122150000_mia_ledger_owner_acl.sql` | `6d2eb719996802f4bf182892fa254912c75d8a2fab2cf701b37fbb50b4a16b5e` |
| 15 | `20261122151000_revoke_mia_trigger_execute.sql` | `2bccb2f7482b0e17bd1bc6c09dc66770a317f68e87471d37453d13c34cda5a1a` |
| 16 | `20261122152000_revoke_public_mia_trigger_execute.sql` | `1d452879b6cec34cc5b75dd1cfcd1303683fb2b894a6066d834146bd996a6564` |
| 17 | `20261122161000_refuse_validated_mia_question.sql` | `a9cf43a4abea9bd259747870eb599007e1aa4806c4b15424b92711a61c815a35` |
| 18 | `20261122173000_mia_test_budget.sql` | `7ddf501ace1c93bf8bcbea3ce7819308ccfe544a3acf46e03a16aa243729ea9e` |
| 19 | `20261122190000_mia_unpriced_usage_retention.sql` | `b404fde03a0ed22ba1b03063de5a1296fbb4fac56128c283931fd8689a8b5324` |
| 20 | `20261122194500_mia_input_limit_failure.sql` | `f23acd48ac77f24bb8f4a897feec5cddf541bbdcb5bdabc7fde8cd612af07aea` |
| 21 | `20261122213000_mia_selection_refusal.sql` | `5bd5b96dbce2b12e2766573508fcf2b9c9f85b0908475cd8f9925abefc0fa105` |
| 22 | `20261122223000_mia_transport_diagnostics.sql` | `d2cff68e63fb155c311e7cc26e513fa4a01e46f580c5fbc0f75295d13d811308` |
| 23 | `20261122233000_mia_reservation_reconciliation.sql` | `d461f5bfdac7e31116ad4eb6269226be5bfe80b5087501df92610c1f530dcb30` |
| 24 | `20261123183000_mia_reservation_lookup.sql` | `0512eeb62feb6bdb7fcf14d167976815c6bbfab297de705309d0b44604c7aa3f` |

## Audit result

The read-only catalog audit returned **PASS WITH FINDINGS**. Security, evidence, and MIA application-role boundaries matched the migration grants. Writer roles had no direct table privileges. All 49 functions in `public` and `private` had an empty `search_path`. `PUBLIC` had `EXECUTE` on none of those functions. The signing-key table was owned by `mediaiq_security_owner`, with forced row-level security and an owner-only policy. The database owner was `postgres`. `PUBLIC` had `CONNECT` and `TEMPORARY`. No application role had its own `CONNECT` grant.

These additional characteristics were observed:

- `mediaiq_security_operator` reaches maintenance through `SET ROLE mediaiq_security_maintainer`. The membership is `ADMIN` false, `INHERIT` false, and `SET` true.
- `mediaiq_security_maintainer` can execute `private.maintain_security_retention()` and `private.rotate_audit_signing_key()`.
- `mediaiq_security_writer` can execute only `private.record_trusted_auth_event(uuid, smallint, text, uuid, timestamptz, jsonb, jsonb, text)`, `private.record_auth_telemetry(text, jsonb, text)`, and `private.consume_auth_throttle(text, text, text[])`.
- Extension access relies on schema `USAGE`. In this rehearsal, `PUBLIC` retains `EXECUTE` on all 36 functions in schema `extensions`. `mediaiq_security_owner` and `mediaiq_migrator` have `USAGE` on that schema.
- `private.audit_event_types` has no row-level security. Its access list grants privileges only to `mediaiq_security_owner`.
- `mediaiq_evidence_writer` has function-only access to campaign evidence and MIA entry points. `README.md` states that the evidence database connection remains refused when `NODE_ENV` is `production` and when `VERCEL_ENV` is `production` or `preview`.

## Open privilege exceptions

The following are current implementation characteristics. Design approval remains open. None of them is an approved production security decision.

### A. Migrator administration

`mediaiq_migrator` is not a superuser. It has `CREATEROLE` and `BYPASSRLS`. It owns the foundation tables. It retains `ADMIN` membership on the roles it created, with `SET` false. That membership is persistent authority. It is not automatically limited to the time spent executing a migration. Whether this authority should remain after migrations is an open architecture decision.

### B. MIA counter and reader

`mediaiq_mia_reservation_counter` and `mediaiq_mia_reservation_reader` have `BYPASSRLS` and `NOLOGIN`. The counter has narrow table-level `SELECT` privileges used for cross-owner reservation counting. The reader has fifteen column-level `SELECT` grants and a controlled lookup function. Those grants restrict what each role can read. `BYPASSRLS` still applies globally to tables they can access.

The reader's 15 column-level `SELECT` grants constrain accessible columns, but do not themselves enforce owner-level row isolation. Because the reader has `BYPASSRLS`, owner scoping must be enforced by the `SECURITY DEFINER` lookup function itself. The 2026-11-26 structural audit on `mediaiq_pg17_rehearsal_2152` did not execute that lookup function. A later functional test on `mediaiq_pg17_owner_filter_1003`, recorded below, verified filtering for the supplied `p_owner_id`. The test does not authenticate the caller. Explicit threat-model approval for reader `BYPASSRLS` remains outstanding.

### C. Foundation RLS

The foundation tables have row-level security enabled and not forced. `mediaiq_migrator` owns these tables and has `BYPASSRLS`. `authenticated` remains subject to the foundation policies. The long-term owner and row-level-security design requires explicit architecture approval.

## Later functional owner-filter verification

This section records a later functional run on a second disposable environment. It does not change the 24 hashes above or the 2026-11-26 structural rehearsal on `mediaiq_pg17_rehearsal_2152`.

`mediaiq_pg17_owner_filter_1003` was a fresh disposable PostgreSQL 17.12 environment. All 24 migrations were applied successfully. The environment remains preserved. This was local disposable-environment evidence only. No hosted Supabase migration was applied or verified, and this result is not production approval.

`supabase/tests/mia_reservation_lookup.sql` passed. In that owner-A scenario, owner A received only owner A's eligible reservation and owner B received zero rows.

A separate ephemeral owner-B-only test passed. In that scenario, owner A received zero rows and owner B received exactly the eligible row.

Both tests verified the returned request, attempt, billing status, and amount fields. Both confirmed that reservation lookup did not change usage or budget accounting. Test data was rolled back. Post-test verification found zero temporary auth users, lookup rows, usage rows, request rows, campaign evidence rows, and reconciliation rows. The budget singleton remained at its original values.

These limits remain:

1. `private.list_eligible_mia_reservations` filters using the supplied `p_owner_id`. It does not independently authenticate the caller.
2. The application session boundary supplies the authenticated user ID.
3. The functional test does not close the architectural decision about reader `BYPASSRLS`.
4. The structural and functional results are local disposable-environment evidence only.
5. No hosted Supabase migration was applied or verified.
6. The document status remains exactly: **TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.**

## Hosted Supabase verification gaps

These items were not verified by this rehearsal:

- Hosted database owner and ACL.
- Hosted `PUBLIC` `CONNECT` and `TEMPORARY`.
- Supabase-managed role attributes and memberships.
- The actual migration execution identity and its role-administration capabilities.
- Hosted extension and `pgcrypto` ownership and ACLs.
- The real `auth.users` schema, ownership, and privileges.
- Hosted pooler authentication for `mediaiq_security_writer`.
- Supabase-specific row-level security and role behavior.

## Scope

The older baseline, `docs/security/postgres-17-tested-migration-baseline.md`, is preserved unchanged as historical evidence. It describes container `mediaiq_pg17_fresh_test` and records stale hashes for migrations 5, 8, and 10.

This 2026-11-26 record is the local test record for the 24 hashes above. It is not approval to deploy, and it is not a statement that hosted Supabase matches this disposable database.
