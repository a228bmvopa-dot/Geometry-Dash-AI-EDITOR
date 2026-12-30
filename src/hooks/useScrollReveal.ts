import { useEffect } from 'react';
import type { AnimationLevel } from '../utils/aiProviders';
import {
  classifyScrollRevealState,
  computeScrollStaggerMs,
  shouldObserveScrollBlock,
} from '../utils/scrollRevealLogic';

const REVEAL_SELECTOR = 'section, article, [data-scroll-reveal-target="true"]';

function isInsideExcludedOverlay(el: HTMLElement): boolean {
  return Boolean(
    el.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [data-scroll-reveal-skip="true"]')
  );
}

function isFixedOrSticky(el: HTMLElement): boolean {
  const pos = window.getComputedStyle(el).position;
  return pos === 'fixed' || pos === 'sticky';
}

function hasNestedBlock(el: HTMLElement): boolean {
  return Boolean(el.querySelector(REVEAL_SELECTOR));
}

/**
 * Applies smooth bidirectional scroll-reveal animations across leaf blocks inside `<main>`:
 * - Blocks below the viewport glide up and fade in when scrolled into view.
 * - Blocks leaving past the top smoothly lift and softly fade out.
 * - Scrolling back up reverses the transition smoothly.
 * Respects `animationLevel === 'none'` and `prefers-reduced-motion: reduce`.
 */
export function useScrollReveal(animationLevel: AnimationLevel, resetKey: string): void {
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('main');
    if (!main) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const clearAll = () => {
      main.querySelectorAll<HTMLElement>('[data-scroll-reveal]').forEach((el) => {
        el.removeAttribute('data-scroll-reveal');
        el.removeAttribute('data-scroll-state');
        el.style.removeProperty('--scroll-reveal-delay');
      });
    };

    if (animationLevel === 'none' || prefersReduced) {
      clearAll();
      return;
    }

    const observed = new Set<HTMLElement>();
    let rafId = 0;

    const getViewportMetrics = () => {
      const vh = window.innerHeight || 900;
      const header = document.querySelector<HTMLElement>('header');
      let visibleTopPx = 0;
      if (header) {
        const pos = window.getComputedStyle(header).position;
        if (pos === 'sticky' || pos === 'fixed') {
          const hr = header.getBoundingClientRect();
          if (hr.top <= 4 && hr.bottom > 0) {
            const expandedBanner = header.querySelector<HTMLElement>(
              '[data-testid="live-lesson-banner"][data-collapsed="false"] [data-testid="live-lesson-banner-panel"]'
            );
            const bannerBottom = expandedBanner ? expandedBanner.getBoundingClientRect().bottom : 0;
            visibleTopPx = Math.min(Math.max(hr.bottom, bannerBottom), vh * 0.4);
          }
        }
      }
      const docHeight = document.documentElement.scrollHeight;
      const atPageBottom = vh + window.scrollY >= docHeight - 20;
      return {
        vh,
        visibleTopPx,
        atPageBottom,
        topInsetPx: animationLevel === 'high' ? 44 : 26,
        bottomInsetPx: animationLevel === 'high' ? 36 : 24,
      };
    };

    const updateAllStates = () => {
      const { vh, visibleTopPx, atPageBottom, topInsetPx, bottomInsetPx } = getViewportMetrics();
      const activeEl = document.activeElement;

      for (const el of observed) {
        if (!el.isConnected) {
          observed.delete(el);
          continue;
        }
        const rect = el.getBoundingClientRect();
        const hasFocusWithin = Boolean(activeEl && el.contains(activeEl));
        const nextState = classifyScrollRevealState(rect, vh, {
          visibleTopPx,
          topInsetPx,
          bottomInsetPx,
          atPageBottom,
          hasFocusWithin,
        });
        if (el.getAttribute('data-scroll-state') !== nextState) {
          el.setAttribute('data-scroll-state', nextState);
        }
      }
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateAllStates();
      });
    };

    const io = new IntersectionObserver(
      () => {
        scheduleUpdate();
      },
      {
        root: null,
        rootMargin: '-20px 0px -24px 0px',
        threshold: [0, 0.04, 0.12],
      }
    );

    const registerBlocks = () => {
      const candidates = Array.from(main.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
      const parentCounters = new WeakMap<Element, number>();
      const { vh, visibleTopPx, atPageBottom, topInsetPx, bottomInsetPx } = getViewportMetrics();

      for (const el of candidates) {
        if (observed.has(el)) continue;

        const rect = el.getBoundingClientRect();
        const safe = shouldObserveScrollBlock({
          height: rect.height,
          insideDialogOrMenu: isInsideExcludedOverlay(el),
          insideFixedOrSticky: isFixedOrSticky(el),
          hasNestedScrollSection: hasNestedBlock(el),
        });
        if (!safe) {
          el.removeAttribute('data-scroll-reveal');
          el.removeAttribute('data-scroll-state');
          continue;
        }

        const parent = el.parentElement ?? main;
        const idx = parentCounters.get(parent) ?? 0;
        parentCounters.set(parent, idx + 1);
        const stagger = computeScrollStaggerMs(idx % 3, animationLevel === 'high' ? 60 : 40, 140);

        el.setAttribute('data-scroll-reveal', 'true');
        el.style.setProperty('--scroll-reveal-delay', `${stagger}ms`);

        const initialState = classifyScrollRevealState(rect, vh, {
          visibleTopPx,
          topInsetPx,
          bottomInsetPx,
          atPageBottom,
          hasFocusWithin: Boolean(document.activeElement && el.contains(document.activeElement)),
        });
        el.setAttribute('data-scroll-state', initialState);

        observed.add(el);
        io.observe(el);
      }
    };

    registerBlocks();
    // Re-scan once after Framer Motion tab transition mounts new sections
    const mountTimer = window.setTimeout(() => {
      registerBlocks();
      scheduleUpdate();
    }, 240);

    const mo = new MutationObserver(() => {
      registerBlocks();
      scheduleUpdate();
    });
    mo.observe(main, { childList: true, subtree: true });

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    main.addEventListener('focusin', scheduleUpdate);
    main.addEventListener('focusout', scheduleUpdate);

    return () => {
      window.clearTimeout(mountTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
      mo.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      main.removeEventListener('focusin', scheduleUpdate);
      main.removeEventListener('focusout', scheduleUpdate);
    };
  }, [animationLevel, resetKey]);
}
