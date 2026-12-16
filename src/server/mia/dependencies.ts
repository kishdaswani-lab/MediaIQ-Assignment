import "server-only";
import {
  approveBoundedQuestionExperiment,
  approveQuestionRequest,
  approveBoundedSummaryExperiment,
  approveHarborExperiment,
  beginSummaryReplacement,
  dispatchValidatedRequest,
  ensurePerformanceSummary,
  openEvidenceQuestion,
  listEligibleUnknownReservations,
  readLatestQuestionAttempt,
  readMiaContext,
  readOwnedQuestionRequest,
  reconcileUnknownReservation,
} from "./service";

export type MiaOperations = {
  approveBoundedQuestionExperiment: typeof approveBoundedQuestionExperiment;
  approveQuestionRequest: typeof approveQuestionRequest;
  approveBoundedSummaryExperiment: typeof approveBoundedSummaryExperiment;
  approveHarborExperiment: typeof approveHarborExperiment;
  beginSummaryReplacement: typeof beginSummaryReplacement;
  ensurePerformanceSummary: typeof ensurePerformanceSummary;
  openEvidenceQuestion: typeof openEvidenceQuestion;
  dispatchValidatedRequest: typeof dispatchValidatedRequest;
  listEligibleUnknownReservations: typeof listEligibleUnknownReservations;
  readLatestQuestionAttempt: typeof readLatestQuestionAttempt;
  readMiaContext: typeof readMiaContext;
  readOwnedQuestionRequest: typeof readOwnedQuestionRequest;
  reconcileUnknownReservation: typeof reconcileUnknownReservation;
};

const realOperations: MiaOperations = {
  approveBoundedQuestionExperiment,
  approveQuestionRequest,
  approveBoundedSummaryExperiment,
  approveHarborExperiment,
  beginSummaryReplacement,
  ensurePerformanceSummary,
  openEvidenceQuestion,
  dispatchValidatedRequest,
  listEligibleUnknownReservations,
  readLatestQuestionAttempt,
  readMiaContext,
  readOwnedQuestionRequest,
  reconcileUnknownReservation,
};

let operations = realOperations;

export function miaOperations(): MiaOperations {
  return operations;
}

export function replaceMiaOperations(next?: Partial<MiaOperations>): void {
  operations = { ...realOperations, ...next };
}
