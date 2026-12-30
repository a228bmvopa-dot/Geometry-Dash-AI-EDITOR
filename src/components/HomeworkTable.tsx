import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Minus,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import type {
  HomeworkItem,
  TaskCategory,
  TaskGrade,
  TaskPriority,
  TaskStatus,
  WorkCountBucket,
} from '../types/homework';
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
  getWorkCounts,
} from '../utils/homeworkLogic';
import { NumberBox } from './NumberBox';

interface HomeworkTableProps {
  items: HomeworkItem[];
  urgencyRanks: Record<string, number | null>;
  referenceDate: string;
  availableSubjects?: string[];
  emptyTitle?: string;
  emptySubtitle?: string;
  addButtonLabel?: string;
  onAdjustBucket: (id: string, bucket: WorkCountBucket, delta: number) => void;
  onChangeStatus: (id: string, status: TaskStatus) => void;
  onChangeSubject?: (id: string, subject: string) => void;
  onChangeCategory?: (id: string, category: TaskCategory) => void;
  onChangeGrade?: (id: string, grade: TaskGrade | null) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onEdit: (item: HomeworkItem) => void;
  onDelete: (id: string) => void;
  onExportTask?: (item: HomeworkItem) => void;
  onResetFilters?: () => void;
  onAddNew: () => void;
}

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

function getPriorityTextClass(priority: TaskPriority): string {
  switch (priority) {
    case 'Срочно':
      return 'font-semibold text-red-700 dark:text-red-400';
    case 'Высокий':
      return 'font-semibold text-amber-700 dark:text-amber-400';
    case 'Средний':
      return 'font-medium text-slate-600 dark:text-slate-300';
    case 'Низкий':
      return 'font-medium text-slate-500 dark:text-slate-400';
    case 'Закрыто':
      return 'font-medium text-slate-400 dark:text-slate-500';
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

export function HomeworkTable({
  items,
  urgencyRanks,
  referenceDate,
  availableSubjects = [],
  emptyTitle = 'Задач по выбранному фильтру не найдено',
  emptySubtitle = 'Сбросьте поиск или добавьте новую задачу сверху.',
  addButtonLabel = 'Добавить задачу',
  onAdjustBucket,
  onChangeStatus,
  onChangeSubject,
  onChangeCategory,
  onChangeGrade,
  onToggleSubtask,
  onEdit,
  onDelete,
  onExportTask,
  onResetFilters,
  onAddNew,
}: HomeworkTableProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  function toggleExpand(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  if (items.length === 0) {
    return (
      <div
        data-testid="homework-table-empty"
 className="rounded-xl bg-white px-6 py-12 text-center dark:bg-slate-900"
      >
        <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {emptyTitle}
        </p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {emptySubtitle}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Показать все
            </button>
          )}
          <button
            type="button"
            onClick={onAddNew}
            data-testid="empty-add-task-btn"
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            {addButtonLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="homework-table"
      className="space-y-2.5"
    >
      {items.map((item) => {
        const isClosed =
          item.status === 'Сдано' || item.status === 'Не требуется';
        const isNotRequired = item.status === 'Не требуется';
        const rank = urgencyRanks[item.id] ?? null;
        const dateDisplay = isClosed ? '' : formatDateRu(item.dueDate);
        const relativeLabel = formatRelativeDueLabel(
          item.dueDate,
          item.status,
          referenceDate
        );
        const counts = getWorkCounts(item);
        const inProgressText = getInProgressDisplay(item);
        const completedText = getCompletedDisplay(item);
        const notDoneText = getNotDoneDisplay(item);
        const gradeAllowed = canTaskHaveGrade(item);
        const currentGrade = getEffectiveTaskGrade(item);
        const isExpanded = Boolean(expandedIds[item.id]);
        const hasSubtasks = item.subtasks.length > 0;
        const currentSubject = item.subject.trim() || 'Без предмета';
        const subjectChoices = Array.from(
          new Set(
            ['Без предмета', ...availableSubjects, currentSubject].filter(Boolean)
          )
        );

        const canIncCompleted =
          counts.total === null || counts.inProgress > 0 || counts.notDone > 0;
        const canIncNotDone =
          counts.total === null || counts.inProgress > 0 || counts.completed > 0;

        return (
          <article
            key={item.id}
            data-testid={`task-row-${item.id}`}
            className={`rounded-2xl p-4 transition-colors sm:px-5 sm:py-4 ${
              isClosed ? 'bg-slate-50/70 dark:bg-slate-900/50' : 'bg-white dark:bg-slate-900'
            }`}
          >
            <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
              {/* Left: Task-first description & quiet inline metadata / subject tag */}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start gap-2">
                  {hasSubtasks && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      aria-expanded={isExpanded}
                      aria-label={`Показать состав работ: ${item.description}`}
                      className="mt-0.5 shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3
                      className={`text-base font-semibold leading-snug ${
                        isClosed
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {rank !== null && (
                        <span className="mr-1.5 font-mono text-sm font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                          {rank}.
                        </span>
                      )}
                      <span>{item.description}</span>
                    </h3>
                    {item.notes && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Inline metadata + Subject tag selector */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {onChangeSubject ? (
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-slate-400 dark:text-slate-500">Предмет:</span>
                      <select
                        data-testid={`task-subject-${item.id}`}
                        aria-label={`Предмет для задачи ${item.description}`}
                        value={currentSubject}
                        onChange={(e) => onChangeSubject(item.id, e.target.value)}
                        className={`h-7 rounded-md px-2 text-xs font-medium focus:outline-none ${
                          currentSubject === 'Без предмета'
                            ? 'bg-slate-50 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400'
                            : 'bg-slate-100 text-slate-800 dark:bg-slate-800/80 dark:text-slate-200'
                        }`}
                      >
                        {subjectChoices.map((subj) => (
                          <option key={subj} value={subj}>
                            {subj}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <span
                      data-testid={`task-subject-${item.id}`}
                      className="font-medium text-slate-700 dark:text-slate-300"
                    >
                      {currentSubject}
                    </span>
                  )}

                  {dateDisplay && dateDisplay !== '—' && (
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {dateDisplay}
                      {relativeLabel ? ` (${relativeLabel})` : ''}
                    </span>
                  )}

                  <span className={getPriorityTextClass(item.priority)}>
                    {item.priority}
                  </span>

                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {counts.total !== null ? `Всего: ${counts.total}` : 'Всего: не задано'}
                  </span>

                  {onChangeCategory && (
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-slate-400 dark:text-slate-500">Раздел:</span>
                      <select
                        data-testid={`move-category-${item.id}`}
                        aria-label={`Раздел для задачи ${item.description}`}
                        value={getTaskCategory(item)}
                        onChange={(e) =>
                          onChangeCategory(item.id, e.target.value as TaskCategory)
                        }
                        className="h-7 rounded-md bg-slate-100 px-2 text-xs font-medium text-blue-700 focus:outline-none dark:bg-slate-800/80 dark:text-blue-400"
                      >
                        <option value="homework">ДЗ</option>
                        <option value="debt">Задолженность</option>
                        <option value="activity">Дела в академии</option>
                      </select>
                    </label>
                  )}

                  {gradeAllowed && onChangeGrade && (
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-slate-400 dark:text-slate-500">Оценка:</span>
                      <select
                        data-testid={`grade-select-${item.id}`}
                        aria-label={`Оценка для задачи ${item.description}`}
                        value={currentGrade ?? ''}
                        onChange={(e) =>
                          onChangeGrade(
                            item.id,
                            (e.target.value || null) as TaskGrade | null
                          )
                        }
                        className={`h-7 rounded-md px-2 font-mono text-xs tabular-nums focus:outline-none ${getGradeSelectClass(
                          currentGrade
                        )}`}
                      >
                        <option value="">—</option>
                        {TASK_GRADE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>

              {/* Right: 3 independent work count steppers + status + edit/delete */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between xl:justify-end">
                <div className="grid grid-cols-3 gap-2">
                  {/* В работе */}
                  <div className="rounded-lg bg-slate-50/70 px-2 py-1.5 dark:bg-slate-950/50">
                    <div className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      В работе
                    </div>
                    <div className="mt-1 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        data-testid={`bucket-dec-inProgress-${item.id}`}
                        disabled={isNotRequired || counts.inProgress <= 0}
                        onClick={() => onAdjustBucket(item.id, 'inProgress', -1)}
                        aria-label={`Уменьшить В работе для ${item.description}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-white text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span
                        data-testid={`in-progress-${item.id}`}
                        className="min-w-[2.4rem] text-center"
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
                        data-testid={`bucket-inc-inProgress-${item.id}`}
                        onClick={() => onAdjustBucket(item.id, 'inProgress', 1)}
                        aria-label={`Увеличить В работе для ${item.description}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-blue-50 text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Завершено */}
                  <div className="rounded-lg bg-slate-50/70 px-2 py-1.5 dark:bg-slate-950/50">
                    <div className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Завершено
                    </div>
                    <div className="mt-1 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        data-testid={`bucket-dec-completed-${item.id}`}
                        disabled={isNotRequired || counts.completed <= 0}
                        onClick={() => onAdjustBucket(item.id, 'completed', -1)}
                        aria-label={`Уменьшить Завершено для ${item.description}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-white text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span
                        data-testid={`completed-${item.id}`}
                        className="min-w-[2.4rem] text-center"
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
                        data-testid={`bucket-inc-completed-${item.id}`}
                        disabled={!isNotRequired && !canIncCompleted}
                        onClick={() => onAdjustBucket(item.id, 'completed', 1)}
                        aria-label={`Увеличить Завершено для ${item.description}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Не сделано */}
                  <div className="rounded-lg bg-slate-50/70 px-2 py-1.5 dark:bg-slate-950/50">
                    <div className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Не сделано
                    </div>
                    <div className="mt-1 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        data-testid={`bucket-dec-notDone-${item.id}`}
                        disabled={isNotRequired || counts.notDone <= 0}
                        onClick={() => onAdjustBucket(item.id, 'notDone', -1)}
                        aria-label={`Уменьшить Не сделано для ${item.description}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-white text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span
                        data-testid={`not-done-${item.id}`}
                        className="min-w-[2.4rem] text-center"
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
                        data-testid={`bucket-inc-notDone-${item.id}`}
                        disabled={!isNotRequired && !canIncNotDone}
                        onClick={() => onAdjustBucket(item.id, 'notDone', 1)}
                        aria-label={`Увеличить Не сделано для ${item.description}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded bg-red-50 text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Status selector + Edit / Delete */}
                <div className="flex items-center gap-1.5 sm:justify-end">
                  <select
                    data-testid={`status-select-${item.id}`}
                    aria-label={`Статус для ${item.description}`}
                    value={item.status}
                    onChange={(e) =>
                      onChangeStatus(item.id, e.target.value as TaskStatus)
                    }
                    className={`h-9 flex-1 sm:flex-none rounded-lg px-2.5 text-xs transition-colors focus:outline-none bg-slate-100 ${getStatusSelectClass(item.status)}`}
                  >
                    {STATUS_CHOICES.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  {onExportTask && (
                    <button
                      type="button"
                      data-testid={`export-task-${item.id}`}
                      onClick={() => onExportTask(item)}
                      aria-label={`Экспортировать задачу ${item.description}`}
                      title="Экспортировать это задание"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-400 bg-slate-100/80 dark:bg-slate-800/70"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid={`edit-task-${item.id}`}
                    onClick={() => onEdit(item)}
                    aria-label={`Редактировать задачу ${item.description}`}
                    title="Редактировать"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 bg-slate-100/80 dark:bg-slate-800/70"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    data-testid={`delete-task-${item.id}`}
                    onClick={() => onDelete(item.id)}
                    aria-label={`Удалить задачу ${item.description}`}
                    title="Удалить"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-400 bg-slate-100/80 dark:bg-slate-800/70"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {hasSubtasks && isExpanded && (
              <div className="mt-3 rounded-lg bg-slate-50/90 p-3 dark:bg-slate-950/60">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Подпункты задачи:
                </div>
                <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {item.subtasks.map((sub) => (
                    <li key={sub.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={sub.done}
                          onChange={() => onToggleSubtask(item.id, sub.id)}
                          className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 dark:border-slate-700 dark:bg-slate-900"
                        />
                        <span
                          className={
                            sub.done
                              ? 'text-slate-400 line-through dark:text-slate-500'
                              : ''
                          }
                        >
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
      })}
    </div>
  );
}
