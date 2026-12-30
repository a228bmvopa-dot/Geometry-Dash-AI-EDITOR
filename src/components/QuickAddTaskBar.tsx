import { useState, type FormEvent } from 'react';
import { Minus, Plus, SlidersHorizontal } from 'lucide-react';
import type { HomeworkCategoryTab, HomeworkItem } from '../types/homework';
import { inferPriorityFromDueDate } from '../utils/homeworkLogic';

interface QuickAddTaskBarProps {
  activeCategory: HomeworkCategoryTab;
  availableSubjects: string[];
  referenceDate: string;
  onAddTask: (item: HomeworkItem) => void;
  onOpenDetailedModal: () => void;
}

const ACTIVITY_TAG_SUGGESTIONS = [
  'Академия',
  'Экскурсия',
  'Секция / кружок',
  'Мероприятие',
];

function inferCountFromDescription(text: string): number | null {
  const m = /(\d+)\s*(?:практ|рисун|презент|задан|раб|лаб|шт|тем|параграф|занят)/i.exec(text);
  if (!m) return null;
  const val = Number.parseInt(m[1], 10);
  if (!Number.isFinite(val) || val < 1 || val > 99) return null;
  return val;
}

export function QuickAddTaskBar({
  activeCategory,
  availableSubjects,
  referenceDate,
  onAddTask,
  onOpenDetailedModal,
}: QuickAddTaskBarProps) {
  const [description, setDescription] = useState('');
  const [subjectTag, setSubjectTag] = useState('Без предмета');
  const [count, setCount] = useState(1);
  const [countManuallyEdited, setCountManuallyEdited] = useState(false);

  function handleDescriptionChange(next: string) {
    setDescription(next);
    if (!countManuallyEdited) {
      const inferred = inferCountFromDescription(next);
      if (inferred !== null) {
        setCount(inferred);
      }
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanDesc = description.trim();
    if (!cleanDesc) return;

    const cleanCount = Math.max(1, count || 1);
    const item: HomeworkItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dueDate: null,
      subject: subjectTag.trim() || 'Без предмета',
      description: cleanDesc,
      status: 'В работе',
      category: activeCategory,
      totalCount: cleanCount,
      completedCount: 0,
      inProgressCount: cleanCount,
      notDoneCount: 0,
      priority: inferPriorityFromDueDate(null, referenceDate),
      subtasks: [],
      updatedAt: new Date().toISOString(),
    };

    onAddTask(item);
    setDescription('');
    setCount(1);
    setCountManuallyEdited(false);
  }

  return (
    <section
      aria-label="Быстрое добавление задачи"
 className="rounded-xl bg-white p-3.5 sm:p-4 dark:bg-slate-900"
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2.5 lg:flex-row lg:items-center"
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="quick-add-desc" className="sr-only">
            Что нужно сделать
          </label>
          <input
            id="quick-add-desc"
            data-testid="quick-add-description"
            type="text"
            value={description}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            placeholder={
              activeCategory === 'homework'
                ? 'Что сделать? Например: Выучить конспект'
                : activeCategory === 'debt'
                  ? 'Что сдать? Например: 3 практические работы'
                  : 'Какое дело? Например: Экскурсия или занятие на трубе'
            }
            className="h-10 w-full rounded-lg bg-slate-100 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[140px] flex-1 sm:flex-none">
            <label htmlFor="quick-add-subject" className="sr-only">
              Предмет или тег
            </label>
            <select
              id="quick-add-subject"
              data-testid="quick-add-subject"
              value={subjectTag}
              onChange={(e) => setSubjectTag(e.target.value)}
              className="h-10 w-full rounded-lg bg-slate-100 px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:bg-slate-800/80 dark:text-slate-200"
            >
              <option value="Без предмета">
                {activeCategory === 'activity' ? 'Тег: не выбран' : 'Предмет: не выбран'}
              </option>
              {activeCategory === 'activity' &&
                ACTIVITY_TAG_SUGGESTIONS.filter((t) => !availableSubjects.includes(t)).map(
                  (tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  )
                )}
              {availableSubjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div
            className="inline-flex h-10 items-center overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800/80"
            aria-label="Количество работ"
          >
            <button
              type="button"
              onClick={() => {
                setCountManuallyEdited(true);
                setCount((c) => Math.max(1, c - 1));
              }}
              aria-label="Уменьшить количество работ"
              className="inline-flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              data-testid="quick-add-count"
              className="min-w-[3.25rem] px-1.5 text-center font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100"
            >
              {count} раб.
            </span>
            <button
              type="button"
              onClick={() => {
                setCountManuallyEdited(true);
                setCount((c) => Math.min(99, c + 1));
              }}
              aria-label="Увеличить количество работ"
              className="inline-flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="submit"
            data-testid="quick-add-submit"
            disabled={!description.trim()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Добавить</span>
          </button>

          <button
            type="button"
            onClick={onOpenDetailedModal}
            data-testid="quick-add-detailed-btn"
            title="Открыть подробную форму создания задачи"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 whitespace-nowrap dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Подробно</span>
          </button>
        </div>
      </form>
    </section>
  );
}
