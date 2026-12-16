// keeps checkout decoupled from razorpay so we can swap gateways later if needed
// server tells us which provider to open

export type GatewayMethod = 'card' | 'netbanking' | 'upi' | 'wallet';

export interface GatewayPaymentResult {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature: string;
}

export interface LaunchGatewayCheckoutInput {
  provider: string;
  keyId: string;
  gatewayOrderId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  title: string;
  description: string;
  preferredMethod: GatewayMethod;
  customer: {
    name?: string;
    email?: string;
    contact?: string;
  };
  onSuccess: (result: GatewayPaymentResult) => void | Promise<void>;
  onDismiss?: () => void;
  onFailure?: (reason: string) => void;
  // temp (dev only) - skips the mock popup so testing doesnt take forever
  autoApproveSandbox?: boolean;
}

interface ProviderSdkInstance {
  open: () => void;
  on: (event: string, handler: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    // Provider checkout constructor injected dynamically by the active gateway SDK
    Razorpay?: new (options: Record<string, unknown>) => ProviderSdkInstance;
  }
}

const loadedScripts = new Map<string, Promise<boolean>>();

function loadExternalScript(src: string): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);

  const cached = loadedScripts.get(src);
  if (cached) return cached;

  const promise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      loadedScripts.delete(src);
      resolve(false);
    };
    document.body.appendChild(script);
  });

  loadedScripts.set(src, promise);
  return promise;
}

export async function launchGatewayCheckout(input: LaunchGatewayCheckoutInput): Promise<void> {
  const provider = input.provider.toLowerCase();

  if (provider === 'mock') {
    if (input.autoApproveSandbox) {
      const tag =
        input.preferredMethod === 'netbanking' ? 'nb' : input.preferredMethod === 'upi' ? 'upi' : 'card';
      const paymentId = `pay_mock_${tag}_${Date.now()}`;
      await input.onSuccess({
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: paymentId,
        gatewaySignature: `mock_sig_${input.gatewayOrderId}_${paymentId}`,
      });
      return;
    }

    // quick fake checkout modal so we can test card/upi/netbanking without razorpay kyc (temp, will clean up later)
    const overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;';

    const methodTag =
      input.preferredMethod === 'netbanking'
        ? 'nb'
        : input.preferredMethod === 'upi'
          ? 'upi'
          : 'card';

    const amountInr = (input.amountPaise / 100).toLocaleString('en-IN');

    overlay.innerHTML = `
      <div style="background:#fff;border-radius:16px;max-width:400px;width:100%;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,0.25);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#0F766E;background:#CCFBF1;padding:4px 8px;border-radius:999px;">Sandbox Gateway (Test Mode)</span>
          <button id="mock-gw-close" type="button" style="border:none;background:none;font-size:18px;cursor:pointer;color:#64748b;">✕</button>
        </div>
        <h3 style="margin:0 0 4px;font-size:18px;font-weight:800;color:#0f172a;">${input.title}</h3>
        <p style="margin:0 0 16px;font-size:12px;color:#475569;">${input.description}</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:11px;color:#64748b;">Method: <strong style="text-transform:uppercase;color:#0f172a;">${input.preferredMethod}</strong></div>
            <div style="font-size:11px;color:#64748b;font-family:monospace;">${input.gatewayOrderId}</div>
          </div>
          <div style="font-size:20px;font-weight:800;color:#0f172a;">₹${amountInr}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button id="mock-gw-success" type="button" style="width:100%;padding:11px;border:none;border-radius:10px;background:#0F766E;color:#fff;font-weight:700;font-size:13px;cursor:pointer;">
            ✓ Simulate Payment Success (${input.preferredMethod.toUpperCase()})
          </button>
          <button id="mock-gw-fail" type="button" style="width:100%;padding:10px;border:1px solid #fecaca;border-radius:10px;background:#fef2f2;color:#b91c1c;font-weight:700;font-size:13px;cursor:pointer;">
            ✕ Simulate Payment Failed
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    const cleanup = () => overlay.remove();

    overlay.querySelector('#mock-gw-close')?.addEventListener('click', () => {
      cleanup();
      input.onDismiss?.();
    });
    overlay.querySelector('#mock-gw-fail')?.addEventListener('click', () => {
      cleanup();
      input.onFailure?.('Simulated bank/card decline in Sandbox Gateway.');
    });
    overlay.querySelector('#mock-gw-success')?.addEventListener('click', () => {
      cleanup();
      const paymentId = `pay_mock_${methodTag}_${Date.now()}`;
      void input.onSuccess({
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: paymentId,
        gatewaySignature: `mock_sig_${input.gatewayOrderId}_${paymentId}`,
      });
    });
    return;
  }

  if (provider === 'razorpay') {
    const ok =
      Boolean(window.Razorpay) ||
      (await loadExternalScript('https://checkout.razorpay.com/v1/checkout.js'));

    if (!ok || !window.Razorpay) {
      throw new Error('Could not load Payment Gateway SDK. Please check your internet connection.');
    }

    const blockSequence =
      input.preferredMethod === 'card'
        ? ['block.card', 'block.netbanking', 'block.upi']
        : input.preferredMethod === 'netbanking'
          ? ['block.netbanking', 'block.card', 'block.upi']
          : ['block.upi', 'block.card', 'block.netbanking'];

    const instance = new window.Razorpay({
      key: input.keyId,
      amount: input.amountPaise,
      currency: input.currency || 'INR',
      name: input.title,
      description: input.description,
      order_id: input.gatewayOrderId,
      prefill: {
        name: input.customer.name,
        email: input.customer.email,
        contact: input.customer.contact,
      },
      notes: {
        order_id: input.orderId,
      },
      theme: {
        color: '#0F766E',
      },
      method: {
        card: true,
        netbanking: true,
        upi: true,
        wallet: true,
        emi: false,
      },
      config: {
        display: {
          sequence: blockSequence,
          preferences: {
            show_default_blocks: true,
          },
        },
      },
      handler: (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        void input.onSuccess({
          gatewayOrderId: resp.razorpay_order_id,
          gatewayPaymentId: resp.razorpay_payment_id,
          gatewaySignature: resp.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => {
          input.onDismiss?.();
        },
      },
    });

    instance.on('payment.failed', (failResp) => {
      input.onFailure?.(failResp?.error?.description || 'Payment failed. Please try again.');
    });

    instance.open();
    return;
  }

  throw new Error(`Unsupported payment gateway provider: ${input.provider}`);
}
