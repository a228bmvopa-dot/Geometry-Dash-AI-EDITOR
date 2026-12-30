import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_HOMEWORK_ITEMS } from '../data/initialTasks';
import {
  adjustWorkBucket,
  applyWorkCounts,
  canTaskHaveGrade,
  changeItemStatus,
  computeDashboardStats,
  computeGradeStats,
  computeHiddenUrgencyScore,
  computeUrgencyRanks,
  exportToCsv,
  formatAverageGrade,
  formatDateRu,
  formatRelativeDueLabel,
  getCompletedDisplay,
  getDeadlineBucket,
  getEffectiveTaskGrade,
  getInProgressDisplay,
  getNotDoneDisplay,
  getTaskCategory,
  getWorkCounts,
  inferTaskCategoryFromText,
  parseQuickCommand,
  setTaskGrade,
  sortHomeworkItems,
  toggleSubtaskItem,
  updateItemProgress,
} from './homeworkLogic';

test('rule: completed or not-required items never show 0/X in В работе', () => {
  const malyshkin = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mdk-malyshkin')!;
  const ohtr = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'oh-tr')!;
  const eng = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'english')!;

  assert.equal(getInProgressDisplay(malyshkin), '—');
  assert.equal(getCompletedDisplay(malyshkin), '5/5');
  assert.equal(getNotDoneDisplay(malyshkin), '—');

  assert.equal(getInProgressDisplay(ohtr), '—');
  assert.equal(getCompletedDisplay(ohtr), '3/3');
  assert.equal(getNotDoneDisplay(ohtr), '—');

  assert.equal(getInProgressDisplay(eng), '—');
  assert.equal(getCompletedDisplay(eng), '—');
  assert.equal(getNotDoneDisplay(eng), '—');
});

test('rule: active items show exact В работе / Завершено / Не сделано counts with legacy fallback', () => {
  const mat1 = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mat-part-1')!;
  const osnov = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'osnov-kiir')!;
  const pe = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'pe-presentations')!;

  assert.equal(getInProgressDisplay(osnov), '2/2');
  assert.equal(getCompletedDisplay(osnov), '0/2');
  assert.equal(getNotDoneDisplay(osnov), '—');

  assert.equal(getInProgressDisplay(mat1), '4/4');
  assert.equal(getCompletedDisplay(mat1), '0/4');
  assert.equal(getNotDoneDisplay(mat1), '—');

  assert.equal(getInProgressDisplay(pe), '1');
  assert.equal(getCompletedDisplay(pe), '0');
  assert.equal(getNotDoneDisplay(pe), '—');
});

test('per-work 3-bucket adjustment lets user split 3 works into 1 В работе, 1 Завершено, 1 Не сделано and auto-accounts total', () => {
  const sys = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'system-adamov')!;
  assert.deepEqual(getWorkCounts(sys), {
    total: 3,
    inProgress: 3,
    completed: 0,
    notDone: 0,
  });

  // +1 Завершено pulls 1 from В работе
  const step1 = adjustWorkBucket(sys, 'completed', 1, '2026-12-02');
  assert.equal(getInProgressDisplay(step1), '2/3');
  assert.equal(getCompletedDisplay(step1), '1/3');
  assert.equal(getNotDoneDisplay(step1), '—');
  assert.equal(step1.status, 'В работе');

  // +1 Не сделано pulls 1 from В работе -> 1 В работе, 1 Завершено, 1 Не сделано!
  const step2 = adjustWorkBucket(step1, 'notDone', 1, '2026-12-02');
  assert.equal(getInProgressDisplay(step2), '1/3');
  assert.equal(getCompletedDisplay(step2), '1/3');
  assert.equal(getNotDoneDisplay(step2), '1/3');
  assert.equal(step2.status, 'В работе');

  // Adding +1 more to Не сделано moves the last work out of В работе while preserving 1 Завершено!
  const step3 = adjustWorkBucket(step2, 'notDone', 1, '2026-12-02');
  assert.equal(getInProgressDisplay(step3), '—');
  assert.equal(getCompletedDisplay(step3), '1/3');
  assert.equal(getNotDoneDisplay(step3), '2/3');
  assert.equal(step3.status, 'Не сделано');

  // Auto-accounting when applying explicit counts in modal (e.g. 2 in work + 1 completed + 2 not done = 5 total)
  const customApplied = applyWorkCounts(
    sys,
    { total: 5, inProgress: 2, completed: 1, notDone: 2 },
    '2026-12-02'
  );
  assert.equal(customApplied.totalCount, 5);
  assert.equal(getInProgressDisplay(customApplied), '2/5');
  assert.equal(getCompletedDisplay(customApplied), '1/5');
  assert.equal(getNotDoneDisplay(customApplied), '2/5');

  // +1 В работе on a fully active item (no notDone) can pull from completed or expand total when needed
  const expanded = adjustWorkBucket(sys, 'inProgress', 1, '2026-12-02');
  assert.equal(expanded.totalCount, 4);
  assert.equal(getInProgressDisplay(expanded), '4/4');
});

test('dynamic progress updates counters and auto-closes task when completed equals total', () => {
  const techMash = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'tech-mash-3')!;
  assert.equal(getInProgressDisplay(techMash), '1/1');
  const done = updateItemProgress(techMash, 1);

  assert.equal(done.status, 'Сдано');
  assert.equal(done.priority, 'Закрыто');
  assert.equal(getInProgressDisplay(done), '—');
  assert.equal(getCompletedDisplay(done), '1/1');
  assert.equal(getNotDoneDisplay(done), '—');

  const reopened = updateItemProgress(done, -1);
  assert.equal(reopened.status, 'В работе');
  assert.equal(getInProgressDisplay(reopened), '1/1');
  assert.equal(getCompletedDisplay(reopened), '0/1');
  assert.equal(getNotDoneDisplay(reopened), '—');
});

test('subtask toggling updates completed count, preserves notDone where possible, and auto-completes', () => {
  const osnov = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'osnov-kiir')!;
  const afterFirst = toggleSubtaskItem(osnov, 'osn-3');
  assert.equal(getInProgressDisplay(afterFirst), '1/2');
  assert.equal(getCompletedDisplay(afterFirst), '1/2');
  assert.equal(afterFirst.status, 'В работе');

  const afterSecond = toggleSubtaskItem(afterFirst, 'osn-4');
  assert.equal(getInProgressDisplay(afterSecond), '—');
  assert.equal(getCompletedDisplay(afterSecond), '2/2');
  assert.equal(afterSecond.status, 'Сдано');
  assert.equal(afterSecond.priority, 'Закрыто');
});

test('changeItemStatus switches between В работе, Сдано, Не сделано, and Не требуется without losing completed progress on Не сделано', () => {
  const osnov = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'osnov-kiir')!;
  const oneDone = updateItemProgress(osnov, 1, '2026-12-02');
  assert.equal(getInProgressDisplay(oneDone), '1/2');
  assert.equal(getCompletedDisplay(oneDone), '1/2');

  const notDone = changeItemStatus(oneDone, 'Не сделано', '2026-12-02');
  assert.equal(notDone.status, 'Не сделано');
  assert.equal(getInProgressDisplay(notDone), '—');
  assert.equal(getCompletedDisplay(notDone), '1/2');
  assert.equal(getNotDoneDisplay(notDone), '1/2');

  const notReq = changeItemStatus(notDone, 'Не требуется', '2026-12-02');
  assert.equal(notReq.status, 'Не требуется');
  assert.equal(getInProgressDisplay(notReq), '—');
  assert.equal(getCompletedDisplay(notReq), '—');
  assert.equal(getNotDoneDisplay(notReq), '—');

  const backInWork = changeItemStatus(notReq, 'В работе', '2026-12-02');
  assert.equal(backInWork.status, 'В работе');
  assert.equal(getInProgressDisplay(backInWork), '2/2');
  assert.equal(getCompletedDisplay(backInWork), '0/2');
  assert.equal(getNotDoneDisplay(backInWork), '—');

  const done = changeItemStatus(backInWork, 'Сдано', '2026-12-02');
  assert.equal(done.status, 'Сдано');
  assert.equal(getInProgressDisplay(done), '—');
  assert.equal(getCompletedDisplay(done), '2/2');
  assert.equal(getNotDoneDisplay(done), '—');
});

test('past dates never display "просрочено" and timeline maps earlier dates to "earlier"', () => {
  assert.equal(formatRelativeDueLabel('2026-12-01', 'В работе', '2026-12-02'), 'вчера');
  assert.equal(formatRelativeDueLabel('2026-11-30', 'В работе', '2026-12-02'), 'позавчера');
  assert.equal(formatRelativeDueLabel('2026-11-28', 'В работе', '2026-12-02'), '4 дн. назад');

  const mat1 = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mat-part-1')!;
  assert.equal(getDeadlineBucket(mat1, '2026-12-02'), 'earlier');
});

test('sorting by importance puts Срочно first and Закрыто last', () => {
  const sorted = sortHomeworkItems(INITIAL_HOMEWORK_ITEMS, 'importance');
  assert.equal(sorted[0].subject, 'Материаловедение');
  assert.equal(sorted[0].dueDate, '2026-12-01');
  assert.equal(sorted[sorted.length - 1].status, 'Не требуется');
});

test('next week date 07.12.2026 maps to nextWeek bucket relative to 30.11.2026', () => {
  const sys = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'system-adamov')!;
  assert.equal(formatDateRu(sys.dueDate), '07.12.2026');
  assert.equal(getDeadlineBucket(sys, '2026-11-30'), 'nextWeek');
});

test('quick command parser handles progress, "не сделано N", totals, and new tasks', () => {
  const res1 = parseQuickCommand('сдал 2 по материаловедению', INITIAL_HOMEWORK_ITEMS);
  assert.equal(res1.ok, true);
  const mat1 = res1.items.find((i) => i.id === 'mat-part-1')!;
  assert.equal(getInProgressDisplay(mat1), '2/4');
  assert.equal(getCompletedDisplay(mat1), '2/4');

  const resNotDone = parseQuickCommand('не сделано 1 по систем', res1.items);
  assert.equal(resNotDone.ok, true);
  const sys = resNotDone.items.find((i) => i.id === 'system-adamov')!;
  assert.equal(getInProgressDisplay(sys), '2/3');
  assert.equal(getNotDoneDisplay(sys), '1/3');

  const res2 = parseQuickCommand('по физре нужно 3 презентации', resNotDone.items);
  assert.equal(res2.ok, true);
  const pe = res2.items.find((i) => i.id === 'pe-presentations')!;
  assert.equal(getInProgressDisplay(pe), '3/3');

  const res3 = parseQuickCommand('добавить Экономика: выучить конспект до 12.12.2026', res2.items);
  assert.equal(res3.ok, true);
  assert.equal(res3.items.length, INITIAL_HOMEWORK_ITEMS.length + 1);
  assert.equal(res3.items[0].subject, 'Экономика');
  assert.equal(res3.items[0].dueDate, '2026-12-12');
  assert.equal(res3.items[0].category, 'homework');
});

test('getTaskCategory separates ДЗ (выучить конспект), Задолженности (сдать 5 контрольную), and Дела в академии (экскурсия / труба)', () => {
  assert.equal(inferTaskCategoryFromText('Выучить конспект по допуску'), 'homework');
  assert.equal(inferTaskCategoryFromText('Сдать 5 контрольную работу'), 'debt');
  assert.equal(inferTaskCategoryFromText('Экскурсия в музей с группой'), 'activity');
  assert.equal(inferTaskCategoryFromText('Занятия на трубе в актовом зале'), 'activity');
  assert.equal(getTaskCategory(INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mat-part-1')!), 'debt');
  assert.equal(getTaskCategory(INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'english')!), 'homework');
});

test('dashboard stats and CSV export calculate accurate totals including inProgress and notDone splits', () => {
  const stats = computeDashboardStats(INITIAL_HOMEWORK_ITEMS);
  assert.equal(stats.totalTasks, 10);
  assert.equal(stats.activeTasks, 7);
  assert.equal(stats.closedTasks, 3);
  assert.equal(stats.totalWorksCompleted, 8);
  assert.equal(stats.totalWorksRemaining, 18);

  const csv = exportToCsv([
    ...INITIAL_HOMEWORK_ITEMS,
    {
      id: 'act-1',
      dueDate: '2026-12-06',
      subject: 'Академия',
      description: 'Экскурсия в технопарк',
      status: 'В работе',
      category: 'activity',
      totalCount: 1,
      completedCount: 0,
      priority: 'Средний',
      subtasks: [],
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ]);
  assert.ok(csv.includes('Материаловедение'));
  assert.ok(csv.includes('МДК (Малышкин)'));
  assert.ok(csv.includes('Не сделано'));
  assert.ok(csv.includes('Долг'));
  assert.ok(csv.includes('Дело'));
  assert.ok(!csv.includes('0/5'));
});

test('hidden urgency score combines priority and due date proximity to produce 1..N ranks', () => {
  const ranks = computeUrgencyRanks(INITIAL_HOMEWORK_ITEMS, '2026-11-30');
  // Mat part 1 (01.12, Срочно) should be rank 1, Mat part 2 (02.12, Срочно) rank 2
  assert.equal(ranks['mat-part-1'], 1);
  assert.equal(ranks['mat-part-2'], 2);
  // Closed items have null rank
  assert.equal(ranks['mdk-malyshkin'], null);
  assert.equal(ranks['english'], null);

  const score1 = computeHiddenUrgencyScore(
    INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mat-part-1')!,
    '2026-11-30'
  );
  const score3 = computeHiddenUrgencyScore(
    INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'tech-mash-3')!,
    '2026-11-30'
  );
  assert.ok(score1 > score3);
});

test('setTaskGrade applies logical status sync for single/multi-work homework & debts and excludes activities / Не требуется', () => {
  const techMash = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'tech-mash-3')!; // 1 work, debt
  const mat1 = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mat-part-1')!; // 4 works, debt
  const english = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'english')!; // Не требуется
  const malyshkin = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mdk-malyshkin')!; // Сдано 5/5

  // Single-work passing grade -> auto-completes to Сдано
  const passedSingle = setTaskGrade(techMash, '5', '2026-12-02');
  assert.equal(passedSingle.grade, '5');
  assert.equal(passedSingle.status, 'Сдано');
  assert.equal(passedSingle.priority, 'Закрыто');
  assert.equal(getCompletedDisplay(passedSingle), '1/1');

  // Single-work failing grade -> moves to Не сделано so retake stays visible
  const failedSingle = setTaskGrade(passedSingle, '2', '2026-12-02');
  assert.equal(failedSingle.grade, '2');
  assert.equal(failedSingle.status, 'Не сделано');
  assert.equal(getNotDoneDisplay(failedSingle), '1/1');

  // Clearing grade removes only the grade
  const clearedSingle = setTaskGrade(failedSingle, null, '2026-12-02');
  assert.equal(clearedSingle.grade, null);
  assert.equal(clearedSingle.status, 'Не сделано');

  // Multi-work item keeps partial counts on passing grade, but reopens 1 work if graded 2 while Сдано
  const multiGraded = setTaskGrade(mat1, '4', '2026-12-02');
  assert.equal(multiGraded.grade, '4');
  assert.equal(multiGraded.status, 'В работе');
  assert.equal(getInProgressDisplay(multiGraded), '4/4');

  const closedFailedMulti = setTaskGrade(malyshkin, 'Незачёт', '2026-12-02');
  assert.equal(closedFailedMulti.grade, 'Незачёт');
  assert.equal(closedFailedMulti.status, 'Не сделано');
  assert.equal(getCompletedDisplay(closedFailedMulti), '4/5');
  assert.equal(getNotDoneDisplay(closedFailedMulti), '1/5');

  // Не требуется and 'activity' tasks cannot carry academic grades
  assert.equal(canTaskHaveGrade(english), false);
  const blockedEng = setTaskGrade(english, '5', '2026-12-02');
  assert.equal(getEffectiveTaskGrade(blockedEng), null);

  const activityItem = {
    ...techMash,
    id: 'act-excursion',
    category: 'activity' as const,
    grade: '5' as const,
  };
  assert.equal(canTaskHaveGrade(activityItem), false);
  assert.equal(getEffectiveTaskGrade(activityItem), null);

  // Switching status to Не требуется clears stored grade
  const clearedByStatus = changeItemStatus(passedSingle, 'Не требуется', '2026-12-02');
  assert.equal(clearedByStatus.grade, null);
});

test('computeGradeStats averages only numeric grades and counts Зачёт/Незачёт separately', () => {
  const techMash = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'tech-mash-3')!;
  const malyshkin = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'mdk-malyshkin')!;
  const ohtr = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'oh-tr')!;
  const sys = INITIAL_HOMEWORK_ITEMS.find((i) => i.id === 'system-adamov')!;

  const sample = [
    setTaskGrade(techMash, '5'),
    setTaskGrade(malyshkin, '4'),
    setTaskGrade(ohtr, 'Зачёт'),
    setTaskGrade(sys, 'Незачёт'),
    { ...techMash, id: 'act-ignore', category: 'activity' as const, grade: '2' as const },
  ];

  const stats = computeGradeStats(sample);
  assert.equal(stats.numericCount, 2);
  assert.equal(stats.averageNumeric, 4.5);
  assert.equal(formatAverageGrade(stats.averageNumeric), '4.5');
  assert.equal(stats.zachetCount, 1);
  assert.equal(stats.nezachetCount, 1);
  assert.equal(stats.gradedCount, 4);

  const csv = exportToCsv([sample[0], sample[2]]);
  assert.ok(csv.includes('Оценка'));
  assert.ok(csv.includes(';5;'));
  assert.ok(csv.includes(';Зачёт;'));
});



