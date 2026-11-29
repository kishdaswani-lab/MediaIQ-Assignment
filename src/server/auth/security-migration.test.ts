import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";

const migration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261119143000_security_role_separation.sql", import.meta.url),
  "utf8",
);
const catalog = fs.readFileSync(
  new URL("../../../supabase/tests/security_role_separation.sql", import.meta.url),
  "utf8",
);
const signingMigration = fs.readFileSync(
  new URL("../../../supabase/migrations/20261119160000_signed_trusted_audit_events.sql", import.meta.url),
  "utf8",
);
const configureScript = fs.readFileSync(
  new URL("../../../supabase/tests/configure-security-env.mjs", import.meta.url),
  "utf8",
);
const concurrencyScript = fs.readFileSync(
  new URL("../../../supabase/tests/security_concurrency.mjs", import.meta.url),
  "utf8",
);

describe("migration 5 security boundaries", () => {
  it("keeps the four roles and removes stored passwords", () => {
    for (const role of [
      "mediaiq_security_owner",
      "mediaiq_security_maintainer",
      "mediaiq_security_operator",
      "mediaiq_security_writer",
    ]) {
      assert.match(migration, new RegExp(`create role ${role}\\b`));
    }

    assert.match(migration, /create role mediaiq_security_owner\s+nologin\s+noinherit\s+nobypassrls\s+nocreaterole\s+nocreatedb;/);
    assert.match(migration, /create role mediaiq_security_maintainer\s+nologin\s+noinherit\s+nobypassrls\s+nocreaterole\s+nocreatedb;/);
    assert.match(migration, /create role mediaiq_security_operator\s+login\s+noinherit\s+nobypassrls\s+nocreaterole\s+nocreatedb\s+connection limit 2;/);
    assert.match(migration, /create role mediaiq_security_writer\s+login\s+noinherit\s+nobypassrls\s+nocreaterole\s+nocreatedb\s+connection limit 8;/);
    assert.match(migration, /grant mediaiq_security_maintainer to mediaiq_security_operator;/);
    assert.doesNotMatch(migration, /grant\s+mediaiq_security_(owner|maintainer|operator)\s+to\s+mediaiq_security_writer/i);
    assert.match(migration, /Login passwords are not created in this migration/);
    assert.equal(migration.includes("security_secrets"), false);
    assert.doesNotMatch(migration, /alter\s+role\b[^;]*\bpassword\b/i);
    assert.doesNotMatch(migration, /^\s*grant\s+connect\b/im);
    assert.doesNotMatch(migration, /\b(gen_salt|crypt\s*\(|scram-sha-256)\b/i);
    assert.match(migration, /PostgreSQL grants CONNECT on a database to/);
    assert.match(migration, /This migration does not add a/);
    assert.match(migration, /broader database privilege in its place/);
  });

  it("keeps writer function grants and the signing-key boundary", () => {
    assert.match(
      migration,
      /grant execute on function private\.record_trusted_auth_event\(text, uuid, jsonb, text, text, text\[\], text\)\s+to mediaiq_security_writer;/,
    );
    assert.match(
      migration,
      /grant execute on function private\.record_auth_telemetry\(text, jsonb, text\)\s+to mediaiq_security_writer;/,
    );
    assert.match(
      migration,
      /grant execute on function private\.consume_auth_throttle\(text, text, text\[\]\)\s+to mediaiq_security_writer;/,
    );
    assert.match(
      migration,
      /grant execute on function private\.maintain_security_retention\(\)\s+to mediaiq_security_maintainer;/,
    );
    assert.doesNotMatch(
      migration,
      /grant execute on function private\.maintain_security_retention\(\)\s+to[^;]*mediaiq_security_writer/,
    );
    assert.equal(migration.includes("rotate_audit_signing_key"), false);
    assert.match(
      signingMigration,
      /revoke all on function private\.rotate_audit_signing_key\(\) from public, anon, authenticated, service_role, postgres, mediaiq_security_writer, mediaiq_security_maintainer, mediaiq_security_operator/,
    );
    assert.match(
      signingMigration,
      /grant execute on function private\.rotate_audit_signing_key\(\) to mediaiq_security_owner, mediaiq_security_maintainer/,
    );
    assert.doesNotMatch(
      signingMigration,
      /grant execute on function private\.rotate_audit_signing_key\(\) to[^;]*mediaiq_security_writer/,
    );
  });

  it("records catalog assertions without a stored password table", () => {
    assert.match(catalog, /to_regclass\('private\.security_secrets'\)/);
    assert.match(catalog, /a stored password table is present/);
    for (const role of [
      "mediaiq_security_owner",
      "mediaiq_security_maintainer",
      "mediaiq_security_operator",
      "mediaiq_security_writer",
    ]) {
      assert.match(catalog, new RegExp(`'${role}'`));
    }
    assert.match(catalog, /rolconnlimit/);
    assert.match(catalog, /relrowsecurity/);
    assert.match(catalog, /relforcerowsecurity/);
    assert.match(catalog, /private\.rotate_audit_signing_key\(\)/);
    assert.match(catalog, /private\.consume_auth_throttle\(text,text,text\[\]\)/);
    assert.doesNotMatch(catalog, /alter\s+role\b[^;]*\bpassword\b/i);
    assert.equal(catalog.includes("security_secrets ("), false);
    assert.match(configureScript, /MEDIAIQ_SECURITY_DATABASE_URL/);
    assert.match(concurrencyScript, /MEDIAIQ_SECURITY_DATABASE_URL/);
    assert.match(concurrencyScript, /max:\s*4/);
    assert.equal(configureScript.includes("security_secrets"), false);
    assert.equal(concurrencyScript.includes("security_secrets"), false);
    assert.equal(concurrencyScript.includes("max: 20"), false);
    assert.equal(configureScript.includes("supabase.co"), false);
    assert.equal(concurrencyScript.includes("supabase.co"), false);
  });
});
