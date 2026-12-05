export const livenessPath = "/api/health";

export type LivenessReport = {
  status: "live";
  service: "campaign-evidence-explainer";
  checks: {
    process: "ok";
  };
};

// Process liveness only. This does not check the database, authentication,
// or a model provider, and it must not report those as healthy.
export function livenessReport(): LivenessReport {
  return {
    status: "live",
    service: "campaign-evidence-explainer",
    checks: {
      process: "ok",
    },
  };
}
