export const CONAN_LOGO_SRC = '/conan-logo-192.png';
export const CONAN_LOGO_WEBP_SRC = '/conan-logo.webp';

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
      <picture className="block h-full w-full">
        <source srcSet={CONAN_LOGO_WEBP_SRC} type="image/webp" />
        <img
          src={CONAN_LOGO_SRC}
          alt={decorative ? '' : 'CONAN AI logo'}
          width={192}
          height={192}
          loading="eager"
          decoding="async"
          className="h-full w-full scale-[1.22] object-cover object-[52%_49%]"
        />
      </picture>
    </span>
  );
}
