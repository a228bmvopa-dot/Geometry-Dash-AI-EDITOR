import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '../data/initialSchedule';
import type {
  AccentPaletteId,
  DayOverride,
  NumberedLesson,
  ScheduleWeekMeta,
  ThemeMode,
  WeekdayKey,
  WeekSchedule,
} from '../types/schedule';
import { formatDateRu } from './homeworkLogic';
import { addDaysToIsoDate, normalizeAndNumberLessons } from './scheduleLogic';

export interface ThemeOptionMeta {
  id: ThemeMode;
  label: string;
  description: string;
  previewBg: string;
  previewCard: string;
}

export const THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'auto',
    label: 'Авто',
    description: 'Как в системе (день / ночь)',
    previewBg: '#e2e8f0',
    previewCard: '#ffffff',
  },
  {
    id: 'white',
    label: 'Белый',
    description: 'Светлая контрастная тема',
    previewBg: '#f8fafc',
    previewCard: '#ffffff',
  },
  {
    id: 'gray',
    label: 'Серый',
    description: 'Мягкая тёмно-серая палитра',
    previewBg: '#262a30',
    previewCard: '#31363f',
  },
  {
    id: 'black',
    label: 'Чёрный',
    description: 'Глубокий чёрный экран',
    previewBg: '#000000',
    previewCard: '#0a0b0e',
  },
  {
    id: 'custom',
    label: 'Своя тема',
    description: 'Свои цвета фона, карточек и текста',
    previewBg: '#eef2ff',
    previewCard: '#ffffff',
  },
];

export interface AccentPaletteMeta {
  id: AccentPaletteId;
  label: string;
  swatchHex: string;
}

export const ACCENT_PALETTES: AccentPaletteMeta[] = [
  { id: 'blue', label: 'Синий', swatchHex: '#1d4ed8' },
  { id: 'emerald', label: 'Изумрудный', swatchHex: '#047857' },
  { id: 'violet', label: 'Фиолетовый', swatchHex: '#6d28d9' },
  { id: 'amber', label: 'Янтарный', swatchHex: '#b45309' },
  { id: 'rose', label: 'Малиновый', swatchHex: '#be123c' },
  { id: 'teal', label: 'Бирюзовый', swatchHex: '#0f766e' },
  { id: 'slate', label: 'Графитовый', swatchHex: '#334155' },
];

export function resolveEffectiveThemeMode(
  mode: ThemeMode,
  systemPrefersDark: boolean,
  customIsDark = false
): 'white' | 'gray' | 'black' | 'custom' {
  if (mode === 'auto') {
    return systemPrefersDark ? 'black' : 'white';
  }
  if (mode === 'custom') {
    return customIsDark ? 'custom' : 'custom';
  }
  return mode;
}

export function isDarkThemeMode(
  resolved: 'white' | 'gray' | 'black' | 'custom',
  customIsDark = false
): boolean {
  if (resolved === 'custom') return customIsDark;
  return resolved === 'black' || resolved === 'gray';
}

export const UI_SCALE_MIN = 80;
export const UI_SCALE_MAX = 140;
export const UI_SCALE_STEP = 5;
export const DEFAULT_UI_SCALE = 100;
export const UI_SCALE_PRESETS = [85, 95, 100, 110, 120, 135] as const;

export function clampUiScale(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_UI_SCALE;
  const snapped = Math.round(value / UI_SCALE_STEP) * UI_SCALE_STEP;
  return Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, snapped));
}

export const COMMUTE_MINUTES_MIN = 0;
export const COMMUTE_MINUTES_MAX = 180;
export const DEFAULT_COMMUTE_MINUTES = 30;
export const COMMUTE_PRESETS = [0, 15, 20, 30, 45, 60, 90] as const;

export type CampusCommuteMap = Record<string, number>;

export function clampCommuteMinutes(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_COMMUTE_MINUTES;
  return Math.min(COMMUTE_MINUTES_MAX, Math.max(COMMUTE_MINUTES_MIN, Math.round(value)));
}

export function normalizeCampusCommuteMap(raw: unknown): CampusCommuteMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: CampusCommuteMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const trimmedKey = key.trim();
    if (!trimmedKey || typeof val !== 'number' || !Number.isFinite(val)) continue;
    clean[trimmedKey] = clampCommuteMinutes(val);
  }
  return clean;
}

export function resolveCommuteMinutesForCampus(
  buildingCode: string | null | undefined,
  defaultMinutes: number,
  byCampus?: CampusCommuteMap
): number {
  if (buildingCode === 'Д') return 0;
  if (
    buildingCode &&
    byCampus &&
    Object.prototype.hasOwnProperty.call(byCampus, buildingCode)
  ) {
    return clampCommuteMinutes(byCampus[buildingCode]);
  }
  return clampCommuteMinutes(defaultMinutes);
}

export function clearSelectedWeekdays(
  weekSchedule: WeekSchedule,
  daysToClear: WeekdayKey[]
): WeekSchedule {
  const clearSet = new Set(daysToClear);
  return {
    mon: clearSet.has('mon') ? [] : weekSchedule.mon,
    tue: clearSet.has('tue') ? [] : weekSchedule.tue,
    wed: clearSet.has('wed') ? [] : weekSchedule.wed,
    thu: clearSet.has('thu') ? [] : weekSchedule.thu,
    fri: clearSet.has('fri') ? [] : weekSchedule.fri,
    sat: clearSet.has('sat') ? [] : weekSchedule.sat,
    sun: clearSet.has('sun') ? [] : weekSchedule.sun,
  };
}

export function clearSelectedOverrides(
  overrides: Record<string, DayOverride>,
  datesToClear: string[]
): Record<string, DayOverride> {
  if (datesToClear.length === 0) return overrides;
  const clearSet = new Set(datesToClear);
  const next: Record<string, DayOverride> = {};
  for (const [date, ovr] of Object.entries(overrides)) {
    if (!clearSet.has(date)) {
      next[date] = ovr;
    }
  }
  return next;
}

export function countScheduleLessons(weekSchedule: WeekSchedule): number {
  return Object.values(weekSchedule).reduce((acc, list) => acc + list.length, 0);
}

const RUSSIAN_MONTHS_NOMINATIVE = [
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
];

export function formatMonthTitleRu(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = match[1];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${RUSSIAN_MONTHS_NOMINATIVE[monthIdx]} ${year}`;
}

export interface TreeLessonNode {
  selectionKey: string; // e.g. "week::mon::<id>" or "ovr::2026-12-01::<id>"
  lesson: NumberedLesson;
}

export interface TreeDayNode {
  id: string;
  weekdayKey?: WeekdayKey;
  overrideDate?: string;
  label: string;
  dateIso: string;
  lessons: TreeLessonNode[];
  lessonKeys: string[];
}

export interface TreeWeekNode {
  id: string;
  title: string;
  rangeLabel: string;
  uploadedAtLabel: string;
  days: TreeDayNode[];
  lessonKeys: string[];
}

export interface TreeMonthNode {
  id: string;
  monthTitle: string;
  rangeLabel: string;
  weeks: TreeWeekNode[];
  lessonKeys: string[];
}

export function buildScheduleTree(
  weekSchedule: WeekSchedule,
  weekMeta: ScheduleWeekMeta,
  overrides: Record<string, DayOverride>
): TreeMonthNode[] {
  const weekDays: TreeDayNode[] = [];
  const weekdayOffsets: Record<WeekdayKey, number> = {
    mon: 0,
    tue: 1,
    wed: 2,
    thu: 3,
    fri: 4,
    sat: 5,
    sun: 6,
  };

  for (const dayKey of WEEKDAY_ORDER) {
    const rawLessons = weekSchedule[dayKey] ?? [];
    if (rawLessons.length === 0) continue;
    const numbered = normalizeAndNumberLessons(rawLessons);
    const dateIso = addDaysToIsoDate(weekMeta.weekStart, weekdayOffsets[dayKey]);
    const lessons: TreeLessonNode[] = numbered.map((lesson) => ({
      selectionKey: `week::${dayKey}::${lesson.id}`,
      lesson,
    }));
    weekDays.push({
      id: `week-day-${dayKey}`,
      weekdayKey: dayKey,
      label: `${WEEKDAY_LABELS[dayKey]} (${formatDateRu(dateIso)})`,
      dateIso,
      lessons,
      lessonKeys: lessons.map((l) => l.selectionKey),
    });
  }

  const weeks: TreeWeekNode[] = [];
  if (weekDays.length > 0) {
    const startShort = formatDateRu(weekMeta.weekStart).slice(0, 5);
    const endFull = formatDateRu(weekMeta.weekEnd);
    weeks.push({
      id: `week-${weekMeta.weekStart}`,
      title: `Неделя ${startShort} – ${endFull}`,
      rangeLabel: `${formatDateRu(weekMeta.weekStart)} – ${endFull}`,
      uploadedAtLabel: formatDateRu(weekMeta.uploadedAt),
      days: weekDays,
      lessonKeys: weekDays.flatMap((d) => d.lessonKeys),
    });
  }

  const overrideList = Object.values(overrides)
    .filter((ovr) => ovr.lessons.length > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (overrideList.length > 0) {
    const ovrDays: TreeDayNode[] = overrideList.map((ovr) => {
      const numbered = normalizeAndNumberLessons(ovr.lessons);
      const lessons: TreeLessonNode[] = numbered.map((lesson) => ({
        selectionKey: `ovr::${ovr.date}::${lesson.id}`,
        lesson,
      }));
      return {
        id: `ovr-day-${ovr.date}`,
        overrideDate: ovr.date,
        label: `Замена ${formatDateRu(ovr.date)} (${ovr.label})`,
        dateIso: ovr.date,
        lessons,
        lessonKeys: lessons.map((l) => l.selectionKey),
      };
    });

    weeks.push({
      id: 'overrides-group',
      title: 'Изменения на конкретные даты',
      rangeLabel: ovrDays.map((d) => formatDateRu(d.dateIso)).join(', '),
      uploadedAtLabel: formatDateRu(weekMeta.uploadedAt),
      days: ovrDays,
      lessonKeys: ovrDays.flatMap((d) => d.lessonKeys),
    });
  }

  if (weeks.length === 0) {
    return [];
  }

  const monthTitle = formatMonthTitleRu(weekMeta.weekStart);
  const allMonthKeys = weeks.flatMap((w) => w.lessonKeys);
  const rangeLabel = `${formatDateRu(weekMeta.weekStart)} – ${formatDateRu(weekMeta.weekEnd)}`;

  return [
    {
      id: `month-${weekMeta.weekStart.slice(0, 7)}`,
      monthTitle,
      rangeLabel,
      weeks,
      lessonKeys: allMonthKeys,
    },
  ];
}

export function clearSelectedLessonKeys(
  weekSchedule: WeekSchedule,
  overrides: Record<string, DayOverride>,
  selectedKeys: string[]
): { weekSchedule: WeekSchedule; overrides: Record<string, DayOverride> } {
  const keySet = new Set(selectedKeys);

  const nextWeek: WeekSchedule = {
    mon: weekSchedule.mon.filter((l) => !keySet.has(`week::mon::${l.id}`)),
    tue: weekSchedule.tue.filter((l) => !keySet.has(`week::tue::${l.id}`)),
    wed: weekSchedule.wed.filter((l) => !keySet.has(`week::wed::${l.id}`)),
    thu: weekSchedule.thu.filter((l) => !keySet.has(`week::thu::${l.id}`)),
    fri: weekSchedule.fri.filter((l) => !keySet.has(`week::fri::${l.id}`)),
    sat: weekSchedule.sat.filter((l) => !keySet.has(`week::sat::${l.id}`)),
    sun: weekSchedule.sun.filter((l) => !keySet.has(`week::sun::${l.id}`)),
  };

  const nextOverrides: Record<string, DayOverride> = {};
  for (const [date, ovr] of Object.entries(overrides)) {
    const remaining = ovr.lessons.filter(
      (l) => !keySet.has(`ovr::${date}::${l.id}`)
    );
    if (remaining.length > 0) {
      nextOverrides[date] = { ...ovr, lessons: remaining };
    }
  }

  return { weekSchedule: nextWeek, overrides: nextOverrides };
}
