import "server-only";

const unsupportedQueryMessage = "The evidence request could not be completed.";

const argumentNames: Record<string, readonly string[]> = {
  insert_campaign_evidence: ["p_source_text", "p_summary", "p_parser_version", "p_calculation_version"],
  read_campaign_evidence: ["p_evidence_id"],
  list_campaign_evidence: ["p_limit", "p_before_created_at", "p_before_id"],
  delete_campaign_evidence: ["p_evidence_id"],
  read_mia_evidence_context: ["p_evidence_id"],
  open_mia_request: [
    "p_evidence_id",
    "p_request_type",
    "p_idempotency_key",
    "p_payload_fingerprint",
    "p_question_text",
  ],
  begin_summary_replacement: [
    "p_evidence_id",
    "p_idempotency_key",
    "p_payload_fingerprint",
  ],
  fail_mia_request_before_dispatch: ["p_evidence_id", "p_request_id"],
  authorize_experiment_dispatch: ["p_request_id"],
  approve_harbor_experiment: [],
  approve_bounded_summary_experiment: ["p_evidence_id"],
  approve_bounded_question_experiment: ["p_evidence_id"],
  approve_question_request: ["p_request_id"],
  read_owned_question_request: ["p_evidence_id", "p_request_id"],
  read_latest_question_attempt: ["p_evidence_id"],
  record_mia_attempt_outcome: [
    "p_accounting_ref",
    "p_attempt_number",
    "p_outcome",
    "p_billing_status",
    "p_input_tokens",
    "p_output_tokens",
    "p_other_billable_tokens",
    "p_estimated_cost",
    "p_actual_cost",
    "p_latency_ms",
    "p_rendered_text",
    "p_validated_references",
    "p_failure_category",
    "p_exchange_question",
    "p_exchange_answer",
    "p_cached_input_tokens",
    "p_transport_outcome",
    "p_http_response_received",
    "p_http_status",
    "p_provider_request_id",
    "p_usage_validated",
  ],
  refuse_mia_selection: ["p_evidence_id", "p_request_id", "p_code"],
  refuse_validated_mia_question: ["p_evidence_id", "p_request_id", "p_code"],
  read_mia_request: ["p_evidence_id", "p_request_id"],
  list_eligible_mia_reservations: [],
  reconcile_unknown_reservation: ["p_request_id", "p_php_amount", "p_usd_amount", "p_reason_code"],
};

const scalarResults = new Set(["insert_campaign_evidence", "delete_campaign_evidence"]);

export type SessionQuery = {
  (query: TemplateStringsArray, ...values: readonly unknown[]): Promise<unknown>;
  json(value: unknown): unknown;
};

export function sessionQuery(): SessionQuery {
  const query = async (strings: TemplateStringsArray, ...values: readonly unknown[]) => {
    const name = functionName(strings.join(" "));
    const args = argumentsForSessionQuery(name, values);
    const { cookies } = await import("next/headers");
    const { createClient } = await import("@/utils/supabase/server");
    const supabase = createClient(await cookies());
    const { data, error } = await supabase.rpc(name, args);
    if (error) {
      throw queryError(error.code);
    }
    if (scalarResults.has(name)) {
      return [{ id: data }];
    }
    return rowsFromRpcPayload(data);
  };
  return Object.assign(query, {
    json(value: unknown) {
      return value;
    },
  });
}

export function rowsFromRpcPayload(data: unknown): unknown[] {
  if (Array.isArray(data)) {
    return data;
  }
  if (data !== null && typeof data === "object") {
    return [data];
  }
  return [];
}

export function argumentsForSessionQuery(
  name: string,
  values: readonly unknown[],
): Record<string, unknown> {
  const names = argumentNames[name];
  if (!names || names.length !== values.length) {
    throw queryError("");
  }
  return Object.fromEntries(names.map((key, index) => [key, values[index]]));
}

function functionName(text: string): string {
  const match = text.match(/public\.([a-z_]+)/);
  if (!match || !argumentNames[match[1]]) {
    throw queryError("");
  }
  return match[1];
}

function queryError(code: string): Error {
  return Object.assign(new Error(unsupportedQueryMessage), {
    code: /^[0-9A-Z]{5}$/.test(code) ? code : "08000",
  });
}
