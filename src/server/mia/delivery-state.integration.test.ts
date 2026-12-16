import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import postgres from "postgres";

const liveUrl = process.env.MEDIAIQ_DELIVERY_STATE_TEST_URL;
const blockedPorts = new Set([54322, 54329, 54330, 54331, 54332, 54333, 54334]);
const ownerA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const requestA = "99999999-9999-4999-8999-999999999999";

describe("delivery state migration on disposable PostgreSQL 17", () => {
  it("stores the delivery stage and refuses to release an ambiguous failure", async () => {
    assert.ok(liveUrl, "NOT EXECUTED. Run npm run test:delivery-state.");
    const url = new URL(liveUrl);
    const port = Number(url.port);
    assert.ok(url.hostname === "127.0.0.1" || url.hostname === "localhost");
    assert.equal(blockedPorts.has(port), false);
    const sql = postgres(liveUrl, { max: 1, onnotice: () => undefined });
    try {
      await sql.unsafe(`
        create schema if not exists private;
        create role mediaiq_evidence_owner nologin;
        create role mediaiq_evidence_writer nologin;
        create role anon nologin;
        create role authenticated nologin;
        create role service_role nologin;
        grant usage, create on schema private to mediaiq_evidence_owner;
        create function private.current_session_owner() returns uuid
        language sql stable set search_path = ''
        as $$ select nullif(pg_catalog.current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create table private.mia_request (
          id uuid primary key,
          owner_id uuid not null,
          state text not null,
          failure_category text
        );
        create table private.mia_usage (
          accounting_ref uuid not null,
          attempt_number integer not null,
          owner_id uuid not null,
          outcome text not null,
          billing_status text not null,
          transport_outcome text,
          primary key (accounting_ref, attempt_number)
        );
        create table private.mia_test_budget (
          singleton boolean primary key,
          php_reserved numeric not null,
          php_spent numeric not null,
          php_hold numeric not null,
          usd_reserved numeric not null,
          usd_spent numeric not null,
          usd_hold numeric not null
        );
        create table private.mia_reservation_reconciliation (
          accounting_ref uuid not null,
          attempt_number integer not null,
          owner_id uuid not null,
          primary key (accounting_ref, attempt_number)
        );
        create function private.count_unreconciled_mia_usage()
        returns table (unreconciled_unknown integer, processing_usage integer)
        language sql set search_path = ''
        as $$ select 0, 0 $$;
        create function private.reconcile_unknown_reservation(
          p_owner_id uuid, p_request_id uuid, p_php_amount numeric, p_usd_amount numeric, p_reason_code text
        ) returns table (
          reconciled boolean, already_recorded boolean, php_reserved numeric, usd_reserved numeric, php_spent numeric, usd_spent numeric
        ) language sql set search_path = ''
        as $$ select true, false, 0::numeric, 0::numeric, 0::numeric, 0::numeric $$;
        alter table private.mia_request owner to mediaiq_evidence_owner;
        alter table private.mia_usage owner to mediaiq_evidence_owner;
        grant select on private.mia_request, private.mia_usage, private.mia_reservation_reconciliation to mediaiq_evidence_owner;
        alter function private.current_session_owner() owner to mediaiq_evidence_owner;
        alter function private.count_unreconciled_mia_usage() owner to mediaiq_evidence_owner;
        alter function private.reconcile_unknown_reservation(uuid, uuid, numeric, numeric, text) owner to mediaiq_evidence_owner;
      `);
      const migration = fs.readFileSync(new URL(
        "../../../supabase/migrations/20261210180000_mia_delivery_state.sql",
        import.meta.url,
      ), "utf8");
      await sql.unsafe(migration);
      await sql.unsafe(`
        insert into private.mia_request (id, owner_id, state, failure_category)
        values ('${requestA}', '${ownerA}', 'validating', null);
        insert into private.mia_usage (accounting_ref, attempt_number, owner_id, outcome, billing_status, transport_outcome)
        values ('${requestA}', 1, '${ownerA}', 'processing', 'unknown', null);
      `);
      await sql.unsafe(`
        update private.mia_request
        set state = 'failed', failure_category = 'provider_delivery_unknown_reset'
        where id = '${requestA}';
      `);
      const [stored] = await sql<{ delivery_state: string; transport_stage: string }[]>`
        select delivery_state, transport_stage
        from private.mia_usage
        where accounting_ref = ${requestA}::uuid
      `;
      assert.equal(stored?.delivery_state, "possibly_sent");
      assert.equal(stored?.transport_stage, "connection_reset");
      await sql.unsafe(`select set_config('request.jwt.claim.sub', '${ownerA}', false)`);
      await assert.rejects(
        () => sql.unsafe(`
          select * from public.reconcile_unknown_reservation(
            '${requestA}'::uuid, '0.03872', '0.00055', 'owner_authorized_unknown_billing_release'
          )
        `),
        (error: { code?: string }) => error.code === "22023",
      );
      await sql.unsafe(`
        update private.mia_request
        set failure_category = 'provider_not_sent_dns'
        where id = '${requestA}';
      `);
      const [released] = await sql<{ reconciled: boolean }[]>`
        select reconciled
        from public.reconcile_unknown_reservation(
          ${requestA}::uuid, '0.03872', '0.00055', 'owner_authorized_unknown_billing_release'
        )
      `;
      assert.equal(released?.reconciled, true);
      const [after] = await sql<{ delivery_state: string; transport_stage: string }[]>`
        select delivery_state, transport_stage from private.mia_usage where accounting_ref = ${requestA}::uuid
      `;
      assert.equal(after?.delivery_state, "not_sent");
      assert.equal(after?.transport_stage, "dns");
    } finally {
      await sql.end();
    }
  });
});
