import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
} from 'lucide-react';
import type { HomeworkCategoryTab, HomeworkItem, TaskStatus } from '../types/homework';
import type {
  AttendanceMap,
  DayOverride,
  InstitutionProfile,
  LectureRecord,
  ScheduleWeekMeta,
  WeekSchedule,
} from '../types/schedule';
import type { DashboardStats } from '../utils/homeworkLogic';
import type { AbsenceStats } from '../utils/scheduleLogic';
import type { SidebarSummaryItemId } from '../utils/sidebarLayoutLogic';
import { NumberBox } from './NumberBox';
import { SummaryAnalyticsSection } from './SummaryAnalyticsSection';

interface SummaryTabViewProps {
  institutionProfile: InstitutionProfile;
  stats: DashboardStats;
  absenceStats: AbsenceStats;
  lecturesCount: number;
  todayLessonsCount: number;
  weekLessonsCount: number;
  todayTasksCount: number;
  items: HomeworkItem[];
  lectures: LectureRecord[];
  attendance: AttendanceMap;
  weekSchedule: WeekSchedule;
  overrides: Record<string, DayOverride>;
  weekMeta?: ScheduleWeekMeta | null;
  referenceDate: string;
  summaryOrder: SidebarSummaryItemId[];
  hiddenSummary: SidebarSummaryItemId[];
  onSelectSummaryItem: (target: SidebarSummaryItemId) => void;
  onJumpToSubject: (subjectName: string) => void;
  onOpenHomeworkFilter: (options: {
    category?: HomeworkCategoryTab;
    status?: TaskStatus | 'Все';
    subject?: string | null;
  }) => void;
  onOpenLectures: () => void;
  onOpenTodayTasks: () => void;
  onOpenSchedule: () => void;
}

export function SummaryTabView({
  institutionProfile,
  stats,
  absenceStats,
  lecturesCount,
  todayLessonsCount,
  weekLessonsCount,
  todayTasksCount,
  items,
  lectures,
  attendance,
  weekSchedule,
  overrides,
  weekMeta,
  referenceDate,
  summaryOrder,
  hiddenSummary,
  onSelectSummaryItem,
  onJumpToSubject,
  onOpenHomeworkFilter,
  onOpenLectures,
  onOpenTodayTasks,
  onOpenSchedule,
}: SummaryTabViewProps) {
  const unitCap =
    institutionProfile.unitPlural.charAt(0).toUpperCase() +
    institutionProfile.unitPlural.slice(1);

  const hiddenSet = new Set(hiddenSummary);
  const visibleOrder = summaryOrder.filter((id) => !hiddenSet.has(id));

  const cardsMeta: Record<
    SidebarSummaryItemId,
    {
      testId: string;
      badgeTestId?: string;
      label: string;
      subtitle: string;
      value: string | number;
      tone: 'neutral' | 'danger' | 'accent' | 'success';
      icon: typeof CalendarClock;
    }
  > = {
    todayLessons: {
      testId: 'summary-btn-today',
      label: `${unitCap} сегодня`,
      subtitle: 'Открыть расписание на сегодня',
      value: todayLessonsCount,
      tone: 'neutral',
      icon: CalendarClock,
    },
    absences: {
      testId: 'summary-btn-absences',
      badgeTestId: 'sidebar-absence-hours',
      label: 'Пропущено',
      subtitle: 'Перейти к учёту пропусков',
      value: `${absenceStats.totalAbsentHours} ч`,
      tone: absenceStats.totalAbsentHours > 0 ? 'danger' : 'neutral',
      icon: Clock,
    },
    homeworkInProgress: {
      testId: 'summary-btn-in-progress',
      label: 'ДЗ в работе',
      subtitle: 'Показать активные задания',
      value: stats.activeTasks,
      tone: 'accent',
      icon: ClipboardList,
    },
    remainingWorks: {
      testId: 'summary-btn-remaining',
      label: 'Осталось работ',
      subtitle: 'Открыть оставшиеся работы',
      value: stats.totalWorksRemaining,
      tone: 'neutral',
      icon: Layers,
    },
    completedWorks: {
      testId: 'summary-btn-completed',
      label: 'Сдано работ',
      subtitle: 'Посмотреть завершённые работы',
      value: stats.totalWorksCompleted,
      tone: 'success',
      icon: CheckCircle2,
    },
  };

  const totalWorks = stats.totalWorksCompleted + stats.totalWorksRemaining;
  const completionPct =
    totalWorks > 0 ? Math.round((stats.totalWorksCompleted / totalWorks) * 100) : 0;

  return (
    <div data-testid="summary-tab-view" className="space-y-3">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Сводка показателей
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Нажмите на любую карточку, чтобы перейти к соответствующему разделу.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>Прогресс работ:</span>
            <NumberBox tone={completionPct >= 100 && totalWorks > 0 ? 'success' : 'neutral'} size="sm">
              {completionPct}%
            </NumberBox>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleOrder.map((summaryId) => {
            const meta = cardsMeta[summaryId];
            const Icon = meta.icon;
            return (
              <button
                key={summaryId}
                type="button"
                data-testid={meta.testId}
                data-sidebar-summary-id={summaryId}
                onClick={() => onSelectSummaryItem(summaryId)}
                className="group flex flex-col justify-between gap-4 rounded-xl bg-slate-100/80 p-4 text-left transition-colors hover:bg-blue-50/70 focus-visible:outline-2 focus-visible:outline-blue-600 dark:bg-slate-800/60 dark:hover:bg-blue-950/40"
              >
                <div className="flex w-full items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {meta.label}
                    </span>
                  </div>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600 dark:text-slate-500 dark:group-hover:text-blue-400"
                    aria-hidden="true"
                  />
                </div>

                <div className="flex items-end justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {meta.subtitle}
                  </span>
                  <NumberBox tone={meta.tone} size="md" testId={meta.badgeTestId}>
                    {meta.value}
                  </NumberBox>
                </div>
              </button>
            );
          })}
        </div>

        {totalWorks > 0 && (
          <div className="rounded-xl bg-slate-100/80 p-3.5 dark:bg-slate-800/60">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>Выполнение всех работ</span>
              <span className="font-mono font-semibold tabular-nums">
                {stats.totalWorksCompleted} / {totalWorks}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className="h-full rounded-full bg-blue-700 transition-all duration-300 dark:bg-blue-500"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        )}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Дополнительно
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={onOpenTodayTasks}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-4 py-3 text-left text-sm text-slate-700 transition-colors hover:bg-slate-200/70 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="font-medium">Заданий на сегодня</span>
            <NumberBox tone="neutral" size="sm">
              {todayTasksCount}
            </NumberBox>
          </button>

          <button
            type="button"
            onClick={onOpenSchedule}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-4 py-3 text-left text-sm text-slate-700 transition-colors hover:bg-slate-200/70 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="font-medium">{unitCap} на неделе</span>
            <NumberBox tone="neutral" size="sm">
              {weekLessonsCount}
            </NumberBox>
          </button>

          <button
            type="button"
            onClick={onOpenLectures}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 px-4 py-3 text-left text-sm text-slate-700 transition-colors hover:bg-slate-200/70 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <BookOpen className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Лекций и конспектов
            </span>
            <NumberBox tone="neutral" size="sm">
              {lecturesCount}
            </NumberBox>
          </button>
        </div>
      </section>

      <SummaryAnalyticsSection
        institutionProfile={institutionProfile}
        items={items}
        lectures={lectures}
        attendance={attendance}
        weekSchedule={weekSchedule}
        overrides={overrides}
        weekMeta={weekMeta}
        referenceDate={referenceDate}
        onJumpToSubject={onJumpToSubject}
        onOpenHomeworkFilter={onOpenHomeworkFilter}
        onOpenSchedule={onOpenSchedule}
        onOpenAbsences={() => onSelectSummaryItem('absences')}
      />
    </div>
  );
}
