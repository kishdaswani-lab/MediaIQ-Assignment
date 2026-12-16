import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { explainMiaFailure } from "@/components/evidence/performance-panels";
import { classifyTransportFailure, executeProviderRequest } from "./provider";

function coded(code: string): Error {
  const error = new TypeError("fetch failed");
  return Object.assign(error, { cause: { code } });
}

describe("transport delivery classification", () => {
  it("treats a generic fetch throw as possibly sent and keeps the message private", () => {
    const classified = classifyTransportFailure(new TypeError("fetch failed"));
    assert.equal(classified.delivery, "possibly_sent");
    assert.equal(classified.stage, "unknown");
    assert.equal(classified.failureCategory, "provider_delivery_unknown");
    assert.equal(classified.connectionEstablished, null);
    assert.equal(JSON.stringify(classified).includes("fetch failed"), false);
    const shown = explainMiaFailure(classified.failureCategory);
    assert.match(shown, /could not confirm whether the provider received/);
    assert.equal(shown.includes("dns"), false);
    assert.equal(shown.includes("unknown"), false);
  });

  it("classifies failures before transmission as not sent", () => {
    assert.equal(classifyTransportFailure(coded("ENOTFOUND")).stage, "dns");
    assert.equal(classifyTransportFailure(coded("ENOTFOUND")).delivery, "not_sent");
    assert.equal(classifyTransportFailure(coded("ECONNREFUSED")).stage, "connection_refused");
    assert.equal(classifyTransportFailure(coded("UND_ERR_CONNECT_TIMEOUT")).stage, "connection_timeout");
    assert.equal(classifyTransportFailure(coded("CERT_HAS_EXPIRED")).stage, "tls");
    assert.equal(classifyTransportFailure(coded("CERT_HAS_EXPIRED")).failureCategory, "provider_not_sent_tls_expired");
    assert.equal(classifyTransportFailure(coded("CERT_HAS_EXPIRED")).requestTransmissionStarted, false);
    assert.equal(classifyTransportFailure(coded("ERR_TLS_CERT_ALTNAME_INVALID")).failureCategory, "provider_not_sent_tls_hostname");
    assert.equal(classifyTransportFailure(coded("UNABLE_TO_VERIFY_LEAF_SIGNATURE")).failureCategory, "provider_not_sent_tls_trust");
    assert.equal(classifyTransportFailure(coded("DEPTH_ZERO_SELF_SIGNED_CERT")).failureCategory, "provider_not_sent_tls_trust");
    assert.equal(classifyTransportFailure(coded("ERR_TLS_HANDSHAKE_TIMEOUT")).failureCategory, "provider_not_sent_tls_handshake");
    assert.equal(classifyTransportFailure(coded("ERR_SSL_UNSUPPORTED_PROTOCOL")).failureCategory, "provider_not_sent_tls_protocol");
    assert.equal(classifyTransportFailure(coded("WRONG_VERSION_NUMBER")).failureCategory, "provider_not_sent_tls_protocol");
    assert.equal(classifyTransportFailure(coded("ERR_TLS_PROXY_CERT")).failureCategory, "provider_not_sent_tls_proxy");
    assert.equal(classifyTransportFailure(coded("ERR_TLS_UNKNOWN_ALERT")).failureCategory, "provider_not_sent_tls");
    for (const code of [
      "CERT_HAS_EXPIRED",
      "ERR_TLS_CERT_ALTNAME_INVALID",
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "ERR_TLS_HANDSHAKE_TIMEOUT",
      "ERR_SSL_UNSUPPORTED_PROTOCOL",
      "ERR_TLS_PROXY_CERT",
      "ERR_TLS_UNKNOWN_ALERT",
    ]) {
      const classified = classifyTransportFailure(coded(code));
      assert.equal(classified.delivery, "not_sent");
      assert.equal(classified.stage, "tls");
      assert.equal(classified.requestTransmissionStarted, false);
      assert.equal(classified.requestTransmissionCompleted, false);
    }
    for (const code of ["ENOTFOUND", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT", "CERT_HAS_EXPIRED"]) {
      const shown = explainMiaFailure(classifyTransportFailure(coded(code)).failureCategory);
      assert.match(shown, /did not send this question/);
      assert.equal(shown.includes(code), false);
    }
  });

  it("keeps the trust family distinct from expiry, hostname, protocol, and ambiguous network errors", () => {
    for (const code of [
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "DEPTH_ZERO_SELF_SIGNED_CERT",
      "SELF_SIGNED_CERT_IN_CHAIN",
      "CERT_SIGNATURE_FAILURE",
      "UNABLE_TO_GET_ISSUER_CERT",
      "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
    ]) {
      const classified = classifyTransportFailure(coded(code));
      assert.equal(classified.failureCategory, "provider_not_sent_tls_trust");
      assert.equal(classified.delivery, "not_sent");
      assert.equal(classified.stage, "tls");
      assert.equal(classified.requestTransmissionStarted, false);
      assert.equal(classified.diagnostic.causeCode, code);
      assert.equal(explainMiaFailure(classified.failureCategory).includes(code), false);
    }

    const nested = new TypeError("certificate failure");
    Object.assign(nested, { cause: { name: "Error", cause: { code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", message: "secret chain" } } });
    const nestedClassified = classifyTransportFailure(nested);
    assert.equal(nestedClassified.failureCategory, "provider_not_sent_tls_trust");
    assert.equal(nestedClassified.diagnostic.errorName, "TypeError");
    assert.equal(nestedClassified.diagnostic.causeName, "Error");
    assert.equal(nestedClassified.diagnostic.causeCode, "UNABLE_TO_GET_ISSUER_CERT_LOCALLY");
    assert.equal(JSON.stringify(nestedClassified.diagnostic).includes("secret chain"), false);
    assert.equal(JSON.stringify(nestedClassified.diagnostic).includes("certificate failure"), false);

    const outer = Object.assign(new TypeError("certificate failure"), { code: "CERT_HAS_EXPIRED" });
    assert.equal(classifyTransportFailure(outer).failureCategory, "provider_not_sent_tls_expired");

    let beyondLimit: unknown = { code: "CERT_HAS_EXPIRED" };
    for (let depth = 0; depth < 6; depth += 1) {
      beyondLimit = { cause: beyondLimit };
    }
    assert.equal(classifyTransportFailure(beyondLimit).delivery, "possibly_sent");
    assert.equal(classifyTransportFailure(beyondLimit).failureCategory, "provider_delivery_unknown");

    const protocol = classifyTransportFailure(coded("ERR_SSL_VERSION_TOO_LOW"));
    assert.equal(protocol.failureCategory, "provider_not_sent_tls_protocol");
    assert.equal(protocol.delivery, "not_sent");
    const generic = classifyTransportFailure(coded("EPROTO"));
    assert.equal(generic.delivery, "possibly_sent");
    assert.equal(generic.failureCategory, "provider_delivery_unknown");
    assert.equal(generic.diagnostic.causeCode, "EPROTO");
    assert.equal(explainMiaFailure(generic.failureCategory).includes("EPROTO"), false);

    const cycleA: { name: string; cause?: unknown } = { name: "TypeError" };
    const cycleB: { name: string; code: string; cause?: unknown } = { name: "Error", code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" };
    cycleA.cause = cycleB;
    cycleB.cause = cycleA;
    const cyclic = classifyTransportFailure(cycleA);
    assert.equal(cyclic.failureCategory, "provider_not_sent_tls_trust");
    assert.equal(cyclic.diagnostic.causeCode, "UNABLE_TO_VERIFY_LEAF_SIGNATURE");
    assert.equal(classifyTransportFailure("not-an-error").delivery, "possibly_sent");
  });

  it("classifies one thrown provider fetch as not sent and does not retry it", async () => {
    let fetches = 0;
    const result = await executeProviderRequest("local-test-key", "{}", 1000, async () => {
      fetches += 1;
      const error = new TypeError("fetch failed");
      throw Object.assign(error, { cause: { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE", message: "secret chain" } });
    });
    assert.equal(fetches, 1);
    assert.equal(result.transport?.delivery, "not_sent");
    assert.equal(result.transport?.stage, "tls");
    assert.equal(result.transport?.failureCategory, "provider_not_sent_tls_trust");
    assert.equal(result.transport?.httpResponseReceived, false);
    assert.equal(result.transport?.providerRequestId, null);
    assert.equal(result.usage.inputTokens, null);
    assert.equal(JSON.stringify(result).includes("secret chain"), false);
    assert.equal(JSON.stringify(result).includes("UNABLE_TO_VERIFY_LEAF_SIGNATURE"), false);
    assert.equal(JSON.stringify(result).includes("local-test-key"), false);

    const previous = process.env.NODE_TEST_CONTEXT;
    delete process.env.NODE_TEST_CONTEXT;
    const lines: string[] = [];
    const write = process.stderr.write.bind(process.stderr);
    process.stderr.write = ((chunk: string | Uint8Array) => {
      lines.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    try {
      const logged = await executeProviderRequest("local-test-key", "{}", 1000, async () => {
        const error = new TypeError("secret chain");
        throw Object.assign(error, { cause: { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" } });
      });
      assert.equal(logged.transport?.failureCategory, "provider_not_sent_tls_trust");
      const line = lines.join("");
      assert.match(line, /"event":"mia_transport_diagnostic"/);
      assert.match(line, /"causeCode":"UNABLE_TO_VERIFY_LEAF_SIGNATURE"/);
      assert.equal(line.includes("secret chain"), false);
      assert.equal(line.includes("local-test-key"), false);
      assert.equal(JSON.stringify(logged).includes("UNABLE_TO_VERIFY_LEAF_SIGNATURE"), false);
    } finally {
      process.stderr.write = write;
      if (previous === undefined) {
        delete process.env.NODE_TEST_CONTEXT;
      } else {
        process.env.NODE_TEST_CONTEXT = previous;
      }
    }
  });

  it("classifies transmission and reset failures as possibly sent", () => {
    assert.equal(classifyTransportFailure(coded("ECONNRESET")).delivery, "possibly_sent");
    assert.equal(classifyTransportFailure(coded("ECONNRESET")).stage, "connection_reset");
    assert.equal(classifyTransportFailure(coded("UND_ERR_HEADERS_TIMEOUT")).stage, "response_timeout");
    const abort = new Error("aborted");
    abort.name = "AbortError";
    const timedOut = classifyTransportFailure(abort);
    assert.equal(timedOut.outcome, "timeout");
    assert.equal(timedOut.delivery, "possibly_sent");
    assert.equal(timedOut.stage, "response_timeout");
  });

  it("records HTTP responses without retrying or copying the body", async () => {
    let fetches = 0;
    for (const status of [400, 401, 429, 500]) {
      const result = await executeProviderRequest("local-test-key", "{}", 1000, async () => {
        fetches += 1;
        return new Response("SECRET-BODY", { status, headers: { "x-request-id": "req_safe.1" } });
      });
      assert.equal(result.transport?.delivery, "failed_with_known_outcome");
      assert.equal(result.transport?.stage, "http_error");
      assert.equal(result.transport?.httpStatus, status);
      assert.equal(result.transport?.providerRequestId, "req_safe.1");
      assert.equal(result.transport?.requestTransmissionCompleted, true);
      assert.equal(JSON.stringify(result).includes("SECRET-BODY"), false);
      assert.equal(JSON.stringify(result).includes("local-test-key"), false);
    }
    assert.equal(fetches, 4);
  });

  it("does not invent usage for an invalid or incomplete body", async () => {
    const invalid = await executeProviderRequest("local-test-key", "{}", 1000, async () =>
      new Response("not-json", { status: 200 }));
    assert.equal(invalid.transport?.stage, "invalid_body");
    assert.equal(invalid.usage.inputTokens, null);
    assert.equal(invalid.usage.outputTokens, null);
    const incomplete = await executeProviderRequest("local-test-key", "{}", 1000, async () =>
      new Response(JSON.stringify({ status: "incomplete", usage: {} }), { status: 200 }));
    assert.equal(incomplete.transport?.delivery, "response_received");
    assert.equal(incomplete.transport?.stage, "usage_unavailable");
    assert.equal(incomplete.usage.inputTokens, null);
  });
});
