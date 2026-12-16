import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hmacSha256Hex } from '../supabase/functions/_shared/crypto.ts';
import { RazorpayGatewayAdapter } from '../supabase/functions/_shared/gateway/razorpayAdapter.ts';
import {
  BUYER_CANCEL_WINDOW_MS,
  SELLER_ACTION_WINDOW_MS,
  MAX_ACTIVE_UNPAID_RESERVATIONS,
  AUTO_COMPLETE_DELIVERED_DAYS,
  getBuyerCancelWindow,
  getSellerActionWindow,
  canSellerDelayOrder,
  canBuyerOpenDispute,
  buildDelayApologyPreview,
  buildCancellationApologyPreview,
} from '../src/lib/orderLifecycle.ts';

// Minimal Deno.env shim for real RazorpayGatewayAdapter
const envMap = new Map<string, string>([
  ['PAYMENT_GATEWAY_KEY_ID', 'rzp_test_e2e'],
  ['PAYMENT_GATEWAY_KEY_SECRET', 'e2e_secret_key_999'],
  ['PAYMENT_GATEWAY_WEBHOOK_SECRET', 'e2e_whsec_999'],
]);
(globalThis as unknown as { Deno: { env: { get: (k: string) => string | undefined } } }).Deno = {
  env: { get: (k: string) => envMap.get(k) },
};

// Real Web Crypto E2EE helpers
const enc = new TextEncoder();
const dec = new TextDecoder();
async function makeE2eePair() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return {
    pub: await crypto.subtle.exportKey('jwk', kp.publicKey),
    priv: await crypto.subtle.exportKey('jwk', kp.privateKey),
  };
}
async function deriveAes(privJwk: JsonWebKey, peerPubJwk: JsonWebKey, salt: string) {
  const priv = await crypto.subtle.importKey('jwk', privJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const pub = await crypto.subtle.importKey('jwk', peerPubJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const hkdf = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode(`amplofy-order-e2ee-v1:${salt}`), info: enc.encode('order-messages-and-notes') },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function e2eeEncrypt(text: string, privJwk: JsonWebKey, peerPubJwk: JsonWebKey, salt: string) {
  const key = await deriveAes(privJwk, peerPubJwk, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
  return `e2ee:v1:${Buffer.from(iv).toString('base64')}:${Buffer.from(new Uint8Array(ct)).toString('base64')}`;
}
async function e2eeDecrypt(payload: string, privJwk: JsonWebKey, peerPubJwk: JsonWebKey, salt: string) {
  const [ivB64, ctB64] = payload.slice('e2ee:v1:'.length).split(':');
  const key = await deriveAes(privJwk, peerPubJwk, salt);
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(Buffer.from(ivB64, 'base64')) },
    key,
    new Uint8Array(Buffer.from(ctB64, 'base64')),
  );
  return dec.decode(pt);
}

/**
 * Faithful in-memory backend harness mirroring migrations 009–015 + Edge Functions
 * so we can run full end-to-end flows and 500-buyer concurrency stress tests locally
 * before pushing to live Supabase/Razorpay.
 */
interface SimListing {
  id: string;
  sellerId: string;
  title: string;
  type: 'product' | 'service';
  basePrice: number;
  deliveryDays: number;
  quantity: number;
  reservedQuantity: number;
  trackCapacity: boolean;
  acceptingOrders: boolean;
  autoClosedOutOfStock: boolean;
  status: 'live' | 'paused' | 'sold';
  transactionStatus: 'available' | 'out_of_stock' | 'sold';
}

interface SimOrder {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  quantity: number;
  amount: number;
  amountPaise: number;
  currency: 'INR';
  status: 'pending' | 'in_progress' | 'delivered' | 'completed' | 'cancelled' | 'disputed';
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  paymentMethod?: string;
  paymentRef?: string;
  receiptNumber?: string;
  inquiryMessage: string;
  isEncrypted: boolean;
  idempotencyKey?: string;
  createdAt: string;
  acceptedAt?: string;
  expectedDeliveryAt?: string;
  deliveredAt?: string;
  reservationExpiresAt?: string | null;
  isDelayed: boolean;
  delayedUntil?: string;
  delayReason?: string;
  cancelledBy?: 'buyer' | 'seller';
  cancellationReason?: string;
  disputeReason?: string;
}

interface SimPaymentRecord {
  orderId: string;
  buyerId: string;
  sellerId: string;
  gatewayProvider: string;
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  method?: string;
  methodDetails?: Record<string, unknown>;
  amountPaise: number;
  status: 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
  refundId?: string;
}

interface SimLedger {
  orderId: string;
  sellerId: string;
  grossAmountPaise: number;
  netAmountPaise: number;
  status: 'escrow_held' | 'held_dispute' | 'available' | 'reversed';
}

class AmplofyBackendSimulator {
  listings = new Map<string, SimListing>();
  orders = new Map<string, SimOrder>();
  payments = new Map<string, SimPaymentRecord>(); // keyed by gatewayOrderId
  webhookEvents = new Set<string>();
  ledger = new Map<string, SimLedger>(); // keyed by orderId
  notifications: { userId: string; title: string; body: string }[] = [];
  notes: { orderId: string; authorId: string; body: string }[] = [];
  refundCalls: { gatewayPaymentId: string; amountPaise: number; reason: string }[] = [];
  gateway = new RazorpayGatewayAdapter();
  private seq = 1;

  // Server derives sellerId strictly from authenticated JWT (authUid)
  createListing(authUid: string, input: { title: string; type: 'product' | 'service'; basePrice: number; quantity: number; deliveryDays?: number; spoofedSellerId?: string }) {
    const id = `lst-${this.seq++}`;
    const listing: SimListing = {
      id,
      sellerId: authUid, // ALWAYS ignores input.spoofedSellerId!
      title: input.title,
      type: input.type,
      basePrice: input.basePrice,
      deliveryDays: input.deliveryDays ?? 3,
      quantity: input.quantity,
      reservedQuantity: 0,
      trackCapacity: true,
      acceptingOrders: input.quantity > 0,
      autoClosedOutOfStock: false,
      status: 'live',
      transactionStatus: input.quantity > 0 ? 'available' : 'out_of_stock',
    };
    this.listings.set(id, listing);
    return listing;
  }

  updateListingPrice(authUid: string, listingId: string, newPrice: number, attemptReassignSellerId?: string) {
    const l = this.listings.get(listingId);
    if (!l) throw new Error('Listing not found');
    if (l.sellerId !== authUid) throw new Error('RLS denied: seller can only modify their own listing');
    if (attemptReassignSellerId && attemptReassignSellerId !== l.sellerId) {
      throw new Error('Listing seller_id cannot be changed or spoofed');
    }
    l.basePrice = newPrice;
    return l;
  }

  toggleListingAvailability(authUid: string, listingId: string, acceptingOrders: boolean) {
    const l = this.listings.get(listingId);
    if (!l) throw new Error('Listing not found');
    if (l.sellerId !== authUid) throw new Error('Forbidden: only owner can change availability');
    if (acceptingOrders && l.trackCapacity && l.quantity - l.reservedQuantity <= 0) {
      throw new Error('Cannot mark In Stock with 0 available slots');
    }
    l.acceptingOrders = acceptingOrders;
    l.autoClosedOutOfStock = false; // Manual toggle clears auto-closed flag
    l.transactionStatus = acceptingOrders ? 'available' : 'out_of_stock';
    return l;
  }

  // Mirrors reserve_and_create_order + create-payment-order Edge Function
  async createPaymentOrder(
    authBuyerId: string,
    payload: {
      listingId: string;
      quantity?: number;
      preferredMethod?: 'card' | 'netbanking' | 'upi';
      inquiryMessage?: string;
      isEncrypted?: boolean;
      idempotencyKey?: string;
      spoofedAmount?: number; // intentionally ignored!
    },
    nowMs: number,
  ) {
    // 1. Idempotency replay
    if (payload.idempotencyKey) {
      for (const existing of this.orders.values()) {
        if (existing.idempotencyKey === payload.idempotencyKey && existing.buyerId === authBuyerId) {
          const pr = [...this.payments.values()].find((p) => p.orderId === existing.id);
          return { order: existing, gatewayOrderId: pr!.gatewayOrderId, replayed: true };
        }
      }
    }

    // 2. Anti-hoarding cap (max 3 active unpaid reservations per buyer)
    const activeUnpaid = [...this.orders.values()].filter(
      (o) =>
        o.buyerId === authBuyerId &&
        o.paymentStatus === 'pending' &&
        o.reservationExpiresAt &&
        new Date(o.reservationExpiresAt).getTime() > nowMs,
    ).length;
    if (activeUnpaid >= MAX_ACTIVE_UNPAID_RESERVATIONS) {
      throw new Error('Too many active unpaid checkouts (max 3)');
    }

    const l = this.listings.get(payload.listingId);
    if (!l) throw new Error('Listing not found');
    if (l.sellerId === authBuyerId) throw new Error('You cannot purchase your own listing');

    // Reclaim expired reservations on this listing
    this.sweepExpiredReservations(nowMs);

    if (!l.acceptingOrders || l.status !== 'live' || l.transactionStatus !== 'available') {
      throw new Error('This item is currently out of stock or not accepting new orders');
    }

    const qty = Math.max(1, payload.quantity ?? 1);
    if (l.trackCapacity) {
      const remaining = l.quantity - l.reservedQuantity;
      if (remaining < qty) {
        throw new Error('Sold out — no slots remaining');
      }
      l.reservedQuantity += qty;
      if (l.quantity - l.reservedQuantity <= 0) {
        l.acceptingOrders = false;
        l.transactionStatus = 'out_of_stock';
        l.autoClosedOutOfStock = true;
        this.notifications.push({
          userId: l.sellerId,
          title: 'Listing Automatically Marked Out of Stock',
          body: `"${l.title}" reached 0 remaining slots and was automatically closed.`,
        });
      }
    }

    // Authoritative server-side price (ignores payload.spoofedAmount completely!)
    const amount = l.basePrice * qty;
    const amountPaise = Math.round(amount * 100);
    const orderId = `ord-${String(this.seq++).padStart(6, '0')}`;
    const order: SimOrder = {
      id: orderId,
      listingId: l.id,
      buyerId: authBuyerId,
      sellerId: l.sellerId,
      quantity: qty,
      amount,
      amountPaise,
      currency: 'INR',
      status: 'pending',
      paymentStatus: 'pending',
      paymentMethod: payload.preferredMethod ?? 'card',
      inquiryMessage: payload.inquiryMessage ?? '',
      isEncrypted: Boolean(payload.isEncrypted),
      idempotencyKey: payload.idempotencyKey,
      createdAt: new Date(nowMs).toISOString(),
      reservationExpiresAt: new Date(nowMs + 15 * 60_000).toISOString(),
      isDelayed: false,
    };
    this.orders.set(orderId, order);

    const gatewayOrderId = `order_gw_${orderId}`;
    this.payments.set(gatewayOrderId, {
      orderId,
      buyerId: authBuyerId,
      sellerId: l.sellerId,
      gatewayProvider: 'razorpay',
      gatewayOrderId,
      method: payload.preferredMethod ?? 'card',
      amountPaise,
      status: 'created',
    });

    return { order, gatewayOrderId, replayed: false };
  }

  // Mirrors verify-payment Edge Function + finalize_payment_capture RPC
  async verifyPayment(
    authBuyerId: string,
    input: { orderId: string; gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string; method: 'card' | 'netbanking' | 'upi' },
    nowMs: number,
  ) {
    const pr = this.payments.get(input.gatewayOrderId);
    if (!pr || pr.orderId !== input.orderId) throw new Error('Payment record not found');
    if (pr.buyerId !== authBuyerId) throw new Error('Forbidden');

    const valid = await this.gateway.verifyClientSignature({
      gatewayOrderId: input.gatewayOrderId,
      gatewayPaymentId: input.gatewayPaymentId,
      gatewaySignature: input.gatewaySignature,
    });
    if (!valid) {
      this.releaseFailure(input.gatewayOrderId);
      throw new Error('Invalid payment signature');
    }

    return this.finalizeCapture(input.gatewayOrderId, input.gatewayPaymentId, input.method, nowMs);
  }

  // Mirrors payment-webhook Edge Function with real signature verification & event deduplication
  async handleWebhook(req: Request, rawBody: string, nowMs: number) {
    const ev = await this.gateway.verifyAndParseWebhook(req, rawBody);
    if (this.webhookEvents.has(ev.eventId)) {
      return { ok: true, deduplicated: true };
    }
    this.webhookEvents.add(ev.eventId);

    if (ev.eventType === 'payment.captured' && ev.gatewayOrderId && ev.gatewayPaymentId) {
      const cap = this.finalizeCapture(ev.gatewayOrderId, ev.gatewayPaymentId, ev.method ?? 'card', nowMs);
      return { ok: true, deduplicated: false, alreadyCaptured: cap.alreadyCaptured };
    }
    if (ev.eventType === 'payment.failed' && ev.gatewayOrderId) {
      this.releaseFailure(ev.gatewayOrderId);
      return { ok: true, deduplicated: false };
    }
    return { ok: true, deduplicated: false };
  }

  private finalizeCapture(gatewayOrderId: string, gatewayPaymentId: string, method: string, nowMs: number) {
    const pr = this.payments.get(gatewayOrderId)!;
    if (pr.status === 'captured') {
      return { orderId: pr.orderId, alreadyCaptured: true };
    }
    const o = this.orders.get(pr.orderId)!;
    const l = this.listings.get(o.listingId)!;

    pr.status = 'captured';
    pr.gatewayPaymentId = gatewayPaymentId;
    pr.method = method;

    o.paymentStatus = 'paid';
    o.paymentRef = gatewayPaymentId;
    o.paymentMethod = method;
    o.status = 'in_progress';
    o.acceptedAt = new Date(nowMs).toISOString();
    o.expectedDeliveryAt = new Date(nowMs + l.deliveryDays * 24 * 3600_000).toISOString();
    o.reservationExpiresAt = null;
    o.receiptNumber = `AMP-20261120-${o.id.replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase()}`;

    this.ledger.set(o.id, {
      orderId: o.id,
      sellerId: o.sellerId,
      grossAmountPaise: o.amountPaise,
      netAmountPaise: o.amountPaise,
      status: 'escrow_held',
    });

    if (l.trackCapacity) {
      l.quantity = Math.max(0, l.quantity - o.quantity);
      l.reservedQuantity = Math.max(0, l.reservedQuantity - o.quantity);
      if (l.quantity - l.reservedQuantity <= 0) {
        l.acceptingOrders = false;
        l.transactionStatus = l.type === 'product' && l.quantity === 0 ? 'sold' : 'out_of_stock';
        l.autoClosedOutOfStock = true;
      }
    }
    return { orderId: o.id, alreadyCaptured: false };
  }

  private releaseFailure(gatewayOrderId: string) {
    const pr = this.payments.get(gatewayOrderId);
    if (!pr || pr.status === 'captured' || pr.status === 'refunded') return;
    pr.status = 'failed';
    const o = this.orders.get(pr.orderId)!;
    if (o.paymentStatus !== 'paid') {
      const hadReservation = Boolean(o.reservationExpiresAt);
      o.paymentStatus = 'failed';
      o.reservationExpiresAt = null;
      if (hadReservation) {
        const l = this.listings.get(o.listingId)!;
        l.reservedQuantity = Math.max(0, l.reservedQuantity - o.quantity);
        if (l.autoClosedOutOfStock && l.quantity - l.reservedQuantity > 0) {
          l.acceptingOrders = true;
          l.transactionStatus = 'available';
          l.autoClosedOutOfStock = false;
        }
      }
    }
  }

  sweepExpiredReservations(nowMs: number) {
    let released = 0;
    for (const o of this.orders.values()) {
      if (o.paymentStatus === 'pending' && o.reservationExpiresAt && new Date(o.reservationExpiresAt).getTime() < nowMs) {
        o.paymentStatus = 'failed';
        o.reservationExpiresAt = null;
        const l = this.listings.get(o.listingId)!;
        l.reservedQuantity = Math.max(0, l.reservedQuantity - o.quantity);
        released += o.quantity;
        if (l.autoClosedOutOfStock && l.quantity - l.reservedQuantity > 0) {
          l.acceptingOrders = true;
          l.transactionStatus = 'available';
          l.autoClosedOutOfStock = false;
        }
      }
    }
    return released;
  }

  delayOrder(authSellerId: string, orderId: string, newDeliveryIso: string, reason: string, nowMs: number) {
    const o = this.orders.get(orderId);
    if (!o) throw new Error('Order not found');
    if (o.sellerId !== authSellerId) throw new Error('Forbidden');
    const win = canSellerDelayOrder(o, nowMs);
    if (!win.allowed) throw new Error(win.reason);
    o.isDelayed = true;
    o.delayedUntil = newDeliveryIso;
    o.delayReason = reason;
    const apology = buildDelayApologyPreview(newDeliveryIso, reason);
    this.notes.push({ orderId: o.id, authorId: o.sellerId, body: apology });
    this.notifications.push({ userId: o.buyerId, title: 'Order Delivery Update & Apology', body: apology });
    return { apology };
  }

  cancelOrder(authUserId: string, orderId: string, reason: string, nowMs: number) {
    const o = this.orders.get(orderId);
    if (!o) throw new Error('Order not found');
    let role: 'buyer' | 'seller';
    if (authUserId === o.buyerId) {
      role = 'buyer';
      const win = getBuyerCancelWindow(o, nowMs);
      if (!win.allowed) throw new Error(win.reason);
    } else if (authUserId === o.sellerId) {
      role = 'seller';
      const win = getSellerActionWindow(o, nowMs);
      if (!win.allowed) throw new Error(win.reason);
    } else {
      throw new Error('Forbidden');
    }

    const wasPaid = o.paymentStatus === 'paid';
    const l = this.listings.get(o.listingId)!;

    if (wasPaid) {
      const pr = [...this.payments.values()].find((p) => p.orderId === o.id && p.status === 'captured')!;
      this.refundCalls.push({ gatewayPaymentId: pr.gatewayPaymentId!, amountPaise: o.amountPaise, reason });
      pr.status = 'refunded';
      pr.refundId = `rfnd_${o.id}`;
      o.paymentStatus = 'refunded';
      l.quantity += o.quantity;
      const led = this.ledger.get(o.id);
      if (led) led.status = 'reversed';
    } else if (o.reservationExpiresAt) {
      l.reservedQuantity = Math.max(0, l.reservedQuantity - o.quantity);
    }

    if (l.autoClosedOutOfStock && l.quantity - l.reservedQuantity > 0) {
      l.acceptingOrders = true;
      l.transactionStatus = 'available';
      l.autoClosedOutOfStock = false;
    }

    o.status = 'cancelled';
    o.cancelledBy = role;
    o.cancellationReason = reason;
    o.reservationExpiresAt = null;

    const apology = buildCancellationApologyPreview(role, reason, wasPaid);
    this.notes.push({ orderId: o.id, authorId: authUserId, body: apology });
    this.notifications.push({
      userId: role === 'seller' ? o.buyerId : o.sellerId,
      title: role === 'seller' ? 'Order Cancelled & Apology' : 'Order Cancelled by Buyer',
      body: apology,
    });
    return { refunded: wasPaid, apology };
  }

  markDelivered(authSellerId: string, orderId: string, nowMs: number) {
    const o = this.orders.get(orderId)!;
    if (o.sellerId !== authSellerId) throw new Error('Forbidden');
    o.status = 'delivered';
    o.deliveredAt = new Date(nowMs).toISOString();
  }

  completeOrder(authBuyerId: string, orderId: string) {
    const o = this.orders.get(orderId)!;
    if (o.buyerId !== authBuyerId || o.status !== 'delivered') throw new Error('Invalid transition');
    o.status = 'completed';
    const led = this.ledger.get(o.id);
    if (led && led.status === 'escrow_held') led.status = 'available';
  }

  openDispute(authBuyerId: string, orderId: string, reason: string, nowMs: number) {
    const o = this.orders.get(orderId)!;
    if (o.buyerId !== authBuyerId) throw new Error('Forbidden');
    const check = canBuyerOpenDispute(o, nowMs);
    if (!check.allowed) throw new Error(check.reason);
    o.status = 'disputed';
    o.disputeReason = reason;
    const led = this.ledger.get(o.id);
    if (led) led.status = 'held_dispute';
  }

  autoCompleteDeliveredOrders(nowMs: number) {
    let completed = 0;
    const cutoff = AUTO_COMPLETE_DELIVERED_DAYS * 24 * 3600_000;
    for (const o of this.orders.values()) {
      if (o.status === 'delivered' && o.deliveredAt && nowMs - new Date(o.deliveredAt).getTime() > cutoff) {
        o.status = 'completed';
        const led = this.ledger.get(o.id);
        if (led && led.status === 'escrow_held') led.status = 'available';
        completed++;
      }
    }
    return completed;
  }
}

describe('BIG END-TO-END FLOW: Full Amplofy Marketplace, Payments, E2EE, Concurrency & SLA Suite', () => {
  const sellerA = '00000000-0000-4000-a000-000000000002';
  const sellerB = '00000000-0000-4000-a000-000000000003';
  const buyer1 = '00000000-0000-4000-a000-000000000001';
  const baseNow = new Date('2026-11-20T10:00:00.000Z').getTime();

  it('Scenario 1: Full Happy Path (Card payment + E2EE brief + concurrent webhook dedup + receipt + escrow payout)', async () => {
    const sim = new AmplofyBackendSimulator();
    const buyerKeys = await makeE2eePair();
    const sellerKeys = await makeE2eePair();
    const eavesdropperKeys = await makeE2eePair();

    // Seller creates listing (even if maliciously passing spoofedSellerId, server enforces authUid!)
    const listing = sim.createListing(sellerA, {
      title: 'Full-Stack Startup MVP',
      type: 'service',
      basePrice: 4999,
      quantity: 10,
      deliveryDays: 3,
      spoofedSellerId: sellerB,
    });
    assert.equal(listing.sellerId, sellerA);

    // Seller B CANNOT alter Seller A's price; Seller A CANNOT reassign sellerId
    assert.throws(() => sim.updateListingPrice(sellerB, listing.id, 1), /RLS denied/);
    assert.throws(() => sim.updateListingPrice(sellerA, listing.id, 5500, sellerB), /cannot be changed or spoofed/);

    // Buyer encrypts project brief with ECDH+AES-256-GCM; sends tampered price ₹1 -> server ignores tampered price!
    const salt = [buyer1, sellerA].sort().join(':');
    const rawBrief = 'Build our college fest ticketing web app. Admin pin: 7788';
    const cipherBrief = await e2eeEncrypt(rawBrief, buyerKeys.priv, sellerKeys.pub, salt);

    const { order, gatewayOrderId } = await sim.createPaymentOrder(
      buyer1,
      {
        listingId: listing.id,
        preferredMethod: 'card',
        inquiryMessage: cipherBrief,
        isEncrypted: true,
        idempotencyKey: 'idem-happy-1',
        spoofedAmount: 1, // ignored!
      },
      baseNow,
    );
    assert.equal(order.amount, 4999);
    assert.equal(order.amountPaise, 499900);
    assert.equal(listing.reservedQuantity, 1);

    // Double-click retry with same idempotencyKey returns same order without reserving a 2nd slot
    const replay = await sim.createPaymentOrder(
      buyer1,
      { listingId: listing.id, idempotencyKey: 'idem-happy-1' },
      baseNow + 500,
    );
    assert.equal(replay.replayed, true);
    assert.equal(listing.reservedQuantity, 1);

    // Buyer completes Card payment -> real HMAC-SHA256 verification
    const gwPayId = 'pay_CardHappy001';
    const sig = await hmacSha256Hex('e2e_secret_key_999', `${gatewayOrderId}|${gwPayId}`);
    const cap = await sim.verifyPayment(
      buyer1,
      { orderId: order.id, gatewayOrderId, gatewayPaymentId: gwPayId, gatewaySignature: sig, method: 'card' },
      baseNow + 30_000,
    );
    assert.equal(cap.alreadyCaptured, false);
    assert.equal(order.paymentStatus, 'paid');
    assert.equal(order.status, 'in_progress');
    assert.match(order.receiptNumber || '', /^AMP-20261120-/);
    assert.equal(listing.quantity, 9);
    assert.equal(listing.reservedQuantity, 0);
    assert.equal(sim.ledger.get(order.id)?.status, 'escrow_held');

    // Concurrent webhook arrives for same payment -> idempotent (does NOT double-decrement stock!)
    const whBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: gwPayId, order_id: gatewayOrderId, method: 'card', card: { last4: '4242' } } } },
    });
    const whSig = await hmacSha256Hex('e2e_whsec_999', whBody);
    const whReq1 = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': whSig, 'x-razorpay-event-id': 'evt_dup_1' },
      body: whBody,
    });
    const whRes1 = await sim.handleWebhook(whReq1, whBody, baseNow + 31_000);
    assert.equal(whRes1.alreadyCaptured, true);
    assert.equal(listing.quantity, 9, 'Stock must NOT be decremented twice');

    // Duplicate webhook event_id -> deduplicated immediately
    const whReq2 = new Request('https://example.com/payment-webhook', {
      method: 'POST',
      headers: { 'x-razorpay-signature': whSig, 'x-razorpay-event-id': 'evt_dup_1' },
      body: whBody,
    });
    const whRes2 = await sim.handleWebhook(whReq2, whBody, baseNow + 32_000);
    assert.equal(whRes2.deduplicated, true);

    // Seller decrypts buyer's E2EE brief; eavesdropper fails
    assert.equal(await e2eeDecrypt(order.inquiryMessage, sellerKeys.priv, buyerKeys.pub, salt), rawBrief);
    await assert.rejects(() => e2eeDecrypt(order.inquiryMessage, eavesdropperKeys.priv, buyerKeys.pub, salt));

    // Seller delivers -> Buyer completes -> Escrow releases to 'available'
    sim.markDelivered(sellerA, order.id, baseNow + 24 * 3600_000);
    sim.completeOrder(buyer1, order.id);
    assert.equal(order.status, 'completed');
    assert.equal(sim.ledger.get(order.id)?.status, 'available');
  });

  it('Scenario 2: Concurrency Stress Test — 50 slots vs 500 simultaneous buyers (zero overselling + auto-shutoff)', async () => {
    const sim = new AmplofyBackendSimulator();
    const listing = sim.createListing(sellerA, {
      title: 'Limited 50-Seat Placement Resume Review',
      type: 'service',
      basePrice: 499,
      quantity: 50,
    });

    // Fire 500 concurrent checkout requests from 500 distinct buyers
    const results = await Promise.allSettled(
      Array.from({ length: 500 }, (_, i) =>
        sim.createPaymentOrder(`buyer-stress-${i + 1}`, { listingId: listing.id, preferredMethod: 'netbanking' }, baseNow),
      ),
    );

    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');

    assert.equal(succeeded.length, 50, 'Exactly 50 buyers must succeed');
    assert.equal(failed.length, 450, 'Exactly 450 excess buyers must be rejected');
    assert.equal(listing.reservedQuantity, 50);
    assert.equal(listing.acceptingOrders, false, 'Listing must auto-shutoff at 0 remaining slots');
    assert.equal(listing.autoClosedOutOfStock, true);
    assert.equal(listing.transactionStatus, 'out_of_stock');
    assert.ok(
      sim.notifications.some((n) => n.userId === sellerA && /Automatically Marked Out of Stock/i.test(n.title)),
      'Seller must be notified on auto-shutoff',
    );
  });

  it('Scenario 3: Anti-Hoarding Cart-Blocking Attack (max 3 active unpaid reservations per buyer)', async () => {
    const sim = new AmplofyBackendSimulator();
    const listing = sim.createListing(sellerA, { title: 'Workshop Seat', type: 'service', basePrice: 299, quantity: 50 });

    await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow);
    await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow + 1000);
    await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow + 2000);

    await assert.rejects(
      () => sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow + 3000),
      /Too many active unpaid checkouts \(max 3\)/,
    );
    assert.equal(listing.reservedQuantity, 3);
  });

  it('Scenario 4: 15-Min Expiry Sweep auto-reopens auto-closed listing, but NEVER overrides manual seller shutoff', async () => {
    const sim = new AmplofyBackendSimulator();
    const listing = sim.createListing(sellerA, { title: 'Last Slot Audit', type: 'service', basePrice: 999, quantity: 1 });

    // Buyer reserves last slot -> listing auto-closes
    await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow);
    assert.equal(listing.acceptingOrders, false);
    assert.equal(listing.autoClosedOutOfStock, true);

    // 16 minutes pass -> background cron sweep reclaims slot & auto-reopens listing!
    const released = sim.sweepExpiredReservations(baseNow + 16 * 60_000);
    assert.equal(released, 1);
    assert.equal(listing.reservedQuantity, 0);
    assert.equal(listing.acceptingOrders, true);
    assert.equal(listing.autoClosedOutOfStock, false);

    // Now test manual seller Out-of-Stock toggle: even if an order expires/cancels, manual shutoff MUST hold!
    const listing2 = sim.createListing(sellerA, { title: 'Manual Pause Service', type: 'service', basePrice: 999, quantity: 2 });
    await sim.createPaymentOrder(buyer1, { listingId: listing2.id }, baseNow);
    sim.toggleListingAvailability(sellerA, listing2.id, false);
    assert.equal(listing2.autoClosedOutOfStock, false);

    sim.sweepExpiredReservations(baseNow + 16 * 60_000);
    assert.equal(listing2.acceptingOrders, false, 'Manual seller shutoff must NOT be overridden by cron sweep');
  });

  it('Scenario 5: Buyer 5-Min Cancellation (Netbanking refund + slot restore) vs 5m01s Expiry', async () => {
    const sim = new AmplofyBackendSimulator();
    const listing = sim.createListing(sellerA, { title: 'Logo Kit', type: 'service', basePrice: 1200, quantity: 2 });

    // Paid Netbanking order cancelled at 3 minutes -> full refund + escrow reversed + slot restored!
    const { order: o1, gatewayOrderId: gw1 } = await sim.createPaymentOrder(buyer1, { listingId: listing.id, preferredMethod: 'netbanking' }, baseNow);
    const sig1 = await hmacSha256Hex('e2e_secret_key_999', `${gw1}|pay_nb_1`);
    await sim.verifyPayment(buyer1, { orderId: o1.id, gatewayOrderId: gw1, gatewayPaymentId: 'pay_nb_1', gatewaySignature: sig1, method: 'netbanking' }, baseNow + 10_000);
    assert.equal(listing.quantity, 1);

    const cancelRes = sim.cancelOrder(buyer1, o1.id, 'Ordered wrong package tier', baseNow + 3 * 60_000);
    assert.equal(cancelRes.refunded, true);
    assert.equal(o1.paymentStatus, 'refunded');
    assert.equal(sim.ledger.get(o1.id)?.status, 'reversed');
    assert.equal(listing.quantity, 2, 'Cancelled paid order must restore slot');
    assert.equal(sim.refundCalls.length, 1);

    // Second order: buyer tries to cancel at 5m01s -> REJECTED!
    const { order: o2 } = await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow + 10_000);
    assert.throws(
      () => sim.cancelOrder(buyer1, o2.id, 'Too late', baseNow + 10_000 + BUYER_CANCEL_WINDOW_MS + 1),
      /5-minute cancellation window has expired/,
    );
  });

  it('Scenario 6: Seller 5-Hour Delay & Cancel Window (formal apology + refund) vs 5h01s Mandatory Delivery', async () => {
    const sim = new AmplofyBackendSimulator();
    const listing = sim.createListing(sellerA, { title: 'Pitch Deck Design', type: 'service', basePrice: 2500, quantity: 3 });

    const { order: o1, gatewayOrderId: gw1 } = await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow);
    const sig1 = await hmacSha256Hex('e2e_secret_key_999', `${gw1}|pay_s1`);
    await sim.verifyPayment(buyer1, { orderId: o1.id, gatewayOrderId: gw1, gatewayPaymentId: 'pay_s1', gatewaySignature: sig1, method: 'card' }, baseNow + 1000);

    // At 2 hours: Seller delays order -> succeeds with formal apology
    const revisedDate = new Date(baseNow + 5 * 24 * 3600_000).toISOString();
    const delayRes = sim.delayOrder(sellerA, o1.id, revisedDate, 'Urgent academic exam conflict, need 2 extra days', baseNow + 2 * 3600_000);
    assert.equal(o1.isDelayed, true);
    assert.match(delayRes.apology, /sincerely apologize/i);

    // At 5 hours + 1ms: Seller tries to delay OR cancel -> BOTH REJECTED (delivery mandatory!)
    const after5h = baseNow + 1000 + SELLER_ACTION_WINDOW_MS + 1;
    assert.throws(() => sim.delayOrder(sellerA, o1.id, revisedDate, 'Trying to delay again after 5h', after5h), /5-hour.*expired/i);
    assert.throws(() => sim.cancelOrder(sellerA, o1.id, 'Cannot do it anymore', after5h), /5-hour.*expired/i);

    // Separate paid order cancelled by seller at 4h30m -> succeeds, full refund + formal apology!
    const { order: o2, gatewayOrderId: gw2 } = await sim.createPaymentOrder('buyer-2', { listingId: listing.id }, baseNow);
    const sig2 = await hmacSha256Hex('e2e_secret_key_999', `${gw2}|pay_s2`);
    await sim.verifyPayment('buyer-2', { orderId: o2.id, gatewayOrderId: gw2, gatewayPaymentId: 'pay_s2', gatewaySignature: sig2, method: 'card' }, baseNow + 1000);

    const sellerCancel = sim.cancelOrder(sellerA, o2.id, 'Unforeseen medical emergency', baseNow + 4.5 * 3600_000);
    assert.equal(sellerCancel.refunded, true);
    assert.equal(o2.cancelledBy, 'seller');
    assert.match(sellerCancel.apology, /sincerely apologize/i);
    assert.match(sellerCancel.apology, /full refund has been initiated/i);
  });

  it('Scenario 7: Missed Deadline Dispute (Escrow Freeze) & 5-Day Ghost Buyer Auto-Completion', async () => {
    const sim = new AmplofyBackendSimulator();
    const listing = sim.createListing(sellerA, { title: 'Video Editing Pack', type: 'service', basePrice: 1800, quantity: 5, deliveryDays: 2 });

    // Order A: Seller misses 2-day deadline -> Buyer opens dispute -> Escrow frozen!
    const { order: oA, gatewayOrderId: gwA } = await sim.createPaymentOrder(buyer1, { listingId: listing.id }, baseNow);
    const sigA = await hmacSha256Hex('e2e_secret_key_999', `${gwA}|pay_dA`);
    await sim.verifyPayment(buyer1, { orderId: oA.id, gatewayOrderId: gwA, gatewayPaymentId: 'pay_dA', gatewaySignature: sigA, method: 'upi' }, baseNow + 1000);

    // Before deadline: non-delivery dispute rejected
    assert.throws(() => sim.openDispute(buyer1, oA.id, 'Where is my video?', baseNow + 24 * 3600_000), /delivery is due/i);
    // After 2-day deadline: dispute opens & freezes escrow!
    sim.openDispute(buyer1, oA.id, 'Seller missed the 2-day deadline with no delivery', baseNow + 3 * 24 * 3600_000);
    assert.equal(oA.status, 'disputed');
    assert.equal(sim.ledger.get(oA.id)?.status, 'held_dispute');

    // Order B: Seller delivers, buyer ghosts for 5+ days -> Auto-completes & releases seller escrow!
    const { order: oB, gatewayOrderId: gwB } = await sim.createPaymentOrder('buyer-ghost', { listingId: listing.id }, baseNow);
    const sigB = await hmacSha256Hex('e2e_secret_key_999', `${gwB}|pay_dB`);
    await sim.verifyPayment('buyer-ghost', { orderId: oB.id, gatewayOrderId: gwB, gatewayPaymentId: 'pay_dB', gatewaySignature: sigB, method: 'card' }, baseNow + 1000);
    sim.markDelivered(sellerA, oB.id, baseNow + 12 * 3600_000);

    // Day 4: still delivered
    assert.equal(sim.autoCompleteDeliveredOrders(baseNow + 4 * 24 * 3600_000), 0);
    assert.equal(oB.status, 'delivered');

    // Day 6: auto-completed & seller funds available!
    assert.equal(sim.autoCompleteDeliveredOrders(baseNow + 6 * 24 * 3600_000), 1);
    assert.equal(oB.status, 'completed');
    assert.equal(sim.ledger.get(oB.id)?.status, 'available');
  });
});
