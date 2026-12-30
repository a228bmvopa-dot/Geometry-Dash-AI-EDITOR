export type ScrollRevealState = 'in' | 'below' | 'above';

export interface SimpleRect {
  top: number;
  bottom: number;
  height: number;
}

export interface ScrollRevealOptions {
  /** Height of any pinned sticky/fixed header at the top of the viewport (px). */
  visibleTopPx?: number;
  /** Margin inset from the visible top edge before a block fades out upward (px). */
  topInsetPx?: number;
  /** Margin inset from the bottom edge before a block starts rising in (px). */
  bottomInsetPx?: number;
  /** True when the page is scrolled all the way to the bottom edge. */
  atPageBottom?: boolean;
  /** Never hide blocks whose currently focused control lives inside them. */
  hasFocusWithin?: boolean;
}

/**
 * Classifies a block's scroll-reveal animation state relative to the viewport.
 * - 'in': block is visible inside the viewport (or contains focus / overlaps viewport heavily)
 * - 'below': block sits below the bottom reveal line and waits to glide up
 * - 'above': block scrolled past the top exit line and fades/lifts away upward
 */
export function classifyScrollRevealState(
  rect: SimpleRect,
  viewportHeight: number,
  options: ScrollRevealOptions = {}
): ScrollRevealState {
  if (options.hasFocusWithin) {
    return 'in';
  }

  const vh = Math.max(1, viewportHeight);
  const height = Math.max(0, rect.height);
  const isVeryTall = height > vh * 0.78;
  const visibleTop = Math.max(0, Math.min(options.visibleTopPx ?? 0, vh * 0.4));

  // For very tall sections (e.g. long tables or full settings forms), keep them visible
  // whenever any part overlaps the visible viewport so users never stare at a faded table mid-scroll.
  const topLine = isVeryTall ? visibleTop : visibleTop + (options.topInsetPx ?? 24);
  const bottomLine = isVeryTall ? vh : vh - (options.bottomInsetPx ?? 36);

  if (rect.bottom <= topLine) {
    return 'above';
  }
  if (rect.top >= bottomLine) {
    if (options.atPageBottom && rect.top < vh) {
      return 'in';
    }
    return 'below';
  }
  return 'in';
}

/**
 * Computes a gentle stagger delay (ms) for blocks revealed in the same row/sequence.
 */
export function computeScrollStaggerMs(indexInParent: number, stepMs = 55, maxMs = 165): number {
  if (!Number.isFinite(indexInParent) || indexInParent <= 0) return 0;
  return Math.min(maxMs, Math.floor(indexInParent) * stepMs);
}

/**
 * Returns true if the given element metadata represents a safe, leaf-level content block
 * that can animate on scroll without double-fading nested containers or dialogs.
 */
export function shouldObserveScrollBlock(meta: {
  height: number;
  insideDialogOrMenu: boolean;
  insideFixedOrSticky: boolean;
  hasNestedScrollSection: boolean;
}): boolean {
  if (meta.insideDialogOrMenu || meta.insideFixedOrSticky) return false;
  if (meta.hasNestedScrollSection) return false;
  if (!Number.isFinite(meta.height) || meta.height < 48) return false;
  return true;
}
