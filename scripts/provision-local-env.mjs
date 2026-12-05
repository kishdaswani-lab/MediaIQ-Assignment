import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const root = fileURLToPath(new URL("..", import.meta.url));
const envPath = fileURLToPath(new URL("../.env.local", import.meta.url));
const protectedPorts = new Set(["54329", "54330", "54331", "54332", "54333", "54334"]);

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    cwd: options.cwd,
    shell: options.shell ?? false,
    input: options.input,
  });
  if (result.error || result.status !== 0) {
    fail(options.failure ?? `${command} failed`);
  }
  return result.stdout ?? "";
}

if (existsSync(envPath)) {
  fail(".env.local already exists and was left unchanged");
}

const container = run("docker", [
  "ps",
  "-q",
  "--filter",
  "name=^supabase_db_MediaIQ$",
]).trim();
if (!container) {
  fail("supabase_db_MediaIQ is not running");
}

const published = run("docker", [
  "ps",
  "--filter",
  "name=supabase_",
  "--format",
  "{{.Names}} {{.Ports}}",
]);
for (const line of published.split(/\r?\n/)) {
  if (!line.trim()) continue;
  const matches = line.matchAll(/(?:0\.0\.0\.0|\[::\]|127\.0\.0\.1):(\d+)->/g);
  for (const match of matches) {
    if (protectedPorts.has(match[1])) {
      fail("a supabase container publishes a protected port");
    }
  }
}

function psql(sql) {
  return run(
    "docker",
    ["exec", "-i", "supabase_db_MediaIQ", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-tA"],
    { input: sql, failure: "local database query failed" },
  ).trim();
}

const admin = psql(
  "select member_role.rolcreaterole::text || ' ' || membership.admin_option::text from pg_roles as member_role join pg_auth_members as membership on membership.member = member_role.oid join pg_roles as granted on granted.oid = membership.roleid where member_role.rolname = 'postgres' and granted.rolname = 'mediaiq_evidence_writer'",
);
if (admin !== "true true") {
  fail("postgres is not confirmed as an administrator of mediaiq_evidence_writer");
}

const securityAdmin = psql(
  "select admin_option::text from pg_auth_members join pg_roles as member_role on member_role.oid = member join pg_roles as granted on granted.oid = roleid where member_role.rolname = 'postgres' and granted.rolname = 'mediaiq_security_writer'",
);
if (securityAdmin !== "true") {
  fail("postgres is not confirmed as an administrator of mediaiq_security_writer");
}

function secret(bytes) {
  return randomBytes(bytes).toString("base64url");
}

function sqlLiteral(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

const evidencePassword = secret(24);
const securityPassword = secret(24);
psql(`alter role mediaiq_evidence_writer password ${sqlLiteral(evidencePassword)};
alter role mediaiq_security_writer password ${sqlLiteral(securityPassword)};`);

const attributes = psql(
  "select rolname || '=' || rolsuper::text || ',' || rolbypassrls::text || ',' || rolcreaterole::text || ',' || rolcreatedb::text || ',' || rolcanlogin::text || ',' || rolinherit::text from pg_roles where rolname in ('mediaiq_evidence_writer','mediaiq_security_writer') order by rolname",
);
const expectedAttributes = [
  "mediaiq_evidence_writer=false,false,false,false,true,false",
  "mediaiq_security_writer=false,false,false,false,true,false",
].join("\n");
if (attributes !== expectedAttributes) {
  fail("writer role attributes changed");
}

const keyRow = psql(
  "select key_id::text || ' ' || encode(secret, 'hex') from private.audit_signing_key where status = 'active'",
);
const keyMatch = keyRow.match(/^(\d+) ([0-9a-f]{64})$/);
if (!keyMatch || Number(keyMatch[1]) > 32767) {
  fail("active audit signing key was not available");
}

const status = run("npx", ["supabase", "status", "-o", "env"], {
  shell: true,
  cwd: root,
  failure: "supabase status failed",
});
const settings = new Map();
for (const line of status.split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!match) continue;
  let value = match[2];
  if (value.startsWith('"') && value.endsWith('"')) {
    value = value.slice(1, -1);
  }
  settings.set(match[1], value);
}

const apiUrl = settings.get("API_URL") ?? "";
const publishableKey = settings.get("PUBLISHABLE_KEY") || settings.get("ANON_KEY") || "";
let api;
try {
  api = new URL(apiUrl);
} catch {
  fail("local API URL was not available");
}
if (api.hostname !== "127.0.0.1" || api.port !== "54321" || api.protocol !== "http:") {
  fail("local API URL does not match 127.0.0.1:54321");
}
if (publishableKey.length < 20) {
  fail("local publishable key was not available");
}

function databaseUrl(user, password) {
  return `postgres://${user}:${encodeURIComponent(password)}@127.0.0.1:54322/postgres`;
}

const evidenceUrl = databaseUrl("mediaiq_evidence_writer", evidencePassword);
const securityUrl = databaseUrl("mediaiq_security_writer", securityPassword);
const pepper = randomBytes(32).toString("hex");

async function confirmLogin(url, expectedUser) {
  const sql = postgres(url, { max: 1, prepare: false, connect_timeout: 5 });
  try {
    const rows = await sql`select current_user as user_name`;
    if (rows[0]?.user_name !== expectedUser) {
      fail("database login user did not match");
    }
  } catch {
    fail(`database login failed for ${expectedUser}`);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

await confirmLogin(evidenceUrl, "mediaiq_evidence_writer");
await confirmLogin(securityUrl, "mediaiq_security_writer");

const confirmedKey = psql(
  "select key_id::text || ' ' || encode(secret, 'hex') from private.audit_signing_key where status = 'active'",
);
if (confirmedKey !== `${keyMatch[1]} ${keyMatch[2]}`) {
  fail("audit signing key changed during provisioning");
}

const contents = [
  "# Local-only MediaIQ environment. Git ignores this file.",
  "# Values were generated for the isolated local Supabase project.",
  `NEXT_PUBLIC_SUPABASE_URL=${apiUrl}`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
  `MEDIAIQ_SECURITY_DATABASE_URL=${securityUrl}`,
  `MEDIAIQ_AUDIT_SIGNING_KEY=${keyMatch[2]}`,
  `MEDIAIQ_AUDIT_SIGNING_KEY_ID=${keyMatch[1]}`,
  `MEDIAIQ_RATE_LIMIT_PEPPER=${pepper}`,
  `MEDIAIQ_EVIDENCE_DATABASE_URL=${evidenceUrl}`,
  "",
].join("\n");
writeFileSync(envPath, contents, { encoding: "utf8", flag: "wx" });

console.log("env-file=written");
console.log("api-target=127.0.0.1:54321");
console.log("database-target=127.0.0.1:54322");
console.log("evidence-login=ok");
console.log("security-login=ok");
console.log("signing-key-match=true");
console.log("provider-key=unset");
console.log(`public-key-source=${settings.has("PUBLISHABLE_KEY") && settings.get("PUBLISHABLE_KEY") ? "PUBLISHABLE_KEY" : "ANON_KEY"}`);
