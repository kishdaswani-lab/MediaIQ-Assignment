"use client";

import { useRef, useState } from "react";
import { approveBoundedSummaryExperimentAction } from "@/server/mia/actions";
import { HARBOR_EXPERIMENT_EVIDENCE_ID } from "@/server/mia/harbor-experiment";

const copy = {
  title: "Approve summary experiment",
  explanation: "Approve one summary request for this file. It allows one provider request and a USD 0.00055 cap. Approving does not generate the summary.",
  pending: "Approving summary experiment…",
  approved: "Summary experiment approved.",
  alreadyApproved: "This summary experiment is already approved.",
} as const;

export function ApproveSummaryExperimentControl({ evidenceId }: { evidenceId: string }) {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  if (evidenceId === HARBOR_EXPERIMENT_EVIDENCE_ID) {
    return null;
  }

  async function approve() {
    if (lock.current || success) {
      return;
    }
    lock.current = true;
    setPending(true);
    setFailure(null);
    try {
      const result = await approveBoundedSummaryExperimentAction({ evidenceId });
      if (result.ok && (result.resultCode === "approved" || result.resultCode === "already_approved")) {
        setSuccess(result.resultCode === "already_approved" ? copy.alreadyApproved : copy.approved);
        return;
      }
      setFailure(result.ok ? "The summary experiment could not be approved." : result.message);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm" aria-labelledby="approve-summary-experiment-title">
      <h2 id="approve-summary-experiment-title" className="text-base font-semibold">
        {copy.title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{copy.explanation}</p>
      <button
        type="button"
        className="mt-4 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        onClick={approve}
        disabled={pending || success !== null}
        aria-busy={pending}
      >
        {pending ? copy.pending : copy.title}
      </button>
      {success ? (
        <p className="mt-3 text-sm leading-6" role="status">
          {success}
        </p>
      ) : null}
      {failure ? (
        <p className="mt-3 text-sm text-red-800" role="alert">
          {failure}
        </p>
      ) : null}
    </section>
  );
}
