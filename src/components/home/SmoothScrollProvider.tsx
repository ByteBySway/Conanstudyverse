import { useEffect, type ReactNode } from 'react';
import Lenis from 'lenis';

interface SmoothScrollProviderProps {
  enabled: boolean;
  children: ReactNode;
}

/**
 * Provides butter-smooth desktop wheel scrolling via Lenis while leaving native
 * mobile touchscreen momentum scrolling untouched for zero lag on phones.
 */
export function SmoothScrollProvider({ enabled, children }: SmoothScrollProviderProps) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
    if (prefersReduced || isCoarsePointer) return;

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 0.95,
      touchMultiplier: 1,
      anchors: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [enabled]);

  return <>{children}</>;
}
