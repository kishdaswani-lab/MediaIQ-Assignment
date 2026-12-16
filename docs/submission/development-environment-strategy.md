# Development environment strategy

Local unpublished Milestone 9 assessment. 6 December 2026.

This document does not authorize a project, a plan change, a backup, a migration, or a production connection. Owner decision register v1.3 was not modified.

Repository `main` at `0f04d379d52302da09cb17c676013419fc610578`, matching `origin/main`.

## Verified account facts

The official CLI `supabase orgs list` returned one organization:

| Field | Value |
| --- | --- |
| Name | the hosted organization |
| Organization ID and slug | the hosted organization |

The organization payload contains only `id`, `slug`, and `name`. It does not contain the plan, a payment method, a quota counter, or an invoice.

The official CLI `supabase projects list` returned one project and no other project:

| Project | Reference | Region | Status | Creation date | Counts against a Free active quota? |
| --- | --- | --- | --- | --- | --- |
| the preserved project | the preserved project | ap-southeast-1 | ACTIVE_HEALTHY | 2026-11-17T19:59:06.628349Z | YES if the organization is still on the Free plan. UNKNOWN if the plan has changed. |

Database metadata on that project: host reported by the CLI, engine `17`, version `17.12.0.000`, release channel `ga`. The project list does not include plan, compute size, GitHub connection, or backup status.

No project in the authenticated list is paused, inactive, or otherwise restricted. Paused and deleted projects are not hidden by inference: the list contains one active project. This CLI session cannot see projects in an organization that was not returned.

This milestone did not call `supabase db query`, `supabase backups list`, or `supabase link`. Backup and PITR status was not re-queried. The same-day Milestone 8 inspection of this reference returned an empty backup list, PITR off, and `walg_enabled` true. That remains the latest backup observation, not a new confirmation.

Previously observed in the dashboard, and not reconfirmed by the API in this milestone: Free plan, Nano compute, no GitHub connection, no migrations, no backups. Those four dashboard statements are prior observations, not verified account facts for 9:14 PM.

## Published limits, distinct from this account

Sources were read on 6 December 2026.

| Claim | Published detail | Source |
| --- | --- | --- |
| Free project allowance | Two active free projects. The limit applies across every organization where the account is an Owner or Administrator. | [About billing on Supabase](https://supabase.com/docs/guides/platform/billing-on-supabase) |
| Paused projects | Paused projects do not count toward the Free project limit. A Free organization may keep as many paused projects as it wants. | Billing guide and [pricing](https://supabase.com/pricing) |
| Inactivity | Free projects are paused after one week of inactivity. Paid projects are not paused for inactivity. | Pricing page |
| Deleted projects | Deleting a project permanently removes its data and its backups. A deleted project is no longer in the inventory, so it does not consume the active allowance. | [Database Backups](https://supabase.com/docs/guides/platform/backups) |
| Plans cannot be mixed | One organization has one plan. A Free project and a Pro project cannot share an organization. | Billing guide |
| Paid project count | Pro and Team include the first project in the plan math and price additional projects from their compute, described as from $10 per month. No numeric Pro project cap was published on the pages read. | Pricing page |
| Free backups | No automatic database backups. Manual CLI dump is the documented substitute. | [Free plan backups](https://supabase.com/kb/faqs/platform/free-plan-backups), updated 2026-10-30 |
| Paid backups | Pro: daily backups kept 7 days. Team: 14 days. Enterprise: up to 30 days. | Backups guide and pricing page |
| PITR | Paid add-on. About $100 per month per 7 days of retention. Enabling PITR replaces daily backups. WAL archival is about every two minutes when there is activity. | Pricing page and backups guide |
| Nano compute | $0 on the Free plan. In a paid organization, an existing Nano project is billed as Micro. New paid projects cannot be launched on Nano. | [Manage Compute usage](https://supabase.com/docs/guides/platform/manage-your-usage/compute) |
| Compute credits | Pro and Team include $10 per month, enough for one Nano or one Micro project. Credits reset monthly and do not cover spend other than compute. Compute hours are not covered by the Spend Cap. | Compute guide and pricing page |
| Region lock | The region cannot be changed after creation. | [Available regions](https://supabase.com/docs/guides/platform/regions) |

Account-specific remaining quota is UNKNOWN. The owner can see plan and upcoming charges at `https://supabase.com/dashboard/org/the hosted organization/billing` and usage at the organization usage page. The new-project screen is the place the platform reports an exhausted Free allowance. Compute for the existing project is on that project's compute settings. Backups are under Database > Backups.

If this organization is still Free, and this account is not an Owner or Administrator of another active free project, the published rule leaves one active slot. That condition was not returned by the API.

## Why the existing project cannot host the 27-file rehearsal

`the preserved project` already contains the foundation and early audit objects that match the first four migrations. It has 18 `private.audit_event_types` rows and no `supabase_migrations.schema_migrations` table. Replaying those four files fails on existing objects. A full push is a NO-GO from Milestone 8B. Schema replacement is a NO-GO because there is no demonstrated restore point.

This milestone did not open the database and did not change the project. Its foundation and missing history stay as Milestone 8B left them. The project remains a preserved development candidate, not the rehearsal target and not production.

## Options

### Option A: second Free project

Recommended when the owner confirms the Free plan and a remaining active slot.

The current project stays active and unchanged. A new project in the same organization can be empty. Published cost is $0. The new project receives Nano compute, a 500 MB database allowance, and no automatic backups. It can pause after seven days without activity. Recovery of a failed rehearsal is to discard that project and create another empty one, or to rebuild from the 27 files, not to restore a platform backup.

This is suitable for synthetic migration rehearsals. It is not suitable for data that cannot be recreated. There is no customer data in the assignment rehearsal if the owner keeps the project synthetic.

Risk: the slot may already be consumed by an active project this CLI cannot see. Creating the project is the test, and this milestone does not create it. Another risk is pausing from inactivity during a long review gap.

### Option B: paid organization and a separate project

Not required for the academic rehearsal. Justified only when the owner wants daily backups or a project that does not pause.

Do not upgrade `the hosted organization` for this purpose. An organization has one plan. Upgrading it would move `mediaiq-dev` onto paid compute. An existing Nano project in a paid organization is billed as Micro, about $10 per month, and the $10 compute credit covers only one project. Two projects on that upgraded organization are about $25 + $10 + $10 − $10 = $35 per month before tax, even if nobody changes the existing schema.

The economical paid shape is a new Pro organization with one new Micro project, leaving the Free organization and `mediaiq-dev` untouched. That is $25 per month before usage and tax: $25 plan + $10 Micro − $10 credit. Daily backups are included for 7 days. PITR is a separate $100 per month for 7 days and is not recommended for synthetic development.

Team at $599 per month adds SOC 2, longer backup retention, and dashboard SSO. The assignment MVP does not need those controls. Team is not recommended.

### Option C: new isolated local Supabase

A future local stack can rehearse the SQL without a hosted quota. It must be a new workdir and a new project id, on ports other than 54322 and other than 54329–54334. The existing local MediaIQ database and the six protected environments stay untouched. This milestone does not start one.

Local Supabase does not reproduce hosted default privileges, the hosted `postgres` role boundary, platform backups, or the Free pause rule. Milestone 6 already showed that an isolated local stack can apply the security migrations. It is a useful no-cost supplement. It is not a substitute for an empty hosted project if the acceptance target is hosted Supabase.

The checked-in `supabase/config.toml` project id `MediaIQ` names the existing local stack. It is not the hosted reference `the preserved project`.

### Option D: another database host

Rejected. The migrations depend on Supabase Auth, `auth.uid()`, hosted role defaults, and the Supabase migration history table. A second Free Supabase project costs nothing under the published allowance. A new provider would add operational work without removing the need for a later Supabase acceptance run. No account was created.

## Recommended architecture

Development, after the owner confirms quota:

| Choice | Recommendation |
| --- | --- |
| Plan | Keep the current organization on Free unless the billing page shows it is no longer Free. |
| Projects | Leave `mediaiq-dev` in place. Add one empty project. Do not pause or delete the existing project. |
| Name | `mediaiq-assignment-dev` |
| Owner | `the hosted organization` |
| Region | Specific `ap-southeast-1` (Singapore). The assignment operator is in UTC+8, the preserved project is already in Singapore, and a specific region cannot drift inside a general APAC group. The region cannot be changed later. |
| Compute | Nano, the Free size. Do not buy a larger size for a synthetic schema rehearsal. |
| Postgres | Accept the platform PostgreSQL 17 offered at creation. The preserved project is 17.12. Record the exact version before migrating. |
| Backups | None on Free. Recovery is rebuild-from-migrations. No PITR. |
| Data | Synthetic rows only. No customer data and no production evidence. |
| Credentials | New project URL and new publishable key. Do not copy `.env.local`. Do not reuse the audit signing key, rate-limit pepper, or database URLs from the local file. |
| Provider | Leave the provider key unset. |
| Migrations | A later milestone applies all 27 files to the new reference only. |

Current local environment names, values not recorded here: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `MEDIAIQ_SECURITY_DATABASE_URL`, `MEDIAIQ_AUDIT_SIGNING_KEY`, `MEDIAIQ_AUDIT_SIGNING_KEY_ID`, `MEDIAIQ_RATE_LIMIT_PEPPER`, `MEDIAIQ_EVIDENCE_DATABASE_URL`.

## Production separation

Production is a later project, not `mediaiq-dev` and not `mediaiq-assignment-dev`.

A future production project needs its own Pro organization or a later decision to move development onto that paid organization. Recommended starting shape: Pro, Micro compute, specific `ap-southeast-1`, daily backups kept 7 days, PITR off until the owner sets an RPO shorter than one day. Separate URL, keys, database roles, signing key, and Vercel environment. The evidence-writer production gate stays closed. No provider key and no deployment are part of development approval.

Auth users are not in the database backup as a complete identity-system export beyond what Postgres Auth tables contain, and a backup restore does not return Storage object bytes. Daily backups omit custom-role passwords. Application environment variables and provider keys are outside Supabase backups. Each of those needs its own recovery copy, held by the owner, before production.

## Unknowns

- Current organization plan.
- Whether this account is Owner or Administrator of another active free project.
- Remaining Free slot, until the billing page or new-project screen says so.
- Current compute size of `the preserved project`.
- Nano direct and pooler connection limits. Micro publishes 60 direct and 200 pooler connections. Nano figures were not on the pricing table.
- Whether Pro has an unpublished project-count ceiling.
- Sales tax or VAT for this billing address.
- A fresh backup listing for the existing project. The latest listing is the Milestone 8 result from earlier on 6 December 2026.
