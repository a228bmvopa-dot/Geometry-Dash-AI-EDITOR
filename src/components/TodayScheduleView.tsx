import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  FileUp,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import type { HomeworkItem } from '../types/homework';
import type {
  AttendanceMap,
  DayOverride,
  InstitutionProfile,
  LectureRecord,
  NumberedLesson,
  ScheduleWeekMeta,
  TabBlockLayout,
  WeekSchedule,
} from '../types/schedule';
import { WEEKDAY_LABELS } from '../data/initialSchedule';
import { formatDateRu, getEffectiveTaskGrade, getInProgressDisplay, getTaskCategory } from '../utils/homeworkLogic';
import { capitalizeFirst, DEFAULT_INSTITUTION_PROFILE, pluralLessonUnit } from '../utils/institutionLogic';
import { DEFAULT_TAB_BLOCKS } from '../utils/layoutLogic';
import { formatRussianHours, hasLectureContent, makeLectureId } from '../utils/lectureLogic';
import {
  type AbsenceStats,
  KNOWN_CAMPUS_OPTIONS,
  buildDaySlotTimeline,
  formatCountdown,
  formatRoomDisplay,
  getDayCampusSummary,
  getEffectiveDaySchedule,
  getLessonDebtSummary,
  getLiveScheduleStatus,
  getSlidingDateSelectorModel,
  getSlotBreakCountdownInfo,
  matchHomeworkForSubject,
  timeToSecondsOfDay,
} from '../utils/scheduleLogic';
import {
  type CampusCommuteMap,
  resolveCommuteMinutesForCampus,
} from '../utils/settingsLogic';
import { BlockEditBanner, EditableBlockShell } from './BlockEditWrapper';
import { NumberBox } from './NumberBox';
import { SegmentedDateInput } from './SegmentedDateInput';

interface TodayScheduleViewProps {
  selectedDate: string;
  todayDate: string;
  now: Date;
  groupName: string;
  institutionProfile?: InstitutionProfile;
  weekSchedule: WeekSchedule;
  weekMeta?: ScheduleWeekMeta;
  overrides: Record<string, DayOverride>;
  attendance: AttendanceMap;
  absenceStats: AbsenceStats;
  homeworkItems: HomeworkItem[];
  lecturesById: Record<string, LectureRecord>;
  commuteMinutes: number;
  commuteByCampus: CampusCommuteMap;
  editMode?: boolean;
  blockLayout?: TabBlockLayout;
  onMoveBlock?: (blockId: string, dir: 'up' | 'down' | string) => void;
  onHideBlock?: (blockId: string) => void;
  onRestoreBlock?: (blockId: string) => void;
  onRestoreAllBlocks?: () => void;
  onExitEditMode?: () => void;
  onChangeDate: (dateIso: string) => void;
  onToggleAttendance: (
    dateIso: string,
    lessonId: string,
    field: 'absent' | 'certificate'
  ) => void;
  onOpenLecture: (dateIso: string, lesson: NumberedLesson) => void;
  onApplyDayCampus: (dateIso: string, campusTag: string) => void;
  onApplyLessonCampus: (
    dateIso: string,
    lessonId: string,
    campusTag: string
  ) => void;
  onClearOverride: (dateIso: string) => void;
  onOpenUploadFull: () => void;
  onOpenUploadOverride: () => void;
  onJumpToHomework: (subjectFilter: string) => void;
  exportModeEnabled?: boolean;
  onExportDay?: (dateIso: string, title: string, lessons: NumberedLesson[]) => void;
  onExportLesson?: (dateIso: string, lesson: NumberedLesson) => void;
  onExportBlock?: (
    blockId: string,
    blockLabel: string,
    lessons: NumberedLesson[],
    customText?: string
  ) => void;
}

export function TodayScheduleView({
  selectedDate,
  todayDate,
  now,
  groupName,
  institutionProfile = DEFAULT_INSTITUTION_PROFILE,
  weekSchedule,
  weekMeta,
  overrides,
  attendance,
  absenceStats,
  homeworkItems,
  lecturesById,
  commuteMinutes,
  commuteByCampus,
  editMode = false,
  blockLayout,
  onMoveBlock,
  onHideBlock,
  onRestoreBlock,
  onRestoreAllBlocks,
  onExitEditMode,
  onChangeDate,
  onToggleAttendance,
  onOpenLecture,
  onApplyDayCampus,
  onApplyLessonCampus,
  onClearOverride,
  onOpenUploadFull,
  onOpenUploadOverride,
  onJumpToHomework,
  exportModeEnabled = false,
  onExportDay,
  onExportLesson,
  onExportBlock,
}: TodayScheduleViewProps) {
  const [dayCampusMenuOpen, setDayCampusMenuOpen] = useState(false);
  const [openLessonCampusId, setOpenLessonCampusId] = useState<string | null>(null);
  const campusMenuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!dayCampusMenuOpen && !openLessonCampusId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDayCampusMenuOpen(false);
        setOpenLessonCampusId(null);
      }
    }
    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      if (
        campusMenuContainerRef.current &&
        target &&
        !campusMenuContainerRef.current.contains(target) &&
        !target.closest('[data-campus-dropdown]')
      ) {
        setDayCampusMenuOpen(false);
        setOpenLessonCampusId(null);
      } else if (
        target &&
        !target.closest('[data-campus-dropdown]') &&
        !campusMenuContainerRef.current?.contains(target)
      ) {
        setOpenLessonCampusId(null);
      }
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [dayCampusMenuOpen, openLessonCampusId]);

  useEffect(() => {
    setDayCampusMenuOpen(false);
    setOpenLessonCampusId(null);
  }, [selectedDate]);

  const { lessons, override, weekdayKey, isOutOfWeekRange } = getEffectiveDaySchedule(
    selectedDate,
    weekSchedule,
    overrides,
    weekMeta
  );

  const isViewingToday = selectedDate === todayDate;
  const live = getLiveScheduleStatus(lessons, now, {
    defaultMinutes: commuteMinutes,
    byCampus: commuteByCampus,
  });
  const dayCampusSummary = getDayCampusSummary(lessons);
  const slotTimeline = buildDaySlotTimeline(lessons);
  const dateSelector = getSlidingDateSelectorModel(selectedDate, todayDate);
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const unitSing = institutionProfile.unitSingular;
  const unitPluralCap = capitalizeFirst(institutionProfile.unitPlural);
  const resolvedLayout: TabBlockLayout = blockLayout ?? {
    order: DEFAULT_TAB_BLOCKS.today.map((b) => b.id),
    hidden: [],
  };
  const blockMetaMap = new Map(DEFAULT_TAB_BLOCKS.today.map((b) => [b.id, b]));
  const hiddenSet = new Set(resolvedLayout.hidden);
  const hiddenBlocks = resolvedLayout.hidden
    .map((id) => blockMetaMap.get(id))
    .filter((b): b is { id: string; label: string } => Boolean(b));
  const visibleOrder = resolvedLayout.order.filter((id) => !hiddenSet.has(id));

  const toolbarBlock: ReactNode = (
    <div className="flex flex-col justify-between gap-3 rounded-xl bg-white p-4 sm:flex-row sm:items-center dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5" data-testid="sliding-date-controls">
            {dateSelector.returnToTodayDirection === 'left' && (
              <button
                type="button"
                onClick={() => onChangeDate(todayDate)}
                data-testid="return-to-today-left"
                aria-label={`Вернуться к сегодня (${formatDateRu(todayDate)})`}
                title={`Вернуться к сегодня (${formatDateRu(todayDate)})`}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span>Сегодня</span>
              </button>
            )}

            <div className="inline-flex max-w-full flex-wrap rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
              {dateSelector.options.map((opt) => (
                <button
                  key={opt.dateIso}
                  type="button"
                  onClick={() => onChangeDate(opt.dateIso)}
                  aria-label={opt.fullLabel}
                  aria-pressed={opt.isActive}
                  data-testid={`day-nav-${opt.dateIso}`}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    opt.isActive
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {dateSelector.returnToTodayDirection === 'right' && (
              <button
                type="button"
                onClick={() => onChangeDate(todayDate)}
                data-testid="return-to-today-right"
                aria-label={`Вернуться к сегодня (${formatDateRu(todayDate)})`}
                title={`Вернуться к сегодня (${formatDateRu(todayDate)})`}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
              >
                <span>Сегодня</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="schedule-day-picker" className="sr-only">
              Выбрать дату расписания
            </label>
            <SegmentedDateInput
              id="schedule-day-picker"
              value={selectedDate}
              todayIso={todayDate}
              onChange={onChangeDate}
              ariaLabel="Выбрать дату расписания"
              testId="schedule-day-picker"
            />
          </div>

          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {groupName} · {WEEKDAY_LABELS[weekdayKey]}
            {override ? ` · ${override.label}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lessons.length > 0 && (
            <div className="relative" ref={campusMenuContainerRef}>
              <button
                type="button"
                onClick={() => {
                  setOpenLessonCampusId(null);
                  setDayCampusMenuOpen((prev) => !prev);
                }}
                aria-expanded={dayCampusMenuOpen}
                aria-haspopup="menu"
                data-testid="day-campus-button"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50/70 px-3 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/60"
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Корпус: {dayCampusSummary.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    dayCampusMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {dayCampusMenuOpen && (
                <div
                  role="menu"
                  data-testid="day-campus-popover"
                  data-campus-dropdown="true"
                  className="absolute left-0 z-40 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-white p-1.5 shadow-lg sm:right-0 sm:left-auto dark:bg-slate-900"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Выбрать корпус на весь день
                  </div>
                  <div className="space-y-1">
                    {KNOWN_CAMPUS_OPTIONS.map((opt) => {
                      const isCurrentAll =
                        dayCampusSummary.codes.length === 1 &&
                        dayCampusSummary.primaryCode === opt.code;
                      const mins = resolveCommuteMinutesForCampus(
                        opt.code,
                        commuteMinutes,
                        commuteByCampus
                      );
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isCurrentAll}
                          data-testid={`day-campus-option-${opt.code}`}
                          onClick={() => {
                            onApplyDayCampus(selectedDate, opt.code);
                            setDayCampusMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                            isCurrentAll
                              ? 'bg-blue-700 text-white dark:bg-blue-600'
                              : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                                isCurrentAll
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100'
                              }`}
                            >
                              {opt.shortLabel}
                            </span>
                            <span className="truncate font-medium">
                              {opt.title}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                isCurrentAll
                                  ? 'text-blue-100'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {opt.isRemote ? '0 мин' : `${mins} мин`}
                            </span>
                            {isCurrentAll && <Check className="h-3.5 w-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {override && (
            <button
              type="button"
              onClick={() => onClearOverride(selectedDate)}
              data-testid="clear-day-override-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Убрать замену дня</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUploadOverride}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Изменить день / звонки</span>
          </button>
          {exportModeEnabled && onExportDay && (
            <button
              type="button"
              onClick={() =>
                onExportDay(
                  selectedDate,
                  `${formatDateRu(selectedDate)} (${WEEKDAY_LABELS[weekdayKey]})`,
                  lessons
                )
              }
              data-testid="export-selected-day-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Экспорт дня</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUploadFull}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>Загрузить (Excel / PDF / фото)</span>
          </button>
        </div>
      </div>
  );

  const liveSummaryBlock: ReactNode = (
      <section
        aria-label="Сводка дня"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <div className="rounded-2xl bg-white px-5 py-4 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Текущее занятие ({unitSing})
          </div>
          {isViewingToday && live.currentLesson ? (
            <>
              <div className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                {live.currentLesson.lessonNumber} {unitSing} · {live.currentLesson.subject}
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {live.currentLesson.startTime}–{live.currentLesson.endTime} ·{' '}
                {formatRoomDisplay(live.currentLesson)}
              </div>
            </>
          ) : (
            <div className="mt-1 text-base font-semibold text-slate-500 dark:text-slate-400">
              {isViewingToday
                ? live.isOnBreak
                  ? `Перемена${live.breakDurationMinutes ? ` (${live.breakDurationMinutes} мин)` : ''}`
                  : live.state === 'finished'
                    ? `${unitPluralCap} закончились`
                    : slotTimeline[0]?.lesson === null &&
                        nowSec >= timeToSecondsOfDay(slotTimeline[0].startTime) &&
                        nowSec < timeToSecondsOfDay(slotTimeline[0].endTime)
                      ? `${slotTimeline[0].pairNumber} ${unitSing} · Нет занятия`
                      : `${unitPluralCap} ещё не начались`
                : 'Просмотр другого дня'}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white px-5 py-4 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Следующий ({unitSing})
          </div>
          {isViewingToday && live.nextLesson ? (
            <>
              <div className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                {live.nextLesson.lessonNumber} {unitSing} · {live.nextLesson.subject}
              </div>
              <div className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {live.nextLesson.startTime}–{live.nextLesson.endTime} ·{' '}
                {formatRoomDisplay(live.nextLesson)}
                {live.countdownSeconds !== null && live.state === 'before_soon'
                  ? ` · через ${formatCountdown(live.countdownSeconds)}`
                  : ''}
              </div>
            </>
          ) : (
            <div className="mt-1 text-base font-semibold text-slate-500 dark:text-slate-400">
              {lessons.length > 0 && !isViewingToday
                ? `${lessons[0].lessonNumber} ${unitSing} · ${lessons[0].subject} · ${lessons[0].startTime}`
                : `Больше ${institutionProfile.unitPlural} нет`}
            </div>
          )}
        </div>

        <div
          id="today-absence-card"
          className="rounded-2xl bg-white px-5 py-4 dark:bg-slate-900"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Окончание и пропуски
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {lessons.length > 0
                ? lessons[lessons.length - 1].endTime
                : 'Выходной'}
            </span>
            <span
              data-testid="today-absence-summary"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              <span>Пропущено:</span>
              <NumberBox
                tone={absenceStats.totalAbsentHours > 0 ? 'danger' : 'neutral'}
                size="sm"
              >
                {formatRussianHours(absenceStats.totalAbsentHours)}
              </NumberBox>
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span>Всего:</span>
              <NumberBox tone="neutral" size="xs">
                {pluralLessonUnit(lessons.length, institutionProfile)}
              </NumberBox>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>1 {unitSing} = 1 ч</span>
              {absenceStats.totalAbsentHours > 0 && (
                <>
                  <span>· справка:</span>
                  <NumberBox tone="success" size="xs">
                    {absenceStats.withCertificateHours} ч
                  </NumberBox>
                </>
              )}
            </span>
          </div>
        </div>
      </section>
  );

  const lessonsListBlock: ReactNode = (
    <>
      {/* Individual Rounded Lesson Cards */}
      {lessons.length === 0 ? (
        <div
          data-testid="today-empty-schedule"
          className="rounded-xl bg-white px-6 py-12 text-center dark:bg-slate-900"
        >
          <CalendarDays className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            {isOutOfWeekRange
              ? `На ${formatDateRu(selectedDate)} (${WEEKDAY_LABELS[weekdayKey]}) расписание не загружено`
              : `На ${formatDateRu(selectedDate)} (${WEEKDAY_LABELS[weekdayKey]}) занятий нет`}
          </p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-slate-500 dark:text-slate-400">
            {isOutOfWeekRange && weekMeta
              ? `Текущее расписание загружено только на ${formatDateRu(weekMeta.weekStart)} – ${formatDateRu(weekMeta.weekEnd)} и не переносится на другую неделю. Загрузите новый файл расписания или добавьте пары на этот день вручную.`
              : 'Вы можете загрузить фото/PDF расписания или добавить пары на этот день вручную.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onOpenUploadFull}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Загрузить расписание</span>
            </button>
            <button
              type="button"
              onClick={onOpenUploadOverride}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Добавить пары на день</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5" data-testid="today-lessons-list">
          {slotTimeline.map((slot, idx) => {
            const prevSlot = idx > 0 ? slotTimeline[idx - 1] : null;
            const breakInfo = prevSlot
              ? getSlotBreakCountdownInfo(prevSlot, slot, now, isViewingToday)
              : null;

            const formatToPairLabel = (pairNumber: number) =>
              pairNumber === 2 ? 'Ко 2 паре' : `К ${pairNumber} паре`;

            // Find next real lesson after an empty slot if slot.lesson is null
            const nextRealSlotAfter =
              slot.lesson === null
                ? slotTimeline.slice(idx + 1).find((s) => s.lesson !== null) ?? null
                : null;

            const cloudContainerClass = breakInfo?.isRedWarning
              ? 'bg-red-50/90 text-red-950 dark:bg-red-950/40 dark:text-red-100'
              : breakInfo?.isActiveCountdown
                ? 'bg-blue-50/70 text-slate-800 dark:bg-blue-950/30 dark:text-slate-200'
                : 'bg-slate-100/80 text-slate-600 dark:bg-slate-900/70 dark:text-slate-400';

            const cloudTimerClass = breakInfo?.isRedWarning
              ? 'font-bold text-red-600 dark:text-red-400'
              : 'font-semibold text-blue-700 dark:text-blue-400';

            const breakBlock = prevSlot && breakInfo && (
              <div
                data-testid={`break-cloud-${idx}`}
                data-red-warning={breakInfo.isRedWarning ? 'true' : 'false'}
                className={`mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2 text-xs transition-colors ${cloudContainerClass}`}
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="font-semibold">Перемена</span>
                  <span className="font-mono tabular-nums opacity-85">
                    {breakInfo.startTime}–{breakInfo.endTime} ({breakInfo.durationMinutes} мин)
                  </span>
                  {slot.lesson && (
                    <>
                      <span aria-hidden="true" className="opacity-50">
                        ·
                      </span>
                      <span>
                        Далее: {slot.lesson.lessonNumber} пара ({slot.lesson.studentOrder}.{' '}
                        <strong className="font-semibold">{slot.lesson.subject}</strong>)
                      </span>
                    </>
                  )}
                </div>

                {breakInfo.isActiveCountdown && breakInfo.remainingSeconds !== null ? (
                  <div
                    data-testid="break-countdown"
                    className={`font-mono tabular-nums ${cloudTimerClass}`}
                  >
                    {slot.lesson
                      ? `До начала: ${formatCountdown(breakInfo.remainingSeconds)}`
                      : `Перерыв: ${formatCountdown(breakInfo.remainingSeconds)}`}
                  </div>
                ) : (
                  <div className="font-mono tabular-nums opacity-75">
                    {slot.lesson ? `начало в ${slot.startTime}` : 'пары нет'}
                  </div>
                )}
              </div>
            );

            if (!slot.lesson) {
              const isEmptySlotNow =
                isViewingToday &&
                nowSec >= timeToSecondsOfDay(slot.startTime) &&
                nowSec < timeToSecondsOfDay(slot.endTime);

              return (
                <Fragment key={slot.id}>
                  {breakBlock}
                  <article
                    data-testid={`empty-slot-${slot.pairNumber}`}
                    className={`rounded-2xl px-4 py-3.5 transition-colors sm:px-5 ${
                      isEmptySlotNow
                        ? 'bg-blue-50/50 dark:bg-blue-950/30'
                        : 'bg-slate-50/80 dark:bg-slate-900/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-mono font-bold text-slate-700 tabular-nums dark:text-slate-300">
                        {slot.pairNumber} пара
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {slot.startTime} – {slot.endTime}
                      </span>
                      {isEmptySlotNow && (
                        <>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-semibold text-blue-700 dark:text-blue-400">
                            Сейчас
                          </span>
                        </>
                      )}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Пары нет ·{' '}
                      {nextRealSlotAfter?.lesson
                        ? formatToPairLabel(nextRealSlotAfter.pairNumber)
                        : 'дальше пар нет'}
                    </div>
                    {nextRealSlotAfter?.lesson && (
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Следующая: {nextRealSlotAfter.pairNumber} пара ·{' '}
                        {nextRealSlotAfter.lesson.subject} в {nextRealSlotAfter.startTime}
                      </div>
                    )}
                  </article>
                </Fragment>
              );
            }

            const lesson = slot.lesson;
            const isCurrent =
              isViewingToday && live.currentLesson?.id === lesson.id;
            const isNext = isViewingToday && live.nextLesson?.id === lesson.id;
            const attKey = `${selectedDate}::${lesson.id}`;
            const rawAtt = attendance[attKey];
            const att = {
              absent: Boolean(rawAtt?.absent),
              certificate: Boolean(rawAtt?.certificate),
            };
            const lectureKey = makeLectureId(selectedDate, lesson.id);
            const savedLecture = lecturesById[lectureKey];
            const lectureHasData = savedLecture ? hasLectureContent(savedLecture) : false;
            const lectureAttachmentCount = savedLecture?.attachments.length ?? 0;

            const linkedHw = matchHomeworkForSubject(lesson.subject, homeworkItems);
            const activeHw = linkedHw.filter(
              (h) => h.status === 'В работе' || h.status === 'Не сделано'
            );
            const hasDebt = activeHw.some((h) => getTaskCategory(h) === 'debt');
            const hasHomework = activeHw.some((h) => getTaskCategory(h) === 'homework');
            const hasActivity = activeHw.some((h) => getTaskCategory(h) === 'activity');
            const activeHwLabel =
              hasDebt && (hasHomework || hasActivity)
                ? hasActivity && hasHomework
                  ? 'ДЗ, долги и дела:'
                  : hasActivity
                    ? 'Долги и дела:'
                    : 'Задолженности и ДЗ:'
                : hasHomework && hasActivity
                  ? 'ДЗ и дела:'
                  : hasHomework
                    ? 'ДЗ к паре:'
                    : hasActivity
                      ? `${institutionProfile.activitiesTitle}:`
                      : 'Задолженности:';
            const debtSummary = getLessonDebtSummary(activeHw);

            return (
              <Fragment key={lesson.id}>
                {breakBlock}

                <article
                  data-testid={`lesson-card-${lesson.id}`}
                  className={`rounded-2xl bg-white p-4 transition-colors sm:p-5 dark:bg-slate-900 ${
                    isCurrent
                      ? 'ring-2'
                      : ''
                  }`}
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    {/* Left: Rounded subject info field */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span className="font-mono font-bold text-blue-700 tabular-nums dark:text-blue-400">
                          {lesson.lessonNumber} {unitSing}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {lesson.startTime} – {lesson.endTime}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                          {formatRoomDisplay(lesson, 'Кабинет:')}
                        </span>

                        {/* Per-lesson clickable Campus switcher button */}
                        <div className="relative inline-flex" data-campus-dropdown="true">
                          <button
                            type="button"
                            onClick={() => {
                              setDayCampusMenuOpen(false);
                              setOpenLessonCampusId((prev) =>
                                prev === lesson.id ? null : lesson.id
                              );
                            }}
                            aria-expanded={openLessonCampusId === lesson.id}
                            data-testid={`lesson-campus-btn-${lesson.id}`}
                            title="Сменить корпус для этой пары"
                            className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                          >
                            <Building2 className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                            <span>{lesson.buildingCode ?? 'Корпус'}</span>
                          </button>

                          {openLessonCampusId === lesson.id && (
                            <div
                              role="menu"
                              data-testid={`lesson-campus-menu-${lesson.id}`}
                              data-campus-dropdown="true"
 className="absolute top-full left-0 z-40 mt-1 w-56 max-w-[calc(100vw-3rem)] rounded-xl bg-white p-1 shadow-lg dark:bg-slate-900"
                            >
                              {KNOWN_CAMPUS_OPTIONS.map((opt) => {
                                const isActive = lesson.buildingCode === opt.code;
                                const mins = resolveCommuteMinutesForCampus(
                                  opt.code,
                                  commuteMinutes,
                                  commuteByCampus
                                );
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={isActive}
                                    data-testid={`lesson-campus-opt-${lesson.id}-${opt.code}`}
                                    onClick={() => {
                                      onApplyLessonCampus(
                                        selectedDate,
                                        lesson.id,
                                        opt.code
                                      );
                                      setOpenLessonCampusId(null);
                                    }}
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                                      isActive
                                        ? 'bg-blue-700 text-white dark:bg-blue-600'
                                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    <span className="font-semibold">
                                      {opt.shortLabel} · {opt.title}
                                    </span>
                                    <span
                                      className={`font-mono text-[11px] tabular-nums ${
                                        isActive
                                          ? 'text-blue-100'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {opt.isRemote ? '0 м' : `${mins} м`}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {isCurrent && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className="font-semibold text-blue-700 dark:text-blue-400">
                              Идёт сейчас
                            </span>
                          </>
                        )}
                        {!isCurrent && isNext && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              Следующий урок
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                          <span
                            data-testid={`lesson-student-order-${lesson.id}`}
                            title={`${lesson.studentOrder}-я пара для вас (${lesson.lessonNumber} пара по сетке)`}
                            className="mr-1.5 font-mono text-xl text-blue-700 tabular-nums dark:text-blue-400"
                          >
                            {lesson.studentOrder}.
                          </span>
                          <span>{lesson.subject}</span>
                        </h3>
                        {lesson.teacher && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {institutionProfile.educatorLabel}: {lesson.teacher}
                          </span>
                        )}
                      </div>

                      {/* Linked Homework / Debts info inside the rounded card */}
                      <div className="pt-0.5">
                        {activeHw.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => onJumpToHomework(lesson.subject)}
                            data-testid={`lesson-debts-${lesson.id}`}
                            className="group flex flex-col items-start gap-1 text-left text-xs text-slate-700 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-400"
                          >
                            <div
                              className={`inline-flex items-center gap-1.5 font-semibold ${
                                hasDebt
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-blue-700 dark:text-blue-400'
                              }`}
                            >
                              <span>{activeHwLabel}</span>
                              <NumberBox tone={hasDebt ? 'danger' : 'accent'} size="xs">
                                {debtSummary.taskCount > 1
                                  ? `${debtSummary.taskCount} поз. · ${debtSummary.remainingWorksCount} раб.`
                                  : debtSummary.hasIndeterminate
                                    ? 'в работе'
                                    : `${debtSummary.remainingWorksCount} раб.`}
                              </NumberBox>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                            </div>
                            <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                              {activeHw.map((hw) => {
                                const inProgress = getInProgressDisplay(hw);
                                const hwGrade = getEffectiveTaskGrade(hw);
                                return (
                                  <li key={hw.id} className="flex flex-wrap items-center gap-1.5">
                                    <span>• {hw.description}</span>
                                    {inProgress !== '—' && (
                                      <NumberBox tone="accent" size="xs">
                                        {inProgress}
                                      </NumberBox>
                                    )}
                                    {hwGrade && (
                                      <span className="font-mono font-semibold text-red-700 dark:text-red-400">
                                        [оц. {hwGrade}]
                                      </span>
                                    )}
                                    {hw.dueDate && <span>(до {formatDateRu(hw.dueDate)})</span>}
                                  </li>
                                );
                              })}
                            </ul>
                          </button>
                        ) : linkedHw.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => onJumpToHomework(lesson.subject)}
                            className="inline-flex items-center gap-1.5 text-left text-xs font-medium text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400"
                          >
                            <span>
                              ДЗ: {linkedHw[0].description} ({linkedHw[0].status}
                              {getEffectiveTaskGrade(linkedHw[0])
                                ? ` · оц. ${getEffectiveTaskGrade(linkedHw[0])}`
                                : ''}
                              )
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            ДЗ по этому предмету не привязано
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Rightmost: Vertical Column — 1. Лекция, 2. Не был, 3. Справка */}
                    <div
                      data-testid={`lesson-actions-col-${lesson.id}`}
                      className="flex shrink-0 flex-col items-start gap-2.5 pt-2 lg:min-w-[144px] lg:pt-0 lg:pl-4"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenLecture(selectedDate, lesson)}
                        data-testid={`open-lecture-${lesson.id}`}
                        aria-label={`Лекция: ${lesson.subject} ${lesson.lessonNumber} пара`}
                        className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap lg:w-auto ${
                          lectureHasData
                            ? 'bg-blue-50 text-blue-800 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300'
                            : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="inline-flex items-center gap-1.5">
                          <span>Лекция</span>
                          {lectureAttachmentCount > 0 && (
                            <NumberBox tone="accent" size="xs">
                              {lectureAttachmentCount}
                            </NumberBox>
                          )}
                        </span>
                      </button>

                      <label className="flex min-h-[24px] cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 select-none dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={att.absent}
                          onChange={() =>
                            onToggleAttendance(selectedDate, lesson.id, 'absent')
                          }
                          aria-label={`Не был: ${lesson.subject} ${lesson.lessonNumber}`}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 text-red-600 focus:ring-red-600 dark:border-slate-600 dark:bg-slate-950"
                        />
                        <span className="leading-snug">Не был</span>
                      </label>

                      <label className="flex min-h-[24px] cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 select-none dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={att.certificate}
                          onChange={() =>
                            onToggleAttendance(selectedDate, lesson.id, 'certificate')
                          }
                          aria-label={`Справка: ${lesson.subject} ${lesson.lessonNumber}`}
                          className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-950"
                        />
                        <span className="leading-snug">Справка</span>
                      </label>

                      {exportModeEnabled && onExportLesson && (
                        <button
                          type="button"
                          onClick={() => onExportLesson(selectedDate, lesson)}
                          data-testid={`export-lesson-${lesson.id}`}
                          aria-label={`Экспортировать ${lesson.subject}`}
                          title="Экспортировать этот урок/пару"
                          className="mt-0.5 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-50/70 px-2.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300"
                        >
                          <Share2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Экспорт</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              </Fragment>
            );
          })}
        </div>
      )}
    </>
  );

  const blocksContent: Record<string, ReactNode> = {
    toolbar: toolbarBlock,
    liveSummary: liveSummaryBlock,
    lessonsList: lessonsListBlock,
  };

  return (
    <div className="space-y-3" data-testid="today-schedule-view">
      {editMode && onRestoreBlock && onRestoreAllBlocks && onExitEditMode && (
        <BlockEditBanner
          hiddenBlocks={hiddenBlocks}
          onRestoreBlock={onRestoreBlock}
          onRestoreAll={onRestoreAllBlocks}
          onExitEditMode={onExitEditMode}
        />
      )}

      {visibleOrder.map((blockId, idx) => {
        const meta = blockMetaMap.get(blockId);
        const content = blocksContent[blockId];
        if (!meta || !content) return null;
        return (
          <EditableBlockShell
            key={blockId}
            blockId={blockId}
            label={meta.label}
            editMode={editMode}
            exportModeEnabled={exportModeEnabled}
            onExportBlock={
              onExportBlock
                ? () =>
                    onExportBlock(
                      blockId,
                      meta.label,
                      blockId === 'lessonsList' ? lessons : [],
                      blockId === 'liveSummary'
                        ? `Дата: ${formatDateRu(selectedDate)} · Всего ${pluralLessonUnit(lessons.length, institutionProfile)}, пропущено ${formatRussianHours(absenceStats.totalAbsentHours)}`
                        : blockId === 'toolbar'
                          ? `Выбранная дата: ${formatDateRu(selectedDate)} (${WEEKDAY_LABELS[weekdayKey]})`
                          : undefined
                    )
                : undefined
            }
            isFirst={idx === 0}
            isLast={idx === visibleOrder.length - 1}
            onMoveUp={() => onMoveBlock?.(blockId, 'up')}
            onMoveDown={() => onMoveBlock?.(blockId, 'down')}
            onHide={() => onHideBlock?.(blockId)}
            onDropBlock={(src, target) => onMoveBlock?.(src, target)}
          >
            {content}
          </EditableBlockShell>
        );
      })}
    </div>
  );
}
