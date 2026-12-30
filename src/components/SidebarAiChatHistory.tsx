import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, MessageSquare, Pencil, Pin, PinOff, Plus, Trash2, X } from 'lucide-react';
import {
  detectProviderFromUrl,
  isValidAiChatUrl,
  makeDefaultChatTitle,
  normalizeAiChatUrl,
  type AiChatHistoryItem,
} from '../utils/aiChatHistory';
import { getAiProvider, type AiProviderId } from '../utils/aiProviders';
import { isDesktopApp } from '../utils/desktopBridge';
import { AiProviderIcon } from './AiProviderIcon';

interface SidebarAiChatHistoryProps {
  chats: AiChatHistoryItem[];
  onOpenChat: (chat: AiChatHistoryItem) => void;
  onAddChat: (input: { providerId: AiProviderId; url: string; title: string }) => void;
  onTogglePin: (id: string) => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
  onCloseMobile?: () => void;
  animationSpeed?: number;
}

export function SidebarAiChatHistory({
  chats,
  onOpenChat,
  onAddChat,
  onTogglePin,
  onRenameChat,
  onDeleteChat,
  onCloseMobile,
  animationSpeed = 1,
}: SidebarAiChatHistoryProps) {
  const safeSpeed = Number.isFinite(animationSpeed) && animationSpeed > 0 ? animationSpeed : 1;
  const dur = (base: number) => Math.max(0.01, base / safeSpeed);

  const [addOpen, setAddOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [formError, setFormError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const desktop = isDesktopApp();

  const pinnedChats = useMemo(() => chats.filter((c) => c.pinned), [chats]);
  const recentChats = useMemo(() => chats.filter((c) => !c.pinned), [chats]);
  const detectedProvider = useMemo(() => detectProviderFromUrl(urlInput), [urlInput]);

  const handleCloseAdd = () => {
    setAddOpen(false);
    setUrlInput('');
    setTitleInput('');
    setFormError('');
  };

  const handleSubmitAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmedUrl = urlInput.trim();
    if (!trimmedUrl) {
      setFormError('Вставьте ссылку на чат');
      return;
    }
    const normalized = normalizeAiChatUrl(trimmedUrl);
    const providerId = normalized ? detectProviderFromUrl(normalized) : null;
    if (!normalized || !providerId || !isValidAiChatUrl(providerId, normalized)) {
      setFormError('Нужна https-ссылка DeepSeek, Gemini, Claude или ChatGPT');
      return;
    }
    const finalTitle = titleInput.trim() || makeDefaultChatTitle(providerId, normalized);
    onAddChat({ providerId, url: normalized, title: finalTitle });
    handleCloseAdd();
  };

  const startRename = (chat: AiChatHistoryItem) => {
    setEditingId(chat.id);
    setEditingTitle(chat.title);
  };

  const commitRename = () => {
    if (!editingId) return;
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameChat(editingId, trimmed);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const renderChatRow = (chat: AiChatHistoryItem) => {
    const provider = getAiProvider(chat.providerId);
    const isEditing = editingId === chat.id;

    return (
      <motion.li
        key={chat.id}
        layout
        data-motion="true"
        data-testid={`ai-chat-item-${chat.id}`}
        data-pinned={chat.pinned ? 'true' : 'false'}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: -8 }}
        transition={{ duration: dur(0.18), ease: [0.22, 1, 0.36, 1] }}
        className={`group relative flex items-center gap-1 rounded-lg px-1.5 py-1.5 transition-colors ${
          chat.pinned
            ? 'bg-blue-50/70 hover:bg-blue-50 dark:bg-blue-950/35 dark:hover:bg-blue-950/55'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800/80'
        }`}
      >
        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitRename();
            }}
            className="flex min-w-0 flex-1 items-center gap-1"
          >
            <AiProviderIcon providerId={chat.providerId} size="xs" />
            <input
              type="text"
              autoFocus
              aria-label="Новое название чата"
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') cancelRename();
              }}
              className="min-w-0 flex-1 rounded bg-slate-100 px-1.5 py-0.5 text-[12px] text-slate-900 outline-none dark:bg-slate-800/80 dark:text-slate-100"
            />
            <button
              type="submit"
              aria-label="Сохранить название"
              className="rounded p-0.5 text-emerald-600 hover:bg-emerald-100 dark:text-emerald-400 dark:hover:bg-emerald-950"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={cancelRename}
              aria-label="Отменить переименование"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <>
            {desktop ? (
              <button
                type="button"
                onClick={() => {
                  onOpenChat(chat);
                  onCloseMobile?.();
                }}
                title={`${chat.title} (${provider.name})`}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <AiProviderIcon providerId={chat.providerId} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-700 dark:text-slate-200">
                  {chat.title}
                </span>
              </button>
            ) : (
              <a
                href={chat.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  onOpenChat(chat);
                  onCloseMobile?.();
                }}
                title={`${chat.title} (${provider.name})`}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <AiProviderIcon providerId={chat.providerId} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-slate-700 dark:text-slate-200">
                  {chat.title}
                </span>
              </a>
            )}

            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => onTogglePin(chat.id)}
                aria-label={
                  chat.pinned
                    ? `Открепить чат «${chat.title}»`
                    : `Закрепить чат «${chat.title}»`
                }
                title={chat.pinned ? 'Открепить' : 'Закрепить'}
                className={`rounded p-1 transition-all ${
                  chat.pinned
                    ? 'text-blue-600 opacity-100 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-900/50'
                    : 'text-slate-400 opacity-70 hover:bg-slate-200 hover:text-slate-800 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-100'
                }`}
              >
                {chat.pinned ? (
                  <>
                    <Pin className="h-3 w-3 fill-current group-hover:hidden group-focus-visible:hidden" />
                    <PinOff className="hidden h-3 w-3 group-hover:block group-focus-visible:block" />
                  </>
                ) : (
                  <Pin className="h-3 w-3" />
                )}
              </button>
              <button
                type="button"
                onClick={() => startRename(chat)}
                aria-label={`Переименовать чат «${chat.title}»`}
                title="Переименовать"
                className="hidden rounded p-1 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-800 group-hover:inline-flex group-focus-within:inline-flex dark:hover:bg-slate-700 dark:hover:text-slate-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteChat(chat.id)}
                aria-label={`Удалить чат «${chat.title}»`}
                title="Удалить"
                className="hidden rounded p-1 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-700 group-hover:inline-flex group-focus-within:inline-flex dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </motion.li>
    );
  };

  return (
    <section
      aria-label="История чатов нейросетей"
      data-testid="sidebar-ai-chat-history"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="mb-2 flex items-center justify-between px-1.5">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <MessageSquare className="h-3.5 w-3.5 shrink-0" />
          <span>Чаты</span>
          {chats.length > 0 && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
              {chats.length}
            </span>
          )}
        </span>
        <button
          type="button"
          data-testid="ai-chat-add-btn"
          onClick={() => (addOpen ? handleCloseAdd() : setAddOpen(true))}
          aria-expanded={addOpen}
          aria-label={addOpen ? 'Закрыть форму добавления чата' : 'Добавить чат'}
          title={addOpen ? 'Закрыть форму' : 'Добавить ссылку на чат'}
          className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <Plus className={`h-3.5 w-3.5 transition-transform ${addOpen ? 'rotate-45' : ''}`} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {addOpen && (
          <motion.form
            key="ai-chat-add-form"
            data-motion="true"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: dur(0.2), ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmitAdd}
            className="mb-2 overflow-hidden"
          >
            <div className="space-y-1.5 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
              <div className="flex items-center gap-1.5">
                {detectedProvider && (
                  <AiProviderIcon providerId={detectedProvider} size="xs" />
                )}
                <input
                  type="url"
                  data-testid="ai-chat-url-input"
                  aria-label="Ссылка на чат"
                  placeholder="https://chat.deepseek.com/..."
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className="min-w-0 flex-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
                />
              </div>
              <input
                type="text"
                data-testid="ai-chat-title-input"
                aria-label="Название чата"
                placeholder="Название (необязательно)"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className="w-full rounded-md bg-slate-100 px-2 py-1 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
              />
              {formError && (
                <p
                  role="alert"
                  data-testid="ai-chat-form-error"
                  className="text-[10px] leading-snug font-medium text-rose-600 dark:text-rose-400"
                >
                  {formError}
                </p>
              )}
              <div className="flex items-center gap-1 pt-0.5">
                <button
                  type="submit"
                  data-testid="ai-chat-submit-btn"
                  className="flex-1 rounded-md bg-blue-700 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  Сохранить
                </button>
                <button
                  type="button"
                  onClick={handleCloseAdd}
                  className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Отмена
                </button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 pb-2">
        {chats.length === 0 ? null : (
          <div className="space-y-2.5">
            {pinnedChats.length > 0 && (
              <div>
                <div className="mb-1 flex items-center px-1.5 text-blue-700 dark:text-blue-400" title="Закреплённые">
                  <Pin className="h-3 w-3" aria-label="Закреплённые" />
                </div>
                <ul aria-label="Закреплённые чаты" className="space-y-0.5">
                  <AnimatePresence initial={false}>
                    {pinnedChats.map((chat) => renderChatRow(chat))}
                  </AnimatePresence>
                </ul>
              </div>
            )}

            {recentChats.length > 0 && (
              <div>
                {pinnedChats.length > 0 && (
                  <div className="mb-1 px-1.5 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                    Недавние
                  </div>
                )}
                <ul aria-label="Недавние чаты" className="space-y-0.5">
                  <AnimatePresence initial={false}>
                    {recentChats.map((chat) => renderChatRow(chat))}
                  </AnimatePresence>
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
