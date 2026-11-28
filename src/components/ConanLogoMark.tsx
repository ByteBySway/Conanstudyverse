export const CONAN_LOGO_SRC =
  '/assets/aistudio/Glossy_Neon_C-A_Monogram_on_Black_17aade77.png';

interface ConanLogoMarkProps {
  className?: string;
  framed?: boolean;
  decorative?: boolean;
}

export function ConanLogoMark({
  className = 'h-8 w-8',
  framed = true,
  decorative = true,
}: ConanLogoMarkProps) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${
        framed
          ? 'rounded-xl border border-indigo-400/25 bg-black shadow-[0_0_20px_rgba(124,107,242,0.22)]'
          : 'rounded-lg bg-black'
      } ${className}`}
      aria-hidden={decorative ? true : undefined}
    >
      <img
        src={CONAN_LOGO_SRC}
        alt={decorative ? '' : 'CONAN AI logo'}
        loading="eager"
        decoding="async"
        className="h-full w-full scale-[1.32] object-cover object-[52%_50%]"
      />
    </span>
  );
}
