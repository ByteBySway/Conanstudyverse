import { useJourneyMotionPrefs } from '../../lib/devicePerf';

interface CosmicBackdropProps {
  /** Use fixed positioning behind a full scrollable page or absolute inside a wrapper */
  mode?: 'fixed' | 'absolute';
  /** Extra top glow intensity for story headers */
  intensity?: 'subtle' | 'normal';
  className?: string;
}

/**
 * Lightweight cosmic navy starfield with blue-violet nebula ambient lighting.
 * Pure CSS gradients (zero WebGL, zero per-star DOM nodes) so EVERY device—including
 * low-cost Android phones—renders the exact same atmosphere and twinkle smoothly at 60fps.
 */
export function CosmicBackdrop({
  mode = 'fixed',
  intensity = 'normal',
  className = '',
}: CosmicBackdropProps) {
  const { liteEffects } = useJourneyMotionPrefs();
  const posClass = mode === 'fixed' ? 'fixed inset-0' : 'absolute inset-0';
  const glowOpacity = intensity === 'subtle' ? 'opacity-65' : 'opacity-100';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${posClass} z-0 overflow-hidden bg-[#03050c] ${className}`}
    >
      {/* Deep cosmic depth glow with indigo-violet & soft sky-blue illumination */}
      <div
        className={`absolute inset-0 ${glowOpacity}`}
        style={{
          backgroundImage: [
            'radial-gradient(ellipse 68% 46% at 50% -8%, rgba(99, 102, 241, 0.22), transparent 68%)',
            'radial-gradient(ellipse 46% 36% at 14% 28%, rgba(56, 189, 248, 0.11), transparent 64%)',
            'radial-gradient(ellipse 44% 38% at 86% 64%, rgba(139, 92, 246, 0.13), transparent 66%)',
            'linear-gradient(180deg, #060918 0%, #03050c 58%, #050814 100%)',
          ].join(', '),
        }}
      />

      {/* Crisp static star layer (tiled radial gradients, zero layout cost) */}
      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage: [
            'radial-gradient(1px 1px at 24px 36px, rgba(245,247,255,0.78), transparent)',
            'radial-gradient(1.2px 1.2px at 142px 94px, rgba(165,180,252,0.72), transparent)',
            'radial-gradient(1px 1px at 88px 176px, rgba(196,181,253,0.58), transparent)',
            'radial-gradient(1.4px 1.4px at 228px 148px, rgba(147,197,253,0.68), transparent)',
            'radial-gradient(1px 1px at 312px 62px, rgba(245,247,255,0.6), transparent)',
            'radial-gradient(1px 1px at 264px 238px, rgba(165,180,252,0.52), transparent)',
          ].join(', '),
          backgroundSize: '340px 260px',
        }}
      />

      {/* Gentle twinkling accent stars (active on ALL devices; static only for prefers-reduced-motion) */}
      {!liteEffects && (
        <div
          className="absolute inset-0 animate-[conan-star-drift_7s_ease-in-out_infinite] opacity-50 will-change-[opacity]"
          style={{
            backgroundImage: [
              'radial-gradient(1.4px 1.4px at 66px 58px, rgba(255,255,255,0.9), transparent)',
              'radial-gradient(1.5px 1.5px at 196px 42px, rgba(129,140,248,0.82), transparent)',
              'radial-gradient(1.2px 1.2px at 128px 212px, rgba(125,211,252,0.76), transparent)',
              'radial-gradient(1.5px 1.5px at 292px 186px, rgba(196,181,253,0.8), transparent)',
            ].join(', '),
            backgroundSize: '380px 300px',
          }}
        />
      )}
    </div>
  );
}
