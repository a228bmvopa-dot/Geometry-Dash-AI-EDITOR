import type { AiProviderId } from './aiProviders';

export type AiChatSource = 'desktop' | 'manual' | 'web';

export interface AiChatHistoryItem {
  id: string;
  providerId: AiProviderId;
  title: string;
  url: string;
  pinned: boolean;
  updatedAt: string;
  source: AiChatSource;
}

export const STORAGE_KEY_AI_CHAT_HISTORY = 'dnevnik_dz_ai_chat_history_v1';
export const MAX_UNPINNED_CHATS = 30;
export const MAX_CHAT_TITLE_LENGTH = 90;

const PROVIDER_HOSTS: Record<AiProviderId, readonly string[]> = {
  deepseek: ['chat.deepseek.com'],
  gemini: ['gemini.google.com'],
  claude: ['claude.ai'],
  chatgpt: ['chatgpt.com', 'chat.openai.com'],
};

function isKnownProvider(value: unknown): value is AiProviderId {
  return (
    value === 'deepseek' ||
    value === 'gemini' ||
    value === 'claude' ||
    value === 'chatgpt'
  );
}

const TITLE_CLEANUP_PATTERNS: Record<AiProviderId, RegExp[]> = {
  deepseek: [/\s*[-–—|·]\s*DeepSeek.*$/i, /^DeepSeek\s*[-–—|·]\s*/i],
  gemini: [/\s*[-–—|·]\s*(Google\s+)?Gemini.*$/i, /^(Google\s+)?Gemini\s*[-–—|·]\s*/i],
  claude: [/\s*[-–—|·]\s*Claude.*$/i, /^Claude\s*[-–—|·]\s*/i],
  chatgpt: [/\s*[-–—|·]\s*ChatGPT.*$/i, /^ChatGPT\s*[-–—|·]\s*/i],
};

const GENERIC_TITLES = new Set([
  '',
  'deepseek',
  'deepseek - into the unknown',
  'gemini',
  'google gemini',
  'claude',
  'chatgpt',
  'new chat',
  'новый чат',
  'sign in',
  'log in',
  'login',
  'вход',
]);

function parseHttpsUrl(rawUrl: string): URL | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function detectProviderFromUrl(rawUrl: string): AiProviderId | null {
  const parsed = parseHttpsUrl(rawUrl);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  for (const providerId of ['deepseek', 'gemini', 'claude', 'chatgpt'] as const) {
    if (PROVIDER_HOSTS[providerId].includes(host)) {
      return providerId;
    }
  }
  return null;
}

export function isValidAiChatUrl(providerId: AiProviderId, rawUrl: string): boolean {
  const parsed = parseHttpsUrl(rawUrl);
  if (!parsed) return false;
  return PROVIDER_HOSTS[providerId].includes(parsed.hostname.toLowerCase());
}

export function normalizeAiChatUrl(rawUrl: string): string | null {
  const parsed = parseHttpsUrl(rawUrl);
  if (!parsed) return null;
  parsed.hash = '';
  // Remove trailing slash on non-root paths for clean deduplication
  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }
  return parsed.toString();
}

export function isSpecificChatUrl(providerId: AiProviderId, rawUrl: string): boolean {
  const parsed = parseHttpsUrl(rawUrl);
  if (!parsed) return false;
  if (!PROVIDER_HOSTS[providerId].includes(parsed.hostname.toLowerCase())) return false;
  const path = parsed.pathname;

  if (/\/(sign_in|sign_up|login|logout|auth|accounts|settings|privacy|terms)\b/i.test(path)) {
    return false;
  }

  switch (providerId) {
    case 'deepseek':
      return /^\/a\/chat\/s\/[^/]+/i.test(path);
    case 'gemini':
      return /^\/(?:u\/\d+\/)?(?:app|share)\/[^/]+/i.test(path);
    case 'claude':
      return /^\/chat\/[^/]+/i.test(path);
    case 'chatgpt':
      return /^\/(?:g\/[^/]+\/)?c\/[^/]+/i.test(path);
    default:
      return false;
  }
}

export function cleanAiChatTitle(providerId: AiProviderId, rawTitle: string): string {
  if (typeof rawTitle !== 'string') return '';
  let title = rawTitle.replace(/\s+/g, ' ').trim();
  for (const pattern of TITLE_CLEANUP_PATTERNS[providerId]) {
    title = title.replace(pattern, '').trim();
  }
  if (title.length > MAX_CHAT_TITLE_LENGTH) {
    title = `${title.slice(0, MAX_CHAT_TITLE_LENGTH - 1).trimEnd()}…`;
  }
  return title;
}

export function isGenericAiTitle(providerId: AiProviderId, rawTitle: string): boolean {
  const cleaned = cleanAiChatTitle(providerId, rawTitle).toLowerCase();
  return GENERIC_TITLES.has(cleaned);
}

export function makeDefaultChatTitle(providerId: AiProviderId, url: string): string {
  const parsed = parseHttpsUrl(url);
  const labelByProvider: Record<AiProviderId, string> = {
    deepseek: 'Чат DeepSeek',
    gemini: 'Чат Gemini',
    claude: 'Чат Claude',
    chatgpt: 'Чат ChatGPT',
  };
  if (parsed) {
    const segs = parsed.pathname.split('/').filter(Boolean);
    const tail = segs[segs.length - 1];
    if (tail && tail.length >= 6 && !/^(app|chat|c|s|new)$/i.test(tail)) {
      return `${labelByProvider[providerId]} · ${tail.slice(0, 6)}`;
    }
  }
  return labelByProvider[providerId];
}

export function makeAiChatId(providerId: AiProviderId, normalizedUrl: string): string {
  // Deterministic compact ID based on provider + URL
  let hash = 5381;
  const input = `${providerId}:${normalizedUrl}`;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
  }
  return `chat_${providerId}_${(hash >>> 0).toString(36)}`;
}

export function sortAiChatHistory(list: AiChatHistoryItem[]): AiChatHistoryItem[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const tA = Date.parse(a.updatedAt) || 0;
    const tB = Date.parse(b.updatedAt) || 0;
    return tB - tA;
  });
}

export interface UpsertAiChatInput {
  providerId: AiProviderId;
  url: string;
  title?: string;
  source?: AiChatSource;
  pinned?: boolean;
  updatedAt?: string;
  preserveCustomTitle?: boolean;
}

export function upsertAiChatHistory(
  list: AiChatHistoryItem[],
  entry: UpsertAiChatInput,
  maxUnpinned: number = MAX_UNPINNED_CHATS
): AiChatHistoryItem[] {
  if (!isKnownProvider(entry.providerId)) return list;
  const normalizedUrl = normalizeAiChatUrl(entry.url);
  if (!normalizedUrl || !isValidAiChatUrl(entry.providerId, normalizedUrl)) return list;

  const nowIso = entry.updatedAt || new Date().toISOString();
  const id = makeAiChatId(entry.providerId, normalizedUrl);
  const cleanedTitle = cleanAiChatTitle(entry.providerId, entry.title ?? '');
  const hasRealTitle = Boolean(cleanedTitle) && !isGenericAiTitle(entry.providerId, entry.title ?? '');
  const existingIdx = list.findIndex(
    (item) => item.id === id || normalizeAiChatUrl(item.url) === normalizedUrl
  );

  let nextList: AiChatHistoryItem[];
  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    const shouldKeepTitle =
      (entry.preserveCustomTitle && existing.source === 'manual') ||
      (!hasRealTitle && Boolean(existing.title));
    const nextTitle = shouldKeepTitle
      ? existing.title
      : hasRealTitle
        ? cleanedTitle
        : existing.title || makeDefaultChatTitle(entry.providerId, normalizedUrl);

    const updated: AiChatHistoryItem = {
      ...existing,
      providerId: entry.providerId,
      url: normalizedUrl,
      title: nextTitle,
      pinned: entry.pinned !== undefined ? entry.pinned : existing.pinned,
      updatedAt: nowIso,
      source: existing.source === 'manual' ? 'manual' : (entry.source ?? existing.source),
    };
    nextList = list.map((item, i) => (i === existingIdx ? updated : item));
  } else {
    const newItem: AiChatHistoryItem = {
      id,
      providerId: entry.providerId,
      url: normalizedUrl,
      title: hasRealTitle ? cleanedTitle : makeDefaultChatTitle(entry.providerId, normalizedUrl),
      pinned: Boolean(entry.pinned),
      updatedAt: nowIso,
      source: entry.source ?? 'desktop',
    };
    nextList = [newItem, ...list];
  }

  const sorted = sortAiChatHistory(nextList);
  const pinnedItems = sorted.filter((item) => item.pinned);
  const unpinnedItems = sorted.filter((item) => !item.pinned).slice(0, Math.max(0, maxUnpinned));
  return [...pinnedItems, ...unpinnedItems];
}

export function togglePinAiChat(list: AiChatHistoryItem[], id: string): AiChatHistoryItem[] {
  const next = list.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item));
  return sortAiChatHistory(next);
}

export function renameAiChat(
  list: AiChatHistoryItem[],
  id: string,
  rawTitle: string
): AiChatHistoryItem[] {
  const trimmed = rawTitle.replace(/\s+/g, ' ').trim();
  if (!trimmed) return list;
  const limited =
    trimmed.length > MAX_CHAT_TITLE_LENGTH
      ? `${trimmed.slice(0, MAX_CHAT_TITLE_LENGTH - 1).trimEnd()}…`
      : trimmed;
  return list.map((item) =>
    item.id === id ? { ...item, title: limited, source: 'manual' } : item
  );
}

export function removeAiChat(list: AiChatHistoryItem[], id: string): AiChatHistoryItem[] {
  return list.filter((item) => item.id !== id);
}

export function normalizeAiChatHistory(raw: unknown): AiChatHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: AiChatHistoryItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    if (!isKnownProvider(rec.providerId)) continue;
    if (typeof rec.url !== 'string') continue;
    const normalizedUrl = normalizeAiChatUrl(rec.url);
    if (!normalizedUrl || !isValidAiChatUrl(rec.providerId, normalizedUrl)) continue;
    if (seen.has(normalizedUrl)) continue;
    seen.add(normalizedUrl);

    const rawTitle = typeof rec.title === 'string' ? rec.title.trim() : '';
    const title = rawTitle
      ? rawTitle.slice(0, MAX_CHAT_TITLE_LENGTH)
      : makeDefaultChatTitle(rec.providerId, normalizedUrl);
    const source: AiChatSource =
      rec.source === 'desktop' || rec.source === 'manual' || rec.source === 'web'
        ? rec.source
        : 'manual';
    const updatedAt =
      typeof rec.updatedAt === 'string' && !Number.isNaN(Date.parse(rec.updatedAt))
        ? rec.updatedAt
        : new Date(0).toISOString();

    out.push({
      id:
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id.trim()
          : makeAiChatId(rec.providerId, normalizedUrl),
      providerId: rec.providerId,
      url: normalizedUrl,
      title,
      pinned: Boolean(rec.pinned),
      updatedAt,
      source,
    });
  }

  return sortAiChatHistory(out);
}
