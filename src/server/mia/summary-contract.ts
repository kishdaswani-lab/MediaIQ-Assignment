export const summaryDimensions = ["file", "channel", "campaign"] as const;
export const summaryMetrics = ["spend", "clicks", "conversions"] as const;

export type SummaryDimension = (typeof summaryDimensions)[number];
export type SummaryMetricId = (typeof summaryMetrics)[number];

export type SummarySelection = {
  dimension: SummaryDimension;
  metricId: SummaryMetricId;
};

export const summaryRejectionCodes = [
  "invalid_response_shape",
  "missing_required_field",
  "invalid_field_length",
  "invalid_field_type",
  "missing_evidence_coverage",
  "unsupported_claim",
  "contradictory_comparison",
] as const;

export type SummaryRejectionCode = (typeof summaryRejectionCodes)[number];

const selectionKeys = ["dimension", "metricId"] as const;

export function summarySelectionShape(value: unknown):
  | { ok: true; selection: SummarySelection }
  | { ok: false; code: SummaryRejectionCode } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, code: "invalid_response_shape" };
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.some((key) => key !== "dimension" && key !== "metricId")) {
    return { ok: false, code: "invalid_response_shape" };
  }
  if (selectionKeys.some((key) => !Object.hasOwn(record, key))) {
    return { ok: false, code: "missing_required_field" };
  }
  if (typeof record.dimension !== "string" || typeof record.metricId !== "string") {
    return { ok: false, code: "invalid_field_type" };
  }
  if (record.dimension.trim() !== record.dimension || record.metricId.trim() !== record.metricId) {
    return { ok: false, code: "invalid_field_length" };
  }
  if (record.dimension.length === 0 || record.metricId.length === 0) {
    return { ok: false, code: "invalid_field_length" };
  }
  if (!isSummaryDimension(record.dimension) || !isSummaryMetricId(record.metricId)) {
    return { ok: false, code: "unsupported_claim" };
  }
  return {
    ok: true,
    selection: { dimension: record.dimension, metricId: record.metricId },
  };
}

function isSummaryDimension(value: string): value is SummaryDimension {
  return (summaryDimensions as readonly string[]).includes(value);
}

function isSummaryMetricId(value: string): value is SummaryMetricId {
  return (summaryMetrics as readonly string[]).includes(value);
}
