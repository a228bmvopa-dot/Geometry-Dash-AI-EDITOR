import type { HomeworkItem, TaskCategory } from '../types/homework';
import type { NumberedLesson } from '../types/schedule';
import {
  formatDateRu,
  getEffectiveTaskGrade,
  getInProgressDisplay,
  getTaskCategory,
  getTaskCategoryLabel,
  getWorkCounts,
  sortHomeworkItems,
} from './homeworkLogic';
import {
  type CommuteConfig,
  formatCountdown,
  formatRoomDisplay,
  getLiveScheduleStatus,
} from './scheduleLogic';

export interface CurrentLessonWidgetData {
  statusLabel: string;
  headline: string;
  timeRange: string;
  roomLabel: string;
  subline: string;
  countdownText: string;
  isHighlighted: boolean;
  hasActiveClass: boolean;
  groupName: string;
  updatedAtLabel: string;
}

export interface PendingWidgetTaskItem {
  id: string;
  subject: string;
  description: string;
  progressLabel: string;
  dueLabel: string;
  category: TaskCategory;
  categoryLabel: string;
  status: string;
  isUrgent: boolean;
}

export interface PendingTasksWidgetData {
  totalPendingItems: number;
  totalRemainingWorks: number;
  homeworkCount: number;
  debtCount: number;
  activityCount: number;
  items: PendingWidgetTaskItem[];
  updatedAtLabel: string;
}

function formatClock(now: Date): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function buildCurrentLessonWidgetData(
  lessons: NumberedLesson[],
  now: Date,
  groupName: string,
  commuteConfig: number | CommuteConfig = 0
): CurrentLessonWidgetData {
  const live = getLiveScheduleStatus(lessons, now, commuteConfig);
  const updatedAtLabel = formatClock(now);

  if (live.currentLesson) {
    const cur = live.currentLesson;
    const roomLabel = formatRoomDisplay(cur);
    const nextLine = live.nextLesson
      ? `Далее: ${live.nextLesson.lessonNumber} пара · ${live.nextLesson.subject} (${live.nextLesson.startTime})`
      : `Конец пар в ${live.endOfClassesTime ?? cur.endTime}`;

    return {
      statusLabel: live.state === 'during_ending_soon' ? 'Скоро конец пары' : 'Идёт сейчас',
      headline: `${cur.lessonNumber} пара · ${cur.subject}`,
      timeRange: `${cur.startTime}–${cur.endTime}`,
      roomLabel,
      subline: nextLine,
      countdownText:
        live.countdownSeconds !== null ? `До конца: ${formatCountdown(live.countdownSeconds)}` : '',
      isHighlighted: live.isHighlighted,
      hasActiveClass: true,
      groupName,
      updatedAtLabel,
    };
  }

  if (live.nextLesson) {
    const nxt = live.nextLesson;
    const roomLabel = formatRoomDisplay(nxt);

    if (
      live.isFirstLessonOfDay &&
      live.commuteMinutesApplied > 0 &&
      live.departureCountdownSeconds !== null
    ) {
      const statusLabel =
        live.departureUrgency === 'overdue'
          ? 'Пора выходить'
          : nxt.lessonNumber > 1
            ? `К ${nxt.lessonNumber}-й (первая)`
            : 'К 1-й паре';
      const campusSuffix = live.appliedCampusCode ? ` · ${live.appliedCampusCode}` : '';
      const countdownText =
        live.departureCountdownSeconds <= 0
          ? `Выходите! До пары: ${formatCountdown(live.countdownSeconds ?? 0)}${campusSuffix}`
          : `Выход через ${formatCountdown(live.departureCountdownSeconds)}${live.leaveByTime ? ` (в ${live.leaveByTime})` : ''}${campusSuffix}`;

      return {
        statusLabel,
        headline: `${nxt.lessonNumber} пара · ${nxt.subject}`,
        timeRange: `${nxt.startTime}–${nxt.endTime}`,
        roomLabel,
        subline: live.endOfClassesTime ? `Конец пар: ${live.endOfClassesTime}` : '',
        countdownText,
        isHighlighted: live.isHighlighted,
        hasActiveClass: false,
        groupName,
        updatedAtLabel,
      };
    }

    return {
      statusLabel: live.isOnBreak
        ? `Перемена${live.breakDurationMinutes ? ` (${live.breakDurationMinutes} мин)` : ''}`
        : 'Следующий урок',
      headline: `${nxt.lessonNumber} пара · ${nxt.subject}`,
      timeRange: `${nxt.startTime}–${nxt.endTime}`,
      roomLabel,
      subline: live.endOfClassesTime ? `Конец пар: ${live.endOfClassesTime}` : '',
      countdownText:
        live.countdownSeconds !== null ? `До начала: ${formatCountdown(live.countdownSeconds)}` : '',
      isHighlighted: live.isHighlighted,
      hasActiveClass: false,
      groupName,
      updatedAtLabel,
    };
  }

  return {
    statusLabel: live.state === 'no_classes' ? 'Выходной / нет пар' : 'Пары закончились',
    headline: live.state === 'no_classes' ? 'Сегодня занятий нет' : 'На сегодня всё',
    timeRange: live.endOfClassesTime ? `Завершено в ${live.endOfClassesTime}` : 'Свободный день',
    roomLabel: groupName,
    subline: 'Проверьте список не сделанных заданий',
    countdownText: '',
    isHighlighted: false,
    hasActiveClass: false,
    groupName,
    updatedAtLabel,
  };
}

export function buildPendingTasksWidgetData(
  items: HomeworkItem[],
  referenceDate: string,
  now: Date = new Date()
): PendingTasksWidgetData {
  const uncompleted = sortHomeworkItems(
    items.filter((item) => item.status === 'В работе' || item.status === 'Не сделано'),
    'importance',
    referenceDate
  );

  let totalRemainingWorks = 0;
  let homeworkCount = 0;
  let debtCount = 0;
  let activityCount = 0;

  const formattedItems: PendingWidgetTaskItem[] = uncompleted.map((item) => {
    const category = getTaskCategory(item);
    if (category === 'homework') homeworkCount += 1;
    else if (category === 'debt') debtCount += 1;
    else activityCount += 1;

    const counts = getWorkCounts(item);
    totalRemainingWorks += counts.inProgress + counts.notDone;

    const inProg = getInProgressDisplay(item);
    let progressLabel = 'В работе';
    if (counts.inProgress > 0 && counts.notDone > 0) {
      progressLabel = `в раб. ${counts.inProgress} · не сдел. ${counts.notDone}`;
    } else if (counts.notDone > 0) {
      progressLabel =
        counts.total !== null
          ? `не сдел. ${counts.notDone}/${counts.total}`
          : `не сдел. ${counts.notDone}`;
    } else if (inProg !== '—') {
      progressLabel = `в раб. ${inProg}`;
    }

    const grade = getEffectiveTaskGrade(item);
    const gradeSuffix = grade ? ` · оц. ${grade}` : '';

    return {
      id: item.id,
      subject: item.subject,
      description: item.description,
      progressLabel: `${progressLabel}${gradeSuffix}`,
      dueLabel: item.dueDate ? formatDateRu(item.dueDate) : 'Без срока',
      category,
      categoryLabel: getTaskCategoryLabel(category, true),
      status: item.status,
      isUrgent:
        item.priority === 'Срочно' ||
        counts.notDone > 0 ||
        grade === '2' ||
        grade === 'Незачёт',
    };
  });

  return {
    totalPendingItems: formattedItems.length,
    totalRemainingWorks,
    homeworkCount,
    debtCount,
    activityCount,
    items: formattedItems,
    updatedAtLabel: formatClock(now),
  };
}

export interface AndroidBridgeApi {
  syncWidgetData?: (currentLessonJson: string, pendingTasksJson: string) => void;
  pinWidget?: (widgetType: 'current_lesson' | 'pending_tasks') => boolean;
  showLessonNotification?: (title: string, body: string, notificationId: number) => void;
  showRichLessonNotification?: (
    overlayTitle: string,
    overlayBody: string,
    expandedTitle: string,
    expandedBody: string,
    notificationId: number
  ) => void;
  scheduleLessonAlarms?: (alarmsJson: string) => void;
  requestNotificationPermission?: () => void;
  hasNotificationPermission?: () => boolean;
}

export function getAndroidBridge(): AndroidBridgeApi | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { AndroidBridge?: AndroidBridgeApi };
  return win.AndroidBridge ?? null;
}

export function syncWidgetsToAndroid(
  lessonData: CurrentLessonWidgetData,
  tasksData: PendingTasksWidgetData
): void {
  const bridge = getAndroidBridge();
  if (!bridge?.syncWidgetData) return;
  try {
    bridge.syncWidgetData(
      JSON.stringify(lessonData),
      JSON.stringify({
        ...tasksData,
        items: tasksData.items.slice(0, 6),
      })
    );
  } catch {
    // Ignore native bridge serialization errors
  }
}
