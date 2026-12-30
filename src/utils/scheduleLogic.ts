import { STANDARD_BELL_TIMES } from '../data/initialSchedule';
import type { HomeworkItem } from '../types/homework';
import type {
  AttendanceMap,
  DayOverride,
  LessonEntry,
  NumberedLesson,
  ScheduleWeekMeta,
  WeekdayKey,
  WeekSchedule,
} from '../types/schedule';
import { getWorkCounts } from './homeworkLogic';

export interface CampusRoomInfo {
  campus: string;
  buildingCode: string | null;
  room: string;
}

export interface CampusOption {
  code: string;
  shortLabel: string;
  title: string;
  isRemote?: boolean;
}

export const KNOWN_CAMPUS_OPTIONS: CampusOption[] = [
  { code: 'Ф', shortLabel: 'Ф', title: 'ФБФО' },
  { code: 'У-7А', shortLabel: 'У-7А', title: 'Прогонная (У-7А)' },
  { code: 'У-11', shortLabel: 'У-11', title: 'Прогонная (У-11)' },
  { code: 'У-7М', shortLabel: 'У-7М', title: 'Прогонная (У-7М)' },
  { code: 'Д', shortLabel: 'Д', title: 'Дистанционно', isRemote: true },
];

/**
 * Parses room codes from both shorthand ("ф204", "у7а-12") and official college PDF ("407 Ф", "213 У-7А", "205 У-11", "205 У-7М", "Д"):
 * - Ф / ф prefix or suffix -> ФБФО
 * - У-7А / у7а, У-11 / У-11А / у11а, У-7М / у7м -> Прогонная
 * - Д -> Дистанционно
 */
export function parseCampusAndRoom(rawRoom: string): CampusRoomInfo {
  const cleaned = rawRoom.trim();
  if (!cleaned || cleaned === '—') {
    return { campus: 'Корпус не указан', buildingCode: null, room: '—' };
  }

  const lower = cleaned.toLowerCase();

  // Remote / online
  if (/^д$/i.test(cleaned) || /\bдистант/i.test(lower)) {
    return {
      campus: 'Дистанционно',
      buildingCode: 'Д',
      room: 'Д',
    };
  }

  // Прогонная buildings: У-7А / у7а, У-11 / У-11А / у11а, У-7М / у7м
  const progMatch = /(у-?11а?|у-?7а|у-?7м|y-?11a?|y-?7a|y-?7m)/i.exec(lower);
  if (progMatch) {
    const normalized = progMatch[1]
      .toUpperCase()
      .replace(/^Y/, 'У')
      .replace(/A$/, 'А')
      .replace(/^У(\d)/, 'У-$1');
    return {
      campus: `Прогонная (${normalized})`,
      buildingCode: normalized,
      room: cleaned,
    };
  }

  // ФБФО: either starts with Ф ("ф204"), includes "фбфо", or ends with standalone Ф ("407 Ф", "СЗ Ф", "412 Ф / 407 Ф")
  if (
    /фбфо/i.test(lower) ||
    /^ф[\s\-№\d]/i.test(cleaned) ||
    /^ф$/i.test(cleaned) ||
    /(?:^|\s|\d)ф(?:\s|$|\/|,)/i.test(lower)
  ) {
    return {
      campus: 'ФБФО',
      buildingCode: 'Ф',
      room: cleaned,
    };
  }

  return {
    campus: 'Основной корпус',
    buildingCode: null,
    room: cleaned,
  };
}

export function normalizeBuildingTag(rawCampus: string): string | null {
  const trimmed = rawCampus.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  if (/^(?:д|дист|дистант|дистанционно)$/i.test(lower)) {
    return 'Д';
  }
  if (lower === 'ф' || /фбфо/i.test(lower)) {
    return 'Ф';
  }
  const progMatch = /^(?:прогонная\s*\(?\s*)?(у-?11а?|у-?7а|у-?7м|y-?11a?|y-?7a|y-?7m)\s*\)?$/i.exec(lower);
  if (progMatch) {
    return progMatch[1]
      .toUpperCase()
      .replace(/^Y/, 'У')
      .replace(/A$/, 'А')
      .replace(/^У(\d)/, 'У-$1');
  }

  return trimmed;
}

function stripBuildingMarkers(rawRoom: string): string {
  const cleaned = rawRoom.trim();
  if (!cleaned || cleaned === '—' || /^д$/i.test(cleaned) || /^дистанционно$/i.test(cleaned)) {
    return '';
  }

  const parts = cleaned
    .split('/')
    .map((part) => {
      let s = part.trim();
      if (!s) return '';
      if (/^(?:фбфо|ф)$/i.test(s) || /^(?:у-?11а?|у-?7а|у-?7м|y-?11a?|y-?7a|y-?7m)$/i.test(s)) {
        return '';
      }
      // Leading "ф204" or "ф-204" or "у7а-12"
      s = s.replace(/^фбфо[\s\-№]*/i, '');
      s = s.replace(/^ф(?=\d)/i, '');
      s = s.replace(/^(?:у-?11а?|у-?7а|у-?7м|y-?11a?|y-?7a|y-?7m)[\s\-]*/i, '');
      // Trailing building markers ("211 У-7А", "407 Ф", "213 фбфо")
      s = s.replace(/(?:\s+)(?:у-?11а?|у-?7а|у-?7м|y-?11a?|y-?7a|y-?7m|фбфо|ф)$/i, '');
      return s.trim();
    })
    .filter(Boolean);

  return parts.join(' / ');
}

export function extractRoomNumberOnly(rawRoom: string): string {
  return stripBuildingMarkers(rawRoom);
}

export function applyCampusTagToLesson(
  lesson: LessonEntry,
  campusInput: string
): LessonEntry {
  const tag = normalizeBuildingTag(campusInput);
  if (!tag) return lesson;
  if (tag === 'Д') {
    return { ...lesson, rawRoom: 'Д' };
  }
  const baseRoom = stripBuildingMarkers(lesson.rawRoom);
  const nextRoom = baseRoom
    ? `${baseRoom} ${tag}`
    : tag === 'Ф'
      ? 'ФБФО'
      : tag;
  return {
    ...lesson,
    rawRoom: nextRoom,
  };
}

export function applyDayCampusOverride(
  lessons: LessonEntry[],
  campusInput: string
): LessonEntry[] {
  const tag = normalizeBuildingTag(campusInput);
  if (!tag) return lessons;
  return lessons.map((lesson) => applyCampusTagToLesson(lesson, tag));
}

export function applyLessonCampusOverride(
  lessons: LessonEntry[],
  lessonId: string,
  campusInput: string
): LessonEntry[] {
  const tag = normalizeBuildingTag(campusInput);
  if (!tag) return lessons;
  return lessons.map((lesson) =>
    lesson.id === lessonId ? applyCampusTagToLesson(lesson, tag) : lesson
  );
}

export function getDayCampusSummary(lessons: NumberedLesson[]): {
  codes: string[];
  primaryCode: string | null;
  label: string;
} {
  const codes: string[] = [];
  for (const lesson of lessons) {
    const code = lesson.buildingCode ?? (lesson.campus === 'Основной корпус' ? 'Осн.' : null);
    if (code && !codes.includes(code)) {
      codes.push(code);
    }
  }
  if (codes.length === 0) {
    return { codes: [], primaryCode: null, label: 'Корпус' };
  }
  if (codes.length === 1) {
    const code = codes[0];
    if (code === 'Д') return { codes, primaryCode: 'Д', label: 'Дистант (Д)' };
    return { codes, primaryCode: code, label: code };
  }
  return { codes, primaryCode: codes[0], label: codes.join(', ') };
}

export function timeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function timeToSecondsOfDay(hhmm: string): number {
  return timeToMinutes(hhmm) * 60;
}

export function inferPairNumberFromTime(startTime: string): number | null {
  const startMin = timeToMinutes(startTime);
  if (startMin <= 0) return null;
  for (const [slotStr, bell] of Object.entries(STANDARD_BELL_TIMES)) {
    if (Math.abs(timeToMinutes(bell.startTime) - startMin) <= 10) {
      return Number(slotStr);
    }
  }
  return null;
}

export function normalizeAndNumberLessons(lessons: LessonEntry[]): NumberedLesson[] {
  const sorted = [...lessons].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
  return sorted.map((lesson, idx) => {
    const parsed = parseCampusAndRoom(lesson.rawRoom);
    const slotNumber =
      typeof lesson.pairNumber === 'number' && lesson.pairNumber >= 1
        ? lesson.pairNumber
        : (inferPairNumberFromTime(lesson.startTime) ?? idx + 1);
    return {
      ...lesson,
      lessonNumber: slotNumber,
      studentOrder: idx + 1,
      campus: parsed.campus,
      buildingCode: parsed.buildingCode,
      room: parsed.room,
    };
  });
}

export function getWeekdayKeyFromIsoDate(dateIso: string): WeekdayKey {
  const date = new Date(`${dateIso}T12:00:00Z`);
  const day = date.getUTCDay();
  const map: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[day] ?? 'mon';
}

export function getLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIsoDate(dateIso: string, deltaDays: number): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function diffIsoDays(targetIso: string, baseIso: string): number {
  const t = Date.parse(`${targetIso}T12:00:00Z`);
  const b = Date.parse(`${baseIso}T12:00:00Z`);
  if (Number.isNaN(t) || Number.isNaN(b)) return 0;
  return Math.round((t - b) / 86_400_000);
}

const WEEKDAY_SHORT_RU: Record<WeekdayKey, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};

export type ReturnToTodayDirection = 'left' | 'right' | null;

export interface SlidingDateOption {
  dateIso: string;
  label: string;
  fullLabel: string;
  isActive: boolean;
  isToday: boolean;
}

export interface SlidingDateSelectorModel {
  options: [SlidingDateOption, SlidingDateOption, SlidingDateOption];
  returnToTodayDirection: ReturnToTodayDirection;
}

function formatShortDayMonthRu(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) return dateIso;
  return `${match[3]}.${match[2]}`;
}

function formatFullDateRu(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) return dateIso;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function getRelativeDayPrefix(dateIso: string, todayIso: string): string {
  const diff = diffIsoDays(dateIso, todayIso);
  if (diff === -1) return 'Вчера';
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  return '';
}

export function getSlidingDateSelectorModel(
  selectedDate: string,
  todayDate: string
): SlidingDateSelectorModel {
  const dates: [string, string, string] = [
    addDaysToIsoDate(selectedDate, -1),
    selectedDate,
    addDaysToIsoDate(selectedDate, 1),
  ];

  const options = dates.map((dateIso) => {
    const prefix = getRelativeDayPrefix(dateIso, todayDate);
    const shortDate = formatShortDayMonthRu(dateIso);
    const fullDate = formatFullDateRu(dateIso);
    return {
      dateIso,
      label: prefix ? `${prefix} (${shortDate})` : shortDate,
      fullLabel: prefix
        ? `${prefix} (${fullDate})`
        : `${fullDate} (${WEEKDAY_SHORT_RU[getWeekdayKeyFromIsoDate(dateIso)]})`,
      isActive: dateIso === selectedDate,
      isToday: dateIso === todayDate,
    };
  }) as [SlidingDateOption, SlidingDateOption, SlidingDateOption];

  const diffFromToday = diffIsoDays(selectedDate, todayDate);
  const returnToTodayDirection: ReturnToTodayDirection =
    diffFromToday <= -2 ? 'right' : diffFromToday >= 2 ? 'left' : null;

  return { options, returnToTodayDirection };
}

export function getEffectiveDaySchedule(
  dateIso: string,
  weekSchedule: WeekSchedule,
  overrides: Record<string, DayOverride>,
  weekMeta?: ScheduleWeekMeta | null
): {
  lessons: NumberedLesson[];
  override: DayOverride | null;
  weekdayKey: WeekdayKey;
  isOutOfWeekRange: boolean;
} {
  const weekdayKey = getWeekdayKeyFromIsoDate(dateIso);
  const override = overrides[dateIso] ?? null;
  const hasMetaRange = Boolean(weekMeta?.weekStart && weekMeta?.weekEnd);
  const outOfRange =
    hasMetaRange &&
    Boolean(weekMeta) &&
    (dateIso < weekMeta!.weekStart || dateIso > weekMeta!.weekEnd);

  const rawLessons = override
    ? override.lessons
    : outOfRange
      ? []
      : (weekSchedule[weekdayKey] ?? []);

  return {
    lessons: normalizeAndNumberLessons(rawLessons),
    override,
    weekdayKey,
    isOutOfWeekRange: !override && outOfRange,
  };
}

export function applyOverrideToBaseDay(
  baseLessons: LessonEntry[],
  incomingLessons: Array<{
    lessonNumber?: number;
    startTime: string;
    endTime: string;
    subject: string;
    rawRoom: string;
    teacher?: string;
    id?: string;
  }>,
  bellTimesOnly: boolean
): LessonEntry[] {
  const sortedBase = [...baseLessons].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );

  return incomingLessons.map((inc, idx) => {
    const base = sortedBase[idx];
    const hasExplicitSubject = inc.subject.trim().length > 0;
    const subject =
      bellTimesOnly || !hasExplicitSubject
        ? (base?.subject ?? (inc.subject.trim() || `Пара № ${idx + 1}`))
        : inc.subject.trim();
    const rawRoom =
      inc.rawRoom.trim().length > 0
        ? inc.rawRoom.trim()
        : (base?.rawRoom ?? '—');
    return {
      id: inc.id || base?.id || `ovr-${Date.now()}-${idx}`,
      pairNumber: base?.pairNumber ?? inc.lessonNumber,
      startTime: inc.startTime,
      endTime: inc.endTime,
      subject,
      rawRoom,
      teacher: inc.teacher || base?.teacher,
    };
  });
}

export type LiveBannerState =
  | 'before_soon' // <= 10 min before start (highlight + countdown)
  | 'before_far'
  | 'during_ending_soon' // <= 5 min before end (highlight + countdown)
  | 'during_normal'
  | 'finished'
  | 'no_classes';

export type DepartureUrgency = 'none' | 'normal' | 'soon' | 'urgent' | 'overdue';

export interface CommuteConfig {
  defaultMinutes: number;
  byCampus?: Record<string, number>;
}

export interface LiveScheduleStatus {
  state: LiveBannerState;
  currentLesson: NumberedLesson | null;
  nextLesson: NumberedLesson | null;
  endOfClassesTime: string | null;
  countdownSeconds: number | null;
  isHighlighted: boolean;
  isOnBreak: boolean;
  breakDurationMinutes: number | null;
  isFirstLessonOfDay: boolean;
  commuteMinutesApplied: number;
  appliedCampusCode: string | null;
  leaveByTime: string | null;
  departureCountdownSeconds: number | null;
  departureUrgency: DepartureUrgency;
  /** True from 1h before first in-person lesson (or leave time if >60m commute) until 1h after its start */
  isDepartureWindowActive: boolean;
  firstInPersonLesson: NumberedLesson | null;
}

export function formatMinutesAsHhMm(totalMinutes: number): string {
  const mod = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(mod / 60);
  const mm = mod % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function resolveLessonCommuteMinutes(
  lesson: NumberedLesson,
  commuteConfig: number | CommuteConfig
): { minutes: number; campusCode: string | null } {
  const isRemote = lesson.buildingCode === 'Д' || lesson.room === 'Д';
  const campusCode = lesson.buildingCode ?? null;
  if (isRemote) {
    return { minutes: 0, campusCode: 'Д' };
  }

  const defaultMin =
    typeof commuteConfig === 'number'
      ? commuteConfig
      : commuteConfig.defaultMinutes;
  const byCampus =
    typeof commuteConfig === 'number' ? undefined : commuteConfig.byCampus;

  let rawMinutes = defaultMin;
  if (
    campusCode &&
    byCampus &&
    Object.prototype.hasOwnProperty.call(byCampus, campusCode)
  ) {
    rawMinutes = byCampus[campusCode];
  }

  const safeMinutes =
    Number.isFinite(rawMinutes) && rawMinutes > 0
      ? Math.min(180, Math.round(rawMinutes))
      : 0;

  return { minutes: safeMinutes, campusCode };
}

function computeFirstInPersonDepartureInfo(
  firstInPerson: NumberedLesson | null,
  nowSec: number,
  commuteConfig: number | CommuteConfig
): {
  commuteMinutesApplied: number;
  appliedCampusCode: string | null;
  leaveByTime: string | null;
  departureCountdownSeconds: number | null;
  departureUrgency: DepartureUrgency;
  isDepartureWindowActive: boolean;
} {
  if (!firstInPerson) {
    return {
      commuteMinutesApplied: 0,
      appliedCampusCode: null,
      leaveByTime: null,
      departureCountdownSeconds: null,
      departureUrgency: 'none',
      isDepartureWindowActive: false,
    };
  }

  const resolved = resolveLessonCommuteMinutes(firstInPerson, commuteConfig);
  const appliedCommute = resolved.minutes;
  const firstStartSec = timeToSecondsOfDay(firstInPerson.startTime);
  // Appears 1h before first in-person lesson (or earlier if commute > 60 min) and stays visible for 1h after start
  const windowStartSec = firstStartSec - Math.max(3600, appliedCommute * 60);
  const windowEndSec = firstStartSec + 3600;
  const inWindow = nowSec >= windowStartSec && nowSec <= windowEndSec;

  if (appliedCommute <= 0) {
    return {
      commuteMinutesApplied: 0,
      appliedCampusCode: resolved.campusCode,
      leaveByTime: null,
      departureCountdownSeconds: null,
      departureUrgency: 'none',
      isDepartureWindowActive: inWindow,
    };
  }

  const leaveByTime = formatMinutesAsHhMm(
    timeToMinutes(firstInPerson.startTime) - appliedCommute
  );
  const leaveSec = firstStartSec - appliedCommute * 60;
  const depDiff = leaveSec - nowSec;

  let departureUrgency: DepartureUrgency = 'normal';
  if (depDiff <= 0) {
    departureUrgency = 'overdue';
  } else if (depDiff <= 5 * 60) {
    departureUrgency = 'urgent';
  } else if (depDiff <= 15 * 60) {
    departureUrgency = 'soon';
  }

  return {
    commuteMinutesApplied: appliedCommute,
    appliedCampusCode: resolved.campusCode,
    leaveByTime,
    departureCountdownSeconds: depDiff,
    departureUrgency,
    isDepartureWindowActive: inWindow,
  };
}

export function getLiveScheduleStatus(
  lessons: NumberedLesson[],
  now: Date,
  commuteConfig: number | CommuteConfig = 0
): LiveScheduleStatus {
  if (lessons.length === 0) {
    return {
      state: 'no_classes',
      currentLesson: null,
      nextLesson: null,
      endOfClassesTime: null,
      countdownSeconds: null,
      isHighlighted: false,
      isOnBreak: false,
      breakDurationMinutes: null,
      isFirstLessonOfDay: false,
      commuteMinutesApplied: 0,
      appliedCampusCode: null,
      leaveByTime: null,
      departureCountdownSeconds: null,
      departureUrgency: 'none',
      isDepartureWindowActive: false,
      firstInPersonLesson: null,
    };
  }

  const ordered = [...lessons].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
  const endOfClassesTime = ordered[ordered.length - 1].endTime;
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const firstInPersonLesson =
    ordered.find((l) => l.buildingCode !== 'Д' && l.room !== 'Д') ?? null;
  const depInfo = computeFirstInPersonDepartureInfo(
    firstInPersonLesson,
    nowSec,
    commuteConfig
  );

  let currentLesson: NumberedLesson | null = null;
  let nextLesson: NumberedLesson | null = null;

  for (let i = 0; i < ordered.length; i += 1) {
    const lesson = ordered[i];
    const startSec = timeToSecondsOfDay(lesson.startTime);
    const endSec = timeToSecondsOfDay(lesson.endTime);

    if (nowSec >= startSec && nowSec < endSec) {
      currentLesson = lesson;
      nextLesson = ordered[i + 1] ?? null;
      const remainingToEnd = endSec - nowSec;
      const endingSoon = remainingToEnd <= 5 * 60;
      return {
        state: endingSoon ? 'during_ending_soon' : 'during_normal',
        currentLesson,
        nextLesson,
        endOfClassesTime,
        countdownSeconds: remainingToEnd,
        isHighlighted: endingSoon,
        isOnBreak: false,
        breakDurationMinutes: null,
        isFirstLessonOfDay: false,
        commuteMinutesApplied: depInfo.isDepartureWindowActive
          ? depInfo.commuteMinutesApplied
          : 0,
        appliedCampusCode: depInfo.isDepartureWindowActive
          ? depInfo.appliedCampusCode
          : null,
        leaveByTime: depInfo.isDepartureWindowActive ? depInfo.leaveByTime : null,
        departureCountdownSeconds: depInfo.isDepartureWindowActive
          ? depInfo.departureCountdownSeconds
          : null,
        departureUrgency: depInfo.isDepartureWindowActive
          ? depInfo.departureUrgency
          : 'none',
        isDepartureWindowActive: depInfo.isDepartureWindowActive,
        firstInPersonLesson,
      };
    }

    if (nowSec < startSec) {
      nextLesson = lesson;
      const remainingToStart = startSec - nowSec;
      const startingSoon = remainingToStart <= 10 * 60;
      const prevLesson = i > 0 ? ordered[i - 1] : null;
      const isFirstLessonOfDay = i === 0;

      let isOnBreak = prevLesson !== null;
      let breakDurationMinutes = prevLesson
        ? Math.max(0, timeToMinutes(lesson.startTime) - timeToMinutes(prevLesson.endTime))
        : null;

      // Also detect the official break right after an empty slot before the first lesson (e.g. 10:30-10:40 before 2 пара)
      if (!prevLesson && lesson.lessonNumber > 1) {
        const prevStdBell = STANDARD_BELL_TIMES[lesson.lessonNumber - 1];
        if (prevStdBell) {
          const prevStdEndSec = timeToSecondsOfDay(prevStdBell.endTime);
          if (nowSec >= prevStdEndSec && nowSec < startSec) {
            isOnBreak = true;
            breakDurationMinutes = Math.max(
              0,
              timeToMinutes(lesson.startTime) - timeToMinutes(prevStdBell.endTime)
            );
          }
        }
      }

      const showPreDeparture =
        isFirstLessonOfDay || (firstInPersonLesson?.id === lesson.id) || depInfo.isDepartureWindowActive;
      const appliedCommute = showPreDeparture ? depInfo.commuteMinutesApplied : 0;
      const appliedCampusCode =
        appliedCommute > 0 ? depInfo.appliedCampusCode : null;
      const leaveByTime = appliedCommute > 0 ? depInfo.leaveByTime : null;
      const departureCountdownSeconds =
        appliedCommute > 0 ? depInfo.departureCountdownSeconds : null;
      const departureUrgency =
        appliedCommute > 0 ? depInfo.departureUrgency : 'none';

      return {
        state: startingSoon ? 'before_soon' : 'before_far',
        currentLesson: null,
        nextLesson,
        endOfClassesTime,
        countdownSeconds: remainingToStart,
        isHighlighted:
          startingSoon ||
          (depInfo.isDepartureWindowActive &&
            (departureUrgency === 'soon' ||
              departureUrgency === 'urgent' ||
              departureUrgency === 'overdue')) ||
          (!depInfo.isDepartureWindowActive &&
            (departureUrgency === 'soon' ||
              departureUrgency === 'urgent' ||
              departureUrgency === 'overdue')),
        isOnBreak,
        breakDurationMinutes,
        isFirstLessonOfDay,
        commuteMinutesApplied: appliedCommute,
        appliedCampusCode,
        leaveByTime,
        departureCountdownSeconds,
        departureUrgency,
        isDepartureWindowActive: depInfo.isDepartureWindowActive,
        firstInPersonLesson,
      };
    }
  }

  return {
    state: 'finished',
    currentLesson: null,
    nextLesson: null,
    endOfClassesTime,
    countdownSeconds: null,
    isHighlighted: false,
    isOnBreak: false,
    breakDurationMinutes: null,
    isFirstLessonOfDay: false,
    commuteMinutesApplied: 0,
    appliedCampusCode: null,
    leaveByTime: null,
    departureCountdownSeconds: null,
    departureUrgency: 'none',
    isDepartureWindowActive: false,
    firstInPersonLesson,
  };
}

export interface BreakCountdownInfo {
  durationMinutes: number;
  startTime: string | null;
  endTime: string;
  /** True when the current clock time is right before `nextLesson` (either during break or before lesson 1) */
  isActiveCountdown: boolean;
  remainingSeconds: number | null;
  /** Red timer when < 5 minutes (300 seconds) remain until nextLesson starts */
  isRedWarning: boolean;
}

export function getBreakCountdownInfo(
  prevLesson: NumberedLesson | null,
  nextLesson: NumberedLesson,
  now: Date,
  isViewingToday: boolean
): BreakCountdownInfo {
  const nextStartMin = timeToMinutes(nextLesson.startTime);
  const prevEndMin = prevLesson ? timeToMinutes(prevLesson.endTime) : null;
  const durationMinutes =
    prevEndMin !== null ? Math.max(0, nextStartMin - prevEndMin) : 0;

  if (!isViewingToday) {
    return {
      durationMinutes,
      startTime: prevLesson?.endTime ?? null,
      endTime: nextLesson.startTime,
      isActiveCountdown: false,
      remainingSeconds: null,
      isRedWarning: false,
    };
  }

  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const nextStartSec = nextStartMin * 60;
  const windowStartSec = prevEndMin !== null ? prevEndMin * 60 : 0;

  if (nowSec >= windowStartSec && nowSec < nextStartSec) {
    const remainingSeconds = nextStartSec - nowSec;
    return {
      durationMinutes,
      startTime: prevLesson?.endTime ?? null,
      endTime: nextLesson.startTime,
      isActiveCountdown: true,
      remainingSeconds,
      isRedWarning: remainingSeconds < 5 * 60,
    };
  }

  return {
    durationMinutes,
    startTime: prevLesson?.endTime ?? null,
    endTime: nextLesson.startTime,
    isActiveCountdown: false,
    remainingSeconds: null,
    isRedWarning: false,
  };
}

export interface DayTimelineSlot {
  id: string;
  pairNumber: number;
  startTime: string;
  endTime: string;
  lesson: NumberedLesson | null;
}

/**
 * Expands a day's lessons into a full 1..maxPair timeline so empty slots (e.g. 1 пара)
 * and intermediate windows ("окна") appear explicitly with "Пары нет" and proper breaks.
 */
export function buildDaySlotTimeline(lessons: NumberedLesson[]): DayTimelineSlot[] {
  if (lessons.length === 0) return [];

  const maxPair = Math.max(...lessons.map((l) => l.lessonNumber));
  const bySlot = new Map<number, NumberedLesson[]>();
  for (const lesson of lessons) {
    const list = bySlot.get(lesson.lessonNumber) ?? [];
    list.push(lesson);
    bySlot.set(lesson.lessonNumber, list);
  }

  const timeline: DayTimelineSlot[] = [];
  for (let slotNum = 1; slotNum <= maxPair; slotNum += 1) {
    const slotLessons = bySlot.get(slotNum);
    if (slotLessons && slotLessons.length > 0) {
      for (const lesson of slotLessons) {
        timeline.push({
          id: lesson.id,
          pairNumber: slotNum,
          startTime: lesson.startTime,
          endTime: lesson.endTime,
          lesson,
        });
      }
    } else {
      const bell = STANDARD_BELL_TIMES[slotNum] ?? {
        startTime: '09:00',
        endTime: '10:30',
      };
      const prevEnd = timeline.length > 0 ? timeline[timeline.length - 1].endTime : null;
      let nextLessonStart: string | null = null;
      for (let lookahead = slotNum + 1; lookahead <= maxPair; lookahead += 1) {
        const upcoming = bySlot.get(lookahead);
        if (upcoming && upcoming.length > 0) {
          nextLessonStart = upcoming[0].startTime;
          break;
        }
      }

      let startTime = bell.startTime;
      let endTime = bell.endTime;
      if (prevEnd && timeToMinutes(startTime) < timeToMinutes(prevEnd)) {
        startTime = prevEnd;
      }
      if (nextLessonStart && timeToMinutes(endTime) > timeToMinutes(nextLessonStart)) {
        endTime = nextLessonStart;
      }
      if (timeToMinutes(endTime) < timeToMinutes(startTime)) {
        endTime = startTime;
      }

      timeline.push({
        id: `empty-slot-${slotNum}`,
        pairNumber: slotNum,
        startTime,
        endTime,
        lesson: null,
      });
    }
  }

  return timeline;
}

export function getSlotBreakCountdownInfo(
  prevSlot: DayTimelineSlot,
  nextSlot: DayTimelineSlot,
  now: Date,
  isViewingToday: boolean
): BreakCountdownInfo {
  const startMin = timeToMinutes(prevSlot.endTime);
  const endMin = timeToMinutes(nextSlot.startTime);
  const durationMinutes = Math.max(0, endMin - startMin);

  if (!isViewingToday) {
    return {
      durationMinutes,
      startTime: prevSlot.endTime,
      endTime: nextSlot.startTime,
      isActiveCountdown: false,
      remainingSeconds: null,
      isRedWarning: false,
    };
  }

  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const startSec = startMin * 60;
  const endSec = endMin * 60;

  if (nowSec >= startSec && nowSec < endSec) {
    const remainingSeconds = endSec - nowSec;
    return {
      durationMinutes,
      startTime: prevSlot.endTime,
      endTime: nextSlot.startTime,
      isActiveCountdown: true,
      remainingSeconds,
      isRedWarning: nextSlot.lesson !== null && remainingSeconds < 5 * 60,
    };
  }

  return {
    durationMinutes,
    startTime: prevSlot.endTime,
    endTime: nextSlot.startTime,
    isActiveCountdown: false,
    remainingSeconds: null,
    isRedWarning: false,
  };
}

const SUBJECT_MATCH_ALIASES: Array<{ scheduleTokens: string[]; hwTokens: string[] }> = [
  { scheduleTokens: ['материал'], hwTokens: ['материаловедение'] },
  { scheduleTokens: ['техмаш', 'тех маш'], hwTokens: ['тех маш'] },
  { scheduleTokens: ['систе'], hwTokens: ['систем'] },
  { scheduleTokens: ['физкульт', 'физ ра', 'физк'], hwTokens: ['физ ра'] },
  { scheduleTokens: ['инжгр', 'инж'], hwTokens: ['инж'] },
  { scheduleTokens: ['основ'], hwTokens: ['основ'] },
  { scheduleTokens: ['мдк'], hwTokens: ['мдк'] },
  { scheduleTokens: ['охртр', 'ох и тр', 'охр'], hwTokens: ['ох и тр', 'охр'] },
  { scheduleTokens: ['иняз', 'англ'], hwTokens: ['англ'] },
];

/**
 * Matches a schedule subject name (including PDF abbreviations like "ТехМаш", "ФизКульт", "ИнжГр", "ОхрТр", "ИнЯзПД")
 * against Tab 3 HomeworkItems.
 */
export function matchHomeworkForSubject(
  scheduleSubject: string,
  homeworkItems: HomeworkItem[]
): HomeworkItem[] {
  const sLower = scheduleSubject.toLowerCase().trim();
  const sToken = sLower.split(/[\s/(]+/)[0];

  return homeworkItems.filter((hw) => {
    const hLower = hw.subject.toLowerCase().trim();
    const hToken = hLower.split(/[\s/(]+/)[0];
    if (hLower === sLower) return true;
    if (sToken && sToken.length >= 3 && hLower.includes(sToken)) return true;
    if (hToken && hToken.length >= 3 && sLower.includes(hToken)) return true;

    for (const alias of SUBJECT_MATCH_ALIASES) {
      const schedMatches = alias.scheduleTokens.some((t) => sLower.includes(t));
      const hwMatches = alias.hwTokens.some((t) => hLower.includes(t));
      if (schedMatches && hwMatches) return true;
    }

    return false;
  });
}

/**
 * Rule: Never print redundant "Корпус: ..." when the room code already specifies
 * Ф/ФБФО, У-7А, У-11, У-7М, or Д (Дистанционно).
 */
export function formatRoomDisplay(
  lesson: Pick<NumberedLesson, 'campus' | 'buildingCode' | 'room'>,
  prefix = 'каб.'
): string {
  if (lesson.buildingCode === 'Д' || lesson.room === 'Д') {
    return 'Дистанционно';
  }
  if (lesson.buildingCode !== null) {
    return prefix ? `${prefix} ${lesson.room}` : lesson.room;
  }
  if (lesson.campus && lesson.campus !== 'Основной корпус' && lesson.campus !== 'Корпус не указан') {
    return `${lesson.campus}, ${prefix ? `${prefix} ` : ''}${lesson.room}`;
  }
  return prefix ? `${prefix} ${lesson.room}` : lesson.room;
}

export interface LessonDebtSummary {
  taskCount: number;
  remainingWorksCount: number;
  hasIndeterminate: boolean;
}

/**
 * Counts both the number of active homework items and total remaining works for a lesson.
 */
export function getLessonDebtSummary(activeItems: HomeworkItem[]): LessonDebtSummary {
  let remainingWorksCount = 0;
  let hasIndeterminate = false;

  for (const item of activeItems) {
    const counts = getWorkCounts(item);
    if (counts.total === null || counts.total <= 0) {
      hasIndeterminate = true;
    }
    remainingWorksCount += counts.inProgress + counts.notDone;
  }

  return {
    taskCount: activeItems.length,
    remainingWorksCount,
    hasIndeterminate,
  };
}

/**
 * Returns Monday..Sunday ISO range for the week containing `dateIso`.
 */
export function getWeekRangeIso(dateIso: string): { weekStart: string; weekEnd: string } {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  const utcDay = dt.getUTCDay(); // 0=Sun .. 6=Sat
  const offsetToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const mon = new Date(dt);
  mon.setUTCDate(dt.getUTCDate() + offsetToMonday);
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  return {
    weekStart: mon.toISOString().slice(0, 10),
    weekEnd: sun.toISOString().slice(0, 10),
  };
}

export interface AbsenceStats {
  totalAbsentPairs: number;
  totalAbsentHours: number; // 1 пара = 1 час
  withCertificateHours: number;
  withoutCertificateHours: number;
}

/**
 * Computes missed lessons and hours across all recorded dates (1 пара = 1 час).
 */
export function computeAbsenceStats(attendance: AttendanceMap): AbsenceStats {
  let totalAbsentPairs = 0;
  let withCertificateHours = 0;
  let withoutCertificateHours = 0;

  for (const status of Object.values(attendance)) {
    if (status?.absent) {
      totalAbsentPairs += 1;
      if (status.certificate) {
        withCertificateHours += 1;
      } else {
        withoutCertificateHours += 1;
      }
    }
  }

  return {
    totalAbsentPairs,
    totalAbsentHours: totalAbsentPairs,
    withCertificateHours,
    withoutCertificateHours,
  };
}

