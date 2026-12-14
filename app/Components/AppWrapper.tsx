'use client';

import React from 'react';
import { useLoading } from '../lib/LoadingContext';
import Loader from './Loader';
import { usePathname } from 'next/navigation';
import Navbar from './Header';
import Footer from './Footer';
import ChatBot from './ChatBot';
import CustomCursor from './CustomCursor';

export default function AppWrapper({ children }: { children: React.ReactNode }) {
  const { isLoading, setIsLoading } = useLoading();
  const pathname = usePathname();

  const isAdminRoute = pathname?.startsWith('/admin');
  // Utility pages and the campaign page keep the normal system cursor (no custom cursor)
  const useNativeCursor =
    isAdminRoute ||
    !!pathname?.startsWith('/kumbh-2027') ||
    pathname === '/login' ||
    pathname === '/signup';

  // Restore the system cursor on these routes (globals.css hides it everywhere else on desktop)
  React.useEffect(() => {
    document.documentElement.classList.toggle('native-cursor', !!useNativeCursor);
    document.body.classList.toggle('native-cursor', !!useNativeCursor);
    return () => {
      document.documentElement.classList.remove('native-cursor');
      document.body.classList.remove('native-cursor');
    };
  }, [useNativeCursor]);

  // Use a 'mounted' state to avoid hydration mismatch and ensure SEO-friendly initial HTML
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  // Campaign page opens instantly, without the intro loader
  const skipLoader = !!pathname?.startsWith('/kumbh-2027');
  React.useEffect(() => {
    if (skipLoader && isLoading) setIsLoading(false);
  }, [skipLoader, isLoading, setIsLoading]);

  const isVisible = !mounted || !isLoading || skipLoader;

  return (
    <>
      {isLoading && !skipLoader && <Loader onComplete={() => setIsLoading(false)} />}
      <div
        className={`transition-opacity duration-700 ${useNativeCursor ? 'native-cursor' : ''} ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}>
        {!useNativeCursor && <CustomCursor />}
        <a
          href='#main-content'
          className='sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[10000] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-black'>
          Skip to main content
        </a>
        {!isAdminRoute && <Navbar />}
        <main id='main-content'>{children}</main>
        {!isAdminRoute && <ChatBot />}
        {!isAdminRoute && <Footer />}
      </div>
    </>
  );
}
