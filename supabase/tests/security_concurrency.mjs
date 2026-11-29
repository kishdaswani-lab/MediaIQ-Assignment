import { execFileSync } from "node:child_process";
import postgres from "postgres";

const connection = process.env.MEDIAIQ_SECURITY_DATABASE_URL;

try {
  requireLocalWriterUrl(connection);
  await runConcurrency(connection);
} catch (error) {
  if (error instanceof Error && error.message === "MEDIAIQ_SECURITY_DATABASE_URL is not configured") {
    console.log(error.message);
    process.exit(1);
  }
  if (error instanceof Error && error.message === "MEDIAIQ_SECURITY_DATABASE_URL is not a local database URL") {
    console.log(error.message);
    process.exit(1);
  }
  console.log("concurrency failed");
  process.exit(1);
}

function requireLocalWriterUrl(connection) {
  if (typeof connection !== "string" || connection.length === 0) {
    throw new Error("MEDIAIQ_SECURITY_DATABASE_URL is not configured");
  }

  let parsed;
  try {
    parsed = new URL(connection);
  } catch {
    throw new Error("MEDIAIQ_SECURITY_DATABASE_URL is not a local database URL");
  }

  let username = "";
  try {
    username = decodeURIComponent(parsed.username);
  } catch {
    throw new Error("MEDIAIQ_SECURITY_DATABASE_URL is not a local database URL");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  if (
    (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") ||
    (hostname !== "127.0.0.1" && hostname !== "localhost" && hostname !== "::1") ||
    parsed.port !== "54322" ||
    username !== "mediaiq_security_writer"
  ) {
    throw new Error("MEDIAIQ_SECURITY_DATABASE_URL is not a local database URL");
  }
}

async function runConcurrency(connection) {
  const sql = postgres(connection, {
    prepare: false,
    // The writer role allows 8 connections. This process stays below that ceiling.
    max: 4,
  });

  const adminQuery = (statement) =>
    execFileSync(
      "docker",
      [
        "exec",
        "supabase_db_MediaIQ",
        "psql",
        "-U",
        "supabase_admin",
        "-d",
        "postgres",
        "-tA",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        statement,
      ],
      { encoding: "utf8" },
    ).trim();

  try {
    const before = Number(
      adminQuery(
        "select coalesce(max(attempt_count), 0) from private.security_counters where action = 'password_update' and dimension = 'global' and identity_hash = 'global'",
      ),
    );

    try {
      await sql`set role mediaiq_security_owner`;
      throw new Error("writer assumed the owner role");
    } catch (error) {
      if (error instanceof Error && error.message === "writer assumed the owner role") {
        throw error;
      }
    }

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        sql`select private.consume_auth_throttle('password_update', 'local', array[]::text[]) as result`,
      ),
    );

    const denied = results.filter((row) => row[0]?.result?.allowed !== true).length;
    const after = Number(
      adminQuery(
        "select coalesce(max(attempt_count), 0) from private.security_counters where action = 'password_update' and dimension = 'global' and identity_hash = 'global'",
      ),
    );

    adminQuery(
      "delete from private.security_counters where action = 'password_update' and dimension = 'global' and identity_hash = 'global' and attempt_count = " +
        after,
    );

    if (before > 0) {
      adminQuery(
        "insert into private.security_counters (action, dimension, identity_hash, window_started, last_attempt, attempt_count, delay_seconds) values ('password_update', 'global', 'global', now(), now(), " +
          before +
          ", 0)",
      );
    }

    adminQuery(
      "delete from private.security_counters where action = 'password_update' and dimension = 'client' and identity_hash = 'local'",
    );

    if (denied !== 0 || after - before !== 20) {
      console.log(`concurrency failed denied=${denied} delta=${after - before}`);
      process.exitCode = 1;
    } else {
      console.log("concurrency passed");
    }
  } finally {
    await sql.end({ timeout: 1 });
  }
}
