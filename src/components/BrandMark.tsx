interface BrandMarkProps {
  className?: string;
  inverted?: boolean;
  alt?: string;
}

export function BrandMark({
  className = 'w-10 h-10',
  inverted = false,
  alt = 'Empower Educare official logo',
}: BrandMarkProps) {
  return (
    <img
      src="/images/empower-educare-logo.png"
      alt={alt}
      className={`object-contain shrink-0 ${
        inverted ? 'rounded-full bg-white/95 p-0.5 shadow-xs' : ''
      } ${className}`}
    />
  );
}
