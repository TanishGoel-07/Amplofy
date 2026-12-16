import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import type { Listing } from '@/data/types';

interface ServiceListCardProps {
  service: Listing;
  className?: string;
}

export default function ServiceListCard({ service, className = '' }: ServiceListCardProps) {
  const isStartup = service.ownerType === 'startup';
  const sellerName = service.seller?.name || service.startupName || 'Campus Expert';
  const sellerAvatar = service.seller?.avatar || service.images?.[0];
  const sellerDept = service.seller?.department || (isStartup ? 'Startup' : 'Student Specialist');
  const priceType = service.priceType === 'hourly' ? '/hr' : service.priceType === 'starting_at' ? ' from' : '';
  const ratingVal = service.rating ? Number(service.rating) : 5.0;
  const priceVal = Number(service.basePrice || service.price || 40);

  return (
    <Link
      to={`/service/${service.id}`}
      className={`group flex items-start gap-3.5 p-3.5 bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800/80 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-teal-500/40 dark:hover:border-teal-500/40 ${className}`}
    >
      {/* Thumbnail or Avatar */}
      <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
        <img
          src={service.images?.[0] || sellerAvatar || 'https://images.pexels.com/photos/546819/pexels-photo-546819.jpeg?auto=compress&cs=tinysrgb&w=300'}
          alt={service.title}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {isStartup && (
          <span className="absolute bottom-0 right-0 bg-[#0F766E] text-white text-[8px] font-black px-1 rounded-tl-md">
            PRO
          </span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-[#0F766E] dark:group-hover:text-teal-400 transition-colors line-clamp-1">
            {service.title}
          </h4>
          <span className="font-extrabold text-sm text-slate-900 dark:text-white shrink-0">
            ${priceVal.toFixed(0)}{priceType}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5 leading-snug">
          {service.description}
        </p>

        {/* Metadata row */}
        <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-400 dark:text-slate-500">
          <div className="flex items-center gap-0.5 font-bold text-amber-500">
            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
            <span>{ratingVal.toFixed(1)}</span>
          </div>
          <span>•</span>
          <span className="text-slate-600 dark:text-slate-300 truncate">{sellerDept}</span>
          <span>•</span>
          <span className="text-teal-600 dark:text-teal-400 font-medium">Verified</span>
        </div>
      </div>
    </Link>
  );
}
