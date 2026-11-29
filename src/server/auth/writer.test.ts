import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { securitySql } from "./writer.ts";

const source = fs.readFileSync(new URL("./writer.ts", import.meta.url), "utf8");
const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = path.resolve(sourceRoot, "..");
const sentinelPassword = "sentinel-password";
const sentinelHost = "database-host.example";
const credentialUrl =
  `postgres://mediaiq_security_writer:${sentinelPassword}@${sentinelHost}:5432/postgres`;

const originalConnect = net.connect;
const originalUrl = process.env.MEDIAIQ_SECURITY_DATABASE_URL;
const originalConsole = {
  log: console.log,
  error: console.error,
  warn: console.warn,
  info: console.info,
};

let connectCalls = 0;
const logLines: string[] = [];

before(() => {
  net.connect = (() => {
    connectCalls += 1;
    throw new Error("database connection attempted");
  }) as typeof net.connect;
});

after(() => {
  net.connect = originalConnect;
  restoreEnv();
  restoreConsole();
});

afterEach(() => {
  restoreEnv();
  restoreConsole();
  delete globalForSecurity().mediaiqSecuritySql;
  logLines.length = 0;
});

describe("security writer pool", { concurrency: false }, () => {
  it("keeps the server-only marker and the per-process pool limits", () => {
    assert.match(source, /^import "server-only";/);
    assert.match(source, /max 1 is a per-process limit, not a global connection guarantee\./);
    assert.match(source, /prepare:\s*false/);
    assert.match(source, /max:\s*1/);
    assert.match(source, /idle_timeout:\s*20/);
    assert.match(source, /connect_timeout:\s*5/);
    assert.match(source, /onnotice:\s*false/);
    assert.equal(source.includes("MEDIAIQ_EVIDENCE_DATABASE_URL"), false);
    assert.equal(source.includes("security_secrets"), false);
    assert.equal(source.includes("SERVICE_ROLE"), false);
    assert.equal(/operator/i.test(source), false);

    const childEnv = { ...process.env };
    delete childEnv.MEDIAIQ_SECURITY_DATABASE_URL;
    delete childEnv.MEDIAIQ_EVIDENCE_DATABASE_URL;
    const child = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "--input-type=module", "--eval", "await import('./src/server/auth/writer.ts');"],
      { cwd: repoRoot, encoding: "utf8", env: childEnv },
    );

    assert.notEqual(child.status, 0);
    assert.match(child.stderr, /This module cannot be imported from a Client Component module/);
    assert.equal(child.stdout.includes(sentinelPassword), false);
    assert.equal(child.stderr.includes(sentinelPassword), false);
    assert.equal(child.stderr.includes("postgres://"), false);
    assert.equal(child.stderr.includes("postgresql://"), false);
  });

  it("fails closed when the writer URL is missing", () => {
    captureConsole();
    setEnv(undefined);

    const error = catchError(securitySql);

    assert.equal(error.message, "security writer is not configured");
    assert.equal(error.cause, undefined);
    assert.equal(error.message.includes(sentinelPassword), false);
    assert.equal(error.message.includes(sentinelHost), false);
    assert.equal(error.message.includes("postgres://"), false);
    assert.equal(error.message.includes("postgresql://"), false);
    assert.equal(globalForSecurity().mediaiqSecuritySql, undefined);
    assert.equal(connectCalls, 0);
    assert.deepEqual(logLines, []);
  });

  it("uses one unprepared connection and hides the connection string", () => {
    captureConsole();
    setEnv(credentialUrl);

    const client = securitySql() as unknown as SecurityClient;
    const second = securitySql();

    assert.equal(second, client);
    assert.equal(client.options.prepare, false);
    assert.equal(client.options.max, 1);
    assert.equal(client.options.idle_timeout, 20);
    assert.equal(client.options.connect_timeout, 5);
    assert.equal(client.options.onnotice, false);
    assert.equal(connectCalls, 0);
    assert.deepEqual(logLines, []);
    assertNoExposedSecret(logLines.join("\n"));
  });

  it("replaces a driver setup error with a fixed message", () => {
    captureConsole();
    setEnv(`${credentialUrl}?target_session_attrs=nope`);

    const error = catchError(securitySql);

    assert.equal(error.message, "security writer is not configured");
    assert.equal(error.cause, undefined);
    assertNoExposedSecret(error.message);
    assert.equal(globalForSecurity().mediaiqSecuritySql, undefined);
    assert.equal(connectCalls, 0);
    assert.deepEqual(logLines, []);
  });
});

type SecurityClient = {
  options: {
    prepare: boolean;
    max: number;
    idle_timeout: number;
    connect_timeout: number;
    onnotice: false | ((notice: unknown) => void);
  };
};

function catchError(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof Error);
    return error;
  }
  assert.fail("expected an error");
}

function assertNoExposedSecret(value: string): void {
  assert.equal(value.includes(sentinelPassword), false);
  assert.equal(value.includes(sentinelHost), false);
  assert.equal(value.includes("postgres://"), false);
  assert.equal(value.includes("postgresql://"), false);
}

function captureConsole(): void {
  const record = (level: string) => (...parts: unknown[]) => {
    logLines.push(`${level}:${parts.map(String).join(" ")}`);
  };
  console.log = record("log");
  console.error = record("error");
  console.warn = record("warn");
  console.info = record("info");
}

function restoreConsole(): void {
  console.log = originalConsole.log;
  console.error = originalConsole.error;
  console.warn = originalConsole.warn;
  console.info = originalConsole.info;
}

function restoreEnv(): void {
  setEnv(originalUrl);
}

function setEnv(value: string | undefined): void {
  if (value === undefined) {
    delete process.env.MEDIAIQ_SECURITY_DATABASE_URL;
  } else {
    process.env.MEDIAIQ_SECURITY_DATABASE_URL = value;
  }
}

function globalForSecurity(): { mediaiqSecuritySql?: unknown } {
  return globalThis as { mediaiqSecuritySql?: unknown };
}
