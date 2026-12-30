import type { HomeworkItem, TaskCategory, TaskGrade, TaskPriority } from '../types/homework';
import type {
  AttendanceMap,
  DayOverride,
  LectureRecord,
  ScheduleWeekMeta,
  WeekSchedule,
  WeekdayKey,
} from '../types/schedule';
import {
  formatDateRu,
  formatRelativeDueLabel,
  getDaysUntilDue,
  getEffectiveTaskGrade,
  getNumericGradeValue,
  getTaskCategory,
  getWorkCounts,
} from './homeworkLogic';
import {
  getEffectiveDaySchedule,
  getWeekdayKeyFromIsoDate,
  timeToMinutes,
} from './scheduleLogic';

export const WEEKDAY_ORDER: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const WEEKDAY_SHORT_RU: Record<WeekdayKey, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};

export const WEEKDAY_FULL_RU: Record<WeekdayKey, string> = {
  mon: 'Понедельник',
  tue: 'Вторник',
  wed: 'Среда',
  thu: 'Четверг',
  fri: 'Пятница',
  sat: 'Суббота',
  sun: 'Воскресенье',
};

export interface DistributionSlice {
  id: string;
  label: string;
  value: number;
  color: string;
  sublabel?: string;
}

export interface WeekdayLoadPoint {
  key: WeekdayKey;
  shortLabel: string;
  fullLabel: string;
  lessonsCount: number;
  durationHours: number;
  firstStart: string | null;
  lastEnd: string | null;
  absentHours: number;
  excusedHours: number;
}

export interface SubjectBreakdownRow {
  subjectKey: string;
  subject: string;
  totalTasks: number;
  activeTasks: number;
  worksCompleted: number;
  worksInProgress: number;
  worksNotDone: number;
  worksRemaining: number;
  totalWorks: number;
  completionPct: number;
  gradedCount: number;
  averageGrade: number | null;
  lecturesCount: number;
  absentHours: number;
  unexcusedHours: number;
  excusedHours: number;
}

export interface GradeDistributionPoint {
  grade: TaskGrade;
  count: number;
  color: string;
}

export interface GradeDistributionSummary {
  points: GradeDistributionPoint[];
  totalGraded: number;
  numericCount: number;
  averageNumeric: number | null;
  passingRatePct: number | null;
}

export type DeadlineUrgencyBucket = 'overdue' | 'today' | 'week' | 'later' | 'noDate';

export interface DeadlineRow {
  id: string;
  subject: string;
  description: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: HomeworkItem['status'];
  dueDate: string | null;
  dueDateFormatted: string;
  daysUntil: number | null;
  relativeLabel: string;
  bucket: DeadlineUrgencyBucket;
  remainingWorks: number;
  totalWorks: number | null;
}

export interface AbsenceLogRow {
  key: string;
  dateIso: string;
  dateFormatted: string;
  weekdayShort: string;
  subject: string;
  timeRange: string;
  pairNumber: number | null;
  certificate: boolean;
}

function normalizeSubjectKey(raw: string): string {
  return raw.trim().toLocaleLowerCase('ru').replace(/\s+/g, ' ');
}

function parseAttendanceKey(key: string): { dateIso: string; lessonId: string } | null {
  const sep = key.indexOf('::');
  if (sep <= 0) return null;
  const dateIso = key.slice(0, sep);
  const lessonId = key.slice(sep + 2);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !lessonId) return null;
  return { dateIso, lessonId };
}

function resolveLessonForAttendance(
  dateIso: string,
  lessonId: string,
  weekSchedule: WeekSchedule,
  overrides: Record<string, DayOverride>,
  weekMeta?: ScheduleWeekMeta | null
) {
  const day = getEffectiveDaySchedule(dateIso, weekSchedule, overrides, weekMeta);
  const found = day.lessons.find((l) => l.id === lessonId);
  if (found) return found;
  const rawOverride = overrides[dateIso]?.lessons.find((l) => l.id === lessonId);
  if (rawOverride) return rawOverride;
  const weekdayKey = getWeekdayKeyFromIsoDate(dateIso);
  const fallback = weekSchedule[weekdayKey]?.find((l) => l.id === lessonId);
  if (fallback) return fallback;
  return null;
}

export function buildWorkStatusDistribution(items: HomeworkItem[]): DistributionSlice[] {
  let completed = 0;
  let inProgress = 0;
  let notDone = 0;

  for (const item of items) {
    if (item.status === 'Не требуется') continue;
    const c = getWorkCounts(item);
    completed += c.completed;
    inProgress += c.inProgress;
    notDone += c.notDone;
  }

  return [
    { id: 'completed', label: 'Сдано', value: completed, color: '#10b981' },
    { id: 'inProgress', label: 'В работе', value: inProgress, color: '#2563eb' },
    { id: 'notDone', label: 'Не сделано', value: notDone, color: '#e11d48' },
  ];
}

export function buildTaskCategoryDistribution(items: HomeworkItem[]): DistributionSlice[] {
  const counts: Record<TaskCategory, { active: number; total: number }> = {
    homework: { active: 0, total: 0 },
    debt: { active: 0, total: 0 },
    activity: { active: 0, total: 0 },
  };

  for (const item of items) {
    const cat = getTaskCategory(item);
    counts[cat].total += 1;
    if (item.status === 'В работе' || item.status === 'Не сделано') {
      counts[cat].active += 1;
    }
  }

  return [
    {
      id: 'homework',
      label: 'ДЗ',
      value: counts.homework.total,
      color: '#2563eb',
      sublabel: `активных: ${counts.homework.active}`,
    },
    {
      id: 'debt',
      label: 'Долги',
      value: counts.debt.total,
      color: '#e11d48',
      sublabel: `активных: ${counts.debt.active}`,
    },
    {
      id: 'activity',
      label: 'Дела',
      value: counts.activity.total,
      color: '#f59e0b',
      sublabel: `активных: ${counts.activity.active}`,
    },
  ];
}

export function buildWeekdayLoadSeries(
  weekSchedule: WeekSchedule,
  attendance: AttendanceMap
): WeekdayLoadPoint[] {
  const absentByDay: Record<WeekdayKey, { total: number; excused: number }> = {
    mon: { total: 0, excused: 0 },
    tue: { total: 0, excused: 0 },
    wed: { total: 0, excused: 0 },
    thu: { total: 0, excused: 0 },
    fri: { total: 0, excused: 0 },
    sat: { total: 0, excused: 0 },
    sun: { total: 0, excused: 0 },
  };

  for (const [key, entry] of Object.entries(attendance)) {
    if (!entry?.absent) continue;
    const parsed = parseAttendanceKey(key);
    if (!parsed) continue;
    const wk = getWeekdayKeyFromIsoDate(parsed.dateIso);
    absentByDay[wk].total += 1;
    if (entry.certificate) absentByDay[wk].excused += 1;
  }

  return WEEKDAY_ORDER.map((key) => {
    const lessons = [...(weekSchedule[key] ?? [])].sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );
    let totalMinutes = 0;
    for (const lesson of lessons) {
      const start = timeToMinutes(lesson.startTime);
      const end = timeToMinutes(lesson.endTime);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        totalMinutes += end - start;
      }
    }
    return {
      key,
      shortLabel: WEEKDAY_SHORT_RU[key],
      fullLabel: WEEKDAY_FULL_RU[key],
      lessonsCount: lessons.length,
      durationHours: Math.round((totalMinutes / 60) * 10) / 10,
      firstStart: lessons[0]?.startTime ?? null,
      lastEnd: lessons[lessons.length - 1]?.endTime ?? null,
      absentHours: absentByDay[key].total,
      excusedHours: absentByDay[key].excused,
    };
  });
}

export function buildGradeDistribution(items: HomeworkItem[]): GradeDistributionSummary {
  const ordered: Array<{ grade: TaskGrade; color: string }> = [
    { grade: '5', color: '#10b981' },
    { grade: '4', color: '#2563eb' },
    { grade: '3', color: '#f59e0b' },
    { grade: '2', color: '#e11d48' },
    { grade: 'Зачёт', color: '#0d9488' },
    { grade: 'Незачёт', color: '#be123c' },
  ];

  const counts = new Map<TaskGrade, number>();
  for (const entry of ordered) counts.set(entry.grade, 0);

  let numericSum = 0;
  let numericCount = 0;
  let passingCount = 0;
  let totalGraded = 0;

  for (const item of items) {
    const grade = getEffectiveTaskGrade(item);
    if (!grade) continue;
    totalGraded += 1;
    counts.set(grade, (counts.get(grade) ?? 0) + 1);
    const num = getNumericGradeValue(grade);
    if (num !== null) {
      numericSum += num;
      numericCount += 1;
    }
    if (grade === '5' || grade === '4' || grade === '3' || grade === 'Зачёт') {
      passingCount += 1;
    }
  }

  return {
    points: ordered.map(({ grade, color }) => ({
      grade,
      count: counts.get(grade) ?? 0,
      color,
    })),
    totalGraded,
    numericCount,
    averageNumeric:
      numericCount > 0 ? Math.round((numericSum / numericCount) * 100) / 100 : null,
    passingRatePct:
      totalGraded > 0 ? Math.round((passingCount / totalGraded) * 100) : null,
  };
}

export function buildAbsenceLogRows(
  attendance: AttendanceMap,
  weekSchedule: WeekSchedule,
  overrides: Record<string, DayOverride>,
  weekMeta?: ScheduleWeekMeta | null
): AbsenceLogRow[] {
  const rows: AbsenceLogRow[] = [];

  for (const [key, entry] of Object.entries(attendance)) {
    if (!entry?.absent) continue;
    const parsed = parseAttendanceKey(key);
    if (!parsed) continue;
    const lesson = resolveLessonForAttendance(
      parsed.dateIso,
      parsed.lessonId,
      weekSchedule,
      overrides,
      weekMeta
    );
    const wk = getWeekdayKeyFromIsoDate(parsed.dateIso);
    const pairNumber: number | null =
      lesson && 'lessonNumber' in lesson && typeof lesson.lessonNumber === 'number'
        ? lesson.lessonNumber
        : lesson?.pairNumber ?? null;

    rows.push({
      key,
      dateIso: parsed.dateIso,
      dateFormatted: formatDateRu(parsed.dateIso),
      weekdayShort: WEEKDAY_SHORT_RU[wk],
      subject: lesson?.subject?.trim() || 'Занятие из архива',
      timeRange:
        lesson?.startTime && lesson?.endTime
          ? `${lesson.startTime}–${lesson.endTime}`
          : '—',
      pairNumber,
      certificate: Boolean(entry.certificate),
    });
  }

  return rows.sort((a, b) => {
    const d = b.dateIso.localeCompare(a.dateIso);
    if (d !== 0) return d;
    return (a.pairNumber ?? 99) - (b.pairNumber ?? 99);
  });
}

export function buildSubjectBreakdown(
  items: HomeworkItem[],
  lectures: LectureRecord[],
  attendance: AttendanceMap,
  weekSchedule: WeekSchedule,
  overrides: Record<string, DayOverride>,
  weekMeta?: ScheduleWeekMeta | null
): SubjectBreakdownRow[] {
  interface MutableRow extends SubjectBreakdownRow {
    numericSum: number;
    numericCount: number;
  }

  const map = new Map<string, MutableRow>();

  const ensureRow = (rawSubject: string): MutableRow => {
    const display = rawSubject.trim() || 'Без предмета';
    const key = normalizeSubjectKey(display);
    let existing = map.get(key);
    if (!existing) {
      existing = {
        subjectKey: key,
        subject: display,
        totalTasks: 0,
        activeTasks: 0,
        worksCompleted: 0,
        worksInProgress: 0,
        worksNotDone: 0,
        worksRemaining: 0,
        totalWorks: 0,
        completionPct: 0,
        gradedCount: 0,
        averageGrade: null,
        lecturesCount: 0,
        absentHours: 0,
        unexcusedHours: 0,
        excusedHours: 0,
        numericSum: 0,
        numericCount: 0,
      };
      map.set(key, existing);
    }
    return existing;
  };

  for (const item of items) {
    const row = ensureRow(item.subject);
    row.totalTasks += 1;

    if (item.status !== 'Не требуется') {
      const c = getWorkCounts(item);
      row.worksCompleted += c.completed;
      if (item.status === 'В работе' || item.status === 'Не сделано') {
        row.activeTasks += 1;
        row.worksInProgress += c.inProgress;
        row.worksNotDone += c.notDone;
        row.worksRemaining += c.inProgress + c.notDone;
      }
    }

    const grade = getEffectiveTaskGrade(item);
    if (grade) {
      row.gradedCount += 1;
      const num = getNumericGradeValue(grade);
      if (num !== null) {
        row.numericSum += num;
        row.numericCount += 1;
      }
    }
  }

  for (const lecture of lectures) {
    const row = ensureRow(lecture.subject);
    row.lecturesCount += 1;
  }

  const absenceRows = buildAbsenceLogRows(attendance, weekSchedule, overrides, weekMeta);
  for (const abs of absenceRows) {
    const row = ensureRow(abs.subject);
    row.absentHours += 1;
    if (abs.certificate) {
      row.excusedHours += 1;
    } else {
      row.unexcusedHours += 1;
    }
  }

  const result: SubjectBreakdownRow[] = [];
  for (const row of map.values()) {
    const totalWorks = row.worksCompleted + row.worksRemaining;
    const completionPct =
      totalWorks > 0 ? Math.round((row.worksCompleted / totalWorks) * 100) : 0;
    const averageGrade =
      row.numericCount > 0
        ? Math.round((row.numericSum / row.numericCount) * 100) / 100
        : null;
    result.push({
      subjectKey: row.subjectKey,
      subject: row.subject,
      totalTasks: row.totalTasks,
      activeTasks: row.activeTasks,
      worksCompleted: row.worksCompleted,
      worksInProgress: row.worksInProgress,
      worksNotDone: row.worksNotDone,
      worksRemaining: row.worksRemaining,
      totalWorks,
      completionPct,
      gradedCount: row.gradedCount,
      averageGrade,
      lecturesCount: row.lecturesCount,
      absentHours: row.absentHours,
      unexcusedHours: row.unexcusedHours,
      excusedHours: row.excusedHours,
    });
  }

  return result.sort((a, b) => {
    if (b.worksRemaining !== a.worksRemaining) return b.worksRemaining - a.worksRemaining;
    if (b.absentHours !== a.absentHours) return b.absentHours - a.absentHours;
    return a.subject.localeCompare(b.subject, 'ru');
  });
}

export function buildDeadlineRows(
  items: HomeworkItem[],
  referenceDate: string
): DeadlineRow[] {
  const rows: DeadlineRow[] = [];

  for (const item of items) {
    if (item.status !== 'В работе' && item.status !== 'Не сделано') continue;
    const counts = getWorkCounts(item);
    const remainingWorks = counts.inProgress + counts.notDone;
    const daysUntil = getDaysUntilDue(item.dueDate, referenceDate);

    let bucket: DeadlineUrgencyBucket;
    if (daysUntil === null) {
      bucket = 'noDate';
    } else if (daysUntil < 0) {
      bucket = 'overdue';
    } else if (daysUntil === 0) {
      bucket = 'today';
    } else if (daysUntil <= 7) {
      bucket = 'week';
    } else {
      bucket = 'later';
    }

    rows.push({
      id: item.id,
      subject: item.subject,
      description: item.description,
      category: getTaskCategory(item),
      priority: item.priority,
      status: item.status,
      dueDate: item.dueDate,
      dueDateFormatted: formatDateRu(item.dueDate),
      daysUntil,
      relativeLabel: formatRelativeDueLabel(item.dueDate, item.status, referenceDate) || 'без срока',
      bucket,
      remainingWorks,
      totalWorks: counts.total,
    });
  }

  return rows.sort((a, b) => {
    if (a.daysUntil !== null && b.daysUntil !== null) {
      if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    } else if (a.daysUntil !== null) {
      return -1;
    } else if (b.daysUntil !== null) {
      return 1;
    }
    if (b.remainingWorks !== a.remainingWorks) return b.remainingWorks - a.remainingWorks;
    return a.subject.localeCompare(b.subject, 'ru');
  });
}
