import { execFileSync } from "node:child_process";
import fs from "node:fs";

const listed = execFileSync("git", ["ls-files", "-z"], { encoding: "buffer" });
const names = listed.toString("utf8").split("\0").filter(Boolean);
const secretPatterns = [/sk-[A-Za-z0-9_-]{20,}/u, /eyJhbGciOi[A-Za-z0-9_-]{20,}/u];
const hits = [];

for (const name of names) {
  let text;
  try {
    text = fs.readFileSync(name, "utf8");
  } catch {
    continue;
  }
  if (text.includes("\0")) {
    continue;
  }
  const lines = text.split(/\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (secretPatterns.some((pattern) => pattern.test(line))) {
      hits.push(`${name}:${index + 1}`);
    }
    const databaseUrl = line.match(/postgres:\/\/[^:\s]+:([^@\s]+)@/u);
    const password = databaseUrl?.[1] ?? "";
    const fixturePassword = password.includes("$") || password.includes("{")
      || password.includes("replace-with")
      || password === "sentinel-password"
      || password === "credential";
    if (databaseUrl && !fixturePassword) {
      hits.push(`${name}:${index + 1}`);
    }
  }
}

if (hits.length > 0) {
  console.error("Committed files contain secret-shaped values.");
  console.error(hits.join("\n"));
  process.exit(1);
}
