import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  FolderOpen,
  HardDrive,
  Loader2,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { HomeworkItem } from '../types/homework';
import type { LectureRecord, NumberedLesson } from '../types/schedule';
import { AI_PROVIDERS, type AiProviderId } from '../utils/aiProviders';
import {
  buildAiBridgeSystemPrompt,
  parseAiActionsFromText,
  type ParsedAiAction,
} from '../utils/aiActionBridge';
import {
  getApiBaseUrl,
  getDesktopBridge,
  isDesktopApp,
  sendContextToAiDesktop,
} from '../utils/desktopBridge';

export interface AiActionExecutionResult {
  ok: boolean;
  message: string;
  data?: string;
}

interface AiActionBridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  todayIso: string;
  groupName: string;
  todayLessons: NumberedLesson[];
  homeworkItems: HomeworkItem[];
  lectures: LectureRecord[];
  pcWorkspaceDir: string;
  onChangePcWorkspaceDir: (dir: string) => void;
  onExecuteAction: (action: ParsedAiAction) => Promise<AiActionExecutionResult>;
}

type BridgeTab = 'commands' | 'pc';

export function AiActionBridgeModal({
  isOpen,
  onClose,
  todayIso,
  groupName,
  todayLessons,
  homeworkItems,
  lectures,
  pcWorkspaceDir,
  onChangePcWorkspaceDir,
  onExecuteAction,
}: AiActionBridgeModalProps) {
  const desktop = isDesktopApp();
  const [activeTab, setActiveTab] = useState<BridgeTab>('commands');
  const [promptInput, setPromptInput] = useState('');
  const [rawReply, setRawReply] = useState('');
  const [geminiAnswer, setGeminiAnswer] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});
  const [resultsById, setResultsById] = useState<Record<string, AiActionExecutionResult>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [pcFiles, setPcFiles] = useState<Array<{ name: string; isDirectory: boolean }> | null>(null);
  const [pcError, setPcError] = useState<string | null>(null);
  const [pcLoading, setPcLoading] = useState(false);

  const systemContextPrompt = useMemo(
    () =>
      buildAiBridgeSystemPrompt({
        todayIso,
        groupName,
        todayLessons,
        homeworkItems,
        lectures,
        hasPcWorkspace: desktop && Boolean(pcWorkspaceDir),
      }),
    [todayIso, groupName, todayLessons, homeworkItems, lectures, desktop, pcWorkspaceDir]
  );

  const parsedActions = useMemo(() => parseAiActionsFromText(rawReply), [rawReply]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const visibleActions = parsedActions.filter((a) => !dismissedIds[a.id]);
  const pendingAppActions = visibleActions.filter(
    (a) => !a.requiresPc && !resultsById[a.id]
  );

  const handleCopyBridgePrompt = async () => {
    try {
      await navigator.clipboard.writeText(systemContextPrompt);
      setCopiedPrompt(true);
      setToast('Инструкция и контекст скопированы. Вставьте их в чат с любой нейросетью.');
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setToast('Не удалось скопировать в буфер обмена.');
    }
  };

  const handleSendToDesktopProvider = async (providerId: AiProviderId) => {
    const res = await sendContextToAiDesktop(providerId, systemContextPrompt);
    if (res.ok) {
      setToast('Окно нейросети открыто, контекст скопирован в буфер (нажмите Ctrl+V).');
    } else {
      setToast('Не удалось открыть окно нейросети.');
    }
  };

  const handleAskGemini = async () => {
    const cleanPrompt = promptInput.trim();
    if (!cleanPrompt || isSending) return;
    setIsSending(true);
    setApiError(null);
    setGeminiAnswer(null);
    try {
      const resp = await fetch(`${getApiBaseUrl()}/api/ai/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          context: systemContextPrompt,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!resp.ok || !data.reply) {
        setApiError(data.error || 'Не удалось получить ответ от сервера.');
        return;
      }
      setGeminiAnswer(data.reply);
      setRawReply(data.reply);
      setDismissedIds({});
      setResultsById({});
    } catch {
      setApiError('Нет связи с сервером команд ИИ.');
    } finally {
      setIsSending(false);
    }
  };

  const handleRunAction = async (action: ParsedAiAction) => {
    setRunningId(action.id);
    try {
      const res = await onExecuteAction(action);
      setResultsById((prev) => ({ ...prev, [action.id]: res }));
    } catch {
      setResultsById((prev) => ({
        ...prev,
        [action.id]: { ok: false, message: 'Ошибка выполнения команды.' },
      }));
    } finally {
      setRunningId(null);
    }
  };

  const handleRunAllAppActions = async () => {
    for (const action of pendingAppActions) {
      await handleRunAction(action);
    }
  };

  const handleSelectFolder = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pcSelectFolder) return;
    setPcError(null);
    const res = await bridge.pcSelectFolder();
    if (res?.ok && res.folder) {
      onChangePcWorkspaceDir(res.folder);
      setPcFiles(null);
      setToast('Рабочая папка сохранена.');
    }
  };

  const handleClearFolder = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pcClearFolder) return;
    await bridge.pcClearFolder();
    onChangePcWorkspaceDir('');
    setPcFiles(null);
    setPcError(null);
    setToast('Доступ к папке отключён.');
  };

  const handleLoadPcFiles = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pcListFiles) return;
    setPcLoading(true);
    setPcError(null);
    try {
      const res = await bridge.pcListFiles('.');
      if (!res?.ok) {
        setPcError(res?.error || 'Не удалось прочитать папку.');
        return;
      }
      setPcFiles(res.items || []);
    } finally {
      setPcLoading(false);
    }
  };

  const handleOpenFolderInExplorer = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pcOpenPath) return;
    const res = await bridge.pcOpenPath('.');
    if (!res?.ok) {
      setPcError(res?.error || 'Не удалось открыть папку.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="ai-bridge-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Мост команд ИИ и рабочей папки ПК"
      data-testid="ai-bridge-modal"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
      >
        <header className="flex items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white dark:bg-blue-600">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                Мост команд ИИ → Дневник
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Каждое действие выполняется только после вашего нажатия «Разрешить».
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно моста ИИ"
            data-testid="ai-bridge-close-btn"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex items-center gap-1 bg-slate-50 px-5 pt-2 dark:bg-slate-950/60">
          <button
            type="button"
            data-testid="ai-bridge-tab-commands"
            onClick={() => setActiveTab('commands')}
            className={`rounded-t-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'commands'
                ? 'bg-white text-blue-700 dark:bg-slate-900 dark:text-blue-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Команды ИИ → Дневник
          </button>
          <button
            type="button"
            data-testid="ai-bridge-tab-pc"
            onClick={() => setActiveTab('pc')}
            className={`inline-flex items-center gap-1.5 rounded-t-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'pc'
                ? 'bg-white text-blue-700 dark:bg-slate-900 dark:text-blue-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5" />
            <span>Рабочая папка ПК</span>
          </button>
        </div>

        {toast && (
          <div className="bg-blue-50 px-5 py-2 text-xs font-medium text-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
            {toast}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'commands' ? (
            <div className="space-y-5">
              <div className="rounded-xl bg-slate-50/70 p-3.5 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      1. Передайте контекст дневника любой нейросети
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Скопирует расписание, долги и формат команд <span className="font-mono">dnevnik-action</span> для DeepSeek, Gemini, Claude или ChatGPT.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyBridgePrompt()}
                    data-testid="ai-bridge-copy-prompt-btn"
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    {copiedPrompt ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedPrompt ? 'Скопировано' : 'Скопировать инструкцию + контекст'}</span>
                  </button>
                </div>

                {desktop && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-2.5">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Открыть окно ПК с контекстом:
                    </span>
                    {AI_PROVIDERS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => void handleSendToDesktopProvider(p.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span className={`h-2 w-2 rounded-full ${p.accentBg}`} />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="ai-bridge-gemini-prompt"
                  className="block text-xs font-semibold text-slate-900 dark:text-slate-100"
                >
                  2. Запрос напрямую через Gemini (или пропустите и вставьте ответ ниже)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="ai-bridge-gemini-prompt"
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleAskGemini();
                      }
                    }}
                    placeholder="Например: Добавь ДЗ по физике — выучить §14 до завтра"
                    data-testid="ai-bridge-prompt-input"
                    className="h-9 flex-1 rounded-lg bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAskGemini()}
                    disabled={isSending || !promptInput.trim()}
                    data-testid="ai-bridge-send-btn"
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    {isSending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Спросить Gemini</span>
                  </button>
                </div>
                {apiError && (
                  <div
                    role="alert"
                    className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    {apiError}
                  </div>
                )}
                {geminiAnswer && (
                  <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs whitespace-pre-wrap text-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
                    {geminiAnswer.replace(/```(?:dnevnik-action|dnevnik_action|json)[\s\S]*?```/gi, '').trim() ||
                      'Команды сформированы и показаны ниже.'}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ai-bridge-reply-input"
                    className="text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    3. Вставьте ответ от DeepSeek / Gemini / Claude / ChatGPT с блоком команд
                  </label>
                  {rawReply && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawReply('');
                        setGeminiAnswer(null);
                        setDismissedIds({});
                        setResultsById({});
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      Очистить
                    </button>
                  )}
                </div>
                <textarea
                  id="ai-bridge-reply-input"
                  rows={4}
                  value={rawReply}
                  onChange={(e) => {
                    setRawReply(e.target.value);
                    setDismissedIds({});
                    setResultsById({});
                  }}
                  placeholder={'```dnevnik-action\n[{"type":"add_task","subject":"Физика","title":"Решить задачи 1-3"}]\n```'}
                  data-testid="ai-bridge-reply-input"
                  className="w-full rounded-lg bg-white p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Найденные команды ({visibleActions.length})
                  </h3>
                  {pendingAppActions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void handleRunAllAppActions()}
                      data-testid="ai-bridge-apply-all-btn"
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      <Play className="h-3 w-3" />
                      <span>Применить все для дневника ({pendingAppActions.length})</span>
                    </button>
                  )}
                </div>

                {visibleActions.length === 0 ? (
                  <div className="rounded-xl bg-slate-50/50 px-4 py-5 text-center text-xs text-slate-500 dark:bg-slate-950/40 dark:text-slate-400">
                    Вставьте ответ нейросети с блоком <span className="font-mono">dnevnik-action</span>, <span className="font-mono">json</span> или обычным JSON-массивом — команды появятся здесь для подтверждения.
                  </div>
                ) : (
                  <div className="space-y-2" data-testid="ai-bridge-actions-list">
                    {visibleActions.map((action) => {
                      const result = resultsById[action.id];
                      const isRunning = runningId === action.id;
                      return (
                        <div
                          key={action.id}
                          data-testid={`ai-bridge-action-${action.type}`}
                          className="rounded-xl bg-white p-3.5 dark:bg-slate-950/60"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {action.label}
                                </span>
                                {action.requiresPc && (
                                  <span className="rounded-[4px] bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                                    ПК
                                  </span>
                                )}
                              </div>
                              <p className="break-words text-xs text-slate-600 dark:text-slate-300">
                                {action.summary}
                              </p>
                            </div>

                            {!result && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isRunning}
                                  onClick={() => void handleRunAction(action)}
                                  data-testid={`ai-bridge-allow-${action.id}`}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  {isRunning ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  <span>Разрешить</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isRunning}
                                  onClick={() =>
                                    setDismissedIds((prev) => ({ ...prev, [action.id]: true }))
                                  }
                                  data-testid={`ai-bridge-deny-${action.id}`}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Отклонить</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {result && (
                            <div
                              className={`mt-2.5 rounded-lg px-3 py-2 text-xs ${
                                result.ok
                                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                                  : 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200'
                              }`}
                            >
                              <div className="font-medium">{result.message}</div>
                              {result.data && (
                                <pre className="mt-1.5 max-h-40 overflow-auto rounded bg-white/70 p-2 font-mono text-[11px] whitespace-pre-wrap text-slate-800 dark:bg-slate-950/70 dark:text-slate-200">
                                  {result.data}
                                </pre>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {desktop ? (
                <>
                  <div className="rounded-xl bg-slate-50/70 p-4 dark:bg-slate-950/50">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                      <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          Безопасный доступ только к выбранной папке
                        </p>
                        <p>
                          Нейросети видят только ту папку, которую вы укажете ниже. Выход за её пределы, запуск системных команд и удаление файлов заблокированы.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white p-4 dark:bg-slate-950/60">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Текущая рабочая папка:
                    </div>
                    <div className="mt-1 break-all font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {pcWorkspaceDir || 'Не выбрана'}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSelectFolder()}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Выбрать папку</span>
                      </button>
                      {pcWorkspaceDir && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleLoadPcFiles()}
                            disabled={pcLoading}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <RefreshCw className={`h-3.5 w-3.5 ${pcLoading ? 'animate-spin' : ''}`} />
                            <span>Показать файлы</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenFolderInExplorer()}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            <span>Открыть в Проводнике</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleClearFolder()}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Очистить</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {pcError && (
                    <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                      {pcError}
                    </div>
                  )}

                  {pcFiles && (
                    <div className="rounded-xl bg-white p-3.5 dark:bg-slate-950/60">
                      <div className="mb-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Содержимое папки ({pcFiles.length})
                      </div>
                      {pcFiles.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">Папка пуста.</p>
                      ) : (
                        <ul className="max-h-52 space-y-1 overflow-y-auto text-xs">
                          {pcFiles.map((item) => (
                            <li
                              key={item.name}
                              className="flex items-center gap-2 rounded-md px-2 py-1 font-mono text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900"
                            >
                              <span className="text-[10px] font-semibold text-slate-400">
                                {item.isDirectory ? 'DIR' : 'FILE'}
                              </span>
                              <span className="truncate">{item.name}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3 rounded-xl bg-slate-50/70 p-5 text-xs leading-relaxed text-slate-600 dark:bg-slate-950/50 dark:text-slate-300">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <HardDrive className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                    <span>Работа с файлами ПК доступна в версии для Windows (.exe)</span>
                  </div>
                  <p>
                    Обычный браузер запрещает сайтам читать и записывать файлы на компьютере напрямую. В приложении «Дневник ДЗ» для Windows (.exe) вы можете выбрать одну безопасную папку для учёбы, и нейросети смогут читать или создавать там конспекты только после вашего подтверждения.
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Прямо сейчас в браузере работают все команды для дневника: добавление ДЗ и долгов, отметка «Сдано», оценки, конспекты, переходы по вкладкам и копирование в буфер обмена.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
