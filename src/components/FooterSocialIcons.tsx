import {
  useState,
  useRef,
  useEffect,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  buildElasticReboundKeyframes,
  computeMagneticOffset,
  type MagneticOffset,
} from '../utils/magneticLogic';

export interface FooterSocialLinks {
  discord?: string;
  telegram?: string;
}

interface FooterSocialIconsProps {
  links?: FooterSocialLinks;
}

type SocialId = 'discord' | 'telegram';

interface IconAnimState {
  active: boolean;
  offset: MagneticOffset;
  rebound: { x: number[]; y: number[]; rotate: number[] } | null;
  reboundSeq: number;
}

interface ActiveDragState {
  id: SocialId;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
}

const ZERO_OFFSET: MagneticOffset = { x: 0, y: 0, rotate: 0 };

/**
 * Magnetic elastic social icons supporting both mouse hover AND touch press-and-drag:
 * - Rest: calm monochrome silhouettes anchored cleanly at (0, 0).
 * - Mouse hover or finger hold/drag: icon stays tethered to its slot, stretches smoothly
 *   toward the pointer/finger, tilts with motion, and lights up in its brand color + glow.
 * - Release (pointer up / cancel / mouse leave): elastic overshoot past center into the
 *   opposite direction, then settles smoothly back at home.
 * - Order: Discord first (Clyde white mark only, no speech bubble), then Telegram paper plane.
 */
export function FooterSocialIcons({ links = {} }: FooterSocialIconsProps) {
  const [animState, setAnimState] = useState<Record<SocialId, IconAnimState>>({
    discord: { active: false, offset: ZERO_OFFSET, rebound: null, reboundSeq: 0 },
    telegram: { active: false, offset: ZERO_OFFSET, rebound: null, reboundSeq: 0 },
  });
  const [hintId, setHintId] = useState<SocialId | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastOffsetRef = useRef<Record<SocialId, MagneticOffset>>({
    discord: ZERO_OFFSET,
    telegram: ZERO_OFFSET,
  });
  const dragRef = useRef<ActiveDragState | null>(null);
  const suppressClickRef = useRef<Record<SocialId, boolean>>({
    discord: false,
    telegram: false,
  });

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showTempHint = (id: SocialId) => {
    setHintId(id);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setHintId((curr) => (curr === id ? null : curr));
    }, 2200);
  };

  const applyPull = (
    id: SocialId,
    clientX: number,
    clientY: number,
    el: HTMLElement,
    isDrag: boolean
  ) => {
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const nextOffset = computeMagneticOffset(clientX, clientY, centerX, centerY, {
      strength: isDrag ? 0.62 : 0.44,
      maxOffset: isDrag ? 24 : 12,
      tiltFactor: isDrag ? 0.72 : 0.9,
      maxTilt: isDrag ? 16 : 13,
    });
    lastOffsetRef.current[id] = nextOffset;
    setAnimState((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        active: true,
        offset: nextOffset,
        rebound: null,
      },
    }));
  };

  const triggerRebound = (id: SocialId) => {
    const last = lastOffsetRef.current[id];
    const rebound = buildElasticReboundKeyframes(last);
    lastOffsetRef.current[id] = ZERO_OFFSET;
    setAnimState((prev) => ({
      ...prev,
      [id]: {
        active: false,
        offset: ZERO_OFFSET,
        rebound,
        reboundSeq: prev[id].reboundSeq + 1,
      },
    }));
  };

  const handlePointerDown = (id: SocialId, e: ReactPointerEvent<HTMLElement>) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClickRef.current[id] = false;
    dragRef.current = {
      id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    applyPull(id, e.clientX, e.clientY, e.currentTarget, true);
  };

  const handlePointerMove = (id: SocialId, e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag && drag.id === id && drag.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
        drag.moved = true;
      }
      applyPull(id, e.clientX, e.clientY, e.currentTarget, true);
      return;
    }
    if (e.pointerType === 'mouse' && !drag) {
      applyPull(id, e.clientX, e.clientY, e.currentTarget, false);
    }
  };

  const handlePointerEnd = (id: SocialId, e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (drag && drag.id === id && drag.pointerId === e.pointerId) {
      if (drag.moved) {
        suppressClickRef.current[id] = true;
      }
      dragRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      // If mouse is still over the element after releasing click, stay gently pulled
      if (e.pointerType === 'mouse' && e.type === 'pointerup') {
        const rect = e.currentTarget.getBoundingClientRect();
        const stillInside =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;
        if (stillInside) {
          applyPull(id, e.clientX, e.clientY, e.currentTarget, false);
          return;
        }
      }
      triggerRebound(id);
    }
  };

  const handlePointerEnter = (id: SocialId, e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && !dragRef.current) {
      applyPull(id, e.clientX, e.clientY, e.currentTarget, false);
    }
  };

  const handlePointerLeave = (id: SocialId, e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    // Keep tracking while holding/dragging via pointer capture
    if (drag && drag.id === id && drag.pointerId === e.pointerId) return;
    if (e.pointerType === 'mouse') {
      triggerRebound(id);
    }
  };

  const handleFocus = (id: SocialId) => {
    setAnimState((prev) => ({
      ...prev,
      [id]: { ...prev[id], active: true, rebound: null },
    }));
  };

  const handleBlur = (id: SocialId) => {
    if (!dragRef.current || dragRef.current.id !== id) {
      triggerRebound(id);
    }
  };

  const items: Array<{
    id: SocialId;
    label: string;
    href: string;
    glowColor: string;
    hintText: string;
  }> = [
    {
      id: 'discord',
      label: 'Discord',
      href: links.discord?.trim() || '',
      glowColor: 'rgba(88, 101, 242, 0.5)',
      hintText: 'Ссылка на Discord скоро появится',
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: links.telegram?.trim() || '',
      glowColor: 'rgba(42, 171, 238, 0.5)',
      hintText: 'Ссылка на Telegram скоро появится',
    },
  ];

  return (
    <div
      data-testid="footer-social-icons"
      className="relative flex items-center justify-center gap-5"
    >
      {items.map((item) => {
        const st = animState[item.id];
        const isActive = st.active;

        const targetAnimate = isActive
          ? {
              x: st.offset.x,
              y: st.offset.y,
              rotate: st.offset.rotate,
              scale: 1.24,
              filter: `drop-shadow(0 6px 12px ${item.glowColor})`,
            }
          : st.rebound
            ? {
                x: st.rebound.x,
                y: st.rebound.y,
                rotate: st.rebound.rotate,
                scale: 1,
                filter: 'drop-shadow(0 0px 0px rgba(0,0,0,0))',
              }
            : {
                x: 0,
                y: 0,
                rotate: 0,
                scale: 1,
                filter: 'drop-shadow(0 0px 0px rgba(0,0,0,0))',
              };

        const transition = isActive
          ? {
              type: 'spring' as const,
              stiffness: 460,
              damping: 22,
              mass: 0.4,
            }
          : st.rebound
            ? {
                duration: 0.62,
                ease: 'easeOut' as const,
                times: st.rebound.x.length === 5 ? [0, 0.28, 0.56, 0.8, 1] : [0, 1],
              }
            : {
                type: 'spring' as const,
                stiffness: 320,
                damping: 18,
              };

        const iconContent = (
          <motion.span
            key={isActive ? 'active' : `rest-${st.reboundSeq}`}
            data-motion="true"
            data-testid={`footer-social-glyph-${item.id}`}
            data-offset-x={String(st.offset.x)}
            data-offset-y={String(st.offset.y)}
            data-rotate={String(st.offset.rotate)}
            animate={targetAnimate}
            transition={transition}
            className="pointer-events-none flex items-center justify-center will-change-transform"
          >
            {item.id === 'discord' ? (
              <svg
                viewBox="0 0 24 19"
                className="h-7 w-7 overflow-visible transition-colors duration-200"
                aria-hidden="true"
              >
                <path
                  d="M20.317 1.62a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 1.62a.07.07 0 0 0-.032.027C.533 6.298-.32 10.831.099 15.306a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028ZM8.02 12.588c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z"
                  className="transition-colors duration-200"
                  style={{ fill: isActive ? '#5865F2' : 'currentColor' }}
                />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-7 w-7 overflow-visible transition-colors duration-200"
                aria-hidden="true"
              >
                <path
                  d="M21.93 3.74c.22-.94-.67-1.7-1.56-1.33L2.41 9.57c-1.06.42-.99 1.94.1 2.26l4.64 1.37 1.72 5.4c.28.88 1.38 1.12 1.99.43l2.63-2.97 4.91 3.61c.82.6 1.98.15 2.19-.85l1.34-15.08Z"
                  className="transition-colors duration-200"
                  style={{ fill: isActive ? '#2AABEE' : 'currentColor' }}
                />
                <path
                  d="M7.15 13.2 18.7 5.75a.35.35 0 0 1 .44.54L9.75 14.9l-.38 4.46c-.03.32-.47.4-.61.11L7.15 13.2Z"
                  className={
                    isActive
                      ? 'fill-[#1A7EB7] transition-colors duration-200'
                      : 'fill-white/75 transition-colors duration-200 dark:fill-slate-900/75'
                  }
                />
                <path
                  d="M9.75 14.9 13.49 16.06l-2.63 2.97c-.35.4-.98.35-1.26-.08l-.23-.01.38-4.04Z"
                  className={
                    isActive
                      ? 'fill-[#12618F] transition-colors duration-200'
                      : 'fill-white/45 transition-colors duration-200 dark:fill-slate-900/45'
                  }
                />
              </svg>
            )}
          </motion.span>
        );

        const sharedProps = {
          onPointerDown: (e: ReactPointerEvent<HTMLElement>) => handlePointerDown(item.id, e),
          onPointerMove: (e: ReactPointerEvent<HTMLElement>) => handlePointerMove(item.id, e),
          onPointerUp: (e: ReactPointerEvent<HTMLElement>) => handlePointerEnd(item.id, e),
          onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => handlePointerEnd(item.id, e),
          onLostPointerCapture: (e: ReactPointerEvent<HTMLElement>) => handlePointerEnd(item.id, e),
          onPointerEnter: (e: ReactPointerEvent<HTMLElement>) => handlePointerEnter(item.id, e),
          onPointerLeave: (e: ReactPointerEvent<HTMLElement>) => handlePointerLeave(item.id, e),
          onFocus: () => handleFocus(item.id),
          onBlur: () => handleBlur(item.id),
          'data-testid': `footer-social-${item.id}`,
          'data-hovered': isActive ? 'true' : 'false',
          'aria-label': item.label,
          title: item.label,
          className:
            'relative flex h-14 w-14 cursor-pointer touch-none select-none items-center justify-center rounded-2xl bg-slate-100/60 text-slate-600 transition-colors duration-200 outline-none hover:bg-slate-100/80 focus-visible:ring-2 focus-visible:ring-blue-500/50 dark:bg-slate-800/55 dark:text-slate-200 dark:hover:bg-slate-800/75',
        };

        return (
          <div key={item.id} className="relative flex flex-col items-center">
            <AnimatePresence>
              {hintId === item.id && (
                <motion.div
                  data-motion="true"
                  data-testid={`footer-social-hint-${item.id}`}
                  initial={{ opacity: 0, y: 6, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.94 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute bottom-full mb-2.5 whitespace-nowrap rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-lg dark:bg-slate-700"
                >
                  {item.hintText}
                </motion.div>
              )}
            </AnimatePresence>

            {item.href ? (
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (suppressClickRef.current[item.id]) {
                    e.preventDefault();
                    suppressClickRef.current[item.id] = false;
                  }
                }}
                {...sharedProps}
              >
                {iconContent}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (suppressClickRef.current[item.id]) {
                    suppressClickRef.current[item.id] = false;
                    return;
                  }
                  showTempHint(item.id);
                }}
                {...sharedProps}
              >
                {iconContent}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
