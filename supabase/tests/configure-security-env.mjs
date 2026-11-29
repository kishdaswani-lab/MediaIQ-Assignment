import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const connection = process.env.MEDIAIQ_SECURITY_DATABASE_URL;
requireLocalWriterUrl(connection);

const envPath = ".env.local";
let env = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";

if (!env.includes("MEDIAIQ_RATE_LIMIT_PEPPER=")) {
  env += `${env.endsWith("\n") || env.length === 0 ? "" : "\n"}MEDIAIQ_RATE_LIMIT_PEPPER=${randomBytes(32).toString("hex")}\n`;
  writeFileSync(envPath, env);
}

console.log("security env ready");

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
