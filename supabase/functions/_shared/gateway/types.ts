export type PaymentMethodType = 'card' | 'netbanking' | 'upi' | 'wallet' | 'emi';

export interface GatewayCreateOrderInput {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes: Record<string, string>;
}

export interface GatewayCreateOrderResult {
  provider: string;
  gatewayOrderId: string;
  publicKey: string;
}

export interface GatewayVerifySignatureInput {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature: string;
}

export interface GatewayPaymentDetails {
  method: PaymentMethodType | null;
  methodDetails: Record<string, unknown>;
}

export type NormalizedWebhookEventType =
  | 'payment.authorized'
  | 'payment.captured'
  | 'payment.failed'
  | 'payment.refunded'
  | 'ignored';

export interface NormalizedWebhookEvent {
  provider: string;
  eventId: string;
  rawEventType: string;
  eventType: NormalizedWebhookEventType;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  method: PaymentMethodType | null;
  methodDetails?: Record<string, unknown>;
  failureReason?: string;
  rawPayload: Record<string, unknown>;
}

export interface GatewayRefundInput {
  gatewayPaymentId: string;
  amountPaise: number;
  reason: string;
  notes?: Record<string, string>;
}

export interface GatewayRefundResult {
  refundId: string;
  status: 'processed' | 'pending';
}

export interface PaymentGatewayAdapter {
  readonly provider: string;
  getPublicKey(): string;
  createOrder(input: GatewayCreateOrderInput): Promise<GatewayCreateOrderResult>;
  verifyClientSignature(input: GatewayVerifySignatureInput): Promise<boolean>;
  fetchPaymentDetails(gatewayPaymentId: string): Promise<GatewayPaymentDetails | null>;
  refundPayment(input: GatewayRefundInput): Promise<GatewayRefundResult>;
  verifyAndParseWebhook(req: Request, rawBody: string): Promise<NormalizedWebhookEvent>;
}
