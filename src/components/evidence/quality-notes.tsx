import { qualityNoteMessages } from "@/server/evidence/quality-notes";
import type { EvidenceSummary } from "@/server/evidence/types";

export function QualityNotes({ summary }: { summary: EvidenceSummary }) {
  const messages = qualityNoteMessages(summary);
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold">Quality notes</h2>
      <p className="mt-2 text-sm leading-6 text-muted">
        These notes describe the saved file. They are limits of the evidence, not recommendations.
      </p>
      <ul className="mt-4 space-y-2">
        {messages.map((message, index) => (
          <li key={`${index}-${message}`} className="text-sm leading-6">
            {message}
          </li>
        ))}
      </ul>
    </section>
  );
}
