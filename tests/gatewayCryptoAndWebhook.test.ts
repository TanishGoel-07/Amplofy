import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { hmacSha256Hex, timingSafeEqual, sha256Hex } from '../supabase/functions/_shared/crypto.ts';
import { RazorpayGatewayAdapter } from '../supabase/functions/_shared/gateway/razorpayAdapter.ts';

// Provide a minimal Deno.env shim so we test the REAL Edge Function adapter code in Node!
const envMap = new Map<string, string>();
(globalThis as unknown as { Deno: { env: { get: (k: string) => string | undefined } } }).Deno = {
  env: {
    get: (k: string) => envMap.get(k),
  },
};

describe('Cryptographic primitives (_shared/crypto.ts)', () => {
  it('computes deterministic HMAC-SHA256 hex signatures', async () => {
    const sig1 = await hmacSha256Hex('test_secret_123', 'order_ABC|pay_XYZ');
    const sig2 = await hmacSha256Hex('test_secret_123', 'order_ABC|pay_XYZ');
    const sigWrong = await hmacSha256Hex('wrong_secret', 'order_ABC|pay_XYZ');

    assert.equal(sig1.length, 64);
    assert.equal(sig1, sig2);
    assert.notEqual(sig1, sigWrong);
  });

  it('timingSafeEqual compares strings safely and rejects length mismatches', () => {
    assert.equal(timingSafeEqual('abcdef1234', 'abcdef1234'), true);
    assert.equal(timingSafeEqual('abcdef1234', 'abcdef1235'), false);
    assert.equal(timingSafeEqual('short', 'much_longer_string'), false);
  });

  it('sha256Hex returns 64-char hex digest', async () => {
    const h = await sha256Hex('webhook-payload');
    assert.equal(h.length, 64);
  });
});

describe('Pluggable Gateway Adapter (RazorpayGatewayAdapter)', () => {
  const adapter = new RazorpayGatewayAdapter();

  beforeEach(() => {
    envMap.clear();
    envMap.set('PAYMENT_GATEWAY_KEY_ID', 'rzp_test_demo123');
    envMap.set('PAYMENT_GATEWAY_KEY_SECRET', 'super_secret_key_456');
    envMap.set('PAYMENT_GATEWAY_WEBHOOK_SECRET', 'whsec_test_789');
  });

  afterEach(() => {
    envMap.clear();
  });

  it('verifies valid client HMAC signature and rejects tampered ones', async () => {
    const gatewayOrderId = 'order_Test999';
    const gatewayPaymentId = 'pay_Test888';
    const validSig = await hmacSha256Hex('super_secret_key_456', `${gatewayOrderId}|${gatewayPaymentId}`);

    assert.equal(
      await adapter.verifyClientSignature({ gatewayOrderId, gatewayPaymentId, gatewaySignature: validSig }),
      true,
    );
    assert.equal(
      await adapter.verifyClientSignature({ gatewayOrderId, gatewayPaymentId: 'pay_Spoofed', gatewaySignature: validSig }),
      false,
    );
    assert.equal(
      await adapter.verifyClientSignature({ gatewayOrderId, gatewayPaymentId, gatewaySignature: '0'.repeat(64) }),
      false,
    );
  });

  it('verifies & normalizes payment.captured webhook for Card payment (no raw card PAN)', async () => {
    const body = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_Card001',
            order_id: 'order_Card001',
            method: 'card',
            card: { network: 'Visa', type: 'credit', last4: '4242' },
          },
        },
      },
    });
    const sig = await hmacSha256Hex('whsec_test_789', body);
    const req = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_card_1001',
      },
      body,
    });

    const parsed = await adapter.verifyAndParseWebhook(req, body);
    assert.equal(parsed.provider, 'razorpay');
    assert.equal(parsed.eventId, 'evt_card_1001');
    assert.equal(parsed.eventType, 'payment.captured');
    assert.equal(parsed.gatewayOrderId, 'order_Card001');
    assert.equal(parsed.gatewayPaymentId, 'pay_Card001');
    assert.equal(parsed.method, 'card');
    assert.equal(parsed.methodDetails?.card_network, 'Visa');
    assert.equal(parsed.methodDetails?.card_last4, '4242');
  });

  it('verifies & normalizes payment.captured webhook for Netbanking payment', async () => {
    const body = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_NB002',
            order_id: 'order_NB002',
            method: 'netbanking',
            bank: 'HDFC',
          },
        },
      },
    });
    const sig = await hmacSha256Hex('whsec_test_789', body);
    const req = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_nb_2002',
      },
      body,
    });

    const parsed = await adapter.verifyAndParseWebhook(req, body);
    assert.equal(parsed.eventType, 'payment.captured');
    assert.equal(parsed.method, 'netbanking');
    assert.equal(parsed.methodDetails?.bank, 'HDFC');
  });

  it('verifies & normalizes payment.failed and refund.processed webhooks', async () => {
    const failedBody = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_Fail01',
            order_id: 'order_Fail01',
            method: 'netbanking',
            bank: 'SBIN',
            error_description: 'Insufficient funds in bank account',
          },
        },
      },
    });
    const failSig = await hmacSha256Hex('whsec_test_789', failedBody);
    const failReq = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': failSig, 'x-razorpay-event-id': 'evt_fail_1' },
      body: failedBody,
    });
    const failedEvent = await adapter.verifyAndParseWebhook(failReq, failedBody);
    assert.equal(failedEvent.eventType, 'payment.failed');
    assert.match(failedEvent.failureReason || '', /Insufficient funds/i);

    const refundBody = JSON.stringify({
      event: 'refund.processed',
      payload: {
        payment: {
          entity: {
            id: 'pay_Ref01',
            order_id: 'order_Ref01',
            method: 'card',
          },
        },
      },
    });
    const refSig = await hmacSha256Hex('whsec_test_789', refundBody);
    const refReq = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': refSig, 'x-razorpay-event-id': 'evt_ref_1' },
      body: refundBody,
    });
    const refEvent = await adapter.verifyAndParseWebhook(refReq, refundBody);
    assert.equal(refEvent.eventType, 'payment.refunded');
  });

  it('rejects webhooks with missing or invalid signature with UNAUTHORIZED', async () => {
    const body = JSON.stringify({ event: 'payment.captured' });
    const reqMissing = new Request('https://example.com/payment-webhook', { method: 'POST', body });
    await assert.rejects(() => adapter.verifyAndParseWebhook(reqMissing, body), /UNAUTHORIZED/);

    const reqBad = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': 'deadbeef'.repeat(8) },
      body,
    });
    await assert.rejects(() => adapter.verifyAndParseWebhook(reqBad, body), /UNAUTHORIZED/);
  });
});
