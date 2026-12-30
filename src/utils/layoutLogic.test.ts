import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  DEFAULT_TAB_BLOCKS,
  moveBlockInOrder,
  normalizeTabBlockLayout,
} from './layoutLogic';
import {
  generateAccentShadeVars,
  generateCustomThemeSlateVars,
  isHexColorDark,
} from './colorPalette';
import { extractSpreadsheetAsTableText, isExcelFile } from './excelParser';

test('block reorder moves up/down, drags, and normalizes missing defaults cleanly', () => {
  const baseOrder = DEFAULT_TAB_BLOCKS.today.map((b) => b.id);
  const movedDown = moveBlockInOrder(baseOrder, baseOrder[0], 'down');
  assert.equal(movedDown[0], baseOrder[1]);
  assert.equal(movedDown[1], baseOrder[0]);

  const movedUp = moveBlockInOrder(movedDown, baseOrder[0], 'up');
  assert.deepEqual(movedUp, baseOrder);

  const normalized = normalizeTabBlockLayout('today', {
    order: ['lessonsList'],
    hidden: ['toolbar', 'nonExistent'],
  });
  assert.deepEqual(normalized.order, ['lessonsList', 'toolbar', 'liveSummary']);
  assert.deepEqual(normalized.hidden, ['toolbar']);
});

test('colorPalette generates full 50..950 accent scale and theme contrast variables', () => {
  const shades = generateAccentShadeVars('#e11d48');
  assert.equal(shades['--color-blue-600'], '#e11d48');
  assert.ok(shades['--color-blue-50'].startsWith('#'));
  assert.ok(shades['--color-blue-950'].startsWith('#'));

  assert.equal(isHexColorDark('#0f172a'), true);
  assert.equal(isHexColorDark('#f8fafc'), false);

  const darkThemeVars = generateCustomThemeSlateVars({
    bg: '#10141c',
    card: '#1a202c',
    text: '#f8fafc',
  });
  assert.equal(darkThemeVars['--color-slate-950'], '#10141c');
  assert.equal(darkThemeVars['--color-slate-900'], '#1a202c');
  assert.equal(darkThemeVars['--color-slate-100'], '#f8fafc');
});

test('excelParser reads xlsx buffer into readable multi-sheet table text', () => {
  assert.equal(isExcelFile('timetable.xlsx', ''), true);
  assert.equal(isExcelFile('schedule.pdf', 'application/pdf'), false);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Время', 'Понедельник', 'Кабинет'],
    ['09:00-10:30', 'Математика', '204'],
    ['10:40-12:10', 'Физика', '301'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, '8А класс');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const text = extractSpreadsheetAsTableText(buf);
  assert.match(text, /=== Лист: 8А класс ===/);
  assert.match(text, /Математика \| 204/);
  assert.match(text, /Физика \| 301/);
});
