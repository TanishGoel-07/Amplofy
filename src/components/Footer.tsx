import { Link } from 'react-router-dom';
import {
  Instagram,
  Twitter,
  Linkedin,
  Github,
  ShieldCheck,
  Zap,
  Lock,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import AmplofyLogo from '@/components/AmplofyLogo';

export default function Footer() {
  return (
    <footer className="bg-[#050911] text-slate-400 mt-20 border-t border-slate-800/80 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8 lg:gap-10">
          {/* Brand info */}
          <div className="col-span-2 space-y-4">
            <Link to="/" className="inline-block group">
              <AmplofyLogo size="md" showSubtitle subtitle="Campus Marketplace &amp; Ventures" />
            </Link>
            <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
              The premier two-sided campus ecosystem connecting ambitious students and student-founded startups to hire talent, commission creative services, and launch ventures.
            </p>

            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="inline-flex items-center gap-1.5 text-xs text-teal-400 font-semibold bg-teal-950/60 border border-teal-800/60 px-3 py-1.5 rounded-full">
                <ShieldCheck className="w-4 h-4 text-teal-400" />
                <span>Verified Campus Network</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-semibold bg-amber-950/40 border border-amber-800/50 px-3 py-1.5 rounded-full">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Razorpay Secured</span>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-300 font-medium bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>0% Platform Commission</span>
              </div>
            </div>
          </div>

          {/* Marketplace Directory */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-1.5">
              <span>Marketplace</span>
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/services" className="hover:text-white transition-colors flex items-center gap-1 group">
                  <span>Browse Services</span>
                  <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </Link>
              </li>
              <li>
                <Link to="/startups" className="hover:text-white transition-colors flex items-center gap-1 group">
                  <span>Startup Directory</span>
                  <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </Link>
              </li>
              <li>
                <Link to="/looking-for" className="hover:text-white transition-colors flex items-center gap-1 group">
                  <span>Looking For (Roles)</span>
                  <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </Link>
              </li>
              <li>
                <Link to="/community" className="hover:text-white transition-colors">
                  Campus Feed
                </Link>
              </li>
              <li>
                <Link to="/sell" className="hover:text-amber-400 text-amber-300/90 font-medium transition-colors">
                  + List as Founder
                </Link>
              </li>
            </ul>
          </div>

          {/* Trust & Safety */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Trust &amp; Safety</h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/safety" className="hover:text-white transition-colors">
                  Safe Trading Guide
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-white transition-colors">
                  How Orders Work
                </Link>
              </li>
              <li>
                <Link to="/community-guidelines" className="hover:text-white transition-colors">
                  Community Rules
                </Link>
              </li>
              <li>
                <Link to="/report-problem" className="hover:text-white transition-colors">
                  Report Problem
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Legal</h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/terms" className="hover:text-white transition-colors">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/prohibited" className="hover:text-white transition-colors">
                  Prohibited Services
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About AMPLOFY
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 pt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© 2026 AMPLOFY. Find. Create. Belong. Built with pride for campus builders.</p>
          <div className="flex items-center gap-3">
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-teal-500 hover:text-white transition-all"
            >
              <Instagram className="w-4 h-4" />
            </a>
            <a
              href="https://twitter.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Twitter / X"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-teal-500 hover:text-white transition-all"
            >
              <Twitter className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-teal-500 hover:text-white transition-all"
            >
              <Linkedin className="w-4 h-4" />
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-teal-500 hover:text-white transition-all"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
