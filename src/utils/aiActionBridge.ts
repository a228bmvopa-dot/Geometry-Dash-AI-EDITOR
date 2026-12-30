import type { HomeworkItem, TaskCategory, TaskGrade, TaskPriority, TaskStatus } from '../types/homework';
import type { LectureRecord, MainTab, NumberedLesson } from '../types/schedule';

export type AiActionType =
  | 'add_task'
  | 'complete_task'
  | 'set_grade'
  | 'add_note'
  | 'navigate'
  | 'pc_list_files'
  | 'pc_read_file'
  | 'pc_write_file'
  | 'pc_open_path'
  | 'pc_copy_clipboard';

export interface AiActionPayload {
  // add_task
  title?: string;
  subject?: string;
  category?: TaskCategory;
  dueDate?: string;
  count?: number;
  priority?: TaskPriority;
  // complete_task / set_grade
  match?: string;
  status?: TaskStatus;
  grade?: TaskGrade | null;
  // add_note
  note?: string;
  // navigate
  tab?: MainTab;
  // PC actions (confined strictly to user-selected workspace folder)
  relativePath?: string;
  content?: string;
  text?: string;
}

export interface ParsedAiAction {
  id: string;
  type: AiActionType;
  requiresPc: boolean;
  label: string;
  summary: string;
  payload: AiActionPayload;
}

const VALID_CATEGORIES = new Set<TaskCategory>(['homework', 'debt', 'activity']);
const VALID_PRIORITIES = new Set<TaskPriority>(['Срочно', 'Высокий', 'Средний', 'Низкий']);
const VALID_TABS = new Set<MainTab>([
  'today',
  'todayTasks',
  'schedule',
  'lectures',
  'homework',
  'summary',
  'settings',
]);
const VALID_GRADES = new Set<string>(['5', '4', '3', '2', 'Зачёт', 'Незачёт']);
const VALID_STATUSES = new Set<TaskStatus>(['В работе', 'Сдано', 'Не сделано', 'Не требуется']);

function sanitizeString(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

/** Rejects absolute paths, drive letters, and parent-directory traversal segments. */
export function isSafeRelativeWorkspacePath(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (trimmed.includes('\0')) return false;
  if (/^[a-zA-Z]:/.test(trimmed)) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\')) return false;
  const parts = trimmed.split(/[\\/]+/);
  if (parts.some((p) => p === '..')) return false;
  return true;
}

function makeActionId(idx: number, type: string): string {
  return `ai-act-${idx}-${type}`;
}

function normalizeSingleAction(raw: unknown, index: number): ParsedAiAction | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const type = sanitizeString(obj.type, 40) as AiActionType;

  switch (type) {
    case 'add_task': {
      const title = sanitizeString(obj.title || obj.description, 220);
      const subject = sanitizeString(obj.subject, 100) || 'Без предмета';
      if (!title) return null;
      const rawCat = sanitizeString(obj.category, 20) as TaskCategory;
      const category: TaskCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'homework';
      const rawDue = sanitizeString(obj.dueDate, 10);
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : undefined;
      const countNum = Number(obj.count);
      const count =
        Number.isFinite(countNum) && countNum >= 1 && countNum <= 50
          ? Math.floor(countNum)
          : 1;
      const rawPrio = sanitizeString(obj.priority, 20) as TaskPriority;
      const priority: TaskPriority = VALID_PRIORITIES.has(rawPrio) ? rawPrio : 'Средний';
      const catLabel =
        category === 'debt' ? 'Долг' : category === 'activity' ? 'Дело' : 'ДЗ';
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: false,
        label: `Добавить ${catLabel}`,
        summary: `${subject}: ${title}${count > 1 ? ` (${count} шт.)` : ''}${dueDate ? ` · до ${dueDate}` : ''}`,
        payload: { title, subject, category, dueDate, count, priority },
      };
    }
    case 'complete_task': {
      const match = sanitizeString(obj.match || obj.title || obj.subject, 160);
      if (!match) return null;
      const rawStatus = sanitizeString(obj.status, 30) as TaskStatus;
      const status: TaskStatus = VALID_STATUSES.has(rawStatus) ? rawStatus : 'Сдано';
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: false,
        label: status === 'Сдано' ? 'Отметить сдано' : `Статус: ${status}`,
        summary: `Найти задачу «${match}» → «${status}»`,
        payload: { match, status },
      };
    }
    case 'set_grade': {
      const match = sanitizeString(obj.match || obj.title || obj.subject, 160);
      const gradeRaw = obj.grade === null ? null : sanitizeString(String(obj.grade ?? ''), 20);
      if (!match) return null;
      if (gradeRaw !== null && !VALID_GRADES.has(gradeRaw)) return null;
      const grade = gradeRaw as TaskGrade | null;
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: false,
        label: grade ? `Поставить оценку ${grade}` : 'Снять оценку',
        summary: `Задача «${match}» → ${grade ?? 'без оценки'}`,
        payload: { match, grade },
      };
    }
    case 'add_note': {
      const subject = sanitizeString(obj.subject, 100) || 'Конспект';
      const note = sanitizeString(obj.note || obj.content, 5000);
      if (!note) return null;
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: false,
        label: 'Добавить конспект',
        summary: `${subject}: ${note.slice(0, 90)}${note.length > 90 ? '…' : ''}`,
        payload: { subject, note },
      };
    }
    case 'navigate': {
      const tab = sanitizeString(obj.tab, 30) as MainTab;
      if (!VALID_TABS.has(tab)) return null;
      const tabNames: Record<MainTab, string> = {
        today: 'Пары',
        todayTasks: 'Приоритеты',
        schedule: 'Расписание',
        lectures: 'Лекции',
        homework: 'Задания',
        summary: 'Сводка',
        settings: 'Настройки',
        deepseek: 'Нейросети',
      };
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: false,
        label: 'Открыть вкладку',
        summary: tabNames[tab] || tab,
        payload: { tab },
      };
    }
    case 'pc_list_files': {
      const rel = obj.relativePath === undefined || obj.relativePath === '' ? '.' : obj.relativePath;
      if (rel !== '.' && !isSafeRelativeWorkspacePath(rel)) return null;
      const cleanRel = rel === '.' ? '.' : (rel as string).trim();
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: true,
        label: 'ПК: список файлов',
        summary: cleanRel === '.' ? 'Показать файлы в рабочей папке' : `Папка: ${cleanRel}`,
        payload: { relativePath: cleanRel },
      };
    }
    case 'pc_read_file': {
      if (!isSafeRelativeWorkspacePath(obj.relativePath)) return null;
      const relativePath = obj.relativePath.trim();
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: true,
        label: 'ПК: прочитать файл',
        summary: `Открыть для чтения: ${relativePath}`,
        payload: { relativePath },
      };
    }
    case 'pc_write_file': {
      if (!isSafeRelativeWorkspacePath(obj.relativePath)) return null;
      const relativePath = obj.relativePath.trim();
      const content = typeof obj.content === 'string' ? obj.content.slice(0, 100_000) : '';
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: true,
        label: 'ПК: создать / записать файл',
        summary: `${relativePath} (${content.length} симв.)`,
        payload: { relativePath, content },
      };
    }
    case 'pc_open_path': {
      if (!isSafeRelativeWorkspacePath(obj.relativePath)) return null;
      const relativePath = obj.relativePath.trim();
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: true,
        label: 'ПК: открыть файл / папку',
        summary: relativePath,
        payload: { relativePath },
      };
    }
    case 'pc_copy_clipboard': {
      const text = typeof obj.text === 'string' ? obj.text.slice(0, 50_000) : '';
      if (!text.trim()) return null;
      return {
        id: makeActionId(index, type),
        type,
        requiresPc: false,
        label: 'Буфер обмена',
        summary: `Скопировать ${text.length} симв.`,
        payload: { text },
      };
    }
    default:
      return null;
  }
}

function extractBalancedJsonSnippets(text: string): string[] {
  const snippets: string[] = [];
  let i = 0;
  while (i < text.length && snippets.length < 10) {
    const ch = text[i];
    if (ch !== '[' && ch !== '{') {
      i += 1;
      continue;
    }
    const start = i;
    const stack: string[] = [ch === '[' ? ']' : '}'];
    let inString = false;
    let escaped = false;
    i += 1;
    while (i < text.length && stack.length > 0) {
      const c = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
      } else if (c === '"') {
        inString = true;
      } else if (c === '[') {
        stack.push(']');
      } else if (c === '{') {
        stack.push('}');
      } else if (c === ']' || c === '}') {
        if (stack[stack.length - 1] === c) {
          stack.pop();
        } else {
          break;
        }
      }
      i += 1;
    }
    if (stack.length === 0) {
      const candidate = text.slice(start, i).trim();
      if (candidate.includes('"type"')) {
        snippets.push(candidate);
      }
    }
  }
  return snippets;
}

/**
 * Extracts validated actions from ```dnevnik-action ... ``` blocks,
 * plain ```json ... ``` blocks, or bare JSON arrays/objects in any AI reply.
 * Returns empty array if no valid actions exist.
 */
export function parseAiActionsFromText(text: string): ParsedAiAction[] {
  if (!text || typeof text !== 'string') return [];
  const actions: ParsedAiAction[] = [];
  let idx = 0;

  const appendFromJsonString = (rawJson: string): boolean => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson.trim());
    } catch {
      return false;
    }
    const candidates = Array.isArray(parsed) ? parsed : [parsed];
    let added = false;
    for (const cand of candidates) {
      if (actions.length >= 20) break;
      const normalized = normalizeSingleAction(cand, idx++);
      if (normalized) {
        actions.push(normalized);
        added = true;
      }
    }
    return added;
  };

  // 1. Primary format: ```dnevnik-action ... ```
  const primaryRegex = /```(?:dnevnik-action|dnevnik_action)\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = primaryRegex.exec(text)) !== null) {
    if (match[1]) appendFromJsonString(match[1]);
  }
  if (actions.length > 0) return actions;

  // 2. Fallback: generic ```json ... ``` or untagged ``` ... ``` fences
  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  while ((match = fenceRegex.exec(text)) !== null) {
    if (match[1] && match[1].includes('"type"')) {
      appendFromJsonString(match[1]);
    }
  }
  if (actions.length > 0) return actions;

  // 3. Fallback: bare JSON array/object pasted directly from DeepSeek / ChatGPT / Claude / Gemini
  const bareSnippets = extractBalancedJsonSnippets(text);
  for (const snippet of bareSnippets) {
    appendFromJsonString(snippet);
    if (actions.length >= 20) break;
  }

  return actions;
}

export function buildAiBridgeSystemPrompt(params: {
  todayIso: string;
  groupName: string;
  todayLessons: NumberedLesson[];
  homeworkItems: HomeworkItem[];
  lectures: LectureRecord[];
  hasPcWorkspace: boolean;
}): string {
  const activeTasks = params.homeworkItems
    .filter((i) => i.status === 'В работе' || i.status === 'Не сделано')
    .slice(0, 25);

  const lessonsLines =
    params.todayLessons.length > 0
      ? params.todayLessons.map(
          (l) => `- ${l.lessonNumber} пара (${l.startTime}–${l.endTime}): ${l.subject}, каб. ${l.rawRoom}`
        )
      : ['- Сегодня пар по расписанию нет.'];

  const taskLines =
    activeTasks.length > 0
      ? activeTasks.map(
          (t) => `- [${t.category === 'debt' ? 'Долг' : t.category === 'activity' ? 'Дело' : 'ДЗ'}] ${t.subject}: ${t.description}${t.dueDate ? ` (до ${t.dueDate})` : ''} — ${t.status}`
        )
      : ['- Активных заданий нет.'];

  const lectureLines = params.lectures.slice(0, 8).map(
    (lec) => `- ${lec.dateIso} · ${lec.subject}: ${(lec.notes || '').replace(/\s+/g, ' ').slice(0, 80) || '(вложения)'}`
  );

  const pcNote = params.hasPcWorkspace
    ? '\nКоманды для рабочей папки ПК (только относительные пути, пользователь подтвердит каждое действие):\n- {"type":"pc_list_files","relativePath":"."}\n- {"type":"pc_read_file","relativePath":"notes.txt"}\n- {"type":"pc_write_file","relativePath":"summary.txt","content":"текст"}\n- {"type":"pc_open_path","relativePath":"summary.txt"}\n'
    : '';

  return [
    'Ты помогаешь пользователю в приложении «Дневник ДЗ».',
    `Сегодня: ${params.todayIso}. Группа/класс: ${params.groupName || 'не указана'}.`,
    '',
    'Расписание на сегодня:',
    ...lessonsLines,
    '',
    'Активные задания и долги:',
    ...taskLines,
    ...(lectureLines.length > 0 ? ['', 'Последние лекции:', ...lectureLines] : []),
    '',
    'Если пользователь просит изменить данные в дневнике, добавь в ответ блок ```dnevnik-action``` с JSON-массивом команд:',
    '```dnevnik-action',
    '[',
    '  {"type":"add_task","category":"homework","subject":"Математика","title":"Решить №12-15","dueDate":"' + params.todayIso + '","count":1,"priority":"Средний"},',
    '  {"type":"complete_task","match":"Материаловедение","status":"Сдано"},',
    '  {"type":"set_grade","match":"Тех маш","grade":"5"},',
    '  {"type":"add_note","subject":"Физика","note":"Краткий конспект..."},',
    '  {"type":"navigate","tab":"homework"}',
    ']',
    '```',
    pcNote,
    'Не выдумывай опасные команды. Отвечай коротко по-русски.',
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}
