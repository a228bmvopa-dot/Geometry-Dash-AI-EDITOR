import { useState, type ReactNode } from 'react';
import {
  CalendarCheck2,
  Check,
  Clock,
  Minus,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import type {
  HomeworkItem,
  TaskGrade,
  TaskStatus,
  WorkCountBucket,
} from '../types/homework';
import type {
  InstitutionProfile,
  NumberedLesson,
  TabBlockLayout,
} from '../types/schedule';
import {
  TASK_GRADE_OPTIONS,
  canTaskHaveGrade,
  formatDateRu,
  formatRelativeDueLabel,
  getCompletedDisplay,
  getEffectiveTaskGrade,
  getInProgressDisplay,
  getNotDoneDisplay,
  getTaskCategory,
  getTaskCategoryLabel,
  getWorkCounts,
  sortHomeworkItems,
} from '../utils/homeworkLogic';
import { DEFAULT_TAB_BLOCKS } from '../utils/layoutLogic';
import { matchHomeworkForSubject } from '../utils/scheduleLogic';
import { BlockEditBanner, EditableBlockShell } from './BlockEditWrapper';
import { NumberBox } from './NumberBox';

const STATUS_CHOICES: TaskStatus[] = ['В работе', 'Сдано', 'Не сделано', 'Не требуется'];

function getStatusSelectClass(status: TaskStatus): string {
  switch (status) {
    case 'В работе':
      return 'bg-blue-50/70 font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300';
    case 'Сдано':
      return 'bg-emerald-50/70 font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'Не сделано':
      return 'bg-red-50/80 font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300';
    case 'Не требуется':
      return 'bg-slate-100/70 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  }
}

function getGradeSelectClass(grade: TaskGrade | null): string {
  switch (grade) {
    case '5':
    case 'Зачёт':
      return 'bg-emerald-50/70 font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
    case '4':
      return 'bg-blue-50/70 font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300';
    case '3':
      return 'bg-amber-50/70 font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
    case '2':
    case 'Незачёт':
      return 'bg-red-50/80 font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300';
    default:
      return 'bg-white font-medium text-slate-500 dark:bg-slate-950 dark:text-slate-400';
  }
}

interface TodayTasksViewProps {
  todayIso: string;
  todayLessons: NumberedLesson[];
  items: HomeworkItem[];
  institutionProfile: InstitutionProfile;
  editMode: boolean;
  exportModeEnabled: boolean;
  blockLayout: TabBlockLayout;
  onMoveBlock: (blockId: string, dir: 'up' | 'down' | string) => void;
  onHideBlock: (blockId: string) => void;
  onRestoreBlock: (blockId: string) => void;
  onRestoreAllBlocks: () => void;
  onExitEditMode: () => void;
  onAdjustBucket: (id: string, bucket: WorkCountBucket, delta: number) => void;
  onChangeStatus: (id: string, status: TaskStatus) => void;
  onChangeGrade: (id: string, grade: TaskGrade | null) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onEditTask: (item: HomeworkItem) => void;
  onDeleteTask: (id: string) => void;
  onExportSingleTask: (item: HomeworkItem) => void;
  onExportBlock: (blockId: string, blockLabel: string, taskIds: string[], customText?: string) => void;
  onAddTask: () => void;
  onOpenAllHomework: () => void;
}

export function TodayTasksView({
  todayIso,
  todayLessons,
  items,
  institutionProfile,
  editMode,
  exportModeEnabled,
  blockLayout,
  onMoveBlock,
  onHideBlock,
  onRestoreBlock,
  onRestoreAllBlocks,
  onExitEditMode,
  onAdjustBucket,
  onChangeStatus,
  onChangeGrade,
  onToggleSubtask,
  onEditTask,
  onDeleteTask,
  onExportSingleTask,
  onExportBlock,
  onAddTask,
  onOpenAllHomework,
}: TodayTasksViewProps) {
  const [includeClosed, setIncludeClosed] = useState(false);

  const visiblePool = sortHomeworkItems(
    includeClosed
      ? items
      : items.filter((i) => i.status === 'В работе' || i.status === 'Не сделано'),
    'dueDate'
  );

  const dueTodayOrOverdue = visiblePool.filter((i) =>
    Boolean(i.dueDate && i.dueDate <= todayIso)
  );

  const todaySubjects = todayLessons.map((l) => l.subject);
  const linkedMap = new Map<string, { item: HomeworkItem; lessonSubject: string }>();
  for (const subj of todaySubjects) {
    const matched = matchHomeworkForSubject(subj, visiblePool);
    for (const m of matched) {
      if (!linkedMap.has(m.id)) {
        linkedMap.set(m.id, { item: m, lessonSubject: subj });
      }
    }
  }
  const linkedList = Array.from(linkedMap.values());

  function renderTaskCard(item: HomeworkItem, subtitleHint?: string) {
    const isOverdue = Boolean(
      item.dueDate &&
        item.dueDate < todayIso &&
        (item.status === 'В работе' || item.status === 'Не сделано')
    );
    const isDueToday = item.dueDate === todayIso;
    const cat = getTaskCategory(item);
    const counts = getWorkCounts(item);
    const inProgressText = getInProgressDisplay(item);
    const completedText = getCompletedDisplay(item);
    const notDoneText = getNotDoneDisplay(item);
    const effectiveGrade = getEffectiveTaskGrade(item);
    const isNotRequired = item.status === 'Не требуется';
    const canIncCompleted =
      counts.total === null || counts.inProgress > 0 || counts.notDone > 0;
    const canIncNotDone =
      counts.total === null || counts.inProgress > 0 || counts.completed > 0;

    return (
      <article
        key={item.id}
        data-testid={`today-task-card-${item.id}`}
        className={`rounded-xl p-4 transition-colors ${
          isOverdue
            ? 'bg-red-50/40 dark:bg-red-950/20'
            : isDueToday
              ? 'bg-blue-50/40 dark:bg-blue-950/20'
              : 'bg-white dark:bg-slate-900'
        }`}
      >
        {/* Row 1: Meta + Top Action Buttons (Status / Grade / Edit / Delete / Optional Export) */}
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {getTaskCategoryLabel(cat, true)}
              </span>
              <span className="font-bold text-slate-900 dark:text-slate-100">
                {item.subject}
              </span>
              <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                {formatDateRu(item.dueDate)} ·{' '}
                {formatRelativeDueLabel(item.dueDate, item.status, todayIso)}
              </span>
              {subtitleHint && (
                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                  {subtitleHint}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onEditTask(item)}
              className="block text-left text-sm font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
            >
              {item.description}
            </button>

            {item.notes && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {item.notes}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <select
              aria-label={`Статус для ${item.description}`}
              data-testid={`today-status-select-${item.id}`}
              value={item.status}
              onChange={(e) => onChangeStatus(item.id, e.target.value as TaskStatus)}
              className={`h-8 rounded-lg px-2.5 text-xs transition-colors focus:outline-none bg-slate-100 ${getStatusSelectClass(item.status)}`}
            >
              {STATUS_CHOICES.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            {canTaskHaveGrade(item) && (
              <select
                aria-label={`Оценка для ${item.description}`}
                data-testid={`today-grade-select-${item.id}`}
                value={effectiveGrade ?? ''}
                onChange={(e) =>
                  onChangeGrade(
                    item.id,
                    e.target.value ? (e.target.value as TaskGrade) : null
                  )
                }
                className={`h-8 rounded-lg px-2 text-xs transition-colors focus:outline-none bg-slate-100 ${getGradeSelectClass(effectiveGrade)}`}
              >
                <option value="">Без оценки</option>
                {TASK_GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    Оц: {g}
                  </option>
                ))}
              </select>
            )}

            {item.status !== 'Сдано' && (
              <button
                type="button"
                onClick={() => onChangeStatus(item.id, 'Сдано')}
                data-testid={`today-task-done-${item.id}`}
                title="Быстро отметить как Сдано"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Check className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Сдано</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onEditTask(item)}
              data-testid={`today-task-edit-${item.id}`}
              aria-label={`Редактировать ${item.subject}`}
              title="Редактировать задачу"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Редактировать</span>
            </button>

            {exportModeEnabled && (
              <button
                type="button"
                onClick={() => onExportSingleTask(item)}
                aria-label={`Экспортировать ${item.subject}`}
                data-testid={`today-task-export-${item.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-50/70 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Экспорт</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDeleteTask(item.id)}
              data-testid={`today-task-delete-${item.id}`}
              aria-label={`Удалить ${item.description}`}
              title="Удалить задачу"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400 bg-slate-100/80 dark:bg-slate-800/70"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Work Buckets (В работе / Завершено / Не сделано) */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {/* В работе */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/70 px-2.5 py-1.5 dark:bg-slate-950/50">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              В работе
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid={`today-bucket-dec-inProgress-${item.id}`}
                disabled={isNotRequired || counts.inProgress <= 0}
                onClick={() => onAdjustBucket(item.id, 'inProgress', -1)}
                aria-label={`Уменьшить В работе для ${item.description}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-300"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span
                data-testid={`today-in-progress-${item.id}`}
                className="min-w-[2.2rem] text-center"
              >
                {inProgressText !== '—' ? (
                  <NumberBox tone="accent" size="xs">
                    {inProgressText}
                  </NumberBox>
                ) : (
                  <span className="font-mono text-xs text-slate-400">—</span>
                )}
              </span>
              <button
                type="button"
                data-testid={`today-bucket-inc-inProgress-${item.id}`}
                onClick={() => onAdjustBucket(item.id, 'inProgress', 1)}
                aria-label={`Увеличить В работе для ${item.description}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Завершено / Сдано */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/70 px-2.5 py-1.5 dark:bg-slate-950/50">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Сдано
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid={`today-bucket-dec-completed-${item.id}`}
                disabled={isNotRequired || counts.completed <= 0}
                onClick={() => onAdjustBucket(item.id, 'completed', -1)}
                aria-label={`Уменьшить Завершено для ${item.description}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-300"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span
                data-testid={`today-completed-${item.id}`}
                className="min-w-[2.2rem] text-center"
              >
                {completedText !== '—' ? (
                  <NumberBox
                    tone={item.status === 'Сдано' ? 'success' : 'neutral'}
                    size="xs"
                  >
                    {completedText}
                  </NumberBox>
                ) : (
                  <span className="font-mono text-xs text-slate-400">—</span>
                )}
              </span>
              <button
                type="button"
                data-testid={`today-bucket-inc-completed-${item.id}`}
                disabled={!isNotRequired && !canIncCompleted}
                onClick={() => onAdjustBucket(item.id, 'completed', 1)}
                aria-label={`Увеличить Завершено для ${item.description}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-35 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Не сделано */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/70 px-2.5 py-1.5 dark:bg-slate-950/50">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Не сделано
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid={`today-bucket-dec-notDone-${item.id}`}
                disabled={isNotRequired || counts.notDone <= 0}
                onClick={() => onAdjustBucket(item.id, 'notDone', -1)}
                aria-label={`Уменьшить Не сделано для ${item.description}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-300"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span
                data-testid={`today-not-done-${item.id}`}
                className="min-w-[2.2rem] text-center"
              >
                {notDoneText !== '—' ? (
                  <NumberBox tone="danger" size="xs">
                    {notDoneText}
                  </NumberBox>
                ) : (
                  <span className="font-mono text-xs text-slate-400">—</span>
                )}
              </span>
              <button
                type="button"
                data-testid={`today-bucket-inc-notDone-${item.id}`}
                disabled={!isNotRequired && !canIncNotDone}
                onClick={() => onAdjustBucket(item.id, 'notDone', 1)}
                aria-label={`Увеличить Не сделано для ${item.description}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-35 dark:bg-red-950/60 dark:text-red-300"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Row 3: Inline Subtasks */}
        {item.subtasks.length > 0 && (
          <div className="mt-2.5 rounded-lg bg-slate-50/90 p-2.5 dark:bg-slate-950/60">
            <div className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Подпункты задачи:
            </div>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {item.subtasks.map((sub) => (
                <li key={sub.id}>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={sub.done}
                      onChange={() => onToggleSubtask(item.id, sub.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600 dark:border-slate-700 dark:bg-slate-900"
                    />
                    <span className={sub.done ? 'text-slate-400 line-through' : ''}>
                      {sub.title}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    );
  }

  const blockMetaMap = new Map(
    DEFAULT_TAB_BLOCKS.todayTasks.map((b) => [b.id, b])
  );
  const hiddenSet = new Set(blockLayout.hidden);
  const hiddenBlocks = blockLayout.hidden
    .map((id) => blockMetaMap.get(id))
    .filter((b): b is { id: string; label: string } => Boolean(b));
  const visibleOrder = blockLayout.order.filter((id) => !hiddenSet.has(id));

  const dueIds = dueTodayOrOverdue.map((i) => i.id);
  const linkedIds = linkedList.map((entry) => entry.item.id);
  const allTodayIds = Array.from(new Set([...dueIds, ...linkedIds]));

  const blocksContent: Record<string, ReactNode> = {
    todaySummary: (
 <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
            <CalendarCheck2 className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>На сегодня / просрочено:</span>
            <NumberBox tone={dueTodayOrOverdue.length > 0 ? 'danger' : 'neutral'} size="sm">
              {dueTodayOrOverdue.length}
            </NumberBox>
          </span>
          <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
            <Clock className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>К сегодняшним ({institutionProfile.unitPlural}):</span>
            <NumberBox tone="accent" size="sm">
              {linkedList.length}
            </NumberBox>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIncludeClosed((v) => !v)}
            data-testid="today-tasks-toggle-closed-btn"
            className={`inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium transition-colors ${
              includeClosed
                ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200'
            }`}
          >
            {includeClosed ? 'Показаны все статусы' : 'Только активные'}
          </button>
          <button
            type="button"
            onClick={onOpenAllHomework}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
          >
            <span>Все задания</span>
          </button>
          <button
            type="button"
            onClick={onAddTask}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Добавить</span>
          </button>
        </div>
      </section>
    ),
    dueTodayList: (
 <section className="space-y-2.5 rounded-xl bg-white p-4 sm:p-5 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Срочно и со сроком до {formatDateRu(todayIso)}
          </h2>
          <NumberBox tone={dueTodayOrOverdue.length > 0 ? 'danger' : 'success'} size="xs">
            {dueTodayOrOverdue.length}
          </NumberBox>
        </div>
        {dueTodayOrOverdue.length === 0 ? (
          <div className="rounded-lg bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
            На сегодня просроченных или горящих задач нет.
          </div>
        ) : (
          <div className="space-y-2.5">
            {dueTodayOrOverdue.map((item) => renderTaskCard(item))}
          </div>
        )}
      </section>
    ),
    lessonLinkedList: (
 <section className="space-y-2.5 rounded-xl bg-white p-4 sm:p-5 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            По предметам сегодняшнего расписания ({todayLessons.length})
          </h2>
          <NumberBox tone="accent" size="xs">
            {linkedList.length}
          </NumberBox>
        </div>
        {linkedList.length === 0 ? (
          <div className="rounded-lg bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500 dark:bg-slate-950/50 dark:text-slate-400">
            {todayLessons.length === 0
              ? `Сегодня нет занятий в расписании.`
              : `По сегодняшним предметам активных ДЗ и долгов нет.`}
          </div>
        ) : (
          <div className="space-y-2.5">
            {linkedList.map(({ item, lessonSubject }) =>
              renderTaskCard(item, `Сегодня есть: ${lessonSubject}`)
            )}
          </div>
        )}
      </section>
    ),
  };

  function resolveBlockExportPayload(blockId: string) {
    if (blockId === 'dueTodayList') {
      return {
        taskIds: dueIds,
        customText: `Срочные и со сроком до ${formatDateRu(todayIso)}: ${dueIds.length}`,
      };
    }
    if (blockId === 'lessonLinkedList') {
      return {
        taskIds: linkedIds,
        customText: `Задания к сегодняшним занятиям: ${linkedIds.length}`,
      };
    }
    return {
      taskIds: allTodayIds,
      customText: `Сводка: срочных/на сегодня — ${dueIds.length}, к сегодняшним занятиям — ${linkedIds.length}`,
    };
  }

  return (
    <div className="space-y-3" data-testid="today-tasks-view">
      {editMode && (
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
        const expInfo = resolveBlockExportPayload(blockId);
        return (
          <EditableBlockShell
            key={blockId}
            blockId={blockId}
            label={meta.label}
            editMode={editMode}
            exportModeEnabled={exportModeEnabled}
            onExportBlock={() =>
              onExportBlock(blockId, meta.label, expInfo.taskIds, expInfo.customText)
            }
            isFirst={idx === 0}
            isLast={idx === visibleOrder.length - 1}
            onMoveUp={() => onMoveBlock(blockId, 'up')}
            onMoveDown={() => onMoveBlock(blockId, 'down')}
            onHide={() => onHideBlock(blockId)}
            onDropBlock={(src, target) => onMoveBlock(src, target)}
          >
            {content}
          </EditableBlockShell>
        );
      })}
    </div>
  );
}
