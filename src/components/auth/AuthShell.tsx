'use client';

import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { fetchAuthBanners } from '@/api/anilist';

export const AUTH_BACKGROUNDS = [
  '/auth-wallpapers/1.jpg',
  '/auth-wallpapers/2.jpg',
];

const FALLBACK_BG = '/auth-wallpapers/1.jpg';
const LAST_BG_STORAGE_KEY = 'kiroku_auth_last_bg';
const POOL_CACHE_KEY = 'kiroku_auth_banner_pool_v2';

function pickNonRepeating(pool: string[]): string {
  if (!pool.length) return FALLBACK_BG;
  try {
    const lastBg = sessionStorage.getItem(LAST_BG_STORAGE_KEY);
    const candidates =
      pool.length > 1 && lastBg ? pool.filter((bg) => bg !== lastBg) : pool;
    const nextBg = candidates[Math.floor(Math.random() * candidates.length)] || FALLBACK_BG;
    sessionStorage.setItem(LAST_BG_STORAGE_KEY, nextBg);
    return nextBg;
  } catch {
    return pool[0] || FALLBACK_BG;
  }
}

interface AuthShellProps {
  title: string;
  children: ReactNode;
}

export default function AuthShell({ title, children }: AuthShellProps) {
  const pathname = usePathname();
  const [pool, setPool] = useState<string[]>(AUTH_BACKGROUNDS);
  const [selectedBg, setSelectedBg] = useState<string>(FALLBACK_BG);

  // Load live anime & manga banners from AniList (cached in sessionStorage to avoid rate limits)
  useEffect(() => {
    let active = true;
    try {
      const cached = sessionStorage.getItem(POOL_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setPool(parsed);
          setSelectedBg(pickNonRepeating(parsed));
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    fetchAuthBanners()
      .then((banners) => {
        if (!active) return;
        if (banners.length > 0) {
          try {
            sessionStorage.setItem(POOL_CACHE_KEY, JSON.stringify(banners));
          } catch {
            // ignore
          }
          setPool(banners);
          setSelectedBg(pickNonRepeating(banners));
        }
      })
      .catch(() => {
        // Fallback to local AUTH_BACKGROUNDS silently
      });

    return () => {
      active = false;
    };
  }, []);

  // Pick a fresh non-repeating banner on route navigation (/login <-> /signup)
  useEffect(() => {
    setSelectedBg(pickNonRepeating(pool));
  }, [pathname, pool]);

  // Auto-cycle to a new anime/manga banner every 10 seconds
  useEffect(() => {
    if (pool.length <= 1) return;
    const interval = setInterval(() => {
      setSelectedBg(pickNonRepeating(pool));
    }, 10000);
    return () => clearInterval(interval);
  }, [pool]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full relative overflow-hidden bg-[#0B0D12] text-[#F5F5F2] flex flex-col items-center justify-center px-4 py-10">
        {/* Full-bleed Dynamic Anime/Manga Wallpaper */}
        <div aria-hidden="true" className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          <AnimatePresence mode="sync">
            <motion.div
              key={selectedBg}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1.02 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeInOut' }}
              className="absolute inset-0"
            >
              <motion.div
                animate={{ scale: [1.02, 1.05, 1.02] }}
                transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
                className="w-full h-full"
              >
                <img
                  src={selectedBg}
                  alt=""
                  onError={() => {
                    if (selectedBg !== FALLBACK_BG) {
                      setSelectedBg(FALLBACK_BG);
                    }
                  }}
                  className="w-full h-full object-cover select-none"
                />
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Light atmospheric scrim so wallpaper stays vivid while keeping text readable */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 bg-[#0B0D12]/25 pointer-events-none"
        />

        {/* Subtle Top-Left Brand Return Link */}
        <Link
          href="/"
          className="absolute top-7 left-8 z-20 text-[18px] font-bold tracking-wide text-[#F5F5F2]/90 hover:text-[#F5F5F2] no-underline uppercase transition-colors duration-150"
        >
          KIROKU
        </Link>

        {/* Translucent Glassmorphic Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="relative z-10 w-full max-w-[400px] bg-[#F5F5F2]/[0.08] backdrop-blur-sm border border-[#F5F5F2]/20 rounded-[24px] px-7 sm:px-9 py-9 shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
        >
          <h1 className="text-center text-[22px] font-bold text-[#F5F5F2] mb-7 mt-0">
            {title}
          </h1>
          {children}
        </motion.div>
      </div>
    </MotionConfig>
  );
}
