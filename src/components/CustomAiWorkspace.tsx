import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  HardDrive,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Paperclip,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  CUSTOM_AI_ICON_PRESETS,
  LOCAL_AI_SERVICE_MAP,
  MAX_CONTEXT_FILE_CHARS,
  buildContextPromptPrefix,
  clampCustomAiScale,
  clampMaxTokens,
  clampTemperature,
  formatBytesCompact,
  normalizeLocalAiBaseUrl,
  type CustomAiChatSession,
  type CustomAiContextFile,
  type CustomAiEntry,
  type CustomAiFontSize,
  type CustomAiTheme,
} from '../utils/customAi';
import {
  fetchLocalAiHardwareInfo,
  isDesktopApp,
  probeLocalAiEndpoint,
  sendLocalAiChatMessage,
  type LocalAiHardwareInfo,
} from '../utils/desktopBridge';
import { buildStudyContextText } from '../utils/deepseekLogic';
import type { HomeworkItem } from '../types/homework';
import type { LectureRecord, NumberedLesson } from '../types/schedule';
import { CustomAiEntryIcon, CustomAiIcon } from './CustomAiIcon';
import { cropImageFileToDataUrl } from './AddCustomAiModal';

interface CustomAiWorkspaceProps {
  isOpen: boolean;
  ai: CustomAiEntry | null;
  chats: CustomAiChatSession[];
  onClose: () => void;
  onUpdateAi: (updated: CustomAiEntry) => void;
  onDeleteAi: (aiId: string) => void;
  onChangeChats: (next: CustomAiChatSession[]) => void;
  todayIso: string;
  groupName: string;
  homeworkItems: HomeworkItem[];
  todayLessons: NumberedLesson[];
  lectures: LectureRecord[];
}

const THEME_STYLES: Record<
  CustomAiTheme,
  {
    shell: string;
    sidebar: string;
    header: string;
    border: string;
    inputBg: string;
    muted: string;
    userBubble: string;
    assistantBubble: string;
    hoverRow: string;
    activeRow: string;
    heading: string;
    label: string;
  }
> = {
  dark: {
    shell: 'bg-[#141416] text-[#ececf1]',
    sidebar: 'bg-[#18181b]',
    header: 'bg-[#18181b]',
    border: '',
    inputBg: 'bg-[#202026]',
    muted: 'text-[#8e8e9a]',
    userBubble: 'bg-[#2b3042] text-white',
    assistantBubble: 'bg-[#1d1d22] text-[#ececf1]',
    hoverRow: 'hover:bg-[#232329]',
    activeRow: 'bg-[#272730] text-white',
    heading: 'text-white',
    label: 'Тёмная',
  },
  gray: {
    shell: 'bg-[#242830] text-slate-100',
    sidebar: 'bg-[#2c313b]',
    header: 'bg-[#2c313b]',
    border: '',
    inputBg: 'bg-[#353b47]',
    muted: 'text-slate-400',
    userBubble: 'bg-blue-700/80 text-white',
    assistantBubble: 'bg-[#2f3540] text-slate-100',
    hoverRow: 'hover:bg-[#363c48]',
    activeRow: 'bg-[#3c4352] text-white',
    heading: 'text-white',
    label: 'Графит',
  },
  black: {
    shell: 'bg-[#000000] text-zinc-100',
    sidebar: 'bg-[#09090b]',
    header: 'bg-[#09090b]',
    border: '',
    inputBg: 'bg-zinc-900',
    muted: 'text-zinc-500',
    userBubble: 'bg-zinc-800 text-white',
    assistantBubble: 'bg-zinc-950 text-zinc-100',
    hoverRow: 'hover:bg-zinc-900',
    activeRow: 'bg-zinc-800 text-white',
    heading: 'text-white',
    label: 'OLED',
  },
  light: {
    shell: 'bg-white text-slate-900',
    sidebar: 'bg-slate-50',
    header: 'bg-white',
    border: '',
    inputBg: 'bg-slate-100',
    muted: 'text-slate-500',
    userBubble: 'bg-blue-700 text-white',
    assistantBubble: 'bg-slate-100 text-slate-900',
    hoverRow: 'hover:bg-slate-200/70',
    activeRow: 'bg-blue-50 text-blue-900',
    heading: 'text-slate-900',
    label: 'Светлая',
  },
};

const FONT_SIZE_CLASS: Record<CustomAiFontSize, string> = {
  sm: 'text-[12.5px] leading-relaxed',
  md: 'text-[14px] leading-relaxed',
  lg: 'text-[16px] leading-relaxed',
};

const QUICK_PROMPTS = [
  'Помоги с сегодняшним ДЗ',
  'Составь план подготовки к парам',
  'Объясни тему последней лекции',
];

export function CustomAiWorkspace({
  isOpen,
  ai,
  chats,
  onClose,
  onUpdateAi,
  onDeleteAi,
  onChangeChats,
  todayIso,
  groupName,
  homeworkItems,
  todayLessons,
  lectures,
}: CustomAiWorkspaceProps) {
  const desktop = isDesktopApp();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMaximized, setIsMaximized] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [composerText, setComposerText] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<CustomAiContextFile[]>([]);
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [connStatus, setConnStatus] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle');
  const [connModels, setConnModels] = useState<string[]>([]);
  const [connError, setConnError] = useState('');
  const [hardware, setHardware] = useState<LocalAiHardwareInfo | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const iconUploadRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const aiChats = useMemo(
    () => (ai ? chats.filter((c) => c.aiId === ai.id) : []),
    [chats, ai]
  );

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return aiChats;
    return aiChats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [aiChats, searchQuery]);

  const activeChat = useMemo(
    () => aiChats.find((c) => c.id === activeChatId) || null,
    [aiChats, activeChatId]
  );

  const protocol = useMemo<'ollama' | 'openai'>(() => {
    if (!ai) return 'ollama';
    const svc = ai.serviceId ? LOCAL_AI_SERVICE_MAP[ai.serviceId] : null;
    return svc?.protocol ?? 'ollama';
  }, [ai]);

  useEffect(() => {
    if (!isOpen || !ai) return;
    setSettingsOpen(false);
    setConfirmDelete(false);
    setAttachedFiles([]);
    setActiveChatId(aiChats[0]?.id ?? null);
    setConnStatus('idle');
    setConnError('');
    if (desktop) {
      void fetchLocalAiHardwareInfo().then((info) => {
        if (info) setHardware(info);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, ai?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, settingsOpen, onClose]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeChat?.messages.length, sending]);

  if (!ai) return null;

  const theme = THEME_STYLES[ai.settings.theme] || THEME_STYLES.dark;
  const fontClass = FONT_SIZE_CLASS[ai.settings.fontSize] || FONT_SIZE_CLASS.md;

  const updateSettings = (patch: Partial<CustomAiEntry['settings']>) => {
    onUpdateAi({
      ...ai,
      settings: {
        ...ai.settings,
        ...patch,
      },
    });
  };

  const handleProbe = async () => {
    const clean = normalizeLocalAiBaseUrl(ai.baseUrl);
    if (!clean) {
      setConnStatus('offline');
      setConnError('Укажите корректный локальный адрес.');
      return;
    }
    setConnStatus('checking');
    setConnError('');
    const res = await probeLocalAiEndpoint(clean, protocol);
    if (res.ok) {
      setConnStatus('online');
      setConnModels(res.models);
      if (!ai.model && res.models.length > 0) {
        onUpdateAi({ ...ai, model: res.models[0] });
      }
    } else {
      setConnStatus('offline');
      setConnError(res.error || 'Не удалось подключиться.');
    }
  };

  const handleNewChat = () => {
    setActiveChatId(null);
    setComposerText('');
    setAttachedFiles([]);
  };

  const handleDeleteChat = (chatId: string) => {
    const next = chats.filter((c) => c.id !== chatId);
    onChangeChats(next);
    if (activeChatId === chatId) {
      setActiveChatId(null);
    }
  };

  const handleAttachFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const added: CustomAiContextFile[] = [];
    for (const f of files) {
      if (f.size > 512 * 1024) continue;
      try {
        const text = await f.text();
        added.push({
          name: f.name,
          size: f.size,
          excerpt: text.slice(0, MAX_CONTEXT_FILE_CHARS),
        });
      } catch {
        // skip binary
      }
    }
    if (added.length > 0) {
      setAttachedFiles((prev) => [...prev, ...added].slice(0, 8));
    }
  };

  const handleUploadNewIcon = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await cropImageFileToDataUrl(file);
    if (!dataUrl) return;
    onUpdateAi({ ...ai, iconType: 'image', iconImageDataUrl: dataUrl });
  };

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? composerText).trim();
    if (!text || sending) return;
    setComposerText('');

    const nowIso = new Date().toISOString();
    const userMsg = {
      id: `m_${Date.now().toString(36)}_u`,
      role: 'user' as const,
      content: text,
      createdAt: nowIso,
    };

    let targetChat = activeChat;
    let nextChats: CustomAiChatSession[];
    if (!targetChat) {
      targetChat = {
        id: `c_${Date.now().toString(36)}`,
        aiId: ai.id,
        title: text.slice(0, 44),
        messages: [userMsg],
        updatedAt: nowIso,
      };
      nextChats = [targetChat, ...chats];
      setActiveChatId(targetChat.id);
    } else {
      targetChat = {
        ...targetChat,
        messages: [...targetChat.messages, userMsg],
        updatedAt: nowIso,
      };
      nextChats = [targetChat, ...chats.filter((c) => c.id !== targetChat!.id)];
    }
    onChangeChats(nextChats);

    const studyContext = /дз|пар|лекц|расписан/i.test(text)
      ? buildStudyContextText({
          includeTodayLessons: true,
          includeHomework: true,
          includeLectures: /лекц/i.test(text),
          todayIso,
          groupName,
          homeworkItems,
          todayLessons,
          lectures,
        })
      : '';

    const systemParts = [buildContextPromptPrefix(ai, attachedFiles)];
    if (studyContext) {
      systemParts.push(`Актуальные данные из Дневника ДЗ:\n${studyContext.slice(0, 6000)}`);
    }
    const systemPrompt = systemParts.filter(Boolean).join('\n\n');

    const apiMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
    if (systemPrompt) {
      apiMessages.push({ role: 'system', content: systemPrompt });
    }
    for (const m of targetChat.messages.slice(-20)) {
      apiMessages.push({ role: m.role, content: m.content });
    }

    setSending(true);
    try {
      const res = await sendLocalAiChatMessage({
        baseUrl: ai.baseUrl,
        protocol,
        model: ai.model,
        messages: apiMessages,
        temperature: ai.settings.temperature,
        maxTokens: ai.settings.maxTokens,
      });

      const assistantMsg = {
        id: `m_${Date.now().toString(36)}_a`,
        role: 'assistant' as const,
        content: res.ok && res.content
          ? res.content
          : `Не удалось получить ответ от «${ai.name}» (${ai.baseUrl}).\n\n${res.error || 'Убедитесь, что локальный сервис запущен на видеокарте/ОЗУ.'}`,
        createdAt: new Date().toISOString(),
      };
      if (res.ok) setConnStatus('online');
      else setConnStatus('offline');

      const finalChat: CustomAiChatSession = {
        ...targetChat,
        messages: [...targetChat.messages, assistantMsg],
        updatedAt: new Date().toISOString(),
      };
      onChangeChats([finalChat, ...nextChats.filter((c) => c.id !== finalChat.id)]);
      setAttachedFiles([]);
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          key="custom-ai-workspace-root"
          data-testid="custom-ai-workspace"
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={ai.name}
            data-motion="true"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ fontSize: `${Math.round(ai.settings.scale * 100)}%` }}
            className={`relative z-10 flex overflow-hidden shadow-2xl ${theme.shell} ${theme.border} ${
              isMaximized
                ? 'h-full w-full rounded-xl'
                : 'h-[min(740px,90vh)] w-[min(1120px,96vw)] rounded-2xl'
            }`}
          >
            {/* Left chat history sidebar */}
            {sidebarOpen && (
              <aside
                className={`hidden w-60 shrink-0 flex-col sm:flex ${theme.sidebar} ${theme.border}`}
              >
                <div className="flex items-center justify-between gap-2 px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <CustomAiEntryIcon ai={ai} size="sm" />
                    <span className={`truncate text-sm font-bold ${theme.heading}`}>
                      {ai.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Скрыть историю чатов"
                    className={`rounded-lg p-1 ${theme.muted} ${theme.hoverRow}`}
                  >
                    <PanelLeftClose className="h-4 w-4" />
                  </button>
                </div>

                <div className="px-3 pb-2">
                  <button
                    type="button"
                    data-testid="custom-ai-new-chat-btn"
                    onClick={handleNewChat}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${theme.border} ${theme.inputBg} ${theme.hoverRow}`}
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    <span>Новый чат</span>
                  </button>
                </div>

                <div className="px-3 pb-2">
                  <div className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 ${theme.border} ${theme.inputBg}`}>
                    <Search className={`h-3.5 w-3.5 shrink-0 ${theme.muted}`} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Поиск чатов"
                      aria-label="Поиск чатов"
                      className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:opacity-60"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
                  {filteredChats.length === 0 ? (
                    <p className={`px-2 py-6 text-center text-[11px] leading-relaxed ${theme.muted}`}>
                      История пуста. Нажмите «Новый чат», чтобы начать.
                    </p>
                  ) : (
                    filteredChats.map((c) => {
                      const active = c.id === activeChatId;
                      return (
                        <div
                          key={c.id}
                          className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                            active ? theme.activeRow : theme.hoverRow
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveChatId(c.id)}
                            className="min-w-0 flex-1 truncate text-left font-medium"
                          >
                            {c.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChat(c.id)}
                            aria-label={`Удалить чат «${c.title}»`}
                            className="hidden rounded p-0.5 opacity-60 hover:text-rose-500 hover:opacity-100 group-hover:inline-flex"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className={`p-3 ${theme.border}`}>
                  <button
                    type="button"
                    data-testid="custom-ai-settings-footer-btn"
                    onClick={() => setSettingsOpen((v) => !v)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-xs transition-colors ${theme.hoverRow}`}
                  >
                    <CustomAiEntryIcon ai={ai} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{ai.name}</div>
                      <div className={`truncate text-[10px] ${theme.muted}`}>
                        {ai.model || (ai.serviceId ? LOCAL_AI_SERVICE_MAP[ai.serviceId].name : 'Локальный агент')}
                      </div>
                    </div>
                    <Settings2 className={`h-4 w-4 shrink-0 ${theme.muted}`} />
                  </button>
                </div>
              </aside>
            )}

            {/* Main chat area */}
            <div className="relative flex min-w-0 flex-1 flex-col">
              <header className={`flex items-center justify-between gap-2 px-4 py-2.5 ${theme.header} ${theme.border}`}>
                <div className="flex min-w-0 items-center gap-2.5">
                  {!sidebarOpen && (
                    <button
                      type="button"
                      onClick={() => setSidebarOpen(true)}
                      aria-label="Показать историю чатов"
                      className={`rounded-lg p-1.5 ${theme.muted} ${theme.hoverRow}`}
                    >
                      <PanelLeftOpen className="h-4 w-4" />
                    </button>
                  )}
                  <CustomAiEntryIcon ai={ai} size="sm" />
                  <h2 className={`truncate text-sm font-bold ${theme.heading}`}>
                    {ai.name}
                  </h2>
                  {ai.model && (
                    <span className={`hidden rounded-md px-1.5 py-0.5 text-[10px] font-medium sm:inline-block ${theme.border} ${theme.muted}`}>
                      {ai.model}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="custom-ai-probe-header-btn"
                    onClick={() => void handleProbe()}
                    title={`Проверить связь (${ai.baseUrl})`}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${theme.border} ${theme.hoverRow}`}
                  >
                    {connStatus === 'checking' ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : connStatus === 'online' ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    ) : connStatus === 'offline' ? (
                      <XCircle className="h-3 w-3 text-amber-500" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    <span className="hidden md:inline">
                      {connStatus === 'online'
                        ? 'В сети'
                        : connStatus === 'offline'
                          ? 'Офлайн'
                          : 'Проверить'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="custom-ai-settings-btn"
                    onClick={() => setSettingsOpen((v) => !v)}
                    aria-label="Настройки нейросети"
                    title="Настройки"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                      settingsOpen ? theme.activeRow : `${theme.muted} ${theme.hoverRow}`
                    }`}
                  >
                    <Settings2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMaximized((v) => !v)}
                    aria-label={isMaximized ? 'Восстановить размер' : 'Развернуть окно'}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.muted} ${theme.hoverRow}`}
                  >
                    {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрыть окно нейросети"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.muted} ${theme.hoverRow}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </header>

              {/* Messages */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
                {!activeChat || activeChat.messages.length === 0 ? (
                  <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-4 text-center">
                    <CustomAiEntryIcon ai={ai} size="xl" className="shadow-lg" />
                    <div className="space-y-1.5">
                      <h3 className={`text-xl font-bold ${theme.heading}`}>
                        Чем могу помочь?
                      </h3>
                      <p className={`text-xs leading-relaxed ${theme.muted}`}>
                        {ai.folderPath
                          ? `Подключена папка «${ai.folderPath}»${ai.contextFiles?.length ? ` · файлов контекста: ${ai.contextFiles.length}` : ''}.`
                          : `Локальный сервер: ${ai.baseUrl}${ai.model ? ` · модель: ${ai.model}` : ''}.`}
                      </p>
                      {connError && (
                        <p className="text-[11px] font-medium text-amber-500">
                          {connError}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {QUICK_PROMPTS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void handleSend(q)}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${theme.border} ${theme.inputBg} ${theme.hoverRow}`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto max-w-3xl space-y-4">
                    {activeChat.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        {msg.role === 'assistant' && (
                          <CustomAiEntryIcon ai={ai} size="md" className="mt-0.5" />
                        )}
                        <div
                          className={`group relative max-w-[82%] rounded-2xl px-4 py-2.5 whitespace-pre-wrap ${fontClass} ${
                            msg.role === 'user' ? theme.userBubble : theme.assistantBubble
                          }`}
                        >
                          {msg.content}
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.content)}
                            aria-label="Скопировать сообщение"
                            className={`absolute -bottom-6 right-1 hidden items-center gap-1 rounded px-1.5 py-0.5 text-[10px] group-hover:inline-flex ${theme.muted} ${theme.hoverRow}`}
                          >
                            {copiedId === msg.id ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedId === msg.id ? 'Скопировано' : 'Копировать'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                    {sending && (
                      <div className="flex items-center gap-3">
                        <CustomAiEntryIcon ai={ai} size="md" />
                        <div className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs ${theme.assistantBubble} ${theme.muted}`}>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Думаю…</span>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Composer */}
              <div className="px-4 pb-4 pt-1">
                <div className={`mx-auto max-w-3xl rounded-2xl p-2.5 ${theme.border} ${theme.inputBg}`}>
                  {attachedFiles.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5 px-1">
                      {attachedFiles.map((f, idx) => (
                        <span
                          key={`${f.name}_${idx}`}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-medium ${theme.border}`}
                        >
                          <span className="max-w-[140px] truncate">{f.name}</span>
                          <span className={theme.muted}>{formatBytesCompact(f.size)}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Убрать ${f.name}`}
                            className="opacity-70 hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={2}
                    data-testid="custom-ai-composer-input"
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={`Сообщение для ${ai.name}`}
                    className={`w-full resize-none bg-transparent px-1.5 py-1 outline-none placeholder:opacity-60 ${fontClass}`}
                  />

                  <div className="mt-1 flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className={`rounded-md px-2 py-0.5 font-medium ${theme.border} ${theme.muted}`}>
                        {ai.serviceId ? LOCAL_AI_SERVICE_MAP[ai.serviceId].name : 'Локальная папка'}
                      </span>
                      {hardware && (
                        <span className={`hidden items-center gap-1 sm:inline-flex ${theme.muted}`}>
                          <HardDrive className="h-3 w-3" />
                          ОЗУ {hardware.totalRamGb} ГБ
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => attachInputRef.current?.click()}
                        aria-label="Прикрепить файлы"
                        title="Прикрепить текстовые файлы или код"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.muted} ${theme.hoverRow}`}
                      >
                        <Paperclip className="h-4 w-4" />
                      </button>
                      <input
                        ref={attachInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        accept=".txt,.md,.json,.py,.js,.ts,.tsx,.jsx,.css,.html,.csv,.yml,.yaml,.log"
                        onChange={handleAttachFiles}
                      />
                      <button
                        type="button"
                        data-testid="custom-ai-send-btn"
                        disabled={!composerText.trim() || sending}
                        onClick={() => void handleSend()}
                        aria-label="Отправить сообщение"
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
                <p className={`mt-1.5 text-center text-[10px] ${theme.muted}`}>
                  Работает локально на вашем устройстве или через выбранный локальный сервис.
                </p>
              </div>

              {/* Slide-in Settings Panel */}
              <AnimatePresence>
                {settingsOpen && (
                  <motion.aside
                    key="custom-ai-settings-panel"
                    data-testid="custom-ai-settings-panel"
                    data-motion="true"
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className={`absolute inset-y-0 right-0 z-20 flex w-full max-w-xs flex-col shadow-2xl ${theme.sidebar} ${theme.border}`}
                  >
                    <div className={`flex items-center justify-between px-4 py-3 ${theme.border}`}>
                      <h3 className={`text-sm font-bold ${theme.heading}`}>Настройки</h3>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        aria-label="Закрыть настройки"
                        className={`rounded-lg p-1 ${theme.muted} ${theme.hoverRow}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                      {/* Identity */}
                      <div className="space-y-2">
                        <label className={`block font-semibold ${theme.heading}`}>
                          Название
                        </label>
                        <input
                          type="text"
                          value={ai.name}
                          onChange={(e) => onUpdateAi({ ...ai, name: e.target.value.slice(0, 48) })}
                          className={`w-full rounded-lg px-2.5 py-1.5 outline-none ${theme.border} ${theme.inputBg}`}
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className={`font-semibold ${theme.heading}`}>Иконка</span>
                          <button
                            type="button"
                            onClick={() => iconUploadRef.current?.click()}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium ${theme.border} ${theme.hoverRow}`}
                          >
                            <Upload className="h-3 w-3" />
                            <span>Загрузить</span>
                          </button>
                          <input
                            ref={iconUploadRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="hidden"
                            onChange={handleUploadNewIcon}
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {CUSTOM_AI_ICON_PRESETS.map((p) => {
                            const active = ai.iconType === 'preset' && ai.iconPreset === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  onUpdateAi({ ...ai, iconType: 'preset', iconPreset: p.id })
                                }
                                title={p.label}
                                className={`rounded-lg p-0.5 ${
                                  active ? 'ring-2 bg-slate-100/80 dark:bg-slate-800/70' : 'opacity-75 hover:opacity-100'
                                }`}
                              >
                                <CustomAiIcon iconType="preset" iconPreset={p.id} size="md" />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Theme */}
                      <div className="space-y-1.5">
                        <div className={`font-semibold ${theme.heading}`}>Тема</div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['dark', 'gray', 'black', 'light'] as CustomAiTheme[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              data-testid={`custom-ai-theme-${t}`}
                              onClick={() => updateSettings({ theme: t })}
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                                ai.settings.theme === t
                                  ? 'bg-blue-600/20 text-blue-400 dark:bg-slate-800/70'
                                  : `${theme.border} ${theme.hoverRow}`
                              }`}
                            >
                              {THEME_STYLES[t].label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Scale */}
                      <label className="block space-y-1">
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold ${theme.heading}`}>Масштаб</span>
                          <span className={`tabular-nums ${theme.muted}`}>
                            {Math.round(ai.settings.scale * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          data-testid="custom-ai-scale-slider"
                          min={0.8}
                          max={1.3}
                          step={0.05}
                          value={ai.settings.scale}
                          onChange={(e) =>
                            updateSettings({ scale: clampCustomAiScale(Number(e.target.value)) })
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>

                      {/* Font size */}
                      <div className="space-y-1.5">
                        <div className={`font-semibold ${theme.heading}`}>Размер шрифта</div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            ['sm', 'Мелкий'],
                            ['md', 'Обычный'],
                            ['lg', 'Крупный'],
                          ] as Array<[CustomAiFontSize, string]>).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => updateSettings({ fontSize: id })}
                              className={`rounded-lg px-2 py-1 text-[10.5px] font-semibold ${
                                ai.settings.fontSize === id
                                  ? 'bg-blue-600/20 text-blue-400 dark:bg-slate-800/70'
                                  : `${theme.border} ${theme.hoverRow}`
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Connection */}
                      <div className="space-y-1.5">
                        <div className={`font-semibold ${theme.heading}`}>Адрес сервера</div>
                        <input
                          type="url"
                          value={ai.baseUrl}
                          onChange={(e) => onUpdateAi({ ...ai, baseUrl: e.target.value })}
                          className={`w-full rounded-lg px-2.5 py-1.5 outline-none ${theme.border} ${theme.inputBg}`}
                        />
                        <div className={`font-semibold ${theme.heading}`}>Модель</div>
                        {connModels.length > 0 ? (
                          <select
                            value={ai.model}
                            onChange={(e) => onUpdateAi({ ...ai, model: e.target.value })}
                            className={`w-full rounded-lg px-2.5 py-1.5 outline-none ${theme.border} ${theme.inputBg}`}
                          >
                            {connModels.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={ai.model}
                            onChange={(e) => onUpdateAi({ ...ai, model: e.target.value })}
                            placeholder="qwen2.5:7b"
                            className={`w-full rounded-lg px-2.5 py-1.5 outline-none ${theme.border} ${theme.inputBg}`}
                          />
                        )}
                      </div>

                      {/* System prompt */}
                      <label className="block space-y-1">
                        <span className={`font-semibold ${theme.heading}`}>Системная инструкция</span>
                        <textarea
                          rows={3}
                          value={ai.settings.systemPrompt}
                          onChange={(e) => updateSettings({ systemPrompt: e.target.value })}
                          className={`w-full rounded-lg px-2.5 py-1.5 text-[11px] outline-none ${theme.border} ${theme.inputBg}`}
                        />
                      </label>

                      {/* Temperature */}
                      <label className="block space-y-1">
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold ${theme.heading}`}>Температура</span>
                          <span className={`tabular-nums ${theme.muted}`}>
                            {ai.settings.temperature.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={ai.settings.temperature}
                          onChange={(e) =>
                            updateSettings({ temperature: clampTemperature(Number(e.target.value)) })
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>

                      {/* Max tokens */}
                      <label className="block space-y-1">
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold ${theme.heading}`}>Макс. длина ответа</span>
                          <span className={`tabular-nums ${theme.muted}`}>
                            {ai.settings.maxTokens}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={256}
                          max={8192}
                          step={256}
                          value={ai.settings.maxTokens}
                          onChange={(e) =>
                            updateSettings({ maxTokens: clampMaxTokens(Number(e.target.value)) })
                          }
                          className="w-full accent-blue-600"
                        />
                      </label>

                      {/* Folder context toggle */}
                      <label className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-medium">Файлы папки в контексте</span>
                        <input
                          type="checkbox"
                          checked={ai.settings.useFolderContext}
                          onChange={(e) => updateSettings({ useFolderContext: e.target.checked })}
                          className="h-4 w-4 accent-blue-600"
                        />
                      </label>

                      {/* Hardware info */}
                      {hardware && (
                        <div className={`space-y-1 rounded-lg p-2.5 text-[10.5px] ${theme.border}`}>
                          <div className="flex items-center gap-1.5 font-semibold">
                            <Cpu className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Ресурсы устройства</span>
                          </div>
                          <div className={theme.muted}>CPU: {hardware.cpuCores} ядер</div>
                          <div className={theme.muted}>
                            ОЗУ: {hardware.totalRamGb} ГБ (свободно {hardware.freeRamGb} ГБ)
                          </div>
                          {hardware.gpus[0] && (
                            <div className={`truncate ${theme.muted}`}>GPU: {hardware.gpus[0]}</div>
                          )}
                        </div>
                      )}

                      {/* Delete */}
                      <div className={`pt-3 ${theme.border}`}>
                        {confirmDelete ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteAi(ai.id);
                                onClose();
                              }}
                              className="flex-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                            >
                              Подтвердить удаление
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(false)}
                              className={`rounded-lg px-2 py-1.5 text-[11px] ${theme.hoverRow}`}
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/10 bg-slate-100/80 dark:bg-slate-800/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Удалить нейросеть</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.aside>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
