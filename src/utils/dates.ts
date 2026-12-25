export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDays(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function getMondayOfWeek(iso: string): string {
  const dt = parseIsoDate(iso);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon
  const offset = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + offset);
  return toIsoDate(dt);
}

export function getSemesterWeek(dateIso: string, semesterStartIso: string): number {
  const delta = diffDays(semesterStartIso, dateIso);
  return Math.floor(delta / 7) + 1;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '';
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatWeekdayShort(iso: string): string {
  if (!iso) return '';
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * Calm, non-guilt-tripping relative date phrasing.
 * Avoids harsh "OVERDUE!!" language that triggers ADHD shame spirals.
 */
export function formatCalmRelativeDate(iso: string, today: string = todayIso()): string {
  if (!iso) return 'Unscheduled';
  const delta = diffDays(today, iso);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Tomorrow';
  if (delta === -1) return 'From yesterday';
  if (delta < -1) return `Earlier (${formatShortDate(iso)})`;
  if (delta <= 7) return `In ${delta} days`;
  return formatShortDate(iso);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
