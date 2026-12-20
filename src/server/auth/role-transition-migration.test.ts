import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const migrationDirectory = new URL("../../../supabase/migrations/", import.meta.url);
const migrationNames = fs
  .readdirSync(migrationDirectory)
  .filter((name) => name.endsWith(".sql"))
  .sort();

const correctedMigrations = [
  "20261119151000_fix_telemetry_column_reference.sql",
  "20261119152000_fix_throttle_variable_reference.sql",
  "20261119160000_signed_trusted_audit_events.sql",
  "20261119180000_allow_email_signup_audit_context.sql",
];

function migrationText(name: string) {
  return fs.readFileSync(new URL(name, migrationDirectory), "utf8");
}

const originalMigrationManifest =
  "76665fb2010bd7927af059c1c4b3454aa3e72107f7d3bb73b9b2174b7a43a8e2";
const privilegeMigration =
  "20261207073000_revoke_service_role_foundation_privileges.sql";
const foundationTables = [
  "workspaces",
  "workspace_members",
  "businesses",
  "business_members",
  "industry_taxonomy",
];

function manifestFor(names: readonly string[]) {
  const lines = names
    .map((name) => {
      const bytes = fs.readFileSync(new URL(name, migrationDirectory));
      const published = Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"));
      return `${createHash("sha256").update(published).digest("hex")}  ${name}\n`;
    })
    .join("");
  return createHash("sha256").update(lines).digest("hex");
}

function executableSql(text: string) {
  return text
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
}

describe("migration role transition", () => {
  it("keeps the original 27 migrations and appends later migrations", () => {
    assert.equal(migrationNames.length, 38);
    assert.deepEqual(migrationNames, [...migrationNames].sort());
    assert.equal(migrationNames[0], "20261118020645_mediaiq_workspace_business_foundation.sql");
    assert.equal(migrationNames[26], "20261206023000_hold_count_without_row_access.sql");
    assert.equal(migrationNames[27], privilegeMigration);
    assert.equal(
      migrationNames[28],
      "20261208172000_preserve_validated_exchange_on_server_refusal.sql",
    );
    assert.equal(
      migrationNames[29],
      "20261209153000_experiment_dispatch_guardrails.sql",
    );
    assert.equal(
      migrationNames[30],
      "20261209211500_approve_harbor_experiment.sql",
    );
    assert.equal(
      migrationNames[31],
      "20261210010000_approve_bounded_summary_experiment.sql",
    );
    assert.equal(
      migrationNames[32],
      "20261210143000_approve_bounded_question_experiment.sql",
    );
    assert.equal(
      migrationNames[33],
      "20261210180000_mia_delivery_state.sql",
    );
    assert.equal(
      migrationNames[34],
      "20261210200000_purpose_aware_experiment_approval.sql",
    );
    assert.equal(
      migrationNames[35],
      "20261213120000_summary_attempt_supersession.sql",
    );
    assert.equal(
      migrationNames[36],
      "20261214120000_request_scoped_question_approval.sql",
    );
    assert.equal(
      migrationNames[37],
      "20261219172932_retire_stale_refused_question_experiment.sql",
    );
    assert.equal(manifestFor(migrationNames.slice(0, 27)), originalMigrationManifest);
  });

  it("uses a runner-recognized role reset after every role change", () => {
    for (const name of migrationNames) {
      const text = migrationText(name);
      assert.equal(text.includes("set_config('role'"), false, name);
      if (/\bset\s+(local\s+)?role\b/i.test(text)) {
        assert.match(text, /^reset role;$/m, name);
      }
    }
  });

  it("keeps the corrected revokes behind the role reset", () => {
    for (const name of correctedMigrations) {
      const text = migrationText(name);
      const assumedAt = text.indexOf("execute 'set local role mediaiq_security_owner'");
      const resetAt = text.indexOf("reset role;");
      const revokeAt = text.indexOf("revoke create on schema private from mediaiq_security_owner;");
      assert.ok(assumedAt >= 0, name);
      assert.ok(assumedAt < resetAt, name);
      assert.ok(resetAt < revokeAt, name);
      assert.match(text, /grant usage, create on schema private to mediaiq_security_owner;/);
      assert.match(text, /revoke set option for mediaiq_security_owner from current_user;/);
      assert.doesNotMatch(text, /alter schema private owner to/i);
      assert.doesNotMatch(text, /grant create on schema private to mediaiq_security_owner with grant option/i);
    }
  });

  it("preserves the telemetry, throttle, signing, and email-signup changes", () => {
    const telemetry = migrationText(correctedMigrations[0]);
    assert.match(telemetry, /chosen_event_type text;/);
    assert.match(telemetry, /telemetry\.event_type = chosen_event_type/);
    assert.match(telemetry, /security definer/);
    assert.match(telemetry, /set search_path = ''/);

    const throttle = migrationText(correctedMigrations[1]);
    assert.match(throttle, /create or replace function private\.consume_auth_throttle/);
    assert.match(throttle, /security definer/);
    assert.match(throttle, /set search_path = ''/);

    const signing = migrationText(correctedMigrations[2]);
    assert.match(signing, /revoke create on schema public from mediaiq_security_owner;/);
    assert.match(signing, /grant execute on function private\.rotate_audit_signing_key\(\) to mediaiq_security_owner, mediaiq_security_maintainer/);
    assert.match(signing, /security definer/);
    assert.match(signing, /set search_path = ''/);

    const emailContext = migrationText(correctedMigrations[3]);
    assert.match(emailContext, /create or replace function private\.record_trusted_auth_event/);
    assert.match(emailContext, /email\/signup remains an AAL1 context method/);
    assert.match(emailContext, /security definer/);
    assert.match(emailContext, /set search_path = ''/);
  });
});

describe("service role foundation privileges", () => {
  it("revokes all eight table privileges and only the postgres public default", () => {
    const text = migrationText(privilegeMigration);
    const sql = executableSql(text);
    for (const table of foundationTables) {
      assert.match(
        sql,
        new RegExp(
          `revoke all privileges on table public\\.${table} from service_role;`,
          "i",
        ),
        table,
      );
    }
    for (const privilege of [
      "select",
      "insert",
      "update",
      "delete",
      "truncate",
      "references",
      "trigger",
      "maintain",
    ]) {
      assert.match(text, new RegExp(`\\b${privilege}\\b`, "i"), privilege);
    }
    assert.match(
      sql,
      /alter default privileges for role postgres in schema public\s+revoke all on tables from service_role;/i,
    );
    assert.equal(sql.match(/revoke all privileges on table public\./gi)?.length, 5);
    assert.doesNotMatch(sql, /supabase_admin/i);
    assert.doesNotMatch(sql, /\bgrant\b/i);
    assert.doesNotMatch(sql, /\bfrom\s+(anon|authenticated|public)\b/i);
    assert.doesNotMatch(sql, /alter\s+table/i);
    assert.doesNotMatch(sql, /alter\s+role/i);
    assert.doesNotMatch(sql, /create\s+(or\s+replace\s+)?policy/i);
    assert.doesNotMatch(sql, /create\s+or\s+replace\s+function/i);
    assert.doesNotMatch(sql, /owner\s+to/i);
    assert.doesNotMatch(sql, /row\s+level\s+security/i);
    assert.doesNotMatch(sql, /on\s+(sequences|functions|routines)\b/i);
  });
});

const liveUrl = process.env.MEDIAIQ_ROLE_TRANSITION_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);

describe("migration role transition on an isolated database", () => {
  it("restores the schema owner only when the runner follows reset role", async (t) => {
    if (liveUrl === undefined) {
      t.skip("NOT EXECUTED. Run npm run test:role-transition. This skip is not a pass.");
      return;
    }
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.ok(url.hostname === "127.0.0.1" || url.hostname === "localhost");
    assert.equal(blockedPorts.has(port), false);

    const admin = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    const loginUrl = new URL(liveUrl);
    loginUrl.username = "mediaiq_rolefix_login";
    loginUrl.password = "";
    const login = postgres(loginUrl.toString(), { max: 1, onnotice: () => undefined });

    try {
      await admin.unsafe("drop schema if exists mediaiq_rolefix cascade");
      await admin.unsafe("drop role if exists mediaiq_rolefix_runtime");
      await admin.unsafe("drop role if exists mediaiq_rolefix_security_owner");
      await admin.unsafe("drop role if exists mediaiq_rolefix_owner");
      await admin.unsafe("drop role if exists mediaiq_rolefix_login");
      await admin.unsafe("create role mediaiq_rolefix_login login nosuperuser nocreaterole nocreatedb");
      await admin.unsafe("create role mediaiq_rolefix_owner nologin nosuperuser nocreaterole nocreatedb");
      await admin.unsafe("create role mediaiq_rolefix_security_owner nologin noinherit nobypassrls nocreaterole nocreatedb");
      await admin.unsafe("create role mediaiq_rolefix_runtime nologin noinherit nobypassrls nocreaterole nocreatedb");
      await admin.unsafe("create schema mediaiq_rolefix authorization mediaiq_rolefix_owner");
      await admin.unsafe("grant mediaiq_rolefix_owner to mediaiq_rolefix_login with inherit false, set true");
      await admin.unsafe("grant mediaiq_rolefix_security_owner to mediaiq_rolefix_owner with inherit false, set false, admin option");
      await admin.unsafe("grant mediaiq_rolefix_runtime to mediaiq_rolefix_login with inherit false, set true");
      await admin.unsafe("grant usage on schema mediaiq_rolefix to mediaiq_rolefix_runtime");

      const failedReset = await prove(login, "select pg_catalog.set_config('role', 'none', false)");
      assert.equal(failedReset.afterDo, "mediaiq_rolefix_security_owner");
      assert.equal(failedReset.afterReset, "mediaiq_rolefix_login");
      assert.equal(failedReset.revokeResult, "42501");

      const failedLocalReset = await prove(login, "select pg_catalog.set_config('role', 'none', true)");
      assert.equal(failedLocalReset.afterReset, "mediaiq_rolefix_login");
      assert.equal(failedLocalReset.revokeResult, "42501");

      const resetWithoutRunner = await prove(login, "reset role");
      assert.equal(resetWithoutRunner.afterReset, "mediaiq_rolefix_login");
      assert.equal(resetWithoutRunner.revokeResult, "42501");

      const corrected = await prove(login, "reset role", "set session role mediaiq_rolefix_owner");
      assert.equal(corrected.afterReset, "mediaiq_rolefix_login");
      assert.equal(corrected.afterRunnerRestore, "mediaiq_rolefix_owner");
      assert.equal(corrected.revokeResult, "succeeded");
      assert.equal(corrected.securityOwnerCreate, false);
      assert.equal(corrected.functionOwner, "mediaiq_rolefix_security_owner");
      assert.equal(corrected.securityDefiner, true);
      const functionConfig = Array.isArray(corrected.functionConfig)
        ? corrected.functionConfig.join(",")
        : String(corrected.functionConfig ?? "");
      assert.match(functionConfig, /search_path=/);
      assert.equal(corrected.hasChosenEventType, true);

      const denied = await login.begin(async (tx) => {
        await tx.unsafe("reset role");
        await tx.unsafe("set local role mediaiq_rolefix_owner");
        await tx.unsafe(`
          do $check$
          begin
            execute 'set local role mediaiq_rolefix_security_owner';
            perform pg_catalog.set_config('mediaiq.rolefix_direct_set', 'allowed', true);
          exception when insufficient_privilege then
            perform pg_catalog.set_config('mediaiq.rolefix_direct_set', '42501', true);
          end
          $check$
        `);
        const [direct] = await tx<{ result: string }[]>`
          select pg_catalog.current_setting('mediaiq.rolefix_direct_set') as result
        `;
        await tx.unsafe("reset role");
        await tx.unsafe("set local role mediaiq_rolefix_runtime");
        await tx.unsafe(`
          do $check$
          begin
            begin
              execute 'create table mediaiq_rolefix.leak(id integer)';
              perform pg_catalog.set_config('mediaiq.rolefix_runtime_create', 'allowed', true);
            exception when insufficient_privilege then
              perform pg_catalog.set_config('mediaiq.rolefix_runtime_create', '42501', true);
            end;
            begin
              execute 'set local role mediaiq_rolefix_security_owner';
              perform pg_catalog.set_config('mediaiq.rolefix_runtime_set', 'allowed', true);
            exception when insufficient_privilege then
              perform pg_catalog.set_config('mediaiq.rolefix_runtime_set', '42501', true);
            end;
          end
          $check$
        `);
        const [runtime] = await tx<{ runtime_create: string; runtime_set_role: string }[]>`
          select pg_catalog.current_setting('mediaiq.rolefix_runtime_create') as runtime_create,
            pg_catalog.current_setting('mediaiq.rolefix_runtime_set') as runtime_set_role
        `;
        return { direct: direct.result, runtimeCreate: runtime.runtime_create, runtimeSetRole: runtime.runtime_set_role };
      });
      assert.equal(denied.direct, "42501");
      assert.equal(denied.runtimeCreate, "42501");
      assert.equal(denied.runtimeSetRole, "42501");
    } finally {
      await login.end({ timeout: 1 }).catch(() => undefined);
      await admin.unsafe("drop schema if exists mediaiq_rolefix cascade").catch(() => undefined);
      await admin.unsafe("drop role if exists mediaiq_rolefix_runtime").catch(() => undefined);
      await admin.unsafe("drop role if exists mediaiq_rolefix_security_owner").catch(() => undefined);
      await admin.unsafe("drop role if exists mediaiq_rolefix_owner").catch(() => undefined);
      await admin.unsafe("drop role if exists mediaiq_rolefix_login").catch(() => undefined);
      await admin.end({ timeout: 1 });
    }
  });
});

type Proof = {
  afterDo: string;
  afterReset: string;
  afterRunnerRestore: string | null;
  revokeResult: string;
  securityOwnerCreate: boolean | null;
  functionOwner: string | null;
  securityDefiner: boolean | null;
  functionConfig: string[];
  hasChosenEventType: boolean;
  runtimeCreate: string | null;
  runtimeSetRole: string | null;
  directSetRole: string | null;
};

async function prove(
  login: postgres.Sql,
  resetStatement: string,
  runnerRestore: string | null = null,
): Promise<Proof> {
  return login.begin(async (tx) => {
    await tx.unsafe("set local role mediaiq_rolefix_owner");
    await tx.unsafe("grant usage, create on schema mediaiq_rolefix to mediaiq_rolefix_security_owner");
    await tx.unsafe("grant mediaiq_rolefix_security_owner to current_user with set true, inherit false");
    await tx.unsafe(`
      do $migration$
      begin
        execute 'set local role mediaiq_rolefix_security_owner';
        execute $function$
          create or replace function mediaiq_rolefix.record_auth_telemetry()
          returns text
          language plpgsql
          security definer
          set search_path = ''
          as $body$
          declare
            chosen_event_type text;
          begin
            chosen_event_type := 'auth.login.failed';
            return chosen_event_type;
          end;
          $body$
        $function$;
      end
      $migration$
    `);
    const [afterDo] = await tx<{ current_user: string }[]>`select current_user`;
    await tx.unsafe(resetStatement);
    const [afterReset] = await tx<{ current_user: string }[]>`select current_user`;
    let afterRunnerRestore: string | null = null;
    if (runnerRestore !== null) {
      await tx.unsafe(runnerRestore);
      const [restored] = await tx<{ current_user: string }[]>`select current_user`;
      afterRunnerRestore = restored.current_user;
    }
    await tx.unsafe(`
      do $check$
      begin
        execute 'revoke create on schema mediaiq_rolefix from mediaiq_rolefix_security_owner';
        perform pg_catalog.set_config('mediaiq.rolefix_revoke', 'succeeded', true);
      exception when insufficient_privilege then
        perform pg_catalog.set_config('mediaiq.rolefix_revoke', '42501', true);
      end
      $check$
    `);
    const [revoke] = await tx<{ result: string }[]>`
      select pg_catalog.current_setting('mediaiq.rolefix_revoke') as result
    `;
    const [fn] = await tx.unsafe<{
      function_owner: string | null;
      security_definer: boolean | null;
      function_config: string[] | null;
      has_chosen: boolean | null;
      security_owner_create: boolean;
    }[]>(`
      select pg_catalog.pg_get_userbyid(pg_proc.proowner) as function_owner,
        pg_proc.prosecdef as security_definer,
        pg_proc.proconfig as function_config,
        pg_catalog.strpos(pg_proc.prosrc, 'chosen_event_type') > 0 as has_chosen,
        pg_catalog.has_schema_privilege('mediaiq_rolefix_security_owner', 'mediaiq_rolefix', 'create') as security_owner_create
      from pg_catalog.pg_proc
      join pg_catalog.pg_namespace on pg_namespace.oid = pg_proc.pronamespace
      where pg_namespace.nspname = 'mediaiq_rolefix'
        and pg_proc.proname = 'record_auth_telemetry'
    `);
    if (revoke.result === "succeeded") {
      await tx.unsafe("revoke set option for mediaiq_rolefix_security_owner from current_user");
    }
    return {
      afterDo: afterDo.current_user,
      afterReset: afterReset.current_user,
      afterRunnerRestore,
      revokeResult: revoke.result,
      securityOwnerCreate: fn?.security_owner_create ?? null,
      functionOwner: fn?.function_owner ?? null,
      securityDefiner: fn?.security_definer ?? null,
      functionConfig: fn?.function_config ?? [],
      hasChosenEventType: fn?.has_chosen === true,
      runtimeCreate: null,
      runtimeSetRole: null,
      directSetRole: null,
    };
  });
}
