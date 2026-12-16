export const SUMMARY_READING_MIN_LENGTH = 12;
export const SUMMARY_READING_MAX_LENGTH = 240;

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

export function summaryReadingShape(value: unknown):
  | { ok: true; reading: string }
  | { ok: false; code: SummaryRejectionCode } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, code: "invalid_response_shape" };
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.some((key) => key !== "reading")) {
    return { ok: false, code: "invalid_response_shape" };
  }
  if (!Object.hasOwn(record, "reading")) {
    return { ok: false, code: "missing_required_field" };
  }
  if (typeof record.reading !== "string") {
    return { ok: false, code: "invalid_field_type" };
  }
  if (record.reading.length < SUMMARY_READING_MIN_LENGTH || record.reading.length > SUMMARY_READING_MAX_LENGTH) {
    return { ok: false, code: "invalid_field_length" };
  }
  return { ok: true, reading: record.reading };
}
