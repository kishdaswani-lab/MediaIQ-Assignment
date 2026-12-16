import { spawnSync } from "node:child_process";

function run(command) {
  const result = spawnSync(command, { stdio: "inherit", shell: true });
  if (result.error) {
    console.error(result.error.message);
  }
  return result.status ?? 1;
}

const unit = run("npm test");
const role = run("npm run test:role-transition");

console.log(`acceptance-unit-exit=${unit}`);
console.log(`acceptance-role-exit=${role}`);
console.log("The ordinary suite may skip the live role-transition case. That skip is not this command's pass. This command passes only when both exits are 0.");

if (unit !== 0 || role !== 0) {
  process.exit(1);
}
