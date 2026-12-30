export const ACTION_TOAST_DURATION_MS = 5500;
export const ACTION_TOAST_EVENT_NAME = 'dnevnik:action-toast';

export interface ActionToastPayload {
  id?: string;
  message: string;
  folderPath?: string;
  openLabel?: string;
  onOpen?: () => void;
  durationMs?: number;
}

export interface ActionToastItem {
  id: string;
  message: string;
  folderPath?: string;
  openLabel: string;
  onOpen?: () => void;
  durationMs: number;
  createdAt: number;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Форматирует дату и время в виде "26.12.2026 · 13:22:45" для живых часов в «Пары сегодня».
 */
export function formatLiveDateTimeRu(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return '';
  }
  const day = pad2(date.getDate());
  const month = pad2(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());
  return `${day}.${month}.${year} · ${hours}:${minutes}:${seconds}`;
}

/**
 * Извлекает родительскую папку из полного пути к файлу (Windows и POSIX).
 */
export function extractParentFolder(filePath: string): string {
  const clean = filePath.trim();
  if (!clean) return '';
  const lastSlash = Math.max(clean.lastIndexOf('\\'), clean.lastIndexOf('/'));
  if (lastSlash < 0) return '.';
  if (lastSlash === 2 && /^[A-Za-z]:/.test(clean)) {
    return clean.slice(0, 3);
  }
  if (lastSlash === 0) return clean.slice(0, 1);
  return clean.slice(0, lastSlash);
}

export function normalizeActionToast(
  payload: ActionToastPayload,
  nowMs = Date.now()
): ActionToastItem | null {
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (!message) return null;
  const durationMs =
    typeof payload.durationMs === 'number' &&
    Number.isFinite(payload.durationMs) &&
    payload.durationMs >= 1000
      ? Math.min(15000, Math.round(payload.durationMs))
      : ACTION_TOAST_DURATION_MS;
  const id =
    payload.id && payload.id.trim()
      ? payload.id.trim()
      : `toast-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
  const folderPath =
    typeof payload.folderPath === 'string' && payload.folderPath.trim()
      ? payload.folderPath.trim()
      : undefined;
  const openLabel =
    typeof payload.openLabel === 'string' && payload.openLabel.trim()
      ? payload.openLabel.trim()
      : 'Открыть';

  return {
    id,
    message: message.slice(0, 180),
    folderPath,
    openLabel,
    onOpen: payload.onOpen,
    durationMs,
    createdAt: nowMs,
  };
}

/**
 * Безопасная отправка нижнего уведомления из любого компонента приложения.
 */
export function emitActionToast(payload: ActionToastPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ActionToastPayload>(ACTION_TOAST_EVENT_NAME, { detail: payload })
  );
}
