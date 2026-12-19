import { type ReactNode } from 'react';
import Navbar from './Navbar';
import BottomNav from './BottomNav';
import Footer from './Footer';
import CustomCursor from './CustomCursor';
import SmoothScroll from './SmoothScroll';
import AIAssistantLauncher from './ai/AIAssistantLauncher';
import AIChatDrawer from './ai/AIChatDrawer';

interface LayoutProps {
  children: ReactNode;
  showFooter?: boolean;
  fullHeight?: boolean;
}

export default function Layout({ children, showFooter = true, fullHeight = false }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#070B12] text-slate-900 dark:text-slate-100 overflow-x-clip w-full max-w-full transition-colors duration-200 selection:bg-[#0F766E] selection:text-white">
      <SmoothScroll />
      <CustomCursor />
      <Navbar />
      <main className={`flex-1 ${fullHeight ? '' : 'pb-20 md:pb-0'}`}>{children}</main>
      <AIAssistantLauncher />
      <AIChatDrawer />
      {showFooter && <Footer />}
      <BottomNav />
    </div>
  );
}
