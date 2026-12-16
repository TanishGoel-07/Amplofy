import { Link } from 'react-router-dom';
import { Star, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { Startup } from '@/data/types';
import { Avatar } from '@/components/ui/Avatar';
import { CategoryBadge } from '@/components/ui/Badge';

interface StartupCardProps {
  startup: Startup;
  className?: string;
}

export default function StartupCard({ startup, className = '' }: StartupCardProps) {
  const profileUrl = `/startups/${startup.slug || startup.id}`;
  const ratingVal = startup.rating ? Number(startup.rating) : 5.0;
  const reviewCount = startup.reviewCount ?? 0;

  return (
    <div
      className={`bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800/80 p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:border-teal-500/40 dark:hover:border-teal-500/40 flex flex-col justify-between ${className}`}
    >
      <div>
        {/* Top: Logo & Category */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <Link to={profileUrl} className="block cursor-pointer">
            <Avatar
              src={startup.logoUrl}
              name={startup.name}
              size="lg"
              shape="square"
              isStartup
            />
          </Link>
          <CategoryBadge category={startup.category} />
        </div>

        {/* Title + Verified */}
        <Link to={profileUrl} className="block group">
          <div className="flex items-center gap-1.5 mb-1">
            <h4 className="font-extrabold text-base text-slate-900 dark:text-white group-hover:text-[#0F766E] dark:group-hover:text-teal-400 transition-colors tracking-tight leading-snug">
              {startup.name}
            </h4>
            {startup.isVerified && (
              <span title="Verified Campus Startup">
                <CheckCircle2 className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              </span>
            )}
          </div>
        </Link>

        {/* College */}
        <p className="text-xs text-slate-400 dark:text-slate-500 font-medium mb-2">
          Founded at {startup.college}
        </p>

        {/* Tagline */}
        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed mb-4">
          {startup.tagline}
        </p>
      </div>

      {/* Footer: Rating & Link */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
          <span>{ratingVal.toFixed(1)}</span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500 font-normal">({reviewCount})</span>
        </div>

        <Link
          to={profileUrl}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] dark:text-teal-400 hover:text-[#115E59] group transition-colors"
        >
          <span>View profile</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );
}
