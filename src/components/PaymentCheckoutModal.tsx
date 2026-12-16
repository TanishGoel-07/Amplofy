import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Lock,
  Smartphone,
  Building2,
  CreditCard,
  Handshake,
  MessageCircle,
  Clock,
  ShieldCheck,
  AlertCircle,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/lib/supabase';
import { launchGatewayCheckout, type GatewayMethod } from '@/lib/paymentGateway';
import { isListingAvailableForOrder } from '@/lib/orderLifecycle';
import {
  ensureUserE2EEKeyPair,
  encryptOrderText,
  fetchUserPublicKey,
  orderE2EEContext,
} from '@/lib/e2ee';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import type { Listing, ServicePackage, Startup } from '@/data/types';

interface PaymentCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  listing?: Listing;
  selectedPackage?: ServicePackage;
  startup?: Startup;
}

type CheckoutMethod = GatewayMethod | 'cod';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function validUuidOrNull(val?: string | null): string | null {
  return val && UUID_RE.test(val) ? val : null;
}

// temp (will clean up once we have real gateway test keys) - only shows in npm run dev
const IS_DEV_BUILD = import.meta.env.DEV;

// supabase wraps edge fn errors as generic "non-2xx", pull the actual json error out
async function readFunctionError(fnError: unknown, fallback: string): Promise<string> {
  const ctx = (fnError as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.clone().json();
      if (body?.error) return String(body.error);
    } catch {
      /* ignore non-JSON bodies */
    }
  }
  return (fnError as Error | null)?.message || fallback;
}

export default function PaymentCheckoutModal({
  isOpen,
  onClose,
  listing,
  selectedPackage,
  startup,
}: PaymentCheckoutModalProps) {
  const navigate = useNavigate();
  const { isAuthed, createOrder, refreshOrders, currentUser } = useApp();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<CheckoutMethod>('card');
  const [projectBrief, setProjectBrief] = useState('');
  const [buyerPhone, setBuyerPhone] = useState(currentUser?.contactWhatsapp || '');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [testMode, setTestMode] = useState<boolean>(() => IS_DEV_BUILD);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());
  const [placedOrder, setPlacedOrder] = useState<{
    id: string;
    amount: number;
    paymentId?: string;
    method: string;
    verified: boolean;
  } | null>(null);

  if (!isOpen) return null;

  // Display-only preview values; authoritative price & seller are ALWAYS resolved on the server
  const displayAmount = selectedPackage?.price ?? (listing?.basePrice || 0);
  const turnaroundDays = selectedPackage?.deliveryDays ?? (listing?.deliveryDays || 3);
  const packageTitle = selectedPackage?.title || (listing?.title || 'Startup Service');
  const sellerId = listing?.sellerId || startup?.ownerId || '';

  const handleModalClose = () => {
    if (isSubmitting) return;
    setPlacedOrder(null);
    setProjectBrief('');
    setStatusMessage(null);
    setErrorMessage(null);
    setIdempotencyKey(crypto.randomUUID());
    onClose();
  };

  if (!isAuthed || !currentUser?.id) {
    return (
      <Modal isOpen={isOpen} onClose={handleModalClose} size="sm">
        <div className="text-center py-4 space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 flex items-center justify-center mx-auto border border-teal-100 dark:border-teal-800">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              Sign in to complete checkout
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
              Please sign in with your Amplofy account so your identity, order, and payment receipt are verified server-side.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <Link to="/signin" onClick={handleModalClose}>
              <Button variant="primary" size="md" className="w-full">
                Sign in to continue
              </Button>
            </Link>
            <Link to="/join" onClick={handleModalClose}>
              <Button variant="secondary" size="md" className="w-full">
                Create account
              </Button>
            </Link>
          </div>
        </div>
      </Modal>
    );
  }

  const handleCodOrder = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage('Creating verified order on server...');

    // Buyer sends ONLY item reference + inquiry message — price, seller_id & buyer_id are derived server-side
    const res = await createOrder({
      listingId: validUuidOrNull(listing?.id) || undefined,
      listingTitle: listing?.title || (startup ? `${startup.name} Service` : 'Campus Service'),
      listingImage: listing?.images?.[0] || startup?.logoUrl,
      listingType: listing?.type || 'service',
      packageId: validUuidOrNull(selectedPackage?.id),
      packageTier: selectedPackage?.tier,
      startupId: validUuidOrNull(listing?.startupId || startup?.id),
      inquiryMessage: projectBrief.trim() || `Booked package: ${packageTitle} (Pay After Delivery)`,
      paymentMethod: 'cod',
    });

    setIsSubmitting(false);
    setStatusMessage(null);

    if (res.error || !res.id) {
      setErrorMessage(res.error || 'Failed to place order.');
      toast.error(res.error || 'Failed to place order.');
      return;
    }

    setPlacedOrder({
      id: res.id,
      amount: displayAmount,
      method: 'Pay After Delivery (COD)',
      verified: false,
    });
    setIdempotencyKey(crypto.randomUUID());
    toast.success('Order placed successfully!');
  };

  const handleGatewayCheckout = async () => {
    if (!listing?.id && !selectedPackage?.id) {
      toast.error('Please select a listing or service package to pay online.');
      return;
    }
    if (listing) {
      const availability = isListingAvailableForOrder(listing);
      if (!availability.available) {
        toast.error(availability.message || 'This listing is currently unavailable.');
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage('Preparing encrypted brief & reserving item on server...');

    try {
      // encrypt the brief before sending (dont touch this - payment data itself isnt encrypted)
      const rawBrief = projectBrief.trim() || `Booked package: ${packageTitle}`;
      let inquiryPayload = rawBrief;
      let isEncrypted = false;
      if (rawBrief && sellerId) {
        await ensureUserE2EEKeyPair(currentUser.id);
        const sellerPubKey = await fetchUserPublicKey(sellerId);
        const enc = await encryptOrderText(
          rawBrief,
          currentUser.id,
          sellerPubKey,
          orderE2EEContext(currentUser.id, sellerId),
        );
        inquiryPayload = enc.ciphertext;
        isEncrypted = enc.isEncrypted;
      }

      // never send price/sellerId from client, backend pulls it from db
      setStatusMessage('Initializing secure payment gateway order...');
      const { data: orderRes, error: fnError } = await supabase.functions.invoke('create-payment-order', {
        body: {
          listingId: validUuidOrNull(listing?.id),
          packageId: validUuidOrNull(selectedPackage?.id),
          quantity: 1,
          inquiryMessage: inquiryPayload,
          isEncrypted,
          preferredMethod: activeTab,
          idempotencyKey,
        },
      });

      if (
        fnError ||
        !orderRes?.gatewayOrderId ||
        !orderRes?.orderId ||
        !orderRes?.keyId ||
        !orderRes?.gatewayProvider
      ) {
        throw new Error(
          orderRes?.error ||
            (fnError
              ? await readFunctionError(fnError, 'Failed to initialize payment gateway order on server.')
              : 'Failed to initialize payment gateway order on server.'),
        );
      }

      const { orderId, gatewayProvider, gatewayOrderId, amountPaise, currency, keyId } = orderRes as {
        orderId: string;
        gatewayProvider: string;
        gatewayOrderId: string;
        amountPaise: number;
        currency: string;
        keyId: string;
      };

      setStatusMessage(
        testMode && gatewayProvider === 'mock'
          ? '🧪 Test Mode: auto-approving sandbox payment...'
          : 'Opening secure payment gateway...',
      );

      if (testMode && gatewayProvider !== 'mock') {
        toast.info('Test Mode only skips payment when the server uses the mock sandbox gateway. Opening real checkout.');
      }

      await launchGatewayCheckout({
        provider: gatewayProvider,
        autoApproveSandbox: IS_DEV_BUILD && testMode,
        keyId,
        gatewayOrderId,
        orderId,
        amountPaise,
        currency: currency || 'INR',
        title: 'Amplofy',
        description: `${packageTitle} — ${startup?.name || listing?.seller?.name || 'Campus Venture'}`,
        preferredMethod: activeTab as GatewayMethod,
        customer: {
          name: currentUser.name,
          email: currentUser.email,
          contact: buyerPhone.replace(/[^0-9+]/g, '') || undefined,
        },
        onSuccess: async (gatewayResult) => {
          // 3. Confirm payment ONLY via server-side HMAC signature verification
          setStatusMessage('Verifying payment signature with server...');
          const { data: verifyRes, error: verifyErr } = await supabase.functions.invoke('verify-payment', {
            body: {
              orderId,
              gatewayOrderId: gatewayResult.gatewayOrderId,
              gatewayPaymentId: gatewayResult.gatewayPaymentId,
              gatewaySignature: gatewayResult.gatewaySignature,
            },
          });

          if (verifyErr || !verifyRes?.verified) {
            const msg =
              verifyRes?.error ||
              (verifyErr ? await readFunctionError(verifyErr, 'Payment verification failed on server.') : null) ||
              'Payment verification failed on server.';
            setErrorMessage(msg);
            toast.error(msg);
            setIsSubmitting(false);
            setStatusMessage(null);
            return;
          }

          await refreshOrders();
          setPlacedOrder({
            id: orderId,
            amount: amountPaise / 100,
            paymentId: gatewayResult.gatewayPaymentId,
            method: (verifyRes.method || activeTab).toUpperCase(),
            verified: true,
          });
          setIdempotencyKey(crypto.randomUUID());
          setIsSubmitting(false);
          setStatusMessage(null);
          toast.success('Payment verified & order confirmed!');
        },
        onDismiss: () => {
          setIsSubmitting(false);
          setStatusMessage(null);
          toast.info('Checkout closed before payment completion.');
        },
        onFailure: (reason) => {
          setErrorMessage(reason);
          setIdempotencyKey(crypto.randomUUID());
          setIsSubmitting(false);
          setStatusMessage(null);
          toast.error(reason);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout error occurred.';
      setErrorMessage(msg);
      setIsSubmitting(false);
      setStatusMessage(null);
      toast.error(msg);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'cod') {
      await handleCodOrder();
    } else {
      await handleGatewayCheckout();
    }
  };

  const whatsappNumber = startup?.contactWhatsapp || listing?.seller?.contactWhatsapp || '';
  const cleanWhatsapp = whatsappNumber.replace(/[^0-9]/g, '');
  const whatsappShareText = encodeURIComponent(
    `Hi ${startup?.name || 'Founder'}! I just placed Order #${placedOrder?.id} for "${listing?.title || packageTitle}" (₹${placedOrder?.amount ?? displayAmount}) on Amplofy.\nPayment Method: ${placedOrder?.method || activeTab.toUpperCase()}${placedOrder?.paymentId ? `\nPayment Ref: ${placedOrder.paymentId}` : ''}\n\nPlease confirm and share next steps!`,
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleModalClose}
      title={placedOrder ? 'Order Confirmed' : 'Secure Checkout'}
      size="lg"
    >
      {placedOrder ? (
        <div className="py-4 space-y-5 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {placedOrder.verified ? 'Payment Verified & Order Confirmed!' : 'Order Placed Successfully!'}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Your order <span className="font-mono font-semibold text-slate-900 dark:text-white">#{placedOrder.id.slice(0, 8)}</span> for{' '}
              <span className="font-semibold text-slate-900 dark:text-white">₹{placedOrder.amount.toLocaleString('en-IN')}</span> has been recorded on the server.
            </p>
            {placedOrder.paymentId && (
              <p className="text-xs font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 inline-block px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
                Gateway Ref: {placedOrder.paymentId} ({placedOrder.method})
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                const oid = placedOrder.id;
                handleModalClose();
                navigate(`/orders/${oid}`);
              }}
            >
              Track Order
            </Button>
            {cleanWhatsapp && (
              <a
                href={`https://wa.me/${cleanWhatsapp}?text=${whatsappShareText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Notify Seller on WhatsApp
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Order Summary Banner */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                {startup?.name || listing?.seller?.name || 'Amplofy Service'}
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">{packageTitle}</h4>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {turnaroundDays} day delivery
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <Lock className="w-3.5 h-3.5" /> E2EE Order Notes
                </span>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Server-Verified Price</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                ₹{displayAmount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Choose Payment Method
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'card', label: 'Card', sub: 'Credit / Debit', icon: CreditCard },
                  { id: 'netbanking', label: 'Netbanking', sub: 'All Indian Banks', icon: Building2 },
                  { id: 'upi', label: 'UPI / QR', sub: 'GPay, PhonePe', icon: Smartphone },
                  { id: 'cod', label: 'Pay Later', sub: 'Cash / COD', icon: Handshake },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setErrorMessage(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-[#0F766E] dark:border-teal-500 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-[#0F766E] dark:ring-teal-500'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <Icon className={`w-5 h-5 mb-1.5 ${active ? 'text-[#0F766E] dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'}`} />
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{tab.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{tab.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Method Details Info Box */}
          {activeTab !== 'cod' ? (
            <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/30 p-3.5 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">
                  PCI-DSS Secured Payment Gateway ({activeTab === 'card' ? 'Credit / Debit Cards' : activeTab === 'netbanking' ? 'Netbanking' : 'UPI / QR'})
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  Pricing is fetched directly from our server and payment credentials stay strictly inside the payment gateway&apos;s encrypted checkout. Your order is confirmed only after server-side signature verification.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-3.5 flex items-start gap-3">
              <Handshake className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Pay After Delivery / Inquiry</p>
                <p>
                  Your order will be created in <span className="font-semibold">pending (unpaid)</span> state on the server. Price is locked from the seller&apos;s listing.
                </p>
              </div>
            </div>
          )}

          {/* Project Brief (E2EE) & Contact */}
          <div className="space-y-3">
            <div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                <span>Project Brief / Requirements</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  <Lock className="w-3 h-3" /> End-to-End Encrypted
                </span>
              </label>
              <textarea
                rows={3}
                value={projectBrief}
                onChange={(e) => setProjectBrief(e.target.value)}
                placeholder="Share deliverables, deadlines, or instructions for the founder..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Phone / WhatsApp (for payment receipt &amp; seller updates)
              </label>
              <input
                type="tel"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
              />
            </div>
          </div>

          {IS_DEV_BUILD && activeTab !== 'cod' && (
            <label className="flex items-start gap-3 rounded-xl border border-dashed border-violet-300 bg-violet-50/60 p-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={testMode}
                onChange={(e) => setTestMode(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-violet-600"
              />
              <span className="text-xs text-violet-900">
                <span className="font-bold">🧪 Test Mode — skip payment</span>
                <span className="block text-violet-700/90">
                  Local dev only. Instantly approves the sandbox payment and marks the order as paid &amp; verified
                  (still goes through the real server checks). Hidden in production builds.
                </span>
              </span>
            </label>
          )}

          {errorMessage && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusMessage && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center gap-2 text-xs text-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <Button type="button" variant="secondary" size="md" onClick={handleModalClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={isSubmitting}>
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing...
                </span>
              ) : activeTab === 'cod' ? (
                'Place Order (Pay Later)'
              ) : (
                `Pay ₹${displayAmount.toLocaleString('en-IN')} Securely`
              )}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
