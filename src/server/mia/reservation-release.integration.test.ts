import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_RESERVATION_RELEASE_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const ownerB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const requestA = "99999999-9999-4999-8999-999999999999";
const requestOther = "88888888-8888-4888-8888-888888888888";
const requestPreserved = "77777777-7777-4777-8777-777777777777";
const migration = new URL(
  "../../../supabase/migrations/20261122233000_mia_reservation_reconciliation.sql",
  import.meta.url,
);

function sliceFunction(signature: string) {
  const text = fs.readFileSync(migration, "utf8");
  const start = text.indexOf(signature);
  const end = text.indexOf("$$;", start);
  assert.ok(start > 0 && end > start);
  return text.slice(start, end + 3);
}

describe("reservation release accounting on disposable PostgreSQL 17", () => {
  it("releases one unknown hold once, leaves spent unchanged, and rejects a second subtraction", async () => {
    assert.ok(liveUrl, "NOT EXECUTED. Run npm run test:reservation-release.");
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.ok(url.hostname === "127.0.0.1" || url.hostname === "localhost");
    assert.equal(blockedPorts.has(port), false);

    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await sql.unsafe("create schema if not exists private");
      await sql.unsafe(`
        create table private.mia_request (
          id uuid primary key,
          owner_id uuid not null,
          state text not null,
          rendered_text text
        )
      `);
      await sql.unsafe(`
        create table private.mia_usage (
          accounting_ref uuid not null,
          attempt_number integer not null,
          owner_id uuid not null,
          outcome text not null,
          billing_status text not null,
          input_tokens integer,
          actual_cost numeric,
          primary key (accounting_ref, attempt_number)
        )
      `);
      await sql.unsafe(`
        create table private.mia_test_budget (
          singleton boolean primary key,
          php_reserved numeric not null,
          php_spent numeric not null,
          php_hold numeric not null,
          usd_reserved numeric not null,
          usd_spent numeric not null,
          usd_hold numeric not null
        )
      `);
      await sql.unsafe(`
        create table private.mia_reservation_reconciliation (
          accounting_ref uuid not null,
          attempt_number integer not null,
          owner_id uuid not null,
          php_released numeric not null,
          usd_released numeric not null,
          php_spent_observed numeric not null,
          usd_spent_observed numeric not null,
          reason_code text not null,
          primary key (accounting_ref, attempt_number),
          foreign key (accounting_ref, attempt_number)
            references private.mia_usage (accounting_ref, attempt_number)
        )
      `);
      await sql.unsafe(sliceFunction("create function private.count_unreconciled_mia_usage("));
      await sql.unsafe(sliceFunction("create function private.reconcile_unknown_reservation("));

      await sql.unsafe(
        `insert into private.mia_request (id, owner_id, state, rendered_text) values
          ($1, $2, 'failed', null),
          ($3, $2, 'failed', null),
          ($4, $5, 'completed', 'preserved answer')`,
        [requestA, ownerA, requestOther, requestPreserved, ownerB],
      );
      await sql.unsafe(
        `insert into private.mia_usage (
          accounting_ref, attempt_number, owner_id, outcome, billing_status, input_tokens, actual_cost
        ) values
          ($1, 1, $2, 'failed', 'unknown', null, null),
          ($3, 1, $2, 'failed', 'unknown', null, null)`,
        [requestA, ownerA, requestOther],
      );
      await sql.unsafe(
        `insert into private.mia_test_budget (
          singleton, php_reserved, php_spent, php_hold, usd_reserved, usd_spent, usd_hold
        ) values (true, 0.03872, 1.5, 0.03872, 0.00055, 0.25, 0.00055)`,
      );

      await assert.rejects(
        () => release(sql, ownerA, requestA),
        (error: unknown) => sqlState(error) === "22023",
      );
      assert.equal(await reconciliationCount(sql), 0);
      assert.equal(await reservedStillHeld(sql), true);

      await sql.unsafe("delete from private.mia_usage where accounting_ref = $1", [requestOther]);
      await sql.unsafe(
        `update private.mia_usage set billing_status = 'reported' where accounting_ref = $1`,
        [requestA],
      );
      await assert.rejects(
        () => release(sql, ownerA, requestA),
        (error: unknown) => sqlState(error) === "22023",
      );
      await sql.unsafe(
        `update private.mia_usage set billing_status = 'unknown' where accounting_ref = $1`,
        [requestA],
      );
      await assert.rejects(
        () => release(sql, ownerB, requestA),
        (error: unknown) => sqlState(error) === "P0002",
      );
      assert.equal(await reconciliationCount(sql), 0);
      assert.equal(await reservedStillHeld(sql), true);

      const first = await release(sql, ownerA, requestA);
      assert.equal(first[0].reconciled, true);
      assert.equal(first[0].already_recorded, false);
      assert.equal(Number(first[0].php_reserved), 0);
      assert.equal(Number(first[0].usd_reserved), 0);
      assert.equal(Number(first[0].php_spent), 1.5);
      assert.equal(Number(first[0].usd_spent), 0.25);
      assert.equal(await reconciliationCount(sql), 1);

      const second = await release(sql, ownerA, requestA);
      assert.equal(second[0].already_recorded, true);
      assert.equal(Number(second[0].php_reserved), 0);
      assert.equal(Number(second[0].php_spent), 1.5);
      assert.equal(await reconciliationCount(sql), 1);
      assert.equal(await reservedStillHeld(sql), false);

      await assert.rejects(
        () => release(sql, ownerB, requestA),
        (error: unknown) => sqlState(error) === "22023",
      );
      assert.equal(await reconciliationCount(sql), 1);
      assert.equal(await reservedStillHeld(sql), false);

      const [request] = await sql.unsafe(
        `select state, rendered_text is null as rendered_absent from private.mia_request where id = $1`,
        [requestA],
      );
      assert.equal(request.state, "failed");
      assert.equal(request.rendered_absent, true);
      const [usage] = await sql.unsafe(
        `select outcome, billing_status, input_tokens is null as input_absent, actual_cost is null as cost_absent
         from private.mia_usage where accounting_ref = $1`,
        [requestA],
      );
      assert.equal(usage.outcome, "failed");
      assert.equal(usage.billing_status, "unknown");
      assert.equal(usage.input_absent, true);
      assert.equal(usage.cost_absent, true);
      const [preserved] = await sql.unsafe(
        `select state, rendered_text from private.mia_request where id = $1`,
        [requestPreserved],
      );
      assert.equal(preserved.state, "completed");
      assert.equal(preserved.rendered_text, "preserved answer");
      const [budget] = await sql.unsafe(
        `select php_reserved = 0 as php_reserved_zero, usd_reserved = 0 as usd_reserved_zero,
                php_spent = 1.5 as php_spent_same, usd_spent = 0.25 as usd_spent_same,
                php_hold = 0 as php_hold_zero, usd_hold = 0 as usd_hold_zero
         from private.mia_test_budget`,
      );
      assert.equal(budget.php_reserved_zero, true);
      assert.equal(budget.usd_reserved_zero, true);
      assert.equal(budget.php_spent_same, true);
      assert.equal(budget.usd_spent_same, true);
      assert.equal(budget.php_hold_zero, true);
      assert.equal(budget.usd_hold_zero, true);
    } finally {
      await sql.end();
    }
  });
});

function release(sql: postgres.Sql, ownerId: string, requestId: string) {
  return sql.unsafe(
    `select reconciled, already_recorded,
            php_reserved::text as php_reserved,
            usd_reserved::text as usd_reserved,
            php_spent::text as php_spent,
            usd_spent::text as usd_spent
     from private.reconcile_unknown_reservation($1::uuid, $2::uuid, $3::numeric, $4::numeric, $5::text)`,
    [ownerId, requestId, "0.03872", "0.00055", "owner_authorized_unknown_billing_release"],
  );
}

function reconciliationCount(sql: postgres.Sql) {
  return sql.unsafe("select count(*)::integer as count from private.mia_reservation_reconciliation")
    .then((rows) => rows[0].count);
}

function reservedStillHeld(sql: postgres.Sql) {
  return sql.unsafe(
    `select php_reserved = 0.03872 and usd_reserved = 0.00055 and php_spent = 1.5 and usd_spent = 0.25 as held
     from private.mia_test_budget`,
  ).then((rows) => rows[0].held);
}

function sqlState(error: unknown): string {
  return error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : "";
}
