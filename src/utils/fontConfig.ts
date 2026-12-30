export type AppFontId =
  | 'jakarta'
  | 'inter'
  | 'roboto'
  | 'manrope'
  | 'nunito'
  | 'montserrat'
  | 'ibm-plex'
  | 'jetbrains-mono'
  | 'system';

export interface AppFontOption {
  id: AppFontId;
  label: string;
  description: string;
  cssFamily: string;
  category: 'sans' | 'mono' | 'system';
}

export const STORAGE_KEY_APP_FONT = 'dnevnik_dz_font_family_v1';
export const DEFAULT_APP_FONT: AppFontId = 'jakarta';

export const APP_FONT_OPTIONS: AppFontOption[] = [
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans',
    description: 'Стандартный современный шрифт',
    cssFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'inter',
    label: 'Inter',
    description: 'Чёткий и компактный для таблиц',
    cssFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'roboto',
    label: 'Roboto',
    description: 'Привычный как на Android',
    cssFamily: '"Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'manrope',
    label: 'Manrope',
    description: 'Геометрический, отлично читается',
    cssFamily: '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'nunito',
    label: 'Nunito',
    description: 'Мягкий и округлый стиль',
    cssFamily: '"Nunito", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    description: 'Выразительный и широкий',
    cssFamily: '"Montserrat", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'ibm-plex',
    label: 'IBM Plex Sans',
    description: 'Строгий технический стиль',
    cssFamily: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    category: 'sans',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    description: 'Моноширинный шрифт кода',
    cssFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    category: 'mono',
  },
  {
    id: 'system',
    label: 'Системный',
    description: 'Шрифт вашего Windows / Android',
    cssFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    category: 'system',
  },
];

const FONT_MAP: Record<AppFontId, AppFontOption> = APP_FONT_OPTIONS.reduce(
  (acc, opt) => {
    acc[opt.id] = opt;
    return acc;
  },
  {} as Record<AppFontId, AppFontOption>
);

export function isAppFontId(value: unknown): value is AppFontId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(FONT_MAP, value);
}

export function normalizeAppFontId(value: unknown): AppFontId {
  if (isAppFontId(value)) return value;
  return DEFAULT_APP_FONT;
}

export function getAppFontOption(id: unknown): AppFontOption {
  return FONT_MAP[normalizeAppFontId(id)];
}
