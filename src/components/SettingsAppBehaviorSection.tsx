import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Monitor, Sparkles } from 'lucide-react';
import {
  DEFAULT_DESKTOP_SETTINGS,
  fetchDesktopSettings,
  isAndroidApkApp,
  isDesktopApp,
  saveDesktopSettings,
  type DesktopSettings,
} from '../utils/desktopBridge';

import {
  ANIMATION_LEVEL_OPTIONS,
  normalizeAnimationSpeed,
  type AnimationLevel,
} from '../utils/aiProviders';

const STORAGE_KEY_DESKTOP_PREFS = 'dnevnik_dz_desktop_prefs_v1';

interface SettingsAppBehaviorSectionProps {
  animationLevel: AnimationLevel;
  onChangeAnimationLevel: (level: AnimationLevel) => void;
  animationSpeed: number;
  onChangeAnimationSpeed: (speed: number) => void;
}

function loadLocalDesktopPrefs(): DesktopSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DESKTOP_PREFS);
    if (!raw) return { ...DEFAULT_DESKTOP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<DesktopSettings>;
    return {
      launchAtLogin: Boolean(parsed.launchAtLogin),
      startInBackground: Boolean(parsed.startInBackground),
      closeToTray: Boolean(parsed.closeToTray),
      deepSeekAlwaysOnTop: Boolean(parsed.deepSeekAlwaysOnTop),
      widgetsAlwaysOnTop:
        typeof parsed.widgetsAlwaysOnTop === 'boolean' ? parsed.widgetsAlwaysOnTop : true,
    };
  } catch {
    return { ...DEFAULT_DESKTOP_SETTINGS };
  }
}

export function SettingsAppBehaviorSection({
  animationLevel,
  onChangeAnimationLevel,
  animationSpeed,
  onChangeAnimationSpeed,
}: SettingsAppBehaviorSectionProps) {
  const onDesktop = isDesktopApp();
  const isAndroidApk = !onDesktop && isAndroidApkApp();
  const [desktopPrefs, setDesktopPrefs] = useState<DesktopSettings>(loadLocalDesktopPrefs);
  const [speedDraft, setSpeedDraft] = useState<string>(() => String(animationSpeed));

  useEffect(() => {
    setSpeedDraft(String(animationSpeed));
  }, [animationSpeed]);

  const handleSpeedInputChange = (raw: string) => {
    setSpeedDraft(raw);
    const cleaned = raw.trim().replace(',', '.');
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      onChangeAnimationSpeed(normalizeAnimationSpeed(parsed));
    }
  };

  const handleSpeedInputBlur = () => {
    const cleaned = speedDraft.trim().replace(',', '.');
    const parsed = Number(cleaned);
    if (!cleaned || !Number.isFinite(parsed) || parsed <= 0) {
      setSpeedDraft(String(animationSpeed));
      return;
    }
    const normalized = normalizeAnimationSpeed(parsed);
    setSpeedDraft(String(normalized));
    onChangeAnimationSpeed(normalized);
  };

  useEffect(() => {
    if (!onDesktop) return;
    let active = true;
    void fetchDesktopSettings().then((remote) => {
      if (active && remote) {
        setDesktopPrefs(remote);
        try {
          localStorage.setItem(STORAGE_KEY_DESKTOP_PREFS, JSON.stringify(remote));
        } catch {
          // ignore
        }
      }
    });
    return () => {
      active = false;
    };
  }, [onDesktop]);

  const updatePref = (key: keyof DesktopSettings, value: boolean) => {
    const next: DesktopSettings = { ...desktopPrefs, [key]: value };
    setDesktopPrefs(next);
    try {
      localStorage.setItem(STORAGE_KEY_DESKTOP_PREFS, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (onDesktop) {
      void saveDesktopSettings({ [key]: value }).then((saved) => {
        if (saved) setDesktopPrefs(saved);
      });
    }
  };

  return (
    <section
      data-testid="settings-app-behavior-section"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {onDesktop ? 'Анимации и поведение на ПК (Windows)' : 'Анимации интерфейса'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {onDesktop
                ? 'Управление уровнем анимаций, автозапуском с Windows, треем и отдельными окнами нейросетей.'
                : 'Настройка плавности кнопок, ползунков, переключателей, вкладок и окон.'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="space-y-2.5">
          {/* 3-level Animations selector + Speed input */}
          <div className="flex flex-col gap-3 rounded-xl bg-slate-50 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between dark:bg-slate-950/70">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Анимации интерфейса
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {ANIMATION_LEVEL_OPTIONS.find((opt) => opt.id === animationLevel)?.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div
              role="radiogroup"
              aria-label="Уровень анимаций"
              data-testid="animation-level-selector"
              className="inline-flex shrink-0 rounded-lg bg-white p-1 dark:bg-slate-900"
            >
              {ANIMATION_LEVEL_OPTIONS.map((opt) => {
                const active = animationLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-testid={`animation-level-${opt.id}`}
                    onClick={() => onChangeAnimationLevel(opt.id)}
                    className={`relative rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="animation-level-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-md bg-blue-700 shadow-sm dark:bg-blue-600"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <label
              className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 dark:bg-slate-900"
              title="1 — обычная скорость, 2 — в 2 раза быстрее, 0.5 — в 2 раза медленнее"
            >
              <span className="text-xs font-medium text-slate-600 whitespace-nowrap dark:text-slate-300">
                Скорость:
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.05"
                value={speedDraft}
                data-testid="animation-speed-input"
                aria-label="Скорость анимаций"
                onChange={(e) => handleSpeedInputChange(e.target.value)}
                onBlur={handleSpeedInputBlur}
                className="w-16 rounded bg-slate-50 px-2 py-0.5 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        {/* Windows PC-only toggles */}
        {onDesktop && (
          <>
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3.5 dark:bg-slate-950/70">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Monitor className="h-3.5 w-3.5 text-slate-500" />
                  <span>Запускать вместе с Windows</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Автоматически открывает приложение после входа в систему.
                </p>
              </div>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={desktopPrefs.launchAtLogin}
                  checked={desktopPrefs.launchAtLogin}
                  data-testid="toggle-launch-at-login-checkbox"
                  onChange={(e) => updatePref('launchAtLogin', e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 dark:bg-slate-700 dark:peer-checked:bg-blue-600" />
                <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3.5 dark:bg-slate-950/70">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Запускать в фоновом режиме (в трее)
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  При автозапуске с Windows не открывает окно поверх экрана, а сразу сворачивается в область уведомлений.
                </p>
              </div>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={desktopPrefs.startInBackground}
                  checked={desktopPrefs.startInBackground}
                  data-testid="toggle-start-background-checkbox"
                  onChange={(e) => updatePref('startInBackground', e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 dark:bg-slate-700 dark:peer-checked:bg-blue-600" />
                <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3.5 dark:bg-slate-950/70">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Оставлять в фоне при закрытии окна
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Кнопка «×» прячет окно в трей для работы уведомлений и виджетов; полный выход — через иконку в трее.
                </p>
              </div>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={desktopPrefs.closeToTray}
                  checked={desktopPrefs.closeToTray}
                  data-testid="toggle-close-to-tray-checkbox"
                  onChange={(e) => updatePref('closeToTray', e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 dark:bg-slate-700 dark:peer-checked:bg-blue-600" />
                <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3.5 dark:bg-slate-950/70">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Окна нейросетей поверх всех окон
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  DeepSeek, Gemini, Claude и ChatGPT открываются отдельными окнами Windows и свободно перетаскиваются по экрану.
                </p>
              </div>
              <span className="relative inline-flex shrink-0 items-center">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={Boolean(desktopPrefs.deepSeekAlwaysOnTop)}
                  checked={Boolean(desktopPrefs.deepSeekAlwaysOnTop)}
                  data-testid="toggle-deepseek-ontop-checkbox"
                  onChange={(e) => updatePref('deepSeekAlwaysOnTop', e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors peer-checked:bg-blue-700 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2 dark:bg-slate-700 dark:peer-checked:bg-blue-600" />
                <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </>
        )}
      </div>

      {!onDesktop && !isAndroidApk && (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Выбранный уровень анимаций действует сразу. Автозапуск, трей и отдельные окна нейросетей доступны в версии для ПК (.exe).
        </p>
      )}
      </div>
    </section>
  );
}
