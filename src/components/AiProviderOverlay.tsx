import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  ExternalLink,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from 'lucide-react';
import type { HomeworkItem } from '../types/homework';
import type { LectureRecord, NumberedLesson } from '../types/schedule';
import { AI_PROVIDERS, getAiProvider, type AiProviderId } from '../utils/aiProviders';
import { buildStudyContextText } from '../utils/deepseekLogic';
import { AiProviderIcon } from './AiProviderIcon';

interface AiProviderOverlayProps {
  isOpen: boolean;
  providerId: AiProviderId;
  onChangeProvider: (provider: AiProviderId) => void;
  onClose: () => void;
  todayIso: string;
  groupName: string;
  homeworkItems: HomeworkItem[];
  todayLessons: NumberedLesson[];
  lectures: LectureRecord[];
  onOpenAiBridge?: () => void;
}

export function AiProviderOverlay({
  isOpen,
  providerId,
  onChangeProvider,
  onClose,
  todayIso,
  groupName,
  homeworkItems,
  todayLessons,
  lectures,
  onOpenAiBridge,
}: AiProviderOverlayProps) {
  const provider = getAiProvider(providerId);
  const [isMaximized, setIsMaximized] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });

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

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isMaximized) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: dragOffset.x,
      originY: dragOffset.y,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || isMaximized) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const maxX = Math.max(120, Math.floor(window.innerWidth * 0.45));
    const maxY = Math.max(80, Math.floor(window.innerHeight * 0.4));
    setDragOffset({
      x: Math.max(-maxX, Math.min(maxX, dragRef.current.originX + dx)),
      y: Math.max(-maxY, Math.min(maxY, dragRef.current.originY + dy)),
    });
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const copyContext = async (kind: 'lessons' | 'homework' | 'lectures') => {
    const text = buildStudyContextText({
      includeTodayLessons: kind === 'lessons',
      includeHomework: kind === 'homework',
      includeLectures: kind === 'lectures',
      todayIso,
      groupName,
      homeworkItems,
      todayLessons,
      lectures,
    });
    if (!text) {
      setToast('Нет данных для копирования.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setToast(`Скопировано — вставьте (Ctrl+V) в ${provider.name}.`);
    } catch {
      setToast('Не удалось скопировать в буфер обмена.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="ai-provider-overlay-root"
      data-testid="ai-provider-overlay"
      data-motion="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
    >
      <motion.div
        role="dialog"
        aria-label={provider.name}
        data-motion="true"
        initial={{ opacity: 0, scale: 0.96, y: (isMaximized ? 0 : dragOffset.y) + 14 }}
        animate={{
          opacity: 1,
          scale: 1,
          x: isMaximized ? 0 : dragOffset.x,
          y: isMaximized ? 0 : dragOffset.y,
        }}
        exit={{
          opacity: 0,
          scale: 0.96,
          x: isMaximized ? 0 : dragOffset.x,
          y: (isMaximized ? 0 : dragOffset.y) + 10,
        }}
        transition={{
          opacity: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
          scale: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
          x: { duration: 0 },
          y: { duration: dragRef.current.active ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] },
        }}
        className={`pointer-events-auto flex flex-col overflow-hidden border-[#2f2f35] bg-[#141416] text-[#ececf1] shadow-2xl shadow-black/60 ${
          isMaximized
            ? 'h-full w-full rounded-xl'
            : 'h-[min(640px,84vh)] w-[min(860px,95vw)] rounded-2xl'
        }`}
      >
        <header
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex flex-wrap items-center justify-between gap-2 bg-[#18181a] px-3 py-2.5 select-none"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {AI_PROVIDERS.map((p) => {
              const active = p.id === providerId;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`ai-overlay-tab-${p.id}`}
                  onClick={() => onChangeProvider(p.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-[#a1a1aa] hover:bg-[#232328] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="ai-overlay-active-tab"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-lg bg-[#2a2d3a] ring-white/15"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <AiProviderIcon providerId={p.id} size="xs" />
                    <span>{p.name}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsMaximized((v) => !v)}
              aria-label={isMaximized ? 'Восстановить размер' : 'Развернуть окно'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#a1a1aa] hover:bg-[#26262b] hover:text-white"
            >
              {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть окно нейросетей"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#a1a1aa] hover:bg-[#26262b] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <AnimatePresence>
        {toast && (
          <motion.div
            key={toast}
            data-motion="true"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="bg-[#222534] px-4 py-1.5 text-center text-xs text-[#c7d2fe]"
          >
            {toast}
          </motion.div>
        )}
        </AnimatePresence>

        <motion.div
          key={providerId}
          data-motion="true"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center"
        >
          <motion.div
            data-motion="true"
            initial={{ scale: 0.88 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
          >
            <AiProviderIcon
              providerId={providerId}
              size="xl"
              className="shadow-lg"
            />
          </motion.div>

          <div className="max-w-md space-y-1.5">
            <h2 className="text-xl font-bold text-white">{provider.name}</h2>
            <p className="text-sm text-[#a1a1aa]">{provider.tagline}</p>
            <p className="pt-1 text-xs leading-relaxed text-[#71717a]">
              В веб-браузере сайт {provider.name} защищён от встраивания внутри страницы. В приложении для Windows (.exe) он открывается отдельным свободным окном прямо из меню «Нейросети».
            </p>
          </div>

          <a
            href={provider.url}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`open-external-${provider.id}-btn`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            <span>Открыть {provider.name}</span>
            <ExternalLink className="h-4 w-4" />
          </a>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void copyContext('lessons')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1e1e22] px-3 text-xs font-medium text-[#d4d4d8] hover:bg-[#27272c] hover:text-white dark:bg-slate-800/70"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Копировать пары</span>
            </button>
            <button
              type="button"
              onClick={() => void copyContext('homework')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1e1e22] px-3 text-xs font-medium text-[#d4d4d8] hover:bg-[#27272c] hover:text-white dark:bg-slate-800/70"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Копировать ДЗ</span>
            </button>
            <button
              type="button"
              onClick={() => void copyContext('lectures')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1e1e22] px-3 text-xs font-medium text-[#d4d4d8] hover:bg-[#27272c] hover:text-white dark:bg-slate-800/70"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Копировать лекции</span>
            </button>
            {onOpenAiBridge && (
              <button
                type="button"
                onClick={onOpenAiBridge}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600/20 px-3 text-xs font-semibold text-blue-200 hover:bg-blue-600/30 hover:text-white dark:bg-slate-800/70"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Команды ИИ → Дневник</span>
              </button>
            )}
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
