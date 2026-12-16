export const HARBOR_EXPERIMENT_OWNER_ID = "3adf254b-abf2-4ec6-a5da-2dd512d6d19c";
export const HARBOR_EXPERIMENT_EVIDENCE_ID = "287359bb-62c6-445b-af8b-4e0c0e6e9301";
export const HARBOR_EXPERIMENT_ID = "a39e0001-39e0-49e0-89e0-000000000039";

export const boundedSummaryExperimentLimits = {
  provider: "openai",
  model: "gpt-6-luna",
  endpoint: "https://api.openai.com/v1/responses",
  maxDispatches: 1,
  maxUsd: "0.00055",
} as const;

export const harborExperimentLimits = {
  provider: "openai",
  model: "gpt-6-luna",
  endpoint: "https://api.openai.com/v1/responses",
  maxDispatches: 3,
  maxUsd: "0.01",
} as const;

export const harborExperimentApprovalCopy = {
  title: "Approve experiment",
  explanation: "Approve the one Harbor experiment before asking MIA. It allows three questions and a USD 0.01 cap. Approving does not send a question.",
  pending: "Approving experiment…",
  approved: "Experiment approved.",
  alreadyApproved: "This experiment is already approved.",
} as const;

export function harborExperimentApprovalMessage(resultCode: "approved" | "already_approved") {
  return resultCode === "already_approved"
    ? harborExperimentApprovalCopy.alreadyApproved
    : harborExperimentApprovalCopy.approved;
}
