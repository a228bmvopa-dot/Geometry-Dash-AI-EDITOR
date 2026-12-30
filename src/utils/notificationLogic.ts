import type {
  DayOverride,
  NotificationSettings,
  NumberedLesson,
  ScheduleWeekMeta,
  WeekSchedule,
} from '../types/schedule';
import {
  addDaysToIsoDate,
  extractRoomNumberOnly,
  getEffectiveDaySchedule,
  timeToSecondsOfDay,
} from './scheduleLogic';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  overlayShowStudentOrder: true,
  overlayShowSubject: true,
  overlayShowCampus: true,
  overlayShowRoom: true,
  fullShowPairNumber: true,
  fullShowStudentOrder: true,
  fullShowCampus: true,
  fullShowRoom: true,
  fullShowTeacher: true,
  fullShowTimeAndCountdown: true,
  customTitlePrefix: '',
  customFooterNote: '',
};

/**
 * Exact window (in seconds after lesson start) during which a start-of-lesson
 * notification can fire in the foreground/PWA loop if not already sent.
 * Never fires early (< 0) and never fires late (e.g. +5 min after start).
 */
export const LESSON_START_TRIGGER_WINDOW_SECONDS = 60;

export interface LessonNotificationPayload {
  /** Compact 1st line on heads-up phone overlay: (1) my order + (2) subject */
  overlayTitle: string;
  /** Compact 2nd line on heads-up phone overlay: (3) campus + (4) room */
  overlayBody: string;
  /** Expanded / full title with timetable slot, student ordinal, and subject */
  fullTitle: string;
  /** Expanded / full body with campus, room, start/end times, and time until end */
  fullBody: string;
  /** Single-line Web/PWA notification title containing selected overlay items */
  webTitle: string;
  /** Expanded Web/PWA notification body with full lesson info */
  webBody: string;
  campusShort: string;
  campusFull: string;
  roomLabel: string;
}

export interface LessonStartAlert {
  dedupeKey: string;
  lesson: NumberedLesson;
  elapsedSeconds: number;
  payload: LessonNotificationPayload;
}

export interface ScheduledLessonAlarmItem {
  id: number;
  triggerAtMs: number;
  dateIso: string;
  startTime: string;
  overlayTitle: string;
  overlayBody: string;
  fullTitle: string;
  fullBody: string;
}

export function normalizeNotificationSettings(raw: unknown): NotificationSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_NOTIFICATION_SETTINGS };
  const obj = raw as Partial<NotificationSettings>;
  const boolOr = (val: unknown, fallback: boolean) =>
    typeof val === 'boolean' ? val : fallback;
  return {
    enabled: boolOr(obj.enabled, true),
    overlayShowStudentOrder: boolOr(obj.overlayShowStudentOrder, true),
    overlayShowSubject: boolOr(obj.overlayShowSubject, true),
    overlayShowCampus: boolOr(obj.overlayShowCampus, true),
    overlayShowRoom: boolOr(obj.overlayShowRoom, true),
    fullShowPairNumber: boolOr(obj.fullShowPairNumber, true),
    fullShowStudentOrder: boolOr(obj.fullShowStudentOrder, true),
    fullShowCampus: boolOr(obj.fullShowCampus, true),
    fullShowRoom: boolOr(obj.fullShowRoom, true),
    fullShowTeacher: boolOr(obj.fullShowTeacher, true),
    fullShowTimeAndCountdown: boolOr(obj.fullShowTimeAndCountdown, true),
    customTitlePrefix:
      typeof obj.customTitlePrefix === 'string'
        ? obj.customTitlePrefix.trim().slice(0, 40)
        : '',
    customFooterNote:
      typeof obj.customFooterNote === 'string'
        ? obj.customFooterNote.trim().slice(0, 80)
        : '',
  };
}

function formatRussianMinutes(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const m100 = safe % 100;
  const m10 = safe % 10;
  if (m100 >= 11 && m100 <= 14) return `${safe} минут`;
  if (m10 === 1) return `${safe} минуту`;
  if (m10 >= 2 && m10 <= 4) return `${safe} минуты`;
  return `${safe} минут`;
}

export function getLessonLocationParts(lesson: NumberedLesson): {
  campusShort: string;
  campusFull: string;
  roomLabel: string;
  isRemote: boolean;
} {
  if (lesson.buildingCode === 'Д' || lesson.campus === 'Дистанционно') {
    return {
      campusShort: 'Д',
      campusFull: 'Дистанционно',
      roomLabel: 'Дистанционно',
      isRemote: true,
    };
  }

  const campusShort =
    lesson.buildingCode ??
    (lesson.campus && lesson.campus !== 'Корпус не указан' ? lesson.campus : 'Корпус');
  const campusFull =
    lesson.campus && lesson.campus !== 'Корпус не указан'
      ? lesson.buildingCode && !lesson.campus.includes(lesson.buildingCode)
        ? `${lesson.campus} (${lesson.buildingCode})`
        : lesson.campus
      : campusShort;

  const cleanRoom = extractRoomNumberOnly(lesson.rawRoom);
  const roomLabel = cleanRoom
    ? `каб. ${cleanRoom}`
    : lesson.room && lesson.room !== '—' && lesson.room !== campusShort
      ? lesson.room
      : 'каб. —';

  return {
    campusShort,
    campusFull,
    roomLabel,
    isRemote: false,
  };
}

export function buildLessonNotificationPayload(
  lesson: NumberedLesson,
  elapsedSeconds = 0,
  settings?: NotificationSettings,
  unitSingular = 'пара'
): LessonNotificationPayload {
  const cfg = normalizeNotificationSettings(settings);
  const { campusShort, campusFull, roomLabel, isRemote } = getLessonLocationParts(lesson);

  const startSec = timeToSecondsOfDay(lesson.startTime);
  const endSec = timeToSecondsOfDay(lesson.endTime);
  const totalSec = Math.max(60, endSec - startSec);
  const remainingSec = Math.max(60, totalSec - Math.max(0, elapsedSeconds));
  const remainingMinutes = Math.max(1, Math.round(remainingSec / 60));

  const unitWordCap =
    unitSingular.charAt(0).toUpperCase() + unitSingular.slice(1);
  const ordinalSuffix = unitSingular === 'урок' ? '-й' : '-я';

  // Overlay parts (customizable toggles, default 4 core items)
  const titleParts: string[] = [];
  if (cfg.customTitlePrefix) titleParts.push(cfg.customTitlePrefix);
  if (cfg.overlayShowStudentOrder !== false && cfg.overlayShowSubject !== false) {
    titleParts.push(`${lesson.studentOrder}. ${lesson.subject}`);
  } else if (cfg.overlayShowStudentOrder !== false) {
    titleParts.push(`${lesson.studentOrder}-й ${unitSingular}`);
  } else if (cfg.overlayShowSubject !== false) {
    titleParts.push(lesson.subject);
  }
  const overlayTitle =
    titleParts.join(' · ') || `${lesson.studentOrder}. ${lesson.subject}`;

  const bodyParts: string[] = [];
  if (isRemote) {
    if (cfg.overlayShowCampus !== false || cfg.overlayShowRoom !== false) {
      bodyParts.push('Дистанционно (Д)');
    }
  } else {
    if (cfg.overlayShowCampus !== false) bodyParts.push(campusShort);
    if (cfg.overlayShowRoom !== false) bodyParts.push(roomLabel);
  }
  const overlayBody = bodyParts.join(' · ') || `${lesson.startTime}–${lesson.endTime}`;

  // Expanded shade (customizable full details)
  const fullPrefixParts: string[] = [];
  if (cfg.customTitlePrefix) fullPrefixParts.push(cfg.customTitlePrefix);

  if (cfg.fullShowPairNumber !== false && cfg.fullShowStudentOrder !== false) {
    fullPrefixParts.push(
      `${unitWordCap} ${lesson.lessonNumber} (для меня ${lesson.studentOrder}${ordinalSuffix})`
    );
  } else if (cfg.fullShowPairNumber !== false) {
    fullPrefixParts.push(`${unitWordCap} ${lesson.lessonNumber}`);
  } else if (cfg.fullShowStudentOrder !== false) {
    fullPrefixParts.push(`${lesson.studentOrder}${ordinalSuffix} для меня`);
  }
  fullPrefixParts.push(lesson.subject);
  const fullTitle = fullPrefixParts.join(' · ');

  const fullBodyLines: string[] = [];
  const locPieces: string[] = [];
  if (isRemote) {
    if (cfg.fullShowCampus !== false || cfg.fullShowRoom !== false) {
      locPieces.push('Формат: Дистанционно (Д)');
    }
  } else {
    if (cfg.fullShowCampus !== false) locPieces.push(`Корпус: ${campusFull}`);
    if (cfg.fullShowRoom !== false) locPieces.push(roomLabel);
  }
  if (locPieces.length > 0) {
    fullBodyLines.push(locPieces.join(' · '));
  }

  if (cfg.fullShowTeacher && lesson.teacher?.trim()) {
    fullBodyLines.push(`Преподаватель: ${lesson.teacher.trim()}`);
  }

  if (cfg.fullShowTimeAndCountdown !== false) {
    fullBodyLines.push(
      `Время: ${lesson.startTime}–${lesson.endTime} (до конца ${formatRussianMinutes(remainingMinutes)})`
    );
  }

  if (cfg.customFooterNote) {
    fullBodyLines.push(cfg.customFooterNote);
  }

  const fullBody = fullBodyLines.join('\n') || `${lesson.startTime}–${lesson.endTime}`;

  const webTitle = isRemote
    ? cfg.overlayShowCampus !== false
      ? `${overlayTitle} · Дистант`
      : overlayTitle
    : [overlayTitle, ...bodyParts].join(' · ');

  const webBody = [
    fullTitle,
    ...fullBodyLines,
  ].join(' · ');

  return {
    overlayTitle,
    overlayBody,
    fullTitle,
    fullBody,
    webTitle,
    webBody,
    campusShort,
    campusFull,
    roomLabel,
  };
}

/**
 * Triggers strictly AT the start of a lesson (0..59s after lesson startTime),
 * never 5 minutes before and never 5 minutes after.
 */
export function findLessonStartNotification(
  lessons: NumberedLesson[],
  todayIso: string,
  now: Date,
  settings: NotificationSettings,
  alreadySentKeys: ReadonlySet<string>,
  unitSingular = 'пара'
): LessonStartAlert | null {
  if (!settings.enabled || lessons.length === 0) return null;

  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (const lesson of lessons) {
    const startSec = timeToSecondsOfDay(lesson.startTime);
    if (startSec <= 0) continue;

    const elapsedSeconds = nowSec - startSec;
    if (
      elapsedSeconds >= 0 &&
      elapsedSeconds < LESSON_START_TRIGGER_WINDOW_SECONDS
    ) {
      const dedupeKey = `${todayIso}::start::${lesson.id}::${lesson.startTime}`;
      if (alreadySentKeys.has(dedupeKey)) {
        continue;
      }

      return {
        dedupeKey,
        lesson,
        elapsedSeconds,
        payload: buildLessonNotificationPayload(
          lesson,
          elapsedSeconds,
          settings,
          unitSingular
        ),
      };
    }
  }

  return null;
}

export function makeSampleLessonNotification(
  lessons: NumberedLesson[],
  settings?: NotificationSettings,
  unitSingular = 'пара'
): LessonNotificationPayload {
  const sample: NumberedLesson = lessons[0] ?? {
    id: 'sample-2',
    pairNumber: 2,
    lessonNumber: 2,
    studentOrder: 1,
    startTime: '10:40',
    endTime: '12:10',
    subject: 'ТехМаш',
    rawRoom: '407 Ф',
    campus: 'ФБФО',
    buildingCode: 'Ф',
    room: '407 Ф',
  };
  return buildLessonNotificationPayload(sample, 0, settings, unitSingular);
}

function stableAlarmId(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 900_000) + 10_000;
}

function parseIsoDateTimeToMs(dateIso: string, hhmm: string): number | null {
  const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  const tMatch = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!dMatch || !tMatch) return null;
  const dt = new Date(
    Number(dMatch[1]),
    Number(dMatch[2]) - 1,
    Number(dMatch[3]),
    Number(tMatch[1]),
    Number(tMatch[2]),
    0,
    0
  );
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function buildUpcomingLessonAlarms(
  todayIso: string,
  weekSchedule: WeekSchedule,
  overrides: Record<string, DayOverride>,
  now: Date,
  settings: NotificationSettings,
  daysAhead = 3,
  unitSingular = 'пара',
  weekMeta?: ScheduleWeekMeta | null
): ScheduledLessonAlarmItem[] {
  if (!settings.enabled) return [];

  const nowMs = now.getTime();
  const out: ScheduledLessonAlarmItem[] = [];

  for (let offset = 0; offset <= daysAhead; offset += 1) {
    const dateIso = addDaysToIsoDate(todayIso, offset);
    const { lessons } = getEffectiveDaySchedule(dateIso, weekSchedule, overrides, weekMeta);

    for (const lesson of lessons) {
      const triggerAtMs = parseIsoDateTimeToMs(dateIso, lesson.startTime);
      if (!triggerAtMs || triggerAtMs <= nowMs) continue;

      const payload = buildLessonNotificationPayload(
        lesson,
        0,
        settings,
        unitSingular
      );
      out.push({
        id: stableAlarmId(`${dateIso}::${lesson.id}::${lesson.startTime}`),
        triggerAtMs,
        dateIso,
        startTime: lesson.startTime,
        overlayTitle: payload.overlayTitle,
        overlayBody: payload.overlayBody,
        fullTitle: payload.fullTitle,
        fullBody: payload.fullBody,
      });
    }
  }

  return out.sort((a, b) => a.triggerAtMs - b.triggerAtMs).slice(0, 24);
}
