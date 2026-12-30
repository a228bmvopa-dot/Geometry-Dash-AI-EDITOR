import { Check, Minus, Plus, Share2 } from 'lucide-react';
import type {
  HomeworkItem,
  TaskGrade,
  TaskStatus,
  WorkCountBucket,
} from '../types/homework';
import {
  TASK_GRADE_OPTIONS,
  canTaskHaveGrade,
  formatDateRu,
  getCompletedDisplay,
  getDeadlineBucket,
  getEffectiveTaskGrade,
  getInProgressDisplay,
  getNotDoneDisplay,
  getWorkCounts,
  type DeadlineBucketId,
} from '../utils/homeworkLogic';
import { addDaysToIsoDate } from '../utils/scheduleLogic';
import { NumberBox } from './NumberBox';

const STATUS_CHOICES: TaskStatus[] = ['В работе', 'Сдано', 'Не сделано', 'Не требуется'];

interface DeadlineTimelineProps {
  items: HomeworkItem[];
  urgencyRanks: Record<string, number | null>;
  referenceDate: string;
  onAdjustBucket: (id: string, bucket: WorkCountBucket, delta: number) => void;
  onChangeStatus: (id: string, status: TaskStatus) => void;
  onChangeGrade?: (id: string, grade: TaskGrade | null) => void;
  onEdit: (item: HomeworkItem) => void;
  onExportTask?: (item: HomeworkItem) => void;
}

function shortDateRu(iso: string): string {
  return formatDateRu(iso).slice(0, 5);
}

export function DeadlineTimeline({
  items,
  urgencyRanks,
  referenceDate,
  onAdjustBucket,
  onChangeStatus,
  onChangeGrade,
  onEdit,
  onExportTask,
}: DeadlineTimelineProps) {
  const bucketMeta: Array<{
    id: DeadlineBucketId;
    title: string;
    subtitle: string;
  }> = [
    {
      id: 'earlier',
      title: 'С предыдущих дат',
      subtitle: 'Работы с прошлых пар, которые ещё нужно доделать',
    },
    {
      id: 'tomorrow',
      title: `Сегодня и завтра (${shortDateRu(referenceDate)} – ${shortDateRu(addDaysToIsoDate(referenceDate, 1))})`,
      subtitle: 'Ближайшие сроки сдачи',
    },
    {
      id: 'thisWeek',
      title: `Ближайшие дни (${shortDateRu(addDaysToIsoDate(referenceDate, 2))} – ${shortDateRu(addDaysToIsoDate(referenceDate, 6))})`,
      subtitle: 'Текущая неделя',
    },
    {
      id: 'nextWeek',
      title: `Следующая неделя (${shortDateRu(addDaysToIsoDate(referenceDate, 7))} – ${shortDateRu(addDaysToIsoDate(referenceDate, 13))})`,
      subtitle: 'Плановая сдача со следующей недели',
    },
    {
      id: 'laterDecember',
      title: 'Позже / без точного срока',
      subtitle: 'Закрытие до конца семестра',
    },
    {
      id: 'closed',
      title: 'Сдано и закрыто',
      subtitle: 'Выполненные задачи',
    },
  ];

  const grouped = new Map<DeadlineBucketId, HomeworkItem[]>();
  for (const b of bucketMeta) grouped.set(b.id, []);

  for (const item of items) {
    const bucket = getDeadlineBucket(item, referenceDate);
    grouped.get(bucket)?.push(item);
  }

  if (items.length === 0) {
    return (
      <div
 className="rounded-xl bg-white px-6 py-10 text-center text-sm text-slate-500 dark:bg-slate-900 dark:text-slate-400"
        data-testid="deadline-timeline-empty"
      >
        В этом разделе пока нет задач.
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="deadline-timeline">
      {bucketMeta.map((bucket) => {
        const list = grouped.get(bucket.id) ?? [];
        if (list.length === 0) return null;

        return (
          <section
            key={bucket.id}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-white px-5 py-3.5 dark:bg-slate-900">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {bucket.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {bucket.subtitle}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Задач:</span>
                <NumberBox tone="neutral" size="xs">
                  {list.length}
                </NumberBox>
              </span>
            </div>

            <ul className="space-y-2.5">
              {list.map((item) => {
                const isClosed =
                  item.status === 'Сдано' || item.status === 'Не требуется';
                const isNotRequired = item.status === 'Не требуется';
                const rank = urgencyRanks[item.id] ?? null;
                const counts = getWorkCounts(item);
                const inWork = getInProgressDisplay(item);
                const done = getCompletedDisplay(item);
                const notDone = getNotDoneDisplay(item);
                const subjectLabel = item.subject.trim() || 'Без предмета';
                const currentGrade = getEffectiveTaskGrade(item);

                return (
                  <li
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl bg-white px-5 py-3.5 lg:flex-row lg:items-center dark:bg-slate-900"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rank !== null && (
                          <span className="mr-1.5 font-mono text-blue-700 tabular-nums dark:text-blue-400">
                            {rank}.
                          </span>
                        )}
                        <span>{item.description}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {subjectLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {isClosed ? '—' : formatDateRu(item.dueDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.priority}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.status}</span>
                        {currentGrade && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              Оценка: {currentGrade}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-1 dark:bg-slate-950">
                          <span>В раб:</span>
                          <button
                            type="button"
                            disabled={isNotRequired || counts.inProgress <= 0}
                            onClick={() => onAdjustBucket(item.id, 'inProgress', -1)}
                            aria-label={`Уменьшить В работе: ${item.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <NumberBox tone="accent" size="xs">
                            {inWork}
                          </NumberBox>
                          <button
                            type="button"
                            onClick={() => onAdjustBucket(item.id, 'inProgress', 1)}
                            aria-label={`Увеличить В работе: ${item.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-blue-700 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900/50"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-1 dark:bg-slate-950">
                          <span>Сдано:</span>
                          <button
                            type="button"
                            disabled={isNotRequired || counts.completed <= 0}
                            onClick={() => onAdjustBucket(item.id, 'completed', -1)}
                            aria-label={`Уменьшить Завершено: ${item.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <NumberBox
                            tone={item.status === 'Сдано' ? 'success' : 'neutral'}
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
                            onClick={() => onAdjustBucket(item.id, 'completed', 1)}
                            aria-label={`Увеличить Завершено: ${item.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-emerald-700 hover:bg-emerald-100 disabled:opacity-35 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-1.5 py-1 dark:bg-slate-950">
                          <span>Не сдел:</span>
                          <button
                            type="button"
                            disabled={isNotRequired || counts.notDone <= 0}
                            onClick={() => onAdjustBucket(item.id, 'notDone', -1)}
                            aria-label={`Уменьшить Не сделано: ${item.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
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
                            onClick={() => onAdjustBucket(item.id, 'notDone', 1)}
                            aria-label={`Увеличить Не сделано: ${item.description}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-red-700 hover:bg-red-100 disabled:opacity-35 dark:text-red-300 dark:hover:bg-red-900/50"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      {canTaskHaveGrade(item) && onChangeGrade && (
                        <select
                          aria-label={`Оценка для ${item.description}`}
                          value={currentGrade ?? ''}
                          onChange={(e) =>
                            onChangeGrade(
                              item.id,
                              (e.target.value || null) as TaskGrade | null
                            )
                          }
                          className="h-8 rounded-lg bg-slate-100 px-2 font-mono text-xs font-medium text-slate-700 focus:outline-none dark:bg-slate-800/80 dark:text-slate-200"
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
                        aria-label={`Статус для ${item.description}`}
                        value={item.status}
                        onChange={(e) =>
                          onChangeStatus(item.id, e.target.value as TaskStatus)
                        }
                        className="h-8 rounded-lg bg-slate-100 px-2 text-xs font-medium text-slate-700 focus:outline-none dark:bg-slate-800/80 dark:text-slate-200"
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
                          onClick={() => onExportTask(item)}
                          data-testid={`timeline-export-task-${item.id}`}
                          aria-label={`Экспортировать ${item.description}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-50/70 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>Экспорт</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
                      >
                        {isClosed ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : null}
                        <span>Открыть</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
