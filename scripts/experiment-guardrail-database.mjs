import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const name = "mediaiq-experiment-guardrail-pg";
const port = 55436;
const url = `postgresql://postgres@127.0.0.1:${port}/postgres`;

function docker(args) {
  return spawnSync("docker", args, { encoding: "utf8" });
}

const version = docker(["version", "--format", "{{.Server.Version}}"]);
if (version.status !== 0) {
  console.error("FAILED: Docker is required for npm run test:experiment-guardrail and was not available.");
  process.exit(1);
}

docker(["rm", "-f", "-v", name]);
const started = docker([
  "run",
  "-d",
  "--name",
  name,
  "-e",
  "POSTGRES_HOST_AUTH_METHOD=trust",
  "-e",
  "POSTGRES_PASSWORD=disposable",
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:17",
]);
if (started.status !== 0) {
  console.error("FAILED: the disposable PostgreSQL container did not start.");
  if (started.stderr) {
    console.error(started.stderr.trim());
  }
  process.exit(1);
}

let exitCode = 1;
try {
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const check = docker(["exec", name, "pg_isready", "-U", "postgres", "-q"]);
    if (check.status === 0) {
      ready = true;
      break;
    }
    await delay(1000);
  }
  if (!ready) {
    console.error("FAILED: disposable PostgreSQL did not become ready.");
    process.exit(1);
  }
  const test = spawnSync(process.execPath, [
    "--import",
    "./src/server/evidence/register-test-hook.mjs",
    "--experimental-strip-types",
    "--test",
    "src/server/mia/experiment-guardrail.integration.test.ts",
  ], {
    stdio: "inherit",
    env: { ...process.env, MEDIAIQ_EXPERIMENT_GUARDRAIL_TEST_URL: url },
  });
  exitCode = test.status ?? 1;
} finally {
  docker(["rm", "-f", "-v", name]);
}

process.exit(exitCode);
