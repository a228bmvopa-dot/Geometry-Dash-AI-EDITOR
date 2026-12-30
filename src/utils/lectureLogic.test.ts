import test from 'node:test';
import assert from 'node:assert/strict';
import type { LectureRecord } from '../types/schedule';
import {
  classifyAttachmentKind,
  formatRussianHours,
  makeLectureId,
  sortAndNumberLectures,
} from './lectureLogic';
import { computeAbsenceStats } from './scheduleLogic';

test('computeAbsenceStats counts 1 pair = 1 hour with certificate breakdown', () => {
  const stats = computeAbsenceStats({
    '2026-11-30::tm425-mon-2': { absent: true, certificate: false },
    '2026-11-30::tm425-mon-3': { absent: true, certificate: true },
    '2026-12-01::tm425-tue-3': { absent: false, certificate: false },
    '2026-12-02::tm425-wed-1': { absent: true, certificate: false },
  });

  assert.equal(stats.totalAbsentPairs, 3);
  assert.equal(stats.totalAbsentHours, 3);
  assert.equal(stats.withCertificateHours, 1);
  assert.equal(stats.withoutCertificateHours, 2);
  assert.equal(formatRussianHours(stats.totalAbsentHours), '3 часа');
  assert.equal(formatRussianHours(1), '1 час');
  assert.equal(formatRussianHours(5), '5 часов');
});

test('classifyAttachmentKind detects photos, text files, audio, and video accurately', () => {
  assert.equal(classifyAttachmentKind('board.jpg', 'image/jpeg'), 'photo');
  assert.equal(classifyAttachmentKind('notes.txt', 'text/plain'), 'text');
  assert.equal(classifyAttachmentKind('lecture.pdf', 'application/pdf'), 'text');
  assert.equal(classifyAttachmentKind('voice-memo.webm', 'audio/webm'), 'audio');
  assert.equal(classifyAttachmentKind('record.mp3', 'audio/mpeg'), 'audio');
  assert.equal(classifyAttachmentKind('demo.mp4', 'video/mp4'), 'video');
});

test('sortAndNumberLectures sorts newest date to oldest and numbers duplicate same-day subjects 1..N', () => {
  const makeLec = (
    dateIso: string,
    lessonId: string,
    pairNumber: number,
    startTime: string,
    endTime: string,
    subject: string,
    notes: string
  ): LectureRecord => ({
    id: makeLectureId(dateIso, lessonId),
    dateIso,
    lessonId,
    pairNumber,
    startTime,
    endTime,
    subject,
    notes,
    attachments: [],
    createdAt: `${dateIso}T${startTime}:00.000Z`,
    updatedAt: `${dateIso}T${startTime}:00.000Z`,
  });

  const formatted = sortAndNumberLectures([
    makeLec('2026-11-30', 'mon-4', 4, '14:30', '16:00', 'МДК.06.02', 'Вторая пара МДК'),
    makeLec('2026-11-30', 'mon-3', 3, '12:40', '14:10', 'МДК.06.02', 'Первая пара МДК'),
    makeLec('2026-11-30', 'mon-2', 2, '10:40', '12:10', 'Основ', 'Единственная пара Основ'),
    makeLec('2026-12-02', 'wed-1', 1, '09:00', '10:30', 'ТехМаш', 'Среда новая дата'),
    makeLec('2026-11-28', 'sat-1', 1, '09:00', '10:30', 'Материал', ''), // empty notes + no attachments -> excluded
  ]);

  assert.equal(formatted.length, 4);
  // 2026-12-02 (newest) comes first
  assert.equal(formatted[0].lecture.dateIso, '2026-12-02');
  assert.equal(formatted[0].lecture.subject, 'ТехМаш');
  assert.equal(formatted[0].sameDayNumber, null);

  // 2026-11-30 ordered chronologically: Основ (2 пара), МДК № 1 (3 пара), МДК № 2 (4 пара)
  assert.equal(formatted[1].lecture.subject, 'Основ');
  assert.equal(formatted[1].sameDayNumber, null);

  assert.equal(formatted[2].lecture.subject, 'МДК.06.02');
  assert.equal(formatted[2].lecture.pairNumber, 3);
  assert.equal(formatted[2].sameDayNumber, 1);
  assert.equal(formatted[2].sameDayTotal, 2);

  assert.equal(formatted[3].lecture.subject, 'МДК.06.02');
  assert.equal(formatted[3].lecture.pairNumber, 4);
  assert.equal(formatted[3].sameDayNumber, 2);
  assert.equal(formatted[3].sameDayTotal, 2);
});
