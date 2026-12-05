import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const envFile = process.argv[2];
const expectedDbPort = "55422";
const expectedApiPort = "55421";
const protectedPorts = new Set(["54322", "54329", "54330", "54331", "54332", "54333", "54334"]);
const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parseEnv(text) {
  const env = {};
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[match[1]] = value;
  }
  return env;
}

function assertPort(urlText, expected, label) {
  const url = new URL(urlText);
  if (protectedPorts.has(url.port) || url.port !== expected) {
    fail(`${label} port is not the isolated milestone port`);
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    fail(`${label} is not a local endpoint`);
  }
}

function b64url(value) {
  return Buffer.from(value).toString("base64url");
}

function signJwt(payload, secret) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function alterSubject(token) {
  const [header, body, signature] = token.split(".");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  payload.sub = randomUUID();
  return `${header}.${b64url(JSON.stringify(payload))}.${signature}`;
}

const env = parseEnv(readFileSync(envFile, "utf8"));
assertPort(env.DB_URL, expectedDbPort, "database");
assertPort(env.API_URL, expectedApiPort, "api");
assertPort(env.REST_URL, expectedApiPort, "postgrest");

const sql = postgres(env.DB_URL, { max: 1, ssl: false, onnotice: () => {} });
const passwordA = `OwnerA-${randomUUID()}-Aa1`;
const passwordB = `OwnerB-${randomUUID()}-Bb2`;
const stamp = Date.now().toString(36);
const emailA = `owner-a.${stamp}@example.com`;
const emailB = `owner-b.${stamp}@example.com`;

function authHeaders(key, token) {
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function signup(email, password) {
  const response = await fetch(`${env.API_URL}/auth/v1/signup`, {
    method: "POST",
    headers: authHeaders(env.ANON_KEY),
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  return { status: response.status, id: body.user?.id ?? body.id ?? null };
}

async function confirmFromMailbox(email) {
  const deadline = Date.now() + 20000;
  let message = null;
  while (Date.now() < deadline && !message) {
    const list = await fetch(`${env.MAILPIT_URL}/api/v1/messages`);
    const listed = await list.json();
    message = (listed.messages ?? []).find((item) =>
      (item.To ?? []).some((to) => String(to.Address).toLowerCase() === email),
    );
    if (!message) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!message) return false;
  const full = await fetch(`${env.MAILPIT_URL}/api/v1/message/${message.ID}`);
  const body = await full.json();
  const html = `${body.HTML ?? ""} ${body.Text ?? ""}`;
  const link = html.match(/https?:\/\/[^"'\s]+/)?.[0]?.replaceAll("&amp;", "&");
  if (!link) return false;
  const confirmed = await fetch(link, { redirect: "manual" });
  return confirmed.status >= 200 && confirmed.status < 400;
}

async function login(email, password) {
  const response = await fetch(`${env.API_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: authHeaders(env.ANON_KEY),
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  return { status: response.status, token: body.access_token ?? null, userId: body.user?.id ?? null, aal: body.user?.aal ?? null };
}

async function rpc(token, name, args, extra = {}) {
  const response = await fetch(`${env.REST_URL}/rpc/${name}`, {
    method: "POST",
    headers: {
      ...authHeaders(extra.apikey ?? env.ANON_KEY, token),
      ...extra.headers,
    },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { unparsed: true };
  }
  return { status: response.status, body };
}

const summary = {
  parserVersion: "monday-csv-1",
  calculationVersion: "campaign-descriptive-1",
  currencySource: "column",
  period: { start: "2026-01-01", end: "2026-01-02" },
  impressions: "10",
  clicks: "2",
  currencies: [{ currency: "USD", spend: "10.00" }],
  channels: [{ name: "Search", impressions: "10", clicks: "2", currencies: [] }],
  campaigns: [{ name: "Spring", impressions: "10", clicks: "2", currencies: [] }],
};
const source = "date,campaign,channel,spend,impressions,clicks\n2026-01-01,Spring,Search,10.00,10,2\n";

try {
  const versions = await sql`
    select version from supabase_migrations.schema_migrations order by version
  `;
  const names = versions.map((row) => row.version);
  record(
    "fresh migration history",
    names.length === 26 && names.at(-1) === "20261206013000" && names.at(-2) === "20261205233000",
    `count=${names.length} latest=${names.at(-1) ?? "none"}`,
  );

  const signedUpA = await signup(emailA, passwordA);
  const signedUpB = await signup(emailB, passwordB);
  record("owner A signup", signedUpA.status === 200 && Boolean(signedUpA.id), `http=${signedUpA.status}`);
  record("owner B signup", signedUpB.status === 200 && Boolean(signedUpB.id), `http=${signedUpB.status}`);
  const confirmedA = await confirmFromMailbox(emailA);
  const confirmedB = await confirmFromMailbox(emailB);
  record("owner A email confirmation", confirmedA, confirmedA ? "mailpit-link" : "missing");
  record("owner B email confirmation", confirmedB, confirmedB ? "mailpit-link" : "missing");

  const sessionA = await login(emailA, passwordA);
  const sessionB = await login(emailB, passwordB);
  record("owner A password login", sessionA.status === 200 && Boolean(sessionA.token), `http=${sessionA.status}`);
  record("owner B password login", sessionB.status === 200 && Boolean(sessionB.token), `http=${sessionB.status}`);
  if (!sessionA.token || !sessionB.token) fail("login did not return a session");

  const insertArgs = {
    p_source_text: source,
    p_summary: summary,
    p_parser_version: summary.parserVersion,
    p_calculation_version: summary.calculationVersion,
  };
  const insertedA = await rpc(sessionA.token, "insert_campaign_evidence", insertArgs);
  const rejectedOwnerArg = await rpc(sessionA.token, "insert_campaign_evidence", {
    ...insertArgs,
    p_owner_id: sessionB.userId,
  }, { headers: { "X-Owner-Id": sessionB.userId } });
  const insertedB = await rpc(sessionB.token, "insert_campaign_evidence", insertArgs);
  const idA = typeof insertedA.body === "string" ? insertedA.body : null;
  const idB = typeof insertedB.body === "string" ? insertedB.body : null;
  record("owner A insert through PostgREST", insertedA.status === 200 && Boolean(idA), `http=${insertedA.status}`);
  record("owner B insert through PostgREST", insertedB.status === 200 && Boolean(idB), `http=${insertedB.status}`);

  const owners = idA
    ? await sql`select owner_id from private.campaign_evidence where id = ${idA}`
    : [];
  record(
    "auth.uid matches authenticated user",
    owners[0]?.owner_id === sessionA.userId,
    owners[0] ? "stored-owner-equals-auth-user" : "row-missing",
  );
  record(
    "caller owner argument cannot select an identity",
    rejectedOwnerArg.status === 404 && owners[0]?.owner_id === sessionA.userId,
    `http=${rejectedOwnerArg.status}`,
  );

  const readOwn = await rpc(sessionA.token, "read_campaign_evidence", { p_evidence_id: idA });
  const readCross = await rpc(sessionB.token, "read_campaign_evidence", { p_evidence_id: idA });
  const listA = await rpc(sessionA.token, "list_campaign_evidence", {
    p_limit: 20,
    p_before_created_at: null,
    p_before_id: null,
  });
  const listB = await rpc(sessionB.token, "list_campaign_evidence", {
    p_limit: 20,
    p_before_created_at: null,
    p_before_id: null,
  });
  record("owner A reads own evidence", readOwn.status === 200 && readOwn.body?.[0]?.id === idA, `http=${readOwn.status}`);
  record(
    "owner B cannot read owner A evidence",
    readCross.status === 200 && Array.isArray(readCross.body) && readCross.body.length === 0,
    `http=${readCross.status} rows=${Array.isArray(readCross.body) ? readCross.body.length : "n/a"}`,
  );
  record(
    "libraries stay owner scoped",
    Array.isArray(listA.body) && Array.isArray(listB.body) && listA.body.every((row) => row.id !== idB) && listB.body.every((row) => row.id !== idA),
    `httpA=${listA.status} httpB=${listB.status}`,
  );

  const miaCross = await rpc(sessionB.token, "read_mia_evidence_context", { p_evidence_id: idA });
  record(
    "owner B cannot read owner A MIA context",
    miaCross.status === 200 && Array.isArray(miaCross.body) && miaCross.body.length === 0,
    `http=${miaCross.status}`,
  );
  const deletedCross = await rpc(sessionB.token, "delete_campaign_evidence", { p_evidence_id: idA });
  const stillThere = await rpc(sessionA.token, "read_campaign_evidence", { p_evidence_id: idA });
  record(
    "owner B cannot delete owner A evidence",
    (deletedCross.body === null || deletedCross.body?.length === 0) && stillThere.body?.[0]?.id === idA,
    `http=${deletedCross.status}`,
  );

  const missing = await rpc(null, "read_campaign_evidence", { p_evidence_id: idA });
  const malformed = await rpc("not-a-token", "read_campaign_evidence", { p_evidence_id: idA });
  const wrongSecret = signJwt(
    { aud: "authenticated", role: "authenticated", sub: sessionA.userId, exp: Math.floor(Date.now() / 1000) + 300 },
    "incorrect-secret",
  );
  const expired = signJwt(
    { aud: "authenticated", role: "authenticated", sub: sessionA.userId, exp: Math.floor(Date.now() / 1000) - 120 },
    env.JWT_SECRET,
  );
  const altered = alterSubject(sessionA.token);
  const badSignature = await rpc(wrongSecret, "read_campaign_evidence", { p_evidence_id: idA });
  const expiredResult = await rpc(expired, "read_campaign_evidence", { p_evidence_id: idA });
  const alteredResult = await rpc(altered, "read_campaign_evidence", { p_evidence_id: idA });
  const serviceRole = await rpc(null, "insert_campaign_evidence", insertArgs, { apikey: env.SERVICE_ROLE_KEY, headers: { Authorization: `Bearer ${env.SERVICE_ROLE_KEY}` } });
  for (const [name, result] of [
    ["missing token rejected", missing],
    ["malformed token rejected", malformed],
    ["invalid signature rejected", badSignature],
    ["expired token rejected", expiredResult],
    ["altered subject rejected", alteredResult],
  ]) {
    record(name, result.status === 401, `http=${result.status}`);
  }
  record("service role cannot call session insert", serviceRole.status === 401 || serviceRole.status === 403, `http=${serviceRole.status}`);

  const direct = await fetch(`${env.REST_URL}/campaign_evidence?id=eq.${idA}`, {
    headers: authHeaders(env.ANON_KEY, sessionB.token),
  });
  record("evidence table is not exposed to PostgREST", direct.status === 404, `http=${direct.status}`);

  const roles = await sql`
    select rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls
    from pg_roles
    where rolname in (
      'anon', 'authenticated', 'service_role', 'authenticator',
      'mediaiq_evidence_writer', 'mediaiq_evidence_owner',
      'mediaiq_mia_reservation_reader', 'mediaiq_mia_reservation_counter',
      'mediaiq_security_writer'
    )
    order by rolname
  `;
  for (const role of roles) {
    record(
      `role ${role.rolname}`,
      true,
      `login=${role.rolcanlogin} super=${role.rolsuper} createdb=${role.rolcreatedb} createrole=${role.rolcreaterole} bypassrls=${role.rolbypassrls}`,
    );
  }
  record(
    "reservation roles do not bypass RLS",
    roles.filter((role) => role.rolname.startsWith("mediaiq_mia_reservation_")).every((role) => role.rolbypassrls === false),
    "counter-and-reader",
  );

  const privileges = await sql`
    select
      has_function_privilege('authenticated', 'private.insert_campaign_evidence(uuid, text, jsonb, text, text)', 'execute') as old_authenticated,
      has_function_privilege('service_role', 'private.insert_campaign_evidence(uuid, text, jsonb, text, text)', 'execute') as old_service,
      has_function_privilege('mediaiq_evidence_writer', 'private.insert_campaign_evidence(text, jsonb, text, text)', 'execute') as writer_private,
      has_function_privilege('authenticated', 'private.count_unreconciled_mia_usage()', 'execute') as count_authenticated,
      has_function_privilege('mediaiq_evidence_owner', 'private.count_unreconciled_mia_usage()', 'execute') as count_owner,
      has_table_privilege('authenticated', 'private.mia_usage', 'select') as usage_select,
      has_table_privilege('authenticated', 'private.campaign_evidence', 'select') as evidence_select,
      pg_has_role('authenticated', 'mediaiq_evidence_owner', 'member') as becomes_owner,
      pg_has_role('authenticated', 'mediaiq_mia_reservation_counter', 'member') as becomes_counter,
      pg_has_role('mediaiq_evidence_writer', 'mediaiq_evidence_owner', 'member') as writer_becomes_owner
  `;
  const privilege = privileges[0];
  record("retired owner-parameter function is not executable", privilege.old_authenticated === false && privilege.old_service === false, "authenticated-and-service-role");
  record("writer cannot execute private evidence insert", privilege.writer_private === false, "writer");
  record("authenticated cannot execute the global counter", privilege.count_authenticated === false && privilege.count_owner === true, "owner-only");
  record("authenticated cannot select evidence or usage tables", privilege.usage_select === false && privilege.evidence_select === false, "direct-select");
  record("runtime roles cannot assume owner or counter", privilege.becomes_owner === false && privilege.becomes_counter === false && privilege.writer_becomes_owner === false, "membership");

  const published = execFileSync("docker", ["port", "supabase_db_mediaiqm5auth", "5432"], { encoding: "utf8" });
  if (!published.includes("55422")) fail("refusing a database container that is not the isolated milestone");
  const countSql = `
    insert into private.mia_usage (
      accounting_ref, owner_id, attempt_number, provider, model, outcome, billing_status
    ) values
      ('${randomUUID()}', '${sessionA.userId}', 1, 'test', 'test-model', 'failed', 'unknown'),
      ('${randomUUID()}', '${sessionB.userId}', 1, 'test', 'test-model', 'processing', 'unknown');
    select unreconciled_unknown::text || ',' || processing_usage::text
      from private.count_unreconciled_mia_usage();
  `;
  let countLine = "";
  let countError = "not-run";
  try {
    const output = execFileSync(
      "docker",
      ["exec", "-i", "supabase_db_mediaiqm5auth", "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A"],
      { input: countSql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    );
    countLine = output.trim().split(/\r?\n/).find((line) => /^\d+,\d+$/.test(line)) ?? "";
  } catch {
    countError = "command-failed";
  }
  try {
    execFileSync(
      "docker",
      ["exec", "-i", "supabase_db_mediaiqm5auth", "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"],
      { input: "alter table private.mia_usage disable trigger all; delete from private.mia_usage; alter table private.mia_usage enable trigger all;", encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    );
  } catch {
    countError = countLine ? countError : "cleanup-failed";
  }
  record(
    "global counter returns only two integers",
    countLine === "2,1",
    countLine ? `counts=${countLine}` : countError,
  );

  let denied = "error";
  try {
    await sql`set role authenticated`;
    await sql`select count(*) from private.mia_usage`;
    denied = "allowed";
  } catch (error) {
    denied = error.code ?? "error";
  } finally {
    try {
      await sql`reset role`;
    } catch {
      denied = denied === "error" ? "reset-failed" : denied;
    }
  }
  record("authenticated select on usage is denied", denied === "42501", `sqlstate=${denied}`);

  const failed = results.filter((item) => !item.ok);
  if (failed.length) process.exitCode = 1;
} finally {
  await sql.end();
}
