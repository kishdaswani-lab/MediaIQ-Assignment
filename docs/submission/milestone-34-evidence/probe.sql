\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub', '47f8e2d2-e721-448a-bbac-f9460eb2ad33', true);
INSERT INTO private.campaign_evidence (
  id, owner_id, created_at, source_text, summary, parser_version, calculation_version
) VALUES (
  '34343434-3434-4343-8343-343434343401',
  '47f8e2d2-e721-448a-bbac-f9460eb2ad33',
  now(),
  'date,campaign,channel,spend,impressions,clicks,currency',
  '{"clicks":"300","impressions":"1500","ctr":{"kind":"exact","value":"0.2"},"currencies":[{"spend":"20.00","currency":"USD","cpc":{"kind":"omitted","reason":"not_exact"}}],"channels":[{"name":"Search","clicks":"200","impressions":"1000","ctr":{"kind":"exact","value":"0.2"},"currencies":[{"spend":"12.00","currency":"USD","cpc":{"kind":"exact","value":"0.06"}}]},{"name":"Social","clicks":"100","impressions":"500","ctr":{"kind":"exact","value":"0.2"},"currencies":[{"spend":"8.00","currency":"USD","cpc":{"kind":"exact","value":"0.08"}}]}],"period":{"start":"2026-03-01","end":"2026-03-02"},"parserVersion":"monday-csv-1","calculationVersion":"campaign-descriptive-1"}'::jsonb,
  'monday-csv-1',
  'campaign-descriptive-1'
);
INSERT INTO private.mia_request (
  id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
) VALUES (
  '34343434-3434-4343-8343-343434343402',
  '47f8e2d2-e721-448a-bbac-f9460eb2ad33',
  '34343434-3434-4343-8343-343434343401',
  'evidence_question',
  'validating',
  'm34-probe-spend',
  '3434343434343434343434343434343434343434343434343434343434343402',
  'What is the total spend across all campaigns?',
  now()
);
SELECT authorized FROM public.claim_mia_dispatch('34343434-3434-4343-8343-343434343402'::uuid);
SELECT *
FROM public.record_mia_attempt_outcome(
  '34343434-3434-4343-8343-343434343402'::uuid,
  1,
  'completed',
  'reported',
  30,
  40,
  NULL,
  NULL,
  0,
  2,
  'Spend for the file in USD was $20.00 USD.',
  '[{"metricId":"spend","dimension":"file","evidenceId":"34343434-3434-4343-8343-343434343401"}]'::jsonb,
  NULL,
  'What is the total spend across all campaigns?',
  'Spend for the file in USD was $20.00 USD.',
  0,
  'accepted',
  true,
  200,
  'fixture_local_m34',
  true
);
SELECT latest_answer, php_spent::text, usd_spent::text
FROM private.campaign_evidence, private.mia_test_budget
WHERE campaign_evidence.id = '34343434-3434-4343-8343-343434343401';
ROLLBACK;
