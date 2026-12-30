import type { CustomThemeColors } from '../types/schedule';

export const DEFAULT_CUSTOM_ACCENT_HEX = '#2563eb';
export const DEFAULT_CUSTOM_THEME_COLORS: CustomThemeColors = {
  bg: '#f1f5f9',
  card: '#ffffff',
  text: '#0f172a',
};

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const [, r, g, b] = clean;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHexColor(hex, '#2563eb').slice(1);
  return [
    parseInt(norm.slice(0, 2), 16),
    parseInt(norm.slice(2, 4), 16),
    parseInt(norm.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  ratioOfB: number
): [number, number, number] {
  const t = Math.max(0, Math.min(1, ratioOfB));
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function isHexColorDark(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

/**
 * Generates full 50..950 Tailwind --color-blue-* tokens from any user-chosen hex color
 * so every button, highlight, border, badge, and link updates seamlessly.
 */
export function generateAccentShadeVars(hex: string): Record<string, string> {
  const base = hexToRgb(hex);
  const white: [number, number, number] = [255, 255, 255];
  const black: [number, number, number] = [8, 12, 22];

  const mixWith = (target: [number, number, number], amount: number) => {
    const [r, g, b] = mixRgb(base, target, amount);
    return rgbToHex(r, g, b);
  };

  return {
    '--color-blue-50': mixWith(white, 0.92),
    '--color-blue-100': mixWith(white, 0.82),
    '--color-blue-200': mixWith(white, 0.65),
    '--color-blue-300': mixWith(white, 0.44),
    '--color-blue-400': mixWith(white, 0.22),
    '--color-blue-500': mixWith(white, 0.08),
    '--color-blue-600': rgbToHex(...base),
    '--color-blue-700': mixWith(black, 0.12),
    '--color-blue-800': mixWith(black, 0.28),
    '--color-blue-900': mixWith(black, 0.45),
    '--color-blue-950': mixWith(black, 0.68),
  };
}

export function normalizeCustomThemeColors(raw: unknown): CustomThemeColors {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_CUSTOM_THEME_COLORS };
  }
  const obj = raw as Partial<CustomThemeColors>;
  const bg = normalizeHexColor(obj.bg, DEFAULT_CUSTOM_THEME_COLORS.bg);
  const card = normalizeHexColor(obj.card, DEFAULT_CUSTOM_THEME_COLORS.card);
  const darkBg = isHexColorDark(bg);
  const fallbackText = darkBg ? '#f8fafc' : '#0f172a';
  const text = normalizeHexColor(obj.text, fallbackText);
  return { bg, card, text };
}

/**
 * Generates adaptive --color-slate-* CSS variables for a user-defined custom theme.
 */
export function generateCustomThemeSlateVars(
  colors: CustomThemeColors
): Record<string, string> {
  const bgRgb = hexToRgb(colors.bg);
  const cardRgb = hexToRgb(colors.card);
  const textRgb = hexToRgb(colors.text);
  const dark = isHexColorDark(colors.bg);

  const mixHex = (
    a: [number, number, number],
    b: [number, number, number],
    ratio: number
  ) => rgbToHex(...mixRgb(a, b, ratio));

  if (dark) {
    return {
      '--color-slate-950': colors.bg,
      '--color-slate-900': colors.card,
      '--color-slate-800': mixHex(cardRgb, textRgb, 0.16),
      '--color-slate-700': mixHex(cardRgb, textRgb, 0.28),
      '--color-slate-600': mixHex(cardRgb, textRgb, 0.44),
      '--color-slate-500': mixHex(cardRgb, textRgb, 0.58),
      '--color-slate-400': mixHex(cardRgb, textRgb, 0.72),
      '--color-slate-300': mixHex(cardRgb, textRgb, 0.84),
      '--color-slate-200': mixHex(cardRgb, textRgb, 0.91),
      '--color-slate-100': colors.text,
    };
  }

  return {
    '--color-slate-50': colors.bg,
    '--color-slate-100': mixHex(bgRgb, textRgb, 0.05),
    '--color-slate-200': mixHex(cardRgb, textRgb, 0.12),
    '--color-slate-300': mixHex(cardRgb, textRgb, 0.2),
    '--color-slate-400': mixHex(cardRgb, textRgb, 0.36),
    '--color-slate-500': mixHex(cardRgb, textRgb, 0.52),
    '--color-slate-600': mixHex(cardRgb, textRgb, 0.66),
    '--color-slate-700': mixHex(cardRgb, textRgb, 0.78),
    '--color-slate-800': mixHex(cardRgb, textRgb, 0.9),
    '--color-slate-900': colors.text,
    '--color-white': colors.card,
  };
}
