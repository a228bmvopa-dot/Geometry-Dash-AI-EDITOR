import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  LayoutGrid,
  Magnet,
  Minus,
  Paintbrush,
  Plus,
  RotateCcw,
  Ruler,
  Save,
  Square,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { CustomTabLabels, MainTab } from '../types/schedule';
import type { CustomPageBlock, HiddenElementEntry } from '../utils/editorSnapshotLogic';
import {
  buildElasticReboundKeyframes,
  computeMagneticSlotPull,
  type MagneticSlotRect,
} from '../utils/magneticLogic';
import type {
  SidebarLayoutConfig,
  SidebarSectionId,
  SidebarSummaryItemId,
} from '../utils/sidebarLayoutLogic';
import {
  type AlignmentGuide,
  type ColorSwatchOption,
  type ElementRect,
  INTERFACE_BLOCK_COLOR_SWATCHES,
  INTERFACE_TEXT_COLOR_SWATCHES,
  type VisualElementTransform,
  type VisualLayoutMap,
  clampVisualFontScale,
  computeResizedDimensions,
  computeSnapAndGuides,
  normalizeVisualElementTransform,
} from '../utils/visualEditorLogic';

interface VisualEditorOverlayProps {
  workspaceRef: React.RefObject<HTMLDivElement | null>;
  viewKey: string;
  editMode: boolean;
  smartGuidesEnabled: boolean;
  onToggleSmartGuides: () => void;
  layoutMap: VisualLayoutMap;
  onUpdateElementTransform: (
    elementKey: string,
    transform: VisualElementTransform | null
  ) => void;
  onResetViewLayout: () => void;
  onExitEditMode: () => void;
  customTabLabels: CustomTabLabels;
  defaultTabLabels: Record<MainTab, string>;
  onChangeCustomTabLabels: (labels: CustomTabLabels) => void;
  sidebarLayout: SidebarLayoutConfig;
  summaryItemLabels: Record<SidebarSummaryItemId, string>;
  onMoveSidebarSection: (sectionId: SidebarSectionId, dir: 'up' | 'down') => void;
  onToggleHideSidebarSection: (sectionId: SidebarSectionId) => void;
  onMoveSidebarNav: (tabId: MainTab, dir: 'up' | 'down') => void;
  onToggleHideSidebarNav: (tabId: MainTab) => void;
  onMoveSidebarSummary: (itemId: SidebarSummaryItemId, dir: 'up' | 'down') => void;
  onToggleHideSidebarSummary: (itemId: SidebarSummaryItemId) => void;
  onRestoreSidebarLayout: () => void;
  adminUnlocked?: boolean;
  changeCount?: number;
  hiddenElements?: HiddenElementEntry[];
  hiddenBlocks?: Array<{ tab: string; blockId: string; label: string }>;
  hiddenCustomBlocks?: CustomPageBlock[];
  onRestoreHiddenElement?: (tab: string, key: string) => void;
  onRestoreHiddenBlock?: (tab: string, blockId: string) => void;
  onRestoreCustomBlock?: (blockId: string) => void;
  onCreateCustomBlock?: (title: string, initialText: string) => void;
  onRestoreAllHidden?: () => void;
  onSwapSidebarNav?: (sourceId: MainTab, targetId: MainTab) => void;
  onSwapSidebarSummary?: (sourceId: SidebarSummaryItemId, targetId: SidebarSummaryItemId) => void;
  onSwapPageBlocks?: (sourceBlockId: string, targetBlockId: string) => void;
  onOpenWishesModal?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

function UndoUArrowIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4.5 16.5H14.25C16.8734 16.5 19 14.3734 19 11.75C19 9.12665 16.8734 7 14.25 7H9"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M9.6 3.5L3.8 7L9.6 10.5V3.5Z" fill="currentColor" />
    </svg>
  );
}

function RedoUArrowIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M19.5 16.5H9.75C7.12665 16.5 5 14.3734 5 11.75C5 9.12665 7.12665 7 9.75 7H15"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14.4 3.5L20.2 7L14.4 10.5V3.5Z" fill="currentColor" />
    </svg>
  );
}

const LEAF_SKIP_TAGS = new Set([
  'SVG',
  'PATH',
  'CIRCLE',
  'RECT',
  'LINE',
  'POLYLINE',
  'POLYGON',
  'OPTION',
  'BR',
]);

function isVisibleEditableNode(el: HTMLElement): boolean {
  if (el.closest('[data-ve-ui="true"]')) return false;
  const r = el.getBoundingClientRect();
  return r.width >= 10 && r.height >= 10;
}

function isAtomicTextOrControl(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A') {
    return true;
  }
  if (tag === 'BUTTON') {
    const r = el.getBoundingClientRect();
    const hasNestedTextBlocks = el.querySelectorAll('div, p, span').length >= 2 && r.height > 64;
    return !hasNestedTextBlocks;
  }
  if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'P') {
    return !el.querySelector('button, input, select, textarea, article, section');
  }
  if (tag === 'SPAN' || tag === 'STRONG' || tag === 'LABEL' || tag === 'DIV') {
    if (el.hasAttribute('data-ve-id') || el.hasAttribute('data-ve-box')) return true;
    const text = (el.textContent || '').trim();
    if (!text) return false;
    const hasHeavyChildren = Boolean(
      el.querySelector(
        'button, input, select, textarea, article, section, ul, ol, h1, h2, h3, p, div'
      )
    );
    if (!hasHeavyChildren) {
      const directText = Array.from(el.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent || '').trim().length > 0
      );
      if (directText || (tag === 'LABEL' && text.length > 0)) {
        return true;
      }
      if (tag === 'SPAN' && el.children.length <= 2) {
        return true;
      }
    }
  }
  return false;
}

function isContainerCard(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === 'ARTICLE' || tag === 'SECTION' || tag === 'NAV') return true;
  if (tag === 'BUTTON') return true;
  if (el.hasAttribute('data-ve-id') || el.hasAttribute('data-ve-box')) return true;
  const tid = el.getAttribute('data-testid') || '';
  if (
    tid === 'live-lesson-banner' ||
    el.getAttribute('role') === 'region' ||
    tid.startsWith('today-task-card-')
  ) {
    return true;
  }
  if (el.classList.contains('rounded-xl') || el.classList.contains('rounded-lg')) {
    const r = el.getBoundingClientRect();
    return r.width >= 60 && r.height >= 28;
  }
  return false;
}

export function findEditableTarget(
  hit: HTMLElement | null,
  workspace: HTMLElement
): HTMLElement | null {
  let cur: HTMLElement | null = hit;
  while (cur && cur !== workspace) {
    if (LEAF_SKIP_TAGS.has(cur.tagName)) {
      cur = cur.parentElement;
      continue;
    }
    if (cur.closest('[data-ve-ui="true"]')) return null;
    if (cur.closest('[data-ve-chrome="true"]')) return null;
    if (cur.closest('[data-testid="block-edit-mode-banner"]')) return null;

    const tid = cur.getAttribute('data-testid') || '';
    if (tid.startsWith('editable-block-')) {
      cur = cur.parentElement;
      continue;
    }

    if (isVisibleEditableNode(cur)) {
      if (isAtomicTextOrControl(cur)) {
        return cur;
      }
      if (isContainerCard(cur)) {
        return cur;
      }
    }
    cur = cur.parentElement;
  }
  return null;
}

function findParentContainerCard(
  el: HTMLElement | null,
  workspace: HTMLElement | null
): HTMLElement | null {
  if (!el || !workspace) return null;
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== workspace) {
    if (cur.closest('[data-ve-ui="true"]') || cur.closest('[data-ve-chrome="true"]')) {
      return null;
    }
    const tid = cur.getAttribute('data-testid') || '';
    if (!tid.startsWith('editable-block-') && isVisibleEditableNode(cur) && isContainerCard(cur)) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

export function getVisualElementKey(
  el: HTMLElement,
  workspace: HTMLElement
): string {
  const veId = el.getAttribute('data-ve-id');
  if (veId) return `ve:${veId}`;

  const testId = el.getAttribute('data-testid');
  if (testId) return `tid:${testId}`;

  const segments: string[] = [];
  let cur: HTMLElement | null = el;
  let anchor = 'ws';

  while (cur && cur !== workspace) {
    const ancTestId = cur.getAttribute('data-testid');
    const ancVeId = cur.getAttribute('data-ve-id');
    if (cur !== el && (ancVeId || ancTestId)) {
      anchor = ancVeId ? `ve:${ancVeId}` : `tid:${ancTestId}`;
      break;
    }
    const parent: HTMLElement | null = cur.parentElement;
    if (!parent) break;
    let idx = 0;
    for (let i = 0; i < parent.children.length; i++) {
      const sibling = parent.children[i];
      if (sibling === cur) break;
      if (sibling.tagName === cur.tagName) idx++;
    }
    segments.unshift(`${cur.tagName.toLowerCase()}[${idx}]`);
    cur = parent;
  }

  return `${anchor}>${segments.join('>')}`;
}

function findElementsByVisualKey(
  workspace: HTMLElement,
  key: string
): HTMLElement[] {
  if (key.startsWith('ve:') && !key.includes('>')) {
    const id = key.slice(3);
    return Array.from(workspace.querySelectorAll<HTMLElement>(`[data-ve-id="${CSS.escape(id)}"]`));
  }
  if (key.startsWith('tid:') && !key.includes('>')) {
    const tid = key.slice(4);
    return Array.from(
      workspace.querySelectorAll<HTMLElement>(`[data-testid="${CSS.escape(tid)}"]`)
    );
  }

  const arrowIdx = key.indexOf('>');
  if (arrowIdx < 0) return [];
  const anchorStr = key.slice(0, arrowIdx);
  const pathStr = key.slice(arrowIdx + 1);
  if (!pathStr) return [];

  let roots: HTMLElement[] = [workspace];
  if (anchorStr.startsWith('ve:')) {
    roots = Array.from(
      workspace.querySelectorAll<HTMLElement>(`[data-ve-id="${CSS.escape(anchorStr.slice(3))}"]`)
    );
  } else if (anchorStr.startsWith('tid:')) {
    roots = Array.from(
      workspace.querySelectorAll<HTMLElement>(
        `[data-testid="${CSS.escape(anchorStr.slice(4))}"]`
      )
    );
  }
  if (roots.length === 0) return [];

  const parts = pathStr.split('>');
  const matched: HTMLElement[] = [];

  for (const root of roots) {
    let cur: HTMLElement | null = root;
    for (const part of parts) {
      const m = /^([a-z0-9]+)\[(\d+)\]$/.exec(part);
      if (!m || !cur) {
        cur = null;
        break;
      }
      const tag = m[1].toUpperCase();
      const targetIdx = Number(m[2]);
      let count = 0;
      let found: HTMLElement | null = null;
      for (let i = 0; i < cur.children.length; i++) {
        const child = cur.children[i] as HTMLElement;
        if (child.tagName === tag) {
          if (count === targetIdx) {
            found = child;
            break;
          }
          count++;
        }
      }
      cur = found;
    }
    if (cur) matched.push(cur);
  }

  return matched;
}

function describeEditableElement(el: HTMLElement): string {
  const tag = el.tagName;
  const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
  const shortText = rawText.length > 26 ? `${rawText.slice(0, 26)}…` : rawText;

  if (tag === 'BUTTON' || tag === 'A') {
    return shortText ? `Кнопка «${shortText}»` : 'Кнопка';
  }
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
    return 'Поле ввода';
  }
  if (tag === 'ARTICLE' || tag === 'SECTION' || tag === 'NAV' || el.hasAttribute('data-sidebar-section')) {
    return shortText ? `Блок «${shortText}»` : 'Блок';
  }
  return shortText ? `Текст «${shortText}»` : 'Элемент';
}

const NON_INLINE_EDIT_TAGS = new Set([
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'ARTICLE',
  'SECTION',
  'NAV',
  'ASIDE',
  'MAIN',
  'UL',
  'OL',
  'TABLE',
  'IMG',
  'SVG',
]);

function getDirectTextContent(el: HTMLElement): string {
  const parts: string[] = [];
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const node = el.childNodes[i];
    if (node.nodeType === Node.TEXT_NODE && node.textContent) {
      parts.push(node.textContent);
    }
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function setDirectTextContent(el: HTMLElement, nextText: string): void {
  const textNodes: Text[] = [];
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const node = el.childNodes[i];
    if (node.nodeType === Node.TEXT_NODE) {
      textNodes.push(node as Text);
    }
  }
  const nonEmpty = textNodes.find((n) => (n.textContent || '').trim().length > 0);
  if (nonEmpty) {
    nonEmpty.textContent = nextText;
    for (const extra of textNodes) {
      if (extra !== nonEmpty && (extra.textContent || '').trim().length > 0) {
        extra.textContent = '';
      }
    }
    return;
  }
  if (textNodes.length > 0) {
    textNodes[0].textContent = nextText;
    return;
  }
  el.appendChild(document.createTextNode(nextText));
}

function canInlineEditElement(el: HTMLElement): boolean {
  if (NON_INLINE_EDIT_TAGS.has(el.tagName)) return false;
  if (el.closest('[data-ve-ui="true"]')) return false;
  if (el.hasAttribute('data-sidebar-nav-id')) return false;
  if (el.querySelector('input, select, textarea, article, section, button, ul, ol, h1, h2, h3, p, div')) {
    return false;
  }
  const directText = getDirectTextContent(el);
  if (directText.length > 0) return true;
  if (el.dataset.veOrigText && el.dataset.veOrigText.length > 0) return true;
  return false;
}

export function applyElementTransformStyle(
  el: HTMLElement,
  t: VisualElementTransform | null
): void {
  if (!el.dataset.veSavedOrig) {
    const cs = window.getComputedStyle(el);
    el.dataset.veSavedOrig = '1';
    el.dataset.veOrigTransform = el.style.transform || '';
    el.dataset.veOrigWidth = el.style.width || '';
    el.dataset.veOrigMaxWidth = el.style.maxWidth || '';
    el.dataset.veOrigHeight = el.style.height || '';
    el.dataset.veOrigMinHeight = el.style.minHeight || '';
    el.dataset.veOrigBoxSizing = el.style.boxSizing || '';
    el.dataset.veOrigDisplay = el.style.display || '';
    el.dataset.veComputedDisplay = cs.display || '';
    el.dataset.veOrigFontSize = el.style.fontSize || '';
    el.dataset.veOrigPosition = el.style.position || '';
    el.dataset.veOrigZIndex = el.style.zIndex || '';
    el.dataset.veOrigBgColor = el.style.backgroundColor || '';
    el.dataset.veOrigColor = el.style.color || '';
    el.dataset.veBaseFontPx = cs.fontSize || '14px';
    if (canInlineEditElement(el)) {
      el.dataset.veOrigText = getDirectTextContent(el);
    }
  }

  if (!t) {
    el.style.transform = el.dataset.veOrigTransform || '';
    el.style.width = el.dataset.veOrigWidth || '';
    el.style.maxWidth = el.dataset.veOrigMaxWidth || '';
    el.style.height = el.dataset.veOrigHeight || '';
    el.style.minHeight = el.dataset.veOrigMinHeight || '';
    el.style.boxSizing = el.dataset.veOrigBoxSizing || '';
    el.style.display = el.dataset.veOrigDisplay || '';
    el.style.fontSize = el.dataset.veOrigFontSize || '';
    el.style.position = el.dataset.veOrigPosition || '';
    el.style.zIndex = el.dataset.veOrigZIndex || '';
    el.style.backgroundColor = el.dataset.veOrigBgColor || '';
    el.style.color = el.dataset.veOrigColor || '';
    delete el.dataset.veOwnBgColor;
    delete el.dataset.veOwnTextColor;
    el.style.removeProperty('--ve-bg-color');
    el.style.removeProperty('--ve-text-color');
    if (el.dataset.veAppliedText === '1' && el.dataset.veOrigText !== undefined) {
      setDirectTextContent(el, el.dataset.veOrigText);
      delete el.dataset.veAppliedText;
    }
    delete el.dataset.veAppliedKey;
    return;
  }

  if (t.hidden) {
    el.style.display = 'none';
    return;
  }

  if (el.dataset.veInlineEditing !== '1') {
    if (t.textOverride !== undefined) {
      if (el.dataset.veOrigText === undefined) {
        el.dataset.veOrigText = t.originalText ?? getDirectTextContent(el);
      }
      if (getDirectTextContent(el) !== t.textOverride) {
        setDirectTextContent(el, t.textOverride);
      }
      el.dataset.veAppliedText = '1';
    } else if (el.dataset.veAppliedText === '1' && el.dataset.veOrigText !== undefined) {
      setDirectTextContent(el, el.dataset.veOrigText);
      delete el.dataset.veAppliedText;
    }
  }

  const needsBlockBox =
    el.dataset.veComputedDisplay === 'inline' &&
    (t.dx !== 0 || t.dy !== 0 || t.width !== undefined || t.height !== undefined);
  if (needsBlockBox) {
    el.style.display = 'inline-block';
  } else {
    el.style.display = el.dataset.veOrigDisplay || '';
  }

  if (t.dx !== 0 || t.dy !== 0) {
    el.style.transform = `translate3d(${t.dx}px, ${t.dy}px, 0)`;
    if (!el.dataset.veOrigPosition) {
      el.style.position = 'relative';
    }
    el.style.zIndex = '5';
  } else {
    el.style.transform = el.dataset.veOrigTransform || '';
    el.style.position = el.dataset.veOrigPosition || '';
    el.style.zIndex = el.dataset.veOrigZIndex || '';
  }

  if (t.width !== undefined) {
    el.style.width = `${t.width}px`;
    el.style.maxWidth = 'none';
    el.style.boxSizing = 'border-box';
  } else {
    el.style.width = el.dataset.veOrigWidth || '';
    el.style.maxWidth = el.dataset.veOrigMaxWidth || '';
    el.style.boxSizing = el.dataset.veOrigBoxSizing || '';
  }

  if (t.height !== undefined) {
    el.style.height = 'auto';
    el.style.minHeight = `${t.height}px`;
  } else {
    el.style.height = el.dataset.veOrigHeight || '';
    el.style.minHeight = el.dataset.veOrigMinHeight || '';
  }

  if (t.fontScale !== undefined && t.fontScale !== 1) {
    const basePx = Number.parseFloat(el.dataset.veBaseFontPx || '14') || 14;
    el.style.fontSize = `${Math.round(basePx * t.fontScale * 10) / 10}px`;
  } else {
    el.style.fontSize = el.dataset.veOrigFontSize || '';
  }

  if (t.backgroundColor) {
    el.dataset.veOwnBgColor = '1';
    el.style.setProperty('--ve-bg-color', t.backgroundColor);
    el.style.backgroundColor = t.backgroundColor;
  } else {
    delete el.dataset.veOwnBgColor;
    el.style.removeProperty('--ve-bg-color');
    el.style.backgroundColor = el.dataset.veOrigBgColor || '';
  }

  if (t.textColor) {
    el.dataset.veOwnTextColor = '1';
    el.style.setProperty('--ve-text-color', t.textColor);
    el.style.color = t.textColor;
  } else {
    delete el.dataset.veOwnTextColor;
    el.style.removeProperty('--ve-text-color');
    el.style.color = el.dataset.veOrigColor || '';
  }
}

export function VisualEditorOverlay({
  workspaceRef,
  viewKey,
  editMode,
  smartGuidesEnabled,
  onToggleSmartGuides,
  layoutMap,
  onUpdateElementTransform,
  onResetViewLayout,
  onExitEditMode,
  customTabLabels,
  defaultTabLabels,
  onChangeCustomTabLabels,
  sidebarLayout,
  summaryItemLabels,
  onMoveSidebarSection,
  onToggleHideSidebarSection,
  onMoveSidebarNav,
  onToggleHideSidebarNav,
  onMoveSidebarSummary,
  onToggleHideSidebarSummary,
  onRestoreSidebarLayout,
  adminUnlocked = false,
  changeCount = 0,
  hiddenElements = [],
  hiddenBlocks = [],
  hiddenCustomBlocks = [],
  onRestoreHiddenElement,
  onRestoreHiddenBlock,
  onRestoreCustomBlock,
  onCreateCustomBlock,
  onRestoreAllHidden,
  onSwapSidebarNav,
  onSwapSidebarSummary,
  onSwapPageBlocks,
  onOpenWishesModal,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}: VisualEditorOverlayProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedEl, setSelectedEl] = useState<HTMLElement | null>(null);
  const [hoverRect, setHoverRect] = useState<ElementRect | null>(null);
  const [selectedRect, setSelectedRect] = useState<ElementRect | null>(null);
  const [activeGuides, setActiveGuides] = useState<AlignmentGuide[]>([]);
  const [dragSizeReadout, setDragSizeReadout] = useState<string | null>(null);
  const [blocksPopoverOpen, setBlocksPopoverOpen] = useState(false);
  const [blocksPopoverTab, setBlocksPopoverTab] = useState<'deleted' | 'create'>('deleted');
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockText, setNewBlockText] = useState('');
  const [rulerEnabled, setRulerEnabled] = useState<boolean>(smartGuidesEnabled);
  const [magnetEnabled, setMagnetEnabled] = useState<boolean>(true);
  const [textOnlyMode, setTextOnlyMode] = useState<boolean>(false);
  const [slotHighlightRect, setSlotHighlightRect] = useState<ElementRect | null>(null);
  const [colorPickerTarget, setColorPickerTarget] = useState<'bg' | 'text' | null>(null);
  const [inlineEditingKey, setInlineEditingKey] = useState<string | null>(null);

  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const inlineEditingElRef = useRef<HTMLElement | null>(null);
  const inlineEditingKeyRef = useRef<string | null>(null);
  const inlineOriginalTextRef = useRef<string>('');
  const inlinePrevTextRef = useRef<string>('');
  const inlineCleanupRef = useRef<(() => void) | null>(null);
  const selectedKeyRef = useRef<string | null>(null);
  selectedKeyRef.current = selectedKey;
  const textOnlyModeRef = useRef<boolean>(false);
  textOnlyModeRef.current = textOnlyMode;

  const dragSessionRef = useRef<{
    type: 'move' | 'resize';
    handle?: 'e' | 's' | 'se';
    el: HTMLElement;
    elKey: string;
    startClientX: number;
    startClientY: number;
    startDx: number;
    startDy: number;
    startWidth: number;
    startHeight: number;
    startFontScale: number;
    startRect: ElementRect;
    candidates: ElementRect[];
    canvasRect: ElementRect;
    latestTransform: VisualElementTransform;
    magneticSlotKind?: 'nav' | 'summary' | 'block';
    magneticHomeId?: string;
    magneticHomeSlot?: MagneticSlotRect;
    magneticSlots?: MagneticSlotRect[];
    magneticTargetSlotId?: string | null;
    magneticOffsetX?: number;
    magneticOffsetY?: number;
    magneticRotate?: number;
  } | null>(null);

  const syncStylesToDom = useCallback(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;

    const previouslyStyled = workspace.querySelectorAll<HTMLElement>('[data-ve-applied-key]');
    previouslyStyled.forEach((el) => {
      const k = el.dataset.veAppliedKey;
      if (!k || !layoutMap[k]) {
        applyElementTransformStyle(el, null);
      }
    });

    for (const [k, transform] of Object.entries(layoutMap)) {
      const els = findElementsByVisualKey(workspace, k);
      for (const el of els) {
        applyElementTransformStyle(el, transform);
        el.dataset.veAppliedKey = k;
      }
    }
  }, [workspaceRef, layoutMap]);

  useEffect(() => {
    syncStylesToDom();
    const workspace = workspaceRef.current;
    if (!workspace) return;

    let rafId = 0;
    const observer = new MutationObserver(() => {
      if (dragSessionRef.current || inlineEditingElRef.current) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        syncStylesToDom();
      });
    });

    observer.observe(workspace, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [workspaceRef, viewKey, syncStylesToDom]);

  // Keep selection frame in sync after undo/redo or external layout changes
  useEffect(() => {
    if (!editMode || !selectedKey) return;
    if (dragSessionRef.current || inlineEditingElRef.current) return;
    const t = layoutMap[selectedKey];
    if (t?.hidden) {
      setSelectedKey(null);
      setSelectedEl(null);
      setSelectedRect(null);
      return;
    }
    if (selectedEl && document.body.contains(selectedEl)) {
      const r = selectedEl.getBoundingClientRect();
      if (r.width >= 4 && r.height >= 4) {
        setSelectedRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      }
    }
  }, [editMode, selectedKey, selectedEl, layoutMap]);

  // Keyboard shortcuts for Undo (Ctrl/Cmd+Z) and Redo (Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z)
  useEffect(() => {
    if (!editMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const target = e.target as HTMLElement | null;
      if (
        inlineEditingElRef.current ||
        (target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable))
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndo && onUndo) {
          e.preventDefault();
          onUndo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (canRedo && onRedo) {
          e.preventDefault();
          onRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editMode, canUndo, canRedo, onUndo, onRedo]);


  const finishInlineEdit = useCallback(
    (cancel: boolean) => {
      const el = inlineEditingElRef.current;
      const elKey = inlineEditingKeyRef.current;
      if (!el || !elKey) return;

      inlineCleanupRef.current?.();
      inlineCleanupRef.current = null;
      inlineEditingElRef.current = null;
      inlineEditingKeyRef.current = null;
      setInlineEditingKey(null);

      el.contentEditable = 'false';
      el.style.outline = '';
      el.style.cursor = '';
      delete el.dataset.veInlineEditing;

      const origText = inlineOriginalTextRef.current;
      const prevText = inlinePrevTextRef.current;
      const rawCurrent = getDirectTextContent(el);

      if (cancel) {
        setDirectTextContent(el, prevText);
        return;
      }

      const existing = layoutMap[elKey] ?? { dx: 0, dy: 0 };
      const label = existing.elementLabel || describeEditableElement(el);

      if (rawCurrent.length === 0) {
        const nextHidden = normalizeVisualElementTransform({
          ...existing,
          hidden: true,
          textOverride: undefined,
          originalText: origText || existing.originalText,
          elementLabel: label,
        });
        onUpdateElementTransform(elKey, nextHidden);
        applyElementTransformStyle(el, nextHidden);
        setSelectedKey(null);
        setSelectedEl(null);
        setSelectedRect(null);
        return;
      }

      if (rawCurrent === origText) {
        const nextClean = normalizeVisualElementTransform({
          ...existing,
          textOverride: undefined,
          originalText: undefined,
        });
        onUpdateElementTransform(elKey, nextClean);
        applyElementTransformStyle(el, nextClean);
        return;
      }

      const nextText = normalizeVisualElementTransform({
        ...existing,
        textOverride: rawCurrent,
        originalText: existing.originalText ?? origText,
        elementLabel: label,
        hidden: false,
      });
      onUpdateElementTransform(elKey, nextText);
      applyElementTransformStyle(el, nextText);
      el.dataset.veAppliedKey = elKey;
    },
    [layoutMap, onUpdateElementTransform]
  );

  const finishInlineEditRef = useRef(finishInlineEdit);
  finishInlineEditRef.current = finishInlineEdit;

  const startInlineEdit = useCallback((el: HTMLElement, elKey: string) => {
    if (!canInlineEditElement(el)) return;
    if (inlineEditingElRef.current === el) return;
    if (inlineEditingElRef.current) {
      finishInlineEditRef.current(false);
    }

    const existing = layoutMap[elKey];
    const baseOrig = el.dataset.veOrigText ?? existing?.originalText ?? getDirectTextContent(el);
    el.dataset.veOrigText = baseOrig;
    inlineOriginalTextRef.current = baseOrig;
    inlinePrevTextRef.current = getDirectTextContent(el);
    inlineEditingElRef.current = el;
    inlineEditingKeyRef.current = elKey;
    setInlineEditingKey(elKey);

    el.dataset.veInlineEditing = '1';
    el.contentEditable = 'true';
    el.style.outline = '2px solid #2563eb';
    el.style.cursor = 'text';
    el.focus();

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        finishInlineEditRef.current(true);
      } else if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        ev.stopPropagation();
        finishInlineEditRef.current(false);
      }
    };
    const onPaste = (ev: ClipboardEvent) => {
      ev.preventDefault();
      const plain = ev.clipboardData?.getData('text/plain') ?? '';
      document.execCommand('insertText', false, plain.replace(/\r?\n/g, ' '));
    };
    const onBlur = () => {
      finishInlineEditRef.current(false);
    };
    const onInput = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSelectedRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      }
    };

    el.addEventListener('keydown', onKeyDown);
    el.addEventListener('paste', onPaste);
    el.addEventListener('blur', onBlur);
    el.addEventListener('input', onInput);

    inlineCleanupRef.current = () => {
      el.removeEventListener('keydown', onKeyDown);
      el.removeEventListener('paste', onPaste);
      el.removeEventListener('blur', onBlur);
      el.removeEventListener('input', onInput);
    };

    try {
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch {
      // ignore selection error
    }
  }, [layoutMap]);

  useEffect(() => {
    if (!editMode) {
      if (inlineEditingElRef.current) {
        finishInlineEditRef.current(false);
      }
      setSelectedKey(null);
      setSelectedEl(null);
      setHoverRect(null);
      setSelectedRect(null);
      setActiveGuides([]);
      setSlotHighlightRect(null);
      setBlocksPopoverOpen(false);
      setColorPickerTarget(null);
      setTextOnlyMode(false);
    }
  }, [editMode, viewKey]);

  const refreshSelectedBox = useCallback(() => {
    if (!selectedEl || !document.contains(selectedEl)) {
      setSelectedRect(null);
      return;
    }
    const r = selectedEl.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setSelectedRect(null);
      return;
    }
    setSelectedRect({ left: r.left, top: r.top, width: r.width, height: r.height });
  }, [selectedEl]);

  useEffect(() => {
    if (!editMode) return;
    refreshSelectedBox();
    window.addEventListener('scroll', refreshSelectedBox, true);
    window.addEventListener('resize', refreshSelectedBox);
    return () => {
      window.removeEventListener('scroll', refreshSelectedBox, true);
      window.removeEventListener('resize', refreshSelectedBox);
    };
  }, [editMode, refreshSelectedBox, layoutMap, sidebarLayout, customTabLabels]);

  const collectSiblingCandidates = useCallback(
    (excludeEl: HTMLElement): ElementRect[] => {
      const workspace = workspaceRef.current;
      if (!workspace) return [];
      const out: ElementRect[] = [];
      const nodes = workspace.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, h1, h2, h3, p, span, label, article, section, nav, [data-ve-id], [data-ve-box="true"]'
      );
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (node === excludeEl || excludeEl.contains(node) || node.contains(excludeEl)) {
          continue;
        }
        if (node.closest('[data-ve-ui="true"]')) continue;
        if (!isAtomicTextOrControl(node) && !isContainerCard(node)) continue;
        const r = node.getBoundingClientRect();
        if (
          r.width < 10 ||
          r.height < 10 ||
          r.bottom < 0 ||
          r.top > window.innerHeight
        ) {
          continue;
        }
        out.push({ left: r.left, top: r.top, width: r.width, height: r.height });
      }
      return out;
    },
    [workspaceRef]
  );

  useEffect(() => {
    if (!editMode) return;
    const workspace = workspaceRef.current;
    if (!workspace) return;

    function isExemptControl(target: HTMLElement): boolean {
      if (target.closest('[data-block-drag-handle="true"]')) return false;
      return Boolean(
        target.closest('[data-ve-ui="true"]') ||
          target.closest('[data-ve-chrome="true"]') ||
          target.closest('[data-testid="toggle-block-edit-btn"]') ||
          target.closest('[data-testid="mobile-menu-open-btn"]') ||
          target.closest('[data-testid="mobile-menu-close-btn"]') ||
          target.closest('[data-testid="block-edit-mode-banner"]') ||
          target.closest('[data-testid^="block-move-"], [data-testid^="block-hide-"]')
      );
    }

    function onClickCapture(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // In Text mode, block ALL clicks inside the workspace except the editor dock itself
      // and the active inline text input (scrolling still works naturally).
      if (textOnlyModeRef.current) {
        if (target.closest('[data-ve-ui="true"]')) return;
        if (inlineEditingElRef.current && (target === inlineEditingElRef.current || inlineEditingElRef.current.contains(target))) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (isExemptControl(target)) return;
      if (inlineEditingElRef.current && (target === inlineEditingElRef.current || inlineEditingElRef.current.contains(target))) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    }

    function onDoubleClickCapture(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (!target || isExemptControl(target)) return;
      if (inlineEditingElRef.current && (target === inlineEditingElRef.current || inlineEditingElRef.current.contains(target))) {
        return;
      }
      const navBtn = target.closest<HTMLElement>('[data-sidebar-nav-id]');
      if (navBtn) {
        e.preventDefault();
        e.stopPropagation();
        requestAnimationFrame(() => {
          renameInputRef.current?.focus();
          renameInputRef.current?.select();
        });
      }
    }

    function onPointerMoveHover(e: PointerEvent) {
      if (dragSessionRef.current || inlineEditingElRef.current) return;
      const target = e.target as HTMLElement | null;
      if (!target || isExemptControl(target)) {
        setHoverRect(null);
        return;
      }
      const handleEl = target.closest<HTMLElement>('[data-block-drag-handle="true"]');
      if (handleEl) {
        const blkEl = handleEl.closest<HTMLElement>('[data-page-block-id]');
        if (blkEl) {
          const r = blkEl.getBoundingClientRect();
          setHoverRect({ left: r.left, top: r.top, width: r.width, height: r.height });
          return;
        }
      }
      const editable = findEditableTarget(target, workspace!);
      if (!editable || editable === selectedEl) {
        setHoverRect(null);
        return;
      }
      const r = editable.getBoundingClientRect();
      setHoverRect({ left: r.left, top: r.top, width: r.width, height: r.height });
    }

    function onPointerDownWorkspace(e: PointerEvent) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (textOnlyModeRef.current) {
        if (target.closest('[data-ve-ui="true"]')) return;
      } else if (isExemptControl(target)) {
        return;
      }

      // Allow native cursor placement / selection inside active inline text editor
      if (
        inlineEditingElRef.current &&
        (target === inlineEditingElRef.current || inlineEditingElRef.current.contains(target))
      ) {
        return;
      }
      if (inlineEditingElRef.current) {
        finishInlineEditRef.current(false);
      }

      // Explicit block drag handle ALWAYS drags the whole block for magnetic slot swapping
      const dragHandleEl = target.closest<HTMLElement>('[data-block-drag-handle="true"]');
      const handleBlockEl = dragHandleEl?.closest<HTMLElement>('[data-page-block-id]') ?? null;

      if (handleBlockEl && handleBlockEl.getAttribute('data-page-block-id') && !textOnlyModeRef.current) {
        e.preventDefault();
        e.stopPropagation();
        const blockId = handleBlockEl.getAttribute('data-page-block-id')!;
        const allBlks = Array.from(workspace!.querySelectorAll<HTMLElement>('[data-page-block-id]'));
        const bRect = handleBlockEl.getBoundingClientRect();
        const wsRect = workspace!.getBoundingClientRect();
        const magneticSlots: MagneticSlotRect[] = allBlks.map((n) => {
          const r = n.getBoundingClientRect();
          return {
            id: n.getAttribute('data-page-block-id')!,
            centerX: r.left + r.width / 2,
            centerY: r.top + r.height / 2,
            width: r.width,
            height: r.height,
          };
        });
        setHoverRect(null);
        setSelectedRect({ left: bRect.left, top: bRect.top, width: bRect.width, height: bRect.height });
        dragSessionRef.current = {
          type: 'move',
          el: handleBlockEl,
          elKey: `block:${blockId}`,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startDx: 0,
          startDy: 0,
          startWidth: Math.round(bRect.width),
          startHeight: Math.round(bRect.height),
          startFontScale: 1,
          startRect: { left: bRect.left, top: bRect.top, width: bRect.width, height: bRect.height },
          candidates: [],
          canvasRect: {
            left: wsRect.left,
            top: wsRect.top,
            width: wsRect.width,
            height: window.innerHeight,
          },
          latestTransform: { dx: 0, dy: 0 },
          magneticSlotKind: allBlks.length > 1 ? 'block' : undefined,
          magneticHomeId: blockId,
          magneticHomeSlot: {
            id: blockId,
            centerX: bRect.left + bRect.width / 2,
            centerY: bRect.top + bRect.height / 2,
            width: bRect.width,
            height: bRect.height,
          },
          magneticSlots,
          magneticTargetSlotId: blockId,
          magneticOffsetX: 0,
          magneticOffsetY: 0,
          magneticRotate: 0,
        };
        return;
      }

      const editable = findEditableTarget(target, workspace!);
      if (!editable) {
        setSelectedKey(null);
        setSelectedEl(null);
        setSelectedRect(null);
        return;
      }

      const elKey = getVisualElementKey(editable, workspace!);
      const rect = editable.getBoundingClientRect();

      // In Text-only mode: 1st click directly edits text and blocks dragging/resizing.
      // When Text-only mode is OFF, clicking NEVER enters contentEditable.
      if (textOnlyModeRef.current) {
        e.preventDefault();
        e.stopPropagation();
        if (canInlineEditElement(editable)) {
          setSelectedKey(elKey);
          setSelectedEl(editable);
          setHoverRect(null);
          setSelectedRect({
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          });
          startInlineEdit(editable, elKey);
        }
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const existing = layoutMap[elKey] ?? { dx: 0, dy: 0 };
      const wsRect = workspace!.getBoundingClientRect();

      // Detect detachable magnetic slot items ONLY for atomic nav tabs, summary rows,
      // or explicitly selected outer page-block cards (never hijack inner labels/buttons!).
      let magneticSlotKind: 'nav' | 'summary' | 'block' | undefined;
      let magneticHomeId: string | undefined;
      let magneticEl: HTMLElement = editable;
      let magneticSlots: MagneticSlotRect[] | undefined;

      if (magnetEnabled) {
        const navBtn = editable.closest<HTMLElement>('[data-sidebar-nav-id]');
        const sumBtn = editable.closest<HTMLElement>('[data-sidebar-summary-id]');
        if (navBtn && navBtn.getAttribute('data-sidebar-nav-id')) {
          magneticSlotKind = 'nav';
          magneticHomeId = navBtn.getAttribute('data-sidebar-nav-id')!;
          magneticEl = navBtn;
          magneticSlots = Array.from(workspace!.querySelectorAll<HTMLElement>('[data-sidebar-nav-id]')).map((n) => {
            const r = n.getBoundingClientRect();
            return { id: n.getAttribute('data-sidebar-nav-id')!, centerX: r.left + r.width / 2, centerY: r.top + r.height / 2, width: r.width, height: r.height };
          });
        } else if (sumBtn && sumBtn.getAttribute('data-sidebar-summary-id')) {
          magneticSlotKind = 'summary';
          magneticHomeId = sumBtn.getAttribute('data-sidebar-summary-id')!;
          magneticEl = sumBtn;
          magneticSlots = Array.from(workspace!.querySelectorAll<HTMLElement>('[data-sidebar-summary-id]')).map((n) => {
            const r = n.getBoundingClientRect();
            return { id: n.getAttribute('data-sidebar-summary-id')!, centerX: r.left + r.width / 2, centerY: r.top + r.height / 2, width: r.width, height: r.height };
          });
        } else if (editable.hasAttribute('data-page-block-id')) {
          const allBlks = Array.from(workspace!.querySelectorAll<HTMLElement>('[data-page-block-id]'));
          if (allBlks.length > 1) {
            magneticSlotKind = 'block';
            magneticHomeId = editable.getAttribute('data-page-block-id')!;
            magneticEl = editable;
            magneticSlots = allBlks.map((n) => {
              const r = n.getBoundingClientRect();
              return { id: n.getAttribute('data-page-block-id')!, centerX: r.left + r.width / 2, centerY: r.top + r.height / 2, width: r.width, height: r.height };
            });
          }
        }
      }

      const mRect = magneticEl.getBoundingClientRect();
      const magneticHomeSlot: MagneticSlotRect | undefined =
        magneticSlotKind && magneticHomeId
          ? { id: magneticHomeId, centerX: mRect.left + mRect.width / 2, centerY: mRect.top + mRect.height / 2, width: mRect.width, height: mRect.height }
          : undefined;

      setSelectedKey(elKey);
      setSelectedEl(editable);
      setHoverRect(null);
      setSelectedRect({
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      });

      dragSessionRef.current = {
        type: 'move',
        el: magneticSlotKind ? magneticEl : editable,
        elKey,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startDx: existing.dx,
        startDy: existing.dy,
        startWidth: existing.width ?? Math.round(rect.width),
        startHeight: existing.height ?? Math.round(rect.height),
        startFontScale: existing.fontScale ?? 1,
        startRect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        candidates: collectSiblingCandidates(editable),
        canvasRect: {
          left: wsRect.left,
          top: wsRect.top,
          width: wsRect.width,
          height: window.innerHeight,
        },
        latestTransform: { ...existing },
        magneticSlotKind,
        magneticHomeId,
        magneticHomeSlot,
        magneticSlots,
        magneticTargetSlotId: magneticHomeId ?? null,
        magneticOffsetX: 0,
        magneticOffsetY: 0,
        magneticRotate: 0,
      };
    }

    function onWindowPointerMove(e: PointerEvent) {
      const sess = dragSessionRef.current;
      if (!sess) return;

      const deltaX = e.clientX - sess.startClientX;
      const deltaY = e.clientY - sess.startClientY;

      // Detachable magnetic slot dragging (tabs, summary items, page blocks)
      if (sess.type === 'move' && sess.magneticSlotKind && sess.magneticHomeSlot && sess.magneticSlots) {
        if (Math.hypot(deltaX, deltaY) < 4) return;
        const pull = computeMagneticSlotPull(
          e.clientX,
          e.clientY,
          sess.magneticHomeSlot,
          sess.magneticSlots
        );
        sess.magneticTargetSlotId = pull.targetSlotId;
        sess.magneticOffsetX = pull.offsetX;
        sess.magneticOffsetY = pull.offsetY;
        sess.magneticRotate = pull.rotate;
        sess.el.style.position = 'relative';
        sess.el.style.zIndex = '45';
        sess.el.style.transition = 'none';
        sess.el.style.transform = `translate3d(${pull.offsetX}px, ${pull.offsetY}px, 0) rotate(${pull.rotate}deg) scale(1.02)`;

        if (pull.targetSlotId && pull.targetSlotId !== sess.magneticHomeId) {
          const dest = sess.magneticSlots.find((s) => s.id === pull.targetSlotId);
          if (dest) {
            setSlotHighlightRect({
              left: dest.centerX - dest.width / 2,
              top: dest.centerY - dest.height / 2,
              width: dest.width,
              height: dest.height,
            });
          }
        } else {
          setSlotHighlightRect(null);
        }

        const liveR = sess.el.getBoundingClientRect();
        setSelectedRect({ left: liveR.left, top: liveR.top, width: liveR.width, height: liveR.height });
        setDragSizeReadout(pull.targetSlotId ? 'Магнит: слот' : 'Перетащите к слоту');
        return;
      }

      if (sess.type === 'move') {
        if (Math.hypot(deltaX, deltaY) < 5) return;
        const rawDx = Math.round(sess.startDx + deltaX);
        const rawDy = Math.round(sess.startDy + deltaY);

        // Exact magnet snap to origin (0, 0) — never mix sibling snap offsets on top
        if (magnetEnabled && Math.hypot(rawDx, rawDy) <= 28) {
          const snappedOrigin: VisualElementTransform = {
            ...sess.latestTransform,
            dx: 0,
            dy: 0,
          };
          sess.latestTransform = snappedOrigin;
          applyElementTransformStyle(sess.el, snappedOrigin);
          sess.el.dataset.veAppliedKey = sess.elKey;

          const liveR = sess.el.getBoundingClientRect();
          setSelectedRect({
            left: liveR.left,
            top: liveR.top,
            width: liveR.width,
            height: liveR.height,
          });
          setActiveGuides([]);
          setDragSizeReadout('X: 0  Y: 0');
          return;
        }

        const rawRect: ElementRect = {
          left: sess.startRect.left + deltaX,
          top: sess.startRect.top + deltaY,
          width: sess.startRect.width,
          height: sess.startRect.height,
        };

        const snap = computeSnapAndGuides(
          rawRect,
          sess.candidates,
          sess.canvasRect,
          rulerEnabled || magnetEnabled
        );

        const nextTransform: VisualElementTransform = {
          ...sess.latestTransform,
          dx: rawDx + (magnetEnabled ? snap.snapDeltaX : 0),
          dy: rawDy + (magnetEnabled ? snap.snapDeltaY : 0),
        };
        sess.latestTransform = nextTransform;
        applyElementTransformStyle(sess.el, nextTransform);
        sess.el.dataset.veAppliedKey = sess.elKey;

        const liveR = sess.el.getBoundingClientRect();
        setSelectedRect({
          left: liveR.left,
          top: liveR.top,
          width: liveR.width,
          height: liveR.height,
        });
        setActiveGuides(rulerEnabled ? snap.guides : []);
        setDragSizeReadout(
          `X: ${nextTransform.dx >= 0 ? '+' : ''}${nextTransform.dx}  Y: ${nextTransform.dy >= 0 ? '+' : ''}${nextTransform.dy}`
        );
      } else if (sess.type === 'resize' && sess.handle) {
        const resized = computeResizedDimensions(
          sess.handle,
          sess.startWidth,
          sess.startHeight,
          sess.startFontScale,
          deltaX,
          deltaY
        );
        const nextTransform: VisualElementTransform = {
          ...sess.latestTransform,
          dx: sess.startDx,
          dy: sess.startDy,
          width: resized.width,
          height: resized.height,
          fontScale: resized.fontScale,
        };
        sess.latestTransform = nextTransform;
        applyElementTransformStyle(sess.el, nextTransform);
        sess.el.dataset.veAppliedKey = sess.elKey;

        const liveR = sess.el.getBoundingClientRect();
        setSelectedRect({
          left: liveR.left,
          top: liveR.top,
          width: liveR.width,
          height: liveR.height,
        });
        setDragSizeReadout(
          `${Math.round(liveR.width)} × ${Math.round(liveR.height)} px`
        );
      }
    }

    function playElasticSettle(el: HTMLElement, lastX: number, lastY: number, lastRotate: number) {
      if (document.documentElement.dataset.editMode === '1') return;
      if (typeof el.animate !== 'function') return;
      const kf = buildElasticReboundKeyframes({ x: lastX, y: lastY, rotate: lastRotate });
      const frames = kf.x.map((x, idx) => ({
        transform: `translate3d(${x}px, ${kf.y[idx]}px, 0) rotate(${kf.rotate[idx]}deg)`,
      }));
      el.animate(frames, { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }

    function onWindowPointerUp() {
      const sess = dragSessionRef.current;
      if (!sess) return;
      dragSessionRef.current = null;
      setActiveGuides([]);
      setSlotHighlightRect(null);
      setDragSizeReadout(null);

      // Handle detachable magnetic slot release (swap or elastic return home)
      if (sess.type === 'move' && sess.magneticSlotKind && sess.magneticHomeId) {
        const lastX = sess.magneticOffsetX ?? 0;
        const lastY = sess.magneticOffsetY ?? 0;
        const lastR = sess.magneticRotate ?? 0;
        sess.el.style.transform = '';
        sess.el.style.zIndex = '';
        sess.el.style.position = '';
        sess.el.style.transition = '';

        const targetId = sess.magneticTargetSlotId;
        if (targetId && targetId !== sess.magneticHomeId) {
          if (sess.magneticSlotKind === 'nav') {
            onSwapSidebarNav?.(sess.magneticHomeId as MainTab, targetId as MainTab);
          } else if (sess.magneticSlotKind === 'summary') {
            onSwapSidebarSummary?.(
              sess.magneticHomeId as SidebarSummaryItemId,
              targetId as SidebarSummaryItemId
            );
          } else if (sess.magneticSlotKind === 'block') {
            onSwapPageBlocks?.(sess.magneticHomeId, targetId);
          }
          playElasticSettle(sess.el, Math.round(lastX * 0.25), Math.round(lastY * 0.25), lastR * 0.4);
        } else if (Math.hypot(lastX, lastY) > 1) {
          playElasticSettle(sess.el, lastX, lastY, lastR);
        }
        return;
      }

      const movedDist =
        Math.abs(sess.latestTransform.dx - sess.startDx) +
        Math.abs(sess.latestTransform.dy - sess.startDy);
      const resized =
        sess.type === 'resize' &&
        (sess.latestTransform.width !== sess.startWidth ||
          sess.latestTransform.height !== sess.startHeight);

      if (movedDist > 0 || resized) {
        const homeThreshold = magnetEnabled ? 28 : 4;
        // Snap cleanly back to exact home (0, 0) with spring animation and remove no-op entry
        if (
          sess.type === 'move' &&
          Math.hypot(sess.latestTransform.dx, sess.latestTransform.dy) <= homeThreshold
        ) {
          const prevDx = sess.latestTransform.dx;
          const prevDy = sess.latestTransform.dy;
          const snappedHome = normalizeVisualElementTransform({
            ...sess.latestTransform,
            dx: 0,
            dy: 0,
          });
          onUpdateElementTransform(sess.elKey, snappedHome);
          applyElementTransformStyle(sess.el, snappedHome);
          if (Math.hypot(prevDx, prevDy) > 1) {
            playElasticSettle(sess.el, prevDx, prevDy, 0);
          }
          return;
        }
        const normalized = normalizeVisualElementTransform(sess.latestTransform);
        onUpdateElementTransform(sess.elKey, normalized);
        if (!normalized) {
          applyElementTransformStyle(sess.el, null);
        }
      }
    }

    workspace.addEventListener('click', onClickCapture, true);
    workspace.addEventListener('dblclick', onDoubleClickCapture, true);
    workspace.addEventListener('pointermove', onPointerMoveHover);
    workspace.addEventListener('pointerdown', onPointerDownWorkspace, true);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);

    return () => {
      workspace.removeEventListener('click', onClickCapture, true);
      workspace.removeEventListener('dblclick', onDoubleClickCapture, true);
      workspace.removeEventListener('pointermove', onPointerMoveHover);
      workspace.removeEventListener('pointerdown', onPointerDownWorkspace, true);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
    };
  }, [
    editMode,
    workspaceRef,
    selectedEl,
    layoutMap,
    rulerEnabled,
    magnetEnabled,
    collectSiblingCandidates,
    onUpdateElementTransform,
    onSwapSidebarNav,
    onSwapSidebarSummary,
    onSwapPageBlocks,
    startInlineEdit,
  ]);

  if (!editMode) return null;

  const selectedTransform = selectedKey ? layoutMap[selectedKey] : undefined;
  const currentFontScale = selectedTransform?.fontScale ?? 1;
  const editedCount = Object.keys(layoutMap).length;

  const selectedSidebarNavTab =
    selectedEl
      ?.closest<HTMLElement>('[data-sidebar-nav-id]')
      ?.getAttribute('data-sidebar-nav-id') as MainTab | null;

  const selectedSidebarSummaryId =
    selectedEl
      ?.closest<HTMLElement>('[data-sidebar-summary-id]')
      ?.getAttribute('data-sidebar-summary-id') as SidebarSummaryItemId | null;

  const selectedSidebarSectionId =
    !selectedSidebarNavTab && !selectedSidebarSummaryId
      ? (selectedEl
          ?.closest<HTMLElement>('[data-sidebar-section]')
          ?.getAttribute('data-sidebar-section') as SidebarSectionId | null)
      : null;

  const visibleNavOrder = sidebarLayout.navOrder.filter(
    (id) => !sidebarLayout.hiddenNav.includes(id)
  );
  const visibleSummaryOrder = sidebarLayout.summaryOrder.filter(
    (id) => !sidebarLayout.hiddenSummary.includes(id)
  );
  const visibleSectionOrder = sidebarLayout.sectionOrder.filter(
    (id) => !sidebarLayout.hiddenSections.includes(id)
  );

  const parentContainerEl =
    selectedEl && workspaceRef.current
      ? findParentContainerCard(selectedEl, workspaceRef.current)
      : null;

  function selectParentContainerBlock() {
    if (!parentContainerEl || !workspaceRef.current) return;
    const nextKey = getVisualElementKey(parentContainerEl, workspaceRef.current);
    const r = parentContainerEl.getBoundingClientRect();
    setSelectedEl(parentContainerEl);
    setSelectedKey(nextKey);
    setHoverRect(null);
    setSelectedRect({
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
    });
  }

  function updateTabLabel(tabId: MainTab, nextVal: string) {
    const next = { ...customTabLabels };
    if (nextVal.trim()) {
      next[tabId] = nextVal;
    } else {
      delete next[tabId];
    }
    onChangeCustomTabLabels(next);
  }

  function clearSelectionBox() {
    setSelectedKey(null);
    setSelectedEl(null);
    setSelectedRect(null);
    setColorPickerTarget(null);
  }

  function updateSelectedColor(target: 'bg' | 'text', hex: string | undefined) {
    if (!selectedKey) return;
    const existing = layoutMap[selectedKey] ?? { dx: 0, dy: 0 };
    const nextRaw: VisualElementTransform = { ...existing };
    if (target === 'bg') {
      if (hex) nextRaw.backgroundColor = hex;
      else delete nextRaw.backgroundColor;
    } else {
      if (hex) nextRaw.textColor = hex;
      else delete nextRaw.textColor;
    }
    const normalized = normalizeVisualElementTransform(nextRaw);
    onUpdateElementTransform(selectedKey, normalized);
    if (selectedEl) {
      applyElementTransformStyle(selectedEl, normalized);
      if (normalized) {
        selectedEl.dataset.veAppliedKey = selectedKey;
      }
    }
  }

  function startResize(
    handle: 'e' | 's' | 'se',
    e: React.PointerEvent<HTMLButtonElement>
  ) {
    if (!selectedEl || !selectedKey) return;
    e.preventDefault();
    e.stopPropagation();
    const existing = layoutMap[selectedKey] ?? { dx: 0, dy: 0 };
    const r = selectedEl.getBoundingClientRect();
    const wsRect = workspaceRef.current?.getBoundingClientRect() ?? r;

    dragSessionRef.current = {
      type: 'resize',
      handle,
      el: selectedEl,
      elKey: selectedKey,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startDx: existing.dx,
      startDy: existing.dy,
      startWidth: existing.width ?? Math.round(r.width),
      startHeight: existing.height ?? Math.round(r.height),
      startFontScale: existing.fontScale ?? 1,
      startRect: { left: r.left, top: r.top, width: r.width, height: r.height },
      candidates: [],
      canvasRect: {
        left: wsRect.left,
        top: wsRect.top,
        width: wsRect.width,
        height: window.innerHeight,
      },
      latestTransform: { ...existing },
    };
  }

  function adjustSelectedFontScale(delta: number) {
    if (!selectedKey) return;
    const existing = layoutMap[selectedKey] ?? { dx: 0, dy: 0 };
    const nextScale = clampVisualFontScale((existing.fontScale ?? 1) + delta);
    onUpdateElementTransform(
      selectedKey,
      normalizeVisualElementTransform({
        ...existing,
        fontScale: nextScale,
      })
    );
  }

  function centerSelectedHorizontally() {
    if (!selectedKey || !selectedEl || !workspaceRef.current) return;
    const wsRect = workspaceRef.current.getBoundingClientRect();
    const elRect = selectedEl.getBoundingClientRect();
    const existing = layoutMap[selectedKey] ?? { dx: 0, dy: 0 };
    const targetLeft = wsRect.left + (wsRect.width - elRect.width) / 2;
    const shiftX = Math.round(targetLeft - elRect.left);
    onUpdateElementTransform(
      selectedKey,
      normalizeVisualElementTransform({
        ...existing,
        dx: existing.dx + shiftX,
      })
    );
  }

  return (
    <>
      {/* Floating Visual Editor Dock */}
      <div
        data-ve-ui="true"
        className="pointer-events-none fixed right-0 bottom-3 left-0 z-[60] flex flex-col items-center gap-3 px-3"
      >
        {blocksPopoverOpen && (
          <div
            data-ve-ui="true"
            data-testid="ve-blocks-menu-popover"
            className="pointer-events-auto max-h-[54vh] w-[min(96vw,560px)] space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBlocksPopoverTab('deleted')}
                  data-testid="ve-blocks-tab-deleted"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                    blocksPopoverTab === 'deleted'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span>
                    Удалённые ({hiddenBlocks.length + hiddenCustomBlocks.length + hiddenElements.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBlocksPopoverTab('create')}
                  data-testid="ve-blocks-tab-create"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                    blocksPopoverTab === 'create'
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  <span>Создать</span>
                </button>
              </div>
              <button
                type="button"
                aria-label="Закрыть панель блоков"
                onClick={() => setBlocksPopoverOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {blocksPopoverTab === 'deleted' ? (
              <div className="space-y-3" data-testid="ve-blocks-deleted-panel">
                {hiddenBlocks.length + hiddenCustomBlocks.length + hiddenElements.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                    Удалённых блоков нет.
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      {hiddenBlocks.map((b) => (
                        <div
                          key={`blk-${b.tab}-${b.blockId}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/70"
                        >
                          <span className="truncate font-medium">{b.label}</span>
                          <button
                            type="button"
                            onClick={() => onRestoreHiddenBlock?.(b.tab, b.blockId)}
                            data-testid={`ve-restore-block-${b.blockId}`}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Вернуть</span>
                          </button>
                        </div>
                      ))}
                      {hiddenCustomBlocks.map((cb) => (
                        <div
                          key={`cblk-${cb.id}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/70"
                        >
                          <span className="truncate font-medium">{cb.title}</span>
                          <button
                            type="button"
                            onClick={() => onRestoreCustomBlock?.(cb.id)}
                            data-testid={`ve-restore-custom-block-${cb.id}`}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Вернуть</span>
                          </button>
                        </div>
                      ))}
                      {hiddenElements.map((item) => (
                        <div
                          key={`el-${item.tab}-${item.key}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/70"
                        >
                          <span className="truncate font-medium">{item.label}</span>
                          <button
                            type="button"
                            onClick={() => onRestoreHiddenElement?.(item.tab, item.key)}
                            data-testid="ve-restore-element-btn"
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Вернуть</span>
                          </button>
                        </div>
                      ))}
                    </div>
                    {onRestoreAllHidden && (
                      <button
                        type="button"
                        onClick={() => onRestoreAllHidden()}
                        data-testid="ve-restore-all-hidden-btn"
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span>Показать все</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <form
                data-testid="ve-blocks-create-panel"
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = newBlockTitle.trim();
                  if (!title) return;
                  onCreateCustomBlock?.(title, newBlockText.trim());
                  setNewBlockTitle('');
                  setNewBlockText('');
                  setBlocksPopoverOpen(false);
                }}
              >
                <input
                  type="text"
                  value={newBlockTitle}
                  onChange={(e) => setNewBlockTitle(e.target.value)}
                  placeholder="Название блока"
                  data-testid="ve-create-block-title-input"
                  className="h-10 w-full rounded-xl bg-slate-100 px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                />
                <textarea
                  rows={2}
                  value={newBlockText}
                  onChange={(e) => setNewBlockText(e.target.value)}
                  placeholder="Начальный текст (необязательно)"
                  data-testid="ve-create-block-text-input"
                  className="w-full resize-none rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={!newBlockTitle.trim()}
                  data-testid="ve-create-block-submit-btn"
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-45 dark:bg-blue-600"
                >
                  <Plus className="h-4 w-4" />
                  <span>Создать блок</span>
                </button>
              </form>
            )}
          </div>
        )}

        {colorPickerTarget && selectedEl && selectedKey && (() => {
          const activeColor =
            colorPickerTarget === 'bg'
              ? selectedTransform?.backgroundColor
              : selectedTransform?.textColor;

          const groups: Array<{
            title: string;
            swatches: ColorSwatchOption[];
          }> =
            colorPickerTarget === 'bg'
              ? [
                  {
                    title: 'Поверхности и темы интерфейса',
                    swatches: INTERFACE_BLOCK_COLOR_SWATCHES.filter((s) => s.group === 'surface'),
                  },
                  {
                    title: 'Мягкие оттенки блоков',
                    swatches: INTERFACE_BLOCK_COLOR_SWATCHES.filter((s) => s.group === 'tint'),
                  },
                  {
                    title: 'Акценты интерфейса',
                    swatches: INTERFACE_BLOCK_COLOR_SWATCHES.filter((s) => s.group === 'accent'),
                  },
                ]
              : [
                  {
                    title: 'Базовые цвета текста',
                    swatches: INTERFACE_TEXT_COLOR_SWATCHES.filter((s) => s.group === 'neutral'),
                  },
                  {
                    title: 'Акценты интерфейса',
                    swatches: INTERFACE_TEXT_COLOR_SWATCHES.filter((s) => s.group === 'accent'),
                  },
                ];

          return (
            <div
              data-ve-ui="true"
              data-testid="visual-color-palette-panel"
              className="pointer-events-auto max-h-[54vh] w-[min(96vw,560px)] space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 space-y-2">
                  <h3 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                    Цвет: {describeEditableElement(selectedEl)}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="ve-color-mode-bg"
                      onClick={() => setColorPickerTarget('bg')}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                        colorPickerTarget === 'bg'
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <Paintbrush className="h-3.5 w-3.5" />
                      <span>Цвет блока</span>
                    </button>
                    <button
                      type="button"
                      data-testid="ve-color-mode-text"
                      onClick={() => setColorPickerTarget('text')}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                        colorPickerTarget === 'text'
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <Type className="h-3.5 w-3.5" />
                      <span>Цвет текста</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeColor && (
                    <button
                      type="button"
                      data-testid="ve-clear-color-btn"
                      onClick={() => updateSelectedColor(colorPickerTarget, undefined)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Сбросить</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Закрыть палитру цветов"
                    onClick={() => setColorPickerTarget(null)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {groups.map((grp) => (
                  <div key={grp.title}>
                    <div className="mb-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400">
                      {grp.title}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {grp.swatches.map((swatch) => {
                        const isSelected = activeColor === swatch.hex;
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            data-testid={`ve-${colorPickerTarget}-swatch-${swatch.hex.slice(1)}`}
                            aria-label={`${swatch.label} (${swatch.hex})`}
                            title={`${swatch.label} (${swatch.hex})`}
                            onClick={() => updateSelectedColor(colorPickerTarget, swatch.hex)}
                            style={{ backgroundColor: swatch.hex }}
                            className={`h-7 w-7 rounded-lg transition-transform hover:scale-105 ${
                              isSelected ? 'scale-110 ring-2 ring-blue-600 ring-offset-2 dark:ring-blue-400 dark:ring-offset-slate-900' : ''
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800/70">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                    <span>Свой оттенок:</span>
                    <input
                      type="color"
                      data-testid="ve-custom-color-input"
                      aria-label="Выбрать произвольный цвет"
                      value={activeColor ?? (colorPickerTarget === 'bg' ? '#ffffff' : '#0f172a')}
                      onChange={(e) => updateSelectedColor(colorPickerTarget, e.target.value)}
                      className="h-7 w-10 cursor-pointer rounded-md bg-transparent p-0"
                    />
                  </label>
                  <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
                    {activeColor ? activeColor.toUpperCase() : 'По умолчанию'}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Floating Visual Editor Toolbar */}
        <div
          data-ve-ui="true"
          data-testid="visual-editor-toolbar"
          className="pointer-events-auto w-[min(96vw,960px)] space-y-3 rounded-2xl bg-white p-3 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={rulerEnabled}
                onClick={() => {
                  setRulerEnabled((v) => !v);
                  onToggleSmartGuides();
                }}
                data-testid="toggle-ruler-btn"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  rulerEnabled
                    ? 'bg-pink-600 text-white dark:bg-pink-600'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Ruler className="h-4 w-4" />
                <span>Линейка</span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={magnetEnabled}
                onClick={() => setMagnetEnabled((v) => !v)}
                data-testid="toggle-magnet-btn"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  magnetEnabled
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Magnet className="h-4 w-4" />
                <span>Магнит</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={() => {
                    if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                    onUndo?.();
                  }}
                  aria-label="Отменить последнее действие"
                  title="Назад (Ctrl+Z)"
                  data-testid="ve-undo-btn"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-800 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <UndoUArrowIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={() => {
                    if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                    onRedo?.();
                  }}
                  aria-label="Повторить отменённое действие"
                  title="Вперёд (Ctrl+Y)"
                  data-testid="ve-redo-btn"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-800 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <RedoUArrowIcon className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={textOnlyMode}
                onClick={() => {
                  if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                  setTextOnlyMode((v) => !v);
                }}
                data-testid="toggle-text-mode-btn"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  textOnlyMode
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Type className="h-4 w-4" />
                <span>Текст</span>
              </button>

              <button
                type="button"
                aria-expanded={blocksPopoverOpen}
                onClick={() => {
                  setColorPickerTarget(null);
                  setBlocksPopoverOpen((v) => {
                    const next = !v;
                    if (
                      next &&
                      hiddenBlocks.length + hiddenCustomBlocks.length + hiddenElements.length > 0
                    ) {
                      setBlocksPopoverTab('deleted');
                    }
                    return next;
                  });
                }}
                data-testid="ve-blocks-menu-btn"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  blocksPopoverOpen
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
                <span>
                  {hiddenBlocks.length + hiddenCustomBlocks.length + hiddenElements.length > 0
                    ? `Блоки (${hiddenBlocks.length + hiddenCustomBlocks.length + hiddenElements.length})`
                    : 'Блоки'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {editedCount > 0 && (
                <button
                  type="button"
                  onClick={onResetViewLayout}
                  data-testid="reset-visual-all-btn"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Сброс ({editedCount})</span>
                </button>
              )}
              {adminUnlocked && (
                <button
                  type="button"
                  disabled={changeCount === 0}
                  onClick={() => {
                    if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                    onOpenWishesModal?.();
                  }}
                  data-testid="ve-save-snapshot-btn"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                    changeCount === 0
                      ? 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <Save className="h-4 w-4" />
                  <span>{changeCount > 0 ? `Сохранить (${changeCount})` : 'Сохранить'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                  onExitEditMode();
                }}
                data-testid="visual-editor-done-btn"
                className="inline-flex h-9 items-center rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
              >
                Готово
              </button>
            </div>
          </div>

          {selectedEl && selectedKey && (
            <div
              data-testid="visual-selected-controls"
              className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-100 p-2 text-sm dark:bg-slate-950"
            >
              <span className="max-w-[160px] truncate font-semibold text-slate-800 dark:text-slate-100">
                {describeEditableElement(selectedEl)}
              </span>

              {parentContainerEl && (
                <button
                  type="button"
                  onClick={selectParentContainerBlock}
                  data-testid="ve-select-parent-block-btn"
                  title="Выбрать родительский блок целиком"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-blue-100 px-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-200 dark:bg-blue-950/70 dark:text-blue-200"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Весь блок</span>
                </button>
              )}

              {selectedSidebarNavTab && (
                <>
                  <input
                    ref={renameInputRef}
                    type="text"
                    data-testid="ve-rename-tab-input"
                    aria-label="Название вкладки"
                    value={customTabLabels[selectedSidebarNavTab] ?? ''}
                    placeholder={defaultTabLabels[selectedSidebarNavTab]}
                    onChange={(e) => updateTabLabel(selectedSidebarNavTab, e.target.value)}
                    className="h-8 w-40 rounded-xl bg-white px-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={visibleNavOrder.indexOf(selectedSidebarNavTab) <= 0}
                    onClick={() => onMoveSidebarNav(selectedSidebarNavTab, 'up')}
                    data-testid={`ve-nav-move-up-${selectedSidebarNavTab}`}
                    aria-label="Поднять вкладку выше"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      visibleNavOrder.indexOf(selectedSidebarNavTab) === -1 ||
                      visibleNavOrder.indexOf(selectedSidebarNavTab) >=
                        visibleNavOrder.length - 1
                    }
                    onClick={() => onMoveSidebarNav(selectedSidebarNavTab, 'down')}
                    data-testid={`ve-nav-move-down-${selectedSidebarNavTab}`}
                    aria-label="Опустить вкладку ниже"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={visibleNavOrder.length <= 1}
                    onClick={() => {
                      onToggleHideSidebarNav(selectedSidebarNavTab);
                      clearSelectionBox();
                    }}
                    data-testid={`ve-nav-hide-${selectedSidebarNavTab}`}
                    aria-label="Скрыть вкладку из меню"
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-white px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Скрыть</span>
                  </button>
                </>
              )}

              {selectedSidebarSummaryId && (
                <>
                  <button
                    type="button"
                    disabled={visibleSummaryOrder.indexOf(selectedSidebarSummaryId) <= 0}
                    onClick={() => onMoveSidebarSummary(selectedSidebarSummaryId, 'up')}
                    data-testid={`ve-summary-move-up-${selectedSidebarSummaryId}`}
                    aria-label="Поднять пункт сводки"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      visibleSummaryOrder.indexOf(selectedSidebarSummaryId) === -1 ||
                      visibleSummaryOrder.indexOf(selectedSidebarSummaryId) >=
                        visibleSummaryOrder.length - 1
                    }
                    onClick={() => onMoveSidebarSummary(selectedSidebarSummaryId, 'down')}
                    data-testid={`ve-summary-move-down-${selectedSidebarSummaryId}`}
                    aria-label="Опустить пункт сводки"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleHideSidebarSummary(selectedSidebarSummaryId);
                      clearSelectionBox();
                    }}
                    data-testid={`ve-summary-hide-${selectedSidebarSummaryId}`}
                    aria-label="Скрыть пункт сводки"
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-white px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Скрыть</span>
                  </button>
                </>
              )}

              {selectedSidebarSectionId && (
                <>
                  <button
                    type="button"
                    disabled={visibleSectionOrder.indexOf(selectedSidebarSectionId) <= 0}
                    onClick={() => onMoveSidebarSection(selectedSidebarSectionId, 'up')}
                    data-testid={`ve-section-move-up-${selectedSidebarSectionId}`}
                    aria-label="Поднять раздел меню"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      visibleSectionOrder.indexOf(selectedSidebarSectionId) === -1 ||
                      visibleSectionOrder.indexOf(selectedSidebarSectionId) >=
                        visibleSectionOrder.length - 1
                    }
                    onClick={() => onMoveSidebarSection(selectedSidebarSectionId, 'down')}
                    data-testid={`ve-section-move-down-${selectedSidebarSectionId}`}
                    aria-label="Опустить раздел меню"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 disabled:opacity-35 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleHideSidebarSection(selectedSidebarSectionId);
                      clearSelectionBox();
                    }}
                    data-testid={`ve-section-hide-${selectedSidebarSectionId}`}
                    aria-label="Скрыть раздел меню"
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-white px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Скрыть</span>
                  </button>
                </>
              )}

              {selectedRect && (
                <span className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
                  {Math.round(selectedRect.width)}×{Math.round(selectedRect.height)}
                </span>
              )}
              <button
                type="button"
                onClick={() => adjustSelectedFontScale(-0.1)}
                aria-label="Уменьшить шрифт элемента"
                data-testid="visual-font-dec-btn"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[42px] text-center text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                {Math.round(currentFontScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustSelectedFontScale(0.1)}
                aria-label="Увеличить шрифт элемента"
                data-testid="visual-font-inc-btn"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={centerSelectedHorizontally}
                title="Выровнять элемент по центру"
                data-testid="visual-center-btn"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200"
              >
                <AlignCenterHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-expanded={colorPickerTarget === 'bg'}
                onClick={() => {
                  setBlocksPopoverOpen(false);
                  setColorPickerTarget((prev) => (prev === 'bg' ? null : 'bg'));
                }}
                title="Изменить цвет фона блока"
                data-testid="visual-bg-color-btn"
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors ${
                  colorPickerTarget === 'bg'
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-white text-slate-800 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={
                    selectedTransform?.backgroundColor
                      ? { backgroundColor: selectedTransform.backgroundColor }
                      : undefined
                  }
                  className={`inline-block h-3 w-3 rounded-sm ${
                    selectedTransform?.backgroundColor ? '' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                <span>Фон</span>
              </button>
              <button
                type="button"
                aria-expanded={colorPickerTarget === 'text'}
                onClick={() => {
                  setBlocksPopoverOpen(false);
                  setColorPickerTarget((prev) => (prev === 'text' ? null : 'text'));
                }}
                title="Изменить цвет текста"
                data-testid="visual-text-color-btn"
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold transition-colors ${
                  colorPickerTarget === 'text'
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-white text-slate-800 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={
                    selectedTransform?.textColor
                      ? { backgroundColor: selectedTransform.textColor }
                      : undefined
                  }
                  className={`inline-block h-3 w-3 rounded-sm ${
                    selectedTransform?.textColor ? '' : 'bg-slate-800 dark:bg-slate-200'
                  }`}
                />
                <span>Текст</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                  const existing = layoutMap[selectedKey] ?? { dx: 0, dy: 0 };
                  const origText =
                    existing.originalText ??
                    selectedEl.dataset.veOrigText ??
                    getDirectTextContent(selectedEl);
                  const label = existing.elementLabel || describeEditableElement(selectedEl);
                  const nextHidden = normalizeVisualElementTransform({
                    ...existing,
                    hidden: true,
                    originalText: origText || undefined,
                    elementLabel: label,
                  });
                  onUpdateElementTransform(selectedKey, nextHidden);
                  applyElementTransformStyle(selectedEl, nextHidden);
                  clearSelectionBox();
                }}
                data-testid="delete-visual-element-btn"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Удалить</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (inlineEditingElRef.current) finishInlineEditRef.current(false);
                  onUpdateElementTransform(selectedKey, null);
                  if (selectedEl) applyElementTransformStyle(selectedEl, null);
                }}
                data-testid="reset-visual-element-btn"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white px-2.5 text-sm font-medium text-slate-800 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Сброс</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Magnetic target slot highlight (borderless soft tint) */}
      {slotHighlightRect && (
        <div
          data-ve-ui="true"
          data-testid="ve-magnetic-slot-highlight"
          aria-hidden="true"
          style={{
            left: `${slotHighlightRect.left}px`,
            top: `${slotHighlightRect.top}px`,
            width: `${slotHighlightRect.width}px`,
            height: `${slotHighlightRect.height}px`,
          }}
          className="pointer-events-none fixed z-[54] rounded-2xl bg-blue-600/15 transition-all duration-150 dark:bg-blue-400/20"
        />
      )}

      {/* Subtle vertical center axis hairline while moving when Ruler ON */}
      {rulerEnabled && dragSizeReadout && workspaceRef.current && (
        <div
          data-ve-ui="true"
          data-testid="visual-center-ruler-bar"
          aria-hidden="true"
          style={{
            left: `${Math.round(
              workspaceRef.current.getBoundingClientRect().left +
                workspaceRef.current.getBoundingClientRect().width / 2
            )}px`,
          }}
          className="pointer-events-none fixed top-0 bottom-0 z-30 w-0 border-l border-dashed border-pink-400/50"
        />
      )}

      {/* Hover Highlight Box */}
      {hoverRect && (
        <div
          data-ve-ui="true"
          aria-hidden="true"
          style={{
            left: `${hoverRect.left - 2}px`,
            top: `${hoverRect.top - 2}px`,
            width: `${hoverRect.width + 4}px`,
            height: `${hoverRect.height + 4}px`,
          }}
          className="pointer-events-none fixed z-[55] rounded border border-dashed border-blue-500/80 bg-blue-500/5"
        />
      )}

      {/* Active Selection Frame + PowerPoint Resize Handles */}
      {selectedRect && !inlineEditingKey && (
        <div
          data-ve-ui="true"
          data-testid="visual-selection-frame"
          style={{
            left: `${selectedRect.left - 2}px`,
            top: `${selectedRect.top - 2}px`,
            width: `${selectedRect.width + 4}px`,
            height: `${selectedRect.height + 4}px`,
          }}
          className="pointer-events-none fixed z-[56] rounded-xl bg-blue-600/8 ring-2 ring-blue-600 dark:bg-blue-400/10 dark:ring-blue-400"
        >
          {dragSizeReadout && (
            <div className="absolute -top-8 left-0 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-0.5 text-sm font-semibold tabular-nums text-white">
              {dragSizeReadout}
            </div>
          )}

          {/* Right edge handle (width) */}
          <button
            type="button"
            aria-label="Изменить ширину элемента"
            data-testid="visual-resize-e"
            onPointerDown={(e) => startResize('e', e)}
            className="pointer-events-auto absolute top-1/2 -right-1.5 h-4 w-3 -translate-y-1/2 cursor-ew-resize rounded-sm bg-blue-700 dark:bg-blue-400"
          />

          {/* Bottom edge handle (height) */}
          <button
            type="button"
            aria-label="Изменить высоту элемента"
            data-testid="visual-resize-s"
            onPointerDown={(e) => startResize('s', e)}
            className="pointer-events-auto absolute -bottom-1.5 left-1/2 h-3 w-4 -translate-x-1/2 cursor-ns-resize rounded-sm bg-blue-700 dark:bg-blue-400"
          />

          {/* Bottom-Right corner handle (box + text size) */}
          <button
            type="button"
            aria-label="Изменить размер элемента и текста"
            data-testid="visual-resize-se"
            onPointerDown={(e) => startResize('se', e)}
            className="pointer-events-auto absolute -right-2 -bottom-2 h-4 w-4 cursor-nwse-resize rounded-sm bg-blue-700 dark:bg-blue-400"
          />
        </div>
      )}

      {/* PowerPoint Alignment Guide Lines */}
      {activeGuides.map((g, idx) =>
        g.axis === 'x' ? (
          <div
            key={`x-${idx}-${g.position}`}
            data-ve-ui="true"
            data-testid="visual-guide-x"
            style={{
              left: `${Math.round(g.position)}px`,
              top: `${Math.max(0, Math.round(g.start))}px`,
              height: `${Math.max(24, Math.round(g.end - Math.max(0, g.start)))}px`,
            }}
            className="pointer-events-none fixed z-[58] w-0 border-l-2 border-dashed border-pink-500"
          >
            <span className="ml-1 inline-block whitespace-nowrap rounded-lg bg-pink-600 px-1.5 py-0.5 text-sm font-semibold text-white">
              {g.label}
            </span>
          </div>
        ) : (
          <div
            key={`y-${idx}-${g.position}`}
            data-ve-ui="true"
            data-testid="visual-guide-y"
            style={{
              top: `${Math.round(g.position)}px`,
              left: `${Math.max(0, Math.round(g.start))}px`,
              width: `${Math.max(24, Math.round(g.end - Math.max(0, g.start)))}px`,
            }}
            className="pointer-events-none fixed z-[58] h-0 border-t-2 border-dashed border-pink-500"
          >
            <span className="-mt-7 inline-block whitespace-nowrap rounded-lg bg-pink-600 px-1.5 py-0.5 text-sm font-semibold text-white">
              {g.label}
            </span>
          </div>
        )
      )}
    </>
  );
}
