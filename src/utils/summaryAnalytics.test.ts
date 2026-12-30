import test from 'node:test';
import assert from 'node:assert/strict';
import type { HomeworkItem } from '../types/homework';
import type { AttendanceMap, LectureRecord, WeekSchedule } from '../types/schedule';
import {
  buildAbsenceLogRows,
  buildDeadlineRows,
  buildGradeDistribution,
  buildSubjectBreakdown,
  buildTaskCategoryDistribution,
  buildWeekdayLoadSeries,
  buildWorkStatusDistribution,
} from './summaryAnalytics';

const SAMPLE_ITEMS: HomeworkItem[] = [
  {
    id: 'h1',
    dueDate: '2026-12-18',
    subject: 'Материаловедение',
    description: 'Сдать 3 практические работы',
    status: 'В работе',
    category: 'debt',
    totalCount: 3,
    completedCount: 1,
    inProgressCount: 2,
    notDoneCount: 0,
    priority: 'Срочно',
    grade: null,
    subtasks: [],
    updatedAt: '2026-12-15T10:00:00Z',
  },
  {
    id: 'h2',
    dueDate: '2026-12-22',
    subject: 'Материаловедение',
    description: 'Выучить конспект',
    status: 'Сдано',
    category: 'homework',
    totalCount: 1,
    completedCount: 1,
    inProgressCount: 0,
    notDoneCount: 0,
    priority: 'Закрыто',
    grade: '5',
    subtasks: [],
    updatedAt: '2026-12-19T10:00:00Z',
  },
  {
    id: 'h3',
    dueDate: '2026-12-20',
    subject: 'Физика',
    description: 'Лабораторная 2',
    status: 'Не сделано',
    category: 'debt',
    totalCount: 2,
    completedCount: 0,
    inProgressCount: 0,
    notDoneCount: 2,
    priority: 'Высокий',
    grade: '2',
    subtasks: [],
    updatedAt: '2026-12-19T10:00:00Z',
  },
  {
    id: 'h4',
    dueDate: null,
    subject: 'Физкультура',
    description: 'Экскурсия в зал',
    status: 'В работе',
    category: 'activity',
    totalCount: 1,
    completedCount: 0,
    inProgressCount: 1,
    notDoneCount: 0,
    priority: 'Низкий',
    grade: null,
    subtasks: [],
    updatedAt: '2026-12-10T10:00:00Z',
  },
];

const SAMPLE_SCHEDULE: WeekSchedule = {
  mon: [
    { id: 'l1', pairNumber: 1, startTime: '08:30', endTime: '10:00', subject: 'Материаловедение', rawRoom: '201' },
    { id: 'l2', pairNumber: 2, startTime: '10:15', endTime: '11:45', subject: 'Физика', rawRoom: '305' },
  ],
  tue: [
    { id: 'l3', pairNumber: 1, startTime: '09:00', endTime: '10:30', subject: 'Физика', rawRoom: '305' },
  ],
  wed: [],
  thu: [],
  fri: [],
  sat: [],
  sun: [],
};

const SAMPLE_ATTENDANCE: AttendanceMap = {
  '2026-12-14::l1': { absent: true, certificate: false },
  '2026-12-15::l3': { absent: true, certificate: true },
};

const SAMPLE_LECTURES: LectureRecord[] = [
  {
    id: '2026-12-14::l1',
    dateIso: '2026-12-14',
    lessonId: 'l1',
    pairNumber: 1,
    startTime: '08:30',
    endTime: '10:00',
    subject: 'Материаловедение',
    notes: 'Сплавы',
    attachments: [],
    createdAt: '2026-12-14T10:00:00Z',
    updatedAt: '2026-12-14T10:00:00Z',
  },
];

test('buildWorkStatusDistribution and category distribution aggregate accurately', () => {
  const status = buildWorkStatusDistribution(SAMPLE_ITEMS);
  assert.equal(status.find((s) => s.id === 'completed')?.value, 2);
  assert.equal(status.find((s) => s.id === 'inProgress')?.value, 3);
  assert.equal(status.find((s) => s.id === 'notDone')?.value, 2);

  const cats = buildTaskCategoryDistribution(SAMPLE_ITEMS);
  assert.equal(cats.find((c) => c.id === 'homework')?.value, 1);
  assert.equal(cats.find((c) => c.id === 'debt')?.value, 2);
  assert.equal(cats.find((c) => c.id === 'activity')?.value, 1);
});

test('buildWeekdayLoadSeries calculates lesson durations and absences', () => {
  const series = buildWeekdayLoadSeries(SAMPLE_SCHEDULE, SAMPLE_ATTENDANCE);
  assert.equal(series.length, 7);
  assert.equal(series[0].lessonsCount, 2);
  assert.equal(series[0].durationHours, 3);
  assert.equal(series[0].absentHours, 1);
  assert.equal(series[1].excusedHours, 1);
  assert.equal(series[2].lessonsCount, 0);
});

test('buildGradeDistribution computes average and passing rate', () => {
  const dist = buildGradeDistribution(SAMPLE_ITEMS);
  assert.equal(dist.totalGraded, 2);
  assert.equal(dist.numericCount, 2);
  assert.equal(dist.averageNumeric, 3.5);
  assert.equal(dist.passingRatePct, 50);
});

test('buildSubjectBreakdown merges tasks, lectures, grades, and absences', () => {
  const rows = buildSubjectBreakdown(
    SAMPLE_ITEMS,
    SAMPLE_LECTURES,
    SAMPLE_ATTENDANCE,
    SAMPLE_SCHEDULE,
    {}
  );
  assert.equal(rows.length, 3);
  const mat = rows.find((r) => r.subject === 'Материаловедение')!;
  assert.equal(mat.totalTasks, 2);
  assert.equal(mat.worksCompleted, 2);
  assert.equal(mat.worksRemaining, 2);
  assert.equal(mat.completionPct, 50);
  assert.equal(mat.averageGrade, 5);
  assert.equal(mat.lecturesCount, 1);
  assert.equal(mat.absentHours, 1);
  assert.equal(mat.unexcusedHours, 1);
});

test('buildDeadlineRows buckets overdue, today, week, and noDate in order', () => {
  const rows = buildDeadlineRows(SAMPLE_ITEMS, '2026-12-20');
  assert.equal(rows.length, 3);
  assert.equal(rows[0].bucket, 'overdue');
  assert.equal(rows[1].bucket, 'today');
  assert.equal(rows[2].bucket, 'noDate');
});

test('buildAbsenceLogRows resolves subject and sorts newest first', () => {
  const rows = buildAbsenceLogRows(SAMPLE_ATTENDANCE, SAMPLE_SCHEDULE, {});
  assert.equal(rows.length, 2);
  assert.equal(rows[0].dateIso, '2026-12-15');
  assert.equal(rows[0].subject, 'Физика');
  assert.equal(rows[0].certificate, true);
  assert.equal(rows[1].subject, 'Материаловедение');
  assert.equal(rows[1].certificate, false);
});
