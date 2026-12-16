# Milestone 9 owner decisions

Local unpublished decision sheet. 6 December 2026.

No project, plan, backup, migration, credential, or deployment is authorized by this sheet.

## Recommendation

Create one new empty Free project, `mediaiq-assignment-dev`, in `the hosted organization`, region `ap-southeast-1`, Nano compute, after the owner confirms the plan is Free and one active slot remains. Leave `the preserved project` (`the preserved project`) unchanged. Estimated cost is $0 per month.

Do not upgrade the current organization. Do not apply the 27 migrations in this milestone.

## Development decisions

| Decision | Recommended | Alternative | Cost | Benefit | Risk | Approval | Defer? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Create a project | Yes, one empty project, after quota is confirmed | Keep rehearsing only on a future isolated local stack | $0 if Free | A clean 27-file history | Slot may be exhausted | Required | No, if the hosted rehearsal is the goal |
| Plan | Stay on Free | New Pro organization, not an upgrade of this one | $0, or $25 per month for Pro | Free is enough for synthetic SQL. Pro adds 7-day backups and no inactivity pause | Free can pause after 7 idle days and has no backup | Required | The Free choice can stand. Pro can wait |
| Region | `ap-southeast-1` | Another specific region | Included | Matches the operator timezone and the preserved project. Region is permanent | A later user base outside Singapore would need a new project | Required | No, once creation is approved |
| Compute | Nano | Micro on a paid organization | $0 on Free. About $10 on Pro, covered by the $10 credit for a single project | Enough for the schema rehearsal | Nano limits and the 500 MB cap | Required | No, once creation is approved |
| Backups | Accept none. Rebuild from migrations | Pro daily backups, 7 days | $0, or the $25 Pro shape | Avoids spending before the rehearsal | A failed Free project is discarded, not restored | Required | PITR can wait |
| Name | `mediaiq-assignment-dev` | Any name that is not `mediaiq-dev` or a production name | None | Separates the preserved project from the rehearsal | A vague name invites a push to the wrong reference | Required | No |

Minimum before creation: confirm the billing page, confirm one free active slot, and approve the six rows above. Creation itself is a later execution milestone.

## Production decisions

These are not included in a development approval.

| Decision | Recommended later answer | Approval |
| --- | --- | --- |
| Separate production project | Yes. Name `mediaiq-assignment-prod`. Never reuse `mediaiq-dev` or the development project | Required later |
| Paid plan | Pro. Not Team | Required later |
| Compute | Micro | Required later |
| Backups | Daily, 7 days. PITR off until an RPO under one day is required | Required later |
| Monitoring | Dashboard usage, Postgres metrics, and a tested restore on a copy | Required later |
| Provider | Remains unauthorized. No key and no model selection | Required later |
| Evidence connection | Remains closed | Required later |
| Vercel and deployment | Unchanged | Required later |

## Cost the owner is asked to accept now

$0 per month and $0 per year, if the Free slot exists.

The owner is not asked to accept the $25 Pro development shape or the $35 two-project Pro shape unless they reject Free backups and the pause rule.

PHP conversions in the cost model are estimates at 64.109 PHP per USD.

## Boundaries

Confirming this recommendation does not authorize project creation. A later message has to approve creation explicitly. A message that approves creation still does not authorize `supabase db push`, history repair, an organization upgrade, PITR, a production project, or a change to owner decision register v1.3.
