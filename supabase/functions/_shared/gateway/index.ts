import { RazorpayGatewayAdapter } from './razorpayAdapter.ts';
import { MockGatewayAdapter } from './mockAdapter.ts';
import type { PaymentGatewayAdapter } from './types.ts';

// swap gateway with PAYMENT_GATEWAY_PROVIDER env var ('razorpay' or 'mock')
export function getPaymentGateway(providerOverride?: string): PaymentGatewayAdapter {
  const provider = (
    providerOverride ||
    Deno.env.get('PAYMENT_GATEWAY_PROVIDER') ||
    'razorpay'
  ).toLowerCase();

  switch (provider) {
    case 'razorpay':
      return new RazorpayGatewayAdapter();
    case 'mock':
      return new MockGatewayAdapter();
    default:
      throw new Error(`Unsupported payment gateway provider: ${provider}`);
  }
}
