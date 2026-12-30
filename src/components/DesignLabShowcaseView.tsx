import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, History, SlidersHorizontal, Sparkles } from 'lucide-react';
import { DesignLabAnimations } from './DesignLabAnimations';
import { AdminChangelogSection } from './AdminChangelogSection';

type LabSection = 'rules' | 'animations' | 'changelog';

interface DesignLabShowcaseViewProps {
  animationSpeed?: number;
  onClose: () => void;
}

const DESIGN_RULES: Array<{ title: string; current: string }> = [
  {
    title: 'Форма и фон',
    current: 'Без рамок и разделительных линий',
  },
  {
    title: 'Скругления и зазоры',
    current: '12 px · rounded-2xl / xl / lg / full',
  },
  {
    title: 'Шрифт и три размера',
    current: 'Plus Jakarta Sans · 14 / 16 / 20 px',
  },
  {
    title: 'Темы и цвет',
    current: '60-30-10 · светлая, серая, чёрная',
  },
  {
    title: 'Чистота интерфейса',
    current: 'Без декоративного шума и лишних подписей',
  },
  {
    title: 'Телефон',
    current: '1 колонка · без размытия и чёрных подложек',
  },
];

export function DesignLabShowcaseView({
  animationSpeed = 1,
  onClose,
}: DesignLabShowcaseViewProps) {
  const [section, setSection] = useState<LabSection>('rules');

  const tabs: Array<{ id: LabSection; label: string; icon: typeof SlidersHorizontal }> = [
    { id: 'rules', label: 'Правила оформления', icon: SlidersHorizontal },
    { id: 'animations', label: 'Анимации и функции', icon: Sparkles },
    { id: 'changelog', label: 'Журнал изменений', icon: History },
  ];

  return (
    <div
      data-testid="design-lab-showcase"
      className="mx-auto w-full max-w-[1280px] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 sm:flex-nowrap sm:p-5 dark:bg-slate-900">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Тестовое окно
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid="design-lab-close-btn"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-100 px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Назад к настройкам</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 dark:bg-slate-900">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`design-lab-tab-${tab.id}`}
              onClick={() => setSection(tab.id)}
              className={`relative inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="design-lab-section-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-blue-700 dark:bg-blue-600"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {section === 'rules' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="design-lab-rules">
          {DESIGN_RULES.map((rule) => (
            <div
              key={rule.title}
              className="flex flex-col gap-2 rounded-2xl bg-white p-4 dark:bg-slate-900"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {rule.title}
              </h3>
              <span className="text-sm font-medium text-blue-700 dark:text-blue-400">
                {rule.current}
              </span>
            </div>
          ))}
        </div>
      )}

      {section === 'animations' && <DesignLabAnimations baseSpeed={animationSpeed} />}

      {section === 'changelog' && (
        <div data-testid="design-lab-changelog">
          <AdminChangelogSection embedded />
        </div>
      )}
    </div>
  );
}
