export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type MainTab =
  | 'today'
  | 'todayTasks'
  | 'schedule'
  | 'lectures'
  | 'homework'
  | 'summary'
  | 'settings'
  | 'deepseek';

export type ThemeMode = 'auto' | 'black' | 'gray' | 'white' | 'custom';

export type AccentPaletteId =
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'teal'
  | 'slate'
  | 'custom';

export interface CustomThemeColors {
  bg: string;
  card: string;
  text: string;
}

export type InstitutionPreset =
  | 'academy'
  | 'college'
  | 'school'
  | 'gymnasium'
  | 'lyceum'
  | 'university'
  | 'custom';

export interface InstitutionProfile {
  preset: InstitutionPreset;
  /** Displayed institution type or custom name, e.g. "Гимназия № 12", "Колледж", "Академия" */
  name: string;
  /** Singular nominative lesson unit: "пара" or "урок" */
  unitSingular: string;
  /** Genitive singular (2..4): "пары" or "урока" */
  unitGenitive: string;
  /** Genitive plural (5+): "пар" or "уроков" */
  unitPlural: string;
  /** Group or class field label: "Учебная группа" or "Класс" */
  groupLabel: string;
  /** Educator label: "Преподаватель" or "Учитель" */
  educatorLabel: string;
  /** Extracurricular tab label: "Дела в академии", "Дела в школе", etc. */
  activitiesTitle: string;
}

export type CustomTabLabels = Partial<Record<MainTab, string>>;

export interface TabBlockLayout {
  order: string[];
  hidden: string[];
}

export type LayoutConfigMap = Partial<Record<MainTab, TabBlockLayout>>;

export interface LessonEntry {
  id: string;
  pairNumber?: number; // Slot in institution timetable grid (e.g. 2 пара / 2 урок)
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  subject: string;
  rawRoom: string; // e.g., "407 Ф", "213 У-7А", "205 У-11", "205 У-7М", "Д", or "каб. 24"
  teacher?: string;
}

export interface NumberedLesson extends LessonEntry {
  lessonNumber: number; // Timetable slot number (e.g. 2 пара / 2 урок)
  studentOrder: number; // 1-based sequential order for the student on that day (1., 2., 3...)
  campus: string;
  buildingCode: string | null;
  room: string;
}

export type WeekSchedule = Record<WeekdayKey, LessonEntry[]>;

export interface DayOverride {
  date: string; // YYYY-MM-DD
  label: string;
  lessons: LessonEntry[];
}

export interface AttendanceStatus {
  absent: boolean; // Не был (1 пара = 1 час)
  certificate: boolean; // Справка
  present?: boolean; // Legacy field ignored for absence count
}

/** Keyed by `${dateIso}::${lessonId}` */
export type AttendanceMap = Record<string, AttendanceStatus>;

export interface ScheduleWeekMeta {
  weekStart: string; // YYYY-MM-DD
  weekEnd: string; // YYYY-MM-DD
  uploadedAt: string; // YYYY-MM-DD
}

export type LectureAttachmentKind = 'photo' | 'text' | 'audio' | 'video' | 'file';

export interface LectureAttachmentMeta {
  id: string;
  lectureId: string;
  kind: LectureAttachmentKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string; // ISO datetime
  textPreview?: string;
}

export interface LectureRecord {
  id: string; // `${dateIso}::${lessonId}`
  dateIso: string; // YYYY-MM-DD
  lessonId: string;
  pairNumber: number;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  subject: string;
  teacher?: string;
  notes: string;
  attachments: LectureAttachmentMeta[];
  createdAt: string; // ISO datetime
  updatedAt: string; // ISO datetime
}

export interface OpenLectureTab {
  lectureId: string;
  dateIso: string;
  lessonId: string;
  pairNumber: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  overlayShowStudentOrder?: boolean;
  overlayShowSubject?: boolean;
  overlayShowCampus?: boolean;
  overlayShowRoom?: boolean;
  fullShowPairNumber?: boolean;
  fullShowStudentOrder?: boolean;
  fullShowCampus?: boolean;
  fullShowRoom?: boolean;
  fullShowTeacher?: boolean;
  fullShowTimeAndCountdown?: boolean;
  customTitlePrefix?: string;
  customFooterNote?: string;
}

export type StandaloneWidgetType = 'lesson' | 'tasks';
