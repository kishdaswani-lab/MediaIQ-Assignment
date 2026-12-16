# Development database security acceptance

Local unpublished Milestone 11 record. 6 December 2026.

Security acceptance is not complete. Migrations stopped after five recorded versions. The checks below are the observed partial state, not a pass.

## Observed after the rollback

Schema `private` exists and is owned by `postgres`. `mediaiq_security_owner` exists, cannot log in, is not a superuser, does not bypass RLS, and does not inherit. `private.record_auth_telemetry` is owned by `mediaiq_security_owner` and still has the pre-fix body from `20261119143000`. The replacement body was rolled back with `20261119151000`.

Evidence roles, the evidence writer, `private.current_session_owner()`, campaign evidence, MIA reservation roles, and the hold-count table were not created. RLS, FORCE RLS, and policy acceptance for those objects was not run.

`service_role` privileges on the new MediaIQ tables were not remeasured after the partial apply. No privilege was changed.

## Milestone 11A

The correction does not grant CREATE, transfer schema ownership, or add privileges to `postgres`, `service_role`, or the application roles. An isolated PostgreSQL 17 test reproduced the 42501 failure for both `set_config` forms and for `reset role` without the runner's follow-up `SET SESSION ROLE`. The same test then restored the schema owner, revoked CREATE, and kept the replacement function owned by the restricted role, `SECURITY DEFINER`, with an empty `search_path`.

## Milestone 11B hosted result

The continuation completed. Role attributes match the migrations: evidence and security owner roles cannot log in; the evidence writer can log in with connection limit 8 and does not have superuser, bypass RLS, createrole, or createdb. The reservation reader and counter cannot log in and do not bypass RLS. `private.current_session_owner()` is owned by `postgres`, is `SECURITY DEFINER`, has an empty `search_path`, and is executable by `mediaiq_evidence_owner` rather than `anon`, `authenticated`, or `service_role`.

Protected evidence and MIA tables have RLS and FORCE RLS. `private.audit_event_types` and `private.mia_hold_count` do not. Runtime roles have no table privileges on `private.mia_hold_count`, and the applied migration rejects exposure of that table. Public evidence and MIA functions are granted to `authenticated` and derive the owner from the session. Private insert functions are not granted to `authenticated`, `service_role`, or the evidence writer.

`service_role` has `BYPASSRLS` and full privileges, including `TRUNCATE`, on `public.workspaces`, `public.workspace_members`, `public.businesses`, `public.business_members`, and `public.industry_taxonomy`. It has no table privilege on `public.audit_events`. Those public grants were not changed.

Hosted security acceptance remains conditional because of the `service_role` foundation-table privileges.

## Milestone 11C

Read-only inspection on 7 December 2026 confirmed the same eight `service_role` privileges on each of the five foundation tables. The grantor is `postgres`. They match the public-table default privilege, which `20261118020645` does not revoke from `service_role`. The application has no service-role client and no source reference to those tables.

A local migration, `20261207073000_revoke_service_role_foundation_privileges.sql`, would revoke only those `service_role` privileges. It was tested on a disposable PostgreSQL 17 and was not applied to the hosted project. The hosted grants are unchanged. Security acceptance is not complete.

## Milestone 11D

Read-only inspection confirmed that the table default is schema-specific for `postgres` in `public`, with no global table default. The unapplied migration now also revokes `service_role` from that one default. `supabase_admin` defaults are not changed. Trigger-helper `EXECUTE` grants remain because those functions return `trigger` and cannot be called as ordinary statements.

The refined file was tested again on disposable PostgreSQL 17. A later table created by `postgres` did not receive `service_role`. Authenticated grants, ownership, row-level security, and forced row-level security stayed in place. The hosted grants and defaults are unchanged. Security acceptance is not complete.

## Milestone 11E

The same file, checksum `97dbc8e06c5f11167f525b55dc2a052e78d42f86f2db076df5e2ed5c8557ab04`, was applied twice by a non-superuser `cli_login` session whose effective role was `postgres`. `postgres` was not a superuser. The five-table result, the future-table default, authenticated behavior, trigger execution, and the role-transition database test passed on disposable PostgreSQL 17.12.

## Milestone 12

The owner authorized one push to `the hosted project`. The same file was applied once. Read-only inspection recorded 28 versions, with `20261207073000` present once. `service_role` no longer has the eight privileges on the five foundation tables. The `postgres` public-table default no longer includes `service_role`. `authenticated` grants, owners, row-level security, forced row-level security, policy counts, and the other default ACLs were unchanged.

Backup list checked the same day: `pitr_enabled` false, `backups` empty, `walg_enabled` true. No plan or backup setting was changed. The Free plan remains a previously observed fact because this check did not return a plan name. Production readiness is not accepted. The production evidence connection stays closed.

The earlier partial-apply list is superseded by the Milestone 11B catalog checks and the synthetic owner-isolation check. Milestone 12 did not by itself accept the hosted database.

## Milestone 13

Read-only inspection on 7 December 2026 confirmed the Milestone 12 privilege result, the role boundaries, and the session-derived public functions. The hosted project still has no users and no evidence rows, so hosted end-to-end isolation was not repeated. The same 28 migrations passed owner isolation, invalid and expired JWT rejection, and the reservation lifecycle on a disposable Supabase stack that was removed afterward. The hosted development verdict is a conditional pass. Production remains NO-GO. Details are in `docs/submission/milestone-13-hosted-security-acceptance.md`.

## Milestone 14

The first run pointed the public client at `the hosted project` and stopped at authenticator enrollment. Those two hosted users were deleted. The continuation pointed the public client back at the local API so Mailpit could capture signup mail, without changing hosted settings. Owner A's local workspace opened. A valid CSV was not saved because the local database does not contain the evidence functions. Invalid CSV rejection was verified in the browser. Isolation, MIA, and deletion were not run. A later read-only check of `the hosted project` still showed zero Auth users, zero evidence, zero workspaces, 28 migrations, and no `service_role` grants on the five foundation tables. Production remains NO-GO. Details are in `docs/submission/milestone-14-development-application-integration.md`.
