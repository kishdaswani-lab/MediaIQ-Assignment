import "server-only";
import { factualSubstance, miaMetrics, type EvidencePacket } from "./engine";
import {
  SUMMARY_READING_MAX_LENGTH,
  SUMMARY_READING_MIN_LENGTH,
  summaryReadingShape,
  type SummaryRejectionCode,
} from "./summary-contract";

export const MIA_PROVIDER = "openai";
export const MIA_MODEL = "gpt-6-luna";
export const MIA_MAX_INPUT_TOKENS = 3000;
export const MIA_MAX_OUTPUT_TOKENS = 500;
export const MIA_TIMEOUT_MS = 30_000;

/**
 * Room withheld because the provider may count framing that is not in the
 * HTTP body. This is not a measurement and it is not a claim that the
 * provider adds this many tokens. The sent text is checked separately.
 * Provider-reported input tokens are checked later, by the database, against
 * the same 3,000-token ceiling.
 */
export const MIA_INPUT_FRAMING_UNCERTAINTY = 256;

export const inputLimitMessage = "This evidence is too large to send. The input check is a 3,000-byte UTF-8 limit plus a 256-byte allowance, not an exact model-token count.";

export type ProviderUsage = {
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  otherBillableTokens: number | null;
};

export type ProviderDisposition = "completed" | "refused" | "incomplete" | "failed" | "unverified" | "invalid";

export const providerRefusalMessage = "MIA cannot use a provider refusal as an evidence answer.";

export const providerFailureCategory = {
  refusal: "provider_refusal",
  incomplete: "incomplete_response",
  failed: "provider_failed",
  unverified: "unverified_provider",
} as const;

export type TransportOutcome = "network" | "http_rejected" | "malformed_response" | "timeout" | "accepted";

export type ProviderTransport = {
  outcome: TransportOutcome;
  httpResponseReceived: boolean;
  httpStatus: number | null;
  providerRequestId: string | null;
  delivery?: DeliveryState;
  stage?: TransportStage;
  failureCategory?: string;
  connectionEstablished?: boolean | null;
  requestTransmissionStarted?: boolean | null;
  requestTransmissionCompleted?: boolean | null;
};

export type ProviderResult = {
  disposition: ProviderDisposition;
  output: unknown;
  usage: ProviderUsage;
  latencyMs: number;
  transport?: ProviderTransport;
  rejectionCode?: SummaryRejectionCode;
};

const providerRequestIdPattern = /^[A-Za-z0-9._:-]{1,200}$/;

export function sanitizeProviderRequestId(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !providerRequestIdPattern.test(value)) {
    return null;
  }
  return value;
}

export function usageFieldsValidated(usage: ProviderUsage): boolean {
  const { inputTokens, cachedInputTokens, outputTokens, otherBillableTokens } = usage;
  return inputTokens !== null
    && cachedInputTokens !== null
    && outputTokens !== null
    && otherBillableTokens === null
    && inputTokens >= 0
    && cachedInputTokens >= 0
    && outputTokens >= 0
    && cachedInputTokens <= inputTokens
    && inputTokens <= MIA_MAX_INPUT_TOKENS
    && outputTokens <= MIA_MAX_OUTPUT_TOKENS;
}

export const transportFailureCategory = {
  network: "provider_delivery_unknown",
  http_rejected: "provider_rejected",
  malformed_response: "provider_response_unusable",
  timeout: "provider_delivery_unknown_timeout",
} as const;

export type DeliveryState =
  | "not_sent"
  | "possibly_sent"
  | "response_received"
  | "completed"
  | "failed_with_known_outcome";

export type TransportStage =
  | "dns"
  | "connection_refused"
  | "connection_timeout"
  | "tls"
  | "request_transmission"
  | "response_timeout"
  | "connection_reset"
  | "http_error"
  | "invalid_body"
  | "incomplete_response"
  | "usage_unavailable"
  | "persistence"
  | "unknown";

export type MiaProviderClient = {
  respond(input: {
    model: string;
    body: string;
    maxOutputTokens: number;
    timeoutMs: number;
  }): Promise<ProviderResult>;
};

export const modelMetricCode: Record<(typeof miaMetrics)[number], string> = {
  impressions: "i",
  clicks: "k",
  conversions: "n",
  ctr: "t",
  spend: "s",
  revenue: "r",
  cpc: "c",
  cost_per_conversion: "p",
  revenue_per_spend: "m",
};

const instructions = "Use only the tab-separated evidence. Scope lines start with f (file), h (channel), or g (campaign). Metric codes are i impressions, k clicks, n conversions, t ctr, s spend, r revenue, c cpc, p cost_per_conversion, m revenue_per_spend. The unit follows the colon. A scope with no metric code has no sendable reference and is not zero. Quality: S schema, U currency, D date, A no conversions, V no revenue, M separate, R omitted, x inexact, z zero, C order, H no channels, P no campaigns, O omitted. Not zero. Copy id and period onto every reference and return schema metric names, not codes. A factual answer must include at least one fact. An empty facts array is not an answer. Do not include amounts, recommendations, causes, benchmarks, or predictions.";

const summaryInstructions = "Tokens: S schema, U currency, D date, A no conversions, V no revenue, M separate currencies, R omitted rate, x inexact, z zero denominator, C count order, H no channels, P no campaigns, O omitted. Return reading only. Return exactly one short comparison sentence. One sentence names a channel or campaign using the exact saved name from the supplied evidence. Compare two entities that belong to the same dimension. State an explicit supported metric: spend, clicks, or conversions. Put the higher recorded value first. Use a simple pattern such as: Search recorded more clicks than Social. Avoid additional figures, unsupported interpretations, recommendations, causes, revenue, ROI, predictions and benchmarks. Compare spend, clicks, or conversions only when that metric is present for both entities. Do not claim a missing or omitted metric. No digits, amounts, causes, recommendations, forecasts, benchmarks, efficiency, profit, ROI, or ROAS. A missing metric is not zero.";

export type MiaInputParts = {
  instructions: number;
  question: number;
  evidence: number;
  envelope: number;
  body: number;
  framingUncertainty: number;
};

let testClient: MiaProviderClient | null = null;

export function useMiaProviderClient(next: MiaProviderClient | null): void {
  testClient = next;
}

export function miaProviderClient(): MiaProviderClient | null {
  if (testClient) {
    return testClient;
  }
  if (process.env.NODE_TEST_CONTEXT) {
    return null;
  }
  const key = process.env.MEDIAIQ_OPENAI_API_KEY;
  if (typeof key !== "string" || key.length === 0) {
    return null;
  }
  return realClient(key);
}

export type ValidatedFollowUp = {
  question: string;
  answer: string;
};

export function miaModelRequest(
  packet: EvidencePacket,
  question: string | null,
  followUp: ValidatedFollowUp | null = null,
): string | null {
  const assessment = assessMiaInput(packet, question, followUp);
  return assessment.withinCeiling ? assessment.request : null;
}

/**
 * Byte lengths are upper bounds on token count, because a token spans at
 * least one byte. They are not a conversion rate and they are not the
 * provider's reported input-token count.
 */
export function assessMiaInput(
  packet: EvidencePacket,
  question: string | null,
  followUp: ValidatedFollowUp | null = null,
): MiaInputParts & {
  withinCeiling: boolean;
  request: string;
} {
  const fitted = fitModelEvidence(packet, question, followUp);
  const evidence = evidenceText(packet, fitted.notes, fitted.available);
  const input = inputText(evidence, question, followUp);
  const prompt = question === null ? summaryInstructions : instructions;
  const request = requestBody(input, question === null ? "summary" : "question");
  const instructionsInBody = encodedLength(prompt);
  const inputInBody = encodedLength(input);
  const body = tokenUpperBound(request);
  return {
    instructions: tokenUpperBound(prompt),
    question: tokenUpperBound(question ?? ""),
    evidence: tokenUpperBound(evidence),
    envelope: body - instructionsInBody - inputInBody,
    body,
    framingUncertainty: MIA_INPUT_FRAMING_UNCERTAINTY,
    withinCeiling: body + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS,
    request,
  };
}

function fitModelEvidence(
  packet: EvidencePacket,
  question: string | null,
  followUp: ValidatedFollowUp | null,
): { notes: EvidencePacket["qualityNotes"]; available: EvidencePacket["available"] } {
  const full = { notes: packet.qualityNotes, available: packet.available };
  if (withinInputCeiling(packet, full.notes, full.available, question, followUp)) {
    return full;
  }
  const withoutCampaignNotes = packet.qualityNotes.filter((note) => !note.scope.startsWith("campaign:"));
  const campaignNoteCount = packet.qualityNotes.length - withoutCampaignNotes.length;
  const noteFitted = campaignNoteCount === 0
    ? withoutCampaignNotes
    : [...withoutCampaignNotes, coverageNote("campaign", campaignNoteCount)];
  if (withinInputCeiling(packet, noteFitted, packet.available, question, followUp)) {
    return { notes: noteFitted, available: packet.available };
  }
  const campaignFacts = packet.available.filter((fact) => fact.reference.dimension === "campaign" && fact.reference.metricId !== "spend");
  const keptSpend = packet.available.filter((fact) => fact.reference.dimension !== "campaign" || fact.reference.metricId === "spend");
  const spendNotes = campaignFacts.length === 0
    ? noteFitted
    : [...noteFitted, coverageNote("campaign_reference", campaignFacts.length)];
  if (withinInputCeiling(packet, spendNotes, keptSpend, question, followUp)) {
    return { notes: spendNotes, available: keptSpend };
  }
  const noCampaign = packet.available.filter((fact) => fact.reference.dimension !== "campaign");
  const removed = packet.available.length - noCampaign.length;
  return {
    notes: [...noteFitted, coverageNote("campaign_reference", removed)],
    available: noCampaign,
  };
}

function withinInputCeiling(
  packet: EvidencePacket,
  notes: EvidencePacket["qualityNotes"],
  available: EvidencePacket["available"],
  question: string | null,
  followUp: ValidatedFollowUp | null,
): boolean {
  const request = requestBody(
    inputText(evidenceText(packet, notes, available), question, followUp),
    question === null ? "summary" : "question",
  );
  return tokenUpperBound(request) + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS;
}

function coverageNote(scope: string, count: number): EvidencePacket["qualityNotes"][number] {
  const subject = scope === "campaign_reference" ? "campaign references" : "campaign quality notes";
  return {
    class: "limitation",
    code: "coverage",
    scope,
    metricId: null,
    detail: `omitted_${count}`,
    message: `${count} ${subject} were left out of the model text because the full text exceeds the input ceiling. The saved summary still contains them.`,
  };
}

/**
 * Upper bound on input tokens. No tokenizer for `gpt-6-luna` is available
 * here, and a token is at least one UTF-8 byte, so the byte length is not an
 * exact token count. The request is refused when this bound, plus the framing
 * allowance, exceeds the 3,000-token ceiling.
 */
export function tokenUpperBound(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

function encodedLength(value: string): number {
  const encoded = JSON.stringify(value);
  return tokenUpperBound(encoded.slice(1, -1));
}

function evidenceText(
  packet: EvidencePacket,
  notes: EvidencePacket["qualityNotes"] = packet.qualityNotes,
  available: EvidencePacket["available"] = packet.available,
): string {
  const modelNotes = notesWithCampaignCoverage(packet, notes, available);
  const byScope = new Map<string, EvidencePacket["available"]>();
  for (const fact of available) {
    const key = `${fact.reference.dimension}\t${fact.reference.dimensionValue}`;
    const list = byScope.get(key) ?? [];
    list.push(fact);
    byScope.set(key, list);
  }
  const lines = [
    `id\t${field(packet.evidenceId)}`,
    `period\t${field(packet.period.start)}\t${field(packet.period.end)}`,
    `currencies\t${packet.currencyCodes.map(field).join("\t")}`,
  ];
  const fileFacts = byScope.get("file\t") ?? [];
  if (fileFacts.length > 0) {
    lines.push(scopeLine("f", "", fileFacts));
  }
  const includedChannels = packet.channels.filter((name) => (byScope.get(`channel\t${name}`) ?? []).length > 0);
  if (includedChannels.length > 0) {
    lines.push(`channels\t${includedChannels.map(field).join("\t")}`);
  }
  for (const name of packet.channels) {
    const facts = byScope.get(`channel\t${name}`) ?? [];
    lines.push(facts.length > 0 ? scopeLine("h", name, facts) : `h\t${field(name)}`);
  }
  const includedCampaigns = packet.campaigns.filter((name) => (byScope.get(`campaign\t${name}`) ?? []).length > 0);
  if (includedCampaigns.length > 0) {
    lines.push(`campaigns\t${includedCampaigns.map(field).join("\t")}`);
    for (const name of includedCampaigns) {
      lines.push(scopeLine("g", name, byScope.get(`campaign\t${name}`) ?? []));
    }
  }
  lines.push(`quality\t${compactQuality(modelNotes)}`);
  return lines.join("\n");
}

function notesWithCampaignCoverage(
  packet: EvidencePacket,
  notes: EvidencePacket["qualityNotes"],
  available: EvidencePacket["available"],
): EvidencePacket["qualityNotes"] {
  const represented = new Set(
    available
      .filter((fact) => fact.reference.dimension === "campaign")
      .map((fact) => fact.reference.dimensionValue),
  );
  const omitted = packet.campaigns.filter((name) => !represented.has(name)).length;
  const marked = notes.some((note) => note.code === "coverage" && note.scope.startsWith("campaign"));
  if (omitted === 0 || marked) {
    return notes;
  }
  return [...notes, coverageNote("campaign", omitted)];
}

function scopeLine(prefix: "f" | "h" | "g", name: string, facts: EvidencePacket["available"]): string {
  const tokens = [...facts]
    .sort((left, right) => miaMetrics.indexOf(left.reference.metricId) - miaMetrics.indexOf(right.reference.metricId))
    .map((fact) => `${modelMetricCode[fact.reference.metricId]}:${field(fact.reference.unit)}`);
  const head = name.length > 0 ? [prefix, field(name)] : [prefix];
  return [...head, ...tokens].join("\t");
}

const qualityCodeToken = {
  schema_scope: "S",
  currency_selected: "U",
  single_date: "D",
  conversions_absent: "A",
  revenue_absent: "V",
  separate_currencies: "M",
  rate_omitted: "R",
  count_order: "C",
  no_channels: "H",
  no_campaigns: "P",
  coverage: "O",
} as const;

function compactQuality(notes: EvidencePacket["qualityNotes"]): string {
  return notes.map((note) => [
    qualityCodeToken[note.code],
    compactToken(note.scope),
    note.metricId ?? "",
    compactToken(qualityDetailToken(note.detail)),
  ].filter((part) => part.length > 0).join(".")).join(";");
}

function qualityDetailToken(detail: string): string {
  if (detail === "not_exact") {
    return "x";
  }
  if (detail === "zero_denominator") {
    return "z";
  }
  if (detail === "absent") {
    return "A";
  }
  if (detail === "no_tracking_tag_or_platform_schema") {
    return "schema";
  }
  return detail;
}

function compactToken(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\./g, "\\.").replace(/;/g, "\\;");
}

function inputText(
  evidence: string,
  question: string | null,
  followUp: ValidatedFollowUp | null,
): string {
  const lines = [evidence];
  if (followUp) {
    lines.push(`previous_question\t${field(followUp.question)}`);
    lines.push(`previous_answer\t${field(followUp.answer)}`);
  }
  lines.push(`question\t${question === null ? "" : field(question)}`);
  return lines.join("\n");
}

function field(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n");
}

export function summaryResponseSchema(): Record<string, unknown> {
  return {
    type: "object",
    additionalProperties: false,
    required: ["reading"],
    properties: {
      reading: {
        type: "string",
        minLength: SUMMARY_READING_MIN_LENGTH,
        maxLength: SUMMARY_READING_MAX_LENGTH,
      },
    },
  };
}

export function responseSchema(): Record<string, unknown> {
  const fact = { $ref: "#/$defs/fact" };
  return {
    type: "object",
    additionalProperties: false,
    required: ["facts", "comparisons"],
    $defs: {
      fact: {
        type: "object",
        additionalProperties: false,
        required: ["metricId", "dimension", "dimensionValue", "period", "unit", "evidenceId"],
        properties: {
          metricId: { type: "string", enum: [...miaMetrics] },
          dimension: { type: "string", enum: ["file", "channel", "campaign"] },
          dimensionValue: { type: "string" },
          period: {
            type: "object",
            additionalProperties: false,
            required: ["start", "end"],
            properties: {
              start: { type: "string" },
              end: { type: "string" },
            },
          },
          unit: { type: "string" },
          evidenceId: { type: "string" },
        },
      },
    },
    properties: {
      facts: { type: "array", minItems: 1, items: fact },
      comparisons: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["left", "right", "relation"],
          properties: {
            left: fact,
            right: fact,
            relation: { type: "string", enum: ["gt", "lt", "eq"] },
          },
        },
      },
    },
  };
}

export function readProviderResponse(payload: unknown): {
  disposition: ProviderDisposition;
  output: unknown;
  usage: ProviderUsage;
  rejectionCode?: SummaryRejectionCode;
} | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const record = payload as {
    status?: unknown;
    output?: unknown;
    usage?: {
      input_tokens?: unknown;
      output_tokens?: unknown;
      input_tokens_details?: { cached_tokens?: unknown };
      total_tokens?: unknown;
    };
  };
  const usage = readUsage(record.usage);
  const status = record.status;
  if (status !== "completed" && status !== "incomplete" && status !== "failed") {
    return { disposition: "unverified", output: null, usage };
  }
  if (hasRefusal(record.output)) {
    return { disposition: "refused", output: null, usage };
  }
  if (status === "incomplete" || status === "failed") {
    return { disposition: status, output: null, usage };
  }
  const structured = structuredOutput(record.output);
  if (structured === "incomplete") {
    return { disposition: "incomplete", output: null, usage };
  }
  if (structured === "invalid" || factualSubstance(structured) === "invalid") {
    return {
      disposition: "invalid",
      output: null,
      usage,
      rejectionCode: summaryRejectionCode(structured),
    };
  }
  return { disposition: "completed", output: structured, usage };
}

function emptyProviderUsage(): ProviderUsage {
  return {
    inputTokens: null,
    cachedInputTokens: null,
    outputTokens: null,
    otherBillableTokens: null,
  };
}

const tlsErrorCodes = new Set([
  "CERT_HAS_EXPIRED",
  "CERT_SIGNATURE_FAILURE",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "ERR_TLS_HANDSHAKE_TIMEOUT",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
]);

export type TransportDiagnostic = {
  errorName: string | null;
  errorCode: string | null;
  causeName: string | null;
  causeCode: string | null;
  failureCategory: string;
  stage: TransportStage;
  delivery: DeliveryState;
};

const safeIdentifierPattern = /^[A-Za-z][A-Za-z0-9_]{0,80}$/;

export function safeTransportIdentifier(value: unknown): string | null {
  return typeof value === "string" && safeIdentifierPattern.test(value) ? value : null;
}

export function transportDiagnosticLine(diagnostic: TransportDiagnostic): string {
  return JSON.stringify({
    event: "mia_transport_diagnostic",
    errorName: diagnostic.errorName,
    errorCode: diagnostic.errorCode,
    causeName: diagnostic.causeName,
    causeCode: diagnostic.causeCode,
    failureCategory: diagnostic.failureCategory,
    stage: diagnostic.stage,
    delivery: diagnostic.delivery,
  });
}

export function classifyTransportFailure(error: unknown): {
  outcome: "network" | "timeout";
  delivery: DeliveryState;
  stage: TransportStage;
  failureCategory: string;
  connectionEstablished: boolean | null;
  requestTransmissionStarted: boolean | null;
  requestTransmissionCompleted: boolean | null;
  diagnostic: TransportDiagnostic;
} {
  const codes = transportErrorCodes(error);
  if (codes.includes("AbortError")) {
    return withDiagnostic(error, {
      outcome: "timeout",
      delivery: "possibly_sent",
      stage: "response_timeout",
      failureCategory: "provider_delivery_unknown_timeout",
      connectionEstablished: null,
      requestTransmissionStarted: null,
      requestTransmissionCompleted: null,
    });
  }
  if (codes.some((code) => code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "ENODATA")) {
    return withDiagnostic(error, notSent("dns", "provider_not_sent_dns", false));
  }
  if (codes.includes("ECONNREFUSED")) {
    return withDiagnostic(error, notSent("connection_refused", "provider_not_sent_refused", false));
  }
  if (codes.includes("UND_ERR_CONNECT_TIMEOUT")) {
    return withDiagnostic(error, notSent("connection_timeout", "provider_not_sent_connect_timeout", false));
  }
  const tlsCategory = tlsFailureCategory(codes);
  if (tlsCategory !== null) {
    return withDiagnostic(error, notSent("tls", tlsCategory, null));
  }
  if (codes.some((code) => code === "ECONNRESET" || code === "EPIPE" || code === "ECONNABORTED" || code === "UND_ERR_SOCKET")) {
    return withDiagnostic(error, possiblySent("connection_reset", "provider_delivery_unknown_reset"));
  }
  if (codes.some((code) => code === "UND_ERR_HEADERS_TIMEOUT" || code === "UND_ERR_BODY_TIMEOUT")) {
    return withDiagnostic(error, possiblySent("response_timeout", "provider_delivery_unknown_timeout"));
  }
  return withDiagnostic(error, possiblySent("unknown", "provider_delivery_unknown"));
}

function tlsFailureCategory(codes: string[]): string | null {
  const tlsRelated = codes.some((code) =>
    tlsErrorCodes.has(code)
    || code.startsWith("ERR_TLS")
    || code.startsWith("CERT_")
    || code === "SELF_SIGNED_CERT_IN_CHAIN"
    || code === "UNABLE_TO_GET_ISSUER_CERT"
    || code === "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"
    || code === "ERR_SSL_UNSUPPORTED_PROTOCOL"
    || code === "ERR_SSL_VERSION_TOO_LOW"
    || code === "ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION"
    || code === "WRONG_VERSION_NUMBER"
    || code.includes("PROXY")
  );
  if (!tlsRelated) {
    return null;
  }
  if (codes.includes("CERT_HAS_EXPIRED")) {
    return "provider_not_sent_tls_expired";
  }
  if (codes.includes("ERR_TLS_CERT_ALTNAME_INVALID")) {
    return "provider_not_sent_tls_hostname";
  }
  if (codes.includes("ERR_TLS_HANDSHAKE_TIMEOUT")) {
    return "provider_not_sent_tls_handshake";
  }
  if (codes.some((code) =>
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE"
    || code === "DEPTH_ZERO_SELF_SIGNED_CERT"
    || code === "SELF_SIGNED_CERT_IN_CHAIN"
    || code === "CERT_SIGNATURE_FAILURE"
    || code === "UNABLE_TO_GET_ISSUER_CERT"
    || code === "UNABLE_TO_GET_ISSUER_CERT_LOCALLY"
  )) {
    return "provider_not_sent_tls_trust";
  }
  if (codes.some((code) =>
    code === "ERR_SSL_UNSUPPORTED_PROTOCOL"
    || code === "ERR_SSL_VERSION_TOO_LOW"
    || code === "ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION"
    || code === "WRONG_VERSION_NUMBER"
  )) {
    return "provider_not_sent_tls_protocol";
  }
  if (codes.some((code) => code.includes("PROXY"))) {
    return "provider_not_sent_tls_proxy";
  }
  return "provider_not_sent_tls";
}

function notSent(
  stage: TransportStage,
  failureCategory: string,
  connectionEstablished: boolean | null,
) {
  return {
    outcome: "network" as const,
    delivery: "not_sent" as const,
    stage,
    failureCategory,
    connectionEstablished,
    requestTransmissionStarted: false,
    requestTransmissionCompleted: false,
  };
}

function possiblySent(stage: TransportStage, failureCategory: string) {
  return {
    outcome: "network" as const,
    delivery: "possibly_sent" as const,
    stage,
    failureCategory,
    connectionEstablished: null,
    requestTransmissionStarted: null,
    requestTransmissionCompleted: null,
  };
}

function withDiagnostic(
  error: unknown,
  classified: {
    outcome: "network" | "timeout";
    delivery: DeliveryState;
    stage: TransportStage;
    failureCategory: string;
    connectionEstablished: boolean | null;
    requestTransmissionStarted: boolean | null;
    requestTransmissionCompleted: boolean | null;
  },
) {
  return { ...classified, diagnostic: transportDiagnostic(error, classified) };
}

function transportDiagnostic(
  error: unknown,
  classified: { failureCategory: string; stage: TransportStage; delivery: DeliveryState },
): TransportDiagnostic {
  const frames = transportErrorFrames(error);
  const nested = frames.slice(1);
  return {
    errorName: frames[0]?.name ?? null,
    errorCode: frames[0]?.code ?? null,
    causeName: nested.find((frame) => frame.name)?.name ?? null,
    causeCode: nested.find((frame) => frame.code)?.code ?? null,
    failureCategory: classified.failureCategory,
    stage: classified.stage,
    delivery: classified.delivery,
  };
}

function transportErrorCodes(error: unknown): string[] {
  return transportErrorFrames(error).flatMap((frame) => [frame.code, frame.name].filter((value): value is string => value !== null));
}

function transportErrorFrames(error: unknown): { name: string | null; code: string | null }[] {
  const frames: { name: string | null; code: string | null }[] = [];
  const seen = new Set<unknown>();
  let current = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object" && !seen.has(current); depth += 1) {
    seen.add(current);
    const record = current as { code?: unknown; name?: unknown; cause?: unknown };
    frames.push({ name: safeTransportIdentifier(record.name), code: safeTransportIdentifier(record.code) });
    current = record.cause;
  }
  return frames;
}

export function failureCategoryForTransport(transport: ProviderTransport): string {
  if (transport.failureCategory) {
    return transport.failureCategory;
  }
  if (transport.delivery === "not_sent") {
    return "provider_not_sent";
  }
  if (transport.delivery === "possibly_sent" || transport.outcome === "network" || transport.outcome === "timeout") {
    return transport.outcome === "timeout" ? "provider_delivery_unknown_timeout" : "provider_delivery_unknown";
  }
  if (transport.outcome === "accepted") {
    return "unreconciled_billing";
  }
  return transportFailureCategory[transport.outcome];
}

function transportFailure(
  outcome: Exclude<TransportOutcome, "accepted">,
  latencyMs: number,
  httpStatus: number | null,
  providerRequestId: string | null,
): ProviderResult {
  const httpResponseReceived = outcome === "http_rejected" || outcome === "malformed_response";
  const delivery: DeliveryState = httpResponseReceived ? "failed_with_known_outcome" : "possibly_sent";
  const stage: TransportStage = outcome === "malformed_response"
    ? "invalid_body"
    : outcome === "http_rejected"
      ? "http_error"
      : outcome === "timeout"
        ? "response_timeout"
        : "unknown";
  return {
    disposition: "failed",
    output: null,
    usage: emptyProviderUsage(),
    latencyMs,
    transport: {
      outcome,
      httpResponseReceived,
      httpStatus: httpResponseReceived ? httpStatus : null,
      providerRequestId: httpResponseReceived ? providerRequestId : null,
      delivery,
      stage,
      failureCategory: transportFailureCategory[outcome],
      connectionEstablished: httpResponseReceived ? true : null,
      requestTransmissionStarted: httpResponseReceived ? true : null,
      requestTransmissionCompleted: httpResponseReceived ? true : null,
    },
  };
}

export async function executeProviderRequest(
  apiKey: string,
  body: string,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
): Promise<ProviderResult> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const elapsed = () => Date.now() - started;
  try {
    let response: Response;
    try {
      response = await fetchImpl("https://api.openai.com/v1/responses", {
        method: "POST",
        signal: controller.signal,
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body,
      });
    } catch (error) {
      const classified = classifyTransportFailure(error);
      if (!process.env.NODE_TEST_CONTEXT) {
        process.stderr.write(`${transportDiagnosticLine(classified.diagnostic)}\n`);
      }
      return {
        disposition: "failed",
        output: null,
        usage: emptyProviderUsage(),
        latencyMs: elapsed(),
        transport: {
          outcome: classified.outcome,
          httpResponseReceived: false,
          httpStatus: null,
          providerRequestId: null,
          delivery: classified.delivery,
          stage: classified.stage,
          failureCategory: classified.failureCategory,
          connectionEstablished: classified.connectionEstablished,
          requestTransmissionStarted: classified.requestTransmissionStarted,
          requestTransmissionCompleted: classified.requestTransmissionCompleted,
        },
      };
    }
    const requestId = sanitizeProviderRequestId(response.headers.get("x-request-id"));
    if (!response.ok) {
      const status = response.status >= 100 && response.status <= 599 ? response.status : null;
      if (status === null) {
        return transportFailure("network", elapsed(), null, null);
      }
      return transportFailure("http_rejected", elapsed(), status, requestId);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return transportFailure("malformed_response", elapsed(), response.status, requestId);
    }
    const parsed = readProviderResponse(payload);
    if (!parsed) {
      return transportFailure("malformed_response", elapsed(), response.status, requestId);
    }
    const usageKnown = usageFieldsValidated(parsed.usage);
    return {
      disposition: parsed.disposition,
      output: parsed.output,
      usage: parsed.usage,
      latencyMs: elapsed(),
      transport: {
        outcome: "accepted",
        httpResponseReceived: true,
        httpStatus: response.status,
        providerRequestId: requestId,
        delivery: parsed.disposition === "completed" && usageKnown ? "completed" : "response_received",
        stage: usageKnown ? "unknown" : "usage_unavailable",
        connectionEstablished: true,
        requestTransmissionStarted: true,
        requestTransmissionCompleted: true,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

function requestBody(input: string, mode: "question" | "summary"): string {
  const summary = mode === "summary";
  return JSON.stringify({
    model: MIA_MODEL,
    store: false,
    max_output_tokens: MIA_MAX_OUTPUT_TOKENS,
    reasoning: { effort: "none" },
    instructions: summary ? summaryInstructions : instructions,
    input,
    text: {
      format: {
        type: "json_schema",
        name: summary ? "mia_evidence_summary" : "mia_evidence_references",
        strict: true,
        schema: summary ? summaryResponseSchema() : responseSchema(),
      },
    },
  });
}

function realClient(apiKey: string): MiaProviderClient {
  return {
    async respond(input) {
      return executeProviderRequest(apiKey, input.body, input.timeoutMs);
    },
  };
}

function readUsage(usage: {
  input_tokens?: unknown;
  output_tokens?: unknown;
  input_tokens_details?: { cached_tokens?: unknown };
  total_tokens?: unknown;
} | undefined): ProviderUsage {
  const inputTokens = count(usage?.input_tokens);
  const outputTokens = count(usage?.output_tokens);
  const totalTokens = count(usage?.total_tokens);
  const explained = inputTokens !== null && outputTokens !== null ? inputTokens + outputTokens : null;
  return {
    inputTokens,
    cachedInputTokens: count(usage?.input_tokens_details?.cached_tokens),
    outputTokens,
    otherBillableTokens: totalTokens !== null && explained !== null && totalTokens > explained
      ? totalTokens - explained
      : null,
  };
}

function hasRefusal(output: unknown): boolean {
  if (!Array.isArray(output)) {
    return false;
  }
  for (const item of output) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as { type?: unknown; content?: unknown };
    if (record.type === "refusal") {
      return true;
    }
    if (!Array.isArray(record.content)) {
      continue;
    }
    for (const part of record.content) {
      if (!part || typeof part !== "object") {
        continue;
      }
      if ((part as { type?: unknown }).type === "refusal") {
        return true;
      }
    }
  }
  return false;
}

function summaryRejectionCode(structured: Record<string, unknown> | "invalid"): SummaryRejectionCode {
  if (structured === "invalid" || Object.hasOwn(structured, "facts")) {
    return "invalid_response_shape";
  }
  const shape = summaryReadingShape(structured);
  return shape.ok ? "invalid_response_shape" : shape.code;
}

function structuredOutput(output: unknown): Record<string, unknown> | "incomplete" | "invalid" {
  const text = outputText(output);
  if (text === null) {
    return "incomplete";
  }
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return "invalid";
    }
    return value as Record<string, unknown>;
  } catch {
    return "incomplete";
  }
}

function outputText(output: unknown): string | null {
  if (!Array.isArray(output)) {
    return null;
  }
  const parts: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as { type?: unknown; content?: unknown };
    if (record.type !== "message" || !Array.isArray(record.content)) {
      continue;
    }
    for (const part of record.content) {
      if (!part || typeof part !== "object") {
        continue;
      }
      const content = part as { type?: unknown; text?: unknown };
      if (content.type === "output_text" && typeof content.text === "string") {
        parts.push(content.text);
      }
    }
  }
  return parts.length > 0 ? parts.join("") : null;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}
