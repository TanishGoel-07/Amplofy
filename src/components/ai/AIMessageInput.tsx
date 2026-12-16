// ========================================================
// AI MESSAGE INPUT COMPONENT
// Auto-resizing multiline textarea, stop generation,
// keyboard shortcuts, prompt chips, and safety notice
// ========================================================

import { useState, useRef, useEffect } from 'react';
import { Send, Square, Sparkles, CornerDownLeft } from 'lucide-react';
import { useAI } from '@/context/AIContext';

interface AIMessageInputProps {
  className?: string;
}

export default function AIMessageInput({ className = '' }: AIMessageInputProps) {
  const { sendMessage, isStreaming, stopGeneration } = useAI();
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 140)}px`;
  }, [input]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isStreaming) return;
    sendMessage(input.trim());
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const quickPills = [
    { label: 'First-Time Guide', q: 'I am using Amplofy for the first time. Guide me.' },
    { label: 'How to Log In', q: 'How do I log in and access my dashboard?' },
    { label: '0% Platform Fee', q: 'How does the 0% platform fee work on Amplofy?' },
    { label: 'Razorpay Escrow', q: 'How does Razorpay milestone escrow protect my payment?' },
    { label: 'Campus Startups', q: 'Show me student startups on Amplofy.' },
    { label: 'Looking For Collabs', q: 'How do I find a co-founder on Looking For?' },
  ];

  return (
    <div className={`border-t border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#070B12]/95 backdrop-blur-md p-3 sm:p-4 space-y-2.5 ${className}`}>
      {/* Quick Topic Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs" data-lenis-prevent>
        <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex items-center gap-1 shrink-0 mr-1">
          <Sparkles className="w-2.5 h-2.5 text-amber-500" />
          <span>Suggestions:</span>
        </span>
        {quickPills.map((pill, i) => (
          <button
            key={i}
            type="button"
            disabled={isStreaming}
            onClick={() => sendMessage(pill.q)}
            className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap transition-all cursor-pointer shrink-0 disabled:opacity-50"
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Input Box Form */}
      <form onSubmit={handleSubmit} className="relative flex items-end gap-2 bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-1.5 focus-within:border-teal-500 dark:focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-500/20 transition-all">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Amplofy AI about services, startups, escrow..."
          rows={1}
          maxLength={4000}
          className="flex-1 bg-transparent border-0 outline-none resize-none px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 max-h-36 overflow-y-auto leading-relaxed"
        />

        {/* Action Button: Stop or Send */}
        <div className="flex items-center gap-1 shrink-0 pb-1 pr-1">
          {isStreaming ? (
            <button
              type="button"
              onClick={stopGeneration}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer"
              title="Stop Generation"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="p-2 rounded-xl bg-gradient-to-tr from-[#0F766E] to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white shadow-sm transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Send message (Enter)"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>

      {/* Footer Safety & Keyboard Hint */}
      <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
        <span className="truncate max-w-[80%]">
          Amplofy AI provides campus marketplace guidance. Verify milestone deliverables before payment release.
        </span>
        <span className="hidden sm:inline-flex items-center gap-1 font-mono text-slate-400">
          <span>Enter</span>
          <CornerDownLeft className="w-2.5 h-2.5" />
        </span>
      </div>
    </div>
  );
}
