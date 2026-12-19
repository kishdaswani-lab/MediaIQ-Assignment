import assert from "node:assert/strict";
import fs from "node:fs";
import { afterEach, describe, it } from "node:test";
import {
  classifyThrottleError,
  logRateLimitDenial,
  rateLimitDenialReasons,
  rateLimitPepperConfigured,
} from "./rate-limit-diagnostics.ts";

const auditSource = fs.readFileSync(new URL("./audit.ts", import.meta.url), "utf8");
const originalError = console.error;
const logLines: string[] = [];

afterEach(() => {
  console.error = originalError;
  logLines.length = 0;
});

function captureErrors(): void {
  console.error = (...parts: unknown[]) => {
    logLines.push(parts.map(String).join(" "));
  };
}

describe("rate-limit diagnostics", () => {
  it("treats a missing or blank pepper as unconfigured", () => {
    assert.equal(rateLimitPepperConfigured(undefined), false);
    assert.equal(rateLimitPepperConfigured(""), false);
    assert.equal(rateLimitPepperConfigured("   "), false);
    assert.equal(rateLimitPepperConfigured("pepper-value"), true);
  });

  it("classifies a missing writer URL as a database connection failure", () => {
    assert.equal(
      classifyThrottleError(new Error("security writer is not configured")),
      "security_database_unavailable",
    );
  });

  it("classifies network and database authentication errors as connection failures", () => {
    for (const code of ["ECONNREFUSED", "CONNECT_TIMEOUT", "28P01", "ENOTFOUND"]) {
      assert.equal(
        classifyThrottleError(Object.assign(new Error("connect failed"), { code })),
        "security_database_unavailable",
      );
    }
  });

  it("classifies SQL function errors as throttle function failures", () => {
    assert.equal(
      classifyThrottleError(Object.assign(new Error("function missing"), { code: "42883" })),
      "throttle_function_failed",
    );
    assert.equal(
      classifyThrottleError(Object.assign(new Error("permission denied"), { code: "42501" })),
      "throttle_function_failed",
    );
    assert.equal(classifyThrottleError(new Error("query failed")), "throttle_function_failed");
  });

  it("logs only the denial reason and a safe action name", () => {
    captureErrors();

    for (const reason of rateLimitDenialReasons) {
      logRateLimitDenial(reason, "login");
    }
    logRateLimitDenial("rate_limited", "recovery");
    logRateLimitDenial("missing_client_ip", "login; drop table");

    assert.deepEqual(logLines, [
      "auth_rate_limit_denied reason=missing_client_ip action=login",
      "auth_rate_limit_denied reason=missing_rate_limit_pepper action=login",
      "auth_rate_limit_denied reason=security_database_unavailable action=login",
      "auth_rate_limit_denied reason=throttle_function_failed action=login",
      "auth_rate_limit_denied reason=rate_limited action=login",
      "auth_rate_limit_denied reason=rate_limited action=recovery",
      "auth_rate_limit_denied reason=missing_client_ip action=unknown",
    ]);

    const joined = logLines.join("\n");
    assert.equal(joined.includes("@"), false);
    assert.equal(joined.includes("postgres://"), false);
    assert.equal(joined.includes("203.0.113."), false);
    assert.equal(joined.includes("MEDIAIQ_"), false);
  });

  it("keeps consumeSecurityAttempt fail-closed and logs each diagnostic path", () => {
    assert.match(auditSource, /denyAttempt\("missing_client_ip", action\)/);
    assert.match(auditSource, /denyAttempt\("missing_rate_limit_pepper", action\)/);
    assert.match(auditSource, /denyAttempt\("throttle_function_failed", action\)/);
    assert.match(auditSource, /logRateLimitDenial\("rate_limited", action\)/);
    assert.match(auditSource, /denyAttempt\(classifyThrottleError\(error\), action\)/);
    assert.match(auditSource, /return \{ allowed: false, retryAfterSeconds: 60 \}/);
    assert.equal(auditSource.includes("allowed: true"), false);
    assert.equal(auditSource.includes("console.error(ip"), false);
    assert.equal(auditSource.includes("console.error(email"), false);
    assert.equal(auditSource.includes("MEDIAIQ_SECURITY_DATABASE_URL"), false);
  });
});
