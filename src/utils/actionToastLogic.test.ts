import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_TOAST_DURATION_MS,
  extractParentFolder,
  formatLiveDateTimeRu,
  normalizeActionToast,
} from './actionToastLogic';

test('formatLiveDateTimeRu formats date and ticking seconds in Russian format', () => {
  const sample = new Date(2026, 11, 26, 9, 5, 7);
  assert.equal(formatLiveDateTimeRu(sample), '26.12.2026 · 09:05:07');
  assert.equal(formatLiveDateTimeRu(new Date('invalid')), '');
});

test('extractParentFolder handles Windows, POSIX and relative paths', () => {
  assert.equal(
    extractParentFolder('C:\\Users\\kobyz\\Downloads\\log.txt'),
    'C:\\Users\\kobyz\\Downloads'
  );
  assert.equal(extractParentFolder('C:\\file.txt'), 'C:\\');
  assert.equal(extractParentFolder('/home/user/notes/hw.pdf'), '/home/user/notes');
  assert.equal(extractParentFolder('hw.txt'), '.');
  assert.equal(extractParentFolder('   '), '');
});

test('normalizeActionToast applies defaults and rejects empty messages', () => {
  assert.equal(normalizeActionToast({ message: '   ' }), null);
  const item = normalizeActionToast(
    { message: '  Сохранено в папку  ', folderPath: 'C:\\Temp' },
    1000
  );
  assert.ok(item);
  assert.equal(item.message, 'Сохранено в папку');
  assert.equal(item.durationMs, ACTION_TOAST_DURATION_MS);
  assert.equal(item.openLabel, 'Открыть');
  assert.equal(item.folderPath, 'C:\\Temp');
  assert.equal(item.createdAt, 1000);
});
