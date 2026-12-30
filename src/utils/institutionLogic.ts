import type {
  CustomTabLabels,
  InstitutionPreset,
  InstitutionProfile,
  MainTab,
} from '../types/schedule';

export interface InstitutionPresetMeta {
  preset: InstitutionPreset;
  label: string;
  shortDesc: string;
  profile: InstitutionProfile;
}

export const INSTITUTION_PRESETS: InstitutionPresetMeta[] = [
  {
    preset: 'academy',
    label: 'Академия / Техникум',
    shortDesc: 'Пары, учебная группа, преподаватель',
    profile: {
      preset: 'academy',
      name: 'Академия',
      unitSingular: 'пара',
      unitGenitive: 'пары',
      unitPlural: 'пар',
      groupLabel: 'Учебная группа',
      educatorLabel: 'Преподаватель',
      activitiesTitle: 'Дела в академии',
    },
  },
  {
    preset: 'college',
    label: 'Колледж',
    shortDesc: 'Пары, группа, преподаватель',
    profile: {
      preset: 'college',
      name: 'Колледж',
      unitSingular: 'пара',
      unitGenitive: 'пары',
      unitPlural: 'пар',
      groupLabel: 'Учебная группа',
      educatorLabel: 'Преподаватель',
      activitiesTitle: 'Дела в колледже',
    },
  },
  {
    preset: 'school',
    label: 'Школа',
    shortDesc: 'Уроки, класс, учитель',
    profile: {
      preset: 'school',
      name: 'Школа',
      unitSingular: 'урок',
      unitGenitive: 'урока',
      unitPlural: 'уроков',
      groupLabel: 'Класс',
      educatorLabel: 'Учитель',
      activitiesTitle: 'Дела в школе',
    },
  },
  {
    preset: 'gymnasium',
    label: 'Гимназия',
    shortDesc: 'Уроки, класс, учитель',
    profile: {
      preset: 'gymnasium',
      name: 'Гимназия',
      unitSingular: 'урок',
      unitGenitive: 'урока',
      unitPlural: 'уроков',
      groupLabel: 'Класс',
      educatorLabel: 'Учитель',
      activitiesTitle: 'Дела в гимназии',
    },
  },
  {
    preset: 'lyceum',
    label: 'Лицей',
    shortDesc: 'Уроки/пары, класс, учитель',
    profile: {
      preset: 'lyceum',
      name: 'Лицей',
      unitSingular: 'урок',
      unitGenitive: 'урока',
      unitPlural: 'уроков',
      groupLabel: 'Класс / группа',
      educatorLabel: 'Учитель',
      activitiesTitle: 'Дела в лицее',
    },
  },
  {
    preset: 'university',
    label: 'Университет / ВУЗ',
    shortDesc: 'Пары, группа, преподаватель',
    profile: {
      preset: 'university',
      name: 'Университет',
      unitSingular: 'пара',
      unitGenitive: 'пары',
      unitPlural: 'пар',
      groupLabel: 'Академическая группа',
      educatorLabel: 'Преподаватель',
      activitiesTitle: 'Дела в вузе',
    },
  },
  {
    preset: 'custom',
    label: 'Своё название',
    shortDesc: 'Любое учебное заведение',
    profile: {
      preset: 'custom',
      name: 'Учебное заведение',
      unitSingular: 'урок',
      unitGenitive: 'урока',
      unitPlural: 'уроков',
      groupLabel: 'Класс / группа',
      educatorLabel: 'Преподаватель',
      activitiesTitle: 'Внеучебные дела',
    },
  },
];

export const DEFAULT_INSTITUTION_PROFILE: InstitutionProfile =
  INSTITUTION_PRESETS[0].profile;

export function getPresetProfile(preset: InstitutionPreset): InstitutionProfile {
  const found = INSTITUTION_PRESETS.find((item) => item.preset === preset);
  return found ? { ...found.profile } : { ...DEFAULT_INSTITUTION_PROFILE };
}

export function normalizeInstitutionProfile(raw: unknown): InstitutionProfile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_INSTITUTION_PROFILE };
  }
  const obj = raw as Partial<InstitutionProfile>;
  const validPreset =
    INSTITUTION_PRESETS.find((p) => p.preset === obj.preset)?.preset ?? 'academy';
  const base = getPresetProfile(validPreset);
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : base.name;
  const activitiesTitle =
    typeof obj.activitiesTitle === 'string' && obj.activitiesTitle.trim()
      ? obj.activitiesTitle.trim()
      : validPreset === 'custom'
        ? `Дела (${name})`
        : base.activitiesTitle;
  return {
    preset: validPreset,
    name,
    unitSingular:
      typeof obj.unitSingular === 'string' && obj.unitSingular.trim()
        ? obj.unitSingular.trim()
        : base.unitSingular,
    unitGenitive:
      typeof obj.unitGenitive === 'string' && obj.unitGenitive.trim()
        ? obj.unitGenitive.trim()
        : base.unitGenitive,
    unitPlural:
      typeof obj.unitPlural === 'string' && obj.unitPlural.trim()
        ? obj.unitPlural.trim()
        : base.unitPlural,
    groupLabel:
      typeof obj.groupLabel === 'string' && obj.groupLabel.trim()
        ? obj.groupLabel.trim()
        : base.groupLabel,
    educatorLabel:
      typeof obj.educatorLabel === 'string' && obj.educatorLabel.trim()
        ? obj.educatorLabel.trim()
        : base.educatorLabel,
    activitiesTitle,
  };
}

export function pluralLessonUnit(count: number, profile: InstitutionProfile): string {
  const abs = Math.abs(Math.round(count));
  const m100 = abs % 100;
  const m10 = abs % 10;
  if (m100 >= 11 && m100 <= 14) return `${count} ${profile.unitPlural}`;
  if (m10 === 1) return `${count} ${profile.unitSingular}`;
  if (m10 >= 2 && m10 <= 4) return `${count} ${profile.unitGenitive}`;
  return `${count} ${profile.unitPlural}`;
}

export function getUnitGenitiveShort(profile: InstitutionProfile): string {
  return profile.unitPlural;
}

export function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function getDefaultTabLabels(
  profile: InstitutionProfile
): Record<MainTab, string> {
  return {
    today: profile.unitSingular === 'урок' ? 'Уроки' : 'Пары',
    todayTasks: 'Приоритеты',
    schedule: 'Расписание',
    lectures: 'Лекции',
    homework: 'Задания',
    summary: 'Сводка',
    settings: 'Настройки',
    deepseek: 'Нейросети',
  };
}

export function resolveTabLabel(
  tab: MainTab,
  customLabels: CustomTabLabels,
  profile: InstitutionProfile
): string {
  const custom = customLabels[tab]?.trim();
  if (custom) return custom;
  return getDefaultTabLabels(profile)[tab];
}

export function normalizeCustomTabLabels(raw: unknown): CustomTabLabels {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const allowed: MainTab[] = [
    'today',
    'todayTasks',
    'schedule',
    'lectures',
    'homework',
    'summary',
    'settings',
    'deepseek',
  ];
  const out: CustomTabLabels = {};
  for (const key of allowed) {
    const val = (raw as Record<string, unknown>)[key];
    if (typeof val === 'string' && val.trim()) {
      out[key] = val.trim().slice(0, 40);
    }
  }
  return out;
}
