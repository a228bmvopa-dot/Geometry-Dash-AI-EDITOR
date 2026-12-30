import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEditorChangeCards,
  buildEditorPromptPointer,
  formatEditorSnapshotMarkdown,
  listHiddenVisualElements,
} from './editorSnapshotLogic';
import { normalizeVisualElementTransform } from './visualEditorLogic';
import { DEFAULT_SIDEBAR_LAYOUT_CONFIG } from './sidebarLayoutLogic';

test('normalizeVisualElementTransform preserves textOverride, originalText, hidden, and elementLabel', () => {
  const onlyText = normalizeVisualElementTransform({
    dx: 0,
    dy: 0,
    textOverride: 'Новый заголовок',
    originalText: 'Старый заголовок',
    elementLabel: 'Заголовок',
  });
  assert.ok(onlyText);
  assert.equal(onlyText.textOverride, 'Новый заголовок');
  assert.equal(onlyText.originalText, 'Старый заголовок');
  assert.equal(onlyText.elementLabel, 'Заголовок');

  const onlyHidden = normalizeVisualElementTransform({
    dx: 0,
    dy: 0,
    hidden: true,
    elementLabel: 'Блок дня',
  });
  assert.ok(onlyHidden);
  assert.equal(onlyHidden.hidden, true);
  assert.equal(onlyHidden.elementLabel, 'Блок дня');
});

test('buildEditorChangeCards creates K1/K2 codes, lists hidden elements, and generates readable markdown snapshot', () => {
  const layoutByTab = {
    today: {
      'title-1': {
        dx: 0,
        dy: 0,
        textOverride: 'Мой день',
        originalText: 'Сегодня и пары',
        elementLabel: 'Заголовок дня',
      },
      'block-2': {
        dx: 0,
        dy: 0,
        hidden: true,
        originalText: 'Статистика',
        elementLabel: 'Блок статистики',
      },
    },
  };

  const hidden = listHiddenVisualElements(layoutByTab);
  assert.equal(hidden.length, 1);
  assert.equal(hidden[0].label, 'Блок статистики');

  const cards = buildEditorChangeCards({
    layoutByTab,
    customTabLabels: {},
    defaultTabLabels: { today: 'Сегодня и пары' },
    sidebarLayout: DEFAULT_SIDEBAR_LAYOUT_CONFIG,
    defaultSidebarLayout: DEFAULT_SIDEBAR_LAYOUT_CONFIG,
  });

  assert.equal(cards.length, 2);
  assert.equal(cards[0].code, 'K1');
  assert.equal(cards[0].kind, 'text');
  assert.equal(cards[1].code, 'K2');
  assert.equal(cards[1].kind, 'hide');

  const md = formatEditorSnapshotMarkdown({
    appVersion: '1.7.0',
    savedAtIso: '2026-12-23T13:20:00Z',
    cards,
    cardNotes: { [cards[0].id]: 'Сделал короче для телефона' },
    generalWishes: 'Свяжи K1 и K2 аккуратнее',
  });

  assert.ok(md.includes('PROJECT_RULES.md'));
  assert.ok(md.includes('K1 · Заголовок дня'));
  assert.ok(md.includes('Сделал короче для телефона'));
  assert.ok(md.includes('Свяжи K1 и K2 аккуратнее'));
  assert.ok(md.includes('```json'));

  const prompt = buildEditorPromptPointer(cards.length);
  assert.ok(prompt.includes('AI_EDITOR_CHANGES.md'));
  assert.ok(prompt.includes('PROJECT_RULES.md'));
  assert.ok(prompt.includes('K1–K2'));
});
