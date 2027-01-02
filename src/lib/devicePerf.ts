import { useEffect, useState } from 'react';

let cachedLowEnd: boolean | null = null;

/**
 * Lightweight hardware capability check used purely to choose optimal GPU
 * rendering budgets (e.g. WebGL sphere segments, pixel ratio, texture anisotropy)
 * while keeping EVERY feature and EVERY motion active at 60fps on all devices.
 *
 * Only explicit OS `prefers-reduced-motion: reduce` disables animations.
 */
export function detectLowEndDevice(): boolean {
  if (cachedLowEnd !== null) return cachedLowEnd;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };

  const lowCores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const lowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const saveData = Boolean(nav.connection?.saveData);
  const slowNet =
    nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g';

  cachedLowEnd = lowCores || lowMemory || saveData || slowNet;
  return cachedLowEnd;
}

export function useJourneyMotionPrefs(): {
  reducedMotion: boolean;
  lowEndDevice: boolean;
  /** True strictly when user explicitly requests reduced motion in OS settings. */
  liteEffects: boolean;
} {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lowEndDevice] = useState<boolean>(() => detectLowEndDevice());

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return {
    reducedMotion,
    lowEndDevice,
    // Keep ALL signature motions identical on low-end devices using GPU-only transforms/opacity.
    liteEffects: reducedMotion,
  };
}
