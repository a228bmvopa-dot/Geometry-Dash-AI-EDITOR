import type { ScheduleWeekMeta, WeekSchedule } from '../types/schedule';

export const DEFAULT_GROUP_NAME = 'ТМ 425';
export const EMPTY_GROUP_NAME = '';

export const EMPTY_WEEK_META: ScheduleWeekMeta = {
  weekStart: '',
  weekEnd: '',
  uploadedAt: '',
};

export const EMPTY_WEEK_SCHEDULE: WeekSchedule = {
  mon: [],
  tue: [],
  wed: [],
  thu: [],
  fri: [],
  sat: [],
  sun: [],
};

export const INITIAL_WEEK_META: ScheduleWeekMeta = {
  weekStart: '2026-11-30',
  weekEnd: '2026-12-06',
  uploadedAt: '2026-11-30',
};

/**
 * Официальное расписание звонков СПб ГБПОУ «Академия машиностроения имени Ж.Я. Котина»
 * (ФБФО и площадки на ул. Прогонная: У-7А, У-11, У-7М):
 * 1 пара: 09:00–10:30 (перемена 10 мин)
 * 2 пара: 10:40–12:10 (большая перемена 30 мин)
 * 3 пара: 12:40–14:10 (перемена 20 мин)
 * 4 пара: 14:30–16:00 (перемена 20 мин)
 * 5 пара: 16:20–17:50 (перемена 10 мин)
 * 6 пара: 18:00–19:30 (перемена 10 мин)
 * 7 пара: 19:40–21:10
 */
export const STANDARD_BELL_TIMES: Record<number, { startTime: string; endTime: string }> = {
  1: { startTime: '09:00', endTime: '10:30' },
  2: { startTime: '10:40', endTime: '12:10' },
  3: { startTime: '12:40', endTime: '14:10' },
  4: { startTime: '14:30', endTime: '16:00' },
  5: { startTime: '16:20', endTime: '17:50' },
  6: { startTime: '18:00', endTime: '19:30' },
  7: { startTime: '19:40', endTime: '21:10' },
};

export const WEEKDAY_LABELS: Record<keyof WeekSchedule, string> = {
  mon: 'Понедельник',
  tue: 'Вторник',
  wed: 'Среда',
  thu: 'Четверг',
  fri: 'Пятница',
  sat: 'Суббота',
  sun: 'Воскресенье',
};

export const WEEKDAY_ORDER: Array<keyof WeekSchedule> = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
];

/**
 * Exact ТМ 425 weekly schedule extracted from 30.11–05.12.2026 PDF (Pages 9–10)
 */
export const INITIAL_WEEK_SCHEDULE: WeekSchedule = {
  mon: [
    {
      id: 'tm425-mon-2',
      pairNumber: 2,
      startTime: '10:40',
      endTime: '12:10',
      subject: 'Основ',
      teacher: 'Королев С.Л.',
      rawRoom: '205 У-11',
    },
    {
      id: 'tm425-mon-3',
      pairNumber: 3,
      startTime: '12:40',
      endTime: '14:10',
      subject: 'МДК.06.02',
      teacher: 'Малышкин С.Ш.',
      rawRoom: '213 У-7А',
    },
    {
      id: 'tm425-mon-4',
      pairNumber: 4,
      startTime: '14:30',
      endTime: '16:00',
      subject: 'МДК.06.02',
      teacher: 'Малышкин С.Ш.',
      rawRoom: '213 У-7А',
    },
    {
      id: 'tm425-mon-5',
      pairNumber: 5,
      startTime: '16:20',
      endTime: '17:50',
      subject: 'После',
      teacher: 'Таровик А.Б.',
      rawRoom: '107 У-7А',
    },
  ],
  tue: [
    {
      id: 'tm425-tue-3',
      pairNumber: 3,
      startTime: '12:40',
      endTime: '14:10',
      subject: 'Материал',
      teacher: 'Боровских Н.Г.',
      rawRoom: '111 У-7А',
    },
    {
      id: 'tm425-tue-4',
      pairNumber: 4,
      startTime: '14:30',
      endTime: '16:00',
      subject: 'Систе',
      teacher: 'Адамов В.Ю.',
      rawRoom: '211 У-7А',
    },
    {
      id: 'tm425-tue-5',
      pairNumber: 5,
      startTime: '16:20',
      endTime: '17:50',
      subject: 'Систе',
      teacher: 'Адамов В.Ю.',
      rawRoom: '211 У-7А',
    },
  ],
  wed: [
    {
      id: 'tm425-wed-1',
      pairNumber: 1,
      startTime: '09:00',
      endTime: '10:30',
      subject: 'ТехМаш',
      teacher: 'Мартынова И.В.',
      rawRoom: '407 Ф',
    },
    {
      id: 'tm425-wed-2',
      pairNumber: 2,
      startTime: '10:40',
      endTime: '12:10',
      subject: 'ТехМаш',
      teacher: 'Мартынова И.В.',
      rawRoom: '407 Ф',
    },
    {
      id: 'tm425-wed-3',
      pairNumber: 3,
      startTime: '12:40',
      endTime: '14:10',
      subject: 'ИнЯзПД',
      teacher: 'Викторова Ю.В. / Алибегова П.М.',
      rawRoom: '414 Ф / 404 Ф',
    },
    {
      id: 'tm425-wed-4',
      pairNumber: 4,
      startTime: '14:30',
      endTime: '16:00',
      subject: 'ФизКульт',
      teacher: 'Лаврова Ю.В.',
      rawRoom: 'СЗ Ф',
    },
  ],
  thu: [
    {
      id: 'tm425-thu-3',
      pairNumber: 3,
      startTime: '12:40',
      endTime: '14:10',
      subject: 'ИнжГр',
      teacher: 'Шакирова З.Ф. / Мартынова И.В.',
      rawRoom: '302 Ф / 407 Ф',
    },
    {
      id: 'tm425-thu-4',
      pairNumber: 4,
      startTime: '14:30',
      endTime: '16:00',
      subject: 'МатематикаПД',
      teacher: 'Четвергова А.С.',
      rawRoom: '307 Ф',
    },
    {
      id: 'tm425-thu-5',
      pairNumber: 5,
      startTime: '16:20',
      endTime: '17:50',
      subject: 'МатематикаПД',
      teacher: 'Четвергова А.С.',
      rawRoom: '307 Ф',
    },
  ],
  fri: [
    {
      id: 'tm425-fri-2',
      pairNumber: 2,
      startTime: '10:40',
      endTime: '12:10',
      subject: 'ПроцФормИнстр',
      teacher: 'Казакова А.Е.',
      rawRoom: '107 У-7А',
    },
    {
      id: 'tm425-fri-3',
      pairNumber: 3,
      startTime: '12:40',
      endTime: '14:10',
      subject: 'ПроцФормИнстр',
      teacher: 'Казакова А.Е.',
      rawRoom: '107 У-7А',
    },
    {
      id: 'tm425-fri-4',
      pairNumber: 4,
      startTime: '14:30',
      endTime: '16:00',
      subject: 'ПроцФормИнстр',
      teacher: 'Казакова А.Е.',
      rawRoom: '107 У-7А',
    },
    {
      id: 'tm425-fri-5',
      pairNumber: 5,
      startTime: '16:20',
      endTime: '17:50',
      subject: 'Систе',
      teacher: 'Адамов В.Ю.',
      rawRoom: '211 У-7А',
    },
  ],
  sat: [],
  sun: [],
};
