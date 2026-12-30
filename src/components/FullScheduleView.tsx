import type { ReactNode } from 'react';
import { ArrowRight, FileUp, Share2, SlidersHorizontal } from 'lucide-react';
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '../data/initialSchedule';
import type { HomeworkItem } from '../types/homework';
import type {
  DayOverride,
  InstitutionProfile,
  NumberedLesson,
  ScheduleWeekMeta,
  TabBlockLayout,
  WeekdayKey,
  WeekSchedule,
} from '../types/schedule';
import {
  formatDateRu,
  getCompletedDisplay,
  getInProgressDisplay,
} from '../utils/homeworkLogic';
import { capitalizeFirst, DEFAULT_INSTITUTION_PROFILE } from '../utils/institutionLogic';
import { DEFAULT_TAB_BLOCKS } from '../utils/layoutLogic';
import {
  formatRoomDisplay,
  getLessonDebtSummary,
  matchHomeworkForSubject,
  normalizeAndNumberLessons,
} from '../utils/scheduleLogic';
import { BlockEditBanner, EditableBlockShell } from './BlockEditWrapper';
import { NumberBox } from './NumberBox';

interface FullScheduleViewProps {
  weekSchedule: WeekSchedule;
  weekMeta?: ScheduleWeekMeta;
  overrides: Record<string, DayOverride>;
  homeworkItems: HomeworkItem[];
  institutionProfile?: InstitutionProfile;
  editMode?: boolean;
  blockLayout?: TabBlockLayout;
  onMoveBlock?: (blockId: string, dir: 'up' | 'down' | string) => void;
  onHideBlock?: (blockId: string) => void;
  onRestoreBlock?: (blockId: string) => void;
  onRestoreAllBlocks?: () => void;
  onExitEditMode?: () => void;
  onJumpToHomework: (subjectName: string) => void;
  onOpenUploadFull: () => void;
  onOpenUploadOverride: () => void;
  exportModeEnabled?: boolean;
  onExportWeek?: () => void;
  onExportDay?: (dayKey: WeekdayKey, title: string, lessons: NumberedLesson[]) => void;
  onExportLesson?: (dayKey: WeekdayKey, lesson: NumberedLesson) => void;
  onExportBlock?: (
    blockId: string,
    blockLabel: string,
    customText?: string,
    lessons?: NumberedLesson[],
    overrideList?: DayOverride[]
  ) => void;
}

export function FullScheduleView({
  weekSchedule,
  weekMeta,
  overrides,
  homeworkItems,
  institutionProfile = DEFAULT_INSTITUTION_PROFILE,
  editMode = false,
  blockLayout,
  onMoveBlock,
  onHideBlock,
  onRestoreBlock,
  onRestoreAllBlocks,
  onExitEditMode,
  onJumpToHomework,
  onOpenUploadFull,
  onOpenUploadOverride,
  exportModeEnabled = false,
  onExportWeek,
  onExportDay,
  onExportLesson,
  onExportBlock,
}: FullScheduleViewProps) {
  const unitSing = institutionProfile.unitSingular;
  const unitPluralCap = capitalizeFirst(institutionProfile.unitPlural);
  const overrideList = Object.values(overrides).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  function renderHomeworkRightCell(subject: string) {
    const matched = matchHomeworkForSubject(subject, homeworkItems);
    const active = matched.filter((m) => m.status === 'В работе');

    if (matched.length === 0) {
      return (
        <button
          type="button"
          onClick={() => onJumpToHomework(subject)}
          className="flex w-full items-center justify-between gap-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-left text-xs text-slate-500 transition-colors hover:bg-blue-50/40 hover:text-slate-900 dark:bg-slate-950 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <span>Открыть список ДЗ</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      );
    }

    if (active.length === 0) {
      const closed = matched[0];
      return (
        <button
          type="button"
          onClick={() => onJumpToHomework(closed.subject)}
          className="flex w-full items-center justify-between gap-3 rounded-lg bg-emerald-50/60 px-3.5 py-2.5 text-left text-xs text-emerald-800 transition-colors dark:bg-emerald-950/30 dark:text-emerald-300"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-semibold">
              <span>{closed.status}</span>
              {getCompletedDisplay(closed) !== '—' && (
                <NumberBox
                  tone={closed.status === 'Сдано' ? 'success' : 'neutral'}
                  size="xs"
                >
                  {getCompletedDisplay(closed)}
                </NumberBox>
              )}
            </div>
            <div className="truncate opacity-85">{closed.description}</div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      );
    }

    const summary = getLessonDebtSummary(active);

    return (
      <button
        type="button"
        onClick={() => onJumpToHomework(active[0].subject)}
        data-testid={`schedule-hw-link-${subject}`}
        className="flex w-full items-center justify-between gap-3 rounded-lg bg-blue-50/60 px-3.5 py-2.5 text-left text-xs text-slate-900 transition-colors hover:bg-blue-100/70 dark:bg-blue-950/40 dark:text-slate-100"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 font-semibold text-red-700 dark:text-red-400">
            <span>Задолженности:</span>
            <NumberBox tone="danger" size="xs">
              {summary.taskCount > 1
                ? `${summary.taskCount} поз. · ${summary.remainingWorksCount} раб.`
                : summary.hasIndeterminate
                  ? 'в работе'
                  : `${summary.remainingWorksCount} раб.`}
            </NumberBox>
          </div>
          {active.map((hw) => (
            <div key={hw.id} className="flex flex-wrap items-center gap-1.5">
              <strong className="font-mono text-red-700 tabular-nums dark:text-red-400">
                {formatDateRu(hw.dueDate)}
              </strong>
              <span>— {hw.description}</span>
              {getInProgressDisplay(hw) !== '—' && (
                <NumberBox tone="accent" size="xs">
                  {getInProgressDisplay(hw)}
                </NumberBox>
              )}
            </div>
          ))}
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
      </button>
    );
  }

  const resolvedLayout: TabBlockLayout = blockLayout ?? {
    order: DEFAULT_TAB_BLOCKS.schedule.map((b) => b.id),
    hidden: [],
  };
  const blockMetaMap = new Map(DEFAULT_TAB_BLOCKS.schedule.map((b) => [b.id, b]));
  const hiddenSet = new Set(resolvedLayout.hidden);
  const hiddenBlocks = resolvedLayout.hidden
    .map((id) => blockMetaMap.get(id))
    .filter((b): b is { id: string; label: string } => Boolean(b));
  const visibleOrder = resolvedLayout.order.filter((id) => !hiddenSet.has(id));

  const toolbarBlock: ReactNode = (
 <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 dark:bg-slate-900">
        <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
          {weekMeta && (
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Загруженная неделя:{' '}
              <span className="font-mono tabular-nums">
                {formatDateRu(weekMeta.weekStart)} – {formatDateRu(weekMeta.weekEnd)}
              </span>
            </div>
          )}
          <div>
            Справа от каждого занятия ({unitSing}) показано актуальное ДЗ. Нажмите на блок с ДЗ, чтобы перейти в таблицу заданий.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenUploadOverride}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Изменить день</span>
          </button>
          {exportModeEnabled && onExportWeek && (
            <button
              type="button"
              onClick={onExportWeek}
              data-testid="export-week-schedule-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Экспорт недели</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUploadFull}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <FileUp className="h-3.5 w-3.5" />
            <span>Обновить расписание</span>
          </button>
        </div>
      </div>
  );

  const overridesBlock: ReactNode = overrideList.length > 0 ? (
    <section className="space-y-3">
      <div className="rounded-2xl bg-white px-5 py-3.5 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Изменения на конкретные даты
        </h2>
      </div>
      <div className="space-y-3">
        {overrideList.map((ovr) => {
          const numbered = normalizeAndNumberLessons(ovr.lessons);
          return (
            <div key={ovr.date} className="rounded-2xl bg-white p-4 sm:px-5 dark:bg-slate-900">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <span className="font-mono tabular-nums">
                  {formatDateRu(ovr.date)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{ovr.label}</span>
              </div>
              <div className="space-y-2.5">
                {numbered.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="grid grid-cols-1 items-center gap-3 rounded-xl bg-slate-50 p-3 lg:grid-cols-12 dark:bg-slate-950/60"
                  >
                        <div className="min-w-0 lg:col-span-6">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-bold text-blue-700 tabular-nums dark:text-blue-400">
                              {lesson.lessonNumber} {unitSing}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {lesson.startTime}–{lesson.endTime}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{formatRoomDisplay(lesson)}</span>
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                            <span className="mr-1 font-mono text-base text-blue-700 tabular-nums dark:text-blue-400">
                              {lesson.studentOrder}.
                            </span>
                            <span>{lesson.subject}</span>
                          </div>
                        </div>
                        <div className="lg:col-span-6">
                          {renderHomeworkRightCell(lesson.subject)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
  ) : null;

  const weekDaysBlock: ReactNode = (
      <div className="space-y-3">
        {WEEKDAY_ORDER.map((dayKey) => {
          const numbered = normalizeAndNumberLessons(weekSchedule[dayKey] ?? []);
          if (numbered.length === 0) return null;

          return (
            <section
              key={dayKey}
              className="space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-5 py-3 dark:bg-slate-900">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {WEEKDAY_LABELS[dayKey]}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {exportModeEnabled && onExportDay && (
                    <button
                      type="button"
                      onClick={() => onExportDay(dayKey, WEEKDAY_LABELS[dayKey], numbered)}
                      data-testid={`export-weekday-${dayKey}`}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-50/70 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                    >
                      <Share2 className="h-3 w-3" />
                      <span>Экспорт дня</span>
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    <span>{unitPluralCap}:</span>
                    <NumberBox tone="neutral" size="xs">
                      {numbered.length}
                    </NumberBox>
                    <span>· до {numbered[numbered.length - 1].endTime}</span>
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {numbered.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="grid grid-cols-1 items-center gap-3 rounded-2xl bg-white px-5 py-3.5 lg:grid-cols-12 dark:bg-slate-900"
                  >
                    <div className="min-w-0 lg:col-span-6">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-blue-700 tabular-nums dark:text-blue-400">
                          {lesson.lessonNumber} {unitSing}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {lesson.startTime}–{lesson.endTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {formatRoomDisplay(lesson)}
                        </span>
                        {exportModeEnabled && onExportLesson && (
                          <button
                            type="button"
                            onClick={() => onExportLesson(dayKey, lesson)}
                            data-testid={`export-week-lesson-${dayKey}-${lesson.id}`}
                            aria-label={`Экспортировать ${lesson.subject}`}
                            className="inline-flex h-6 items-center gap-1 rounded bg-blue-50/70 px-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                          >
                            <Share2 className="h-3 w-3" />
                            <span>Экспорт</span>
                          </button>
                        )}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                        <span className="mr-1 font-mono text-base text-blue-700 tabular-nums dark:text-blue-400">
                          {lesson.studentOrder}.
                        </span>
                        <span>{lesson.subject}</span>
                      </div>
                    </div>

                    <div className="lg:col-span-6">
                      {renderHomeworkRightCell(lesson.subject)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
  );

  const blocksContent: Record<string, ReactNode> = {
    toolbar: toolbarBlock,
    overrides: overridesBlock,
    weekDays: weekDaysBlock,
  };

  return (
    <div className="space-y-3" data-testid="full-schedule-view">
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
                      blockId === 'toolbar'
                        ? 'Панель управления и загрузки расписания'
                        : undefined,
                      blockId === 'weekDays'
                        ? WEEKDAY_ORDER.flatMap((d) =>
                            normalizeAndNumberLessons(weekSchedule[d] ?? [])
                          )
                        : undefined,
                      blockId === 'overrides' ? overrideList : undefined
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
