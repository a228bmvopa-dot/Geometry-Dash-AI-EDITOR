import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  Check,
  CheckSquare,
  FlaskConical,
  MoreVertical,
  Plus,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { AI_PROVIDERS, getAiProvider, type AiProviderId } from '../utils/aiProviders';
import {
  formatAiStatusBadgeText,
  type AiAccountStatusMap,
} from '../utils/aiAccountLogic';
import { AiProviderIcon } from './AiProviderIcon';
import { CustomAiEntryIcon } from './CustomAiIcon';
import { SidebarAiChatHistory } from './SidebarAiChatHistory';
import type { AiChatHistoryItem } from '../utils/aiChatHistory';
import { LOCAL_AI_SERVICE_MAP, type CustomAiEntry } from '../utils/customAi';
import type {
  CustomTabLabels,
  InstitutionProfile,
  MainTab,
  OpenLectureTab,
} from '../types/schedule';
import type { DashboardStats } from '../utils/homeworkLogic';
import { formatDateRu } from '../utils/homeworkLogic';
import { resolveTabLabel } from '../utils/institutionLogic';
import type { AbsenceStats } from '../utils/scheduleLogic';
import {
  DEFAULT_SIDEBAR_LAYOUT_CONFIG,
  type SidebarLayoutConfig,
  type SidebarSectionId,
  type SidebarSummaryItemId,
} from '../utils/sidebarLayoutLogic';

import { NumberBox } from './NumberBox';

export type SidebarSummaryTarget = SidebarSummaryItemId;

interface SidebarProps {
  activeTab: MainTab;
  activeLectureId: string | null;
  openLectureTabs: OpenLectureTab[];
  institutionProfile: InstitutionProfile;
  customTabLabels: CustomTabLabels;
  sidebarLayout?: SidebarLayoutConfig;
  editMode?: boolean;
  todayTasksCount: number;
  onChangeTab: (tab: MainTab) => void;
  onSelectLectureTab: (lectureId: string) => void;
  onCloseLectureTab: (lectureId: string) => void;
  onSelectSummaryItem: (target: SidebarSummaryTarget) => void;
  stats: DashboardStats;
  absenceStats: AbsenceStats;
  lecturesCount: number;
  todayLessonsCount: number;
  weekLessonsCount: number;
  referenceDateLabel: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isDeepSeekOpen?: boolean;
  onToggleDeepSeek?: () => void;
  selectedAiProvider?: AiProviderId;
  onSelectAiProvider?: (provider: AiProviderId) => void;
  aiAccountStatuses?: AiAccountStatusMap;
  onOpenAiBridge?: () => void;
  animationSpeed?: number;
  aiChatHistory?: AiChatHistoryItem[];
  onOpenAiChat?: (chat: AiChatHistoryItem) => void;
  onAddAiChat?: (input: { providerId: AiProviderId; url: string; title: string }) => void;
  onTogglePinAiChat?: (id: string) => void;
  onRenameAiChat?: (id: string, title: string) => void;
  onDeleteAiChat?: (id: string) => void;
  customAis?: CustomAiEntry[];
  activeCustomAiId?: string | null;
  onSelectCustomAi?: (aiId: string) => void;
  onOpenAddCustomAi?: () => void;
  adminLabUnlocked?: boolean;
  isAdminLabOpen?: boolean;
  onOpenAdminLab?: () => void;
}

const NAV_ICON_BY_TAB: Record<MainTab, typeof CalendarClock> = {
  today: CalendarClock,
  todayTasks: CalendarCheck2,
  schedule: CalendarDays,
  lectures: BookOpen,
  homework: CheckSquare,
  summary: BarChart3,
  settings: Settings,
  deepseek: Sparkles,
};

export function Sidebar({
  activeTab,
  activeLectureId,
  openLectureTabs,
  institutionProfile,
  customTabLabels,
  sidebarLayout = DEFAULT_SIDEBAR_LAYOUT_CONFIG,
  editMode = false,
  todayTasksCount,
  onChangeTab,
  onSelectLectureTab,
  onCloseLectureTab,
  onSelectSummaryItem,
  stats,
  absenceStats,
  lecturesCount,
  todayLessonsCount,
  weekLessonsCount,
  referenceDateLabel,
  mobileOpen,
  onCloseMobile,
  isDeepSeekOpen,
  onToggleDeepSeek,
  selectedAiProvider = 'deepseek',
  onSelectAiProvider,
  aiAccountStatuses,
  onOpenAiBridge,
  animationSpeed = 1,
  aiChatHistory = [],
  onOpenAiChat,
  onAddAiChat,
  onTogglePinAiChat,
  onRenameAiChat,
  onDeleteAiChat,
  customAis = [],
  activeCustomAiId = null,
  onSelectCustomAi,
  onOpenAddCustomAi,
  adminLabUnlocked = false,
  isAdminLabOpen = false,
  onOpenAdminLab,
}: SidebarProps) {
  const safeSpeed = Number.isFinite(animationSpeed) && animationSpeed > 0 ? animationSpeed : 1;
  const dur = (base: number) => Math.max(0.01, base / safeSpeed);
  const [aiPickerOpen, setAiPickerOpen] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );
  const aiPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!aiPickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (aiPickerRef.current && aiPickerRef.current.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest('[data-testid="ai-provider-overlay"], [data-testid="custom-ai-workspace"]')
      ) {
        return;
      }
      setAiPickerOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAiPickerOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [aiPickerOpen]);
  const unitCap =
    institutionProfile.unitPlural.charAt(0).toUpperCase() +
    institutionProfile.unitPlural.slice(1);

  const hiddenSectionSet = new Set(sidebarLayout.hiddenSections);
  const hiddenNavSet = new Set(sidebarLayout.hiddenNav);
  const hiddenSummarySet = new Set(sidebarLayout.hiddenSummary);

  const visibleSections = sidebarLayout.sectionOrder.filter(
    (id) => !hiddenSectionSet.has(id)
  );
  const visibleNavOrder = sidebarLayout.navOrder.filter(
    (id) => !hiddenNavSet.has(id) && id !== 'settings' && id !== 'todayTasks' && id !== 'lectures'
  );
  const visibleSummaryOrder = sidebarLayout.summaryOrder.filter(
    (id) => !hiddenSummarySet.has(id)
  );

  const summaryItemsMeta: Record<
    SidebarSummaryItemId,
    {
      testId: string;
      label: string;
      value: string | number;
      tone: 'neutral' | 'danger' | 'accent' | 'success';
      badgeTestId?: string;
    }
  > = {
    todayLessons: {
      testId: 'summary-btn-today',
      label: `${unitCap} сегодня`,
      value: todayLessonsCount,
      tone: 'neutral',
    },
    absences: {
      testId: 'summary-btn-absences',
      label: 'Пропущено',
      value: `${absenceStats.totalAbsentHours} ч`,
      tone: absenceStats.totalAbsentHours > 0 ? 'danger' : 'neutral',
      badgeTestId: 'sidebar-absence-hours',
    },
    homeworkInProgress: {
      testId: 'summary-btn-in-progress',
      label: 'ДЗ в работе',
      value: stats.activeTasks,
      tone: 'accent',
    },
    remainingWorks: {
      testId: 'summary-btn-remaining',
      label: 'Осталось работ',
      value: stats.totalWorksRemaining,
      tone: 'neutral',
    },
    completedWorks: {
      testId: 'summary-btn-completed',
      label: 'Сдано работ',
      value: stats.totalWorksCompleted,
      tone: 'success',
    },
  };

  function renderSection(sectionId: SidebarSectionId) {
    if (sectionId === 'nav') {
      return (
        <div
          key="section-nav"
          data-ve-id="sidebar-section-nav"
          data-sidebar-section="nav"
          className="space-y-4"
        >
          <nav
            aria-label="Разделы трекера"
            data-tutorial-target="sidebar-nav"
            className="space-y-1"
          >
            {visibleNavOrder.map((tabId) => {
              const Icon = NAV_ICON_BY_TAB[tabId];
              const isActive = activeTab === tabId && activeLectureId === null && !isAdminLabOpen;
              const label = resolveTabLabel(tabId, customTabLabels, institutionProfile);
              return (
                <button
                  key={tabId}
                  type="button"
                  data-testid={`nav-tab-${tabId}`}
                  data-sidebar-nav-id={tabId}
                  onClick={() => {
                    onChangeTab(tabId);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  title={label}
                  className={`relative flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-lg bg-blue-700 shadow-xs dark:bg-blue-600"
                    />
                  )}
                  <span className="relative z-10 flex min-w-0 items-center gap-2.5 text-left">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  {tabId === 'today' && (
                    <span className="relative z-10">
                    <NumberBox
                      tone={isActive ? 'inverted' : 'neutral'}
                      size="xs"
                      testId="nav-count-today"
                    >
                      {todayLessonsCount}
                    </NumberBox>
                    </span>
                  )}
                  {tabId === 'todayTasks' && (
                    <span className="relative z-10">
                    <NumberBox
                      tone={isActive ? 'inverted' : 'neutral'}
                      size="xs"
                      testId="nav-count-today-tasks"
                    >
                      {todayTasksCount}
                    </NumberBox>
                    </span>
                  )}
                  {tabId === 'schedule' && (
                    <span className="relative z-10">
                    <NumberBox
                      tone={isActive ? 'inverted' : 'neutral'}
                      size="xs"
                      testId="nav-count-schedule"
                    >
                      {weekLessonsCount}
                    </NumberBox>
                    </span>
                  )}
                  {tabId === 'lectures' && (
                    <span className="relative z-10">
                    <NumberBox
                      tone={isActive ? 'inverted' : 'neutral'}
                      size="xs"
                      testId="nav-count-lectures"
                    >
                      {lecturesCount}
                    </NumberBox>
                    </span>
                  )}
                  {tabId === 'homework' && (
                    <span className="relative z-10">
                    <NumberBox
                      tone={isActive ? 'inverted' : 'neutral'}
                      size="xs"
                      testId="nav-count-homework"
                    >
                      {stats.activeTasks}
                    </NumberBox>
                    </span>
                  )}
                </button>
              );
            })}
            {adminLabUnlocked && onOpenAdminLab && (
              <button
                type="button"
                data-testid="nav-tab-admin-lab"
                onClick={() => {
                  onOpenAdminLab();
                  onCloseMobile();
                }}
                title="Скрытое тестовое окно дизайна и анимаций"
                className={`relative flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition-colors ${
                  isAdminLabOpen
                    ? 'text-white'
                    : 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
                }`}
              >
                {isAdminLabOpen && (
                  <motion.span
                    layoutId="sidebar-active-nav-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="pointer-events-none absolute inset-0 rounded-lg bg-emerald-600"
                  />
                )}
                <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                  <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Тестовое окно</span>
                </span>
              </button>
            )}
          </nav>

          {openLectureTabs.length > 0 && (
            <div className="pt-4">
              <div className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Открытые лекции
              </div>
              <div className="mt-2 space-y-1">
                <AnimatePresence initial={false}>
                {openLectureTabs.map((tab) => {
                  const isSelected = activeLectureId === tab.lectureId;
                  return (
                    <motion.div
                      key={tab.lectureId}
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, x: -10, scale: 0.95 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className={`flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                        isSelected
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLectureTab(tab.lectureId);
                          onCloseMobile();
                        }}
                        className="min-w-0 flex-1 truncate text-left font-medium"
                      >
                        {tab.subject} · {formatDateRu(tab.dateIso).slice(0, 5)}
                      </button>
                      <button
                        type="button"
                        onClick={() => onCloseLectureTab(tab.lectureId)}
                        aria-label={`Закрыть вкладку ${tab.subject}`}
                        className={`rounded p-0.5 transition-colors ${
                          isSelected
                            ? 'text-white/80 hover:bg-white/20 hover:text-white'
                            : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700'
                        }`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </motion.div>
                  );
                })}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        key="section-summary"
        data-ve-id="sidebar-section-summary"
        data-sidebar-section="summary"
        className="pt-5"
      >
        <div
          data-ve-id="sidebar-summary-title"
          className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400"
        >
          Сводка
        </div>
        <ul className="mt-2 space-y-1 text-sm" aria-label="Сводка показателей">
          {visibleSummaryOrder.map((summaryId) => {
            const meta = summaryItemsMeta[summaryId];
            return (
              <li key={summaryId}>
                <button
                  type="button"
                  data-testid={meta.testId}
                  data-sidebar-summary-id={summaryId}
                  onClick={() => {
                    onSelectSummaryItem(summaryId);
                    onCloseMobile();
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100"
                >
                  <span>{meta.label}</span>
                  <NumberBox tone={meta.tone} size="sm" testId={meta.badgeTestId}>
                    {meta.value}
                  </NumberBox>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const navContent = (
    <div className="flex h-full flex-col gap-2 sm:gap-3">
      <div className="flex shrink-0 flex-col justify-center rounded-2xl bg-white px-4 py-3 lg:min-h-[72px] dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2 px-2">
          <div className="min-w-0">
            <span
              data-ve-id="sidebar-brand-title"
              className="block truncate text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
            >
              Дневник ДЗ
            </span>
            <span
              data-ve-id="sidebar-brand-subtitle"
              className="block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              {institutionProfile.name}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="sidebar-settings-gear-btn"
              onClick={() => {
                onChangeTab('settings');
                onCloseMobile();
              }}
              aria-label="Настройки"
              aria-current={
                activeTab === 'settings' && activeLectureId === null && !isAdminLabOpen
                  ? 'page'
                  : undefined
              }
              title="Настройки"
              className={`rounded-xl p-2 transition-colors ${
                activeTab === 'settings' && activeLectureId === null && !isAdminLabOpen
                  ? 'bg-blue-700 text-white dark:bg-blue-600'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="mobile-menu-close-btn"
              onClick={onCloseMobile}
              aria-label="Закрыть меню"
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      <div
        className={`shrink-0 space-y-6 rounded-2xl bg-white px-4 py-4 dark:bg-slate-900 ${
          editMode ? 'overflow-visible' : 'overflow-hidden'
        }`}
      >
        {visibleSections.map((sectionId) => renderSection(sectionId))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl bg-white px-4 py-4 dark:bg-slate-900">
        {onAddAiChat && onOpenAiChat && onTogglePinAiChat && onRenameAiChat && onDeleteAiChat ? (
          <SidebarAiChatHistory
            chats={aiChatHistory}
            onOpenChat={onOpenAiChat}
            onAddChat={onAddAiChat}
            onTogglePin={onTogglePinAiChat}
            onRenameChat={onRenameAiChat}
            onDeleteChat={onDeleteAiChat}
            onCloseMobile={onCloseMobile}
            animationSpeed={animationSpeed}
          />
        ) : (
          <div className="min-h-0 flex-1" />
        )}

        <div ref={aiPickerRef} className="relative shrink-0 pt-3">
        {(() => {
          const isDeepSeekActive =
            isDeepSeekOpen ?? (activeTab === 'deepseek' && activeLectureId === null);
          const rawLabel = resolveTabLabel('deepseek', customTabLabels, institutionProfile);
          const aiMenuLabel = rawLabel === 'DeepSeek' ? 'Нейросети' : rawLabel;
          const activeProvider = getAiProvider(selectedAiProvider);
          const aiPickerMenuBody = (
            <>
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Выберите нейросеть
              </div>
              <div className="space-y-0.5">
                {AI_PROVIDERS.map((provider) => {
                  const isSelected = selectedAiProvider === provider.id;
                  const accountStatus = aiAccountStatuses?.[provider.id];
                  const signedIn = Boolean(accountStatus?.signedIn);
                  const accountLabel = accountStatus?.accountLabel?.trim() || '';
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      role="menuitem"
                      data-testid={`ai-provider-option-${provider.id}`}
                      onClick={() => {
                        if (onSelectAiProvider) {
                          onSelectAiProvider(provider.id);
                        } else if (onToggleDeepSeek) {
                          onToggleDeepSeek();
                        } else {
                          onChangeTab('deepseek');
                        }
                        onCloseMobile();
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <AiProviderIcon
                        providerId={provider.id}
                        size="md"
                        className="shadow-sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">
                          {provider.name}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 min-w-0">
                          <span
                            data-testid={`ai-status-badge-${provider.id}`}
                            className={`shrink-0 rounded-[4px] px-1 py-0.5 text-[9px] font-semibold leading-none ${
                              signedIn
                                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {formatAiStatusBadgeText(signedIn)}
                          </span>
                          {accountLabel && (
                            <span
                              data-testid={`ai-account-label-${provider.id}`}
                              className="min-w-0 truncate text-[10px] text-slate-500 dark:text-slate-400"
                            >
                              {accountLabel}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                      )}
                    </button>
                  );
                })}
              </div>
              {customAis.length > 0 && (
                <div className="mt-1.5 pt-1.5">
                  <div className="px-2.5 pb-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                    Свои и локальные
                  </div>
                  <div className="space-y-0.5">
                    {customAis.map((customAi) => {
                      const isSelected = activeCustomAiId === customAi.id;
                      return (
                        <button
                          key={customAi.id}
                          type="button"
                          role="menuitem"
                          data-testid={`custom-ai-option-${customAi.id}`}
                          onClick={() => {
                            onSelectCustomAi?.(customAi.id);
                            onCloseMobile();
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                            isSelected
                              ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <CustomAiEntryIcon ai={customAi} size="md" className="shadow-sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold">
                              {customAi.name}
                            </span>
                            <span className="block truncate text-[10px] text-slate-500 dark:text-slate-400">
                              {customAi.kind === 'local_folder'
                                ? 'Локальная папка'
                                : customAi.serviceId
                                  ? LOCAL_AI_SERVICE_MAP[customAi.serviceId].name
                                  : 'Локальная модель'}
                            </span>
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {(onOpenAddCustomAi || onOpenAiBridge) && (
                <div className="mt-1.5 space-y-0.5 pt-1.5">
                  {onOpenAddCustomAi && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="sidebar-add-custom-ai-btn"
                      onClick={() => {
                        setAiPickerOpen(false);
                        onOpenAddCustomAi();
                        onCloseMobile();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Добавить свою нейросеть</span>
                    </button>
                  )}
                  {onOpenAiBridge && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="sidebar-open-ai-bridge-btn"
                      onClick={() => {
                        setAiPickerOpen(false);
                        onOpenAiBridge();
                        onCloseMobile();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Мост команд ИИ → Дневник</span>
                    </button>
                  )}
                </div>
              )}
            </>
          );
          return (
            <>
              <AnimatePresence>
              {aiPickerOpen && (
                isDesktopViewport ? (
                  <motion.div
                    key="ai-provider-picker-desktop"
                    data-motion="true"
                    role="menu"
                    aria-label="Выбор нейросети"
                    data-testid="ai-provider-picker"
                    style={{ transformOrigin: 'bottom left' }}
                    initial={{
                      opacity: 0,
                      scale: 0.14,
                      x: -24,
                      y: 4,
                      borderRadius: 24,
                    }}
                    animate={{
                      opacity: 1,
                      scale: 1,
                      x: 0,
                      y: 0,
                      borderRadius: 16,
                    }}
                    exit={{
                      opacity: 0,
                      scale: 0.14,
                      x: -24,
                      y: 4,
                      borderRadius: 24,
                      transition: {
                        duration: dur(0.2),
                        ease: [0.4, 0, 0.9, 0.2],
                      },
                    }}
                    transition={{
                      type: 'spring',
                      stiffness: Math.round(460 * safeSpeed),
                      damping: 32,
                      mass: 0.72,
                    }}
                    className="pointer-events-auto absolute bottom-0 left-[calc(100%+12px)] z-50 w-[264px] overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl shadow-slate-900/18 dark:bg-slate-900 dark:shadow-black/55"
                  >
                    {aiPickerMenuBody}
                  </motion.div>
                ) : (
                  <motion.div
                    key="ai-provider-picker-mobile"
                    data-motion="true"
                    role="menu"
                    aria-label="Выбор нейросети"
                    data-testid="ai-provider-picker"
                    initial={{ opacity: 0, y: 10, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.94 }}
                    transition={{ duration: dur(0.2), ease: [0.22, 1, 0.36, 1] }}
                    className="absolute bottom-full left-0 right-0 z-40 mb-2 origin-bottom overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl shadow-slate-900/15 dark:bg-slate-900 dark:shadow-black/50"
                  >
                    {aiPickerMenuBody}
                  </motion.div>
                )
              )}
              </AnimatePresence>

              <div className="flex w-full items-center gap-1">
                <button
                  type="button"
                  data-testid="nav-tab-deepseek"
                  data-sidebar-nav-id="deepseek"
                  onClick={() => {
                    if (onToggleDeepSeek) {
                      onToggleDeepSeek();
                    } else if (onSelectAiProvider) {
                      onSelectAiProvider(selectedAiProvider);
                    } else {
                      onChangeTab('deepseek');
                    }
                    onCloseMobile();
                  }}
                  title={
                    isDeepSeekActive
                      ? `Скрыть ${activeProvider.name}`
                      : `Открыть ${activeProvider.name}`
                  }
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 dark:focus-visible:ring-slate-600 ${
                    isDeepSeekActive
                      ? 'bg-slate-100 text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700/80'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                  <span className="truncate">{aiMenuLabel}</span>
                  <span
                    data-testid="sidebar-selected-ai-mini-icon"
                    data-provider-id={activeProvider.id}
                    aria-label={activeProvider.name}
                    title={`Выбрана нейросеть: ${activeProvider.name}`}
                    className="ml-auto flex shrink-0"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={activeProvider.id}
                        initial={{ opacity: 0, scale: 0.65, rotate: -12 }}
                        animate={{ opacity: 1, scale: 1, rotate: 0 }}
                        exit={{ opacity: 0, scale: 0.65, rotate: 12 }}
                        transition={{ duration: dur(0.18), ease: [0.22, 1, 0.36, 1] }}
                        className="flex"
                      >
                        <AiProviderIcon
                          providerId={activeProvider.id}
                          size="sm"
                          className="shadow-xs"
                        />
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="ai-provider-menu-btn"
                  onClick={() => setAiPickerOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={aiPickerOpen}
                  aria-label="Выбрать нейросеть"
                  title="Выбрать нейросеть"
                  className={`relative z-10 flex h-9 w-8 shrink-0 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 dark:focus-visible:ring-slate-600 ${
                    aiPickerOpen
                      ? 'bg-slate-100 text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700/80'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <motion.span
                    animate={{ rotate: aiPickerOpen ? 90 : 0 }}
                    transition={{ duration: dur(0.2), ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center justify-center"
                  >
                    <MoreVertical className="h-4 w-4 shrink-0" />
                  </motion.span>
                </button>
              </div>
            </>
          );
        })()}
      </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="relative z-40 hidden w-64 shrink-0 lg:block">
        <div className="sticky top-2 h-[calc(100vh-1rem)] sm:top-3 sm:h-[calc(100vh-1.5rem)]">{navContent}</div>
      </aside>

      <AnimatePresence>
      {mobileOpen && (
        <div key="mobile-sidebar-drawer" className="fixed inset-0 z-50 flex lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-slate-950/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 h-full w-64 overflow-hidden rounded-r-2xl bg-slate-100 p-2 shadow-2xl dark:bg-slate-950"
          >
            {navContent}
          </motion.div>
        </div>
      )}
      </AnimatePresence>
    </>
  );
}
