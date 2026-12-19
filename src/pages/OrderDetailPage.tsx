import { useState, useMemo, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Send,
  Paperclip,
  Star,
  FileCheck,
  FileText,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ExternalLink,
  MessageSquare,
  DollarSign,
  Package,
  Layers,
  ChevronRight,
  Info,
  XCircle,
  CalendarClock,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  getBuyerCancelWindow,
  getSellerActionWindow,
  canSellerDelayOrder,
  canBuyerOpenDispute,
  formatINR,
  formatRemainingDuration,
  buildDelayApologyPreview,
  buildCancellationApologyPreview,
} from '@/lib/orderLifecycle';
import { StatusChip } from '@/components/ui/Chip';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import ContactSellerModal from '@/components/ContactSellerModal';
import type { OrderStatus, OrderNote } from '@/data/types';

// The 7 pipeline steps
const PIPELINE_STEPS: { key: OrderStatus; label: string; desc: string }[] = [
  { key: 'inquiry', label: 'Inquiry', desc: 'Requirements submitted' },
  { key: 'quote_sent', label: 'Quote Sent', desc: 'Pricing confirmed' },
  { key: 'accepted', label: 'Accepted', desc: 'Order agreed' },
  { key: 'in_progress', label: 'In Progress', desc: 'Work underway' },
  { key: 'delivered', label: 'Delivered', desc: 'Deliverables submitted' },
  { key: 'completed', label: 'Completed', desc: 'Deliverables accepted' },
  { key: 'reviewed', label: 'Reviewed', desc: 'Review published' },
];

function getPipelineIndex(status: OrderStatus): number {
  const map: Record<OrderStatus, number> = {
    pending: 0,
    inquiry: 0,
    quote_sent: 1,
    accepted: 2,
    in_progress: 3,
    delivered: 4,
    completed: 5,
    reviewed: 6,
    cancelled: -1,
    disputed: -1,
  };
  return map[status] ?? 0;
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    orders,
    orderNotes,
    currentUser,
    updateOrderStatus,
    delayOrder,
    cancelOrder,
    openDispute,
    addOrderNote,
    addReview,
    listings,
    startups,
  } = useApp();

  const [noteBody, setNoteBody] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [showAttachmentInput, setShowAttachmentInput] = useState(false);
  const [isPostingNote, setIsPostingNote] = useState(false);

  // Live clock for 5-min buyer & 5-hour seller windows
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  // Delay & Cancel modals
  const [isDelayModalOpen, setIsDelayModalOpen] = useState(false);
  const [delayDateTime, setDelayDateTime] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [delayReason, setDelayReason] = useState('');
  const [isSubmittingDelay, setIsSubmittingDelay] = useState(false);

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);

  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

  // Contact seller modal
  const [isContactOpen, setIsContactOpen] = useState(false);

  // Review modal
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Find order
  const order = useMemo(() => {
    return orders.find(o => o.id === id);
  }, [orders, id]);

  // Find notes for this order
  const notes = useMemo(() => {
    return orderNotes.filter(n => n.orderId === id);
  }, [orderNotes, id]);

  // Related listing
  const listing = useMemo(() => {
    if (!order) return undefined;
    return listings.find(l => l.id === order.listingId);
  }, [listings, order]);

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Order Not Found</h2>
        <p className="text-xs text-slate-500">
          The requested order ID does not exist or has been archived.
        </p>
        <Link to="/orders">
          <Button variant="primary" size="sm">
            Back to Orders
          </Button>
        </Link>
      </div>
    );
  }

  const isBuyer = currentUser?.id === order.buyerId;
  const isSeller = currentUser?.id === order.sellerId;
  const currentStepIndex = getPipelineIndex(order.status);

  const buyerCancelWindow = getBuyerCancelWindow(order, nowMs);
  const sellerActionWindow = getSellerActionWindow(order, nowMs);
  const sellerDelayWindow = canSellerDelayOrder(order, nowMs);
  const buyerDisputeCheck = canBuyerOpenDispute(order, nowMs);

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disputeReason.trim().length < 10) {
      toast.error('Please describe the issue in at least 10 characters.');
      return;
    }
    setIsSubmittingDispute(true);
    const res = await openDispute(order.id, disputeReason.trim());
    setIsSubmittingDispute(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setIsDisputeModalOpen(false);
    setDisputeReason('');
    toast.success('Dispute opened & escrow settlement frozen pending review.');
  };

  const handleDelaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delayDateTime || delayReason.trim().length < 10) {
      toast.error('Please enter a future delivery date and a clear reason (min 10 characters).');
      return;
    }
    setIsSubmittingDelay(true);
    const res = await delayOrder(order.id, new Date(delayDateTime).toISOString(), delayReason.trim());
    setIsSubmittingDelay(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setIsDelayModalOpen(false);
    setDelayReason('');
    toast.success('Order delayed & formal apology sent to buyer.');
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cancelReason.trim().length < 5) {
      toast.error('Please enter a brief cancellation reason (min 5 characters).');
      return;
    }
    setIsSubmittingCancel(true);
    const res = await cancelOrder(order.id, cancelReason.trim());
    setIsSubmittingCancel(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setIsCancelModalOpen(false);
    setCancelReason('');
    toast.success(
      res.refundStatus === 'refunded'
        ? 'Order cancelled, full refund initiated, and apology dispatched.'
        : 'Order cancelled and notice dispatched.',
    );
  };

  // Handler: Add Order Note
  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;

    setIsPostingNote(true);
    const res = await addOrderNote({
      orderId: order.id,
      authorId: currentUser?.id || 'guest',
      authorName: currentUser?.name || 'Campus Student',
      authorAvatar: currentUser?.avatar,
      body: noteBody.trim(),
      attachmentUrl: attachmentUrl.trim() || undefined,
    });

    setIsPostingNote(false);

    if (res.error) {
      toast.error(res.error);
    } else {
      setNoteBody('');
      setAttachmentUrl('');
      setShowAttachmentInput(false);
      toast.success('Note added to order timeline.');
    }
  };

  // Handler: Transition Status
  const handleUpdateStatus = async (nextStatus: OrderStatus, actionLabel: string, systemNote?: string) => {
    await updateOrderStatus(order.id, nextStatus);
    if (systemNote) {
      await addOrderNote({
        orderId: order.id,
        authorId: currentUser?.id || 'system',
        authorName: currentUser?.name || 'System',
        authorAvatar: currentUser?.avatar,
        body: systemNote,
      });
    }
    toast.success(`Order updated: ${actionLabel}`);
  };

  // Handler: Submit Review
  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      toast.error('Please write a short review.');
      return;
    }

    setIsSubmittingReview(true);
    await addReview({
      orderId: order.id,
      listingId: order.listingId,
      reviewerId: currentUser?.id,
      reviewerName: currentUser?.name || 'Student Reviewer',
      reviewerAvatar: currentUser?.avatar,
      revieweeId: order.sellerId,
      rating: reviewRating,
      comment: reviewComment.trim(),
    });

    await updateOrderStatus(order.id, 'reviewed');
    await addOrderNote({
      orderId: order.id,
      authorId: currentUser?.id || 'buyer',
      authorName: currentUser?.name || 'Buyer',
      authorAvatar: currentUser?.avatar,
      body: `Left a ${reviewRating}-star review: "${reviewComment.trim()}"`,
    });

    setIsSubmittingReview(false);
    setIsReviewModalOpen(false);
    toast.success('Thank you! Your verified review is published.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Orders</span>
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Order #{order.id}
            </h1>
            <StatusChip status={order.status} />
            {order.packageTier && (
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {order.packageTier} Tier
              </span>
            )}
          </div>

          <p className="text-xs text-slate-500">
            Placed on{' '}
            {new Date(order.createdAt).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}{' '}
            • {order.listingTitle}
          </p>
        </div>

        {/* Action Buttons based on status & role */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Seller actions */}
          {isSeller && (order.status === 'inquiry' || order.status === 'pending') && (
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                handleUpdateStatus(
                  'in_progress',
                  'In Progress',
                  'Seller accepted order and moved work into progress.'
                )
              }
            >
              Accept Order &amp; Start Work
            </Button>
          )}

          {isSeller && (order.status === 'in_progress' || order.status === 'accepted') && (
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                handleUpdateStatus(
                  'delivered',
                  'Delivered',
                  'Seller uploaded completed deliverables and marked order as Delivered.'
                )
              }
              className="inline-flex items-center gap-1.5"
            >
              <FileCheck className="w-4 h-4" />
              <span>Mark Delivered</span>
            </Button>
          )}

          {isSeller && sellerDelayWindow.allowed && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsDelayModalOpen(true)}
              className="inline-flex items-center gap-1.5"
            >
              <CalendarClock className="w-4 h-4 text-amber-600" />
              <span>Delay Order</span>
            </Button>
          )}

          {isSeller && sellerActionWindow.allowed && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCancelModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-red-600 hover:bg-red-50"
            >
              <XCircle className="w-4 h-4" />
              <span>Cancel Order</span>
            </Button>
          )}

          {isBuyer && buyerCancelWindow.allowed && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCancelModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-red-600 hover:bg-red-50"
            >
              <XCircle className="w-4 h-4" />
              <span>Cancel ({formatRemainingDuration(buyerCancelWindow.remainingMs)} left)</span>
            </Button>
          )}

          {isBuyer && buyerDisputeCheck.allowed && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsDisputeModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-amber-800 border-amber-300 bg-amber-50 hover:bg-amber-100"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Raise Dispute</span>
            </Button>
          )}

          {/* Buyer actions */}
          {isBuyer && order.status === 'delivered' && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  handleUpdateStatus(
                    'in_progress',
                    'Revision Requested',
                    'Buyer requested a revision on the submitted deliverable.'
                  )
                }
                className="inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Request Revision</span>
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  handleUpdateStatus(
                    'completed',
                    'Completed',
                    'Buyer accepted deliverables and marked order as Completed!'
                  )
                }
                className="inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Accept & Complete Order</span>
              </Button>
            </>
          )}

          {isBuyer && order.status === 'completed' && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsReviewModalOpen(true)}
              className="inline-flex items-center gap-1.5"
            >
              <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
              <span>Leave Review</span>
            </Button>
          )}
        </div>
      </div>

      {/* LIFECYCLE POLICY, DELAY & CANCELLATION BANNERS */}
      {order.status === 'cancelled' && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs text-red-900 space-y-1">
            <p className="font-bold text-sm">
              Order Cancelled by {order.cancelledBy === 'seller' ? 'Seller' : 'Buyer'}
              {order.paymentStatus === 'refunded' ? ' — Full Refund Initiated' : ''}
            </p>
            {order.cancellationReason && (
              <p>Reason: {order.cancellationReason}</p>
            )}
            {order.paymentStatus === 'refunded' && (
              <p className="font-medium text-red-800">
                Refund Status: Processed via payment gateway (5–7 business days to original payment method).
              </p>
            )}
          </div>
        </div>
      )}

      {order.status === 'disputed' && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 space-y-1">
            <p className="font-bold text-sm">
              Order Under Dispute — Escrow Settlement Frozen
            </p>
            {order.disputeReason && <p>Reason: {order.disputeReason}</p>}
            <p className="text-amber-800">
              Funds remain safely held in escrow until resolved.{' '}
              <Link to="/help" className="underline font-semibold">
                View dispute &amp; refund policy
              </Link>
            </p>
          </div>
        </div>
      )}

      {order.isDelayed && order.status !== 'cancelled' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
          <CalendarClock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 space-y-1">
            <p className="font-bold text-sm">
              Delivery Rescheduled{order.delayedUntil ? ` to ${new Date(order.delayedUntil).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}
            </p>
            {order.delayReason && <p>Apology &amp; Reason: {order.delayReason}</p>}
          </div>
        </div>
      )}

      {order.status !== 'cancelled' && order.status !== 'delivered' && order.status !== 'completed' && order.status !== 'reviewed' && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          {isBuyer && (
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#0F766E]" />
              {buyerCancelWindow.allowed
                ? `Buyer cancellation window active: ${formatRemainingDuration(buyerCancelWindow.remainingMs)} remaining (full refund if paid).`
                : 'Buyer 5-minute cancellation window has closed.'}
            </span>
          )}
          {isSeller && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#0F766E]" />
              {sellerDelayWindow.allowed
                ? `Seller delay / cancellation window: ${formatRemainingDuration(sellerDelayWindow.remainingMs)} remaining from order acceptance.`
                : order.acceptedAt || order.status === 'in_progress' || order.status === 'accepted'
                  ? 'Seller 5-hour delay/cancellation window has expired — delivery is now mandatory.'
                  : '5-hour seller delay/cancellation window starts once order is accepted or paid.'}
            </span>
          )}
        </div>
      )}

      {/* 7-STEP PIPELINE STATUS TIMELINE */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            Order Status Pipeline
          </span>
          <span className="text-xs font-semibold text-[#0F766E]">
            Step {Math.max(1, currentStepIndex + 1)} of 7: {PIPELINE_STEPS[Math.max(0, currentStepIndex)]?.label}
          </span>
        </div>

        {/* Desktop Step Timeline */}
        <div className="hidden lg:grid grid-cols-7 gap-2">
          {PIPELINE_STEPS.map((step, idx) => {
            const isPast = idx < currentStepIndex;
            const isCurrent = idx === currentStepIndex;
            return (
              <div key={step.key} className="space-y-2">
                <div className="flex items-center">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isPast
                        ? 'bg-[#0F766E] text-white'
                        : isCurrent
                        ? 'bg-teal-500 text-white ring-4 ring-teal-100'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isPast ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                  </div>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-1 ml-2 rounded ${
                        isPast ? 'bg-[#0F766E]' : 'bg-slate-100'
                      }`}
                    />
                  )}
                </div>
                <div>
                  <div className={`text-xs font-bold ${isCurrent ? 'text-[#0F766E]' : 'text-slate-800'}`}>
                    {step.label}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-tight">
                    {step.desc}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile Stepper Bar */}
        <div className="block lg:hidden space-y-2">
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0F766E] rounded-full transition-all duration-300"
              style={{
                width: `${((currentStepIndex + 1) / 7) * 100}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Inquiry</span>
            <span className="font-bold text-[#0F766E]">
              {PIPELINE_STEPS[Math.max(0, currentStepIndex)]?.label}
            </span>
            <span>Reviewed</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Order Notes (Left) & Order Details (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LEFT 2 COLS: CHRONOLOGICAL ORDER NOTES */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#0F766E]" />
                  <span>Order Notes & Milestones</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chronological notes logged between buyer and seller.
                </p>
              </div>

              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {notes.length} {notes.length === 1 ? 'note' : 'notes'}
              </span>
            </div>

            {/* Privacy / Safety prompt */}
            <div className="p-3 bg-teal-50/60 rounded-xl border border-teal-100 flex items-start gap-2.5 text-xs text-teal-800">
              <Info className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Log deliverable links, revisions, and pickup arrangements here. All notes remain in your order record for campus safety.
              </p>
            </div>

            {/* Notes List */}
            <div className="space-y-4">
              {/* Initial Inquiry Note */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar
                      src={order.buyerAvatar}
                      name={order.buyerName || 'Buyer'}
                      size="xs"
                    />
                    <span className="text-xs font-bold text-slate-900">
                      {order.buyerName}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                      Initial Inquiry
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-400">
                    {new Date(order.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed pl-7">
                  {order.inquiryMessage}
                </p>
              </div>

              {/* Dynamic chronological notes */}
              {notes.map(note => {
                const isAuthorCurrentUser = note.authorId === currentUser?.id;
                return (
                  <div
                    key={note.id}
                    className="p-4 bg-white rounded-xl border border-slate-200 space-y-2.5 hover:border-slate-300 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Avatar
                          src={note.authorAvatar}
                          name={note.authorName}
                          size="xs"
                        />
                        <span className="text-xs font-bold text-slate-900">
                          {note.authorName}
                        </span>
                        {isAuthorCurrentUser ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-[#0F766E] border border-teal-200">
                            You
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            Counterparty
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] text-slate-400">
                        {new Date(note.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        at{' '}
                        {new Date(note.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed pl-7">
                      {note.body}
                    </p>

                    {/* Attachment if present */}
                    {note.attachmentUrl && (
                      <div className="pl-7 pt-1">
                        <a
                          href={note.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-semibold text-[#0F766E] hover:bg-slate-200 transition-colors"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>View Deliverable Attachment</span>
                          <ExternalLink className="w-3 h-3 text-slate-400" />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add Note Form */}
            <form onSubmit={handleAddNote} className="space-y-3 pt-4 border-t border-slate-100">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                Add an Order Note or Deliverable Link
              </label>

              <textarea
                rows={3}
                required
                value={noteBody}
                onChange={e => setNoteBody(e.target.value)}
                placeholder="Write an update, coordinate campus pickup, or submit deliverable notes..."
                className="w-full bg-slate-50 rounded-xl p-3 text-xs text-slate-900 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] leading-relaxed"
              />

              {showAttachmentInput && (
                <div className="flex items-center gap-2">
                  <Paperclip className="w-4 h-4 text-slate-400" />
                  <input
                    type="url"
                    value={attachmentUrl}
                    onChange={e => setAttachmentUrl(e.target.value)}
                    placeholder="Deliverable URL (e.g. Google Drive, Figma, GitHub, Dropbox)..."
                    className="flex-1 bg-slate-50 rounded-lg px-3 py-1.5 text-xs text-slate-900 border border-slate-200"
                  />
                </div>
              )}

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowAttachmentInput(!showAttachmentInput)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{showAttachmentInput ? 'Remove Link Field' : 'Attach File URL'}</span>
                </button>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isPostingNote || !noteBody.trim()}
                  className="inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isPostingNote ? 'Posting...' : 'Add Note'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>

        {/* RIGHT COL: ORDER & SELLER DETAILS CARD */}
        <div className="space-y-6">
          {/* Order Summary Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Order Summary
            </h3>

            {/* Listing item */}
            <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
              <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                <img
                  src={
                    order.listingImage ||
                    'https://images.pexels.com/photos/3771074/pexels-photo-3771074.jpeg?auto=compress&cs=tinysrgb&w=300'
                  }
                  alt={order.listingTitle || 'Listing'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-0.5 flex-1 min-w-0">
                <h4 className="font-bold text-xs text-slate-900 truncate">
                  {order.listingTitle}
                </h4>
                <p className="text-[11px] text-slate-500 capitalize">
                  {order.listingType || 'Campus Service'}
                </p>
                <div className="text-xs font-extrabold text-[#0F766E]">
                  {formatINR(order.amount || 0)}
                </div>
              </div>
            </div>

            {/* Pricing & Payment Receipt details */}
            <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-slate-600">
                <span>Agreed Price</span>
                <span className="font-semibold text-slate-900">{formatINR(order.amount || 0)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Platform Fee</span>
                <span className="font-semibold text-emerald-600">₹0 (Student)</span>
              </div>
              <div className="flex items-center justify-between font-bold text-slate-900 pt-2 border-t border-slate-100 text-sm">
                <span>Total (INR)</span>
                <span className="text-[#0F766E]">{formatINR(order.amount || 0)}</span>
              </div>

              {(order.receiptNumber || order.paymentRef || order.paymentStatus) && (
                <div className="mt-3 pt-3 border-t border-dashed border-slate-200 space-y-1.5 text-[11px] text-slate-600">
                  {order.receiptNumber && (
                    <div className="flex items-center justify-between">
                      <span>Receipt No.</span>
                      <span className="font-mono font-bold text-slate-900">{order.receiptNumber}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span>Payment Status</span>
                    <span className="font-semibold uppercase text-[#0F766E]">
                      {order.paymentStatus || 'unpaid'}
                    </span>
                  </div>
                  {order.paymentMethod && (
                    <div className="flex items-center justify-between">
                      <span>Method</span>
                      <span className="font-semibold uppercase text-slate-800">{order.paymentMethod}</span>
                    </div>
                  )}
                  {order.paymentRef && (
                    <div className="flex items-center justify-between">
                      <span>Gateway Ref</span>
                      <span className="font-mono text-slate-800 truncate max-w-[140px]" title={order.paymentRef}>
                        {order.paymentRef}
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 flex items-center justify-between">
                    <Link to="/help" className="text-[#0F766E] font-semibold hover:underline">
                      Policies &amp; Help
                    </Link>
                    {order.receiptNumber && (
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="text-slate-700 font-semibold hover:text-[#0F766E] underline"
                      >
                        Print Receipt
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Counterparty Contact Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              {isBuyer ? 'Seller / Venture' : 'Campus Buyer'}
            </h3>

            <div className="flex items-center gap-3">
              <Avatar
                src={isBuyer ? order.sellerAvatar : order.buyerAvatar}
                name={(isBuyer ? order.sellerName : order.buyerName) || 'User'}
                size="md"
              />
              <div className="space-y-0.5">
                <div className="font-bold text-sm text-slate-900">
                  {isBuyer ? order.sellerName : order.buyerName}
                </div>
                <div className="text-xs text-slate-500">
                  {isBuyer ? (order.startupName ? 'Venture Founder' : 'Student Seller') : 'Campus Buyer'}
                </div>
              </div>
            </div>

            {isBuyer && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsContactOpen(true)}
                className="w-full"
              >
                Contact Seller Directly
              </Button>
            )}
          </div>

          {/* Safety Notice */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
              <span>Campus Safety Notice</span>
            </div>
            <p className="leading-relaxed text-[11px]">
              Meet in public campus spots (libraries, student centers). Keep notes and delivery confirmations logged in this order timeline.
            </p>
          </div>
        </div>
      </div>

      {/* Contact Seller Modal */}
      <ContactSellerModal
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
        seller={{
          name: order.sellerName || 'Seller',
          avatar: order.sellerAvatar,
          college: currentUser?.college,
        }}
        listingTitle={order.listingTitle}
      />

      {/* Review Submission Modal */}
      <Modal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        title="Leave a Campus Review"
        subtitle={`For: ${order.listingTitle}`}
        size="md"
      >
        <form onSubmit={handleSubmitReview} className="space-y-4 py-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Rating
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className="p-1 hover:scale-110 transition-transform"
                >
                  <Star
                    className={`w-6 h-6 ${
                      star <= reviewRating
                        ? 'fill-amber-500 text-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="text-xs font-bold text-slate-800 ml-2">
                {reviewRating} out of 5 stars
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Your Review & Feedback
            </label>
            <textarea
              rows={4}
              required
              value={reviewComment}
              onChange={e => setReviewComment(e.target.value)}
              placeholder="Share your experience working with this student or startup. Was delivery on time? High quality?"
              className="w-full bg-slate-50 rounded-xl p-3 text-xs text-slate-900 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsReviewModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmittingReview}
            >
              {isSubmittingReview ? 'Submitting...' : 'Publish Review'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delay Order Modal (Seller, within 5 hours) */}
      <Modal
        isOpen={isDelayModalOpen}
        onClose={() => !isSubmittingDelay && setIsDelayModalOpen(false)}
        title="Delay Delivery & Send Formal Apology"
        size="md"
      >
        <form onSubmit={handleDelaySubmit} className="space-y-4 py-2">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            You have <span className="font-bold">{formatRemainingDuration(sellerDelayWindow.remainingMs)}</span> remaining in your 5-hour window to reschedule delivery. A formal apology will be sent automatically to the buyer.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Revised Delivery Date &amp; Time
            </label>
            <input
              type="datetime-local"
              required
              value={delayDateTime}
              onChange={e => setDelayDateTime(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Professional Reason (min 10 characters)
            </label>
            <textarea
              rows={3}
              required
              value={delayReason}
              onChange={e => setDelayReason(e.target.value)}
              placeholder="Explain clearly why the order requires additional time..."
              className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
            />
          </div>

          {delayReason.trim().length >= 10 && delayDateTime && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
              <p className="font-bold text-slate-800">Formal Apology Preview:</p>
              <p>{buildDelayApologyPreview(new Date(delayDateTime).toISOString(), delayReason)}</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsDelayModalOpen(false)} disabled={isSubmittingDelay}>
              Back
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isSubmittingDelay}>
              {isSubmittingDelay ? 'Sending...' : 'Confirm Delay & Send Apology'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Order Modal (Buyer <= 5 min, Seller <= 5 hr) */}
      <Modal
        isOpen={isCancelModalOpen}
        onClose={() => !isSubmittingCancel && setIsCancelModalOpen(false)}
        title={isSeller ? 'Cancel Order & Issue Full Refund' : 'Cancel Order'}
        size="md"
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4 py-2">
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-900">
            {order.paymentStatus === 'paid'
              ? 'This order is already paid. Cancelling will automatically trigger a full refund via the payment gateway and send a formal notice.'
              : 'This will cancel the order and notify the other party immediately.'}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Reason for Cancellation (min 5 characters)
            </label>
            <textarea
              rows={3}
              required
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              placeholder={isSeller ? 'e.g. Unexpected unavailability / unable to fulfill requirements...' : 'e.g. Ordered incorrect package tier...'}
              className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            />
          </div>

          {cancelReason.trim().length >= 5 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 space-y-1">
              <p className="font-bold text-slate-800">Notice Preview:</p>
              <p>
                {buildCancellationApologyPreview(
                  isSeller ? 'seller' : 'buyer',
                  cancelReason,
                  order.paymentStatus === 'paid',
                )}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsCancelModalOpen(false)} disabled={isSubmittingCancel}>
              Keep Order
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmittingCancel}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isSubmittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Raise Dispute Modal (Buyer: missed deadline or delivered quality issue) */}
      <Modal
        isOpen={isDisputeModalOpen}
        onClose={() => !isSubmittingDispute && setIsDisputeModalOpen(false)}
        title="Raise Order Dispute"
        size="md"
      >
        <form onSubmit={handleDisputeSubmit} className="space-y-4 py-2">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
            Opening a dispute immediately places escrow settlement on hold so funds cannot be released until the issue is reviewed.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Describe the Issue (min 10 characters)
            </label>
            <textarea
              rows={4}
              required
              value={disputeReason}
              onChange={e => setDisputeReason(e.target.value)}
              placeholder="Explain whether the seller missed the delivery deadline or how the deliverable fell short of requirements..."
              className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsDisputeModalOpen(false)} disabled={isSubmittingDispute}>
              Back
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmittingDispute}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isSubmittingDispute ? 'Opening Dispute...' : 'Submit Dispute & Hold Escrow'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
