import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronUp, MoreVertical, Play, RotateCcw } from 'lucide-react';
import {
  buildElasticReboundKeyframes,
  computeMagneticOffset,
} from '../utils/magneticLogic';

interface DesignLabAnimationsProps {
  baseSpeed?: number;
}

export function DesignLabAnimations({ baseSpeed = 1 }: DesignLabAnimationsProps) {
  const [speedMult, setSpeedMult] = useState<number>(1);
  const effectiveSpeed = Math.max(0.1, baseSpeed * speedMult);
  const dur = (sec: number) => Math.max(0.04, sec / effectiveSpeed);

  // 1. Magnetic icon state
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [mag, setMag] = useState({ x: 0, y: 0, rotate: 0, scale: 1, active: false });
  const [rebound, setRebound] = useState<{
    xs: number[];
    ys: number[];
    rs: number[];
  } | null>(null);
  const lastOffsetRef = useRef({ x: 0, y: 0, rotate: 0 });
  const draggingRef = useRef(false);

  const applyMag = (clientX: number, clientY: number, isDrag: boolean) => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const next = computeMagneticOffset(
      clientX,
      clientY,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      {
        strength: isDrag ? 0.62 : 0.44,
        maxOffset: isDrag ? 24 : 12,
        tiltFactor: isDrag ? 0.72 : 0.9,
        maxTilt: isDrag ? 16 : 13,
      }
    );
    lastOffsetRef.current = next;
    setRebound(null);
    setMag({ x: next.x, y: next.y, rotate: next.rotate, scale: isDrag ? 1.18 : 1.1, active: true });
  };

  const triggerRebound = () => {
    const last = lastOffsetRef.current;
    setMag((m) => ({ ...m, active: false, scale: 1 }));
    if (Math.hypot(last.x, last.y) < 0.5) {
      setRebound(null);
      return;
    }
    const kf = buildElasticReboundKeyframes(last);
    setRebound({ xs: kf.x, ys: kf.y, rs: kf.rotate });
    lastOffsetRef.current = { x: 0, y: 0, rotate: 0 };
  };

  // 2. Pop-out menu state
  const [menuOpen, setMenuOpen] = useState(false);

  // 3. Accordion banner state
  const [panelOpen, setPanelOpen] = useState(true);

  // 4. Sliding tab indicator state
  const [activePill, setActivePill] = useState<'a' | 'b' | 'c'>('a');

  // 5. Stagger replay counter
  const [staggerKey, setStaggerKey] = useState(0);

  // 6. Toast demo state
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastText(null), 2200);
  };

  // 7. Data states demo
  const [dataState, setDataState] = useState<'ready' | 'loading' | 'empty'>('ready');

  return (
    <div className="space-y-3" data-testid="design-lab-animations">
      {/* Speed control bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 dark:bg-slate-900">
        <h3 className="font-semibold text-slate-900 dark:text-slate-100">
          Анимации и функции
        </h3>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {[
            { val: 0.4, label: '0.4×' },
            { val: 1, label: '1×' },
            { val: 2, label: '2×' },
          ].map((s) => (
            <button
              key={s.val}
              type="button"
              onClick={() => setSpeedMult(s.val)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                speedMult === s.val
                  ? 'bg-white text-slate-900 dark:bg-slate-950 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive cards grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* 1. Magnetic drag + elastic rebound */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <h4 className="font-semibold text-slate-900 dark:text-slate-100">
            1. Магнит и отскок
          </h4>
          <div className="flex h-24 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <button
              ref={btnRef}
              type="button"
              aria-label="Потянуть магнитный элемент"
              onPointerEnter={(e: ReactPointerEvent<HTMLButtonElement>) => {
                if (e.pointerType === 'mouse') applyMag(e.clientX, e.clientY, false);
              }}
              onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
                draggingRef.current = true;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                applyMag(e.clientX, e.clientY, true);
              }}
              onPointerMove={(e: ReactPointerEvent<HTMLButtonElement>) => {
                if (draggingRef.current) {
                  applyMag(e.clientX, e.clientY, true);
                } else if (e.pointerType === 'mouse') {
                  applyMag(e.clientX, e.clientY, false);
                }
              }}
              onPointerUp={(e: ReactPointerEvent<HTMLButtonElement>) => {
                draggingRef.current = false;
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                triggerRebound();
              }}
              onPointerCancel={() => {
                draggingRef.current = false;
                triggerRebound();
              }}
              onPointerLeave={(e: ReactPointerEvent<HTMLButtonElement>) => {
                if (!draggingRef.current && e.pointerType === 'mouse') triggerRebound();
              }}
              className="flex h-14 w-14 touch-none select-none items-center justify-center rounded-2xl focus:outline-none"
            >
              <motion.span
                animate={
                  rebound
                    ? { x: rebound.xs, y: rebound.ys, rotate: rebound.rs, scale: 1 }
                    : { x: mag.x, y: mag.y, rotate: mag.rotate, scale: mag.scale }
                }
                transition={
                  rebound
                    ? { duration: dur(0.58), ease: 'easeOut' }
                    : { type: 'spring', stiffness: 420 * effectiveSpeed, damping: 24 }
                }
                className={`flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold transition-colors ${
                  mag.active
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                М
              </motion.span>
            </button>
          </div>
        </div>

        {/* 2. Pop-out menu from trigger */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <h4 className="font-semibold text-slate-900 dark:text-slate-100">
            2. Вылет меню
          </h4>
          <div className="relative flex h-24 items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label="Открыть демонстрационное меню"
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-200 text-slate-700 transition-colors hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <motion.span
                  animate={{ rotate: menuOpen ? 90 : 0 }}
                  transition={{ duration: dur(0.2), ease: [0.22, 1, 0.36, 1] }}
                  className="flex"
                >
                  <MoreVertical className="h-4 w-4" />
                </motion.span>
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.16, x: -20, borderRadius: 20 }}
                    animate={{ opacity: 1, scale: 1, x: 0, borderRadius: 12 }}
                    exit={{ opacity: 0, scale: 0.16, x: -20, borderRadius: 20 }}
                    transition={{
                      type: 'spring',
                      stiffness: Math.round(460 * effectiveSpeed),
                      damping: 32,
                      mass: 0.72,
                    }}
                    style={{ transformOrigin: 'left center' }}
                    className="flex items-center gap-1 rounded-xl bg-white p-1.5 shadow-lg dark:bg-slate-900"
                  >
                    {['Пункт 1', 'Пункт 2'].map((label) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          showToast(`Выбран «${label}»`);
                        }}
                        className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {label}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* 3. Expandable panel + rotating chevron pill */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <h4 className="font-semibold text-slate-900 dark:text-slate-100">
            3. Раскрытие панели
          </h4>
          <div className="flex flex-col items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
            <AnimatePresence initial={false}>
              {panelOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: dur(0.24), ease: [0.22, 1, 0.36, 1] }}
                  className="w-full rounded-xl bg-white px-4 py-3 text-center text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Плавающий блок с шагом 12 px
                </motion.div>
              )}
            </AnimatePresence>
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              aria-expanded={panelOpen}
              aria-label={panelOpen ? 'Свернуть пример' : 'Развернуть пример'}
              className="inline-flex h-6 w-16 items-center justify-center rounded-full border-0 bg-white text-slate-600 shadow-none transition-transform hover:scale-105 dark:bg-slate-800 dark:text-slate-300"
            >
              <motion.span
                animate={{ rotate: panelOpen ? 0 : 180 }}
                transition={{ duration: dur(0.26), ease: [0.22, 1, 0.36, 1] }}
                className="flex"
              >
                <ChevronUp className="h-4 w-4" strokeWidth={2.25} />
              </motion.span>
            </button>
          </div>
        </div>

        {/* 4. Sliding layoutId tab pill */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <h4 className="font-semibold text-slate-900 dark:text-slate-100">
            4. Скользящие вкладки
          </h4>
          <div className="flex h-24 items-center justify-center rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
            <div className="flex items-center gap-1 rounded-xl bg-white p-1 dark:bg-slate-900">
              {(
                [
                  { id: 'a', label: 'Сегодня' },
                  { id: 'b', label: 'Неделя' },
                  { id: 'c', label: 'Семестр' },
                ] as Array<{ id: 'a' | 'b' | 'c'; label: string }>
              ).map((tab) => {
                const active = activePill === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePill(tab.id)}
                    className={`relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="design-lab-sliding-pill"
                        transition={{
                          type: 'spring',
                          stiffness: Math.round(460 * effectiveSpeed),
                          damping: 34,
                        }}
                        className="absolute inset-0 rounded-lg bg-blue-700 dark:bg-blue-600"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 5. Staggered reveal without blur */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              5. Появление карточек
            </h4>
            <button
              type="button"
              onClick={() => setStaggerKey((k) => k + 1)}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Повторить</span>
            </button>
          </div>
          <div
            key={staggerKey}
            className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60"
          >
            {['Блок 1', 'Блок 2', 'Блок 3'].map((name, i) => (
              <motion.div
                key={name}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  delay: dur(i * 0.08),
                  duration: dur(0.28),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="rounded-lg bg-white py-4 text-center text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {name}
              </motion.div>
            ))}
          </div>
        </div>

        {/* 6. Toast notification + data states */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              6. Тост и состояния
            </h4>
            <button
              type="button"
              onClick={() => showToast('Изменение сохранено')}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              <Play className="h-3 w-3" />
              <span>Тост</span>
            </button>
          </div>
          <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'ready', label: 'Готово' },
                  { id: 'loading', label: 'Загрузка' },
                  { id: 'empty', label: 'Пусто' },
                ] as Array<{ id: 'ready' | 'loading' | 'empty'; label: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setDataState(st.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    dataState === st.id
                      ? 'bg-white text-slate-900 dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            {dataState === 'loading' && (
              <div className="space-y-1.5">
                <div className="h-7 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="h-7 w-2/3 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
              </div>
            )}
            {dataState === 'empty' && (
              <div className="rounded-lg bg-white px-3 py-4 text-center text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                Записей пока нет — нажмите «Добавить», чтобы начать.
              </div>
            )}
            {dataState === 'ready' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs dark:bg-slate-900">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Практическая №3</span>
                  <span className="text-slate-500 tabular-nums dark:text-slate-400">24 дек</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs dark:bg-slate-900">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Конспект лекции</span>
                  <span className="text-slate-500 tabular-nums dark:text-slate-400">26 дек</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating toast preview */}
      <AnimatePresence>
        {toastText && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: dur(0.22), ease: [0.22, 1, 0.36, 1] }}
            role="status"
            className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:bg-white dark:text-slate-900"
          >
            {toastText}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
