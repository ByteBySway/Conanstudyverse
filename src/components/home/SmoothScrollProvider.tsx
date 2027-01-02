import { useEffect, type ReactNode } from 'react';
import Lenis from 'lenis';
import { detectLowEndDevice } from '../../lib/devicePerf';

interface SmoothScrollProviderProps {
  enabled: boolean;
  children: ReactNode;
}

/**
 * Keeps native 60Hz GPU-compositor scrolling on phones, touchscreens, and low-end
 * hardware for zero lag and instant startup. On capable desktop mice, uses crisp,
 * responsive Lenis wheel smoothing that sleeps cleanly when idle.
 */
export function SmoothScrollProvider({ enabled, children }: SmoothScrollProviderProps) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
    if (prefersReduced || isCoarsePointer || detectLowEndDevice()) return;

    const lenis = new Lenis({
      lerp: 0.16,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 1.0,
      touchMultiplier: 1,
      anchors: true,
    });

    let rafId = 0;
    let idleTicks = 0;
    let running = false;

    const stopRaf = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      running = false;
    };

    const raf = (time: number) => {
      lenis.raf(time);
      if (Math.abs(lenis.velocity) < 0.02) {
        idleTicks += 1;
        if (idleTicks > 18) {
          stopRaf();
          return;
        }
      } else {
        idleTicks = 0;
      }
      rafId = window.requestAnimationFrame(raf);
    };

    const startRaf = () => {
      idleTicks = 0;
      if (running) return;
      running = true;
      rafId = window.requestAnimationFrame(raf);
    };

    const onWheelOrKey = () => startRaf();
    window.addEventListener('wheel', onWheelOrKey, { passive: true });
    window.addEventListener('keydown', onWheelOrKey, { passive: true });
    window.addEventListener('resize', onWheelOrKey, { passive: true });
    lenis.on('scroll', startRaf);

    return () => {
      stopRaf();
      window.removeEventListener('wheel', onWheelOrKey);
      window.removeEventListener('keydown', onWheelOrKey);
      window.removeEventListener('resize', onWheelOrKey);
      lenis.destroy();
    };
  }, [enabled]);

  return <>{children}</>;
}
