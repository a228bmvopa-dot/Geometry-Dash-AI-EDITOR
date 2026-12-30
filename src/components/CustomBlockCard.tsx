import { useRef } from 'react';
import { GripHorizontal, Plus, Trash2 } from 'lucide-react';
import type { CustomPageBlock } from '../utils/editorSnapshotLogic';

interface CustomBlockCardProps {
  block: CustomPageBlock;
  editMode: boolean;
  onUpdate: (next: CustomPageBlock) => void;
  onHide: (blockId: string) => void;
}

export function CustomBlockCard({
  block,
  editMode,
  onUpdate,
  onHide,
}: CustomBlockCardProps) {
  const dragHeightRef = useRef<{ startY: number; startH: number } | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);

  const handleStartHeightDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const curRect = cardRef.current?.getBoundingClientRect();
    const startH = Math.max(84, Math.round(block.minHeight ?? curRect?.height ?? 120));
    dragHeightRef.current = { startY: e.clientY, startH };
    e.currentTarget.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      if (!dragHeightRef.current) return;
      const nextH = Math.max(84, Math.min(900, Math.round(dragHeightRef.current.startH + (ev.clientY - dragHeightRef.current.startY))));
      onUpdate({ ...block, minHeight: nextH });
    };
    const onUp = () => {
      dragHeightRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <section
      ref={cardRef}
      data-ve-id={`custom-block-${block.id}`}
      data-testid={`custom-block-${block.id}`}
      style={block.minHeight ? { minHeight: `${block.minHeight}px` } : undefined}
      className="relative flex flex-col gap-3 rounded-2xl bg-white p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold leading-snug">{block.title}</h3>
        {editMode && (
          <div data-ve-chrome="true" className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  ...block,
                  items: [...block.items, `Элемент ${block.items.length + 1}`],
                })
              }
              data-testid={`custom-block-add-item-${block.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Элемент</span>
            </button>
            <button
              type="button"
              onClick={() => onHide(block.id)}
              data-testid={`custom-block-delete-${block.id}`}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Удалить</span>
            </button>
          </div>
        )}
      </div>

      {block.items.length > 0 && (
        <div className="space-y-3">
          {block.items.map((itemText, idx) => (
            <div
              key={`${block.id}-item-${idx}`}
              className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-800 dark:bg-slate-800/70 dark:text-slate-200"
            >
              {itemText}
            </div>
          ))}
        </div>
      )}

      {editMode && (
        <button
          type="button"
          data-ve-chrome="true"
          data-testid={`custom-block-resize-h-${block.id}`}
          aria-label="Изменить высоту блока"
          onPointerDown={handleStartHeightDrag}
          className="mt-auto flex h-6 w-full cursor-ns-resize items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
        >
          <GripHorizontal className="h-4 w-4" />
        </button>
      )}
    </section>
  );
}
