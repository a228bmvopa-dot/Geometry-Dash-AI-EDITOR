import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_HOMEWORK_ITEMS } from '../data/initialTasks';
import { INITIAL_WEEK_META, INITIAL_WEEK_SCHEDULE } from '../data/initialSchedule';
import { DEFAULT_INSTITUTION_PROFILE } from './institutionLogic';
import { normalizeAndNumberLessons } from './scheduleLogic';
import {
  buildExportBundle,
  buildExportCsvText,
  buildReadableExportText,
  parseImportBundleText,
} from './exportLogic';

test('readable export supports single task, all homework, schedule only, and full shareable bundle', () => {
  const singleItem = INITIAL_HOMEWORK_ITEMS[0];
  const singleText = buildReadableExportText({
    scope: 'single_or_selected',
    selectedTaskIds: [singleItem.id],
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
  });

  assert.match(singleText, /ВЫБРАННЫЕ ЗАДАНИЯ \/ ЗАДОЛЖЕННОСТИ \(1\)/);
  assert.match(singleText, new RegExp(singleItem.subject));
  assert.doesNotMatch(singleText, /РАСПИСАНИЕ ЗАНЯТИЙ/);

  const everythingBundle = buildExportBundle({
    scope: 'everything',
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
  });

  assert.equal(everythingBundle.format, 'dnevnik-dz-share-v2');
  assert.ok(everythingBundle.readableText.includes('РАСПИСАНИЕ ЗАНЯТИЙ'));
  assert.ok(everythingBundle.readableText.includes(singleItem.subject));
  assert.equal(
    everythingBundle.payload.homeworkItems?.length,
    INITIAL_HOMEWORK_ITEMS.length
  );

  // Round-trip import test
  const imported = parseImportBundleText(JSON.stringify(everythingBundle));
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.homeworkItems?.length, INITIAL_HOMEWORK_ITEMS.length);
    assert.equal(imported.groupName, 'ТМ 425');
    assert.ok(imported.weekSchedule?.mon.length);
  }

  const csv = buildExportCsvText({
    scope: 'single_or_selected',
    selectedTaskIds: [singleItem.id],
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
  });
  assert.ok(csv.includes(singleItem.subject));
});

test('granular export supports day_schedule, single_lesson, tab_snapshot, and block_snapshot', () => {
  const monLessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);
  const firstLesson = monLessons[0];

  const dayText = buildReadableExportText({
    scope: 'day_schedule',
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
    dayContext: {
      title: 'Понедельник',
      weekdayLabel: 'Понедельник',
      lessons: monLessons,
    },
  });
  assert.ok(dayText.includes('РАСПИСАНИЕ ДНЯ: ПОНЕДЕЛЬНИК'));
  assert.ok(dayText.includes(firstLesson.subject));

  const lessonText = buildReadableExportText({
    scope: 'single_lesson',
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
    lessonContext: {
      title: `${firstLesson.lessonNumber} пара · ${firstLesson.subject}`,
      weekdayLabel: 'Понедельник',
      lesson: firstLesson,
    },
  });
  assert.ok(lessonText.includes('ОТДЕЛЬНОЕ ЗАНЯТИЕ'));
  assert.ok(lessonText.includes(firstLesson.subject));

  const tabText = buildReadableExportText({
    scope: 'tab_snapshot',
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
    tabContext: {
      tabId: 'todayTasks',
      tabLabel: 'Задания на сегодня',
      todayIso: '2026-12-04',
      selectedDate: '2026-12-04',
    },
  });
  assert.ok(tabText.includes('ВКЛАДКА: «Задания на сегодня»'));

  const blockText = buildReadableExportText({
    scope: 'block_snapshot',
    homeworkItems: INITIAL_HOMEWORK_ITEMS,
    weekSchedule: INITIAL_WEEK_SCHEDULE,
    weekMeta: INITIAL_WEEK_META,
    overrides: {},
    groupName: 'ТМ 425',
    institutionProfile: DEFAULT_INSTITUTION_PROFILE,
    blockContext: {
      tabId: 'todayTasks',
      tabLabel: 'Задания на сегодня',
      blockId: 'dueTodayList',
      blockLabel: 'Срочные и со сроком на сегодня',
      taskIds: [INITIAL_HOMEWORK_ITEMS[0].id],
    },
  });
  assert.ok(blockText.includes('БЛОК: «Срочные и со сроком на сегодня»'));
  assert.ok(blockText.includes(INITIAL_HOMEWORK_ITEMS[0].subject));
});
