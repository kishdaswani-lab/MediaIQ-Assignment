import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { isProtectedPath, proxyDecision } from "../auth/policy";
import { livenessPath, livenessReport } from "./health";
import { securityHeaders } from "./security-headers";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

describe("production liveness", () => {
  it("reports process liveness without dependency or secret fields", () => {
    const report = livenessReport();

    assert.deepEqual(report, {
      status: "live",
      service: "campaign-evidence-explainer",
      checks: { process: "ok" },
    });
    assert.equal(JSON.stringify(report).includes("postgres"), false);
    assert.equal(JSON.stringify(report).includes("key"), false);
  });

  it("leaves the liveness path outside the authenticated route decision", () => {
    assert.equal(isProtectedPath(livenessPath), false);
    assert.equal(proxyDecision(null, livenessPath).redirectTo, null);
    assert.equal(proxyDecision({ sub: "user", aal: "aal1" }, livenessPath).redirectTo, null);
  });

  it("keeps the session proxy off the liveness path", () => {
    const proxy = fs.readFileSync(path.join(repositoryRoot, "src/proxy.ts"), "utf8");
    assert.match(proxy, /api\/health/);
  });
});

describe("public route shells", () => {
  it("reads search parameters inside a suspense boundary", () => {
    for (const file of ["login/page.tsx", "signup/page.tsx", "mfa/verify/page.tsx"]) {
      const source = fs.readFileSync(path.join(repositoryRoot, "src/app/(public)", file), "utf8");
      assert.match(source, /<Suspense/);
      assert.equal(source.includes("export default async function"), false);
    }
  });
});

describe("security headers", () => {
  it("sets browser protections without a content security policy", () => {
    const headers = securityHeaders({ vercel: false });
    const names = headers.map((header) => header.key);

    assert.deepEqual(names, [
      "X-Content-Type-Options",
      "Referrer-Policy",
      "X-Frame-Options",
      "Permissions-Policy",
      "X-DNS-Prefetch-Control",
    ]);
    assert.equal(headers.some((header) => header.key === "Strict-Transport-Security"), false);
    assert.equal(headers.some((header) => header.value.includes("unsafe-inline")), false);
  });

  it("adds HSTS only for a Vercel response", () => {
    const headers = securityHeaders({ vercel: true });
    const hsts = headers.find((header) => header.key === "Strict-Transport-Security");

    assert.equal(hsts?.value, "max-age=63072000; includeSubDomains");
  });
});
