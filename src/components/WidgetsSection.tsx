import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckSquare,
  Clock,
  LayoutGrid,
  Monitor,
  Pin,
  PinOff,
  RotateCcw,
  X,
} from 'lucide-react';
import type { StandaloneWidgetType } from '../types/schedule';
import {
  DEFAULT_DESKTOP_WIDGET_STATE,
  fetchDesktopWidgetPayload,
  fetchDesktopWidgetState,
  focusMainAppTab,
  isAndroidApkApp,
  isDesktopApp,
  resetDesktopWidgetPositions,
  setDesktopWidgetOpen,
  setDesktopWidgetsAlwaysOnTop,
  subscribeDesktopWidgetPayload,
  subscribeDesktopWidgetState,
  type DesktopWidgetState,
} from '../utils/desktopBridge';
import {
  getAndroidBridge,
  type CurrentLessonWidgetData,
  type PendingTasksWidgetData,
} from '../utils/widgetLogic';
import { NumberBox } from './NumberBox';

interface WidgetsSettingsSectionProps {
  lessonWidget: CurrentLessonWidgetData;
  tasksWidget: PendingTasksWidgetData;
  pinnedWebWidgets: {
    lesson: boolean;
    tasks: boolean;
  };
  onTogglePinWebWidget: (widget: StandaloneWidgetType) => void;
  onOpenStandaloneWidget: (widget: StandaloneWidgetType) => void;
  onJumpToToday: () => void;
  onJumpToHomework: () => void;
}

export function LessonWidgetCard({
  data,
  compact = false,
  onOpenApp,
}: {
  data: CurrentLessonWidgetData;
  compact?: boolean;
  onOpenApp?: () => void;
}) {
  return (
    <div
      data-testid="widget-preview-lesson"
      className={`flex flex-1 flex-col justify-between rounded-xl bg-white dark:bg-slate-900 ${
        data.isHighlighted
          ? ''
          : ''
      } ${compact ? 'p-4' : 'p-4 sm:p-5'}`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-400">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{data.statusLabel}</span>
          </span>
          <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
            {data.groupName} · {data.updatedAtLabel}
          </span>
        </div>

        <div className="mt-2 break-words text-left text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {data.headline}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-left font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
          <span>{data.timeRange}</span>
          <span aria-hidden="true">·</span>
          <span className="break-words">{data.roomLabel}</span>
          {data.countdownText && (
            <span className="w-full break-words font-semibold text-blue-700 dark:text-blue-400">
              {data.countdownText}
            </span>
          )}
        </div>
      </div>

      {data.subline && (
        <div className="mt-2.5 flex items-start justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="min-w-0 flex-1 break-words text-left leading-snug">{data.subline}</span>
          {onOpenApp && (
            <button
              type="button"
              onClick={onOpenApp}
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>Пары</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function TasksWidgetCard({
  data,
  compact = false,
  onOpenApp,
}: {
  data: PendingTasksWidgetData;
  compact?: boolean;
  onOpenApp?: () => void;
}) {
  const topItems = data.items.slice(0, compact ? 5 : 8);

  return (
    <div
      data-testid="widget-preview-tasks"
 className={`flex-1 rounded-xl bg-white dark:bg-slate-900 ${
        compact ? 'p-4' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <CheckSquare className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span>Не сделанные дела</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span>Осталось:</span>
          <NumberBox tone="accent" size="xs">
            {data.totalRemainingWorks} раб.
          </NumberBox>
          {onOpenApp && (
            <button
              type="button"
              onClick={onOpenApp}
              className="ml-1 inline-flex items-center gap-0.5 font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>Открыть</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
        <span>ДЗ: {data.homeworkCount}</span>
        <span aria-hidden="true">·</span>
        <span>Долги: {data.debtCount}</span>
        <span aria-hidden="true">·</span>
        <span>Дела: {data.activityCount}</span>
      </div>

      {topItems.length === 0 ? (
        <div className="mt-3 rounded-xl bg-slate-50/80 px-3 py-4 text-center text-xs text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
          Все задания, долги и дела выполнены
        </div>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {topItems.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50/70 px-2.5 py-2 text-xs dark:bg-slate-950/50">
              <div className="min-w-0 flex-1 text-left">
                <div className="break-words font-semibold leading-snug text-slate-900 dark:text-slate-100">
                  <span
                    className={`mr-1.5 font-mono text-[11px] ${
                      item.category === 'homework'
                        ? 'text-blue-700 dark:text-blue-400'
                        : item.category === 'activity'
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    [{item.categoryLabel}]
                  </span>
                  <span>{item.subject}</span>
                </div>
                <div className="mt-0.5 break-words leading-snug text-slate-600 dark:text-slate-400">
                  {item.description}
                </div>
              </div>
              <div className="shrink-0 text-right font-mono tabular-nums">
                <div
                  className={
                    item.isUrgent
                      ? 'font-semibold text-red-700 dark:text-red-400'
                      : 'font-semibold text-slate-700 dark:text-slate-300'
                  }
                >
                  {item.progressLabel}
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  {item.dueLabel}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WidgetsSettingsSection({
  lessonWidget,
  tasksWidget,
  pinnedWebWidgets,
  onTogglePinWebWidget,
  onOpenStandaloneWidget,
  onJumpToToday,
  onJumpToHomework,
}: WidgetsSettingsSectionProps) {
  const [pinFeedback, setPinFeedback] = useState<Record<string, string>>({});
  const onDesktop = isDesktopApp();
  const androidBridge = getAndroidBridge();
  const isAndroidApk = !onDesktop && (Boolean(androidBridge?.pinWidget) || isAndroidApkApp());
  const [desktopWidgets, setDesktopWidgets] = useState<DesktopWidgetState>(
    DEFAULT_DESKTOP_WIDGET_STATE
  );

  useEffect(() => {
    if (!onDesktop) return;
    let active = true;
    void fetchDesktopWidgetState().then((st) => {
      if (active) setDesktopWidgets(st);
    });
    const unsubscribe = subscribeDesktopWidgetState((st) => {
      setDesktopWidgets(st);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [onDesktop]);

  function handlePinOnScreen(widget: StandaloneWidgetType) {
    if (onDesktop) {
      const nextOpen = widget === 'lesson' ? !desktopWidgets.lessonOpen : !desktopWidgets.tasksOpen;
      void setDesktopWidgetOpen(widget, nextOpen).then((st) => {
        if (st) setDesktopWidgets(st);
      });
      setPinFeedback((prev) => ({
        ...prev,
        [widget]: nextOpen
          ? 'Виджет открыт на рабочем столе — его можно перетаскивать в любое место.'
          : 'Виджет скрыт с рабочего стола.',
      }));
      return;
    }

    if (isAndroidApk && androidBridge?.pinWidget) {
      const nativeType = widget === 'lesson' ? 'current_lesson' : 'pending_tasks';
      const triggered = androidBridge.pinWidget(nativeType);
      setPinFeedback((prev) => ({
        ...prev,
        [widget]: triggered
          ? 'Запрос на добавление виджета отправлен на главный экран Android.'
          : 'Откройте список виджетов Android (удерживайте пустое место на рабочем столе -> Виджеты -> Дневник ДЗ).',
      }));
      return;
    }

    onTogglePinWebWidget(widget);
    const nextPinned = !pinnedWebWidgets[widget];
    setPinFeedback((prev) => ({
      ...prev,
      [widget]: nextPinned
        ? 'Виджет закреплён в верхней панели дневника.'
        : 'Виджет убран из панели.',
    }));
  }

  return (
    <section
      className="space-y-3"
      data-testid="settings-widgets-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {onDesktop
                ? 'Виджеты рабочего стола Windows'
                : isAndroidApk
                  ? 'Виджеты на экран Android'
                  : 'Виджеты («Текущий урок» и «Что сделать»)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {onDesktop
                ? 'Отдельные плавающие окна поверх рабочего стола: перетаскивайте в любое место, меняйте размер и включайте через трей.'
                : isAndroidApk
                  ? 'Два независимых виджета для главного экрана телефона Android.'
                  : 'Закрепляются прямо в окне дневника или открываются отдельно в новой вкладке.'}
            </p>
          </div>
        </div>

        {onDesktop && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-950 dark:text-slate-200">
              <Monitor className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              <span>Поверх всех окон</span>
              <input
                type="checkbox"
                checked={desktopWidgets.widgetsAlwaysOnTop}
                data-testid="desktop-widgets-ontop-toggle"
                onChange={(e) => {
                  const checked = e.target.checked;
                  void setDesktopWidgetsAlwaysOnTop(checked).then((st) => {
                    if (st) setDesktopWidgets(st);
                  });
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
              />
            </label>
            <button
              type="button"
              data-testid="desktop-widgets-reset-btn"
              onClick={() => {
                void resetDesktopWidgetPositions().then((st) => {
                  if (st) setDesktopWidgets(st);
                });
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Сбросить позиции</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-2xl bg-white p-5 sm:p-6 lg:grid-cols-2 dark:bg-slate-900">
        {/* Widget 1: Current Lesson */}
        <div
          className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50/70 p-4 dark:bg-slate-950/60"
          data-testid="widget-card-lesson"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Виджет 1 · Какой сейчас урок
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Текущая или следующая пара, кабинет и обратный отсчёт.
                </div>
              </div>
              {(onDesktop ? desktopWidgets.lessonOpen : pinnedWebWidgets.lesson) && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>{onDesktop ? 'Открыт на ПК' : 'Закреплён'}</span>
                </span>
              )}
            </div>

            <LessonWidgetCard data={lessonWidget} compact onOpenApp={onJumpToToday} />
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handlePinOnScreen('lesson')}
                data-testid="pin-lesson-widget-btn"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {onDesktop ? (
                  desktopWidgets.lessonOpen ? (
                    <>
                      <PinOff className="h-3.5 w-3.5" />
                      <span>Скрыть виджет</span>
                    </>
                  ) : (
                    <>
                      <Monitor className="h-3.5 w-3.5" />
                      <span>Показать на рабочем столе</span>
                    </>
                  )
                ) : pinnedWebWidgets.lesson && !isAndroidApk ? (
                  <>
                    <PinOff className="h-3.5 w-3.5" />
                    <span>Убрать с экрана</span>
                  </>
                ) : (
                  <>
                    <Pin className="h-3.5 w-3.5" />
                    <span>
                      {isAndroidApk
                        ? 'Добавить виджет на экран Android'
                        : 'Закрепить в дневнике'}
                    </span>
                  </>
                )}
              </button>

              {!onDesktop && (
                <button
                  type="button"
                  onClick={() => onOpenStandaloneWidget('lesson')}
                  data-testid="open-standalone-lesson-widget-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>Открыть отдельно</span>
                </button>
              )}
            </div>
            {pinFeedback.lesson && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {pinFeedback.lesson}
              </p>
            )}
          </div>
        </div>

        {/* Widget 2: Pending Uncompleted Tasks */}
        <div
          className="flex flex-col justify-between gap-3 rounded-xl bg-slate-50/70 p-4 dark:bg-slate-950/60"
          data-testid="widget-card-tasks"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Виджет 2 · Что нужно сделать
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Только не сделанные ДЗ, долги и дела в порядке срочности.
                </div>
              </div>
              {(onDesktop ? desktopWidgets.tasksOpen : pinnedWebWidgets.tasks) && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>{onDesktop ? 'Открыт на ПК' : 'Закреплён'}</span>
                </span>
              )}
            </div>

            <TasksWidgetCard data={tasksWidget} compact onOpenApp={onJumpToHomework} />
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handlePinOnScreen('tasks')}
                data-testid="pin-tasks-widget-btn"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                {onDesktop ? (
                  desktopWidgets.tasksOpen ? (
                    <>
                      <PinOff className="h-3.5 w-3.5" />
                      <span>Скрыть виджет</span>
                    </>
                  ) : (
                    <>
                      <Monitor className="h-3.5 w-3.5" />
                      <span>Показать на рабочем столе</span>
                    </>
                  )
                ) : pinnedWebWidgets.tasks && !isAndroidApk ? (
                  <>
                    <PinOff className="h-3.5 w-3.5" />
                    <span>Убрать с экрана</span>
                  </>
                ) : (
                  <>
                    <Pin className="h-3.5 w-3.5" />
                    <span>
                      {isAndroidApk
                        ? 'Добавить виджет на экран Android'
                        : 'Закрепить в дневнике'}
                    </span>
                  </>
                )}
              </button>

              {!onDesktop && (
                <button
                  type="button"
                  onClick={() => onOpenStandaloneWidget('tasks')}
                  data-testid="open-standalone-tasks-widget-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  <span>Открыть отдельно</span>
                </button>
              )}
            </div>
            {pinFeedback.tasks && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {pinFeedback.tasks}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function PinnedWidgetsStrip({
  lessonWidget,
  tasksWidget,
  pinned,
  onUnpin,
  onJumpToToday,
  onJumpToHomework,
}: {
  lessonWidget: CurrentLessonWidgetData;
  tasksWidget: PendingTasksWidgetData;
  pinned: { lesson: boolean; tasks: boolean };
  onUnpin: (widget: StandaloneWidgetType) => void;
  onJumpToToday: () => void;
  onJumpToHomework: () => void;
}) {
  if (!pinned.lesson && !pinned.tasks) return null;

  return (
    <section
      aria-label="Закреплённые виджеты"
      data-testid="pinned-widgets-strip"
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
    >
      {pinned.lesson && (
        <div className="flex flex-col space-y-1.5">
          <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Виджет · Текущий урок</span>
            <button
              type="button"
              onClick={() => onUnpin('lesson')}
              data-testid="unpin-lesson-widget-btn"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <PinOff className="h-3 w-3" />
              <span>Открепить</span>
            </button>
          </div>
          <LessonWidgetCard data={lessonWidget} compact onOpenApp={onJumpToToday} />
        </div>
      )}

      {pinned.tasks && (
        <div className="flex flex-col space-y-1.5">
          <div className="flex items-center justify-between px-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Виджет · Что нужно сделать</span>
            <button
              type="button"
              onClick={() => onUnpin('tasks')}
              data-testid="unpin-tasks-widget-btn"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <PinOff className="h-3 w-3" />
              <span>Открепить</span>
            </button>
          </div>
          <TasksWidgetCard data={tasksWidget} compact onOpenApp={onJumpToHomework} />
        </div>
      )}
    </section>
  );
}

export function StandaloneWidgetView({
  widgetType,
  lessonWidget,
  tasksWidget,
  onExitStandalone,
}: {
  widgetType: StandaloneWidgetType;
  lessonWidget: CurrentLessonWidgetData;
  tasksWidget: PendingTasksWidgetData;
  onExitStandalone: () => void;
}) {
  const isDesktopFloating =
    typeof window !== 'undefined' &&
    isDesktopApp() &&
    new URLSearchParams(window.location.search).get('desktopWidget') === '1';

  const [syncedLesson, setSyncedLesson] = useState<CurrentLessonWidgetData>(lessonWidget);
  const [syncedTasks, setSyncedTasks] = useState<PendingTasksWidgetData>(tasksWidget);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);

  useEffect(() => {
    setSyncedLesson(lessonWidget);
  }, [lessonWidget]);

  useEffect(() => {
    setSyncedTasks(tasksWidget);
  }, [tasksWidget]);

  useEffect(() => {
    if (!isDesktopFloating) return;
    let active = true;
    void fetchDesktopWidgetPayload().then((payload) => {
      if (!active || !payload) return;
      if (payload.lessonWidget) setSyncedLesson(payload.lessonWidget as CurrentLessonWidgetData);
      if (payload.tasksWidget) setSyncedTasks(payload.tasksWidget as PendingTasksWidgetData);
      if (typeof payload.darkMode === 'boolean') {
        document.documentElement.classList.toggle('dark', payload.darkMode);
      }
    });
    void fetchDesktopWidgetState().then((st) => {
      if (active) setAlwaysOnTop(st.widgetsAlwaysOnTop);
    });
    const unsubData = subscribeDesktopWidgetPayload((payload) => {
      if (payload.lessonWidget) setSyncedLesson(payload.lessonWidget as CurrentLessonWidgetData);
      if (payload.tasksWidget) setSyncedTasks(payload.tasksWidget as PendingTasksWidgetData);
      if (typeof payload.darkMode === 'boolean') {
        document.documentElement.classList.toggle('dark', payload.darkMode);
      }
    });
    const unsubState = subscribeDesktopWidgetState((st) => {
      setAlwaysOnTop(st.widgetsAlwaysOnTop);
    });
    return () => {
      active = false;
      unsubData();
      unsubState();
    };
  }, [isDesktopFloating]);

  if (isDesktopFloating) {
    return (
      <div
        data-testid={`desktop-floating-widget-${widgetType}`}
        className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      >
        <div
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
          className="flex h-9 shrink-0 select-none items-center justify-between gap-2 bg-white px-2.5 dark:bg-slate-900"
        >
          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
            Дневник ДЗ · {widgetType === 'lesson' ? 'Текущая пара' : 'Что сделать'}
          </span>
          <div
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            className="flex shrink-0 items-center gap-0.5"
          >
            <button
              type="button"
              title={alwaysOnTop ? 'Открепить (не поверх окон)' : 'Закрепить поверх всех окон'}
              aria-label={alwaysOnTop ? 'Открепить поверх окон' : 'Поверх всех окон'}
              onClick={() => {
                void setDesktopWidgetsAlwaysOnTop(!alwaysOnTop).then((st) => {
                  if (st) setAlwaysOnTop(st.widgetsAlwaysOnTop);
                });
              }}
              className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                alwaysOnTop
                  ? 'text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/60'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {alwaysOnTop ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              title="Открыть Дневник ДЗ"
              aria-label="Открыть Дневник ДЗ"
              onClick={() => {
                void focusMainAppTab(widgetType === 'lesson' ? 'today' : 'homework');
              }}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Скрыть виджет"
              aria-label="Скрыть виджет"
              onClick={() => {
                void setDesktopWidgetOpen(widgetType, false);
              }}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
          {widgetType === 'lesson' ? (
            <LessonWidgetCard
              data={syncedLesson}
              compact
              onOpenApp={() => void focusMainAppTab('today')}
            />
          ) : (
            <TasksWidgetCard
              data={syncedTasks}
              compact
              onOpenApp={() => void focusMainAppTab('homework')}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid={`standalone-widget-${widgetType}`}
      className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <div className="w-full max-w-md space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Дневник ДЗ · {widgetType === 'lesson' ? 'Текущий урок' : 'Что нужно сделать'}
          </span>
          <button
            type="button"
            onClick={onExitStandalone}
            data-testid="exit-standalone-widget-btn"
            className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
          >
            Открыть весь дневник
          </button>
        </div>

        {widgetType === 'lesson' ? (
          <LessonWidgetCard data={lessonWidget} onOpenApp={onExitStandalone} />
        ) : (
          <TasksWidgetCard data={tasksWidget} onOpenApp={onExitStandalone} />
        )}
      </div>
    </div>
  );
}
