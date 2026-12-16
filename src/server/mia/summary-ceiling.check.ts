import { readFileSync } from "node:fs";
import { buildEvidencePacket } from "./engine.ts";
import { assessMiaInput } from "./provider.ts";
import { selectQuestionContext } from "./selection.ts";

const summary = JSON.parse(readFileSync(process.argv[2] ?? "", "utf8").replace(/^\uFEFF/, ""));
const evidenceId = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
const packet = buildEvidencePacket(evidenceId, summary);
const assessed = assessMiaInput(packet, null, null);
const selected = selectQuestionContext(evidenceId, summary, "Which platform is delivering better conversions?");
console.log(JSON.stringify({
  withinCeiling: assessed.withinCeiling,
  body: assessed.body,
  framing: assessed.framingUncertainty,
  available: packet.available.length,
  refusal: selected.status === "refused" ? selected.code : "selected",
}));
