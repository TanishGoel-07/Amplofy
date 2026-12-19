// ========================================================
// SIGN IN PAGE
// Brand identity, full dark mode, password recovery,
// and integrated AI onboarding assistance
// ========================================================

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, ArrowRight, Eye, EyeOff, AlertCircle, Sparkles } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAI } from '@/context/AIContext';
import AmplofyLogo from '@/components/AmplofyLogo';

export default function SignInPage() {
  const { signIn, resetPassword } = useApp();
  const { openWithPrompt } = useAI();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error: signInError } = await signIn(email, password);
    setLoading(false);
    if (signInError) {
      setError(signInError);
    } else {
      navigate('/dashboard');
    }
  };

  const handleResetPassword = async () => {
    if (!email) {
      setError('Please enter your email above first, then click reset password.');
      return;
    }
    setError(null);
    const { error: resetError } = await resetPassword(email);
    if (resetError) {
      setError(resetError);
    } else {
      setResetSent(true);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-slate-50 dark:bg-[#070B12] transition-colors">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <Link to="/" className="inline-block mb-3 hover:opacity-95 transition-opacity">
            <AmplofyLogo size="lg" />
          </Link>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Welcome back
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Sign in to your Amplofy collegiate account
          </p>
        </div>

        {/* Card Form */}
        <div className="bg-white dark:bg-[#0E1420] rounded-3xl shadow-xl border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 space-y-5 transition-colors">
          {error && (
            <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl p-3 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <p className="leading-relaxed">{error}</p>
            </div>
          )}

          {resetSent && (
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 text-xs text-emerald-800 dark:text-emerald-300">
              Password reset instructions have been sent to your email address.
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Campus or Personal Email
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900/80 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white outline-none border border-slate-200 dark:border-slate-700 focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 transition-all placeholder:text-slate-400"
                  placeholder="you@university.edu"
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className="text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900/80 rounded-xl pl-10 pr-10 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white outline-none border border-slate-200 dark:border-slate-700 focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 transition-all placeholder:text-slate-400"
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 bg-[#0F766E] hover:bg-teal-700 text-white rounded-xl font-bold text-sm shadow-md shadow-teal-500/20 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                'Signing in...'
              ) : (
                <>
                  <span>Sign In to Amplofy</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* AI Assistance Quick Action */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => openWithPrompt('How do I log in and access my dashboard?')}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200/80 dark:border-teal-800/80 text-xs font-semibold text-[#0F766E] dark:text-teal-300 transition-all cursor-pointer"
            >
              <Sparkles size={14} className="text-amber-500" />
              <span>Need help signing in? Ask AI Copilot</span>
            </button>
          </div>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
            Don't have an account yet?{' '}
            <Link to="/join" className="font-bold text-[#0F766E] dark:text-teal-400 hover:underline">
              Create a free account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
