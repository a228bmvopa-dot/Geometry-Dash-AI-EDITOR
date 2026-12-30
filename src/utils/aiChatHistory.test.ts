import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanAiChatTitle,
  detectProviderFromUrl,
  isSpecificChatUrl,
  isValidAiChatUrl,
  normalizeAiChatHistory,
  removeAiChat,
  renameAiChat,
  togglePinAiChat,
  upsertAiChatHistory,
} from './aiChatHistory';

test('detectProviderFromUrl and isValidAiChatUrl enforce https and allowed hosts', () => {
  assert.equal(detectProviderFromUrl('https://chat.deepseek.com/a/chat/s/abc123'), 'deepseek');
  assert.equal(detectProviderFromUrl('https://gemini.google.com/app/xyz789'), 'gemini');
  assert.equal(detectProviderFromUrl('https://claude.ai/chat/111-222'), 'claude');
  assert.equal(detectProviderFromUrl('https://chatgpt.com/c/aaa-bbb'), 'chatgpt');
  assert.equal(detectProviderFromUrl('https://chat.openai.com/c/aaa-bbb'), 'chatgpt');

  assert.equal(detectProviderFromUrl('http://chat.deepseek.com/a/chat/s/abc'), null);
  assert.equal(detectProviderFromUrl('javascript:alert(1)'), null);
  assert.equal(detectProviderFromUrl('https://evil.example/chat/123'), null);
  assert.equal(isValidAiChatUrl('deepseek', 'https://claude.ai/chat/123'), false);
  assert.equal(isValidAiChatUrl('deepseek', 'https://user:pass@chat.deepseek.com/a/chat/s/1'), false);
});

test('isSpecificChatUrl ignores root and login pages', () => {
  assert.equal(isSpecificChatUrl('deepseek', 'https://chat.deepseek.com/'), false);
  assert.equal(isSpecificChatUrl('deepseek', 'https://chat.deepseek.com/sign_in'), false);
  assert.equal(isSpecificChatUrl('deepseek', 'https://chat.deepseek.com/a/chat/s/99f1'), true);

  assert.equal(isSpecificChatUrl('gemini', 'https://gemini.google.com/app'), false);
  assert.equal(isSpecificChatUrl('gemini', 'https://gemini.google.com/app/1234abcd'), true);

  assert.equal(isSpecificChatUrl('claude', 'https://claude.ai/new'), false);
  assert.equal(isSpecificChatUrl('claude', 'https://claude.ai/chat/abcdef'), true);

  assert.equal(isSpecificChatUrl('chatgpt', 'https://chatgpt.com/'), false);
  assert.equal(isSpecificChatUrl('chatgpt', 'https://chatgpt.com/c/67890'), true);
  assert.equal(isSpecificChatUrl('chatgpt', 'https://chatgpt.com/g/my-gpt/c/67890'), true);
});

test('cleanAiChatTitle strips provider suffixes', () => {
  assert.equal(cleanAiChatTitle('deepseek', 'Интегралы по физике - DeepSeek'), 'Интегралы по физике');
  assert.equal(cleanAiChatTitle('gemini', 'План курсовой — Google Gemini'), 'План курсовой');
  assert.equal(cleanAiChatTitle('claude', 'Конспект истории | Claude'), 'Конспект истории');
  assert.equal(cleanAiChatTitle('chatgpt', 'ChatGPT - Лабораторная работа'), 'Лабораторная работа');
});

test('upsertAiChatHistory deduplicates, preserves pins and manual titles, and caps unpinned', () => {
  let list = upsertAiChatHistory([], {
    providerId: 'deepseek',
    url: 'https://chat.deepseek.com/a/chat/s/one/',
    title: 'Алгебра - DeepSeek',
    source: 'desktop',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Алгебра');

  list = togglePinAiChat(list, list[0].id);
  assert.equal(list[0].pinned, true);

  // Manual rename stays intact even when desktop re-visits the same URL with a generic title
  list = renameAiChat(list, list[0].id, 'Подготовка к зачёту');
  list = upsertAiChatHistory(list, {
    providerId: 'deepseek',
    url: 'https://chat.deepseek.com/a/chat/s/one#top',
    title: 'DeepSeek',
    source: 'desktop',
    updatedAt: '2026-12-02T10:00:00.000Z',
    preserveCustomTitle: true,
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].pinned, true);
  assert.equal(list[0].title, 'Подготовка к зачёту');

  // Add newer unpinned chats and verify pinned stays first and unpinned respects cap
  for (let i = 0; i < 4; i += 1) {
    list = upsertAiChatHistory(
      list,
      {
        providerId: 'chatgpt',
        url: `https://chatgpt.com/c/chat-${i}`,
        title: `Чат ${i}`,
        source: 'desktop',
        updatedAt: `2026-12-03T1${i}:00:00.000Z`,
      },
      2
    );
  }
  assert.equal(list.length, 3); // 1 pinned + 2 unpinned
  assert.equal(list[0].pinned, true);
  assert.equal(list[0].title, 'Подготовка к зачёту');
  assert.equal(list[1].title, 'Чат 3');
  assert.equal(list[2].title, 'Чат 2');

  list = removeAiChat(list, list[1].id);
  assert.equal(list.length, 2);
});

test('normalizeAiChatHistory drops invalid entries and sorts pinned first', () => {
  const normalized = normalizeAiChatHistory([
    {
      id: 'bad',
      providerId: 'deepseek',
      url: 'javascript:alert(1)',
      title: 'XSS',
    },
    {
      id: 'c1',
      providerId: 'claude',
      url: 'https://claude.ai/chat/111',
      title: 'Недавний',
      pinned: false,
      updatedAt: '2026-12-10T12:00:00.000Z',
    },
    {
      id: 'c2',
      providerId: 'gemini',
      url: 'https://gemini.google.com/app/222',
      title: 'Закреплённый',
      pinned: true,
      updatedAt: '2026-12-01T12:00:00.000Z',
    },
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].id, 'c2');
  assert.equal(normalized[1].id, 'c1');
});
