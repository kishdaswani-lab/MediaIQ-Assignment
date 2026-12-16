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
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261208172000') THEN
    RAISE EXCEPTION 'migration already recorded';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261207073000') THEN
    RAISE EXCEPTION 'predecessor missing';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations) IS DISTINCT FROM 28 THEN
    RAISE EXCEPTION 'unexpected migration count';
  END IF;
END
$$;
CREATE TEMP TABLE m33_membership ON COMMIT DROP AS
SELECT g.rolname AS grantor, a.admin_option, a.inherit_option, a.set_option
FROM pg_auth_members AS a
JOIN pg_roles AS member_role ON member_role.oid = a.member
JOIN pg_roles AS granted_role ON granted_role.oid = a.roleid
JOIN pg_roles AS g ON g.oid = a.grantor
WHERE granted_role.rolname = 'mediaiq_evidence_owner'
  AND member_role.rolname = 'postgres';
CREATE TEMP TABLE m33_before ON COMMIT DROP AS
SELECT
  (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'refuse_validated_mia_question') AS wrapper_hash,
  (SELECT md5(coalesce(latest_question, '') || '|' || coalesce(latest_answer, '') || '|' || coalesce(latest_exchange_at::text, '')) FROM private.campaign_evidence WHERE id = '287359bb-62c6-445b-af8b-4e0c0e6e9301') AS exchange_digest,
  (SELECT php_spent::text || '|' || usd_spent::text || '|' || php_reserved::text || '|' || usd_reserved::text || '|' || php_hold::text || '|' || usd_hold::text FROM private.mia_test_budget) AS budget,
  (SELECT count(*) FROM private.mia_usage) AS usage_rows,
  (SELECT count(*) FILTER (WHERE http_status IS NOT NULL) FROM private.mia_usage) AS http_rows,
  (SELECT count(*) FROM private.mia_reservation_reconciliation) AS reconciliation_rows;
GRANT CREATE ON SCHEMA private TO mediaiq_evidence_owner;
GRANT mediaiq_evidence_owner TO postgres WITH INHERIT TRUE, SET TRUE;
SET LOCAL ROLE mediaiq_evidence_owner;
\i /tmp/m30.sql
RESET ROLE;
REVOKE CREATE ON SCHEMA private FROM mediaiq_evidence_owner;
GRANT mediaiq_evidence_owner TO postgres WITH INHERIT FALSE, SET FALSE;
INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
VALUES (
  '20261208172000',
  'preserve_validated_exchange_on_server_refusal',
  ARRAY[convert_from(decode('LS0gQSB2YWxpZGF0ZWQgZmFjdHVhbCBleGNoYW5nZSBsaXZlcyBvbiBwcml2YXRlLmNhbXBhaWduX2V2aWRlbmNlLgotLSBBIHJlY29tbWVuZGF0aW9uLCBiZW5jaG1hcmssIHByZWRpY3Rpb24sIG9yIGNhdXNhbCByZWZ1c2FsIGxpdmVzIG9uIHRoZQotLSByZXF1ZXN0LiBUaGlzIHJlcGxhY2VtZW50IGtlZXBzIHRoZSByZXF1ZXN0IHVwZGF0ZSBhbmQgc3RvcHMgY29weWluZyB0aGUKLS0gcmVmdXNhbCBvbnRvIHRoZSBldmlkZW5jZSBleGNoYW5nZS4gSXQgZG9lcyBub3QgY2hhbmdlIG93bmVyc2hpcCwgZ3JhbnRzLAotLSByZXNlcnZhdGlvbiB0YWJsZXMsIG9yIGhpc3RvcmljYWwgcm93cy4KCmNyZWF0ZSBvciByZXBsYWNlIGZ1bmN0aW9uIHByaXZhdGUucmVmdXNlX3ZhbGlkYXRlZF9taWFfcXVlc3Rpb24oCiAgcF9vd25lcl9pZCB1dWlkLAogIHBfZXZpZGVuY2VfaWQgdXVpZCwKICBwX3JlcXVlc3RfaWQgdXVpZCwKICBwX3JlZnVzYWxfY29kZSB0ZXh0CikgcmV0dXJucyB0YWJsZSAoCiAgcmVxdWVzdF9pZCB1dWlkLAogIHN0YXRlIHRleHQsCiAgcmVzdWx0X2NvZGUgdGV4dCwKICByZW5kZXJlZF90ZXh0IHRleHQKKQpsYW5ndWFnZSBwbHBnc3FsCnNlY3VyaXR5IGRlZmluZXIKc2V0IHNlYXJjaF9wYXRoID0gJycKYXMgJCQKZGVjbGFyZQogIGN1cnJlbnRfc3RhdGUgdGV4dDsKICBjdXJyZW50X3R5cGUgdGV4dDsKICBjdXJyZW50X3F1ZXN0aW9uIHRleHQ7CiAgY3VycmVudF9yZW5kZXJlZCB0ZXh0OwogIHNlbnRlbmNlIHRleHQ7CiAgdXNhZ2VfZXhpc3RzIGJvb2xlYW47CmJlZ2luCiAgaWYgcF9vd25lcl9pZCBpcyBudWxsIG9yIHBfZXZpZGVuY2VfaWQgaXMgbnVsbCBvciBwX3JlcXVlc3RfaWQgaXMgbnVsbCB0aGVuCiAgICByYWlzZSBleGNlcHRpb24gJ293bmVyX2lkLCBldmlkZW5jZSBpZCwgYW5kIHJlcXVlc3QgaWQgYXJlIHJlcXVpcmVkJyB1c2luZyBlcnJjb2RlID0gJzIyMDIzJzsKICBlbmQgaWY7CgogIHNlbnRlbmNlIDo9IGNhc2UgcF9yZWZ1c2FsX2NvZGUKICAgIHdoZW4gJ3JlY29tbWVuZGF0aW9uJyB0aGVuICdNSUEgY2Fubm90IHJlY29tbWVuZCBhIGNhbXBhaWduIG9yIGJ1ZGdldCBjaGFuZ2UgZnJvbSB0aGlzIGV2aWRlbmNlLicKICAgIHdoZW4gJ2V4dGVybmFsX2JlbmNobWFyaycgdGhlbiAnTUlBIGNhbm5vdCB1c2UgYW4gZXh0ZXJuYWwgYmVuY2htYXJrLiBPbmx5IHRoaXMgc2F2ZWQgZXZpZGVuY2UgaXMgYXZhaWxhYmxlLicKICAgIHdoZW4gJ3ByZWRpY3Rpb24nIHRoZW4gJ01JQSBjYW5ub3QgcHJlZGljdCBmdXR1cmUgcGVyZm9ybWFuY2UgZnJvbSB0aGlzIGV2aWRlbmNlLicKICAgIHdoZW4gJ2NhdXNhbF9jbGFpbScgdGhlbiAnTUlBIGNhbm5vdCBleHBsYWluIGEgY2F1c2UgZnJvbSB0aGlzIGV2aWRlbmNlLicKICAgIGVsc2UgbnVsbAogIGVuZDsKICBpZiBzZW50ZW5jZSBpcyBudWxsIHRoZW4KICAgIHJhaXNlIGV4Y2VwdGlvbiAncmVmdXNhbCBjb2RlIGlzIG5vdCBhIHZhbGlkYXRlZCBzZXJ2ZXIgcmVmdXNhbCcgdXNpbmcgZXJyY29kZSA9ICcyMjAyMyc7CiAgZW5kIGlmOwoKICBwZXJmb3JtIHBnX2NhdGFsb2cuc2V0X2NvbmZpZygnbWVkaWFpcS5ldmlkZW5jZV9vd25lcl9pZCcsIHBfb3duZXJfaWQ6OnRleHQsIHRydWUpOwoKICBwZXJmb3JtIDEKICBmcm9tIHByaXZhdGUuY2FtcGFpZ25fZXZpZGVuY2UgYXMgZXZpZGVuY2UKICB3aGVyZSBldmlkZW5jZS5pZCA9IHBfZXZpZGVuY2VfaWQKICAgIGFuZCBldmlkZW5jZS5vd25lcl9pZCA9IHBfb3duZXJfaWQKICBmb3IgdXBkYXRlOwoKICBpZiBub3QgZm91bmQgdGhlbgogICAgcmV0dXJuIHF1ZXJ5IHNlbGVjdCBudWxsOjp1dWlkLCBudWxsOjp0ZXh0LCAnbm90X2ZvdW5kJzo6dGV4dCwgbnVsbDo6dGV4dDsKICAgIHJldHVybjsKICBlbmQgaWY7CgogIHNlbGVjdCByZXF1ZXN0LnN0YXRlLCByZXF1ZXN0LnJlcXVlc3RfdHlwZSwgcmVxdWVzdC5xdWVzdGlvbl90ZXh0LCByZXF1ZXN0LnJlbmRlcmVkX3RleHQKICAgIGludG8gY3VycmVudF9zdGF0ZSwgY3VycmVudF90eXBlLCBjdXJyZW50X3F1ZXN0aW9uLCBjdXJyZW50X3JlbmRlcmVkCiAgZnJvbSBwcml2YXRlLm1pYV9yZXF1ZXN0IGFzIHJlcXVlc3QKICB3aGVyZSByZXF1ZXN0LmlkID0gcF9yZXF1ZXN0X2lkCiAgICBhbmQgcmVxdWVzdC5vd25lcl9pZCA9IHBfb3duZXJfaWQKICAgIGFuZCByZXF1ZXN0LmV2aWRlbmNlX2lkID0gcF9ldmlkZW5jZV9pZAogIGZvciB1cGRhdGU7CgogIGlmIG5vdCBmb3VuZCBvciBjdXJyZW50X3R5cGUgaXMgZGlzdGluY3QgZnJvbSAnZXZpZGVuY2VfcXVlc3Rpb24nIHRoZW4KICAgIHJldHVybiBxdWVyeSBzZWxlY3QgbnVsbDo6dXVpZCwgbnVsbDo6dGV4dCwgJ25vdF9mb3VuZCc6OnRleHQsIG51bGw6OnRleHQ7CiAgICByZXR1cm47CiAgZW5kIGlmOwoKICBpZiBjdXJyZW50X3N0YXRlID0gJ3JlZnVzZWQnIHRoZW4KICAgIHJldHVybiBxdWVyeSBzZWxlY3QgcF9yZXF1ZXN0X2lkLCAncmVmdXNlZCc6OnRleHQsICd1bmNoYW5nZWQnOjp0ZXh0LCBjdXJyZW50X3JlbmRlcmVkOwogICAgcmV0dXJuOwogIGVuZCBpZjsKCiAgaWYgY3VycmVudF9zdGF0ZSBpcyBkaXN0aW5jdCBmcm9tICd2YWxpZGF0aW5nJyBvciBjdXJyZW50X3F1ZXN0aW9uIGlzIG51bGwgdGhlbgogICAgcmV0dXJuIHF1ZXJ5IHNlbGVjdCBwX3JlcXVlc3RfaWQsIGN1cnJlbnRfc3RhdGUsICdub3RfcmVmdXNhYmxlJzo6dGV4dCwgY3VycmVudF9yZW5kZXJlZDsKICAgIHJldHVybjsKICBlbmQgaWY7CgogIHNlbGVjdCBleGlzdHMgKAogICAgc2VsZWN0IDEKICAgIGZyb20gcHJpdmF0ZS5taWFfdXNhZ2UgYXMgdXNhZ2UKICAgIHdoZXJlIHVzYWdlLmFjY291bnRpbmdfcmVmID0gcF9yZXF1ZXN0X2lkCiAgICAgIGFuZCB1c2FnZS5vd25lcl9pZCA9IHBfb3duZXJfaWQKICApCiAgICBpbnRvIHVzYWdlX2V4aXN0czsKCiAgaWYgdXNhZ2VfZXhpc3RzIHRoZW4KICAgIHJldHVybiBxdWVyeSBzZWxlY3QgcF9yZXF1ZXN0X2lkLCBjdXJyZW50X3N0YXRlLCAnbm90X3JlZnVzYWJsZSc6OnRleHQsIGN1cnJlbnRfcmVuZGVyZWQ7CiAgICByZXR1cm47CiAgZW5kIGlmOwoKICB1cGRhdGUgcHJpdmF0ZS5taWFfcmVxdWVzdCBhcyByZXF1ZXN0CiAgc2V0CiAgICBzdGF0ZSA9ICdyZWZ1c2VkJywKICAgIHJlbmRlcmVkX3RleHQgPSBzZW50ZW5jZSwKICAgIHZhbGlkYXRlZF9yZWZlcmVuY2VzID0gcGdfY2F0YWxvZy5qc29uYl9idWlsZF9hcnJheSgKICAgICAgcGdfY2F0YWxvZy5qc29uYl9idWlsZF9vYmplY3QoJ2tpbmQnLCAnc2VydmVyX3JlZnVzYWwnLCAnY29kZScsIHBfcmVmdXNhbF9jb2RlKQogICAgKSwKICAgIGZhaWx1cmVfY2F0ZWdvcnkgPSBudWxsLAogICAgY29tcGxldGVkX2F0ID0gcGdfY2F0YWxvZy5ub3coKQogIHdoZXJlIHJlcXVlc3QuaWQgPSBwX3JlcXVlc3RfaWQKICAgIGFuZCByZXF1ZXN0Lm93bmVyX2lkID0gcF9vd25lcl9pZAogICAgYW5kIHJlcXVlc3QuZXZpZGVuY2VfaWQgPSBwX2V2aWRlbmNlX2lkCiAgICBhbmQgcmVxdWVzdC5zdGF0ZSA9ICd2YWxpZGF0aW5nJzsKCiAgaWYgbm90IGZvdW5kIHRoZW4KICAgIHJldHVybiBxdWVyeSBzZWxlY3QgcF9yZXF1ZXN0X2lkLCBjdXJyZW50X3N0YXRlLCAnbm90X3JlZnVzYWJsZSc6OnRleHQsIGN1cnJlbnRfcmVuZGVyZWQ7CiAgICByZXR1cm47CiAgZW5kIGlmOwoKICByZXR1cm4gcXVlcnkgc2VsZWN0IHBfcmVxdWVzdF9pZCwgJ3JlZnVzZWQnOjp0ZXh0LCAncmVmdXNlZCc6OnRleHQsIHNlbnRlbmNlOwplbmQ7CiQkOwoKY29tbWVudCBvbiBmdW5jdGlvbiBwcml2YXRlLnJlZnVzZV92YWxpZGF0ZWRfbWlhX3F1ZXN0aW9uKHV1aWQsIHV1aWQsIHV1aWQsIHRleHQpIGlzCiAgJ1JlZnVzZXMgb25lIG93bmVkIHZhbGlkYXRpbmcgcXVlc3Rpb24gd2l0aCBhIHNlcnZlciBzZW50ZW5jZS4gSXQgd3JpdGVzIG5vIHVzYWdlIHJvdywgYWNjZXB0cyBubyBjYWxsZXIgYW5zd2VyLCBhbmQgZG9lcyBub3QgcmVwbGFjZSB0aGUgc2F2ZWQgZXZpZGVuY2UgZXhjaGFuZ2UuJzsKCmFsdGVyIGZ1bmN0aW9uIHByaXZhdGUucmVmdXNlX3ZhbGlkYXRlZF9taWFfcXVlc3Rpb24odXVpZCwgdXVpZCwgdXVpZCwgdGV4dCkKICBvd25lciB0byBtZWRpYWlxX2V2aWRlbmNlX293bmVyOwo=', 'base64'), 'UTF8')]
);
DO $$
DECLARE
  admin_row record;
  self_row record;
  function_row record;
  wrapper_row record;
  before_row record;
  membership_count integer;
BEGIN
  IF current_user IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'role was not reset';
  END IF;
  SELECT count(*) INTO membership_count FROM m33_membership;
  IF membership_count IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION 'expected two membership rows, found %', membership_count;
  END IF;
  SELECT admin_option, inherit_option, set_option INTO admin_row
  FROM pg_auth_members AS a
  JOIN pg_roles AS member_role ON member_role.oid = a.member
  JOIN pg_roles AS granted_role ON granted_role.oid = a.roleid
  JOIN pg_roles AS g ON g.oid = a.grantor
  WHERE granted_role.rolname = 'mediaiq_evidence_owner'
    AND member_role.rolname = 'postgres'
    AND g.rolname = 'supabase_admin';
  IF admin_row.admin_option IS DISTINCT FROM true
    OR admin_row.inherit_option IS DISTINCT FROM false
    OR admin_row.set_option IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'supabase_admin membership changed';
  END IF;
  SELECT admin_option, inherit_option, set_option INTO self_row
  FROM pg_auth_members AS a
  JOIN pg_roles AS member_role ON member_role.oid = a.member
  JOIN pg_roles AS granted_role ON granted_role.oid = a.roleid
  JOIN pg_roles AS g ON g.oid = a.grantor
  WHERE granted_role.rolname = 'mediaiq_evidence_owner'
    AND member_role.rolname = 'postgres'
    AND g.rolname = 'postgres';
  IF self_row.admin_option IS DISTINCT FROM false
    OR self_row.inherit_option IS DISTINCT FROM false
    OR self_row.set_option IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'postgres membership not restored';
  END IF;
  IF has_schema_privilege('mediaiq_evidence_owner', 'private', 'create') THEN
    RAISE EXCEPTION 'owner create remains';
  END IF;
  IF pg_has_role('postgres', 'mediaiq_evidence_owner', 'set')
    OR pg_has_role('postgres', 'mediaiq_evidence_owner', 'usage') THEN
    RAISE EXCEPTION 'membership privilege remains usable';
  END IF;
  SELECT r.rolname AS owner, p.prosecdef, p.proconfig AS config, coalesce(p.proacl::text, 'null') AS acl,
    pg_get_functiondef(p.oid) AS body
  INTO function_row
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  JOIN pg_roles AS r ON r.oid = p.proowner
  WHERE n.nspname = 'private' AND p.proname = 'refuse_validated_mia_question';
  IF function_row.owner IS DISTINCT FROM 'mediaiq_evidence_owner'
    OR function_row.prosecdef IS DISTINCT FROM true
    OR NOT (function_row.config @> ARRAY['search_path=""']::text[])
    OR function_row.acl IS DISTINCT FROM '{mediaiq_evidence_owner=X/mediaiq_evidence_owner}'
    OR function_row.body LIKE '%latest_question%'
    OR function_row.body NOT LIKE '%update private.mia_request%' THEN
    RAISE EXCEPTION 'private function check failed';
  END IF;
  IF has_function_privilege('public', 'private.refuse_validated_mia_question(uuid,uuid,uuid,text)', 'execute')
    OR has_function_privilege('anon', 'private.refuse_validated_mia_question(uuid,uuid,uuid,text)', 'execute')
    OR has_function_privilege('authenticated', 'private.refuse_validated_mia_question(uuid,uuid,uuid,text)', 'execute')
    OR has_function_privilege('service_role', 'private.refuse_validated_mia_question(uuid,uuid,uuid,text)', 'execute')
    OR has_function_privilege('mediaiq_evidence_writer', 'private.refuse_validated_mia_question(uuid,uuid,uuid,text)', 'execute') THEN
    RAISE EXCEPTION 'private execute grant widened';
  END IF;
  SELECT md5(pg_get_functiondef(p.oid)) AS wrapper_hash, coalesce(p.proacl::text, 'null') AS acl, p.prosecdef, r.rolname AS owner
  INTO wrapper_row
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  JOIN pg_roles AS r ON r.oid = p.proowner
  WHERE n.nspname = 'public' AND p.proname = 'refuse_validated_mia_question';
  SELECT * INTO before_row FROM m33_before;
  IF wrapper_row.wrapper_hash IS DISTINCT FROM before_row.wrapper_hash
    OR wrapper_row.acl IS DISTINCT FROM '{mediaiq_evidence_owner=X/mediaiq_evidence_owner,authenticated=X/mediaiq_evidence_owner}'
    OR wrapper_row.owner IS DISTINCT FROM 'mediaiq_evidence_owner'
    OR wrapper_row.prosecdef IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'public wrapper changed';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.refuse_validated_mia_question(uuid,uuid,text)', 'execute') THEN
    RAISE EXCEPTION 'authenticated wrapper grant missing';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261208172000') IS DISTINCT FROM 1
    OR (SELECT count(*) FROM supabase_migrations.schema_migrations) IS DISTINCT FROM 29
    OR EXISTS (
      SELECT version FROM supabase_migrations.schema_migrations
      EXCEPT
      SELECT version FROM (
        SELECT version FROM supabase_migrations.schema_migrations WHERE version <> '20261208172000'
        UNION ALL
        SELECT '20261208172000'
      ) AS expected
    ) THEN
    RAISE EXCEPTION 'migration history mismatch';
  END IF;
  IF (SELECT md5(coalesce(latest_question, '') || '|' || coalesce(latest_answer, '') || '|' || coalesce(latest_exchange_at::text, '')) FROM private.campaign_evidence WHERE id = '287359bb-62c6-445b-af8b-4e0c0e6e9301')
    IS DISTINCT FROM before_row.exchange_digest
    OR before_row.exchange_digest IS DISTINCT FROM '2f9dc58cef3b991b525a0b7c0dcf34b7' THEN
    RAISE EXCEPTION 'harbor exchange changed';
  END IF;
  IF (SELECT state || '|' || coalesce(validated_references::text, '') || '|' || coalesce(rendered_text, '') FROM private.mia_request WHERE id = '775f76b0-3717-415c-87d5-fff4ef9e6129')
    IS DISTINCT FROM 'refused|[]|That response could not be checked against the saved evidence.' THEN
    RAISE EXCEPTION 'r1 changed';
  END IF;
  IF (SELECT state || '|' || coalesce(failure_category, '') FROM private.mia_request WHERE id = 'aceaa365-7d2f-4d67-99a3-b3fbb838863f')
    IS DISTINCT FROM 'failed|result_not_stored' THEN
    RAISE EXCEPTION 'failed request changed';
  END IF;
  IF (SELECT php_spent::text || '|' || usd_spent::text || '|' || php_reserved::text || '|' || usd_reserved::text || '|' || php_hold::text || '|' || usd_hold::text FROM private.mia_test_budget)
    IS DISTINCT FROM before_row.budget
    OR (SELECT count(*) FROM private.mia_usage) IS DISTINCT FROM before_row.usage_rows
    OR (SELECT count(*) FILTER (WHERE http_status IS NOT NULL) FROM private.mia_usage) IS DISTINCT FROM before_row.http_rows
    OR (SELECT count(*) FROM private.mia_reservation_reconciliation) IS DISTINCT FROM before_row.reconciliation_rows THEN
    RAISE EXCEPTION 'accounting changed';
  END IF;
END
$$;
COMMIT;
