# Development migration execution

Local unpublished Milestone 11 record. 6 December 2026.

Repository `main` at `0f04d379d52302da09cb17c676013419fc610578`, matching `origin/main`. Ordered migration manifest SHA-256: `3d8d4e396ebe0eeed486e5d850e8dad7531eed37ea5dce089a92ccd6ad1d77b2`.

## Target

`mediaiq-assignment-dev`, reference `the hosted project`, organization `the hosted organization`, region `ap-southeast-1`, status `ACTIVE_HEALTHY` before the push. Engine metadata 17.12.0.002. `version()` returned PostgreSQL 17.12 on x86_64-pc-linux-gnu. The CLI target line was `project the hosted project`. The other project reference was not used.

## Pre-migration baseline

Database `postgres`, UTF8, collation `en_US.UTF-8`. Inspection role `supabase_read_only_user`. Migration history absent. Schema `private` absent. `public.workspaces` absent. MediaIQ roles 0. Auth users, identities, and MFA factors 0. Storage buckets and objects 0.

## Command

Official `supabase db push --skip-vault --remote=the hosted project`. Seed data was not included. The dry run listed the same 27 files and no seeds. `--yes` was used only after that dry run named this reference.

## Result

The push stopped on `20261119151000_fix_telemetry_column_reference.sql`.

`ERROR: permission denied for schema private (SQLSTATE 42501)` at `revoke create on schema private from mediaiq_security_owner`.

That file is not in `supabase_migrations.schema_migrations`. Its function replacement did not remain: `private.record_auth_telemetry` does not contain `chosen_event_type`. The transaction rolled back. Files after it were not started.

Recorded versions, in order:

1. `20261118020645`
2. `20261118055402`
3. `20261119130000`
4. `20261119131500`
5. `20261119143000`

## Why the revoke failed

The hosted migration connects as a temporary `cli_login_` role and then runs `SET SESSION ROLE postgres`. `SET LOCAL ROLE` inside the `DO` block remains in effect for the rest of that transaction. `set_config('role', 'none', false)` then returns the session to the login role, not to `postgres`. The CLI restores `postgres` only after a statement it recognizes, such as `reset role`, and `set_config` is not one of those statements. The revoke therefore runs without schema ownership and fails with `42501`.

`set_config('role', 'none', true)` has the same result. It is not a valid fix. The same pattern was in:

- `20261119152000_fix_throttle_variable_reference.sql`
- `20261119160000_signed_trusted_audit_events.sql`
- `20261119180000_allow_email_signup_audit_context.sql`

Milestone 11A replaced those four statements with `reset role`. Files 1–5 were not edited. No hosted push, repair, or reset was run. The corrected manifest SHA-256 is `e31da108d45510b261582d70b589b6f1088645b7532fea34c7ef44501d533594`.

Corrected hashes, not yet applied:

| Filename | SHA-256 |
| --- | --- |
| 20261119151000_fix_telemetry_column_reference.sql | db101a2ff06780dfa279f8b737ec99d10114b63c111a0c40fb2bf3ce6d39ff48 |
| 20261119152000_fix_throttle_variable_reference.sql | 9c14f99e7a6c76a9afcb41d5c8889493b6e2e8f2dd2a8dd198d5ff94726f8b33 |
| 20261119160000_signed_trusted_audit_events.sql | a04ed366f01a9ea96dd3a8d07af7e870813b7738c079f77566a5bbbbea18f192 |
| 20261119180000_allow_email_signup_audit_context.sql | 3aa0ac710c19b886e0b033ee2fba43ea59b8c8be1f5cb06bbd5cb0a543ddb99f |

A later read-only query, target line `project the hosted project`, still shows only the first five versions. The telemetry function does not contain `chosen_event_type`.

## Milestone 11B continuation

On 6 December 2026 the pending 22 migrations were applied with `db push --skip-vault --remote=the hosted project`. The target line was `project the hosted project`. The pre-push baseline still had exactly the first five versions, no `chosen_event_type`, and no CREATE on `private` for `mediaiq_security_owner`.

All 22 files completed. The history now contains 27 versions, from `20261118020645` through `20261206023000`, in timestamp order. `private.record_auth_telemetry` contains `chosen_event_type`, is owned by `mediaiq_security_owner`, is `SECURITY DEFINER`, and has an empty `search_path`. No migration repair and no reset were used.

## Owner decision required before another push

The continuation approved for Milestone 11B has been executed. Do not push again unless a new migration is separately authorized.

## Manifest

| Seq | Filename | SHA-256 | Result |
|---:|---|---|---|
| 1 | 20261118020645_mediaiq_workspace_business_foundation.sql | c42b3b7985b992f7838bb087f8bfe30047f4f164ef4b49e5f96274e72762b0b3 | Recorded |
| 2 | 20261118055402_foundation_security_hardening.sql | 4ccdcc85f642b1ba55e1dd3729b8f8cd7845ff3cab62af003953caf93d5c8d45 | Recorded |
| 3 | 20261119130000_auth_security_audit.sql | 0a22d061adb552ee7b0cafc74fd6a29327d22827125e1cf05a3022634b4c11f6 | Recorded |
| 4 | 20261119131500_limit_anonymous_audit_events.sql | bab6c1ff68df87fe14f6ad219beab6dce289494c285fe7ff0001654be18c8313 | Recorded |
| 5 | 20261119143000_security_role_separation.sql | 2dfab2e3244554dbed8b816ec283819fa23678bd420fcb78dfbeea6d5bc8ae5c | Recorded |
| 6 | 20261119151000_fix_telemetry_column_reference.sql | b13f9e00d9aea9012befdc8fadaa36d621654e945de615088cd52faee4d54736 | Rolled back |
| 7 | 20261119152000_fix_throttle_variable_reference.sql | 6c6c501c326c74fb5f29bbcb8ea5e0438b7978acfec0db61ce6bb189ff1c1269 | Not started |
| 8 | 20261119160000_signed_trusted_audit_events.sql | 7bedebf92a9ac870820bf20bca7c22d743dced4a4b96def59a14e798dbc5770c | Not started |
| 9 | 20261119180000_allow_email_signup_audit_context.sql | 40c8009620c29c9d0486c043c2bb2c99ffea57725ed012e3dd43ed0fd3215f62 | Not started |
| 10 | 20261121231500_campaign_evidence_private.sql | 38bfd0ec99d2d72b352dcb5e90aa52f2bb7dac3586213004c4a33b41d5f65681 | Not started |
| 11 | 20261122003000_campaign_evidence_list.sql | b2c90060bdfd80e06ae27c680612c6664090c3673b514589b1d98124e867b515 | Not started |
| 12 | 20261122143000_mia_request_lifecycle.sql | 34ab1af86da66bd27d97d56fd11c2f123f45cc27d1717fd793e2957a39bcd30f | Not started |
| 13 | 20261122144600_mia_ledger_privilege_tightening.sql | 57edca173eb0ef7edee3fbf7211f15a367f031d8ef78032a3a41c37422f4a8b8 | Not started |
| 14 | 20261122150000_mia_ledger_owner_acl.sql | 6d2eb719996802f4bf182892fa254912c75d8a2fab2cf701b37fbb50b4a16b5e | Not started |
| 15 | 20261122151000_revoke_mia_trigger_execute.sql | 2bccb2f7482b0e17bd1bc6c09dc66770a317f68e87471d37453d13c34cda5a1a | Not started |
| 16 | 20261122152000_revoke_public_mia_trigger_execute.sql | 1d452879b6cec34cc5b75dd1cfcd1303683fb2b894a6066d834146bd996a6564 | Not started |
| 17 | 20261122161000_refuse_validated_mia_question.sql | a9cf43a4abea9bd259747870eb599007e1aa4806c4b15424b92711a61c815a35 | Not started |
| 18 | 20261122173000_mia_test_budget.sql | 7ddf501ace1c93bf8bcbea3ce7819308ccfe544a3acf46e03a16aa243729ea9e | Not started |
| 19 | 20261122190000_mia_unpriced_usage_retention.sql | b404fde03a0ed22ba1b03063de5a1296fbb4fac56128c283931fd8689a8b5324 | Not started |
| 20 | 20261122194500_mia_input_limit_failure.sql | f23acd48ac77f24bb8f4a897feec5cddf541bbdcb5bdabc7fde8cd612af07aea | Not started |
| 21 | 20261122213000_mia_selection_refusal.sql | 5bd5b96dbce2b12e2766573508fcf2b9c9f85b0908475cd8f9925abefc0fa105 | Not started |
| 22 | 20261122223000_mia_transport_diagnostics.sql | d2cff68e63fb155c311e7cc26e513fa4a01e46f580c5fbc0f75295d13d811308 | Not started |
| 23 | 20261122233000_mia_reservation_reconciliation.sql | d461f5bfdac7e31116ad4eb6269226be5bfe80b5087501df92610c1f530dcb30 | Not started |
| 24 | 20261123183000_mia_reservation_lookup.sql | 0512eeb62feb6bdb7fcf14d167976815c6bbfab297de705309d0b44604c7aa3f | Not started |
| 25 | 20261205233000_verified_session_owner.sql | e93c4b8cde6b1f227805a4a0bf64f840eeaa2b7dafe6d561cc47260a8c241a68 | Not started |
| 26 | 20261206013000_reservation_count_without_bypass.sql | abc3727adec26e34d08bf4c225b57ea6a439c30566cc978e026a886eb39e1333 | Not started |
| 27 | 20261206023000_hold_count_without_row_access.sql | b0352b3f1b4fccb02654c33850a0832063153aacb803d497414ea6fd3242ed6c | Not started |
