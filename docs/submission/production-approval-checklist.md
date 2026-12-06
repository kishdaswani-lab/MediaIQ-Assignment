# Production approval checklist

Prepared 6 December 2026. Checking a box here, in the repository, does not record the owner's approval. Approval is a separate decision. This package recommends **CONDITIONAL GO** and does not authorize the migration.

The production sentence remains: TESTED LOCALLY ON POSTGRESQL 17.12. NOT YET APPROVED FOR PRODUCTION DEPLOYMENT.

## Decision

- [ ] The owner authorizes applying the 27 migrations at a named git revision to one named Supabase project.
- [ ] The owner names the maintenance window and the operator.
- [ ] The owner accepts the residuals R7, R9, R10, R11, and R12 in `hosted-database-risk-register.md`, or stops for a code change.

## Evidence already in the repository

- [x] 27 migration files are inventoried in `hosted-database-migration-readiness.md`.
- [x] Local isolated apply on PostgreSQL 17.12 is recorded in `final-security-acceptance.md`.
- [x] Owner A browser AAL2, exact decimals, Guided and Advanced agreement, MIA pending and refusal, and deletion are recorded there.
- [x] The production evidence gate still refuses production and preview.
- [x] Register version 1.3 was not edited for this package.

## Evidence the owner still has to collect

- [ ] Project reference matches the CLI `Target:` line.
- [ ] Plan name, latest backup time, and PITR on or off are written down.
- [ ] Pre-migration dumps exist outside the repository and were not committed.
- [ ] If `auth.users` count is greater than zero, a platform backup or PITR restore path is confirmed. A default CLI dump is not enough.
- [ ] `hosted-database-preflight.sql` output is stored without secrets. Major version is 17. Custom roles and application tables are absent, or a resume point is approved.
- [ ] Dry run lists only the expected versions and no seed.
- [ ] `hosted-database-postflight.sql` has every `ok` value true.
- [ ] Audit signing secret was copied into the secret store without being printed, if sign-in audit will be enabled.
- [ ] Application verification in the runbook passed, or is explicitly deferred because no client is pointed at the host.

## Stays unauthorized after a successful push

- [ ] Opening `MEDIAIQ_EVIDENCE_DATABASE_URL` in production or preview.
- [ ] Creating the evidence-writer or security-writer password.
- [ ] Using a secret key or `service_role` for ordinary evidence.
- [ ] Setting `MEDIAIQ_OPENAI_API_KEY`.
- [ ] Selecting a model or accepting provider terms.
- [ ] Changing Vercel or deploying.
- [ ] Editing an applied migration file.
- [ ] Editing owner decision register version 1.3.

## Stop

Stop the push if the target is wrong, the preflight does not match, the backup is missing, or any postflight `ok` value is false. `db push` exiting zero is not acceptance.
