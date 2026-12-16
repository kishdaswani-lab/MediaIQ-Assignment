import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateEvidence } from "@/server/evidence/calculate-evidence";
import { parseCampaignCsv } from "@/server/evidence/parse-campaign-csv";
import { CALCULATION_VERSION, PARSER_VERSION, type EvidenceSummary } from "@/server/evidence/types";
import { qualityNoteMessages } from "@/server/evidence/quality-notes";
import { buildEvidencePacket, buildQualityNotes, classifyQuestion, qualityNotesForSelection } from "./engine";
import {
  MIA_INPUT_FRAMING_UNCERTAINTY,
  MIA_MAX_INPUT_TOKENS,
  MIA_MAX_OUTPUT_TOKENS,
  assessMiaInput,
  miaModelRequest,
  miaProviderClient,
  readProviderResponse,
} from "./provider";
import { selectQuestionContext } from "./selection";

const ownerA = "3adf254b-abf2-4ec6-a5da-2dd512d6d19c";
const ownerB = "bba290c0-ed2b-41b8-a715-0c04b1d5ccee";

describe("quality notes and offline token budget", () => {
  it("keeps a small two-channel file inside the input ceiling and names only observed limits", () => {
    const summary = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,conversions,revenue,currency",
      "2024-03-01,Spring,Search,10.00,1000,250,10,50.00,USD",
      "2024-03-02,Spring,Social,5.00,500,100,5,20.00,USD",
    ]);
    const packet = buildEvidencePacket(ownerA, summary);
    const assessment = assessMiaInput(packet, "What is the total spend across all campaigns?", null);
    assert.equal(packet.channels.length, 2);
    assert.equal(packet.qualityNotes.some((note) => note.code === "schema_scope"), true);
    assert.equal(packet.qualityNotes.some((note) => note.message.toLowerCase().includes("tag is missing")), false);
    assert.equal(assessment.withinCeiling, true);
    assert.ok(assessment.body + MIA_INPUT_FRAMING_UNCERTAINTY <= MIA_MAX_INPUT_TOKENS);
    assert.equal(MIA_MAX_OUTPUT_TOKENS, 500);
    assert.equal(miaModelRequest(packet, "What is the total spend across all campaigns?")?.includes("\"effort\":\"none\""), true);
  });

  it("fits the medium North file with every channel and its campaign", () => {
    const summary = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,conversions,revenue,currency",
      "2024-05-01,North,Search,10.00,1000,200,4,40.00,USD",
      "2024-05-02,North,Social,8.00,800,160,4,32.00,USD",
      "2024-05-03,North,Display,6.00,600,60,2,12.00,USD",
    ]);
    const before = JSON.stringify(summary);
    const packet = buildEvidencePacket(ownerA, summary);
    const assessment = assessMiaInput(packet, null, null);
    assert.equal(JSON.stringify(summary), before);
    assert.equal(packet.campaigns.length, summary.campaigns.length);
    assert.equal(assessment.withinCeiling, true);
    const input = JSON.parse(assessment.request).input as string;
    assert.match(input, /channels\tDisplay\tSearch\tSocial|channels\tSearch\tSocial\tDisplay/);
    assert.match(input, /h\tSearch\t/);
    assert.match(input, /h\tSocial\t/);
    assert.match(input, /h\tDisplay\t/);
    assert.match(input, /campaigns\tNorth/);
    assert.match(input, /g\tNorth\t/);
    assert.equal(input.includes("10.00"), false);
    assert.equal(input.includes("O.campaign"), false);
    assert.equal(MIA_MAX_INPUT_TOKENS, 3000);
    assert.equal(MIA_MAX_OUTPUT_TOKENS, 500);
  });

  it("identifies absent conversions and revenue without treating them as zero", () => {
    const summary = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,20.00,2000,400,USD",
    ]);
    const notes = buildQualityNotes(summary);
    assert.equal(notes.some((note) => note.code === "conversions_absent"), true);
    assert.equal(notes.some((note) => note.code === "revenue_absent"), true);
    assert.equal(JSON.stringify(notes).includes("\"0\""), false);
    const selected = selectQuestionContext(ownerA, summary, "What is the total spend across all campaigns?");
    assert.equal(selected.status, "selected");
    if (selected.status === "selected") {
      assert.equal(selected.packet.qualityNotes.some((note) => note.code === "conversions_absent"), false);
      assert.equal(selected.packet.available.length, 1);
    }
  });

  it("records an empty channel list and a zero-denominator omission", () => {
    const summary = baseSummary();
    summary.channels = [];
    summary.ctr = { kind: "omitted", reason: "zero_denominator" };
    const notes = buildQualityNotes(summary);
    assert.equal(notes.some((note) => note.code === "no_channels"), true);
    assert.equal(notes.some((note) => note.code === "rate_omitted" && note.message.includes("denominator is zero")), true);
  });

  it("keeps channel notes on that channel when several channels are present", () => {
    const summary = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-05-01,North,Search,10.00,0,0,USD",
      "2024-05-02,North,Social,8.00,100,20,USD",
    ]);
    const notes = buildQualityNotes(summary);
    const searchCtr = notes.find((note) => note.scope === "channel:Search" && note.metricId === "ctr");
    assert.equal(searchCtr?.code, "rate_omitted");
    const social = qualityNotesForSelection(notes, "channel", "Social", "ctr");
    assert.equal(social.some((note) => note.scope === "channel:Search"), false);
  });

  it("does not copy one owner's packet into another owner's evidence id", () => {
    const spring = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-03-01,Spring,Search,10.00,1000,250,USD",
    ]);
    const harbor = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,20.00,2000,400,USD",
    ]);
    const left = buildEvidencePacket(ownerA, spring);
    const right = buildEvidencePacket(ownerB, harbor);
    assert.equal(left.evidenceId, ownerA);
    assert.equal(right.evidenceId, ownerB);
    assert.equal(JSON.stringify(left).includes("Harbor"), false);
    assert.equal(JSON.stringify(right).includes("Spring"), false);
  });

  it("retains one validated follow-up and stays inside the input ceiling", () => {
    const summary = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,conversions,revenue,currency",
      "2024-03-01,Spring,Search,10.00,1000,250,10,50.00,USD",
      "2024-03-02,Spring,Social,5.00,500,100,5,20.00,USD",
    ]);
    const selected = selectQuestionContext(ownerA, summary, "What is the click-through rate for Search?");
    assert.equal(selected.status, "selected");
    if (selected.status !== "selected") {
      return;
    }
    const assessment = assessMiaInput(selected.packet, selected.question, {
      question: "What is the total spend across all campaigns?",
      answer: "Total spend is 15.00 USD.",
    });
    assert.equal(assessment.withinCeiling, true);
    assert.match(assessment.request, /previous_question/);
    assert.match(assessment.request, /previous_answer/);
    assert.equal(assessment.request.includes("quality\\t"), true);
    assert.equal(assessment.request.includes("date,campaign"), false);
  });

  it("refuses a large summary before dispatch instead of dropping notes", () => {
    const summary = baseSummary();
    summary.campaigns = Array.from({ length: 400 }, (_, index) => ({
      name: `Campaign ${index} ${"x".repeat(40)}`,
      impressions: "10",
      clicks: "12",
      ctr: { kind: "omitted" as const, reason: "not_exact" as const },
      currencies: [],
    }));
    const packet = buildEvidencePacket(ownerA, summary);
    assert.ok(packet.qualityNotes.filter((note) => note.code === "rate_omitted").length >= 400);
    assert.equal(packet.qualityNotes.some((note) => note.code === "count_order"), true);
    const before = JSON.stringify(summary);
    const request = miaModelRequest(packet, null);
    assert.equal(JSON.stringify(summary), before);
    assert.equal(packet.campaigns.length, 400);
    if (request) {
      const input = JSON.parse(request).input as string;
      assert.match(input, /O\.campaign/);
      assert.equal(input.includes("Campaign 0 "), false);
      assert.equal(input.includes("x".repeat(40)), false);
    } else {
      assert.equal(assessMiaInput(packet, null, null).withinCeiling, false);
    }
  });

  it("treats an incomplete provider status as incomplete and does not invent an answer", () => {
    const parsed = readProviderResponse({
      status: "incomplete",
      output: [{ type: "message", content: [{ type: "output_text", text: "{\"facts\":[]}" }] }],
      usage: { input_tokens: 20, output_tokens: 500, input_tokens_details: { cached_tokens: 0 }, total_tokens: 520 },
    });
    assert.equal(parsed?.disposition, "incomplete");
    assert.equal(parsed?.output, null);
  });

  it("keeps absent metrics distinct from zero and keeps currencies separate", () => {
    const absent = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,USD",
      "2024-04-02,Harbor,Social,8.00,500,100,USD",
    ]);
    const absentNotes = buildQualityNotes(absent);
    assert.equal(absentNotes.some((note) => note.code === "conversions_absent"), true);
    assert.equal(absentNotes.some((note) => note.code === "revenue_absent"), true);
    assert.equal(absentNotes.some((note) => note.code === "single_date"), false);
    assert.equal(absent.conversions, undefined);
    assert.equal(absent.currencies[0]?.revenue, undefined);
    assert.equal(absentNotes.some((note) => note.message.includes("0")), false);

    const zeros = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,conversions,revenue,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,0,0.00,USD",
    ]);
    const zeroNotes = buildQualityNotes(zeros);
    assert.equal(zeroNotes.some((note) => note.code === "conversions_absent"), false);
    assert.equal(zeroNotes.some((note) => note.code === "revenue_absent"), false);
    assert.equal(zeros.conversions, "0");
    assert.equal(zeros.currencies[0]?.revenue, "0.00");
    assert.equal(zeroNotes.some((note) => note.code === "single_date"), true);

    const split = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,USD",
      "2024-04-01,Harbor,Social,8.00,500,100,EUR",
    ]);
    assert.equal(split.currencies.length, 2);
    assert.equal(split.currencies.some((money) => money.spend === "20.00"), false);
    assert.equal(buildQualityNotes(split).some((note) => note.code === "separate_currencies"), true);
    assert.deepEqual(qualityNoteMessages(split), qualityNoteMessages(split));
  });

  it("rejects a tracking column and does not treat that column as implemented tracking", () => {
    const rejected = parseCampaignCsv(new TextEncoder().encode([
      "date,campaign,channel,spend,impressions,clicks,tracking_tag,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,abc,USD",
    ].join("\n")));
    assert.equal(rejected.ok, false);
    if (!rejected.ok) {
      assert.equal(rejected.code, "unknown_header");
    }
    const notes = buildQualityNotes(csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,USD",
    ]));
    const schema = notes.find((note) => note.code === "schema_scope");
    assert.equal(schema?.class, "unknown");
    assert.equal(schema?.message.includes("tracking tag was checked"), false);
    assert.equal(schema?.message.includes("implemented"), false);
  });

  it("records a selected currency, one date, omitted rates, and count order only when the file supports them", () => {
    const selected = parseCampaignCsv(new TextEncoder().encode([
      "date,campaign,channel,spend,impressions,clicks",
      "2024-04-01,Harbor,Search,12.00,0,0",
    ].join("\n")), { currency: "USD" });
    assert.equal(selected.ok, true);
    if (!selected.ok) {
      return;
    }
    const selectedSummary = calculateEvidence(selected);
    const selectedNotes = buildQualityNotes(selectedSummary);
    assert.equal(selectedNotes.some((note) => note.code === "currency_selected"), true);
    assert.equal(selectedNotes.some((note) => note.code === "single_date"), true);
    assert.equal(selectedNotes.some((note) => note.detail === "zero_denominator"), true);
    assert.equal(selectedNotes.some((note) => note.message.includes("as zero")), false);

    const missingCurrency = parseCampaignCsv(new TextEncoder().encode([
      "date,campaign,channel,spend,impressions,clicks",
      "2024-04-01,Harbor,Search,12.00,1000,200",
    ].join("\n")));
    assert.equal(missingCurrency.ok, false);

    const invalidDate = parseCampaignCsv(new TextEncoder().encode([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2026-02-31,Harbor,Search,12.00,1000,200,USD",
    ].join("\n")));
    assert.equal(invalidDate.ok, false);

    const blankCampaign = parseCampaignCsv(new TextEncoder().encode([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,,Search,12.00,1000,200,USD",
    ].join("\n")));
    assert.equal(blankCampaign.ok, false);

    const ordered = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,conversions,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,10,USD",
    ]);
    assert.equal(buildQualityNotes(ordered).some((note) => note.code === "count_order"), false);
    assert.equal(buildQualityNotes(ordered).some((note) => note.scope === "file" && note.metricId === "ctr"), false);

    const clicksAbove = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,12.00,100,200,USD",
    ]);
    assert.equal(buildQualityNotes(clicksAbove).some((note) => note.detail === "clicks_above_impressions"), true);

    const conversionsAbove = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,conversions,currency",
      "2024-04-01,Harbor,Search,12.00,1000,10,20,USD",
    ]);
    assert.equal(buildQualityNotes(conversionsAbove).some((note) => note.detail === "conversions_above_clicks"), true);
  });

  it("names every quality token in the model instructions and marks omitted campaign detail", () => {
    const summary = csvSummary([
      "date,campaign,channel,spend,impressions,clicks,currency",
      "2024-04-01,Harbor,Search,12.00,1000,200,USD",
    ]);
    const packet = buildEvidencePacket(ownerA, summary);
    const assessment = assessMiaInput(packet, "What is the total spend across all campaigns?", null);
    assert.equal(assessment.withinCeiling, true);
    const body = JSON.parse(assessment.request) as { instructions?: string; input?: string };
    for (const token of ["S schema", "U currency", "D date", "A no conversions", "V no revenue", "M separate", "R omitted", "C order", "H no channels", "P no campaigns", "O omitted", "Not zero"]) {
      assert.equal(body.instructions?.includes(token), true);
    }
    assert.match(body.input ?? "", /quality\t/);
    assert.match(body.input ?? "", /S\.file/);
    assert.match(body.input ?? "", /A\.file\.conversions/);
    assert.equal((body.input ?? "").includes("12.00"), false);
    assert.equal(body.input?.includes("date,campaign"), false);

    const wide = baseSummary();
    wide.campaigns = Array.from({ length: 400 }, (_, index) => ({
      name: `Campaign ${index}`,
      impressions: "10",
      clicks: "1",
      ctr: { kind: "exact" as const, value: "0.1" },
      currencies: [],
    }));
    const widePacket = buildEvidencePacket(ownerA, wide);
    const wideRequest = miaModelRequest(widePacket, null);
    assert.equal(widePacket.qualityNotes.some((note) => note.code === "schema_scope"), true);
    if (wideRequest === null) {
      assert.equal(assessMiaInput(widePacket, null, null).withinCeiling, false);
    } else {
      assert.match(JSON.parse(wideRequest).input as string, /O\.campaign/);
    }
  });

  it("has no provider client during tests and refuses an unsupported recommendation", () => {
    assert.equal(miaProviderClient(), null);
    assert.equal(classifyQuestion("Should we increase the budget?")?.code, "recommendation");
    assert.equal(classifyQuestion("What is the audience age?") , null);
    const summary = baseSummary();
    const selected = selectQuestionContext(ownerA, summary, "What is the audience age?");
    assert.equal(selected.status, "refused");
  });
});

function csvSummary(lines: string[]): EvidenceSummary {
  const parsed = parseCampaignCsv(new TextEncoder().encode(lines.join("\n")));
  if (!parsed.ok) {
    throw new Error(parsed.code);
  }
  return calculateEvidence(parsed);
}

function baseSummary(): EvidenceSummary {
  return {
    calculationVersion: CALCULATION_VERSION,
    parserVersion: PARSER_VERSION,
    currencySource: "column",
    period: { start: "2024-03-01", end: "2024-03-02" },
    impressions: "10",
    clicks: "2",
    ctr: { kind: "exact", value: "0.2" },
    currencies: [{ currency: "USD", spend: "10.00", cpc: { kind: "exact", value: "5" } }],
    channels: [],
    campaigns: [],
  };
}
