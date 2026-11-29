# PostgreSQL 17 tested migration baseline

This report records the MediaIQ-Assignment working tree and the read-only security audit of the disposable PostgreSQL 17.12 database. It does not independently repeat that audit. Catalog facts below are the findings from that inspection. The hashes, branch, and HEAD commit were read from the working tree when this file was created.

No hosted Supabase or Vercel target was contacted. No secret values were read.

## Git inspection

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD | `7ebb5b8ce80557cccff60a3a3b5fd8390c9e0f7a` |
| Subject | `feat: add MediaIQ campaign evidence explainer` |

## Disposable database

| Item | Value |
|---|---|
| Container | `mediaiq_pg17_fresh_test` |
| Volume | `mediaiq_pg17_fresh_test_data` |
| Engine | PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) |
| Database | `postgres` |
| Local port | `127.0.0.1:54330` |
| Migration role | `mediaiq_migrator` |

`mediaiq_migrator` is not a superuser. It has `CREATEROLE` and `BYPASSRLS`. The existing container `mediaiq_pg17_disposable` was not used for the successful migrations 23 and 24.

## Migration inventory

`supabase_migrations.schema_migrations` contained these 24 versions once each, in this order. SHA-256 values are the working-tree files at inspection time. The prior audit hashed the copies inside the container and found the same digests.

| # | Filename | SHA-256 | Differs from Git HEAD |
|---|---|---|---|
| 1 | `20261118020645_mediaiq_workspace_business_foundation.sql` | `c42b3b7985b992f7838bb087f8bfe30047f4f164ef4b49e5f96274e72762b0b3` | no |
| 2 | `20261118055402_foundation_security_hardening.sql` | `4ccdcc85f642b1ba55e1dd3729b8f8cd7845ff3cab62af003953caf93d5c8d45` | no |
| 3 | `20261119130000_auth_security_audit.sql` | `0a22d061adb552ee7b0cafc74fd6a29327d22827125e1cf05a3022634b4c11f6` | no |
| 4 | `20261119131500_limit_anonymous_audit_events.sql` | `bab6c1ff68df87fe14f6ad219beab6dce289494c285fe7ff0001654be18c8313` | no |
| 5 | `20261119143000_security_role_separation.sql` | `bf9f02b996861a9c1fb111e6289572c8171a06dc180988a40c4a850d43a97835` | yes |
| 6 | `20261119151000_fix_telemetry_column_reference.sql` | `b13f9e00d9aea9012befdc8fadaa36d621654e945de615088cd52faee4d54736` | yes |
| 7 | `20261119152000_fix_throttle_variable_reference.sql` | `6c6c501c326c74fb5f29bbcb8ea5e0438b7978acfec0db61ce6bb189ff1c1269` | yes |
| 8 | `20261119160000_signed_trusted_audit_events.sql` | `f48332551a2151b2f17a80bd9e201dc938540aea9778a1a8bbd37a1ab5832cdc` | yes |
| 9 | `20261119180000_allow_email_signup_audit_context.sql` | `40c8009620c29c9d0486c043c2bb2c99ffea57725ed012e3dd43ed0fd3215f62` | yes |
| 10 | `20261121231500_campaign_evidence_private.sql` | `d56711ce6bf2893b31044e9051cdd14cd2e6998d256fe08ea992df7bde89f3a5` | yes |
| 11 | `20261122003000_campaign_evidence_list.sql` | `b2c90060bdfd80e06ae27c680612c6664090c3673b514589b1d98124e867b515` | yes |
| 12 | `20261122143000_mia_request_lifecycle.sql` | `34ab1af86da66bd27d97d56fd11c2f123f45cc27d1717fd793e2957a39bcd30f` | yes |
| 13 | `20261122144600_mia_ledger_privilege_tightening.sql` | `57edca173eb0ef7edee3fbf7211f15a367f031d8ef78032a3a41c37422f4a8b8` | yes |
| 14 | `20261122150000_mia_ledger_owner_acl.sql` | `6d2eb719996802f4bf182892fa254912c75d8a2fab2cf701b37fbb50b4a16b5e` | yes |
| 15 | `20261122151000_revoke_mia_trigger_execute.sql` | `2bccb2f7482b0e17bd1bc6c09dc66770a317f68e87471d37453d13c34cda5a1a` | yes |
| 16 | `20261122152000_revoke_public_mia_trigger_execute.sql` | `1d452879b6cec34cc5b75dd1cfcd1303683fb2b894a6066d834146bd996a6564` | yes |
| 17 | `20261122161000_refuse_validated_mia_question.sql` | `a9cf43a4abea9bd259747870eb599007e1aa4806c4b15424b92711a61c815a35` | yes |
| 18 | `20261122173000_mia_test_budget.sql` | `7ddf501ace1c93bf8bcbea3ce7819308ccfe544a3acf46e03a16aa243729ea9e` | yes |
| 19 | `20261122190000_mia_unpriced_usage_retention.sql` | `b404fde03a0ed22ba1b03063de5a1296fbb4fac56128c283931fd8689a8b5324` | yes |
| 20 | `20261122194500_mia_input_limit_failure.sql` | `f23acd48ac77f24bb8f4a897feec5cddf541bbdcb5bdabc7fde8cd612af07aea` | yes |
| 21 | `20261122213000_mia_selection_refusal.sql` | `5bd5b96dbce2b12e2766573508fcf2b9c9f85b0908475cd8f9925abefc0fa105` | yes |
| 22 | `20261122223000_mia_transport_diagnostics.sql` | `d2cff68e63fb155c311e7cc26e513fa4a01e46f580c5fbc0f75295d13d811308` | yes |
| 23 | `20261122233000_mia_reservation_reconciliation.sql` | `d461f5bfdac7e31116ad4eb6269226be5bfe80b5087501df92610c1f530dcb30` | yes |
| 24 | `20261123183000_mia_reservation_lookup.sql` | `0512eeb62feb6bdb7fcf14d167976815c6bbfab297de705309d0b44604c7aa3f` | yes |

Migrations 1–22 were committed by the ordered apply. The first migration 23 attempts failed and rolled back. The corrected migration 23 then completed with psql exit code 0, and migration 24 completed with psql exit code 0. Both versions are recorded. Those successful stdout streams contained command tags and no `WARNING` or `ERROR` line. They were not written to a retained psql log file.

## Role and membership findings

Neither `mediaiq_security_writer` nor `mediaiq_evidence_writer` has a role membership. Neither can `SET` an owner, maintainer, operator, counter, or reader role. `anon`, `authenticated`, and `service_role` also have no membership in those roles.

`mediaiq_migrator` keeps `ADMIN` true and `SET` false on the roles it created, from the bootstrap grantor `postgres`. Its own later grants have `ADMIN`, `INHERIT`, and `SET` false. The operator can `SET` `mediaiq_security_maintainer`. The maintainer can execute `private.rotate_audit_signing_key()`. The security writer cannot.

| Role | Login | Superuser | CREATEROLE | BYPASSRLS | INHERIT | Connection limit |
|---|---|---|---|---|---|---|
| `mediaiq_security_owner` | no | no | no | no | no | default |
| `mediaiq_security_writer` | yes | no | no | no | no | 8 |
| `mediaiq_security_maintainer` | no | no | no | no | no | default |
| `mediaiq_security_operator` | yes | no | no | no | no | 2 |
| `mediaiq_evidence_owner` | no | no | no | no | no | default |
| `mediaiq_evidence_writer` | yes | no | no | no | no | 8 |
| `mediaiq_mia_reservation_counter` | no | no | no | yes | no | default |
| `mediaiq_mia_reservation_reader` | no | no | no | yes | no | default |

## Ownership, RLS, and function privileges

Evidence, MIA, reservation, audit, signing-key, telemetry, and security tables are owned by the matching `NOLOGIN` owner and have forced row-level security. Their policies are limited to that owner. `private.mia_reservation_reconciliation` is owned by `mediaiq_evidence_owner`, with forced row-level security and foreign key `mia_reservation_reconciliation_usage_fk` to `private.mia_usage(accounting_ref, attempt_number)`. `REFERENCES` on `private.mia_usage` is false for the evidence owner, the migration role, and both writers.

`private.audit_event_types` has neither row-level security nor policies. It is a global event-name list owned by `mediaiq_security_owner`. Browser roles have no table privilege on it.

The five foundation tables enable row-level security and do not force it. Their policies are permissive and scoped to `authenticated` through `auth.uid()` and membership checks. `mediaiq_migrator` owns them and has `BYPASSRLS`, so that role bypasses those policies. The application writers have no grants on those tables.

`private.count_unreconciled_mia_usage()` is owned by `mediaiq_mia_reservation_counter`. `private.list_eligible_mia_reservations(uuid)` is owned by `mediaiq_mia_reservation_reader`. `private.prevent_reservation_reconciliation_mutation()` and `private.reconcile_unknown_reservation(...)` are owned by `mediaiq_evidence_owner`. The trigger function grants `EXECUTE` only to the evidence owner. `PUBLIC` execute on it is false.

There were 30 `SECURITY DEFINER` functions and 19 invoker functions in `public` and `private`. Each had `search_path` set. `PUBLIC` and `anon` had no execute privilege on them. The security writer can execute only `private.consume_auth_throttle`, `private.record_auth_telemetry`, and `private.record_trusted_auth_event`. The evidence writer can execute the evidence and MIA functions, including claim, record, reconcile, and the reservation list. It cannot execute the counter function directly. It has no table `SELECT` on secrets, the signing key, campaign evidence, approval rows, or usage.

`authenticated` can execute the public workspace and business functions and several private foundation helpers. `service_role` can execute those private helpers and has `USAGE` on `private`, without `CREATE` and without `SELECT` on campaign evidence. The application pools do not use `service_role`.

## Conditions that prevent immediate hosted migration

1. **Uncommitted migration edits.** Twenty migration files differ from Git `HEAD`. The disposable database applied that working tree, not the committed snapshot.
2. **Ineffective `CONNECT` grants.** The disposable server log recorded `no privileges were granted for "postgres"` for the writer `CONNECT` statements. Connections still succeed there because `PUBLIC` has `CONNECT`. A host that has revoked `PUBLIC` `CONNECT` needs a grant from the database owner.
3. **Unverified hosted schema ownership.** This test made `mediaiq_migrator` the owner of `public`. Hosted ownership of `public` was not inspected. A migration role that does not own `public` and lacks `CREATE` can fail before the result seen here.

The audit verdict on the disposable schema was **PASS WITH CONDITIONS**. That verdict is not a statement that hosted Supabase is ready.

## Scope of this document

This file was added after the audit. Creating it did not rerun migrations, change database objects, or modify migration or application source. The report has not been checked by a second audit pass.
