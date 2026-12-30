import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTERFACE_BLOCK_COLOR_SWATCHES,
  INTERFACE_TEXT_COLOR_SWATCHES,
  computeResizedDimensions,
  computeSnapAndGuides,
  normalizeVisualElementTransform,
  normalizeVisualHexColor,
  normalizeVisualLayoutByTab,
} from './visualEditorLogic';

test('computeSnapAndGuides magnetically aligns to sibling center/opposite text and unsnaps smoothly past threshold', () => {
  const canvas = { left: 0, top: 0, width: 1000, height: 800 };
  const sibling = { left: 100, top: 200, width: 140, height: 40 }; // centerX=170, centerY=220

  // Within 5px of sibling's centerY (220) -> magnetically snaps onto centerY
  const nearRaw = { left: 320, top: 204, width: 100, height: 40 }; // centerY=224, delta=-4
  const snapped = computeSnapAndGuides(nearRaw, [sibling], canvas, true, 7);
  assert.equal(snapped.snappedY, true);
  assert.equal(snapped.snapDeltaY, -4);
  assert.ok(snapped.guides.some((g) => g.axis === 'y' && g.kind === 'center'));

  // Moved 12px away from sibling centerY (232 vs 220) -> unsnaps smoothly
  const farRaw = { left: 320, top: 212, width: 100, height: 40 }; // centerY=232
  const unsnapped = computeSnapAndGuides(farRaw, [sibling], canvas, true, 7);
  assert.equal(unsnapped.snappedY, false);
  assert.equal(unsnapped.snapDeltaY, 0);
  assert.equal(unsnapped.guides.length, 0);

  // When smart guides toggle is OFF -> never snaps even when 1px away
  const disabled = computeSnapAndGuides(nearRaw, [sibling], canvas, false, 7);
  assert.equal(disabled.snappedY, false);
  assert.equal(disabled.snapDeltaY, 0);
  assert.equal(disabled.guides.length, 0);
});

test('computeSnapAndGuides snaps horizontally to canvas center line', () => {
  const canvas = { left: 0, top: 0, width: 1000, height: 800 }; // centerX=500
  const raw = { left: 453, top: 120, width: 100, height: 36 }; // centerX=503 -> -3px to 500
  const res = computeSnapAndGuides(raw, [], canvas, true, 7);
  assert.equal(res.snappedX, true);
  assert.equal(res.snapDeltaX, -3);
  assert.equal(res.guides[0]?.label, 'Центр экрана');
});

test('computeResizedDimensions adjusts width/height and proportional font scale on corner drag', () => {
  const widthOnly = computeResizedDimensions('e', 120, 36, 1, 40, 20);
  assert.equal(widthOnly.width, 160);
  assert.equal(widthOnly.height, undefined);
  assert.equal(widthOnly.fontScale, 1);

  const cornerGrow = computeResizedDimensions('se', 100, 40, 1, 50, 20);
  assert.equal(cornerGrow.width, 150);
  assert.equal(cornerGrow.height, 60);
  assert.equal(cornerGrow.fontScale, 1.5);

  const minClamp = computeResizedDimensions('se', 40, 30, 1, -100, -100);
  assert.equal(minClamp.width, 28);
  assert.equal(minClamp.height, 20);
  assert.ok(minClamp.fontScale >= 0.65);
});

test('normalizeVisualLayoutByTab validates and preserves color-only transforms alongside move/resize', () => {
  const normalized = normalizeVisualLayoutByTab({
    today: {
      'tid:day-nav-1': { dx: 24.4, dy: -12.2, width: 180, fontScale: 1.2 },
      've:page-block-liveSummary': {
        dx: 0,
        dy: 0,
        backgroundColor: '#EFF6FF',
        textColor: '#1D4ED8',
      },
      emptyOne: { dx: 0, dy: 0 },
      badColorOnly: { dx: 0, dy: 0, backgroundColor: 'javascript:alert(1)' },
      badOne: 'nope',
    },
    invalidTab: 'bad',
  });

  assert.deepEqual(normalized, {
    today: {
      'tid:day-nav-1': { dx: 24, dy: -12, width: 180, fontScale: 1.2 },
      've:page-block-liveSummary': {
        dx: 0,
        dy: 0,
        backgroundColor: '#eff6ff',
        textColor: '#1d4ed8',
      },
    },
  });

  assert.equal(normalizeVisualHexColor('#AbC'), '#aabbcc');
  assert.equal(normalizeVisualHexColor('not-a-color'), undefined);
  assert.equal(
    normalizeVisualElementTransform({ dx: 0, dy: 0, textColor: '#fff' })?.textColor,
    '#ffffff'
  );
  assert.ok(INTERFACE_BLOCK_COLOR_SWATCHES.some((s) => s.hex === '#1d4ed8'));
  assert.ok(INTERFACE_BLOCK_COLOR_SWATCHES.some((s) => s.hex === '#2f3540'));
  assert.ok(INTERFACE_TEXT_COLOR_SWATCHES.some((s) => s.hex === '#0f172a'));
  assert.ok(INTERFACE_TEXT_COLOR_SWATCHES.some((s) => s.hex === '#ffffff'));
});
