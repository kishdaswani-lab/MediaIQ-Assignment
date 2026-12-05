import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const logPath = process.argv[2];
const envFile = process.argv[3];
const container = "supabase_db_mediaiqm6accept";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function psql(sql) {
  return execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-tA"],
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
}

const published = execFileSync("docker", ["port", container, "5432"], { encoding: "utf8" });
if (!published.includes("56422")) fail("refusing a database that is not the isolated milestone");

const text = readFileSync(envFile, "utf8").replace(/^\uFEFF/, "");
const settings = {};
for (const line of text.split(/\r?\n/)) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (!match) continue;
  let value = match[2].trim();
  if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
  settings[match[1]] = value;
}
if (!settings.API_URL?.includes(":56421")) fail("refusing an API endpoint that is not the isolated milestone");

const securityPassword = randomBytes(24).toString("base64url");
const literal = `'${securityPassword.replaceAll("'", "''")}'`;
psql(`alter role mediaiq_security_writer password ${literal};`);
const keyRow = psql(
  "select key_id::text || ' ' || encode(secret, 'hex') from private.audit_signing_key where status = 'active'",
);
const keyMatch = /^(\d+) ([0-9a-f]{64})$/.exec(keyRow);
if (!keyMatch) fail("isolated audit signing key was not available");

const childEnv = { ...process.env };
childEnv.NEXT_PUBLIC_SUPABASE_URL = settings.API_URL;
childEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = settings.PUBLISHABLE_KEY || settings.ANON_KEY;
childEnv.MEDIAIQ_SECURITY_DATABASE_URL = `postgresql://mediaiq_security_writer:${encodeURIComponent(securityPassword)}@127.0.0.1:56422/postgres`;
childEnv.MEDIAIQ_AUDIT_SIGNING_KEY = keyMatch[2];
childEnv.MEDIAIQ_AUDIT_SIGNING_KEY_ID = keyMatch[1];
childEnv.MEDIAIQ_RATE_LIMIT_PEPPER = randomBytes(24).toString("base64url");
childEnv.MEDIAIQ_EVIDENCE_DATABASE_URL = "";
childEnv.MEDIAIQ_OPENAI_API_KEY = "";
childEnv.SITE_URL = "http://localhost:3206";
childEnv.MEDIAIQ_NEXT_DIST_DIR = ".next-isolated";

const log = createWriteStream(logPath, { flags: "w" });
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "3206", "-H", "127.0.0.1"], {
  env: childEnv,
  stdio: ["ignore", "pipe", "pipe"],
  detached: true,
  windowsHide: true,
});
child.stdout.pipe(log);
child.stderr.pipe(log);
child.unref();
console.log(`app-pid=${child.pid}`);
