import { hmacSha256Hex, sha256Hex, timingSafeEqual } from '../crypto.ts';
import type {
  GatewayCreateOrderInput,
  GatewayCreateOrderResult,
  GatewayPaymentDetails,
  GatewayRefundInput,
  GatewayRefundResult,
  GatewayVerifySignatureInput,
  NormalizedWebhookEvent,
  NormalizedWebhookEventType,
  PaymentGatewayAdapter,
  PaymentMethodType,
} from './types.ts';

const VALID_METHODS: PaymentMethodType[] = ['card', 'netbanking', 'upi', 'wallet', 'emi'];

function normalizeMethod(raw: unknown): PaymentMethodType | null {
  if (typeof raw === 'string' && VALID_METHODS.includes(raw as PaymentMethodType)) {
    return raw as PaymentMethodType;
  }
  return null;
}

function getKeyId(): string {
  const keyId = Deno.env.get('PAYMENT_GATEWAY_KEY_ID') || Deno.env.get('RAZORPAY_KEY_ID');
  if (!keyId) throw new Error('PAYMENT_GATEWAY_KEY_ID is not configured on server');
  return keyId;
}

function getKeySecret(): string {
  const secret = Deno.env.get('PAYMENT_GATEWAY_KEY_SECRET') || Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!secret) throw new Error('PAYMENT_GATEWAY_KEY_SECRET is not configured on server');
  return secret;
}

function getWebhookSecret(): string {
  const secret =
    Deno.env.get('PAYMENT_GATEWAY_WEBHOOK_SECRET') || Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!secret) throw new Error('PAYMENT_GATEWAY_WEBHOOK_SECRET is not configured on server');
  return secret;
}

export class RazorpayGatewayAdapter implements PaymentGatewayAdapter {
  readonly provider = 'razorpay';

  getPublicKey(): string {
    return getKeyId();
  }

  async createOrder(input: GatewayCreateOrderInput): Promise<GatewayCreateOrderResult> {
    const keyId = getKeyId();
    const keySecret = getKeySecret();
    const auth = btoa(`${keyId}:${keySecret}`);

    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receipt,
        notes: input.notes,
      }),
    });

    const data = await resp.json();
    if (!resp.ok || !data?.id) {
      throw new Error(data?.error?.description || 'Payment gateway failed to create order');
    }

    return {
      provider: this.provider,
      gatewayOrderId: data.id,
      publicKey: keyId,
    };
  }

  async verifyClientSignature(input: GatewayVerifySignatureInput): Promise<boolean> {
    const keySecret = getKeySecret();
    const expected = await hmacSha256Hex(
      keySecret,
      `${input.gatewayOrderId}|${input.gatewayPaymentId}`,
    );
    return timingSafeEqual(expected, input.gatewaySignature);
  }

  async fetchPaymentDetails(gatewayPaymentId: string): Promise<GatewayPaymentDetails | null> {
    try {
      const keyId = getKeyId();
      const keySecret = getKeySecret();
      const auth = btoa(`${keyId}:${keySecret}`);

      const resp = await fetch(`https://api.razorpay.com/v1/payments/${gatewayPaymentId}`, {
        headers: { Authorization: `Basic ${auth}` },
      });
      if (!resp.ok) return null;

      const data = await resp.json();
      return {
        method: normalizeMethod(data.method),
        methodDetails: {
          bank: data.bank ?? null,
          wallet: data.wallet ?? null,
          vpa: data.vpa ?? null,
          card_network: data.card?.network ?? null,
          card_type: data.card?.type ?? null,
          card_last4: data.card?.last4 ?? null,
        },
      };
    } catch {
      return null;
    }
  }

  async refundPayment(input: GatewayRefundInput): Promise<GatewayRefundResult> {
    const keyId = getKeyId();
    const keySecret = getKeySecret();
    const auth = btoa(`${keyId}:${keySecret}`);

    const resp = await fetch(
      `https://api.razorpay.com/v1/payments/${input.gatewayPaymentId}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amountPaise,
          speed: 'normal',
          notes: {
            reason: input.reason,
            ...(input.notes ?? {}),
          },
        }),
      },
    );

    const data = await resp.json();
    if (!resp.ok || !data?.id) {
      throw new Error(data?.error?.description || 'Payment gateway refund failed');
    }

    return {
      refundId: data.id,
      status: data.status === 'processed' ? 'processed' : 'pending',
    };
  }

  async verifyAndParseWebhook(req: Request, rawBody: string): Promise<NormalizedWebhookEvent> {
    const webhookSecret = getWebhookSecret();
    const signature =
      req.headers.get('x-gateway-signature') || req.headers.get('x-razorpay-signature');

    if (!signature) {
      throw new Error('UNAUTHORIZED: Missing webhook signature header');
    }

    const expected = await hmacSha256Hex(webhookSecret, rawBody);
    if (!timingSafeEqual(expected, signature)) {
      throw new Error('UNAUTHORIZED: Invalid webhook signature');
    }

    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const rawEventType = typeof payload.event === 'string' ? payload.event : 'unknown';

    // deno-lint-ignore no-explicit-any
    const paymentEntity = (payload as any)?.payload?.payment?.entity ?? null;
    // deno-lint-ignore no-explicit-any
    const orderEntity = (payload as any)?.payload?.order?.entity ?? null;

    const gatewayOrderId: string | null = paymentEntity?.order_id || orderEntity?.id || null;
    const gatewayPaymentId: string | null = paymentEntity?.id || null;

    const eventId =
      req.headers.get('x-gateway-event-id') ||
      req.headers.get('x-razorpay-event-id') ||
      `gw_${this.provider}_${rawEventType}_${gatewayPaymentId || gatewayOrderId || (await sha256Hex(rawBody)).slice(0, 24)}`;

    let eventType: NormalizedWebhookEventType = 'ignored';
    if (rawEventType === 'payment.authorized') eventType = 'payment.authorized';
    else if (rawEventType === 'payment.captured' || rawEventType === 'order.paid') eventType = 'payment.captured';
    else if (rawEventType === 'payment.failed') eventType = 'payment.failed';
    else if (rawEventType === 'refund.processed' || rawEventType === 'payment.refunded') eventType = 'payment.refunded';

    const methodDetails = paymentEntity
      ? {
          bank: paymentEntity.bank ?? null,
          wallet: paymentEntity.wallet ?? null,
          vpa: paymentEntity.vpa ?? null,
          card_network: paymentEntity.card?.network ?? null,
          card_type: paymentEntity.card?.type ?? null,
          card_last4: paymentEntity.card?.last4 ?? null,
        }
      : undefined;

    const failureReason =
      paymentEntity?.error_description ||
      paymentEntity?.error_reason ||
      paymentEntity?.error_code ||
      undefined;

    return {
      provider: this.provider,
      eventId,
      rawEventType,
      eventType,
      gatewayOrderId,
      gatewayPaymentId,
      method: normalizeMethod(paymentEntity?.method),
      methodDetails,
      failureReason,
      rawPayload: payload,
    };
  }
}
