import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INSTITUTION_PROFILE,
  getDefaultTabLabels,
  getPresetProfile,
  normalizeCustomTabLabels,
  normalizeInstitutionProfile,
  pluralLessonUnit,
  resolveTabLabel,
} from './institutionLogic';

test('institution presets adapt lesson unit, educator, group label, and tab titles', () => {
  const school = getPresetProfile('school');
  assert.equal(school.unitSingular, 'урок');
  assert.equal(school.groupLabel, 'Класс');
  assert.equal(school.educatorLabel, 'Учитель');
  assert.equal(pluralLessonUnit(1, school), '1 урок');
  assert.equal(pluralLessonUnit(3, school), '3 урока');
  assert.equal(pluralLessonUnit(5, school), '5 уроков');

  const gym = getPresetProfile('gymnasium');
  assert.equal(gym.activitiesTitle, 'Дела в гимназии');
  assert.equal(getDefaultTabLabels(gym).today, 'Уроки');

  const custom = normalizeInstitutionProfile({
    preset: 'custom',
    name: 'IT Школа №7',
    unitSingular: 'занятие',
    unitGenitive: 'занятия',
    unitPlural: 'занятий',
  });
  assert.equal(custom.name, 'IT Школа №7');
  assert.equal(custom.activitiesTitle, 'Дела (IT Школа №7)');
  assert.equal(pluralLessonUnit(2, custom), '2 занятия');
});

test('custom tab labels override default institution tab titles cleanly', () => {
  const labels = normalizeCustomTabLabels({
    today: 'Мой день',
    homework: 'Домашка',
    unknownKey: 'Ignored',
  });
  assert.equal(
    resolveTabLabel('today', labels, DEFAULT_INSTITUTION_PROFILE),
    'Мой день'
  );
  assert.equal(
    resolveTabLabel('todayTasks', labels, DEFAULT_INSTITUTION_PROFILE),
    'Приоритеты'
  );
  assert.equal(
    resolveTabLabel('homework', labels, DEFAULT_INSTITUTION_PROFILE),
    'Домашка'
  );
});
