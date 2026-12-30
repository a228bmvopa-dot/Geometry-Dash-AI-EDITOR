import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '../data/initialSchedule';
import type { HomeworkItem } from '../types/homework';
import type {
  AccentPaletteId,
  CustomTabLabels,
  CustomThemeColors,
  DayOverride,
  InstitutionProfile,
  LectureRecord,
  MainTab,
  NotificationSettings,
  NumberedLesson,
  ScheduleWeekMeta,
  ThemeMode,
  WeekSchedule,
} from '../types/schedule';
import {
  formatDateRu,
  getCompletedDisplay,
  getEffectiveTaskGrade,
  getInProgressDisplay,
  getNotDoneDisplay,
  getTaskCategory,
  getTaskCategoryLabel,
  sortHomeworkItems,
} from './homeworkLogic';
import {
  formatRoomDisplay,
  getEffectiveDaySchedule,
  matchHomeworkForSubject,
  normalizeAndNumberLessons,
} from './scheduleLogic';

export type ExportScope =
  | 'single_or_selected'
  | 'homework_all'
  | 'schedule_only'
  | 'day_schedule'
  | 'single_lesson'
  | 'tab_snapshot'
  | 'block_snapshot'
  | 'single_lecture'
  | 'everything';

export type ExportFormat = 'txt' | 'json' | 'csv';

export interface ExportDayContext {
  title: string;
  dateIso?: string;
  weekdayLabel?: string;
  lessons: NumberedLesson[];
}

export interface ExportLessonContext {
  title: string;
  dateIso?: string;
  weekdayLabel?: string;
  lesson: NumberedLesson;
  linkedHomework?: HomeworkItem[];
}

export interface ExportTabContext {
  tabId: MainTab;
  tabLabel: string;
  todayIso: string;
  selectedDate: string;
  lectures?: LectureRecord[];
}

export interface ExportBlockContext {
  tabId: MainTab;
  tabLabel: string;
  blockId: string;
  blockLabel: string;
  customText?: string;
  taskIds?: string[];
  lessons?: NumberedLesson[];
  overrideList?: DayOverride[];
  lectures?: LectureRecord[];
  dateIso?: string;
}

export interface ExportLectureContext {
  lecture: LectureRecord;
  sameDayNumber: number | null;
}

export interface ExportDataInput {
  scope: ExportScope;
  selectedTaskIds?: string[];
  homeworkItems: HomeworkItem[];
  weekSchedule: WeekSchedule;
  weekMeta: ScheduleWeekMeta;
  overrides: Record<string, DayOverride>;
  groupName: string;
  institutionProfile: InstitutionProfile;
  settingsPayload?: {
    themeMode?: ThemeMode;
    accentPalette?: AccentPaletteId;
    customAccentHex?: string;
    customThemeColors?: CustomThemeColors;
    uiScale?: number;
    commuteMinutes?: number;
    customTabLabels?: CustomTabLabels;
    notificationSettings?: NotificationSettings;
  };
  dayContext?: ExportDayContext;
  lessonContext?: ExportLessonContext;
  tabContext?: ExportTabContext;
  blockContext?: ExportBlockContext;
  lectureContext?: ExportLectureContext;
}

export interface DnevnikExportBundle {
  format: 'dnevnik-dz-share-v2';
  exportedAt: string;
  scope: ExportScope;
  groupName: string;
  institutionName: string;
  /** Human-readable plain text right at top so anyone can read it directly in any viewer/messenger */
  readableText: string;
  payload: {
    homeworkItems?: HomeworkItem[];
    weekSchedule?: WeekSchedule;
    weekMeta?: ScheduleWeekMeta;
    overrides?: Record<string, DayOverride>;
    groupName?: string;
    institutionProfile?: InstitutionProfile;
    settings?: ExportDataInput['settingsPayload'];
    dayContext?: ExportDayContext;
    lessonContext?: ExportLessonContext;
    tabContext?: { tabId: MainTab; tabLabel: string };
    blockContext?: { tabId: MainTab; blockId: string; blockLabel: string };
    lectureContext?: ExportLectureContext;
  };
}

function formatSingleTaskBlock(item: HomeworkItem, index: number, educatorLabel: string): string {
  const cat = getTaskCategory(item);
  const catLabel = getTaskCategoryLabel(cat);
  const grade = getEffectiveTaskGrade(item);
  const lines: string[] = [];

  lines.push(`${index + 1}. [${catLabel}] ${item.subject} — ${item.description}`);
  lines.push(
    `   Статус: ${item.status} | Приоритет: ${item.priority} | Срок: ${formatDateRu(item.dueDate)}`
  );

  const inProg = getInProgressDisplay(item);
  const done = getCompletedDisplay(item);
  const notDone = getNotDoneDisplay(item);
  if (inProg !== '—' || done !== '—' || notDone !== '—') {
    lines.push(`   Работы: в работе ${inProg} · сдано ${done} · не сделано ${notDone}`);
  }
  if (grade) {
    lines.push(`   Оценка: ${grade}`);
  }
  if (item.subtasks.length > 0) {
    lines.push('   Пункты / подзадачи:');
    for (const sub of item.subtasks) {
      lines.push(`     [${sub.done ? 'x' : ' '}] ${sub.title}`);
    }
  }
  if (item.notes?.trim()) {
    lines.push(`   Заметки: ${item.notes.trim()}`);
  }
  if (item.teacher?.trim()) {
    lines.push(`   ${educatorLabel}: ${item.teacher.trim()}`);
  }
  return lines.join('\n');
}

function formatLessonLine(
  lesson: NumberedLesson,
  profile: InstitutionProfile
): string {
  const teacherPart = lesson.teacher ? ` (${lesson.teacher})` : '';
  return `  ${lesson.lessonNumber} ${profile.unitSingular} (для меня ${lesson.studentOrder}-я) | ${lesson.startTime}–${lesson.endTime} | ${lesson.subject} | ${formatRoomDisplay(lesson)}${teacherPart}`;
}

function formatLectureTextBlock(
  lecture: LectureRecord,
  sameDayNumber: number | null,
  profile: InstitutionProfile
): string {
  const lines: string[] = [];
  const sameDaySuffix = sameDayNumber !== null ? ` (лекция №${sameDayNumber} за день)` : '';
  lines.push(
    `Лекция: ${lecture.subject} · ${formatDateRu(lecture.dateIso)} · ${lecture.pairNumber} ${profile.unitSingular} (${lecture.startTime}–${lecture.endTime})${sameDaySuffix}`
  );
  if (lecture.teacher?.trim()) {
    lines.push(`${profile.educatorLabel}: ${lecture.teacher.trim()}`);
  }
  lines.push(`Заметки / конспект:\n${lecture.notes.trim() || 'Заметок пока нет.'}`);
  if (lecture.attachments.length > 0) {
    lines.push(`Прикреплённые файлы (${lecture.attachments.length}):`);
    for (const att of lecture.attachments) {
      lines.push(`  • [${att.kind}] ${att.name}`);
    }
  }
  return lines.join('\n');
}

export function getExportContextSummaryLabel(input: ExportDataInput): string | null {
  switch (input.scope) {
    case 'day_schedule':
      return input.dayContext ? `День: ${input.dayContext.title}` : 'Выбранный день';
    case 'single_lesson':
      return input.lessonContext ? `${input.lessonContext.title}` : 'Выбранный урок / пара';
    case 'tab_snapshot':
      return input.tabContext ? `Вкладка «${input.tabContext.tabLabel}»` : 'Вкладка целиком';
    case 'block_snapshot':
      return input.blockContext ? `Блок «${input.blockContext.blockLabel}»` : 'Отдельный блок';
    case 'single_lecture':
      return input.lectureContext
        ? `Лекция: ${input.lectureContext.lecture.subject}`
        : 'Выбранная лекция';
    default:
      return null;
  }
}

export function buildReadableExportText(input: ExportDataInput): string {
  const sections: string[] = [];
  const headerTitle = `${input.institutionProfile.name} · ${input.institutionProfile.groupLabel}: ${input.groupName}`;
  const includeTasks =
    input.scope === 'single_or_selected' ||
    input.scope === 'homework_all' ||
    input.scope === 'everything';
  const includeSchedule =
    input.scope === 'schedule_only' || input.scope === 'everything';

  sections.push('==================================================');
  sections.push(`ЭКСПОРТ ДАННЫХ · ${headerTitle}`);
  sections.push(`Дата выгрузки: ${formatDateRu(new Date().toISOString().slice(0, 10))}`);
  sections.push('==================================================');

  if (includeTasks) {
    const selectedSet = new Set(input.selectedTaskIds ?? []);
    const targetItems =
      input.scope === 'single_or_selected'
        ? sortHomeworkItems(
            input.homeworkItems.filter((item) => selectedSet.has(item.id)),
            'importance'
          )
        : sortHomeworkItems(input.homeworkItems, 'importance');

    sections.push('');
    sections.push(
      input.scope === 'single_or_selected'
        ? `ВЫБРАННЫЕ ЗАДАНИЯ / ЗАДОЛЖЕННОСТИ (${targetItems.length})`
        : `ВСЕ ЗАДАНИЯ, ЗАДОЛЖЕННОСТИ И ДЕЛА (${targetItems.length})`
    );
    sections.push('--------------------------------------------------');

    if (targetItems.length === 0) {
      sections.push('Список заданий пуст.');
    } else {
      targetItems.forEach((item, idx) => {
        sections.push(formatSingleTaskBlock(item, idx, input.institutionProfile.educatorLabel));
        sections.push('');
      });
    }
  }

  if (includeSchedule) {
    sections.push('');
    sections.push(
      `РАСПИСАНИЕ ЗАНЯТИЙ (неделя ${formatDateRu(input.weekMeta.weekStart)} – ${formatDateRu(input.weekMeta.weekEnd)})`
    );
    sections.push('--------------------------------------------------');

    for (const dayKey of WEEKDAY_ORDER) {
      const list = normalizeAndNumberLessons(input.weekSchedule[dayKey] ?? []);
      if (list.length === 0) continue;
      sections.push(`\n${WEEKDAY_LABELS[dayKey]}:`);
      for (const lesson of list) {
        sections.push(formatLessonLine(lesson, input.institutionProfile));
      }
    }

    const overrideList = Object.values(input.overrides).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    if (overrideList.length > 0) {
      sections.push('\nИзменения на конкретные даты:');
      for (const ovr of overrideList) {
        sections.push(`  • ${formatDateRu(ovr.date)} — ${ovr.label}`);
        for (const lesson of normalizeAndNumberLessons(ovr.lessons)) {
          sections.push(
            `    ${lesson.lessonNumber}. ${lesson.startTime}–${lesson.endTime} · ${lesson.subject} · ${formatRoomDisplay(lesson)}`
          );
        }
      }
    }
  }

  if (input.scope === 'day_schedule' && input.dayContext) {
    const dc = input.dayContext;
    sections.push('');
    sections.push(`РАСПИСАНИЕ ДНЯ: ${dc.title.toUpperCase()}`);
    sections.push('--------------------------------------------------');
    if (dc.lessons.length === 0) {
      sections.push('На этот день занятий нет.');
    } else {
      for (const lesson of dc.lessons) {
        sections.push(formatLessonLine(lesson, input.institutionProfile));
        const activeLinked = matchHomeworkForSubject(lesson.subject, input.homeworkItems).filter(
          (h) => h.status === 'В работе' || h.status === 'Не сделано'
        );
        for (const hw of activeLinked) {
          sections.push(
            `     ↳ [${getTaskCategoryLabel(getTaskCategory(hw), true)}] ${hw.description} (до ${formatDateRu(hw.dueDate)})`
          );
        }
      }
    }
  }

  if (input.scope === 'single_lesson' && input.lessonContext) {
    const lc = input.lessonContext;
    sections.push('');
    sections.push(`ОТДЕЛЬНОЕ ЗАНЯТИЕ (${input.institutionProfile.unitSingular.toUpperCase()})`);
    sections.push('--------------------------------------------------');
    if (lc.dateIso || lc.weekdayLabel) {
      sections.push(
        `Дата / день: ${lc.dateIso ? formatDateRu(lc.dateIso) : ''}${lc.weekdayLabel ? ` (${lc.weekdayLabel})` : ''}`.trim()
      );
    }
    sections.push(formatLessonLine(lc.lesson, input.institutionProfile));
    const linked =
      lc.linkedHomework ?? matchHomeworkForSubject(lc.lesson.subject, input.homeworkItems);
    if (linked.length > 0) {
      sections.push('\nПривязанные задания и долги:');
      linked.forEach((item, idx) => {
        sections.push(formatSingleTaskBlock(item, idx, input.institutionProfile.educatorLabel));
        sections.push('');
      });
    } else {
      sections.push('\nАктивных ДЗ и долгов к этому занятию нет.');
    }
  }

  if (input.scope === 'single_lecture' && input.lectureContext) {
    sections.push('');
    sections.push('ЭКСПОРТ ЛЕКЦИИ И КОНСПЕКТА');
    sections.push('--------------------------------------------------');
    sections.push(
      formatLectureTextBlock(
        input.lectureContext.lecture,
        input.lectureContext.sameDayNumber,
        input.institutionProfile
      )
    );
  }

  if (input.scope === 'tab_snapshot' && input.tabContext) {
    const tc = input.tabContext;
    sections.push('');
    sections.push(`ВКЛАДКА: «${tc.tabLabel}»`);
    sections.push('--------------------------------------------------');

    if (tc.tabId === 'today') {
      const effective = getEffectiveDaySchedule(
        tc.selectedDate,
        input.weekSchedule,
        input.overrides,
        input.weekMeta
      );
      sections.push(
        `Дата: ${formatDateRu(tc.selectedDate)} (${WEEKDAY_LABELS[effective.weekdayKey]})`
      );
      if (effective.lessons.length === 0) {
        sections.push('Занятий в этот день нет.');
      } else {
        for (const lesson of effective.lessons) {
          sections.push(formatLessonLine(lesson, input.institutionProfile));
        }
      }
    } else if (tc.tabId === 'todayTasks') {
      const active = sortHomeworkItems(
        input.homeworkItems.filter((i) => i.status === 'В работе' || i.status === 'Не сделано'),
        'dueDate'
      );
      const due = active.filter((i) => Boolean(i.dueDate && i.dueDate <= tc.todayIso));
      sections.push(`Срочно и со сроком до ${formatDateRu(tc.todayIso)} (${due.length}):`);
      if (due.length === 0) {
        sections.push('Нет срочных задач на сегодня.');
      } else {
        due.forEach((item, idx) => {
          sections.push(formatSingleTaskBlock(item, idx, input.institutionProfile.educatorLabel));
          sections.push('');
        });
      }
      const todayEff = getEffectiveDaySchedule(
        tc.todayIso,
        input.weekSchedule,
        input.overrides,
        input.weekMeta
      );
      const linkedSet = new Map<string, HomeworkItem>();
      for (const l of todayEff.lessons) {
        for (const m of matchHomeworkForSubject(l.subject, active)) {
          linkedSet.set(m.id, m);
        }
      }
      const linkedArr = Array.from(linkedSet.values());
      sections.push(`\nК сегодняшним занятиям (${linkedArr.length}):`);
      if (linkedArr.length === 0) {
        sections.push('По сегодняшним предметам активных заданий нет.');
      } else {
        linkedArr.forEach((item, idx) => {
          sections.push(formatSingleTaskBlock(item, idx, input.institutionProfile.educatorLabel));
          sections.push('');
        });
      }
    } else if (tc.tabId === 'schedule') {
      for (const dayKey of WEEKDAY_ORDER) {
        const list = normalizeAndNumberLessons(input.weekSchedule[dayKey] ?? []);
        if (list.length === 0) continue;
        sections.push(`\n${WEEKDAY_LABELS[dayKey]}:`);
        for (const lesson of list) {
          sections.push(formatLessonLine(lesson, input.institutionProfile));
        }
      }
    } else if (tc.tabId === 'lectures') {
      const lectures = tc.lectures ?? [];
      if (lectures.length === 0) {
        sections.push('Сохранённых лекций пока нет.');
      } else {
        for (const lec of lectures) {
          sections.push(formatLectureTextBlock(lec, null, input.institutionProfile));
          sections.push('');
        }
      }
    } else if (tc.tabId === 'homework') {
      const sorted = sortHomeworkItems(input.homeworkItems, 'importance');
      if (sorted.length === 0) {
        sections.push('Список заданий пуст.');
      } else {
        sorted.forEach((item, idx) => {
          sections.push(formatSingleTaskBlock(item, idx, input.institutionProfile.educatorLabel));
          sections.push('');
        });
      }
    } else if (tc.tabId === 'settings') {
      sections.push(`Учебное заведение: ${input.institutionProfile.name}`);
      sections.push(`${input.institutionProfile.groupLabel}: ${input.groupName}`);
      if (input.settingsPayload) {
        sections.push(`Тема: ${input.settingsPayload.themeMode ?? 'auto'}`);
        sections.push(`Масштаб букв и цифр: ${input.settingsPayload.uiScale ?? 100}%`);
        sections.push(`Время дороги: ${input.settingsPayload.commuteMinutes ?? 30} мин`);
      }
    }
  }

  if (input.scope === 'block_snapshot' && input.blockContext) {
    const bc = input.blockContext;
    sections.push('');
    sections.push(`БЛОК: «${bc.blockLabel}» (вкладка «${bc.tabLabel}»)`);
    sections.push('--------------------------------------------------');
    if (bc.customText?.trim()) {
      sections.push(bc.customText.trim());
    }
    if (bc.lessons && bc.lessons.length > 0) {
      sections.push('');
      for (const lesson of bc.lessons) {
        sections.push(formatLessonLine(lesson, input.institutionProfile));
      }
    }
    if (bc.taskIds && bc.taskIds.length > 0) {
      const set = new Set(bc.taskIds);
      const matched = sortHomeworkItems(
        input.homeworkItems.filter((i) => set.has(i.id)),
        'dueDate'
      );
      sections.push('');
      matched.forEach((item, idx) => {
        sections.push(formatSingleTaskBlock(item, idx, input.institutionProfile.educatorLabel));
        sections.push('');
      });
    }
    if (bc.overrideList && bc.overrideList.length > 0) {
      sections.push('');
      for (const ovr of bc.overrideList) {
        sections.push(`• ${formatDateRu(ovr.date)} — ${ovr.label}`);
        for (const l of normalizeAndNumberLessons(ovr.lessons)) {
          sections.push(`  ${l.lessonNumber}. ${l.startTime}–${l.endTime} · ${l.subject} · ${formatRoomDisplay(l)}`);
        }
      }
    }
    if (bc.lectures && bc.lectures.length > 0) {
      sections.push('');
      for (const lec of bc.lectures) {
        sections.push(formatLectureTextBlock(lec, null, input.institutionProfile));
        sections.push('');
      }
    }
  }

  return sections.join('\n').trim() + '\n';
}

function resolveScopedTasks(input: ExportDataInput): HomeworkItem[] | undefined {
  const selectedSet = new Set(input.selectedTaskIds ?? []);
  if (input.scope === 'single_or_selected') {
    return input.homeworkItems.filter((item) => selectedSet.has(item.id));
  }
  if (input.scope === 'homework_all' || input.scope === 'everything') {
    return input.homeworkItems;
  }
  if (input.scope === 'tab_snapshot' && input.tabContext) {
    if (input.tabContext.tabId === 'homework') return input.homeworkItems;
    if (input.tabContext.tabId === 'todayTasks') {
      const todayIso = input.tabContext.todayIso;
      const active = input.homeworkItems.filter(
        (i) => i.status === 'В работе' || i.status === 'Не сделано'
      );
      const eff = getEffectiveDaySchedule(
        todayIso,
        input.weekSchedule,
        input.overrides,
        input.weekMeta
      );
      const set = new Set<string>();
      for (const i of active) {
        if (i.dueDate && i.dueDate <= todayIso) set.add(i.id);
      }
      for (const l of eff.lessons) {
        for (const m of matchHomeworkForSubject(l.subject, active)) {
          set.add(m.id);
        }
      }
      return input.homeworkItems.filter((i) => set.has(i.id));
    }
  }
  if (input.scope === 'block_snapshot' && input.blockContext?.taskIds?.length) {
    const idSet = new Set(input.blockContext.taskIds);
    return input.homeworkItems.filter((i) => idSet.has(i.id));
  }
  if (input.scope === 'single_lesson' && input.lessonContext) {
    return (
      input.lessonContext.linkedHomework ??
      matchHomeworkForSubject(input.lessonContext.lesson.subject, input.homeworkItems)
    );
  }
  return undefined;
}

export function buildExportBundle(input: ExportDataInput): DnevnikExportBundle {
  const includeSchedule =
    input.scope === 'schedule_only' ||
    input.scope === 'everything' ||
    (input.scope === 'tab_snapshot' && input.tabContext?.tabId === 'schedule');
  const tasks = resolveScopedTasks(input);

  return {
    format: 'dnevnik-dz-share-v2',
    exportedAt: new Date().toISOString(),
    scope: input.scope,
    groupName: input.groupName,
    institutionName: input.institutionProfile.name,
    readableText: buildReadableExportText(input),
    payload: {
      ...(tasks ? { homeworkItems: tasks } : {}),
      ...(includeSchedule
        ? {
            weekSchedule: input.weekSchedule,
            weekMeta: input.weekMeta,
            overrides: input.overrides,
            groupName: input.groupName,
          }
        : {}),
      ...(input.dayContext ? { dayContext: input.dayContext } : {}),
      ...(input.lessonContext ? { lessonContext: input.lessonContext } : {}),
      ...(input.tabContext
        ? {
            tabContext: {
              tabId: input.tabContext.tabId,
              tabLabel: input.tabContext.tabLabel,
            },
          }
        : {}),
      ...(input.blockContext
        ? {
            blockContext: {
              tabId: input.blockContext.tabId,
              blockId: input.blockContext.blockId,
              blockLabel: input.blockContext.blockLabel,
            },
          }
        : {}),
      ...(input.lectureContext ? { lectureContext: input.lectureContext } : {}),
      ...(input.scope === 'everything'
        ? {
            institutionProfile: input.institutionProfile,
            settings: input.settingsPayload,
          }
        : {}),
    },
  };
}

export function buildExportCsvText(input: ExportDataInput): string {
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  if (
    input.scope === 'schedule_only' ||
    (input.scope === 'tab_snapshot' && input.tabContext?.tabId === 'schedule')
  ) {
    const schedHeader = [
      'День недели',
      'Слот',
      'Время',
      'Предмет',
      'Кабинет / корпус',
      input.institutionProfile.educatorLabel,
    ];
    const schedRows: string[][] = [];
    for (const dayKey of WEEKDAY_ORDER) {
      for (const lesson of normalizeAndNumberLessons(input.weekSchedule[dayKey] ?? [])) {
        schedRows.push([
          WEEKDAY_LABELS[dayKey],
          String(lesson.lessonNumber),
          `${lesson.startTime}-${lesson.endTime}`,
          lesson.subject,
          formatRoomDisplay(lesson),
          lesson.teacher ?? '',
        ]);
      }
    }
    return '\uFEFF' + [schedHeader, ...schedRows].map((r) => r.map(escapeCsv).join(';')).join('\n');
  }

  if (input.scope === 'day_schedule' && input.dayContext) {
    const dayHeader = ['День / дата', 'Слот', 'Для меня', 'Время', 'Предмет', 'Кабинет / корпус', input.institutionProfile.educatorLabel];
    const dayRows = input.dayContext.lessons.map((lesson) => [
      input.dayContext?.title ?? '',
      String(lesson.lessonNumber),
      String(lesson.studentOrder),
      `${lesson.startTime}-${lesson.endTime}`,
      lesson.subject,
      formatRoomDisplay(lesson),
      lesson.teacher ?? '',
    ]);
    return '\uFEFF' + [dayHeader, ...dayRows].map((r) => r.map(escapeCsv).join(';')).join('\n');
  }

  if (input.scope === 'single_lesson' && input.lessonContext) {
    const l = input.lessonContext.lesson;
    const lessonHeader = ['Заголовок', 'Слот', 'Для меня', 'Время', 'Предмет', 'Кабинет / корпус', input.institutionProfile.educatorLabel];
    const lessonRow = [
      input.lessonContext.title,
      String(l.lessonNumber),
      String(l.studentOrder),
      `${l.startTime}-${l.endTime}`,
      l.subject,
      formatRoomDisplay(l),
      l.teacher ?? '',
    ];
    return '\uFEFF' + [lessonHeader, lessonRow].map((r) => r.map(escapeCsv).join(';')).join('\n');
  }

  const tasks = resolveScopedTasks(input) ?? input.homeworkItems;
  const header = [
    'Тип',
    'Предмет',
    'Задание',
    'Статус',
    'Приоритет',
    'Срок',
    'В работе',
    'Сдано',
    'Не сделано',
    'Оценка',
    'Заметки',
  ];

  const rows = tasks.map((item) => [
    getTaskCategoryLabel(getTaskCategory(item)),
    item.subject,
    item.description,
    item.status,
    item.priority,
    formatDateRu(item.dueDate),
    getInProgressDisplay(item),
    getCompletedDisplay(item),
    getNotDoneDisplay(item),
    getEffectiveTaskGrade(item) ?? '',
    item.notes ?? '',
  ]);

  return '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCsv).join(';')).join('\n');
}

export interface ParsedImportResult {
  ok: true;
  homeworkItems?: HomeworkItem[];
  weekSchedule?: WeekSchedule;
  weekMeta?: ScheduleWeekMeta;
  overrides?: Record<string, DayOverride>;
  groupName?: string;
  institutionProfile?: InstitutionProfile;
  summary: string;
}

export interface ParsedImportError {
  ok: false;
  error: string;
}

export function parseImportBundleText(
  rawText: string
): ParsedImportResult | ParsedImportError {
  try {
    const parsed = JSON.parse(rawText) as Partial<DnevnikExportBundle> & {
      homeworkItems?: HomeworkItem[];
      weekSchedule?: WeekSchedule;
    };

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Файл не является корректным JSON-экспортом.' };
    }

    const payload =
      parsed.format === 'dnevnik-dz-share-v2' && parsed.payload
        ? parsed.payload
        : parsed;

    const tasks = Array.isArray(payload.homeworkItems)
      ? payload.homeworkItems.filter(
          (t) =>
            t &&
            typeof t === 'object' &&
            typeof t.subject === 'string' &&
            typeof t.description === 'string'
        )
      : undefined;

    const hasSchedule =
      payload.weekSchedule &&
      typeof payload.weekSchedule === 'object' &&
      !Array.isArray(payload.weekSchedule);

    if ((!tasks || tasks.length === 0) && !hasSchedule) {
      return {
        ok: false,
        error: 'В выбранном файле не найдено заданий или расписания для импорта.',
      };
    }

    const parts: string[] = [];
    if (tasks && tasks.length > 0) parts.push(`заданий: ${tasks.length}`);
    if (hasSchedule) parts.push('расписание недели');

    return {
      ok: true,
      homeworkItems: tasks,
      weekSchedule: hasSchedule ? (payload.weekSchedule as WeekSchedule) : undefined,
      weekMeta:
        'weekMeta' in payload && payload.weekMeta
          ? (payload.weekMeta as ScheduleWeekMeta)
          : undefined,
      overrides:
        'overrides' in payload && payload.overrides
          ? (payload.overrides as Record<string, DayOverride>)
          : undefined,
      groupName:
        'groupName' in payload && typeof payload.groupName === 'string'
          ? payload.groupName
          : undefined,
      institutionProfile:
        'institutionProfile' in payload && payload.institutionProfile
          ? (payload.institutionProfile as InstitutionProfile)
          : undefined,
      summary: parts.join(', '),
    };
  } catch {
    return {
      ok: false,
      error: 'Не удалось прочитать файл импорта. Используйте .json файл, выгруженный из приложения.',
    };
  }
}
