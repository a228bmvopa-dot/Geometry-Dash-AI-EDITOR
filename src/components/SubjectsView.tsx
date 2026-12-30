import { Minus, Pencil, Plus, Share2 } from 'lucide-react';
import type {
  HomeworkItem,
  TaskGrade,
  TaskStatus,
  WorkCountBucket,
} from '../types/homework';
import {
  TASK_GRADE_OPTIONS,
  canTaskHaveGrade,
  computeGradeStats,
  formatAverageGrade,
  formatDateRu,
  getCompletedDisplay,
  getEffectiveTaskGrade,
  getInProgressDisplay,
  getNotDoneDisplay,
  getWorkCounts,
  type GradeStats,
} from '../utils/homeworkLogic';
import { NumberBox } from './NumberBox';

const STATUS_CHOICES: TaskStatus[] = ['В работе', 'Сдано', 'Не сделано', 'Не требуется'];

interface SubjectsViewProps {
  items: HomeworkItem[];
  urgencyRanks: Record<string, number | null>;
  onAdjustBucket: (id: string, bucket: WorkCountBucket, delta: number) => void;
  onChangeStatus: (id: string, status: TaskStatus) => void;
  onChangeGrade?: (id: string, grade: TaskGrade | null) => void;
  onEdit: (item: HomeworkItem) => void;
  onExportTask?: (item: HomeworkItem) => void;
}

interface SubjectGroup {
  subject: string;
  entries: HomeworkItem[];
  totalKnown: number;
  completedKnown: number;
  hasIndeterminate: boolean;
  allClosed: boolean;
  gradeStats: GradeStats;
}

export function SubjectsView({
  items,
  urgencyRanks,
  onAdjustBucket,
  onChangeStatus,
  onChangeGrade,
  onEdit,
  onExportTask,
}: SubjectsViewProps) {
  const groupMap = new Map<string, HomeworkItem[]>();
  for (const item of items) {
    const key = item.subject.trim() || 'Без предмета';
    const arr = groupMap.get(key) ?? [];
    arr.push(item);
    groupMap.set(key, arr);
  }

  const groups: SubjectGroup[] = Array.from(groupMap.entries()).map(
    ([subject, entries]) => {
      let totalKnown = 0;
      let completedKnown = 0;
      let hasIndeterminate = false;
      let allClosed = true;

      for (const e of entries) {
        if (e.status === 'В работе' || e.status === 'Не сделано') allClosed = false;
        if (e.status === 'Не требуется') continue;

        const counts = getWorkCounts(e);
        if (counts.total !== null && counts.total > 0) {
          totalKnown += counts.total;
          completedKnown += counts.completed;
        } else {
          hasIndeterminate = true;
          completedKnown += counts.completed;
        }
      }

      return {
        subject,
        entries,
        totalKnown,
        completedKnown,
        hasIndeterminate,
        allClosed,
        gradeStats: computeGradeStats(entries),
      };
    }
  );

  if (groups.length === 0) {
    return (
      <div
 className="rounded-xl bg-white px-6 py-10 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400"
        data-testid="subjects-grid-empty"
      >
        В этом разделе пока нет задач.
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-1 gap-3 md:grid-cols-2"
      data-testid="subjects-grid"
    >
      {groups.map((group) => {
        const pct =
          group.totalKnown > 0
            ? Math.round((group.completedKnown / group.totalKnown) * 100)
            : group.allClosed
              ? 100
              : 0;

        return (
          <section
            key={group.subject}
 className="flex flex-col justify-between rounded-xl bg-white p-5 dark:bg-slate-900"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {group.subject}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {group.entries.every((e) => e.status === 'Не требуется')
                      ? 'Занятий и заданий нет'
                      : group.totalKnown > 0
                        ? `Завершено ${group.completedKnown} из ${group.totalKnown}`
                        : `Завершено работ: ${group.completedKnown} (точное количество не задано)`}
                    {group.gradeStats.averageNumeric !== null && (
                      <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                        {' '}
                        · Средний балл: {formatAverageGrade(group.gradeStats.averageNumeric)}
                      </span>
                    )}
                    {group.gradeStats.zachetCount > 0 && (
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {' '}
                        · Зачётов: {group.gradeStats.zachetCount}
                      </span>
                    )}
                  </p>
                </div>
                {group.entries.every((e) => e.status === 'Не требуется') ? (
                  <span className="font-mono text-sm font-semibold text-slate-500 dark:text-slate-400">
                    —
                  </span>
                ) : (
                  <NumberBox
                    tone={group.allClosed ? 'success' : 'accent'}
                    size="sm"
                  >
                    {pct}%
                  </NumberBox>
                )}
              </div>

              {!group.entries.every((e) => e.status === 'Не требуется') && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full transition-all duration-200 ${
                      group.allClosed
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : 'bg-blue-700 dark:bg-blue-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}

              <ul className="mt-4 space-y-2.5">
                {group.entries.map((entry) => {
                  const isClosed =
                    entry.status === 'Сдано' || entry.status === 'Не требуется';
                  const isNotRequired = entry.status === 'Не требуется';
                  const rank = urgencyRanks[entry.id] ?? null;
                  const counts = getWorkCounts(entry);
                  const inWork = getInProgressDisplay(entry);
                  const done = getCompletedDisplay(entry);
                  const notDone = getNotDoneDisplay(entry);
                  const entryGrade = getEffectiveTaskGrade(entry);

                  return (
                    <li
                      key={entry.id}
                      className="space-y-2.5 rounded-xl bg-slate-50/80 p-3 text-sm dark:bg-slate-950/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {rank !== null && (
                              <span className="mr-1.5 font-mono font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                                {rank}.
                              </span>
                            )}
                            <span>{entry.description}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {!isClosed && entry.dueDate && <span>{formatDateRu(entry.dueDate)}</span>}
                            {entryGrade && (
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                Оценка: {entryGrade}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {canTaskHaveGrade(entry) && onChangeGrade && (
                            <select
                              aria-label={`Оценка для ${entry.description}`}
                              value={entryGrade ?? ''}
                              onChange={(e) =>
                                onChangeGrade(
                                  entry.id,
                                  (e.target.value || null) as TaskGrade | null
                                )
                              }
                              className="h-8 rounded-md bg-slate-100 px-2 font-mono text-xs font-medium text-slate-700 focus:outline-none dark:bg-slate-800/80 dark:text-slate-200"
                            >
                              <option value="">Оц: —</option>
                              {TASK_GRADE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  Оц: {opt}
                                </option>
                              ))}
                            </select>
                          )}
                          <select
                            aria-label={`Статус для ${entry.description}`}
                            value={entry.status}
                            onChange={(e) =>
                              onChangeStatus(entry.id, e.target.value as TaskStatus)
                            }
                            className="h-8 rounded-md bg-slate-100 px-2 text-xs font-medium text-slate-700 focus:outline-none dark:bg-slate-800/80 dark:text-slate-200"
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
                              onClick={() => onExportTask(entry)}
                              aria-label={`Экспортировать ${entry.description}`}
                              data-testid={`subjects-export-task-${entry.id}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-950/40 dark:hover:text-blue-300"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEdit(entry)}
                            aria-label={`Редактировать ${entry.description}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 dark:bg-slate-950">
                          <span>В раб:</span>
                          <button
                            type="button"
                            disabled={isNotRequired || counts.inProgress <= 0}
                            onClick={() => onAdjustBucket(entry.id, 'inProgress', -1)}
                            aria-label={`Уменьшить В работе для ${entry.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <NumberBox tone="accent" size="xs">
                            {inWork}
                          </NumberBox>
                          <button
                            type="button"
                            onClick={() => onAdjustBucket(entry.id, 'inProgress', 1)}
                            aria-label={`Увеличить В работе для ${entry.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-blue-700 hover:bg-blue-100 dark:text-blue-300"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 dark:bg-slate-950">
                          <span>Сдано:</span>
                          <button
                            type="button"
                            disabled={isNotRequired || counts.completed <= 0}
                            onClick={() => onAdjustBucket(entry.id, 'completed', -1)}
                            aria-label={`Уменьшить Завершено для ${entry.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <NumberBox
                            tone={entry.status === 'Сдано' ? 'success' : 'neutral'}
                            size="xs"
                          >
                            {done}
                          </NumberBox>
                          <button
                            type="button"
                            disabled={
                              !isNotRequired &&
                              counts.total !== null &&
                              counts.inProgress === 0 &&
                              counts.notDone === 0
                            }
                            onClick={() => onAdjustBucket(entry.id, 'completed', 1)}
                            aria-label={`Увеличить Завершено для ${entry.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-emerald-700 hover:bg-emerald-100 disabled:opacity-35 dark:text-emerald-300"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 dark:bg-slate-950">
                          <span>Не сдел:</span>
                          <button
                            type="button"
                            disabled={isNotRequired || counts.notDone <= 0}
                            onClick={() => onAdjustBucket(entry.id, 'notDone', -1)}
                            aria-label={`Уменьшить Не сделано для ${entry.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <NumberBox tone={notDone !== '—' ? 'danger' : 'neutral'} size="xs">
                            {notDone}
                          </NumberBox>
                          <button
                            type="button"
                            disabled={
                              !isNotRequired &&
                              counts.total !== null &&
                              counts.inProgress === 0 &&
                              counts.completed === 0
                            }
                            onClick={() => onAdjustBucket(entry.id, 'notDone', 1)}
                            aria-label={`Увеличить Не сделано для ${entry.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-red-700 hover:bg-red-100 disabled:opacity-35 dark:text-red-300"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        );
      })}
    </div>
  );
}
