\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
CREATE TEMP TABLE m33_budget ON COMMIT DROP AS
SELECT php_spent, usd_spent, php_reserved, usd_reserved, php_hold, usd_hold,
  (SELECT count(*) FROM private.mia_usage) AS usage_rows
FROM private.mia_test_budget;
INSERT INTO private.campaign_evidence (
  id, owner_id, created_at, source_text, summary, parser_version, calculation_version,
  latest_question, latest_answer, latest_exchange_at
) VALUES (
  '32323232-3232-4323-8323-323232323232',
  '00000000-0000-4000-8000-000000000001',
  now(),
  'synthetic',
  '{"clicks":"1"}'::jsonb,
  'monday-csv-1',
  'campaign-descriptive-1',
  'What is the total spend?',
  'Spend for the file in USD was $20.00 USD.',
  '2026-03-03T00:00:00Z'
);
INSERT INTO private.mia_request (
  id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
) VALUES (
  '32323232-3232-4323-8323-323232323233',
  '00000000-0000-4000-8000-000000000001',
  '32323232-3232-4323-8323-323232323232',
  'evidence_question',
  'validating',
  'm33-a',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  'Should we increase the budget?',
  now()
);
SELECT state, result_code FROM private.refuse_validated_mia_question(
  '00000000-0000-4000-8000-000000000001',
  '32323232-3232-4323-8323-323232323232',
  '32323232-3232-4323-8323-323232323233',
  'recommendation'
);
DO $$
DECLARE
  exchange record;
  repeated record;
BEGIN
  SELECT latest_question, latest_answer INTO exchange
  FROM private.campaign_evidence
  WHERE id = '32323232-3232-4323-8323-323232323232';
  IF exchange.latest_question IS DISTINCT FROM 'What is the total spend?'
    OR exchange.latest_answer IS DISTINCT FROM 'Spend for the file in USD was $20.00 USD.' THEN
    RAISE EXCEPTION 'factual exchange changed';
  END IF;
  SELECT result_code, rendered_text INTO repeated
  FROM private.refuse_validated_mia_question(
    '00000000-0000-4000-8000-000000000001',
    '32323232-3232-4323-8323-323232323232',
    '32323232-3232-4323-8323-323232323233',
    'prediction'
  );
  IF repeated.result_code IS DISTINCT FROM 'unchanged'
    OR repeated.rendered_text IS DISTINCT FROM 'MIA cannot recommend a campaign or budget change from this evidence.' THEN
    RAISE EXCEPTION 'repeat was not unchanged';
  END IF;
END
$$;
INSERT INTO private.campaign_evidence (
  id, owner_id, created_at, source_text, summary, parser_version, calculation_version
) VALUES (
  '32323232-3232-4323-8323-323232323234',
  '00000000-0000-4000-8000-000000000001',
  now(),
  'synthetic',
  '{"clicks":"1"}'::jsonb,
  'monday-csv-1',
  'campaign-descriptive-1'
);
INSERT INTO private.mia_request (
  id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
) VALUES (
  '32323232-3232-4323-8323-323232323235',
  '00000000-0000-4000-8000-000000000001',
  '32323232-3232-4323-8323-323232323234',
  'evidence_question',
  'validating',
  'm33-b',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  'Should we increase the budget?',
  now()
);
SELECT state FROM private.refuse_validated_mia_question(
  '00000000-0000-4000-8000-000000000001',
  '32323232-3232-4323-8323-323232323234',
  '32323232-3232-4323-8323-323232323235',
  'recommendation'
);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM private.campaign_evidence
    WHERE id = '32323232-3232-4323-8323-323232323234'
      AND (latest_question IS NOT NULL OR latest_answer IS NOT NULL OR latest_exchange_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'first refusal wrote an exchange';
  END IF;
END
$$;
DO $$
DECLARE
  foreign_code text;
BEGIN
  SELECT result_code INTO foreign_code
  FROM private.refuse_validated_mia_question(
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
    '32323232-3232-4323-8323-323232323232',
    '32323232-3232-4323-8323-323232323233',
    'recommendation'
  );
  IF foreign_code IS DISTINCT FROM 'not_found' THEN
    RAISE EXCEPTION 'foreign owner was not denied';
  END IF;
END
$$;
INSERT INTO private.mia_request (
  id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
) VALUES (
  '32323232-3232-4323-8323-323232323236',
  '00000000-0000-4000-8000-000000000001',
  '32323232-3232-4323-8323-323232323232',
  'evidence_question',
  'validating',
  'm33-c',
  'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
  'What is the revenue for the file?',
  now()
);
SELECT rendered_text FROM private.refuse_mia_selection(
  '00000000-0000-4000-8000-000000000001',
  '32323232-3232-4323-8323-323232323232',
  '32323232-3232-4323-8323-323232323236',
  'missing_source'
);
DO $$
DECLARE
  exchange record;
  revenue_text text;
BEGIN
  SELECT rendered_text INTO revenue_text
  FROM private.mia_request
  WHERE id = '32323232-3232-4323-8323-323232323236';
  IF revenue_text IS DISTINCT FROM 'That metric was not included in the saved evidence.' THEN
    RAISE EXCEPTION 'revenue refusal sentence mismatch';
  END IF;
  SELECT latest_question, latest_answer INTO exchange
  FROM private.campaign_evidence
  WHERE id = '32323232-3232-4323-8323-323232323232';
  IF exchange.latest_answer IS DISTINCT FROM 'Spend for the file in USD was $20.00 USD.' THEN
    RAISE EXCEPTION 'revenue refusal changed the factual exchange';
  END IF;
  IF (SELECT count(*) FROM private.mia_usage) IS DISTINCT FROM (SELECT usage_rows FROM m33_budget) THEN
    RAISE EXCEPTION 'usage count changed';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM private.mia_test_budget AS budget
    JOIN m33_budget AS before ON true
    WHERE budget.php_spent IS DISTINCT FROM before.php_spent
      OR budget.usd_spent IS DISTINCT FROM before.usd_spent
      OR budget.php_reserved IS DISTINCT FROM before.php_reserved
      OR budget.usd_reserved IS DISTINCT FROM before.usd_reserved
      OR budget.php_hold IS DISTINCT FROM before.php_hold
      OR budget.usd_hold IS DISTINCT FROM before.usd_hold
  ) THEN
    RAISE EXCEPTION 'budget changed';
  END IF;
END
$$;
ROLLBACK;
