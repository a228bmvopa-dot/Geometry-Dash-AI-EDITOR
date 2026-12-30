import type { MainTab } from '../types/schedule';

export type SidebarSectionId = 'nav' | 'summary';

export type SidebarSummaryItemId =
  | 'todayLessons'
  | 'absences'
  | 'homeworkInProgress'
  | 'remainingWorks'
  | 'completedWorks';

export interface SidebarLayoutConfig {
  sectionOrder: SidebarSectionId[];
  hiddenSections: SidebarSectionId[];
  navOrder: MainTab[];
  hiddenNav: MainTab[];
  summaryOrder: SidebarSummaryItemId[];
  hiddenSummary: SidebarSummaryItemId[];
}

export const DEFAULT_SIDEBAR_SECTION_ORDER: SidebarSectionId[] = ['nav'];

export const DEFAULT_SIDEBAR_NAV_ORDER: MainTab[] = [
  'today',
  'schedule',
  'homework',
  'summary',
];

export const DEFAULT_SIDEBAR_SUMMARY_ORDER: SidebarSummaryItemId[] = [
  'todayLessons',
  'absences',
  'homeworkInProgress',
  'remainingWorks',
  'completedWorks',
];

export const DEFAULT_SIDEBAR_LAYOUT_CONFIG: SidebarLayoutConfig = {
  sectionOrder: [...DEFAULT_SIDEBAR_SECTION_ORDER],
  hiddenSections: [],
  navOrder: [...DEFAULT_SIDEBAR_NAV_ORDER],
  hiddenNav: [],
  summaryOrder: [...DEFAULT_SIDEBAR_SUMMARY_ORDER],
  hiddenSummary: [],
};

function mergeOrder<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
  const valid = new Set<string>(defaults);
  const incoming = Array.isArray(raw)
    ? raw.filter((v): v is T => typeof v === 'string' && valid.has(v))
    : [];
  const seen = new Set<T>(incoming);
  return [...incoming, ...defaults.filter((d) => !seen.has(d))];
}

function mergeHidden<T extends string>(raw: unknown, defaults: readonly T[]): T[] {
  const valid = new Set<string>(defaults);
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((v): v is T => typeof v === 'string' && valid.has(v)))
  );
}

export function normalizeSidebarLayoutConfig(raw: unknown): SidebarLayoutConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      sectionOrder: [...DEFAULT_SIDEBAR_SECTION_ORDER],
      hiddenSections: [],
      navOrder: [...DEFAULT_SIDEBAR_NAV_ORDER],
      hiddenNav: [],
      summaryOrder: [...DEFAULT_SIDEBAR_SUMMARY_ORDER],
      hiddenSummary: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    sectionOrder: ['nav'],
    hiddenSections: mergeHidden(obj.hiddenSections, DEFAULT_SIDEBAR_SECTION_ORDER),
    navOrder: mergeOrder(obj.navOrder, DEFAULT_SIDEBAR_NAV_ORDER),
    hiddenNav: mergeHidden(obj.hiddenNav, DEFAULT_SIDEBAR_NAV_ORDER),
    summaryOrder: mergeOrder(obj.summaryOrder, DEFAULT_SIDEBAR_SUMMARY_ORDER),
    hiddenSummary: mergeHidden(obj.hiddenSummary, DEFAULT_SIDEBAR_SUMMARY_ORDER),
  };
}

export function moveSidebarItem<T extends string>(
  list: T[],
  itemId: T,
  direction: 'up' | 'down'
): T[] {
  const idx = list.indexOf(itemId);
  if (idx < 0) return list;
  if (direction === 'up') {
    if (idx === 0) return list;
    const copy = [...list];
    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
    return copy;
  }
  if (idx === list.length - 1) return list;
  const copy = [...list];
  [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
  return copy;
}

export function isSidebarVisualElementKey(key: string): boolean {
  return (
    key.startsWith('tid:nav-tab-') ||
    key.startsWith('tid:summary-btn-') ||
    key.startsWith('ve:sidebar-') ||
    key.startsWith('tid:live-lesson-banner') ||
    key.startsWith('tid:toggle-live-banner-btn') ||
    key.includes('>tid:nav-tab-') ||
    key.includes('>tid:summary-btn-') ||
    key.includes('>ve:sidebar-') ||
    key.includes('>tid:live-lesson-banner')
  );
}
