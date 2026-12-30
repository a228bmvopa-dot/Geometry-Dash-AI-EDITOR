export type LocalAiServiceId = 'ollama' | 'lmstudio' | 'llamacpp' | 'vllm';

export type CustomAiKind = 'local_folder' | 'service';

export type CustomAiTheme = 'dark' | 'gray' | 'black' | 'light';

export type CustomAiFontSize = 'sm' | 'md' | 'lg';

export type CustomAiIconPresetId =
  | 'brain'
  | 'cpu'
  | 'bot'
  | 'terminal'
  | 'flame'
  | 'zap'
  | 'rocket'
  | 'layers';

export interface LocalAiServiceMeta {
  id: LocalAiServiceId;
  name: string;
  description: string;
  defaultBaseUrl: string;
  protocol: 'ollama' | 'openai';
  modelsPath: string;
  chatPath: string;
  downloadUrl: string;
  accentBg: string;
  hint: string;
}

export const LOCAL_AI_SERVICES: LocalAiServiceMeta[] = [
  {
    id: 'ollama',
    name: 'Ollama',
    description: 'Запуск моделей на видеокарте и ОЗУ одной командой, автоопределение списка моделей.',
    defaultBaseUrl: 'http://localhost:11434',
    protocol: 'ollama',
    modelsPath: '/api/tags',
    chatPath: '/api/chat',
    downloadUrl: 'https://ollama.com/download',
    accentBg: 'from-slate-700 to-slate-900',
    hint: 'Запустите Ollama на ПК или выберите папку с Modelfile / GGUF.',
  },
  {
    id: 'lmstudio',
    name: 'LM Studio',
    description: 'Удобное окно для скачивания и запуска GGUF-моделей с ускорением GPU.',
    defaultBaseUrl: 'http://localhost:1234',
    protocol: 'openai',
    modelsPath: '/v1/models',
    chatPath: '/v1/chat/completions',
    downloadUrl: 'https://lmstudio.ai/',
    accentBg: 'from-violet-600 to-indigo-700',
    hint: 'В LM Studio откройте вкладку Developer / Local Server и нажмите Start Server.',
  },
  {
    id: 'llamacpp',
    name: 'llama.cpp',
    description: 'Лёгкий и быстрый движок прямо для видеокарты, процессора и ноутбуков.',
    defaultBaseUrl: 'http://localhost:8080',
    protocol: 'openai',
    modelsPath: '/v1/models',
    chatPath: '/v1/chat/completions',
    downloadUrl: 'https://github.com/ggml-org/llama.cpp/releases',
    accentBg: 'from-amber-500 to-orange-600',
    hint: 'Запустите llama-server с флагом -m model.gguf -ngl 99 для GPU.',
  },
  {
    id: 'vllm',
    name: 'vLLM',
    description: 'Скоростной локальный сервер для мощных видеокарт и больших моделей.',
    defaultBaseUrl: 'http://localhost:8000',
    protocol: 'openai',
    modelsPath: '/v1/models',
    chatPath: '/v1/chat/completions',
    downloadUrl: 'https://docs.vllm.ai/',
    accentBg: 'from-sky-500 to-blue-700',
    hint: 'Запустите vllm serve <model> --port 8000 для OpenAI-совместимого API.',
  },
];

export const LOCAL_AI_SERVICE_MAP: Record<LocalAiServiceId, LocalAiServiceMeta> = {
  ollama: LOCAL_AI_SERVICES[0],
  lmstudio: LOCAL_AI_SERVICES[1],
  llamacpp: LOCAL_AI_SERVICES[2],
  vllm: LOCAL_AI_SERVICES[3],
};

export interface CustomAiIconPresetMeta {
  id: CustomAiIconPresetId;
  label: string;
  gradientClass: string;
}

export const CUSTOM_AI_ICON_PRESETS: CustomAiIconPresetMeta[] = [
  { id: 'brain', label: 'Мозг', gradientClass: 'from-indigo-500 to-blue-700' },
  { id: 'cpu', label: 'Чип', gradientClass: 'from-emerald-500 to-teal-700' },
  { id: 'bot', label: 'Агент', gradientClass: 'from-violet-500 to-purple-700' },
  { id: 'terminal', label: 'Код', gradientClass: 'from-slate-600 to-slate-900' },
  { id: 'flame', label: 'Искра', gradientClass: 'from-orange-500 to-rose-600' },
  { id: 'zap', label: 'Молния', gradientClass: 'from-amber-400 to-orange-600' },
  { id: 'rocket', label: 'Ракета', gradientClass: 'from-sky-500 to-cyan-600' },
  { id: 'layers', label: 'Слои', gradientClass: 'from-pink-500 to-fuchsia-700' },
];

export interface CustomAiContextFile {
  name: string;
  size: number;
  excerpt: string;
}

export interface CustomAiSettings {
  theme: CustomAiTheme;
  scale: number; // 0.8 - 1.3
  fontSize: CustomAiFontSize;
  systemPrompt: string;
  temperature: number; // 0 - 1.5
  maxTokens: number; // 256 - 8192
  useFolderContext: boolean;
}

export const DEFAULT_CUSTOM_AI_SETTINGS: CustomAiSettings = {
  theme: 'dark',
  scale: 1,
  fontSize: 'md',
  systemPrompt: 'Ты локальный помощник пользователя. Отвечай чётко, по делу и на русском языке.',
  temperature: 0.7,
  maxTokens: 2048,
  useFolderContext: true,
};

export interface CustomAiEntry {
  id: string;
  name: string;
  kind: CustomAiKind;
  serviceId?: LocalAiServiceId;
  baseUrl: string;
  model: string;
  folderPath?: string;
  detectedModelFiles?: string[];
  detectedScripts?: string[];
  recommendedEngine?: 'ollama' | 'llamacpp' | 'python' | 'context';
  contextFiles?: CustomAiContextFile[];
  iconType: 'preset' | 'image';
  iconPreset: CustomAiIconPresetId;
  iconImageDataUrl?: string;
  settings: CustomAiSettings;
  createdAt: string;
}

export interface CustomAiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface CustomAiChatSession {
  id: string;
  aiId: string;
  title: string;
  messages: CustomAiMessage[];
  updatedAt: string;
}

export interface FolderClassificationResult {
  modelFiles: string[];
  scriptFiles: string[];
  configFiles: string[];
  docFiles: string[];
  hasModelfile: boolean;
  recommendedEngine: 'ollama' | 'llamacpp' | 'python' | 'context';
  summary: string;
}

export const STORAGE_KEY_CUSTOM_AIS = 'dnevnik_dz_custom_ais_v1';
export const STORAGE_KEY_CUSTOM_AI_CHATS = 'dnevnik_dz_custom_ai_chats_v1';
export const MAX_CONTEXT_FILE_CHARS = 8000;
export const MAX_ICON_DATA_URL_LENGTH = 180_000;

export function isLocalAiServiceId(value: unknown): value is LocalAiServiceId {
  return (
    value === 'ollama' ||
    value === 'lmstudio' ||
    value === 'llamacpp' ||
    value === 'vllm'
  );
}

export function isIconPresetId(value: unknown): value is CustomAiIconPresetId {
  return CUSTOM_AI_ICON_PRESETS.some((p) => p.id === value);
}

export function isSafeIconDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length > MAX_ICON_DATA_URL_LENGTH) return false;
  return /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function isPrivateIpv4(hostname: string): boolean {
  const m = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return false;
  if (a === 127) return true;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function isAllowedLocalAiBaseUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '[::1]' || host === '::1') return true;
    if (host.endsWith('.local')) return true;
    if (isPrivateIpv4(host)) return true;
    return false;
  } catch {
    return false;
  }
}

export function normalizeLocalAiBaseUrl(rawUrl: string): string | null {
  if (!isAllowedLocalAiBaseUrl(rawUrl)) return null;
  const parsed = new URL(rawUrl.trim());
  parsed.hash = '';
  parsed.search = '';
  const cleanedPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanedPath}`;
}

export function classifyFolderFiles(fileNames: string[]): FolderClassificationResult {
  const modelFiles: string[] = [];
  const scriptFiles: string[] = [];
  const configFiles: string[] = [];
  const docFiles: string[] = [];
  let hasModelfile = false;

  for (const rawName of fileNames) {
    const name = String(rawName || '').trim();
    if (!name) continue;
    const base = name.split(/[/\\]/).pop() || name;
    const lower = base.toLowerCase();

    if (lower === 'modelfile' || lower.startsWith('modelfile.')) {
      hasModelfile = true;
      configFiles.push(name);
    } else if (/\.(gguf|safetensors|pt|pth|onnx|bin)$/i.test(lower)) {
      modelFiles.push(name);
    } else if (/\.(py|sh|bat|ps1|cmd|mjs|cjs)$/i.test(lower)) {
      scriptFiles.push(name);
    } else if (
      lower === 'config.json' ||
      lower === 'tokenizer.json' ||
      lower === 'tokenizer_config.json' ||
      lower === 'requirements.txt' ||
      lower === 'pyproject.toml' ||
      lower === 'package.json'
    ) {
      configFiles.push(name);
    } else if (/\.(md|txt|prompt|system)$/i.test(lower)) {
      docFiles.push(name);
    }
  }

  let recommendedEngine: FolderClassificationResult['recommendedEngine'] = 'context';
  if (hasModelfile) {
    recommendedEngine = 'ollama';
  } else if (modelFiles.some((f) => /\.gguf$/i.test(f))) {
    recommendedEngine = 'llamacpp';
  } else if (scriptFiles.some((f) => /\.py$/i.test(f))) {
    recommendedEngine = 'python';
  }

  let summary = 'Текстовые файлы и инструкции найдены — будут подключены как контекст агента.';
  if (recommendedEngine === 'ollama') {
    summary = `Найден Modelfile${modelFiles.length ? ` и ${modelFiles.length} файл(ов) весов` : ''} — готово для подключения через Ollama.`;
  } else if (recommendedEngine === 'llamacpp') {
    summary = `Найдены GGUF-модели (${modelFiles.length}) — можно запускать локально через llama.cpp или Ollama на видеокарте и ОЗУ.`;
  } else if (recommendedEngine === 'python') {
    summary = `Найдены скрипты агента (${scriptFiles.length}) — при запуске в Windows-приложении доступны файлы и настройки запуска.`;
  }

  return {
    modelFiles: modelFiles.slice(0, 20),
    scriptFiles: scriptFiles.slice(0, 20),
    configFiles: configFiles.slice(0, 20),
    docFiles: docFiles.slice(0, 20),
    hasModelfile,
    recommendedEngine,
    summary,
  };
}

export function clampCustomAiScale(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.max(0.8, Math.min(1.3, Math.round(n * 100) / 100));
}

export function clampTemperature(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0.7;
  return Math.max(0, Math.min(1.5, Math.round(n * 100) / 100));
}

export function clampMaxTokens(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 2048;
  return Math.max(256, Math.min(8192, Math.round(n)));
}

export function normalizeCustomAiSettings(raw: unknown): CustomAiSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CUSTOM_AI_SETTINGS };
  const rec = raw as Record<string, unknown>;
  const theme: CustomAiTheme =
    rec.theme === 'dark' || rec.theme === 'gray' || rec.theme === 'black' || rec.theme === 'light'
      ? rec.theme
      : DEFAULT_CUSTOM_AI_SETTINGS.theme;
  const fontSize: CustomAiFontSize =
    rec.fontSize === 'sm' || rec.fontSize === 'md' || rec.fontSize === 'lg'
      ? rec.fontSize
      : DEFAULT_CUSTOM_AI_SETTINGS.fontSize;
  return {
    theme,
    scale: clampCustomAiScale(rec.scale),
    fontSize,
    systemPrompt:
      typeof rec.systemPrompt === 'string'
        ? rec.systemPrompt.slice(0, 4000)
        : DEFAULT_CUSTOM_AI_SETTINGS.systemPrompt,
    temperature: clampTemperature(rec.temperature),
    maxTokens: clampMaxTokens(rec.maxTokens),
    useFolderContext:
      typeof rec.useFolderContext === 'boolean'
        ? rec.useFolderContext
        : DEFAULT_CUSTOM_AI_SETTINGS.useFolderContext,
  };
}

export function normalizeCustomAiEntry(raw: unknown): CustomAiEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 48) : '';
  if (!id || !name) return null;

  const kind: CustomAiKind = rec.kind === 'local_folder' ? 'local_folder' : 'service';
  const serviceId = isLocalAiServiceId(rec.serviceId) ? rec.serviceId : undefined;
  const fallbackUrl = serviceId ? LOCAL_AI_SERVICE_MAP[serviceId].defaultBaseUrl : 'http://localhost:11434';
  const baseUrl =
    typeof rec.baseUrl === 'string' && normalizeLocalAiBaseUrl(rec.baseUrl)
      ? (normalizeLocalAiBaseUrl(rec.baseUrl) as string)
      : fallbackUrl;

  const hasSafeImg = isSafeIconDataUrl(rec.iconImageDataUrl);
  const iconType: 'preset' | 'image' =
    rec.iconType === 'image' && hasSafeImg ? 'image' : 'preset';
  const iconPreset: CustomAiIconPresetId = isIconPresetId(rec.iconPreset)
    ? rec.iconPreset
    : 'brain';

  const contextFiles: CustomAiContextFile[] = Array.isArray(rec.contextFiles)
    ? rec.contextFiles
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f) => ({
          name: typeof f.name === 'string' ? f.name.slice(0, 120) : 'file.txt',
          size: typeof f.size === 'number' && Number.isFinite(f.size) ? Math.max(0, f.size) : 0,
          excerpt:
            typeof f.excerpt === 'string' ? f.excerpt.slice(0, MAX_CONTEXT_FILE_CHARS) : '',
        }))
        .slice(0, 16)
    : [];

  return {
    id,
    name,
    kind,
    serviceId,
    baseUrl,
    model: typeof rec.model === 'string' ? rec.model.trim().slice(0, 120) : '',
    folderPath: typeof rec.folderPath === 'string' ? rec.folderPath.slice(0, 500) : undefined,
    detectedModelFiles: Array.isArray(rec.detectedModelFiles)
      ? rec.detectedModelFiles.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : undefined,
    detectedScripts: Array.isArray(rec.detectedScripts)
      ? rec.detectedScripts.filter((x): x is string => typeof x === 'string').slice(0, 20)
      : undefined,
    recommendedEngine:
      rec.recommendedEngine === 'ollama' ||
      rec.recommendedEngine === 'llamacpp' ||
      rec.recommendedEngine === 'python' ||
      rec.recommendedEngine === 'context'
        ? rec.recommendedEngine
        : undefined,
    contextFiles,
    iconType,
    iconPreset,
    iconImageDataUrl: hasSafeImg ? (rec.iconImageDataUrl as string) : undefined,
    settings: normalizeCustomAiSettings(rec.settings),
    createdAt:
      typeof rec.createdAt === 'string' && !Number.isNaN(Date.parse(rec.createdAt))
        ? rec.createdAt
        : new Date().toISOString(),
  };
}

export function normalizeCustomAiList(raw: unknown): CustomAiEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomAiEntry[] = [];
  for (const item of raw) {
    const normalized = normalizeCustomAiEntry(item);
    if (!normalized || seen.has(normalized.id)) continue;
    seen.add(normalized.id);
    out.push(normalized);
  }
  return out;
}

export function normalizeCustomAiChats(raw: unknown): CustomAiChatSession[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomAiChatSession[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const aiId = typeof rec.aiId === 'string' ? rec.aiId.trim() : '';
    if (!id || !aiId) continue;
    const messages: CustomAiMessage[] = Array.isArray(rec.messages)
      ? rec.messages
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .filter((m) => m.role === 'user' || m.role === 'assistant')
          .map((m, idx) => ({
            id: typeof m.id === 'string' ? m.id : `m_${idx}`,
            role: m.role as 'user' | 'assistant',
            content: typeof m.content === 'string' ? m.content : '',
            createdAt:
              typeof m.createdAt === 'string' && !Number.isNaN(Date.parse(m.createdAt))
                ? m.createdAt
                : new Date().toISOString(),
          }))
      : [];
    out.push({
      id,
      aiId,
      title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim().slice(0, 80) : 'Новый чат',
      messages,
      updatedAt:
        typeof rec.updatedAt === 'string' && !Number.isNaN(Date.parse(rec.updatedAt))
          ? rec.updatedAt
          : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function buildContextPromptPrefix(
  ai: CustomAiEntry,
  attachedFiles: CustomAiContextFile[] = []
): string {
  const parts: string[] = [];
  if (ai.settings.systemPrompt.trim()) {
    parts.push(ai.settings.systemPrompt.trim());
  }
  const filesToInclude = [
    ...(ai.settings.useFolderContext ? (ai.contextFiles ?? []) : []),
    ...attachedFiles,
  ];
  if (filesToInclude.length > 0) {
    const blocks = filesToInclude
      .filter((f) => f.excerpt.trim().length > 0)
      .slice(0, 8)
      .map((f) => `--- Файл: ${f.name} ---\n${f.excerpt.slice(0, 3000)}`);
    if (blocks.length > 0) {
      parts.push(`Контекст из файлов пользователя:\n${blocks.join('\n\n')}`);
    }
  }
  return parts.join('\n\n');
}

export function makeCustomAiId(): string {
  return `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${Math.round(bytes)} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}
