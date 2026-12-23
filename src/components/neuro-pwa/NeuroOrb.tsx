import { motion } from 'motion/react';
import type { NeuroOrbState } from '../../lib/neuro/types';

interface NeuroOrbProps {
  state: NeuroOrbState;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_CLASSES: Record<NonNullable<NeuroOrbProps['size']>, string> = {
  sm: 'h-16 w-16',
  md: 'h-32 w-32',
  lg: 'h-48 w-48 sm:h-56 sm:w-56',
};

export function NeuroOrb({ state, size = 'lg', onClick, ariaLabel }: NeuroOrbProps) {
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';

  const haloScale = isListening ? [1, 1.18, 1] : isSpeaking ? [1, 1.12, 1.03, 1.15, 1] : isThinking ? [1, 1.08, 1] : [1, 1.04, 1];
  const haloDuration = isListening ? 1.35 : isSpeaking ? 1.1 : isThinking ? 1.8 : 4.2;

  const ringColor = isListening
    ? 'border-[#2E7DFF]/80 shadow-[0_0_55px_rgba(46,125,255,0.5)]'
    : isSpeaking
      ? 'border-[#7C3AED]/80 shadow-[0_0_55px_rgba(124,58,237,0.48)]'
      : isThinking
        ? 'border-[#60A5FA]/70 shadow-[0_0_45px_rgba(96,165,250,0.4)]'
        : 'border-[#2E7DFF]/45 shadow-[0_0_38px_rgba(46,125,255,0.28)]';

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-label={ariaLabel}
      className={`group relative flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7DFF] ${SIZE_CLASSES[size]} ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      {/* Ambient pulsing glow */}
      <motion.span
        aria-hidden="true"
        animate={{
          scale: haloScale,
          opacity: isListening ? [0.55, 0.9, 0.55] : isSpeaking ? [0.5, 0.85, 0.5] : [0.35, 0.55, 0.35],
        }}
        transition={{
          duration: haloDuration,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(46,125,255,0.45)_0%,rgba(124,58,237,0.22)_52%,rgba(5,7,14,0)_76%)] blur-xl"
      />

      {/* Rotating outer orbital aperture */}
      <motion.span
        aria-hidden="true"
        animate={{ rotate: isThinking ? 360 : 360 }}
        transition={{
          duration: isThinking ? 3.2 : isListening ? 7 : 18,
          repeat: Infinity,
          ease: 'linear',
        }}
        className="absolute inset-[7%] rounded-full border border-transparent border-t-[#2E7DFF]/85 border-r-[#7C3AED]/65"
      />

      {/* Counter-rotating inner precision ring */}
      <motion.span
        aria-hidden="true"
        animate={{ rotate: -360 }}
        transition={{
          duration: isThinking ? 4.4 : isSpeaking ? 6 : 24,
          repeat: Infinity,
          ease: 'linear',
        }}
        className="absolute inset-[16%] rounded-full border border-dashed border-[#60A5FA]/35"
      />

      {/* Primary glass sphere */}
      <motion.span
        aria-hidden="true"
        animate={{
          scale: isListening ? [0.97, 1.04, 0.97] : isSpeaking ? [0.98, 1.05, 0.99, 1.03, 0.98] : [1, 1.018, 1],
        }}
        transition={{
          duration: isListening ? 1.1 : isSpeaking ? 0.95 : 3.8,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className={`relative flex h-[62%] w-[62%] items-center justify-center overflow-hidden rounded-full border bg-[radial-gradient(circle_at_35%_30%,#93C5FD_0%,#2E7DFF_34%,#1E1B4B_74%,#05070E_100%)] transition-colors duration-300 ${ringColor}`}
      >
        {/* Specular highlight */}
        <span className="absolute left-[18%] top-[14%] h-[28%] w-[36%] rounded-full bg-white/30 blur-md" />
        {/* Core nucleus */}
        <span
          className={`h-[26%] w-[26%] rounded-full bg-[#F5F7FF] shadow-[0_0_24px_rgba(245,247,255,0.9)] transition-transform duration-300 ${
            isListening || isSpeaking ? 'scale-110' : 'scale-100 group-hover:scale-105'
          }`}
        />
      </motion.span>
    </Wrapper>
  );
}
