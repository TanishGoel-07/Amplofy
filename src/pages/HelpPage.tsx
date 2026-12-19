import { Link } from 'react-router-dom';
import {
  HelpCircle,
  ShieldCheck,
  Clock,
  RefreshCcw,
  AlertTriangle,
  Receipt,
  ArrowRight,
  Mail,
} from 'lucide-react';

export default function HelpPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-bold text-[#0F766E] dark:text-teal-400">
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Amplofy Help Center (Preview)</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          Orders, Payments, Refunds &amp; Policies
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
          Quick reference for how buyer protection, cancellation windows, escrow settlements, and payment receipts work on Amplofy. More self-service guides and live support tools will be added here soon.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-2.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Cancellation &amp; Delay Windows</h2>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-disc pl-4">
            <li>
              <strong>Buyers:</strong> Can cancel any undelivered order within <strong>5 minutes</strong> of placing it for an automatic full refund.
            </li>
            <li>
              <strong>Sellers:</strong> Have <strong>5 hours</strong> after accepting a paid order to either reschedule delivery (with a formal apology) or cancel with an automatic full refund. After 5 hours, delivery is mandatory.
            </li>
            <li>
              <strong>Auto Stock Protection:</strong> Listings automatically close once remaining slots reach 0 to prevent overselling.
            </li>
          </ul>
        </div>

        <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-2.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Escrow &amp; Seller Payouts</h2>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-disc pl-4">
            <li>All online payments (Cards, Netbanking, UPI) are verified server-side and recorded in INR (₹).</li>
            <li>Funds are held in the seller&apos;s escrow ledger until the buyer accepts delivery.</li>
            <li>Delivered orders with no dispute automatically complete after <strong>5 days</strong> so sellers are never left waiting indefinitely.</li>
          </ul>
        </div>

        <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-2.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Disputes &amp; Missed Deadlines</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            If a seller misses the committed delivery date (or delivers unsatisfactory work), the buyer can click <strong>Raise Dispute</strong> directly on the Order Details page. Opening a dispute immediately freezes escrow settlement pending review.
          </p>
        </div>

        <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-2.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
            <Receipt className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Receipts &amp; Refunds</h2>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-disc pl-4">
            <li>Every verified payment generates a unique receipt number (<code>AMP-YYYYMMDD-XXXXXX</code>) visible on your order page.</li>
            <li>Approved refunds are initiated automatically via our payment gateway and reflect in 5–7 business days.</li>
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/20 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCcw className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
            <span>Need help with a specific order?</span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Open your order from My Orders to view your receipt, countdown windows, or raise a dispute — or contact support directly.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0F766E] text-white hover:bg-teal-800 transition-colors"
          >
            <span>My Orders</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            to="/contact"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Contact Support</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
