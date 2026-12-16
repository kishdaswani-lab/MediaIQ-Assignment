import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { accessDecision, type AuthContext } from "../auth/policy";
import { replaceEvidenceActionDependencies } from "../evidence/action-dependencies";
import type { AuthSnapshot } from "../auth/session";
import { rowsFromRpcPayload } from "../db/session-query";
import { reconcileMiaReservationAction } from "./actions";
import { replaceMiaOperations } from "./dependencies";
import {
  interpretReservationRelease,
  MiaServiceError,
  reconcileUnknownReservation,
  replaceMiaDatabase,
} from "./service";

const userA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const requestId = "99999999-9999-4999-8999-999999999999";

type Call = { text: string; values: unknown[] };

afterEach(() => {
  replaceMiaDatabase();
  replaceMiaOperations();
  replaceEvidenceActionDependencies();
});

describe("reservation release response normalization", () => {
  it("accepts numeric zero, a positive balance, and decimal text", () => {
    assert.deepEqual(interpretReservationRelease(balanceRow(0, 0, 0, 0)), zeroResult(false));
    assert.deepEqual(interpretReservationRelease(balanceRow("0", "0.00", "0.0", "0")), zeroResult(false));
    assert.deepEqual(interpretReservationRelease(balanceRow("0.00000", "0.00000", "0.00000", "0.00000")), zeroResult(false));
    assert.deepEqual(
      interpretReservationRelease({
        reconciled: true,
        already_recorded: true,
        php_reserved: 1.25,
        usd_reserved: "0.5",
        php_spent: 2,
        usd_spent: "0.10",
      }),
      {
        alreadyRecorded: true,
        phpReserved: "1.25",
        usdReserved: "0.5",
        phpSpent: "2",
        usdSpent: "0.1",
      },
    );
  });

  it("rejects null, undefined, false, empty, and unexpected shapes", () => {
    for (const row of [
      null,
      undefined,
      false,
      "",
      "0",
      0,
      [],
      {},
      { reconciled: false, already_recorded: false, php_reserved: 0, usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: "false", php_reserved: 0, usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: false, php_reserved: null, usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: false, php_reserved: false, usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: false, php_reserved: "0.03872 ", usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: false, php_reserved: "1e-7", usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: false, php_reserved: Number.NaN, usd_reserved: 0, php_spent: 0, usd_spent: 0 },
      { reconciled: true, already_recorded: false, php_reserved: { amount: 0 }, usd_reserved: 0, php_spent: 0, usd_spent: 0 },
    ]) {
      assert.equal(interpretReservationRelease(row), null);
    }
  });

  it("keeps one RPC row and drops a bare numeric zero payload", () => {
    const row = balanceRow(0, 0, 0, 0);
    assert.deepEqual(rowsFromRpcPayload([row]), [row]);
    assert.deepEqual(rowsFromRpcPayload(row), [row]);
    assert.deepEqual(rowsFromRpcPayload([]), []);
    assert.deepEqual(rowsFromRpcPayload(0), []);
    assert.deepEqual(rowsFromRpcPayload(false), []);
    assert.deepEqual(rowsFromRpcPayload(null), []);
    assert.deepEqual(rowsFromRpcPayload(undefined), []);
  });
});

describe("reservation release behavior", () => {
  it("reports a committed zero balance without another release call", async () => {
    const calls = installCalls([balanceRow(0, 0, 0, 0)]);
    const result = await reconcileUnknownReservation(userA, requestId, "0.03872", "0.00055");
    assert.deepEqual(result, zeroResult(false));
    assert.equal(calls.filter((call) => call.text.includes("reconcile_unknown_reservation")).length, 1);
    assert.equal(calls.some((call) => call.text.includes("list_eligible_mia_reservations")), false);
    assert.equal(result.phpSpent, "0");
  });

  it("reports a positive remaining balance from numeric fields", async () => {
    const calls = installCalls([{
      reconciled: true,
      already_recorded: false,
      php_reserved: 1.25,
      usd_reserved: 0.5,
      php_spent: 2,
      usd_spent: 0.1,
    }]);
    const result = await reconcileUnknownReservation(userA, requestId, "0.03872", "0.00055");
    assert.equal(result.phpReserved, "1.25");
    assert.equal(result.usdReserved, "0.5");
    assert.equal(result.phpSpent, "2");
    assert.equal(result.usdSpent, "0.1");
    assert.equal(calls.length, 1);
  });

  it("does not release again when the database rejects the call", async () => {
    for (const code of ["P0002", "22023"]) {
      const calls = installThrow(code);
      await assert.rejects(
        () => reconcileUnknownReservation(userA, requestId, "0.03872", "0.00055"),
        (error: unknown) => error instanceof MiaServiceError
          && (code === "P0002" ? error.kind === "not_found" : error.kind === "invalid"),
      );
      assert.equal(calls.length, 1);
      assert.equal(calls[0].text.includes("reconcile_unknown_reservation"), true);
    }
  });

  it("reads the hold after an empty or malformed response and does not release twice", async () => {
    const calls = installSequence([
      [],
      [eligibleRow()],
    ]);
    await assert.rejects(
      () => reconcileUnknownReservation(userA, requestId, "0.03872", "0.00055"),
      (error: unknown) => error instanceof MiaServiceError
        && error.kind === "invalid"
        && error.message === "The reservation release was not completed. The reserved amount is unchanged.",
    );
    assert.equal(calls.filter((call) => call.text.includes("reconcile_unknown_reservation")).length, 1);
    assert.equal(calls.filter((call) => call.text.includes("list_eligible_mia_reservations")).length, 1);
  });

  it("confirms an unreadable committed release from the absence of the hold", async () => {
    const calls = installSequence([[{ reconciled: "yes" }], []]);
    await assert.rejects(
      () => reconcileUnknownReservation(userA, requestId, "0.03872", "0.00055"),
      (error: unknown) => error instanceof MiaServiceError
        && error.kind === "unconfirmed"
        && error.message.includes("will not be sent automatically"),
    );
    assert.equal(calls.filter((call) => call.text.includes("reconcile_unknown_reservation")).length, 1);
  });

  it("does not send a second release when the response fails in transit", async () => {
    const calls = installSequence([new Error("socket hang up"), []]);
    await assert.rejects(
      () => reconcileUnknownReservation(userA, requestId, "0.03872", "0.00055"),
      (error: unknown) => error instanceof MiaServiceError && error.kind === "unconfirmed",
    );
    assert.equal(calls.filter((call) => call.text.includes("reconcile_unknown_reservation")).length, 1);
    assert.equal(calls.filter((call) => call.text.includes("list_eligible_mia_reservations")).length, 1);
  });

  it("returns the verified zero balance through the signed-in action", async () => {
    installCalls([balanceRow(0, 0, "0", 0)]);
    replaceEvidenceActionDependencies({
      session: async () => gate(protectedUser(userA)),
    });
    const result = await reconcileMiaReservationAction({
      requestId,
      phpAmount: "0.03872",
      usdAmount: "0.00055",
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.phpReserved, "0");
      assert.equal(result.usdReserved, "0");
      assert.equal(result.phpSpent, "0");
      assert.equal(result.usdSpent, "0");
      assert.equal(result.alreadyRecorded, false);
    }
  });
});

function zeroResult(alreadyRecorded: boolean) {
  return {
    alreadyRecorded,
    phpReserved: "0",
    usdReserved: "0",
    phpSpent: "0",
    usdSpent: "0",
  };
}

function balanceRow(phpReserved: unknown, usdReserved: unknown, phpSpent: unknown, usdSpent: unknown) {
  return {
    reconciled: true,
    already_recorded: false,
    php_reserved: phpReserved,
    usd_reserved: usdReserved,
    php_spent: phpSpent,
    usd_spent: usdSpent,
  };
}

function eligibleRow() {
  return {
    request_id: requestId,
    attempt_number: 1,
    billing_status: "unknown",
    php_amount: "0.03872",
    usd_amount: "0.00055",
  };
}

function installCalls(row: unknown): Call[] {
  return installSequence([row]);
}

function installThrow(code: string): Call[] {
  return installSequence([Object.assign(new Error("rejected"), { code })]);
}

function installSequence(steps: unknown[]): Call[] {
  const calls: Call[] = [];
  replaceMiaDatabase(() => async (strings, ...values) => {
    calls.push({ text: strings.join(" "), values: [...values] });
    const next = steps.shift();
    if (next instanceof Error) {
      throw next;
    }
    if (next === undefined) {
      return [];
    }
    return Array.isArray(next) ? next : [next];
  });
  return calls;
}

function gate(snapshot: AuthSnapshot): AuthSnapshot {
  const context: AuthContext = {
    hasSession: true,
    emailConfirmed: snapshot.emailConfirmed,
    assurance: snapshot.assurance,
    verifiedTotp: snapshot.verifiedTotp,
  };
  const decision = accessDecision(context, "/");
  if (!decision.allow) {
    throw Object.assign(new Error("redirect"), { redirectTo: decision.redirectTo });
  }
  return snapshot;
}

function protectedUser(userId: string): AuthSnapshot {
  return {
    userId,
    email: `${userId}@example.com`,
    emailConfirmed: true,
    assurance: "aal2",
    verifiedTotp: true,
  };
}
