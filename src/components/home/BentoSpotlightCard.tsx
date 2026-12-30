import { useCallback, useRef, type MouseEvent, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';

export const CONAN_EASE = [0.22, 1, 0.36, 1] as const;

interface BentoSpotlightCardProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children: ReactNode;
  className?: string;
}

/**
 * Dark-mode glassmorphic Bento card inspired by Apple and Linear.
 * Tracks pointer position via CSS custom properties directly on the DOM node
 * so radial interior + 1px border spotlight glows run at 60fps with zero re-renders.
 */
export function BentoSpotlightCard({
  children,
  className = '',
  onMouseMove,
  onMouseLeave,
  ...rest
}: BentoSpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const el = cardRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        el.style.setProperty('--my', `${e.clientY - rect.top}px`);
        el.style.setProperty('--spotlight-opacity', '1');
      }
      onMouseMove?.(e);
    },
    [onMouseMove],
  );

  const handleMouseLeave = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      const el = cardRef.current;
      if (el) {
        el.style.setProperty('--spotlight-opacity', '0');
      }
      onMouseLeave?.(e);
    },
    [onMouseLeave],
  );

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`conan-bento-spotlight relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl ${className}`}
      {...rest}
    >
      <div className="relative z-10 flex h-full w-full flex-col">{children}</div>
    </motion.div>
  );
}

interface TactileShimmerButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children: ReactNode;
  variant?: 'primary' | 'secondary';
  alwaysShimmer?: boolean;
  className?: string;
}

/**
 * Primary/secondary CTA button with spring hover/tap physics and an optional
 * diagonal GPU-accelerated shimmer beam.
 */
export function TactileShimmerButton({
  children,
  variant = 'primary',
  alwaysShimmer = false,
  className = '',
  type = 'button',
  ...rest
}: TactileShimmerButtonProps) {
  const baseStyles =
    variant === 'primary'
      ? 'bg-gradient-to-r from-blue-500 via-blue-600 to-indigo-600 text-white shadow-[0_10px_30px_rgba(59,130,246,0.28)] border border-blue-300/25 hover:from-blue-400 hover:via-blue-500 hover:to-indigo-500'
      : 'bg-white/[0.04] text-slate-100 border border-white/12 hover:bg-white/[0.08] hover:border-white/20';

  return (
    <motion.button
      type={type}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={`group relative inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl px-5 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${baseStyles} ${alwaysShimmer ? 'conan-shimmer-active' : ''} ${className}`}
      {...rest}
    >
      {variant === 'primary' && (
        <span aria-hidden="true" className="conan-shimmer-beam" />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
}
