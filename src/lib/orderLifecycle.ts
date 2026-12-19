import type { Listing, Order } from '../data/types';

export const BUYER_CANCEL_WINDOW_MS = 5 * 60 * 1000; // 5 min buyer cancel window
export const SELLER_ACTION_WINDOW_MS = 5 * 60 * 60 * 1000; // 5 hr seller delay/cancel window
export const MAX_ACTIVE_UNPAID_RESERVATIONS = 3; // stop ppl from hoarding slots
export const AUTO_COMPLETE_DELIVERED_DAYS = 5; // if buyer ghosts for 5 days just auto-complete it

const TERMINAL_OR_DELIVERED_STATUSES = new Set([
  'delivered',
  'completed',
  'reviewed',
  'cancelled',
  'disputed',
]);

export interface WindowCheckResult {
  allowed: boolean;
  remainingMs: number;
  deadlineIso: string | null;
  reason?: string;
}

export function getBuyerCancelWindow(
  order: Pick<Order, 'status' | 'createdAt'>,
  nowMs: number = Date.now(),
): WindowCheckResult {
  if (TERMINAL_OR_DELIVERED_STATUSES.has(order.status)) {
    return {
      allowed: false,
      remainingMs: 0,
      deadlineIso: null,
      reason: `Order cannot be cancelled once it is ${order.status}.`,
    };
  }

  const createdMs = new Date(order.createdAt).getTime();
  if (Number.isNaN(createdMs)) {
    return {
      allowed: false,
      remainingMs: 0,
      deadlineIso: null,
      reason: 'Invalid order creation timestamp.',
    };
  }

  const deadlineMs = createdMs + BUYER_CANCEL_WINDOW_MS;
  const remainingMs = Math.max(0, deadlineMs - nowMs);
  const allowed = nowMs <= deadlineMs;

  return {
    allowed,
    remainingMs,
    deadlineIso: new Date(deadlineMs).toISOString(),
    reason: allowed ? undefined : 'Buyer 5-minute cancellation window has expired.',
  };
}

export function getSellerActionWindow(
  order: Pick<Order, 'status' | 'createdAt' | 'acceptedAt'>,
  nowMs: number = Date.now(),
): WindowCheckResult {
  if (TERMINAL_OR_DELIVERED_STATUSES.has(order.status)) {
    return {
      allowed: false,
      remainingMs: 0,
      deadlineIso: null,
      reason: `Order cannot be delayed or cancelled once it is ${order.status}.`,
    };
  }

  // Before formal acceptance/in_progress, seller can still cancel/decline an inquiry/quote
  const isAcceptedOrActive = Boolean(order.acceptedAt) || order.status === 'accepted' || order.status === 'in_progress';
  if (!isAcceptedOrActive) {
    return {
      allowed: true,
      remainingMs: SELLER_ACTION_WINDOW_MS,
      deadlineIso: null,
    };
  }

  const anchorIso = order.acceptedAt || order.createdAt;
  const anchorMs = new Date(anchorIso).getTime();
  if (Number.isNaN(anchorMs)) {
    return {
      allowed: false,
      remainingMs: 0,
      deadlineIso: null,
      reason: 'Invalid acceptance timestamp.',
    };
  }

  const deadlineMs = anchorMs + SELLER_ACTION_WINDOW_MS;
  const remainingMs = Math.max(0, deadlineMs - nowMs);
  const allowed = nowMs <= deadlineMs;

  return {
    allowed,
    remainingMs,
    deadlineIso: new Date(deadlineMs).toISOString(),
    reason: allowed
      ? undefined
      : 'Seller 5-hour delay/cancellation window has expired. Order must be delivered.',
  };
}

export function canSellerDelayOrder(
  order: Pick<Order, 'status' | 'createdAt' | 'acceptedAt'>,
  nowMs: number = Date.now(),
): WindowCheckResult {
  if (TERMINAL_OR_DELIVERED_STATUSES.has(order.status)) {
    return {
      allowed: false,
      remainingMs: 0,
      deadlineIso: null,
      reason: `Cannot delay an order that is ${order.status}.`,
    };
  }
  const isAcceptedOrActive = Boolean(order.acceptedAt) || order.status === 'accepted' || order.status === 'in_progress';
  if (!isAcceptedOrActive) {
    return {
      allowed: false,
      remainingMs: 0,
      deadlineIso: null,
      reason: 'Order must be accepted or paid before delivery can be delayed.',
    };
  }
  return getSellerActionWindow(order, nowMs);
}

export function getAvailableSlots(
  listing: Pick<Listing, 'quantity' | 'reservedQuantity' | 'trackCapacity'>,
): number | null {
  if (listing.trackCapacity === false) return null; // unlimited
  if (typeof listing.quantity !== 'number') return null;
  const reserved = typeof listing.reservedQuantity === 'number' ? listing.reservedQuantity : 0;
  return Math.max(0, listing.quantity - reserved);
}

export function isListingAvailableForOrder(
  listing: Pick<
    Listing,
    'status' | 'acceptingOrders' | 'transactionStatus' | 'quantity' | 'reservedQuantity' | 'trackCapacity' | 'autoClosedOutOfStock'
  >,
): { available: boolean; message?: string } {
  if (listing.acceptingOrders === false) {
    return {
      available: false,
      message: listing.autoClosedOutOfStock
        ? 'All available slots for this listing have been sold out and orders were automatically closed.'
        : 'Seller has marked this listing as Out of Stock / Temporarily Unavailable.',
    };
  }
  if (listing.status === 'paused' || listing.status === 'draft' || listing.status === 'sold') {
    return {
      available: false,
      message: `This listing is currently ${listing.status} and not accepting orders.`,
    };
  }
  if (listing.transactionStatus === 'out_of_stock' || listing.transactionStatus === 'sold') {
    return {
      available: false,
      message: 'This item is currently out of stock.',
    };
  }
  const availableSlots = getAvailableSlots(listing);
  if (availableSlots !== null && availableSlots <= 0) {
    return {
      available: false,
      message: 'All available slots/stock are currently taken or reserved in checkout.',
    };
  }
  return { available: true };
}

export function formatRemainingDuration(ms: number): string {
  if (ms <= 0) return 'Expired';
  const totalSec = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function buildDelayApologyPreview(newDeliveryAtIso: string, reason: string): string {
  const formattedDate = new Date(newDeliveryAtIso).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    `Formal Delivery Update & Apology: We sincerely apologize for the inconvenience, ` +
    `but your order delivery has been rescheduled to ${formattedDate}. ` +
    `Reason: ${reason.trim()}. Thank you for your patience and understanding.`
  );
}

export function formatINR(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function canBuyerOpenDispute(
  order: Pick<Order, 'status' | 'expectedDeliveryAt' | 'delayedUntil'>,
  nowMs: number = Date.now(),
): { allowed: boolean; reason?: string } {
  if (order.status === 'cancelled' || order.status === 'completed' || order.status === 'reviewed' || order.status === 'disputed') {
    return {
      allowed: false,
      reason: `Cannot open a dispute on an order in status ${order.status}.`,
    };
  }

  // Quality/deliverable dispute is always open while status === 'delivered'
  if (order.status === 'delivered') {
    return { allowed: true };
  }

  // Non-delivery dispute opens once committed delivery deadline has passed
  const deadlineIso = order.delayedUntil || order.expectedDeliveryAt;
  if (!deadlineIso) {
    return {
      allowed: false,
      reason: 'A non-delivery dispute can only be opened after the committed delivery deadline.',
    };
  }
  const deadlineMs = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadlineMs) || nowMs <= deadlineMs) {
    return {
      allowed: false,
      reason: `Delivery is due by ${new Date(deadlineMs).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. You can raise a dispute if the seller misses this deadline.`,
    };
  }
  return { allowed: true };
}

export function buildCancellationApologyPreview(
  actorRole: 'buyer' | 'seller',
  reason: string,
  isPaid: boolean,
): string {
  if (actorRole === 'seller') {
    const refundClause = isPaid
      ? 'A full refund has been initiated to your original payment method and will reflect within 5–7 business days.'
      : 'No charges were captured for this order.';
    return (
      `Formal Order Cancellation & Apology: We sincerely apologize for the inconvenience, ` +
      `but the seller is unable to fulfill this order and has had to cancel it. ` +
      `Reason: ${reason.trim()}. ${refundClause}`
    );
  }
  const refundClause = isPaid
    ? 'A full refund has been initiated to your original payment method.'
    : 'No payment had been captured.';
  return `Order Cancelled by Buyer (within 5-minute window). Reason: ${reason.trim()}. ${refundClause}`;
}
