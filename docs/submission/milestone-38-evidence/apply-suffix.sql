', 'base64'), 'UTF8')]
);
DO $$
DECLARE
  admin_row record;
  self_row record;
  before_row record;
  function_row record;
  membership_count integer;
BEGIN
  IF current_user IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'role was not reset';
  END IF;
  SELECT count(*) INTO membership_count FROM m38_membership;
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
  IF has_schema_privilege('mediaiq_evidence_owner', 'public', 'create')
    OR has_schema_privilege('authenticated', 'public', 'create')
    OR has_schema_privilege('anon', 'public', 'create')
    OR has_schema_privilege('service_role', 'public', 'create')
    OR has_schema_privilege('mediaiq_evidence_writer', 'public', 'create') THEN
    RAISE EXCEPTION 'public create remains';
  END IF;
  SELECT * INTO before_row FROM m38_before;
  IF (SELECT coalesce(c.relacl::text, 'null') FROM pg_class AS c JOIN pg_namespace AS n ON n.oid = c.relnamespace WHERE n.nspname = 'private' AND c.relname = 'mia_usage')
    IS DISTINCT FROM before_row.usage_acl THEN
    RAISE EXCEPTION 'usage table privileges changed';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger AS t
    JOIN pg_class AS c ON c.oid = t.tgrelid
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'private' AND c.relname = 'mia_usage' AND t.tgname = 'mia_usage_stop_experiment'
  ) THEN
    RAISE EXCEPTION 'experiment trigger missing';
  END IF;
  IF pg_has_role('postgres', 'mediaiq_evidence_owner', 'set')
    OR pg_has_role('postgres', 'mediaiq_evidence_owner', 'usage') THEN
    RAISE EXCEPTION 'membership privilege remains usable';
  END IF;
  IF (SELECT count(*) FROM private.mia_experiment) IS DISTINCT FROM 0
    OR (SELECT count(*) FROM private.mia_experiment_dispatch) IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'experiment rows were seeded';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    JOIN pg_roles AS r ON r.oid = c.relowner
    WHERE n.nspname = 'private'
      AND c.relname = 'mia_experiment'
      AND r.rolname = 'mediaiq_evidence_owner'
      AND c.relrowsecurity
      AND c.relforcerowsecurity
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    JOIN pg_roles AS r ON r.oid = c.relowner
    WHERE n.nspname = 'private'
      AND c.relname = 'mia_experiment_dispatch'
      AND r.rolname = 'mediaiq_evidence_owner'
      AND c.relrowsecurity
      AND c.relforcerowsecurity
  ) THEN
    RAISE EXCEPTION 'experiment table security mismatch';
  END IF;
  SELECT r.rolname AS owner, p.prosecdef, p.proconfig AS config
  INTO function_row
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  JOIN pg_roles AS r ON r.oid = p.proowner
  WHERE n.nspname = 'private' AND p.proname = 'authorize_experiment_dispatch';
  IF function_row.owner IS DISTINCT FROM 'mediaiq_evidence_owner'
    OR function_row.prosecdef IS DISTINCT FROM true
    OR NOT (function_row.config @> ARRAY['search_path=""']::text[]) THEN
    RAISE EXCEPTION 'private authorize check failed';
  END IF;
  SELECT r.rolname AS owner, p.prosecdef, p.proconfig AS config
  INTO function_row
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  JOIN pg_roles AS r ON r.oid = p.proowner
  WHERE n.nspname = 'public' AND p.proname = 'authorize_experiment_dispatch';
  IF function_row.owner IS DISTINCT FROM 'mediaiq_evidence_owner'
    OR function_row.prosecdef IS DISTINCT FROM true
    OR NOT (function_row.config @> ARRAY['search_path=""']::text[]) THEN
    RAISE EXCEPTION 'public authorize check failed';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.authorize_experiment_dispatch(uuid)', 'execute')
    OR has_function_privilege('anon', 'public.authorize_experiment_dispatch(uuid)', 'execute')
    OR has_function_privilege('service_role', 'public.authorize_experiment_dispatch(uuid)', 'execute')
    OR has_function_privilege('mediaiq_evidence_writer', 'public.authorize_experiment_dispatch(uuid)', 'execute')
    OR has_function_privilege('authenticated', 'private.authorize_experiment_dispatch(uuid,uuid)', 'execute')
    OR has_function_privilege('authenticated', 'public.claim_mia_dispatch(uuid)', 'execute')
    OR has_function_privilege('anon', 'public.claim_mia_dispatch(uuid)', 'execute')
    OR has_function_privilege('service_role', 'public.claim_mia_dispatch(uuid)', 'execute')
    OR has_function_privilege('mediaiq_evidence_writer', 'public.claim_mia_dispatch(uuid)', 'execute')
    OR has_function_privilege('public', 'public.claim_mia_dispatch(uuid)', 'execute') THEN
    RAISE EXCEPTION 'function privileges mismatch';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations) IS DISTINCT FROM 30
    OR (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261209153000') IS DISTINCT FROM 1
    OR (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261208172000') IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'migration history mismatch';
  END IF;
  IF before_row.exchange_digest IS DISTINCT FROM '2f9dc58cef3b991b525a0b7c0dcf34b7'
    OR (SELECT md5(coalesce(latest_question, '') || '|' || coalesce(latest_answer, '') || '|' || coalesce(latest_exchange_at::text, '')) FROM private.campaign_evidence WHERE id = '287359bb-62c6-445b-af8b-4e0c0e6e9301')
      IS DISTINCT FROM before_row.exchange_digest
    OR (SELECT octet_length(source_text) FROM private.campaign_evidence WHERE id = '287359bb-62c6-445b-af8b-4e0c0e6e9301') IS DISTINCT FROM before_row.source_bytes THEN
    RAISE EXCEPTION 'harbor evidence changed';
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
    OR (SELECT count(*) FROM private.mia_reservation_reconciliation) IS DISTINCT FROM before_row.reconciliation_rows
    OR (SELECT count(*) FROM private.campaign_evidence) IS DISTINCT FROM before_row.evidence_rows
    OR (SELECT count(*) FROM private.mia_request) IS DISTINCT FROM before_row.request_rows THEN
    RAISE EXCEPTION 'accounting or historical rows changed';
  END IF;
END
$$;
COMMIT;
