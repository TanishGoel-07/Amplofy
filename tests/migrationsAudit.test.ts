import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('SQL Migrations Audit (009–015)', () => {
  const migrations = [
    'supabase/migrations/20261120000000_009_fix_schema_and_payments.sql',
    'supabase/migrations/20261120000001_010_test_super_accounts.sql',
    'supabase/migrations/20261120000002_011_order_e2ee.sql',
    'supabase/migrations/20261120000003_012_concurrency_and_strict_ownership.sql',
    'supabase/migrations/20261120000004_013_order_cancellation_delay_stock.sql',
    'supabase/migrations/20261120000005_014_auto_capacity_and_shutoff.sql',
    'supabase/migrations/20261120000006_015_anti_hoarding_cron_disputes_ledger_receipts.sql',
  ];

  it('all 7 new migrations exist and have balanced $$ dollar-quoted blocks', () => {
    for (const file of migrations) {
      const sql = readRel(file);
      assert.ok(sql.length > 200, `${file} should not be empty`);
      const dollarQuotes = sql.match(/\$\$/g) ?? [];
      assert.equal(
        dollarQuotes.length % 2,
        0,
        `${file} has unbalanced $$ dollar-quote delimiters (${dollarQuotes.length})`,
      );
    }
  });

  it('enables RLS on all financial, dispute, and ledger tables', () => {
    const allSql = migrations.map(readRel).join('\n');
    const requiredRlsTables = [
      'public.payment_records',
      'public.payment_webhook_events',
      'public.disputes',
      'public.seller_ledger_entries',
      'public.seller_payouts',
    ];
    for (const tbl of requiredRlsTables) {
      assert.ok(
        allSql.includes(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY`),
        `Missing RLS enablement for ${tbl}`,
      );
    }
  });

  it('locks down all privileged RPCs strictly to service_role', () => {
    const allSql = migrations.map(readRel).join('\n');
    const serviceOnlyRpcs = [
      'public.reserve_and_create_order',
      'public.finalize_payment_capture',
      'public.release_payment_failure',
      'public.seller_delay_order',
      'public.prepare_order_cancellation',
      'public.commit_order_cancellation',
      'public.open_order_dispute',
      'public.sweep_expired_reservations',
      'public.auto_complete_delivered_orders',
    ];
    for (const rpc of serviceOnlyRpcs) {
      assert.ok(
        allSql.includes(`REVOKE EXECUTE ON FUNCTION ${rpc}`),
        `Missing REVOKE EXECUTE on ${rpc}`,
      );
      assert.ok(
        allSql.includes(`GRANT EXECUTE ON FUNCTION ${rpc}`),
        `Missing GRANT EXECUTE TO service_role on ${rpc}`,
      );
    }
  });

  it('has unique idempotency constraints on gateway_order_id, gateway_payment_id, webhook_event_id, idempotency_key, receipt_number', () => {
    const allSql = migrations.map(readRel).join('\n');
    for (const col of [
      'gateway_order_id text UNIQUE',
      'gateway_payment_id text UNIQUE',
      'webhook_event_id text UNIQUE',
      'idempotency_key text UNIQUE',
      'receipt_number text UNIQUE',
    ]) {
      assert.ok(allSql.includes(col), `Missing unique constraint: ${col}`);
    }
  });

  it('guards PL/pgSQL RETURNS TABLE functions against 42702 ambiguous column errors and avoids IMMUTABLE now()', () => {
    const sql013 = readRel('supabase/migrations/20261120000004_013_order_cancellation_delay_stock.sql');
    const sql014 = readRel('supabase/migrations/20261120000005_014_auto_capacity_and_shutoff.sql');
    const sql015 = readRel('supabase/migrations/20261120000006_015_anti_hoarding_cron_disputes_ledger_receipts.sql');

    assert.ok(sql013.includes('#variable_conflict use_column'), '013 missing #variable_conflict use_column');
    assert.ok(sql014.includes('#variable_conflict use_column'), '014 missing #variable_conflict use_column');
    assert.ok(sql015.includes('#variable_conflict use_column'), '015 missing #variable_conflict use_column');
    assert.equal(
      /CREATE OR REPLACE FUNCTION public\.generate_receipt_number[\s\S]*?IMMUTABLE/.test(sql015),
      false,
      'generate_receipt_number calls now() and must NOT be IMMUTABLE',
    );
    assert.ok(
      readRel('supabase/functions/create-payment-order/index.ts').includes('toValidUuidOrNull'),
      'create-payment-order must sanitize fallback non-UUID package IDs',
    );
  });
});

describe('Security, Gateway-Agnostic & Code Hygiene Audit', () => {
  it('has zero raw card state, fake CARD-VERIFIED, fake IDs, or localStorage order caches in src/', () => {
    const filesToCheck = [
      'src/components/PaymentCheckoutModal.tsx',
      'src/context/AppContext.tsx',
      'src/pages/OrdersPage.tsx',
      'src/pages/OrderDetailPage.tsx',
    ];
    const forbidden = [
      'cardNumber',
      'cardExpiry',
      'cardCvv',
      'CARD-VERIFIED',
      'guest-buyer',
      'startup-founder',
      'founder-demo-01',
      'amplofy_orders',
      'amplofy_order_notes',
      'amplofy_demo_user',
    ];
    for (const file of filesToCheck) {
      const content = readRel(file);
      for (const pattern of forbidden) {
        assert.equal(
          content.includes(pattern),
          false,
          `Forbidden pattern "${pattern}" found in ${file}`,
        );
      }
    }
  });

  it('keeps checkout UI and all Edge Function handlers completely gateway-agnostic (no razorpay hardcoding)', () => {
    const gatewayAgnosticFiles = [
      'src/components/PaymentCheckoutModal.tsx',
      'src/context/AppContext.tsx',
      'supabase/functions/create-payment-order/index.ts',
      'supabase/functions/verify-payment/index.ts',
      'supabase/functions/payment-webhook/index.ts',
      'supabase/functions/delay-order/index.ts',
      'supabase/functions/cancel-order/index.ts',
      'supabase/functions/open-dispute/index.ts',
    ];
    for (const file of gatewayAgnosticFiles) {
      const content = readRel(file).toLowerCase();
      assert.equal(
        content.includes('razorpay'),
        false,
        `Hardcoded "razorpay" found outside adapter layer in ${file}`,
      );
    }
  });

  it('uses INR (₹) consistently on ServiceDetailPage, OrdersPage, and OrderDetailPage (no $ prices)', () => {
    const pages = [
      'src/pages/ServiceDetailPage.tsx',
      'src/pages/OrdersPage.tsx',
      'src/pages/OrderDetailPage.tsx',
    ];
    for (const file of pages) {
      const content = readRel(file);
      assert.equal(/\$\{(pkg\.price|activePackage\.price|Number\(order\.amount)/.test(content), false, `Found $ price display in ${file}`);
      assert.equal(/\$0\.00/.test(content), false, `Found $0.00 fee display in ${file}`);
    }
  });

  it('wires /help route in App.tsx and configures all 6 Edge Functions in supabase/config.toml', () => {
    const appTsx = readRel('src/App.tsx');
    assert.ok(appTsx.includes('path="/help"'), 'Missing /help route in App.tsx');

    const cfg = readRel('supabase/config.toml');
    for (const fn of [
      '[functions.create-payment-order]',
      '[functions.verify-payment]',
      '[functions.payment-webhook]',
      '[functions.delay-order]',
      '[functions.cancel-order]',
      '[functions.open-dispute]',
    ]) {
      assert.ok(cfg.includes(fn), `Missing ${fn} in supabase/config.toml`);
    }
  });
});
