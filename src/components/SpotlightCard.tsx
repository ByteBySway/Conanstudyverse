import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

interface SpotlightCardProps {
  spotlightColor?: string;
  tiltStrength?: number;
  cursorIntent?: 'card' | 'open-book' | 'flip-page' | 'watch' | 'pointer';
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}

export function SpotlightCard({
  spotlightColor = 'rgba(229, 193, 88, 0.16)',
  tiltStrength = 5,
  cursorIntent = 'card',
  className = '',
  children,
  onClick,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 22 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 22 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);

    if (tiltStrength > 0) {
      const px = (x / rect.width - 0.5) * 2;
      const py = (y / rect.height - 0.5) * 2;
      rawRotateY.set(px * tiltStrength);
      rawRotateX.set(-py * tiltStrength);
    }
  };

  const handleMouseLeave = () => {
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
}
