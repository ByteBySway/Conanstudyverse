import { useEffect, useRef, useState } from 'react';

interface HomepageBlurLensProps {
  active: boolean;
}

export function HomepageBlurLens({ active }: HomepageBlurLensProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const rimRef = useRef<HTMLDivElement>(null);
  const [hasMoved, setHasMoved] = useState(false);

  useEffect(() => {
    if (!active) return;

    const host = hostRef.current;
    const veil = veilRef.current;
    const rim = rimRef.current;
    if (!host || !veil || !rim) return;

    const rect = host.getBoundingClientRect();
    // Default initial focus centered over the left-side 3D backpack & books
    const initX = rect.width * 0.3 || 340;
    const initY = rect.height * 0.48 || 300;

    let targetX = initX;
    let targetY = initY;
    let currentX = initX;
    let currentY = initY;
    let rafId = 0;
    let disposed = false;

    const applyPosition = (x: number, y: number) => {
      const xPx = `${x.toFixed(1)}px`;
      const yPx = `${y.toFixed(1)}px`;
      veil.style.setProperty('--lens-x', xPx);
      veil.style.setProperty('--lens-y', yPx);
      rim.style.transform = `translate3d(${xPx}, ${yPx}, 0) translate(-50%, -50%)`;
    };

    applyPosition(currentX, currentY);

    const onPointerMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      targetX = e.clientX - r.left;
      targetY = e.clientY - r.top;
      setHasMoved((prev) => (prev ? prev : true));
    };

    const tick = () => {
      if (disposed) return;
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;
      applyPosition(currentX, currentY);
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [active]);

  if (!active) return null;

  const maskGradient =
    'radial-gradient(circle 140px at var(--lens-x, 30%) var(--lens-y, 48%), transparent 0%, transparent 54%, rgba(0, 0, 0, 0.54) 78%, #000000 100%)';

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {/* Subtle first-homepage obsidian blur veil with smaller circular clear cutout */}
      <div
        ref={veilRef}
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          backgroundColor: 'rgba(5, 7, 13, 0.24)',
          backdropFilter: 'blur(4.5px)',
          WebkitBackdropFilter: 'blur(4.5px)',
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
}
