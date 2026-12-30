import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WEEK_SCHEDULE } from '../data/initialSchedule';
import { normalizeAndNumberLessons } from './scheduleLogic';
import {
  buildLessonNotificationPayload,
  buildUpcomingLessonAlarms,
  findLessonStartNotification,
  makeSampleLessonNotification,
  normalizeNotificationSettings,
} from './notificationLogic';

test('findLessonStartNotification fires strictly at lesson start, never 5 min early or 5 min late', () => {
  // Monday: 1st student lesson is slot 2 пара (Основ, 10:40–12:10, 205 У-11)
  const monLessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);

  // 5 minutes BEFORE start (10:35:00) -> must NOT fire
  assert.equal(
    findLessonStartNotification(
      monLessons,
      '2026-11-30',
      new Date(2026, 10, 30, 10, 35, 0),
      { enabled: true },
      new Set()
    ),
    null
  );

  // 1 second BEFORE start (10:39:59) -> must NOT fire
  assert.equal(
    findLessonStartNotification(
      monLessons,
      '2026-11-30',
      new Date(2026, 10, 30, 10, 39, 59),
      { enabled: true },
      new Set()
    ),
    null
  );

  // Exact start (10:40:00) -> fires!
  const atStart = findLessonStartNotification(
    monLessons,
    '2026-11-30',
    new Date(2026, 10, 30, 10, 40, 0),
    { enabled: true },
    new Set()
  );
  assert.ok(atStart);
  assert.equal(atStart.lesson.lessonNumber, 2);
  assert.equal(atStart.lesson.studentOrder, 1);

  // Compact overlay has 4 essentials: (1) student order, (2) subject, (3) campus, (4) room
  assert.equal(atStart.payload.overlayTitle, '1. Основ');
  assert.equal(atStart.payload.overlayBody, 'У-11 · каб. 205');
  assert.equal(atStart.payload.webTitle, '1. Основ · У-11 · каб. 205');

  // Expanded view shows college pair slot, student ordinal, subject, campus, room, start & end time
  assert.equal(atStart.payload.fullTitle, 'Пара 2 (для меня 1-я) · Основ');
  assert.match(atStart.payload.fullBody, /Прогонная \(У-11\) · каб\. 205/);
  assert.match(atStart.payload.fullBody, /10:40–12:10/);
  assert.match(atStart.payload.fullBody, /до конца 90 минут/);

  // Dedupe: already sent -> null
  assert.equal(
    findLessonStartNotification(
      monLessons,
      '2026-11-30',
      new Date(2026, 10, 30, 10, 40, 15),
      { enabled: true },
      new Set([atStart.dedupeKey])
    ),
    null
  );

  // 5 minutes AFTER start (10:45:00) -> must NOT fire
  assert.equal(
    findLessonStartNotification(
      monLessons,
      '2026-11-30',
      new Date(2026, 10, 30, 10, 45, 0),
      { enabled: true },
      new Set()
    ),
    null
  );

  // 1 minute AFTER start (10:41:00) -> must NOT fire
  assert.equal(
    findLessonStartNotification(
      monLessons,
      '2026-11-30',
      new Date(2026, 10, 30, 10, 41, 0),
      { enabled: true },
      new Set()
    ),
    null
  );

  // Disabled -> never fires
  assert.equal(
    findLessonStartNotification(
      monLessons,
      '2026-11-30',
      new Date(2026, 10, 30, 10, 40, 0),
      { enabled: false },
      new Set()
    ),
    null
  );
});

test('remote lesson formats compact overlay without duplicate room and schedules upcoming alarms', () => {
  const remoteLessons = normalizeAndNumberLessons([
    { id: 'rem', pairNumber: 3, startTime: '12:40', endTime: '14:10', subject: 'ИнЯз', rawRoom: 'Д' },
  ]);
  const payload = buildLessonNotificationPayload(remoteLessons[0], 0);
  assert.equal(payload.overlayTitle, '1. ИнЯз');
  assert.equal(payload.overlayBody, 'Дистанционно (Д)');
  assert.match(payload.fullTitle, /Пара 3 \(для меня 1-я\) · ИнЯз/);
  assert.match(payload.fullBody, /12:40–14:10/);

  const normDefault = normalizeNotificationSettings(null);
  assert.equal(normDefault.enabled, true);
  assert.equal(normDefault.overlayShowStudentOrder, true);
  const normDisabled = normalizeNotificationSettings({ enabled: false });
  assert.equal(normDisabled.enabled, false);
  const customOverlay = buildLessonNotificationPayload(
    remoteLessons[0],
    0,
    { ...normDefault, fullShowTeacher: true, customTitlePrefix: 'Гимназия' },
    'урок'
  );
  assert.match(customOverlay.overlayTitle, /^Гимназия · 1\. ИнЯз$/);
  assert.match(customOverlay.fullTitle, /Урок 3 \(для меня 1-й\)/);

  const sample = makeSampleLessonNotification(normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.thu));
  assert.equal(sample.overlayTitle, '1. ИнжГр');
  assert.equal(sample.overlayBody, 'Ф · каб. 302 / 407');

  const alarms = buildUpcomingLessonAlarms(
    '2026-12-03',
    INITIAL_WEEK_SCHEDULE,
    {},
    new Date(2026, 11, 3, 12, 0, 0),
    { enabled: true },
    1
  );
  assert.ok(alarms.length >= 3);
  assert.equal(alarms[0].startTime, '12:40');
  assert.equal(alarms[0].overlayTitle, '1. ИнжГр');
});
