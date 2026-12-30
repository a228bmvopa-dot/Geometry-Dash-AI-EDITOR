import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WEEK_SCHEDULE } from '../data/initialSchedule';
import { INITIAL_HOMEWORK_ITEMS } from '../data/initialTasks';
import type { HomeworkItem } from '../types/homework';
import { normalizeAndNumberLessons } from './scheduleLogic';
import {
  buildCurrentLessonWidgetData,
  buildPendingTasksWidgetData,
} from './widgetLogic';

test('buildCurrentLessonWidgetData reports active class, break/next class, and finished state', () => {
  const wedLessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.wed);

  // During 2 пара (ТехМаш 10:40 - 12:10) at 11:15
  const during = buildCurrentLessonWidgetData(
    wedLessons,
    new Date(2026, 11, 2, 11, 15, 0),
    'ТМ 425'
  );
  assert.equal(during.hasActiveClass, true);
  assert.equal(during.statusLabel, 'Идёт сейчас');
  assert.equal(during.headline, '2 пара · ТехМаш');
  assert.equal(during.roomLabel, 'каб. 407 Ф');
  assert.match(during.subline, /Далее: 3 пара · ИнЯзПД/);

  // During break before 3 пара at 12:25
  const onBreak = buildCurrentLessonWidgetData(
    wedLessons,
    new Date(2026, 11, 2, 12, 25, 0),
    'ТМ 425'
  );
  assert.equal(onBreak.hasActiveClass, false);
  assert.match(onBreak.statusLabel, /Перемена/);
  assert.equal(onBreak.headline, '3 пара · ИнЯзПД');

  // After classes at 18:00
  const after = buildCurrentLessonWidgetData(
    wedLessons,
    new Date(2026, 11, 2, 18, 0, 0),
    'ТМ 425'
  );
  assert.equal(after.statusLabel, 'Пары закончились');

  // Before 3rd lesson as student's first lesson of day with 30 min commute
  const thirdFirst = normalizeAndNumberLessons([
    { id: 't3', pairNumber: 3, startTime: '12:40', endTime: '14:10', subject: 'ИнЯзПД', rawRoom: '414 Ф' },
  ]);
  const widgetDep = buildCurrentLessonWidgetData(
    thirdFirst,
    new Date(2026, 11, 2, 11, 50, 0),
    'ТМ 425',
    30
  );
  assert.equal(widgetDep.statusLabel, 'К 3-й (первая)');
  assert.match(widgetDep.countdownText, /Выход через 20:00 \(в 12:10\) · Ф/);

  // Per-campus override for У-7А = 45 min
  const u7aFirst = normalizeAndNumberLessons([
    { id: 'u7a-1', pairNumber: 1, startTime: '09:00', endTime: '10:30', subject: 'Материал', rawRoom: '111 У-7А' },
  ]);
  const widgetCampus = buildCurrentLessonWidgetData(
    u7aFirst,
    new Date(2026, 11, 2, 8, 0, 0),
    'ТМ 425',
    { defaultMinutes: 20, byCampus: { 'У-7А': 45 } }
  );
  assert.match(widgetCampus.countdownText, /Выход через 15:00 \(в 08:15\) · У-7А/);
});

test('buildPendingTasksWidgetData lists only uncompleted tasks and splits ДЗ vs Долг vs Дела counts', () => {
  const customItems: HomeworkItem[] = [
    ...INITIAL_HOMEWORK_ITEMS,
    {
      id: 'hw-conspect-1',
      dueDate: '2026-12-03',
      subject: 'Тех маш',
      description: 'Выучить конспект к паре',
      status: 'В работе',
      category: 'homework',
      totalCount: 1,
      completedCount: 0,
      priority: 'Высокий',
      subtasks: [],
      updatedAt: '2026-12-02T08:00:00.000Z',
    },
    {
      id: 'act-trumpet-1',
      dueDate: '2026-12-04',
      subject: 'Академия',
      description: 'Занятие на трубе',
      status: 'В работе',
      category: 'activity',
      totalCount: 1,
      completedCount: 0,
      priority: 'Средний',
      subtasks: [],
      updatedAt: '2026-12-02T08:00:00.000Z',
    },
  ];

  const widget = buildPendingTasksWidgetData(customItems, '2026-12-02', new Date(2026, 11, 2, 10, 0, 0));
  assert.equal(widget.totalPendingItems, 9);
  assert.equal(widget.homeworkCount, 1);
  assert.equal(widget.debtCount, 7);
  assert.equal(widget.activityCount, 1);
  // Completed & Not required tasks must NOT appear in pending widget
  assert.equal(widget.items.some((i) => i.id === 'mdk-malyshkin'), false);
  assert.equal(widget.items.some((i) => i.id === 'english'), false);
  const hwEntry = widget.items.find((i) => i.id === 'hw-conspect-1');
  assert.ok(hwEntry);
  assert.equal(hwEntry.categoryLabel, 'ДЗ');
  assert.equal(hwEntry.progressLabel, 'в раб. 1/1');
  const actEntry = widget.items.find((i) => i.id === 'act-trumpet-1');
  assert.ok(actEntry);
  assert.equal(actEntry.categoryLabel, 'Дело');

  const splitItem: HomeworkItem = {
    id: 'split-test',
    dueDate: '2026-12-04',
    subject: 'Систем',
    description: '3 практические',
    status: 'В работе',
    category: 'debt',
    totalCount: 3,
    completedCount: 1,
    inProgressCount: 1,
    notDoneCount: 1,
    priority: 'Высокий',
    subtasks: [],
    updatedAt: '2026-12-02T08:00:00.000Z',
  };
  const splitWidget = buildPendingTasksWidgetData([splitItem], '2026-12-02', new Date(2026, 11, 2, 10, 0, 0));
  assert.equal(splitWidget.totalRemainingWorks, 2);
  assert.equal(splitWidget.items[0].progressLabel, 'в раб. 1 · не сдел. 1');
  assert.equal(splitWidget.items[0].isUrgent, true);
});
