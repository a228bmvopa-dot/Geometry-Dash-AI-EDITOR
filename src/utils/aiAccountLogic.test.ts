import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyAiAccountMap,
  formatAiStatusBadgeText,
  normalizeAiAccountStatusMap,
  normalizeGoogleAccountState,
  resolveEffectiveAiStatuses,
} from './aiAccountLogic';
import { getAppFontOption, normalizeAppFontId } from './fontConfig';

test('normalizeGoogleAccountState validates fields safely', () => {
  const linked = normalizeGoogleAccountState({
    signedIn: false,
    email: 'student@gmail.com',
    displayName: 'Иван',
    source: 'manual',
    sharedSessionActive: true,
  });
  assert.equal(linked.signedIn, true);
  assert.equal(linked.email, 'student@gmail.com');
  assert.equal(linked.sharedSessionActive, true);

  const empty = normalizeGoogleAccountState(null);
  assert.equal(empty.signedIn, false);
  assert.equal(empty.email, '');
});

test('resolveEffectiveAiStatuses inherits Google email for Gemini in shared session', () => {
  const manual = createEmptyAiAccountMap();
  manual.deepseek = { signedIn: true, accountLabel: '+79990001122', source: 'manual' };

  const effective = resolveEffectiveAiStatuses(
    manual,
    {
      claude: { signedIn: true, accountLabel: '', source: 'desktop_session' },
    },
    {
      signedIn: true,
      email: '92tinkerskoe@gmail.com',
      displayName: '',
      source: 'desktop_session',
      sharedSessionActive: true,
    }
  );

  assert.equal(effective.deepseek.signedIn, true);
  assert.equal(effective.deepseek.accountLabel, '+79990001122');

  assert.equal(effective.gemini.signedIn, true);
  assert.equal(effective.gemini.accountLabel, '92tinkerskoe@gmail.com');

  assert.equal(effective.claude.signedIn, true);
  assert.equal(effective.claude.accountLabel, '92tinkerskoe@gmail.com');

  assert.equal(effective.chatgpt.signedIn, false);
  assert.equal(effective.chatgpt.accountLabel, '');
});

test('formatAiStatusBadgeText and normalizeAiAccountStatusMap', () => {
  assert.equal(formatAiStatusBadgeText(true), 'Вход выполнен');
  assert.equal(formatAiStatusBadgeText(false), 'Не выполнен');
  const norm = normalizeAiAccountStatusMap({
    gemini: { signedIn: true, accountLabel: '  a@b.ru  ', source: 'manual' },
  });
  assert.equal(norm.gemini.accountLabel, 'a@b.ru');
  assert.equal(norm.chatgpt.signedIn, false);
});

test('fontConfig normalizes unknown fonts to jakarta default', () => {
  assert.equal(normalizeAppFontId('inter'), 'inter');
  assert.equal(normalizeAppFontId('jetbrains-mono'), 'jetbrains-mono');
  assert.equal(normalizeAppFontId('nonexistent'), 'jakarta');
  assert.match(getAppFontOption('manrope').cssFamily, /Manrope/);
});
