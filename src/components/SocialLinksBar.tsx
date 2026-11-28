import { SOCIAL_LINK_ITEMS, type SocialChannelId } from '../data/brandConfig';

interface SocialLinksBarProps {
  readonly theme?: 'light' | 'dark';
  readonly size?: 'sm' | 'md';
  readonly showLabels?: boolean;
  readonly className?: string;
  readonly ariaLabel?: string;
}

function SocialIconGlyph({ id, className }: { id: SocialChannelId; className: string }) {
  switch (id) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.27 3.6-6.27 3.6Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.22.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.05.41 2.22.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.22a3.7 3.7 0 0 1-.9 1.38 3.7 3.7 0 0 1-1.38.9c-.42.16-1.05.36-2.22.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.22-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.05-.41-2.22C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.22.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.05-.36 2.22-.41 1.27-.06 1.65-.07 4.85-.07ZM12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.86 5.86 0 0 0-2.12 1.38A5.86 5.86 0 0 0 .63 4.14c-.3.76-.5 1.64-.56 2.91C.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.3.78.71 1.45 1.39 2.12a5.86 5.86 0 0 0 2.12 1.39c.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56a5.86 5.86 0 0 0 2.12-1.39 5.86 5.86 0 0 0 1.39-2.12c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.86 5.86 0 0 0-1.39-2.12A5.86 5.86 0 0 0 19.86.63c-.76-.3-1.64-.5-2.91-.56C15.67.01 15.26 0 12 0Zm0 5.84A6.16 6.16 0 1 0 18.16 12 6.16 6.16 0 0 0 12 5.84ZM12 16a4 4 0 1 1 4-4 4 4 0 0 1-4 4Zm6.4-11.85a1.44 1.44 0 1 0 1.44 1.44 1.44 1.44 0 0 0-1.44-1.44Z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.96.93-1.96 1.88v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.45-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M12.02 0C5.39 0 0 5.38 0 12.02c0 5.09 3.16 9.43 7.62 11.18-.1-.95-.2-2.41.04-3.44.22-.94 1.4-5.94 1.4-5.94s-.36-.72-.36-1.78c0-1.67.97-2.92 2.17-2.92 1.02 0 1.52.77 1.52 1.69 0 1.03-.66 2.57-1 4-.28 1.2.6 2.18 1.78 2.18 2.14 0 3.78-2.26 3.78-5.51 0-2.88-2.07-4.9-5.03-4.9-3.43 0-5.44 2.57-5.44 5.23 0 1.04.4 2.15.9 2.75.1.12.11.23.08.35-.09.38-.3 1.2-.34 1.37-.05.22-.18.27-.41.16-1.52-.71-2.48-2.94-2.48-4.73 0-3.85 2.8-7.39 8.07-7.39 4.24 0 7.53 3.02 7.53 7.05 0 4.21-2.65 7.6-6.34 7.6-1.24 0-2.4-.64-2.8-1.4l-.76 2.91c-.28 1.06-1.02 2.4-1.52 3.21 1.14.35 2.35.54 3.6.54 6.64 0 12.02-5.38 12.02-12.02C24.04 5.38 18.66 0 12.02 0Z" />
        </svg>
      );
    case 'google-play':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.7 2.2l-.1.1Zm12.5 13.3-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1.1.6 1.1 1.6 0 2.2l-3.7 2.1-.1-.1Zm.1-.1L13 12.3 3.6 21.7c.4.4 1 .4 1.7 0l10.9-6.2Zm0-6.4L5.3 2.9c-.7-.4-1.3-.3-1.7 0L13 12.3l3.2-3.2Z" />
        </svg>
      );
    case 'google-reviews':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
          <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4Z" />
        </svg>
      );
  }
}

const HOVER_ACCENT_CLASS: Record<SocialChannelId, string> = {
  youtube: 'hover:bg-[#FF0000] hover:border-[#FF0000] hover:text-white',
  instagram: 'hover:bg-[#E4405F] hover:border-[#E4405F] hover:text-white',
  facebook: 'hover:bg-[#1877F2] hover:border-[#1877F2] hover:text-white',
  x: 'hover:bg-[#0F172A] hover:border-[#0F172A] hover:text-white',
  pinterest: 'hover:bg-[#E60023] hover:border-[#E60023] hover:text-white',
  'google-play': 'hover:bg-[#15803D] hover:border-[#15803D] hover:text-white',
  'google-reviews': 'hover:bg-[#D97706] hover:border-[#D97706] hover:text-white',
};

export function SocialLinksBar({
  theme = 'light',
  size = 'md',
  showLabels = false,
  className = '',
  ariaLabel = 'Empower Educare official social media and platform links',
}: SocialLinksBarProps) {
  const iconSizeClass = size === 'sm' ? 'w-4 h-4' : 'w-4.5 h-4.5';
  const baseButtonClass =
    theme === 'dark'
      ? 'bg-white/10 border-white/20 text-white'
      : 'bg-white border-[#CBD5E1] text-[#0B1F3A] shadow-2xs';

  const paddingClass = showLabels
    ? size === 'sm'
      ? 'px-2.5 py-1.5 text-xs gap-1.5'
      : 'px-3 py-2 text-xs gap-2'
    : size === 'sm'
      ? 'w-8 h-8 justify-center'
      : 'w-9 h-9 justify-center';

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`flex flex-wrap items-center gap-2 ${className}`.trim()}
    >
      {SOCIAL_LINK_ITEMS.map((item) => (
        <a
          key={item.id}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          title={item.label}
          aria-label={`Empower Educare on ${item.label}`}
          className={`inline-flex items-center rounded-lg border font-semibold transition-colors duration-150 ${paddingClass} ${baseButtonClass} ${HOVER_ACCENT_CLASS[item.id]}`}
        >
          <SocialIconGlyph id={item.id} className={`${iconSizeClass} shrink-0`} />
          {showLabels && <span className="whitespace-nowrap">{item.shortLabel}</span>}
        </a>
      ))}
    </div>
  );
}
