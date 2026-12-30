import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CHANGELOG_RELEASES,
  bumpSemver,
  compareSemverDesc,
  mergeChangelogReleases,
  normalizeCustomReleases,
  verifyAdminPasscode,
} from './changelogLogic';

test('bumpSemver increments major, minor, and patch according to SemVer 2.0.0', () => {
  assert.equal(bumpSemver('1.4.5', 'patch'), '1.4.6');
  assert.equal(bumpSemver('1.4.5', 'minor'), '1.5.0');
  assert.equal(bumpSemver('1.4.5', 'major'), '2.0.0');
  assert.equal(bumpSemver('v1.5.0', 'minor'), '1.6.0');
});

test('compareSemverDesc sorts newest numeric versions first', () => {
  const list = ['1.4.0', '1.10.0', '2.0.0', '1.4.2', '1.5.0'];
  list.sort(compareSemverDesc);
  assert.deepEqual(list, ['2.0.0', '1.10.0', '1.5.0', '1.4.2', '1.4.0']);
});

test('verifyAdminPasscode accepts only the configured passcode via SHA-256 hash', async () => {
  assert.equal(await verifyAdminPasscode('14881488'), true);
  assert.equal(await verifyAdminPasscode('  14881488  '), true);
  assert.equal(await verifyAdminPasscode('1488'), false);
  assert.equal(await verifyAdminPasscode(''), false);
  assert.equal(await verifyAdminPasscode('wrong-pass'), false);
});

test('mergeChangelogReleases appends custom entries and sorts releases newest first', () => {
  const custom = normalizeCustomReleases([
    {
      version: '2.1.1',
      date: '2026-12-26',
      bump: 'patch',
      summary: 'Тестовый патч',
      entries: [{ id: 'c1', number: 1, title: 'Правка', description: 'Описание', category: 'fixed' }],
    },
    {
      version: '1.5.0',
      date: '2026-12-21',
      bump: 'minor',
      summary: '',
      entries: [{ id: 'c2', number: 99, title: 'Доп. пункт', description: 'Тест', category: 'added' }],
    },
    { version: 'bad-ver', entries: [{ title: 'skip' }] },
  ]);

  assert.equal(custom.length, 2);
  const merged = mergeChangelogReleases(INITIAL_CHANGELOG_RELEASES, custom);
  assert.equal(merged[0].version, '2.1.1');
  const v150 = merged.find((r) => r.version === '1.5.0');
  assert.ok(v150);
  assert.equal(v150.entries.at(-1)?.title, 'Доп. пункт');
  assert.equal(v150.entries.at(-1)?.number, v150.entries.length);
});
