import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEEPSEEK_GROUP_LABELS,
  buildStudyContextText,
  deriveChatTitleFromMessage,
  filterChatsByQuery,
  formatChatTranscript,
  groupChatsByDate,
  type DeepSeekChat,
} from './deepseekLogic';

function makeChat(overrides: Partial<DeepSeekChat>): DeepSeekChat {
  return {
    id: overrides.id ?? 'c1',
    title: overrides.title ?? 'Чат',
    pinned: overrides.pinned ?? false,
    createdAt: overrides.createdAt ?? '2026-12-19T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-19T10:00:00.000Z',
    messages: overrides.messages ?? [],
  };
}

test('groupChatsByDate puts chats into pinned, today, yesterday, week, and older with colon labels', () => {
  const chats: DeepSeekChat[] = [
    makeChat({ id: 'pin', title: 'Закреп', pinned: true, updatedAt: '2026-12-01T10:00:00.000Z' }),
    makeChat({ id: 'tod', title: 'Сегодняшний', updatedAt: '2026-12-19T08:00:00.000Z' }),
    makeChat({ id: 'yes', title: 'Вчерашний', updatedAt: '2026-12-18T12:00:00.000Z' }),
    makeChat({ id: 'wk', title: 'Недельный', updatedAt: '2026-12-14T12:00:00.000Z' }),
    makeChat({ id: 'old', title: 'Старый', updatedAt: '2026-12-01T12:00:00.000Z' }),
  ];

  const groups = groupChatsByDate(chats, '2026-12-19');
  assert.deepEqual(
    groups.map((g) => [g.key, g.label, g.chats.map((c) => c.id)]),
    [
      ['pinned', 'Закреплено:', ['pin']],
      ['today', 'Сегодня:', ['tod']],
      ['yesterday', 'Вчера:', ['yes']],
      ['week', '7 дней назад:', ['wk']],
      ['older', 'Ранее:', ['old']],
    ]
  );
  assert.equal(DEEPSEEK_GROUP_LABELS.pinned, 'Закреплено:');
  assert.equal(DEEPSEEK_GROUP_LABELS.today, 'Сегодня:');
  assert.equal(DEEPSEEK_GROUP_LABELS.yesterday, 'Вчера:');
  assert.equal(DEEPSEEK_GROUP_LABELS.week, '7 дней назад:');
});

test('filterChatsByQuery matches both title and message content case-insensitively', () => {
  const chats: DeepSeekChat[] = [
    makeChat({
      id: 'a',
      title: 'Расчёты режимов резания',
      messages: [],
    }),
    makeChat({
      id: 'b',
      title: 'Конспект',
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'Объясни кристаллизацию стали',
          createdAt: '2026-12-19T10:00:00.000Z',
        },
      ],
    }),
  ];

  assert.deepEqual(filterChatsByQuery(chats, '').map((c) => c.id), ['a', 'b']);
  assert.deepEqual(filterChatsByQuery(chats, 'резания').map((c) => c.id), ['a']);
  assert.deepEqual(filterChatsByQuery(chats, 'КРИСТАЛЛИЗ').map((c) => c.id), ['b']);
  assert.deepEqual(filterChatsByQuery(chats, 'несуществующее'), []);
});

test('deriveChatTitleFromMessage trims and truncates long prompts', () => {
  assert.equal(deriveChatTitleFromMessage('   '), 'Новый чат');
  assert.equal(deriveChatTitleFromMessage('Замена Митина'), 'Замена Митина');
  const long = 'А'.repeat(60);
  const derived = deriveChatTitleFromMessage(long);
  assert.ok(derived.endsWith('…'));
  assert.ok(derived.length <= 43);
});

test('formatChatTranscript renders Russian shareable transcript', () => {
  const text = formatChatTranscript(
    makeChat({
      title: 'Помощь с ДЗ',
      messages: [
        { id: '1', role: 'user', content: 'Что такое допуск?', createdAt: '2026-12-19T10:00:00Z' },
        { id: '2', role: 'assistant', content: 'Разность предельных размеров.', createdAt: '2026-12-19T10:00:05Z' },
      ],
    })
  );
  assert.match(text, /# Помощь с ДЗ/);
  assert.match(text, /## Вы\nЧто такое допуск\?/);
  assert.match(text, /## DeepSeek\nРазность предельных размеров\./);
});

test('buildStudyContextText includes selected lessons, homework, and lectures', () => {
  const out = buildStudyContextText({
    includeHomework: true,
    includeTodayLessons: true,
    includeLectures: false,
    todayIso: '2026-12-19',
    groupName: 'ТМ 425',
    homeworkItems: [
      {
        id: 'h1',
        category: 'homework',
        subject: 'Математика',
        description: 'Решить № 5',
        status: 'В работе',
        priority: 'Средний',
        totalCount: 1,
        completedCount: 0,
        inProgressCount: 1,
        notDoneCount: 0,
        dueDate: '2026-12-20',
        notes: 'Вариант 1',
        grade: null,
        subtasks: [],
        updatedAt: '2026-12-18T10:00:00Z',
      },
    ],
    todayLessons: [
      {
        id: 'l1',
        pairNumber: 1,
        lessonNumber: 1,
        studentOrder: 1,
        startTime: '09:00',
        endTime: '10:30',
        subject: 'ТехМаш',
        teacher: 'Иванов',
        campus: 'ФБФО',
        buildingCode: 'Ф',
        rawRoom: '407 Ф',
        room: '407',
      },
    ],
    lectures: [],
  });
  assert.match(out, /Расписание на 2026-12-19 \(ТМ 425\)/);
  assert.match(out, /ТехМаш/);
  assert.match(out, /Математика.*Решить № 5/);
  assert.match(out, /Вариант 1/);
});
