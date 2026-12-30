import { useEffect, useState } from 'react';
import { Check, Download, Save, X } from 'lucide-react';
import {
  formatEditorSnapshotMarkdown,
  type EditorChangeCard,
} from '../utils/editorSnapshotLogic';
import { getAdminApiToken, requestAdminApiToken } from '../utils/changelogLogic';
import { APP_VERSION } from '../utils/storageMigration';

interface EditorWishesModalProps {
  isOpen: boolean;
  cards: EditorChangeCard[];
  onClose: () => void;
  onSavedSuccess?: (savedCards: EditorChangeCard[]) => void;
}

function downloadMarkdownFallback(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function EditorWishesModal({
  isOpen,
  cards,
  onClose,
  onSavedSuccess,
}: EditorWishesModalProps) {
  const [cardNotes, setCardNotes] = useState<Record<string, string>>({});
  const [generalWishes, setGeneralWishes] = useState('');
  const [passcode, setPasscode] = useState('');
  const [needsTokenAuth, setNeedsTokenAuth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFileName, setSavedFileName] = useState<string | null>(null);
  const [savedMarkdown, setSavedMarkdown] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSavedFileName(null);
      setSavedMarkdown(null);
      setNeedsTokenAuth(!getAdminApiToken());
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const insertCardReference = (card: EditorChangeCard) => {
    const token = `${card.code} (${card.label})`;
    setGeneralWishes((prev) => {
      if (!prev.trim()) return `${token}: `;
      const sep = prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' ';
      return `${prev}${sep}${token} `;
    });
  };

  const handleSaveSnapshot = async () => {
    setError(null);
    setSaving(true);
    try {
      let token = getAdminApiToken();
      if (!token) {
        if (!passcode.trim()) {
          setNeedsTokenAuth(true);
          setError('Введите пароль администратора.');
          return;
        }
        const authRes = await requestAdminApiToken(passcode.trim());
        if (!authRes.ok || !authRes.token) {
          setError(authRes.error || 'Неверный пароль администратора.');
          return;
        }
        token = authRes.token;
        setPasscode('');
        setNeedsTokenAuth(false);
      }

      const markdown = formatEditorSnapshotMarkdown({
        appVersion: APP_VERSION,
        savedAtIso: new Date().toISOString(),
        cards,
        cardNotes,
        generalWishes,
      });

      let savedOk = false;
      try {
        const res = await fetch('/api/editor-snapshot', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            markdown,
            cards,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          fileName?: string;
          error?: string;
        };
        if (res.status === 401) {
          setNeedsTokenAuth(true);
          setError('Введите пароль администратора ещё раз.');
          return;
        }
        if (res.ok && data.ok) {
          setSavedFileName(data.fileName || 'AI_EDITOR_CHANGES.md');
          savedOk = true;
        } else {
          setError(data.error || 'Сервер не сохранил файл. Скачайте его кнопкой ниже.');
        }
      } catch {
        setError('Сервер недоступен. Скачайте файл кнопкой ниже.');
      }

      setSavedMarkdown(markdown);
      if (savedOk) {
        onSavedSuccess?.(cards);
        setCardNotes({});
        setGeneralWishes('');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-ve-ui="true"
      data-testid="editor-wishes-modal-backdrop"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Пожелания"
        data-testid="editor-wishes-modal"
        className="flex max-h-[90vh] w-[min(96vw,840px)] flex-col overflow-hidden rounded-2xl bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      >
        <div className="flex items-center justify-between gap-3 bg-white px-4 py-3 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="truncate text-xl font-bold leading-tight">Пожелания</h2>
            <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
              {cards.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно пожеланий"
            data-testid="wish-modal-close-btn"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          {cards.length === 0 ? (
            <div className="rounded-2xl bg-white p-4 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              Изменений пока нет.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cards.map((card) => (
                <div
                  key={card.id}
                  data-testid={`wish-card-${card.code}`}
                  className="flex flex-col gap-3 rounded-2xl bg-white p-3 dark:bg-slate-900"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => insertCardReference(card)}
                        data-testid={`wish-card-ref-${card.code}`}
                        className="min-w-0 text-left text-base font-bold leading-snug text-blue-700 hover:underline dark:text-blue-400"
                      >
                        {card.code} · {card.label}
                      </button>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {card.kindLabel}
                      </span>
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-400">
                      {card.tab}
                    </div>
                    <div className="break-words rounded-xl bg-slate-50 px-2.5 py-1.5 text-sm text-slate-800 dark:bg-slate-800/70 dark:text-slate-200">
                      {card.summary}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={cardNotes[card.id] ?? ''}
                    onChange={(e) =>
                      setCardNotes((prev) => ({
                        ...prev,
                        [card.id]: e.target.value,
                      }))
                    }
                    placeholder={`Комментарий к ${card.code}`}
                    data-testid={`wish-card-note-${card.code}`}
                    className="w-full resize-none rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 rounded-2xl bg-white p-3 dark:bg-slate-900">
            <label
              htmlFor="wish-general-textarea"
              className="block text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Общие пожелания
            </label>
            <textarea
              id="wish-general-textarea"
              rows={3}
              value={generalWishes}
              onChange={(e) => setGeneralWishes(e.target.value)}
              placeholder="Напишите задачу и упомяните нужные карточки (например: K1, K2)"
              data-testid="wish-general-input"
              className="w-full resize-y rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400"
            />
          </div>

          {needsTokenAuth && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 dark:bg-slate-900">
              <label
                htmlFor="wish-passcode-input"
                className="text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Пароль журнала
              </label>
              <input
                id="wish-passcode-input"
                type="password"
                autoComplete="off"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Пароль"
                data-testid="wish-passcode-input"
                className="h-9 min-w-[160px] flex-1 rounded-xl bg-slate-100 px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              data-testid="wish-modal-error"
              className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {savedFileName && (
            <div
              data-testid="wish-saved-banner"
              className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-bold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>Сохранено в {savedFileName}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 bg-white px-4 py-3 dark:bg-slate-900">
          {savedMarkdown && (
            <button
              type="button"
              onClick={() => downloadMarkdownFallback('AI_EDITOR_CHANGES.md', savedMarkdown)}
              data-testid="wish-download-fallback-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              <span>Скачать .md</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-xl bg-slate-100 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Закрыть
          </button>
          <button
            type="button"
            disabled={saving || cards.length === 0}
            onClick={() => void handleSaveSnapshot()}
            data-testid="wish-save-submit-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-slate-700"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Сохранение…' : 'Сохранить файл'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
