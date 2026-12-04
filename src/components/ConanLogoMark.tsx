export const CONAN_LOGO_WEBP_SRC = '/conan-logo.webp';
export const CONAN_LOGO_SRC = '/conan-logo-192.png';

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
      <picture className="h-full w-full">
        <source srcSet={CONAN_LOGO_WEBP_SRC} type="image/webp" />
        <img
          src={CONAN_LOGO_SRC}
          alt={decorative ? '' : 'CONAN AI logo'}
          width={192}
          height={192}
          loading="eager"
          decoding="async"
          className="h-full w-full scale-[1.32] object-cover object-[52%_50%]"
        />
      </picture>
    </span>
  );
}
