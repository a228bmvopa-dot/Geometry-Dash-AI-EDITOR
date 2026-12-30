import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SIDEBAR_LAYOUT_CONFIG,
  isSidebarVisualElementKey,
  moveSidebarItem,
  normalizeSidebarLayoutConfig,
} from './sidebarLayoutLogic';

test('normalizeSidebarLayoutConfig merges defaults cleanly and drops moved/merged tabs', () => {
  const norm = normalizeSidebarLayoutConfig({
    sectionOrder: ['summary'],
    navOrder: ['settings', 'summary', 'today', 'todayTasks', 'lectures', 'unknown-tab'],
    hiddenSummary: ['absences', 'absences', 'bogus'],
  });
  assert.deepEqual(norm.sectionOrder, ['nav']);
  assert.deepEqual(norm.navOrder, ['summary', 'today', 'schedule', 'homework']);
  assert.deepEqual(norm.hiddenSummary, ['absences']);
});

test('moveSidebarItem swaps nav and summary items cleanly', () => {
  const up = moveSidebarItem(DEFAULT_SIDEBAR_LAYOUT_CONFIG.navOrder, 'schedule', 'up');
  assert.equal(up[0], 'schedule');
  assert.equal(up[1], 'today');

  const down = moveSidebarItem(
    DEFAULT_SIDEBAR_LAYOUT_CONFIG.summaryOrder,
    'todayLessons',
    'down'
  );
  assert.equal(down[0], 'absences');
  assert.equal(down[1], 'todayLessons');

  const movedSummaryTab = moveSidebarItem(
    DEFAULT_SIDEBAR_LAYOUT_CONFIG.navOrder,
    'summary',
    'up'
  );
  assert.equal(movedSummaryTab[movedSummaryTab.indexOf('homework') - 1], 'summary');
});

test('isSidebarVisualElementKey distinguishes sidebar visual keys from tab keys', () => {
  assert.equal(isSidebarVisualElementKey('tid:nav-tab-today'), true);
  assert.equal(isSidebarVisualElementKey('tid:summary-btn-absences'), true);
  assert.equal(isSidebarVisualElementKey('ve:sidebar-section-summary'), true);
  assert.equal(isSidebarVisualElementKey('ve:sidebar-summary-title'), true);
  assert.equal(isSidebarVisualElementKey('tid:lesson-card-1'), false);
});
