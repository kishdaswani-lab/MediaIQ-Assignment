import { createHash } from "node:crypto";
import fs from "node:fs";

const root = new URL("../../../", import.meta.url);
const migrationPath = new URL("supabase/migrations/20261209211500_approve_harbor_experiment.sql", root);
const prefixPath = new URL("docs/submission/milestone-39-evidence/apply-prefix.sql", root);
const suffixPath = new URL("docs/submission/milestone-39-evidence/apply-suffix.sql", root);
const migration = fs.readFileSync(migrationPath);
const prefix = fs.readFileSync(prefixPath, "utf8");
const suffix = fs.readFileSync(suffixPath, "utf8");
const encoded = migration.toString("base64");
const driver = `${prefix}${encoded}${suffix}`;
const decoded = Buffer.from(encoded, "base64");
if (!decoded.equals(migration)) {
  throw new Error("embedded migration does not match the file");
}
if (driver.split("BEGIN;").length !== 2 || driver.split("\nCOMMIT;").length !== 2) {
  throw new Error("driver must contain one BEGIN and one COMMIT");
}
if (!driver.includes("\\set ON_ERROR_STOP on")) {
  throw new Error("driver must stop on error");
}
const outputDir = "C:/Users/Kish/AppData/Local/mediaiq-m39-recovery";
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = `${outputDir}/apply-reviewed.sql`;
fs.writeFileSync(outputPath, driver);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex").toUpperCase();
console.log(`migration_sha256=${hash(migration)}`);
console.log(`driver_sha256=${hash(fs.readFileSync(outputPath))}`);
console.log(`driver_bytes=${fs.statSync(outputPath).size}`);
console.log(`migration_bytes=${migration.length}`);
