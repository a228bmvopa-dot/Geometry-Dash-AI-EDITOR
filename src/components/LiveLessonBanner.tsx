import { useEffect, useRef, useState } from 'react';
import { Bus, ChevronUp, Clock, ExternalLink, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import type { LiveScheduleStatus } from '../utils/scheduleLogic';
import { formatCountdown, formatRoomDisplay } from '../utils/scheduleLogic';
import {
  type ActiveStopResolution,
  type StopArrivalsSnapshot,
  type TransitStopConfig,
  buildYandexStopUrl,
  formatMinutesUntilBus,
  selectArrivalsForStop,
} from '../utils/transitLogic';

interface LiveLessonBannerProps {
  status: LiveScheduleStatus;
  transitStops?: TransitStopConfig[];
  activeStopInfo?: ActiveStopResolution | null;
  stopArrivals?: StopArrivalsSnapshot | null;
  isRefreshingTransit?: boolean;
  onSwitchStop?: () => void;
  onRefreshTransit?: () => void;
  onOpenTransitSettings?: () => void;
  onJumpToToday: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onExpandedHeightChange?: (height: number) => void;
  animationSpeed?: number;
  disableAnimations?: boolean;
}

export function LiveLessonBanner({
  status,
  transitStops = [],
  activeStopInfo = null,
  stopArrivals = null,
  isRefreshingTransit = false,
  onSwitchStop,
  onRefreshTransit,
  onOpenTransitSettings,
  onJumpToToday,
  collapsed = false,
  onToggleCollapsed,
  onExpandedHeightChange,
  animationSpeed = 1,
  disableAnimations = false,
}: LiveLessonBannerProps) {
  const safeSpeed = Number.isFinite(animationSpeed) && animationSpeed > 0 ? animationSpeed : 1;
  const slideDuration = disableAnimations ? 0 : Math.max(0.02, 0.28 / safeSpeed);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [expandedHeight, setExpandedHeight] = useState(84);
  const BANNER_GAP_PX = 12;
  const ARROW_BLOCK_HEIGHT_PX = 24;

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const report = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        setExpandedHeight(h);
        onExpandedHeightChange?.(h + BANNER_GAP_PX * 2 + ARROW_BLOCK_HEIGHT_PX);
      }
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onExpandedHeightChange]);
  const {
    state,
    currentLesson,
    nextLesson,
    endOfClassesTime,
    countdownSeconds,
    isHighlighted,
    isOnBreak,
    breakDurationMinutes,
    commuteMinutesApplied,
    appliedCampusCode,
    leaveByTime,
    departureCountdownSeconds,
    departureUrgency,
    isDepartureWindowActive,
  } = status;

  const activeOrNext = currentLesson ?? nextLesson;

  // Departure & bus tracking block is strictly visible from 1h before first in-person lesson until 1h after its start
  const showDepartureBlock =
    isDepartureWindowActive &&
    commuteMinutesApplied > 0 &&
    leaveByTime !== null &&
    departureCountdownSeconds !== null;

  const showPreLessonDepartureTimer =
    showDepartureBlock &&
    (state === 'before_soon' || state === 'before_far') &&
    status.firstInPersonLesson?.id === nextLesson?.id;

  const showTransitRow = isDepartureWindowActive && transitStops.length > 0 && activeStopInfo !== null;

  const isBreakUnder5Min =
    !showPreLessonDepartureTimer &&
    (state === 'before_soon' || state === 'before_far') &&
    countdownSeconds !== null &&
    countdownSeconds < 5 * 60;

  let containerClass =
    'bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-200';
  let timerTextClass = 'text-slate-900 dark:text-slate-100';
  let toggleBtnToneClass =
    'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white';

  if (
    state === 'during_ending_soon' ||
    isBreakUnder5Min ||
    (showPreLessonDepartureTimer &&
      (departureUrgency === 'urgent' || departureUrgency === 'overdue'))
  ) {
    containerClass =
      'bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-100';
    timerTextClass = 'text-red-700 dark:text-red-300';
    toggleBtnToneClass =
      'text-red-600 hover:text-red-800 dark:text-red-300 dark:hover:text-red-100';
  } else if (
    (showPreLessonDepartureTimer && departureUrgency === 'soon') ||
    (!showPreLessonDepartureTimer && state === 'before_soon')
  ) {
    containerClass =
      'bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-100';
    timerTextClass = 'text-amber-800 dark:text-amber-300';
    toggleBtnToneClass =
      'text-amber-700 hover:text-amber-900 dark:text-amber-300 dark:hover:text-amber-100';
  }

  const activeStop = activeStopInfo?.stop ?? null;
  const displayedArrivals =
    activeStop && stopArrivals
      ? selectArrivalsForStop(activeStop, stopArrivals.arrivals, 1)
      : [];

  return (
    <div
      role="region"
      aria-label={collapsed ? 'Свёрнутая панель текущей пары' : 'Текущая пара, время выхода и транспорт'}
      data-testid="live-lesson-banner"
      data-collapsed={collapsed ? 'true' : 'false'}
      data-banner-state={state}
      data-highlighted={isHighlighted ? 'true' : 'false'}
      data-departure-urgency={departureUrgency}
      data-departure-window={isDepartureWindowActive ? 'active' : 'hidden'}
      className="relative h-0 overflow-visible"
    >
      <div
        className="pointer-events-none absolute inset-x-0 z-10 overflow-hidden rounded-2xl"
        style={{ top: BANNER_GAP_PX, height: expandedHeight }}
      >
        <motion.div
          initial={false}
          animate={{
            y: collapsed ? -expandedHeight - 16 : 0,
            opacity: collapsed ? 0 : 1,
          }}
          transition={{
            y: { duration: slideDuration, ease: [0.22, 1, 0.36, 1] },
            opacity: { duration: Math.max(0.02, slideDuration * 0.78), ease: 'easeOut' },
          }}
          aria-hidden={collapsed}
          className={collapsed ? 'pointer-events-none' : 'pointer-events-auto'}
        >
          <div
            ref={contentRef}
            data-testid="live-lesson-banner-panel"
            className={`flex min-h-[72px] flex-col justify-center rounded-2xl px-4 py-4 text-xs sm:min-h-[84px] sm:px-8 sm:py-5 sm:text-sm ${containerClass}`}
          >
          <div className="mx-auto w-full max-w-[1280px] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 sm:gap-x-6">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:gap-x-2.5 sm:text-base">
            <Clock className="h-4 w-4 shrink-0 opacity-80" aria-hidden="true" />

            {state === 'no_classes' && (
              <span className="font-semibold">Сегодня пар по расписанию нет</span>
            )}

            {state === 'finished' && (
              <span className="font-semibold">
                Пары на сегодня закончились
                {endOfClassesTime ? ` в ${endOfClassesTime}` : ''}
              </span>
            )}

            {activeOrNext && (state === 'during_normal' || state === 'during_ending_soon') && (
              <>
                <span className="font-semibold">
                  {state === 'during_ending_soon' ? 'Скоро конец пары:' : 'Сейчас:'}
                </span>
                <button
                  type="button"
                  onClick={onJumpToToday}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  {activeOrNext.lessonNumber} пара · {activeOrNext.subject}
                </button>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {activeOrNext.startTime}–{activeOrNext.endTime}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-medium">
                  {formatRoomDisplay(activeOrNext)}
                </span>
              </>
            )}

            {activeOrNext && (state === 'before_soon' || state === 'before_far') && (
              <>
                <span className="font-semibold">
                  {showPreLessonDepartureTimer
                    ? activeOrNext.lessonNumber > 1
                      ? `К ${activeOrNext.lessonNumber}-й (первая):`
                      : 'К 1-й паре:'
                    : isOnBreak
                      ? breakDurationMinutes
                        ? `Перемена (${breakDurationMinutes} мин) · Далее:`
                        : 'Перемена · Далее:'
                      : state === 'before_soon'
                        ? 'Скоро начало:'
                        : 'Следующая пара:'}
                </span>
                <button
                  type="button"
                  onClick={onJumpToToday}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  {showPreLessonDepartureTimer
                    ? activeOrNext.subject
                    : `${activeOrNext.lessonNumber} пара · ${activeOrNext.subject}`}
                </button>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {activeOrNext.startTime}–{activeOrNext.endTime}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-medium">
                  {formatRoomDisplay(activeOrNext)}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2 sm:gap-3">
            {/* Separate exact departure time badge visible during [-1h, +1h] around first lesson */}
            {showDepartureBlock && (
              <span
                data-testid="banner-leave-time"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-xs font-semibold tabular-nums sm:text-sm ${
                  departureUrgency === 'overdue' || departureUrgency === 'urgent'
                    ? 'bg-white/90 text-red-700 dark:bg-red-950/60 dark:text-red-200'
                    : departureUrgency === 'soon'
                      ? 'bg-white/90 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                      : 'bg-white/90 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                <span>{departureCountdownSeconds <= 0 ? 'Выход был в' : 'Выход в'}</span>
                <strong>{leaveByTime}</strong>
                {appliedCampusCode && (
                  <span className="opacity-70">· {appliedCampusCode}</span>
                )}
              </span>
            )}

            {countdownSeconds !== null && (
              <div
                data-testid="live-countdown"
                className={`font-mono text-xs font-semibold tabular-nums sm:text-sm ${timerTextClass}`}
              >
                {showPreLessonDepartureTimer && departureCountdownSeconds !== null ? (
                  departureCountdownSeconds <= 0 ? (
                    `Выходите! До пары ${formatCountdown(countdownSeconds)}`
                  ) : (
                    `до выхода ${formatCountdown(departureCountdownSeconds)}`
                  )
                ) : (
                  <>
                    {state === 'before_soon' && `До начала: ${formatCountdown(countdownSeconds)}`}
                    {state === 'before_far' && `Через ${formatCountdown(countdownSeconds)}`}
                    {state === 'during_ending_soon' &&
                      `До конца: ${formatCountdown(countdownSeconds)}`}
                    {state === 'during_normal' &&
                      `Осталось: ${formatCountdown(countdownSeconds)}`}
                  </>
                )}
              </div>
            )}

            {endOfClassesTime && state !== 'finished' && (
              <div className="hidden font-mono text-xs text-slate-500 tabular-nums md:block sm:text-sm dark:text-slate-400">
                Конец пар: {endOfClassesTime}
              </div>
            )}
          </div>
        </div>

        {/* Live Bus & Multi-Stop Tracking Strip during [-1h, +1h] departure window */}
        {showTransitRow && activeStop && activeStopInfo && (
          <div
            data-testid="banner-transit-strip"
            className="flex flex-wrap items-center justify-between gap-2 pt-1.5"
          >
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Bus className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <button
                type="button"
                onClick={transitStops.length > 1 ? onSwitchStop : onOpenTransitSettings}
                data-testid="banner-active-stop-btn"
                title={
                  transitStops.length > 1
                    ? 'Нажмите, чтобы переключить остановку'
                    : 'Открыть настройки карты и остановок'
                }
                className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-900 hover:bg-white dark:bg-slate-800 dark:text-slate-100"
              >
                <span>
                  {transitStops.length > 1
                    ? `Ост. ${activeStopInfo.index + 1}/${transitStops.length}:`
                    : 'Остановка:'}{' '}
                  {activeStop.name}
                </span>
                {transitStops.length > 1 && (
                  <span className="text-[10px] text-blue-700 dark:text-blue-300">
                    ⇄
                  </span>
                )}
              </button>

              {displayedArrivals.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="banner-bus-arrivals">
                  {displayedArrivals.map((arr) => (
                    <span
                      key={`${arr.routeNumber}-${arr.departureTimeText}`}
                      title={arr.routeName || arr.headsign}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        arr.source === 'no_upcoming'
                          ? 'bg-white/75 text-slate-700 dark:bg-slate-900/70 dark:text-slate-300'
                          : arr.source === 'osm_route'
                            ? 'bg-white/90 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                            : arr.minutesUntil <= 4
                              ? 'bg-amber-100 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100'
                              : 'bg-white/90 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                      }`}
                    >
                      <span>Авт. {arr.routeNumber}</span>
                      <span aria-hidden="true" className="opacity-50">·</span>
                      <span className="font-sans font-normal">
                        {arr.source === 'osm_route'
                          ? arr.interval
                            ? `каждые ${arr.interval}`
                            : 'на линии'
                          : arr.source === 'no_upcoming'
                            ? 'выбран'
                            : `${formatMinutesUntilBus(arr.minutesUntil)} (${arr.departureTimeText})`}
                      </span>
                    </span>
                  ))}
                </div>
              ) : activeStop.selectedBuses.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="banner-bus-arrivals">
                  {activeStop.selectedBuses.map((bus) => (
                    <span
                      key={bus}
                      className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-900 dark:bg-blue-950/60 dark:text-blue-200"
                    >
                      <span>Авт. {bus}</span>
                      <span aria-hidden="true" className="opacity-50">·</span>
                      <span className="font-sans font-normal">выбран</span>
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] opacity-80">
                  {isRefreshingTransit
                    ? 'Загружаем маршруты остановки...'
                    : 'Выберите автобусы в настройках карты'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={buildYandexStopUrl(activeStop.lat, activeStop.lng, activeStop.name)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="banner-yandex-stop-link"
                title="Открыть онлайн-прогноз автобусов на Яндекс Картах"
                className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-white dark:bg-slate-800 dark:text-slate-200"
              >
                <span>Я.Карты</span>
                <ExternalLink className="h-2.5 w-2.5 opacity-65" />
              </a>
              {onRefreshTransit && (
                <button
                  type="button"
                  onClick={onRefreshTransit}
                  disabled={isRefreshingTransit}
                  data-testid="banner-refresh-transit-btn"
                  aria-label="Обновить автобусы"
                  className="inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-white disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RefreshCw className={`h-3 w-3 ${isRefreshingTransit ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Обновить</span>
                </button>
              )}
              {onOpenTransitSettings && (
                <button
                  type="button"
                  onClick={onOpenTransitSettings}
                  className="text-[11px] font-semibold underline-offset-2 hover:underline opacity-85"
                >
                  Карта
                </button>
              )}
            </div>
          </div>
        )}
          </div>
          </div>
        </motion.div>
      </div>

      {onToggleCollapsed && (
        <div className="pointer-events-none absolute left-1/2 top-0 z-40 -translate-x-1/2">
          <motion.button
            type="button"
            onClick={onToggleCollapsed}
            initial={false}
            animate={{
              y: collapsed ? BANNER_GAP_PX : BANNER_GAP_PX + expandedHeight + BANNER_GAP_PX,
            }}
            transition={{ duration: slideDuration, ease: [0.22, 1, 0.36, 1] }}
            data-testid="toggle-live-banner-btn"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Развернуть закреплённую панель' : 'Свернуть закреплённую панель'}
            title={collapsed ? 'Развернуть панель' : 'Свернуть панель'}
            className={`pointer-events-auto inline-flex h-6 w-16 items-center justify-center rounded-full border-0 bg-white shadow-none transition-colors hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 ${toggleBtnToneClass}`}
          >
            <motion.span
              initial={false}
              animate={{ rotate: collapsed ? 180 : 0 }}
              transition={{ duration: slideDuration, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center"
            >
              <ChevronUp className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            </motion.span>
          </motion.button>
        </div>
      )}
    </div>
  );
}
