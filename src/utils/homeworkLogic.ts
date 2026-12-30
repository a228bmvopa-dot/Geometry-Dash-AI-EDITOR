import type {
  HomeworkItem,
  SortMode,
  TaskCategory,
  TaskGrade,
  TaskPriority,
  TaskStatus,
  WorkCountBucket,
} from '../types/homework';

export const TASK_GRADE_OPTIONS: TaskGrade[] = [
  '5',
  '4',
  '3',
  '2',
  'Зачёт',
  'Незачёт',
];

const DEBT_KEYWORDS_RE =
  /долг|задолжен|закрыт|сдать|сдач|контрольн|практическ|практ\.|лаб|зач[её]т|экзамен|пересда|курсов|реферат|рисун|презентац|рисунок|киир/i;

const HOMEWORK_KEYWORDS_RE =
  /конспект|выучить|повторить|прочитать|учить|тетрад|домашн|дз\b|параграф|упражнен|подготовить|перевод|слова/i;

const ACTIVITY_KEYWORDS_RE =
  /экскурс|круж|секц|труб[аеуы]|музык|репетиц|мероприят|олимпиад|конференц|собрани|волонт[её]р|дежурств|выставк|музе|театр|поездк|трениров|концерт|справк|медосмотр|академи/i;

export function getTaskCategoryLabel(
  category: TaskCategory,
  short = false
): string {
  switch (category) {
    case 'homework':
      return short ? 'ДЗ' : 'Домашнее задание';
    case 'debt':
      return short ? 'Долг' : 'Задолженность';
    case 'activity':
      return short ? 'Дело' : 'Дело в академии';
  }
}

export function inferTaskCategoryFromText(text: string): TaskCategory {
  const normalized = text.trim();
  if (!normalized) return 'homework';
  if (ACTIVITY_KEYWORDS_RE.test(normalized)) {
    return 'activity';
  }
  if (HOMEWORK_KEYWORDS_RE.test(normalized) && !/закрыть\s+долг/i.test(normalized)) {
    return 'homework';
  }
  if (DEBT_KEYWORDS_RE.test(normalized)) {
    return 'debt';
  }
  return 'homework';
}

export function getTaskCategory(
  item: Pick<HomeworkItem, 'category' | 'status' | 'description' | 'notes'>
): TaskCategory {
  if (
    item.category === 'homework' ||
    item.category === 'debt' ||
    item.category === 'activity'
  ) {
    return item.category;
  }
  if (item.status === 'Не сделано') {
    return 'debt';
  }
  const combined = `${item.description ?? ''} ${item.notes ?? ''}`;
  if (ACTIVITY_KEYWORDS_RE.test(combined)) {
    return 'activity';
  }
  if (DEBT_KEYWORDS_RE.test(combined)) {
    return 'debt';
  }
  if (HOMEWORK_KEYWORDS_RE.test(combined)) {
    return 'homework';
  }
  return 'debt';
}

export function canTaskHaveGrade(
  item: Pick<HomeworkItem, 'category' | 'status' | 'description' | 'notes'>
): boolean {
  if (item.status === 'Не требуется') return false;
  const cat = getTaskCategory(item);
  return cat === 'homework' || cat === 'debt';
}

export function getEffectiveTaskGrade(item: HomeworkItem): TaskGrade | null {
  if (!canTaskHaveGrade(item)) return null;
  if (item.grade && TASK_GRADE_OPTIONS.includes(item.grade)) {
    return item.grade;
  }
  return null;
}

export function isPassingGrade(grade: TaskGrade): boolean {
  return grade === '5' || grade === '4' || grade === '3' || grade === 'Зачёт';
}

export function getNumericGradeValue(grade: TaskGrade | null): number | null {
  switch (grade) {
    case '5':
      return 5;
    case '4':
      return 4;
    case '3':
      return 3;
    case '2':
      return 2;
    default:
      return null;
  }
}

export interface GradeStats {
  gradedCount: number;
  numericCount: number;
  averageNumeric: number | null;
  zachetCount: number;
  nezachetCount: number;
}

export function computeGradeStats(items: HomeworkItem[]): GradeStats {
  let numericSum = 0;
  let numericCount = 0;
  let zachetCount = 0;
  let nezachetCount = 0;

  for (const item of items) {
    const grade = getEffectiveTaskGrade(item);
    if (!grade) continue;
    const num = getNumericGradeValue(grade);
    if (num !== null) {
      numericSum += num;
      numericCount += 1;
    } else if (grade === 'Зачёт') {
      zachetCount += 1;
    } else if (grade === 'Незачёт') {
      nezachetCount += 1;
    }
  }

  return {
    gradedCount: numericCount + zachetCount + nezachetCount,
    numericCount,
    averageNumeric:
      numericCount > 0 ? Math.round((numericSum / numericCount) * 100) / 100 : null,
    zachetCount,
    nezachetCount,
  };
}

export function formatAverageGrade(avg: number | null): string {
  if (avg === null || !Number.isFinite(avg)) return '—';
  return avg
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/(\.\d)0$/, '$1');
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  Срочно: 0,
  Высокий: 1,
  Средний: 2,
  Низкий: 3,
  Закрыто: 4,
};

const STATUS_RANK: Record<TaskStatus, number> = {
  'В работе': 0,
  'Не сделано': 1,
  Сдано: 2,
  'Не требуется': 3,
};

export function formatDateRu(isoDate: string | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${day}.${month}.${year}`;
}

export function parseDateRuToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '—') return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) return trimmed;

  const ruMatch = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?$/.exec(trimmed);
  if (!ruMatch) return null;

  const day = ruMatch[1].padStart(2, '0');
  const month = ruMatch[2].padStart(2, '0');
  let year = ruMatch[3] ?? '2026';
  if (year.length === 2) {
    year = `20${year}`;
  }
  const d = Number(day);
  const m = Number(month);
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  return `${year}-${month}-${day}`;
}

export function getDaysUntilDue(
  dueDate: string | null,
  referenceDateStr = '2026-11-30'
): number | null {
  if (!dueDate) return null;
  const dueMs = Date.parse(`${dueDate}T00:00:00Z`);
  const refMs = Date.parse(`${referenceDateStr}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(refMs)) return null;
  return Math.round((dueMs - refMs) / 86_400_000);
}

export function formatRelativeDueLabel(
  dueDate: string | null,
  status: TaskStatus,
  referenceDateStr = '2026-11-30'
): string {
  if (status === 'Сдано' || status === 'Не требуется' || !dueDate) {
    return '';
  }
  const days = getDaysUntilDue(dueDate, referenceDateStr);
  if (days === null) return '';
  if (days === -1) return 'вчера';
  if (days === -2) return 'позавчера';
  if (days < -2) return `${Math.abs(days)} дн. назад`;
  if (days === 0) return 'сегодня';
  if (days === 1) return 'завтра';
  if (days === 2) return 'послезавтра';
  if (days <= 6) return `через ${days} дн.`;
  if (days <= 13) return 'на след. неделе';
  return `через ${days} дн.`;
}

export interface WorkCountsBreakdown {
  total: number | null;
  inProgress: number;
  completed: number;
  notDone: number;
}

function clampNonNegativeInt(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

/**
 * Resolves exact per-work breakdown ("В работе", "Завершено", "Не сделано")
 * with full backward compatibility for legacy HomeworkItems lacking explicit fields.
 */
export function getWorkCounts(item: HomeworkItem): WorkCountsBreakdown {
  if (item.status === 'Не требуется') {
    return {
      total: item.totalCount,
      inProgress: 0,
      completed: 0,
      notDone: 0,
    };
  }

  const hasExplicit =
    typeof item.inProgressCount === 'number' || typeof item.notDoneCount === 'number';

  if (hasExplicit) {
    let completed = clampNonNegativeInt(item.completedCount);
    let inProgress = clampNonNegativeInt(item.inProgressCount);
    let notDone = clampNonNegativeInt(item.notDoneCount);

    if (item.totalCount === null || item.totalCount <= 0) {
      return {
        total: item.totalCount,
        inProgress,
        completed,
        notDone,
      };
    }

    const total = Math.max(Math.floor(item.totalCount), inProgress + completed + notDone);
    const sum = inProgress + completed + notDone;
    if (sum < total) {
      const remainder = total - sum;
      if (item.status === 'Не сделано' && inProgress === 0) {
        notDone += remainder;
      } else if (item.status === 'Сдано' && inProgress === 0 && notDone === 0) {
        completed += remainder;
      } else {
        inProgress += remainder;
      }
    }

    return { total, inProgress, completed, notDone };
  }

  if (item.totalCount !== null && item.totalCount > 0) {
    const total = Math.floor(item.totalCount);
    if (item.status === 'Сдано') {
      return { total, inProgress: 0, completed: total, notDone: 0 };
    }
    const completed = Math.min(clampNonNegativeInt(item.completedCount), total);
    const remaining = Math.max(0, total - completed);
    if (item.status === 'Не сделано') {
      return { total, inProgress: 0, completed, notDone: remaining };
    }
    return { total, inProgress: remaining, completed, notDone: 0 };
  }

  const completed = clampNonNegativeInt(item.completedCount);
  if (item.status === 'Сдано') {
    return { total: null, inProgress: 0, completed: Math.max(1, completed), notDone: 0 };
  }
  if (item.status === 'Не сделано') {
    return { total: null, inProgress: 0, completed, notDone: 1 };
  }
  return { total: null, inProgress: 1, completed, notDone: 0 };
}

export function deriveStatusFromCounts(counts: WorkCountsBreakdown): TaskStatus {
  if (counts.inProgress === 0 && counts.notDone === 0) {
    return counts.completed > 0 ? 'Сдано' : 'В работе';
  }
  if (counts.inProgress === 0 && counts.notDone > 0) {
    return 'Не сделано';
  }
  return 'В работе';
}

export function applyWorkCounts(
  item: HomeworkItem,
  nextCounts: WorkCountsBreakdown,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  const inProgress = clampNonNegativeInt(nextCounts.inProgress);
  const completed = clampNonNegativeInt(nextCounts.completed);
  const notDone = clampNonNegativeInt(nextCounts.notDone);
  const sum = inProgress + completed + notDone;

  const total =
    nextCounts.total === null ? null : Math.max(1, Math.floor(nextCounts.total), sum);

  const normalized: WorkCountsBreakdown = {
    total,
    inProgress,
    completed,
    notDone,
  };

  const nextStatus = deriveStatusFromCounts(normalized);
  const nextPriority: TaskPriority =
    nextStatus === 'Сдано'
      ? 'Закрыто'
      : item.priority === 'Закрыто'
        ? inferPriorityFromDueDate(item.dueDate, referenceDateStr)
        : item.priority;

  const nextSubtasks = item.subtasks.map((sub, idx) => ({
    ...sub,
    done: idx < completed,
  }));

  return {
    ...item,
    totalCount: total,
    completedCount: completed,
    inProgressCount: inProgress,
    notDoneCount: notDone,
    status: nextStatus,
    priority: nextPriority,
    subtasks: nextSubtasks,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Adjusts one work bucket ("В работе", "Завершено", "Не сделано") by delta (+1 or -1)
 * while automatically keeping total and peer buckets consistent.
 */
export function adjustWorkBucket(
  item: HomeworkItem,
  bucket: WorkCountBucket,
  delta: number,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  if (delta === 0) return item;

  if (item.status === 'Не требуется') {
    if (delta < 0) return item;
    const initialTotal =
      item.totalCount !== null && item.totalCount > 0 ? item.totalCount : 1;
    const base: WorkCountsBreakdown = {
      total: item.totalCount !== null ? Math.max(1, initialTotal) : null,
      inProgress: bucket === 'inProgress' ? initialTotal : 0,
      completed: bucket === 'completed' ? 1 : 0,
      notDone: bucket === 'notDone' ? initialTotal : 0,
    };
    if (bucket === 'completed' && initialTotal > 1) {
      base.inProgress = initialTotal - 1;
    }
    return applyWorkCounts(item, base, referenceDateStr);
  }

  const cur = getWorkCounts(item);
  let { total, inProgress, completed, notDone } = cur;
  const steps = Math.abs(Math.trunc(delta));
  const dir = delta > 0 ? 1 : -1;

  for (let i = 0; i < steps; i += 1) {
    if (dir > 0) {
      if (bucket === 'inProgress') {
        if (notDone > 0) {
          notDone -= 1;
          inProgress += 1;
        } else if (completed > 0 && total !== null) {
          completed -= 1;
          inProgress += 1;
        } else {
          inProgress += 1;
          if (total !== null) total += 1;
        }
      } else if (bucket === 'completed') {
        if (inProgress > 0) {
          inProgress -= 1;
          completed += 1;
        } else if (notDone > 0) {
          notDone -= 1;
          completed += 1;
        } else if (total === null) {
          completed += 1;
        }
      } else {
        // bucket === 'notDone'
        if (inProgress > 0) {
          inProgress -= 1;
          notDone += 1;
        } else if (completed > 0) {
          completed -= 1;
          notDone += 1;
        } else {
          notDone += 1;
          if (total !== null) total += 1;
        }
      }
    } else {
      // dir < 0
      if (bucket === 'inProgress') {
        if (inProgress > 0) {
          inProgress -= 1;
          if (total !== null) {
            notDone += 1;
          }
        }
      } else if (bucket === 'completed') {
        if (completed > 0) {
          completed -= 1;
          inProgress += 1;
        }
      } else {
        // bucket === 'notDone'
        if (notDone > 0) {
          notDone -= 1;
          if (total !== null || (inProgress === 0 && completed === 0)) {
            inProgress += 1;
          }
        }
      }
    }
  }

  return applyWorkCounts(
    item,
    { total, inProgress, completed, notDone },
    referenceDateStr
  );
}

/**
 * Displays how many works are currently "В работе" (e.g. "3/3", "1/3", or "—" if 0 / closed).
 */
export function getInProgressDisplay(item: HomeworkItem): string {
  if (item.status === 'Сдано' || item.status === 'Не требуется') {
    return '—';
  }
  const counts = getWorkCounts(item);
  if (counts.inProgress <= 0) {
    return '—';
  }
  if (counts.total === null || counts.total <= 0) {
    return String(counts.inProgress);
  }
  return `${counts.inProgress}/${counts.total}`;
}

/**
 * Displays how many works are "Завершено" (e.g. "1/3", "0/3", or "—" for "Не требуется").
 */
export function getCompletedDisplay(item: HomeworkItem): string {
  if (item.status === 'Не требуется') {
    return '—';
  }
  const counts = getWorkCounts(item);
  if (counts.total === null || counts.total <= 0) {
    return String(counts.completed);
  }
  return `${counts.completed}/${counts.total}`;
}

/**
 * Displays how many works are "Не сделано" (e.g. "1/3", "2/3", or "—" if 0 / closed).
 */
export function getNotDoneDisplay(item: HomeworkItem): string {
  if (item.status === 'Сдано' || item.status === 'Не требуется') {
    return '—';
  }
  const counts = getWorkCounts(item);
  if (counts.notDone <= 0) {
    return '—';
  }
  if (counts.total === null || counts.total <= 0) {
    return String(counts.notDone);
  }
  return `${counts.notDone}/${counts.total}`;
}

export function inferPriorityFromDueDate(
  dueDate: string | null,
  referenceDateStr = '2026-11-30'
): TaskPriority {
  const days = getDaysUntilDue(dueDate, referenceDateStr);
  if (days === null) return 'Средний';
  if (days <= 2) return 'Срочно';
  if (days <= 10) return 'Высокий';
  return 'Средний';
}

export function updateItemProgress(
  item: HomeworkItem,
  delta: number,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  if (item.status === 'Не требуется') {
    return item;
  }
  return adjustWorkBucket(item, 'completed', delta, referenceDateStr);
}

export function markItemDone(item: HomeworkItem): HomeworkItem {
  if (item.status === 'Не требуется') return item;
  const counts = getWorkCounts(item);
  const completedCount =
    counts.total !== null && counts.total > 0
      ? counts.total
      : Math.max(1, counts.completed + counts.inProgress + counts.notDone);
  return {
    ...item,
    completedCount,
    inProgressCount: 0,
    notDoneCount: 0,
    status: 'Сдано',
    priority: 'Закрыто',
    subtasks: item.subtasks.map((s) => ({ ...s, done: true })),
    updatedAt: new Date().toISOString(),
  };
}

export function reopenItem(
  item: HomeworkItem,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  const cur = getWorkCounts(item);
  if (item.status === 'Не требуется') {
    const inProg = cur.total !== null && cur.total > 0 ? cur.total : 1;
    return {
      ...item,
      inProgressCount: inProg,
      completedCount: 0,
      notDoneCount: 0,
      status: 'В работе',
      priority: inferPriorityFromDueDate(item.dueDate, referenceDateStr),
      subtasks: item.subtasks.map((s) => ({ ...s, done: false })),
      updatedAt: new Date().toISOString(),
    };
  }

  let nextInProgress = cur.inProgress + cur.notDone;
  let nextCompleted = cur.completed;
  if (nextInProgress === 0 && nextCompleted > 0) {
    nextCompleted -= 1;
    nextInProgress = 1;
  } else if (nextInProgress === 0) {
    nextInProgress = 1;
  }

  return applyWorkCounts(
    item,
    {
      total: cur.total,
      inProgress: nextInProgress,
      completed: nextCompleted,
      notDone: 0,
    },
    referenceDateStr
  );
}

export function changeItemStatus(
  item: HomeworkItem,
  nextStatus: TaskStatus,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  if (nextStatus === item.status) {
    return item;
  }

  const cur = getWorkCounts(item);

  if (nextStatus === 'Сдано') {
    if (item.status === 'Не требуется') {
      const completedCount =
        item.totalCount !== null && item.totalCount > 0 ? item.totalCount : 1;
      return {
        ...item,
        status: 'Сдано',
        priority: 'Закрыто',
        completedCount,
        inProgressCount: 0,
        notDoneCount: 0,
        subtasks: item.subtasks.map((s) => ({ ...s, done: true })),
        updatedAt: new Date().toISOString(),
      };
    }
    return markItemDone(item);
  }

  if (nextStatus === 'Не требуется') {
    return {
      ...item,
      status: 'Не требуется',
      priority: 'Закрыто',
      grade: null,
      completedCount: 0,
      inProgressCount: 0,
      notDoneCount: 0,
      subtasks: item.subtasks.map((s) => ({ ...s, done: false })),
      updatedAt: new Date().toISOString(),
    };
  }

  if (nextStatus === 'Не сделано') {
    let nextCompleted = cur.completed;
    let nextNotDone = cur.inProgress + cur.notDone;
    if (nextNotDone === 0) {
      if (cur.total !== null && cur.total > 0) {
        nextCompleted = 0;
        nextNotDone = cur.total;
      } else {
        nextNotDone = 1;
      }
    }
    return applyWorkCounts(
      item,
      {
        total: cur.total,
        inProgress: 0,
        completed: nextCompleted,
        notDone: nextNotDone,
      },
      referenceDateStr
    );
  }

  return reopenItem(item, referenceDateStr);
}

/**
 * Sets or clears an academic grade on a homework/debt item and keeps status/counts
 * logically consistent:
 * - Clearing (null) removes only the grade without overwriting user counts.
 * - Single-work passing grades (5/4/3/Зачёт) auto-complete to "Сдано".
 * - Failing grades (2/Незачёт) mark single-work items as "Не сделано" and reopen
 *   closed multi-work items so a failed result never masquerades as "Сдано".
 */
export function setTaskGrade(
  item: HomeworkItem,
  nextGrade: TaskGrade | null,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  if (!canTaskHaveGrade(item)) {
    return item.grade ? { ...item, grade: null } : item;
  }

  if (nextGrade === null) {
    return {
      ...item,
      grade: null,
      updatedAt: new Date().toISOString(),
    };
  }

  const counts = getWorkCounts(item);
  const totalSum = counts.inProgress + counts.completed + counts.notDone;
  const isSingleWork =
    counts.total === 1 || (counts.total === null && totalSum <= 1);

  if (isPassingGrade(nextGrade)) {
    if (isSingleWork && item.status !== 'Сдано') {
      const done = markItemDone(item);
      return {
        ...done,
        grade: nextGrade,
      };
    }
    return {
      ...item,
      grade: nextGrade,
      updatedAt: new Date().toISOString(),
    };
  }

  // Failing grade ('2' or 'Незачёт')
  if (isSingleWork) {
    const unitTotal = counts.total ?? 1;
    const updated = applyWorkCounts(
      item,
      {
        total: counts.total === null ? null : unitTotal,
        inProgress: 0,
        completed: 0,
        notDone: unitTotal,
      },
      referenceDateStr
    );
    return {
      ...updated,
      grade: nextGrade,
    };
  }

  // Multi-work item: if it was closed ('Сдано'), reopen 1 work into 'Не сделано'
  if (item.status === 'Сдано' && counts.completed > 0) {
    const updated = applyWorkCounts(
      item,
      {
        total: counts.total,
        inProgress: 0,
        completed: counts.completed - 1,
        notDone: counts.notDone + 1,
      },
      referenceDateStr
    );
    return {
      ...updated,
      grade: nextGrade,
    };
  }

  return {
    ...item,
    grade: nextGrade,
    updatedAt: new Date().toISOString(),
  };
}

export function toggleSubtaskItem(
  item: HomeworkItem,
  subtaskId: string,
  referenceDateStr = '2026-11-30'
): HomeworkItem {
  const cur = getWorkCounts(item);
  const nextSubtasks = item.subtasks.map((sub) =>
    sub.id === subtaskId ? { ...sub, done: !sub.done } : sub
  );
  const doneCount = nextSubtasks.filter((s) => s.done).length;
  const totalCount =
    item.totalCount !== null && item.totalCount > 0
      ? Math.max(item.totalCount, nextSubtasks.length)
      : nextSubtasks.length > 0
        ? nextSubtasks.length
        : null;

  const remaining = totalCount !== null ? Math.max(0, totalCount - doneCount) : 0;
  const nextNotDone = Math.min(cur.notDone, remaining);
  const nextInProgress = Math.max(0, remaining - nextNotDone);
  const nextStatus = deriveStatusFromCounts({
    total: totalCount,
    inProgress: nextInProgress,
    completed: doneCount,
    notDone: nextNotDone,
  });

  return {
    ...item,
    completedCount: doneCount,
    inProgressCount: nextInProgress,
    notDoneCount: nextNotDone,
    totalCount: totalCount !== null && totalCount > 0 ? totalCount : item.totalCount,
    status: nextStatus,
    priority:
      nextStatus === 'Сдано'
        ? 'Закрыто'
        : item.priority === 'Закрыто'
          ? inferPriorityFromDueDate(item.dueDate, referenceDateStr)
          : item.priority,
    subtasks: nextSubtasks,
    updatedAt: new Date().toISOString(),
  };
}

const PRIORITY_POINTS: Record<TaskPriority, number> = {
  Срочно: 100,
  Высокий: 65,
  Средний: 35,
  Низкий: 15,
  Закрыто: 0,
};

/**
 * Hidden internal scoring model (never exposed in UI) combining user-assigned priority
 * and deadline proximity to determine the urgency rank before each subject name.
 */
export function computeHiddenUrgencyScore(
  item: HomeworkItem,
  referenceDateStr = '2026-11-30'
): number {
  if (item.status === 'Не требуется') return -2000;
  if (item.status === 'Сдано') return -1000;

  const prioPts = PRIORITY_POINTS[item.priority] ?? 0;
  const days = getDaysUntilDue(item.dueDate, referenceDateStr);

  let datePts = 0;
  if (days !== null) {
    if (days < 0) {
      datePts = 120 + Math.min(30, Math.abs(days) * 3);
    } else if (days === 0) {
      datePts = 100;
    } else if (days === 1) {
      datePts = 85;
    } else if (days === 2) {
      datePts = 70;
    } else if (days <= 4) {
      datePts = 50;
    } else if (days <= 7) {
      datePts = 35;
    } else if (days <= 14) {
      datePts = 20;
    } else {
      datePts = Math.max(2, 20 - Math.floor((days - 14) / 2));
    }
  }

  return prioPts + datePts;
}

/**
 * Returns 1-based urgency rank per active task id (null for closed/not-required tasks).
 */
export function computeUrgencyRanks(
  items: HomeworkItem[],
  referenceDateStr = '2026-11-30'
): Record<string, number | null> {
  const active = items
    .filter((i) => i.status === 'В работе' || i.status === 'Не сделано')
    .sort((a, b) => {
      const scoreDiff =
        computeHiddenUrgencyScore(b, referenceDateStr) -
        computeHiddenUrgencyScore(a, referenceDateStr);
      if (scoreDiff !== 0) return scoreDiff;
      if (a.dueDate && b.dueDate) {
        const d = a.dueDate.localeCompare(b.dueDate);
        if (d !== 0) return d;
      }
      return a.subject.localeCompare(b.subject, 'ru');
    });

  const ranks: Record<string, number | null> = {};
  active.forEach((item, idx) => {
    ranks[item.id] = idx + 1;
  });
  for (const item of items) {
    if (!(item.id in ranks)) {
      ranks[item.id] = null;
    }
  }
  return ranks;
}

export function sortHomeworkItems(
  items: HomeworkItem[],
  sortBy: SortMode = 'importance',
  referenceDateStr = '2026-11-30'
): HomeworkItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sortBy === 'subject') {
      return a.subject.localeCompare(b.subject, 'ru');
    }

    if (sortBy === 'dueDate') {
      const statusDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (statusDiff !== 0) return statusDiff;
      if (a.dueDate && b.dueDate) {
        const cmp = a.dueDate.localeCompare(b.dueDate);
        if (cmp !== 0) return cmp;
      } else if (a.dueDate) {
        return -1;
      } else if (b.dueDate) {
        return 1;
      }
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    }

    // Default: 'importance' uses hidden urgency score (priority + due date proximity)
    const statusDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (statusDiff !== 0) return statusDiff;

    const scoreDiff =
      computeHiddenUrgencyScore(b, referenceDateStr) -
      computeHiddenUrgencyScore(a, referenceDateStr);
    if (scoreDiff !== 0) return scoreDiff;

    if (a.dueDate && b.dueDate) {
      const dateDiff = a.dueDate.localeCompare(b.dueDate);
      if (dateDiff !== 0) return dateDiff;
    } else if (a.dueDate) {
      return -1;
    } else if (b.dueDate) {
      return 1;
    }

    return a.subject.localeCompare(b.subject, 'ru');
  });
  return copy;
}

export type DeadlineBucketId =
  | 'earlier'
  | 'tomorrow'
  | 'thisWeek'
  | 'nextWeek'
  | 'laterDecember'
  | 'closed';

export function getDeadlineBucket(
  item: HomeworkItem,
  referenceDateStr = '2026-11-30'
): DeadlineBucketId {
  if (item.status === 'Сдано' || item.status === 'Не требуется') {
    return 'closed';
  }
  const days = getDaysUntilDue(item.dueDate, referenceDateStr);
  if (days === null) return 'laterDecember';
  if (days < 0) return 'earlier';
  if (days <= 1) return 'tomorrow';
  if (days <= 6) return 'thisWeek';
  if (days <= 13) return 'nextWeek';
  return 'laterDecember';
}

export interface DashboardStats {
  totalTasks: number;
  activeTasks: number;
  closedTasks: number;
  totalWorksRemaining: number;
  totalWorksInProgress: number;
  totalWorksNotDone: number;
  totalWorksCompleted: number;
  urgentTasks: number;
}

export function computeDashboardStats(items: HomeworkItem[]): DashboardStats {
  let activeTasks = 0;
  let closedTasks = 0;
  let totalWorksRemaining = 0;
  let totalWorksInProgress = 0;
  let totalWorksNotDone = 0;
  let totalWorksCompleted = 0;
  let urgentTasks = 0;

  for (const item of items) {
    if (item.status === 'Не требуется') {
      closedTasks += 1;
      continue;
    }

    const counts = getWorkCounts(item);

    if (item.status === 'В работе' || item.status === 'Не сделано') {
      activeTasks += 1;
      if (item.priority === 'Срочно') urgentTasks += 1;
      totalWorksInProgress += counts.inProgress;
      totalWorksNotDone += counts.notDone;
      totalWorksRemaining += counts.inProgress + counts.notDone;
    } else {
      closedTasks += 1;
    }

    totalWorksCompleted += counts.completed;
  }

  return {
    totalTasks: items.length,
    activeTasks,
    closedTasks,
    totalWorksRemaining,
    totalWorksInProgress,
    totalWorksNotDone,
    totalWorksCompleted,
    urgentTasks,
  };
}

export interface QuickCommandResult {
  ok: boolean;
  message: string;
  items: HomeworkItem[];
  matchedId?: string;
}

const SUBJECT_ALIASES: Array<{ keywords: string[]; match: string }> = [
  { keywords: ['материал', 'матвед'], match: 'материаловедение' },
  { keywords: ['тех маш', 'техмаш', 'тех'], match: 'тех маш' },
  { keywords: ['систем', 'адамов'], match: 'систем' },
  { keywords: ['физр', 'физ ра', 'физк'], match: 'физ ра' },
  { keywords: ['инж', 'графо', 'черч'], match: 'инж' },
  { keywords: ['основ', 'киир'], match: 'основ' },
  { keywords: ['мдк', 'малышкин'], match: 'мдк' },
  { keywords: ['охр', 'ох и тр', 'труд'], match: 'ох' },
  { keywords: ['англ'], match: 'англ' },
];

function findBestMatchingTask(
  textLower: string,
  items: HomeworkItem[],
  preferActive = true
): HomeworkItem | undefined {
  const candidates = preferActive
    ? [
        ...items.filter((i) => i.status === 'В работе' || i.status === 'Не сделано'),
        ...items.filter((i) => i.status !== 'В работе' && i.status !== 'Не сделано'),
      ]
    : items;

  // 1. Direct subject token match
  for (const item of candidates) {
    const subjLower = item.subject.toLowerCase();
    const firstWord = subjLower.split(/[\s/(]/)[0];
    if (firstWord && firstWord.length >= 3 && textLower.includes(firstWord)) {
      return item;
    }
  }

  // 2. Alias match
  for (const alias of SUBJECT_ALIASES) {
    if (alias.keywords.some((kw) => textLower.includes(kw))) {
      const found = candidates.find((item) =>
        item.subject.toLowerCase().includes(alias.match)
      );
      if (found) return found;
    }
  }

  return undefined;
}

/**
 * Deterministic natural-language command parser for fast updates in Russian.
 * Examples:
 * - "сдал 2 по материаловедению"
 * - "сдал тех маш"
 * - "по физре нужно 3 презентации"
 * - "добавить Физика: лаба 1 до 10.12.2026"
 */
export function parseQuickCommand(
  rawInput: string,
  items: HomeworkItem[],
  referenceDateStr = '2026-11-30'
): QuickCommandResult {
  const input = rawInput.trim();
  if (!input) {
    return { ok: false, message: 'Введите команду или обновите счётчик в таблице.', items };
  }

  const lower = input.toLowerCase();

  // Case 1: Add new task ("добавить Предмет: описание до ДД.ММ.ГГГГ")
  if (lower.startsWith('добавить ') || lower.startsWith('+ ')) {
    const body = input.replace(/^(добавить|\+)\s+/i, '').trim();
    const dateMatch = /(?:до|к|на)\s+(\d{1,2}\.\d{1,2}(?:\.\d{2,4})?)/i.exec(body);
    const dueDate = dateMatch ? parseDateRuToIso(dateMatch[1]) : '2026-12-23';
    const cleanBody = dateMatch
      ? body.replace(dateMatch[0], '').trim()
      : body;

    const colonIdx = cleanBody.indexOf(':');
    const subject =
      colonIdx > 0 ? cleanBody.slice(0, colonIdx).trim() : cleanBody.split(/\s+/)[0] || 'Новый предмет';
    const description =
      colonIdx > 0
        ? cleanBody.slice(colonIdx + 1).trim()
        : cleanBody.slice(subject.length).trim() || 'Выполнить задание';

    const countMatch = /(\d+)\s*(?:практ|рисун|презент|задан|раб|лаб|шт|контр)/i.exec(description);
    const totalCount = countMatch ? Math.max(1, Number(countMatch[1])) : 1;
    const category = inferTaskCategoryFromText(`${subject} ${description}`);

    const newItem: HomeworkItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dueDate,
      subject,
      description,
      status: 'В работе',
      category,
      totalCount,
      completedCount: 0,
      inProgressCount: totalCount,
      notDoneCount: 0,
      priority: inferPriorityFromDueDate(dueDate, referenceDateStr),
      subtasks: [],
      updatedAt: new Date().toISOString(),
    };

    return {
      ok: true,
      message: `Добавлено (${getTaskCategoryLabel(category, true)}): ${subject}`,
      items: [newItem, ...items],
      matchedId: newItem.id,
    };
  }

  // Case 2: Set total count ("по физре нужно 4 презентации")
  const needMatch = /(?:нужно|всего|надо)\s+(\d+)/i.exec(lower);
  if (needMatch) {
    const target = findBestMatchingTask(lower, items, true);
    if (!target) {
      return { ok: false, message: 'Не удалось определить предмет для обновления количества.', items };
    }
    const newTotal = Math.max(1, Number(needMatch[1]));
    const updated = items.map((item) => {
      if (item.id !== target.id) return item;
      const cur = getWorkCounts(item);
      const completed = Math.min(cur.completed, newTotal);
      const remaining = Math.max(0, newTotal - completed);
      const notDone = Math.min(cur.notDone, remaining);
      const inProgress = Math.max(0, remaining - notDone);
      return applyWorkCounts(
        item,
        {
          total: newTotal,
          inProgress,
          completed,
          notDone,
        },
        referenceDateStr
      );
    });
    return {
      ok: true,
      message: `Для «${target.subject}» установлено всего работ: ${newTotal}`,
      items: updated,
      matchedId: target.id,
    };
  }

  // Case 2b: Mark N works as "не сделано" ("не сделано 2 по систем")
  if (lower.includes('не сделан') || lower.includes('не сдал')) {
    const target = findBestMatchingTask(lower, items, true);
    if (!target) {
      return { ok: false, message: 'Укажите предмет (например: «не сделано 1 по систем»).', items };
    }
    const numMatch = /(\d+)/.exec(lower);
    const delta = numMatch ? Math.max(1, Number(numMatch[1])) : 1;
    const updated = items.map((item) =>
      item.id === target.id
        ? adjustWorkBucket(item, 'notDone', delta, referenceDateStr)
        : item
    );
    const after = updated.find((i) => i.id === target.id)!;
    return {
      ok: true,
      message: `Обновлено «${after.subject}»: не сделано ${getNotDoneDisplay(after)}`,
      items: updated,
      matchedId: target.id,
    };
  }

  // Case 3: Revert / reopen ("вернуть ...", "отменить ...")
  if (lower.includes('вернуть') || lower.includes('отмен') || lower.includes('убрать')) {
    const target = findBestMatchingTask(lower, items, false);
    if (!target) {
      return { ok: false, message: 'Не найден предмет для отката.', items };
    }
    const numMatch = /(\d+)/.exec(lower);
    const count = numMatch ? Math.max(1, Number(numMatch[1])) : 1;
    const updated = items.map((item) =>
      item.id === target.id ? updateItemProgress(item, -count, referenceDateStr) : item
    );
    return {
      ok: true,
      message: `Откат прогресса по «${target.subject}» (-${count})`,
      items: updated,
      matchedId: target.id,
    };
  }

  // Case 4: Mark progress / completed ("сдал 2 ...", "готово ...", "закрыл ...")
  if (
    lower.includes('сдал') ||
    lower.includes('готов') ||
    lower.includes('сделал') ||
    lower.includes('закрыл') ||
    lower.includes('выполн')
  ) {
    const target = findBestMatchingTask(lower, items, true);
    if (!target) {
      return { ok: false, message: 'Укажите предмет (например: «сдал 2 по материаловедению»).', items };
    }
    const numMatch = /(\d+)/.exec(lower);
    const delta = numMatch ? Math.max(1, Number(numMatch[1])) : null;

    const updated = items.map((item) => {
      if (item.id !== target.id) return item;
      if (delta !== null) {
        return updateItemProgress(item, delta, referenceDateStr);
      }
      // If no number given and totalCount is 1 or user says "всё", close it
      if (lower.includes('всё') || lower.includes('все') || item.totalCount === 1) {
        return markItemDone(item);
      }
      return updateItemProgress(item, 1, referenceDateStr);
    });

    const after = updated.find((i) => i.id === target.id)!;
    return {
      ok: true,
      message: `Обновлено «${after.subject}»: завершено ${getCompletedDisplay(after)}`,
      items: updated,
      matchedId: target.id,
    };
  }

  return {
    ok: false,
    message: 'Команда не распознана. Попробуйте: «сдал 2 по материаловедению» или «добавить Предмет: задание до 12.12».',
    items,
  };
}

function escapeCsvCell(value: string): string {
  if (/[;"\n\r,]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportToCsv(items: HomeworkItem[]): string {
  const headers = [
    '№',
    'Тип',
    'Время сдачи',
    'Предмет',
    'Что сделать',
    'Статус',
    'Оценка',
    'В работе',
    'Завершено',
    'Не сделано',
    'Приоритет',
  ];

  const rows = items.map((item, idx) => [
    String(idx + 1),
    getTaskCategoryLabel(getTaskCategory(item), true),
    item.status === 'Сдано' || item.status === 'Не требуется'
      ? '—'
      : formatDateRu(item.dueDate),
    item.subject,
    item.description,
    item.status,
    getEffectiveTaskGrade(item) ?? '—',
    getInProgressDisplay(item),
    getCompletedDisplay(item),
    getNotDoneDisplay(item),
    item.priority,
  ]);

  const csvLines = [headers, ...rows].map((row) =>
    row.map(escapeCsvCell).join(';')
  );
  return `\uFEFF${csvLines.join('\r\n')}`;
}
