import type { HomeworkItem } from '../types/homework';
import type { LectureRecord, NumberedLesson } from '../types/schedule';

export type DeepSeekModel = 'deepseek-chat' | 'deepseek-reasoner';

export type DeepSeekRole = 'user' | 'assistant' | 'system';

export interface DeepSeekMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoningContent?: string;
  createdAt: string; // ISO string
  model?: DeepSeekModel;
  error?: boolean;
}

export interface DeepSeekChat {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  messages: DeepSeekMessage[];
}

export type DeepSeekGroupKey = 'pinned' | 'today' | 'yesterday' | 'week' | 'older';

export interface DeepSeekChatGroup {
  key: DeepSeekGroupKey;
  label: string;
  chats: DeepSeekChat[];
}

export const DEEPSEEK_GROUP_LABELS: Record<DeepSeekGroupKey, string> = {
  pinned: 'Закреплено:',
  today: 'Сегодня:',
  yesterday: 'Вчера:',
  week: '7 дней назад:',
  older: 'Ранее:',
};

export const DEEPSEEK_WEB_URL = 'https://chat.deepseek.com/';

export const DEFAULT_CHAT_TITLE = 'Новый чат';

export function generateDeepSeekId(prefix: 'chat' | 'msg'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createNewDeepSeekChat(nowIso: string = new Date().toISOString()): DeepSeekChat {
  return {
    id: generateDeepSeekId('chat'),
    title: DEFAULT_CHAT_TITLE,
    pinned: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [],
  };
}

export function deriveChatTitleFromMessage(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return DEFAULT_CHAT_TITLE;
  if (clean.length <= 42) return clean;
  return `${clean.slice(0, 42).trim()}…`;
}

export function toLocalDateIso(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoDayUtcMs(dateIso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return Date.UTC(y, m - 1, d);
}

export function getChatGroupKey(chat: DeepSeekChat, todayIso: string): DeepSeekGroupKey {
  if (chat.pinned) return 'pinned';
  const todayMs = parseIsoDayUtcMs(todayIso);
  const chatDayIso = toLocalDateIso(chat.updatedAt || chat.createdAt);
  const chatMs = parseIsoDayUtcMs(chatDayIso);
  if (todayMs === null || chatMs === null) return 'older';

  const diffDays = Math.floor((todayMs - chatMs) / 86_400_000);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays <= 7) return 'week';
  return 'older';
}

export function groupChatsByDate(
  chats: DeepSeekChat[],
  todayIso: string
): DeepSeekChatGroup[] {
  const buckets: Record<DeepSeekGroupKey, DeepSeekChat[]> = {
    pinned: [],
    today: [],
    yesterday: [],
    week: [],
    older: [],
  };

  const sorted = [...chats].sort((a, b) => {
    const tA = new Date(a.updatedAt || a.createdAt).getTime() || 0;
    const tB = new Date(b.updatedAt || b.createdAt).getTime() || 0;
    return tB - tA;
  });

  for (const chat of sorted) {
    const key = getChatGroupKey(chat, todayIso);
    buckets[key].push(chat);
  }

  const order: DeepSeekGroupKey[] = ['pinned', 'today', 'yesterday', 'week', 'older'];
  return order
    .filter((key) => buckets[key].length > 0)
    .map((key) => ({
      key,
      label: DEEPSEEK_GROUP_LABELS[key],
      chats: buckets[key],
    }));
}

export function filterChatsByQuery(chats: DeepSeekChat[], query: string): DeepSeekChat[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return chats;
  return chats.filter((chat) => {
    if (chat.title.toLowerCase().includes(needle)) return true;
    return chat.messages.some((msg) => msg.content.toLowerCase().includes(needle));
  });
}

export function formatChatTranscript(chat: DeepSeekChat): string {
  const lines: string[] = [`# ${chat.title}`];
  for (const msg of chat.messages) {
    const author = msg.role === 'user' ? 'Вы' : 'DeepSeek';
    lines.push('', `## ${author}`, msg.content.trim());
  }
  return lines.join('\n').trim();
}

export interface StudyContextInput {
  includeHomework: boolean;
  includeTodayLessons: boolean;
  includeLectures: boolean;
  todayIso: string;
  groupName: string;
  homeworkItems: HomeworkItem[];
  todayLessons: NumberedLesson[];
  lectures: LectureRecord[];
}

export function buildStudyContextText(input: StudyContextInput): string {
  const sections: string[] = [];

  if (input.includeTodayLessons) {
    if (input.todayLessons.length > 0) {
      const lines = input.todayLessons.map((lesson) => {
        const room = lesson.room ? ` · каб. ${lesson.room}` : '';
        const campus = lesson.campus ? ` · ${lesson.campus}` : '';
        return `- ${lesson.lessonNumber}. ${lesson.startTime}–${lesson.endTime} ${lesson.subject}${campus}${room}`;
      });
      sections.push(`Расписание на ${input.todayIso}${input.groupName ? ` (${input.groupName})` : ''}:\n${lines.join('\n')}`);
    } else {
      sections.push(`Расписание на ${input.todayIso}: занятий нет.`);
    }
  }

  if (input.includeHomework) {
    const active = input.homeworkItems.filter(
      (item) => item.status !== 'Сдано' && item.status !== 'Не требуется'
    );
    if (active.length > 0) {
      const lines = active.slice(0, 20).map((item) => {
        const due = item.dueDate ? ` (срок: ${item.dueDate})` : '';
        const subject = item.subject ? `[${item.subject}] ` : '';
        const notes = item.notes ? ` — ${item.notes}` : '';
        return `- ${subject}${item.description}${due}${notes}`;
      });
      sections.push(`Актуальные задания и долги:\n${lines.join('\n')}`);
    } else {
      sections.push('Актуальные задания и долги: активных задач нет.');
    }
  }

  if (input.includeLectures) {
    const recent = [...input.lectures]
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso))
      .slice(0, 5);
    if (recent.length > 0) {
      const lines = recent.map((lec) => {
        const snippet = lec.notes ? lec.notes.replace(/\s+/g, ' ').trim().slice(0, 220) : 'без текста';
        return `- ${lec.dateIso} · ${lec.subject}: ${snippet}`;
      });
      sections.push(`Недавние лекции:\n${lines.join('\n')}`);
    } else {
      sections.push('Недавние лекции: конспектов пока нет.');
    }
  }

  return sections.join('\n\n').trim();
}

export function normalizeStoredDeepSeekChats(raw: unknown): DeepSeekChat[] {
  if (!Array.isArray(raw)) return [];
  const result: DeepSeekChat[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<DeepSeekChat>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    const messages: DeepSeekMessage[] = [];
    if (Array.isArray(obj.messages)) {
      for (const m of obj.messages) {
        if (!m || typeof m !== 'object') continue;
        const msg = m as Partial<DeepSeekMessage>;
        if (
          typeof msg.id === 'string' &&
          (msg.role === 'user' || msg.role === 'assistant') &&
          typeof msg.content === 'string'
        ) {
          messages.push({
            id: msg.id,
            role: msg.role,
            content: msg.content,
            reasoningContent:
              typeof msg.reasoningContent === 'string' ? msg.reasoningContent : undefined,
            createdAt: typeof msg.createdAt === 'string' ? msg.createdAt : new Date().toISOString(),
            model:
              msg.model === 'deepseek-chat' || msg.model === 'deepseek-reasoner'
                ? msg.model
                : undefined,
            error: Boolean(msg.error),
          });
        }
      }
    }
    const createdAt =
      typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString();
    result.push({
      id: obj.id,
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : DEFAULT_CHAT_TITLE,
      pinned: Boolean(obj.pinned),
      createdAt,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : createdAt,
      messages,
    });
  }
  return result;
}
