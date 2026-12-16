import { useState, useRef, useEffect } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Plus,
  LayoutDashboard,
  ShoppingBag,
  Settings,
  LogOut,
  Repeat,
  Menu,
  X,
  Sparkles,
  Briefcase,
  Users,
  Handshake,
  Rocket,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useUserMode } from '@/hooks/useUserMode';
import { useAI } from '@/context/AIContext';
import AmplofyLogo from '@/components/AmplofyLogo';
import ThemeToggle from '@/components/ThemeToggle';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, isAuthed, signOut } = useApp();
  const { mode, toggleMode } = useUserMode();
  const { setIsOpen } = useAI();

  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isScrolled, setIsScrolled] = useState(false);

  const avatarRef = useRef<HTMLDivElement>(null);

  // Monitor scroll for fixed header styling & elevation
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close avatar dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (avatarRef.current && !avatarRef.current.contains(event.target as Node)) {
        setAvatarMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close mobile menus on location change
  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname, location.search]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/services?q=${encodeURIComponent(searchQuery.trim())}`);
      setMobileSearchOpen(false);
      setMobileMenuOpen(false);
    }
  };

  const handleLogout = async () => {
    setAvatarMenuOpen(false);
    setMobileMenuOpen(false);
    await signOut();
    navigate('/');
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-40 w-full transition-all duration-300 ${
          isScrolled
            ? 'bg-white/95 dark:bg-[#070B12]/95 backdrop-blur-xl border-b border-slate-200/90 dark:border-slate-800 shadow-md shadow-slate-900/5 dark:shadow-black/40'
            : 'bg-white/95 dark:bg-[#070B12]/95 backdrop-blur-md border-b border-slate-200/60 dark:border-slate-800/60 shadow-2xs'
        }`}
      >
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 h-16 flex items-center justify-between gap-2 xl:gap-4">
        {/* Left: Brand Logo & Desktop Nav Links */}
        <div className="flex items-center gap-3 xl:gap-4 shrink-0">
          <Link to="/" className="flex items-center gap-2 group shrink-0">
            <AmplofyLogo size="sm" showSubtitle={false} />
            <span
              className={`hidden sm:inline-flex text-[9px] xl:text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-md transition-colors ${
                mode === 'seller'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                  : 'bg-teal-50 dark:bg-teal-950/70 text-[#0F766E] dark:text-teal-300 border border-teal-200 dark:border-teal-800'
              }`}
            >
              {mode === 'seller' ? 'Founder' : 'Marketplace'}
            </span>
          </Link>

          {/* Desktop Navigation Items */}
          <nav className="hidden lg:flex items-center gap-1 xl:gap-1.5 shrink-0">
            {mode === 'buyer' ? (
              // ─── BUYER NAVIGATION LINKS ───
              <>
                <NavLink
                  to="/services"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Briefcase className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
                  <span>Services</span>
                </NavLink>

                <NavLink
                  to="/startups"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Sparkles className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-500 shrink-0" />
                  <span>Startups</span>
                </NavLink>

                <NavLink
                  to="/looking-for"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Handshake className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>Looking For</span>
                </NavLink>

                <NavLink
                  to="/community"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Users className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-slate-500 shrink-0" />
                  <span>Community</span>
                </NavLink>
              </>
            ) : (
              // ─── FOUNDER (SELLER) NAVIGATION LINKS ───
              <>
                <NavLink
                  to="/dashboard"
                  end
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <LayoutDashboard className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Dashboard</span>
                </NavLink>

                <NavLink
                  to="/dashboard?tab=listings"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Briefcase className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-slate-500 shrink-0" />
                  <span>Services</span>
                </NavLink>

                <NavLink
                  to="/orders"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <ShoppingBag className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-slate-500 shrink-0" />
                  <span>Orders</span>
                </NavLink>

                <NavLink
                  to="/looking-for"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Handshake className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span>Looking For</span>
                </NavLink>

                <NavLink
                  to="/startups"
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs xl:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`
                  }
                >
                  <Sparkles className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-500 shrink-0" />
                  <span>Directory</span>
                </NavLink>
              </>
            )}
          </nav>
        </div>

        {/* Center: Search input (desktop, xl and up) */}
        <div className="hidden xl:flex items-center flex-1 max-w-[200px] 2xl:max-w-xs mx-2 min-w-0 shrink">
          <form onSubmit={handleSearch} className="relative flex items-center w-full">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search services & startups..."
              className="w-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full pl-8 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 transition-all outline-none"
            />
            <button
              type="submit"
              title="Search"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-[#0F766E] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </form>
        </div>

        {/* Right: Actions, Theme Toggle, Log in / Avatar Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Mobile search toggle button */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            className="xl:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 shrink-0 cursor-pointer transition-colors"
            aria-label="Search"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Theme Toggle Button */}
          <ThemeToggle />

          {/* AI Copilot Trigger Button */}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            title="Amplofy AI Copilot (Ctrl+/)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/70 hover:bg-teal-100 dark:hover:bg-teal-900/80 border border-teal-200 dark:border-teal-800 transition-all cursor-pointer shadow-2xs shrink-0 select-none"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-spin-slow shrink-0" />
            <span className="hidden md:inline">AI Copilot</span>
          </button>

          {/* Quick Mode Switcher Pill */}
          {mode === 'buyer' ? (
            <button
              type="button"
              onClick={toggleMode}
              title="Switch to Startup Founder Mode to sell services"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-900 dark:hover:text-amber-300 hover:border-amber-300 dark:hover:border-amber-700 border border-slate-200 dark:border-slate-700 transition-all whitespace-nowrap shrink-0 shadow-2xs cursor-pointer select-none"
            >
              <Rocket className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Founder Mode</span>
              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleMode}
              title="Switch back to Buyer Mode"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-[#0F766E] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 hover:border-teal-300 border border-teal-200 dark:border-teal-800 transition-all whitespace-nowrap shrink-0 shadow-2xs cursor-pointer select-none"
            >
              <Briefcase className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Buyer Mode</span>
              <ArrowRight className="w-3 h-3 text-teal-400 shrink-0" />
            </button>
          )}

          {/* "+ Post Service" Button in Founder Mode */}
          {mode === 'seller' && (
            <Link to="/sell" className="shrink-0">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5 shrink-0" />}
                className="hidden sm:inline-flex bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold shadow-xs border border-amber-600/30 whitespace-nowrap shrink-0 px-2.5 py-1 text-xs"
              >
                + Post Service
              </Button>
            </Link>
          )}

          {/* User Auth or Avatar Dropdown */}
          {isAuthed && currentUser ? (
            <div className="relative shrink-0" ref={avatarRef}>
              <button
                type="button"
                onClick={() => setAvatarMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 p-1 rounded-full hover:ring-2 hover:ring-teal-500/40 transition-all focus:outline-none cursor-pointer"
                aria-label="User menu"
              >
                <Avatar
                  src={currentUser.avatar}
                  name={currentUser.name}
                  size="sm"
                  verified={currentUser.verified}
                />
              </button>

              {/* Logged-in Avatar Menu */}
              {avatarMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-[#0E1420] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 py-2 z-50 animate-scale-in">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {currentUser.name || 'Campus Member'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {currentUser.campus || currentUser.username || 'Student'}
                    </p>
                  </div>

                  <div className="py-1">
                    <Link
                      to="/profile"
                      onClick={() => setAvatarMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span>Public Profile</span>
                    </Link>

                    {mode === 'buyer' ? (
                      <>
                        <Link
                          to="/orders"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <ShoppingBag className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
                          <span>My Hired Services &amp; Orders</span>
                        </Link>
                        <Link
                          to="/wanted"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <Sparkles className="w-4 h-4 text-amber-500" />
                          <span>My Wanted Requests</span>
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link
                          to="/dashboard"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <LayoutDashboard className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span>Founder Dashboard</span>
                        </Link>
                        <Link
                          to="/dashboard?tab=listings"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <Briefcase className="w-4 h-4 text-slate-400" />
                          <span>Manage Services</span>
                        </Link>
                        <Link
                          to="/orders"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <ShoppingBag className="w-4 h-4 text-slate-400" />
                          <span>Client Orders &amp; Quotes</span>
                        </Link>
                        <Link
                          to="/dashboard?tab=looking-for"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <Handshake className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                          <span>Looking For Roles</span>
                        </Link>
                        <Link
                          to="/sell"
                          onClick={() => setAvatarMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                        >
                          <Plus className="w-4 h-4 text-amber-600" />
                          <span>+ Create New Service</span>
                        </Link>
                      </>
                    )}

                    <Link
                      to="/settings"
                      onClick={() => setAvatarMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white border-t border-slate-100 dark:border-slate-800 mt-1 transition-colors"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span>Settings</span>
                    </Link>
                  </div>

                  {/* Mode Switcher Toggle Button */}
                  <div className="py-1 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
                    <button
                      type="button"
                      onClick={() => toggleMode()}
                      className="w-full flex items-center justify-between px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Repeat className="w-4 h-4 text-slate-400" />
                        <span>Switch mode</span>
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          mode === 'buyer' ? 'text-amber-700 dark:text-amber-400' : 'text-[#0F766E] dark:text-teal-400'
                        }`}
                      >
                        {mode === 'buyer' ? '→ Founder Mode' : '→ Buyer Mode'}
                      </span>
                    </button>
                  </div>

                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left cursor-pointer transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Log out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 shrink-0">
              <Link to="/signin" className="shrink-0">
                <Button variant="ghost" size="sm" className="whitespace-nowrap px-2.5 py-1 text-xs dark:text-slate-200">
                  Log in
                </Button>
              </Link>
              <Link to="/join" className="shrink-0">
                <Button variant="secondary" size="sm" className="whitespace-nowrap px-2.5 py-1 text-xs dark:bg-slate-800 dark:border-slate-700 dark:text-white">
                  Join
                </Button>
              </Link>
            </div>
          )}

          {/* Mobile hamburger menu button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none shrink-0 cursor-pointer transition-colors"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Search Bar Expand */}
      {mobileSearchOpen && (
        <div className="xl:hidden px-4 pb-3 pt-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#070B12] animate-fade-in shadow-md">
          <form onSubmit={handleSearch} className="flex items-center gap-2 max-w-2xl mx-auto">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search startup services..."
                className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                autoFocus
              />
            </div>
            <Button variant="primary" size="sm" type="submit" className="shrink-0 font-bold">
              Search
            </Button>
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Mobile & Tablet Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#070B12] px-4 py-4 space-y-3 animate-fade-in shadow-xl max-h-[calc(100vh-4rem)] overflow-y-auto">
          {/* Active Mode Banner in Mobile Menu */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider block">
                Current View
              </span>
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {mode === 'seller' ? '🚀 Startup Founder Mode' : '🛍️ Campus Buyer Mode'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => toggleMode()}
              className="px-3 py-1.5 text-xs font-bold rounded-xl bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 shadow-2xs hover:bg-slate-100 cursor-pointer transition-colors"
            >
              Switch to {mode === 'buyer' ? 'Founder' : 'Buyer'}
            </button>
          </div>

          <div className="space-y-1">
            <Link
              to="/assistant"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-bold text-teal-950 dark:text-teal-200 bg-gradient-to-r from-teal-50 to-amber-50 dark:from-teal-950/60 dark:to-amber-950/40 border border-teal-200/80 dark:border-teal-800/80 mb-2 shadow-2xs"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>Amplofy AI Copilot</span>
              </div>
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-500 text-slate-950">
                AI
              </span>
            </Link>

            <p className="text-[11px] font-bold uppercase text-slate-400 dark:text-slate-500 tracking-wider px-2">
              Explore Services
            </p>
            <Link
              to="/services"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Briefcase className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
              <span>Startup Services Directory</span>
            </Link>
            <Link
              to="/startups"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Campus Startups</span>
            </Link>
            <Link
              to="/looking-for"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <div className="flex items-center gap-3">
                <Handshake className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Looking For (Collabs)</span>
              </div>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                Roles
              </span>
            </Link>
            <Link
              to="/community"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Users className="w-4 h-4 text-slate-500" />
              <span>Community</span>
            </Link>
          </div>

          {/* "+ Post Service" in Mobile Drawer ONLY IF IN SELLER MODE */}
          {mode === 'seller' && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <Link
                to="/sell"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>+ List a Startup Service</span>
              </Link>
            </div>
          )}

          {isAuthed && currentUser && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <p className="text-[11px] font-bold uppercase text-slate-400 dark:text-slate-500 tracking-wider px-2">
                {mode === 'seller' ? 'Founder Portal' : 'My Account'}
              </p>
              {mode === 'seller' ? (
                <>
                  <Link
                    to="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <LayoutDashboard className="w-4 h-4 text-amber-600" />
                    <span>Founder Dashboard</span>
                  </Link>
                  <Link
                    to="/dashboard?tab=listings"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Briefcase className="w-4 h-4 text-slate-400" />
                    <span>Manage Services</span>
                  </Link>
                  <Link
                    to="/orders"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ShoppingBag className="w-4 h-4 text-slate-400" />
                    <span>Client Orders</span>
                  </Link>
                </>
              ) : (
                <Link
                  to="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ShoppingBag className="w-4 h-4 text-[#0F766E] dark:text-teal-400" />
                  <span>My Hired Services &amp; Orders</span>
                </Link>
              )}
              <Link
                to="/settings"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Settings className="w-4 h-4 text-slate-400" />
                <span>Settings</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Log out</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>

    {/* Permanent layout spacer: matches 64px (h-16) header height so page content never slips behind the fixed navbar */}
    <div className="h-16 w-full shrink-0" aria-hidden="true" />
  </>
  );
}
