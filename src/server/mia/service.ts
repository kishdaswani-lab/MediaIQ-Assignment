import "server-only";
import { randomUUID } from "node:crypto";
import { sessionQuery } from "@/server/db/session-query";
import { HARBOR_EXPERIMENT_OWNER_ID } from "./harbor-experiment";
import type { EvidenceSummary } from "@/server/evidence/types";
import {
  authoritativeComparison,
  buildEvidencePacket,
  classifyQuestion,
  composeQuestionAnswer,
  factualSubstance,
  invalidEvidenceResponseMessage,
  isRefusalSentence,
  renderMiaAnswer,
  type FactReference,
  type MiaRefusalCode,
} from "./engine";
import { assessPerformanceSummary, summaryRejectionMessage } from "./summary-document";
import {
  ambiguousQuestionMessage,
  selectQuestionContext,
  unsupportedQuestionMessage,
  type SelectionRefusalCode,
} from "./selection";
import {
  MIA_MAX_OUTPUT_TOKENS,
  MIA_MODEL,
  MIA_PROVIDER,
  MIA_TIMEOUT_MS,
  inputLimitMessage,
  miaModelRequest,
  type ValidatedFollowUp,
  miaProviderClient,
  providerFailureCategory,
  providerRefusalMessage,
  failureCategoryForTransport,
  usageFieldsValidated,
  type ProviderResult,
  type ProviderTransport,
} from "./provider";
import {
  canonicalizeMiaQuestion,
  miaFingerprint,
  miaQuestionOctets,
  MIA_QUESTION_MAX_OCTETS,
} from "./fingerprint";

const unavailableMessage = "The MIA request could not be completed.";
const reservationNotFoundMessage = "The MIA request was not found.";
const reservationRejectedMessage = "The reservation cannot be released.";
const reservationUnchangedMessage = "The reservation release was not completed. The reserved amount is unchanged.";
const reservationUnconfirmedMessage = "The release result could not be confirmed. Refresh this page. Another release will not be sent automatically.";
export const reservationReleaseReason = "owner_authorized_unknown_billing_release";
const mismatchMessage = "This submission does not match the original request.";
const notFoundMessage = "The evidence was not found.";
const emptyQuestionMessage = "Enter a question.";
const longQuestionMessage = "The question is too long.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const requestStates = new Set([
  "submitted",
  "validating",
  "processing",
  "completed",
  "refused",
  "failed",
  "timed_out",
  "reconciliation_required",
]);

export class MiaServiceError extends Error {
  readonly kind: "unavailable" | "not_found" | "conflict" | "invalid" | "unconfirmed";

  constructor(kind: "unavailable" | "not_found" | "conflict" | "invalid" | "unconfirmed", message: string) {
    super(message);
    this.name = "MiaServiceError";
    this.kind = kind;
  }
}

export type MiaRequestRecord = {
  requestId: string;
  requestType: "performance_summary" | "evidence_question";
  state: string;
  resultCode: "created" | "progressed" | "unchanged" | "refused";
  availability: "awaiting_provider" | "refused";
  renderedText: string | null;
  failureCategory: string | null;
  createdAt: string | null;
  completedAt: string | null;
  replacementEligible?: boolean;
};

export type MiaQuestionRecord = MiaRequestRecord & {
  classification: { code: MiaRefusalCode; message: string; persisted: boolean } | null;
};

export type MiaContext = {
  evidenceId: string;
  parserVersion: string;
  calculationVersion: string;
  summary: EvidenceSummary;
  exchange: {
    question: string | null;
    answer: string | null;
    exchangedAt: string | null;
  };
};

export type MiaEvidenceIdentity = {
  id: string;
  parserVersion: string;
  calculationVersion: string;
  summary: EvidenceSummary;
};

type Sql = (query: TemplateStringsArray, ...values: readonly unknown[]) => Promise<unknown>;

const validatedRefusalCodes = new Set<MiaRefusalCode>([
  "recommendation",
  "external_benchmark",
  "prediction",
  "causal_claim",
]);

type OpenRow = {
  request_id: unknown;
  state: unknown;
  result_code: unknown;
};

type ReadRow = {
  request_id: unknown;
  request_type: unknown;
  state: unknown;
  rendered_text: unknown;
  failure_category: unknown;
  created_at: unknown;
  completed_at: unknown;
};

type RefusalRow = {
  request_id: unknown;
  state: unknown;
  result_code: unknown;
  rendered_text: unknown;
};

type ContextRow = {
  id: unknown;
  summary: unknown;
  latest_question: unknown;
  latest_answer: unknown;
  latest_exchange_at: unknown;
};

let openDatabase: () => Sql = () => sessionQuery();

export function replaceMiaDatabase(next?: () => Sql): void {
  openDatabase = next ?? (() => sessionQuery());
}

export function newMiaIdempotencyKey(): string {
  return randomUUID();
}

export async function ensurePerformanceSummary(
  ownerId: string,
  evidence: MiaEvidenceIdentity,
): Promise<MiaRequestRecord> {
  assertVersions(evidence);
  const fingerprint = miaFingerprint({
    parserVersion: evidence.summary.parserVersion,
    calculationVersion: evidence.summary.calculationVersion,
    requestType: "performance_summary",
    evidenceId: evidence.id,
    question: null,
  });
  return openRequest(ownerId, evidence.id, "performance_summary", newMiaIdempotencyKey(), fingerprint, null);
}

export async function openEvidenceQuestion(
  ownerId: string,
  evidence: MiaEvidenceIdentity,
  question: string,
  idempotencyKey: string,
): Promise<MiaQuestionRecord> {
  assertVersions(evidence);
  const canonical = canonicalizeMiaQuestion(question);
  if (!canonical) {
    throw new MiaServiceError("invalid", emptyQuestionMessage);
  }
  if (miaQuestionOctets(canonical) > MIA_QUESTION_MAX_OCTETS) {
    throw new MiaServiceError("invalid", longQuestionMessage);
  }
  const fingerprint = miaFingerprint({
    parserVersion: evidence.summary.parserVersion,
    calculationVersion: evidence.summary.calculationVersion,
    requestType: "evidence_question",
    evidenceId: evidence.id,
    question: canonical,
  });
  const request = await openRequest(
    ownerId,
    evidence.id,
    "evidence_question",
    idempotencyKey,
    fingerprint,
    canonical,
  );
  const classified = classifyQuestion(canonical);
  if (!classified || !validatedRefusalCodes.has(classified.code)) {
    return {
      ...request,
      classification: classified ? { code: classified.code, message: classified.message, persisted: false } : null,
    };
  }
  if (request.state !== "validating" && request.state !== "refused") {
    return {
      ...request,
      classification: { code: classified.code, message: classified.message, persisted: false },
    };
  }

  const persisted = await persistValidatedRefusal(ownerId, evidence.id, request.requestId, classified.code);
  const stored = await readOwnedRequest(ownerId, evidence.id, request.requestId);
  const renderedText = stored?.renderedText ?? persisted.renderedText;
  const state = stored?.state ?? persisted.state;
  if (state !== "refused" || !renderedText) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  return {
    ...request,
    state,
    resultCode: persisted.resultCode,
    availability: "refused",
    renderedText,
    failureCategory: stored?.failureCategory ?? null,
    createdAt: stored?.createdAt ?? request.createdAt,
    completedAt: stored?.completedAt ?? request.completedAt,
    classification: { code: classified.code, message: renderedText, persisted: true },
  };
}

async function validatedFollowUp(ownerId: string, evidenceId: string): Promise<ValidatedFollowUp | null> {
  const context = await readMiaContext(ownerId, evidenceId);
  const exchange = context?.exchange;
  if (!exchange?.question || !exchange.answer || !exchange.exchangedAt) {
    return null;
  }
  if (
    isRefusalSentence(exchange.answer)
    || exchange.answer === unsupportedQuestionMessage
    || exchange.answer === ambiguousQuestionMessage
  ) {
    return null;
  }
  return { question: exchange.question, answer: exchange.answer };
}

export async function readMiaContext(ownerId: string, evidenceId: string): Promise<MiaContext | null> {
  noteSessionOwner(ownerId);
  let rows: ContextRow[];
  try {
    rows = (await database()`
      select id, summary, latest_question, latest_answer, latest_exchange_at
      from public.read_mia_evidence_context(${evidenceId}::uuid)
    `) as ContextRow[];
  } catch (error) {
    throw publish(error);
  }
  return mapContext(rows[0]);
}

async function openRequest(
  ownerId: string,
  evidenceId: string,
  requestType: "performance_summary" | "evidence_question",
  idempotencyKey: string,
  fingerprint: string,
  question: string | null,
): Promise<MiaRequestRecord> {
  let rows: OpenRow[];
  try {
    rows = (await database()`
      select request_id, state, result_code
      from public.open_mia_request(
        ${evidenceId}::uuid,
        ${requestType},
        ${idempotencyKey},
        ${fingerprint},
        ${question}
      )
    `) as OpenRow[];
  } catch (error) {
    throw publish(error);
  }

  const row = rows[0];
  const resultCode = text(row?.result_code);
  if (resultCode === "not_found") {
    throw new MiaServiceError("not_found", notFoundMessage);
  }
  if (resultCode === "fingerprint_mismatch") {
    throw new MiaServiceError("conflict", mismatchMessage);
  }
  const requestId = text(row?.request_id);
  const state = text(row?.state);
  const historical = resultCode === "closed" || resultCode === "closed_ineligible";
  if (!requestId || !state || !requestStates.has(state) || (
    resultCode !== "created"
    && resultCode !== "progressed"
    && resultCode !== "unchanged"
    && !historical
  )) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  const stored = await readOwnedRequest(ownerId, evidenceId, requestId);
  if (!stored || stored.requestType !== requestType) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  return {
    requestId,
    requestType,
    state: stored.state,
    resultCode: historical ? "unchanged" : resultCode,
    availability: stored.state === "refused" ? "refused" : "awaiting_provider",
    renderedText: stored.renderedText,
    failureCategory: stored.failureCategory,
    createdAt: stored.createdAt,
    completedAt: stored.completedAt,
    replacementEligible: resultCode === "closed",
  };
}

export async function beginSummaryReplacement(
  ownerId: string,
  evidence: MiaEvidenceIdentity,
): Promise<MiaRequestRecord> {
  assertVersions(evidence);
  const fingerprint = miaFingerprint({
    parserVersion: evidence.summary.parserVersion,
    calculationVersion: evidence.summary.calculationVersion,
    requestType: "performance_summary",
    evidenceId: evidence.id,
    question: null,
  });
  let rows: OpenRow[];
  try {
    rows = (await database()`
      select request_id, state, result_code
      from public.begin_summary_replacement(
        ${evidence.id}::uuid,
        ${newMiaIdempotencyKey()},
        ${fingerprint}
      )
    `) as OpenRow[];
  } catch (error) {
    throw publish(error);
  }
  const row = rows[0];
  const resultCode = text(row?.result_code);
  if (resultCode === "not_found" || resultCode === "owner_mismatch") {
    throw new MiaServiceError("not_found", notFoundMessage);
  }
  if (resultCode === "not_eligible") {
    throw new MiaServiceError("conflict", "A new summary attempt is not available.");
  }
  const requestId = text(row?.request_id);
  const state = text(row?.state);
  if (!requestId || !state || !requestStates.has(state) || (resultCode !== "created" && resultCode !== "attempt_open")) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  const stored = await readOwnedRequest(ownerId, evidence.id, requestId);
  if (!stored || stored.requestType !== "performance_summary") {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  return {
    requestId,
    requestType: "performance_summary",
    state: stored.state,
    resultCode: resultCode === "created" ? "created" : "unchanged",
    availability: stored.state === "refused" ? "refused" : "awaiting_provider",
    renderedText: stored.renderedText,
    failureCategory: stored.failureCategory,
    createdAt: stored.createdAt,
    completedAt: stored.completedAt,
    replacementEligible: false,
  };
}

export async function dispatchValidatedRequest<T extends MiaRequestRecord>(
  ownerId: string,
  evidence: MiaEvidenceIdentity,
  request: T,
  question: string | null,
): Promise<T> {
  if (request.state !== "validating" || request.availability === "refused") {
    return request;
  }
  let packet;
  let allowedReferences: FactReference[] | undefined;
  let modelQuestion = question;
  if (request.requestType === "evidence_question") {
    const selected = selectQuestionContext(evidence.id, evidence.summary, question ?? "");
    if (selected.status === "refused") {
      const persisted = await persistSelectionRefusal(ownerId, evidence.id, request.requestId, selected.code);
      const stored = await readOwnedRequest(ownerId, evidence.id, request.requestId);
      const renderedText = stored?.renderedText ?? persisted.renderedText;
      const state = stored?.state ?? persisted.state;
      if (state !== "refused" || !renderedText) {
        throw new MiaServiceError("unavailable", unavailableMessage);
      }
      return {
        ...request,
        state,
        resultCode: persisted.resultCode,
        availability: "refused",
        renderedText,
        failureCategory: null,
        completedAt: stored?.completedAt ?? request.completedAt,
      };
    }
    packet = selected.packet;
    allowedReferences = selected.references;
    modelQuestion = selected.question;
  } else {
    packet = buildEvidencePacket(evidence.id, evidence.summary);
  }
  const client = miaProviderClient();
  if (!client) {
    return request;
  }
  const followUp = request.requestType === "evidence_question"
    ? await validatedFollowUp(ownerId, evidence.id)
    : null;
  const body = miaModelRequest(packet, modelQuestion, followUp);
  if (!body) {
    const failed = await failBeforeDispatch(ownerId, evidence.id, request.requestId);
    if (failed === "failed" || failed === "unchanged") {
      return storedRequest(ownerId, evidence.id, {
        ...request,
        state: "failed",
        renderedText: null,
        failureCategory: inputLimitMessage,
      });
    }
    return request;
  }
  const claimed = await claimDispatch(ownerId, request.requestId);
  if (!claimed.authorized || !claimed.provider || !claimed.model) {
    return request;
  }
  if (claimed.provider !== MIA_PROVIDER || claimed.model !== MIA_MODEL) {
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: "failed",
      billing: "non_billable",
      usage: emptyUsage(),
      latencyMs: 0,
      renderedText: null,
      references: null,
      failureCategory: "unapproved_model",
      question: null,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  let result: ProviderResult;
  try {
    result = await client.respond({
      model: claimed.model,
      body,
      maxOutputTokens: MIA_MAX_OUTPUT_TOKENS,
      timeoutMs: MIA_TIMEOUT_MS,
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: timedOut ? "timed_out" : "failed",
      billing: "unknown",
      usage: emptyUsage(),
      latencyMs: null,
      renderedText: null,
      references: null,
      failureCategory: timedOut ? "provider_delivery_unknown_timeout" : "provider_delivery_unknown",
      question: null,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  if (result.transport && result.transport.outcome !== "accepted") {
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: result.transport.outcome === "timeout" ? "timed_out" : "failed",
      billing: "unknown",
      usage: emptyUsage(),
      latencyMs: result.latencyMs,
      renderedText: null,
      references: null,
      failureCategory: failureCategoryForTransport(result.transport),
      question: null,
      transport: result.transport,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  try {
    return await acceptProviderResult(ownerId, evidence, request, modelQuestion, result, allowedReferences);
  } catch {
    try {
      await recordDispatch(ownerId, evidence.id, request, unstoredResult(result));
    } catch {
      return request;
    }
    return storedRequest(ownerId, evidence.id, request);
  }
}

async function acceptProviderResult<T extends MiaRequestRecord>(
  ownerId: string,
  evidence: MiaEvidenceIdentity,
  request: T,
  question: string | null,
  result: ProviderResult,
  allowedReferences?: readonly FactReference[],
): Promise<T> {
  const usage = result.usage;
  const priced = usage.inputTokens !== null
    && usage.cachedInputTokens !== null
    && usage.outputTokens !== null
    && usage.otherBillableTokens === null;
  if (result.disposition !== "completed" && result.disposition !== "invalid") {
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: result.disposition === "refused" ? "refused" : "failed",
      billing: priced ? "reported" : "unknown",
      usage,
      latencyMs: result.latencyMs,
      renderedText: result.disposition === "refused" ? providerRefusalMessage : null,
      references: null,
      failureCategory: providerFailureCategory[result.disposition === "refused"
        ? "refusal"
        : result.disposition === "incomplete"
          ? "incomplete"
          : result.disposition === "failed"
            ? "failed"
            : "unverified"],
      question: null,
      transport: result.transport,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  if (!priced) {
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: "reconciliation_required",
      billing: "unknown",
      usage,
      latencyMs: result.latencyMs,
      renderedText: null,
      references: null,
      failureCategory: "unreconciled_billing",
      question: null,
      transport: result.transport,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  if (result.disposition === "invalid" || factualSubstance(result.output) === "invalid") {
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: "refused",
      billing: "reported",
      usage,
      latencyMs: result.latencyMs,
      renderedText: request.requestType === "performance_summary"
        ? summaryRejectionMessage(result.rejectionCode ?? "invalid_response_shape")
        : invalidEvidenceResponseMessage,
      references: null,
      failureCategory: request.requestType === "performance_summary"
        ? result.rejectionCode ?? "invalid_response_shape"
        : null,
      question: null,
      transport: result.transport,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  const answer = renderMiaAnswer({
    evidenceId: evidence.id,
    summary: evidence.summary,
    question: question ?? undefined,
    response: result.output,
    allowedReferences,
  });
  if (request.requestType === "performance_summary") {
    const assessed = assessPerformanceSummary({
      evidenceId: evidence.id,
      summary: evidence.summary,
      response: result.output,
    });
    await recordDispatch(ownerId, evidence.id, request, {
      outcome: assessed.ok ? "completed" : "refused",
      billing: "reported",
      usage,
      latencyMs: result.latencyMs,
      renderedText: assessed.ok ? JSON.stringify(assessed.document) : summaryRejectionMessage(assessed.code),
      references: assessed.ok ? assessed.references : null,
      failureCategory: assessed.ok ? null : assessed.code,
      question: null,
      transport: result.transport,
    });
    return storedRequest(ownerId, evidence.id, request);
  }
  const compared = allowedReferences?.length === 2
    ? authoritativeComparison({
      evidenceId: evidence.id,
      summary: evidence.summary,
      left: allowedReferences[0],
      right: allowedReferences[1],
    })
    : null;
  const composed = composeQuestionAnswer({
    answer,
    compared,
    metricId: allowedReferences?.[0]?.metricId ?? null,
    requireComparison: allowedReferences?.length === 2,
  });
  await recordDispatch(ownerId, evidence.id, request, {
    outcome: composed.completed ? "completed" : "refused",
    billing: "reported",
    usage,
    latencyMs: result.latencyMs,
    renderedText: composed.rendered,
    references: referenceList(result.output),
    failureCategory: null,
    question: composed.completed ? question : null,
    transport: result.transport,
  });
  return storedRequest(ownerId, evidence.id, request);
}

async function failBeforeDispatch(
  ownerId: string,
  evidenceId: string,
  requestId: string,
): Promise<string | null> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select result_code
    from public.fail_mia_request_before_dispatch(
      ${evidenceId}::uuid,
      ${requestId}::uuid
    )
  `) as { result_code?: unknown }[];
  return text(rows[0]?.result_code);
}

export type HarborExperimentApproval = {
  resultCode: "approved" | "already_approved" | "owner_mismatch" | "evidence_not_found" | "invalid_experiment";
  experimentId: string | null;
  status: string | null;
  dispatchCount: number | null;
};

export async function approveBoundedSummaryExperiment(
  ownerId: string,
  evidenceId: string,
): Promise<HarborExperimentApproval | { resultCode: "historical_evidence"; experimentId: null; status: null; dispatchCount: null }> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select result_code, experiment_id, status, dispatch_count
    from public.approve_bounded_summary_experiment(${evidenceId}::uuid)
  `) as {
    result_code?: unknown;
    experiment_id?: unknown;
    status?: unknown;
    dispatch_count?: unknown;
  }[];
  const resultCode = text(rows[0]?.result_code);
  if (
    resultCode !== "approved"
    && resultCode !== "already_approved"
    && resultCode !== "owner_mismatch"
    && resultCode !== "evidence_not_found"
    && resultCode !== "invalid_experiment"
    && resultCode !== "historical_evidence"
  ) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  if (resultCode === "historical_evidence") {
    return { resultCode, experimentId: null, status: null, dispatchCount: null };
  }
  return {
    resultCode,
    experimentId: text(rows[0]?.experiment_id),
    status: text(rows[0]?.status),
    dispatchCount: integerValue(rows[0]?.dispatch_count),
  };
}

export type QuestionApproval = {
  resultCode: "approved" | "already_approved" | "owner_mismatch" | "evidence_not_found" | "invalid_experiment" | "historical_evidence" | "not_found" | "not_eligible" | "consumed" | "approval_in_use";
  experimentId: string | null;
  status: string | null;
  dispatchCount: number | null;
  question: string | null;
};

export type QuestionAttemptView = {
  requestId: string;
  question: string;
  state: string;
  providerRequestId: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  actualCost: string | null;
  dispatchCount: number | null;
  maxDispatches: number | null;
  maxUsd: string | null;
  experimentStatus: string | null;
};

export async function approveQuestionRequest(
  ownerId: string,
  requestId: string,
): Promise<QuestionApproval> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select result_code, experiment_id, status, dispatch_count, question_text
    from public.approve_question_request(${requestId}::uuid)
  `) as {
    result_code?: unknown;
    experiment_id?: unknown;
    status?: unknown;
    dispatch_count?: unknown;
    question_text?: unknown;
  }[];
  const resultCode = text(rows[0]?.result_code);
  const known = new Set([
    "approved",
    "already_approved",
    "owner_mismatch",
    "evidence_not_found",
    "invalid_experiment",
    "historical_evidence",
    "not_found",
    "not_eligible",
    "consumed",
    "approval_in_use",
  ]);
  if (!resultCode || !known.has(resultCode)) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  return {
    resultCode: resultCode as QuestionApproval["resultCode"],
    experimentId: text(rows[0]?.experiment_id),
    status: text(rows[0]?.status),
    dispatchCount: integerValue(rows[0]?.dispatch_count),
    question: text(rows[0]?.question_text),
  };
}

export async function readOwnedQuestionRequest(
  ownerId: string,
  evidenceId: string,
  requestId: string,
): Promise<{ requestId: string; question: string; state: string } | null> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select request_id, question_text, state
    from public.read_owned_question_request(${evidenceId}::uuid, ${requestId}::uuid)
  `) as { request_id?: unknown; question_text?: unknown; state?: unknown }[];
  const question = text(rows[0]?.question_text);
  const state = text(rows[0]?.state);
  const id = text(rows[0]?.request_id);
  if (!question || !state || !id) {
    return null;
  }
  return { requestId: id, question, state };
}

export async function readLatestQuestionAttempt(
  ownerId: string,
  evidenceId: string,
): Promise<QuestionAttemptView | null> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select request_id, question_text, state, provider_request_id, input_tokens, output_tokens,
      actual_cost, dispatch_count, max_dispatches, max_usd, experiment_status
    from public.read_latest_question_attempt(${evidenceId}::uuid)
  `) as {
    request_id?: unknown;
    question_text?: unknown;
    state?: unknown;
    provider_request_id?: unknown;
    input_tokens?: unknown;
    output_tokens?: unknown;
    actual_cost?: unknown;
    dispatch_count?: unknown;
    max_dispatches?: unknown;
    max_usd?: unknown;
    experiment_status?: unknown;
  }[];
  const requestId = text(rows[0]?.request_id);
  const question = text(rows[0]?.question_text);
  const state = text(rows[0]?.state);
  if (!requestId || !question || !state) {
    return null;
  }
  return {
    requestId,
    question,
    state,
    providerRequestId: text(rows[0]?.provider_request_id),
    inputTokens: integerValue(rows[0]?.input_tokens),
    outputTokens: integerValue(rows[0]?.output_tokens),
    actualCost: text(rows[0]?.actual_cost),
    dispatchCount: integerValue(rows[0]?.dispatch_count),
    maxDispatches: integerValue(rows[0]?.max_dispatches),
    maxUsd: text(rows[0]?.max_usd),
    experimentStatus: text(rows[0]?.experiment_status),
  };
}

export async function approveBoundedQuestionExperiment(
  ownerId: string,
  evidenceId: string,
): Promise<HarborExperimentApproval | { resultCode: "historical_evidence"; experimentId: null; status: null; dispatchCount: null }> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select result_code, experiment_id, status, dispatch_count
    from public.approve_bounded_question_experiment(${evidenceId}::uuid)
  `) as {
    result_code?: unknown;
    experiment_id?: unknown;
    status?: unknown;
    dispatch_count?: unknown;
  }[];
  const resultCode = text(rows[0]?.result_code);
  if (
    resultCode !== "approved"
    && resultCode !== "already_approved"
    && resultCode !== "owner_mismatch"
    && resultCode !== "evidence_not_found"
    && resultCode !== "invalid_experiment"
    && resultCode !== "historical_evidence"
  ) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  if (resultCode === "historical_evidence") {
    return { resultCode, experimentId: null, status: null, dispatchCount: null };
  }
  return {
    resultCode,
    experimentId: text(rows[0]?.experiment_id),
    status: text(rows[0]?.status),
    dispatchCount: integerValue(rows[0]?.dispatch_count),
  };
}

export async function approveHarborExperiment(ownerId: string): Promise<HarborExperimentApproval> {
  noteSessionOwner(ownerId);
  if (ownerId !== HARBOR_EXPERIMENT_OWNER_ID) {
    return { resultCode: "owner_mismatch", experimentId: null, status: null, dispatchCount: null };
  }
  const rows = (await database()`
    select result_code, experiment_id, status, dispatch_count
    from public.approve_harbor_experiment()
  `) as {
    result_code?: unknown;
    experiment_id?: unknown;
    status?: unknown;
    dispatch_count?: unknown;
  }[];
  const resultCode = text(rows[0]?.result_code);
  if (
    resultCode !== "approved"
    && resultCode !== "already_approved"
    && resultCode !== "owner_mismatch"
    && resultCode !== "evidence_not_found"
    && resultCode !== "invalid_experiment"
  ) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  return {
    resultCode,
    experimentId: text(rows[0]?.experiment_id),
    status: text(rows[0]?.status),
    dispatchCount: integerValue(rows[0]?.dispatch_count),
  };
}

async function claimDispatch(ownerId: string, requestId: string): Promise<{
  authorized: boolean;
  provider: string | null;
  model: string | null;
}> {
  noteSessionOwner(ownerId);
  const rows = (await database()`
    select authorized, provider, model
    from public.authorize_experiment_dispatch(${requestId}::uuid)
  `) as { authorized?: unknown; provider?: unknown; model?: unknown }[];
  return {
    authorized: rows[0]?.authorized === true,
    provider: text(rows[0]?.provider),
    model: text(rows[0]?.model),
  };
}

async function recordDispatch(
  ownerId: string,
  evidenceId: string,
  request: MiaRequestRecord,
  input: {
    outcome: "completed" | "refused" | "failed" | "timed_out" | "reconciliation_required";
    billing: "reported" | "non_billable" | "unknown";
    usage: ProviderResult["usage"];
    latencyMs: number | null;
    renderedText: string | null;
    references: unknown[] | null;
    failureCategory: string | null;
    question: string | null;
    transport?: ProviderTransport;
  },
): Promise<void> {
  noteSessionOwner(ownerId);
  const canonicalQuestion = input.question ? canonicalizeMiaQuestion(input.question) : null;
  const exchangeQuestion = canonicalQuestion && input.renderedText ? canonicalQuestion : null;
  const exchangeAnswer = exchangeQuestion ? input.renderedText : null;
  const transport = input.transport;
  await database()`
    select usage_updated
    from public.record_mia_attempt_outcome(
      ${request.requestId}::uuid,
      ${1}::integer,
      ${input.outcome},
      ${input.billing},
      ${input.usage.inputTokens}::integer,
      ${input.usage.outputTokens}::integer,
      ${input.usage.otherBillableTokens}::integer,
      ${null}::numeric,
      ${input.billing === "reported" ? 0 : null}::numeric,
      ${input.latencyMs}::integer,
      ${input.renderedText},
      ${validatedReferences(input.references)},
      ${input.failureCategory},
      ${exchangeQuestion},
      ${exchangeAnswer},
      ${input.usage.cachedInputTokens}::integer,
      ${transport?.outcome ?? null},
      ${transport?.httpResponseReceived ?? null}::boolean,
      ${transport?.httpStatus ?? null}::integer,
      ${transport?.providerRequestId ?? null},
      ${usageFieldsValidated(input.usage)}::boolean
    )
  `;
}

async function storedRequest<T extends MiaRequestRecord>(
  ownerId: string,
  evidenceId: string,
  request: T,
): Promise<T> {
  const stored = await readOwnedRequest(ownerId, evidenceId, request.requestId);
  if (!stored) {
    return request;
  }
  return {
    ...request,
    state: stored.state,
    availability: stored.state === "refused" ? "refused" : request.availability,
    renderedText: stored.renderedText,
    failureCategory: stored.failureCategory,
    completedAt: stored.completedAt,
  };
}

export function unstoredResult(result: ProviderResult): {
  outcome: "failed";
  billing: "reported" | "unknown";
  usage: ProviderResult["usage"];
  latencyMs: number | null;
  renderedText: null;
  references: null;
  failureCategory: "result_not_stored";
  question: null;
  transport?: ProviderResult["transport"];
} {
  return {
    outcome: "failed",
    billing: usageFieldsValidated(result.usage) ? "reported" : "unknown",
    usage: result.usage,
    latencyMs: result.latencyMs,
    renderedText: null,
    references: null,
    failureCategory: "result_not_stored",
    question: null,
    transport: result.transport,
  };
}

export function validatedReferences(references: unknown[] | null): unknown[] | null {
  return references;
}

function emptyUsage(): ProviderResult["usage"] {
  return {
    inputTokens: null,
    cachedInputTokens: null,
    outputTokens: null,
    otherBillableTokens: null,
  };
}

function referenceList(output: unknown): unknown[] {
  if (!output || typeof output !== "object" || Array.isArray(output)) {
    return [];
  }
  const facts = (output as { facts?: unknown }).facts;
  if (!Array.isArray(facts)) {
    return [];
  }
  return facts.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return [];
    }
    const record = item as Record<string, unknown>;
    return [{
      metricId: record.metricId,
      dimension: record.dimension,
      dimensionValue: record.dimensionValue,
      period: record.period,
      unit: record.unit,
      evidenceId: record.evidenceId,
    }];
  });
}

async function persistSelectionRefusal(
  ownerId: string,
  evidenceId: string,
  requestId: string,
  code: SelectionRefusalCode,
): Promise<{ state: string; resultCode: "refused" | "unchanged"; renderedText: string }> {
  const first = await selectionRefusalAttempt(ownerId, evidenceId, requestId, code);
  if (first !== "ambiguous") {
    return first;
  }
  const second = await selectionRefusalAttempt(ownerId, evidenceId, requestId, code);
  if (second !== "ambiguous") {
    return second;
  }
  const stored = await readOwnedRequest(ownerId, evidenceId, requestId).catch(() => null);
  if (stored?.state === "refused" && stored.renderedText) {
    return { state: stored.state, resultCode: "unchanged", renderedText: stored.renderedText };
  }
  throw new MiaServiceError("unavailable", unavailableMessage);
}

async function selectionRefusalAttempt(
  ownerId: string,
  evidenceId: string,
  requestId: string,
  code: SelectionRefusalCode,
): Promise<{ state: string; resultCode: "refused" | "unchanged"; renderedText: string } | "ambiguous"> {
  noteSessionOwner(ownerId);
  let rows: RefusalRow[];
  try {
    rows = (await database()`
      select request_id, state, result_code, rendered_text
      from public.refuse_mia_selection(
        ${evidenceId}::uuid,
        ${requestId}::uuid,
        ${code}
      )
    `) as RefusalRow[];
  } catch (error) {
    if (error instanceof MiaServiceError && error.kind !== "unavailable") {
      throw error;
    }
    return "ambiguous";
  }

  const resultCode = text(rows[0]?.result_code);
  if (resultCode === "not_found") {
    throw new MiaServiceError("not_found", notFoundMessage);
  }
  const renderedText = text(rows[0]?.rendered_text);
  const state = text(rows[0]?.state);
  if ((resultCode === "refused" || resultCode === "unchanged") && state === "refused" && renderedText) {
    return { state, resultCode, renderedText };
  }
  throw new MiaServiceError("unavailable", unavailableMessage);
}

async function persistValidatedRefusal(
  ownerId: string,
  evidenceId: string,
  requestId: string,
  code: MiaRefusalCode,
): Promise<{ state: string; resultCode: "refused" | "unchanged"; renderedText: string }> {
  const first = await refusalAttempt(ownerId, evidenceId, requestId, code);
  if (first !== "ambiguous") {
    return first;
  }
  const second = await refusalAttempt(ownerId, evidenceId, requestId, code);
  if (second !== "ambiguous") {
    return second;
  }
  const stored = await readOwnedRequest(ownerId, evidenceId, requestId).catch(() => null);
  if (stored?.state === "refused" && stored.renderedText) {
    return { state: stored.state, resultCode: "unchanged", renderedText: stored.renderedText };
  }
  throw new MiaServiceError("unavailable", unavailableMessage);
}

async function refusalAttempt(
  ownerId: string,
  evidenceId: string,
  requestId: string,
  code: MiaRefusalCode,
): Promise<{ state: string; resultCode: "refused" | "unchanged"; renderedText: string } | "ambiguous"> {
  noteSessionOwner(ownerId);
  let rows: RefusalRow[];
  try {
    rows = (await database()`
      select request_id, state, result_code, rendered_text
      from public.refuse_validated_mia_question(
        ${evidenceId}::uuid,
        ${requestId}::uuid,
        ${code}
      )
    `) as RefusalRow[];
  } catch (error) {
    if (error instanceof MiaServiceError && error.kind !== "unavailable") {
      throw error;
    }
    return "ambiguous";
  }

  const resultCode = text(rows[0]?.result_code);
  if (resultCode === "not_found") {
    throw new MiaServiceError("not_found", notFoundMessage);
  }
  const renderedText = text(rows[0]?.rendered_text);
  const state = text(rows[0]?.state);
  if ((resultCode === "refused" || resultCode === "unchanged") && state === "refused" && renderedText) {
    return { state, resultCode, renderedText };
  }
  throw new MiaServiceError("unavailable", unavailableMessage);
}

async function readOwnedRequest(
  ownerId: string,
  evidenceId: string,
  requestId: string,
): Promise<{
  requestType: MiaRequestRecord["requestType"];
  state: string;
  renderedText: string | null;
  failureCategory: string | null;
  createdAt: string | null;
  completedAt: string | null;
} | null> {
  noteSessionOwner(ownerId);
  let rows: ReadRow[];
  try {
    rows = (await database()`
      select request_id, request_type, state, rendered_text, failure_category, created_at, completed_at
      from public.read_mia_request(${evidenceId}::uuid, ${requestId}::uuid)
    `) as ReadRow[];
  } catch (error) {
    throw publish(error);
  }
  const row = rows[0];
  const id = text(row?.request_id);
  const requestType = text(row?.request_type);
  const state = text(row?.state);
  if (!row || id !== requestId || (requestType !== "performance_summary" && requestType !== "evidence_question") || !state || !requestStates.has(state)) {
    return null;
  }
  return {
    requestType,
    state,
    renderedText: nullableText(row.rendered_text),
    failureCategory: nullableText(row.failure_category),
    createdAt: timestamp(row.created_at),
    completedAt: timestamp(row.completed_at),
  };
}

function noteSessionOwner(ownerId: string): void {
  if (!UUID.test(ownerId)) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
}

function assertVersions(evidence: MiaEvidenceIdentity): void {
  if (
    evidence.summary.parserVersion !== evidence.parserVersion
    || evidence.summary.calculationVersion !== evidence.calculationVersion
  ) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
}

function mapContext(row: ContextRow | undefined): MiaContext | null {
  const evidenceId = text(row?.id);
  if (!row || !evidenceId || !row.summary || typeof row.summary !== "object" || Array.isArray(row.summary)) {
    return null;
  }
  const summary = { ...(row.summary as EvidenceSummary & { sourceText?: unknown }) };
  delete summary.sourceText;
  const parserVersion = text(summary.parserVersion);
  const calculationVersion = text(summary.calculationVersion);
  if (!parserVersion || !calculationVersion) {
    return null;
  }
  return {
    evidenceId,
    parserVersion,
    calculationVersion,
    summary,
    exchange: {
      question: nullableText(row.latest_question),
      answer: nullableText(row.latest_answer),
      exchangedAt: timestamp(row.latest_exchange_at),
    },
  };
}

export type ReservationReconciliation = {
  alreadyRecorded: boolean;
  phpReserved: string;
  usdReserved: string;
  phpSpent: string;
  usdSpent: string;
};

export type EligibleReservation = {
  requestId: string;
  billingStatus: "unknown";
  phpAmount: string;
  usdAmount: string;
};

export async function listEligibleUnknownReservations(ownerId: string): Promise<EligibleReservation[]> {
  if (!UUID.test(ownerId)) {
    throw new MiaServiceError("unavailable", unavailableMessage);
  }
  let rows: {
    request_id?: unknown;
    attempt_number?: unknown;
    billing_status?: unknown;
    php_amount?: unknown;
    usd_amount?: unknown;
  }[];
  try {
    rows = (await database()`
      select request_id, attempt_number, billing_status, php_amount, usd_amount
      from public.list_eligible_mia_reservations()
    `) as typeof rows;
  } catch (error) {
    throw publish(error);
  }
  return rows.map((row) => {
    const requestId = text(row.request_id);
    const phpAmount = decimalText(row.php_amount);
    const usdAmount = decimalText(row.usd_amount);
    if (
      !requestId
      || !UUID.test(requestId)
      || row.attempt_number !== 1
      || row.billing_status !== "unknown"
      || !phpAmount
      || !usdAmount
    ) {
      throw new MiaServiceError("unavailable", unavailableMessage);
    }
    return {
      requestId: requestId.toLowerCase(),
      billingStatus: "unknown" as const,
      phpAmount: canonicalDecimalText(phpAmount),
      usdAmount: canonicalDecimalText(usdAmount),
    };
  });
}

export function interpretReservationRelease(row: unknown): ReservationReconciliation | null {
  if (row === null || typeof row !== "object" || Array.isArray(row)) {
    return null;
  }
  const record = row as Record<string, unknown>;
  if (record.reconciled !== true || typeof record.already_recorded !== "boolean") {
    return null;
  }
  const phpReserved = reservationBalanceText(record.php_reserved);
  const usdReserved = reservationBalanceText(record.usd_reserved);
  const phpSpent = reservationBalanceText(record.php_spent);
  const usdSpent = reservationBalanceText(record.usd_spent);
  if (phpReserved === null || usdReserved === null || phpSpent === null || usdSpent === null) {
    return null;
  }
  return {
    alreadyRecorded: record.already_recorded,
    phpReserved,
    usdReserved,
    phpSpent,
    usdSpent,
  };
}

export async function reconcileUnknownReservation(
  ownerId: string,
  requestId: string,
  phpAmount: string,
  usdAmount: string,
): Promise<ReservationReconciliation> {
  noteSessionOwner(ownerId);
  let rows: unknown;
  let outcomeUnknown = false;
  try {
    rows = await database()`
      select reconciled, already_recorded, php_reserved, usd_reserved, php_spent, usd_spent
      from public.reconcile_unknown_reservation(
        ${requestId}::uuid,
        ${phpAmount},
        ${usdAmount},
        ${reservationReleaseReason}
      )
    `;
  } catch (error) {
    if (isReservationRejection(error)) {
      throw reconcileFailure(error);
    }
    outcomeUnknown = true;
  }
  const interpreted = outcomeUnknown ? null : interpretReservationRelease(oneReleaseRow(rows));
  if (interpreted) {
    return interpreted;
  }
  throw await releaseReadback(ownerId, requestId);
}

function oneReleaseRow(rows: unknown): unknown {
  return Array.isArray(rows) && rows.length === 1 ? rows[0] : undefined;
}

function isReservationRejection(error: unknown): boolean {
  const code = postgresCode(error);
  return code === "P0002" || code === "22023" || code === "23514" || code === "42501" || code === "28000";
}

function postgresCode(error: unknown): string {
  if (error instanceof MiaServiceError) {
    return "";
  }
  return error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : "";
}

async function releaseReadback(ownerId: string, requestId: string): Promise<Error> {
  try {
    const eligible = await listEligibleUnknownReservations(ownerId);
    const stillHeld = eligible.some((row) => row.requestId === requestId.toLowerCase());
    if (stillHeld) {
      return new MiaServiceError("invalid", reservationUnchangedMessage);
    }
  } catch (error) {
    if (error instanceof MiaServiceError && (error.kind === "invalid" || error.kind === "unconfirmed")) {
      return error;
    }
  }
  return new MiaServiceError("unconfirmed", reservationUnconfirmedMessage);
}

function reconcileFailure(error: unknown): Error {
  if (error instanceof MiaServiceError) {
    return error;
  }
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : "";
  if (code === "P0002") {
    return new MiaServiceError("not_found", reservationNotFoundMessage);
  }
  if (code === "22023") {
    return new MiaServiceError("invalid", reservationRejectedMessage);
  }
  return new MiaServiceError("unavailable", unavailableMessage);
}

const decimalPattern = /^(?:0|[1-9]\d*)(?:\.\d+)?$/;

function decimalText(value: unknown): string | null {
  return typeof value === "string" && decimalPattern.test(value) ? value : null;
}

function reservationBalanceText(value: unknown): string | null {
  if (typeof value === "string") {
    return decimalPattern.test(value) ? canonicalDecimalText(value) : null;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || Object.is(value, -0)) {
    return null;
  }
  if (Object.is(value, 0)) {
    return "0";
  }
  const rendered = Number.isSafeInteger(value) ? String(value) : value.toString();
  if (!decimalPattern.test(rendered) || Number(rendered) !== value) {
    return null;
  }
  return canonicalDecimalText(rendered);
}

export function sameDecimalAmount(left: string, right: string): boolean {
  return canonicalDecimalText(left) === canonicalDecimalText(right);
}

export function canonicalDecimalText(value: string): string {
  const point = value.indexOf(".");
  if (point === -1) {
    return value;
  }
  const fraction = value.slice(point + 1).replace(/0+$/, "");
  return fraction.length === 0 ? value.slice(0, point) : `${value.slice(0, point)}.${fraction}`;
}

function database(): Sql {
  try {
    return openDatabase();
  } catch (error) {
    throw publish(error);
  }
}

function publish(error: unknown): Error {
  if (error instanceof MiaServiceError) {
    return error;
  }
  return new MiaServiceError("unavailable", unavailableMessage);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function integerValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }
  if (typeof value === "string" && /^(0|[1-9]\d*)$/.test(value)) {
    return Number(value);
  }
  return null;
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function timestamp(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  return typeof value === "string" && value.length > 0 ? value : null;
}
