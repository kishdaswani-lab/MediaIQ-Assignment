export const rateLimitDenialReasons = [
  "missing_client_ip",
  "missing_rate_limit_pepper",
  "security_database_unavailable",
  "throttle_function_failed",
  "rate_limited",
] as const;

export type RateLimitDenialReason = (typeof rateLimitDenialReasons)[number];

const databaseUnavailableCodes = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "ECONNRESET",
  "EAI_AGAIN",
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "57P01",
  "57P03",
  "28P01",
  "28000",
  "3D000",
]);

export function rateLimitPepperConfigured(pepper: string | undefined): boolean {
  return typeof pepper === "string" && pepper.trim() !== "";
}

export function classifyThrottleError(
  error: unknown,
): "security_database_unavailable" | "throttle_function_failed" {
  if (error instanceof Error && error.message === "security writer is not configured") {
    return "security_database_unavailable";
  }

  const code = errorCode(error);
  if (code !== null && databaseUnavailableCodes.has(code)) {
    return "security_database_unavailable";
  }

  return "throttle_function_failed";
}

export function logRateLimitDenial(reason: RateLimitDenialReason, action: string): void {
  const safeAction = /^[a-z_]+$/.test(action) ? action : "unknown";
  console.error(`auth_rate_limit_denied reason=${reason} action=${safeAction}`);
}

function errorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return null;
  }

  return typeof error.code === "string" || typeof error.code === "number"
    ? String(error.code)
    : null;
}
