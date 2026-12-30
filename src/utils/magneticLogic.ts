export interface MagneticOffset {
  x: number;
  y: number;
  rotate: number;
}

export interface MagneticConfig {
  /** Fraction of cursor offset applied to the icon (0..1). */
  strength?: number;
  /** Maximum pull distance in CSS pixels along any axis. */
  maxOffset?: number;
  /** Tilt angle in degrees per pixel of horizontal pull. */
  tiltFactor?: number;
  /** Maximum tilt angle in degrees. */
  maxTilt?: number;
}

const DEFAULT_CONFIG: Required<MagneticConfig> = {
  strength: 0.42,
  maxOffset: 11,
  tiltFactor: 0.85,
  maxTilt: 12,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes a bounded magnetic offset toward the pointer relative to an element's center.
 * Uses smooth radial clamping so diagonal drags feel circular instead of square.
 */
export function computeMagneticOffset(
  pointerX: number,
  pointerY: number,
  centerX: number,
  centerY: number,
  config: MagneticConfig = {}
): MagneticOffset {
  const { strength, maxOffset, tiltFactor, maxTilt } = {
    ...DEFAULT_CONFIG,
    ...config,
  };

  let dx = (pointerX - centerX) * strength;
  let dy = (pointerY - centerY) * strength;

  const dist = Math.hypot(dx, dy);
  if (dist > maxOffset && dist > 0) {
    const ratio = maxOffset / dist;
    dx *= ratio;
    dy *= ratio;
  }

  const rotate = clamp(dx * tiltFactor, -maxTilt, maxTilt);

  return {
    x: Number(dx.toFixed(2)),
    y: Number(dy.toFixed(2)),
    rotate: Number(rotate.toFixed(2)),
  };
}

/**
 * Generates elastic rebound keyframes that overshoot past (0, 0) into the
 * opposite direction of the pull before settling cleanly back at home.
 */
export function buildElasticReboundKeyframes(last: MagneticOffset): {
  x: number[];
  y: number[];
  rotate: number[];
} {
  // If barely displaced, give a subtle micro-snap back to 0.
  const mag = Math.hypot(last.x, last.y);
  if (mag < 0.5) {
    return { x: [last.x, 0], y: [last.y, 0], rotate: [last.rotate, 0] };
  }

  const factors = [1, -0.46, 0.18, -0.06, 0];
  return {
    x: factors.map((f) => Number((last.x * f).toFixed(2))),
    y: factors.map((f) => Number((last.y * f).toFixed(2))),
    rotate: factors.map((f) => Number((last.rotate * f).toFixed(2))),
  };
}

export interface MagneticSlotRect {
  id: string;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export interface MagneticSlotPullResult {
  targetSlotId: string | null;
  offsetX: number;
  offsetY: number;
  rotate: number;
  detachedFromHome: boolean;
}

/**
 * Computes springy magnetic pull for a detachable editor item (tab, summary item, or block).
 * Unlike anchored footer icons, pulling beyond `detachRadius` cleanly frees the item
 * so it can travel to and snap into any other valid slot.
 */
export function computeMagneticSlotPull(
  pointerX: number,
  pointerY: number,
  homeSlot: MagneticSlotRect,
  slots: MagneticSlotRect[],
  options?: { detachRadius?: number; snapRadius?: number }
): MagneticSlotPullResult {
  const defaultDetachRadius = Math.max(22, Math.min(54, homeSlot.height * 0.55));
  const detachRadius = options?.detachRadius ?? defaultDetachRadius;
  const snapRadius = options?.snapRadius ?? 64;

  const dxFromHome = pointerX - homeSlot.centerX;
  const dyFromHome = pointerY - homeSlot.centerY;
  const distFromHome = Math.hypot(dxFromHome, dyFromHome);

  // Check whether pointer has entered a valid destination slot (supports compact sidebar tabs ~44px apart)
  let enteredOtherSlot: MagneticSlotRect | null = null;
  let enteredOtherDist = Infinity;
  for (const slot of slots) {
    if (slot.id === homeSlot.id) continue;
    const insideRect =
      Math.abs(pointerX - slot.centerX) <= slot.width / 2 + 24 &&
      Math.abs(pointerY - slot.centerY) <= slot.height / 2 + 2;
    const d = Math.hypot(pointerX - slot.centerX, pointerY - slot.centerY);
    if (insideRect && d < distFromHome && d < enteredOtherDist) {
      enteredOtherDist = d;
      enteredOtherSlot = slot;
    }
  }

  // Within home anchor well (and not inside another slot): tactile Discord/Telegram-style magnetic pull
  if (!enteredOtherSlot && distFromHome <= detachRadius) {
    const pull = computeMagneticOffset(pointerX, pointerY, homeSlot.centerX, homeSlot.centerY, {
      strength: 0.45,
      maxOffset: 16,
      tiltFactor: 0.35,
      maxTilt: 5,
    });
    return {
      targetSlotId: homeSlot.id,
      offsetX: pull.x,
      offsetY: pull.y,
      rotate: pull.rotate,
      detachedFromHome: false,
    };
  }

  // Detached from home: check whether pointer enters any valid destination slot's well
  let bestSlot: MagneticSlotRect | null = enteredOtherSlot;
  let bestDist = enteredOtherSlot ? enteredOtherDist : Infinity;
  if (!bestSlot) {
    for (const slot of slots) {
      const d = Math.hypot(pointerX - slot.centerX, pointerY - slot.centerY);
      const hitRadius = Math.max(snapRadius, Math.min(slot.width, slot.height) * 0.55);
      if (d <= hitRadius && d < bestDist) {
        bestDist = d;
        bestSlot = slot;
      }
    }
  }

  if (bestSlot) {
    const pull = computeMagneticOffset(pointerX, pointerY, bestSlot.centerX, bestSlot.centerY, {
      strength: 0.28,
      maxOffset: 12,
      tiltFactor: 0.3,
      maxTilt: 4,
    });
    return {
      targetSlotId: bestSlot.id,
      offsetX: Number((bestSlot.centerX - homeSlot.centerX + pull.x).toFixed(2)),
      offsetY: Number((bestSlot.centerY - homeSlot.centerY + pull.y).toFixed(2)),
      rotate: pull.rotate,
      detachedFromHome: bestSlot.id !== homeSlot.id,
    };
  }

  // Floating freely between slots with subtle motion tilt
  const clampedTilt = clamp(dxFromHome * 0.03, -4, 4);
  return {
    targetSlotId: null,
    offsetX: Number(dxFromHome.toFixed(2)),
    offsetY: Number(dyFromHome.toFixed(2)),
    rotate: Number(clampedTilt.toFixed(2)),
    detachedFromHome: true,
  };
}

