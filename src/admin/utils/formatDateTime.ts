const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const IST_DATE_ONLY_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/**
 * Formats an ISO timestamp strictly in Indian Standard Time (`Asia/Kolkata` / `IST`)
 * with seconds, e.g. `25 Nov 2026, 08:20:15 AM IST`.
 */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const formatted = IST_DATE_TIME_FORMATTER.format(date).replace(
    /\b(am|pm)\b/gi,
    (meridiem) => meridiem.toUpperCase()
  );
  return `${formatted} IST`;
}

/**
 * Formats an ISO timestamp as an IST calendar date, e.g. `25 Nov 2026`.
 */
export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return IST_DATE_ONLY_FORMATTER.format(date);
}
