import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  GraduationCap,
  Palette,
  Code,
  Camera,
  TrendingUp,
  Truck,
  Music,
  CheckCircle2,
  Sparkles,
  Briefcase,
  Handshake,
  Plus,
  LayoutDashboard,
  Presentation,
  FileText,
  Cpu,
  Calendar,
  Scale,
  Rocket,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import CreateStartupModal from '@/components/CreateStartupModal';
import { useApp } from '@/context/AppContext';
import { useUserMode } from '@/hooks/useUserMode';
import ServiceCard from '@/components/ServiceCard';
import ServiceListCard from '@/components/ServiceListCard';
import StartupCard from '@/components/StartupCard';
import { LookingForCard } from '@/components/LookingForCard';
import { RespondLookingForModal } from '@/components/RespondLookingForModal';
import type { StartupLookingFor } from '@/data/types';
import { Button } from '@/components/ui/Button';
import ThreeHeroScene from '@/components/ThreeHeroScene';
import ThreeAIOrb from '@/components/ai/ThreeAIOrb';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import { useAI } from '@/context/AIContext';

export default function HomePage() {
  const navigate = useNavigate();
  const { services, startups, lookingForRequests } = useApp();
  const { mode } = useUserMode();
  const { openWithPrompt, setIsOpen } = useAI();

  const [activeSearchTab, setActiveSearchTab] = useState<'services' | 'startups' | 'looking-for'>('services');
  const [searchQuery, setSearchQuery] = useState('');
  const [respondingRequest, setRespondingRequest] = useState<StartupLookingFor | null>(null);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);

  const categories = [
    { name: 'Development', icon: Code, param: 'Development' },
    { name: 'UI/UX Design', icon: Palette, param: 'Design' },
    { name: 'Branding & Art', icon: Sparkles, param: 'Branding' },
    { name: 'Pitch Decks', icon: Presentation, param: 'Pitch Decks' },
    { name: 'Photo & Film', icon: Camera, param: 'Photography & Film' },
    { name: 'Marketing', icon: TrendingUp, param: 'Marketing' },
    { name: 'STEM Tutoring', icon: GraduationCap, param: 'Tutoring' },
    { name: 'Music & Audio', icon: Music, param: 'Music & Audio' },
    { name: 'Writing & Editorial', icon: FileText, param: 'Writing & Editorial' },
    { name: 'Hardware & 3D', icon: Cpu, param: 'Hardware & 3D' },
    { name: 'Event Production', icon: Calendar, param: 'Event Production' },
    { name: 'Campus Logistics', icon: Truck, param: 'Campus Logistics' },
    { name: 'Legal Guidance', icon: Scale, param: 'Legal & Compliance' },
  ];

  const popularChips = [
    { label: 'Web Development', q: 'Development' },
    { label: 'UI/UX Design', q: 'Design' },
    { label: 'Pitch Deck Design', q: 'Pitch Decks' },
    { label: 'Branding & Logos', q: 'Branding' },
    { label: 'Portrait Photography', q: 'Photography & Film' },
    { label: 'Social Media Growth', q: 'Marketing' },
    { label: 'STEM & CS Tutoring', q: 'Tutoring' },
    { label: 'Hardware Prototyping', q: 'Hardware & 3D' },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (activeSearchTab === 'services') {
      navigate(`/services${query ? `?q=${encodeURIComponent(query)}` : ''}`);
    } else if (activeSearchTab === 'startups') {
      navigate(`/startups${query ? `?q=${encodeURIComponent(query)}` : ''}`);
    } else {
      navigate(`/looking-for${query ? `?q=${encodeURIComponent(query)}` : ''}`);
    }
  };

  // Top startup services
  const featuredServices = services.slice(0, 4);
  const fastTurnaroundServices = services.slice(4, 8).length > 0 ? services.slice(4, 8) : services.slice(0, 4);

  // Featured startups (first 3)
  const featuredStartups = startups.slice(0, 3);

  return (
    <div className="space-y-16 lg:space-y-24 pb-16">
      {/* 1. HERO SECTION WITH 3D EXPERIENCE */}
      <section className="relative pt-8 md:pt-14 pb-12 overflow-hidden bg-gradient-to-b from-teal-50/70 via-slate-50/40 to-transparent dark:from-[#062424]/40 dark:via-[#070B12]/80 dark:to-[#070B12] border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Headlines & Search */}
            <div className="lg:col-span-7 text-left space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-amber-50 to-teal-50 dark:from-amber-950/60 dark:to-teal-950/60 text-slate-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-700/60 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Verified Campus Startup &amp; Talent Ecosystem</span>
              </div>

              <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-5xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.12]">
                Where Student Startups Flourish &amp;{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#0F766E] via-teal-500 to-amber-500">
                  Collegiate Talent Gets Hired.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl font-normal leading-relaxed">
                The dedicated two-sided marketplace for verified campus agencies, creative studios, developers, and student specialists. 0% platform commission with instant Razorpay checkout.
              </p>

              {/* Interactive Search Widget */}
              <div className="bg-white dark:bg-[#0E1420] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-2 sm:p-2.5 text-left transition-all">
                {/* Search Type Tabs */}
                <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2 mb-2 px-1">
                  <button
                    type="button"
                    onClick={() => setActiveSearchTab('services')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
                      activeSearchTab === 'services'
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Startup Services
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSearchTab('startups')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
                      activeSearchTab === 'startups'
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Campus Startups
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSearchTab('looking-for')}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
                      activeSearchTab === 'looking-for'
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Looking For (Collabs)
                  </button>
                </div>

                {/* Input & Submit */}
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        activeSearchTab === 'services'
                          ? 'Search web development, UI/UX design, portrait photo, pitch decks...'
                          : activeSearchTab === 'startups'
                          ? 'Search student-founded ventures, agencies, labs...'
                          : 'Search co-founder roles, designers, marketing collaborators...'
                      }
                      className="w-full bg-transparent pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                    />
                  </div>
                  <Button type="submit" variant="primary" size="md" className="font-bold shrink-0">
                    <Search className="w-4 h-4 sm:hidden" />
                    <span className="hidden sm:inline">Search</span>
                  </Button>
                </form>
              </div>

              {/* Popular Search Chips */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">Popular:</span>
                {popularChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => navigate(`/services?q=${encodeURIComponent(chip.q)}`)}
                    className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-400 dark:hover:border-teal-500 hover:text-[#0F766E] dark:hover:text-teal-300 transition-all cursor-pointer font-medium text-[11px]"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {/* Value Pillars Row */}
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-semibold text-[11px] sm:text-xs">Campus Verified</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Zap className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="font-semibold text-[11px] sm:text-xs">Razorpay Instant</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="font-semibold text-[11px] sm:text-xs">0% Commission</span>
                </div>
              </div>
            </div>

            {/* Right Column: Three.js Interactive 3D Canvas Showcase */}
            <div className="lg:col-span-5 relative flex items-center justify-center">
              <div className="w-full max-w-[440px] aspect-square rounded-3xl bg-gradient-to-br from-[#062E2E]/30 via-slate-900/10 to-transparent dark:from-[#083030]/60 dark:via-[#0E1726]/40 dark:to-transparent border border-teal-500/20 dark:border-teal-500/30 shadow-2xl relative overflow-hidden backdrop-blur-xs flex items-center justify-center">
                <ThreeHeroScene />

                {/* Floating Glassmorphic Stats Pill */}
                <div className="absolute bottom-4 left-4 right-4 bg-white/85 dark:bg-[#0E1420]/85 backdrop-blur-md rounded-2xl p-3 border border-slate-200/80 dark:border-slate-700/80 shadow-lg flex items-center justify-between pointer-events-none">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-500 flex items-center justify-center font-black text-xs">
                      ⚡
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">
                        Direct Client-Founder Payout
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        100% money goes directly to students
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                    LIVE
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1.5. ANIMATED PLATFORM STATISTICS BAR */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-20">
        <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-6 shadow-lg shadow-slate-900/5 dark:shadow-black/30 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
          {/* Stat 1: Verified Campus Talent */}
          <div className="text-center space-y-1 pt-2 sm:pt-0">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
              <AnimatedCounter value={10} suffix="+" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Verified Student Founders
            </p>
          </div>

          {/* Stat 2: Active Student Startups */}
          <div className="text-center space-y-1 pt-2 sm:pt-0">
            <div className="text-2xl sm:text-3xl font-black text-[#0F766E] dark:text-teal-400">
              <AnimatedCounter value={startups.length || 6} suffix=" Startups" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              MIT, Stanford, RISD, Berkeley
            </p>
          </div>

          {/* Stat 3: 0% Platform Commission */}
          <div className="text-center space-y-1 pt-2 sm:pt-0">
            <div className="text-2xl sm:text-3xl font-black text-amber-500 dark:text-amber-400">
              <AnimatedCounter value={0} suffix="%" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Platform Take Rate (Free)
            </p>
          </div>

          {/* Stat 4: Client Satisfaction */}
          <div className="text-center space-y-1 pt-2 sm:pt-0">
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
              <AnimatedCounter value={4.9} decimals={1} suffix=" ★" />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Average Gig Satisfaction
            </p>
          </div>
        </div>
      </section>

      {/* 2. CATEGORY STRIP */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-3 pt-1">
          {categories.map((cat) => (
            <Link
              key={cat.name}
              to={`/services?category=${cat.param}`}
              className="group flex flex-col items-center justify-center min-w-[5.5rem] p-3 rounded-2xl bg-white dark:bg-[#0E1420] border border-slate-200 dark:border-slate-800 hover:border-[#0F766E] dark:hover:border-teal-400 hover:bg-teal-50/30 dark:hover:bg-teal-950/30 hover:-translate-y-0.5 transition-all duration-150 shadow-2xs shrink-0"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 group-hover:bg-[#0F766E] flex items-center justify-center text-[#0F766E] dark:text-teal-300 group-hover:text-white transition-colors mb-1.5">
                <cat.icon className="w-5 h-5" />
              </div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:text-[#0F766E] dark:group-hover:text-teal-300 transition-colors whitespace-nowrap">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. FEATURED STARTUPS ROW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Student Ventures
            </span>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Featured Campus Startups
            </h2>
          </div>
          <Link
            to="/startups"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] dark:text-teal-400 hover:underline transition-colors"
          >
            <span>View all startups</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featuredStartups.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredStartups.map((startup) => (
              <StartupCard key={startup.id} startup={startup} />
            ))}
          </div>
        ) : (
          <div className="bg-gradient-to-r from-teal-900/10 via-indigo-900/10 to-amber-900/10 border border-teal-200/80 dark:border-teal-800 rounded-3xl p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center mx-auto shadow-md">
              <Rocket className="w-7 h-7" />
            </div>
            <div className="max-w-xl mx-auto space-y-2">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Be the Founding Venture from Your University
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Amplofy is launching across university campuses! Register your student tech startup, creative studio, or research lab to receive client orders and recruit co-founders.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => setIsRegisterModalOpen(true)}
                leftIcon={<Rocket className="w-4 h-4" />}
              >
                Register Campus Startup
              </Button>
              <Link to="/startups">
                <Button variant="secondary" size="md">
                  Explore Startup Directory
                </Button>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 3.5 STARTUP "LOOKING FOR" & COLLABORATIONS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-gradient-to-r from-purple-900/5 via-indigo-900/5 to-teal-900/5 dark:from-purple-950/20 dark:via-indigo-950/20 dark:to-teal-950/20 border border-purple-200/70 dark:border-purple-800/60 rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 text-xs font-bold mb-2">
                <Handshake size={14} className="text-purple-600 dark:text-purple-400" />
                <span>Collegiate Collaborator Hub</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Startups Are Looking For...
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-xl">
                Early-stage campus ventures actively seeking co-founders, UI designers, software engineers, and marketing collaborators.
              </p>
            </div>
            <Link
              to="/looking-for"
              className="text-xs sm:text-sm font-bold text-purple-700 dark:text-purple-300 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Explore all {lookingForRequests.length} requests</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {lookingForRequests.slice(0, 3).map((req) => (
              <LookingForCard
                key={req.id}
                request={req}
                onRespond={(r) => setRespondingRequest(r)}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 4. TOP STARTUP SERVICES SHOWCASE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Top Services (Grid) */}
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  Client Deliverables
                </span>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Top Campus Startup Services
                </h2>
              </div>
              <Link
                to="/services"
                className="text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline inline-flex items-center gap-1"
              >
                <span>View all services</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {featuredServices.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {featuredServices.map((service) => (
                  <ServiceCard key={service.id} service={service} />
                ))}
              </div>
            ) : (
              <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4 shadow-2xs">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 flex items-center justify-center mx-auto">
                  <Briefcase className="w-6 h-6" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Ready to offer your skills to campus clients?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Post your student-priced packages with fast turnaround and direct client bookings.
                  </p>
                </div>
                <div className="pt-2 flex justify-center gap-3">
                  <Link to="/sell">
                    <Button variant="primary" size="md" leftIcon={<Plus className="w-4 h-4" />}>
                      Post First Service Offering
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Trending Quick Services (Stacked List Cards) */}
          <div className="lg:col-span-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Fast Turnaround
              </h2>
              <Link
                to="/services"
                className="text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Browse</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {fastTurnaroundServices.length > 0 ? (
              <div className="space-y-3">
                {fastTurnaroundServices.map((service) => (
                  <ServiceListCard key={service.id} service={service} />
                ))}
              </div>
            ) : (
              <div className="p-6 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                  Quick 24h &amp; 48h turnaround services will appear here as soon as campus founders list them!
                </p>
                <Link to="/services">
                  <Button variant="outline" size="sm">
                    Browse All Categories
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. HOW IT WORKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-xl mx-auto mb-10">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 mb-1 block">
            Simple &amp; Transparent
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            How Campus Services Work
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
            Professional student work delivered safely with milestone transparency and zero commission middleman fees.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 font-bold text-lg flex items-center justify-center mx-auto mb-4 border border-teal-100 dark:border-teal-800">
              1
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1.5">Discover &amp; Select</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Browse student startups and compare transparent tiered packages with clear turnaround times and portfolio samples.
            </p>
          </div>

          <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 font-bold text-lg flex items-center justify-center mx-auto mb-4 border border-amber-100 dark:border-amber-800">
              2
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1.5">Order with Razorpay</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Hire an established package directly with verified Razorpay checkout, or request a tailored scope via WhatsApp/Email.
            </p>
          </div>

          <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center hover:shadow-md transition-shadow">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold text-lg flex items-center justify-center mx-auto mb-4 border border-indigo-100 dark:border-indigo-800">
              3
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1.5">Track &amp; Deliver</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Follow project progress step-by-step, review deliverables, and leave verified campus reviews for the venture.
            </p>
          </div>
        </div>
      </section>

      {/* 6. JOIN THE COMMUNITY BLOCK */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-white dark:bg-[#0E1420] rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 lg:p-12 shadow-sm overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Image Left */}
            <div className="lg:col-span-6 relative">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                <img
                  src="https://images.pexels.com/photos/1438081/pexels-photo-1438081.jpeg?auto=compress&cs=tinysrgb&w=1000"
                  alt="Students on campus collaboration"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Text Right */}
            <div className="lg:col-span-6 space-y-5">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                CAMPUS STARTUP NETWORK
              </span>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
                Empowering the next generation of collegiate founders
              </h2>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Connect with verified student founders and creative agencies. Build real-world client experience, get hired by student organizations, and grow your campus venture.
              </p>

              {/* Checklist */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 font-medium">
                  <div className="w-5 h-5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <span>Verified university student ventures &amp; agencies</span>
                </div>

                <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 font-medium">
                  <div className="w-5 h-5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <span>Direct founder communication &amp; custom service proposals</span>
                </div>

                <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300 font-medium">
                  <div className="w-5 h-5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <span>Zero middleman commission cuts for campus hires</span>
                </div>
              </div>

              <div className="pt-3">
                <Link to="/join">
                  <Button variant="primary" size="md">
                    Join Campus Network
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6.5. AMPLOFY AI COPILOT SHOWCASE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="relative rounded-3xl bg-gradient-to-br from-[#0E1420] via-[#0A1826] to-[#070B12] border border-teal-500/30 p-8 sm:p-12 overflow-hidden shadow-2xl">
          {/* Ambient Glows */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Column: 3D AI Orb + Badges */}
            <div className="lg:col-span-5 flex flex-col items-center text-center space-y-4">
              <div className="relative flex items-center justify-center p-2 rounded-full bg-slate-900/80 border border-teal-500/40 shadow-inner">
                <ThreeAIOrb size="lg" state="streaming" />
              </div>

              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-teal-950/80 text-teal-300 border border-teal-700/60 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Real-Time SSE Streaming</span>
                </span>
                <p className="text-xs text-slate-400">
                  Grounded with Amplofy verified collegiate marketplace knowledge
                </p>
              </div>
            </div>

            {/* Right Column: Headlines & Prompt Starters */}
            <div className="lg:col-span-7 space-y-5 text-left">
              <div className="space-y-2">
                <span className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
                  INTELLIGENT CAMPUS COPILOT
                </span>
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight">
                  Meet Amplofy AI:{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-400 via-teal-300 to-amber-400">
                    Your Startup &amp; Talent Assistant
                  </span>
                </h2>
                <p className="text-sm text-slate-300 font-normal leading-relaxed">
                  Have questions about hiring verified student freelancers, 0% platform commission, or Razorpay escrow milestones? Amplofy AI provides instant, verified answers and guides your campus journey.
                </p>
              </div>

              {/* Interactive prompt pills */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Try asking:
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    'How does the 0% platform fee work?',
                    'Explain Razorpay milestone escrow',
                    'Show student startups like TechNexus',
                    'How do I find a co-founder?',
                  ].map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => openWithPrompt(q)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium text-teal-200 bg-teal-950/50 hover:bg-teal-900/80 border border-teal-800/80 hover:border-teal-400 transition-all cursor-pointer shadow-2xs"
                    >
                      {q} →
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Call to Action */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsOpen(true)}
                  className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-[#0F766E] to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white shadow-lg shadow-teal-500/20 active:scale-95 transition-all cursor-pointer flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Launch Copilot in Floating Panel</span>
                </button>
                <Link
                  to="/assistant"
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all"
                >
                  Open Full-Screen Studio →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FINAL TEAL CTA BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="bg-gradient-to-br from-[#062E2E] via-[#0A4D4E] to-[#042424] border border-teal-600/40 rounded-3xl p-8 sm:p-12 text-center text-white relative overflow-hidden shadow-xl">
          <div className="relative z-10 max-w-2xl mx-auto space-y-4">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {mode === 'buyer'
                ? 'Ready to get your project built by top student talent?'
                : 'Run a campus startup or freelance agency?'}
            </h2>
            <p className="text-sm sm:text-base text-teal-100/90 font-normal leading-relaxed">
              {mode === 'buyer'
                ? 'Browse hundreds of verified services or post a collaboration request on the Looking For board.'
                : 'List your service offerings in minutes and start receiving direct inquiries from campus clients.'}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
              {mode === 'buyer' ? (
                <>
                  <Link to="/services">
                    <button
                      type="button"
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-bold text-sm bg-white text-[#0F766E] hover:bg-teal-50 transition-colors shadow-sm cursor-pointer"
                    >
                      Browse Services
                    </button>
                  </Link>
                  <Link to="/startups">
                    <button
                      type="button"
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-sm border border-white/60 text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      Explore Startups
                    </button>
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/sell">
                    <button
                      type="button"
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-bold text-sm bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors shadow-sm cursor-pointer"
                    >
                      + Post a Service Offering
                    </button>
                  </Link>
                  <Link to="/dashboard">
                    <button
                      type="button"
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-sm border border-white/60 text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      Open Founder Dashboard
                    </button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Looking For Response Modal */}
      <RespondLookingForModal
        isOpen={!!respondingRequest}
        onClose={() => setRespondingRequest(null)}
        request={respondingRequest}
      />

      {/* Founder Register Startup Modal */}
      <CreateStartupModal
        isOpen={isRegisterModalOpen}
        onClose={() => setIsRegisterModalOpen(false)}
        onSuccess={() => {
          setIsRegisterModalOpen(false);
        }}
      />
    </div>
  );
}
