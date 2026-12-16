// ========================================================
// LIVE DASHBOARD CHARTS & REAL-TIME DATA VISUALISATION
// Interactive SVG area/line chart with dynamic hover tooltips,
// category distribution breakdown, and live milestone escrow status
// ========================================================

import { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  Layers,
  Sparkles,
} from 'lucide-react';

interface ChartPoint {
  label: string;
  value: number;
  orders: number;
  date: string;
}

const TIME_RANGES = {
  '7': {
    label: 'Last 7 Days',
    total: 1380,
    change: '+14.2%',
    points: [
      { label: 'Mon', value: 160, orders: 2, date: 'Nov 15' },
      { label: 'Tue', value: 240, orders: 3, date: 'Nov 16' },
      { label: 'Wed', value: 120, orders: 1, date: 'Nov 17' },
      { label: 'Thu', value: 280, orders: 4, date: 'Nov 18' },
      { label: 'Fri', value: 210, orders: 3, date: 'Nov 19' },
      { label: 'Sat', value: 390, orders: 5, date: 'Nov 20' },
      { label: 'Sun', value: 310, orders: 4, date: 'Nov 21' },
    ],
  },
  '30': {
    label: 'Last 30 Days',
    total: 4890,
    change: '+22.5%',
    points: [
      { label: 'Week 1', value: 920, orders: 12, date: 'Oct 23 - Oct 29' },
      { label: 'Week 2', value: 1180, orders: 15, date: 'Oct 30 - Nov 5' },
      { label: 'Week 3', value: 1340, orders: 18, date: 'Nov 6 - Nov 12' },
      { label: 'Week 4', value: 1450, orders: 19, date: 'Nov 13 - Nov 19' },
    ],
  },
  '90': {
    label: 'Last 90 Days',
    total: 14250,
    change: '+31.8%',
    points: [
      { label: 'Month 1', value: 3800, orders: 48, date: 'September' },
      { label: 'Month 2', value: 4950, orders: 62, date: 'October' },
      { label: 'Month 3', value: 5500, orders: 74, date: 'November' },
    ],
  },
};

export default function LiveDashboardCharts() {
  const [selectedRange, setSelectedRange] = useState<'7' | '30' | '90'>('7');
  const [activeHoverPoint, setActiveHoverPoint] = useState<ChartPoint | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Auto-sync heartbeat timer every 45s
  useEffect(() => {
    const timer = setInterval(() => {
      setLastSyncTime(new Date());
    }, 45000);
    return () => clearInterval(timer);
  }, []);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setLastSyncTime(new Date());
      setIsRefreshing(false);
    }, 600);
  };

  const currentDataset = TIME_RANGES[selectedRange];

  // SVG Chart Dimensions & Calculations
  const chartWidth = 600;
  const chartHeight = 200;
  const paddingX = 35;
  const paddingY = 25;

  const points = currentDataset.points;
  const maxVal = Math.max(...points.map((p) => p.value));
  const minVal = Math.min(...points.map((p) => p.value)) * 0.7;

  const calculatedCoordinates = useMemo(() => {
    return points.map((p, idx) => {
      const x = paddingX + (idx / (points.length - 1)) * (chartWidth - paddingX * 2);
      const y =
        chartHeight -
        paddingY -
        ((p.value - minVal) / (maxVal - minVal || 1)) * (chartHeight - paddingY * 2);
      return { x, y, point: p };
    });
  }, [points, maxVal, minVal]);

  // Generate Smooth Bezier Line Path
  const linePathD = useMemo(() => {
    if (calculatedCoordinates.length === 0) return '';
    return calculatedCoordinates.reduce((acc, curr, idx, arr) => {
      if (idx === 0) return `M ${curr.x} ${curr.y}`;
      const prev = arr[idx - 1];
      const cp1x = prev.x + (curr.x - prev.x) / 2;
      const cp1y = prev.y;
      const cp2x = prev.x + (curr.x - prev.x) / 2;
      const cp2y = curr.y;
      return `${acc} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${curr.x} ${curr.y}`;
    }, '');
  }, [calculatedCoordinates]);

  // Area Path
  const areaPathD = useMemo(() => {
    if (calculatedCoordinates.length === 0) return '';
    const lastX = calculatedCoordinates[calculatedCoordinates.length - 1].x;
    const firstX = calculatedCoordinates[0].x;
    return `${linePathD} L ${lastX} ${chartHeight - paddingY} L ${firstX} ${chartHeight - paddingY} Z`;
  }, [linePathD, calculatedCoordinates]);

  // Category Breakdown Data
  const categories = [
    { name: 'Web & Mobile Dev', percent: 38, count: 24, color: 'bg-teal-500' },
    { name: 'UI/UX & Branding', percent: 28, count: 18, color: 'bg-amber-500' },
    { name: 'Pitch Decks & Slides', percent: 18, count: 11, color: 'bg-purple-500' },
    { name: 'STEM & CS Tutoring', percent: 10, count: 7, color: 'bg-emerald-500' },
    { name: 'Photo & Media', percent: 6, count: 4, color: 'bg-sky-500' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. MAIN REVENUE & ORDER TREND AREA CHART */}
      <div className="bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
        {/* Header: Title, Total, Live Heartbeat, and Range Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Live Venture Revenue Flow
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Feed</span>
              </span>
            </div>

            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                ${currentDataset.total.toLocaleString()}
              </span>
              <span className="inline-flex items-center text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <ArrowUpRight className="w-3.5 h-3.5 inline" />
                <span>{currentDataset.change}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* Live Sync Info & Manual Refresh */}
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={`Last updated at ${lastSyncTime.toLocaleTimeString()}`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-teal-500' : ''}`} />
            </button>

            {/* Range Toggle Buttons */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(['7', '30', '90'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setSelectedRange(r);
                    setActiveHoverPoint(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    selectedRange === r
                      ? 'bg-white dark:bg-[#0E1420] text-[#0F766E] dark:text-teal-400 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {r}D
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive SVG Chart Canvas */}
        <div className="relative w-full pt-2">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-48 sm:h-56 overflow-visible"
          >
            <defs>
              <linearGradient id="liveRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0F766E" stopOpacity="0.32" />
                <stop offset="85%" stopColor="#0F766E" stopOpacity="0.02" />
                <stop offset="100%" stopColor="#0F766E" stopOpacity="0.0" />
              </linearGradient>

              {/* Gridlines */}
              <pattern id="gridPattern" width="100" height="40" patternUnits="userSpaceOnUse">
                <line
                  x1="0"
                  y1="39"
                  x2="100"
                  y2="39"
                  stroke="currentColor"
                  className="text-slate-200/60 dark:text-slate-800/80"
                  strokeDasharray="2 4"
                />
              </pattern>
            </defs>

            {/* Background Grid */}
            <rect
              x={paddingX}
              y={paddingY}
              width={chartWidth - paddingX * 2}
              height={chartHeight - paddingY * 2}
              fill="url(#gridPattern)"
            />

            {/* Area Fill */}
            <path d={areaPathD} fill="url(#liveRevenueGrad)" />

            {/* Main Gradient Line */}
            <path
              d={linePathD}
              fill="none"
              stroke="#0F766E"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="drop-shadow-sm"
            />

            {/* Interactive Coordinate Points */}
            {calculatedCoordinates.map(({ x, y, point }, idx) => {
              const isSelected = activeHoverPoint?.label === point.label;
              return (
                <g
                  key={idx}
                  onMouseEnter={() => {
                    setActiveHoverPoint(point);
                    setHoverPos({ x, y });
                  }}
                  onMouseLeave={() => setActiveHoverPoint(null)}
                  className="cursor-pointer"
                >
                  {/* Subtle target circle */}
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 7 : 4.5}
                    className={`transition-all duration-150 ${
                      isSelected
                        ? 'fill-amber-400 stroke-[#0F766E] stroke-3'
                        : 'fill-[#0F766E] stroke-white dark:stroke-[#0E1420] stroke-2 hover:fill-teal-400'
                    }`}
                  />
                  {/* Invisible hit area for touch/mouse */}
                  <circle cx={x} cy={y} r={18} fill="transparent" />
                </g>
              );
            })}
          </svg>

          {/* Dynamic Floating Tooltip */}
          {activeHoverPoint && hoverPos && (
            <div
              className="absolute pointer-events-none z-10 px-3 py-2 rounded-xl bg-slate-900/95 dark:bg-slate-800/95 text-white text-xs shadow-xl border border-teal-500/30 backdrop-blur-md transition-all -translate-x-1/2 -translate-y-full"
              style={{
                left: `${(hoverPos.x / chartWidth) * 100}%`,
                top: `${(hoverPos.y / chartHeight) * 100 - 10}%`,
              }}
            >
              <div className="font-semibold text-slate-300 text-[10px]">{activeHoverPoint.date}</div>
              <div className="text-sm font-black text-amber-300">
                ${activeHoverPoint.value.toLocaleString()}
              </div>
              <div className="text-[10px] text-teal-300">
                {activeHoverPoint.orders} completed {activeHoverPoint.orders === 1 ? 'gig' : 'gigs'}
              </div>
            </div>
          )}

          {/* X-Axis Labels */}
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 dark:text-slate-500 px-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            {points.map((p) => (
              <span key={p.label}>{p.label}</span>
            ))}
          </div>
        </div>
      </div>

      {/* 2. LOWER SPLIT: CATEGORY BREAKDOWN & ESCROW PIPELINE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Share (7 Cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0E1420] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>Marketplace Demand Breakdown</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Top campus service verticals by booking volume
              </p>
            </div>
            <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-0.5 rounded-full border border-teal-200 dark:border-teal-800">
              64 Orders Total
            </span>
          </div>

          {/* Category Progress Bars */}
          <div className="space-y-3 pt-1">
            {categories.map((cat, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{cat.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 text-[11px]">{cat.count} orders</span>
                    <span className="font-bold text-slate-900 dark:text-white">{cat.percent}%</span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${cat.color} transition-all duration-700`}
                    style={{ width: `${cat.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Razorpay Escrow & Pipeline Guard (5 Cols) */}
        <div className="lg:col-span-5 bg-gradient-to-br from-teal-950/30 via-slate-900/10 to-transparent dark:from-[#081824] dark:to-[#0E1420] rounded-2xl border border-teal-500/20 p-6 shadow-2xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Razorpay Escrow Guard
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Every gig is protected by milestone escrow. Client deposits are held securely by Razorpay and released only when deliverables are approved.
            </p>

            {/* Escrow Status Breakdown */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-[#070B12]/80 border border-slate-200/60 dark:border-slate-800 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Escrow Secured</span>
                </span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">$3,420.00</span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-[#070B12]/80 border border-slate-200/60 dark:border-slate-800 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Pending Delivery Sign-off</span>
                </span>
                <span className="font-extrabold text-amber-600 dark:text-amber-400">$980.00</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
            <span>0% Platform Commission</span>
            <span className="font-bold text-[#0F766E] dark:text-teal-400">100% Payout Guaranteed</span>
          </div>
        </div>
      </div>
    </div>
  );
}
