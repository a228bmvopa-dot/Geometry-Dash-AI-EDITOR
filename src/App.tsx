import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BookOpen,
  Download,
  FileUp,
  LayoutGrid,
  Menu,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Share2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useScrollReveal } from './hooks/useScrollReveal';
import { DesignLabShowcaseView } from './components/DesignLabShowcaseView';
import { ActionToast } from './components/ActionToast';
import {
  ACTION_TOAST_EVENT_NAME,
  type ActionToastItem,
  type ActionToastPayload,
  emitActionToast,
  extractParentFolder,
  formatLiveDateTimeRu,
  normalizeActionToast,
} from './utils/actionToastLogic';
import {
  ADMIN_UNLOCK_EVENT,
  OPEN_ADMIN_LAB_EVENT,
  isAdminSessionUnlocked,
} from './utils/changelogLogic';
import {
  DEFAULT_REFERENCE_DATE,
} from './data/initialTasks';
import {
  EMPTY_GROUP_NAME,
  EMPTY_WEEK_META,
  EMPTY_WEEK_SCHEDULE,
  INITIAL_WEEK_META,
  INITIAL_WEEK_SCHEDULE,
  WEEKDAY_LABELS,
} from './data/initialSchedule';
import type {
  HomeworkCategoryTab,
  HomeworkItem,
  SortMode,
  TaskCategory,
  TaskGrade,
  TaskStatus,
  ViewMode,
  WorkCountBucket,
} from './types/homework';
import type {
  AccentPaletteId,
  AttendanceMap,
  CustomTabLabels,
  CustomThemeColors,
  DayOverride,
  InstitutionProfile,
  LayoutConfigMap,
  LectureAttachmentKind,
  LectureAttachmentMeta,
  LectureRecord,
  MainTab,
  NotificationSettings,
  NumberedLesson,
  OpenLectureTab,
  ScheduleWeekMeta,
  StandaloneWidgetType,
  TabBlockLayout,
  ThemeMode,
  WeekdayKey,
  WeekSchedule,
} from './types/schedule';
import {
  adjustWorkBucket,
  changeItemStatus,
  computeDashboardStats,
  computeGradeStats,
  computeUrgencyRanks,
  exportToCsv,
  formatAverageGrade,
  formatDateRu,
  getTaskCategory,
  getTaskCategoryLabel,
  getWorkCounts,
  setTaskGrade,
  sortHomeworkItems,
  toggleSubtaskItem,
} from './utils/homeworkLogic';
import {
  classifyAttachmentKind,
  hasLectureContent,
  makeLectureId,
  sortAndNumberLectures,
} from './utils/lectureLogic';
import {
  deleteAttachmentBlob,
  deleteLectureRecord,
  loadAllLectures,
  saveAttachmentBlob,
  saveLectureRecord,
} from './utils/lectureStorage';
import {
  type CommuteConfig,
  addDaysToIsoDate,
  applyDayCampusOverride,
  applyLessonCampusOverride,
  computeAbsenceStats,
  getEffectiveDaySchedule,
  getLiveScheduleStatus,
  getLocalIsoDate,
  getWeekRangeIso,
  getWeekdayKeyFromIsoDate,
  matchHomeworkForSubject,
} from './utils/scheduleLogic';
import {
  type CampusCommuteMap,
  COMMUTE_MINUTES_MAX,
  DEFAULT_COMMUTE_MINUTES,
  DEFAULT_UI_SCALE,
  clampCommuteMinutes,
  clampUiScale,
  clearSelectedLessonKeys,
  countScheduleLessons,
  isDarkThemeMode,
  normalizeCampusCommuteMap,
  resolveEffectiveThemeMode,
} from './utils/settingsLogic';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type LessonNotificationPayload,
  buildUpcomingLessonAlarms,
  findLessonStartNotification,
  makeSampleLessonNotification,
  normalizeNotificationSettings,
} from './utils/notificationLogic';
import {
  buildCurrentLessonWidgetData,
  buildPendingTasksWidgetData,
  getAndroidBridge,
  syncWidgetsToAndroid,
} from './utils/widgetLogic';
import {
  fetchAllAiDesktopStatuses,
  fetchGoogleDesktopStatus,
  fetchMainWindowAlwaysOnTop,
  getDesktopBridge,
  isDesktopApp,
  openAiDesktopWindow,
  setMainWindowAlwaysOnTop,
  subscribeAiChatVisited,
  subscribeMainAppNavigateTab,
  syncDesktopWidgetPayload,
  syncRenameAiChatInProvider,
  toggleAiDesktopWindow,
} from './utils/desktopBridge';
import {
  STORAGE_KEY_AI_PROVIDER,
  STORAGE_KEY_ANIMATION_LEVEL,
  STORAGE_KEY_ANIMATION_SPEED,
  getAiProvider,
  isAiProviderId,
  normalizeAnimationLevel,
  normalizeAnimationSpeed,
  type AiProviderId,
  type AnimationLevel,
} from './utils/aiProviders';
import {
  STORAGE_KEY_AI_CHAT_HISTORY,
  normalizeAiChatHistory,
  removeAiChat,
  renameAiChat,
  togglePinAiChat,
  upsertAiChatHistory,
  type AiChatHistoryItem,
} from './utils/aiChatHistory';
import {
  STORAGE_KEY_CUSTOM_AIS,
  STORAGE_KEY_CUSTOM_AI_CHATS,
  normalizeCustomAiChats,
  normalizeCustomAiList,
  type CustomAiChatSession,
  type CustomAiEntry,
} from './utils/customAi';
import {
  DEFAULT_APP_FONT,
  STORAGE_KEY_APP_FONT,
  normalizeAppFontId,
  type AppFontId,
} from './utils/fontConfig';
import {
  DEFAULT_GOOGLE_ACCOUNT,
  STORAGE_KEY_AI_ACCOUNTS,
  STORAGE_KEY_GOOGLE_ACCOUNT,
  createEmptyAiAccountMap,
  normalizeAiAccountStatusMap,
  normalizeGoogleAccountState,
  resolveEffectiveAiStatuses,
  sanitizeAccountLabel,
  type AiAccountStatusMap,
  type GoogleAccountState,
} from './utils/aiAccountLogic';
import type { ParsedAiAction } from './utils/aiActionBridge';
import { logSessionEvent } from './utils/sessionLogger';
import {
  type InstitutionLocationSetting,
  type LatLngPoint,
  type StopArrivalsSnapshot,
  type TransitStopConfig,
  type UserLocationSetting,
  normalizeInstitutionLocationSetting,
  normalizeTransitStops,
  normalizeUserLocationSetting,
  resolveActiveStop,
} from './utils/transitLogic';
import { fetchStopSnapshotFast } from './utils/transitApi';
import {
  DEFAULT_INSTITUTION_PROFILE,
  getDefaultTabLabels,
  normalizeCustomTabLabels,
  normalizeInstitutionProfile,
  resolveTabLabel,
} from './utils/institutionLogic';
import {
  DEFAULT_CUSTOM_ACCENT_HEX,
  DEFAULT_CUSTOM_THEME_COLORS,
  generateAccentShadeVars,
  generateCustomThemeSlateVars,
  isHexColorDark,
  normalizeCustomThemeColors,
  normalizeHexColor,
} from './utils/colorPalette';
import {
  DEFAULT_TAB_BLOCKS,
  moveBlockInOrder,
  normalizeLayoutConfigMap,
} from './utils/layoutLogic';
import type {
  ExportBlockContext,
  ExportDayContext,
  ExportLectureContext,
  ExportLessonContext,
  ExportScope,
  ExportTabContext,
  ParsedImportResult,
} from './utils/exportLogic';
import { runSafeStorageMigration } from './utils/storageMigration';
import { Sidebar, type SidebarSummaryTarget } from './components/Sidebar';
import { LiveLessonBanner } from './components/LiveLessonBanner';
import { TodayScheduleView } from './components/TodayScheduleView';
import { TodayTasksView } from './components/TodayTasksView';
import { FullScheduleView } from './components/FullScheduleView';
import { ScheduleUploadModal } from './components/ScheduleUploadModal';
import { QuickAddTaskBar } from './components/QuickAddTaskBar';
import { HomeworkTable } from './components/HomeworkTable';
import { DeadlineTimeline } from './components/DeadlineTimeline';
import { SubjectsView } from './components/SubjectsView';
import { TaskModal } from './components/TaskModal';
import { SettingsView } from './components/SettingsView';
import { SummaryTabView } from './components/SummaryTabView';
import { AiProviderOverlay } from './components/AiProviderOverlay';
import { AddCustomAiModal } from './components/AddCustomAiModal';
import { CustomAiWorkspace } from './components/CustomAiWorkspace';
import {
  AiActionBridgeModal,
  type AiActionExecutionResult,
} from './components/AiActionBridgeModal';
import { LectureWorkspaceView } from './components/LectureWorkspaceView';
import { LecturesListView } from './components/LecturesListView';
import { NumberBox } from './components/NumberBox';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { PinnedWidgetsStrip, StandaloneWidgetView } from './components/WidgetsSection';
import { BlockEditBanner, EditableBlockShell } from './components/BlockEditWrapper';
import { ExportImportModal } from './components/ExportImportModal';
import { OnboardingTutorial } from './components/OnboardingTutorial';
import { LegalModal } from './components/LegalModal';
import { VisualEditorOverlay } from './components/VisualEditorOverlay';
import { EditorWishesModal } from './components/EditorWishesModal';
import { CustomBlockCard } from './components/CustomBlockCard';
import {
  type CustomPageBlock,
  buildEditorChangeCards,
  computeEditorCardSignature,
  listHiddenVisualElements,
} from './utils/editorSnapshotLogic';
import {
  normalizeVisualElementTransform,
  normalizeVisualLayoutByTab,
  type VisualElementTransform,
  type VisualLayoutByTab,
} from './utils/visualEditorLogic';
import {
  DEFAULT_SIDEBAR_LAYOUT_CONFIG,
  type SidebarLayoutConfig,
  type SidebarSectionId,
  type SidebarSummaryItemId,
  isSidebarVisualElementKey,
  moveSidebarItem,
  normalizeSidebarLayoutConfig,
} from './utils/sidebarLayoutLogic';

if (typeof window !== 'undefined') {
  runSafeStorageMigration();
}

const STORAGE_KEY_ITEMS = 'dnevnik_dz_items_v1';
const STORAGE_KEY_THEME_MODE = 'dnevnik_dz_theme_mode_v1';
const STORAGE_KEY_LEGACY_THEME = 'dnevnik_dz_theme_v1';
const STORAGE_KEY_ACCENT = 'dnevnik_dz_accent_v1';
const STORAGE_KEY_CUSTOM_ACCENT = 'dnevnik_dz_custom_accent_v1';
const STORAGE_KEY_CUSTOM_THEME = 'dnevnik_dz_custom_theme_v1';
const STORAGE_KEY_SCHEDULE = 'dnevnik_dz_week_schedule_v4';
const STORAGE_KEY_WEEK_META = 'dnevnik_dz_week_meta_v1';
const STORAGE_KEY_GROUP = 'dnevnik_dz_group_v2';
const STORAGE_KEY_INSTITUTION = 'dnevnik_dz_institution_v1';
const STORAGE_KEY_TAB_LABELS = 'dnevnik_dz_tab_labels_v1';
const STORAGE_KEY_OVERRIDES = 'dnevnik_dz_day_overrides_v1';
const STORAGE_KEY_ATTENDANCE = 'dnevnik_dz_attendance_v2';
const STORAGE_KEY_OPEN_LECTURE_TABS = 'dnevnik_dz_open_lecture_tabs_v1';
const STORAGE_KEY_UI_SCALE = 'dnevnik_dz_ui_scale_v1';
const STORAGE_KEY_NOTIFICATIONS = 'dnevnik_dz_notifications_v1';
const STORAGE_KEY_PINNED_WIDGETS = 'dnevnik_dz_pinned_widgets_v1';
const STORAGE_KEY_SENT_NOTIFS = 'dnevnik_dz_sent_notifs_v1';
const STORAGE_KEY_HOMEWORK_CATEGORY = 'dnevnik_dz_homework_category_v1';
const STORAGE_KEY_COMMUTE_MINUTES = 'dnevnik_dz_commute_minutes_v1';
const STORAGE_KEY_COMMUTE_BY_CAMPUS = 'dnevnik_dz_commute_by_campus_v1';
const STORAGE_KEY_USER_LOCATION = 'dnevnik_dz_user_location_v1';
const STORAGE_KEY_INSTITUTION_LOC = 'dnevnik_dz_institution_loc_v1';
const STORAGE_KEY_TRANSIT_STOPS = 'dnevnik_dz_transit_stops_v1';
const STORAGE_KEY_LAYOUT_BLOCKS = 'dnevnik_dz_layout_blocks_v1';
const STORAGE_KEY_TUTORIAL_SEEN = 'dnevnik_dz_tutorial_seen_v1';
const STORAGE_KEY_EXPORT_MODE = 'dnevnik_dz_export_mode_v1';
const STORAGE_KEY_LIVE_BANNER_COLLAPSED = 'dnevnik_dz_live_banner_collapsed_v1';
const STORAGE_KEY_VISUAL_LAYOUT = 'dnevnik_dz_visual_layout_v1';
const STORAGE_KEY_SMART_GUIDES = 'dnevnik_dz_visual_smart_guides_v1';
const STORAGE_KEY_SIDEBAR_LAYOUT = 'dnevnik_dz_sidebar_layout_v1';
const STORAGE_KEY_ANIMATIONS = 'dnevnik_dz_animations_v1';
const STORAGE_KEY_CUSTOM_BLOCKS = 'dnevnik_dz_custom_blocks_v1';

type StatusFilter = 'Все' | TaskStatus;

function buildTabHeader(
  tab: MainTab,
  profile: InstitutionProfile,
  customLabels: CustomTabLabels
): { title: string; subtitle: string } {
  const title = resolveTabLabel(tab, customLabels, profile);
  return { title, subtitle: '' };
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadInitialThemeMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_THEME_MODE);
    if (
      stored === 'auto' ||
      stored === 'black' ||
      stored === 'gray' ||
      stored === 'white' ||
      stored === 'custom'
    ) {
      return stored;
    }
    const legacy = localStorage.getItem(STORAGE_KEY_LEGACY_THEME);
    if (legacy === 'dark') return 'black';
    if (legacy === 'light') return 'white';
  } catch {
    // Fallback
  }
  return 'auto';
}

function loadInitialAccent(): AccentPaletteId {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_ACCENT);
    if (
      stored === 'blue' ||
      stored === 'emerald' ||
      stored === 'violet' ||
      stored === 'amber' ||
      stored === 'rose' ||
      stored === 'teal' ||
      stored === 'slate' ||
      stored === 'custom'
    ) {
      return stored;
    }
  } catch {
    // Fallback
  }
  return 'blue';
}

function loadInitialUiScale(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_UI_SCALE);
    if (raw) {
      return clampUiScale(Number(raw));
    }
  } catch {
    // Fallback
  }
  return DEFAULT_UI_SCALE;
}

function loadInitialCommuteMinutes(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COMMUTE_MINUTES);
    if (raw !== null && raw !== '') {
      return clampCommuteMinutes(Number(raw));
    }
  } catch {
    // Fallback
  }
  return DEFAULT_COMMUTE_MINUTES;
}

function loadInitialCommuteByCampus(): CampusCommuteMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COMMUTE_BY_CAMPUS);
    if (raw) {
      return normalizeCampusCommuteMap(JSON.parse(raw));
    }
  } catch {
    // Fallback
  }
  return {};
}

function loadInitialUserLocation(): UserLocationSetting | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_LOCATION);
    if (raw) {
      return normalizeUserLocationSetting(JSON.parse(raw));
    }
  } catch {
    // Fallback
  }
  return null;
}

function loadInitialTransitStops(): TransitStopConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRANSIT_STOPS);
    if (raw) {
      return normalizeTransitStops(JSON.parse(raw));
    }
  } catch {
    // Fallback
  }
  return [];
}

function loadInitialNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NOTIFICATIONS);
    if (raw) {
      return normalizeNotificationSettings(JSON.parse(raw));
    }
  } catch {
    // Fallback
  }
  return DEFAULT_NOTIFICATION_SETTINGS;
}

function loadInitialSentNotificationKeys(): Set<string> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_SENT_NOTIFS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((x): x is string => typeof x === 'string'));
      }
    }
  } catch {
    // Fallback
  }
  return new Set();
}

function readUrlStandaloneWidget(): StandaloneWidgetType | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const w = params.get('widget');
    if (w === 'lesson' || w === 'tasks') return w;
  } catch {
    // ignore
  }
  return null;
}

function readUrlInitialTab(): MainTab {
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (
      tab === 'today' ||
      tab === 'todayTasks' ||
      tab === 'schedule' ||
      tab === 'lectures' ||
      tab === 'homework' ||
      tab === 'settings'
    ) {
      return tab;
    }
  } catch {
    // ignore
  }
  return 'today';
}

function readUrlInitialDeepSeekOpen(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('deepseek') === '1' || params.get('tab') === 'deepseek';
  } catch {
    return false;
  }
}

function loadInitialTutorialOpen(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tutorial') === '1') return true;
    if (params.get('tutorial') === '0') return false;
    return localStorage.getItem(STORAGE_KEY_TUTORIAL_SEEN) !== '1';
  } catch {
    return false;
  }
}

function loadInitialHomeworkCategoryTab(): HomeworkCategoryTab {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HOMEWORK_CATEGORY);
    if (raw === 'homework' || raw === 'debt' || raw === 'activity') {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'homework';
}

export default function App() {
  // Live clock ticking every second for accurate countdown timers
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayIso = useMemo(() => getLocalIsoDate(now), [now]);

  // System dark mode listener for 'auto' theme
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Persistent state (starts cleanly empty on first launch without preloaded sample lessons)
  const [items, setItems] = useState<HomeworkItem[]>(() =>
    loadFromStorage(STORAGE_KEY_ITEMS, [])
  );
  const [weekSchedule, setWeekSchedule] = useState<WeekSchedule>(() =>
    loadFromStorage(STORAGE_KEY_SCHEDULE, EMPTY_WEEK_SCHEDULE)
  );
  const [weekMeta, setWeekMeta] = useState<ScheduleWeekMeta>(() =>
    loadFromStorage(STORAGE_KEY_WEEK_META, EMPTY_WEEK_META)
  );
  const [groupName, setGroupName] = useState<string>(() =>
    loadFromStorage(STORAGE_KEY_GROUP, EMPTY_GROUP_NAME)
  );
  const [animationLevel, setAnimationLevel] = useState<AnimationLevel>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ANIMATION_LEVEL);
      if (saved !== null) {
        return normalizeAnimationLevel(JSON.parse(saved));
      }
      const legacyRaw = localStorage.getItem(STORAGE_KEY_ANIMATIONS);
      if (legacyRaw !== null) {
        return normalizeAnimationLevel(JSON.parse(legacyRaw));
      }
    } catch {
      // ignore
    }
    return 'medium';
  });
  const [animationSpeed, setAnimationSpeed] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ANIMATION_SPEED);
      if (saved !== null) {
        return normalizeAnimationSpeed(JSON.parse(saved));
      }
      return 1;
    } catch {
      return 1;
    }
  });
  const [selectedAiProvider, setSelectedAiProvider] = useState<AiProviderId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AI_PROVIDER);
      if (saved && isAiProviderId(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'deepseek';
  });
  const [aiChatHistory, setAiChatHistory] = useState<AiChatHistoryItem[]>(() =>
    normalizeAiChatHistory(loadFromStorage(STORAGE_KEY_AI_CHAT_HISTORY, []))
  );
  const [customAis, setCustomAis] = useState<CustomAiEntry[]>(() =>
    normalizeCustomAiList(loadFromStorage(STORAGE_KEY_CUSTOM_AIS, []))
  );
  const [customAiChats, setCustomAiChats] = useState<CustomAiChatSession[]>(() =>
    normalizeCustomAiChats(loadFromStorage(STORAGE_KEY_CUSTOM_AI_CHATS, []))
  );
  const [addCustomAiOpen, setAddCustomAiOpen] = useState(false);
  const [activeCustomAiId, setActiveCustomAiId] = useState<string | null>(null);
  const [fontFamily, setFontFamily] = useState<AppFontId>(() => {
    try {
      return normalizeAppFontId(localStorage.getItem(STORAGE_KEY_APP_FONT));
    } catch {
      return DEFAULT_APP_FONT;
    }
  });
  const [googleAccount, setGoogleAccount] = useState<GoogleAccountState>(() =>
    normalizeGoogleAccountState(
      loadFromStorage(STORAGE_KEY_GOOGLE_ACCOUNT, DEFAULT_GOOGLE_ACCOUNT)
    )
  );
  const [aiManualAccounts, setAiManualAccounts] = useState<AiAccountStatusMap>(() =>
    normalizeAiAccountStatusMap(
      loadFromStorage(STORAGE_KEY_AI_ACCOUNTS, createEmptyAiAccountMap())
    )
  );
  const [aiDesktopStatuses, setAiDesktopStatuses] = useState<Partial<AiAccountStatusMap> | null>(
    null
  );
  const [pcWorkspaceDir, setPcWorkspaceDir] = useState<string>('');
  const [aiBridgeOpen, setAiBridgeOpen] = useState(false);
  const [institutionProfile, setInstitutionProfile] = useState<InstitutionProfile>(() =>
    normalizeInstitutionProfile(
      loadFromStorage(STORAGE_KEY_INSTITUTION, DEFAULT_INSTITUTION_PROFILE)
    )
  );
  const [customTabLabels, setCustomTabLabels] = useState<CustomTabLabels>(() =>
    normalizeCustomTabLabels(loadFromStorage(STORAGE_KEY_TAB_LABELS, {}))
  );
  const [overrides, setOverrides] = useState<Record<string, DayOverride>>(() =>
    loadFromStorage(STORAGE_KEY_OVERRIDES, {})
  );
  const [attendance, setAttendance] = useState<AttendanceMap>(() =>
    loadFromStorage(STORAGE_KEY_ATTENDANCE, {})
  );
  const [lecturesById, setLecturesById] = useState<Record<string, LectureRecord>>({});
  const [openLectureTabs, setOpenLectureTabs] = useState<OpenLectureTab[]>(() =>
    loadFromStorage(STORAGE_KEY_OPEN_LECTURE_TABS, [])
  );
  const [activeLectureId, setActiveLectureId] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>(loadInitialThemeMode);
  const [accentPalette, setAccentPalette] =
    useState<AccentPaletteId>(loadInitialAccent);
  const [customAccentHex, setCustomAccentHex] = useState<string>(() => {
    try {
      return normalizeHexColor(
        localStorage.getItem(STORAGE_KEY_CUSTOM_ACCENT),
        DEFAULT_CUSTOM_ACCENT_HEX
      );
    } catch {
      return DEFAULT_CUSTOM_ACCENT_HEX;
    }
  });
  const [customThemeColors, setCustomThemeColors] = useState<CustomThemeColors>(() =>
    normalizeCustomThemeColors(
      loadFromStorage(STORAGE_KEY_CUSTOM_THEME, DEFAULT_CUSTOM_THEME_COLORS)
    )
  );
  const [uiScale, setUiScale] = useState<number>(loadInitialUiScale);
  const [commuteMinutes, setCommuteMinutes] = useState<number>(loadInitialCommuteMinutes);
  const [commuteByCampus, setCommuteByCampus] = useState<CampusCommuteMap>(
    loadInitialCommuteByCampus
  );
  const [userLocation, setUserLocation] = useState<UserLocationSetting | null>(
    loadInitialUserLocation
  );
  const [institutionLocation, setInstitutionLocation] =
    useState<InstitutionLocationSetting | null>(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_INSTITUTION_LOC);
        return raw ? normalizeInstitutionLocationSetting(JSON.parse(raw)) : null;
      } catch {
        return null;
      }
    });
  const [transitStops, setTransitStops] = useState<TransitStopConfig[]>(
    loadInitialTransitStops
  );
  const [manualStopId, setManualStopId] = useState<string | null>(null);
  const [liveGpsCoords, setLiveGpsCoords] = useState<LatLngPoint | null>(null);
  const [stopArrivalsById, setStopArrivalsById] = useState<
    Record<string, StopArrivalsSnapshot>
  >({});
  const [isRefreshingTransit, setIsRefreshingTransit] = useState(false);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    loadInitialNotificationSettings
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    const bridge = getAndroidBridge();
    if (bridge?.hasNotificationPermission) {
      return bridge.hasNotificationPermission() ? 'granted' : 'default';
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return window.Notification.permission;
  });
  const [notificationStatusMessage, setNotificationStatusMessage] = useState<string | null>(
    null
  );
  const sentNotificationKeysRef = useRef<Set<string>>(loadInitialSentNotificationKeys());

  const [pinnedWebWidgets, setPinnedWebWidgets] = useState<{
    lesson: boolean;
    tasks: boolean;
  }>(() => loadFromStorage(STORAGE_KEY_PINNED_WIDGETS, { lesson: false, tasks: false }));
  const [standaloneWidget, setStandaloneWidget] = useState<StandaloneWidgetType | null>(
    readUrlStandaloneWidget
  );

  // Navigation: Default landing tab is ALWAYS Tab 1 ('today' schedule), unless ?tab= query specifies one
  const [activeTab, setActiveTab] = useState<MainTab>(() => {
    const initial = readUrlInitialTab();
    return initial === 'todayTasks' || initial === 'lectures' ? 'homework' : initial;
  });
  const [unifiedTasksSection, setUnifiedTasksSection] = useState<'tasks' | 'priorities' | 'lectures'>(() => {
    const initial = readUrlInitialTab();
    if (initial === 'todayTasks') return 'priorities';
    if (initial === 'lectures') return 'lectures';
    return 'tasks';
  });
  const [actionToast, setActionToast] = useState<ActionToastItem | null>(null);
  const [deepSeekOpen, setDeepSeekOpen] = useState<boolean>(readUrlInitialDeepSeekOpen);
  const [aiOverlayOpen, setAiOverlayOpen] = useState<boolean>(false);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState<string>(todayIso);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminLabUnlocked, setAdminLabUnlocked] = useState<boolean>(() => isAdminSessionUnlocked());
  const [adminLabOpen, setAdminLabOpen] = useState<boolean>(false);
  const [mainWindowPinned, setMainWindowPinned] = useState<boolean>(false);

  // Seamless routing for legacy tab triggers ('todayTasks' / 'lectures') into unified 'Задания'
  useEffect(() => {
    if (activeTab === 'todayTasks') {
      setUnifiedTasksSection('priorities');
      setActiveTab('homework');
    } else if (activeTab === 'lectures') {
      setUnifiedTasksSection('lectures');
      setActiveTab('homework');
    }
  }, [activeTab]);

  // Global bottom toast listener (5.5 sec with optional "Открыть" folder action)
  useEffect(() => {
    const onToast = (evt: Event) => {
      const detail = (evt as CustomEvent<ActionToastPayload>).detail;
      if (!detail) return;
      const item = normalizeActionToast(detail);
      if (item) setActionToast(item);
    };
    window.addEventListener(ACTION_TOAST_EVENT_NAME, onToast);
    return () => window.removeEventListener(ACTION_TOAST_EVENT_NAME, onToast);
  }, []);

  const handleOpenToastFolder = useCallback((toast: ActionToastItem) => {
    if (toast.onOpen) {
      toast.onOpen();
      return;
    }
    if (!toast.folderPath) return;
    const bridge = getDesktopBridge();
    if (bridge?.pcOpenPath) {
      void bridge.pcOpenPath(toast.folderPath);
    }
  }, []);

  useEffect(() => {
    if (!isDesktopApp()) return;
    void fetchMainWindowAlwaysOnTop().then((pinned) => {
      setMainWindowPinned(pinned);
    });
  }, []);

  useEffect(() => {
    const onUnlockChange = (evt: Event) => {
      const detail = (evt as CustomEvent<{ unlocked?: boolean }>).detail;
      const next = typeof detail?.unlocked === 'boolean' ? detail.unlocked : isAdminSessionUnlocked();
      setAdminLabUnlocked(next);
      if (!next) setAdminLabOpen(false);
    };
    const onOpenLab = () => {
      if (isAdminSessionUnlocked()) {
        setAdminLabUnlocked(true);
        setActiveLectureId(null);
        setAdminLabOpen(true);
      }
    };
    window.addEventListener(ADMIN_UNLOCK_EVENT, onUnlockChange);
    window.addEventListener(OPEN_ADMIN_LAB_EVENT, onOpenLab);
    return () => {
      window.removeEventListener(ADMIN_UNLOCK_EVENT, onUnlockChange);
      window.removeEventListener(OPEN_ADMIN_LAB_EVENT, onOpenLab);
    };
  }, []);

  // Layout edit mode & modals (Export/Import, Spotlight Tutorial, Legal)
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [layoutConfigByTab, setLayoutConfigByTab] = useState<LayoutConfigMap>(() =>
    normalizeLayoutConfigMap(loadFromStorage(STORAGE_KEY_LAYOUT_BLOCKS, {}))
  );
  const [visualLayoutByTab, setVisualLayoutByTab] = useState<VisualLayoutByTab>(() =>
    normalizeVisualLayoutByTab(loadFromStorage(STORAGE_KEY_VISUAL_LAYOUT, {}))
  );
  const [savedEditorSignatures, setSavedEditorSignatures] = useState<string[]>(() => {
    const raw = loadFromStorage<unknown>('dnevnik_dz_editor_saved_sigs_v1', []);
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  });
  useEffect(() => {
    try {
      localStorage.setItem(
        'dnevnik_dz_editor_saved_sigs_v1',
        JSON.stringify(savedEditorSignatures)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [savedEditorSignatures]);
  const [sidebarLayout, setSidebarLayout] = useState<SidebarLayoutConfig>(() =>
    normalizeSidebarLayoutConfig(loadFromStorage(STORAGE_KEY_SIDEBAR_LAYOUT, {}))
  );
  const [smartGuidesEnabled, setSmartGuidesEnabled] = useState<boolean>(() =>
    loadFromStorage<boolean>(STORAGE_KEY_SMART_GUIDES, true)
  );
  const [customBlocks, setCustomBlocks] = useState<CustomPageBlock[]>(() => {
    const raw = loadFromStorage<unknown>(STORAGE_KEY_CUSTOM_BLOCKS, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is CustomPageBlock =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CustomPageBlock).id === 'string' &&
        typeof (item as CustomPageBlock).tab === 'string' &&
        typeof (item as CustomPageBlock).title === 'string' &&
        Array.isArray((item as CustomPageBlock).items)
    );
  });
  const [editMode, setEditMode] = useState(false);
  const [wishesModalOpen, setWishesModalOpen] = useState(false);
  const editorUndoStackRef = useRef<
    Array<{
      visualLayoutByTab: VisualLayoutByTab;
      sidebarLayout: SidebarLayoutConfig;
      layoutConfigByTab: LayoutConfigMap;
      customBlocks: CustomPageBlock[];
    }>
  >([]);
  const editorRedoStackRef = useRef<
    Array<{
      visualLayoutByTab: VisualLayoutByTab;
      sidebarLayout: SidebarLayoutConfig;
      layoutConfigByTab: LayoutConfigMap;
      customBlocks: CustomPageBlock[];
    }>
  >([]);
  const [, bumpEditorHistoryVersion] = useState(0);

  function cloneEditorSnapshot() {
    return {
      visualLayoutByTab: JSON.parse(JSON.stringify(visualLayoutByTab)) as VisualLayoutByTab,
      sidebarLayout: JSON.parse(JSON.stringify(sidebarLayout)) as SidebarLayoutConfig,
      layoutConfigByTab: JSON.parse(JSON.stringify(layoutConfigByTab)) as LayoutConfigMap,
      customBlocks: JSON.parse(JSON.stringify(customBlocks)) as CustomPageBlock[],
    };
  }

  function pushEditorUndoSnapshot() {
    const snap = cloneEditorSnapshot();
    const stack = editorUndoStackRef.current;
    stack.push(snap);
    if (stack.length > 60) {
      stack.shift();
    }
    editorRedoStackRef.current = [];
    bumpEditorHistoryVersion((v) => v + 1);
  }

  function handleEditorUndo() {
    const prev = editorUndoStackRef.current.pop();
    if (!prev) return;
    editorRedoStackRef.current.push(cloneEditorSnapshot());
    setVisualLayoutByTab(prev.visualLayoutByTab);
    setSidebarLayout(prev.sidebarLayout);
    setLayoutConfigByTab(prev.layoutConfigByTab);
    setCustomBlocks(prev.customBlocks);
    bumpEditorHistoryVersion((v) => v + 1);
  }

  function handleEditorRedo() {
    const next = editorRedoStackRef.current.pop();
    if (!next) return;
    editorUndoStackRef.current.push(cloneEditorSnapshot());
    setVisualLayoutByTab(next.visualLayoutByTab);
    setSidebarLayout(next.sidebarLayout);
    setLayoutConfigByTab(next.layoutConfigByTab);
    setCustomBlocks(next.customBlocks);
    bumpEditorHistoryVersion((v) => v + 1);
  }
  const [exportModeEnabled, setExportModeEnabled] = useState<boolean>(() =>
    loadFromStorage<boolean>(STORAGE_KEY_EXPORT_MODE, false)
  );
  const [liveBannerCollapsed, setLiveBannerCollapsed] = useState<boolean>(() =>
    loadFromStorage<boolean>(STORAGE_KEY_LIVE_BANNER_COLLAPSED, false)
  );
  const [liveBannerSlotHeight, setLiveBannerSlotHeight] = useState<number>(84);
  const spacerRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const [isPageScrollable, setIsPageScrollable] = useState<boolean>(false);

  useEffect(() => {
    const compute = () => {
      const spacerHeight = spacerRef.current?.getBoundingClientRect().height ?? 0;
      const docHeightWithoutSpacer =
        document.documentElement.scrollHeight - spacerHeight;
      setIsPageScrollable(docHeightWithoutSpacer > window.innerHeight + 8);
    };
    compute();
    const rafId = window.requestAnimationFrame(compute);
    const t1 = window.setTimeout(compute, 120);
    const t2 = window.setTimeout(compute, 360);
    window.addEventListener('resize', compute, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mainRef.current) {
      ro = new ResizeObserver(compute);
      ro.observe(mainRef.current);
    }
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', compute);
      ro?.disconnect();
    };
  }, [activeTab, activeLectureId, openLectureTabs.length, adminLabOpen]);

  const ARROW_COLLAPSED_SLOT_PX = 36; // 12px gap + 24px floating toggle block
  const effectiveLiveBannerSpacer =
    !adminLabOpen && isPageScrollable
      ? 0
      : liveBannerCollapsed
        ? ARROW_COLLAPSED_SLOT_PX
        : liveBannerSlotHeight;
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(loadInitialTutorialOpen);
  const [exportModalState, setExportModalState] = useState<{
    open: boolean;
    scope: ExportScope;
    selectedTaskIds: string[];
    dayContext?: ExportDayContext;
    lessonContext?: ExportLessonContext;
    tabContext?: ExportTabContext;
    blockContext?: ExportBlockContext;
    lectureContext?: ExportLectureContext;
  }>({ open: false, scope: 'homework_all', selectedTaskIds: [] });
  const [legalModalOpen, setLegalModalOpen] = useState(false);

  // Schedule upload / override modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadModalMode, setUploadModalMode] = useState<'full' | 'override'>('full');

  // Tab 3 (Homework) 3-tab category split + subviews & filters
  const [homeworkCategoryTab, setHomeworkCategoryTab] = useState<HomeworkCategoryTab>(
    loadInitialHomeworkCategoryTab
  );
  const [homeworkSubView, setHomeworkSubView] = useState<ViewMode>('table');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Все');
  const [sortMode, setSortMode] = useState<SortMode>('importance');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectJumpFilter, setSubjectJumpFilter] = useState<string | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<HomeworkItem | null>(null);

  // Hydrate lectures from IndexedDB on startup
  useEffect(() => {
    let active = true;
    loadAllLectures().then((list) => {
      if (!active) return;
      const map: Record<string, LectureRecord> = {};
      for (const lec of list) {
        map[lec.id] = lec;
      }
      setLecturesById(map);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LIVE_BANNER_COLLAPSED, JSON.stringify(liveBannerCollapsed));
    } catch {
      // ignore
    }
  }, [liveBannerCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ITEMS, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCHEDULE, JSON.stringify(weekSchedule));
    } catch {
      // ignore
    }
  }, [weekSchedule]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WEEK_META, JSON.stringify(weekMeta));
    } catch {
      // ignore
    }
  }, [weekMeta]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GROUP, JSON.stringify(groupName));
    } catch {
      // ignore
    }
  }, [groupName]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_OVERRIDES, JSON.stringify(overrides));
    } catch {
      // ignore
    }
  }, [overrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ATTENDANCE, JSON.stringify(attendance));
    } catch {
      // ignore
    }
  }, [attendance]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_OPEN_LECTURE_TABS,
        JSON.stringify(openLectureTabs)
      );
    } catch {
      // ignore
    }
  }, [openLectureTabs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_INSTITUTION, JSON.stringify(institutionProfile));
    } catch {
      // ignore
    }
  }, [institutionProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TAB_LABELS, JSON.stringify(customTabLabels));
    } catch {
      // ignore
    }
  }, [customTabLabels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LAYOUT_BLOCKS, JSON.stringify(layoutConfigByTab));
    } catch {
      // ignore
    }
  }, [layoutConfigByTab]);

  useEffect(() => {
    try {
      if (institutionLocation) {
        localStorage.setItem(
          STORAGE_KEY_INSTITUTION_LOC,
          JSON.stringify(institutionLocation)
        );
      } else {
        localStorage.removeItem(STORAGE_KEY_INSTITUTION_LOC);
      }
    } catch {
      // ignore
    }
  }, [institutionLocation]);

  const resolvedTheme = resolveEffectiveThemeMode(themeMode, systemPrefersDark);
  const isDarkActive =
    themeMode === 'custom'
      ? isHexColorDark(customThemeColors.bg)
      : isDarkThemeMode(resolvedTheme);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDarkActive);
    root.setAttribute('data-theme-mode', resolvedTheme);

    const customSlateKeys = [
      '--color-slate-50',
      '--color-slate-100',
      '--color-slate-200',
      '--color-slate-300',
      '--color-slate-400',
      '--color-slate-500',
      '--color-slate-600',
      '--color-slate-700',
      '--color-slate-800',
      '--color-slate-900',
      '--color-slate-950',
      '--color-white',
    ];
    for (const key of customSlateKeys) {
      root.style.removeProperty(key);
    }

    if (themeMode === 'custom') {
      const vars = generateCustomThemeSlateVars(customThemeColors);
      for (const [k, v] of Object.entries(vars)) {
        root.style.setProperty(k, v);
      }
    }

    try {
      localStorage.setItem(STORAGE_KEY_THEME_MODE, themeMode);
      localStorage.setItem(STORAGE_KEY_CUSTOM_THEME, JSON.stringify(customThemeColors));
    } catch {
      // ignore
    }
  }, [themeMode, customThemeColors, resolvedTheme, isDarkActive]);

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-animation-level', animationLevel);
    document.documentElement.setAttribute(
      'data-animations',
      animationLevel === 'none' ? 'off' : 'on'
    );
    try {
      localStorage.setItem(STORAGE_KEY_ANIMATION_LEVEL, JSON.stringify(animationLevel));
      localStorage.setItem(STORAGE_KEY_ANIMATIONS, JSON.stringify(animationLevel !== 'none'));
    } catch {
      // ignore
    }
  }, [animationLevel]);

  useScrollReveal(
    animationLevel,
    activeLectureId ? `lecture:${activeLectureId}` : `tab:${activeTab}`
  );

  useLayoutEffect(() => {
    const safeSpeed = normalizeAnimationSpeed(animationSpeed);
    document.documentElement.style.setProperty(
      '--anim-duration-scale',
      String(1 / safeSpeed)
    );
    try {
      localStorage.setItem(STORAGE_KEY_ANIMATION_SPEED, JSON.stringify(safeSpeed));
    } catch {
      // ignore
    }
  }, [animationSpeed]);

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-font-family', fontFamily);
    try {
      localStorage.setItem(STORAGE_KEY_APP_FONT, fontFamily);
    } catch {
      // ignore
    }
  }, [fontFamily]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GOOGLE_ACCOUNT, JSON.stringify(googleAccount));
    } catch {
      // ignore
    }
  }, [googleAccount]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_AI_ACCOUNTS, JSON.stringify(aiManualAccounts));
    } catch {
      // ignore
    }
  }, [aiManualAccounts]);

  const refreshAiDesktopStatuses = useCallback(async () => {
    if (!isDesktopApp()) return;
    const bridge = getDesktopBridge();
    const [statuses, gStatus, folderRes] = await Promise.all([
      fetchAllAiDesktopStatuses(),
      fetchGoogleDesktopStatus(),
      bridge?.pcGetFolder ? bridge.pcGetFolder().catch(() => null) : Promise.resolve(null),
    ]);
    if (statuses) {
      setAiDesktopStatuses(statuses);
    }
    if (gStatus) {
      setGoogleAccount((prev) => ({
        signedIn: Boolean(gStatus.signedIn),
        email: sanitizeAccountLabel(gStatus.email) || (gStatus.signedIn ? prev.email : ''),
        displayName: prev.displayName,
        source: gStatus.signedIn ? 'desktop_session' : prev.email ? 'manual' : 'none',
        sharedSessionActive: Boolean(gStatus.sharedSessionActive),
        updatedAt: new Date().toISOString(),
      }));
    }
    if (folderRes && typeof folderRes.folder === 'string') {
      setPcWorkspaceDir(folderRes.folder);
    }
  }, []);

  useEffect(() => {
    if (!isDesktopApp()) return;
    void refreshAiDesktopStatuses();
    const bridge = getDesktopBridge();
    const unsubGoogle = bridge?.onGoogleStatusChanged?.((gStatus) => {
      setGoogleAccount((prev) => ({
        signedIn: Boolean(gStatus.signedIn),
        email: sanitizeAccountLabel(gStatus.email) || (gStatus.signedIn ? prev.email : ''),
        displayName: prev.displayName,
        source: gStatus.signedIn ? 'desktop_session' : 'none',
        sharedSessionActive: Boolean(gStatus.sharedSessionActive),
        updatedAt: new Date().toISOString(),
      }));
      void refreshAiDesktopStatuses();
    });
    const unsubDeepSeek = bridge?.onDeepSeekStatusChanged?.(() => {
      void refreshAiDesktopStatuses();
    });
    const unsubAiChat = subscribeAiChatVisited((payload) => {
      setAiChatHistory((prev) =>
        upsertAiChatHistory(prev, {
          providerId: payload.providerId,
          url: payload.url,
          title: payload.title,
          source: 'desktop',
          updatedAt: payload.updatedAt,
          preserveCustomTitle: true,
        })
      );
    });
    return () => {
      unsubGoogle?.();
      unsubDeepSeek?.();
      unsubAiChat();
    };
  }, [refreshAiDesktopStatuses]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_AI_CHAT_HISTORY, JSON.stringify(aiChatHistory));
    } catch {
      // ignore storage quota errors
    }
  }, [aiChatHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_AIS, JSON.stringify(customAis));
    } catch {
      // ignore storage quota errors
    }
  }, [customAis]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_AI_CHATS, JSON.stringify(customAiChats));
    } catch {
      // ignore storage quota errors
    }
  }, [customAiChats]);

  const effectiveAiStatuses = useMemo(
    () => resolveEffectiveAiStatuses(aiManualAccounts, aiDesktopStatuses, googleAccount),
    [aiManualAccounts, aiDesktopStatuses, googleAccount]
  );

  const handleChangeAiManualAccount = useCallback(
    (providerId: AiProviderId, patch: { signedIn?: boolean; accountLabel?: string }) => {
      setAiManualAccounts((prev) => {
        const current = prev[providerId];
        const nextLabel =
          patch.accountLabel !== undefined
            ? sanitizeAccountLabel(patch.accountLabel)
            : current.accountLabel;
        const nextSignedIn =
          patch.signedIn !== undefined ? Boolean(patch.signedIn) : current.signedIn;
        return {
          ...prev,
          [providerId]: {
            ...current,
            signedIn: nextSignedIn,
            accountLabel: nextLabel,
            source: nextSignedIn || nextLabel ? 'manual' : 'none',
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    []
  );

  const handleExecuteAiAction = async (
    action: ParsedAiAction
  ): Promise<AiActionExecutionResult> => {
    const p = action.payload;
    const findMatchingTask = (query: string) => {
      const needle = query.trim().toLowerCase();
      if (!needle) return null;
      return (
        items.find(
          (i) =>
            i.subject.toLowerCase().includes(needle) ||
            i.description.toLowerCase().includes(needle)
        ) ?? null
      );
    };

    switch (action.type) {
      case 'add_task': {
        const count = p.count ?? 1;
        const newItem: HomeworkItem = {
          id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dueDate: p.dueDate ?? todayIso,
          subject: p.subject || 'Без предмета',
          description: p.title || 'Новое задание',
          status: 'В работе',
          category: p.category ?? 'homework',
          totalCount: count,
          completedCount: 0,
          inProgressCount: count,
          notDoneCount: 0,
          priority: p.priority ?? 'Средний',
          subtasks: [],
          updatedAt: new Date().toISOString(),
        };
        handleSaveTask(newItem);
        return {
          ok: true,
          message: `Добавлено: ${newItem.subject} — ${newItem.description}.`,
        };
      }
      case 'complete_task': {
        const match = findMatchingTask(p.match || '');
        if (!match) {
          return {
            ok: false,
            message: `Не найдено задание по запросу «${p.match || ''}».`,
          };
        }
        const nextStatus = p.status ?? 'Сдано';
        handleChangeTaskStatus(match.id, nextStatus);
        return {
          ok: true,
          message: `Обновлён статус задачи «${match.subject}: ${match.description}» → «${nextStatus}».`,
        };
      }
      case 'set_grade': {
        const match = findMatchingTask(p.match || '');
        if (!match) {
          return {
            ok: false,
            message: `Не найдено задание по запросу «${p.match || ''}».`,
          };
        }
        handleChangeTaskGrade(match.id, p.grade ?? null);
        return {
          ok: true,
          message: `Оценка для «${match.subject}: ${match.description}» → ${p.grade ?? 'снята'}.`,
        };
      }
      case 'add_note': {
        const subject = (p.subject || 'Конспект').trim();
        const noteText = (p.note || '').trim();
        const id = makeLectureId(todayIso, subject);
        const existing = lecturesById[id];
        const matchedLesson = todaySchedule.lessons.find(
          (l) => l.subject.toLowerCase() === subject.toLowerCase()
        );
        const nowIso = new Date().toISOString();
        const nextRecord: LectureRecord = existing
          ? {
              ...existing,
              notes: existing.notes ? `${existing.notes}\n\n${noteText}` : noteText,
              updatedAt: nowIso,
            }
          : {
              id,
              dateIso: todayIso,
              lessonId: matchedLesson?.id ?? `ai-lesson-${Date.now()}`,
              pairNumber: matchedLesson?.lessonNumber ?? 1,
              startTime: matchedLesson?.startTime ?? '09:00',
              endTime: matchedLesson?.endTime ?? '10:30',
              subject,
              notes: noteText,
              attachments: [],
              createdAt: nowIso,
              updatedAt: nowIso,
            };
        try {
          await saveLectureRecord(nextRecord);
        } catch {
          // still update local UI state
        }
        setLecturesById((prev) => ({ ...prev, [nextRecord.id]: nextRecord }));
        return {
          ok: true,
          message: existing
            ? `Заметка добавлена в конспект «${subject}» (${todayIso}).`
            : `Создан конспект «${subject}» (${todayIso}).`,
        };
      }
      case 'navigate': {
        if (!p.tab) return { ok: false, message: 'Вкладка не указана.' };
        setActiveLectureId(null);
        setActiveTab(p.tab);
        return { ok: true, message: `Открыта вкладка «${p.tab}».` };
      }
      case 'pc_copy_clipboard': {
        const text = p.text || '';
        const bridge = getDesktopBridge();
        if (bridge?.pcCopyClipboard) {
          await bridge.pcCopyClipboard(text);
          emitActionToast({ message: `Скопировано в буфер (${text.length} симв.)` });
          return { ok: true, message: `Скопировано в буфер обмена (${text.length} симв.).` };
        }
        try {
          await navigator.clipboard.writeText(text);
          emitActionToast({ message: `Скопировано в буфер (${text.length} симв.)` });
          return { ok: true, message: `Скопировано в буфер обмена (${text.length} симв.).` };
        } catch {
          return { ok: false, message: 'Браузер заблокировал запись в буфер обмена.' };
        }
      }
      case 'pc_list_files': {
        const bridge = getDesktopBridge();
        if (!bridge?.pcListFiles) {
          return { ok: false, message: 'Чтение папок ПК доступно только в приложении Windows (.exe).' };
        }
        const res = await bridge.pcListFiles(p.relativePath || '.');
        if (!res?.ok) {
          return { ok: false, message: res?.error || 'Не удалось прочитать папку.' };
        }
        const list = (res.items || [])
          .map((item) => `${item.isDirectory ? '[Папка] ' : ''}${item.name}`)
          .join('\n');
        return {
          ok: true,
          message: `Найдено элементов: ${(res.items || []).length}`,
          data: list || '(папка пуста)',
        };
      }
      case 'pc_read_file': {
        const bridge = getDesktopBridge();
        if (!bridge?.pcReadFile || !p.relativePath) {
          return { ok: false, message: 'Чтение файлов ПК доступно только в приложении Windows (.exe).' };
        }
        const res = await bridge.pcReadFile(p.relativePath);
        if (!res?.ok) {
          return { ok: false, message: res?.error || 'Не удалось прочитать файл.' };
        }
        return {
          ok: true,
          message: `Прочитан файл: ${res.relativePath || p.relativePath}`,
          data: res.content || '',
        };
      }
      case 'pc_write_file': {
        const bridge = getDesktopBridge();
        if (!bridge?.pcWriteFile || !p.relativePath) {
          return { ok: false, message: 'Запись файлов ПК доступна только в приложении Windows (.exe).' };
        }
        const res = await bridge.pcWriteFile(p.relativePath, p.content || '');
        if (!res?.ok) {
          return { ok: false, message: res?.error || 'Не удалось записать файл.' };
        }
        const savedRelPath = res.relativePath || p.relativePath;
        emitActionToast({
          message: `Файл сохранён: ${savedRelPath}`,
          folderPath: extractParentFolder(savedRelPath),
          openLabel: 'Открыть',
        });
        return {
          ok: true,
          message: `Файл сохранён в рабочей папке: ${savedRelPath}`,
        };
      }
      case 'pc_open_path': {
        const bridge = getDesktopBridge();
        if (!bridge?.pcOpenPath || !p.relativePath) {
          return { ok: false, message: 'Открытие файлов ПК доступно только в приложении Windows (.exe).' };
        }
        const res = await bridge.pcOpenPath(p.relativePath);
        if (!res?.ok) {
          return { ok: false, message: res?.error || 'Не удалось открыть файл или папку.' };
        }
        return { ok: true, message: `Открыто: ${p.relativePath}` };
      }
      default:
        return { ok: false, message: 'Неизвестная команда.' };
    }
  };

  const handleSelectAiProvider = (provider: AiProviderId) => {
    setSelectedAiProvider(provider);
    try {
      localStorage.setItem(STORAGE_KEY_AI_PROVIDER, provider);
    } catch {
      // ignore
    }
    const meta = getAiProvider(provider);
    setActiveCustomAiId(null);
    if (isDesktopApp()) {
      logSessionEvent('nav', 'overlay', `Открытие отдельного окна ${meta.name}`);
      void openAiDesktopWindow(provider);
      return;
    }
    setDeepSeekOpen(false);
    setAiOverlayOpen(true);
    logSessionEvent('nav', 'overlay', `Открытие панели ${meta.name}`);
  };

  const handleToggleSelectedAiProvider = () => {
    const provider = selectedAiProvider;
    const meta = getAiProvider(provider);
    setActiveCustomAiId(null);
    if (isDesktopApp()) {
      void toggleAiDesktopWindow(provider).then((res) => {
        logSessionEvent(
          'nav',
          'overlay',
          res.visible
            ? `Показ отдельного окна ${meta.name}`
            : `Скрытие отдельного окна ${meta.name}`
        );
        void refreshAiDesktopStatuses();
      });
      return;
    }
    setDeepSeekOpen(false);
    setAiOverlayOpen((prev) => {
      const next = !prev;
      logSessionEvent('nav', 'overlay', next ? `Открытие панели ${meta.name}` : `Скрытие панели ${meta.name}`);
      return next;
    });
  };

  const handleOpenAiChat = useCallback((chat: AiChatHistoryItem) => {
    setSelectedAiProvider(chat.providerId);
    try {
      localStorage.setItem(STORAGE_KEY_AI_PROVIDER, chat.providerId);
    } catch {
      // ignore
    }
    setAiChatHistory((prev) =>
      upsertAiChatHistory(prev, {
        providerId: chat.providerId,
        url: chat.url,
        title: chat.title,
        source: chat.source,
        updatedAt: new Date().toISOString(),
        preserveCustomTitle: true,
      })
    );
    if (isDesktopApp()) {
      void openAiDesktopWindow(chat.providerId, chat.url);
    }
  }, []);

  const handleAddAiChat = useCallback(
    (input: { providerId: AiProviderId; url: string; title: string }) => {
      setAiChatHistory((prev) =>
        upsertAiChatHistory(prev, {
          providerId: input.providerId,
          url: input.url,
          title: input.title,
          source: 'manual',
          updatedAt: new Date().toISOString(),
        })
      );
    },
    []
  );

  const handleTogglePinAiChat = useCallback((id: string) => {
    setAiChatHistory((prev) => togglePinAiChat(prev, id));
  }, []);

  const handleRenameAiChat = useCallback(
    (id: string, title: string) => {
      const target = aiChatHistory.find((c) => c.id === id);
      setAiChatHistory((prev) => renameAiChat(prev, id, title));
      if (target && isDesktopApp()) {
        void syncRenameAiChatInProvider(target.providerId, target.url, title);
      }
    },
    [aiChatHistory]
  );

  const handleDeleteAiChat = useCallback((id: string) => {
    setAiChatHistory((prev) => removeAiChat(prev, id));
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-accent', accentPalette);
    const blueKeys = [
      '--color-blue-50',
      '--color-blue-100',
      '--color-blue-200',
      '--color-blue-300',
      '--color-blue-400',
      '--color-blue-500',
      '--color-blue-600',
      '--color-blue-700',
      '--color-blue-800',
      '--color-blue-900',
      '--color-blue-950',
    ];
    for (const k of blueKeys) {
      root.style.removeProperty(k);
    }
    if (accentPalette === 'custom') {
      const vars = generateAccentShadeVars(customAccentHex);
      for (const [k, v] of Object.entries(vars)) {
        root.style.setProperty(k, v);
      }
    }
    try {
      localStorage.setItem(STORAGE_KEY_ACCENT, accentPalette);
      localStorage.setItem(STORAGE_KEY_CUSTOM_ACCENT, customAccentHex);
    } catch {
      // ignore
    }
  }, [accentPalette, customAccentHex]);

  useLayoutEffect(() => {
    const clamped = clampUiScale(uiScale);
    const root = document.documentElement;
    // Scale ONLY typography/digits (--text-scale) while keeping root 1rem fixed so containers/buttons adapt
    root.style.fontSize = '100%';
    root.style.setProperty('--text-scale', String(clamped / 100));
    root.setAttribute('data-text-scaled', clamped !== 100 ? '1' : '0');
    try {
      localStorage.setItem(STORAGE_KEY_UI_SCALE, String(clamped));
    } catch {
      // ignore
    }
  }, [uiScale]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VISUAL_LAYOUT, JSON.stringify(visualLayoutByTab));
    } catch {
      // ignore
    }
  }, [visualLayoutByTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SIDEBAR_LAYOUT, JSON.stringify(sidebarLayout));
    } catch {
      // ignore
    }
  }, [sidebarLayout]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SMART_GUIDES, JSON.stringify(smartGuidesEnabled));
    } catch {
      // ignore
    }
  }, [smartGuidesEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_BLOCKS, JSON.stringify(customBlocks));
    } catch {
      // ignore
    }
  }, [customBlocks]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_NOTIFICATIONS,
        JSON.stringify(notificationSettings)
      );
    } catch {
      // ignore
    }
  }, [notificationSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PINNED_WIDGETS,
        JSON.stringify(pinnedWebWidgets)
      );
    } catch {
      // ignore
    }
  }, [pinnedWebWidgets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_HOMEWORK_CATEGORY, homeworkCategoryTab);
    } catch {
      // ignore
    }
  }, [homeworkCategoryTab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_EXPORT_MODE, JSON.stringify(exportModeEnabled));
    } catch {
      // ignore
    }
  }, [exportModeEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_COMMUTE_MINUTES,
        String(Math.min(COMMUTE_MINUTES_MAX, Math.max(0, commuteMinutes)))
      );
    } catch {
      // ignore
    }
  }, [commuteMinutes]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_COMMUTE_BY_CAMPUS,
        JSON.stringify(commuteByCampus)
      );
    } catch {
      // ignore
    }
  }, [commuteByCampus]);

  useEffect(() => {
    try {
      if (userLocation) {
        localStorage.setItem(STORAGE_KEY_USER_LOCATION, JSON.stringify(userLocation));
      } else {
        localStorage.removeItem(STORAGE_KEY_USER_LOCATION);
      }
    } catch {
      // ignore
    }
  }, [userLocation]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TRANSIT_STOPS, JSON.stringify(transitStops));
    } catch {
      // ignore
    }
    setManualStopId((prev) =>
      prev && transitStops.some((s) => s.id === prev) ? prev : null
    );
  }, [transitStops]);

  const referenceDate = todayIso || DEFAULT_REFERENCE_DATE;

  const todaySchedule = useMemo(
    () => getEffectiveDaySchedule(todayIso, weekSchedule, overrides, weekMeta),
    [todayIso, weekSchedule, overrides, weekMeta]
  );

  const commuteConfig = useMemo<CommuteConfig>(
    () => ({
      defaultMinutes: commuteMinutes,
      byCampus: commuteByCampus,
    }),
    [commuteMinutes, commuteByCampus]
  );

  const liveStatus = useMemo(
    () => getLiveScheduleStatus(todaySchedule.lessons, now, commuteConfig),
    [todaySchedule.lessons, now, commuteConfig]
  );

  const firstInPersonLesson = useMemo(() => {
    const todayInPerson = todaySchedule.lessons.find(
      (l) => l.buildingCode !== 'Д' && l.room !== 'Д'
    );
    if (todayInPerson) {
      return {
        lessonNumber: todayInPerson.lessonNumber,
        subject: todayInPerson.subject,
        startTime: todayInPerson.startTime,
        buildingCode: todayInPerson.buildingCode,
        campus: todayInPerson.campus,
        dayLabel: 'Сегодня',
      };
    }
    const tomorrowIso = addDaysToIsoDate(todayIso, 1);
    const tomorrowSched = getEffectiveDaySchedule(
      tomorrowIso,
      weekSchedule,
      overrides,
      weekMeta
    );
    const tomorrowInPerson = tomorrowSched.lessons.find(
      (l) => l.buildingCode !== 'Д' && l.room !== 'Д'
    );
    if (tomorrowInPerson) {
      return {
        lessonNumber: tomorrowInPerson.lessonNumber,
        subject: tomorrowInPerson.subject,
        startTime: tomorrowInPerson.startTime,
        buildingCode: tomorrowInPerson.buildingCode,
        campus: tomorrowInPerson.campus,
        dayLabel: 'Завтра',
      };
    }
    return null;
  }, [todaySchedule.lessons, todayIso, weekSchedule, overrides, weekMeta]);

  const activeStopInfo = useMemo(
    () =>
      resolveActiveStop({
        stops: transitStops,
        manualStopId,
        liveCoords: liveGpsCoords,
        departureCountdownSeconds: liveStatus.departureCountdownSeconds,
      }),
    [transitStops, manualStopId, liveGpsCoords, liveStatus.departureCountdownSeconds]
  );

  const activeCampusCodeForTransit =
    liveStatus.appliedCampusCode ?? firstInPersonLesson?.buildingCode ?? null;

  const refreshTransitArrivals = useCallback(async () => {
    if (transitStops.length === 0) return;
    setIsRefreshingTransit(true);
    try {
      const targetStops = transitStops.slice(0, 4);
      const results = await Promise.all(
        targetStops.map((stop) =>
          fetchStopSnapshotFast(stop, activeCampusCodeForTransit).catch(() => null)
        )
      );

      const nextSnapshots: Record<string, StopArrivalsSnapshot> = {};
      const discoveredBusesByStopId: Record<string, string[]> = {};
      for (const snap of results) {
        if (!snap || !snap.stopId) continue;
        nextSnapshots[snap.stopId] = snap;
        if (snap.availableBuses.length > 0) {
          discoveredBusesByStopId[snap.stopId] = snap.availableBuses;
        }
      }

      if (Object.keys(nextSnapshots).length > 0) {
        setStopArrivalsById((prev) => ({ ...prev, ...nextSnapshots }));
      }
      if (Object.keys(discoveredBusesByStopId).length > 0) {
        setTransitStops((prev) => {
          let changed = false;
          const updated = prev.map((stop) => {
            const found = discoveredBusesByStopId[stop.id];
            if (!found || found.length === 0) return stop;
            const merged = Array.from(
              new Set([...(stop.availableBuses ?? []), ...found])
            );
            if (merged.length === (stop.availableBuses ?? []).length) return stop;
            changed = true;
            return { ...stop, availableBuses: merged };
          });
          return changed ? updated : prev;
        });
      }
    } catch {
      // Keep previous cached arrivals if offline
    } finally {
      setIsRefreshingTransit(false);
    }
  }, [transitStops, activeCampusCodeForTransit]);

  const stopIdentitySignature = useMemo(
    () => transitStops.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join('|'),
    [transitStops]
  );

  useEffect(() => {
    if (!stopIdentitySignature) return;
    if (!liveStatus.isDepartureWindowActive && activeTab !== 'settings') return;
    void refreshTransitArrivals();
  }, [
    stopIdentitySignature,
    activeCampusCodeForTransit,
    liveStatus.isDepartureWindowActive,
    activeTab,
    refreshTransitArrivals,
  ]);

  useEffect(() => {
    if (!liveStatus.isDepartureWindowActive || transitStops.length === 0) return;
    const interval = window.setInterval(() => {
      void refreshTransitArrivals();
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [liveStatus.isDepartureWindowActive, transitStops.length, refreshTransitArrivals]);

  // Passive GPS tracking for automatic next-stop switching (only if user already granted permission)
  useEffect(() => {
    if (!liveStatus.isDepartureWindowActive || transitStops.length <= 1) {
      setLiveGpsCoords(null);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    let watchId: number | null = null;
    let cancelled = false;

    const startWatchIfAlreadyGranted = async () => {
      try {
        if (!navigator.permissions?.query) return;
        const perm = await navigator.permissions.query({
          name: 'geolocation' as PermissionName,
        });
        if (cancelled || perm.state !== 'granted') return;
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            setLiveGpsCoords({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
          },
          () => {
            // Silently fall back to time-based switch
          },
          {
            enableHighAccuracy: true,
            maximumAge: 15_000,
            timeout: 10_000,
          }
        );
      } catch {
        // Permissions API unsupported; fall back to time-based switch
      }
    };

    void startWatchIfAlreadyGranted();

    return () => {
      cancelled = true;
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [liveStatus.isDepartureWindowActive, transitStops.length]);

  const handleCycleActiveStop = useCallback(() => {
    if (transitStops.length <= 1) return;
    setManualStopId((prev) => {
      if (prev === null) {
        const currentIdx = activeStopInfo?.index ?? 0;
        const nextIdx = (currentIdx + 1) % transitStops.length;
        return transitStops[nextIdx]?.id ?? null;
      }
      const idx = transitStops.findIndex((s) => s.id === prev);
      if (idx === -1 || idx + 1 >= transitStops.length) {
        return null;
      }
      return transitStops[idx + 1]?.id ?? null;
    });
  }, [transitStops, activeStopInfo]);

  const stats = useMemo(() => computeDashboardStats(items), [items]);
  const absenceStats = useMemo(() => computeAbsenceStats(attendance), [attendance]);

  const lessonWidgetData = useMemo(
    () => buildCurrentLessonWidgetData(todaySchedule.lessons, now, groupName, commuteConfig),
    [todaySchedule.lessons, now, groupName, commuteConfig]
  );

  const tasksWidgetData = useMemo(
    () => buildPendingTasksWidgetData(items, referenceDate, now),
    [items, referenceDate, now]
  );

  const lastSyncedWidgetsRef = useRef<string>('');
  useEffect(() => {
    const serialized = JSON.stringify([lessonWidgetData, tasksWidgetData, isDarkActive]);
    if (serialized === lastSyncedWidgetsRef.current) return;
    lastSyncedWidgetsRef.current = serialized;
    syncWidgetsToAndroid(lessonWidgetData, tasksWidgetData);
    if (isDesktopApp()) {
      syncDesktopWidgetPayload({
        lessonWidget: lessonWidgetData,
        tasksWidget: tasksWidgetData,
        darkMode: isDarkActive,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [lessonWidgetData, tasksWidgetData, isDarkActive]);

  useEffect(() => {
    if (!isDesktopApp()) return;
    return subscribeMainAppNavigateTab((tab) => {
      if (
        tab === 'today' ||
        tab === 'todayTasks' ||
        tab === 'schedule' ||
        tab === 'lectures' ||
        tab === 'homework' ||
        tab === 'settings'
      ) {
        setActiveLectureId(null);
        setActiveTab(tab);
        if (tab !== 'homework') {
          setSubjectJumpFilter(null);
        }
      }
    });
  }, []);

  const refreshNotificationPermissionState = useCallback(():
    | NotificationPermission
    | 'unsupported' => {
    const bridge = getAndroidBridge();
    if (bridge?.hasNotificationPermission) {
      const next: NotificationPermission = bridge.hasNotificationPermission()
        ? 'granted'
        : 'default';
      setNotificationPermission(next);
      return next;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    const next = window.Notification.permission;
    setNotificationPermission(next);
    return next;
  }, []);

  useEffect(() => {
    const onPermSync = () => {
      refreshNotificationPermissionState();
    };
    window.addEventListener('android-notification-permission', onPermSync);
    window.addEventListener('focus', onPermSync);
    document.addEventListener('visibilitychange', onPermSync);
    return () => {
      window.removeEventListener('android-notification-permission', onPermSync);
      window.removeEventListener('focus', onPermSync);
      document.removeEventListener('visibilitychange', onPermSync);
    };
  }, [refreshNotificationPermissionState]);

  const deliverPhoneLessonNotification = useCallback(
    async (
      payload: LessonNotificationPayload,
      isTest: boolean,
      tagKey?: string
    ): Promise<{ ok: boolean; transport: string; message: string }> => {
      const bridge = getAndroidBridge();
      if (bridge && (bridge.showRichLessonNotification || bridge.showLessonNotification)) {
        const hasPerm = bridge.hasNotificationPermission ? bridge.hasNotificationPermission() : true;
        if (!hasPerm) {
          bridge.requestNotificationPermission?.();
          logSessionEvent(
            'action',
            'notification',
            `${isTest ? '[TEST] ' : ''}Запрошено разрешение POST_NOTIFICATIONS в Android`,
            { overlayTitle: payload.overlayTitle, overlayBody: payload.overlayBody }
          );
          return {
            ok: false,
            transport: 'android_permission_needed',
            message: 'Разрешите уведомления в появившемся окне Android и нажмите проверку ещё раз.',
          };
        }

        try {
          const nid = isTest ? 9901 : Math.floor((Date.now() / 1000) % 9000) + 100;
          if (bridge.showRichLessonNotification) {
            bridge.showRichLessonNotification(
              payload.overlayTitle,
              payload.overlayBody,
              payload.fullTitle,
              payload.fullBody,
              nid
            );
          } else {
            bridge.showLessonNotification?.(
              payload.overlayTitle,
              `${payload.overlayBody}\n${payload.fullBody}`,
              nid
            );
          }
          logSessionEvent(
            'action',
            'notification',
            `${isTest ? '[TEST] ' : ''}Отправлено системное уведомление (Android): ${payload.overlayTitle}`,
            {
              transport: 'android_bridge',
              overlayTitle: payload.overlayTitle,
              overlayBody: payload.overlayBody,
              fullTitle: payload.fullTitle,
              fullBody: payload.fullBody,
            }
          );
          return {
            ok: true,
            transport: 'android_bridge',
            message: 'Системное уведомление отправлено на телефон.',
          };
        } catch (err) {
          logSessionEvent('error', 'notification', 'Ошибка отправки уведомления через AndroidBridge', {
            error: err,
          });
        }
      }

      if (typeof window === 'undefined' || !('Notification' in window)) {
        logSessionEvent(
          'error',
          'notification',
          `${isTest ? '[TEST] ' : ''}Notification API не поддерживается в этом браузере`,
          { userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '' }
        );
        return {
          ok: false,
          transport: 'unsupported',
          message:
            'Этот браузер не поддерживает системные уведомления. Установите приложение на экран телефона (PWA) или используйте APK.',
        };
      }

      let perm = window.Notification.permission;
      if (perm === 'default' && isTest) {
        try {
          perm = await window.Notification.requestPermission();
          setNotificationPermission(perm);
        } catch {
          // ignore
        }
      }

      if (perm !== 'granted') {
        logSessionEvent(
          'action',
          'notification',
          `${isTest ? '[TEST] ' : ''}Системное уведомление не отправлено: permission=${perm}`,
          { permission: perm, overlayTitle: payload.overlayTitle }
        );
        return {
          ok: false,
          transport: `permission_${perm}`,
          message:
            perm === 'denied'
              ? 'Уведомления заблокированы в настройках браузера/телефона для этого сайта.'
              : 'Сначала нажмите «Разрешить уведомления на телефоне».',
        };
      }

      const tag = tagKey || (isTest ? `lesson-test-${Date.now()}` : 'lesson-start');
      if ('serviceWorker' in navigator) {
        try {
          const existingReg = await navigator.serviceWorker.getRegistration();
          const swReg = existingReg ?? (await Promise.race([
            navigator.serviceWorker.ready,
            new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
          ]));
          if (swReg && typeof swReg.showNotification === 'function') {
            await swReg.showNotification(payload.webTitle, {
              body: payload.webBody,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              tag,
              data: { tab: 'today', url: '/?tab=today' },
            });
            logSessionEvent(
              'action',
              'notification',
              `${isTest ? '[TEST] ' : ''}Отправлено на телефон (ServiceWorker): ${payload.webTitle}`,
              {
                transport: 'service_worker',
                webTitle: payload.webTitle,
                webBody: payload.webBody,
                overlayTitle: payload.overlayTitle,
                overlayBody: payload.overlayBody,
              }
            );
            return {
              ok: true,
              transport: 'service_worker',
              message: 'Уведомление отправлено в шторку телефона.',
            };
          }
        } catch (err) {
          logSessionEvent(
            'console',
            'notification',
            'ServiceWorker showNotification fallback to Notification()',
            { error: err }
          );
        }
      }

      try {
        new window.Notification(payload.webTitle, {
          body: payload.webBody,
          icon: '/pwa-192x192.png',
          tag,
        });
        logSessionEvent(
          'action',
          'notification',
          `${isTest ? '[TEST] ' : ''}Отправлено системное уведомление (Web Notification): ${payload.webTitle}`,
          {
            transport: 'web_notification',
            webTitle: payload.webTitle,
            webBody: payload.webBody,
          }
        );
        return {
          ok: true,
          transport: 'web_notification',
          message: 'Системное уведомление отправлено на устройство.',
        };
      } catch (err) {
        logSessionEvent('error', 'notification', 'Ошибка window.Notification()', { error: err });
        return {
          ok: false,
          transport: 'web_notification_error',
          message: 'Браузер ограничил прямой показ уведомления. Установите приложение как PWA.',
        };
      }
    },
    []
  );

  // Sync upcoming exact lesson start alarms into Android AlarmManager (works even when closed)
  const lastScheduledAlarmsRef = useRef<string>('');
  useEffect(() => {
    const bridge = getAndroidBridge();
    if (!bridge?.scheduleLessonAlarms) return;
    const alarms = buildUpcomingLessonAlarms(
      todayIso,
      weekSchedule,
      overrides,
      now,
      notificationSettings,
      3,
      institutionProfile.unitSingular,
      weekMeta
    );
    const sig = JSON.stringify(alarms);
    if (sig === lastScheduledAlarmsRef.current) return;
    lastScheduledAlarmsRef.current = sig;
    try {
      bridge.scheduleLessonAlarms(sig);
      logSessionEvent('action', 'notification', `Синхронизировано Android-будильников пар: ${alarms.length}`, {
        enabled: notificationSettings.enabled,
        nextAlarm: alarms[0] ? `${alarms[0].dateIso} ${alarms[0].startTime} (${alarms[0].overlayTitle})` : null,
      });
    } catch (err) {
      logSessionEvent('error', 'notification', 'Ошибка scheduleLessonAlarms', { error: err });
    }
  }, [todayIso, weekSchedule, overrides, weekMeta, now, notificationSettings, institutionProfile.unitSingular]);

  // Trigger phone notification strictly AT lesson start time (0..59s window)
  useEffect(() => {
    if (!notificationSettings.enabled) return;

    const alert = findLessonStartNotification(
      todaySchedule.lessons,
      todayIso,
      now,
      notificationSettings,
      sentNotificationKeysRef.current,
      institutionProfile.unitSingular
    );
    if (!alert) return;

    sentNotificationKeysRef.current.add(alert.dedupeKey);
    try {
      sessionStorage.setItem(
        STORAGE_KEY_SENT_NOTIFS,
        JSON.stringify(Array.from(sentNotificationKeysRef.current).slice(-60))
      );
    } catch {
      // ignore
    }

    logSessionEvent(
      'action',
      'notification',
      `Сработал триггер начала пары: ${institutionProfile.unitSingular} ${alert.lesson.lessonNumber} (для меня ${alert.lesson.studentOrder}-я) · ${alert.lesson.subject}`,
      {
        startTime: alert.lesson.startTime,
        elapsedSeconds: alert.elapsedSeconds,
        dedupeKey: alert.dedupeKey,
      }
    );

    void deliverPhoneLessonNotification(alert.payload, false, alert.dedupeKey);
  }, [
    todaySchedule.lessons,
    todayIso,
    now,
    notificationSettings,
    institutionProfile.unitSingular,
    deliverPhoneLessonNotification,
  ]);

  const formattedLectures = useMemo(
    () => sortAndNumberLectures(Object.values(lecturesById)),
    [lecturesById]
  );

  const sameDayLectureNumberMap = useMemo(() => {
    const map: Record<string, number | null> = {};
    for (const item of formattedLectures) {
      map[item.lecture.id] = item.sameDayNumber;
    }
    return map;
  }, [formattedLectures]);

  const urgencyRanks = useMemo(
    () => computeUrgencyRanks(items, referenceDate),
    [items, referenceDate]
  );

  const homeworkOnlyItems = useMemo(
    () => items.filter((item) => getTaskCategory(item) === 'homework'),
    [items]
  );

  const debtOnlyItems = useMemo(
    () => items.filter((item) => getTaskCategory(item) === 'debt'),
    [items]
  );

  const activityOnlyItems = useMemo(
    () => items.filter((item) => getTaskCategory(item) === 'activity'),
    [items]
  );

  const activeHomeworkCount = useMemo(
    () =>
      homeworkOnlyItems.filter(
        (i) => i.status === 'В работе' || i.status === 'Не сделано'
      ).length,
    [homeworkOnlyItems]
  );

  const activeDebtCount = useMemo(
    () =>
      debtOnlyItems.filter(
        (i) => i.status === 'В работе' || i.status === 'Не сделано'
      ).length,
    [debtOnlyItems]
  );

  const activeActivityCount = useMemo(
    () =>
      activityOnlyItems.filter(
        (i) => i.status === 'В работе' || i.status === 'Не сделано'
      ).length,
    [activityOnlyItems]
  );

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const s = item.subject.trim();
      if (s && s !== 'Без предмета') set.add(s);
    }
    for (const dayLessons of Object.values(weekSchedule)) {
      for (const lesson of dayLessons) {
        const s = lesson.subject.trim();
        if (s) set.add(s);
      }
    }
    for (const ovr of Object.values(overrides)) {
      for (const lesson of ovr.lessons) {
        const s = lesson.subject.trim();
        if (s) set.add(s);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [items, weekSchedule, overrides]);

  const currentCategoryItems = useMemo(
    () =>
      homeworkCategoryTab === 'homework'
        ? homeworkOnlyItems
        : homeworkCategoryTab === 'debt'
          ? debtOnlyItems
          : activityOnlyItems,
    [homeworkCategoryTab, homeworkOnlyItems, debtOnlyItems, activityOnlyItems]
  );

  const categoryStats = useMemo(
    () => computeDashboardStats(currentCategoryItems),
    [currentCategoryItems]
  );

  const categoryGradeStats = useMemo(
    () => computeGradeStats(currentCategoryItems),
    [currentCategoryItems]
  );

  function matchesStatusFilter(item: HomeworkItem, filter: StatusFilter): boolean {
    if (filter === 'Все') return true;
    const counts = getWorkCounts(item);
    if (filter === 'В работе') {
      return item.status === 'В работе' || counts.inProgress > 0;
    }
    if (filter === 'Не сделано') {
      return item.status === 'Не сделано' || counts.notDone > 0;
    }
    return item.status === filter;
  }

  const sortedAndFilteredHomework = useMemo(() => {
    const sorted = sortHomeworkItems(currentCategoryItems, sortMode, referenceDate);
    const q = searchQuery.trim().toLowerCase();
    const jumpToken = subjectJumpFilter
      ? subjectJumpFilter.toLowerCase().split(/[\s/(]+/)[0]
      : '';

    return sorted.filter((item) => {
      if (!matchesStatusFilter(item, statusFilter)) {
        return false;
      }
      if (subjectJumpFilter) {
        const itemLower = item.subject.toLowerCase();
        const itemToken = itemLower.split(/[\s/(]+/)[0];
        const matchesJump =
          itemLower === subjectJumpFilter.toLowerCase() ||
          (jumpToken.length >= 3 && itemLower.includes(jumpToken)) ||
          (itemToken.length >= 3 && subjectJumpFilter.toLowerCase().includes(itemToken));
        if (!matchesJump) return false;
      }
      if (!q) return true;
      return (
        item.subject.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.notes?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [currentCategoryItems, sortMode, referenceDate, statusFilter, searchQuery, subjectJumpFilter]);

  const nextDeadlineItem = useMemo(() => {
    const active = sortHomeworkItems(
      currentCategoryItems.filter(
        (i) =>
          (i.status === 'В работе' || i.status === 'Не сделано') &&
          i.dueDate !== null
      ),
      'dueDate',
      referenceDate
    );
    return active[0] ?? null;
  }, [currentCategoryItems, referenceDate]);

  function handleToggleAttendance(
    dateIso: string,
    lessonId: string,
    field: 'absent' | 'certificate'
  ) {
    const key = `${dateIso}::${lessonId}`;
    const current = attendance[key] ?? { absent: false, certificate: false };
    const nextVal = !current[field];
    logSessionEvent('action', 'attendance', `Отметка "${field}": ${nextVal ? 'да' : 'нет'}`, {
      dateIso,
      lessonId,
    });
    setAttendance((prev) => {
      const prevCur = prev[key] ?? { absent: false, certificate: false };
      return {
        ...prev,
        [key]: {
          ...prevCur,
          [field]: !prevCur[field],
        },
      };
    });
  }

  function handleOpenLectureForLesson(dateIso: string, lesson: NumberedLesson) {
    const lectureId = makeLectureId(dateIso, lesson.id);
    const tab: OpenLectureTab = {
      lectureId,
      dateIso,
      lessonId: lesson.id,
      pairNumber: lesson.lessonNumber,
      startTime: lesson.startTime,
      endTime: lesson.endTime,
      subject: lesson.subject,
      teacher: lesson.teacher,
    };

    setOpenLectureTabs((prev) =>
      prev.some((t) => t.lectureId === lectureId) ? prev : [...prev, tab]
    );
    setLecturesById((prev) => {
      if (prev[lectureId]) return prev;
      const nowIso = new Date().toISOString();
      return {
        ...prev,
        [lectureId]: {
          id: lectureId,
          dateIso,
          lessonId: lesson.id,
          pairNumber: lesson.lessonNumber,
          startTime: lesson.startTime,
          endTime: lesson.endTime,
          subject: lesson.subject,
          teacher: lesson.teacher,
          notes: '',
          attachments: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      };
    });
    setActiveLectureId(lectureId);
    logSessionEvent('nav', 'lecture', `Открыта лекция: ${lesson.subject} (${dateIso})`, {
      lectureId,
      pairNumber: lesson.lessonNumber,
    });
  }

  function handleOpenSavedLecture(lecture: LectureRecord) {
    const tab: OpenLectureTab = {
      lectureId: lecture.id,
      dateIso: lecture.dateIso,
      lessonId: lecture.lessonId,
      pairNumber: lecture.pairNumber,
      startTime: lecture.startTime,
      endTime: lecture.endTime,
      subject: lecture.subject,
      teacher: lecture.teacher,
    };
    setOpenLectureTabs((prev) =>
      prev.some((t) => t.lectureId === lecture.id) ? prev : [...prev, tab]
    );
    setActiveLectureId(lecture.id);
  }

  function handleCloseLectureTab(lectureId: string) {
    setOpenLectureTabs((prev) => {
      const idx = prev.findIndex((t) => t.lectureId === lectureId);
      const next = prev.filter((t) => t.lectureId !== lectureId);
      if (activeLectureId === lectureId) {
        const fallbackTab = next[idx] ?? next[idx - 1] ?? null;
        setActiveLectureId(fallbackTab ? fallbackTab.lectureId : null);
      }
      return next;
    });
  }

  function handleUpdateLectureNotes(lectureId: string, notes: string) {
    setLecturesById((prev) => {
      const existing = prev[lectureId];
      if (!existing) return prev;
      const updated: LectureRecord = {
        ...existing,
        notes,
        updatedAt: new Date().toISOString(),
      };
      if (hasLectureContent(updated)) {
        void saveLectureRecord(updated);
      } else {
        void deleteLectureRecord(lectureId);
      }
      return { ...prev, [lectureId]: updated };
    });
  }

  async function handleAddLectureFiles(
    tab: OpenLectureTab,
    files: File[],
    forcedKind?: LectureAttachmentKind
  ) {
    const newMetas: LectureAttachmentMeta[] = [];

    for (const file of files) {
      const kind = forcedKind ?? classifyAttachmentKind(file.name, file.type);
      const attId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      let textPreview: string | undefined;

      if (
        kind === 'text' &&
        (file.type.startsWith('text/') ||
          /\.(txt|md|csv|json|log)$/i.test(file.name)) &&
        file.size <= 256 * 1024
      ) {
        try {
          textPreview = (await file.text()).slice(0, 8000);
        } catch {
          textPreview = undefined;
        }
      }

      await saveAttachmentBlob(attId, tab.lectureId, file);

      newMetas.push({
        id: attId,
        lectureId: tab.lectureId,
        kind,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        createdAt: new Date().toISOString(),
        textPreview,
      });
    }

    setLecturesById((prev) => {
      const nowIso = new Date().toISOString();
      const base: LectureRecord = prev[tab.lectureId] ?? {
        id: tab.lectureId,
        dateIso: tab.dateIso,
        lessonId: tab.lessonId,
        pairNumber: tab.pairNumber,
        startTime: tab.startTime,
        endTime: tab.endTime,
        subject: tab.subject,
        teacher: tab.teacher,
        notes: '',
        attachments: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const updated: LectureRecord = {
        ...base,
        attachments: [...base.attachments, ...newMetas],
        updatedAt: nowIso,
      };
      void saveLectureRecord(updated);
      return { ...prev, [tab.lectureId]: updated };
    });
  }

  async function handleDeleteLectureAttachment(
    lectureId: string,
    attachmentId: string
  ) {
    await deleteAttachmentBlob(attachmentId);
    setLecturesById((prev) => {
      const existing = prev[lectureId];
      if (!existing) return prev;
      const updated: LectureRecord = {
        ...existing,
        attachments: existing.attachments.filter((a) => a.id !== attachmentId),
        updatedAt: new Date().toISOString(),
      };
      if (hasLectureContent(updated)) {
        void saveLectureRecord(updated);
      } else {
        void deleteLectureRecord(lectureId);
      }
      return { ...prev, [lectureId]: updated };
    });
  }

  async function handleDeleteSavedLecture(lectureId: string) {
    await deleteLectureRecord(lectureId);
    setLecturesById((prev) => {
      const next = { ...prev };
      delete next[lectureId];
      return next;
    });
    handleCloseLectureTab(lectureId);
  }

  function handleJumpToHomework(subjectName: string) {
    const jumpToken = subjectName.toLowerCase().split(/[\s/(]+/)[0];
    const matching = items.filter((item) => {
      const itemLower = item.subject.toLowerCase();
      const itemToken = itemLower.split(/[\s/(]+/)[0];
      return (
        itemLower === subjectName.toLowerCase() ||
        (jumpToken.length >= 3 && itemLower.includes(jumpToken)) ||
        (itemToken.length >= 3 && subjectName.toLowerCase().includes(itemToken))
      );
    });
    const activeMatches = matching.filter(
      (i) => i.status === 'В работе' || i.status === 'Не сделано'
    );
    const hasActiveHw = activeMatches.some((i) => getTaskCategory(i) === 'homework');
    const hasActiveDebt = activeMatches.some((i) => getTaskCategory(i) === 'debt');
    const hasActiveActivity = activeMatches.some((i) => getTaskCategory(i) === 'activity');
    if (hasActiveHw && !hasActiveDebt && !hasActiveActivity) {
      setHomeworkCategoryTab('homework');
    } else if (hasActiveDebt && !hasActiveHw && !hasActiveActivity) {
      setHomeworkCategoryTab('debt');
    } else if (hasActiveActivity && !hasActiveHw && !hasActiveDebt) {
      setHomeworkCategoryTab('activity');
    } else if (
      matching.some((i) => getTaskCategory(i) === 'debt') &&
      !matching.some((i) => getTaskCategory(i) === 'homework')
    ) {
      setHomeworkCategoryTab('debt');
    } else if (
      matching.some((i) => getTaskCategory(i) === 'activity') &&
      !matching.some((i) => getTaskCategory(i) === 'homework') &&
      !matching.some((i) => getTaskCategory(i) === 'debt')
    ) {
      setHomeworkCategoryTab('activity');
    }

    setSubjectJumpFilter(subjectName);
    setHomeworkSubView('table');
    setStatusFilter('Все');
    setSearchQuery('');
    setActiveLectureId(null);
    setActiveTab('homework');
  }

  function findTabWithTask(predicate: (item: HomeworkItem) => boolean): HomeworkCategoryTab | null {
    if (currentCategoryItems.some(predicate)) return homeworkCategoryTab;
    if (homeworkOnlyItems.some(predicate)) return 'homework';
    if (debtOnlyItems.some(predicate)) return 'debt';
    if (activityOnlyItems.some(predicate)) return 'activity';
    return null;
  }

  function handleSelectSidebarSummary(target: SidebarSummaryTarget) {
    logSessionEvent('nav', 'sidebar-summary', `Клик по показателю сводки: ${target}`);
    setActiveLectureId(null);
    switch (target) {
      case 'todayLessons':
        setSelectedScheduleDate(todayIso);
        setActiveTab('today');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        break;
      case 'absences':
        setSelectedScheduleDate(todayIso);
        setActiveTab('today');
        window.requestAnimationFrame(() => {
          const el = document.getElementById('today-absence-card');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        });
        break;
      case 'homeworkInProgress': {
        setSubjectJumpFilter(null);
        setSearchQuery('');
        setHomeworkSubView('table');
        setStatusFilter('В работе');
        const matchedTab = findTabWithTask((i) => i.status === 'В работе');
        if (matchedTab && matchedTab !== homeworkCategoryTab) {
          setHomeworkCategoryTab(matchedTab);
        }
        setActiveTab('homework');
        break;
      }
      case 'remainingWorks': {
        setSubjectJumpFilter(null);
        setSearchQuery('');
        setHomeworkSubView('timeline');
        const matchedTab = findTabWithTask(
          (i) => i.status === 'В работе' || i.status === 'Не сделано'
        );
        if (matchedTab && matchedTab !== homeworkCategoryTab) {
          setHomeworkCategoryTab(matchedTab);
        }
        setActiveTab('homework');
        break;
      }
      case 'completedWorks': {
        setSubjectJumpFilter(null);
        setSearchQuery('');
        setHomeworkSubView('table');
        setStatusFilter('Сдано');
        const matchedTab = findTabWithTask((i) => i.status === 'Сдано');
        if (matchedTab && matchedTab !== homeworkCategoryTab) {
          setHomeworkCategoryTab(matchedTab);
        }
        setActiveTab('homework');
        break;
      }
    }
  }

  function handleAdjustWorkBucket(
    id: string,
    bucket: WorkCountBucket,
    delta: number
  ) {
    logSessionEvent(
      'action',
      'homework',
      `Обновление счётчика "${bucket}" (${delta > 0 ? `+${delta}` : delta})`,
      { id }
    );
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? adjustWorkBucket(item, bucket, delta, referenceDate) : item
      )
    );
  }

  function handleChangeTaskStatus(id: string, nextStatus: TaskStatus) {
    logSessionEvent('action', 'homework', `Смена статуса задания на "${nextStatus}"`, { id });
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? changeItemStatus(item, nextStatus, referenceDate) : item
      )
    );
  }

  function handleChangeTaskSubject(id: string, nextSubject: string) {
    const clean = nextSubject.trim() || 'Без предмета';
    logSessionEvent('action', 'homework', `Назначен предмет: ${clean}`, { id });
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, subject: clean, updatedAt: new Date().toISOString() }
          : item
      )
    );
  }

  function handleChangeTaskCategory(id: string, nextCategory: TaskCategory) {
    logSessionEvent(
      'action',
      'homework',
      `Перенос задания в раздел "${getTaskCategoryLabel(nextCategory)}"`,
      { id, nextCategory }
    );
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, category: nextCategory } : item
      )
    );
  }

  function handleChangeTaskGrade(id: string, nextGrade: TaskGrade | null) {
    logSessionEvent(
      'action',
      'homework',
      nextGrade ? `Выставлена оценка "${nextGrade}"` : 'Снята оценка с задания',
      { id, nextGrade }
    );
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? setTaskGrade(item, nextGrade, referenceDate) : item
      )
    );
  }

  function handleToggleSubtask(taskId: string, subtaskId: string) {
    logSessionEvent('action', 'homework', 'Переключение подпункта задания', { taskId, subtaskId });
    setItems((prev) =>
      prev.map((item) =>
        item.id === taskId
          ? toggleSubtaskItem(item, subtaskId, referenceDate)
          : item
      )
    );
  }

  function handleSaveTask(saved: HomeworkItem) {
    const savedCategory = getTaskCategory(saved);
    logSessionEvent('action', 'homework', `Сохранено задание: ${saved.subject}`, {
      id: saved.id,
      category: savedCategory,
      status: saved.status,
    });
    setItems((prev) => {
      const exists = prev.some((i) => i.id === saved.id);
      if (exists) {
        return prev.map((i) => (i.id === saved.id ? saved : i));
      }
      return [saved, ...prev];
    });
    setHomeworkCategoryTab(savedCategory);
    emitActionToast({
      message: `Сохранено: ${saved.subject}`,
    });
  }

  function handleDeleteTask(id: string) {
    logSessionEvent('action', 'homework', 'Удалено задание', { id });
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function handleTogglePinWebWidget(widget: StandaloneWidgetType) {
    const nextPinned = !pinnedWebWidgets[widget];
    logSessionEvent(
      'action',
      'widgets',
      `${nextPinned ? 'Закреплён' : 'Откреплён'} виджет: ${widget}`
    );
    setPinnedWebWidgets((prev) => ({
      ...prev,
      [widget]: !prev[widget],
    }));
  }

  function handleOpenStandaloneWidget(widget: StandaloneWidgetType) {
    logSessionEvent('nav', 'widgets', `Открыт отдельный режим виджета: ${widget}`);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('widget', widget);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
    setStandaloneWidget(widget);
  }

  function handleExitStandaloneWidget() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('widget');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
    setStandaloneWidget(null);
  }

  async function handleRequestNotificationPermission() {
    const bridge = getAndroidBridge();
    if (bridge?.requestNotificationPermission) {
      bridge.requestNotificationPermission();
      logSessionEvent('action', 'notification', 'Запрошено разрешение Android POST_NOTIFICATIONS');
      window.setTimeout(() => {
        refreshNotificationPermissionState();
      }, 600);
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm = await window.Notification.requestPermission();
        setNotificationPermission(perm);
        logSessionEvent('action', 'notification', `Запрос системных уведомлений: ${perm}`);
        if (perm === 'granted') {
          setNotificationStatusMessage('Системные уведомления разрешены.');
        } else if (perm === 'denied') {
          setNotificationStatusMessage(
            'Уведомления заблокированы в настройках браузера/телефона.'
          );
        }
      } catch {
        // ignore
      }
    }
  }

  async function handleSendTestNotification() {
    if (!notificationSettings.enabled) return;
    const sampleLessons =
      todaySchedule.lessons.length > 0
        ? todaySchedule.lessons
        : firstInPersonLesson
          ? getEffectiveDaySchedule(
              addDaysToIsoDate(todayIso, 1),
              weekSchedule,
              overrides,
              weekMeta
            ).lessons
          : [];
    const payload = makeSampleLessonNotification(
      sampleLessons,
      notificationSettings,
      institutionProfile.unitSingular
    );
    const res = await deliverPhoneLessonNotification(payload, true);
    setNotificationStatusMessage(res.message);
  }

  function getLayoutForTab(tab: MainTab): TabBlockLayout {
    return (
      layoutConfigByTab[tab] ?? {
        order: DEFAULT_TAB_BLOCKS[tab].map((b) => b.id),
        hidden: [],
      }
    );
  }

  function handleMoveBlock(tab: MainTab, blockId: string, dir: 'up' | 'down' | string) {
    pushEditorUndoSnapshot();
    setLayoutConfigByTab((prev) => {
      const cur = prev[tab] ?? {
        order: DEFAULT_TAB_BLOCKS[tab].map((b) => b.id),
        hidden: [],
      };
      return {
        ...prev,
        [tab]: {
          ...cur,
          order: moveBlockInOrder(cur.order, blockId, dir),
        },
      };
    });
  }

  function handleHideBlock(tab: MainTab, blockId: string) {
    const curCheck = layoutConfigByTab[tab]?.hidden ?? [];
    if (curCheck.includes(blockId)) return;
    pushEditorUndoSnapshot();
    setLayoutConfigByTab((prev) => {
      const cur = prev[tab] ?? {
        order: DEFAULT_TAB_BLOCKS[tab].map((b) => b.id),
        hidden: [],
      };
      if (cur.hidden.includes(blockId)) return prev;
      return {
        ...prev,
        [tab]: {
          ...cur,
          hidden: [...cur.hidden, blockId],
        },
      };
    });
  }

  function handleRestoreBlock(tab: MainTab, blockId: string) {
    pushEditorUndoSnapshot();
    setLayoutConfigByTab((prev) => {
      const cur = prev[tab] ?? {
        order: DEFAULT_TAB_BLOCKS[tab].map((b) => b.id),
        hidden: [],
      };
      return {
        ...prev,
        [tab]: {
          ...cur,
          hidden: cur.hidden.filter((id) => id !== blockId),
        },
      };
    });
  }

  const visualViewKey =
    activeTab === 'homework' ? `homework:${homeworkCategoryTab}` : activeTab;

  const mergedVisualLayoutMap = useMemo(
    () => ({
      ...(visualLayoutByTab.__sidebar__ ?? {}),
      ...(visualLayoutByTab[visualViewKey] ?? {}),
    }),
    [visualLayoutByTab, visualViewKey]
  );

  function handleUpdateVisualElementTransform(
    elementKey: string,
    transform: VisualElementTransform | null
  ) {
    const bucketKey = isSidebarVisualElementKey(elementKey) ? '__sidebar__' : visualViewKey;
    const normalized = transform ? normalizeVisualElementTransform(transform) : null;
    const existing = visualLayoutByTab[bucketKey]?.[elementKey] ?? null;
    if (JSON.stringify(existing) === JSON.stringify(normalized)) {
      return;
    }
    pushEditorUndoSnapshot();
    setVisualLayoutByTab((prev) => {
      const nextBucket = { ...(prev[bucketKey] ?? {}) };
      if (!normalized) {
        delete nextBucket[elementKey];
      } else {
        nextBucket[elementKey] = normalized;
      }
      const nextAll = { ...prev };
      if (Object.keys(nextBucket).length === 0) {
        delete nextAll[bucketKey];
      } else {
        nextAll[bucketKey] = nextBucket;
      }
      return nextAll;
    });
  }

  function handleResetVisualViewLayout() {
    if (!visualLayoutByTab[visualViewKey] && !visualLayoutByTab.__sidebar__) return;
    pushEditorUndoSnapshot();
    setVisualLayoutByTab((prev) => {
      const next = { ...prev };
      delete next[visualViewKey];
      delete next.__sidebar__;
      return next;
    });
  }

  function handleMoveSidebarSection(sectionId: SidebarSectionId, dir: 'up' | 'down') {
    setSidebarLayout((prev) => ({
      ...prev,
      sectionOrder: moveSidebarItem(prev.sectionOrder, sectionId, dir),
    }));
  }

  function handleToggleHideSidebarSection(sectionId: SidebarSectionId) {
    setSidebarLayout((prev) => {
      const isHidden = prev.hiddenSections.includes(sectionId);
      return {
        ...prev,
        hiddenSections: isHidden
          ? prev.hiddenSections.filter((id) => id !== sectionId)
          : [...prev.hiddenSections, sectionId],
      };
    });
  }

  function handleMoveSidebarNav(tabId: MainTab, dir: 'up' | 'down') {
    setSidebarLayout((prev) => ({
      ...prev,
      navOrder: moveSidebarItem(prev.navOrder, tabId, dir),
    }));
  }

  function handleToggleHideSidebarNav(tabId: MainTab) {
    setSidebarLayout((prev) => {
      const isHidden = prev.hiddenNav.includes(tabId);
      if (!isHidden) {
        const visibleCount = prev.navOrder.filter((id) => !prev.hiddenNav.includes(id)).length;
        if (visibleCount <= 1) return prev;
      }
      return {
        ...prev,
        hiddenNav: isHidden
          ? prev.hiddenNav.filter((id) => id !== tabId)
          : [...prev.hiddenNav, tabId],
      };
    });
  }

  function handleMoveSidebarSummary(itemId: SidebarSummaryItemId, dir: 'up' | 'down') {
    setSidebarLayout((prev) => ({
      ...prev,
      summaryOrder: moveSidebarItem(prev.summaryOrder, itemId, dir),
    }));
  }

  function handleToggleHideSidebarSummary(itemId: SidebarSummaryItemId) {
    setSidebarLayout((prev) => {
      const isHidden = prev.hiddenSummary.includes(itemId);
      return {
        ...prev,
        hiddenSummary: isHidden
          ? prev.hiddenSummary.filter((id) => id !== itemId)
          : [...prev.hiddenSummary, itemId],
      };
    });
  }

  function handleSwapSidebarNav(sourceId: MainTab, targetId: MainTab) {
    if (sourceId === targetId) return;
    pushEditorUndoSnapshot();
    setSidebarLayout((prev) => {
      const i = prev.navOrder.indexOf(sourceId);
      const j = prev.navOrder.indexOf(targetId);
      if (i < 0 || j < 0) return prev;
      const copy = [...prev.navOrder];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return { ...prev, navOrder: copy };
    });
  }

  function handleSwapSidebarSummary(
    sourceId: SidebarSummaryItemId,
    targetId: SidebarSummaryItemId
  ) {
    if (sourceId === targetId) return;
    pushEditorUndoSnapshot();
    setSidebarLayout((prev) => {
      const i = prev.summaryOrder.indexOf(sourceId);
      const j = prev.summaryOrder.indexOf(targetId);
      if (i < 0 || j < 0) return prev;
      const copy = [...prev.summaryOrder];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return { ...prev, summaryOrder: copy };
    });
  }

  function handleSwapPageBlocks(sourceBlockId: string, targetBlockId: string) {
    if (sourceBlockId === targetBlockId) return;
    pushEditorUndoSnapshot();
    setLayoutConfigByTab((prev) => {
      const tab = activeTab;
      const cur = prev[tab] ?? {
        order: DEFAULT_TAB_BLOCKS[tab].map((b) => b.id),
        hidden: [],
      };
      const i = cur.order.indexOf(sourceBlockId);
      const j = cur.order.indexOf(targetBlockId);
      if (i < 0 || j < 0) return prev;
      const copy = [...cur.order];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return {
        ...prev,
        [tab]: {
          ...cur,
          order: copy,
        },
      };
    });
  }

  function handleCreateCustomBlock(title: string, initialText: string) {
    const cleanTitle = title.trim().slice(0, 64);
    if (!cleanTitle) return;
    pushEditorUndoSnapshot();
    const cleanText = initialText.trim().slice(0, 500);
    const id = `cb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nextBlock: CustomPageBlock = {
      id,
      tab: visualViewKey,
      title: cleanTitle,
      items: cleanText ? [cleanText] : [],
      createdAt: new Date().toISOString(),
    };
    setCustomBlocks((prev) => [...prev, nextBlock]);
  }

  function handleUpdateCustomBlock(updated: CustomPageBlock) {
    setCustomBlocks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }

  function handleHideCustomBlock(blockId: string) {
    pushEditorUndoSnapshot();
    setCustomBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, hidden: true } : b))
    );
  }

  function handleRestoreCustomBlock(blockId: string) {
    pushEditorUndoSnapshot();
    setCustomBlocks((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, hidden: false } : b))
    );
  }

  function handleRestoreSidebarLayout() {
    pushEditorUndoSnapshot();
    setSidebarLayout(DEFAULT_SIDEBAR_LAYOUT_CONFIG);
  }

  function handleRestoreAllBlocks(tab: MainTab) {
    pushEditorUndoSnapshot();
    setLayoutConfigByTab((prev) => ({
      ...prev,
      [tab]: {
        order: DEFAULT_TAB_BLOCKS[tab].map((b) => b.id),
        hidden: [],
      },
    }));
    setVisualLayoutByTab((prev) => {
      const next = { ...prev };
      if (tab === 'homework') {
        delete next[`homework:${homeworkCategoryTab}`];
      } else {
        delete next[tab];
      }
      return next;
    });
  }

  function handleApplyImport(parsed: ParsedImportResult, mode: 'merge' | 'replace') {
    logSessionEvent('action', 'import', `Импорт данных (${mode}): ${parsed.summary}`);
    if (parsed.homeworkItems && parsed.homeworkItems.length > 0) {
      if (mode === 'replace') {
        setItems(parsed.homeworkItems);
      } else {
        setItems((prev) => {
          const seenIds = new Set(prev.map((x) => x.id));
          const unique = parsed.homeworkItems!.map((imp) =>
            seenIds.has(imp.id)
              ? { ...imp, id: `${imp.id}-imp-${Math.random().toString(36).slice(2, 6)}` }
              : imp
          );
          return [...unique, ...prev];
        });
      }
    }
    if (parsed.weekSchedule) {
      setWeekSchedule(parsed.weekSchedule);
    }
    if (parsed.weekMeta) {
      setWeekMeta(parsed.weekMeta);
    }
    if (parsed.overrides) {
      setOverrides((prev) =>
        mode === 'replace' ? parsed.overrides! : { ...prev, ...parsed.overrides! }
      );
    }
    if (parsed.groupName) setGroupName(parsed.groupName);
    if (parsed.institutionProfile) setInstitutionProfile(parsed.institutionProfile);
  }

  function handleFinishTutorial() {
    setTutorialOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY_TUTORIAL_SEEN, '1');
    } catch {
      // ignore
    }
  }

  function handleQuickAddTask(newItem: HomeworkItem) {
    handleSaveTask(newItem);
  }

  function handleExportCsv() {
    logSessionEvent('action', 'export', 'Экспорт заданий в CSV', { count: items.length });
    const csv = exportToCsv(sortHomeworkItems(items, sortMode));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dnevnik-dz-${referenceDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleOpenExportModalSimple(scope: ExportScope, selectedTaskIds: string[] = []) {
    setExportModalState({
      open: true,
      scope,
      selectedTaskIds,
    });
  }

  function handleExportTab() {
    if (activeLectureTab && activeLectureRecord) {
      handleExportSingleLecture(
        activeLectureRecord,
        sameDayLectureNumberMap[activeLectureTab.lectureId] ?? null
      );
      return;
    }
    const tabTitle = resolveTabLabel(activeTab, customTabLabels, institutionProfile);
    setExportModalState({
      open: true,
      scope: 'tab_snapshot',
      selectedTaskIds: [],
      tabContext: {
        tabId: activeTab,
        tabLabel: tabTitle,
        todayIso,
        selectedDate: selectedScheduleDate,
        lectures: Object.values(lecturesById),
      },
    });
  }

  function handleExportBlock(
    tabId: MainTab,
    blockId: string,
    blockLabel: string,
    opts?: {
      customText?: string;
      taskIds?: string[];
      lessons?: NumberedLesson[];
      overrideList?: DayOverride[];
      lectures?: LectureRecord[];
      dateIso?: string;
    }
  ) {
    setExportModalState({
      open: true,
      scope: 'block_snapshot',
      selectedTaskIds: opts?.taskIds ?? [],
      blockContext: {
        tabId,
        tabLabel: resolveTabLabel(tabId, customTabLabels, institutionProfile),
        blockId,
        blockLabel,
        customText: opts?.customText,
        taskIds: opts?.taskIds,
        lessons: opts?.lessons,
        overrideList: opts?.overrideList,
        lectures: opts?.lectures,
        dateIso: opts?.dateIso,
      },
    });
  }

  function handleExportDaySchedule(opts: {
    dateIso?: string;
    dayKey?: WeekdayKey;
    title: string;
    lessons: NumberedLesson[];
  }) {
    const weekdayLabel = opts.dayKey
      ? WEEKDAY_LABELS[opts.dayKey]
      : opts.dateIso
        ? WEEKDAY_LABELS[getWeekdayKeyFromIsoDate(opts.dateIso)]
        : undefined;
    setExportModalState({
      open: true,
      scope: 'day_schedule',
      selectedTaskIds: [],
      dayContext: {
        title: opts.title,
        dateIso: opts.dateIso,
        weekdayLabel,
        lessons: opts.lessons,
      },
    });
  }

  function handleExportSingleLesson(opts: {
    dateIso?: string;
    dayKey?: WeekdayKey;
    lesson: NumberedLesson;
  }) {
    const weekdayLabel = opts.dayKey
      ? WEEKDAY_LABELS[opts.dayKey]
      : opts.dateIso
        ? WEEKDAY_LABELS[getWeekdayKeyFromIsoDate(opts.dateIso)]
        : undefined;
    setExportModalState({
      open: true,
      scope: 'single_lesson',
      selectedTaskIds: [],
      lessonContext: {
        title: opts.lesson.subject,
        dateIso: opts.dateIso,
        weekdayLabel,
        lesson: opts.lesson,
        linkedHomework: matchHomeworkForSubject(opts.lesson.subject, items),
      },
    });
  }

  function handleExportSingleLecture(lecture: LectureRecord, sameDayNumber: number | null) {
    setExportModalState({
      open: true,
      scope: 'single_lecture',
      selectedTaskIds: [],
      lectureContext: {
        lecture,
        sameDayNumber,
      },
    });
  }


  function handleDeleteLessonKeys(selectedKeys: string[]) {
    if (selectedKeys.length === 0) return;
    logSessionEvent('action', 'schedule', `Удаление выбранных элементов расписания (${selectedKeys.length})`, {
      selectedKeys,
    });
    const result = clearSelectedLessonKeys(weekSchedule, overrides, selectedKeys);
    setWeekSchedule(result.weekSchedule);
    setOverrides(result.overrides);
  }

  function handleRestoreDefaultSchedule() {
    logSessionEvent('action', 'schedule', 'Загрузка примера расписания (ТМ 425)');
    setWeekSchedule(INITIAL_WEEK_SCHEDULE);
    setWeekMeta(INITIAL_WEEK_META);
    setOverrides({});
  }

  function handleDeleteLectureIds(lectureIds: string[]) {
    if (lectureIds.length === 0) return;
    const idSet = new Set(lectureIds);
    logSessionEvent('action', 'lectures', `Удаление выбранных лекций (${lectureIds.length})`);
    for (const id of lectureIds) {
      void deleteLectureRecord(id);
    }
    setLecturesById((prev) => {
      const next = { ...prev };
      for (const id of idSet) {
        delete next[id];
      }
      return next;
    });
    setOpenLectureTabs((prev) => prev.filter((t) => !idSet.has(t.lectureId)));
    if (activeLectureId && idSet.has(activeLectureId)) {
      setActiveLectureId(null);
    }
  }

  function handleDeleteHomeworkIds(taskIds: string[]) {
    if (taskIds.length === 0) return;
    const idSet = new Set(taskIds);
    logSessionEvent('action', 'homework', `Удаление выбранных заданий (${taskIds.length})`);
    setItems((prev) => prev.filter((item) => !idSet.has(item.id)));
  }

  function handleChangeCampusCommute(campusCode: string, minutes: number | null) {
    const trimmed = campusCode.trim();
    if (!trimmed) return;
    if (minutes === null) {
      logSessionEvent(
        'action',
        'settings',
        `Сброшено время дороги до корпуса ${trimmed} (по умолчанию)`
      );
      setCommuteByCampus((prev) => {
        const next = { ...prev };
        delete next[trimmed];
        return next;
      });
      return;
    }
    const clamped = clampCommuteMinutes(minutes);
    logSessionEvent(
      'action',
      'settings',
      `Время дороги до корпуса ${trimmed}: ${clamped} мин`
    );
    setCommuteByCampus((prev) => ({
      ...prev,
      [trimmed]: clamped,
    }));
  }

  function handleApplyDayCampus(dateIso: string, campusTag: string) {
    const eff = getEffectiveDaySchedule(dateIso, weekSchedule, overrides, weekMeta);
    if (eff.lessons.length === 0) return;
    const updatedLessons = applyDayCampusOverride(eff.lessons, campusTag);
    const existingLabel = eff.override?.label;
    const label =
      existingLabel && !existingLabel.startsWith('Корпус:')
        ? existingLabel
        : `Корпус: ${campusTag}`;
    logSessionEvent('action', 'schedule', `Сменён корпус дня (${dateIso}): ${campusTag}`);
    setOverrides((prev) => ({
      ...prev,
      [dateIso]: {
        date: dateIso,
        label,
        lessons: updatedLessons,
      },
    }));
  }

  function handleApplyLessonCampus(
    dateIso: string,
    lessonId: string,
    campusTag: string
  ) {
    const eff = getEffectiveDaySchedule(dateIso, weekSchedule, overrides, weekMeta);
    if (eff.lessons.length === 0) return;
    const updatedLessons = applyLessonCampusOverride(
      eff.lessons,
      lessonId,
      campusTag
    );
    const existingLabel = eff.override?.label;
    const label = existingLabel ?? `Корпус (${campusTag})`;
    logSessionEvent(
      'action',
      'schedule',
      `Сменён корпус пары (${dateIso}): ${campusTag}`,
      { lessonId }
    );
    setOverrides((prev) => ({
      ...prev,
      [dateIso]: {
        date: dateIso,
        label,
        lessons: updatedLessons,
      },
    }));
  }

  const activeLectureTab = activeLectureId
    ? openLectureTabs.find((t) => t.lectureId === activeLectureId) ?? null
    : null;

  const activeLectureRecord: LectureRecord | null = activeLectureTab
    ? lecturesById[activeLectureTab.lectureId] ?? {
        id: activeLectureTab.lectureId,
        dateIso: activeLectureTab.dateIso,
        lessonId: activeLectureTab.lessonId,
        pairNumber: activeLectureTab.pairNumber,
        startTime: activeLectureTab.startTime,
        endTime: activeLectureTab.endTime,
        subject: activeLectureTab.subject,
        teacher: activeLectureTab.teacher,
        notes: '',
        attachments: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
    : null;

  const todayTasksCount = useMemo(() => {
    const active = items.filter((i) => i.status === 'В работе' || i.status === 'Не сделано');
    const idSet = new Set<string>();
    for (const i of active) {
      if (i.dueDate && i.dueDate <= todayIso) idSet.add(i.id);
    }
    for (const lesson of todaySchedule.lessons) {
      for (const m of matchHomeworkForSubject(lesson.subject, active)) {
        idSet.add(m.id);
      }
    }
    return idSet.size;
  }, [items, todayIso, todaySchedule.lessons]);

  const headerInfo = activeLectureTab
    ? {
        title: `Лекция: ${activeLectureTab.subject}`,
        subtitle: `${formatDateRu(activeLectureTab.dateIso)} · ${activeLectureTab.pairNumber} ${institutionProfile.unitSingular} (${activeLectureTab.startTime}–${activeLectureTab.endTime})`,
      }
    : adminLabOpen && adminLabUnlocked
      ? {
          title: 'Тестовое окно',
          subtitle: '',
        }
      : buildTabHeader(activeTab, institutionProfile, customTabLabels);

  if (standaloneWidget) {
    return (
      <StandaloneWidgetView
        widgetType={standaloneWidget}
        lessonWidget={lessonWidgetData}
        tasksWidget={tasksWidgetData}
        onExitStandalone={handleExitStandaloneWidget}
      />
    );
  }

  const canEditBlocksOnTab = !activeLectureTab && activeTab !== 'deepseek';
  useEffect(() => {
    if (editMode && canEditBlocksOnTab) {
      document.documentElement.dataset.editMode = '1';
    } else {
      delete document.documentElement.dataset.editMode;
    }
    return () => {
      delete document.documentElement.dataset.editMode;
    };
  }, [editMode, canEditBlocksOnTab]);
  const defaultTabLabels = useMemo(
    () => getDefaultTabLabels(institutionProfile),
    [institutionProfile]
  );
  const unitCap =
    institutionProfile.unitPlural.charAt(0).toUpperCase() +
    institutionProfile.unitPlural.slice(1);
  const summaryItemLabels: Record<SidebarSummaryItemId, string> = {
    todayLessons: `${unitCap} сегодня`,
    absences: 'Пропущено',
    homeworkInProgress: 'ДЗ в работе',
    remainingWorks: 'Осталось работ',
    completedWorks: 'Сдано работ',
  };

  const blockLabelsByTab = useMemo(() => {
    const out: Record<string, Record<string, string>> = {};
    for (const [tabId, blocks] of Object.entries(DEFAULT_TAB_BLOCKS)) {
      const map: Record<string, string> = {};
      for (const b of blocks) map[b.id] = b.label;
      out[tabId] = map;
    }
    return out;
  }, []);

  const hiddenVisualElements = useMemo(
    () => listHiddenVisualElements(visualLayoutByTab),
    [visualLayoutByTab]
  );

  const allHiddenBlocks = useMemo(() => {
    const out: Array<{ tab: string; blockId: string; label: string }> = [];
    for (const [tabId, layout] of Object.entries(layoutConfigByTab)) {
      for (const blockId of layout?.hidden ?? []) {
        const label = blockLabelsByTab[tabId]?.[blockId] || blockId;
        out.push({ tab: tabId, blockId, label });
      }
    }
    return out;
  }, [layoutConfigByTab, blockLabelsByTab]);

  const hiddenCustomBlocks = useMemo(
    () => customBlocks.filter((b) => b.hidden),
    [customBlocks]
  );

  const visibleCustomBlocksForTab = useMemo(
    () => customBlocks.filter((b) => !b.hidden && b.tab === visualViewKey),
    [customBlocks, visualViewKey]
  );

  const editorChangeCards = useMemo(
    () =>
      buildEditorChangeCards({
        layoutByTab: visualLayoutByTab,
        customTabLabels,
        defaultTabLabels,
        sidebarLayout,
        defaultSidebarLayout: DEFAULT_SIDEBAR_LAYOUT_CONFIG,
        tabBlockLayouts: layoutConfigByTab,
        blockLabelsByTab,
        customBlocks,
        tabDisplayNames: {
          __sidebar__: 'Боковое меню',
          'homework:homework': 'Домашние задания',
          'homework:debt': 'Задолженности',
          'homework:affairs': 'Дела в академии',
        },
      }),
    [
      visualLayoutByTab,
      customTabLabels,
      defaultTabLabels,
      sidebarLayout,
      layoutConfigByTab,
      blockLabelsByTab,
      customBlocks,
    ]
  );

  const savedEditorSigSet = useMemo(
    () => new Set(savedEditorSignatures),
    [savedEditorSignatures]
  );
  const unsavedEditorChangeCards = useMemo(
    () => editorChangeCards.filter((card) => !savedEditorSigSet.has(computeEditorCardSignature(card))),
    [editorChangeCards, savedEditorSigSet]
  );

  function handleRestoreHiddenVisualElement(tab: string, key: string) {
    if (!visualLayoutByTab[tab]?.[key]) return;
    pushEditorUndoSnapshot();
    setVisualLayoutByTab((prev) => {
      const bucket = { ...(prev[tab] ?? {}) };
      const existing = bucket[key];
      if (!existing) return prev;
      const nextRaw: VisualElementTransform = { ...existing };
      delete nextRaw.hidden;
      const hasOther =
        nextRaw.dx !== 0 ||
        nextRaw.dy !== 0 ||
        nextRaw.width !== undefined ||
        nextRaw.height !== undefined ||
        (nextRaw.fontScale !== undefined && nextRaw.fontScale !== 1) ||
        nextRaw.backgroundColor !== undefined ||
        nextRaw.textColor !== undefined ||
        nextRaw.textOverride !== undefined;
      if (!hasOther) {
        delete bucket[key];
      } else {
        bucket[key] = nextRaw;
      }
      const nextAll = { ...prev };
      if (Object.keys(bucket).length === 0) {
        delete nextAll[tab];
      } else {
        nextAll[tab] = bucket;
      }
      return nextAll;
    });
  }

  function handleRestoreAllHiddenItems() {
    pushEditorUndoSnapshot();
    setVisualLayoutByTab((prev) => {
      const nextAll: VisualLayoutByTab = {};
      for (const [tab, map] of Object.entries(prev)) {
        const nextMap: Record<string, VisualElementTransform> = {};
        for (const [k, t] of Object.entries(map)) {
          if (!t.hidden) {
            nextMap[k] = t;
            continue;
          }
          const copy: VisualElementTransform = { ...t };
          delete copy.hidden;
          const hasOther =
            copy.dx !== 0 ||
            copy.dy !== 0 ||
            copy.width !== undefined ||
            copy.height !== undefined ||
            (copy.fontScale !== undefined && copy.fontScale !== 1) ||
            copy.backgroundColor !== undefined ||
            copy.textColor !== undefined ||
            copy.textOverride !== undefined;
          if (hasOther) nextMap[k] = copy;
        }
        if (Object.keys(nextMap).length > 0) nextAll[tab] = nextMap;
      }
      return nextAll;
    });
    setLayoutConfigByTab((prev) => {
      const next = { ...prev };
      for (const [tabId, layout] of Object.entries(next)) {
        if (layout?.hidden?.length) {
          next[tabId as MainTab] = { ...layout, hidden: [] };
        }
      }
      return next;
    });
    setCustomBlocks((prev) =>
      prev.some((b) => b.hidden) ? prev.map((b) => (b.hidden ? { ...b, hidden: false } : b)) : prev
    );
  }

  return (
    <MotionConfig reducedMotion={animationLevel === 'none' ? 'always' : 'never'}>
    <div
      ref={workspaceRef}
      data-ve-workspace="true"
      className="flex min-h-screen gap-2 bg-slate-100 p-2 text-slate-900 sm:gap-3 sm:p-3 dark:bg-slate-950 dark:text-slate-100"
    >
      <Sidebar
        activeTab={activeTab}
        activeLectureId={activeLectureId}
        openLectureTabs={openLectureTabs}
        institutionProfile={institutionProfile}
        customTabLabels={customTabLabels}
        sidebarLayout={sidebarLayout}
        editMode={editMode && canEditBlocksOnTab}
        todayTasksCount={todayTasksCount}
        onChangeTab={(tab) => {
          if (tab === 'deepseek') {
            handleSelectAiProvider(selectedAiProvider);
            return;
          }
          logSessionEvent('nav', 'tab', `Переключение вкладки: ${tab}`);
          setAdminLabOpen(false);
          setActiveLectureId(null);
          setActiveTab(tab);
          if (tab !== 'homework') {
            setSubjectJumpFilter(null);
          }
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
        adminLabUnlocked={adminLabUnlocked}
        isAdminLabOpen={adminLabOpen && adminLabUnlocked && !activeLectureTab}
        onOpenAdminLab={() => {
          if (!adminLabUnlocked) return;
          setActiveLectureId(null);
          setAdminLabOpen(true);
        }}
        onSelectLectureTab={(lectureId) => {
          setAdminLabOpen(false);
          setActiveLectureId(lectureId);
        }}
        onCloseLectureTab={handleCloseLectureTab}
        onSelectSummaryItem={handleSelectSidebarSummary}
        stats={stats}
        absenceStats={absenceStats}
        lecturesCount={formattedLectures.length}
        todayLessonsCount={todaySchedule.lessons.length}
        weekLessonsCount={countScheduleLessons(weekSchedule)}
        referenceDateLabel={formatDateRu(todayIso)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isDeepSeekOpen={
          isDesktopApp()
            ? Boolean(aiDesktopStatuses?.[selectedAiProvider]?.windowOpen)
            : aiOverlayOpen || Boolean(activeCustomAiId)
        }
        selectedAiProvider={selectedAiProvider}
        onSelectAiProvider={handleSelectAiProvider}
        aiAccountStatuses={effectiveAiStatuses}
        onOpenAiBridge={() => setAiBridgeOpen(true)}
        onToggleDeepSeek={handleToggleSelectedAiProvider}
        animationSpeed={animationSpeed}
        aiChatHistory={aiChatHistory}
        onOpenAiChat={handleOpenAiChat}
        onAddAiChat={handleAddAiChat}
        onTogglePinAiChat={handleTogglePinAiChat}
        onRenameAiChat={handleRenameAiChat}
        onDeleteAiChat={handleDeleteAiChat}
        customAis={customAis}
        activeCustomAiId={activeCustomAiId}
        onSelectCustomAi={(aiId) => {
          setAiOverlayOpen(false);
          setDeepSeekOpen(false);
          setActiveCustomAiId(aiId);
        }}
        onOpenAddCustomAi={() => setAddCustomAiOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-2 z-30 mx-auto w-full max-w-[1280px] px-4 before:pointer-events-none before:absolute before:-top-2 before:inset-x-0 before:h-2 before:bg-slate-100 sm:top-3 sm:px-8 sm:before:-top-3 sm:before:h-3 dark:before:bg-slate-950">
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-2xl bg-white px-4 py-2.5 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-3 lg:min-h-[72px] dark:bg-slate-900">
            <div className="order-1 flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                data-testid="mobile-menu-open-btn"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Открыть навигацию"
                className="shrink-0 rounded-lg p-2 text-slate-700 hover:bg-slate-50 lg:hidden dark:text-slate-200 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-xl dark:text-slate-100">
                  {headerInfo.title}
                </h1>
                {headerInfo.subtitle && (
                  <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
                    {headerInfo.subtitle}
                  </p>
                )}
              </div>
            </div>

            <span
              data-ve-id="header-today-date"
              data-testid="header-today-date"
              className="order-3 w-full whitespace-nowrap pl-11 text-xs font-medium text-slate-500 tabular-nums sm:order-2 sm:w-auto sm:pl-0 dark:text-slate-400"
            >
              Сегодня: {formatLiveDateTimeRu(now)}
            </span>

            <div
              className="order-2 ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:order-3 sm:flex-nowrap sm:gap-2"
              data-tutorial-target="top-actions"
            >
              {canEditBlocksOnTab && (
                <button
                  type="button"
                  onClick={() => setEditMode((v) => !v)}
                  aria-pressed={editMode}
                  aria-label={editMode ? 'Готово' : 'Редактировать блоки'}
                  data-testid="toggle-block-edit-btn"
                  title="Переставлять или скрывать блоки на странице"
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg p-0 text-xs font-semibold transition-colors whitespace-nowrap md:w-auto md:gap-1.5 md:px-3 ${
                    editMode
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline">
                    {editMode ? 'Готово' : 'Редактировать блоки'}
                  </span>
                </button>
              )}

              {exportModeEnabled && (
                <>
                  <button
                    type="button"
                    onClick={handleExportTab}
                    data-testid="top-export-tab-btn"
                    title="Экспортировать текущую вкладку целиком"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/60"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Экспорт вкладки</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleOpenExportModalSimple(
                        activeTab === 'schedule' || activeTab === 'today'
                          ? 'schedule_only'
                          : 'everything'
                      )
                    }
                    data-testid="top-export-btn"
                    title="Экспорт, пересылка другу или импорт"
                    className="hidden h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap sm:inline-flex dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">Экспорт</span>
                  </button>
                </>
              )}

              <PWAInstallButton />

              {activeTab === 'homework' && unifiedTasksSection !== 'lectures' && !activeLectureTab && !adminLabOpen ? (
                <>
                  {exportModeEnabled && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      data-testid="top-export-csv-btn"
                      className="hidden h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap xl:inline-flex dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>CSV</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setTaskModalOpen(true);
                    }}
                    data-testid="top-add-task-btn"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 sm:gap-2 sm:px-4 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="sm:hidden">Добавить</span>
                    <span className="hidden sm:inline">
                      {unifiedTasksSection === 'priorities'
                        ? 'Добавить задание'
                        : homeworkCategoryTab === 'homework'
                          ? 'Добавить ДЗ'
                          : homeworkCategoryTab === 'debt'
                            ? 'Добавить задолженность'
                            : 'Добавить дело'}
                    </span>
                  </button>
                </>
              ) : activeTab !== 'settings' && activeTab !== 'deepseek' && !activeLectureTab && !adminLabOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setUploadModalMode('full');
                    setUploadModalOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 sm:gap-2 sm:px-4 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <FileUp className="h-4 w-4" aria-hidden="true" />
                  <span className="sm:hidden">Файл</span>
                  <span className="hidden sm:inline">Загрузить файл</span>
                </button>
              ) : null}

              <button
                type="button"
                data-testid="mobile-settings-gear-btn"
                onClick={() => {
                  setAdminLabOpen(false);
                  setActiveLectureId(null);
                  setActiveTab('settings');
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                aria-label="Настройки"
                title="Настройки"
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors lg:hidden ${
                  activeTab === 'settings' && !activeLectureTab
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>

              {isDesktopApp() && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !mainWindowPinned;
                    setMainWindowPinned(next);
                    void setMainWindowAlwaysOnTop(next).then((applied) => setMainWindowPinned(applied));
                  }}
                  aria-pressed={mainWindowPinned}
                  aria-label={mainWindowPinned ? 'Открепить окно' : 'Поверх всех окон'}
                  title={mainWindowPinned ? 'Открепить окно' : 'Поверх всех окон'}
                  data-testid="toggle-main-window-pin-btn"
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    mainWindowPinned
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {mainWindowPinned ? (
                    <Pin className="h-4 w-4 fill-current" aria-hidden="true" />
                  ) : (
                    <PinOff className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Persistent Live Class & Countdown Bar pinned at top across ALL screen sizes and tabs */}
          <div data-tutorial-target="live-banner">
            <LiveLessonBanner
              status={liveStatus}
              transitStops={transitStops}
              activeStopInfo={activeStopInfo}
              stopArrivals={
                activeStopInfo ? stopArrivalsById[activeStopInfo.stop.id] ?? null : null
              }
              isRefreshingTransit={isRefreshingTransit}
              onSwitchStop={transitStops.length > 1 ? handleCycleActiveStop : undefined}
              onRefreshTransit={() => {
                void refreshTransitArrivals();
              }}
              onOpenTransitSettings={() => {
                setActiveLectureId(null);
                setActiveTab('settings');
              }}
              onJumpToToday={() => {
                setActiveLectureId(null);
                setSelectedScheduleDate(todayIso);
                setActiveTab('today');
              }}
              collapsed={liveBannerCollapsed}
              onToggleCollapsed={() => setLiveBannerCollapsed((prev) => !prev)}
              onExpandedHeightChange={setLiveBannerSlotHeight}
              animationSpeed={animationSpeed}
              disableAnimations={editMode && canEditBlocksOnTab}
            />
          </div>
        </header>

        {/* Smart flow spacer: 0px when collapsed or on scrollable tabs (banner floats over content); pushes content down on short non-scrollable tabs */}
        <div
          ref={spacerRef}
          aria-hidden="true"
          data-testid="live-banner-slot-spacer"
          data-scrollable={isPageScrollable ? 'true' : 'false'}
          className="shrink-0"
          style={{
            height: effectiveLiveBannerSpacer,
            transition: `height ${Math.round(
              Math.max(20, 280 / normalizeAnimationSpeed(animationSpeed))
            )}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        />

        {/* Open Lecture Tabs Strip (with close X button next to each tab) */}
        {openLectureTabs.length > 0 && (
          <div
            data-testid="open-lecture-tabs-bar"
            className="bg-white px-4 pt-4 pb-2 sm:px-8 dark:bg-slate-900"
          >
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Вкладки лекций:
              </span>
              {openLectureTabs.map((tab) => {
                const isSelected = activeLectureId === tab.lectureId;
                const sameDayNum = sameDayLectureNumberMap[tab.lectureId] ?? null;
                return (
                  <div
                    key={tab.lectureId}
                    data-testid={`lecture-tab-chip-${tab.lectureId}`}
                    className={`inline-flex items-center gap-1 rounded-lg pl-2.5 pr-1 py-1 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'bg-blue-700 text-white dark:bg-blue-600'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveLectureId(tab.lectureId)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {tab.subject}
                        {sameDayNum !== null ? ` № ${sameDayNum}` : ''} ·{' '}
                        {formatDateRu(tab.dateIso)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCloseLectureTab(tab.lectureId)}
                      data-testid={`close-lecture-tab-${tab.lectureId}`}
                      aria-label={`Закрыть вкладку ${tab.subject} (${formatDateRu(tab.dateIso)})`}
                      className={`rounded p-0.5 transition-colors ${
                        isSelected
                          ? 'text-white/85 hover:bg-white/20 hover:text-white'
                          : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800'
                      }`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <main
          ref={mainRef}
          data-tutorial-target="main-content"
          className="mx-auto w-full max-w-[1280px] flex-1 space-y-3 px-4 pt-3 pb-6 sm:px-8"
        >
          {!activeLectureTab && !adminLabOpen && activeTab !== 'settings' && activeTab !== 'deepseek' && (
            <PinnedWidgetsStrip
              lessonWidget={lessonWidgetData}
              tasksWidget={tasksWidgetData}
              pinned={pinnedWebWidgets}
              onUnpin={(widget) => handleTogglePinWebWidget(widget)}
              onJumpToToday={() => {
                setSelectedScheduleDate(todayIso);
                setActiveTab('today');
              }}
              onJumpToHomework={() => {
                setHomeworkCategoryTab(
                  activeHomeworkCount > 0
                    ? 'homework'
                    : activeDebtCount > 0
                      ? 'debt'
                      : 'activity'
                );
                setHomeworkSubView('table');
                setStatusFilter('В работе');
                setActiveTab('homework');
              }}
            />
          )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeLectureTab && activeLectureRecord ? `lecture:${activeLectureTab.lectureId}` : `tab:${activeTab}`}
              data-motion="true"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{
                duration: Math.max(0.02, 0.2 / normalizeAnimationSpeed(animationSpeed)),
                ease: [0.22, 1, 0.36, 1],
              }}
              className="space-y-3"
            >
          {activeLectureTab && activeLectureRecord ? (
            <LectureWorkspaceView
              tab={activeLectureTab}
              lecture={activeLectureRecord}
              sameDayNumber={sameDayLectureNumberMap[activeLectureTab.lectureId] ?? null}
              exportModeEnabled={exportModeEnabled}
              onExportLecture={handleExportSingleLecture}
              onUpdateNotes={handleUpdateLectureNotes}
              onAddFiles={handleAddLectureFiles}
              onDeleteAttachment={handleDeleteLectureAttachment}
              onCloseTab={handleCloseLectureTab}
              onGoToAllLectures={() => {
                setActiveLectureId(null);
                setActiveTab('lectures');
              }}
            />
          ) : adminLabOpen && adminLabUnlocked ? (
            <DesignLabShowcaseView
              animationSpeed={animationSpeed}
              onClose={() => setAdminLabOpen(false)}
            />
          ) : (
            <>
              {activeTab === 'today' && (
                <TodayScheduleView
                  selectedDate={selectedScheduleDate}
                  todayDate={todayIso}
                  now={now}
                  groupName={groupName}
                  institutionProfile={institutionProfile}
                  weekSchedule={weekSchedule}
                  weekMeta={weekMeta}
                  overrides={overrides}
                  attendance={attendance}
                  absenceStats={absenceStats}
                  homeworkItems={items}
                  lecturesById={lecturesById}
                  commuteMinutes={commuteMinutes}
                  commuteByCampus={commuteByCampus}
                  editMode={editMode}
                  exportModeEnabled={exportModeEnabled}
                  blockLayout={getLayoutForTab('today')}
                  onMoveBlock={(blockId, dir) => handleMoveBlock('today', blockId, dir)}
                  onHideBlock={(blockId) => handleHideBlock('today', blockId)}
                  onRestoreBlock={(blockId) => handleRestoreBlock('today', blockId)}
                  onRestoreAllBlocks={() => handleRestoreAllBlocks('today')}
                  onExitEditMode={() => setEditMode(false)}
                  onChangeDate={(dateIso) => {
                    logSessionEvent('nav', 'schedule-date', `Выбрана дата расписания: ${dateIso}`);
                    setSelectedScheduleDate(dateIso);
                  }}
                  onToggleAttendance={handleToggleAttendance}
                  onOpenLecture={handleOpenLectureForLesson}
                  onApplyDayCampus={handleApplyDayCampus}
                  onApplyLessonCampus={handleApplyLessonCampus}
                  onClearOverride={(dateIso) => {
                    logSessionEvent('action', 'schedule', `Сброшена замена дня: ${dateIso}`);
                    setOverrides((prev) => {
                      const next = { ...prev };
                      delete next[dateIso];
                      return next;
                    });
                  }}
                  onOpenUploadFull={() => {
                    setUploadModalMode('full');
                    setUploadModalOpen(true);
                  }}
                  onOpenUploadOverride={() => {
                    setUploadModalMode('override');
                    setUploadModalOpen(true);
                  }}
                  onJumpToHomework={handleJumpToHomework}
                  onExportDay={(dateIso, title, lessons) =>
                    handleExportDaySchedule({ dateIso, title, lessons })
                  }
                  onExportLesson={(dateIso, lesson) =>
                    handleExportSingleLesson({ dateIso, lesson })
                  }
                  onExportBlock={(blockId, blockLabel, lessons, customText) =>
                    handleExportBlock('today', blockId, blockLabel, {
                      lessons,
                      customText,
                      dateIso: selectedScheduleDate,
                    })
                  }
                />
              )}

              {activeTab === 'todayTasks' && (
                <TodayTasksView
                  todayIso={todayIso}
                  todayLessons={todaySchedule.lessons}
                  items={items}
                  institutionProfile={institutionProfile}
                  editMode={editMode}
                  exportModeEnabled={exportModeEnabled}
                  blockLayout={getLayoutForTab('todayTasks')}
                  onMoveBlock={(blockId, dir) => handleMoveBlock('todayTasks', blockId, dir)}
                  onHideBlock={(blockId) => handleHideBlock('todayTasks', blockId)}
                  onRestoreBlock={(blockId) => handleRestoreBlock('todayTasks', blockId)}
                  onRestoreAllBlocks={() => handleRestoreAllBlocks('todayTasks')}
                  onExitEditMode={() => setEditMode(false)}
                  onAdjustBucket={handleAdjustWorkBucket}
                  onChangeStatus={handleChangeTaskStatus}
                  onChangeGrade={handleChangeTaskGrade}
                  onToggleSubtask={handleToggleSubtask}
                  onEditTask={(item) => {
                    setEditingItem(item);
                    setTaskModalOpen(true);
                  }}
                  onDeleteTask={handleDeleteTask}
                  onExportSingleTask={(item) =>
                    handleOpenExportModalSimple('single_or_selected', [item.id])
                  }
                  onExportBlock={(blockId, blockLabel, taskIds, customText) =>
                    handleExportBlock('todayTasks', blockId, blockLabel, {
                      taskIds,
                      customText,
                      dateIso: todayIso,
                    })
                  }
                  onAddTask={() => {
                    setEditingItem(null);
                    setTaskModalOpen(true);
                  }}
                  onOpenAllHomework={() => setActiveTab('homework')}
                />
              )}

              {activeTab === 'schedule' && (
                <FullScheduleView
                  weekSchedule={weekSchedule}
                  weekMeta={weekMeta}
                  overrides={overrides}
                  homeworkItems={items}
                  institutionProfile={institutionProfile}
                  editMode={editMode}
                  exportModeEnabled={exportModeEnabled}
                  blockLayout={getLayoutForTab('schedule')}
                  onMoveBlock={(blockId, dir) => handleMoveBlock('schedule', blockId, dir)}
                  onHideBlock={(blockId) => handleHideBlock('schedule', blockId)}
                  onRestoreBlock={(blockId) => handleRestoreBlock('schedule', blockId)}
                  onRestoreAllBlocks={() => handleRestoreAllBlocks('schedule')}
                  onExitEditMode={() => setEditMode(false)}
                  onJumpToHomework={handleJumpToHomework}
                  onOpenUploadFull={() => {
                    setUploadModalMode('full');
                    setUploadModalOpen(true);
                  }}
                  onOpenUploadOverride={() => {
                    setUploadModalMode('override');
                    setUploadModalOpen(true);
                  }}
                  onExportWeek={() => handleOpenExportModalSimple('schedule_only')}
                  onExportDay={(dayKey, title, lessons) =>
                    handleExportDaySchedule({ dayKey, title, lessons })
                  }
                  onExportLesson={(dayKey, lesson) =>
                    handleExportSingleLesson({ dayKey, lesson })
                  }
                  onExportBlock={(blockId, blockLabel, customText, lessons, overrideList) =>
                    handleExportBlock('schedule', blockId, blockLabel, {
                      customText,
                      lessons,
                      overrideList,
                    })
                  }
                />
              )}

              {activeTab === 'lectures' && (
                <EditableBlockShell
                  blockId="lecturesList"
                  label="Список конспектов и материалов"
                  editMode={false}
                  exportModeEnabled={exportModeEnabled}
                  isFirst
                  isLast
                  onMoveUp={() => {}}
                  onMoveDown={() => {}}
                  onHide={() => {}}
                  onDropBlock={() => {}}
                  onExportBlock={() =>
                    handleExportBlock('lectures', 'lecturesList', 'Список конспектов и материалов', {
                      lectures: Object.values(lecturesById),
                    })
                  }
                >
                  <LecturesListView
                    lectures={Object.values(lecturesById)}
                    exportModeEnabled={exportModeEnabled}
                    onExportLecture={handleExportSingleLecture}
                    onOpenLecture={handleOpenSavedLecture}
                    onDeleteLecture={handleDeleteSavedLecture}
                  />
                </EditableBlockShell>
              )}

          {activeTab === 'homework' && (
            <div className="space-y-3">
              <div
                role="tablist"
                aria-label="Подразделы Заданий"
                data-testid="unified-tasks-switcher"
                className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 dark:bg-slate-900"
              >
                {(
                  [
                    { id: 'tasks', label: 'Задания', count: stats.activeTasks },
                    { id: 'priorities', label: 'Приоритеты', count: todayTasksCount },
                    { id: 'lectures', label: 'Лекции', count: formattedLectures.length },
                  ] as const
                ).map((sub) => {
                  const isActive = unifiedTasksSection === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      data-testid={`unified-tasks-tab-${sub.id}`}
                      onClick={() => setUnifiedTasksSection(sub.id)}
                      className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                        isActive
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="truncate">{sub.label}</span>
                      <NumberBox
                        tone={isActive ? 'inverted' : 'neutral'}
                        size="xs"
                      >
                        {sub.count}
                      </NumberBox>
                    </button>
                  );
                })}
              </div>

              {unifiedTasksSection === 'priorities' && (
                <TodayTasksView
                  todayIso={todayIso}
                  todayLessons={todaySchedule.lessons}
                  items={items}
                  institutionProfile={institutionProfile}
                  editMode={editMode}
                  exportModeEnabled={exportModeEnabled}
                  blockLayout={getLayoutForTab('todayTasks')}
                  onMoveBlock={(blockId, dir) => handleMoveBlock('todayTasks', blockId, dir)}
                  onHideBlock={(blockId) => handleHideBlock('todayTasks', blockId)}
                  onRestoreBlock={(blockId) => handleRestoreBlock('todayTasks', blockId)}
                  onRestoreAllBlocks={() => handleRestoreAllBlocks('todayTasks')}
                  onExitEditMode={() => setEditMode(false)}
                  onAdjustBucket={handleAdjustWorkBucket}
                  onChangeStatus={handleChangeTaskStatus}
                  onChangeGrade={handleChangeTaskGrade}
                  onToggleSubtask={handleToggleSubtask}
                  onEditTask={(item) => {
                    setEditingItem(item);
                    setTaskModalOpen(true);
                  }}
                  onDeleteTask={handleDeleteTask}
                  onExportSingleTask={(item) =>
                    handleOpenExportModalSimple('single_or_selected', [item.id])
                  }
                  onExportBlock={(blockId, blockLabel, taskIds, customText) =>
                    handleExportBlock('todayTasks', blockId, blockLabel, {
                      taskIds,
                      customText,
                      dateIso: todayIso,
                    })
                  }
                  onAddTask={() => {
                    setEditingItem(null);
                    setTaskModalOpen(true);
                  }}
                  onOpenAllHomework={() => setUnifiedTasksSection('tasks')}
                />
              )}

              {unifiedTasksSection === 'lectures' && (
                <EditableBlockShell
                  blockId="lecturesList"
                  label="Список конспектов и материалов"
                  editMode={false}
                  exportModeEnabled={exportModeEnabled}
                  isFirst
                  isLast
                  onMoveUp={() => {}}
                  onMoveDown={() => {}}
                  onHide={() => {}}
                  onDropBlock={() => {}}
                  onExportBlock={() =>
                    handleExportBlock('lectures', 'lecturesList', 'Список конспектов и материалов', {
                      lectures: Object.values(lecturesById),
                    })
                  }
                >
                  <LecturesListView
                    lectures={Object.values(lecturesById)}
                    exportModeEnabled={exportModeEnabled}
                    onExportLecture={handleExportSingleLecture}
                    onOpenLecture={handleOpenSavedLecture}
                    onDeleteLecture={handleDeleteSavedLecture}
                  />
                </EditableBlockShell>
              )}

              {unifiedTasksSection === 'tasks' && (() => {
            const hwLayout = getLayoutForTab('homework');
            const hwMetaMap = new Map(DEFAULT_TAB_BLOCKS.homework.map((b) => [b.id, b]));
            const hwHiddenSet = new Set(hwLayout.hidden);
            const hwHiddenBlocks = hwLayout.hidden
              .map((id) => hwMetaMap.get(id))
              .filter((b): b is { id: string; label: string } => Boolean(b));
            const hwVisibleOrder = hwLayout.order.filter((id) => !hwHiddenSet.has(id));

            const hwBlocksContent: Record<string, ReactNode> = {
              categoryTabs: (
              /* Primary 3-Tab Split: Regular Homework, Debts, and Institution Activities */
              <div
                role="tablist"
                aria-label="Раздел: домашние задания, задолженности или дела в академии"
                data-testid="task-category-tabs"
 className="grid grid-cols-1 gap-2 rounded-xl bg-white p-1.5 md:grid-cols-3 dark:bg-slate-900"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={homeworkCategoryTab === 'homework'}
                  data-testid="task-category-tab-homework"
                  onClick={() => {
                    setHomeworkCategoryTab('homework');
                    setStatusFilter('Все');
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-left transition-colors ${
                    homeworkCategoryTab === 'homework'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950/70 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Домашние задания</div>
                    <div
                      className={`truncate text-xs ${
                        homeworkCategoryTab === 'homework'
                          ? 'text-blue-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      К паре: конспект, упражнения
                    </div>
                  </div>
                  <NumberBox
                    tone={homeworkCategoryTab === 'homework' ? 'inverted' : 'neutral'}
                    size="sm"
                    className="shrink-0 whitespace-nowrap"
                  >
                    {activeHomeworkCount} / {homeworkOnlyItems.length}
                  </NumberBox>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={homeworkCategoryTab === 'debt'}
                  data-testid="task-category-tab-debt"
                  onClick={() => {
                    setHomeworkCategoryTab('debt');
                    setStatusFilter('Все');
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-left transition-colors ${
                    homeworkCategoryTab === 'debt'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950/70 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Задолженности</div>
                    <div
                      className={`truncate text-xs ${
                        homeworkCategoryTab === 'debt'
                          ? 'text-blue-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Практические, контрольные, зачёты
                    </div>
                  </div>
                  <NumberBox
                    tone={homeworkCategoryTab === 'debt' ? 'inverted' : 'neutral'}
                    size="sm"
                    className="shrink-0 whitespace-nowrap"
                  >
                    {activeDebtCount} / {debtOnlyItems.length}
                  </NumberBox>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={homeworkCategoryTab === 'activity'}
                  data-testid="task-category-tab-activity"
                  onClick={() => {
                    setHomeworkCategoryTab('activity');
                    setStatusFilter('Все');
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-left transition-colors ${
                    homeworkCategoryTab === 'activity'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950/70 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{institutionProfile.activitiesTitle}</div>
                    <div
                      className={`truncate text-xs ${
                        homeworkCategoryTab === 'activity'
                          ? 'text-blue-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Экскурсии, занятия на трубе, секции
                    </div>
                  </div>
                  <NumberBox
                    tone={homeworkCategoryTab === 'activity' ? 'inverted' : 'neutral'}
                    size="sm"
                    className="shrink-0 whitespace-nowrap"
                  >
                    {activeActivityCount} / {activityOnlyItems.length}
                  </NumberBox>
                </button>
              </div>
              ),
              quickAdd: (
              <QuickAddTaskBar
                activeCategory={homeworkCategoryTab}
                availableSubjects={availableSubjects}
                referenceDate={referenceDate}
                onAddTask={handleQuickAddTask}
                onOpenDetailedModal={() => {
                  setEditingItem(null);
                  setTaskModalOpen(true);
                }}
              />
              ),
              summaryStrip: (
              <section
                aria-label="Сводка по разделу"
 className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-xs dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span>Активных задач</span>
                    <NumberBox tone="accent" size="sm" testId="kpi-active-tasks">
                      {categoryStats.activeTasks}
                    </NumberBox>
                  </span>
                  <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span>В работе</span>
                    <NumberBox tone="accent" size="sm" testId="kpi-in-progress-works">
                      {categoryStats.totalWorksInProgress}
                    </NumberBox>
                  </span>
                  <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span>Не сделано</span>
                    <NumberBox
                      tone={categoryStats.totalWorksNotDone > 0 ? 'danger' : 'neutral'}
                      size="sm"
                      testId="kpi-not-done-works"
                    >
                      {categoryStats.totalWorksNotDone}
                    </NumberBox>
                  </span>
                  <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span>Осталось всего</span>
                    <NumberBox tone="neutral" size="sm" testId="kpi-remaining-works">
                      {categoryStats.totalWorksRemaining}
                    </NumberBox>
                  </span>
                  <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <span>Завершено</span>
                    <NumberBox tone="success" size="sm" testId="kpi-completed-works">
                      {categoryStats.totalWorksCompleted}
                    </NumberBox>
                  </span>
                  {homeworkCategoryTab !== 'activity' &&
                    categoryGradeStats.averageNumeric !== null && (
                      <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                        <span>Средний балл</span>
                        <NumberBox
                          tone={
                            categoryGradeStats.averageNumeric >= 4
                              ? 'success'
                              : categoryGradeStats.averageNumeric >= 3
                                ? 'neutral'
                                : 'danger'
                          }
                          size="sm"
                          testId="kpi-average-grade"
                        >
                          {formatAverageGrade(categoryGradeStats.averageNumeric)}
                        </NumberBox>
                      </span>
                    )}
                  {homeworkCategoryTab !== 'activity' &&
                    categoryGradeStats.zachetCount > 0 && (
                      <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                        <span>Зачётов</span>
                        <NumberBox tone="success" size="sm" testId="kpi-zachet-count">
                          {categoryGradeStats.zachetCount}
                        </NumberBox>
                      </span>
                    )}
                </div>
                {nextDeadlineItem && (
                  <div className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    Ближайшее: <strong className="text-slate-800 dark:text-slate-200">{formatDateRu(nextDeadlineItem.dueDate)}</strong> ({nextDeadlineItem.subject})
                  </div>
                )}
              </section>
              ),
              controlsBar: (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="tablist"
                    aria-label="Режим отображения заданий"
                    className="inline-flex max-w-full flex-wrap rounded-lg bg-white p-1 dark:bg-slate-900"
                  >
                    {(
                      [
                        ['table', 'Список'],
                        ['timeline', 'По датам'],
                        ['subjects', 'По предметам'],
                      ] as Array<[ViewMode, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={homeworkSubView === id}
                        onClick={() => setHomeworkSubView(id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          homeworkSubView === id
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {homeworkSubView === 'table' && (
                    <div
                      role="tablist"
                      aria-label="Фильтр по статусу"
                      className="inline-flex max-w-full flex-wrap rounded-lg bg-white p-1 dark:bg-slate-900"
                    >
                      {(
                        [
                          'Все',
                          'В работе',
                          'Не сделано',
                          'Сдано',
                          'Не требуется',
                        ] as StatusFilter[]
                      ).map((tab) => {
                        const isSelected = statusFilter === tab;
                        const tabCount =
                          tab === 'Все'
                            ? currentCategoryItems.length
                            : currentCategoryItems.filter((item) =>
                                matchesStatusFilter(item, tab)
                              ).length;
                        return (
                          <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            onClick={() => setStatusFilter(tab)}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              isSelected
                                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            <span>{tab}</span>
                            <NumberBox
                              tone={
                                tab === 'В работе'
                                  ? 'accent'
                                  : tab === 'Сдано'
                                    ? 'success'
                                    : tab === 'Не сделано'
                                      ? 'danger'
                                      : 'neutral'
                              }
                              size="xs"
                            >
                              {tabCount}
                            </NumberBox>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {homeworkSubView === 'table' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="subject-filter-select" className="sr-only">
                      Фильтр по предмету
                    </label>
                    <select
                      id="subject-filter-select"
                      data-testid="subject-filter-select"
                      value={subjectJumpFilter ?? ''}
                      onChange={(e) => setSubjectJumpFilter(e.target.value || null)}
                      className="h-9 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="">Все предметы</option>
                      {availableSubjects.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="sort-select" className="sr-only">
                      Сортировка
                    </label>
                    <select
                      id="sort-select"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      className="h-9 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="importance">По важности</option>
                      <option value="dueDate">По дате</option>
                      <option value="subject">По предмету</option>
                    </select>

                    <div className="relative w-full sm:w-52">
                      <label htmlFor="search-tasks" className="sr-only">
                        Поиск по задачам
                      </label>
                      <Search
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="search-tasks"
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Поиск..."
                        className="h-9 w-full rounded-lg bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                )}
              </div>
              ),
              tasksContent: (
              <>
              {homeworkSubView === 'table' && (
                <HomeworkTable
                  items={sortedAndFilteredHomework}
                  urgencyRanks={urgencyRanks}
                  referenceDate={referenceDate}
                  availableSubjects={availableSubjects}
                  emptyTitle={
                    homeworkCategoryTab === 'homework'
                      ? 'В разделе «Домашние задания» пока пусто'
                      : homeworkCategoryTab === 'debt'
                        ? 'Задолженностей по текущим фильтрам не найдено'
                        : `В разделе «${institutionProfile.activitiesTitle}» пока пусто`
                  }
                  emptySubtitle={
                    homeworkCategoryTab === 'homework'
                      ? 'Напишите сверху, что нужно выучить или сделать, и при желании выберите предмет.'
                      : homeworkCategoryTab === 'debt'
                        ? 'Все долги закрыты или не подходят под выбранный фильтр.'
                        : 'Записывайте сюда экскурсии, кружки, секции, репетиции и внеучебные мероприятия.'
                  }
                  addButtonLabel={
                    homeworkCategoryTab === 'homework'
                      ? 'Добавить ДЗ'
                      : homeworkCategoryTab === 'debt'
                        ? 'Добавить задолженность'
                        : 'Добавить дело'
                  }
                  onAdjustBucket={handleAdjustWorkBucket}
                  onChangeStatus={handleChangeTaskStatus}
                  onChangeSubject={handleChangeTaskSubject}
                  onChangeCategory={handleChangeTaskCategory}
                  onChangeGrade={handleChangeTaskGrade}
                  onToggleSubtask={handleToggleSubtask}
                  onEdit={(item) => {
                    setEditingItem(item);
                    setTaskModalOpen(true);
                  }}
                  onDelete={handleDeleteTask}
                  onExportTask={
                    exportModeEnabled
                      ? (item) => handleOpenExportModalSimple('single_or_selected', [item.id])
                      : undefined
                  }
                  onResetFilters={() => {
                    setStatusFilter('Все');
                    setSearchQuery('');
                    setSubjectJumpFilter(null);
                  }}
                  onAddNew={() => {
                    setEditingItem(null);
                    setTaskModalOpen(true);
                  }}
                />
              )}

              {homeworkSubView === 'timeline' && (
                <DeadlineTimeline
                  items={sortHomeworkItems(currentCategoryItems, 'dueDate', referenceDate)}
                  urgencyRanks={urgencyRanks}
                  referenceDate={referenceDate}
                  onAdjustBucket={handleAdjustWorkBucket}
                  onChangeStatus={handleChangeTaskStatus}
                  onChangeGrade={handleChangeTaskGrade}
                  onEdit={(item) => {
                    setEditingItem(item);
                    setTaskModalOpen(true);
                  }}
                  onExportTask={
                    exportModeEnabled
                      ? (item) => handleOpenExportModalSimple('single_or_selected', [item.id])
                      : undefined
                  }
                />
              )}

              {homeworkSubView === 'subjects' && (
                <SubjectsView
                  items={sortHomeworkItems(currentCategoryItems, sortMode, referenceDate)}
                  urgencyRanks={urgencyRanks}
                  onAdjustBucket={handleAdjustWorkBucket}
                  onChangeStatus={handleChangeTaskStatus}
                  onChangeGrade={handleChangeTaskGrade}
                  onEdit={(item) => {
                    setEditingItem(item);
                    setTaskModalOpen(true);
                  }}
                  onExportTask={
                    exportModeEnabled
                      ? (item) => handleOpenExportModalSimple('single_or_selected', [item.id])
                      : undefined
                  }
                />
              )}
              </>
              ),
            };

            const hwBlockExportMap: Record<string, () => void> = {
              categoryTabs: () =>
                handleExportBlock('homework', 'categoryTabs', 'Разделы заданий', {
                  customText: `Домашние задания: ${homeworkOnlyItems.length} (активных ${activeHomeworkCount})\nЗадолженности: ${debtOnlyItems.length} (активных ${activeDebtCount})\n${institutionProfile.activitiesTitle}: ${activityOnlyItems.length} (активных ${activeActivityCount})`,
                }),
              quickAdd: () =>
                handleExportBlock('homework', 'quickAdd', 'Быстрое добавление задания', {
                  customText: `Текущий раздел: ${getTaskCategoryLabel(homeworkCategoryTab)}\nДоступные предметы: ${availableSubjects.join(', ') || 'нет'}`,
                }),
              summaryStrip: () =>
                handleExportBlock('homework', 'summaryStrip', 'Сводка по работам и оценкам', {
                  customText: `Раздел: ${getTaskCategoryLabel(homeworkCategoryTab)}\nАктивных задач: ${categoryStats.activeTasks}\nВ работе: ${categoryStats.totalWorksInProgress}\nНе сделано: ${categoryStats.totalWorksNotDone}\nЗавершено: ${categoryStats.totalWorksCompleted}${
                    categoryGradeStats.averageNumeric !== null
                      ? `\nСредний балл: ${formatAverageGrade(categoryGradeStats.averageNumeric)}`
                      : ''
                  }`,
                }),
              controlsBar: () =>
                handleExportBlock('homework', 'controlsBar', 'Фильтры и отфильтрованный список', {
                  taskIds: sortedAndFilteredHomework.map((i) => i.id),
                  customText: `Фильтр статуса: ${statusFilter}${subjectJumpFilter ? ` · Предмет: ${subjectJumpFilter}` : ''}${searchQuery ? ` · Поиск: ${searchQuery}` : ''}`,
                }),
              tasksContent: () =>
                handleExportBlock('homework', 'tasksContent', 'Список заданий раздела', {
                  taskIds: (homeworkSubView === 'table'
                    ? sortedAndFilteredHomework
                    : currentCategoryItems
                  ).map((i) => i.id),
                }),
            };

            return (
              <div className="space-y-3" data-testid="homework-tab-view">
                {editMode && (
                  <BlockEditBanner
                    hiddenBlocks={hwHiddenBlocks}
                    onRestoreBlock={(id) => handleRestoreBlock('homework', id)}
                    onRestoreAll={() => handleRestoreAllBlocks('homework')}
                    onExitEditMode={() => setEditMode(false)}
                  />
                )}
                {hwVisibleOrder.map((blockId, idx) => {
                  const meta = hwMetaMap.get(blockId);
                  const content = hwBlocksContent[blockId];
                  if (!meta || !content) return null;
                  return (
                    <EditableBlockShell
                      key={blockId}
                      blockId={blockId}
                      label={meta.label}
                      editMode={editMode}
                      exportModeEnabled={exportModeEnabled}
                      isFirst={idx === 0}
                      isLast={idx === hwVisibleOrder.length - 1}
                      onMoveUp={() => handleMoveBlock('homework', blockId, 'up')}
                      onMoveDown={() => handleMoveBlock('homework', blockId, 'down')}
                      onHide={() => handleHideBlock('homework', blockId)}
                      onDropBlock={(src, target) => handleMoveBlock('homework', src, target)}
                      onExportBlock={hwBlockExportMap[blockId]}
                    >
                      {content}
                    </EditableBlockShell>
                  );
                })}
              </div>
            );
          })()}
            </div>
          )}

          {activeTab === 'summary' && (
            <SummaryTabView
              institutionProfile={institutionProfile}
              stats={stats}
              absenceStats={absenceStats}
              lecturesCount={formattedLectures.length}
              todayLessonsCount={todaySchedule.lessons.length}
              weekLessonsCount={countScheduleLessons(weekSchedule)}
              todayTasksCount={todayTasksCount}
              items={items}
              lectures={Object.values(lecturesById)}
              attendance={attendance}
              weekSchedule={weekSchedule}
              overrides={overrides}
              weekMeta={weekMeta}
              referenceDate={referenceDate}
              summaryOrder={sidebarLayout.summaryOrder}
              hiddenSummary={sidebarLayout.hiddenSummary}
              onSelectSummaryItem={handleSelectSidebarSummary}
              onJumpToSubject={handleJumpToHomework}
              onOpenHomeworkFilter={({ category, status, subject }) => {
                setSubjectJumpFilter(subject ?? null);
                setSearchQuery('');
                setHomeworkSubView('table');
                setStatusFilter(status ?? 'Все');
                if (category) {
                  setHomeworkCategoryTab(category);
                } else if (status && status !== 'Все') {
                  const matchedTab = findTabWithTask((i) => i.status === status);
                  if (matchedTab && matchedTab !== homeworkCategoryTab) {
                    setHomeworkCategoryTab(matchedTab);
                  }
                }
                setActiveLectureId(null);
                setActiveTab('homework');
              }}
              onOpenLectures={() => {
                setActiveLectureId(null);
                setActiveTab('lectures');
              }}
              onOpenTodayTasks={() => {
                setActiveLectureId(null);
                setActiveTab('todayTasks');
              }}
              onOpenSchedule={() => {
                setActiveLectureId(null);
                setActiveTab('schedule');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              groupName={groupName}
              institutionProfile={institutionProfile}
              weekSchedule={weekSchedule}
              weekMeta={weekMeta}
              overrides={overrides}
              themeMode={themeMode}
              accentPalette={accentPalette}
              customAccentHex={customAccentHex}
              customThemeColors={customThemeColors}
              uiScale={uiScale}
              commuteMinutes={commuteMinutes}
              commuteByCampus={commuteByCampus}
              userLocation={userLocation}
              institutionLocation={institutionLocation}
              transitStops={transitStops}
              stopArrivalsById={stopArrivalsById}
              isRefreshingTransit={isRefreshingTransit}
              firstInPersonLesson={firstInPersonLesson}
              notificationSettings={notificationSettings}
              notificationPermission={notificationPermission}
              notificationStatusMessage={notificationStatusMessage}
              sampleNotificationLessons={todaySchedule.lessons}
              lessonWidgetData={lessonWidgetData}
              tasksWidgetData={tasksWidgetData}
              pinnedWebWidgets={pinnedWebWidgets}
              editMode={editMode}
              blockLayout={getLayoutForTab('settings')}
              onMoveBlock={(blockId, dir) => handleMoveBlock('settings', blockId, dir)}
              onHideBlock={(blockId) => handleHideBlock('settings', blockId)}
              onRestoreBlock={(blockId) => handleRestoreBlock('settings', blockId)}
              onRestoreAllBlocks={() => handleRestoreAllBlocks('settings')}
              onExitEditMode={() => setEditMode(false)}
              sessionSnapshot={{
                groupName,
                institutionProfile,
                activeTab,
                selectedScheduleDate,
                todayIso,
                themeMode,
                accentPalette,
                uiScale,
                commuteMinutes,
                commuteByCampus,
                hasUserLocation: Boolean(userLocation),
                hasInstitutionLocation: Boolean(institutionLocation),
                transitStopsCount: transitStops.length,
                notificationSettings,
                notificationPermission,
                hasAndroidBridge: Boolean(getAndroidBridge()),
                pinnedWebWidgets,
                homeworkCategoryTab,
                homeworkStats: stats,
                absenceStats,
                weekLessonsCount: countScheduleLessons(weekSchedule),
                overridesDates: Object.keys(overrides),
                lecturesCount: formattedLectures.length,
                openLectureTabsCount: openLectureTabs.length,
              }}
              onChangeGroupName={(name) => {
                logSessionEvent('action', 'settings', `Изменена группа/класс: ${name}`);
                setGroupName(name);
              }}
              onChangeInstitutionProfile={(nextProfile) => {
                logSessionEvent('action', 'settings', `Изменено заведение: ${nextProfile.name}`);
                setInstitutionProfile(normalizeInstitutionProfile(nextProfile));
              }}
              onChangeThemeMode={(mode) => {
                logSessionEvent('action', 'settings', `Изменена тема: ${mode}`);
                setThemeMode(mode);
              }}
              onChangeAccentPalette={(palette) => {
                logSessionEvent('action', 'settings', `Изменён цвет акцента: ${palette}`);
                setAccentPalette(palette);
              }}
              onChangeCustomAccentHex={(hex) => {
                setCustomAccentHex(normalizeHexColor(hex, DEFAULT_CUSTOM_ACCENT_HEX));
              }}
              onChangeCustomThemeColors={(colors) => {
                setCustomThemeColors(normalizeCustomThemeColors(colors));
              }}
              onChangeUiScale={(next) => {
                const clamped = clampUiScale(next);
                logSessionEvent('action', 'settings', `Изменён масштаб букв и цифр: ${clamped}%`);
                setUiScale(clamped);
              }}
              onChangeCommuteMinutes={(minutes) => {
                const clamped = clampCommuteMinutes(minutes);
                logSessionEvent('action', 'settings', `Время дороги до заведения: ${clamped} мин`);
                setCommuteMinutes(clamped);
              }}
              onChangeCampusCommute={handleChangeCampusCommute}
              onChangeUserLocation={(loc) => {
                logSessionEvent(
                  'action',
                  'settings',
                  loc ? `Обновлена точка «Дом»: ${loc.address}` : 'Сброшена точка «Дом»'
                );
                setUserLocation(loc ? normalizeUserLocationSetting(loc) : null);
              }}
              onChangeInstitutionLocation={(loc) => {
                logSessionEvent(
                  'action',
                  'settings',
                  loc
                    ? `Обновлена точка «Учебное заведение»: ${loc.address}`
                    : 'Сброшена точка «Учебное заведение»'
                );
                setInstitutionLocation(loc ? normalizeInstitutionLocationSetting(loc) : null);
              }}
              onChangeTransitStops={(stops) => {
                const normalized = normalizeTransitStops(stops);
                logSessionEvent(
                  'action',
                  'settings',
                  `Обновлены остановки (${normalized.length})`
                );
                setTransitStops(normalized);
              }}
              onRefreshTransitArrivals={() => {
                void refreshTransitArrivals();
              }}
              onChangeNotificationSettings={(next) => {
                const normalized = normalizeNotificationSettings(next);
                logSessionEvent(
                  'action',
                  'settings',
                  `Уведомления о начале пар: ${normalized.enabled ? 'вкл' : 'выкл'}`
                );
                setNotificationSettings(normalized);
                if (!normalized.enabled) {
                  setNotificationStatusMessage(null);
                }
              }}
              onRequestNotificationPermission={() => {
                void handleRequestNotificationPermission();
              }}
              onSendTestNotification={() => {
                void handleSendTestNotification();
              }}
              onTogglePinWebWidget={handleTogglePinWebWidget}
              onOpenStandaloneWidget={handleOpenStandaloneWidget}
              onOpenExportModal={(scope) => handleOpenExportModalSimple(scope)}
              exportModeEnabled={exportModeEnabled}
              onToggleExportMode={(enabled) => {
                logSessionEvent(
                  'action',
                  'settings',
                  `Режим экспорта в интерфейсе: ${enabled ? 'вкл' : 'выкл'}`
                );
                setExportModeEnabled(enabled);
              }}
              onExportBlock={(blockId, blockLabel, customText) =>
                handleExportBlock('settings', blockId, blockLabel, { customText })
              }
              onStartTutorial={() => setTutorialOpen(true)}
              onOpenLegalModal={() => setLegalModalOpen(true)}
              onJumpToToday={() => {
                setSelectedScheduleDate(todayIso);
                setActiveTab('today');
              }}
              onJumpToHomework={() => {
                setHomeworkCategoryTab(
                  activeHomeworkCount > 0
                    ? 'homework'
                    : activeDebtCount > 0
                      ? 'debt'
                      : 'activity'
                );
                setHomeworkSubView('table');
                setStatusFilter('В работе');
                setActiveTab('homework');
              }}
              onDeleteLessonKeys={handleDeleteLessonKeys}
              onRestoreDefaultSchedule={handleRestoreDefaultSchedule}
              lectures={Object.values(lecturesById)}
              homeworkItems={items}
              onDeleteLectureIds={handleDeleteLectureIds}
              onDeleteHomeworkIds={handleDeleteHomeworkIds}
              animationLevel={animationLevel}
              onChangeAnimationLevel={setAnimationLevel}
              animationSpeed={animationSpeed}
              onChangeAnimationSpeed={setAnimationSpeed}
              fontFamily={fontFamily}
              onChangeFontFamily={setFontFamily}
              googleAccount={googleAccount}
              aiAccountStatuses={effectiveAiStatuses}
              aiManualAccounts={aiManualAccounts}
              pcWorkspaceDir={pcWorkspaceDir}
              onChangeGoogleAccount={setGoogleAccount}
              onChangeAiManualAccount={handleChangeAiManualAccount}
              onRefreshAiStatuses={refreshAiDesktopStatuses}
              onSelectAiProvider={handleSelectAiProvider}
              onOpenAiBridge={() => setAiBridgeOpen(true)}
              onChangePcWorkspaceDir={setPcWorkspaceDir}
            />
          )}

          {visibleCustomBlocksForTab.length > 0 && (
            <div className="mt-3 space-y-3" data-testid="custom-blocks-container">
              {visibleCustomBlocksForTab.map((cb) => (
                <CustomBlockCard
                  key={cb.id}
                  block={cb}
                  editMode={editMode && canEditBlocksOnTab}
                  onUpdate={handleUpdateCustomBlock}
                  onHide={handleHideCustomBlock}
                />
              ))}
            </div>
          )}

            </>
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <VisualEditorOverlay
        workspaceRef={workspaceRef}
        viewKey={visualViewKey}
        editMode={editMode && canEditBlocksOnTab}
        smartGuidesEnabled={smartGuidesEnabled}
        onToggleSmartGuides={() => setSmartGuidesEnabled((v) => !v)}
        layoutMap={mergedVisualLayoutMap}
        onUpdateElementTransform={handleUpdateVisualElementTransform}
        onResetViewLayout={handleResetVisualViewLayout}
        onExitEditMode={() => setEditMode(false)}
        customTabLabels={customTabLabels}
        defaultTabLabels={defaultTabLabels}
        onChangeCustomTabLabels={(nextLabels) => {
          const cleaned: CustomTabLabels = {};
          for (const [k, v] of Object.entries(nextLabels)) {
            if (typeof v === 'string' && v.trim().length > 0) {
              cleaned[k as MainTab] = v.slice(0, 40);
            }
          }
          setCustomTabLabels(cleaned);
        }}
        sidebarLayout={sidebarLayout}
        summaryItemLabels={summaryItemLabels}
        onMoveSidebarSection={handleMoveSidebarSection}
        onToggleHideSidebarSection={handleToggleHideSidebarSection}
        onMoveSidebarNav={handleMoveSidebarNav}
        onToggleHideSidebarNav={handleToggleHideSidebarNav}
        onMoveSidebarSummary={handleMoveSidebarSummary}
        onToggleHideSidebarSummary={handleToggleHideSidebarSummary}
        onRestoreSidebarLayout={handleRestoreSidebarLayout}
        adminUnlocked={adminLabUnlocked}
        changeCount={unsavedEditorChangeCards.length}
        hiddenElements={hiddenVisualElements}
        hiddenBlocks={allHiddenBlocks}
        hiddenCustomBlocks={hiddenCustomBlocks}
        onRestoreHiddenElement={handleRestoreHiddenVisualElement}
        onRestoreHiddenBlock={(tab, blockId) => handleRestoreBlock(tab as MainTab, blockId)}
        onRestoreCustomBlock={handleRestoreCustomBlock}
        onCreateCustomBlock={handleCreateCustomBlock}
        onRestoreAllHidden={handleRestoreAllHiddenItems}
        onSwapSidebarNav={handleSwapSidebarNav}
        onSwapSidebarSummary={handleSwapSidebarSummary}
        onSwapPageBlocks={handleSwapPageBlocks}
        onOpenWishesModal={() => setWishesModalOpen(true)}
        canUndo={editorUndoStackRef.current.length > 0}
        canRedo={editorRedoStackRef.current.length > 0}
        onUndo={handleEditorUndo}
        onRedo={handleEditorRedo}
      />

      <EditorWishesModal
        isOpen={wishesModalOpen}
        cards={unsavedEditorChangeCards}
        onClose={() => setWishesModalOpen(false)}
        onSavedSuccess={(savedCards) => {
          const next = new Set(savedEditorSignatures);
          for (const card of savedCards) {
            next.add(computeEditorCardSignature(card));
          }
          setSavedEditorSignatures(Array.from(next));
        }}
      />

      <ScheduleUploadModal
        isOpen={uploadModalOpen}
        initialMode={uploadModalMode}
        initialDate={
          uploadModalMode === 'override'
            ? selectedScheduleDate === todayIso
              ? addDaysToIsoDate(todayIso, 1)
              : selectedScheduleDate
            : todayIso
        }
        groupName={groupName}
        weekSchedule={weekSchedule}
        weekMeta={weekMeta}
        overrides={overrides}
        onClose={() => setUploadModalOpen(false)}
        onChangeGroupName={setGroupName}
        onApplyFullSchedule={(newSchedule, meta) => {
          logSessionEvent('action', 'schedule', 'Применено новое недельное расписание', meta);
          setWeekSchedule(newSchedule);
          const fallbackRange = getWeekRangeIso(todayIso);
          setWeekMeta({
            weekStart: meta?.weekStart || fallbackRange.weekStart,
            weekEnd: meta?.weekEnd || fallbackRange.weekEnd,
            uploadedAt: todayIso,
          });
          setActiveTab('today');
        }}
        onApplyDayOverride={(override) => {
          logSessionEvent('action', 'schedule', `Применена замена дня на ${override.date}`, {
            label: override.label,
            lessonsCount: override.lessons.length,
          });
          setOverrides((prev) => ({ ...prev, [override.date]: override }));
          setSelectedScheduleDate(override.date);
          setActiveTab('today');
        }}
      />

      <TaskModal
        isOpen={taskModalOpen}
        editingItem={editingItem}
        defaultCategory={homeworkCategoryTab}
        availableSubjects={availableSubjects}
        todayIso={todayIso}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
      />

      <ExportImportModal
        isOpen={exportModalState.open}
        initialScope={exportModalState.scope}
        initialSelectedTaskIds={exportModalState.selectedTaskIds}
        dayContext={exportModalState.dayContext}
        lessonContext={exportModalState.lessonContext}
        tabContext={exportModalState.tabContext}
        blockContext={exportModalState.blockContext}
        lectureContext={exportModalState.lectureContext}
        homeworkItems={items}
        weekSchedule={weekSchedule}
        weekMeta={weekMeta}
        overrides={overrides}
        groupName={groupName}
        institutionProfile={institutionProfile}
        settingsPayload={{
          themeMode,
          accentPalette,
          customAccentHex,
          customThemeColors,
          uiScale,
          commuteMinutes,
          customTabLabels,
          notificationSettings,
        }}
        onClose={() =>
          setExportModalState((prev) => ({
            ...prev,
            open: false,
          }))
        }
        onApplyImport={handleApplyImport}
      />

      <OnboardingTutorial
        isOpen={tutorialOpen}
        onNavigateTab={(tab) => {
          if (tab === 'deepseek') {
            handleSelectAiProvider(selectedAiProvider);
          } else {
            setActiveTab(tab);
          }
        }}
        onComplete={handleFinishTutorial}
        onSkip={handleFinishTutorial}
      />

      <LegalModal
        isOpen={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
      />

      {!isDesktopApp() && (
        <AiProviderOverlay
          isOpen={aiOverlayOpen}
          providerId={selectedAiProvider}
          onChangeProvider={handleSelectAiProvider}
          onClose={() => setAiOverlayOpen(false)}
          todayIso={todayIso}
          groupName={groupName}
          homeworkItems={items}
          todayLessons={todaySchedule.lessons}
          lectures={Object.values(lecturesById)}
          onOpenAiBridge={() => setAiBridgeOpen(true)}
        />
      )}

      <AddCustomAiModal
        isOpen={addCustomAiOpen}
        onClose={() => setAddCustomAiOpen(false)}
        onSave={(entry) => {
          setCustomAis((prev) => [entry, ...prev]);
          setAiOverlayOpen(false);
          setDeepSeekOpen(false);
          setActiveCustomAiId(entry.id);
        }}
      />

      <CustomAiWorkspace
        isOpen={Boolean(activeCustomAiId)}
        ai={customAis.find((a) => a.id === activeCustomAiId) || null}
        chats={customAiChats}
        onClose={() => setActiveCustomAiId(null)}
        onUpdateAi={(updated) => {
          setCustomAis((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        }}
        onDeleteAi={(aiId) => {
          setCustomAis((prev) => prev.filter((a) => a.id !== aiId));
          setCustomAiChats((prev) => prev.filter((c) => c.aiId !== aiId));
          setActiveCustomAiId((prev) => (prev === aiId ? null : prev));
        }}
        onChangeChats={setCustomAiChats}
        todayIso={todayIso}
        groupName={groupName}
        homeworkItems={items}
        todayLessons={todaySchedule.lessons}
        lectures={Object.values(lecturesById)}
      />

      <AiActionBridgeModal
        isOpen={aiBridgeOpen}
        onClose={() => setAiBridgeOpen(false)}
        todayIso={todayIso}
        groupName={groupName}
        todayLessons={todaySchedule.lessons}
        homeworkItems={items}
        lectures={Object.values(lecturesById)}
        pcWorkspaceDir={pcWorkspaceDir}
        onChangePcWorkspaceDir={setPcWorkspaceDir}
        onExecuteAction={handleExecuteAiAction}
      />

      <ActionToast
        toast={actionToast}
        onDismiss={() => setActionToast(null)}
        onOpenFolder={handleOpenToastFolder}
        disableAnimations={editMode}
      />

      <OfflineIndicator />
    </div>
    </MotionConfig>
  );
}
