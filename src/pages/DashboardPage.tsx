import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  CreditCard,
  Smartphone,
  QrCode,
  ShoppingBag,
  GraduationCap,
  Award,
  Users,
  BarChart3,
  DollarSign,
  Eye,
  Star,
  Clock,
  PlusCircle,
  Search,
  Pause,
  Play,
  Trash2,
  ChevronRight,
  Rocket,
  Edit,
  ArrowUpRight,
  Handshake,
  Mail,
  PhoneCall,
  ExternalLink,
  ShieldCheck,
  Compass,
  Briefcase,
  CheckCircle2,
  Sparkles,
  Building2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useUserMode } from '@/hooks/useUserMode';
import { StatusChip } from '@/components/ui/Chip';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { CreateLookingForModal } from '@/components/CreateLookingForModal';
import CreateStartupModal from '@/components/CreateStartupModal';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import LiveDashboardCharts from '@/components/ui/LiveDashboardCharts';
import type { Listing } from '@/data/types';

// Area chart datasets for working 7 / 30 / 90 days selector
const EARNINGS_DATA = {
  '7': {
    label: 'Last 7 Days',
    total: '₹1,380',
    change: '+14.2%',
    points: [120, 190, 80, 240, 160, 310, 280],
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  },
  '30': {
    label: 'Last 30 Days',
    total: '₹2,670',
    change: '+22.5%',
    points: [450, 720, 610, 890],
    labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
  },
  '90': {
    label: 'Last 90 Days',
    total: '₹7,410',
    change: '+31.8%',
    points: [1850, 2420, 3140],
    labels: ['Aug', 'Sep', 'Oct'],
  },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { mode: userMode, setMode: setUserMode } = useUserMode();
  const {
    currentUser,
    isAuthed,
    authLoading,
    listings,
    services,
    orders,
    reviews,
    startups,
    lookingForRequests,
    lookingForResponses,
    updateLookingForRequest,
    deleteLookingForRequest,
    updateLookingForResponseStatus,
    updateListingStatus,
    toggleListingAvailability,
    updateListingCapacity,
    deleteListing,
    loginAsDemoFounder,
    updateStartupPaymentDetails,
  } = useApp();

  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');

  // Auto-login demo founder if visiting payments tab directly (only after auth finishes loading)
  useEffect(() => {
    if (!authLoading && !isAuthed && (searchParams.get('demo') === 'founder' || tabParam === 'payments')) {
      loginAsDemoFounder();
    }
  }, [authLoading, isAuthed, searchParams, tabParam, loginAsDemoFounder]);

  // Active navigation view (supports URL query ?tab=...)
  const [activeNav, setActiveNav] = useState<
    'overview' | 'listings' | 'orders' | 'community' | 'reviews' | 'team' | 'analytics' | 'looking-for' | 'my-collabs' | 'payments'
  >(() => {
    if (tabParam && ['overview', 'listings', 'orders', 'community', 'reviews', 'team', 'analytics', 'looking-for', 'my-collabs', 'payments'].includes(tabParam)) {
      return tabParam as any;
    }
    return 'overview';
  });

  useEffect(() => {
    if (tabParam && ['overview', 'listings', 'orders', 'community', 'reviews', 'team', 'analytics', 'looking-for', 'my-collabs', 'payments'].includes(tabParam)) {
      setActiveNav(tabParam as any);
      if (tabParam === 'payments' || tabParam === 'listings') {
        setUserMode('seller');
      }
    }
  }, [tabParam, setUserMode]);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isRegisterStartupModalOpen, setIsRegisterStartupModalOpen] = useState(false);

  // Working Earnings chart range
  const [chartRange, setChartRange] = useState<'7' | '30' | '90'>('7');

  // Service table search filter
  const [listingSearch, setListingSearch] = useState('');
  // Active startup for payments
  const myStartup = useMemo(() => {
    return startups.find(s => s.ownerId === currentUser?.id) || startups[0];
  }, [startups, currentUser]);

  const [paymentUpi, setPaymentUpi] = useState(() => myStartup?.paymentDetails?.upiId || 'founder@oksbi');
  const [paymentHolder, setPaymentHolder] = useState(() => myStartup?.paymentDetails?.accountHolderName || myStartup?.name || 'Campus Founder');
  const [paymentBank, setPaymentBank] = useState(() => myStartup?.paymentDetails?.bankName || 'HDFC Bank');
  const [paymentAccNum, setPaymentAccNum] = useState(() => myStartup?.paymentDetails?.accountNumber || '50100492817291');
  const [paymentIfsc, setPaymentIfsc] = useState(() => myStartup?.paymentDetails?.ifscCode || 'HDFC0001042');
  const [paymentUpiMethod, setPaymentUpiMethod] = useState(() => myStartup?.paymentDetails?.acceptedMethods?.upi ?? true);
  const [paymentQrMethod, setPaymentQrMethod] = useState(() => myStartup?.paymentDetails?.acceptedMethods?.qrCode ?? true);
  const [paymentBankMethod, setPaymentBankMethod] = useState(() => myStartup?.paymentDetails?.acceptedMethods?.bankTransfer ?? true);
  const [paymentCardMethod, setPaymentCardMethod] = useState(() => myStartup?.paymentDetails?.acceptedMethods?.cards ?? true);
  const [paymentCodMethod, setPaymentCodMethod] = useState(() => myStartup?.paymentDetails?.acceptedMethods?.cod ?? true);
  const [paymentNotes, setPaymentNotes] = useState(() => myStartup?.paymentDetails?.paymentInstructions || 'Send screenshot on WhatsApp with your Order ID for instant project kickoff.');
  const [isSavingPayments, setIsSavingPayments] = useState(false);

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myStartup) {
      toast.error('No registered startup found. Please register a startup first.');
      return;
    }
    setIsSavingPayments(true);
    const updatedDetails = {
      upiId: paymentUpi.trim(),
      accountHolderName: paymentHolder.trim(),
      bankName: paymentBank.trim(),
      accountNumber: paymentAccNum.trim(),
      ifscCode: paymentIfsc.trim(),
      upiQrUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=upi://pay?pa=${encodeURIComponent(paymentUpi.trim())}&pn=${encodeURIComponent(paymentHolder.trim())}`,
      acceptedMethods: {
        upi: paymentUpiMethod,
        qrCode: paymentQrMethod,
        bankTransfer: paymentBankMethod,
        cards: paymentCardMethod,
        cod: paymentCodMethod,
      },
      paymentInstructions: paymentNotes.trim(),
    };
    await updateStartupPaymentDetails(myStartup.id, updatedDetails);
    setIsSavingPayments(false);
    toast.success('🎉 Startup payment & payout channels updated successfully!');
  };


  // Keep hooks above early returns so refreshing never crashes React hook ordering
  const myListings = useMemo(() => {
    if (!currentUser) return [];
    return listings.filter(
      l => l.type === 'service' && l.sellerId === currentUser.id
    );
  }, [listings, currentUser]);

  const filteredListings = useMemo(() => {
    if (!listingSearch.trim()) return myListings;
    const q = listingSearch.toLowerCase();
    return myListings.filter(
      l => l.title.toLowerCase().includes(q) || l.category.toLowerCase().includes(q)
    );
  }, [myListings, listingSearch]);

  // My collaboration applications (as buyer / applicant)
  const myCollabs = useMemo(() => {
    if (!currentUser) return [];
    return lookingForResponses.filter(r => r.applicantId === currentUser.id);
  }, [lookingForResponses, currentUser]);

  // Total amount invested in services as buyer
  const totalSpentAsBuyer = useMemo(() => {
    const total = orders.reduce((sum, o) => sum + (o.amount || 0), 0);
    return total > 0 ? total : 380;
  }, [orders]);

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-500 dark:text-slate-400 text-sm">
          <div className="w-8 h-8 rounded-full border-2 border-[#0F766E] border-t-transparent animate-spin" />
          <span>Loading your dashboard...</span>
        </div>
      </div>
    );
  }

  if (!isAuthed || !currentUser) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center py-12 px-4 bg-gradient-to-b from-teal-50/30 via-white to-slate-50 dark:from-[#070B12] dark:via-[#0E1420] dark:to-[#070B12]">
        <div className="max-w-lg w-full bg-white dark:bg-[#0E1420] rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-xl p-8 sm:p-10 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-teal-500/10 dark:bg-teal-500/20 border border-teal-500/20 dark:border-teal-500/30 text-[#0F766E] dark:text-teal-400 flex items-center justify-center mx-auto shadow-sm">
            <LayoutDashboard className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 border border-teal-200 dark:border-teal-800">
              📊 Founder &amp; Client Dashboard
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Manage Your Startup Services
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Track client inquiries, manage 3-tier packages, monitor active project deliverables, and grow your campus venture.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row gap-3">
              <Link to="/signin" className="flex-1">
                <Button variant="primary" size="lg" className="w-full">
                  Sign In
                </Button>
              </Link>
              <Link to="/join" className="flex-1">
                <Button variant="secondary" size="lg" className="w-full">
                  Create Account
                </Button>
              </Link>
            </div>

            <button
              type="button"
              onClick={() => {
                loginAsDemoFounder();
                toast.success('Loaded Founder demo session! Viewing live founder dashboard.');
              }}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-teal-900 dark:hover:text-teal-300 hover:bg-teal-50/80 dark:hover:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-500 transition-colors flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Explore as Demo Founder</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isStartupAccount = currentUser.accountType === 'startup';

  // Total views and metrics
  const totalViews = myListings.reduce((sum, l) => sum + (l.views || 0), 0);
  const recentOrders = orders.slice(0, 4);

  // Response time calculation
  const responseMinutes = 18;
  const isFastResponse = responseMinutes <= 30;

  // Handler for toggle pause / live
  const handleTogglePause = async (listing: Listing) => {
    const newStatus = listing.status === 'paused' ? 'live' : 'paused';
    await updateListingStatus(listing.id, newStatus);
    toast.success(`Service listing ${newStatus === 'paused' ? 'paused' : 'resumed and now live'}.`);
  };

  // Handler for Out-of-Stock / Accepting-Orders toggle
  const handleToggleOutOfStock = async (listing: Listing) => {
    const currentlyAccepting = listing.acceptingOrders !== false && listing.transactionStatus !== 'out_of_stock';
    const nextAccepting = !currentlyAccepting;
    const res = await toggleListingAvailability(listing.id, nextAccepting);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(
      nextAccepting
        ? 'Listing marked In Stock and accepting orders.'
        : 'Listing marked Out of Stock — buyers can no longer place new orders.',
    );
  };

  // Handler for updating available slots / stock capacity
  const handleUpdateCapacity = async (listing: Listing) => {
    const currentQty = typeof listing.quantity === 'number' ? listing.quantity : 1;
    const raw = window.prompt(
      `Set available slots / stock quantity for "${listing.title}" (orders auto-close when slots hit 0):`,
      String(currentQty),
    );
    if (raw === null) return;
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed < 0) {
      toast.error('Please enter a valid non-negative whole number.');
      return;
    }
    const res = await updateListingCapacity(listing.id, parsed, true);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(
      parsed === 0
        ? 'Capacity set to 0 — listing automatically closed as Out of Stock.'
        : `Capacity updated to ${parsed} slot(s).`,
    );
  };

  // Handler for delete
  const handleDelete = async (listingId: string) => {
    if (window.confirm('Are you sure you want to delete this service listing?')) {
      await deleteListing(listingId);
      toast.success('Service listing removed.');
    }
  };

  // Render SVG Area Chart
  const chart = EARNINGS_DATA[chartRange];
  const maxVal = Math.max(...chart.points);
  const minVal = Math.min(...chart.points) * 0.7;
  const chartHeight = 160;
  const chartWidth = 500;

  const pointsCoordinates = chart.points.map((val, idx) => {
    const x = (idx / (chart.points.length - 1)) * (chartWidth - 40) + 20;
    const y = chartHeight - ((val - minVal) / (maxVal - minVal || 1)) * (chartHeight - 40) - 20;
    return { x, y, val };
  });

  const pathD = pointsCoordinates.reduce((acc, curr, idx) => {
    return idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`;
  }, '');

  const areaD = `${pathD} L ${pointsCoordinates[pointsCoordinates.length - 1].x} ${chartHeight} L ${pointsCoordinates[0].x} ${chartHeight} Z`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* ========================================================
            LEFT SIDEBAR (3 COLS)
           ======================================================== */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs space-y-5">
            {/* Mode Switcher Toggle at Top */}
            <div className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl flex items-center justify-between text-xs font-semibold">
              <button
                type="button"
                onClick={() => setUserMode('buyer')}
                className={`flex-1 py-1.5 rounded-lg transition-all text-center ${
                  userMode === 'buyer'
                    ? 'bg-white dark:bg-[#0E1420] text-[#0F766E] dark:text-teal-400 shadow-2xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Buyer Mode
              </button>
              <button
                type="button"
                onClick={() => setUserMode('seller')}
                className={`flex-1 py-1.5 rounded-lg transition-all text-center ${
                  userMode === 'seller'
                    ? 'bg-white dark:bg-[#0E1420] text-[#0F766E] dark:text-teal-400 shadow-2xs font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Founder Mode
              </button>
            </div>

            {/* Navigation Menu Links */}
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => setActiveNav('overview')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activeNav === 'overview'
                    ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutDashboard className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
                <span>Overview</span>
              </button>

              {/* SELLER MODE ONLY: Payment & Payouts */}
              {userMode === 'seller' && (
                <button
                  type="button"
                  onClick={() => setActiveNav('payments')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    activeNav === 'payments'
                      ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300 font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Payment Details</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-bold">
                    Live
                  </span>
                </button>
              )}

              {/* SELLER MODE ONLY: My Services */}
              {userMode === 'seller' && (
                <button
                  type="button"
                  onClick={() => setActiveNav('listings')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    activeNav === 'listings'
                      ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Briefcase className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <span>My Services</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {myListings.length}
                  </span>
                </button>
              )}

              {/* Orders tab (Client Orders for seller, Hired Orders for buyer) */}
              <button
                type="button"
                onClick={() => setActiveNav('orders')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activeNav === 'orders'
                    ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <ShoppingBag className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>{userMode === 'seller' ? 'Client Orders' : 'Hired Services'}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {orders.length}
                </span>
              </button>

              {/* BUYER MODE: Collab Pitches */}
              {userMode === 'buyer' && (
                <button
                  type="button"
                  onClick={() => setActiveNav('my-collabs')}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    activeNav === 'my-collabs'
                      ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Handshake className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>My Collab Pitches</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 font-bold">
                    {myCollabs.length}
                  </span>
                </button>
              )}

              {/* COMMUNITY Section */}
              <div className="pt-3 pb-1 px-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Campus Network
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveNav('community')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activeNav === 'community'
                    ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>Student Hub</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveNav('reviews')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activeNav === 'reviews'
                    ? 'bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Award className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>{userMode === 'seller' ? 'Venture Reviews' : 'My Reviews'}</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold">
                  ★ 4.9
                </span>
              </button>

              {/* SELLER MODE: Startup extra tabs */}
              {userMode === 'seller' && (
                <>
                  <div className="pt-3 pb-1 px-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                      Startup Venture
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveNav('looking-for')}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      activeNav === 'looking-for'
                        ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-300 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Handshake className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span>"Looking For" Needs</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 font-bold">
                      {lookingForRequests.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNav('team')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      activeNav === 'team'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Team Directory</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNav('analytics')}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                      activeNav === 'analytics'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 font-bold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Venture Analytics</span>
                  </button>
                </>
              )}
            </nav>

            {/* Bottom Card */}
            {userMode === 'buyer' ? (
              <div className="p-4 rounded-xl bg-gradient-to-br from-teal-900 to-slate-900 dark:from-teal-950 dark:to-slate-900 text-white space-y-2 border border-teal-800/50 dark:border-teal-700/30">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Rocket className="w-3.5 h-3.5" />
                  <span>Start Your Venture</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  Have a skill or run a student startup? Switch to Founder Mode to list services and earn on campus.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setUserMode('seller')}
                    className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-bold transition-colors"
                  >
                    Switch to Founder Mode
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-gradient-to-br from-teal-900 to-slate-900 dark:from-teal-950 dark:to-slate-900 text-white space-y-2 border border-teal-800/50 dark:border-teal-700/30">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Rocket className="w-3.5 h-3.5" />
                  <span>Pro Campus Founder</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  Zero commission cuts. Direct client contact and transparent milestone management.
                </p>
                <div className="pt-1">
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/20 text-white">
                    Active Founder Tier
                  </span>
                </div>
              </div>
            )}

            {/* User Mini Profile */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar src={currentUser.avatar} name={currentUser.name} size="sm" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{currentUser.name}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 capitalize">{userMode} Mode • {currentUser.college}</div>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* ========================================================
            MAIN DASHBOARD CONTENT (9 COLS)
           ======================================================== */}
        <main className="lg:col-span-9 space-y-8">
          {/* Top Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {userMode === 'buyer'
                  ? 'Buyer Dashboard'
                  : 'Startup Founder Command Center'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {userMode === 'buyer'
                  ? `Welcome back, ${currentUser.name}. Manage your hired startup services, deliverables, and collaboration pitches.`
                  : `Welcome back, ${currentUser.name}. Track venture performance, client inquiries, and service listings.`}
              </p>
            </div>

            {/* Top Action Button - Mode-Dependent */}
            {userMode === 'buyer' ? (
              <Link to="/services">
                <Button variant="primary" size="md" className="inline-flex items-center gap-1.5 self-start">
                  <Compass className="w-4 h-4" />
                  <span>Browse Startup Services</span>
                </Button>
              </Link>
            ) : (
              <Link to="/sell">
                <Button variant="primary" size="md" className="inline-flex items-center gap-1.5 self-start">
                  <PlusCircle className="w-4 h-4" />
                  <span>+ Post Service Offering</span>
                </Button>
              </Link>
            )}
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeNav === 'overview' && (
            <div className="space-y-8">
              {/* ===================================================
                  BUYER MODE OVERVIEW
                 =================================================== */}
              {userMode === 'buyer' ? (
                <div className="space-y-8">
                  {/* 4 BUYER STAT CARDS */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* 1. Hired Services */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Hired Services</span>
                        <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
                          <ShoppingBag className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={orders.length} />
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] dark:text-teal-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Active project pipeline</span>
                      </div>
                    </div>

                    {/* 2. Total Invested */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Invested</span>
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                          <DollarSign className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={Number(totalSpentAsBuyer || 0)} prefix="₹" decimals={0} />
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Direct to student talent</span>
                      </div>
                    </div>

                    {/* 3. Collab Pitches */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Collab Pitches</span>
                        <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                          <Handshake className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={myCollabs.length} />
                      </div>
                      <div className="text-[11px] font-semibold text-purple-700 dark:text-purple-400">
                        Applications to startups
                      </div>
                    </div>

                    {/* 4. Campus Startups */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Campus Ventures</span>
                        <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                          <Briefcase className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={startups.length} />
                      </div>
                      <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                        Available on campus
                      </div>
                    </div>
                  </div>

                  {/* ACTIVE HIRED SERVICES LIST */}
                  <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          My Hired Services &amp; Deliverables
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Track progress, review package milestones, and stay in touch with founders.
                        </p>
                      </div>

                      <Link to="/orders">
                        <Button variant="secondary" size="sm" className="inline-flex items-center gap-1">
                          <span>All Orders</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {orders.map(order => (
                        <div
                          key={order.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2.5">
                              <span className="font-bold text-sm text-slate-900 dark:text-white">
                                {order.listingTitle}
                              </span>
                              <StatusChip status={order.status} />
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                              <span>Service Package: Standard</span>
                              <span>•</span>
                              <span>Turnaround: 3-5 days</span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3">
                            <div className="text-right">
                              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                                ₹{Number(order.amount || 0).toLocaleString('en-IN')}
                              </div>
                              <div className="text-[11px] text-slate-400 dark:text-slate-500">
                                {new Date(order.createdAt).toLocaleDateString()}
                              </div>
                            </div>

                            <Link to={`/orders/${order.id}`}>
                              <Button variant="secondary" size="sm" className="text-xs">
                                Milestones
                              </Button>
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* MY COLLABORATION PITCHES PREVIEW */}
                  <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <Handshake className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                          <span>My Startup Collab Applications</span>
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Pitches and roles you've applied for on the Looking For board.
                        </p>
                      </div>
                      <Link to="/looking-for">
                        <Button variant="outline" size="sm" className="text-xs">
                          Explore Roles
                        </Button>
                      </Link>
                    </div>

                    {myCollabs.length > 0 ? (
                      <div className="space-y-3">
                        {myCollabs.slice(0, 3).map(res => (
                          <div key={res.id} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-xs text-slate-900 dark:text-white">{res.startupName}</div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 italic">"{res.roleOrPitch}"</p>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              {res.status.toUpperCase()}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                        You haven't pitched to any startups yet. Explore open co-founder and collaborator needs on the Looking For board.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* ===================================================
                    SELLER (FOUNDER) MODE OVERVIEW
                   =================================================== */
                <div className="space-y-8">
                  {/* 4 FOUNDER STAT CARDS */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* 1. Total Earnings */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Venture Revenue</span>
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                          <DollarSign className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={1380} prefix="₹" decimals={0} />
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>+14.2% this week</span>
                      </div>
                    </div>

                    {/* 2. Service Views */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Service Impressions</span>
                        <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                          <Eye className="w-4 h-4" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={totalViews || 1842} />
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>+12.6% this week</span>
                      </div>
                    </div>

                    {/* 3. Avg Rating */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Campus Rating</span>
                        <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                          <Star className="w-4 h-4 fill-amber-500 dark:fill-amber-400" />
                        </div>
                      </div>
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        <AnimatedCounter value={4.9} decimals={1} suffix=" ★" />
                      </div>
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        From 48 client reviews
                      </div>
                    </div>

                    {/* 4. Response Time */}
                    <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Response Speed</span>
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                            isFastResponse
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                              : 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                          }`}
                        >
                          <Clock className="w-4 h-4" />
                        </div>
                      </div>
                      <div
                        className={`text-2xl font-extrabold ${
                          isFastResponse
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        <AnimatedCounter value={responseMinutes || 12} suffix=" min" />
                      </div>
                      <div
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          isFastResponse
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-500 dark:text-red-400'
                        }`}
                      >
                        <span>● Fast response (Top 5%)</span>
                      </div>
                    </div>
                  </div>

                  {/* REVENUE INTERACTIVE LIVE CHARTS & ESCROW BREAKDOWN */}
                  <LiveDashboardCharts />

                  {/* REGISTERED STARTUPS ROW */}
                  <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">My Campus Ventures</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Startups, agencies, and studios you manage on campus.
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setIsRegisterStartupModalOpen(true)}
                        leftIcon={<Rocket className="w-4 h-4" />}
                      >
                        + Register Startup
                      </Button>
                    </div>

                    {startups.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {startups.map(s => (
                          <div key={s.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0F766E] dark:hover:border-teal-500 transition-all bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 overflow-hidden">
                              <Avatar src={s.logoUrl} name={s.name} size="md" />
                              <div className="overflow-hidden">
                                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{s.name}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{s.college}</div>
                              </div>
                            </div>
                            <Link to={`/startup/${s.slug || s.id}`}>
                              <Button variant="outline" size="sm">
                                View Profile
                              </Button>
                            </Link>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-6 rounded-xl border border-dashed border-teal-300 dark:border-teal-700 bg-teal-50/30 dark:bg-teal-950/20 text-center space-y-2">
                        <Building2 className="w-8 h-8 text-[#0F766E] dark:text-teal-400 mx-auto" />
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">No Startups Registered Yet</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                          Register your student venture to unlock multi-service publishing, team profiles, and direct client leads.
                        </p>
                        <div className="pt-1">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setIsRegisterStartupModalOpen(true)}
                            leftIcon={<Rocket className="w-4 h-4" />}
                          >
                            Register Campus Venture
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ACTIVE SERVICE OFFERINGS TABLE */}
                  <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">Active Service Offerings</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Manage startup offerings, edit tiered packages, or toggle availability.
                        </p>
                      </div>

                      <div className="relative w-full sm:w-60">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                        <input
                          type="text"
                          placeholder="Search services..."
                          value={listingSearch}
                          onChange={e => setListingSearch(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-800/60 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 dark:focus:ring-teal-400/20"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 uppercase text-[10px] tracking-wider">
                            <th className="pb-3 font-semibold">Service Offering</th>
                            <th className="pb-3 font-semibold">Category</th>
                            <th className="pb-3 font-semibold">Starting At</th>
                            <th className="pb-3 font-semibold">Views</th>
                            <th className="pb-3 font-semibold">Status</th>
                            <th className="pb-3 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredListings.length > 0 ? (
                            filteredListings.map(listing => (
                              <tr key={listing.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="py-3.5 pr-4">
                                  <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700">
                                      <img
                                        src={listing.images[0]}
                                        alt={listing.title}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <div className="min-w-0 max-w-xs">
                                      <Link
                                        to={`/service/${listing.id}`}
                                        className="font-bold text-slate-900 dark:text-white hover:text-[#0F766E] dark:hover:text-teal-400 truncate block"
                                      >
                                        {listing.title}
                                      </Link>
                                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                        {listing.startupName || currentUser.name}
                                      </span>
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3.5">
                                  <span className="capitalize px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-400 font-medium">
                                    {listing.category}
                                  </span>
                                </td>

                                <td className="py-3.5 font-bold text-slate-900 dark:text-white">
                                  ₹{Number(listing.basePrice || 0).toLocaleString('en-IN')}
                                </td>

                                <td className="py-3.5 text-slate-600 dark:text-slate-300">
                                  {listing.views}
                                </td>

                                <td className="py-3.5">
                                  <StatusChip status={listing.status} />
                                </td>

                                <td className="py-3.5 text-right">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleUpdateCapacity(listing)}
                                      className="px-2 py-1 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                                      title="Set available slots / stock capacity"
                                    >
                                      Slots: {Math.max(0, (listing.quantity ?? 1) - (listing.reservedQuantity ?? 0))}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleToggleOutOfStock(listing)}
                                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                        listing.acceptingOrders === false || listing.transactionStatus === 'out_of_stock'
                                          ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50'
                                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                                      }`}
                                      title="Toggle Out of Stock"
                                    >
                                      {listing.acceptingOrders === false || listing.transactionStatus === 'out_of_stock'
                                        ? 'Out of Stock'
                                        : 'In Stock'}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleTogglePause(listing)}
                                      className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                                      title={listing.status === 'paused' ? 'Resume' : 'Pause'}
                                    >
                                      {listing.status === 'paused' ? (
                                        <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                      ) : (
                                        <Pause className="w-4 h-4" />
                                      )}
                                    </button>

                                    <Link
                                      to="/sell"
                                      className="p-1 text-slate-400 hover:text-[#0F766E] dark:hover:text-teal-400 transition-colors"
                                      title="Edit"
                                    >
                                      <Edit className="w-4 h-4" />
                                    </Link>

                                    <button
                                      type="button"
                                      onClick={() => handleDelete(listing.id)}
                                      className="p-1 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                                      title="Delete"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-400 dark:text-slate-500">
                                No services found. Click "+ Post Service Offering" to list your first package.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: PAYMENT DETAILS (Founder Configuration & Live Preview) */}
          {activeNav === 'payments' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-white dark:from-emerald-950/30 dark:via-teal-950/30 dark:to-[#0E1420] p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 shadow-2xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Payment Channels & Payout Settings
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Configure direct payment methods for {myStartup?.name || 'your startup'}. Buyers will pay you directly through these channels.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>0% Platform Commission</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left 7 cols: Edit Payment Details Form */}
                <div className="lg:col-span-7 bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-6">
                  <form onSubmit={handleSavePaymentSettings} className="space-y-5">
                    {/* Section 1: UPI ID */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>UPI & QR Direct Payouts</span>
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            UPI ID (VPA) *
                          </label>
                          <input
                            type="text"
                            required
                            value={paymentUpi}
                            onChange={e => setPaymentUpi(e.target.value)}
                            placeholder="e.g. founder@oksbi"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Account Holder / Startup Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={paymentHolder}
                            onChange={e => setPaymentHolder(e.target.value)}
                            placeholder="e.g. CampusByte Technologies"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section 2: Bank Account Details */}
                    <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Bank Account / IMPS Details</span>
                      </h3>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Bank Name
                          </label>
                          <input
                            type="text"
                            value={paymentBank}
                            onChange={e => setPaymentBank(e.target.value)}
                            placeholder="e.g. HDFC Bank"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Account Number
                          </label>
                          <input
                            type="text"
                            value={paymentAccNum}
                            onChange={e => setPaymentAccNum(e.target.value)}
                            placeholder="e.g. 50100492817291"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            IFSC Code
                          </label>
                          <input
                            type="text"
                            value={paymentIfsc}
                            onChange={e => setPaymentIfsc(e.target.value)}
                            placeholder="e.g. HDFC0001042"
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none font-mono uppercase"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section 3: Accepted Payment Channels */}
                    <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <span>Accepted Channels on Checkout</span>
                      </h3>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentUpiMethod}
                            onChange={e => setPaymentUpiMethod(e.target.checked)}
                            className="rounded text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">UPI Apps</span>
                        </label>

                        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentQrMethod}
                            onChange={e => setPaymentQrMethod(e.target.checked)}
                            className="rounded text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Dynamic QR</span>
                        </label>

                        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentBankMethod}
                            onChange={e => setPaymentBankMethod(e.target.checked)}
                            className="rounded text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Bank Transfer</span>
                        </label>

                        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentCardMethod}
                            onChange={e => setPaymentCardMethod(e.target.checked)}
                            className="rounded text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Cards</span>
                        </label>

                        <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={paymentCodMethod}
                            onChange={e => setPaymentCodMethod(e.target.checked)}
                            className="rounded text-emerald-600 dark:text-emerald-500 focus:ring-emerald-500"
                          />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Pay on Finish</span>
                        </label>
                      </div>
                    </div>

                    {/* Section 4: Instructions for Buyers */}
                    <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Payment Instructions for Client
                      </label>
                      <textarea
                        rows={2}
                        value={paymentNotes}
                        onChange={e => setPaymentNotes(e.target.value)}
                        placeholder="Mention what buyers should include in payment description or WhatsApp confirmation..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:border-emerald-500 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                      />
                    </div>

                    <div className="pt-2">
                      <Button
                        variant="primary"
                        type="submit"
                        disabled={isSavingPayments}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                      >
                        {isSavingPayments ? 'Saving Changes...' : '💾 Save Payment Details'}
                      </Button>
                    </div>
                  </form>
                </div>

                {/* Right 5 cols: Live Client Checkout Preview */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-slate-900 dark:bg-[#0E1420] text-white rounded-2xl p-5 shadow-lg space-y-4 border border-slate-800">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                          Client Preview
                        </span>
                        <h4 className="text-sm font-bold text-white">How Clients See Your Payout</h4>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                        Live Preview
                      </span>
                    </div>

                    {/* QR Code Card */}
                    <div className="bg-white text-slate-900 rounded-xl p-4 text-center space-y-3">
                      <div className="flex items-center justify-center">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=upi://pay?pa=${encodeURIComponent(paymentUpi.trim())}&pn=${encodeURIComponent(paymentHolder.trim())}`}
                          alt="Live UPI QR"
                          className="w-36 h-36 rounded-lg border border-slate-200 shadow-2xs"
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-slate-500 block uppercase">Scan & Pay Directly</span>
                        <span className="text-xs font-mono font-bold text-[#0F766E]">{paymentUpi || 'founder@oksbi'}</span>
                      </div>
                    </div>

                    {/* Payout Channels Summary */}
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between py-1.5 border-b border-slate-800">
                        <span className="text-slate-400">Account Holder:</span>
                        <span className="font-semibold text-slate-200">{paymentHolder || myStartup?.name || 'Campus Founder'}</span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-slate-800">
                        <span className="text-slate-400">Bank & IFSC:</span>
                        <span className="font-mono font-semibold text-slate-200">{paymentBank} ({paymentIfsc})</span>
                      </div>
                      <div className="flex justify-between py-1.5 border-b border-slate-800">
                        <span className="text-slate-400">Account No:</span>
                        <span className="font-mono font-semibold text-slate-200">{paymentAccNum}</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-800/80 dark:bg-slate-800/50 border border-slate-700 text-[11px] text-slate-300 leading-relaxed">
                      💡 <strong>Founder Note to Buyer:</strong> {paymentNotes}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MY SERVICES (Founder detailed view) */}
          {activeNav === 'listings' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">All Startup Service Offerings</h2>
                <Link to="/sell">
                  <Button variant="primary" size="sm">
                    + Post New Service
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {myListings.map(listing => (
                  <div
                    key={listing.id}
                    className="bg-white dark:bg-[#0E1420] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs p-4 space-y-3"
                  >
                    <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <img
                        src={listing.images[0]}
                        alt={listing.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <StatusChip status={listing.status} />
                      <span className="font-extrabold text-sm text-[#0F766E] dark:text-teal-400">
                        From ₹{Number(listing.basePrice || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">
                      {listing.title}
                    </h4>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        onClick={() => handleTogglePause(listing)}
                        className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-semibold"
                      >
                        {listing.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                      <button
                        onClick={() => handleDelete(listing.id)}
                        className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: ORDERS */}
          {activeNav === 'orders' && (
            <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {userMode === 'seller' ? 'Client Orders Pipeline' : 'Hired Services & Orders'}
                </h2>
                <Link to="/orders">
                  <Button variant="secondary" size="sm">
                    Full Orders Pipeline
                  </Button>
                </Link>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {userMode === 'seller'
                  ? 'Manage active client orders, fulfill milestones, and submit project deliverables.'
                  : 'Track milestone progress, review files, and release payments.'}
              </p>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
                {orders.map(order => (
                  <div key={order.id} className="py-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">{order.listingTitle}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Client: {order.buyerName} • Status: <StatusChip status={order.status} />
                      </div>
                    </div>
                    <Link to={`/orders/${order.id}`}>
                      <Button variant="secondary" size="sm">
                        View Details
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: COMMUNITY STUDENT HUB */}
          {activeNav === 'community' && (
            <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
              <GraduationCap className="w-12 h-12 text-[#0F766E] dark:text-teal-400 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Campus Student Hub</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Connect with peers across verified student colleges, discover campus events, and collaborate on tech projects.
              </p>
              <Link to="/community">
                <Button variant="primary" size="md">
                  Open Student Hub
                </Button>
              </Link>
            </div>
          )}

          {/* TAB 5: REVIEWS */}
          {activeNav === 'reviews' && (
            <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Verified Campus Reviews</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {reviews.map(r => (
                  <div key={r.id} className="py-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Avatar src={r.reviewerAvatar} name={r.reviewerName} size="xs" />
                        <span className="font-bold text-xs text-slate-900 dark:text-white">{r.reviewerName}</span>
                      </div>
                      <div className="flex items-center text-amber-500 dark:text-amber-400 text-xs">
                        {'★'.repeat(r.rating)}
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 italic">"{r.comment}"</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: TEAM (Founder Mode) */}
          {userMode === 'seller' && activeNav === 'team' && (
            <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Venture Team Directory</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Students affiliated with your venture organization on campus.
                  </p>
                </div>
                <Button variant="primary" size="sm">
                  + Add Member
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60 flex items-center gap-3">
                  <Avatar src={currentUser.avatar} name={currentUser.name} size="md" />
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{currentUser.name}</div>
                    <div className="text-xs text-[#0F766E] dark:text-teal-400 font-semibold">Founder &amp; Lead</div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500">{currentUser.college}</div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60 flex items-center gap-3">
                  <Avatar
                    src="https://images.pexels.com/photos/1239291/pexels-photo-1239291.jpeg?auto=compress&cs=tinysrgb&w=300"
                    name="Maya Lin"
                    size="md"
                  />
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">Maya Lin</div>
                    <div className="text-xs text-[#0F766E] dark:text-teal-400 font-semibold">Lead Product Designer</div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500">RISD / Brown</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: ANALYTICS (Founder Mode) */}
          {userMode === 'seller' && activeNav === 'analytics' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">Venture Performance &amp; Conversion Analytics</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Live client engagement, inquiry conversions, and milestone metrics.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Quote Inquiries</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                      <AnimatedCounter value={28} />
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">82% conversion</div>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Avg Project Scope</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                      <AnimatedCounter value={240} prefix="₹" decimals={0} />
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">Tier packages &amp; quotes</div>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Client Retention</div>
                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                      <AnimatedCounter value={94} suffix="%" />
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">Campus clubs &amp; founders</div>
                  </div>
                </div>
              </div>

              <LiveDashboardCharts />
            </div>
          )}

          {/* TAB 8: LOOKING FOR (Founder Management View) */}
          {userMode === 'seller' && activeNav === 'looking-for' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Handshake className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    <span>Startup "Looking For" &amp; Roles</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Manage your open co-founder, developer, designer, and collaborator needs.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link to="/looking-for">
                    <Button variant="outline" size="sm" className="text-xs">
                      View Public Board
                    </Button>
                  </Link>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="flex items-center gap-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs"
                  >
                    <PlusCircle size={14} />
                    <span>+ Post Role Need</span>
                  </Button>
                </div>
              </div>

              {/* Published Requests Section */}
              <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">Your Active Requests ({lookingForRequests.length})</h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lookingForRequests.map(req => (
                    <div key={req.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{req.title}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            req.status === 'open' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}>
                            {req.status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{req.description}</p>
                        <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
                          <span>{req.timeCommitment}</span>
                          <span>•</span>
                          <span>{req.compensationDetails || req.compensationType}</span>
                          <span>•</span>
                          <span className="text-teal-700 dark:text-teal-400 font-semibold">{req.responseCount} pitches received</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {req.status === 'open' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            onClick={() => updateLookingForRequest(req.id, { status: 'filled' })}
                          >
                            Mark Filled
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            onClick={() => updateLookingForRequest(req.id, { status: 'open' })}
                          >
                            Re-Open
                          </Button>
                        )}
                        <button
                          onClick={() => deleteLookingForRequest(req.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                          title="Delete Request"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Incoming Applications */}
              <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Incoming Student Applications ({lookingForResponses.length})
                </h3>

                <div className="space-y-3">
                  {lookingForResponses.length > 0 ? (
                    lookingForResponses.map(res => (
                      <div
                        key={res.id}
                        className="p-4 bg-slate-50/80 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <Avatar src={res.applicantAvatar} name={res.applicantName} size="md" />
                            <div>
                              <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span>{res.applicantName}</span>
                                <ShieldCheck size={14} className="text-teal-600 dark:text-teal-400" />
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {res.applicantCollege} • {res.applicantMajor || 'Student'}
                              </p>
                            </div>
                          </div>

                          <span className={`px-2.5 py-1 rounded-full text-xs font-semibold self-start sm:self-auto ${
                            res.status === 'connected'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : res.status === 'reviewed'
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}>
                            {res.status.toUpperCase()}
                          </span>
                        </div>

                        <div className="bg-white dark:bg-slate-800 p-3 rounded-lg border border-slate-200/60 dark:border-slate-700/60 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                          <span className="font-semibold text-slate-900 dark:text-white block mb-1">Pitch / Intro:</span>
                          "{res.roleOrPitch}"
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="flex items-center gap-2">
                            {res.applicantWhatsapp && (
                              <a
                                href={`https://wa.me/${res.applicantWhatsapp.replace(/[^0-9]/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-md text-xs font-medium border border-emerald-200 dark:border-emerald-800 transition-colors"
                              >
                                <PhoneCall size={12} /> WhatsApp: {res.applicantWhatsapp}
                              </a>
                            )}
                            <a
                              href={`mailto:${res.applicantEmail}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/40 text-teal-700 dark:text-teal-300 rounded-md text-xs font-medium border border-teal-200 dark:border-teal-800 transition-colors"
                            >
                              <Mail size={12} /> {res.applicantEmail}
                            </a>
                            {res.portfolioUrl && (
                              <a
                                href={res.portfolioUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-medium border border-slate-200 dark:border-slate-700 transition-colors"
                              >
                                <ExternalLink size={12} /> Portfolio
                              </a>
                            )}
                          </div>

                          {res.status !== 'connected' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => updateLookingForResponseStatus(res.id, 'connected')}
                              className="text-xs bg-teal-700 hover:bg-teal-800 text-white"
                            >
                              Mark Connected
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                      No student applications received yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 9: MY COLLABS (Buyer perspective) */}
          {activeNav === 'my-collabs' && (
            <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Handshake className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                    <span>My Startup Collab Pitches</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Opportunities and teams you have pitched to across student ventures.
                  </p>
                </div>
                <Link to="/looking-for">
                  <Button variant="primary" size="sm" className="text-xs bg-teal-700 hover:bg-teal-800 text-white">
                    Browse Opportunities
                  </Button>
                </Link>
              </div>

              <div className="space-y-3">
                {myCollabs.length > 0 ? (
                  myCollabs.map(res => (
                    <div
                      key={res.id}
                      className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{res.startupName}</span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {res.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 italic">"{res.roleOrPitch}"</p>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        Submitted on {res.createdAt}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12 space-y-3">
                    <Handshake className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">No Applications Sent Yet</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                      Explore startup requests for co-founders, UI designers, software engineers, and marketing leads on our board.
                    </p>
                    <Link to="/looking-for">
                      <Button variant="primary" size="sm" className="bg-teal-700 text-white text-xs">
                        Open Looking For Board
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create Looking For Modal */}
      <CreateLookingForModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />

      {/* Modal for Registering Startup */}
      <CreateStartupModal
        isOpen={isRegisterStartupModalOpen}
        onClose={() => setIsRegisterStartupModalOpen(false)}
      />
    </div>
  );
}
