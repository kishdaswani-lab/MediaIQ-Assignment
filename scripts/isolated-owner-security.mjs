import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const container = "mediaiq_optionb_20261205";
const volume = "mediaiq_optionb_20261205";
const hostPort = 54340;
const protectedPorts = new Set([54321, 54322, 54323, 54324, 54328, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const password = randomBytes(24).toString("hex");
const results = [];

if (protectedPorts.has(hostPort)) {
  throw new Error("refusing a protected port");
}

const existing = spawnSync("docker", ["ps", "-a", "--filter", `name=${container}`, "--format", "{{.Names}}"], {
  encoding: "utf8",
});
if (existing.stdout.trim() === container) {
  throw new Error("refusing to reuse an existing test container");
}

const volumeList = spawnSync("docker", ["volume", "ls", "--filter", `name=${volume}`, "--format", "{{.Name}}"], {
  encoding: "utf8",
});
if (volumeList.stdout.trim() === volume) {
  throw new Error("refusing to reuse an existing test volume");
}

const started = spawnSync("docker", [
  "run",
  "-d",
  "--name",
  container,
  "-e",
  "POSTGRES_PASSWORD",
  "-p",
  `127.0.0.1:${hostPort}:5432`,
  "-v",
  `${volume}:/var/lib/postgresql/data`,
  "postgres:17",
], {
  encoding: "utf8",
  env: { ...process.env, POSTGRES_PASSWORD: password },
});
if (started.status !== 0) {
  throw new Error("could not start the isolated database");
}

const published = spawnSync("docker", ["port", container, "5432"], { encoding: "utf8" });
if (published.stdout.trim() !== `127.0.0.1:${hostPort}`) {
  throw new Error("the isolated database is not published on the selected port");
}

const sql = postgres({
  host: "127.0.0.1",
  port: hostPort,
  database: "postgres",
  username: "postgres",
  password,
  max: 1,
});

try {
  await waitUntilReady(sql);
  const identity = await sql`select inet_server_port()::int as port, current_user as role`;
  if (identity[0]?.port !== 5432 || identity[0]?.role !== "postgres") {
    throw new Error("connected to an unexpected database");
  }
  await sql.unsafe(bootstrapSqlText());
  const migrations = fs.readdirSync(path.join(repoRoot, "supabase", "migrations"))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const name of migrations) {
    const body = fs.readFileSync(path.join(repoRoot, "supabase", "migrations", name), "utf8");
    await sql.unsafe(body);
    record(`migration ${name}`, true, "applied");
  }
  await sql.unsafe(`alter role mediaiq_evidence_writer password '${password.replaceAll("'", "''")}'`);
  await sql.unsafe(`
    create role authenticator noinherit login password '${password.replaceAll("'", "''")}';
    grant anon, authenticated to authenticator;
  `);
  await runChecks(sql);
} finally {
  await sql.end({ timeout: 5 }).catch(() => undefined);
  spawnSync("docker", ["rm", "-f", container], { encoding: "utf8" });
  spawnSync("docker", ["volume", "rm", volume], { encoding: "utf8" });
  const failed = results.filter((result) => !result.pass);
  for (const result of results) {
    console.log(`${result.pass ? "PASS" : "FAIL"} ${result.id}: ${result.detail}`);
  }
  console.log(`isolated checks ${results.length - failed.length}/${results.length}`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

function record(id, pass, detail) {
  results.push({ id, pass, detail });
}

async function waitUntilReady(database) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await database`select 1`;
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("isolated database did not become ready");
}

async function runChecks(database) {
  await database`
    insert into auth.users (id) values (${ownerA}::uuid), (${ownerB}::uuid)
  `;
  const summary = { parserVersion: "p", calculationVersion: "c" };
  const inserted = await asUser(database, ownerA, (user) => user`
    select public.insert_campaign_evidence(
      ${"date,campaign\n2024-01-01,Spring"},
      ${database.json(summary)},
      ${"p"},
      ${"c"}
    ) as id
  `);
  const insertedId = inserted[0]?.id;
  record("SEC-EVIDENCE-INSERT-A", typeof insertedId === "string", "owner A insert returned an id");

  const ownRead = await asUser(database, ownerA, (user) => user`
    select id from public.read_campaign_evidence(${insertedId}::uuid)
  `);
  record("SEC-EVIDENCE-READ-A", ownRead[0]?.id === insertedId, "owner A read the inserted row");

  const crossRead = await asUser(database, ownerB, (user) => user`
    select id from public.read_campaign_evidence(${insertedId}::uuid)
  `);
  record("SEC-EVIDENCE-READ-B-DENIED", crossRead.length === 0, "owner B read returned no row");

  const crossDelete = await asUser(database, ownerB, (user) => user`
    select public.delete_campaign_evidence(${insertedId}::uuid) as id
  `);
  record("SEC-EVIDENCE-DELETE-B-DENIED", crossDelete[0]?.id == null, "owner B delete returned null");

  const stillThere = await asUser(database, ownerA, (user) => user`
    select id from public.read_campaign_evidence(${insertedId}::uuid)
  `);
  record("SEC-EVIDENCE-DELETE-B-PRESERVED", stillThere[0]?.id === insertedId, "owner A row remained");

  const listed = await asUser(database, ownerA, (user) => user`
    select id from public.list_campaign_evidence(20, null, null)
  `);
  const listedByB = await asUser(database, ownerB, (user) => user`
    select id from public.list_campaign_evidence(20, null, null)
  `);
  record("SEC-EVIDENCE-LIST-ISOLATED", listed.some((row) => row.id === insertedId) && listedByB.length === 0, "list is owner scoped");

  const contextB = await asUser(database, ownerB, (user) => user`
    select id from public.read_mia_evidence_context(${insertedId}::uuid)
  `);
  record("SEC-MIA-CONTEXT-B-DENIED", contextB.length === 0, "owner B context returned no row");

  const reservationsB = await asUser(database, ownerB, (user) => user`
    select request_id from public.list_eligible_mia_reservations()
  `);
  record("SEC-RESERVATION-LIST-B", reservationsB.length === 0, "owner B reservation list is empty");

  record("SEC-WRITER-INSERT-DENIED", await denialCode("mediaiq_evidence_writer", `
    select public.insert_campaign_evidence('x', '{"parserVersion":"p","calculationVersion":"c"}'::jsonb, 'p', 'c')
  `) === "42501", "writer cannot execute the session insert");

  record("SEC-WRITER-TABLE-DENIED", await denialCode("mediaiq_evidence_writer", `
    select id from private.campaign_evidence
  `) === "42501", "writer cannot read the evidence table");

  record("SEC-WRITER-CANNOT-BECOME-AUTHENTICATED", await denialCode("mediaiq_evidence_writer", `
    set role authenticated
  `) === "42501", "writer cannot assume authenticated");

  record("SEC-DIRECT-UPDATE-DENIED", await denialCode("authenticator", `
    select set_config('request.jwt.claim.sub', '${ownerB}', true);
    set role authenticated;
    update private.campaign_evidence set source_text = 'changed';
  `) === "42501", "authenticated cannot update the evidence table directly");

  await database`grant mediaiq_evidence_owner to current_user with set true, inherit false`;
  record("SEC-PRIVATE-INSERT-MISMATCH", await denialCode("postgres", `
    select set_config('request.jwt.claim.sub', '${ownerA}', true);
    set role mediaiq_evidence_owner;
    select private.insert_campaign_evidence(
      '${ownerB}'::uuid,
      'x',
      '{"parserVersion":"p","calculationVersion":"c"}'::jsonb,
      'p',
      'c'
    );
  `) === "42501", "private insert cannot store a different owner than auth.uid()");

  record("SEC-EMPTY-CLAIM", await denialCode("authenticator", `
    select set_config('request.jwt.claim.sub', '', true);
    set role authenticated;
    select public.insert_campaign_evidence('x', '{"parserVersion":"p","calculationVersion":"c"}'::jsonb, 'p', 'c');
  `) === "28000", "a session without a user id is rejected");

  record("SEC-AUTHENTICATED-NOLOGIN", await oneFlag(database, `
    select not rolcanlogin from pg_roles where rolname = 'authenticated'
  `), "authenticated cannot log in directly");

  record("SEC-WRITER-NO-ADMIN", await oneFlag(database, `
    select not rolsuper and not rolcreaterole and not rolcreatedb and not rolbypassrls
    from pg_roles where rolname = 'mediaiq_evidence_writer'
  `), "writer has no administrative or bypass privilege");

  record("SEC-WRITER-NO-MEMBERSHIP", await oneFlag(database, `
    select not exists (
      select 1
      from pg_auth_members as membership
      join pg_roles as member_role on member_role.oid = membership.member
      where member_role.rolname = 'mediaiq_evidence_writer'
    )
  `), "writer is not a member of another role");

  record("SEC-SET-ROLE-DENIED", await denialCode("authenticator", `
    set role authenticated;
    set role mediaiq_evidence_owner;
  `) === "42501", "authenticated cannot assume the evidence owner");

  record("SEC-SERVICE-ROLE-NO-EXECUTE", await oneFlag(database, `
    select not has_function_privilege(
      'service_role',
      'public.insert_campaign_evidence(text, jsonb, text, text)',
      'execute'
    )
  `), "service role cannot execute the session insert");

  record("SEC-FORCE-RLS", await oneFlag(database, `
    select relforcerowsecurity and relrowsecurity
    from pg_class
    join pg_namespace on pg_namespace.oid = pg_class.relnamespace
    where nspname = 'private' and relname = 'campaign_evidence'
  `), "campaign evidence forces row level security");

  const deleted = await asUser(database, ownerA, (user) => user`
    select public.delete_campaign_evidence(${insertedId}::uuid) as id
  `);
  const afterDelete = await asUser(database, ownerA, (user) => user`
    select id from public.read_campaign_evidence(${insertedId}::uuid)
  `);
  record("SEC-EVIDENCE-DELETE-A", deleted[0]?.id === insertedId && afterDelete.length === 0, "owner A delete removed only that row");

  record("SEC-FUNCTION-SEARCH-PATH", await oneFlag(database, `
    select proconfig::text like '%search_path=%'
    from pg_proc
    join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
    where nspname = 'public' and proname = 'insert_campaign_evidence'
  `), "session insert fixes search_path");
}

async function asUser(database, ownerId, callback) {
  return database.begin(async (transaction) => {
    await transaction`select set_config('request.jwt.claim.sub', ${ownerId}, true)`;
    await transaction`set local role authenticated`;
    return callback(transaction);
  });
}

async function denialCode(username, statement) {
  const client = postgres({
    host: "127.0.0.1",
    port: hostPort,
    database: "postgres",
    username,
    password,
    max: 1,
  });
  try {
    await client.unsafe(statement);
    return "allowed";
  } catch (error) {
    return error && typeof error === "object" && "code" in error ? String(error.code) : "error";
  } finally {
    await client.end({ timeout: 5 });
  }
}

async function oneFlag(database, statement) {
  const rows = await database.unsafe(statement);
  return rows[0] ? Object.values(rows[0])[0] === true : false;
}

function bootstrapSqlText() { return `
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant execute on function auth.uid() to public;
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin nobypassrls nocreaterole nocreatedb;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin nobypassrls nocreaterole nocreatedb;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin nobypassrls nocreaterole nocreatedb;
  end if;
end
$$;
`;
}
