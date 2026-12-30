import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendLogEntry,
  formatSessionLogText,
  installSafeFetchInterceptor,
  makeSessionLogFilename,
  sanitizeLogDetails,
  type SessionLogEntry,
} from './sessionLogger';
import { APP_VERSION_TAG } from './storageMigration';

test('appendLogEntry appends entries and caps array at maxEntries', () => {
  let list: SessionLogEntry[] = [];
  for (let i = 1; i <= 5; i += 1) {
    list = appendLogEntry(
      list,
      {
        id: `e-${i}`,
        timestamp: `2026-12-02T10:00:0${i}.000Z`,
        level: 'action',
        category: 'test',
        message: `step ${i}`,
      },
      3
    );
  }
  assert.equal(list.length, 3);
  assert.deepEqual(
    list.map((e) => e.id),
    ['e-3', 'e-4', 'e-5']
  );
});

test('sanitizeLogDetails redacts base64/secret strings and truncates long strings cleanly', () => {
  const longText = 'a'.repeat(700);
  const res = sanitizeLogDetails({
    base64Data: 'JVBERi0xLjQK...',
    apiKey: 'secret123',
    note: longText,
  }) as Record<string, string>;

  assert.match(res.base64Data, /^\[redacted:/);
  assert.match(res.apiKey, /^\[redacted:/);
  assert.ok(res.note.length < 600);
  assert.match(res.note, /\[truncated 200 chars\]/);
});

test('formatSessionLogText includes metadata, state snapshot, and chronological entries', () => {
  const txt = formatSessionLogText({
    meta: {
      sessionId: 'ses-test-1',
      startedAt: '2026-12-02T10:00:00.000Z',
      userAgent: 'TestBrowser',
      viewport: '1440x900',
      url: 'http://localhost:3000/',
    },
    exportedAt: '2026-12-02T10:05:00.000Z',
    stateSnapshot: {
      groupName: 'ТМ 425',
      activeTab: 'settings',
      homeworkCount: 10,
    },
    entries: [
      {
        id: '1',
        timestamp: '2026-12-02T10:00:01.000Z',
        level: 'nav',
        category: 'tab',
        message: 'Переход на вкладку settings',
      },
      {
        id: '2',
        timestamp: '2026-12-02T10:01:00.000Z',
        level: 'error',
        category: 'fetch',
        message: 'POST /api/schedule/parse -> 500',
        details: { durationMs: 120 },
      },
    ],
  });

  assert.match(txt, /ID сессии:\s+ses-test-1/);
  assert.match(txt, /"groupName": "ТМ 425"/);
  assert.match(txt, /\[NAV\] \[tab\] Переход на вкладку settings/);
  assert.match(txt, /\[ERROR\] \[fetch\] POST \/api\/schedule\/parse -> 500/);
  assert.equal(makeSessionLogFilename('2026-12-02T10:05:12.345Z'), `dnevnik-dz-session-${APP_VERSION_TAG}-2026-12-02_10-05-12.txt`);
});

test('installSafeFetchInterceptor handles getter-only fetch on own property and prototype without throwing', async () => {
  const baseFetch = (async () => new Response('ok')) as unknown as typeof fetch;

  // 1. Prototype has getter-only fetch (like some browser/Window implementations)
  const proto = {};
  Object.defineProperty(proto, 'fetch', {
    get() {
      return baseFetch;
    },
  });
  const winProtoGetter = Object.create(proto) as { fetch: typeof fetch };
  const ok1 = installSafeFetchInterceptor(winProtoGetter, (orig) => {
    return (async (input, init) => {
      return orig(input, init);
    }) as typeof fetch;
  });
  assert.equal(ok1, true);
  assert.equal(typeof winProtoGetter.fetch, 'function');

  // 2. Own property is getter-only and configurable
  const winOwnConfigurable: { fetch?: typeof fetch } = {};
  Object.defineProperty(winOwnConfigurable, 'fetch', {
    get() {
      return baseFetch;
    },
    configurable: true,
  });
  const ok2 = installSafeFetchInterceptor(winOwnConfigurable, (orig) => orig);
  assert.equal(ok2, true);

  // 3. Own property is getter-only and non-configurable -> does not throw, returns false gracefully
  const winFrozen: { fetch?: typeof fetch } = {};
  Object.defineProperty(winFrozen, 'fetch', {
    get() {
      return baseFetch;
    },
    configurable: false,
  });
  const ok3 = installSafeFetchInterceptor(winFrozen, (orig) => orig);
  assert.equal(ok3, false);
});

