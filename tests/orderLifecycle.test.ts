import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUYER_CANCEL_WINDOW_MS,
  SELLER_ACTION_WINDOW_MS,
  getBuyerCancelWindow,
  getSellerActionWindow,
  canSellerDelayOrder,
  isListingAvailableForOrder,
  getAvailableSlots,
  canBuyerOpenDispute,
  formatINR,
  formatRemainingDuration,
  buildDelayApologyPreview,
  buildCancellationApologyPreview,
} from '../src/lib/orderLifecycle.ts';

describe('Buyer 5-minute cancellation window', () => {
  const baseCreated = '2026-11-20T10:00:00.000Z';
  const baseCreatedMs = new Date(baseCreated).getTime();

  it('allows buyer to cancel immediately after ordering', () => {
    const res = getBuyerCancelWindow(
      { status: 'in_progress', createdAt: baseCreated },
      baseCreatedMs + 60_000,
    );
    assert.equal(res.allowed, true);
    assert.equal(res.remainingMs, 4 * 60_000);
  });

  it('allows buyer to cancel at exact 5m00s boundary', () => {
    const res = getBuyerCancelWindow(
      { status: 'pending', createdAt: baseCreated },
      baseCreatedMs + BUYER_CANCEL_WINDOW_MS,
    );
    assert.equal(res.allowed, true);
    assert.equal(res.remainingMs, 0);
  });

  it('blocks buyer cancellation 1ms after 5 minutes', () => {
    const res = getBuyerCancelWindow(
      { status: 'in_progress', createdAt: baseCreated },
      baseCreatedMs + BUYER_CANCEL_WINDOW_MS + 1,
    );
    assert.equal(res.allowed, false);
    assert.match(res.reason || '', /5-minute cancellation window has expired/i);
  });

  it('blocks buyer cancellation if seller already delivered within 5 minutes', () => {
    const res = getBuyerCancelWindow(
      { status: 'delivered', createdAt: baseCreated },
      baseCreatedMs + 30_000,
    );
    assert.equal(res.allowed, false);
    assert.match(res.reason || '', /delivered/i);
  });

  it('blocks buyer cancellation on already cancelled or completed orders', () => {
    assert.equal(getBuyerCancelWindow({ status: 'cancelled', createdAt: baseCreated }, baseCreatedMs).allowed, false);
    assert.equal(getBuyerCancelWindow({ status: 'completed', createdAt: baseCreated }, baseCreatedMs).allowed, false);
    assert.equal(getBuyerCancelWindow({ status: 'reviewed', createdAt: baseCreated }, baseCreatedMs).allowed, false);
  });
});

describe('Seller 5-hour delay & cancellation window', () => {
  const createdAt = '2026-11-20T09:00:00.000Z';
  const acceptedAt = '2026-11-20T10:00:00.000Z';
  const acceptedMs = new Date(acceptedAt).getTime();

  it('allows seller to delay or cancel within 5 hours of acceptance', () => {
    const now = acceptedMs + 4 * 60 * 60 * 1000;
    const cancelRes = getSellerActionWindow({ status: 'in_progress', createdAt, acceptedAt }, now);
    const delayRes = canSellerDelayOrder({ status: 'in_progress', createdAt, acceptedAt }, now);
    assert.equal(cancelRes.allowed, true);
    assert.equal(delayRes.allowed, true);
    assert.equal(cancelRes.remainingMs, 60 * 60 * 1000);
  });

  it('allows seller at exact 5h00m boundary', () => {
    const now = acceptedMs + SELLER_ACTION_WINDOW_MS;
    assert.equal(getSellerActionWindow({ status: 'in_progress', createdAt, acceptedAt }, now).allowed, true);
    assert.equal(canSellerDelayOrder({ status: 'in_progress', createdAt, acceptedAt }, now).allowed, true);
  });

  it('forces seller to deliver after 5 hours (blocks both delay and cancel)', () => {
    const now = acceptedMs + SELLER_ACTION_WINDOW_MS + 1;
    const cancelRes = getSellerActionWindow({ status: 'in_progress', createdAt, acceptedAt }, now);
    const delayRes = canSellerDelayOrder({ status: 'in_progress', createdAt, acceptedAt }, now);
    assert.equal(cancelRes.allowed, false);
    assert.equal(delayRes.allowed, false);
    assert.match(cancelRes.reason || '', /5-hour.*expired/i);
    assert.match(delayRes.reason || '', /5-hour.*expired/i);
  });

  it('blocks delaying an unaccepted pending inquiry before acceptance/payment', () => {
    const delayRes = canSellerDelayOrder({ status: 'pending', createdAt, acceptedAt: null }, acceptedMs);
    assert.equal(delayRes.allowed, false);
    assert.match(delayRes.reason || '', /accepted or paid/i);
  });

  it('blocks seller delay/cancel once delivered or completed', () => {
    assert.equal(canSellerDelayOrder({ status: 'delivered', createdAt, acceptedAt }, acceptedMs + 1000).allowed, false);
    assert.equal(getSellerActionWindow({ status: 'completed', createdAt, acceptedAt }, acceptedMs + 1000).allowed, false);
  });
});

describe('Seller Out-of-Stock / Availability toggle', () => {
  it('accepts orders when live and acceptingOrders is true', () => {
    const res = isListingAvailableForOrder({
      status: 'live',
      acceptingOrders: true,
      transactionStatus: 'available',
      quantity: 3,
    });
    assert.equal(res.available, true);
  });

  it('blocks orders when seller toggles acceptingOrders = false', () => {
    const res = isListingAvailableForOrder({
      status: 'live',
      acceptingOrders: false,
      transactionStatus: 'out_of_stock',
      quantity: 5,
    });
    assert.equal(res.available, false);
    assert.match(res.message || '', /Out of Stock/i);
  });

  it('blocks orders when listing is paused, draft, sold, or zero quantity', () => {
    assert.equal(isListingAvailableForOrder({ status: 'paused', acceptingOrders: true }).available, false);
    assert.equal(isListingAvailableForOrder({ status: 'draft', acceptingOrders: true }).available, false);
    assert.equal(isListingAvailableForOrder({ status: 'sold', acceptingOrders: true }).available, false);
    assert.equal(isListingAvailableForOrder({ status: 'live', acceptingOrders: true, quantity: 0 }).available, false);
  });

  it('enforces automatic capacity shutoff when 50/50 service slots are reserved or sold', () => {
    assert.equal(getAvailableSlots({ quantity: 50, reservedQuantity: 49, trackCapacity: true }), 1);
    assert.equal(
      isListingAvailableForOrder({ status: 'live', acceptingOrders: true, quantity: 50, reservedQuantity: 49, trackCapacity: true }).available,
      true,
    );

    // 50th buyer takes last slot -> 0 available -> blocked even if acceptingOrders wasn't manually toggled
    assert.equal(getAvailableSlots({ quantity: 50, reservedQuantity: 50, trackCapacity: true }), 0);
    const exhausted = isListingAvailableForOrder({
      status: 'live',
      acceptingOrders: true,
      quantity: 50,
      reservedQuantity: 50,
      trackCapacity: true,
    });
    assert.equal(exhausted.available, false);
    assert.match(exhausted.message || '', /slots\/stock are currently taken/i);

    // Auto-closed message clearly informs buyer
    const autoClosed = isListingAvailableForOrder({
      status: 'live',
      acceptingOrders: false,
      autoClosedOutOfStock: true,
      quantity: 0,
      reservedQuantity: 0,
      trackCapacity: true,
    });
    assert.equal(autoClosed.available, false);
    assert.match(autoClosed.message || '', /automatically closed/i);
  });
});

describe('Formal apology messages & formatting helpers', () => {
  it('formats remaining duration cleanly', () => {
    assert.equal(formatRemainingDuration(0), 'Expired');
    assert.equal(formatRemainingDuration(45_000), '45s');
    assert.equal(formatRemainingDuration(125_000), '2m 5s');
    assert.equal(formatRemainingDuration(2 * 3600_000 + 15 * 60_000), '2h 15m');
  });

  it('builds professional formal apology messages for delay and seller cancellation with refund notice', () => {
    const delayMsg = buildDelayApologyPreview('2026-11-22T12:00:00.000Z', 'Unexpected equipment maintenance');
    assert.match(delayMsg, /sincerely apologize/i);
    assert.match(delayMsg, /Unexpected equipment maintenance/);

    const cancelPaidMsg = buildCancellationApologyPreview('seller', 'Raw material shortage', true);
    assert.match(cancelPaidMsg, /sincerely apologize/i);
    assert.match(cancelPaidMsg, /full refund has been initiated/i);

    const cancelUnpaidMsg = buildCancellationApologyPreview('buyer', 'Ordered wrong tier', false);
    assert.match(cancelUnpaidMsg, /5-minute window/i);
    assert.match(cancelUnpaidMsg, /No payment had been captured/i);
  });

  it('formats INR currency consistently', () => {
    assert.equal(formatINR(1500), '₹1,500');
    assert.equal(formatINR(99.5), '₹99.5');
  });
});

describe('Disputes & SLA deadline rules', () => {
  const deadline = '2026-11-23T12:00:00.000Z';
  const deadlineMs = new Date(deadline).getTime();

  it('allows buyer to dispute a delivered order immediately', () => {
    assert.equal(canBuyerOpenDispute({ status: 'delivered', expectedDeliveryAt: deadline }, deadlineMs - 10_000).allowed, true);
  });

  it('blocks non-delivery dispute before expected delivery deadline', () => {
    const res = canBuyerOpenDispute({ status: 'in_progress', expectedDeliveryAt: deadline }, deadlineMs - 1000);
    assert.equal(res.allowed, false);
  });

  it('allows non-delivery dispute after seller misses expected or delayed deadline', () => {
    assert.equal(canBuyerOpenDispute({ status: 'in_progress', expectedDeliveryAt: deadline }, deadlineMs + 1000).allowed, true);

    // If seller delayed to a later date, respects delayedUntil
    const laterDelay = '2026-11-25T12:00:00.000Z';
    const laterMs = new Date(laterDelay).getTime();
    assert.equal(
      canBuyerOpenDispute({ status: 'in_progress', expectedDeliveryAt: deadline, delayedUntil: laterDelay }, deadlineMs + 1000).allowed,
      false,
    );
    assert.equal(
      canBuyerOpenDispute({ status: 'in_progress', expectedDeliveryAt: deadline, delayedUntil: laterDelay }, laterMs + 1000).allowed,
      true,
    );
  });

  it('blocks dispute on terminal or already-disputed orders', () => {
    assert.equal(canBuyerOpenDispute({ status: 'completed', expectedDeliveryAt: deadline }, deadlineMs + 1000).allowed, false);
    assert.equal(canBuyerOpenDispute({ status: 'cancelled', expectedDeliveryAt: deadline }, deadlineMs + 1000).allowed, false);
    assert.equal(canBuyerOpenDispute({ status: 'disputed', expectedDeliveryAt: deadline }, deadlineMs + 1000).allowed, false);
  });
});
