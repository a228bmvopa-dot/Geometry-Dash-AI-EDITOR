import { ArrowDown, ArrowUp, GripVertical, RotateCcw, Share2, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

interface BlockEditBannerProps {
  hiddenBlocks: Array<{ id: string; label: string }>;
  onRestoreBlock: (id: string) => void;
  onRestoreAll: () => void;
  onExitEditMode: () => void;
}

export function BlockEditBanner({
  hiddenBlocks,
  onRestoreBlock,
  onRestoreAll,
  onExitEditMode,
}: BlockEditBannerProps) {
  return (
    <div
      data-testid="block-edit-mode-banner"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-sm dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-base font-bold text-slate-900 dark:text-slate-100">
          Редактирование блоков
        </span>
        {hiddenBlocks.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {hiddenBlocks.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onRestoreBlock(b.id)}
                className="inline-flex h-8 items-center rounded-xl bg-slate-100 px-3 text-sm font-semibold text-blue-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
              >
                + {b.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRestoreAll}
          data-testid="restore-all-blocks-btn"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Сброс порядка</span>
        </button>
        <button
          type="button"
          onClick={onExitEditMode}
          data-testid="exit-block-edit-btn"
          className="inline-flex h-9 items-center rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
        >
          Готово
        </button>
      </div>
    </div>
  );
}

interface EditableBlockShellProps {
  blockId: string;
  label: string;
  editMode: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onHide: () => void;
  onDropBlock: (sourceBlockId: string, targetBlockId: string) => void;
  exportModeEnabled?: boolean;
  onExportBlock?: () => void;
  children: ReactNode;
}

export function EditableBlockShell({
  blockId,
  label,
  editMode,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onHide,
  onDropBlock,
  exportModeEnabled = false,
  onExportBlock,
  children,
}: EditableBlockShellProps) {
  const stableContent = <div data-ve-id={`page-block-${blockId}`}>{children}</div>;

  if (!editMode && (!exportModeEnabled || !onExportBlock)) {
    return stableContent;
  }

  if (!editMode && exportModeEnabled && onExportBlock) {
    return (
      <div className="space-y-3" data-testid={`exportable-block-${blockId}`}>
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onExportBlock}
            data-testid={`export-block-${blockId}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-blue-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>Экспорт: {label}</span>
          </button>
        </div>
        {stableContent}
      </div>
    );
  }

  return (
    <div
      data-testid={`editable-block-${blockId}`}
      data-page-block-id={blockId}
      className="relative space-y-3 rounded-2xl bg-blue-500/8 p-3 transition-colors dark:bg-blue-400/10"
    >
      <div
        data-ve-chrome="true"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm dark:bg-slate-900"
      >
        <div
          data-block-drag-handle="true"
          data-testid={`block-drag-handle-${blockId}`}
          title="Перетащить весь блок"
          className="flex min-w-0 cursor-grab select-none items-center gap-2 font-semibold text-slate-900 active:cursor-grabbing dark:text-slate-100"
        >
          <GripVertical className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
          <span className="truncate">{label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {exportModeEnabled && onExportBlock && (
            <button
              type="button"
              onClick={onExportBlock}
              data-testid={`export-block-${blockId}`}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-blue-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Экспорт</span>
            </button>
          )}
          <button
            type="button"
            disabled={isFirst}
            onClick={onMoveUp}
            aria-label={`Поднять блок ${label}`}
            data-testid={`block-move-up-${blockId}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={onMoveDown}
            aria-label={`Опустить блок ${label}`}
            data-testid={`block-move-down-${blockId}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onHide}
            aria-label={`Удалить блок ${label}`}
            data-testid={`block-hide-${blockId}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Удалить</span>
          </button>
        </div>
      </div>
      {stableContent}
    </div>
  );
}
