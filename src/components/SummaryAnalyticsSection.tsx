import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Search,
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
import {
  formatAverageGrade,
  getTaskCategoryLabel,
} from '../utils/homeworkLogic';
import {
  buildAbsenceLogRows,
  buildDeadlineRows,
  buildGradeDistribution,
  buildSubjectBreakdown,
  buildTaskCategoryDistribution,
  buildWeekdayLoadSeries,
  buildWorkStatusDistribution,
  type DistributionSlice,
  type SubjectBreakdownRow,
} from '../utils/summaryAnalytics';

interface SummaryAnalyticsSectionProps {
  institutionProfile: InstitutionProfile;
  items: HomeworkItem[];
  lectures: LectureRecord[];
  attendance: AttendanceMap;
  weekSchedule: WeekSchedule;
  overrides: Record<string, DayOverride>;
  weekMeta?: ScheduleWeekMeta | null;
  referenceDate: string;
  onJumpToSubject: (subjectName: string) => void;
  onOpenHomeworkFilter: (options: {
    category?: HomeworkCategoryTab;
    status?: TaskStatus | 'Все';
    subject?: string | null;
  }) => void;
  onOpenSchedule: () => void;
  onOpenAbsences: () => void;
}

type DonutMode = 'status' | 'category';
type SubjectFilterMode = 'all' | 'withRemaining' | 'withAbsences' | 'withGrades';
type SubjectSortKey =
  | 'subject'
  | 'worksRemaining'
  | 'worksCompleted'
  | 'completionPct'
  | 'averageGrade'
  | 'lecturesCount'
  | 'absentHours';
type DeadlineFilterMode = 'all' | 'overdue' | 'week' | 'noDate';
type AbsenceFilterMode = 'all' | 'unexcused' | 'excused';

function DonutChart({
  slices,
  centerLabel,
  centerValue,
  activeId,
  onHover,
  onSelect,
}: {
  slices: DistributionSlice[];
  centerLabel: string;
  centerValue: string | number;
  activeId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 58;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  if (total === 0) {
    return (
      <div className="flex h-44 flex-col items-center justify-center rounded-xl bg-slate-50/80 text-center text-xs text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
        <span>Пока нет данных для расчёта диаграммы</span>
      </div>
    );
  }

  let cumulativeOffset = 0;
  const segments = slices
    .filter((s) => s.value > 0)
    .map((slice) => {
      const fraction = slice.value / total;
      const dashLength = Math.max(0, fraction * circumference);
      const offset = -cumulativeOffset;
      cumulativeOffset += dashLength;
      return {
        ...slice,
        dashArray: `${dashLength} ${circumference}`,
        dashOffset: offset,
        pct: Math.round(fraction * 100),
      };
    });

  const hovered = slices.find((s) => s.id === activeId) ?? null;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label={centerLabel}>
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-100 dark:text-slate-800"
          />
          {segments.map((seg) => {
            const isDimmed = activeId !== null && activeId !== seg.id;
            return (
              <circle
                key={seg.id}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={activeId === seg.id ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                className="cursor-pointer transition-opacity duration-150"
                style={{ opacity: isDimmed ? 0.35 : 1 }}
                onMouseEnter={() => onHover(seg.id)}
                onMouseLeave={() => onHover(null)}
                onClick={() => onSelect(seg.id)}
              >
                <title>{`${seg.label}: ${seg.value} (${seg.pct}%)`}</title>
              </circle>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {hovered ? hovered.value : centerValue}
          </span>
          <span className="max-w-[96px] truncate text-[11px] text-slate-500 dark:text-slate-400">
            {hovered ? hovered.label : centerLabel}
          </span>
        </div>
      </div>

      <div className="w-full min-w-0 flex-1 space-y-2">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          const isActive = activeId === slice.id;
          return (
            <button
              key={slice.id}
              type="button"
              onMouseEnter={() => onHover(slice.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(slice.id)}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                isActive
                  ? 'bg-slate-100 dark:bg-slate-800'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                  {slice.label}
                </span>
                {slice.sublabel && (
                  <span className="hidden truncate text-[11px] text-slate-500 sm:inline dark:text-slate-400">
                    · {slice.sublabel}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {slice.value}
                </strong>{' '}
                <span className="text-slate-400 dark:text-slate-500">({pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SummaryAnalyticsSection({
  institutionProfile,
  items,
  lectures,
  attendance,
  weekSchedule,
  overrides,
  weekMeta,
  referenceDate,
  onJumpToSubject,
  onOpenHomeworkFilter,
  onOpenSchedule,
  onOpenAbsences,
}: SummaryAnalyticsSectionProps) {
  const [donutMode, setDonutMode] = useState<DonutMode>('status');
  const [hoveredSliceId, setHoveredSliceId] = useState<string | null>(null);
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null);

  const [subjectQuery, setSubjectQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilterMode>('all');
  const [subjectSortKey, setSubjectSortKey] = useState<SubjectSortKey>('worksRemaining');
  const [subjectSortDir, setSubjectSortDir] = useState<'asc' | 'desc'>('desc');

  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilterMode>('all');
  const [absenceFilter, setAbsenceFilter] = useState<AbsenceFilterMode>('all');

  const unitLabel = institutionProfile.unitPlural;

  const statusSlices = useMemo(() => buildWorkStatusDistribution(items), [items]);
  const categorySlices = useMemo(() => buildTaskCategoryDistribution(items), [items]);
  const weekdaySeries = useMemo(
    () => buildWeekdayLoadSeries(weekSchedule, attendance),
    [weekSchedule, attendance]
  );
  const gradeSummary = useMemo(() => buildGradeDistribution(items), [items]);
  const subjectRows = useMemo(
    () =>
      buildSubjectBreakdown(items, lectures, attendance, weekSchedule, overrides, weekMeta),
    [items, lectures, attendance, weekSchedule, overrides, weekMeta]
  );
  const deadlineRows = useMemo(
    () => buildDeadlineRows(items, referenceDate),
    [items, referenceDate]
  );
  const absenceRows = useMemo(
    () => buildAbsenceLogRows(attendance, weekSchedule, overrides, weekMeta),
    [attendance, weekSchedule, overrides, weekMeta]
  );

  const activeDonutSlices = donutMode === 'status' ? statusSlices : categorySlices;
  const donutTotal = activeDonutSlices.reduce((sum, s) => sum + s.value, 0);

  const maxWeekdayLessons = Math.max(
    1,
    ...weekdaySeries.map((d) => Math.max(d.lessonsCount, d.absentHours))
  );
  const activeWeekday =
    weekdaySeries.find((d) => d.key === hoveredDayKey) ??
    weekdaySeries.reduce((best, cur) =>
      cur.lessonsCount > best.lessonsCount ? cur : best
    , weekdaySeries[0]);

  const topLoadSubjects = useMemo(() => {
    return [...subjectRows]
      .filter((r) => r.totalWorks > 0)
      .sort((a, b) => {
        if (b.worksRemaining !== a.worksRemaining) return b.worksRemaining - a.worksRemaining;
        return b.totalWorks - a.totalWorks;
      })
      .slice(0, 7);
  }, [subjectRows]);
  const maxSubjectWorks = Math.max(1, ...topLoadSubjects.map((s) => s.totalWorks));

  const maxGradeCount = Math.max(1, ...gradeSummary.points.map((p) => p.count));

  const filteredSubjects = useMemo(() => {
    const q = subjectQuery.trim().toLocaleLowerCase('ru');
    const list = subjectRows.filter((row) => {
      if (q && !row.subject.toLocaleLowerCase('ru').includes(q)) return false;
      if (subjectFilter === 'withRemaining' && row.worksRemaining <= 0) return false;
      if (subjectFilter === 'withAbsences' && row.absentHours <= 0) return false;
      if (subjectFilter === 'withGrades' && row.gradedCount <= 0) return false;
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      const dir = subjectSortDir === 'asc' ? 1 : -1;
      if (subjectSortKey === 'subject') {
        return a.subject.localeCompare(b.subject, 'ru') * dir;
      }
      const av =
        subjectSortKey === 'averageGrade' ? (a.averageGrade ?? -1) : a[subjectSortKey];
      const bv =
        subjectSortKey === 'averageGrade' ? (b.averageGrade ?? -1) : b[subjectSortKey];
      if (av !== bv) return (av - bv) * dir;
      return a.subject.localeCompare(b.subject, 'ru');
    });
    return sorted;
  }, [subjectRows, subjectQuery, subjectFilter, subjectSortKey, subjectSortDir]);

  const filteredDeadlines = useMemo(() => {
    return deadlineRows.filter((row) => {
      if (deadlineFilter === 'overdue') return row.bucket === 'overdue';
      if (deadlineFilter === 'week') return row.bucket === 'today' || row.bucket === 'week';
      if (deadlineFilter === 'noDate') return row.bucket === 'noDate';
      return true;
    });
  }, [deadlineRows, deadlineFilter]);

  const filteredAbsences = useMemo(() => {
    return absenceRows.filter((row) => {
      if (absenceFilter === 'unexcused') return !row.certificate;
      if (absenceFilter === 'excused') return row.certificate;
      return true;
    });
  }, [absenceRows, absenceFilter]);

  const handleSortSubject = (key: SubjectSortKey) => {
    if (subjectSortKey === key) {
      setSubjectSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSubjectSortKey(key);
      setSubjectSortDir(key === 'subject' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (key: SubjectSortKey) => {
    if (subjectSortKey !== key) {
      return <ArrowUpDown className="h-3 w-3 opacity-45" aria-hidden="true" />;
    }
    return subjectSortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
    ) : (
      <ArrowDown className="h-3 w-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
    );
  };

  const handleDonutSelect = (id: string) => {
    if (donutMode === 'status') {
      if (id === 'completed') onOpenHomeworkFilter({ status: 'Сдано', subject: null });
      else if (id === 'inProgress') onOpenHomeworkFilter({ status: 'В работе', subject: null });
      else if (id === 'notDone') onOpenHomeworkFilter({ status: 'Не сделано', subject: null });
    } else {
      if (id === 'homework' || id === 'debt' || id === 'activity') {
        onOpenHomeworkFilter({ category: id, status: 'Все', subject: null });
      }
    }
  };

  return (
    <div className="space-y-3" data-testid="summary-analytics-section">
      {/* Charts Grid: 2 x 2 */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {/* Chart 1: Work status / category donut */}
        <section
          data-testid="summary-chart-distribution"
          className="flex flex-col space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Баланс работ и задач
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {donutMode === 'status'
                  ? 'Зачем: оценить, какую долю всех работ вы уже закрыли и сколько ещё висит.'
                  : 'Зачем: увидеть соотношение обычного ДЗ, задолженностей и учебных дел.'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                data-testid="donut-mode-status"
                onClick={() => {
                  setHoveredSliceId(null);
                  setDonutMode('status');
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  donutMode === 'status'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                }`}
              >
                По статусам
              </button>
              <button
                type="button"
                data-testid="donut-mode-category"
                onClick={() => {
                  setHoveredSliceId(null);
                  setDonutMode('category');
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  donutMode === 'category'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                }`}
              >
                По типам
              </button>
            </div>
          </div>

          <div className="flex-1 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <DonutChart
              slices={activeDonutSlices}
              centerLabel={donutMode === 'status' ? 'всего работ' : 'всего задач'}
              centerValue={donutTotal}
              activeId={hoveredSliceId}
              onHover={setHoveredSliceId}
              onSelect={handleDonutSelect}
            />
            <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
              Нажмите на любой сегмент или пункт списка, чтобы открыть отфильтрованный раздел в «ДЗ».
            </p>
          </div>
        </section>

        {/* Chart 2: Weekly schedule load & absences */}
        <section
          data-testid="summary-chart-weekly-load"
          className="flex flex-col space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Нагрузка по дням недели
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Зачем: заранее видеть самые тяжёлые дни недели и дни с частыми пропусками.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSchedule}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>К расписанию</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex h-40 items-end justify-between gap-2 px-1">
            {weekdaySeries.map((day) => {
              const barPct =
                day.lessonsCount > 0 ? Math.max(12, Math.round((day.lessonsCount / maxWeekdayLessons) * 100)) : 0;
              const absencePct =
                day.absentHours > 0 ? Math.max(10, Math.round((day.absentHours / maxWeekdayLessons) * 100)) : 0;
              const isSelected = activeWeekday?.key === day.key;

              return (
                <button
                  key={day.key}
                  type="button"
                  onMouseEnter={() => setHoveredDayKey(day.key)}
                  onFocus={() => setHoveredDayKey(day.key)}
                  onClick={onOpenSchedule}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
                  aria-label={`${day.fullLabel}: ${day.lessonsCount} ${unitLabel}, пропусков ${day.absentHours} ч`}
                >
                  <span className="font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                    {day.lessonsCount > 0 ? day.lessonsCount : '·'}
                  </span>
                  <div className="relative flex h-28 w-full max-w-[44px] items-end justify-center gap-1">
                    <div
                      className={`w-full rounded-t-md transition-all duration-200 ${
                        day.lessonsCount === 0
                          ? 'h-1 bg-slate-200 dark:bg-slate-800'
                          : isSelected
                            ? 'bg-blue-700 dark:bg-blue-500'
                            : 'bg-blue-500/75 group-hover:bg-blue-700 dark:bg-blue-500/60 dark:group-hover:bg-blue-400'
                      }`}
                      style={day.lessonsCount > 0 ? { height: `${barPct}%` } : undefined}
                    />
                    {day.absentHours > 0 && (
                      <div
                        className="w-2.5 shrink-0 rounded-t-sm bg-rose-500 transition-all duration-200 dark:bg-rose-400"
                        style={{ height: `${absencePct}%` }}
                        title={`Пропущено: ${day.absentHours} ч`}
                      />
                    )}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      isSelected
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-5 py-3.5 text-xs text-slate-600 sm:px-6 dark:bg-slate-900 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {activeWeekday.fullLabel}
              </strong>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {activeWeekday.lessonsCount} {unitLabel}
              </span>
              {activeWeekday.durationHours > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeWeekday.durationHours} ч
                  </span>
                </>
              )}
              {activeWeekday.firstStart && activeWeekday.lastEnd && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {activeWeekday.firstStart}–{activeWeekday.lastEnd}
                  </span>
                </>
              )}
              {activeWeekday.absentHours > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-rose-600 dark:text-rose-400">
                    пропущено {activeWeekday.absentHours} ч
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-blue-600 dark:bg-blue-500" aria-hidden="true" />
                занятия
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-rose-500 dark:bg-rose-400" aria-hidden="true" />
                пропуски
              </span>
            </div>
          </div>
        </section>

        {/* Chart 3: Subject workload stacked horizontal bars */}
        <section
          data-testid="summary-chart-subjects"
          className="flex flex-col space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Нагрузка по предметам
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Зачем: сразу найти предметы, по которым накопилось больше всего работ.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-emerald-500" aria-hidden="true" />
                сдано
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-blue-600" aria-hidden="true" />
                в работе
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-rose-500" aria-hidden="true" />
                не сд.
              </span>
            </div>
          </div>

          <div className="flex-1 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          {topLoadSubjects.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-xl bg-slate-100/70 px-4 text-center text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              Добавьте задания в разделе «ДЗ», чтобы увидеть распределение по предметам.
            </div>
          ) : (
            <div className="space-y-3">
              {topLoadSubjects.map((row) => {
                const completedW = (row.worksCompleted / maxSubjectWorks) * 100;
                const inProgW = (row.worksInProgress / maxSubjectWorks) * 100;
                const notDoneW = (row.worksNotDone / maxSubjectWorks) * 100;
                return (
                  <button
                    key={row.subjectKey}
                    type="button"
                    onClick={() => onJumpToSubject(row.subject)}
                    className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                    title={`${row.subject}: сдано ${row.worksCompleted}, в работе ${row.worksInProgress}, не сделано ${row.worksNotDone}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800 group-hover:text-blue-700 dark:text-slate-200 dark:group-hover:text-blue-400">
                        {row.subject}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        осталось {row.worksRemaining} / {row.totalWorks}
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      {row.worksCompleted > 0 && (
                        <div
                          className="h-full bg-emerald-500 transition-all duration-200"
                          style={{ width: `${completedW}%` }}
                        />
                      )}
                      {row.worksInProgress > 0 && (
                        <div
                          className="h-full bg-blue-600 transition-all duration-200 dark:bg-blue-500"
                          style={{ width: `${inProgW}%` }}
                        />
                      )}
                      {row.worksNotDone > 0 && (
                        <div
                          className="h-full bg-rose-500 transition-all duration-200"
                          style={{ width: `${notDoneW}%` }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          </div>
        </section>

        {/* Chart 4: Grades distribution */}
        <section
          data-testid="summary-chart-grades"
          className="flex flex-col space-y-3"
        >
          <div className="flex items-start justify-between gap-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Распределение оценок
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Зачем: следить за средним баллом и понимать, какие оценки нужно подтянуть.
              </p>
            </div>
            <div className="shrink-0 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              <div>
                Ср. балл:{' '}
                <strong className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatAverageGrade(gradeSummary.averageNumeric)}
                </strong>
              </div>
              {gradeSummary.passingRatePct !== null && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  положительных: {gradeSummary.passingRatePct}%
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          {gradeSummary.totalGraded === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-xl bg-slate-100/70 px-4 text-center text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              <span>Оценки пока не выставлены — отметьте их у заданий в разделе «ДЗ».</span>
              <button
                type="button"
                onClick={() => onOpenHomeworkFilter({ status: 'Все', subject: null })}
                className="font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                Перейти к заданиям
              </button>
            </div>
          ) : (
            <div className="flex h-40 items-end justify-between gap-2 px-1">
              {gradeSummary.points.map((pt) => {
                const heightPct =
                  pt.count > 0 ? Math.max(12, Math.round((pt.count / maxGradeCount) * 100)) : 0;
                return (
                  <div key={pt.grade} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="font-mono text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
                      {pt.count > 0 ? pt.count : '·'}
                    </span>
                    <div className="flex h-28 w-full max-w-[46px] items-end">
                      <div
                        className="w-full rounded-t-md transition-all duration-200"
                        style={{
                          height: pt.count > 0 ? `${heightPct}%` : '4px',
                          backgroundColor: pt.count > 0 ? pt.color : undefined,
                          opacity: pt.count > 0 ? 1 : 0.18,
                        }}
                      />
                    </div>
                    <span className="whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-300">
                      {pt.grade}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </section>
      </div>

      {/* Table 1: Subject Summary Table */}
      <section
        data-testid="summary-table-subjects"
        className="space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Сводная таблица по предметам
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Зачем: единая картина по каждому предмету — долги, прогресс, оценки, конспекты и пропуски. Нажмите на строку, чтобы открыть предмет.
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={subjectQuery}
              onChange={(e) => setSubjectQuery(e.target.value)}
              placeholder="Поиск предмета..."
              aria-label="Поиск предмета в сводной таблице"
              className="h-9 w-full rounded-lg bg-slate-100 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="flex w-fit flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              { id: 'all', label: 'Все' },
              { id: 'withRemaining', label: 'С долгами' },
              { id: 'withAbsences', label: 'С пропусками' },
              { id: 'withGrades', label: 'С оценками' },
            ] as Array<{ id: SubjectFilterMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubjectFilter(tab.id)}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                subjectFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('subject')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Предмет {renderSortIcon('subject')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('worksRemaining')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Осталось {renderSortIcon('worksRemaining')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('worksCompleted')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Сдано {renderSortIcon('worksCompleted')}
                  </button>
                </th>
                <th className="px-3 py-2.5 font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('completionPct')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Прогресс {renderSortIcon('completionPct')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('averageGrade')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Ср. балл {renderSortIcon('averageGrade')}
                  </button>
                </th>
                <th className="px-3 py-2.5 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('lecturesCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Конспекты {renderSortIcon('lecturesCount')}
                  </button>
                </th>
                <th className="py-2.5 pl-3 text-right font-medium">
                  <button
                    type="button"
                    onClick={() => handleSortSubject('absentHours')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    Пропуски {renderSortIcon('absentHours')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredSubjects.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    По выбранному фильтру предметов не найдено.
                  </td>
                </tr>
              ) : (
                filteredSubjects.map((row: SubjectBreakdownRow) => (
                  <tr
                    key={row.subjectKey}
                    onClick={() => onJumpToSubject(row.subject)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">{row.subject}</span>
                        <span className="text-[11px] font-normal text-slate-400">
                          · {row.totalTasks} поз.
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      <span
                        className={
                          row.worksNotDone > 0
                            ? 'font-semibold text-rose-600 dark:text-rose-400'
                            : row.worksRemaining > 0
                              ? 'font-semibold text-blue-700 dark:text-blue-400'
                              : 'text-slate-400'
                        }
                      >
                        {row.worksRemaining}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.worksCompleted}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              row.totalWorks > 0 && row.completionPct === 100
                                ? 'bg-emerald-500'
                                : 'bg-blue-600 dark:bg-blue-500'
                            }`}
                            style={{ width: `${row.completionPct}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.totalWorks > 0 ? `${row.completionPct}%` : '—'}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {formatAverageGrade(row.averageGrade)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.lecturesCount}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums">
                      {row.absentHours > 0 ? (
                        <span
                          className={
                            row.unexcusedHours > 0
                              ? 'font-semibold text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {row.absentHours} ч
                        </span>
                      ) : (
                        <span className="text-slate-400">0 ч</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </div>
      </section>

      {/* Bottom 2-column tables: Deadlines & Absences */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-5">
        {/* Table 2: Upcoming & overdue deadlines */}
        <section
          data-testid="summary-table-deadlines"
          className="flex flex-col space-y-3 xl:col-span-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                План по дедлайнам
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Зачем: понимать, за какую задачу браться прямо сейчас, чтобы не копить просрочки.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'all', label: 'Все' },
                  { id: 'overdue', label: 'Просрочено' },
                  { id: 'week', label: '7 дней' },
                  { id: 'noDate', label: 'Без срока' },
                ] as Array<{ id: DeadlineFilterMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDeadlineFilter(tab.id)}
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    deadlineFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Предмет и задача</th>
                  <th className="px-2 py-2 font-medium">Срок</th>
                  <th className="px-2 py-2 text-right font-medium">Работ</th>
                  <th className="py-2 pl-2 text-right font-medium">Приоритет</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeadlines.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      Нет активных задач в этой категории срочности.
                    </td>
                  </tr>
                ) : (
                  filteredDeadlines.slice(0, 12).map((row) => (
                    <tr
                      key={row.id}
                      onClick={() =>
                        onOpenHomeworkFilter({
                          category: row.category,
                          status: 'Все',
                          subject: row.subject,
                        })
                      }
                      className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {row.subject}{' '}
                          <span className="font-normal text-slate-400">
                            · {getTaskCategoryLabel(row.category, true)}
                          </span>
                        </div>
                        <div className="mt-0.5 max-w-[300px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {row.description}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {row.dueDateFormatted}
                        </div>
                        <div
                          className={`text-[11px] ${
                            row.bucket === 'overdue'
                              ? 'font-medium text-rose-600 dark:text-rose-400'
                              : row.bucket === 'today'
                                ? 'font-medium text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {row.relativeLabel}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {row.remainingWorks}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <span
                          className={
                            row.priority === 'Срочно'
                              ? 'font-semibold text-rose-600 dark:text-rose-400'
                              : row.priority === 'Высокий'
                                ? 'font-medium text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {row.priority}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {filteredDeadlines.length > 12 && (
            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Показаны первые 12 из {filteredDeadlines.length} задач.
            </div>
          )}
          </div>
        </section>

        {/* Table 3: Absence log */}
        <section
          data-testid="summary-table-absences"
          className="flex flex-col space-y-3 xl:col-span-2"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Журнал пропусков
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Зачем: контролировать часы без справки и темы, которые нужно добрать.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'all', label: 'Все' },
                  { id: 'unexcused', label: 'Без справки' },
                  { id: 'excused', label: 'Справка' },
                ] as Array<{ id: AbsenceFilterMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAbsenceFilter(tab.id)}
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    absenceFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] border-collapse text-left text-xs">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-2 font-medium">Дата</th>
                  <th className="px-2 py-2 font-medium">Предмет</th>
                  <th className="py-2 pl-2 text-right font-medium">Статус</th>
                </tr>
              </thead>
              <tbody>
                {filteredAbsences.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      <div>Пропусков по этому фильтру нет.</div>
                      <button
                        type="button"
                        onClick={onOpenAbsences}
                        className="mt-1.5 font-medium text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Открыть учёт посещаемости
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredAbsences.slice(0, 12).map((row) => (
                    <tr
                      key={row.key}
                      onClick={onOpenAbsences}
                      className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-2.5 pr-2 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {row.dateFormatted}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {row.weekdayShort}
                          {row.timeRange !== '—' ? ` · ${row.timeRange}` : ''}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {row.subject}
                      </td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                        <span
                          className={
                            row.certificate
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'font-medium text-rose-600 dark:text-rose-400'
                          }
                        >
                          {row.certificate ? 'По справке' : 'Без справки'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {filteredAbsences.length > 12 && (
            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Показаны последние 12 из {filteredAbsences.length} пропусков.
            </div>
          )}
          </div>
        </section>
      </div>
    </div>
  );
}
