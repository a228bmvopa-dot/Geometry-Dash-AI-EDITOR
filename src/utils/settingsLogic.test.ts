import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WEEK_META, INITIAL_WEEK_SCHEDULE } from '../data/initialSchedule';
import {
  COMMUTE_PRESETS,
  DEFAULT_COMMUTE_MINUTES,
  DEFAULT_UI_SCALE,
  UI_SCALE_PRESETS,
  buildScheduleTree,
  clampCommuteMinutes,
  clampUiScale,
  clearSelectedLessonKeys,
  clearSelectedOverrides,
  clearSelectedWeekdays,
  countScheduleLessons,
  isDarkThemeMode,
  normalizeCampusCommuteMap,
  resolveCommuteMinutesForCampus,
  resolveEffectiveThemeMode,
} from './settingsLogic';

test('resolveEffectiveThemeMode maps auto, white, gray, and black modes accurately', () => {
  assert.equal(resolveEffectiveThemeMode('auto', false), 'white');
  assert.equal(resolveEffectiveThemeMode('auto', true), 'black');
  assert.equal(resolveEffectiveThemeMode('white', true), 'white');
  assert.equal(resolveEffectiveThemeMode('gray', false), 'gray');
  assert.equal(resolveEffectiveThemeMode('black', false), 'black');

  assert.equal(isDarkThemeMode('white'), false);
  assert.equal(isDarkThemeMode('gray'), true);
  assert.equal(isDarkThemeMode('black'), true);
});

test('clearSelectedWeekdays clears a single day without affecting other days', () => {
  const beforeCount = countScheduleLessons(INITIAL_WEEK_SCHEDULE);
  const monCount = INITIAL_WEEK_SCHEDULE.mon.length;
  assert.ok(monCount > 0);

  const afterMon = clearSelectedWeekdays(INITIAL_WEEK_SCHEDULE, ['mon']);
  assert.equal(afterMon.mon.length, 0);
  assert.equal(afterMon.tue.length, INITIAL_WEEK_SCHEDULE.tue.length);
  assert.equal(countScheduleLessons(afterMon), beforeCount - monCount);
});

test('clearSelectedWeekdays clears the entire week when all days are selected', () => {
  const cleared = clearSelectedWeekdays(INITIAL_WEEK_SCHEDULE, [
    'mon',
    'tue',
    'wed',
    'thu',
    'fri',
    'sat',
    'sun',
  ]);
  assert.equal(countScheduleLessons(cleared), 0);
});

test('clearSelectedOverrides removes selected override dates while preserving others', () => {
  const overrides = {
    '2026-12-01': { date: '2026-12-01', label: 'Замена 1', lessons: [] },
    '2026-12-02': { date: '2026-12-02', label: 'Замена 2', lessons: [] },
  };
  const next = clearSelectedOverrides(overrides, ['2026-12-01']);
  assert.equal('2026-12-01' in next, false);
  assert.equal('2026-12-02' in next, true);
});

test('buildScheduleTree groups schedule by Month -> Week (with upload date) -> Day -> Lessons and deletes individual lessons', () => {
  const tree = buildScheduleTree(INITIAL_WEEK_SCHEDULE, INITIAL_WEEK_META, {});
  assert.equal(tree.length, 1);
  assert.equal(tree[0].monthTitle, 'Ноябрь 2026');
  assert.equal(tree[0].weeks.length, 1);
  assert.equal(tree[0].weeks[0].uploadedAtLabel, '30.11.2026');
  assert.equal(tree[0].weeks[0].days.length, 5); // mon..fri for ТМ 425
  assert.equal(tree[0].lessonKeys.length, 18);

  // Delete single lesson from Monday
  const singleKey = tree[0].weeks[0].days[0].lessonKeys[0];
  const afterSingle = clearSelectedLessonKeys(INITIAL_WEEK_SCHEDULE, {}, [singleKey]);
  assert.equal(afterSingle.weekSchedule.mon.length, INITIAL_WEEK_SCHEDULE.mon.length - 1);
  assert.equal(afterSingle.weekSchedule.tue.length, INITIAL_WEEK_SCHEDULE.tue.length);

  // Delete entire month
  const afterMonth = clearSelectedLessonKeys(INITIAL_WEEK_SCHEDULE, {}, tree[0].lessonKeys);
  assert.equal(countScheduleLessons(afterMonth.weekSchedule), 0);
});

test('clampUiScale snaps to 5% steps within [80, 140] and provides presets', () => {
  assert.equal(clampUiScale(100), DEFAULT_UI_SCALE);
  assert.equal(clampUiScale(50), 80);
  assert.equal(clampUiScale(200), 140);
  assert.equal(clampUiScale(112), 110);
  assert.equal(clampUiScale(Number.NaN), 100);
  assert.ok(UI_SCALE_PRESETS.includes(100));
  assert.ok(UI_SCALE_PRESETS.includes(120));
});

test('clampCommuteMinutes clamps commute travel minutes within [0, 180]', () => {
  assert.equal(clampCommuteMinutes(0), 0);
  assert.equal(clampCommuteMinutes(-15), 0);
  assert.equal(clampCommuteMinutes(45), 45);
  assert.equal(clampCommuteMinutes(250), 180);
  assert.equal(clampCommuteMinutes(Number.NaN), DEFAULT_COMMUTE_MINUTES);
  assert.ok(COMMUTE_PRESETS.includes(30));
});

test('normalizeCampusCommuteMap and resolveCommuteMinutesForCampus resolve overrides, fallback, and remote zero', () => {
  const normalized = normalizeCampusCommuteMap({
    'У-7А': 50,
    Ф: -10,
    'У-11': 250,
    ' ': 20,
    bad: '45',
  });
  assert.deepEqual(normalized, {
    'У-7А': 50,
    Ф: 0,
    'У-11': 180,
  });

  const byCampus = { 'У-7А': 45, Ф: 20 };
  assert.equal(resolveCommuteMinutesForCampus('У-7А', 30, byCampus), 45);
  assert.equal(resolveCommuteMinutesForCampus('Ф', 30, byCampus), 20);
  assert.equal(resolveCommuteMinutesForCampus('У-11', 30, byCampus), 30); // fallback
  assert.equal(resolveCommuteMinutesForCampus(null, 30, byCampus), 30);
  assert.equal(resolveCommuteMinutesForCampus('Д', 30, { ...byCampus, Д: 40 }), 0); // remote always 0
});
