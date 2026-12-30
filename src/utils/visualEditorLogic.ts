export interface ElementRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface VisualElementTransform {
  dx: number;
  dy: number;
  width?: number;
  height?: number;
  fontScale?: number;
  backgroundColor?: string;
  textColor?: string;
  textOverride?: string;
  originalText?: string;
  hidden?: boolean;
  elementLabel?: string;
}

export interface ColorSwatchOption {
  hex: string;
  label: string;
  group: 'surface' | 'tint' | 'accent' | 'neutral';
}

export const INTERFACE_BLOCK_COLOR_SWATCHES: ColorSwatchOption[] = [
  { hex: '#ffffff', label: 'Белый', group: 'surface' },
  { hex: '#f8fafc', label: 'Светлый фон', group: 'surface' },
  { hex: '#f1f5f9', label: 'Мягкий серый', group: 'surface' },
  { hex: '#e2e8f0', label: 'Серый бортик', group: 'surface' },
  { hex: '#2f3540', label: 'Серая карточка', group: 'surface' },
  { hex: '#242830', label: 'Серая тема', group: 'surface' },
  { hex: '#0f172a', label: 'Тёмный графит', group: 'surface' },
  { hex: '#0a0b0e', label: 'Чёрная карточка', group: 'surface' },
  { hex: '#000000', label: 'Глубокий чёрный', group: 'surface' },

  { hex: '#eff6ff', label: 'Голубой оттенок', group: 'tint' },
  { hex: '#ecfdf5', label: 'Изумрудный оттенок', group: 'tint' },
  { hex: '#f5f3ff', label: 'Фиолетовый оттенок', group: 'tint' },
  { hex: '#fffbeb', label: 'Янтарный оттенок', group: 'tint' },
  { hex: '#fff1f2', label: 'Малиновый оттенок', group: 'tint' },
  { hex: '#f0fdfa', label: 'Бирюзовый оттенок', group: 'tint' },

  { hex: '#1d4ed8', label: 'Синий акцент', group: 'accent' },
  { hex: '#047857', label: 'Изумрудный акцент', group: 'accent' },
  { hex: '#6d28d9', label: 'Фиолетовый акцент', group: 'accent' },
  { hex: '#b45309', label: 'Янтарный акцент', group: 'accent' },
  { hex: '#be123c', label: 'Малиновый акцент', group: 'accent' },
  { hex: '#0f766e', label: 'Бирюзовый акцент', group: 'accent' },
  { hex: '#334155', label: 'Графитовый акцент', group: 'accent' },
];

export const INTERFACE_TEXT_COLOR_SWATCHES: ColorSwatchOption[] = [
  { hex: '#0f172a', label: 'Основной тёмный', group: 'neutral' },
  { hex: '#334155', label: 'Графитовый', group: 'neutral' },
  { hex: '#475569', label: 'Вторичный серый', group: 'neutral' },
  { hex: '#64748b', label: 'Приглушённый', group: 'neutral' },
  { hex: '#94a3b8', label: 'Светло-серый', group: 'neutral' },
  { hex: '#cbd5e1', label: 'Серебристый', group: 'neutral' },
  { hex: '#f8fafc', label: 'Светлый', group: 'neutral' },
  { hex: '#ffffff', label: 'Белый', group: 'neutral' },

  { hex: '#1d4ed8', label: 'Синий', group: 'accent' },
  { hex: '#3b82f6', label: 'Яркий синий', group: 'accent' },
  { hex: '#047857', label: 'Изумрудный', group: 'accent' },
  { hex: '#6d28d9', label: 'Фиолетовый', group: 'accent' },
  { hex: '#b45309', label: 'Янтарный', group: 'accent' },
  { hex: '#be123c', label: 'Малиновый', group: 'accent' },
  { hex: '#0f766e', label: 'Бирюзовый', group: 'accent' },
];

export function normalizeVisualHexColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    const [, r, g, b] = clean;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return undefined;
}

export type VisualLayoutMap = Record<string, VisualElementTransform>;
export type VisualLayoutByTab = Record<string, VisualLayoutMap>;

export interface AlignmentGuide {
  axis: 'x' | 'y';
  position: number;
  start: number;
  end: number;
  kind: 'center' | 'edge';
  label: string;
}

export interface SnapResult {
  snapDeltaX: number;
  snapDeltaY: number;
  guides: AlignmentGuide[];
  snappedX: boolean;
  snappedY: boolean;
}

export const SNAP_THRESHOLD_PX = 7;
export const MIN_ELEMENT_WIDTH_PX = 28;
export const MAX_ELEMENT_WIDTH_PX = 1600;
export const MIN_ELEMENT_HEIGHT_PX = 20;
export const MAX_ELEMENT_HEIGHT_PX = 1200;
export const MIN_FONT_SCALE = 0.65;
export const MAX_FONT_SCALE = 2.4;

export function clampVisualFontScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const clamped = Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, scale));
  return Math.round(clamped * 100) / 100;
}

export function clampVisualWidth(width: number): number {
  if (!Number.isFinite(width)) return MIN_ELEMENT_WIDTH_PX;
  return Math.round(Math.min(MAX_ELEMENT_WIDTH_PX, Math.max(MIN_ELEMENT_WIDTH_PX, width)));
}

export function clampVisualHeight(height: number): number {
  if (!Number.isFinite(height)) return MIN_ELEMENT_HEIGHT_PX;
  return Math.round(Math.min(MAX_ELEMENT_HEIGHT_PX, Math.max(MIN_ELEMENT_HEIGHT_PX, height)));
}

export function normalizeVisualElementTransform(
  raw: unknown
): VisualElementTransform | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const dx = typeof obj.dx === 'number' && Number.isFinite(obj.dx) ? Math.round(obj.dx) : 0;
  const dy = typeof obj.dy === 'number' && Number.isFinite(obj.dy) ? Math.round(obj.dy) : 0;
  const out: VisualElementTransform = { dx, dy };

  if (typeof obj.width === 'number' && Number.isFinite(obj.width)) {
    out.width = clampVisualWidth(obj.width);
  }
  if (typeof obj.height === 'number' && Number.isFinite(obj.height)) {
    out.height = clampVisualHeight(obj.height);
  }
  if (typeof obj.fontScale === 'number' && Number.isFinite(obj.fontScale)) {
    out.fontScale = clampVisualFontScale(obj.fontScale);
  }
  const backgroundColor = normalizeVisualHexColor(obj.backgroundColor);
  if (backgroundColor) {
    out.backgroundColor = backgroundColor;
  }
  const textColor = normalizeVisualHexColor(obj.textColor);
  if (textColor) {
    out.textColor = textColor;
  }
  if (typeof obj.originalText === 'string' && obj.originalText.trim().length > 0) {
    out.originalText = obj.originalText.slice(0, 500);
  }
  if (typeof obj.textOverride === 'string') {
    const trimmed = obj.textOverride.slice(0, 500);
    const sameAsOriginal = out.originalText !== undefined && trimmed === out.originalText;
    if (!sameAsOriginal && (trimmed.length > 0 || obj.hidden === true)) {
      out.textOverride = trimmed;
    }
  }
  if (obj.hidden === true) {
    out.hidden = true;
  }
  if (typeof obj.elementLabel === 'string' && obj.elementLabel.trim().length > 0) {
    out.elementLabel = obj.elementLabel.trim().slice(0, 120);
  }

  const hasMove = out.dx !== 0 || out.dy !== 0;
  const hasResize =
    out.width !== undefined ||
    out.height !== undefined ||
    (out.fontScale !== undefined && out.fontScale !== 1);
  const hasColors = Boolean(out.backgroundColor || out.textColor);
  const hasText = out.textOverride !== undefined;
  const hasHidden = out.hidden === true;

  if (!hasMove && !hasResize && !hasColors && !hasText && !hasHidden) return null;
  return out;
}

export function normalizeVisualLayoutByTab(raw: unknown): VisualLayoutByTab {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: VisualLayoutByTab = {};
  for (const [tabKey, rawMap] of Object.entries(raw as Record<string, unknown>)) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) continue;
    const cleanMap: VisualLayoutMap = {};
    for (const [elKey, rawTransform] of Object.entries(
      rawMap as Record<string, unknown>
    )) {
      const normalized = normalizeVisualElementTransform(rawTransform);
      if (normalized) {
        cleanMap[elKey] = normalized;
      }
    }
    if (Object.keys(cleanMap).length > 0) {
      result[tabKey] = cleanMap;
    }
  }
  return result;
}

/**
 * PowerPoint-style magnetic alignment & center guides.
 * Because snapping evaluates raw position = origin + cumulativePointerDelta against candidate lines
 * within snapThreshold, pulling away past snapThreshold automatically unsnaps without sticking.
 */
export function computeSnapAndGuides(
  rawRect: ElementRect,
  candidateRects: ElementRect[],
  canvasRect: ElementRect,
  enabled: boolean,
  snapThreshold: number = SNAP_THRESHOLD_PX
): SnapResult {
  if (!enabled) {
    return {
      snapDeltaX: 0,
      snapDeltaY: 0,
      guides: [],
      snappedX: false,
      snappedY: false,
    };
  }

  const rawLeft = rawRect.left;
  const rawCenterX = rawRect.left + rawRect.width / 2;
  const rawRight = rawRect.left + rawRect.width;

  const rawTop = rawRect.top;
  const rawCenterY = rawRect.top + rawRect.height / 2;
  const rawBottom = rawRect.top + rawRect.height;

  interface MatchCandidate {
    dist: number;
    delta: number;
    pos: number;
    start: number;
    end: number;
    kind: 'center' | 'edge';
    label: string;
    priority: number; // lower is higher priority (center preferred on ties)
  }

  let bestX: MatchCandidate | null = null;
  let bestY: MatchCandidate | null = null;

  const pickBetter = (
    cur: MatchCandidate | null,
    m: MatchCandidate
  ): MatchCandidate | null => {
    if (m.dist > snapThreshold) return cur;
    if (
      !cur ||
      m.dist < cur.dist - 0.5 ||
      (Math.abs(m.dist - cur.dist) <= 0.5 && m.priority < cur.priority)
    ) {
      return m;
    }
    return cur;
  };

  // 1. Canvas vertical & horizontal centers
  const canvasCenterX = canvasRect.left + canvasRect.width / 2;
  bestX = pickBetter(bestX, {
    dist: Math.abs(canvasCenterX - rawCenterX),
    delta: canvasCenterX - rawCenterX,
    pos: canvasCenterX,
    start: canvasRect.top,
    end: canvasRect.top + canvasRect.height,
    kind: 'center',
    label: 'Центр экрана',
    priority: 0,
  });

  const canvasCenterY = canvasRect.top + canvasRect.height / 2;
  bestY = pickBetter(bestY, {
    dist: Math.abs(canvasCenterY - rawCenterY),
    delta: canvasCenterY - rawCenterY,
    pos: canvasCenterY,
    start: canvasRect.left,
    end: canvasRect.left + canvasRect.width,
    kind: 'center',
    label: 'Центр ↕',
    priority: 0,
  });

  // 2. Sibling element center & edge alignments
  for (const cand of candidateRects) {
    const cLeft = cand.left;
    const cCenterX = cand.left + cand.width / 2;
    const cRight = cand.left + cand.width;
    const spanStartY = Math.min(rawTop, cand.top) - 14;
    const spanEndY = Math.max(rawBottom, cand.top + cand.height) + 14;

    // Center-X to Center-X (vertically stacked centered alignment)
    bestX = pickBetter(bestX, {
      dist: Math.abs(cCenterX - rawCenterX),
      delta: cCenterX - rawCenterX,
      pos: cCenterX,
      start: spanStartY,
      end: spanEndY,
      kind: 'center',
      label: 'Центр ↔',
      priority: 1,
    });
    // Left-to-Left
    bestX = pickBetter(bestX, {
      dist: Math.abs(cLeft - rawLeft),
      delta: cLeft - rawLeft,
      pos: cLeft,
      start: spanStartY,
      end: spanEndY,
      kind: 'edge',
      label: 'Левый край',
      priority: 2,
    });
    // Right-to-Right
    bestX = pickBetter(bestX, {
      dist: Math.abs(cRight - rawRight),
      delta: cRight - rawRight,
      pos: cRight,
      start: spanStartY,
      end: spanEndY,
      kind: 'edge',
      label: 'Правый край',
      priority: 2,
    });

    const cTop = cand.top;
    const cCenterY = cand.top + cand.height / 2;
    const cBottom = cand.top + cand.height;
    const spanStartX = Math.min(rawLeft, cand.left) - 14;
    const spanEndX = Math.max(rawRight, cand.left + cand.width) + 14;

    // Center-Y to Center-Y (placing text directly across / opposite another text!)
    bestY = pickBetter(bestY, {
      dist: Math.abs(cCenterY - rawCenterY),
      delta: cCenterY - rawCenterY,
      pos: cCenterY,
      start: spanStartX,
      end: spanEndX,
      kind: 'center',
      label: 'Напротив ↕',
      priority: 1,
    });
    // Top-to-Top
    bestY = pickBetter(bestY, {
      dist: Math.abs(cTop - rawTop),
      delta: cTop - rawTop,
      pos: cTop,
      start: spanStartX,
      end: spanEndX,
      kind: 'edge',
      label: 'Верхний край',
      priority: 2,
    });
    // Bottom-to-Bottom
    bestY = pickBetter(bestY, {
      dist: Math.abs(cBottom - rawBottom),
      delta: cBottom - rawBottom,
      pos: cBottom,
      start: spanStartX,
      end: spanEndX,
      kind: 'edge',
      label: 'Нижний край',
      priority: 2,
    });
  }

  const guides: AlignmentGuide[] = [];
  let snapDeltaX = 0;
  let snapDeltaY = 0;

  if (bestX) {
    snapDeltaX = Math.round(bestX.delta);
    guides.push({
      axis: 'x',
      position: bestX.pos,
      start: bestX.start,
      end: bestX.end,
      kind: bestX.kind,
      label: bestX.label,
    });
  }
  if (bestY) {
    snapDeltaY = Math.round(bestY.delta);
    guides.push({
      axis: 'y',
      position: bestY.pos,
      start: bestY.start,
      end: bestY.end,
      kind: bestY.kind,
      label: bestY.label,
    });
  }

  return {
    snapDeltaX,
    snapDeltaY,
    guides,
    snappedX: bestX !== null,
    snappedY: bestY !== null,
  };
}

export function computeResizedDimensions(
  handle: 'e' | 's' | 'se',
  startWidth: number,
  startHeight: number,
  startFontScale: number,
  deltaX: number,
  deltaY: number
): { width: number; height?: number; fontScale: number } {
  const safeBaseW = Math.max(MIN_ELEMENT_WIDTH_PX, startWidth);
  const safeBaseH = Math.max(MIN_ELEMENT_HEIGHT_PX, startHeight);

  if (handle === 'e') {
    return {
      width: clampVisualWidth(safeBaseW + deltaX),
      fontScale: clampVisualFontScale(startFontScale),
    };
  }

  if (handle === 's') {
    return {
      width: clampVisualWidth(safeBaseW),
      height: clampVisualHeight(safeBaseH + deltaY),
      fontScale: clampVisualFontScale(startFontScale),
    };
  }

  // Corner handle ('se'): scales both box dimensions and text size proportionally
  const nextWidth = clampVisualWidth(safeBaseW + deltaX);
  const nextHeight = clampVisualHeight(safeBaseH + deltaY);
  const ratio = nextWidth / safeBaseW;
  const nextScale = clampVisualFontScale(startFontScale * ratio);

  return {
    width: nextWidth,
    height: nextHeight,
    fontScale: nextScale,
  };
}
