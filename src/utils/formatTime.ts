/**
 * Formats a UTC ISO-8601 timestamp (or legacy "YYYY-MM-DD HH:mm" UTC string)
 * into the visitor's local timezone ("YYYY-MM-DD HH:mm").
 */
export function formatLocalSyncTime(raw?: string | null): string {
  if (!raw) return '미연동';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '미연동') return '미연동';

  let dt: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    dt = new Date(trimmed);
  } else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    // Legacy server-saved UTC string ("YYYY-MM-DD HH:mm") -> parse as UTC
    const iso =
      trimmed.length === 16
        ? `${trimmed.replace(' ', 'T')}:00Z`
        : `${trimmed.replace(' ', 'T')}Z`;
    dt = new Date(iso);
  }

  if (!dt || Number.isNaN(dt.getTime())) return trimmed;

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}
