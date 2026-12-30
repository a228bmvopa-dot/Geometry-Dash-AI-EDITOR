import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiBridgeSystemPrompt,
  isSafeRelativeWorkspacePath,
  parseAiActionsFromText,
} from './aiActionBridge';

test('isSafeRelativeWorkspacePath accepts safe relative paths and rejects traversal/absolute', () => {
  assert.equal(isSafeRelativeWorkspacePath('notes.txt'), true);
  assert.equal(isSafeRelativeWorkspacePath('math/dz1.md'), true);
  assert.equal(isSafeRelativeWorkspacePath('../secret.txt'), false);
  assert.equal(isSafeRelativeWorkspacePath('a/../../etc/passwd'), false);
  assert.equal(isSafeRelativeWorkspacePath('/etc/passwd'), false);
  assert.equal(isSafeRelativeWorkspacePath('C:\\Windows\\System32'), false);
  assert.equal(isSafeRelativeWorkspacePath('\\\\server\\share\\file.txt'), false);
  assert.equal(isSafeRelativeWorkspacePath(''), false);
});

test('parseAiActionsFromText extracts valid homework, grade, and safe PC actions', () => {
  const reply = [
    'Добавил задачу и подготовил файл:',
    '```dnevnik-action',
    JSON.stringify([
      {
        type: 'add_task',
        category: 'debt',
        subject: 'Материаловедение',
        title: 'Сдать 2 практические',
        dueDate: '2026-12-22',
        count: 2,
        priority: 'Срочно',
      },
      { type: 'set_grade', match: 'Тех маш', grade: '5' },
      { type: 'pc_write_file', relativePath: 'notes/summary.txt', content: 'Тезисы' },
      // Invalid traversal should be skipped silently
      { type: 'pc_read_file', relativePath: '../passwords.txt' },
      // Unknown action should be skipped
      { type: 'shell_exec', cmd: 'rm -rf /' },
    ]),
    '```',
  ].join('\n');

  const actions = parseAiActionsFromText(reply);
  assert.equal(actions.length, 3);
  assert.equal(actions[0].type, 'add_task');
  assert.equal(actions[0].payload.category, 'debt');
  assert.equal(actions[0].payload.count, 2);
  assert.equal(actions[0].requiresPc, false);

  assert.equal(actions[1].type, 'set_grade');
  assert.equal(actions[1].payload.grade, '5');

  assert.equal(actions[2].type, 'pc_write_file');
  assert.equal(actions[2].requiresPc, true);
  assert.equal(actions[2].payload.relativePath, 'notes/summary.txt');
});

test('parseAiActionsFromText handles broken JSON gracefully', () => {
  const actions = parseAiActionsFromText('```dnevnik-action\n{bad json\n```');
  assert.deepEqual(actions, []);
});

test('parseAiActionsFromText accepts bare JSON arrays and generic ```json blocks', () => {
  const bare = 'Вот команда:\n[{"type":"add_task","subject":"Физика","title":"Лабораторная 4"}]';
  const bareActions = parseAiActionsFromText(bare);
  assert.equal(bareActions.length, 1);
  assert.equal(bareActions[0].type, 'add_task');
  assert.equal(bareActions[0].payload.subject, 'Физика');

  const fenced = '```json\n{"type":"complete_task","match":"Физика","status":"Сдано"}\n```';
  const fencedActions = parseAiActionsFromText(fenced);
  assert.equal(fencedActions.length, 1);
  assert.equal(fencedActions[0].type, 'complete_task');
});

test('buildAiBridgeSystemPrompt includes schedule, tasks, and command format', () => {
  const prompt = buildAiBridgeSystemPrompt({
    todayIso: '2026-12-19',
    groupName: 'ТМ 425',
    todayLessons: [],
    homeworkItems: [],
    lectures: [],
    hasPcWorkspace: true,
  });
  assert.match(prompt, /2026-12-19/);
  assert.match(prompt, /ТМ 425/);
  assert.match(prompt, /dnevnik-action/);
  assert.match(prompt, /pc_list_files/);
});
