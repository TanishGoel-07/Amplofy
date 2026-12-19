// ========================================================
// AI CHAT DRAWER & FLOATING WORKSPACE
// Dockable floating panel, responsive mobile drawer,
// multi-column layout with collapsible conversation history
// ========================================================

import { useState, useEffect } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  History,
  Sparkles,
  Plus,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useAI } from '@/context/AIContext';
import AIMessageList from './AIMessageList';
import AIMessageInput from './AIMessageInput';
import ConversationHistorySidebar from './ConversationHistorySidebar';
import ThreeAIOrb from './ThreeAIOrb';

export default function AIChatDrawer() {
  const {
    isOpen,
    setIsOpen,
    isExpanded,
    setIsExpanded,
    startNewConversation,
    healthStatus,
    isStreaming,
  } = useAI();

  const [showHistory, setShowHistory] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, setIsOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 sm:inset-auto sm:bottom-6 sm:right-6 z-50 flex flex-col items-end pointer-events-none">
      {/* Mobile Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 dark:bg-black/80 backdrop-blur-xs sm:hidden pointer-events-auto transition-opacity"
        onClick={() => setIsOpen(false)}
      />

      {/* Main Chat Panel Container */}
      <div
        className={`pointer-events-auto flex flex-col bg-white dark:bg-[#070B12] border border-slate-200/90 dark:border-slate-800 shadow-2xl transition-all duration-300 overflow-hidden w-full h-[94vh] sm:h-[650px] sm:max-h-[85vh] rounded-t-3xl sm:rounded-3xl ${
          isExpanded ? 'sm:w-[840px]' : 'sm:w-[460px]'
        }`}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-teal-50/90 via-white to-amber-50/50 dark:from-[#0E1420] dark:via-[#0E1420] dark:to-[#121A2A] border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
          {/* Left: Brand Identity & Status */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative">
              <ThreeAIOrb state={isStreaming ? 'streaming' : 'idle'} size="sm" />
              <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#070B12]" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight truncate">
                  Amplofy AI
                </h2>
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[9px] font-extrabold uppercase bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0">
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>Verified</span>
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {healthStatus?.provider === 'gemini'
                  ? 'Powered by Gemini Flash 2.5'
                  : healthStatus?.provider === 'openai'
                  ? 'Powered by OpenAI GPT-4o'
                  : 'Amplofy Knowledge Engine'}
              </p>
            </div>
          </div>

          {/* Right: Controls (History, Expand, New, Close) */}
          <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
            {/* History Toggle */}
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                showHistory
                  ? 'bg-teal-100 dark:bg-teal-900/60 text-[#0F766E] dark:text-teal-300'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Chat History"
            >
              <History className="w-4 h-4" />
            </button>

            {/* New Chat */}
            <button
              type="button"
              onClick={startNewConversation}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="New Chat"
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Expand / Collapse (desktop only) */}
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-500 transition-colors cursor-pointer ml-1"
              title="Close Chat (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Area: Sidebar + Messages + Input */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          {/* History Sidebar (when toggled or in wide mode) */}
          {showHistory && (
            <div className="w-64 shrink-0 h-full z-10 animate-in slide-in-from-left duration-200">
              <ConversationHistorySidebar onSelectConversation={() => setShowHistory(false)} />
            </div>
          )}

          {/* Chat Feed & Input */}
          <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-slate-50/40 dark:bg-[#070B12]">
            <AIMessageList />
            <AIMessageInput />
          </div>
        </div>
      </div>
    </div>
  );
}
