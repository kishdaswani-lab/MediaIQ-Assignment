# Development environment cost model

Local unpublished Milestone 9 estimate. Research date: 6 December 2026.

Prices are published list prices in USD. They are not a quote, not an invoice, and not measured MediaIQ usage. No paid service was started.

## Sources

| Topic | Source | Accessed |
| --- | --- | --- |
| Plan fees, included quotas, compute add-on table, PITR $100 per 7 days | https://supabase.com/pricing | 6 December 2026 |
| Two active Free projects, paused projects excluded, plans cannot be mixed | https://supabase.com/docs/guides/platform/billing-on-supabase | 6 December 2026 |
| Nano is $0 on Free and billed as Micro on a paid organization. $10 compute credit. Compute hours are outside the Spend Cap. | https://supabase.com/docs/guides/platform/manage-your-usage/compute | 6 December 2026 |
| Daily backup retention and what a backup does not contain | https://supabase.com/docs/guides/platform/backups | 6 December 2026 |
| Free plan has no automatic backups | https://supabase.com/kb/faqs/platform/free-plan-backups | 6 December 2026. Page updated 2026-10-30. |

Published differences to keep visible:

- File storage overage is $0.0213 per GB on the pricing page and $0.021 per GB in the billing guide. This model uses $0.0213 and assumes zero overage.
- The pricing compute table lists Large at $110 per month. The compute guide lists about $111 from an hourly rate. This model does not use Large.
- PITR is $100, $200, and about $400 per month for 7, 14, and 28 days on the pricing and backup pages. The backup page also shows hourly rates of $0.137, $0.274, and $0.55.

Tax is UNKNOWN. The pricing page says indirect tax can apply from the billing address.

PHP conversion is an estimate. A secondary reproduction of the Bangko Sentral ng Pilipinas reference bulletin showed 64.109 PHP per 1 USD, published 4 December 2026, and still displayed on 6 December 2026. This assessment did not download the BSP bulletin file. PHP figures are rounded to the peso.

## What each dollar buys

| Line | Free | Pro | Team |
| --- | --- | --- | --- |
| Base subscription | $0 | $25 per month | $599 per month |
| Included compute credit | None | $10, one Nano or one Micro | $10, one Nano or one Micro |
| Extra project compute | Not available as a paid add-on. The limit is two active projects. | Each project's own compute. Micro is about $10. | Same compute table. |
| Daily database backups | Not included | 7 days | 14 days |
| PITR | Not available | About $100 per project per 7 days | Same add-on price |
| Database allowance | 500 MB per project | 8 GB disk per project, then $0.125 per GB | Same as Pro |
| File storage | 1 GB, then the published overage | 100 GB, then $0.0213 per GB | Same as Pro |
| Egress | 5 GB, then the published overage | 250 GB, then $0.09 per GB | Same as Pro |
| Spend cap | Fair-use restrictions instead of a spend cap | On by default for usage overages. It does not cover compute hours or the $25 subscription. | Not used in this recommendation |

A backup is a database backup. It does not restore Storage object bytes, custom-role passwords, Vercel environment variables, or a provider key. Auth rows that live in the Postgres `auth` schema are part of a database backup only to the extent the platform backup includes that schema. Milestone 7 recorded that the default CLI `db dump` excludes `auth`, `storage`, data, and custom roles. A dashboard daily backup is a different mechanism and still excludes Storage bytes and custom-role passwords.

## Usage assumption

The rehearsal is synthetic and small: schema, functions, and a few test rows. Assumed database size under 500 MB, file storage unused, egress under 5 GB, Auth users limited to test accounts, Edge Functions and Realtime unused, no custom domain, no log drain, no phone MFA, no branching, no read replica.

Under that assumption every overage line is $0. If the assumption is wrong, Pro egress is $0.09 per extra GB, disk is $0.125 per extra GB, and storage is $0.0213 per extra GB. Those are published rates, not a forecast of MediaIQ traffic.

## Scenario 1: minimal Free development

Keep `mediaiq-dev`. Add one empty Free project if the owner confirms a remaining active slot.

| Line | Monthly | Annual |
| --- | --- | --- |
| Subscription | $0 | $0 |
| Compute | $0 Nano | $0 |
| Backups | $0, and none are included | $0 |
| PITR | $0, unavailable | $0 |
| Estimated usage | $0 | $0 |
| Total | $0 | $0 |
| PHP estimate | ₱0 | ₱0 |

This is the recommended development cost. It depends on the UNKNOWN confirmation that the organization is Free and that one active slot remains.

## Scenario 2: paid development with backups

New Pro organization. One new Micro project. The Free organization and `mediaiq-dev` stay on Free.

| Line | Monthly | Annual |
| --- | --- | --- |
| Pro subscription | $25 | $300 |
| Micro compute | $10 | $120 |
| Compute credit | −$10 | −$120 |
| Daily backups | Included | Included |
| PITR | $0, not enabled | $0 |
| Estimated usage | $0 | $0 |
| Total | $25 | $300 |
| PHP estimate | about ₱1,603 | about ₱19,233 |

Upgrading the existing organization instead, and then running both the preserved Nano project and a new Micro project, bills both as compute:

$25 + $10 + $10 − $10 = $35 per month, about $420 per year, about ₱2,244 per month. That spends money on the preserved project without rehearsing on it. It is not the recommended paid shape.

Adding 7-day PITR to the single paid development project adds $100 per month, about $1,200 per year. Not recommended for synthetic data.

## Scenario 3: separate development and production

Production remains unauthorized. These figures show the later bill if the owner adds it.

### 3A. Free development and one Pro production project

Development stays on Scenario 1. Production is a new Pro organization with one Micro project, or the Scenario 2 organization reused only after development is finished and a separate production project is approved.

If development is Free and production is the only paid project:

| Line | Monthly | Annual |
| --- | --- | --- |
| Free development | $0 | $0 |
| Pro production subscription | $25 | $300 |
| Micro compute | $10 | $120 |
| Compute credit | −$10 | −$120 |
| PITR | $0 | $0 |
| Total | $25 | $300 |
| PHP estimate | about ₱1,603 | about ₱19,233 |

### 3B. Both projects on one Pro organization

Only after the owner accepts that `mediaiq-dev` cannot remain on Free inside that same organization. The clean form is two new Micro projects, development and production, with `mediaiq-dev` left in the original Free organization.

| Line | Monthly | Annual |
| --- | --- | --- |
| Pro subscription | $25 | $300 |
| Two Micro projects | $20 | $240 |
| Compute credit | −$10 | −$120 |
| PITR | $0 | $0 |
| Total | $35 | $420 |
| PHP estimate | about ₱2,244 | about ₱26,926 |

### 3C. Production PITR added to 3B

7-day PITR on the production project only: $35 + $100 = $135 per month, about $1,620 per year, about ₱8,655 per month. Defer this until the owner sets an RPO below one day.

Team is $599 per month before compute and is not modeled as a recommendation. One Team organization with one Micro project is about $599 + $10 − $10 = $599 per month, about $7,188 per year, before tax.

## Sensitivity

- A paused Free project costs $0 and does not consume the two-project allowance. Pausing `mediaiq-dev` is not recommended and is not authorized.
- Deleting a project stops its compute charges and deletes its backups.
- Compute is billed per started hour. A project deleted mid-month still costs the hours it ran.
- One week of Free inactivity can pause the rehearsal project. Resuming it is an owner action. This milestone does not resume anything.
- Provider tokens, Vercel, and a custom domain are outside this model. They are $0 while unset.

## Unknown costs

- VAT, GST, or sales tax.
- The account's current plan, which if already Pro would replace Scenario 1 with an existing bill this API did not return.
- Nano connection-capacity limits.
- Any future price change. The pricing page says prices may change.
