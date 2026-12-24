export const CONAN_LOGO_SRC = '/assets/aistudio/file_0000000075c48208a6637fccf45acc5b_17aade77.png';
export const CONAN_LOGO_WEBP_SRC = CONAN_LOGO_SRC;

interface ConanLogoMarkProps {
  className?: string;
  framed?: boolean;
  decorative?: boolean;
  variant?: 'photo' | 'geometric';
}

export function ConanLogoMark({
  className = 'h-8 w-8',
  framed = true,
  decorative = true,
}: ConanLogoMarkProps) {
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-black select-none ${
        framed
          ? 'rounded-xl border border-slate-900/15 dark:border-white/15'
          : 'rounded-lg'
      } ${className}`}
      aria-hidden={decorative ? true : undefined}
    >
      <img
        src={CONAN_LOGO_SRC}
        alt={decorative ? '' : 'CONAN AI logo'}
        width={1536}
        height={1024}
        loading="eager"
        decoding="async"
        className="h-full w-full scale-[1.22] object-cover object-[52%_49%]"
      />
    </span>
  );
}
