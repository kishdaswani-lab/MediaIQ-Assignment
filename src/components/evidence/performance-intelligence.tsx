"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Presentation } from "@/components/shell/view-mode-toggle";
import { currencySourceLabel, summaryViewModel } from "@/components/evidence/contracts";
import { QualityNotes } from "@/components/evidence/quality-notes";
import {
  buildPerformancePanels,
  summaryReplacementControl,
  idempotencyKeyForSubmission,
  insightForPanel,
  panelLayoutClass,
  presentSummary,
  questionAttemptDisposition,
  questionRequestInput,
  questionStatus,
  recoverTerminalResult,
  recoverUnsettledSubmission,
  selectSuggestedQuestion,
  serializeSubmission,
  submissionRecord,
  submissionStorageKey,
  summaryStatusCopy,
  visibleExchange,
  type ChartBlock,
  type QuestionStatus,
  type ExchangeSnapshot,
  type PanelFact,
  type PerformancePanel,
  type SummaryPresentation,
  type SummaryRequestSnapshot,
} from "@/components/evidence/performance-panels";
import { askMiaQuestionAction, approveQuestionRequestAction, beginSummaryReplacementAction, dispatchApprovedQuestionAction, generateMiaSummaryAction, readLatestQuestionAttemptAction } from "@/server/mia/actions";
import type { EvidenceSummary } from "@/server/evidence/types";

type QuestionAttemptView = {
  requestId: string;
  question: string;
  state: string;
  providerRequestId: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  actualCost: string | null;
  dispatchCount: number | null;
  maxDispatches: number | null;
  maxUsd: string | null;
  experimentStatus: string | null;
};

type PreparedQuestion = {
  requestId: string;
  question: string;
  approved: boolean;
};

function preparedFromAttempt(attempt: QuestionAttemptView | null): PreparedQuestion | null {
  if (!attempt || attempt.state !== "validating") {
    return null;
  }
  return {
    requestId: attempt.requestId,
    question: attempt.question,
    approved: attempt.experimentStatus === "approved" || attempt.experimentStatus === "active",
  };
}

export function PerformanceIntelligence({
  evidenceId,
  summary,
  summaryRequest,
  summaryFailure,
  exchange,
  questionAttempt,
}: {
  evidenceId: string;
  summary: EvidenceSummary;
  summaryRequest: SummaryRequestSnapshot | null;
  summaryFailure: string | null;
  exchange: ExchangeSnapshot;
  questionAttempt: QuestionAttemptView | null;
}) {
  const built = buildPerformancePanels(summary);
  const model = summaryViewModel(summary);
  const [request, setRequest] = useState(summaryRequest);
  const [failure, setFailure] = useState(summaryFailure);
  const [prepared, setPrepared] = useState<PreparedQuestion | null>(preparedFromAttempt(questionAttempt));
  const [savedExchange, setSavedExchange] = useState(exchange);
  const [summaryPending, setSummaryPending] = useState(false);
  const [replacementPending, setReplacementPending] = useState(false);
  const [previousAttempt, setPreviousAttempt] = useState<{ requestId: string; message: string } | null>(null);
  const generationLock = useRef(false);
  const replacementLock = useRef(false);
  const status = presentSummary(request, failure, built.panels.map((panel) => panel.id));

  async function generateSummary() {
    if (generationLock.current) {
      return;
    }
    generationLock.current = true;
    setSummaryPending(true);
    try {
      const result = await generateMiaSummaryAction({ evidenceId });
      if (result.ok) {
        setRequest({
          requestId: result.request.requestId,
          requestType: result.request.requestType,
          state: result.request.state,
          renderedText: result.request.renderedText,
          failureCategory: result.request.failureCategory,
          availability: result.request.availability,
        });
        setFailure(null);
      } else {
        setFailure(result.message);
      }
    } finally {
      generationLock.current = false;
      setSummaryPending(false);
    }
  }

  async function beginReplacement() {
    if (replacementLock.current || generationLock.current) {
      return;
    }
    replacementLock.current = true;
    setReplacementPending(true);
    const prior = request?.state === "refused" && request.renderedText
      ? { requestId: request.requestId, message: request.renderedText }
      : null;
    try {
      const result = await beginSummaryReplacementAction({ evidenceId });
      if (result.ok && result.request.requestId !== prior?.requestId) {
        setPreviousAttempt(prior);
        setRequest({
          requestId: result.request.requestId,
          requestType: result.request.requestType,
          state: result.request.state,
          renderedText: result.request.renderedText,
          failureCategory: result.request.failureCategory,
          availability: result.request.availability,
          replacementEligible: false,
        });
        setFailure(null);
      } else if (!result.ok) {
        setFailure(result.message);
      }
    } finally {
      replacementLock.current = false;
      setReplacementPending(false);
    }
  }

  const shared = {
    evidenceId,
    status,
    exchange: savedExchange,
    onExchange: setSavedExchange,
    onGenerateSummary: generateSummary,
    summaryPending,
    replacementEligible: request?.replacementEligible === true,
    replacementPending,
    onBeginReplacement: beginReplacement,
    previousAttempt,
    onPrepared: setPrepared,
  };

  return (
    <div className="space-y-6">
      <p className="text-sm leading-6 text-muted">{currencySourceLabel(model.currencySource)}</p>
      <QualityNotes summary={summary} />
      <Presentation
        guided={<PanelList mode="guided" panels={built.panels} modelVersions={null} {...shared} />}
        advanced={
          <PanelList
            mode="advanced"
            panels={built.panels}
            modelVersions={{ parserVersion: model.parserVersion, calculationVersion: model.calculationVersion }}
            {...shared}
          />
        }
      />
      <LatestExchange exchange={savedExchange} />
      <QuestionApproval
        evidenceId={evidenceId}
        prepared={prepared}
        attempt={questionAttempt}
        onApproved={() => setPrepared((current) => current ? { ...current, approved: true } : current)}
        onAnswer={(next) => setSavedExchange(next)}
      />
    </div>
  );
}

function PanelList({
  mode,
  panels,
  modelVersions,
  evidenceId,
  status,
  exchange,
  onExchange,
  onGenerateSummary,
  summaryPending,
  replacementEligible,
  replacementPending,
  onBeginReplacement,
  previousAttempt,
  onPrepared,
}: {
  mode: "guided" | "advanced";
  panels: PerformancePanel[];
  modelVersions: { parserVersion: string; calculationVersion: string } | null;
  evidenceId: string;
  status: SummaryPresentation;
  exchange: ExchangeSnapshot;
  onExchange: (exchange: ExchangeSnapshot) => void;
  onGenerateSummary: () => void;
  summaryPending: boolean;
  replacementEligible: boolean;
  replacementPending: boolean;
  onBeginReplacement: () => void;
  previousAttempt: { requestId: string; message: string } | null;
  onPrepared: (question: PreparedQuestion) => void;
}) {
  return (
    <div className="space-y-6">
      {modelVersions ? (
        <dl className="grid gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm sm:grid-cols-2">
          <Fact term="Parser version" value={modelVersions.parserVersion} muted={false} />
          <Fact term="Calculation version" value={modelVersions.calculationVersion} muted={false} />
        </dl>
      ) : null}
      {panels.map((panel) => (
        <section key={panel.id} className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-sm" aria-labelledby={`${panel.id}-title`}>
          <h2 id={`${panel.id}-title`} className="text-base font-semibold">{panel.title}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{panel.guidedCaption}</p>
          <div className={`mt-4 ${panelLayoutClass}`}>
            <div className="min-w-0 space-y-4">
              <FactList facts={panel.facts} />
              {panel.charts.map((chart) => (
                <Chart key={chart.id} chart={chart} />
              ))}
            </div>
            <PanelMia
              panel={panel}
              mode={mode}
              status={status}
              summaryPending={summaryPending}
              onGenerateSummary={onGenerateSummary}
              replacementEligible={replacementEligible}
              replacementPending={replacementPending}
              onBeginReplacement={onBeginReplacement}
              previousAttempt={previousAttempt}
              evidenceId={evidenceId}
              exchange={exchange}
              onExchange={onExchange}
              onPrepared={onPrepared}
            />
          </div>
        </section>
      ))}
    </div>
  );
}

function PanelMia({
  panel,
  mode,
  status,
  summaryPending,
  onGenerateSummary,
  replacementEligible,
  replacementPending,
  onBeginReplacement,
  previousAttempt,
  evidenceId,
  exchange,
  onExchange,
  onPrepared,
}: {
  panel: PerformancePanel;
  mode: "guided" | "advanced";
  status: SummaryPresentation;
  summaryPending: boolean;
  onGenerateSummary: () => void;
  replacementEligible: boolean;
  replacementPending: boolean;
  onBeginReplacement: () => void;
  previousAttempt: { requestId: string; message: string } | null;
  evidenceId: string;
  exchange: ExchangeSnapshot;
  onExchange: (exchange: ExchangeSnapshot) => void;
  onPrepared: (question: PreparedQuestion) => void;
}) {
  const copy = summaryStatusCopy(status, panel.id);
  const insight = insightForPanel(status, panel.id);
  const canGenerate = status.kind === "initialization_failed"
    || status.kind === "initializing"
    || (status.kind === "awaiting_provider" && status.state === "validating");
  const replacement = panel.id === "performance_overview" ? summaryReplacementControl(replacementEligible && !canGenerate) : null;

  return (
    <div className="min-w-0 space-y-4">
      <div role="status">
        <h3 className="text-sm font-semibold">{copy.title}</h3>
        {status.kind === "completed" && panel.id === "performance_overview" ? (
          <p className="mt-1 text-sm leading-6 text-muted">This is the saved summary. Opening this page does not generate a new one. Generate AI Summary appears only when a new attempt is ready.</p>
        ) : null}
        <p className="mt-1 text-sm leading-6 text-muted">{copy.body}</p>
        {mode === "advanced" && insight
          ? insight.observations.map((observation) => (
            <p key={observation.text} className="mt-2 text-sm leading-6">
              {observation.text}
              {observation.metrics.length > 0 ? (
                <span className="mt-1 block text-muted">Evidence: {observation.metrics.join(", ")}</span>
              ) : null}
            </p>
          ))
          : null}
        {status.requestId && mode === "advanced" ? (
          <p className="mt-2 text-xs leading-5 text-muted">Shared summary request {status.requestId}</p>
        ) : null}
        {panel.id === "performance_overview" && previousAttempt && previousAttempt.requestId !== status.requestId ? (
          <p className="mt-2 text-sm leading-6 text-muted">Previous summary attempt: {previousAttempt.message}</p>
        ) : null}
      </div>
      {replacement ? (
        <div>
          <p className="text-sm leading-6 text-muted">{replacement.explanation}</p>
          <button
            type="button"
            className="mt-3 rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-60"
            onClick={onBeginReplacement}
            disabled={replacementPending}
          >
            {replacementPending ? "Starting a new summary attempt…" : replacement.label}
          </button>
        </div>
      ) : null}
      {canGenerate ? (
        <button
          type="button"
          className="rounded-full border border-line px-4 py-2 text-sm font-semibold"
          onClick={onGenerateSummary}
          disabled={summaryPending}
        >
          {summaryPending ? "Generating summary…" : "Generate AI Summary"}
        </button>
      ) : null}
      <PanelQuestion
        evidenceId={evidenceId}
        panelId={panel.id}
        panelTitle={panel.title}
        suggestions={copy.suggestions}
        exchange={exchange}
        onExchange={onExchange}
        onPrepared={panel.id === "performance_overview" ? onPrepared : undefined}
      />
    </div>
  );
}

function PanelQuestion({
  evidenceId,
  panelId,
  panelTitle,
  suggestions,
  exchange,
  onExchange,
  onPrepared,
}: {
  evidenceId: string;
  panelId: string;
  panelTitle: string;
  suggestions: string[];
  exchange: ExchangeSnapshot;
  onExchange: (exchange: ExchangeSnapshot) => void;
  onPrepared?: (question: PreparedQuestion) => void;
}) {
  const [text, setText] = useState("");
  const [requestState, setRequestState] = useState<QuestionStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const fieldId = `question-${panelId}`;
  const storageKey = submissionStorageKey(evidenceId, panelId);

  useEffect(() => {
    const saved = recoverTerminalResult(window.sessionStorage.getItem(storageKey));
    if (!saved) {
      return;
    }
    let cancelled = false;
    askMiaQuestionAction(questionRequestInput(evidenceId, saved.text, saved.key))
      .then((result) => {
        if (cancelled || !result.ok) {
          return;
        }
        if (result.request.state === "validating" && onPrepared) {
          onPrepared({ requestId: result.request.requestId, question: saved.text, approved: false });
        }
        setRequestState(questionStatus({
          state: result.request.state,
          renderedText: result.request.renderedText,
          failureCategory: result.request.failureCategory,
        }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [evidenceId, onPrepared, storageKey]);

  function remember(next: ReturnType<typeof submissionRecord>) {
    window.sessionStorage.setItem(storageKey, serializeSubmission(next));
  }

  function chooseSuggestion(suggestion: string) {
    const selected = selectSuggestedQuestion(suggestions, suggestion);
    if (!selected || selected.requestCreated) {
      return;
    }
    setText(selected.text);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || text.trim().length === 0) {
      return;
    }
    const stored = recoverUnsettledSubmission(window.sessionStorage.getItem(storageKey));
    const existingKey = idempotencyKeyForSubmission(stored, text);
    const idempotencyKey = existingKey ?? crypto.randomUUID();
    const attempt = submissionRecord(idempotencyKey, text, false);
    remember(attempt);
    setPending(true);
    setError(null);
    try {
      const result = await askMiaQuestionAction(questionRequestInput(evidenceId, text, idempotencyKey));
      const disposition = questionAttemptDisposition(result);
      const status = result.ok
        ? questionStatus({
          state: result.request.state,
          renderedText: result.request.renderedText ?? result.request.classification?.message ?? null,
          failureCategory: result.request.failureCategory,
        })
        : null;
      remember({
        ...submissionRecord(idempotencyKey, text, disposition === "settled"),
        ...(status?.tone === "failed"
          ? { state: "failed" as const, renderedText: null, failureCategory: status.message }
          : {}),
      });
      if (!result.ok) {
        setError(result.message);
        onExchange(visibleExchange(exchange, null, false));
        return;
      }
      onExchange(visibleExchange(exchange, result.exchange, true));
      if (result.request.state === "validating" && onPrepared) {
        onPrepared({ requestId: result.request.requestId, question: text.trim(), approved: false });
      }
      if (status) {
        setRequestState(status);
      }
    } catch {
      remember(submissionRecord(idempotencyKey, text, false));
      setError("The question could not be confirmed. Submit it again to reuse this attempt.");
      onExchange(visibleExchange(exchange, null, false));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="min-w-0 space-y-3" onSubmit={submit}>
      <label className="block text-sm font-semibold" htmlFor={fieldId}>
        Ask about {panelTitle.toLowerCase()}
      </label>
      <p className="text-sm leading-6 text-muted">Questions are saved for this evidence file.</p>
      {suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="rounded-full border border-line px-3 py-1.5 text-left text-sm"
              onClick={() => chooseSuggestion(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      <textarea
        id={fieldId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={3}
        className="w-full min-w-0 rounded-2xl border border-line px-3 py-2 text-sm leading-6"
      />
      <button
        type="submit"
        className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        disabled={pending || text.trim().length === 0}
      >
        {pending ? "Checking this question…" : "Review question"}
      </button>
      {error ? <p className="text-sm text-red-800" role="alert">{error}</p> : null}
      {requestState ? (
        <p className="text-sm leading-6" role={requestState.tone === "failed" ? "alert" : "status"}>
          <span className="font-semibold">
            {requestState.tone === "refused" ? "Refusal" : requestState.tone === "pending" ? "Question pending" : requestState.tone === "failed" ? "Question failed" : "Response"}
          </span>
          {` ${requestState.message}`}
        </p>
      ) : null}
    </form>
  );
}

function LatestExchange({ exchange }: { exchange: ExchangeSnapshot }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm" aria-labelledby="latest-exchange-title">
      <h2 id="latest-exchange-title" className="text-base font-semibold">Latest exchange</h2>
      {exchange.question ? (
        <dl className="mt-4 grid gap-4">
          <Fact term="Question" value={exchange.question} muted={false} />
          <Fact term="Answer" value={exchange.answer ?? "No answer is stored."} muted={exchange.answer === null} />
        </dl>
      ) : (
        <p className="mt-2 text-sm leading-6 text-muted">No question has been saved for this evidence.</p>
      )}
    </section>
  );
}

function QuestionApproval({
  evidenceId,
  prepared,
  attempt,
  onApproved,
  onAnswer,
}: {
  evidenceId: string;
  prepared: PreparedQuestion | null;
  attempt: QuestionAttemptView | null;
  onApproved: () => void;
  onAnswer: (exchange: ExchangeSnapshot) => void;
}) {
  const lock = useRef(false);
  const [pending, setPending] = useState<"approve" | "send" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [usage, setUsage] = useState(attempt);
  const visibleUsage = usage && (!prepared || usage.requestId === prepared.requestId) ? usage : null;
  if (!prepared && !visibleUsage?.actualCost) {
    return null;
  }
  async function approve() {
    if (!prepared || lock.current || prepared.approved) {
      return;
    }
    lock.current = true;
    setPending("approve");
    setFailure(null);
    try {
      const result = await approveQuestionRequestAction({ requestId: prepared.requestId });
      if (result.ok) {
        onApproved();
        return;
      }
      setFailure(result.message);
    } finally {
      lock.current = false;
      setPending(null);
    }
  }
  async function send() {
    if (!prepared?.approved || lock.current) {
      return;
    }
    lock.current = true;
    setPending("send");
    setFailure(null);
    try {
      const result = await dispatchApprovedQuestionAction({ evidenceId, requestId: prepared.requestId });
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      onAnswer(result.exchange);
      const latest = await readLatestQuestionAttemptAction({ evidenceId });
      if (latest.ok) {
        setUsage(latest.attempt);
      }
    } finally {
      lock.current = false;
      setPending(null);
    }
  }
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm" aria-labelledby="question-approval-title">
      <h2 id="question-approval-title" className="text-base font-semibold">{prepared ? "Question approval" : "Question usage"}</h2>
      {prepared ? (
        <>
          <dl className="mt-3 space-y-2 text-sm leading-6">
            <div><dt className="font-semibold">Evidence</dt><dd className="font-mono">{evidenceId}</dd></div>
            <div><dt className="font-semibold">Question</dt><dd>{prepared.question}</dd></div>
            <div><dt className="font-semibold">Operation</dt><dd>Ask MIA to answer this question from the saved evidence.</dd></div>
            <div><dt className="font-semibold">Dispatch limit</dt><dd>1 provider request</dd></div>
            <div><dt className="font-semibold">Maximum cost</dt><dd>USD 0.00055</dd></div>
          </dl>
          <p className="mt-3 text-sm leading-6 text-muted">This approval covers only this question on this evidence. It does not send the question, and it does not approve a later question.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" onClick={approve} disabled={pending !== null || prepared.approved}>
              {pending === "approve" ? "Approving this question…" : prepared.approved ? "Question approved" : "Approve this question"}
            </button>
            <button type="button" className="rounded-full border border-line px-4 py-2 text-sm font-semibold disabled:opacity-60" onClick={send} disabled={!prepared.approved || pending !== null}>
              {pending === "send" ? "Sending question…" : "Send this question"}
            </button>
          </div>
        </>
      ) : null}
      {failure ? <p className="mt-3 text-sm text-red-800" role="alert">{failure}</p> : null}
      {visibleUsage?.actualCost ? (
        <dl className="mt-4 space-y-1 text-sm leading-6">
          <div><dt className="inline font-semibold">Recorded cost </dt><dd className="inline">USD {visibleUsage.actualCost}</dd></div>
          <div><dt className="inline font-semibold">Input tokens </dt><dd className="inline">{visibleUsage.inputTokens ?? "not recorded"}</dd></div>
          <div><dt className="inline font-semibold">Output tokens </dt><dd className="inline">{visibleUsage.outputTokens ?? "not recorded"}</dd></div>
          <div><dt className="inline font-semibold">Provider request </dt><dd className="inline font-mono">{visibleUsage.providerRequestId ?? "not recorded"}</dd></div>
          <div><dt className="inline font-semibold">Dispatches </dt><dd className="inline">{visibleUsage.dispatchCount ?? "not recorded"} of {visibleUsage.maxDispatches ?? 1}</dd></div>
        </dl>
      ) : null}
    </section>
  );
}

function Chart({ chart }: { chart: ChartBlock }) {
  return (
    <figure className="min-w-0" aria-label={chart.title}>
      <figcaption className="text-sm font-semibold">{chart.title}</figcaption>
      <p className="mt-1 text-sm leading-6 text-muted">{chart.caption}</p>
      <ul className="mt-3 space-y-3">
        {chart.bars.map((bar) => (
          <li key={`${chart.id}-${bar.label}`} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">{bar.label}</span>
              <span className="shrink-0 font-mono">{bar.valueLabel}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div className="h-2 rounded-full bg-accent" style={{ width: bar.width }} />
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function FactList({ facts }: { facts: PanelFact[] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {facts.map((fact) => (
        <Fact key={fact.term} term={fact.term} value={fact.value} muted={fact.muted} />
      ))}
    </dl>
  );
}

function Fact({ term, value, muted }: { term: string; value: string; muted: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{term}</dt>
      <dd className={`mt-1 break-words text-sm leading-6 ${muted ? "text-muted" : "font-mono text-ink"}`}>{value}</dd>
    </div>
  );
}
