// ========================================================
// AI MESSAGE LIST & INTERACTIVE STREAMING FEED
// Auto-scroll controller with user scroll detection,
// markdown message rendering, prompt pills, and action chips
// ========================================================

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  ArrowDown,
  User,
  ShieldCheck,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { useAI } from '@/context/AIContext';
import { useApp } from '@/context/AppContext';
import AIMarkdownRenderer from './AIMarkdownRenderer';
import ThreeAIOrb from './ThreeAIOrb';
import type { ClientChatMessage } from '@/services/aiService';

export default function AIMessageList() {
  const navigate = useNavigate();
  const {
    messages,
    isStreaming,
    suggestedPrompts,
    sendMessage,
    regenerateLastResponse,
  } = useAI();
  const { currentUser } = useApp();

  const scrollRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Auto-scroll logic: only auto-scroll if user is near bottom
  const isNearBottomRef = useRef(true);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distanceToBottom < 80;
    isNearBottomRef.current = isNear;
    setShowScrollBottom(!isNear);
  };

  useEffect(() => {
    if (isNearBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: isStreaming ? 'auto' : 'smooth',
      });
    }
  }, [messages, isStreaming]);

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
      isNearBottomRef.current = true;
      setShowScrollBottom(false);
    }
  };

  const handleCopyMessage = (msgId: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // If only 1 welcome message or no messages, show interactive welcome screen
  const isInitialState = messages.length <= 1 && (!messages[0] || messages[0].role === 'assistant');

  return (
    <div className="relative flex-1 flex flex-col h-full min-h-0 overflow-hidden">
      {/* Scrollable Container with Lenis isolation */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        data-lenis-prevent
        className="flex-1 overflow-y-auto px-4 py-6 space-y-6 scroll-smooth"
      >
        {isInitialState && (
          <div className="max-w-lg mx-auto text-center space-y-5 pt-4 pb-6">
            {/* 3D Interactive Orb */}
            <div className="flex justify-center">
              <ThreeAIOrb state={isStreaming ? 'streaming' : 'idle'} size="lg" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Amplofy Campus Copilot</span>
              </div>
              <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                How can I assist your campus venture?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                Ask about finding student talent, 0% platform fee, Razorpay escrow protection, or exploring college startups.
              </p>
            </div>

            {/* Quick Suggested Prompt Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left pt-2">
              {(suggestedPrompts.length > 0
                ? suggestedPrompts.flatMap((c) => c.prompts).slice(0, 4)
                : [
                    'I am using Amplofy for the first time. Guide me.',
                    'How do I log in and access my dashboard?',
                    'How does the 0% platform fee work?',
                    'How does Razorpay milestone escrow protect my payment?',
                  ]
              ).map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="p-3 text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0E1420] hover:bg-teal-50/50 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl text-left transition-all hover:border-teal-400 dark:hover:border-teal-600 shadow-2xs group cursor-pointer"
                >
                  <p className="font-medium group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                    {prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Message Feed */}
        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const isLast = idx === messages.length - 1;

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                  isUser
                    ? 'bg-gradient-to-tr from-[#0F766E] to-teal-500 text-white'
                    : 'bg-[#0E1420] text-amber-400 border border-amber-500/30'
                }`}
              >
                {isUser ? (
                  currentUser?.avatar ? (
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      className="w-full h-full object-cover rounded-xl"
                    />
                  ) : (
                    <User className="w-4 h-4" />
                  )
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
                )}
              </div>

              {/* Message Bubble & Details */}
              <div className={`space-y-1.5 max-w-[85%] sm:max-w-[78%] ${isUser ? 'items-end' : 'items-start'}`}>
                {/* Name / Role Header */}
                <div className={`flex items-center gap-1.5 text-[11px] text-slate-400 ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {isUser ? currentUser?.name || 'You' : 'Amplofy AI'}
                  </span>
                  {!isUser && (
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 border border-teal-300/40">
                      Verified Model
                    </span>
                  )}
                </div>

                {/* Bubble Container */}
                <div
                  className={`p-4 rounded-2xl shadow-sm text-xs sm:text-sm leading-relaxed transition-all ${
                    isUser
                      ? 'bg-gradient-to-r from-[#0F766E] to-teal-700 text-white rounded-tr-xs'
                      : 'bg-white dark:bg-[#0E1420] text-slate-900 dark:text-slate-100 border border-slate-200/90 dark:border-slate-800 rounded-tl-xs shadow-xs'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div className="space-y-2">
                      <AIMarkdownRenderer content={msg.content} />

                      {/* Streaming cursor */}
                      {isStreaming && isLast && !msg.content && (
                        <div className="flex items-center gap-1.5 py-1 text-xs text-teal-500 font-medium animate-pulse">
                          <span className="w-2 h-2 rounded-full bg-teal-500" />
                          <span>Generating verified response...</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Sources Badges */}
                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="flex items-center gap-1 text-slate-400 font-medium mr-1">
                        <BookOpen className="w-3 h-3 text-teal-500" />
                        <span>Sources:</span>
                      </span>
                      {msg.sources.map((src, sIdx) => (
                        <button
                          key={sIdx}
                          type="button"
                          onClick={() => src.url && navigate(src.url)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Contextual Action Pills */}
                  {!isUser && msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {msg.suggestedActions.map((action, aIdx) => (
                        <button
                          key={aIdx}
                          type="button"
                          onClick={() => {
                            if (action.url) navigate(action.url);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 transition-all cursor-pointer"
                        >
                          <span>{action.label}</span>
                          <span>→</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Assistant Message Actions (Copy, Regenerate) */}
                {!isUser && !isStreaming && msg.content && (
                  <div className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-400">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg.id, msg.content)}
                      className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                      title="Copy response"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span className="text-emerald-500">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    {isLast && (
                      <button
                        type="button"
                        onClick={regenerateLastResponse}
                        className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        title="Regenerate response"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Regenerate</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-3 right-5 p-2 rounded-full bg-white dark:bg-[#0E1420] text-slate-700 dark:text-slate-200 shadow-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all active:scale-95 cursor-pointer z-10"
          title="Scroll to bottom"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
