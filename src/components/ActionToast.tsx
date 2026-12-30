import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, FolderOpen, X } from 'lucide-react';
import type { ActionToastItem } from '../utils/actionToastLogic';

interface ActionToastProps {
  toast: ActionToastItem | null;
  onDismiss: () => void;
  onOpenFolder: (toast: ActionToastItem) => void;
  disableAnimations?: boolean;
}

export function ActionToast({
  toast,
  onDismiss,
  onOpenFolder,
  disableAnimations = false,
}: ActionToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  const canOpen = Boolean(toast && (toast.folderPath || toast.onOpen));
  const duration = disableAnimations ? 0 : 0.2;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[120] flex justify-center px-4"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            data-testid="action-toast"
            role="status"
            initial={disableAnimations ? false : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={disableAnimations ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl dark:bg-slate-100 dark:text-slate-900"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-400 dark:text-emerald-600"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 font-medium leading-snug">{toast.message}</span>
            {canOpen && (
              <button
                type="button"
                data-testid="action-toast-open-btn"
                onClick={() => {
                  onOpenFolder(toast);
                  onDismiss();
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{toast.openLabel}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="action-toast-dismiss-btn"
              onClick={onDismiss}
              aria-label="Закрыть уведомление"
              className="shrink-0 rounded-lg p-1 text-white/70 transition-colors hover:bg-white/10 hover:text-white dark:text-slate-500 dark:hover:bg-slate-200 dark:hover:text-slate-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
