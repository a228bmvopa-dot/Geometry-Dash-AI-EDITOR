import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import type {
  HomeworkItem,
  SubTask,
  TaskCategory,
  TaskGrade,
  TaskPriority,
  TaskStatus,
} from '../types/homework';
import {
  TASK_GRADE_OPTIONS,
  deriveStatusFromCounts,
  getEffectiveTaskGrade,
  getTaskCategory,
  getWorkCounts,
  isPassingGrade,
} from '../utils/homeworkLogic';
import { SegmentedDateInput } from './SegmentedDateInput';

interface TaskModalProps {
  isOpen: boolean;
  editingItem: HomeworkItem | null;
  defaultCategory?: TaskCategory;
  availableSubjects?: string[];
  todayIso?: string;
  onClose: () => void;
  onSave: (item: HomeworkItem) => void;
}

const PRIORITY_OPTIONS: TaskPriority[] = [
  'Срочно',
  'Высокий',
  'Средний',
  'Низкий',
  'Закрыто',
];

const ACTIVITY_TAG_SUGGESTIONS = [
  'Академия',
  'Экскурсия',
  'Секция / кружок',
  'Мероприятие',
];

export function TaskModal({
  isOpen,
  editingItem,
  defaultCategory = 'homework',
  availableSubjects = [],
  todayIso,
  onClose,
  onSave,
}: TaskModalProps) {
  const effectiveTodayIso =
    todayIso ||
    (() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    })();
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('Без предмета');
  const [customSubjectMode, setCustomSubjectMode] = useState(false);
  const [category, setCategory] = useState<TaskCategory>(defaultCategory);
  const [dueDate, setDueDate] = useState(effectiveTodayIso);
  const [noDate, setNoDate] = useState(false);
  const [notRequired, setNotRequired] = useState(false);
  const [priority, setPriority] = useState<TaskPriority>('Средний');
  const [unspecifiedTotal, setUnspecifiedTotal] = useState(false);
  const [inProgressCount, setInProgressCount] = useState(1);
  const [completedCount, setCompletedCount] = useState(0);
  const [notDoneCount, setNotDoneCount] = useState(0);
  const [grade, setGrade] = useState<TaskGrade | null>(null);
  const [notes, setNotes] = useState('');
  const [subtasks, setSubtasks] = useState<SubTask[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingItem) {
      const counts = getWorkCounts(editingItem);
      const subj = editingItem.subject.trim() || 'Без предмета';
      setDescription(editingItem.description);
      setSubject(subj);
      setCustomSubjectMode(
        subj !== 'Без предмета' && !availableSubjects.includes(subj)
      );
      setCategory(getTaskCategory(editingItem));
      setDueDate(editingItem.dueDate ?? effectiveTodayIso);
      setNoDate(editingItem.dueDate === null);
      setNotRequired(editingItem.status === 'Не требуется');
      setPriority(editingItem.priority);
      setUnspecifiedTotal(editingItem.totalCount === null);
      setInProgressCount(counts.inProgress);
      setCompletedCount(counts.completed);
      setNotDoneCount(counts.notDone);
      setGrade(getEffectiveTaskGrade(editingItem));
      setNotes(editingItem.notes ?? '');
      setSubtasks(editingItem.subtasks);
    } else {
      setDescription('');
      setSubject('Без предмета');
      setCustomSubjectMode(false);
      setCategory(defaultCategory);
      setDueDate(effectiveTodayIso);
      setNoDate(false);
      setNotRequired(false);
      setPriority('Средний');
      setUnspecifiedTotal(false);
      setInProgressCount(1);
      setCompletedCount(0);
      setNotDoneCount(0);
      setGrade(null);
      setNotes('');
      setSubtasks([]);
    }
    setNewSubtaskTitle('');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItem, defaultCategory, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const autoSum = inProgressCount + completedCount + notDoneCount;
  const effectiveTotal = unspecifiedTotal ? null : Math.max(1, autoSum);
  const derivedStatus: TaskStatus = notRequired
    ? 'Не требуется'
    : deriveStatusFromCounts({
        total: effectiveTotal,
        inProgress: inProgressCount,
        completed: completedCount,
        notDone: notDoneCount,
      });

  function updateBucketValue(
    bucket: 'inProgress' | 'completed' | 'notDone',
    rawValue: number
  ) {
    const clean = Math.max(0, Math.min(99, Math.floor(rawValue || 0)));
    setNotRequired(false);
    if (bucket === 'inProgress') setInProgressCount(clean);
    else if (bucket === 'completed') setCompletedCount(clean);
    else setNotDoneCount(clean);
  }

  function handleSelectModalGrade(nextGrade: TaskGrade | null) {
    setGrade(nextGrade);
    if (nextGrade === null || notRequired || unspecifiedTotal) return;
    const sum = inProgressCount + completedCount + notDoneCount;
    if (sum <= 1) {
      if (isPassingGrade(nextGrade)) {
        setInProgressCount(0);
        setCompletedCount(1);
        setNotDoneCount(0);
      } else {
        setInProgressCount(0);
        setCompletedCount(0);
        setNotDoneCount(1);
      }
    } else if (!isPassingGrade(nextGrade) && derivedStatus === 'Сдано' && completedCount > 0) {
      setCompletedCount((c) => Math.max(0, c - 1));
      setNotDoneCount((n) => n + 1);
    }
  }

  function handleAddSubtask() {
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `sub-${Date.now()}-${prev.length}`, title: trimmed, done: false },
    ]);
    setNewSubtaskTitle('');
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanDesc = description.trim();
    if (!cleanDesc) {
      setError('Напишите, что нужно сделать по задаче.');
      return;
    }

    const cleanSubject = subject.trim() || 'Без предмета';

    let finalInProgress = Math.max(0, inProgressCount);
    let finalCompleted = Math.max(0, completedCount);
    let finalNotDone = Math.max(0, notDoneCount);

    if (notRequired) {
      finalInProgress = 0;
      finalCompleted = 0;
      finalNotDone = 0;
    } else if (!unspecifiedTotal && finalInProgress + finalCompleted + finalNotDone === 0) {
      finalInProgress = 1;
    }

    const finalSum = finalInProgress + finalCompleted + finalNotDone;
    const finalTotal = unspecifiedTotal ? null : Math.max(1, finalSum);
    const finalStatus: TaskStatus = notRequired
      ? 'Не требуется'
      : deriveStatusFromCounts({
          total: finalTotal,
          inProgress: finalInProgress,
          completed: finalCompleted,
          notDone: finalNotDone,
        });

    const syncedSubtasks = subtasks.map((sub, idx) =>
      finalStatus === 'Сдано'
        ? { ...sub, done: true }
        : finalStatus === 'Не требуется'
          ? { ...sub, done: false }
          : { ...sub, done: idx < finalCompleted }
    );

    const finalDueDate =
      noDate || finalStatus === 'Сдано' || finalStatus === 'Не требуется'
        ? null
        : dueDate || null;

    const finalPriority: TaskPriority =
      finalStatus === 'Сдано' || finalStatus === 'Не требуется'
        ? 'Закрыто'
        : priority === 'Закрыто'
          ? 'Средний'
          : priority;

    const finalGrade: TaskGrade | null =
      category === 'activity' || finalStatus === 'Не требуется' ? null : grade;

    const item: HomeworkItem = {
      id: editingItem?.id ?? `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      subject: cleanSubject,
      description: cleanDesc,
      category,
      dueDate: finalDueDate,
      status: finalStatus,
      priority: finalPriority,
      grade: finalGrade,
      totalCount: finalTotal,
      completedCount: finalCompleted,
      inProgressCount: finalInProgress,
      notDoneCount: finalNotDone,
      notes: notes.trim() || undefined,
      subtasks: syncedSubtasks,
      updatedAt: new Date().toISOString(),
    };

    onSave(item);
    onClose();
  }

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="task-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-5 sm:p-6 shadow-xl dark:bg-slate-900"
      >
        <div className="flex items-center justify-between pb-4">
          <h2
            id="task-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {editingItem ? 'Редактировать задачу' : 'Новая задача'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Step 1: What needs to be done */}
          <div>
            <label
              htmlFor="task-description"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Что нужно сделать
            </label>
            <textarea
              id="task-description"
              data-testid="modal-task-description"
              rows={2}
              autoFocus
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                category === 'activity'
                  ? 'Например: Экскурсия в музей, занятие на трубе, репетиция в актовом зале'
                  : 'Например: Сдать 3 практические, выучить конспект, подготовить презентацию'
              }
              className="mt-1.5 w-full rounded-lg bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Step 2: Counts (In progress / Completed / Not done) + auto total */}
          <div className="rounded-xl bg-slate-50/60 p-3.5 dark:bg-slate-950/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Количество работ (считается автоматически)
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Статус сейчас: <strong className="text-slate-800 dark:text-slate-200">{derivedStatus}</strong>
                </div>
              </div>
              <div
                data-testid="modal-auto-total"
                className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                {notRequired
                  ? 'Не требуется'
                  : unspecifiedTotal
                    ? 'Всего: не задано'
                    : `Всего работ: ${effectiveTotal}`}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {/* В работе */}
              <div className="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <label
                  htmlFor="task-in-progress-count"
                  className="block text-xs font-semibold text-blue-700 dark:text-blue-400"
                >
                  В работе
                </label>
                <div className="mt-1.5 flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="modal-dec-in-progress"
                    disabled={notRequired || inProgressCount <= 0}
                    onClick={() => updateBucketValue('inProgress', inProgressCount - 1)}
                    aria-label="Уменьшить В работе"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    id="task-in-progress-count"
                    data-testid="modal-input-in-progress"
                    type="number"
                    min={0}
                    max={99}
                    disabled={notRequired}
                    value={inProgressCount}
                    onChange={(e) =>
                      updateBucketValue('inProgress', Number.parseInt(e.target.value, 10))
                    }
                    className="h-8 w-full min-w-0 rounded-md bg-slate-50 px-1 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:outline-none disabled:opacity-45 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    data-testid="modal-inc-in-progress"
                    disabled={notRequired}
                    onClick={() => updateBucketValue('inProgress', inProgressCount + 1)}
                    aria-label="Увеличить В работе"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-35 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Завершено */}
              <div className="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <label
                  htmlFor="task-completed-count"
                  className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                >
                  Завершено
                </label>
                <div className="mt-1.5 flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="modal-dec-completed"
                    disabled={notRequired || completedCount <= 0}
                    onClick={() => updateBucketValue('completed', completedCount - 1)}
                    aria-label="Уменьшить Завершено"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    id="task-completed-count"
                    data-testid="modal-input-completed"
                    type="number"
                    min={0}
                    max={99}
                    disabled={notRequired}
                    value={completedCount}
                    onChange={(e) =>
                      updateBucketValue('completed', Number.parseInt(e.target.value, 10))
                    }
                    className="h-8 w-full min-w-0 rounded-md bg-slate-50 px-1 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:outline-none disabled:opacity-45 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    data-testid="modal-inc-completed"
                    disabled={notRequired}
                    onClick={() => updateBucketValue('completed', completedCount + 1)}
                    aria-label="Увеличить Завершено"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-35 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Не сделано */}
              <div className="rounded-lg bg-white p-2.5 dark:bg-slate-900">
                <label
                  htmlFor="task-not-done-count"
                  className="block text-xs font-semibold text-red-700 dark:text-red-400"
                >
                  Не сделано
                </label>
                <div className="mt-1.5 flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="modal-dec-not-done"
                    disabled={notRequired || notDoneCount <= 0}
                    onClick={() => updateBucketValue('notDone', notDoneCount - 1)}
                    aria-label="Уменьшить Не сделано"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    id="task-not-done-count"
                    data-testid="modal-input-not-done"
                    type="number"
                    min={0}
                    max={99}
                    disabled={notRequired}
                    value={notDoneCount}
                    onChange={(e) =>
                      updateBucketValue('notDone', Number.parseInt(e.target.value, 10))
                    }
                    className="h-8 w-full min-w-0 rounded-md bg-slate-50 px-1 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:outline-none disabled:opacity-45 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    data-testid="modal-inc-not-done"
                    disabled={notRequired}
                    onClick={() => updateBucketValue('notDone', notDoneCount + 1)}
                    aria-label="Увеличить Не сделано"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-35 dark:bg-red-950/60 dark:text-red-300"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={unspecifiedTotal}
                  disabled={notRequired}
                  onChange={(e) => setUnspecifiedTotal(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
                <span>Без точного числа («несколько»)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={notRequired}
                  onChange={(e) => setNotRequired(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
                <span>Не требуется</span>
              </label>
            </div>
          </div>

          {/* Step 3: Subject tag picker (optional) */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="task-subject-select"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Предмет / тег (необязательно)
              </label>
              <button
                type="button"
                onClick={() => {
                  setCustomSubjectMode((prev) => !prev);
                  if (!customSubjectMode && subject === 'Без предмета') {
                    setSubject('');
                  }
                }}
                className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                {customSubjectMode ? 'Выбрать из списка' : 'Ввести свой тег'}
              </button>
            </div>

            {!customSubjectMode ? (
              <div className="mt-1.5 space-y-2">
                {(() => {
                  const tagOptions = Array.from(
                    new Set([
                      ...(category === 'activity' ? ACTIVITY_TAG_SUGGESTIONS : []),
                      ...availableSubjects,
                    ])
                  );
                  return (
                    <>
                      <select
                        id="task-subject-select"
                        data-testid="modal-subject-select"
                        value={subject || 'Без предмета'}
                        onChange={(e) => setSubject(e.target.value)}
                        className="h-9 w-full rounded-lg bg-slate-100 px-2.5 text-sm text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
                      >
                        <option value="Без предмета">Без предмета</option>
                        {tagOptions.map((subj) => (
                          <option key={subj} value={subj}>
                            {subj}
                          </option>
                        ))}
                      </select>
                      <div
                        className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto rounded-lg bg-slate-50/70 p-2 dark:bg-slate-950/40"
                        role="group"
                        aria-label="Быстрый выбор предмета"
                      >
                        <button
                          type="button"
                          onClick={() => setSubject('Без предмета')}
                          className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                            subject === 'Без предмета'
                              ? 'bg-blue-700 text-white dark:bg-blue-600'
                              : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          Без предмета
                        </button>
                        {tagOptions.map((subj) => {
                          const isSelected = subject === subj;
                          return (
                            <button
                              key={subj}
                              type="button"
                              onClick={() => setSubject(subj)}
                              className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                                isSelected
                                  ? 'bg-blue-700 text-white dark:bg-blue-600'
                                  : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                              }`}
                            >
                              {subj}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="mt-1.5">
                <label htmlFor="task-subject" className="sr-only">
                  Название предмета или тега
                </label>
                <input
                  id="task-subject"
                  type="text"
                  value={subject === 'Без предмета' ? '' : subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Напишите предмет или тег, например: Физ-ра или Экскурсия"
                  className="h-9 w-full rounded-lg bg-slate-100 px-3 text-sm text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          {/* Category (3-way) + Priority */}
          <div className="space-y-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Раздел
              </span>
              <div
                role="radiogroup"
                aria-label="Тип задания"
                className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={category === 'homework'}
                  onClick={() => setCategory('homework')}
                  data-testid="task-category-homework"
                  className={`h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    category === 'homework'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  Обычное ДЗ
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={category === 'debt'}
                  onClick={() => setCategory('debt')}
                  data-testid="task-category-debt"
                  className={`h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    category === 'debt'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  Задолженность
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={category === 'activity'}
                  onClick={() => setCategory('activity')}
                  data-testid="task-category-activity"
                  className={`h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    category === 'activity'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  Дела в академии
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="task-priority"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Приоритет
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1.5 h-9 w-full rounded-lg bg-slate-100 px-2.5 text-sm text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {category !== 'activity' && !notRequired && (
              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Оценка (необязательно)
                </span>
                <div
                  role="radiogroup"
                  aria-label="Оценка за задание или задолженность"
                  className="mt-1.5 flex flex-wrap gap-1.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={grade === null}
                    data-testid="modal-grade-none"
                    onClick={() => handleSelectModalGrade(null)}
                    className={`h-9 rounded-lg px-3 text-xs font-medium transition-colors ${
                      grade === null
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-white text-slate-600 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    Без оценки
                  </button>
                  {TASK_GRADE_OPTIONS.map((opt) => {
                    const selected = grade === opt;
                    const activeClass =
                      opt === '5' || opt === 'Зачёт'
                        ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                        : opt === '4'
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : opt === '3'
                            ? 'bg-amber-600 text-white dark:bg-amber-500'
                            : 'bg-red-700 text-white dark:bg-red-600';
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-testid={`modal-grade-${opt}`}
                        onClick={() => handleSelectModalGrade(opt)}
                        className={`h-9 min-w-[2.5rem] rounded-lg px-2.5 font-mono text-xs font-semibold transition-colors ${
                          selected
                            ? activeClass
                            : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="task-due-date"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                К какой дате (необязательно)
              </label>
              <SegmentedDateInput
                id="task-due-date"
                value={noDate ? '' : dueDate}
                todayIso={effectiveTodayIso}
                disabled={derivedStatus === 'Сдано' || notRequired}
                onChange={(nextIso) => {
                  setDueDate(nextIso);
                  if (noDate) setNoDate(false);
                }}
                ariaLabel="К какой дате"
                fullWidth
                testId="task-due-date"
                className="mt-1.5"
              />
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={noDate || derivedStatus === 'Сдано' || notRequired}
                  disabled={derivedStatus === 'Сдано' || notRequired}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setNoDate(checked);
                    if (!checked && !dueDate) {
                      setDueDate(effectiveTodayIso);
                    }
                  }}
                  className="h-3.5 w-3.5 rounded text-blue-700"
                />
                <span>Без срока</span>
              </label>
            </div>

            <div>
              <label
                htmlFor="task-notes"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Заметка (вариант, детали)
              </label>
              <input
                id="task-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Например: Вариант 1"
                className="mt-1.5 h-9 w-full rounded-lg bg-slate-100 px-3 text-sm text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="pt-3.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Список подпунктов (необязательно)
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                aria-label="Название подпункта"
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask();
                  }
                }}
                placeholder="Например: Рисунок № 1"
                className="h-9 flex-1 rounded-lg bg-white px-3 text-sm text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить</span>
              </button>
            </div>
            {subtasks.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm dark:bg-slate-800/60"
                  >
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={sub.done}
                        onChange={() =>
                          setSubtasks((prev) =>
                            prev.map((s) =>
                              s.id === sub.id ? { ...s, done: !s.done } : s
                            )
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-700"
                      />
                      <span className="text-slate-800 dark:text-slate-200">
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) => prev.filter((s) => s.id !== sub.id))
                      }
                      aria-label={`Удалить пункт ${sub.title}`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
            >
              Отмена
            </button>
            <button
              type="submit"
              data-testid="modal-save-task-btn"
              className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              Сохранить
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
