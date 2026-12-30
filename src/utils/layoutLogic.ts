import type { LayoutConfigMap, MainTab, TabBlockLayout } from '../types/schedule';

export const DEFAULT_TAB_BLOCKS: Record<
  MainTab,
  Array<{ id: string; label: string }>
> = {
  today: [
    { id: 'toolbar', label: 'Панель выбора даты, корпуса и загрузки' },
    { id: 'liveSummary', label: 'Текущая пара / занятие и пропуски' },
    { id: 'lessonsList', label: 'Список уроков / пар на день' },
  ],
  todayTasks: [
    { id: 'todaySummary', label: 'Сводка заданий на сегодня' },
    { id: 'dueTodayList', label: 'Срочные и со сроком на сегодня' },
    { id: 'lessonLinkedList', label: 'По сегодняшним предметам' },
  ],
  schedule: [
    { id: 'toolbar', label: 'Панель действий и загрузки расписания' },
    { id: 'overrides', label: 'Замены на конкретные даты' },
    { id: 'weekDays', label: 'Недельное расписание по дням' },
  ],
  lectures: [
    { id: 'lecturesList', label: 'Список конспектов и материалов' },
  ],
  homework: [
    { id: 'categoryTabs', label: 'Вкладки: ДЗ / Задолженности / Дела' },
    { id: 'quickAdd', label: 'Быстрое добавление задания' },
    { id: 'summaryStrip', label: 'Сводка по работам и оценкам' },
    { id: 'controlsBar', label: 'Поиск, фильтры и сортировка' },
    { id: 'tasksContent', label: 'Таблица / Таймлайн / По предметам' },
  ],
  summary: [
    { id: 'metricsGrid', label: 'Сводка показателей' },
    { id: 'extraStats', label: 'Дополнительные показатели' },
  ],
  settings: [
    { id: 'institutionAndTabs', label: 'Учебное заведение и термины' },
    { id: 'googleAndAi', label: 'Аккаунт Google, нейросети и мост ПК' },
    { id: 'scheduleDeletion', label: 'Удаление: расписание, лекции и задания' },
    { id: 'appBehavior', label: 'Анимации и запуск на ПК (Windows)' },
    { id: 'themeMode', label: 'Тема оформления и свои цвета' },
    { id: 'accentPalette', label: 'Цветовая палитра интерфейса' },
    { id: 'typographyScale', label: 'Шрифт и масштаб букв и цифр' },
    { id: 'commuteAndMap', label: 'Дорога, карта, остановки и транспорт' },
    { id: 'notifications', label: 'Уведомления на телефон и настройка текста' },
    { id: 'exportImport', label: 'Экспорт, импорт и перенос данных' },
    { id: 'widgets', label: 'Виджеты на экран' },
    { id: 'groupName', label: 'Группа или класс по умолчанию' },
    { id: 'pwaApk', label: 'Обновления и установка (EXE, APK, PWA)' },
    { id: 'tutorialAndLogs', label: 'Обучение, память (RAM) и логи сессии' },
  ],
  deepseek: [
    { id: 'workspace', label: 'Чат DeepSeek и история диалогов' },
  ],
};

export function normalizeTabBlockLayout(
  tab: MainTab,
  raw: Partial<TabBlockLayout> | undefined
): TabBlockLayout {
  const defaultIds = DEFAULT_TAB_BLOCKS[tab].map((b) => b.id);
  const validSet = new Set(defaultIds);

  const rawOrder = Array.isArray(raw?.order)
    ? raw.order.filter((id): id is string => typeof id === 'string' && validSet.has(id))
    : [];
  const seen = new Set(rawOrder);
  const mergedOrder = [...rawOrder, ...defaultIds.filter((id) => !seen.has(id))];

  const rawHidden = Array.isArray(raw?.hidden)
    ? raw.hidden.filter((id): id is string => typeof id === 'string' && validSet.has(id))
    : [];

  return {
    order: mergedOrder,
    hidden: Array.from(new Set(rawHidden)),
  };
}

export function normalizeLayoutConfigMap(raw: unknown): LayoutConfigMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: LayoutConfigMap = {};
  const tabs: MainTab[] = [
    'today',
    'todayTasks',
    'schedule',
    'lectures',
    'homework',
    'summary',
    'settings',
    'deepseek',
  ];
  for (const tab of tabs) {
    const val = (raw as Record<string, unknown>)[tab];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      out[tab] = normalizeTabBlockLayout(tab, val as Partial<TabBlockLayout>);
    }
  }
  return out;
}

export function moveBlockInOrder(
  order: string[],
  blockId: string,
  direction: 'up' | 'down' | string
): string[] {
  const idx = order.indexOf(blockId);
  if (idx < 0) return order;

  if (direction === 'up') {
    if (idx === 0) return order;
    const copy = [...order];
    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
    return copy;
  }

  if (direction === 'down') {
    if (idx === order.length - 1) return order;
    const copy = [...order];
    [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
    return copy;
  }

  // Drag-and-drop move before/onto targetBlockId
  const targetIdx = order.indexOf(direction);
  if (targetIdx < 0 || targetIdx === idx) return order;
  const copy = [...order];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}
