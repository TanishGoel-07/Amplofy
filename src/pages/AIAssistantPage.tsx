// ========================================================
// DEDICATED FULL-SCREEN AI ASSISTANT WORKSPACE
// Route: /assistant & /chat
// Multi-column productivity studio with prompt library & knowledge cards
// ========================================================

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  ShieldCheck,
  CreditCard,
  Briefcase,
  Users,
  Compass,
  Zap,
  Info,
} from 'lucide-react';
import { useAI } from '@/context/AIContext';
import AIMessageList from '@/components/ai/AIMessageList';
import AIMessageInput from '@/components/ai/AIMessageInput';
import ConversationHistorySidebar from '@/components/ai/ConversationHistorySidebar';
import ThreeAIOrb from '@/components/ai/ThreeAIOrb';

export default function AIAssistantPage() {
  const { isStreaming, healthStatus, sendMessage } = useAI();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const knowledgeCards = [
    {
      title: 'First-Time User Guide',
      desc: 'Step-by-step walkthrough to get started hiring or offering campus services.',
      icon: Sparkles,
      action: 'Start platform tour',
      query: 'I am using Amplofy for the first time. Guide me.',
    },
    {
      title: 'Login & Account Access',
      desc: 'Step-by-step sign-in help, password recovery, and account navigation.',
      icon: Compass,
      action: 'How to log in',
      query: 'How do I log in and access my dashboard?',
    },
    {
      title: '0% Platform Fee',
      desc: 'Collegiate freelancers and founders keep 100% of their earnings.',
      icon: Zap,
      action: 'Learn about 0% fee',
      query: 'Explain the 0% platform fee policy on Amplofy.',
    },
    {
      title: 'Razorpay Escrow',
      desc: 'Funds are held securely until client verifies milestone deliverables.',
      icon: CreditCard,
      action: 'How escrow works',
      query: 'How does Razorpay milestone escrow protect my payment?',
    },
    {
      title: 'Student Verification',
      desc: 'Get the verified campus badge with your university ID or .edu email.',
      icon: ShieldCheck,
      action: 'Verify student ID',
      query: 'How do I verify my college email and get the Verified badge?',
    },
    {
      title: 'Looking For Collabs',
      desc: 'Find technical co-founders, UI designers, and interns for campus startups.',
      icon: Users,
      action: 'Explore collabs',
      query: 'How do I find a co-founder on Looking For?',
    },
  ];

  return (
    <div className="w-full h-[calc(100vh-4rem)] flex flex-col bg-slate-50 dark:bg-[#070B12] overflow-hidden">
      {/* Top Workspace Header */}
      <div className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] px-4 lg:px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <ThreeAIOrb state={isStreaming ? 'streaming' : 'idle'} size="sm" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight">
                Amplofy AI Workspace
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/80 text-[#0F766E] dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>Verified Copilot</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
              Intelligent campus guidance &amp; verified startup marketplace navigator
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 hidden md:inline">
            Active Provider:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {healthStatus?.provider === 'gemini'
                ? 'Gemini 1.5 Flash'
                : healthStatus?.provider === 'openai'
                ? 'OpenAI GPT-4o'
                : 'Amplofy Knowledge Engine'}
            </strong>
          </span>
          <Link
            to="/services"
            className="px-3 py-1.5 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Services
          </Link>
          <Link
            to="/startups"
            className="px-3 py-1.5 rounded-xl font-bold text-xs bg-[#0F766E] text-white hover:bg-teal-700 transition-colors"
          >
            Startups
          </Link>
        </div>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Chat History Sidebar (Desktop) */}
        <div className="hidden md:block w-72 shrink-0 h-full border-r border-slate-200 dark:border-slate-800">
          <ConversationHistorySidebar />
        </div>

        {/* Center: Message Feed + Input */}
        <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#070B12]">
          <AIMessageList />
          <AIMessageInput />
        </div>

        {/* Right: Knowledge Cards & Fast Actions (Wide Screens) */}
        <div
          className="hidden xl:flex flex-col w-80 shrink-0 h-full border-l border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0A0F18] p-4 overflow-y-auto space-y-4"
          data-lenis-prevent
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            <Info className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Marketplace Knowledge</span>
          </div>

          <div className="space-y-3">
            {knowledgeCards.map((card, i) => (
              <div
                key={i}
                className="p-3.5 rounded-2xl bg-white dark:bg-[#0E1420] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2 hover:border-teal-400 transition-all"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
                    <card.icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {card.title}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {card.desc}
                </p>
                <button
                  type="button"
                  onClick={() => sendMessage(card.query)}
                  className="text-xs font-bold text-[#0F766E] dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer pt-1"
                >
                  <span>{card.action}</span>
                  <span>→</span>
                </button>
              </div>
            ))}
          </div>

          {/* Quick Platform Links */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-teal-500/10 via-amber-500/5 to-transparent border border-teal-500/20 text-xs space-y-2">
            <p className="font-bold text-slate-900 dark:text-white">Campus Direct Links</p>
            <div className="flex flex-col gap-1.5 text-slate-600 dark:text-slate-300">
              <Link to="/sell" className="hover:text-teal-600 dark:hover:text-teal-400 font-medium">
                • Post a Service (/sell)
              </Link>
              <Link to="/looking-for" className="hover:text-teal-600 dark:hover:text-teal-400 font-medium">
                • Collaboration Hub (/looking-for)
              </Link>
              <Link to="/verify" className="hover:text-teal-600 dark:hover:text-teal-400 font-medium">
                • Student Verification (/verify)
              </Link>
              <Link to="/orders" className="hover:text-teal-600 dark:hover:text-teal-400 font-medium">
                • Orders &amp; Escrow (/orders)
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
