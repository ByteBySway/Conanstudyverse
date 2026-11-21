import React, { memo, useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

interface SpotlightCardProps {
  spotlightColor?: string;
  tiltStrength?: number;
  cursorIntent?: 'card' | 'open-book' | 'flip-page' | 'watch' | 'pointer';
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}

export const SpotlightCard = memo(function SpotlightCard({
  spotlightColor = 'rgba(229, 193, 88, 0.16)',
  tiltStrength = 5,
  cursorIntent = 'card',
  className = '',
  children,
  onClick,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const finePointerRef = useRef(false);
  const moveRafRef = useRef(0);
  const pendingCoordsRef = useRef<{ x: number; y: number } | null>(null);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 22 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 22 });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    finePointerRef.current =
      window.matchMedia('(pointer: fine)').matches &&
      window.matchMedia('(min-width: 768px)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => {
      if (moveRafRef.current) {
        window.cancelAnimationFrame(moveRafRef.current);
      }
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!finePointerRef.current) return;
    pendingCoordsRef.current = { x: e.clientX, y: e.clientY };
    if (moveRafRef.current) return;

    moveRafRef.current = window.requestAnimationFrame(() => {
      moveRafRef.current = 0;
      const el = cardRef.current;
      const coords = pendingCoordsRef.current;
      if (!el || !coords) return;

      const rect = el.getBoundingClientRect();
      const x = coords.x - rect.left;
      const y = coords.y - rect.top;

      el.style.setProperty('--spot-x', `${x}px`);
      el.style.setProperty('--spot-y', `${y}px`);

      if (tiltStrength > 0 && rect.width > 0 && rect.height > 0) {
        const px = (x / rect.width - 0.5) * 2;
        const py = (y / rect.height - 0.5) * 2;
        rawRotateY.set(px * tiltStrength);
        rawRotateX.set(-py * tiltStrength);
      }
    });
  };

  const handleMouseLeave = () => {
    if (!finePointerRef.current) return;
    if (moveRafRef.current) {
      window.cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = 0;
    }
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      data-cursor={cursorIntent}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        '--spot-color': spotlightColor,
        rotateX,
        rotateY,
        transformPerspective: 1000,
      } as React.CSSProperties}
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-[#0a0d16] transition-colors duration-200 hover:border-[#e5c158]/45 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            'radial-gradient(460px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--spot-color), transparent 68%)',
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
});
