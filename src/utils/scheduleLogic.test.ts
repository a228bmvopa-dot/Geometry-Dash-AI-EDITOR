import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_HOMEWORK_ITEMS } from '../data/initialTasks';
import { INITIAL_WEEK_SCHEDULE } from '../data/initialSchedule';
import {
  applyDayCampusOverride,
  applyLessonCampusOverride,
  applyOverrideToBaseDay,
  buildDaySlotTimeline,
  formatCountdown,
  formatRoomDisplay,
  getBreakCountdownInfo,
  getDayCampusSummary,
  getEffectiveDaySchedule,
  getLessonDebtSummary,
  getLiveScheduleStatus,
  getSlidingDateSelectorModel,
  matchHomeworkForSubject,
  normalizeAndNumberLessons,
  normalizeBuildingTag,
  parseCampusAndRoom,
} from './scheduleLogic';

test('campus detection & formatRoomDisplay: omits redundant Корпус when room already includes Ф, У-7А, У-11, У-7М, or Д', () => {
  assert.equal(parseCampusAndRoom('ф204').campus, 'ФБФО');
  assert.equal(parseCampusAndRoom('фбфо').campus, 'ФБФО');
  assert.equal(parseCampusAndRoom('407 фбфо').campus, 'ФБФО');
  assert.equal(parseCampusAndRoom('407 Ф').campus, 'ФБФО');
  assert.equal(parseCampusAndRoom('СЗ Ф').campus, 'ФБФО');
  assert.equal(parseCampusAndRoom('412 Ф / 407 Ф').campus, 'ФБФО');

  assert.equal(parseCampusAndRoom('213 У-7А').campus, 'Прогонная (У-7А)');
  assert.equal(parseCampusAndRoom('206 У-11').campus, 'Прогонная (У-11)');
  assert.equal(parseCampusAndRoom('205 У-7М').campus, 'Прогонная (У-7М)');
  assert.equal(parseCampusAndRoom('Д').campus, 'Дистанционно');

  const [l1, l2, l3] = normalizeAndNumberLessons([
    { id: '1', startTime: '08:30', endTime: '10:00', subject: 'ТехМаш', rawRoom: '407 Ф' },
    { id: '2', startTime: '10:10', endTime: '11:40', subject: 'МДК.06.02', rawRoom: '213 У-7А' },
    { id: '3', startTime: '12:10', endTime: '13:40', subject: 'Систе', rawRoom: 'Д' },
  ]);
  assert.equal(formatRoomDisplay(l1), 'каб. 407 Ф');
  assert.equal(formatRoomDisplay(l2, 'Кабинет:'), 'Кабинет: 213 У-7А');
  assert.equal(formatRoomDisplay(l3), 'Дистанционно');
});

test('lessons are sorted by start time and numbered sequentially', () => {
  const numbered = normalizeAndNumberLessons([
    { id: 'b', startTime: '12:10', endTime: '13:40', subject: 'Основ', rawRoom: '205 У-11' },
    { id: 'a', startTime: '10:10', endTime: '11:40', subject: 'МДК.06.02', rawRoom: '213 У-7А' },
  ]);
  assert.equal(numbered[0].subject, 'МДК.06.02');
  assert.equal(numbered[0].lessonNumber, 1);
  assert.equal(numbered[1].subject, 'Основ');
  assert.equal(numbered[1].lessonNumber, 2);
});

test('live schedule status highlights <= 10 min before start, tracks break, and <= 5 min before end', () => {
  const lessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);

  // 10:32 -> inside the 10-min break (10:30-10:40) before 2 пара -> before_soon + isOnBreak=true
  const beforeSoon = new Date(2026, 10, 30, 10, 32, 15);
  const res1 = getLiveScheduleStatus(lessons, beforeSoon);
  assert.equal(res1.state, 'before_soon');
  assert.equal(res1.isHighlighted, true);
  assert.equal(res1.isOnBreak, true);
  assert.equal(res1.breakDurationMinutes, 10);
  assert.equal(res1.nextLesson?.subject, 'Основ');
  assert.equal(res1.nextLesson?.lessonNumber, 2);
  assert.equal(res1.endOfClassesTime, '17:50');
  assert.equal(formatCountdown(res1.countdownSeconds!), '07:45');

  // 10:15 -> during empty 1 пара, before 10:30 break -> isOnBreak=false
  const duringEmptyFirst = new Date(2026, 10, 30, 10, 15, 0);
  const resEmpty = getLiveScheduleStatus(lessons, duringEmptyFirst);
  assert.equal(resEmpty.isOnBreak, false);
  assert.equal(resEmpty.nextLesson?.lessonNumber, 2);

  // 12:06:30 -> 3:30 before 12:10 end -> during_ending_soon + highlighted
  const endingSoon = new Date(2026, 10, 30, 12, 6, 30);
  const res2 = getLiveScheduleStatus(lessons, endingSoon);
  assert.equal(res2.state, 'during_ending_soon');
  assert.equal(res2.isHighlighted, true);
  assert.equal(res2.currentLesson?.subject, 'Основ');
  assert.equal(res2.nextLesson?.subject, 'МДК.06.02');
  assert.equal(formatCountdown(res2.countdownSeconds!), '03:30');

  // 12:25 -> during 30-minute break (12:10 - 12:40) before 3rd slot (МДК.06.02 at 12:40)
  const onBreak = new Date(2026, 10, 30, 12, 25, 0);
  const res3 = getLiveScheduleStatus(lessons, onBreak);
  assert.equal(res3.isOnBreak, true);
  assert.equal(res3.breakDurationMinutes, 30);
  assert.equal(res3.nextLesson?.subject, 'МДК.06.02');
  assert.equal(res3.nextLesson?.startTime, '12:40');
});

test('break countdown info accounts for 30-min break before 12:40 and turns red when < 5 minutes remain', () => {
  const lessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);
  const prev = lessons[0]; // 10:40 - 12:10
  const next = lessons[1]; // 12:40 - 14:10

  // 12:25 -> 15 min left in 30-min break -> not red
  const midBreak = getBreakCountdownInfo(prev, next, new Date(2026, 10, 30, 12, 25, 0), true);
  assert.equal(midBreak.durationMinutes, 30);
  assert.equal(midBreak.isActiveCountdown, true);
  assert.equal(midBreak.isRedWarning, false);

  // 12:36:30 -> 3:30 left before 12:40 start -> RED warning!
  const lateBreak = getBreakCountdownInfo(prev, next, new Date(2026, 10, 30, 12, 36, 30), true);
  assert.equal(lateBreak.isActiveCountdown, true);
  assert.equal(lateBreak.isRedWarning, true);
  assert.equal(formatCountdown(lateBreak.remainingSeconds!), '03:30');
});

test('Monday preserves 2 пара for Основ even without 1 пара and buildDaySlotTimeline inserts 1 пара (Пары нет) and windows', () => {
  const monLessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);
  assert.equal(monLessons[0].lessonNumber, 2);
  assert.equal(monLessons[0].subject, 'Основ');

  const monTimeline = buildDaySlotTimeline(monLessons);
  assert.equal(monTimeline.length, 5);
  assert.equal(monTimeline[0].pairNumber, 1);
  assert.equal(monTimeline[0].lesson, null);
  assert.equal(monTimeline[0].startTime, '09:00');
  assert.equal(monTimeline[0].endTime, '10:30');
  assert.equal(monTimeline[1].pairNumber, 2);
  assert.equal(monTimeline[1].lesson?.subject, 'Основ');

  // Gap ("окно") in the middle: 1 пара + 3 пара -> 2 пара slot is inserted as empty
  const gapped = normalizeAndNumberLessons([
    { id: 's1', pairNumber: 1, startTime: '09:00', endTime: '10:30', subject: 'ТехМаш', rawRoom: '407 Ф' },
    { id: 's3', pairNumber: 3, startTime: '12:40', endTime: '14:10', subject: 'ИнЯзПД', rawRoom: '414 Ф' },
  ]);
  const gappedTimeline = buildDaySlotTimeline(gapped);
  assert.equal(gappedTimeline.length, 3);
  assert.equal(gappedTimeline[1].pairNumber, 2);
  assert.equal(gappedTimeline[1].lesson, null);
  assert.equal(gappedTimeline[1].startTime, '10:40');
  assert.equal(gappedTimeline[1].endTime, '12:10');
});

test('day override replaces base weekday schedule and merges bell-times-only changes', () => {
  const merged = applyOverrideToBaseDay(
    INITIAL_WEEK_SCHEDULE.tue,
    [
      { startTime: '09:00', endTime: '10:00', subject: '', rawRoom: '' },
      { startTime: '10:10', endTime: '11:10', subject: '', rawRoom: '' },
    ],
    true
  );
  assert.equal(merged[0].subject, 'Материал');
  assert.equal(merged[0].endTime, '10:00');
  assert.equal(merged[1].subject, 'Систе');

  const effective = getEffectiveDaySchedule('2026-12-01', INITIAL_WEEK_SCHEDULE, {
    '2026-12-01': { date: '2026-12-01', label: 'Сокращённые пары', lessons: merged },
  });
  assert.equal(effective.override?.label, 'Сокращённые пары');
  assert.equal(effective.lessons[0].endTime, '10:00');
});

test('matchHomeworkForSubject and getLessonDebtSummary show full debt counts', () => {
  const matHw = matchHomeworkForSubject('Материал', INITIAL_HOMEWORK_ITEMS);
  assert.equal(matHw.length, 2);
  const matSummary = getLessonDebtSummary(matHw);
  assert.equal(matSummary.taskCount, 2);
  assert.equal(matSummary.remainingWorksCount, 7);

  const osnovHw = matchHomeworkForSubject('Основ', INITIAL_HOMEWORK_ITEMS);
  assert.equal(osnovHw.length, 1);
  const osnovSummary = getLessonDebtSummary(osnovHw);
  assert.equal(osnovSummary.taskCount, 1);
  assert.equal(osnovSummary.remainingWorksCount, 2);

  assert.equal(matchHomeworkForSubject('ТехМаш', INITIAL_HOMEWORK_ITEMS)[0].id, 'tech-mash-3');
  assert.equal(matchHomeworkForSubject('ФизКульт', INITIAL_HOMEWORK_ITEMS)[0].id, 'pe-presentations');
  assert.equal(matchHomeworkForSubject('ИнжГр', INITIAL_HOMEWORK_ITEMS)[0].id, 'eng-graphics');
  assert.equal(matchHomeworkForSubject('ОхрТр', INITIAL_HOMEWORK_ITEMS)[0].id, 'oh-tr');
  assert.equal(matchHomeworkForSubject('ИнЯзПД', INITIAL_HOMEWORK_ITEMS)[0].id, 'english');
});

test('getSlidingDateSelectorModel shifts day window with date-only labels beyond Yesterday/Today/Tomorrow', () => {
  const today = '2026-12-01';

  // At today: Вчера, Сегодня (active), Завтра, no arrow
  const atToday = getSlidingDateSelectorModel('2026-12-01', today);
  assert.deepEqual(
    atToday.options.map((o) => o.label),
    ['Вчера (30.11)', 'Сегодня (01.12)', 'Завтра (02.12)']
  );
  assert.equal(atToday.options[1].isActive, true);
  assert.equal(atToday.returnToTodayDirection, null);

  // At yesterday (-1): date-only 29.11, Вчера (active), Сегодня, no arrow yet
  const atYesterday = getSlidingDateSelectorModel('2026-11-30', today);
  assert.deepEqual(
    atYesterday.options.map((o) => o.label),
    ['29.11', 'Вчера (30.11)', 'Сегодня (01.12)']
  );
  assert.equal(atYesterday.returnToTodayDirection, null);

  // At -2: 28.11, 29.11, Вчера (30.11) -> arrow on RIGHT
  const atDayBeforeYesterday = getSlidingDateSelectorModel('2026-11-29', today);
  assert.deepEqual(
    atDayBeforeYesterday.options.map((o) => o.label),
    ['28.11', '29.11', 'Вчера (30.11)']
  );
  assert.equal(atDayBeforeYesterday.returnToTodayDirection, 'right');

  // At tomorrow (+1): Сегодня, Завтра (active), date-only 03.12, no arrow yet
  const atTomorrow = getSlidingDateSelectorModel('2026-12-02', today);
  assert.deepEqual(
    atTomorrow.options.map((o) => o.label),
    ['Сегодня (01.12)', 'Завтра (02.12)', '03.12']
  );
  assert.equal(atTomorrow.returnToTodayDirection, null);

  // At +2: Завтра (02.12), 03.12, 04.12 -> arrow on LEFT
  const atDayAfterTomorrow = getSlidingDateSelectorModel('2026-12-03', today);
  assert.deepEqual(
    atDayAfterTomorrow.options.map((o) => o.label),
    ['Завтра (02.12)', '03.12', '04.12']
  );
  assert.equal(atDayAfterTomorrow.returnToTodayDirection, 'left');
});

test('getEffectiveDaySchedule does not leak previous week lessons into 07.12 outside weekMeta unless overridden', () => {
  const weekMeta = { weekStart: '2026-11-30', weekEnd: '2026-12-06', uploadedAt: '2026-11-30' };

  const monInWeek = getEffectiveDaySchedule('2026-11-30', INITIAL_WEEK_SCHEDULE, {}, weekMeta);
  assert.equal(monInWeek.isOutOfWeekRange, false);
  assert.ok(monInWeek.lessons.length > 0);

  const nextMonNoSchedule = getEffectiveDaySchedule('2026-12-07', INITIAL_WEEK_SCHEDULE, {}, weekMeta);
  assert.equal(nextMonNoSchedule.isOutOfWeekRange, true);
  assert.equal(nextMonNoSchedule.lessons.length, 0);

  const nextMonWithOverride = getEffectiveDaySchedule(
    '2026-12-07',
    INITIAL_WEEK_SCHEDULE,
    {
      '2026-12-07': {
        date: '2026-12-07',
        label: 'Новое расписание',
        lessons: [
          {
            id: 'ov-1',
            pairNumber: 1,
            startTime: '09:00',
            endTime: '10:30',
            subject: 'Математика',
            rawRoom: '101 Ф',
          },
        ],
      },
    },
    weekMeta
  );
  assert.equal(nextMonWithOverride.isOutOfWeekRange, false);
  assert.equal(nextMonWithOverride.lessons.length, 1);
  assert.equal(nextMonWithOverride.lessons[0].subject, 'Математика');
});

test('normalizeBuildingTag and applyDayCampusOverride update lesson rooms to фбфо or у7а cleanly', () => {
  assert.equal(normalizeBuildingTag('фбфо'), 'Ф');
  assert.equal(normalizeBuildingTag('у7а'), 'У-7А');
  assert.equal(normalizeBuildingTag('у11'), 'У-11');
  assert.equal(normalizeBuildingTag('  '), null);

  const switchedToFbfo = applyDayCampusOverride(INITIAL_WEEK_SCHEDULE.tue, 'фбфо');
  assert.equal(switchedToFbfo[0].rawRoom, '111 Ф');
  assert.equal(parseCampusAndRoom(switchedToFbfo[0].rawRoom).campus, 'ФБФО');
  assert.equal(switchedToFbfo[1].rawRoom, '211 Ф');

  const switchedBackToU7a = applyDayCampusOverride(switchedToFbfo, 'у7а');
  assert.equal(switchedBackToU7a[0].rawRoom, '111 У-7А');
  assert.equal(parseCampusAndRoom(switchedBackToU7a[0].rawRoom).campus, 'Прогонная (У-7А)');

  const emptyRoomToFbfo = applyDayCampusOverride(
    [{ id: 'x', startTime: '09:00', endTime: '10:30', subject: 'Тест', rawRoom: '—' }],
    'фбфо'
  );
  assert.equal(emptyRoomToFbfo[0].rawRoom, 'ФБФО');
  assert.equal(parseCampusAndRoom(emptyRoomToFbfo[0].rawRoom).campus, 'ФБФО');
});

test('getLiveScheduleStatus subtracts commuteMinutes only before student first non-remote lesson (including e.g. 3 пара)', () => {
  // Day starting at 3 пара (12:40) + 4 пара (14:30)
  const lateStartLessons = normalizeAndNumberLessons([
    { id: 'l3', pairNumber: 3, startTime: '12:40', endTime: '14:10', subject: 'ИнЯзПД', rawRoom: '414 Ф' },
    { id: 'l4', pairNumber: 4, startTime: '14:30', endTime: '16:00', subject: 'ФизКульт', rawRoom: 'СЗ Ф' },
  ]);

  // 40 min commute -> leave at 12:00. At 11:25 -> 35 min before departure
  const normalWait = getLiveScheduleStatus(lateStartLessons, new Date(2026, 11, 2, 11, 25, 0), 40);
  assert.equal(normalWait.isFirstLessonOfDay, true);
  assert.equal(normalWait.nextLesson?.lessonNumber, 3);
  assert.equal(normalWait.commuteMinutesApplied, 40);
  assert.equal(normalWait.leaveByTime, '12:00');
  assert.equal(normalWait.departureCountdownSeconds, 35 * 60);
  assert.equal(normalWait.departureUrgency, 'normal');
  assert.equal(normalWait.isHighlighted, false);

  // At 11:57 -> 3 min before leaving -> urgent highlight
  const urgentLeave = getLiveScheduleStatus(lateStartLessons, new Date(2026, 11, 2, 11, 57, 0), 40);
  assert.equal(urgentLeave.departureUrgency, 'urgent');
  assert.equal(urgentLeave.isHighlighted, true);
  assert.equal(formatCountdown(urgentLeave.departureCountdownSeconds!), '03:00');

  // At 12:15 -> departure time passed, 25 min until 3 пара -> overdue highlight
  const overdueLeave = getLiveScheduleStatus(lateStartLessons, new Date(2026, 11, 2, 12, 15, 0), 40);
  assert.equal(overdueLeave.departureUrgency, 'overdue');
  assert.equal(overdueLeave.isHighlighted, true);
  assert.ok((overdueLeave.departureCountdownSeconds ?? 0) < 0);
  assert.equal(formatCountdown(overdueLeave.countdownSeconds!), '25:00');

  // During break between 3 пара and 4 пара (14:20) -> student already on campus -> commute NOT applied!
  const breakBetween = getLiveScheduleStatus(lateStartLessons, new Date(2026, 11, 2, 14, 20, 0), 40);
  assert.equal(breakBetween.isFirstLessonOfDay, false);
  assert.equal(breakBetween.commuteMinutesApplied, 0);
  assert.equal(breakBetween.leaveByTime, null);
  assert.equal(breakBetween.departureUrgency, 'none');

  // Remote first lesson ("Д") -> commute NOT subtracted
  const remoteLessons = normalizeAndNumberLessons([
    { id: 'rem1', pairNumber: 1, startTime: '09:00', endTime: '10:30', subject: 'Онлайн', rawRoom: 'Д' },
  ]);
  const remoteRes = getLiveScheduleStatus(remoteLessons, new Date(2026, 11, 2, 8, 15, 0), 45);
  assert.equal(remoteRes.commuteMinutesApplied, 0);
  assert.equal(remoteRes.leaveByTime, null);
});

test('applyLessonCampusOverride updates single lesson and getDayCampusSummary detects single or mixed campuses', () => {
  const monNormalized = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);
  const monSummary = getDayCampusSummary(monNormalized);
  assert.deepEqual(monSummary.codes, ['У-11', 'У-7А']);
  assert.equal(monSummary.primaryCode, 'У-11');
  assert.equal(monSummary.label, 'У-11, У-7А');

  const firstId = monNormalized[0].id;
  const singleChanged = normalizeAndNumberLessons(
    applyLessonCampusOverride(INITIAL_WEEK_SCHEDULE.mon, firstId, 'фбфо')
  );
  assert.equal(singleChanged[0].buildingCode, 'Ф');
  assert.equal(singleChanged[0].rawRoom, '205 Ф');
  assert.equal(singleChanged[1].buildingCode, 'У-7А'); // unchanged
});

test('getLiveScheduleStatus applies per-campus travel time from CommuteConfig', () => {
  const commuteConfig = {
    defaultMinutes: 30,
    byCampus: {
      Ф: 20,
      'У-7А': 45,
    },
  };

  // First lesson in У-7А at 09:00 -> uses 45 min -> leaveBy 08:15
  const u7aDay = normalizeAndNumberLessons([
    { id: 'u1', pairNumber: 1, startTime: '09:00', endTime: '10:30', subject: 'Материал', rawRoom: '111 У-7А' },
  ]);
  const resU7a = getLiveScheduleStatus(u7aDay, new Date(2026, 11, 2, 8, 0, 0), commuteConfig);
  assert.equal(resU7a.commuteMinutesApplied, 45);
  assert.equal(resU7a.appliedCampusCode, 'У-7А');
  assert.equal(resU7a.leaveByTime, '08:15');
  assert.equal(resU7a.departureUrgency, 'soon'); // 15 min left

  // Switch same lesson to Ф -> uses 20 min -> leaveBy 08:40
  const fbfoDay = normalizeAndNumberLessons(applyDayCampusOverride(u7aDay, 'Ф'));
  const resFbfo = getLiveScheduleStatus(fbfoDay, new Date(2026, 11, 2, 8, 0, 0), commuteConfig);
  assert.equal(resFbfo.commuteMinutesApplied, 20);
  assert.equal(resFbfo.appliedCampusCode, 'Ф');
  assert.equal(resFbfo.leaveByTime, '08:40');
  assert.equal(resFbfo.departureUrgency, 'normal');

  // Switch to Д -> 0 min commute even if defaultMinutes = 30
  const remoteDay = normalizeAndNumberLessons(applyDayCampusOverride(u7aDay, 'Д'));
  const resRemote = getLiveScheduleStatus(remoteDay, new Date(2026, 11, 2, 8, 0, 0), commuteConfig);
  assert.equal(resRemote.commuteMinutesApplied, 0);
  assert.equal(resRemote.appliedCampusCode, null);
  assert.equal(resRemote.leaveByTime, null);
});

test('departure banner window appears 1h before first in-person lesson and remains active for 1h after start', () => {
  const lessons = normalizeAndNumberLessons([
    { id: 'p3', pairNumber: 3, startTime: '12:40', endTime: '14:10', subject: 'Материал', rawRoom: '111 Ф' },
    { id: 'p4', pairNumber: 4, startTime: '14:30', endTime: '16:00', subject: 'ИнЯз', rawRoom: '414 Ф' },
  ]);

  // 75 min before 12:40 (11:25) -> too early, window is hidden
  const tooEarly = getLiveScheduleStatus(lessons, new Date(2026, 11, 2, 11, 25, 0), 30);
  assert.equal(tooEarly.isDepartureWindowActive, false);

  // 50 min before 12:40 (11:50) -> within 1h pre-lesson window, leaveBy 12:10
  const preWindow = getLiveScheduleStatus(lessons, new Date(2026, 11, 2, 11, 50, 0), 30);
  assert.equal(preWindow.isDepartureWindowActive, true);
  assert.equal(preWindow.leaveByTime, '12:10');
  assert.equal(preWindow.departureCountdownSeconds, 20 * 60);

  // 35 min AFTER 12:40 starts (13:15) -> STILL visible inside the +1h window
  const postStartVisible = getLiveScheduleStatus(lessons, new Date(2026, 11, 2, 13, 15, 0), 30);
  assert.equal(postStartVisible.state, 'during_normal');
  assert.equal(postStartVisible.isDepartureWindowActive, true);
  assert.equal(postStartVisible.leaveByTime, '12:10');
  assert.equal(postStartVisible.departureUrgency, 'overdue');

  // 65 min AFTER 12:40 starts (13:45) -> > 1h after start, departure window disappears
  const postStartHidden = getLiveScheduleStatus(lessons, new Date(2026, 11, 2, 13, 45, 0), 30);
  assert.equal(postStartHidden.state, 'during_normal');
  assert.equal(postStartHidden.isDepartureWindowActive, false);
  assert.equal(postStartHidden.leaveByTime, null);
});

test('separates college slot number (lessonNumber) from student ordinal (studentOrder)', () => {
  // Monday: starts at 2 пара (10:40), so slot is 2 пара but for the student it is 1.
  const monLessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.mon);
  assert.equal(monLessons[0].lessonNumber, 2);
  assert.equal(monLessons[0].studentOrder, 1);
  assert.equal(monLessons[1].lessonNumber, 3);
  assert.equal(monLessons[1].studentOrder, 2);

  // Thursday: starts at 3 пара (12:40), so slots are 3, 4, 5 while studentOrder is 1, 2, 3.
  const thuLessons = normalizeAndNumberLessons(INITIAL_WEEK_SCHEDULE.thu);
  assert.equal(thuLessons[0].lessonNumber, 3);
  assert.equal(thuLessons[0].studentOrder, 1);
  assert.equal(thuLessons[1].lessonNumber, 4);
  assert.equal(thuLessons[1].studentOrder, 2);
  assert.equal(thuLessons[2].lessonNumber, 5);
  assert.equal(thuLessons[2].studentOrder, 3);
});


