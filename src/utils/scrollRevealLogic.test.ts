import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyScrollRevealState,
  computeScrollStaggerMs,
  shouldObserveScrollBlock,
} from './scrollRevealLogic';

test('classifyScrollRevealState detects below, in, and above states', () => {
  const vh = 900;
  assert.equal(classifyScrollRevealState({ top: 880, bottom: 1120, height: 240 }, vh), 'below');
  assert.equal(classifyScrollRevealState({ top: 400, bottom: 680, height: 280 }, vh), 'in');
  assert.equal(classifyScrollRevealState({ top: -300, bottom: 10, height: 310 }, vh), 'above');
  assert.equal(classifyScrollRevealState({ top: -300, bottom: -10, height: 290 }, vh), 'above');
});

test('classifyScrollRevealState keeps focused and very tall blocks visible', () => {
  const vh = 900;
  assert.equal(
    classifyScrollRevealState({ top: 920, bottom: 1200, height: 280 }, vh, {
      hasFocusWithin: true,
    }),
    'in'
  );
  // Very tall section overlapping top/bottom edge remains 'in'
  assert.equal(
    classifyScrollRevealState({ top: -500, bottom: 30, height: 1200 }, vh),
    'in'
  );
  assert.equal(
    classifyScrollRevealState({ top: 890, bottom: 1900, height: 1010 }, vh),
    'in'
  );
});

test('classifyScrollRevealState respects sticky header visibleTopPx and atPageBottom', () => {
  const vh = 900;
  // Block ending at 180px is still visible without sticky header, but 'above' under a 146px header + 44px inset
  assert.equal(
    classifyScrollRevealState({ top: -120, bottom: 180, height: 300 }, vh, {
      visibleTopPx: 146,
      topInsetPx: 44,
    }),
    'above'
  );
  // Very tall section stays 'in' while overlapping below sticky header
  assert.equal(
    classifyScrollRevealState({ top: -500, bottom: 180, height: 1200 }, vh, {
      visibleTopPx: 146,
      topInsetPx: 44,
    }),
    'in'
  );
  // Short card near bottom edge does not get stuck in 'below' when user is at page bottom
  assert.equal(
    classifyScrollRevealState({ top: 876, bottom: 960, height: 84 }, vh, {
      bottomInsetPx: 36,
      atPageBottom: true,
    }),
    'in'
  );
  // Same card stays 'below' while user has not reached the bottom
  assert.equal(
    classifyScrollRevealState({ top: 876, bottom: 960, height: 84 }, vh, {
      bottomInsetPx: 36,
      atPageBottom: false,
    }),
    'below'
  );
});

test('computeScrollStaggerMs caps stagger cleanly', () => {
  assert.equal(computeScrollStaggerMs(0), 0);
  assert.equal(computeScrollStaggerMs(1), 55);
  assert.equal(computeScrollStaggerMs(2), 110);
  assert.equal(computeScrollStaggerMs(5), 165);
});

test('shouldObserveScrollBlock filters nested sections, dialogs, sticky, and tiny nodes', () => {
  assert.equal(
    shouldObserveScrollBlock({
      height: 200,
      insideDialogOrMenu: false,
      insideFixedOrSticky: false,
      hasNestedScrollSection: false,
    }),
    true
  );
  assert.equal(
    shouldObserveScrollBlock({
      height: 200,
      insideDialogOrMenu: true,
      insideFixedOrSticky: false,
      hasNestedScrollSection: false,
    }),
    false
  );
  assert.equal(
    shouldObserveScrollBlock({
      height: 200,
      insideDialogOrMenu: false,
      insideFixedOrSticky: false,
      hasNestedScrollSection: true,
    }),
    false
  );
  assert.equal(
    shouldObserveScrollBlock({
      height: 30,
      insideDialogOrMenu: false,
      insideFixedOrSticky: false,
      hasNestedScrollSection: false,
    }),
    false
  );
});
