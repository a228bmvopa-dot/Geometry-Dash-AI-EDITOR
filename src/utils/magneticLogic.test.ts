import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildElasticReboundKeyframes,
  computeMagneticOffset,
  computeMagneticSlotPull,
  type MagneticSlotRect,
} from './magneticLogic';

test('computeMagneticOffset returns zero when pointer is at element center', () => {
  const res = computeMagneticOffset(100, 100, 100, 100);
  assert.deepEqual(res, { x: 0, y: 0, rotate: 0 });
});

test('computeMagneticOffset pulls gently toward pointer and tilts proportionally', () => {
  const right = computeMagneticOffset(110, 100, 100, 100);
  assert.ok(right.x > 0 && right.x < 10);
  assert.equal(right.y, 0);
  assert.ok(right.rotate > 0);

  const left = computeMagneticOffset(90, 100, 100, 100);
  assert.equal(left.x, -right.x);
  assert.equal(left.rotate, -right.rotate);
});

test('computeMagneticOffset clamps radial distance so icons stay anchored near home', () => {
  const far = computeMagneticOffset(500, 500, 100, 100, { maxOffset: 10 });
  const dist = Math.hypot(far.x, far.y);
  assert.ok(dist <= 10.05, `expected radial distance <= 10, got ${dist}`);
  assert.ok(Math.abs(far.rotate) <= 12);
});

test('buildElasticReboundKeyframes overshoots into opposite direction before settling at 0', () => {
  const kf = buildElasticReboundKeyframes({ x: 10, y: -8, rotate: 9 });
  assert.equal(kf.x[0], 10);
  assert.ok(kf.x[1] < 0, 'x must rebound negative on release');
  assert.ok(kf.x[2] > 0, 'x should bounce back slightly positive');
  assert.equal(kf.x.at(-1), 0);

  assert.equal(kf.y[0], -8);
  assert.ok(kf.y[1] > 0, 'y must rebound positive on release');
  assert.equal(kf.y.at(-1), 0);

  assert.equal(kf.rotate[0], 9);
  assert.ok(kf.rotate[1] < 0, 'rotation must rebound opposite on release');
  assert.equal(kf.rotate.at(-1), 0);
});

test('buildElasticReboundKeyframes handles near-zero release without unnecessary wobble', () => {
  const kf = buildElasticReboundKeyframes({ x: 0.1, y: 0.1, rotate: 0 });
  assert.deepEqual(kf, { x: [0.1, 0], y: [0.1, 0], rotate: [0, 0] });
});

test('computeMagneticSlotPull anchors item in home well before detach radius', () => {
  const slots: MagneticSlotRect[] = [
    { id: 'today', centerX: 100, centerY: 100, width: 160, height: 40 },
    { id: 'todayTasks', centerX: 100, centerY: 160, width: 160, height: 40 },
  ];
  const inside = computeMagneticSlotPull(118, 108, slots[0], slots, {
    detachRadius: 54,
    snapRadius: 68,
  });
  assert.equal(inside.detachedFromHome, false);
  assert.equal(inside.targetSlotId, 'today');
  assert.ok(Math.abs(inside.offsetX) < 18 && Math.abs(inside.offsetX) > 0);
  assert.ok(Math.abs(inside.offsetY) < 8 && Math.abs(inside.offsetY) > 0);
});

test('computeMagneticSlotPull detaches and snaps to destination slot for swapping', () => {
  const slots: MagneticSlotRect[] = [
    { id: 'today', centerX: 100, centerY: 100, width: 160, height: 40 },
    { id: 'todayTasks', centerX: 100, centerY: 220, width: 160, height: 40 },
  ];
  const nearTarget = computeMagneticSlotPull(104, 214, slots[0], slots, {
    detachRadius: 54,
    snapRadius: 68,
  });
  assert.equal(nearTarget.detachedFromHome, true);
  assert.equal(nearTarget.targetSlotId, 'todayTasks');
  // pulled close to target delta (0, 120)
  assert.ok(Math.abs(nearTarget.offsetY - 120) < 6);
});

test('computeMagneticSlotPull allows free travel between distant slots', () => {
  const slots: MagneticSlotRect[] = [
    { id: 'today', centerX: 100, centerY: 100, width: 160, height: 40 },
    { id: 'summary', centerX: 100, centerY: 500, width: 160, height: 40 },
  ];
  const mid = computeMagneticSlotPull(220, 300, slots[0], slots, {
    detachRadius: 54,
    snapRadius: 68,
  });
  assert.equal(mid.detachedFromHome, true);
  assert.equal(mid.targetSlotId, null);
  assert.equal(mid.offsetX, 120);
  assert.equal(mid.offsetY, 200);
});

