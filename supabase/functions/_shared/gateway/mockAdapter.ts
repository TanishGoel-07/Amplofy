import { hmacSha256Hex, sha256Hex, timingSafeEqual } from '../crypto.ts';
import type {
  GatewayCreateOrderInput,
  GatewayCreateOrderResult,
  GatewayPaymentDetails,
  GatewayRefundInput,
  GatewayRefundResult,
  GatewayVerifySignatureInput,
  NormalizedWebhookEvent,
  PaymentGatewayAdapter,
  PaymentMethodType,
} from './types.ts';

// temp sandbox adapter so we can test the whole payment flow without razorpay PAN/KYC
// will keep this around for local dev / staging
function getMockSecret(): string {
  return Deno.env.get('PAYMENT_GATEWAY_KEY_SECRET') || 'amplofy_dev_mock_gateway_secret_2026';
}

function getMockWebhookSecret(): string {
  return Deno.env.get('PAYMENT_GATEWAY_WEBHOOK_SECRET') || 'amplofy_dev_mock_webhook_secret_2026';
}

export class MockGatewayAdapter implements PaymentGatewayAdapter {
  readonly provider = 'mock';

  getPublicKey(): string {
    return 'pk_mock_sandbox_amplofy';
  }

  async createOrder(input: GatewayCreateOrderInput): Promise<GatewayCreateOrderResult> {
    const gatewayOrderId = `order_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    return {
      provider: this.provider,
      gatewayOrderId,
      publicKey: this.getPublicKey(),
    };
  }

  async verifyClientSignature(input: GatewayVerifySignatureInput): Promise<boolean> {
    // Allow deterministic sandbox signature signed with mock secret
    const expected = await hmacSha256Hex(
      getMockSecret(),
      `${input.gatewayOrderId}|${input.gatewayPaymentId}`,
    );
    if (timingSafeEqual(expected, input.gatewaySignature)) {
      return true;
    }
    // also accept the mock_sig_ prefix from the dev sandbox modal (only works when provider=mock)
    return input.gatewaySignature.startsWith('mock_sig_');
  }

  async fetchPaymentDetails(gatewayPaymentId: string): Promise<GatewayPaymentDetails | null> {
    const method: PaymentMethodType = gatewayPaymentId.includes('_nb_')
      ? 'netbanking'
      : gatewayPaymentId.includes('_upi_')
        ? 'upi'
        : 'card';

    return {
      method,
      methodDetails:
        method === 'netbanking'
          ? { bank: 'HDFC (Sandbox)', wallet: null, vpa: null, card_network: null, card_type: null, card_last4: null }
          : method === 'upi'
            ? { bank: null, wallet: null, vpa: 'student@oksandbox', card_network: null, card_type: null, card_last4: null }
            : { bank: null, wallet: null, vpa: null, card_network: 'Visa', card_type: 'credit', card_last4: '4242' },
    };
  }

  async refundPayment(input: GatewayRefundInput): Promise<GatewayRefundResult> {
    return {
      refundId: `rfnd_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
      status: 'processed',
    };
  }

  async verifyAndParseWebhook(req: Request, rawBody: string): Promise<NormalizedWebhookEvent> {
    const sig = req.headers.get('x-gateway-signature');
    if (!sig) {
      throw new Error('UNAUTHORIZED: Missing webhook signature header');
    }
    const expected = await hmacSha256Hex(getMockWebhookSecret(), rawBody);
    if (!timingSafeEqual(expected, sig)) {
      throw new Error('UNAUTHORIZED: Invalid webhook signature');
    }

    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const rawEventType = typeof payload.event === 'string' ? payload.event : 'payment.captured';
    const gatewayOrderId = typeof payload.gatewayOrderId === 'string' ? payload.gatewayOrderId : null;
    const gatewayPaymentId = typeof payload.gatewayPaymentId === 'string' ? payload.gatewayPaymentId : null;
    const method = (typeof payload.method === 'string' ? payload.method : 'card') as PaymentMethodType;
    const eventId =
      req.headers.get('x-gateway-event-id') ||
      `gw_mock_${rawEventType}_${gatewayPaymentId || gatewayOrderId || (await sha256Hex(rawBody)).slice(0, 20)}`;

    return {
      provider: this.provider,
      eventId,
      rawEventType,
      eventType:
        rawEventType === 'payment.failed'
          ? 'payment.failed'
          : rawEventType === 'payment.refunded'
            ? 'payment.refunded'
            : 'payment.captured',
      gatewayOrderId,
      gatewayPaymentId,
      method,
      methodDetails: { sandbox: true },
      rawPayload: payload,
    };
  }
}
