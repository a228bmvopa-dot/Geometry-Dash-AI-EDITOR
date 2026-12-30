import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChunkRanges,
  clearCachedExeFile,
  formatBytesRu,
  getCachedExeFile,
  getCachedExeObjectUrl,
  hexFromArrayBuffer,
  hydrateCachedExeFile,
  recordCachedExeSave,
  setCachedExeEntry,
} from './chunkedDownload';

test('buildChunkRanges splits total size evenly and clamps last chunk', () => {
  const ranges = buildChunkRanges(10, 4);
  assert.deepEqual(ranges, [
    { index: 0, start: 0, end: 3 },
    { index: 1, start: 4, end: 7 },
    { index: 2, start: 8, end: 9 },
  ]);
  assert.deepEqual(buildChunkRanges(0, 4), []);
  assert.throws(() => buildChunkRanges(10, 0));
});

test('formatBytesRu renders Russian KB and MB strings', () => {
  assert.equal(formatBytesRu(0), '0 МБ');
  assert.equal(formatBytesRu(2048), '2 КБ');
  assert.equal(formatBytesRu(5 * 1024 * 1024), '5,0 МБ');
});

test('hexFromArrayBuffer encodes lowercase hex bytes', () => {
  const bytes = new Uint8Array([0x00, 0x0a, 0xff, 0x12]);
  assert.equal(hexFromArrayBuffer(bytes.buffer), '000aff12');
});

test('completed EXE cache lookup and clear lifecycle', () => {
  clearCachedExeFile('setup');
  assert.equal(getCachedExeFile('setup'), null);
  assert.equal(getCachedExeObjectUrl('setup'), null);
  assert.equal(recordCachedExeSave('setup'), null);
});

test('persistent objectUrl is reused for same blob and revoked on replace or clear', () => {
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  const created: string[] = [];
  const revoked: string[] = [];
  let seq = 0;

  URL.createObjectURL = () => {
    seq += 1;
    const url = `blob:test-${seq}`;
    created.push(url);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };

  try {
    clearCachedExeFile('setup');
    const blob1 = new Blob(['exe-v1'], { type: 'application/octet-stream' });
    const entry1 = setCachedExeEntry({
      variant: 'setup',
      fileName: 'DnevnikDZ-Setup-v1.9.0.exe',
      size: blob1.size,
      sha256: 'abc',
      totalChunks: 1,
      blob: blob1,
      saveCount: 1,
    });

    assert.equal(entry1.objectUrl, 'blob:test-1');
    assert.equal(getCachedExeObjectUrl('setup'), 'blob:test-1');
    assert.equal(created.length, 1);

    const saved = recordCachedExeSave('setup');
    assert.equal(saved?.saveCount, 2);
    assert.equal(saved?.objectUrl, 'blob:test-1');
    assert.equal(created.length, 1);
    assert.equal(revoked.length, 0);

    // Replacing same blob keeps same objectUrl
    const sameBlobEntry = setCachedExeEntry({
      variant: 'setup',
      fileName: 'DnevnikDZ-Setup-v1.9.0.exe',
      size: blob1.size,
      sha256: 'abc',
      totalChunks: 1,
      blob: blob1,
      saveCount: 2,
    });
    assert.equal(sameBlobEntry.objectUrl, 'blob:test-1');
    assert.equal(revoked.length, 0);

    // Replacing with a new blob revokes the previous objectUrl
    const blob2 = new Blob(['exe-v2'], { type: 'application/octet-stream' });
    const entry2 = setCachedExeEntry({
      variant: 'setup',
      fileName: 'DnevnikDZ-Setup-v1.9.1.exe',
      size: blob2.size,
      sha256: 'def',
      totalChunks: 1,
      blob: blob2,
      saveCount: 1,
    });
    assert.equal(entry2.objectUrl, 'blob:test-2');
    assert.deepEqual(revoked, ['blob:test-1']);

    clearCachedExeFile('setup');
    assert.deepEqual(revoked, ['blob:test-1', 'blob:test-2']);
    assert.equal(getCachedExeFile('setup'), null);
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
  }
});

test('hydrateCachedExeFile gracefully returns null when IndexedDB is unavailable', async () => {
  clearCachedExeFile('setup');
  const hydrated = await hydrateCachedExeFile('setup');
  assert.equal(hydrated, null);
});
