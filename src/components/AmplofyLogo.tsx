import React from 'react';

interface AmplofyLogoProps {
  variant?: 'full' | 'emblem' | 'wordmark' | 'badge';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showSubtitle?: boolean;
  subtitle?: string;
  withBackground?: boolean;
}

export default function AmplofyLogo({
  variant = 'full',
  size = 'md',
  className = '',
  showSubtitle = false,
  subtitle = 'Campus Ventures',
  withBackground = false,
}: AmplofyLogoProps) {
  // Dimensions map
  const emblemSizes = {
    xs: { w: 24, h: 24, star: 6 },
    sm: { w: 32, h: 32, star: 8 },
    md: { w: 40, h: 40, star: 10 },
    lg: { w: 56, h: 56, star: 14 },
    xl: { w: 80, h: 80, star: 20 },
  };

  const textSizes = {
    xs: 'text-xs tracking-wider',
    sm: 'text-sm tracking-widest',
    md: 'text-base font-extrabold tracking-[0.2em]',
    lg: 'text-xl font-black tracking-[0.25em]',
    xl: 'text-3xl font-black tracking-[0.3em]',
  };

  const currentSize = emblemSizes[size];

  const EmblemSVG = (
    <svg
      width={currentSize.w}
      height={currentSize.h}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 transition-transform duration-300 group-hover:scale-105"
      aria-label="Amplofy Emblem"
    >
      <defs>
        {/* Luxury Gold Linear Gradient */}
        <linearGradient id="amplofyGold" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#FFF3C4" />
          <stop offset="25%" stopColor="#F5D061" />
          <stop offset="50%" stopColor="#D4AF37" />
          <stop offset="75%" stopColor="#B38918" />
          <stop offset="100%" stopColor="#E6C25E" />
        </linearGradient>

        {/* Specular Highlight Gradient */}
        <linearGradient id="goldHighlight" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
          <stop offset="60%" stopColor="#F5D061" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#B8860B" stopOpacity="0" />
        </linearGradient>

        {/* Outer Glow Filter */}
        <filter id="goldGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#D4AF37" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Orbital Arc Part 1: Upper-Left Celestial Ring (Curves up from bottom-left to star) */}
      <path
        d="M 24 67 A 37 37 0 0 1 68 19"
        stroke="url(#amplofyGold)"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        filter="url(#goldGlow)"
      />

      {/* Orbital Arc Part 2: Lower-Right Celestial Ring (Curves down below star) */}
      <path
        d="M 78 34 A 37 37 0 0 1 81 67"
        stroke="url(#amplofyGold)"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        filter="url(#goldGlow)"
      />

      {/* 4-Pointed Sparkle Star at Top-Right (Center ~ x=74, y=25) */}
      <path
        d="M 74 15 Q 74 25 84 25 Q 74 25 74 35 Q 74 25 64 25 Q 74 25 74 15 Z"
        fill="url(#amplofyGold)"
        filter="url(#goldGlow)"
      />

      {/* Monogram A - Left Stem */}
      <path
        d="M 50 27 L 29 68 C 34 68 39 63 43 55 L 50 38 Z"
        fill="url(#amplofyGold)"
      />

      {/* Monogram A - Right Stem with Serif Foot */}
      <path
        d="M 50 27 L 50 38 L 65 64 C 68 67 71 68 73 68 L 58 68 C 60 67 62 65 59 60 L 50 44 Z"
        fill="url(#amplofyGold)"
      />

      {/* Dynamic Upper Swoosh cutting across crossbar & extending past right stem */}
      <path
        d="M 33 67 C 38 63 47 54 66 38 C 58 48 47 56 33 67 Z"
        fill="url(#amplofyGold)"
      />

      {/* Dynamic Lower Swoosh running parallel */}
      <path
        d="M 36 68 C 42 65 52 58 65 44 C 54 53 45 61 36 68 Z"
        fill="url(#amplofyGold)"
        opacity="0.95"
      />

      {/* Right Stem Serif Base Foot */}
      <path
        d="M 58 68 L 73 68 C 72 65 67 65 63 60 L 58 68 Z"
        fill="url(#amplofyGold)"
      />
    </svg>
  );

  if (variant === 'badge') {
    return (
      <div
        className={`relative inline-flex items-center justify-center rounded-2xl p-2 transition-all ${
          withBackground
            ? 'bg-gradient-to-br from-[#062E2E] via-[#0A4D4E] to-[#042424] border border-teal-700/50 shadow-md shadow-teal-950/40'
            : ''
        } ${className}`}
      >
        <img
          src="/brand/amplofy-brand-logo.jpg"
          alt="Amplofy"
          className="rounded-xl object-cover"
          style={{ width: currentSize.w + 10, height: currentSize.h + 10 }}
        />
      </div>
    );
  }

  if (variant === 'emblem') {
    return (
      <div
        className={`inline-flex items-center justify-center rounded-xl transition-all ${
          withBackground
            ? 'bg-gradient-to-br from-[#062E2E] via-[#0A4D4E] to-[#042424] p-2 border border-teal-700/40 shadow-sm'
            : ''
        } ${className}`}
      >
        {EmblemSVG}
      </div>
    );
  }

  if (variant === 'wordmark') {
    return (
      <div className={`flex flex-col ${className}`}>
        <span
          className={`font-black text-slate-900 dark:text-white transition-colors ${textSizes[size]}`}
          style={{ letterSpacing: '0.18em' }}
        >
          AMPLOFY
        </span>
        {showSubtitle && (
          <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 tracking-wider uppercase">
            {subtitle}
          </span>
        )}
      </div>
    );
  }

  // Full lockup
  return (
    <div className={`inline-flex items-center gap-3 group select-none ${className}`}>
      <div
        className={`relative flex items-center justify-center rounded-xl transition-all duration-300 shadow-sm group-hover:shadow-gold ${
          withBackground
            ? 'bg-gradient-to-br from-[#073636] via-[#0F5A57] to-[#052626] p-1.5 border border-teal-600/40 dark:border-teal-500/40'
            : 'bg-gradient-to-br from-[#0A4D4E] to-[#042F2E] p-1.5 rounded-xl border border-teal-700/40'
        }`}
      >
        {EmblemSVG}
      </div>

      <div className="flex flex-col justify-center">
        <div className="flex items-center gap-2">
          <span
            className={`font-black tracking-[0.2em] text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors leading-none ${
              size === 'xs' ? 'text-sm' : size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : size === 'xl' ? 'text-3xl' : 'text-lg'
            }`}
          >
            AMPLOFY
          </span>
        </div>
        {showSubtitle && (
          <span className="text-[10px] font-bold text-teal-700 dark:text-teal-400 tracking-widest uppercase mt-0.5">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
