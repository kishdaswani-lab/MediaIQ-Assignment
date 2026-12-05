# Supabase Auth integration verification

This records the isolated Supabase test for the Campaign Evidence Explainer. It is not hosted verification and it is not a production approval.

Status: TESTED ON AN ISOLATED LOCAL SUPABASE STACK. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

Milestone 6 replaced the counter’s table-wide select with `private.mia_hold_count`. The current record is `final-security-acceptance.md`. This file remains the Milestone 5 record.

The existing local MediaIQ database on port 54322 was not migrated. Hosted Supabase was not accessed. No provider call was made.

## What was verified

A fresh Supabase stack applied all 26 migration files, ending with `20261205233000` and `20261206013000`. Two synthetic users signed up through GoTrue, confirmed their email through the local mailbox, and received access tokens from password login. Those tokens were sent to PostgREST. The stored evidence owner matched the Auth user id. A request body and header that named the other user did not create a matching function, so PostgREST returned 404 and the stored owner stayed the signed-in user.

| Check | Result |
| --- | --- |
| Missing token | HTTP 401 |
| Malformed token | HTTP 401 |
| Signature from the wrong secret | HTTP 401 |
| Expired token signed with the project secret | HTTP 401 |
| Signed token with the subject changed and the original signature kept | HTTP 401 |
| Service-role token calling the session insert | HTTP 403 |
| Evidence table requested directly | HTTP 404 |
| Owner B reading, listing, or deleting Owner A evidence | No row returned. Owner A could still read it. |
| Owner B reading Owner A MIA context | No row returned |
| Reservation reader and counter `BYPASSRLS` | False |
| Global counter after one unknown row for each owner, one of them processing | `2` unreconciled unknown and `1` processing. The result has only those two integers. The rows were then removed. |
| `authenticated` selecting `private.mia_usage` | SQLSTATE 42501 |

`private.current_session_owner()` is a security-definer function owned by the migration role. It returns `auth.uid()` and nothing else. The evidence-owner role cannot keep `USAGE` on schema `auth` in this Supabase image, so the session functions call this helper. `EXECUTE` is granted to `mediaiq_evidence_owner` and not to `authenticated`.

The old private evidence functions that take an owner id now raise `42501`. New overloads take no owner id. `authenticated` and `service_role` cannot execute the retired signatures. The evidence writer cannot execute the new private insert.

Private MIA functions still accept an owner id. The public wrappers pass the session identity, and ordinary runtime roles cannot execute the private functions. A later grant of those private signatures would still be the wrong boundary. That residual is not closed.

## Browser

On `http://127.0.0.1:3105`, against this stack only:

- A synthetic account was created. The screen said to check the inbox. The local mailbox link confirmed the address.
- Password login opened authenticator enrollment.
- Opening `/upload` before a verified authenticator redirected to `/mfa/enroll`. Screenshot: [m5-aal1-upload-denied.png](evidence/m5-aal1-upload-denied.png).
- The authenticator code was not submitted in this browser session, so upload, Guided and Advanced figures, the library, refusal, provider-pending, and deletion were not repeated in the browser on this stack. Those behaviors remain covered by the application tests and by the earlier local demonstration. This milestone does not claim a new AAL2 browser walkthrough.

## Role attributes on this stack

`LOGIN`, `SUPERUSER`, `CREATEDB`, `CREATEROLE`, and `BYPASSRLS` were read from `pg_roles`. `anon`, `authenticated`, `mediaiq_evidence_owner`, `mediaiq_evidence_writer`, both reservation roles, and `mediaiq_security_writer` do not bypass row-level security. `authenticator` can log in and does not bypass it. The local `service_role` does bypass row-level security. That is the local Supabase role, not a hosted catalog inspection. It cannot execute the session insert.

`authenticated` is not a member of the evidence owner or the reservation counter. The writer is not a member of the evidence owner.

## Isolation

Project `mediaiqm5auth`. API port 55421. Database port 55422. Studio 55423. Mailbox 55424. Analytics 55427. The application used port 3105. Containers and volumes were named `supabase_*_mediaiqm5auth`. Ports 54322 and 54329–54334 were not used. The six protected PostgreSQL containers were still stopped. The existing MediaIQ database container stayed running.

The stack is removed after the evidence in this file is recorded. Removing it does not change the repository migrations.

## Still required before a hosted migration

- Owner approval to apply the migration history to hosted Supabase.
- A hosted role catalog, including `service_role`, reviewed after that apply.
- Confirmation that hosted PostgREST is the only component that sets the user claim.
- Provider, key, and deployment approvals. Those are unchanged.
- The quality-notes packet gap is unchanged.
