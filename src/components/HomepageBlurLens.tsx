import { memo, useEffect, useRef, useState } from 'react';

interface HomepageBlurLensProps {
  active: boolean;
}

export const HomepageBlurLens = memo(function HomepageBlurLens({ active }: HomepageBlurLensProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const rimRef = useRef<HTMLDivElement>(null);
  const [hasMoved, setHasMoved] = useState(false);
  const [desktopLensAllowed, setDesktopLensAllowed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const fineQuery = window.matchMedia('(pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const desktopQuery = window.matchMedia('(min-width: 768px)');

    const syncCapability = () => {
      setDesktopLensAllowed(fineQuery.matches && desktopQuery.matches && !motionQuery.matches);
    };
    syncCapability();

    fineQuery.addEventListener('change', syncCapability);
    motionQuery.addEventListener('change', syncCapability);
    desktopQuery.addEventListener('change', syncCapability);
    return () => {
      fineQuery.removeEventListener('change', syncCapability);
      motionQuery.removeEventListener('change', syncCapability);
      desktopQuery.removeEventListener('change', syncCapability);
    };
  }, []);

  const enabled = active && desktopLensAllowed;

  useEffect(() => {
    if (!enabled) return;

    const host = hostRef.current;
    const veil = veilRef.current;
    const rim = rimRef.current;
    if (!host || !veil || !rim) return;

    let cachedRect = host.getBoundingClientRect();
    // Default initial focus centered over the left-side 3D backpack & books
    const initX = cachedRect.width * 0.3 || 340;
    const initY = cachedRect.height * 0.48 || 300;

    let targetX = initX;
    let targetY = initY;
    let currentX = initX;
    let currentY = initY;
    let rafId = 0;
    let disposed = false;

    const updateRect = () => {
      cachedRect = host.getBoundingClientRect();
    };

    const applyPosition = (x: number, y: number) => {
      const xPx = `${x.toFixed(1)}px`;
      const yPx = `${y.toFixed(1)}px`;
      veil.style.setProperty('--lens-x', xPx);
      veil.style.setProperty('--lens-y', yPx);
      rim.style.transform = `translate3d(${xPx}, ${yPx}, 0) translate(-50%, -50%)`;
    };

    applyPosition(currentX, currentY);

    const tick = () => {
      if (disposed) {
        rafId = 0;
        return;
      }
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        currentX = targetX;
        currentY = targetY;
        applyPosition(currentX, currentY);
        rafId = 0;
        return;
      }
      currentX += dx * 0.18;
      currentY += dy * 0.18;
      applyPosition(currentX, currentY);
      rafId = window.requestAnimationFrame(tick);
    };

    const scheduleTick = () => {
      if (!rafId && !disposed) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = e.clientX - cachedRect.left;
      targetY = e.clientY - cachedRect.top;
      setHasMoved((prev) => (prev ? prev : true));
      scheduleTick();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', updateRect, { passive: true });
    window.addEventListener('scroll', updateRect, { passive: true });

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect);
    };
  }, [enabled]);

  if (!enabled) return null;

  const maskGradient =
    'radial-gradient(circle 140px at var(--lens-x, 30%) var(--lens-y, 48%), transparent 0%, transparent 54%, rgba(0, 0, 0, 0.54) 78%, #000000 100%)';

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {/* Obsidian spotlight scrim (avoids full-frame backdropFilter readbacks over active WebGL canvas) */}
      <div
        ref={veilRef}
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          backgroundColor: 'rgba(5, 7, 13, 0.34)',
          maskImage: maskGradient,
          WebkitMaskImage: maskGradient,
        }}
      />

      {/* Compact champagne-gold lens halo marking the crystal-clear circular area */}
      <div
        ref={rimRef}
        className="absolute left-0 top-0 h-[184px] w-[184px] rounded-full border transition-opacity duration-300"
        style={{
          borderColor: hasMoved ? 'rgba(229, 193, 88, 0.36)' : 'rgba(229, 193, 88, 0.22)',
          boxShadow:
            '0 0 32px rgba(229, 193, 88, 0.12), inset 0 0 28px rgba(229, 193, 88, 0.06)',
        }}
      />
    </div>
  );
});
