export type DateSegmentKey = 'day' | 'month' | 'year';

export interface IsoDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface CalendarGridCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

export const RU_MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const;

export const RU_WEEKDAY_SHORT_MON_FIRST = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] as const;

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function pad4(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(4, '0');
}

export function daysInMonth(year: number, month: number): number {
  const safeMonth = Math.min(12, Math.max(1, month));
  return new Date(year, safeMonth, 0).getDate();
}

export function parseIsoDateParts(iso: string): IsoDateParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    month < 1 ||
    month > 12
  ) {
    return null;
  }
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function formatIsoDateParts(parts: IsoDateParts): string {
  const clamped = clampIsoDateParts(parts.year, parts.month, parts.day);
  return `${pad4(clamped.year)}-${pad2(clamped.month)}-${pad2(clamped.day)}`;
}

export function clampIsoDateParts(
  year: number,
  month: number,
  day: number
): IsoDateParts {
  const safeYear = Math.min(2100, Math.max(1900, Math.floor(year) || 2026));
  const safeMonth = Math.min(12, Math.max(1, Math.floor(month) || 1));
  const maxDay = daysInMonth(safeYear, safeMonth);
  const safeDay = Math.min(maxDay, Math.max(1, Math.floor(day) || 1));
  return { year: safeYear, month: safeMonth, day: safeDay };
}

export function commitSegmentValue(
  currentIso: string,
  fallbackIso: string,
  segment: DateSegmentKey,
  rawDigits: string
): string | null {
  const digits = rawDigits.replace(/\D/g, '');
  if (!digits) return null;

  const base =
    parseIsoDateParts(currentIso) ??
    parseIsoDateParts(fallbackIso) ?? { year: 2026, month: 12, day: 1 };

  const num = Number(digits);
  if (!Number.isFinite(num)) return null;

  if (segment === 'day') {
    return formatIsoDateParts(clampIsoDateParts(base.year, base.month, num));
  }
  if (segment === 'month') {
    return formatIsoDateParts(clampIsoDateParts(base.year, num, base.day));
  }

  let targetYear = num;
  if (digits.length === 2) {
    targetYear = 2000 + num;
  } else if (digits.length === 1) {
    targetYear = 2000 + num;
  }
  return formatIsoDateParts(clampIsoDateParts(targetYear, base.month, base.day));
}

export function stepSegmentValue(
  currentIso: string,
  fallbackIso: string,
  segment: DateSegmentKey,
  delta: 1 | -1
): string {
  const base =
    parseIsoDateParts(currentIso) ??
    parseIsoDateParts(fallbackIso) ?? { year: 2026, month: 12, day: 1 };

  if (segment === 'day') {
    const maxDay = daysInMonth(base.year, base.month);
    let nextDay = base.day + delta;
    if (nextDay > maxDay) nextDay = 1;
    if (nextDay < 1) nextDay = maxDay;
    return formatIsoDateParts(clampIsoDateParts(base.year, base.month, nextDay));
  }

  if (segment === 'month') {
    let nextMonth = base.month + delta;
    if (nextMonth > 12) nextMonth = 1;
    if (nextMonth < 1) nextMonth = 12;
    return formatIsoDateParts(clampIsoDateParts(base.year, nextMonth, base.day));
  }

  const nextYear = Math.min(2100, Math.max(1900, base.year + delta));
  return formatIsoDateParts(clampIsoDateParts(nextYear, base.month, base.day));
}

export function buildMonthCalendarGrid(
  viewYear: number,
  viewMonth: number // 1..12
): CalendarGridCell[] {
  const safeMonth = Math.min(12, Math.max(1, viewMonth));
  const firstOfMonth = new Date(viewYear, safeMonth - 1, 1);
  const jsDay = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const mondayBasedOffset = jsDay === 0 ? 6 : jsDay - 1;

  const totalDaysInCur = daysInMonth(viewYear, safeMonth);
  const prevMonthYear = safeMonth === 1 ? viewYear - 1 : viewYear;
  const prevMonthNum = safeMonth === 1 ? 12 : safeMonth - 1;
  const totalDaysInPrev = daysInMonth(prevMonthYear, prevMonthNum);

  const cells: CalendarGridCell[] = [];

  for (let i = mondayBasedOffset - 1; i >= 0; i -= 1) {
    const day = totalDaysInPrev - i;
    cells.push({
      iso: `${pad4(prevMonthYear)}-${pad2(prevMonthNum)}-${pad2(day)}`,
      day,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= totalDaysInCur; day += 1) {
    cells.push({
      iso: `${pad4(viewYear)}-${pad2(safeMonth)}-${pad2(day)}`,
      day,
      inCurrentMonth: true,
    });
  }

  const nextMonthYear = safeMonth === 12 ? viewYear + 1 : viewYear;
  const nextMonthNum = safeMonth === 12 ? 1 : safeMonth + 1;
  const targetCount = cells.length <= 35 ? 35 : 42;
  let nextDay = 1;
  while (cells.length < targetCount) {
    cells.push({
      iso: `${pad4(nextMonthYear)}-${pad2(nextMonthNum)}-${pad2(nextDay)}`,
      day: nextDay,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}
