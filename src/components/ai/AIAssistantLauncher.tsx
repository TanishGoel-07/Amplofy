// ========================================================
// FLOATING AI ASSISTANT LAUNCHER
// Luxury brand trigger with orbital sparkles, ambient beacon,
// and keyboard shortcut support
// ========================================================

import { useEffect, useState } from 'react';
import { Sparkles, MessageSquare, Bot } from 'lucide-react';
import { useAI } from '@/context/AIContext';

export default function AIAssistantLauncher() {
  const { isOpen, setIsOpen, messages } = useAI();
  const [hasInteracted, setHasInteracted] = useState(false);

  // Global keyboard shortcut: Ctrl+/ or Cmd+/ to toggle assistant
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setIsOpen]);

  if (isOpen) return null;

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 group">
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setHasInteracted(true);
        }}
        className="relative flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-[#0E1420] via-teal-950 to-[#0E1420] text-white border border-teal-500/40 shadow-xl shadow-teal-500/10 hover:shadow-2xl hover:shadow-teal-500/25 hover:border-teal-400 active:scale-95 transition-all duration-300 cursor-pointer"
        aria-label="Open Amplofy AI Copilot"
      >
        {/* Ambient Ring Glow */}
        <span className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-teal-500 to-amber-500 opacity-30 group-hover:opacity-75 blur-xs transition-opacity duration-300 animate-pulse" />

        {/* Brand Icon Core */}
        <div className="relative flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-tr from-[#0F766E] to-teal-400 text-white shadow-inner">
          <Sparkles className="w-4 h-4 text-amber-300 animate-spin-slow" />
        </div>

        {/* Text Pill */}
        <div className="relative text-left hidden sm:block">
          <p className="text-xs font-black tracking-tight leading-none text-white flex items-center gap-1">
            <span>Amplofy AI</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          </p>
          <p className="text-[10px] text-teal-300/80 font-medium leading-tight">
            Ask Copilot
          </p>
        </div>

        {/* Shortcut Badge */}
        <span className="relative hidden lg:inline-flex items-center text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-white/10 text-teal-200 border border-white/10">
          Ctrl + /
        </span>
      </button>
    </div>
  );
}
