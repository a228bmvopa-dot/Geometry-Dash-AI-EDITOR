import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Sparkles, X } from 'lucide-react';
import type { MainTab } from '../types/schedule';

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  selector: string;
  preferredTab?: MainTab;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'nav',
    title: 'Навигация и свои вкладки',
    description:
      'Разделы: «Пары», «Расписание», «Задания» (внутри — задания, приоритеты и лекции) и «Сводка». «Настройки» открываются шестерёнкой рядом с заголовком.',
    selector: '[data-tutorial-target="sidebar-nav"]',
  },
  {
    id: 'banner',
    title: 'Закреплённый экран и время выхода',
    description:
      'Сверху всегда виден текущий урок/пара, отсчёт времени, во сколько выходить с учётом вашей дороги, а также ближайшие автобусы и остановки.',
    selector: '[data-tutorial-target="live-banner"]',
  },
  {
    id: 'actions',
    title: 'Загрузка Excel, PDF, фото и редактирование блоков',
    description:
      'Загружайте расписание в Excel (.xlsx), PDF или фото, а кнопкой «Редактировать блоки» меняйте порядок блоков на странице или скрывайте лишнее.',
    selector: '[data-tutorial-target="top-actions"]',
  },
  {
    id: 'main',
    title: 'Рабочая область и быстрый переход',
    description:
      'Нажимайте на предметы, отмечайте посещаемость, экспортируйте отдельные задания или весь дневник, а в «Настройках» выберите тип заведения (школа, гимназия, колледж, вуз), тему и масштаб букв и цифр.',
    selector: '[data-tutorial-target="main-content"]',
  },
];

interface OnboardingTutorialProps {
  isOpen: boolean;
  onNavigateTab: (tab: MainTab) => void;
  onComplete: () => void;
  onSkip: () => void;
}

export function OnboardingTutorial({
  isOpen,
  onNavigateTab,
  onComplete,
  onSkip,
}: OnboardingTutorialProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const step = TUTORIAL_STEPS[stepIdx] ?? TUTORIAL_STEPS[0];

  useEffect(() => {
    if (!isOpen) {
      setStepIdx(0);
      return;
    }
    if (step.preferredTab) {
      onNavigateTab(step.preferredTab);
    }
  }, [isOpen, stepIdx, step.preferredTab, onNavigateTab]);

  useEffect(() => {
    if (!isOpen) return;

    function measure() {
      const el = document.querySelector(step.selector);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect(null);
        return;
      }
      const pad = 6;
      setRect({
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      });
    }

    measure();
    const t = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [isOpen, step.selector]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onSkip]);

  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="onboarding-tutorial-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-label="Обучение работе с приложением"
      data-testid="onboarding-tutorial-overlay"
    >
      {/* Dimming backdrop with crisp transparent spotlight hole over active target */}
      <svg
        className="pointer-events-auto fixed inset-0 h-full w-full"
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <mask id="tutorial-spotlight-mask">
            <rect x="0" y="0" width={vw} height={vh} fill="white" />
            {rect && (
              <rect
                x={rect.left}
                y={rect.top}
                width={rect.width}
                height={rect.height}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={vw}
          height={vh}
          fill="rgba(2, 6, 23, 0.72)"
          mask="url(#tutorial-spotlight-mask)"
        />
      </svg>

      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-xl ring-2 shadow-[0_0_0_4px_rgba(59,130,246,0.28)] transition-all duration-200"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}

      {/* Tutorial instruction card */}
      <motion.div
        key={step.id}
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="fixed right-4 bottom-4 left-4 z-10 mx-auto max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:bottom-6 dark:bg-slate-900"
        data-testid="onboarding-tutorial-card"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              Обучение · Шаг {stepIdx + 1} из {TUTORIAL_STEPS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Пропустить обучение"
            data-testid="tutorial-skip-btn"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <span>Пропустить</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">
          {step.title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {step.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {TUTORIAL_STEPS.map((s, i) => (
              <span
                key={s.id}
                className={`h-2 rounded-full transition-all ${
                  i === stepIdx
                    ? 'w-5 bg-blue-700 dark:bg-blue-500'
                    : 'w-2 bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                data-testid="tutorial-prev-btn"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Назад</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onComplete();
                } else {
                  setStepIdx((i) => i + 1);
                }
              }}
              data-testid="tutorial-next-btn"
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              <span>{isLast ? 'Завершить' : 'Далее'}</span>
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
