import { useMemo, useState } from 'react';
import { BookOpen, Calendar, CheckSquare, ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import type { HomeworkItem, TaskCategory } from '../types/homework';
import type { LectureRecord } from '../types/schedule';
import { formatDateRu, getTaskCategory } from '../utils/homeworkLogic';
import { NumberBox } from './NumberBox';

interface SimpleCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: () => void;
  ariaLabel: string;
  testId?: string;
}

function SimpleTriCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
  ariaLabel,
  testId,
}: SimpleCheckboxProps) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = indeterminate;
      }}
      onChange={onChange}
      aria-label={ariaLabel}
      data-testid={testId}
      className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-blue-700 accent-blue-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:bg-slate-900"
    />
  );
}

export type DeletionTabId = 'schedule' | 'lectures' | 'tasks';

interface DeletionTabsBarProps {
  activeTab: DeletionTabId;
  onChangeTab: (tab: DeletionTabId) => void;
  scheduleCount: number;
  lecturesCount: number;
  tasksCount: number;
}

export function DeletionTabsBar({
  activeTab,
  onChangeTab,
  scheduleCount,
  lecturesCount,
  tasksCount,
}: DeletionTabsBarProps) {
  const tabs: Array<{
    id: DeletionTabId;
    label: string;
    count: number;
    icon: typeof Calendar;
  }> = [
    { id: 'schedule', label: 'Расписание', count: scheduleCount, icon: Calendar },
    { id: 'lectures', label: 'Лекции', count: lecturesCount, icon: BookOpen },
    { id: 'tasks', label: 'Задания', count: tasksCount, icon: CheckSquare },
  ];

  return (
    <div
      role="tablist"
      aria-label="Раздел удаления данных"
      className="flex flex-wrap gap-2"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`deletion-tab-${tab.id}`}
            onClick={() => onChangeTab(tab.id)}
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              active
                ? 'bg-blue-700 text-white dark:bg-blue-600'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tab.label}</span>
            <NumberBox tone={active ? 'inverted' : 'neutral'} size="xs">
              {tab.count}
            </NumberBox>
          </button>
        );
      })}
    </div>
  );
}

interface LecturesDeletionPanelProps {
  lectures: LectureRecord[];
  onRequestDelete: (ids: string[]) => void;
}

export function LecturesDeletionPanel({
  lectures,
  onRequestDelete,
}: LecturesDeletionPanelProps) {
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const map = new Map<string, LectureRecord[]>();
    const sorted = [...lectures].sort((a, b) => b.dateIso.localeCompare(a.dateIso));
    for (const lec of sorted) {
      const key = lec.subject.trim() || 'Без предмета';
      const list = map.get(key) ?? [];
      list.push(lec);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ru'));
  }, [lectures]);

  const allIds = useMemo(() => lectures.map((l) => l.id), [lectures]);
  const activeSelected = useMemo(
    () => allIds.filter((id) => Boolean(selectedIds[id])),
    [allIds, selectedIds]
  );

  const allSelected = allIds.length > 0 && activeSelected.length === allIds.length;
  const allIndeterminate = activeSelected.length > 0 && activeSelected.length < allIds.length;

  const toggleGroup = (ids: string[]) => {
    setSelectedIds((prev) => {
      const every = ids.every((id) => Boolean(prev[id]));
      const next = { ...prev };
      for (const id of ids) {
        if (every) delete next[id];
        else next[id] = true;
      }
      return next;
    });
  };

  return (
    <div data-testid="deletion-panel-lectures">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 dark:bg-slate-950">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-900 select-none dark:text-slate-100">
          <SimpleTriCheckbox
            checked={allSelected}
            indeterminate={allIndeterminate}
            disabled={allIds.length === 0}
            onChange={() => toggleGroup(allIds)}
            ariaLabel="Выбрать все лекции"
            testId="select-all-lectures"
          />
          <span>Выбрать все лекции</span>
          {activeSelected.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <span>выбрано:</span>
              <NumberBox tone="danger" size="xs">
                {activeSelected.length}
              </NumberBox>
            </span>
          )}
        </label>

        <button
          type="button"
          disabled={activeSelected.length === 0}
          data-testid="delete-selected-lectures-btn"
          onClick={() => {
            onRequestDelete(activeSelected);
            setSelectedIds({});
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span className="inline-flex items-center gap-1.5">
            <span>Удалить</span>
            {activeSelected.length > 0 && (
              <NumberBox tone="inverted" size="xs">
                {activeSelected.length}
              </NumberBox>
            )}
          </span>
        </button>
      </div>

      {grouped.length === 0 ? (
        <div
          data-testid="settings-lectures-empty"
          className="mt-4 rounded-xl bg-slate-50/80 px-4 py-8 text-center text-sm text-slate-500 dark:bg-slate-950/60 dark:text-slate-400"
        >
          Сохранённых лекций и конспектов нет.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {grouped.map(([subject, items]) => {
            const ids = items.map((i) => i.id);
            const selectedCount = ids.filter((id) => Boolean(selectedIds[id])).length;
            const expanded = Boolean(expandedSubjects[subject]);
            return (
              <div
                key={subject}
                className="overflow-hidden rounded-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 dark:bg-slate-950/60">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSubjects((prev) => ({ ...prev, [subject]: !prev[subject] }))
                      }
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} ${subject}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    <SimpleTriCheckbox
                      checked={selectedCount === ids.length && ids.length > 0}
                      indeterminate={selectedCount > 0 && selectedCount < ids.length}
                      onChange={() => toggleGroup(ids)}
                      ariaLabel={`Выбрать все лекции по предмету ${subject}`}
                    />
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {subject}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Лекций:</span>
                    <NumberBox tone="neutral" size="xs">
                      {items.length}
                    </NumberBox>
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-1 bg-white p-2 dark:bg-slate-900">
                    {items.map((lec) => (
                      <label
                        key={lec.id}
                        className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <SimpleTriCheckbox
                            checked={Boolean(selectedIds[lec.id])}
                            onChange={() => toggleGroup([lec.id])}
                            ariaLabel={`Выбрать лекцию ${subject} от ${formatDateRu(lec.dateIso)}`}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800 dark:text-slate-100">
                              {lec.notes?.trim()
                                ? lec.notes.trim().split('\n')[0]
                                : `Пара ${lec.pairNumber} · ${lec.startTime}–${lec.endTime}`}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {formatDateRu(lec.dateIso)}
                              {lec.attachments.length > 0 && ` · вложений: ${lec.attachments.length}`}
                            </div>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface TasksDeletionPanelProps {
  items: HomeworkItem[];
  activitiesTitle: string;
  onRequestDelete: (ids: string[]) => void;
}

const CATEGORY_ORDER: TaskCategory[] = ['homework', 'debt', 'activity'];

export function TasksDeletionPanel({
  items,
  activitiesTitle,
  onRequestDelete,
}: TasksDeletionPanelProps) {
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    homework: true,
    debt: true,
    activity: true,
  });

  const categoryLabels: Record<TaskCategory, string> = {
    homework: 'Домашние задания',
    debt: 'Задолженности',
    activity: activitiesTitle || 'Дела и мероприятия',
  };

  const grouped = useMemo(() => {
    const map = new Map<TaskCategory, HomeworkItem[]>();
    for (const cat of CATEGORY_ORDER) {
      map.set(cat, []);
    }
    for (const item of items) {
      const cat = getTaskCategory(item);
      const list = map.get(cat) ?? [];
      list.push(item);
      map.set(cat, list);
    }
    return CATEGORY_ORDER.map((cat) => ({
      cat,
      label: categoryLabels[cat],
      list: map.get(cat) ?? [],
    })).filter((g) => g.list.length > 0);
  }, [items, activitiesTitle]);

  const allIds = useMemo(() => items.map((i) => i.id), [items]);
  const activeSelected = useMemo(
    () => allIds.filter((id) => Boolean(selectedIds[id])),
    [allIds, selectedIds]
  );

  const allSelected = allIds.length > 0 && activeSelected.length === allIds.length;
  const allIndeterminate = activeSelected.length > 0 && activeSelected.length < allIds.length;

  const toggleGroup = (ids: string[]) => {
    setSelectedIds((prev) => {
      const every = ids.every((id) => Boolean(prev[id]));
      const next = { ...prev };
      for (const id of ids) {
        if (every) delete next[id];
        else next[id] = true;
      }
      return next;
    });
  };

  return (
    <div data-testid="deletion-panel-tasks">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 dark:bg-slate-950">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-900 select-none dark:text-slate-100">
          <SimpleTriCheckbox
            checked={allSelected}
            indeterminate={allIndeterminate}
            disabled={allIds.length === 0}
            onChange={() => toggleGroup(allIds)}
            ariaLabel="Выбрать все задания"
            testId="select-all-tasks"
          />
          <span>Выбрать все задания</span>
          {activeSelected.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <span>выбрано:</span>
              <NumberBox tone="danger" size="xs">
                {activeSelected.length}
              </NumberBox>
            </span>
          )}
        </label>

        <button
          type="button"
          disabled={activeSelected.length === 0}
          data-testid="delete-selected-tasks-btn"
          onClick={() => {
            onRequestDelete(activeSelected);
            setSelectedIds({});
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span className="inline-flex items-center gap-1.5">
            <span>Удалить</span>
            {activeSelected.length > 0 && (
              <NumberBox tone="inverted" size="xs">
                {activeSelected.length}
              </NumberBox>
            )}
          </span>
        </button>
      </div>

      {grouped.length === 0 ? (
        <div
          data-testid="settings-tasks-empty"
          className="mt-4 rounded-xl bg-slate-50/80 px-4 py-8 text-center text-sm text-slate-500 dark:bg-slate-950/60 dark:text-slate-400"
        >
          Список заданий, долгов и дел пуст.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {grouped.map((group) => {
            const ids = group.list.map((i) => i.id);
            const selectedCount = ids.filter((id) => Boolean(selectedIds[id])).length;
            const expanded = Boolean(expandedCategories[group.cat]);
            return (
              <div
                key={group.cat}
                className="overflow-hidden rounded-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 dark:bg-slate-950/60">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCategories((prev) => ({
                          ...prev,
                          [group.cat]: !prev[group.cat],
                        }))
                      }
                      aria-expanded={expanded}
                      aria-label={`${expanded ? 'Свернуть' : 'Раскрыть'} ${group.label}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                    <SimpleTriCheckbox
                      checked={selectedCount === ids.length && ids.length > 0}
                      indeterminate={selectedCount > 0 && selectedCount < ids.length}
                      onChange={() => toggleGroup(ids)}
                      ariaLabel={`Выбрать все: ${group.label}`}
                    />
                    <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {group.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Заданий:</span>
                    <NumberBox tone="neutral" size="xs">
                      {group.list.length}
                    </NumberBox>
                  </div>
                </div>

                {expanded && (
                  <div className="space-y-1 bg-white p-2 dark:bg-slate-900">
                    {group.list.map((task) => (
                      <label
                        key={task.id}
                        className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <SimpleTriCheckbox
                            checked={Boolean(selectedIds[task.id])}
                            onChange={() => toggleGroup([task.id])}
                            ariaLabel={`Выбрать задание ${task.description}`}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-800 dark:text-slate-100">
                              {task.description}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {task.subject}
                              {task.dueDate ? ` · до ${formatDateRu(task.dueDate)}` : ' · без срока'}
                              {` · ${task.status}`}
                            </div>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
