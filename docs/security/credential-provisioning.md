# Security credential provisioning

Migration `20261119143000_security_role_separation.sql` creates the security roles and does not create their passwords. It does not create `private.security_secrets`, generate passwords, or run `ALTER ROLE ... PASSWORD`.

`mediaiq_security_writer` and `mediaiq_security_operator` need separate passwords. Create each password outside migration SQL. The writer password belongs only in `MEDIAIQ_SECURITY_DATABASE_URL` on the application server. The operator password is for a person. It is not an application environment variable. Do not add it to Vercel, Preview, Production, or `.env.local`.

Local port `54322` is the direct local database. Hosted Preview and Production, when a security connection is approved, use the Supabase transaction pooler connection for the writer role. Copy that host from the Supabase dashboard. Do not point the application at the operator role.

The application pool allows one writer connection in each process. That is not a guarantee across every process. The role itself allows 8 connections.

## Proposed interactive provisioning

This procedure has not been tested. It needs a separate verification before anyone relies on it. Do not treat it as a completed runbook.

Do not generate a password in this repository, and do not execute a password change from these instructions until that verification exists. Do not put a password in a SQL file, a shell command, shell history, a log, or a chat.

1. Open an interactive `psql` session to the intended local database as a role that is allowed to change these role passwords. Do not pass a password on the command line.
2. At the `psql` prompt, run `\password mediaiq_security_writer` and enter the writer password when prompted.
3. Run `\password mediaiq_security_operator` and enter a different operator password when prompted.
4. Leave `psql`. `\password` asks for the secret interactively. It does not place the secret in a migration or in the shell command.
5. Put only the writer connection string in the server environment as `MEDIAIQ_SECURITY_DATABASE_URL`. For local development, use host `127.0.0.1` and port `54322`.
6. Do not create an environment variable for the operator password.

`supabase/tests/configure-security-env.mjs` and `supabase/tests/security_concurrency.mjs` require `MEDIAIQ_SECURITY_DATABASE_URL` to already be present in the local environment. They do not read a password table, and they do not connect to hosted Supabase. The concurrency script was not run as part of this revision.
