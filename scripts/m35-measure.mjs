import { calculateEvidence } from "../src/server/evidence/calculate-evidence.ts";
import { parseCampaignCsv } from "../src/server/evidence/parse-campaign-csv.ts";
import { buildEvidencePacket } from "../src/server/mia/engine.ts";
import { assessMiaInput } from "../src/server/mia/provider.ts";

const parsed = parseCampaignCsv(new TextEncoder().encode([
  "date,campaign,channel,spend,impressions,clicks,conversions,revenue,currency",
  "2024-02-01,Spring,Google,32.50,1000,250,13,162.50,USD",
  "2024-02-01,Spring,Meta,22.00,900,300,15,149.50,USD",
].join("\n")));
if (!parsed.ok) {
  throw new Error(parsed.code);
}
const packet = buildEvidencePacket("11111111-1111-4111-8111-111111111111", calculateEvidence(parsed));
const first = assessMiaInput(packet, "What is Google spend?", null);
const second = assessMiaInput(packet, "What is Google clicks?", {
  question: "What is Google spend?",
  answer: "Spend for Google in USD was $32.50 USD.",
});
console.log(`first=${first.body} ceiling=${first.withinCeiling}`);
console.log(`second=${second.body} ceiling=${second.withinCeiling} over=${second.body + second.framingUncertainty - 3000}`);
