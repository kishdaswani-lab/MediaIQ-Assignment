\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() IS DISTINCT FROM 'postgres' OR current_user IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'identity mismatch: % %', current_database(), current_user;
  END IF;
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) THEN
    RAISE EXCEPTION 'migration role is superuser';
  END IF;
  IF current_setting('server_version') IS DISTINCT FROM '17.12' THEN
    RAISE EXCEPTION 'unexpected PostgreSQL version';
  END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261209211500') THEN
    RAISE EXCEPTION 'migration already recorded';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261209153000') IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'experiment guardrail migration missing';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261208172000') IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'predecessor missing';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations) IS DISTINCT FROM 30 THEN
    RAISE EXCEPTION 'unexpected migration count';
  END IF;
  IF to_regclass('private.mia_experiment') IS NULL OR to_regclass('private.mia_experiment_dispatch') IS NULL THEN
    RAISE EXCEPTION 'experiment tables missing';
  END IF;
  IF to_regprocedure('public.approve_harbor_experiment()') IS NOT NULL
    OR to_regprocedure('private.approve_harbor_experiment()') IS NOT NULL THEN
    RAISE EXCEPTION 'approval function already exists';
  END IF;
  IF (SELECT count(*) FROM private.mia_experiment) IS DISTINCT FROM 0
    OR (SELECT count(*) FROM private.mia_experiment_dispatch) IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'experiment rows already exist';
  END IF;
END
$$;
CREATE TEMP TABLE m39_membership ON COMMIT DROP AS
SELECT g.rolname AS grantor, a.admin_option, a.inherit_option, a.set_option
FROM pg_auth_members AS a
JOIN pg_roles AS member_role ON member_role.oid = a.member
JOIN pg_roles AS granted_role ON granted_role.oid = a.roleid
JOIN pg_roles AS g ON g.oid = a.grantor
WHERE granted_role.rolname = 'mediaiq_evidence_owner'
  AND member_role.rolname = 'postgres';
CREATE TEMP TABLE m39_before ON COMMIT DROP AS
SELECT
  (SELECT md5(coalesce(latest_question, '') || '|' || coalesce(latest_answer, '') || '|' || coalesce(latest_exchange_at::text, '')) FROM private.campaign_evidence WHERE id = '287359bb-62c6-445b-af8b-4e0c0e6e9301') AS exchange_digest,
  (SELECT octet_length(source_text) FROM private.campaign_evidence WHERE id = '287359bb-62c6-445b-af8b-4e0c0e6e9301') AS source_bytes,
  (SELECT php_spent::text || '|' || usd_spent::text || '|' || php_reserved::text || '|' || usd_reserved::text || '|' || php_hold::text || '|' || usd_hold::text FROM private.mia_test_budget) AS budget,
  (SELECT count(*) FROM private.mia_usage) AS usage_rows,
  (SELECT count(*) FROM private.mia_reservation_reconciliation) AS reconciliation_rows,
  (SELECT count(*) FROM private.campaign_evidence) AS evidence_rows,
  (SELECT count(*) FROM private.mia_request) AS request_rows,
  (SELECT coalesce(c.relacl::text, 'null') FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace WHERE n.nspname = 'private' AND c.relname = 'mia_usage') AS usage_acl,
  (SELECT coalesce(c.relacl::text, 'null') FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace WHERE n.nspname = 'private' AND c.relname = 'mia_experiment') AS experiment_acl;
GRANT CREATE ON SCHEMA private TO mediaiq_evidence_owner;
GRANT CREATE ON SCHEMA public TO mediaiq_evidence_owner;
GRANT mediaiq_evidence_owner TO postgres WITH INHERIT TRUE, SET TRUE;
SET LOCAL ROLE mediaiq_evidence_owner;
\i /tmp/m39-migration.sql
RESET ROLE;
REVOKE CREATE ON SCHEMA private FROM mediaiq_evidence_owner;
REVOKE CREATE ON SCHEMA public FROM mediaiq_evidence_owner;
GRANT mediaiq_evidence_owner TO postgres WITH INHERIT FALSE, SET FALSE;
INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES (
  '20261209211500',
  'approve_harbor_experiment',
  ARRAY[convert_from(decode('
