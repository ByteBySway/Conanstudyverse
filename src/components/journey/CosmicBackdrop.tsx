import { useJourneyMotionPrefs } from '../../lib/devicePerf';

interface CosmicBackdropProps {
  /** Use fixed positioning behind a full scrollable page or absolute inside a wrapper */
  mode?: 'fixed' | 'absolute';
  /** Extra top glow intensity for story headers */
  intensity?: 'subtle' | 'normal';
  className?: string;
}

/**
 * Lightweight obsidian starfield with subtle champagne-platinum ambient lighting.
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
      className={`pointer-events-none ${posClass} z-0 overflow-hidden bg-[#050506] ${className}`}
    >
      {/* Obsidian architectural depth glow with subtle champagne-silver illumination */}
      <div
        className={`absolute inset-0 ${glowOpacity}`}
        style={{
          backgroundImage: [
            'radial-gradient(ellipse 68% 46% at 50% -8%, rgba(229, 217, 195, 0.12), transparent 68%)',
            'radial-gradient(ellipse 46% 36% at 14% 28%, rgba(212, 212, 216, 0.065), transparent 64%)',
            'radial-gradient(ellipse 44% 38% at 86% 64%, rgba(229, 217, 195, 0.06), transparent 66%)',
            'linear-gradient(180deg, #09090b 0%, #050506 58%, #08080a 100%)',
          ].join(', '),
        }}
      />

      {/* Crisp static star layer (tiled radial gradients, zero layout cost) */}
      <div
        className="absolute inset-0 opacity-65"
        style={{
          backgroundImage: [
            'radial-gradient(1px 1px at 24px 36px, rgba(250,250,250,0.72), transparent)',
            'radial-gradient(1.2px 1.2px at 142px 94px, rgba(229,217,195,0.62), transparent)',
            'radial-gradient(1px 1px at 88px 176px, rgba(244,244,245,0.5), transparent)',
            'radial-gradient(1.4px 1.4px at 228px 148px, rgba(212,212,216,0.58), transparent)',
            'radial-gradient(1px 1px at 312px 62px, rgba(250,250,250,0.56), transparent)',
            'radial-gradient(1px 1px at 264px 238px, rgba(229,217,195,0.44), transparent)',
          ].join(', '),
          backgroundSize: '340px 260px',
        }}
      />

      {/* Gentle twinkling accent stars (active on ALL devices; static only for prefers-reduced-motion) */}
      {!liteEffects && (
        <div
          className="absolute inset-0 animate-[conan-star-drift_7s_ease-in-out_infinite] opacity-45 will-change-[opacity]"
          style={{
            backgroundImage: [
              'radial-gradient(1.4px 1.4px at 66px 58px, rgba(250,250,250,0.86), transparent)',
              'radial-gradient(1.5px 1.5px at 196px 42px, rgba(229,217,195,0.72), transparent)',
              'radial-gradient(1.2px 1.2px at 128px 212px, rgba(244,244,245,0.68), transparent)',
              'radial-gradient(1.5px 1.5px at 292px 186px, rgba(214,199,174,0.74), transparent)',
            ].join(', '),
            backgroundSize: '380px 300px',
          }}
        />
      )}
    </div>
  );
}
