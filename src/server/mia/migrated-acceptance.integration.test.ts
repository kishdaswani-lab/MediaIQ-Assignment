import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { describe, it } from "node:test";
import { questionStatus } from "@/components/evidence/performance-panels";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { CALCULATION_VERSION, PARSER_VERSION } from "@/server/evidence/types";
import {
  factualSubstance,
  invalidEvidenceResponseMessage,
  isRefusalSentence,
  renderMiaAnswer,
  type FactReference,
} from "./engine";
import { readProviderResponse } from "./provider";
import {
  ambiguousQuestionMessage,
  selectQuestionContext,
  unsupportedQuestionMessage,
} from "./selection";

const enabled = process.env.MEDIAIQ_M34_ACCEPTANCE === "1";
const ownerA = "47f8e2d2-e721-448a-bbac-f9460eb2ad33";
const ownerB = "7fbdd56b-b745-4dd8-813e-bbc7ef546299";
const harborEvidence = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const harborRequest = "775f76b0-3717-415c-87d5-fff4ef9e6129";
const failedRequest = "aceaa365-7d2f-4d67-99a3-b3fbb838863f";
const evidenceId = "34343434-3434-4343-8343-343434343401";
const emptyEvidenceId = "34343434-3434-4343-8343-343434343411";
const concurrentEvidenceId = "34343434-3434-4343-8343-343434343501";
const concurrentRequestId = "34343434-3434-4343-8343-343434343502";
const spendRequestId = "34343434-3434-4343-8343-343434343402";
const clicksRequestId = "34343434-3434-4343-8343-343434343403";
const searchRequestId = "34343434-3434-4343-8343-343434343404";
const recommendationRequestId = "34343434-3434-4343-8343-343434343405";
const revenueRequestId = "34343434-3434-4343-8343-343434343406";
const emptyFactsRequestId = "34343434-3434-4343-8343-343434343407";
const firstRefusalRequestId = "34343434-3434-4343-8343-343434343412";

const questions = [
  {
    text: "What is the total spend across all campaigns?",
    sentence: "Spend for the file in USD was $20.00 USD.",
    metricId: "spend",
    dimension: "file",
    value: "20.00",
    requestId: spendRequestId,
    fingerprint: "34".repeat(31) + "02",
    label: "spend",
  },
  {
    text: "What is the clicks for the file?",
    sentence: "Clicks for the file was 300.",
    metricId: "clicks",
    dimension: "file",
    value: "300",
    requestId: clicksRequestId,
    fingerprint: "34".repeat(31) + "03",
    label: "clicks",
  },
  {
    text: "What is the spend for Search?",
    sentence: "Spend for Search in USD was $12.00 USD.",
    metricId: "spend",
    dimension: "channel",
    value: "12.00",
    requestId: searchRequestId,
    fingerprint: "34".repeat(31) + "04",
    label: "search",
  },
] as const;

describe("migrated database integrated acceptance", { skip: enabled ? false : "set MEDIAIQ_M34_ACCEPTANCE=1 to run against the established local database" }, () => {
  it("preserves a validated factual exchange when a later local refusal is stored", async () => {
    const before = await psql(snapshotSql());
    assert.match(before, /history_count\|30/);
    assert.match(before, /applied_once\|1/);
    assert.match(before, /guardrail_once\|1/);
    assert.match(before, /auth_claim\|f/);
    assert.match(before, /auth_wrap\|t/);
    assert.match(before, /experiment_rows\|0/);
    assert.match(before, /owner\|mediaiq_evidence_owner/);
    assert.match(before, /mentions_latest\|f/);
    assert.match(before, /updates_request\|t/);
    assert.match(before, /exchange_digest\|2f9dc58cef3b991b525a0b7c0dcf34b7/);
    assert.match(before, /usage_rows\|3/);
    assert.match(before, /http_rows\|1/);
    assert.match(before, /reconciliation_rows\|2/);
    assert.match(before, /php_spent\|0.00368192000000000000/);
    assert.match(before, /usd_spent\|0.000052300000000000000000/);

    const summary = harborSummary();
    const prepared = questions.map((question) => prepare(summary, question));
    const search = prepared[2];
    assert.ok(search);
    const emptyFacts = readProviderResponse({
      status: "completed",
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ facts: [], comparisons: [] }) }] }],
      usage: { input_tokens: 30, output_tokens: 40, input_tokens_details: { cached_tokens: 0 }, total_tokens: 70 },
    });
    assert.ok(emptyFacts);
    assert.equal(emptyFacts.disposition === "invalid" || factualSubstance(emptyFacts.output) === "invalid", true);

    const transactional = await psql(transactionSql(summary, prepared));
    assert.match(transactional, /spend_sentence\|Spend for the file in USD was \$20\.00 USD\./);
    assert.match(transactional, /clicks_sentence\|Clicks for the file was 300\./);
    assert.match(transactional, /search_sentence\|Spend for Search in USD was \$12\.00 USD\./);
    assert.match(transactional, /after_recommendation\|Spend for Search in USD was \$12\.00 USD\./);
    assert.match(transactional, /recommendation_state\|refused/);
    assert.match(transactional, /after_revenue\|Spend for Search in USD was \$12\.00 USD\./);
    assert.match(transactional, /revenue_text\|That metric was not included in the saved evidence\./);
    assert.match(transactional, /after_empty_facts\|Spend for Search in USD was \$12\.00 USD\./);
    assert.match(transactional, /empty_facts_state\|refused/);
    assert.match(transactional, /first_question\|$/m);
    assert.match(transactional, /first_answer\|$/m);
    assert.match(transactional, /repeat_code\|unchanged/);
    assert.match(transactional, /foreign_code\|not_found/);
    assert.match(transactional, /foreign_context_rows\|0/);
    assert.match(transactional, /owner_context\|Spend for Search in USD was \$12\.00 USD\./);
    assert.equal(isRefusalSentence(search.sentence), false);
    assert.equal(followUpEligible(search.sentence), true);
    assert.equal(followUpEligible("MIA cannot recommend a campaign or budget change from this evidence."), false);
    assert.equal(followUpEligible("That metric was not included in the saved evidence."), false);
    assert.equal(followUpEligible(invalidEvidenceResponseMessage), false);

    await runConcurrentRefusal();
    const afterConcurrent = await psql(`
      select latest_answer as answer, state
      from private.campaign_evidence
      join private.mia_request on mia_request.evidence_id = campaign_evidence.id
      where campaign_evidence.id = '${concurrentEvidenceId}';
    `);
    assert.match(afterConcurrent, /Clicks for the file was 300\./);
    assert.match(afterConcurrent, /refused/);
    assert.doesNotMatch(afterConcurrent, /MIA cannot recommend/);

    await psql(cleanupSql());
    const leftover = await psql(`
      select count(*)
      from private.campaign_evidence
      where id in ('${evidenceId}', '${emptyEvidenceId}', '${concurrentEvidenceId}');
    `);
    assert.match(leftover, /\n0\n|\s0\s/);

    const after = await psql(snapshotSql());
    assert.match(after, /history_count\|30/);
    assert.match(after, /applied_once\|1/);
    assert.match(after, /guardrail_once\|1/);
    assert.match(after, /experiment_rows\|0/);
    assert.match(after, /exchange_digest\|2f9dc58cef3b991b525a0b7c0dcf34b7/);
    assert.match(after, /usage_rows\|3/);
    assert.match(after, /http_rows\|1/);
    assert.match(after, /reconciliation_rows\|2/);
    assert.match(after, /php_spent\|0.00368192000000000000/);
    assert.match(after, /usd_spent\|0.000052300000000000000000/);
    assert.match(after, new RegExp(`${harborRequest}\\|refused`));
    assert.match(after, new RegExp(`${failedRequest}\\|failed`));
  });

  it("authorizes three experiment dispatches and rolls the fixture back", async () => {
    const evidence = "38383838-3838-4838-8383-383838383802";
    const experiment = "38383838-3838-4838-8383-383838383801";
    const requests = ["03", "04", "05", "06", "07"].map((suffix) => `38383838-3838-4838-8383-3838383838${suffix}`);
    const questions = [
      "What is the total spend across all campaigns?",
      "What is the clicks for the file?",
      "What is the spend for Search?",
      "What is the impressions for the file?",
      "What is the total spend across all campaigns?",
    ];
    const inserts = requests.map((requestId, index) => `
      insert into private.mia_request (
        id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
      ) values (
        '${requestId}', '${ownerA}', '${evidence}', 'evidence_question', 'validating',
        'm38-${index}', '${"38".repeat(30)}${String(index).padStart(4, "0")}', $m38$${questions[index]}$m38$, now()
      );
    `).join("\n");
    const settle = (requestId: string, index: number, label: string) => `
      select '${label}|' || result_code from public.authorize_experiment_dispatch('${requestId}'::uuid);
      select request_state from public.record_mia_attempt_outcome(
        '${requestId}'::uuid, 1, 'completed', 'reported', 30, 40, null, null, 0, 2,
        'synthetic', '[]'::jsonb, null, $m38$${questions[index]}$m38$, 'synthetic',
        0, 'accepted', true, 200, 'fixture_local_m38', true
      );
    `;
    const result = await psql(`
      begin;
      select set_config('request.jwt.claim.sub', '${ownerA}', true);
      insert into private.campaign_evidence (
        id, owner_id, created_at, source_text, summary, parser_version, calculation_version
      ) values (
        '${evidence}', '${ownerA}', now(), 'synthetic',
        '{"clicks":"300"}'::jsonb, 'monday-csv-1', 'campaign-descriptive-1'
      );
      insert into private.mia_experiment (
        id, owner_id, evidence_id, status, max_dispatches, max_usd, provider, model, endpoint
      ) values (
        '${experiment}', '${ownerA}', '${evidence}', 'approved', 3, 0.01,
        'openai', 'gpt-6-luna', 'https://api.openai.com/v1/responses'
      );
      ${inserts}
      select 'first|' || result_code from public.authorize_experiment_dispatch('${requests[0]}'::uuid);
      select 'same_request|' || result_code from public.authorize_experiment_dispatch('${requests[0]}'::uuid);
      select 'same_question|' || result_code from public.authorize_experiment_dispatch('${requests[4]}'::uuid);
      select request_state from public.record_mia_attempt_outcome(
        '${requests[0]}'::uuid, 1, 'completed', 'reported', 30, 40, null, null, 0, 2,
        'synthetic', '[]'::jsonb, null, $m38$${questions[0]}$m38$, 'synthetic',
        0, 'accepted', true, 200, 'fixture_local_m38', true
      );
      ${settle(requests[1]!, 1, "second")}
      ${settle(requests[2]!, 2, "third")}
      select 'fourth|' || result_code from public.authorize_experiment_dispatch('${requests[3]}'::uuid);
      select set_config('request.jwt.claim.sub', '${ownerB}', true);
      select 'foreign|' || result_code from public.authorize_experiment_dispatch('${requests[0]}'::uuid);
      rollback;
    `);
    assert.match(result, /first\|authorized/);
    assert.match(result, /second\|authorized/);
    assert.match(result, /third\|authorized/);
    assert.match(result, /same_request\|already_dispatched/);
    assert.match(result, /same_question\|already_dispatched/);
    assert.match(result, /fourth\|dispatch_limit_reached|fourth\|experiment_stopped/);
    assert.match(result, /foreign\|invalid_experiment/);
    const after = await psql(`
      select count(*)::text from private.mia_experiment where id = '${experiment}';
    `);
    assert.match(after, /\n0\n|\s0\s|^0$/m);
  });
});

function prepare(
  summary: ReturnType<typeof harborSummary>,
  question: (typeof questions)[number],
) {
  const selected = selectQuestionContext(evidenceId, summary, question.text);
  assert.equal(selected.status, "selected");
  assert.equal(selected.references[0]?.metricId, question.metricId);
  assert.equal(selected.references[0]?.dimension, question.dimension);
  assert.equal(selected.references[0]?.evidenceId, evidenceId);
  const reference = selected.references[0] as FactReference;
  const payload = {
    status: "completed",
    output: [{
      type: "message",
      content: [{
        type: "output_text",
        text: JSON.stringify({
          facts: [{ ...reference, value: "999.00" }],
          comparisons: [],
        }),
      }],
    }],
    usage: {
      input_tokens: 30,
      output_tokens: 40,
      input_tokens_details: { cached_tokens: 0 },
      total_tokens: 70,
    },
  };
  const parsed = readProviderResponse(payload);
  assert.ok(parsed);
  assert.equal(parsed.disposition, "completed");
  assert.equal(factualSubstance(parsed.output), "ready");
  const answer = renderMiaAnswer({
    evidenceId,
    summary,
    question: question.text,
    response: parsed.output,
    allowedReferences: selected.references,
  });
  assert.equal(answer.status, "answered");
  const sentence = answer.sentences.join(" ");
  assert.equal(sentence, question.sentence);
  assert.equal(sentence.includes("999"), false);
  assert.equal(sentence.includes(question.value), true);
  const status = questionStatus({
    state: "completed",
    renderedText: sentence,
    failureCategory: null,
  });
  assert.equal(status.tone, "completed");
  assert.equal(status.message, sentence);
  return { ...question, sentence, references: JSON.stringify(selected.references) };
}

function followUpEligible(answer: string): boolean {
  return !isRefusalSentence(answer)
    && answer !== unsupportedQuestionMessage
    && answer !== ambiguousQuestionMessage
    && answer !== invalidEvidenceResponseMessage;
}

function harborSummary() {
  const parsed = parseCampaignCsv(new TextEncoder().encode([
    "date,campaign,channel,spend,impressions,clicks,currency",
    "2026-03-01,Harbor,Search,12.00,1000,200,USD",
    "2026-03-02,Harbor,Social,8.00,500,100,USD",
  ].join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  const summary = calculateEvidence(parsed);
  assert.equal(summary.currencies[0]?.spend, "20.00");
  assert.equal(summary.clicks, "300");
  assert.equal(summary.channels.find((channel) => channel.name === "Search")?.currencies[0]?.spend, "12.00");
  assert.equal(summary.currencies[0]?.revenue, undefined);
  assert.equal(summary.conversions, undefined);
  assert.equal(summary.currencies[0]?.cpc.kind, "omitted");
  assert.equal(summary.parserVersion, PARSER_VERSION);
  assert.equal(summary.calculationVersion, CALCULATION_VERSION);
  return summary;
}

function transactionSql(
  summary: ReturnType<typeof harborSummary>,
  prepared: ReturnType<typeof prepare>[],
): string {
  const summaryJson = JSON.stringify(summary).replace(/\$/g, "");
  const factual = prepared.map((question) => `
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
    ) values (
      '${question.requestId}', '${ownerA}', '${evidenceId}', 'evidence_question', 'validating',
      'm34-${question.metricId}-${question.dimension}', '${question.fingerprint}',
      $m34$${question.text}$m34$, now()
    );
    select authorized from public.claim_mia_dispatch('${question.requestId}'::uuid);
    select request_state from public.record_mia_attempt_outcome(
      '${question.requestId}'::uuid, 1, 'completed', 'reported', 30, 40, null, null, 0, 2,
      $m34$${question.sentence}$m34$, $m34$${question.references}$m34$::jsonb, null,
      $m34$${question.text}$m34$, $m34$${question.sentence}$m34$, 0, 'accepted', true, 200,
      'fixture_local_m34', true
    );
    select '${question.label}_sentence' as check_name, latest_answer as value
    from private.campaign_evidence where id = '${evidenceId}';
  `).join("\n");
  return `
    begin;
    select set_config('request.jwt.claim.sub', '${ownerA}', true);
    insert into private.campaign_evidence (
      id, owner_id, created_at, source_text, summary, parser_version, calculation_version
    ) values (
      '${evidenceId}', '${ownerA}', now(),
      $m34$date,campaign,channel,spend,impressions,clicks,currency
2026-03-01,Harbor,Search,12.00,1000,200,USD
2026-03-02,Harbor,Social,8.00,500,100,USD$m34$,
      $m34$${summaryJson}$m34$::jsonb, '${PARSER_VERSION}', '${CALCULATION_VERSION}'
    );
    ${factual}
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
    ) values (
      '${recommendationRequestId}', '${ownerA}', '${evidenceId}', 'evidence_question', 'validating',
      'm34-recommendation', '${"34".repeat(31)}05', $m34$Should we increase the budget?$m34$, now()
    );
    select 'recommendation_state' as check_name, state as value
    from public.refuse_validated_mia_question('${evidenceId}'::uuid, '${recommendationRequestId}'::uuid, 'recommendation');
    select 'after_recommendation' as check_name, latest_answer as value
    from private.campaign_evidence where id = '${evidenceId}';
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
    ) values (
      '${revenueRequestId}', '${ownerA}', '${evidenceId}', 'evidence_question', 'validating',
      'm34-revenue', '${"34".repeat(31)}06', $m34$What is the revenue for the file?$m34$, now()
    );
    select 'revenue_text' as check_name, rendered_text as value
    from public.refuse_mia_selection('${evidenceId}'::uuid, '${revenueRequestId}'::uuid, 'missing_source');
    select 'after_revenue' as check_name, latest_answer as value
    from private.campaign_evidence where id = '${evidenceId}';
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
    ) values (
      '${emptyFactsRequestId}', '${ownerA}', '${evidenceId}', 'evidence_question', 'validating',
      'm34-empty-facts', '${"34".repeat(31)}07', $m34$What is the total spend across all campaigns?$m34$, now()
    );
    select authorized from public.claim_mia_dispatch('${emptyFactsRequestId}'::uuid);
    select 'empty_facts_state' as check_name, request_state as value
    from public.record_mia_attempt_outcome(
      '${emptyFactsRequestId}'::uuid, 1, 'refused', 'reported', 30, 40, null, null, 0, 2,
      $m34$${invalidEvidenceResponseMessage}$m34$, null, null, null, null, 0,
      'accepted', true, 200, 'fixture_local_m34', true
    );
    select 'after_empty_facts' as check_name, latest_answer as value
    from private.campaign_evidence where id = '${evidenceId}';
    insert into private.campaign_evidence (
      id, owner_id, created_at, source_text, summary, parser_version, calculation_version
    ) values (
      '${emptyEvidenceId}', '${ownerA}', now(),
      $m34$date,campaign,channel,spend,impressions,clicks,currency
2026-03-01,Harbor,Search,12.00,1000,200,USD
2026-03-02,Harbor,Social,8.00,500,100,USD$m34$,
      $m34$${summaryJson}$m34$::jsonb, '${PARSER_VERSION}', '${CALCULATION_VERSION}'
    );
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
    ) values (
      '${firstRefusalRequestId}', '${ownerA}', '${emptyEvidenceId}', 'evidence_question', 'validating',
      'm34-first-refusal', '${"34".repeat(31)}12', $m34$Should we increase the budget?$m34$, now()
    );
    select state from public.refuse_validated_mia_question('${emptyEvidenceId}'::uuid, '${firstRefusalRequestId}'::uuid, 'recommendation');
    select 'first_question' as check_name, coalesce(latest_question, '') as value
    from private.campaign_evidence where id = '${emptyEvidenceId}';
    select 'first_answer' as check_name, coalesce(latest_answer, '') as value
    from private.campaign_evidence where id = '${emptyEvidenceId}';
    select 'repeat_code' as check_name, result_code as value
    from public.refuse_validated_mia_question('${emptyEvidenceId}'::uuid, '${firstRefusalRequestId}'::uuid, 'recommendation');
    select set_config('request.jwt.claim.sub', '${ownerB}', true);
    select 'foreign_code' as check_name, result_code as value
    from public.refuse_validated_mia_question('${evidenceId}'::uuid, '${recommendationRequestId}'::uuid, 'recommendation');
    select 'foreign_context_rows' as check_name, count(*)::text as value
    from public.read_mia_evidence_context('${evidenceId}'::uuid);
    select set_config('request.jwt.claim.sub', '${ownerA}', true);
    select 'owner_context' as check_name, latest_answer as value
    from public.read_mia_evidence_context('${evidenceId}'::uuid);
    rollback;
  `;
}

async function runConcurrentRefusal(): Promise<void> {
  await psql(`
    insert into private.campaign_evidence (
      id, owner_id, created_at, source_text, summary, parser_version, calculation_version,
      latest_question, latest_answer, latest_exchange_at
    ) values (
      '${concurrentEvidenceId}', '${ownerA}', now(), 'synthetic',
      '{"clicks":"300","impressions":"1500","ctr":{"kind":"exact","value":"0.2"},"currencies":[{"spend":"20.00","currency":"USD","cpc":{"kind":"omitted","reason":"not_exact"}}],"channels":[],"period":{"start":"2026-03-01","end":"2026-03-02"},"parserVersion":"monday-csv-1","calculationVersion":"campaign-descriptive-1"}'::jsonb,
      'monday-csv-1', 'campaign-descriptive-1',
      'What is the total spend across all campaigns?',
      'Spend for the file in USD was $20.00 USD.',
      now()
    );
    insert into private.mia_request (
      id, owner_id, evidence_id, request_type, state, idempotency_key, payload_fingerprint, question_text, created_at
    ) values (
      '${concurrentRequestId}', '${ownerA}', '${concurrentEvidenceId}', 'evidence_question', 'validating',
      'm34-concurrent', '${"35".repeat(32)}', 'Should we increase the budget?', now()
    );
  `);
  const holder = psql(`
    begin;
    select id from private.campaign_evidence where id = '${concurrentEvidenceId}' for update;
    select pg_sleep(4);
    select set_config('request.jwt.claim.sub', '${ownerA}', true);
    update private.campaign_evidence
    set latest_question = 'What is the clicks for the file?',
        latest_answer = 'Clicks for the file was 300.',
        latest_exchange_at = now()
    where id = '${concurrentEvidenceId}';
    commit;
  `);
  await delay(750);
  await psql(`
    begin;
    select set_config('request.jwt.claim.sub', '${ownerA}', true);
    select state from public.refuse_validated_mia_question('${concurrentEvidenceId}'::uuid, '${concurrentRequestId}'::uuid, 'recommendation');
    commit;
  `);
  await holder;
}

function cleanupSql(): string {
  return `
    delete from private.mia_usage where accounting_ref in (
      '${spendRequestId}', '${clicksRequestId}', '${searchRequestId}', '${emptyFactsRequestId}', '${concurrentRequestId}'
    );
    delete from private.mia_request where evidence_id in ('${evidenceId}', '${emptyEvidenceId}', '${concurrentEvidenceId}');
    delete from private.campaign_evidence where id in ('${evidenceId}', '${emptyEvidenceId}', '${concurrentEvidenceId}');
  `;
}

function snapshotSql(): string {
  return `
    select 'history_count|' || count(*)::text from supabase_migrations.schema_migrations
    union all select 'applied_once|' || count(*)::text from supabase_migrations.schema_migrations where version = '20261208172000'
    union all select 'guardrail_once|' || count(*)::text from supabase_migrations.schema_migrations where version = '20261209153000'
    union all select 'auth_claim|' || has_function_privilege('authenticated', 'public.claim_mia_dispatch(uuid)', 'execute')::text
    union all select 'auth_wrap|' || has_function_privilege('authenticated', 'public.authorize_experiment_dispatch(uuid)', 'execute')::text
    union all select 'experiment_rows|' || count(*)::text from private.mia_experiment
    union all select 'owner|' || r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_roles r on r.oid = p.proowner where n.nspname = 'private' and p.proname = 'refuse_validated_mia_question'
    union all select 'mentions_latest|' || (pg_get_functiondef(p.oid) like '%latest_question%')::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'refuse_validated_mia_question'
    union all select 'updates_request|' || (pg_get_functiondef(p.oid) like '%update private.mia_request%')::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'refuse_validated_mia_question'
    union all select 'exchange_digest|' || md5(coalesce(latest_question, '') || '|' || coalesce(latest_answer, '') || '|' || coalesce(latest_exchange_at::text, '')) from private.campaign_evidence where id = '${harborEvidence}'
    union all select 'usage_rows|' || count(*)::text from private.mia_usage
    union all select 'http_rows|' || count(*)::text from private.mia_usage where http_status is not null
    union all select 'reconciliation_rows|' || count(*)::text from private.mia_reservation_reconciliation
    union all select 'php_spent|' || php_spent::text from private.mia_test_budget
    union all select 'usd_spent|' || usd_spent::text from private.mia_test_budget
    union all select id::text || '|' || state from private.mia_request where id in ('${harborRequest}', '${failedRequest}');
  `;
}

function psql(sql: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", [
      "exec", "-i", "supabase_db_MediaIQ",
      "psql", "-U", "supabase_admin", "-d", "postgres",
      "-v", "ON_ERROR_STOP=1", "-A", "-F", "|", "-q",
    ], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString("utf8");
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(err || out));
        return;
      }
      resolve(out);
    });
    child.stdin.end(sql);
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
