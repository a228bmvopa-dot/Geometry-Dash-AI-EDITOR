import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  GraduationCap,
  HelpCircle,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  SunMoon,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AccentPaletteId,
  CustomThemeColors,
  DayOverride,
  InstitutionPreset,
  InstitutionProfile,
  NotificationSettings,
  NumberedLesson,
  ScheduleWeekMeta,
  StandaloneWidgetType,
  TabBlockLayout,
  ThemeMode,
  WeekSchedule,
} from '../types/schedule';
import type { AiProviderId, AnimationLevel } from '../utils/aiProviders';
import type { AiAccountStatusMap, GoogleAccountState } from '../utils/aiAccountLogic';
import {
  APP_FONT_OPTIONS,
  getAppFontOption,
  type AppFontId,
} from '../utils/fontConfig';
import type { ExportScope } from '../utils/exportLogic';
import {
  INSTITUTION_PRESETS,
  getPresetProfile,
} from '../utils/institutionLogic';
import { DEFAULT_TAB_BLOCKS } from '../utils/layoutLogic';
import { makeSampleLessonNotification } from '../utils/notificationLogic';
import { APP_AUTHOR, APP_VERSION_TAG } from '../utils/storageMigration';
import { FooterSocialIcons } from './FooterSocialIcons';
import {
  getAndroidBridge,
  type CurrentLessonWidgetData,
  type PendingTasksWidgetData,
} from '../utils/widgetLogic';
import {
  fetchDesktopNativeLog,
  isDesktopApp,
  saveTextFileDesktop,
} from '../utils/desktopBridge';
import { emitActionToast, extractParentFolder } from '../utils/actionToastLogic';
import { BlockEditBanner, EditableBlockShell } from './BlockEditWrapper';
import { AdminChangelogSection } from './AdminChangelogSection';
import { WidgetsSettingsSection } from './WidgetsSection';
import {
  KNOWN_CAMPUS_OPTIONS,
  formatMinutesAsHhMm,
  formatRoomDisplay,
  parseCampusAndRoom,
  timeToMinutes,
} from '../utils/scheduleLogic';
import {
  ACCENT_PALETTES,
  type CampusCommuteMap,
  COMMUTE_MINUTES_MAX,
  COMMUTE_MINUTES_MIN,
  COMMUTE_PRESETS,
  DEFAULT_UI_SCALE,
  THEME_OPTIONS,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  UI_SCALE_PRESETS,
  UI_SCALE_STEP,
  buildScheduleTree,
  clampCommuteMinutes,
  clampUiScale,
  countScheduleLessons,
  resolveCommuteMinutesForCampus,
} from '../utils/settingsLogic';
import { ConfirmDialog } from './ConfirmDialog';
import { NumberBox } from './NumberBox';
import { PWAAndApkSection } from './PWAInstallControls';
import { TransitMapSettings } from './TransitMapSettings';
import type {
  InstitutionLocationSetting,
  StopArrivalsSnapshot,
  TransitStopConfig,
  UserLocationSetting,
} from '../utils/transitLogic';
import {
  clearSessionLogs,
  collectSystemDiagnostics,
  formatSessionLogText,
  getSessionLogs,
  getSessionMeta,
  logSessionEvent,
  makeSessionLogFilename,
  subscribeSessionLogs,
  type SessionDiagnostics,
} from '../utils/sessionLogger';
import { SettingsAppBehaviorSection } from './SettingsAppBehaviorSection';
import { GoogleAndAiSettingsSection } from './GoogleAndAiSettingsSection';
import {
  DeletionTabsBar,
  LecturesDeletionPanel,
  TasksDeletionPanel,
  type DeletionTabId,
} from './SettingsDataDeletionTabs';
import type { HomeworkItem } from '../types/homework';
import type { LectureRecord } from '../types/schedule';

interface SettingsViewProps {
  groupName: string;
  institutionProfile: InstitutionProfile;
  weekSchedule: WeekSchedule;
  weekMeta: ScheduleWeekMeta;
  overrides: Record<string, DayOverride>;
  themeMode: ThemeMode;
  accentPalette: AccentPaletteId;
  customAccentHex: string;
  customThemeColors: CustomThemeColors;
  uiScale: number;
  commuteMinutes: number;
  commuteByCampus: CampusCommuteMap;
  userLocation: UserLocationSetting | null;
  institutionLocation: InstitutionLocationSetting | null;
  transitStops: TransitStopConfig[];
  stopArrivalsById: Record<string, StopArrivalsSnapshot>;
  isRefreshingTransit: boolean;
  firstInPersonLesson?: {
    lessonNumber: number;
    subject: string;
    startTime: string;
    buildingCode?: string | null;
    campus?: string;
    dayLabel?: string;
  } | null;
  notificationSettings: NotificationSettings;
  notificationPermission: NotificationPermission | 'unsupported';
  notificationStatusMessage?: string | null;
  sampleNotificationLessons?: NumberedLesson[];
  lessonWidgetData: CurrentLessonWidgetData;
  tasksWidgetData: PendingTasksWidgetData;
  pinnedWebWidgets: { lesson: boolean; tasks: boolean };
  editMode?: boolean;
  blockLayout?: TabBlockLayout;
  onMoveBlock?: (blockId: string, dir: 'up' | 'down' | string) => void;
  onHideBlock?: (blockId: string) => void;
  onRestoreBlock?: (blockId: string) => void;
  onRestoreAllBlocks?: () => void;
  onExitEditMode?: () => void;
  sessionSnapshot: Record<string, unknown>;
  onChangeGroupName: (name: string) => void;
  onChangeInstitutionProfile: (profile: InstitutionProfile) => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeAccentPalette: (palette: AccentPaletteId) => void;
  onChangeCustomAccentHex: (hex: string) => void;
  onChangeCustomThemeColors: (colors: CustomThemeColors) => void;
  onChangeUiScale: (scale: number) => void;
  onChangeCommuteMinutes: (minutes: number) => void;
  onChangeCampusCommute: (campusCode: string, minutes: number | null) => void;
  onChangeUserLocation: (loc: UserLocationSetting | null) => void;
  onChangeInstitutionLocation: (loc: InstitutionLocationSetting | null) => void;
  onChangeTransitStops: (stops: TransitStopConfig[]) => void;
  onRefreshTransitArrivals: () => void;
  onChangeNotificationSettings: (next: NotificationSettings) => void;
  onRequestNotificationPermission: () => void;
  onSendTestNotification: () => void;
  onTogglePinWebWidget: (widget: StandaloneWidgetType) => void;
  onOpenStandaloneWidget: (widget: StandaloneWidgetType) => void;
  onOpenExportModal: (scope: ExportScope) => void;
  exportModeEnabled: boolean;
  onToggleExportMode: (enabled: boolean) => void;
  onExportBlock?: (blockId: string, blockLabel: string, customText?: string) => void;
  onStartTutorial: () => void;
  onOpenLegalModal: () => void;
  onJumpToToday: () => void;
  onJumpToHomework: () => void;
  onDeleteLessonKeys: (selectedKeys: string[]) => void;
  onRestoreDefaultSchedule: () => void;
  lectures: LectureRecord[];
  homeworkItems: HomeworkItem[];
  onDeleteLectureIds: (lectureIds: string[]) => void;
  onDeleteHomeworkIds: (taskIds: string[]) => void;
  animationLevel: AnimationLevel;
  onChangeAnimationLevel: (level: AnimationLevel) => void;
  animationSpeed: number;
  onChangeAnimationSpeed: (speed: number) => void;
  fontFamily: AppFontId;
  onChangeFontFamily: (font: AppFontId) => void;
  googleAccount: GoogleAccountState;
  aiAccountStatuses: AiAccountStatusMap;
  aiManualAccounts: AiAccountStatusMap;
  pcWorkspaceDir: string;
  onChangeGoogleAccount: (next: GoogleAccountState) => void;
  onChangeAiManualAccount: (
    providerId: AiProviderId,
    patch: { signedIn?: boolean; accountLabel?: string }
  ) => void;
  onRefreshAiStatuses: () => Promise<void> | void;
  onSelectAiProvider: (providerId: AiProviderId) => void;
  onOpenAiBridge: () => void;
  onChangePcWorkspaceDir: (dir: string) => void;
}

interface TriCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: () => void;
  ariaLabel: string;
  testId?: string;
}

function TriCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
  ariaLabel,
  testId,
}: TriCheckboxProps) {
  return (
    <input
      ref={(el) => {
        if (el) {
          el.indeterminate = indeterminate;
        }
      }}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={ariaLabel}
      data-testid={testId}
      className="h-4.5 w-4.5 shrink-0 cursor-pointer rounded text-blue-700 focus:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-900"
    />
  );
}

function pluralLessons(n: number): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${n} пар`;
  if (mod10 === 1) return `${n} пара`;
  if (mod10 >= 2 && mod10 <= 4) return `${n} пары`;
  return `${n} пар`;
}

export function SettingsView({
  groupName,
  institutionProfile,
  weekSchedule,
  weekMeta,
  overrides,
  themeMode,
  accentPalette,
  customAccentHex,
  customThemeColors,
  uiScale,
  commuteMinutes,
  commuteByCampus,
  userLocation,
  institutionLocation,
  transitStops,
  stopArrivalsById,
  isRefreshingTransit,
  firstInPersonLesson,
  notificationSettings,
  notificationPermission,
  notificationStatusMessage,
  sampleNotificationLessons = [],
  lessonWidgetData,
  tasksWidgetData,
  pinnedWebWidgets,
  editMode = false,
  blockLayout,
  onMoveBlock,
  onHideBlock,
  onRestoreBlock,
  onRestoreAllBlocks,
  onExitEditMode,
  sessionSnapshot,
  onChangeGroupName,
  onChangeInstitutionProfile,
  onChangeThemeMode,
  onChangeAccentPalette,
  onChangeCustomAccentHex,
  onChangeCustomThemeColors,
  onChangeUiScale,
  onChangeCommuteMinutes,
  onChangeCampusCommute,
  onChangeUserLocation,
  onChangeInstitutionLocation,
  onChangeTransitStops,
  onRefreshTransitArrivals,
  onChangeNotificationSettings,
  onRequestNotificationPermission,
  onSendTestNotification,
  onTogglePinWebWidget,
  onOpenStandaloneWidget,
  onOpenExportModal,
  exportModeEnabled,
  onToggleExportMode,
  onExportBlock,
  onStartTutorial,
  onOpenLegalModal,
  onJumpToToday,
  onJumpToHomework,
  onDeleteLessonKeys,
  onRestoreDefaultSchedule,
  lectures,
  homeworkItems,
  onDeleteLectureIds,
  onDeleteHomeworkIds,
  animationLevel,
  onChangeAnimationLevel,
  animationSpeed,
  onChangeAnimationSpeed,
  fontFamily,
  onChangeFontFamily,
  googleAccount,
  aiAccountStatuses,
  aiManualAccounts,
  pcWorkspaceDir,
  onChangeGoogleAccount,
  onChangeAiManualAccount,
  onRefreshAiStatuses,
  onSelectAiProvider,
  onOpenAiBridge,
  onChangePcWorkspaceDir,
}: SettingsViewProps) {
  const [deletionTab, setDeletionTab] = useState<DeletionTabId>('schedule');
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({});
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});

  const [groupDraft, setGroupDraft] = useState(groupName);
  const [groupSavedToast, setGroupSavedToast] = useState(false);

  const [sessionLogCount, setSessionLogCount] = useState(() => getSessionLogs().length);
  const [logsCopiedToast, setLogsCopiedToast] = useState(false);
  const [logsSaveNotice, setLogsSaveNotice] = useState<string | null>(null);
  const [diagnosticsPreview, setDiagnosticsPreview] = useState<SessionDiagnostics | null>(null);

  useEffect(() => {
    setSessionLogCount(getSessionLogs().length);
    return subscribeSessionLogs(() => {
      queueMicrotask(() => {
        setSessionLogCount(getSessionLogs().length);
      });
    });
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void collectSystemDiagnostics().then((diag) => {
        if (active) setDiagnosticsPreview(diag);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    kind: DeletionTabId;
    keys: string[];
    description: string;
  }>({
    open: false,
    kind: 'schedule',
    keys: [],
    description: '',
  });

  const tree = useMemo(
    () => buildScheduleTree(weekSchedule, weekMeta, overrides),
    [weekSchedule, weekMeta, overrides]
  );

  const allTreeKeys = useMemo(
    () => tree.flatMap((month) => month.lessonKeys),
    [tree]
  );

  const activeSelectedKeys = useMemo(
    () => allTreeKeys.filter((key) => Boolean(selectedKeys[key])),
    [allTreeKeys, selectedKeys]
  );

  const allSelected =
    allTreeKeys.length > 0 && activeSelectedKeys.length === allTreeKeys.length;
  const allIndeterminate =
    activeSelectedKeys.length > 0 && activeSelectedKeys.length < allTreeKeys.length;

  function toggleKeysGroup(keys: string[]) {
    if (keys.length === 0) return;
    setSelectedKeys((prev) => {
      const everySelected = keys.every((k) => Boolean(prev[k]));
      const next = { ...prev };
      for (const k of keys) {
        if (everySelected) {
          delete next[k];
        } else {
          next[k] = true;
        }
      }
      return next;
    });
  }

  function handleToggleSelectAll() {
    if (allSelected) {
      setSelectedKeys({});
    } else {
      const next: Record<string, boolean> = {};
      for (const k of allTreeKeys) {
        next[k] = true;
      }
      setSelectedKeys(next);
    }
  }

  function openConfirmDelete(keys: string[], label: string) {
    if (keys.length === 0) return;
    setConfirmState({
      open: true,
      kind: 'schedule',
      keys,
      description: `${label} (${pluralLessons(keys.length)}). Это действие нельзя отменить без повторной загрузки или восстановления расписания.`,
    });
  }

  function openConfirmDeleteLectures(ids: string[]) {
    if (ids.length === 0) return;
    setConfirmState({
      open: true,
      kind: 'lectures',
      keys: ids,
      description: `Будут удалены выбранные лекции и все их вложения (${ids.length} шт.). Это действие нельзя отменить.`,
    });
  }

  function openConfirmDeleteTasks(ids: string[]) {
    if (ids.length === 0) return;
    setConfirmState({
      open: true,
      kind: 'tasks',
      keys: ids,
      description: `Будут удалены выбранные задания, долги или дела (${ids.length} шт.). Это действие нельзя отменить.`,
    });
  }

  function handleConfirmDelete() {
    if (confirmState.kind === 'lectures') {
      onDeleteLectureIds(confirmState.keys);
    } else if (confirmState.kind === 'tasks') {
      onDeleteHomeworkIds(confirmState.keys);
    } else {
      onDeleteLessonKeys(confirmState.keys);
      setSelectedKeys((prev) => {
        const next = { ...prev };
        for (const k of confirmState.keys) {
          delete next[k];
        }
        return next;
      });
    }
    setConfirmState({
      open: false,
      kind: 'schedule',
      keys: [],
      description: '',
    });
  }

  function handleSaveGroup(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = groupDraft.trim();
    if (!trimmed) return;
    onChangeGroupName(trimmed);
    setGroupSavedToast(true);
    window.setTimeout(() => setGroupSavedToast(false), 2000);
  }

  async function buildSessionExportText(): Promise<{ text: string; filename: string }> {
    const diagnostics = await collectSystemDiagnostics();
    setDiagnosticsPreview(diagnostics);
    logSessionEvent('action', 'logs', 'Выгрузка полного лога сессии с диагностикой памяти', {
      jsHeapUsedMB: diagnostics.memory.jsHeapUsedMB,
      desktopRssMB: diagnostics.desktop?.processMemory.rssMB ?? null,
      localStorageKB: diagnostics.storage.localStorageKB,
    });
    const exportedAt = new Date().toISOString();
    let text = formatSessionLogText({
      meta: getSessionMeta(),
      exportedAt,
      diagnostics,
      stateSnapshot: sessionSnapshot,
      entries: getSessionLogs(),
    });
    const nativeLog = await fetchDesktopNativeLog();
    if (nativeLog && nativeLog.ok) {
      text += `\n\n--- НАТИВНЫЙ ЛОГ RUST / TAURI (${nativeLog.path || 'desktop.log'}) ---\n${
        nativeLog.log.trim() || '(записей пока нет)'
      }\n`;
    }
    return {
      text,
      filename: makeSessionLogFilename(exportedAt),
    };
  }

  function handleDownloadSessionLogs() {
    setLogsSaveNotice(null);
    void buildSessionExportText().then(async ({ text, filename }) => {
      const saved = await saveTextFileDesktop(filename, text);
      if (saved) {
        if (saved.ok && saved.path) {
          setLogsSaveNotice(`Сохранено: ${saved.path}`);
          emitActionToast({
            message: 'Логи сессии сохранены',
            folderPath: extractParentFolder(saved.path),
            openLabel: 'Открыть',
          });
          window.setTimeout(() => setLogsSaveNotice(null), 6000);
          return;
        }
        if (saved.canceled) {
          return;
        }
        setLogsSaveNotice(
          `Не удалось сохранить файл (${saved.error || 'ошибка'}). Используйте кнопку «Скопировать».`
        );
        return;
      }
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setLogsSaveNotice(`Файл ${filename} отправлен в загрузки браузера.`);
      emitActionToast({
        message: `Сохранено: ${filename}`,
      });
      window.setTimeout(() => setLogsSaveNotice(null), 4000);
    });
  }

  async function handleCopySessionLogs() {
    if (!navigator.clipboard) return;
    const { text } = await buildSessionExportText();
    try {
      await navigator.clipboard.writeText(text);
      setLogsCopiedToast(true);
      setLogsSaveNotice('Полный лог (включая нативный лог ПК, если доступен) скопирован — вставьте Ctrl+V.');
      emitActionToast({
        message: 'Логи сессии скопированы в буфер',
      });
      window.setTimeout(() => setLogsCopiedToast(false), 2000);
      window.setTimeout(() => setLogsSaveNotice(null), 4000);
    } catch {
      setLogsSaveNotice('Не удалось скопировать в буфер обмена. Попробуйте «Скачать логи сессии (.txt)».');
    }
  }

  const totalWeekLessons = countScheduleLessons(weekSchedule);

  const resolvedLayout: TabBlockLayout = blockLayout ?? {
    order: DEFAULT_TAB_BLOCKS.settings.map((b) => b.id),
    hidden: [],
  };
  const blockMetaMap = new Map(DEFAULT_TAB_BLOCKS.settings.map((b) => [b.id, b]));
  const hiddenSet = new Set(resolvedLayout.hidden);
  const hiddenBlocks = resolvedLayout.hidden
    .map((id) => blockMetaMap.get(id))
    .filter((b): b is { id: string; label: string } => Boolean(b));
  const visibleOrder = resolvedLayout.order.filter((id) => !hiddenSet.has(id));

  const institutionAndTabsBlock: ReactNode = (
    <section
      className="space-y-3"
      data-testid="settings-institution-section"
    >
      <div className="flex items-center gap-2 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <GraduationCap className="h-4 w-4 text-blue-700 dark:text-blue-400" />
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Учебное заведение и термины
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Выберите школу, гимназию, лицей, колледж, академию, университет или задайте своё название. Приложение автоматически подстроит термины («урок / пара», «класс / группа»).
          </p>
        </div>
      </div>

      <div className="space-y-5 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {INSTITUTION_PRESETS.map((p) => {
            const isActive = institutionProfile.preset === p.preset;
            return (
              <button
                key={p.preset}
                type="button"
                data-testid={`institution-preset-${p.preset}`}
                onClick={() => onChangeInstitutionProfile(getPresetProfile(p.preset))}
                className={`rounded-xl px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'bg-blue-50/70 dark:bg-blue-950/40'
                    : 'bg-white dark:bg-slate-950/50'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-bold text-slate-900 dark:text-slate-100">
                  <span className="truncate">{p.label}</span>
                  {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {p.shortDesc}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="inst-name-input"
              className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              Название заведения
            </label>
            <input
              id="inst-name-input"
              data-testid="institution-name-input"
              type="text"
              value={institutionProfile.name}
              onChange={(e) => {
                const nextName = e.target.value;
                onChangeInstitutionProfile({
                  ...institutionProfile,
                  name: nextName,
                  activitiesTitle: nextName.trim()
                    ? `Дела (${nextName.trim()})`
                    : institutionProfile.activitiesTitle,
                });
              }}
              placeholder="Например, Гимназия № 12"
              className="h-9 w-full rounded-lg bg-white px-3 text-xs font-semibold text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="inst-unit-select"
              className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              Единица занятий
            </label>
            <select
              id="inst-unit-select"
              data-testid="institution-unit-select"
              value={institutionProfile.unitSingular === 'урок' ? 'lesson' : 'pair'}
              onChange={(e) => {
                const isLesson = e.target.value === 'lesson';
                onChangeInstitutionProfile({
                  ...institutionProfile,
                  unitSingular: isLesson ? 'урок' : 'пара',
                  unitGenitive: isLesson ? 'урока' : 'пары',
                  unitPlural: isLesson ? 'уроков' : 'пар',
                  groupLabel: isLesson ? 'Класс' : 'Учебная группа',
                  educatorLabel: isLesson ? 'Учитель' : 'Преподаватель',
                });
              }}
              className="h-9 w-full rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="pair">Пары (1 пара, 2 пары)</option>
              <option value="lesson">Уроки (1 урок, 2 урока)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="inst-group-label"
              className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              Подпись класса / группы
            </label>
            <input
              id="inst-group-label"
              type="text"
              value={institutionProfile.groupLabel}
              onChange={(e) =>
                onChangeInstitutionProfile({
                  ...institutionProfile,
                  groupLabel: e.target.value,
                })
              }
              className="h-9 w-full rounded-lg bg-slate-100 px-3 text-xs font-medium text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="inst-activities-title"
              className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
            >
              Раздел внеучебных дел
            </label>
            <input
              id="inst-activities-title"
              type="text"
              value={institutionProfile.activitiesTitle}
              onChange={(e) =>
                onChangeInstitutionProfile({
                  ...institutionProfile,
                  activitiesTitle: e.target.value,
                })
              }
              className="h-9 w-full rounded-lg bg-slate-100 px-3 text-xs font-medium text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
            />
          </div>
        </div>
      </div>
    </section>
  );

  const scheduleDeletionBlock: ReactNode = (
    <section className="space-y-3">
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 sm:flex-row sm:items-center sm:p-6 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Удаление данных (расписание, лекции, задания)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Выберите вкладку ниже, отметьте нужные пункты или целую группу и нажмите «Удалить».
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{deletionTab === 'schedule' ? 'Пар в неделе:' : deletionTab === 'lectures' ? 'Лекций:' : 'Заданий:'}</span>
            <NumberBox tone="neutral" size="sm">
              {deletionTab === 'schedule' ? totalWeekLessons : deletionTab === 'lectures' ? lectures.length : homeworkItems.length}
            </NumberBox>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <DeletionTabsBar
          activeTab={deletionTab}
          onChangeTab={setDeletionTab}
          scheduleCount={totalWeekLessons}
          lecturesCount={lectures.length}
          tasksCount={homeworkItems.length}
        />

        {deletionTab === 'lectures' && (
          <LecturesDeletionPanel
            lectures={lectures}
            onRequestDelete={openConfirmDeleteLectures}
          />
        )}

        {deletionTab === 'tasks' && (
          <TasksDeletionPanel
            items={homeworkItems}
            activitiesTitle={institutionProfile.activitiesTitle}
            onRequestDelete={openConfirmDeleteTasks}
          />
        )}

        {deletionTab === 'schedule' && (
          <>
        {/* Select All / Actions Toolbar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 dark:bg-slate-950">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-900 select-none dark:text-slate-100">
            <TriCheckbox
              checked={allSelected}
              indeterminate={allIndeterminate}
              disabled={allTreeKeys.length === 0}
              onChange={handleToggleSelectAll}
              ariaLabel="Выбрать все расписание"
              testId="select-all-schedule-days"
            />
            <span>Выбрать все</span>
            {activeSelectedKeys.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <span>выбрано:</span>
                <NumberBox tone="danger" size="xs">
                  {activeSelectedKeys.length}
                </NumberBox>
              </span>
            )}
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedKeys({});
                onRestoreDefaultSchedule();
              }}
              data-testid="restore-default-schedule-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Загрузить пример (ТМ 425)</span>
            </button>

            <button
              type="button"
              disabled={activeSelectedKeys.length === 0}
              onClick={() =>
                openConfirmDelete(
                  activeSelectedKeys,
                  'Будут удалены выбранные пары из расписания'
                )
              }
              data-testid="delete-selected-schedule-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="inline-flex items-center gap-1.5">
                <span>Удалить</span>
                {activeSelectedKeys.length > 0 && (
                  <NumberBox tone="inverted" size="xs">
                    {activeSelectedKeys.length}
                  </NumberBox>
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Collapsible Tree: Month -> Week -> Day -> Lesson */}
        {tree.length === 0 ? (
          <div
            data-testid="settings-schedule-empty"
            className="mt-4 rounded-xl bg-slate-50/80 px-4 py-8 text-center text-sm text-slate-500 dark:bg-slate-950/60 dark:text-slate-400"
          >
            Расписание пусто. Загрузите свой файл расписания или нажмите «Загрузить пример (ТМ 425)».
          </div>
        ) : (
          <div
            className="mt-4 space-y-3"
            data-testid="settings-schedule-tree"
          >
            {tree.map((month) => {
              const isMonthExpanded = Boolean(expandedMonths[month.id]);
              const monthSelectedCount = month.lessonKeys.filter((k) =>
                Boolean(selectedKeys[k])
              ).length;
              const isMonthChecked =
                month.lessonKeys.length > 0 &&
                monthSelectedCount === month.lessonKeys.length;
              const isMonthIndeterminate =
                monthSelectedCount > 0 &&
                monthSelectedCount < month.lessonKeys.length;

              return (
                <div
                  key={month.id}
                  data-testid={`tree-month-${month.id}`}
                  className="overflow-hidden rounded-xl"
                >
                  {/* Month Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 px-4 py-3 dark:bg-slate-950/60">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMonths((prev) => ({
                            ...prev,
                            [month.id]: !prev[month.id],
                          }))
                        }
                        aria-expanded={isMonthExpanded}
                        aria-label={`${isMonthExpanded ? 'Свернуть' : 'Раскрыть'} ${month.monthTitle}`}
                        data-testid={`toggle-month-${month.id}`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {isMonthExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      <TriCheckbox
                        checked={isMonthChecked}
                        indeterminate={isMonthIndeterminate}
                        onChange={() => toggleKeysGroup(month.lessonKeys)}
                        ariaLabel={`Выбрать весь месяц ${month.monthTitle}`}
                        testId={`checkbox-month-${month.id}`}
                      />

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {month.monthTitle}
                          </span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                            {month.rangeLabel}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>Недель:</span>
                          <NumberBox tone="neutral" size="xs">
                            {month.weeks.length}
                          </NumberBox>
                          <span aria-hidden="true">·</span>
                          <NumberBox tone="neutral" size="xs">
                            {pluralLessons(month.lessonKeys.length)}
                          </NumberBox>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Weeks */}
                  {isMonthExpanded && (
                    <div className="space-y-1.5 px-2 pb-2">
                      {month.weeks.map((week) => {
                        const isWeekExpanded = Boolean(expandedWeeks[week.id]);
                        const weekSelectedCount = week.lessonKeys.filter((k) =>
                          Boolean(selectedKeys[k])
                        ).length;
                        const isWeekChecked =
                          week.lessonKeys.length > 0 &&
                          weekSelectedCount === week.lessonKeys.length;
                        const isWeekIndeterminate =
                          weekSelectedCount > 0 &&
                          weekSelectedCount < week.lessonKeys.length;

                        return (
                          <div key={week.id} data-testid={`tree-week-${week.id}`}>
                            {/* Week Row */}
                            <div className="flex flex-wrap items-center justify-between gap-3 bg-white py-3 pr-4 pl-8 sm:pl-10 dark:bg-slate-900">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedWeeks((prev) => ({
                                      ...prev,
                                      [week.id]: !prev[week.id],
                                    }))
                                  }
                                  aria-expanded={isWeekExpanded}
                                  aria-label={`${isWeekExpanded ? 'Свернуть' : 'Раскрыть'} ${week.title}`}
                                  data-testid={`toggle-week-${week.id}`}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  {isWeekExpanded ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4" />
                                  )}
                                </button>

                                <TriCheckbox
                                  checked={isWeekChecked}
                                  indeterminate={isWeekIndeterminate}
                                  onChange={() => toggleKeysGroup(week.lessonKeys)}
                                  ariaLabel={`Выбрать ${week.title}`}
                                  testId={`checkbox-week-${week.id}`}
                                />

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                      {week.title}
                                    </span>
                                    <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                                      Загружено: {week.uploadedAtLabel}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    <span>Учебных дней:</span>
                                    <NumberBox tone="neutral" size="xs">
                                      {week.days.length}
                                    </NumberBox>
                                    <span aria-hidden="true">·</span>
                                    <NumberBox tone="neutral" size="xs">
                                      {pluralLessons(week.lessonKeys.length)}
                                    </NumberBox>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Expanded Days */}
                            {isWeekExpanded && (
                              <div className="space-y-1.5 rounded-xl bg-slate-50/60 p-2 dark:bg-slate-950/40">
                                {week.days.map((day) => {
                                  const isDayExpanded = Boolean(expandedDays[day.id]);
                                  const daySelectedCount = day.lessonKeys.filter((k) =>
                                    Boolean(selectedKeys[k])
                                  ).length;
                                  const isDayChecked =
                                    day.lessonKeys.length > 0 &&
                                    daySelectedCount === day.lessonKeys.length;
                                  const isDayIndeterminate =
                                    daySelectedCount > 0 &&
                                    daySelectedCount < day.lessonKeys.length;

                                  return (
                                    <div key={day.id} data-testid={`tree-day-${day.id}`}>
                                      {/* Day Row */}
                                      <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 pr-4 pl-14 sm:pl-16">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedDays((prev) => ({
                                                ...prev,
                                                [day.id]: !prev[day.id],
                                              }))
                                            }
                                            aria-expanded={isDayExpanded}
                                            aria-label={`${isDayExpanded ? 'Свернуть' : 'Раскрыть'} ${day.label}`}
                                            data-testid={`toggle-day-${day.id}`}
                                            className="inline-flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                                          >
                                            {isDayExpanded ? (
                                              <ChevronDown className="h-3.5 w-3.5" />
                                            ) : (
                                              <ChevronRight className="h-3.5 w-3.5" />
                                            )}
                                          </button>

                                          <TriCheckbox
                                            checked={isDayChecked}
                                            indeterminate={isDayIndeterminate}
                                            onChange={() => toggleKeysGroup(day.lessonKeys)}
                                            ariaLabel={`Выбрать день ${day.label}`}
                                            testId={`checkbox-day-${day.id}`}
                                          />

                                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                                            <span className="text-xs font-semibold text-slate-900 sm:text-sm dark:text-slate-100">
                                              {day.label}
                                            </span>
                                            <NumberBox tone="neutral" size="xs">
                                              {pluralLessons(day.lessons.length)}
                                            </NumberBox>
                                          </div>
                                        </div>
                                      </div>

                                      {/* Expanded Individual Lessons */}
                                      {isDayExpanded && (
                                        <ul className="space-y-1 rounded-xl bg-white p-1.5 dark:bg-slate-900/70">
                                          {day.lessons.map(({ selectionKey, lesson }) => {
                                            const isLessonChecked = Boolean(
                                              selectedKeys[selectionKey]
                                            );
                                            return (
                                              <li
                                                key={selectionKey}
                                                data-testid={`tree-lesson-${lesson.id}`}
                                                className="flex flex-wrap items-center justify-between gap-2 py-2 pr-4 pl-20 sm:pl-24"
                                              >
                                                <label className="flex min-w-0 cursor-pointer items-center gap-2.5 select-none">
                                                  <TriCheckbox
                                                    checked={isLessonChecked}
                                                    onChange={() =>
                                                      toggleKeysGroup([selectionKey])
                                                    }
                                                    ariaLabel={`Выбрать пару ${lesson.lessonNumber}. ${lesson.subject}`}
                                                    testId={`checkbox-lesson-${lesson.id}`}
                                                  />
                                                  <div className="min-w-0">
                                                    <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                                      <span className="mr-1 font-mono text-blue-700 tabular-nums dark:text-blue-400">
                                                        {lesson.lessonNumber}.
                                                      </span>
                                                      <span>{lesson.subject}</span>
                                                    </div>
                                                    <div className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                                      {lesson.startTime}–{lesson.endTime} ·{' '}
                                                      {formatRoomDisplay(lesson)}
                                                    </div>
                                                  </div>
                                                </label>

                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    openConfirmDelete(
                                                      [selectionKey],
                                                      `Будет удалена пара «${lesson.lessonNumber}. ${lesson.subject}» (${day.label})`
                                                    )
                                                  }
                                                  aria-label={`Удалить пару ${lesson.lessonNumber}. ${lesson.subject}`}
                                                  data-testid={`delete-lesson-${lesson.id}`}
                                                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 bg-slate-100/80 dark:bg-slate-800/70"
                                                >
                                                  <Trash2 className="h-3 w-3" />
                                                  <span className="hidden sm:inline">Удалить</span>
                                                </button>
                                              </li>
                                            );
                                          })}
                                        </ul>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
          </>
        )}
        </div>
      </section>
  );

  const appBehaviorBlock: ReactNode = (
    <SettingsAppBehaviorSection
      animationLevel={animationLevel}
      onChangeAnimationLevel={onChangeAnimationLevel}
      animationSpeed={animationSpeed}
      onChangeAnimationSpeed={onChangeAnimationSpeed}
    />
  );

  const themeModeBlock: ReactNode = (
    <section className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <SunMoon className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Тема оформления и свои цвета
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Выберите готовый режим или настройте собственные цвета фона, карточек и текста.
            </p>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
          role="radiogroup"
          aria-label="Тема оформления"
        >
          {THEME_OPTIONS.map((opt) => {
            const isActive = themeMode === opt.id;
            const bgPreview = opt.id === 'custom' ? customThemeColors.bg : opt.previewBg;
            const cardPreview = opt.id === 'custom' ? customThemeColors.card : opt.previewCard;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onChangeThemeMode(opt.id)}
                data-testid={`theme-option-${opt.id}`}
                className={`flex flex-col items-start rounded-xl p-3.5 text-left transition-colors ${
                  isActive
                    ? 'bg-blue-50/50 dark:bg-blue-950/30'
                    : 'bg-white dark:bg-slate-950/50'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div
                    className="flex h-8 w-12 items-center justify-center rounded-md"
                    style={{ backgroundColor: bgPreview }}
                  >
                    <div
                      className="h-4 w-7 rounded-sm"
                      style={{ backgroundColor: cardPreview }}
                    />
                  </div>
                  {isActive && (
                    <Check
                      className="h-4 w-4 text-blue-700 dark:text-blue-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {opt.label}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {opt.description}
                </div>
              </button>
            );
          })}
        </div>

        {themeMode === 'custom' && (
          <div
            data-testid="custom-theme-pickers"
            className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-slate-50/70 p-4 sm:grid-cols-3 dark:bg-slate-950/60"
          >
            <label className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-xs font-semibold dark:bg-slate-900">
              <span>Цвет фона</span>
              <input
                type="color"
                aria-label="Свой цвет фона"
                data-testid="custom-theme-bg-input"
                value={customThemeColors.bg}
                onChange={(e) =>
                  onChangeCustomThemeColors({
                    ...customThemeColors,
                    bg: e.target.value,
                  })
                }
                className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-xs font-semibold dark:bg-slate-900">
              <span>Цвет карточек</span>
              <input
                type="color"
                aria-label="Свой цвет карточек"
                data-testid="custom-theme-card-input"
                value={customThemeColors.card}
                onChange={(e) =>
                  onChangeCustomThemeColors({
                    ...customThemeColors,
                    card: e.target.value,
                  })
                }
                className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-xs font-semibold dark:bg-slate-900">
              <span>Цвет текста</span>
              <input
                type="color"
                aria-label="Свой цвет текста"
                data-testid="custom-theme-text-input"
                value={customThemeColors.text}
                onChange={(e) =>
                  onChangeCustomThemeColors({
                    ...customThemeColors,
                    text: e.target.value,
                  })
                }
                className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
          </div>
        )}
        </div>
      </section>
  );

  const accentPaletteBlock: ReactNode = (
    <section className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <Palette className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Цветовая гамма интерфейса и палитра
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Выберите готовую гамму или задайте абсолютно любой свой цвет из цветовой палитры.
            </p>
          </div>
        </div>

        <div
          className="grid grid-cols-2 gap-3 rounded-2xl bg-white p-5 sm:grid-cols-3 sm:p-6 lg:grid-cols-4 dark:bg-slate-900"
          role="radiogroup"
          aria-label="Цветовая гамма"
        >
          {ACCENT_PALETTES.map((palette) => {
            const isSelected = accentPalette === palette.id;
            return (
              <button
                key={palette.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onChangeAccentPalette(palette.id)}
                data-testid={`accent-option-${palette.id}`}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-blue-50/50 dark:bg-blue-950/30'
                    : 'bg-white dark:bg-slate-950/50'
                }`}
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"
                  style={{ backgroundColor: palette.swatchHex }}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {palette.label}
                </span>
              </button>
            );
          })}

          {/* Custom Color Picker Tile */}
          <div
            data-testid="accent-option-custom"
            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition-colors ${
              accentPalette === 'custom'
                ? 'bg-blue-50/50 dark:bg-blue-950/30'
                : 'bg-white dark:bg-slate-950/50'
            }`}
          >
            <button
              type="button"
              onClick={() => onChangeAccentPalette('custom')}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-white"
                style={{ backgroundColor: customAccentHex }}
              >
                {accentPalette === 'custom' && <Check className="h-3.5 w-3.5" />}
              </span>
              <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                Свой цвет
              </span>
            </button>
            <input
              type="color"
              aria-label="Выбрать свой акцентный цвет из палитры"
              data-testid="custom-accent-color-picker"
              value={customAccentHex}
              onChange={(e) => {
                onChangeCustomAccentHex(e.target.value);
                onChangeAccentPalette('custom');
              }}
              className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
            />
          </div>
        </div>
      </section>
  );

  const typographyScaleBlock: ReactNode = (
      <section
        className="space-y-3"
        data-testid="settings-scale-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Шрифт и масштаб букв и цифр
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Выберите шрифт приложения и размер текста; кнопки и карточки автоматически подстраиваются под крупный шрифт.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Текущий масштаб:
            </span>
            <NumberBox tone="accent" size="md" testId="ui-scale-value">
              {uiScale}%
            </NumberBox>
          </div>
        </div>

        {/* Font family selector */}
        <div className="space-y-2.5 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900" data-testid="font-family-selector">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Шрифт интерфейса
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Выбран: <strong className="text-slate-800 dark:text-slate-200">{getAppFontOption(fontFamily).label}</strong>
              </span>
            </div>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
              role="radiogroup"
              aria-label="Выбор шрифта приложения"
            >
              {APP_FONT_OPTIONS.map((opt) => {
                const isSelected = fontFamily === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`font-option-${opt.id}`}
                    onClick={() => onChangeFontFamily(opt.id)}
                    className={`flex flex-col items-start rounded-xl px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/40'
                        : 'bg-white hover:bg-slate-50 dark:bg-slate-950/60 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        style={{ fontFamily: opt.cssFamily }}
                        className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100"
                      >
                        {opt.label}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                      )}
                    </div>
                    <span
                      style={{ fontFamily: opt.cssFamily }}
                      className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400"
                    >
                      АаБб 123 · {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onChangeUiScale(clampUiScale(uiScale - UI_SCALE_STEP))}
              disabled={uiScale <= UI_SCALE_MIN}
              aria-label="Уменьшить масштаб"
              data-testid="ui-scale-decrease"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>

            <div className="min-w-[160px] flex-1">
              <label htmlFor="ui-scale-slider" className="sr-only">
                Ползунок масштаба интерфейса
              </label>
              <input
                id="ui-scale-slider"
                data-testid="ui-scale-slider"
                type="range"
                min={UI_SCALE_MIN}
                max={UI_SCALE_MAX}
                step={UI_SCALE_STEP}
                value={uiScale}
                onChange={(e) => onChangeUiScale(clampUiScale(Number(e.target.value)))}
                className="h-2 w-full cursor-pointer accent-blue-700"
              />
            </div>

            <button
              type="button"
              onClick={() => onChangeUiScale(clampUiScale(uiScale + UI_SCALE_STEP))}
              disabled={uiScale >= UI_SCALE_MAX}
              aria-label="Увеличить масштаб"
              data-testid="ui-scale-increase"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onChangeUiScale(DEFAULT_UI_SCALE)}
              disabled={uiScale === DEFAULT_UI_SCALE}
              data-testid="ui-scale-reset"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Сбросить (100%)</span>
            </button>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label="Быстрый выбор масштаба"
          >
            {UI_SCALE_PRESETS.map((preset) => {
              const isSelected = uiScale === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChangeUiScale(preset)}
                  data-testid={`ui-scale-preset-${preset}`}
                  className={`inline-flex h-9 items-center rounded-lg px-3 font-mono text-xs font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}%
                </button>
              );
            })}
          </div>

          <div
            data-testid="typography-scale-preview"
            style={{ fontFamily: getAppFontOption(fontFamily).cssFamily }}
            className="rounded-xl bg-slate-50/70 p-3.5 dark:bg-slate-950/60"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Предпросмотр шрифта, букв и цифр ({getAppFontOption(fontFamily).label}):
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                1. Математика · АаБбВв 1234567890
              </span>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                09:00 – 10:30 · каб. 305
              </span>
            </div>
          </div>
        </div>
      </section>
  );

  const commuteAndMapBlock: ReactNode = (
      <section
        className="space-y-3"
        data-testid="settings-commute-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Дорога до учебного заведения
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Вычитает время в пути перед вашей первой очной парой дня в верхнем закреплённом экране.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500 dark:text-slate-400">В пути:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeCommuteMinutes(clampCommuteMinutes(commuteMinutes - 5))}
                disabled={commuteMinutes <= COMMUTE_MINUTES_MIN}
                aria-label="Уменьшить время дороги на 5 минут"
                data-testid="commute-inline-decrease"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 dark:bg-slate-800">
                <label htmlFor="commute-inline-input" className="sr-only">
                  Время дороги в минутах
                </label>
                <input
                  id="commute-inline-input"
                  data-testid="commute-minutes-value"
                  type="number"
                  min={COMMUTE_MINUTES_MIN}
                  max={COMMUTE_MINUTES_MAX}
                  value={commuteMinutes}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    onChangeCommuteMinutes(
                      Number.isNaN(parsed) ? 0 : clampCommuteMinutes(parsed)
                    );
                  }}
                  className="h-6 w-12 bg-transparent text-center text-sm font-semibold tabular-nums text-slate-900 focus:outline-none dark:text-slate-100"
                />
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  мин
                </span>
              </div>
              <button
                type="button"
                onClick={() => onChangeCommuteMinutes(clampCommuteMinutes(commuteMinutes + 5))}
                disabled={commuteMinutes >= COMMUTE_MINUTES_MAX}
                aria-label="Увеличить время дороги на 5 минут"
                data-testid="commute-inline-increase"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChangeCommuteMinutes(clampCommuteMinutes(commuteMinutes - 5))}
              disabled={commuteMinutes <= COMMUTE_MINUTES_MIN}
              aria-label="Уменьшить время дороги на 5 минут"
              data-testid="commute-decrease"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="commute-minutes-input" className="sr-only">
                Сколько минут ехать до учебного заведения
              </label>
              <input
                id="commute-minutes-input"
                data-testid="commute-input"
                type="number"
                min={COMMUTE_MINUTES_MIN}
                max={COMMUTE_MINUTES_MAX}
                value={commuteMinutes}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  onChangeCommuteMinutes(
                    Number.isNaN(parsed) ? 0 : clampCommuteMinutes(parsed)
                  );
                }}
                className="h-9 w-20 rounded-lg bg-white px-2.5 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
              />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                мин
              </span>
            </div>

            <button
              type="button"
              onClick={() => onChangeCommuteMinutes(clampCommuteMinutes(commuteMinutes + 5))}
              disabled={commuteMinutes >= COMMUTE_MINUTES_MAX}
              aria-label="Увеличить время дороги на 5 минут"
              data-testid="commute-increase"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label="Быстрый выбор времени в пути"
          >
            {COMMUTE_PRESETS.map((mins) => {
              const isSelected = commuteMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChangeCommuteMinutes(mins)}
                  data-testid={`commute-preset-${mins}`}
                  className={`inline-flex h-9 items-center rounded-lg px-3 font-mono text-xs font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {mins === 0 ? 'Не учитывать' : `${mins} мин`}
                </button>
              );
            })}
          </div>

          <div
            data-testid="commute-preview-hint"
            className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-slate-950/60 dark:text-slate-300"
          >
            {(() => {
              const previewMinutes = firstInPersonLesson
                ? resolveCommuteMinutesForCampus(
                    firstInPersonLesson.buildingCode,
                    commuteMinutes,
                    commuteByCampus
                  )
                : commuteMinutes;
              if (previewMinutes === 0) {
                return firstInPersonLesson?.buildingCode
                  ? `Для корпуса ${firstInPersonLesson.buildingCode} дорога не вычитается (0 мин) — сверху показывается точное время до начала пары.`
                  : 'Время дороги не вычитается — сверху показывается точное время до начала пары.';
              }
              if (firstInPersonLesson) {
                return (
                  <>
                    {firstInPersonLesson.dayLabel ? `${firstInPersonLesson.dayLabel}: ` : ''}
                    {firstInPersonLesson.lessonNumber > 1
                      ? `ваша первая пара №${firstInPersonLesson.lessonNumber} (${firstInPersonLesson.subject}, ${firstInPersonLesson.startTime})`
                      : `1-я пара (${firstInPersonLesson.subject}, ${firstInPersonLesson.startTime})`}
                    {firstInPersonLesson.buildingCode
                      ? ` · корпус ${firstInPersonLesson.buildingCode} (${previewMinutes} мин)`
                      : ''}{' '}
                    — выходить в{' '}
                    <strong className="font-mono text-slate-900 tabular-nums dark:text-slate-100">
                      {formatMinutesAsHhMm(
                        timeToMinutes(firstInPersonLesson.startTime) - previewMinutes
                      )}
                    </strong>
                    .
                  </>
                );
              }
              return (
                <>
                  Например, к паре в 09:00 — выходить в{' '}
                  <strong className="font-mono text-slate-900 tabular-nums dark:text-slate-100">
                    {formatMinutesAsHhMm(9 * 60 - previewMinutes)}
                  </strong>
                  .
                </>
              );
            })()}
          </div>

        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          {/* Per-campus commute travel times */}
          <div
            data-testid="campus-commute-section"
            className="space-y-3"
          >
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Building2 className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                <span>Время в пути до разных корпусов</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Если пара проходит в конкретном корпусе (например, У-7А или Ф), верхний таймер автоматически возьмёт время именно для этого корпуса. Без отдельного значения используется базовое ({commuteMinutes} мин).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {(() => {
                const seen = new Set<string>();
                const rows: Array<{ code: string; title: string }> = [];
                for (const opt of KNOWN_CAMPUS_OPTIONS) {
                  if (opt.isRemote) continue;
                  seen.add(opt.code);
                  rows.push({ code: opt.code, title: opt.title });
                }
                for (const dayLessons of Object.values(weekSchedule)) {
                  for (const l of dayLessons) {
                    const parsed = parseCampusAndRoom(l.rawRoom);
                    if (
                      parsed.buildingCode &&
                      parsed.buildingCode !== 'Д' &&
                      !seen.has(parsed.buildingCode)
                    ) {
                      seen.add(parsed.buildingCode);
                      rows.push({
                        code: parsed.buildingCode,
                        title: parsed.campus,
                      });
                    }
                  }
                }
                for (const ovr of Object.values(overrides)) {
                  for (const l of ovr.lessons) {
                    const parsed = parseCampusAndRoom(l.rawRoom);
                    if (
                      parsed.buildingCode &&
                      parsed.buildingCode !== 'Д' &&
                      !seen.has(parsed.buildingCode)
                    ) {
                      seen.add(parsed.buildingCode);
                      rows.push({
                        code: parsed.buildingCode,
                        title: parsed.campus,
                      });
                    }
                  }
                }
                for (const code of Object.keys(commuteByCampus)) {
                  if (code !== 'Д' && !seen.has(code)) {
                    seen.add(code);
                    rows.push({ code, title: `Корпус ${code}` });
                  }
                }

                return rows.map((row) => {
                  const hasOverride = Object.prototype.hasOwnProperty.call(
                    commuteByCampus,
                    row.code
                  );
                  const effectiveMins = resolveCommuteMinutesForCampus(
                    row.code,
                    commuteMinutes,
                    commuteByCampus
                  );
                  return (
                    <div
                      key={row.code}
                      data-testid={`campus-commute-row-${row.code}`}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 transition-colors ${
                        hasOverride
                          ? 'bg-blue-50/40 dark:bg-blue-950/20'
                          : 'bg-slate-50/60 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                            {row.code}
                          </span>
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {row.title}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {hasOverride
                            ? `Своё время: ${effectiveMins} мин`
                            : `По умолчанию (${commuteMinutes} мин)`}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeCampusCommute(
                              row.code,
                              clampCommuteMinutes(effectiveMins - 5)
                            )
                          }
                          disabled={effectiveMins <= COMMUTE_MINUTES_MIN}
                          aria-label={`Уменьшить время дороги до ${row.code}`}
                          data-testid={`campus-commute-dec-${row.code}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>

                        <input
                          type="number"
                          min={COMMUTE_MINUTES_MIN}
                          max={COMMUTE_MINUTES_MAX}
                          value={effectiveMins}
                          aria-label={`Минуты дороги до ${row.code}`}
                          data-testid={`campus-commute-input-${row.code}`}
                          onChange={(e) => {
                            const parsed = Number.parseInt(e.target.value, 10);
                            onChangeCampusCommute(
                              row.code,
                              Number.isNaN(parsed) ? 0 : clampCommuteMinutes(parsed)
                            );
                          }}
                          className="h-8 w-14 rounded-lg bg-white px-1.5 text-center font-mono text-xs font-semibold tabular-nums text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            onChangeCampusCommute(
                              row.code,
                              clampCommuteMinutes(effectiveMins + 5)
                            )
                          }
                          disabled={effectiveMins >= COMMUTE_MINUTES_MAX}
                          aria-label={`Увеличить время дороги до ${row.code}`}
                          data-testid={`campus-commute-inc-${row.code}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>

                        {hasOverride && (
                          <button
                            type="button"
                            onClick={() => onChangeCampusCommute(row.code, null)}
                            title="Вернуть значение по умолчанию"
                            aria-label={`Сбросить время дороги до ${row.code}`}
                            data-testid={`campus-commute-reset-${row.code}`}
                            className="inline-flex h-8 items-center rounded-lg bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Сброс
                          </button>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}

              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/40 px-3.5 py-2.5 dark:bg-slate-950/30">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    Д
                  </span>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Дистанционно
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  0 мин (без дороги)
                </span>
              </div>
            </div>
          </div>
        </div>

          <TransitMapSettings
            userLocation={userLocation}
            institutionLocation={institutionLocation}
            institutionLabel={institutionProfile.name}
            transitStops={transitStops}
            activeCampusCode={firstInPersonLesson?.buildingCode ?? 'У-7А'}
            stopArrivalsById={stopArrivalsById}
            isRefreshingTransit={isRefreshingTransit}
            onChangeUserLocation={onChangeUserLocation}
            onChangeInstitutionLocation={onChangeInstitutionLocation}
            onChangeTransitStops={onChangeTransitStops}
            onRefreshArrivals={onRefreshTransitArrivals}
          />
      </section>
  );

  const notificationsBlock: ReactNode = (
      <section
        className="space-y-3"
        data-testid="settings-notifications-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            {notificationSettings.enabled ? (
              <Bell className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            ) : (
              <BellOff className="h-4 w-4 text-slate-400" />
            )}
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isDesktopApp()
                  ? 'Уведомления о начале пары (Windows)'
                  : getAndroidBridge()?.showRichLessonNotification || getAndroidBridge()?.showLessonNotification
                    ? 'Уведомления о начале пары (на телефон)'
                    : 'Уведомления о начале пары'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Приходят прямо на устройство ровно в момент начала новой пары — не заранее и не с опозданием.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={notificationSettings.enabled}
            data-testid="notifications-toggle-btn"
            onClick={() =>
              onChangeNotificationSettings({
                ...notificationSettings,
                enabled: !notificationSettings.enabled,
              })
            }
            className={`inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              notificationSettings.enabled
                ? 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <span>{notificationSettings.enabled ? 'Включены' : 'Выключены'}</span>
          </button>
        </div>

        {(() => {
          const bridge = getAndroidBridge();
          const hasAndroidBridge = Boolean(
            bridge?.showRichLessonNotification || bridge?.showLessonNotification
          );
          const androidPermGranted = hasAndroidBridge
            ? Boolean(bridge?.hasNotificationPermission?.())
            : false;
          const isSystemGranted = hasAndroidBridge
            ? androidPermGranted
            : notificationPermission === 'granted';
          const needsPermissionRequest = hasAndroidBridge
            ? !androidPermGranted
            : notificationPermission === 'default';

          const preview = makeSampleLessonNotification(
            sampleNotificationLessons,
            notificationSettings,
            institutionProfile.unitSingular
          );

          return (
            <div className="space-y-3">
              {/* Live preview of collapsed overlay vs expanded notification shade */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl bg-white p-5 sm:p-6 md:grid-cols-2 dark:bg-slate-900">
                <div
                  data-testid="notification-overlay-preview"
                  className="rounded-xl bg-slate-50/70 p-3.5 dark:bg-slate-950/60"
                >
                  <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                    1. Оверлей сверху (свёрнуто при появлении)
                  </div>
 <div className="mt-2 rounded-xl bg-white px-3.5 py-2.5 shadow-sm dark:bg-slate-900">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {preview.overlayTitle}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {preview.overlayBody}
                    </div>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Только 4 главных пункта: ваша пара по счёту, предмет, корпус и кабинет.
                  </div>
                </div>

                <div
                  data-testid="notification-full-preview"
                  className="rounded-xl bg-slate-50/70 p-3.5 dark:bg-slate-950/60"
                >
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {hasAndroidBridge
                      ? '2. В шторке уведомлений (полная информация)'
                      : '2. Подробное уведомление (полная информация)'}
                  </div>
 <div className="mt-2 rounded-xl bg-white px-3.5 py-2.5 shadow-sm dark:bg-slate-900">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {preview.fullTitle}
                    </div>
                    <div className="mt-1 whitespace-pre-line font-mono text-xs text-slate-600 dark:text-slate-300">
                      {preview.fullBody}
                    </div>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Номер пары по сетке и для вас, название, корпус, кабинет и время до конца.
                  </div>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
              {/* Action buttons + permission state */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!notificationSettings.enabled}
                  onClick={onSendTestNotification}
                  data-testid="test-notification-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <BellRing className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                  <span>
                    {hasAndroidBridge ? 'Отправить тест на телефон' : 'Отправить тестовое уведомление'}
                  </span>
                </button>

                {needsPermissionRequest && (
                  <button
                    type="button"
                    disabled={!notificationSettings.enabled}
                    onClick={onRequestNotificationPermission}
                    data-testid="request-notification-permission-btn"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50 px-3.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                  >
                    <span>
                      {hasAndroidBridge
                        ? 'Разрешить уведомления на телефоне'
                        : isDesktopApp()
                          ? 'Разрешить уведомления Windows'
                          : 'Разрешить уведомления'}
                    </span>
                  </button>
                )}

                <span
                  data-testid="notification-permission-status"
                  className={`text-xs ${
                    !notificationSettings.enabled
                      ? 'text-slate-500 dark:text-slate-400'
                      : isSystemGranted
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : notificationPermission === 'denied'
                          ? 'font-medium text-red-700 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {!notificationSettings.enabled
                    ? 'Уведомления о начале пар отключены'
                    : isSystemGranted
                      ? hasAndroidBridge
                        ? 'Активны на телефоне (оверлей + фоновые будильники пар)'
                        : isDesktopApp()
                          ? 'Активны системные уведомления Windows'
                          : 'Активны системные уведомления устройства'
                      : notificationPermission === 'denied'
                        ? hasAndroidBridge
                          ? 'Системные уведомления запрещены — включите их в настройках телефона'
                          : 'Системные уведомления запрещены — включите их в настройках системы или браузера'
                        : notificationPermission === 'unsupported'
                          ? isDesktopApp()
                            ? 'Системные уведомления недоступны в этой среде'
                            : 'Браузер не поддерживает системные уведомления (установите PWA или APK)'
                          : hasAndroidBridge
                            ? 'Нажмите «Разрешить», чтобы уведомления приходили прямо на телефон'
                            : 'Нажмите «Разрешить», чтобы получать уведомления о начале пар'}
                </span>
              </div>

              {/* Customizable Notification Fields & Custom Prefix/Note */}
              <div className="space-y-3 rounded-xl bg-slate-50/50 p-4 dark:bg-slate-950/50">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Настройка содержимого уведомлений
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {(
                    [
                      ['overlayShowStudentOrder', 'Оверлей: мой номер по счёту'],
                      ['overlayShowSubject', 'Оверлей: название предмета'],
                      ['overlayShowCampus', 'Оверлей: корпус'],
                      ['overlayShowRoom', 'Оверлей: кабинет'],
                      ['fullShowPairNumber', 'Шторка: номер в сетке'],
                      ['fullShowStudentOrder', 'Шторка: номер для меня'],
                      ['fullShowCampus', 'Шторка: полный корпус'],
                      ['fullShowRoom', 'Шторка: кабинет'],
                      ['fullShowTeacher', `Шторка: ${institutionProfile.educatorLabel.toLowerCase()}`],
                      ['fullShowTimeAndCountdown', 'Шторка: время и отсчёт до конца'],
                    ] as Array<[keyof NotificationSettings, string]>
                  ).map(([fieldKey, label]) => (
                    <label
                      key={fieldKey}
                      className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-2.5 py-2 dark:bg-slate-900"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(notificationSettings[fieldKey])}
                        onChange={() =>
                          onChangeNotificationSettings({
                            ...notificationSettings,
                            [fieldKey]: !notificationSettings[fieldKey],
                          })
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="notif-prefix-input"
                      className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Своя приставка в заголовке (необязательно)
                    </label>
                    <input
                      id="notif-prefix-input"
                      type="text"
                      value={notificationSettings.customTitlePrefix ?? ''}
                      onChange={(e) =>
                        onChangeNotificationSettings({
                          ...notificationSettings,
                          customTitlePrefix: e.target.value,
                        })
                      }
                      placeholder="Например: Не забудь пропуск"
                      className="h-9 w-full rounded-lg bg-white px-3 text-xs dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="notif-footer-input"
                      className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      Своя подпись внизу уведомления (необязательно)
                    </label>
                    <input
                      id="notif-footer-input"
                      type="text"
                      value={notificationSettings.customFooterNote ?? ''}
                      onChange={(e) =>
                        onChangeNotificationSettings({
                          ...notificationSettings,
                          customFooterNote: e.target.value,
                        })
                      }
                      placeholder="Например: Взять сменку / форму"
                      className="h-9 w-full rounded-lg bg-white px-3 text-xs dark:bg-slate-900"
                    />
                  </div>
                </div>
              </div>

              {notificationSettings.enabled && notificationStatusMessage && (
                <div
                  data-testid="notification-test-feedback"
                  className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300"
                >
                  {notificationStatusMessage}
                </div>
              )}
              </div>
            </div>
          );
        })()}
      </section>
  );

  const exportImportBlock: ReactNode = (
      <section
        className="space-y-3"
        data-testid="settings-export-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Экспорт, обмен и безопасное обновление
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Отправьте расписание или ДЗ другу в читаемом виде, либо сохраните резервную копию перед обновлением.
              </p>
            </div>
          </div>
          <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            Данные защищены при обновлении ({APP_VERSION_TAG})
          </span>
        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="rounded-xl bg-slate-50/80 p-3.5 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Режим экспорта в интерфейсе
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                По умолчанию кнопки экспорта скрыты, чтобы не перегружать экран. Включите режим экспорта, чтобы экспортировать целую вкладку, отдельный блок, карточку задания, пару, день, неделю или конспект.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={exportModeEnabled}
              onClick={() => onToggleExportMode(!exportModeEnabled)}
              data-testid="toggle-export-mode-btn"
              className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                exportModeEnabled
                  ? 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600'
                  : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{exportModeEnabled ? 'Режим экспорта: ВКЛ' : 'Включить режим экспорта'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenExportModal('single_or_selected')}
            data-testid="settings-export-selected-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
          >
            <Share2 className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            <span>Выбрать отдельные ДЗ / долги</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenExportModal('homework_all')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
          >
            <span>Все задания и долги</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenExportModal('schedule_only')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
          >
            <span>Только расписание</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenExportModal('everything')}
            data-testid="settings-export-everything-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Всё вместе / Импорт</span>
          </button>
        </div>
        </div>
      </section>
  );

  const widgetsBlock: ReactNode = (
      <WidgetsSettingsSection
        lessonWidget={lessonWidgetData}
        tasksWidget={tasksWidgetData}
        pinnedWebWidgets={pinnedWebWidgets}
        onTogglePinWebWidget={onTogglePinWebWidget}
        onOpenStandaloneWidget={onOpenStandaloneWidget}
        onJumpToToday={onJumpToToday}
        onJumpToHomework={onJumpToHomework}
      />
  );

  const groupNameBlock: ReactNode = (
    <section className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <Users className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {institutionProfile.groupLabel}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Используется по умолчанию при разборе расписания из Excel, PDF и фотографий.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveGroup}
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900"
        >
          <label htmlFor="settings-group-input" className="sr-only">
            {institutionProfile.groupLabel}
          </label>
          <input
            id="settings-group-input"
            type="text"
            value={groupDraft}
            onChange={(e) => setGroupDraft(e.target.value)}
            placeholder="ТМ 425 / 10-А"
            className="h-10 w-44 rounded-lg bg-slate-100 px-3 font-mono text-sm font-semibold text-slate-900 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />
          <button
            type="submit"
            className="h-10 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Сохранить
          </button>
          {groupSavedToast && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Сохранено ({groupName})
            </span>
          )}
        </form>
      </section>
  );

  const pwaApkBlock: ReactNode = <PWAAndApkSection />;

  const tutorialAndLogsBlock: ReactNode = (
      <section
        className="space-y-3"
        data-testid="settings-logs-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Обучение, память (RAM) и логи сессии
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Журнал автоматически собирает расход оперативной памяти, размер хранилища, ошибки и метрики для улучшения приложения.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Записей в сессии:
            </span>
            <NumberBox tone="neutral" size="sm" testId="session-logs-count">
              {sessionLogCount}
            </NumberBox>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        {diagnosticsPreview && (
          <div
            data-testid="settings-diagnostics-summary"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/70">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {diagnosticsPreview.desktop ? 'RAM процесса' : 'JS Heap'}
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {diagnosticsPreview.desktop
                  ? `${diagnosticsPreview.desktop.processMemory.rssMB} МБ`
                  : diagnosticsPreview.memory.jsHeapUsedMB !== null
                    ? `${diagnosticsPreview.memory.jsHeapUsedMB} МБ`
                    : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/70">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Память данных
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {diagnosticsPreview.storage.localStorageKB} КБ ({diagnosticsPreview.storage.localStorageKeys} кл.)
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/70">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Элементов DOM
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {diagnosticsPreview.environment.domNodes}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/70">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Устройство / CPU
              </div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {diagnosticsPreview.desktop
                  ? `${diagnosticsPreview.desktop.systemMemory.usedPercent}% RAM · ${diagnosticsPreview.environment.cpuCores ?? '—'} яд.`
                  : `${diagnosticsPreview.memory.deviceMemoryGB ? `${diagnosticsPreview.memory.deviceMemoryGB} ГБ · ` : ''}${diagnosticsPreview.environment.cpuCores ?? '—'} яд.`}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartTutorial}
            data-testid="replay-tutorial-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50 px-3.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Пройти обучение заново</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSessionLogs}
            data-testid="download-session-logs-btn"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Скачать логи сессии (.txt)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopySessionLogs()}
            data-testid="copy-session-logs-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {logsCopiedToast ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span>Скопировано</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Скопировать</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={clearSessionLogs}
            data-testid="clear-session-logs-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-red-950/30 dark:hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Очистить</span>
          </button>
        </div>
        {logsSaveNotice && (
          <p
            data-testid="session-logs-notice"
            className="mt-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
          >
            {logsSaveNotice}
          </p>
        )}
        </div>
      </section>
  );

  const googleAndAiBlock: ReactNode = (
    <GoogleAndAiSettingsSection
      googleAccount={googleAccount}
      aiAccountStatuses={aiAccountStatuses}
      aiManualAccounts={aiManualAccounts}
      pcWorkspaceDir={pcWorkspaceDir}
      onChangeGoogleAccount={onChangeGoogleAccount}
      onChangeAiManualAccount={onChangeAiManualAccount}
      onRefreshAiStatuses={onRefreshAiStatuses}
      onSelectAiProvider={onSelectAiProvider}
      onOpenAiBridge={onOpenAiBridge}
      onChangePcWorkspaceDir={onChangePcWorkspaceDir}
    />
  );

  const blocksContent: Record<string, ReactNode> = {
    institutionAndTabs: institutionAndTabsBlock,
    scheduleDeletion: scheduleDeletionBlock,
    appBehavior: appBehaviorBlock,
    googleAndAi: googleAndAiBlock,
    themeMode: themeModeBlock,
    accentPalette: accentPaletteBlock,
    typographyScale: typographyScaleBlock,
    commuteAndMap: commuteAndMapBlock,
    notifications: notificationsBlock,
    exportImport: exportImportBlock,
    widgets: widgetsBlock,
    groupName: groupNameBlock,
    pwaApk: pwaApkBlock,
    tutorialAndLogs: tutorialAndLogsBlock,
  };

  return (
    <div className="space-y-3" data-testid="settings-view">
      {editMode && onRestoreBlock && onRestoreAllBlocks && onExitEditMode && (
        <BlockEditBanner
          hiddenBlocks={hiddenBlocks}
          onRestoreBlock={onRestoreBlock}
          onRestoreAll={onRestoreAllBlocks}
          onExitEditMode={onExitEditMode}
        />
      )}

      {visibleOrder.map((blockId, idx) => {
        const meta = blockMetaMap.get(blockId);
        const content = blocksContent[blockId];
        if (!meta || !content) return null;
        return (
          <EditableBlockShell
            key={blockId}
            blockId={blockId}
            label={meta.label}
            editMode={editMode}
            exportModeEnabled={exportModeEnabled}
            isFirst={idx === 0}
            isLast={idx === visibleOrder.length - 1}
            onMoveUp={() => onMoveBlock?.(blockId, 'up')}
            onMoveDown={() => onMoveBlock?.(blockId, 'down')}
            onHide={() => onHideBlock?.(blockId)}
            onDropBlock={(src, target) => onMoveBlock?.(src, target)}
            onExportBlock={
              onExportBlock
                ? () =>
                    onExportBlock(
                      blockId,
                      meta.label,
                      `Настройки · ${meta.label}\nЗаведение: ${institutionProfile.name} (${groupName})\nМасштаб букв и цифр: ${uiScale}%\nТема: ${themeMode}\nДорога до заведения: ${commuteMinutes} мин`
                    )
                : undefined
            }
          >
            {content}
          </EditableBlockShell>
        );
      })}

      {/* Compact passcode access card for Test Window */}
      <AdminChangelogSection compactAuthOnly />

      {/* Bottom Legal, Version & Social Footer (expanded, always visible) */}
      <footer
        data-testid="settings-legal-footer"
        className="flex flex-col items-center justify-between gap-5 rounded-2xl bg-white px-6 py-6 text-xs text-slate-600 md:flex-row md:px-8 md:py-7 dark:bg-slate-900 dark:text-slate-400"
      >
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 md:justify-start">
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            Версия {APP_VERSION_TAG}
          </span>
          <span aria-hidden="true">·</span>
          <span>Автор: {APP_AUTHOR}</span>
        </div>

        <FooterSocialIcons />

        <button
          type="button"
          onClick={onOpenLegalModal}
          data-testid="open-legal-modal-btn"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100/80 px-3.5 py-2 font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:bg-slate-800/70 dark:text-blue-400 dark:hover:bg-blue-950/40"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Правила пользования и права</span>
        </button>
      </footer>

      <ConfirmDialog
        isOpen={confirmState.open}
        title="Вы уверены?"
        description={confirmState.description}
        confirmLabel="Да"
        cancelLabel="Нет"
        onConfirm={handleConfirmDelete}
        onCancel={() =>
          setConfirmState({
            open: false,
            kind: 'schedule',
            keys: [],
            description: '',
          })
        }
      />
    </div>
  );
}
