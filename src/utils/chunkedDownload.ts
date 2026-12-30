import { getApiBaseUrl } from './desktopBridge';

export type ExeVariant = 'setup';

export type ChunkDownloadStatus =
  | 'idle'
  | 'downloading'
  | 'paused'
  | 'assembling'
  | 'done'
  | 'error';

export interface ChunkRange {
  index: number;
  start: number;
  end: number;
}

export interface ExeFileInfo {
  fileName: string;
  size: number;
  chunkSize: number;
  sha256: string;
}

export interface ChunkDownloadProgress {
  variant: ExeVariant;
  fileName: string;
  status: ChunkDownloadStatus;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  speedBytesPerSec: number;
  completedChunks: number;
  totalChunks: number;
  saveCount?: number;
  fromCache?: boolean;
  persisted?: boolean;
  errorMessage?: string;
}

export function buildChunkRanges(totalSize: number, chunkSize: number): ChunkRange[] {
  if (!Number.isFinite(totalSize) || totalSize <= 0) return [];
  if (!Number.isFinite(chunkSize) || chunkSize <= 0) {
    throw new Error('Chunk size must be positive.');
  }
  const ranges: ChunkRange[] = [];
  let index = 0;
  for (let start = 0; start < totalSize; start += chunkSize) {
    const end = Math.min(start + chunkSize - 1, totalSize - 1);
    ranges.push({ index, start, end });
    index += 1;
  }
  return ranges;
}

export function formatBytesRu(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 МБ';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) {
    return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  }
  return `${mb.toFixed(1).replace('.', ',')} МБ`;
}

export function hexFromArrayBuffer(buffer: ArrayBuffer): string {
  const view = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < view.length; i += 1) {
    out += view[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function sleepWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export interface CachedExeFile {
  variant: ExeVariant;
  fileName: string;
  size: number;
  sha256: string;
  totalChunks: number;
  blob: Blob;
  saveCount: number;
  objectUrl: string | null;
  persisted: boolean;
}

interface StoredExeRecord {
  variant: ExeVariant;
  fileName: string;
  size: number;
  sha256: string;
  totalChunks: number;
  saveCount: number;
  blob: Blob;
}

interface StoredExeMeta {
  variant: ExeVariant;
  saveCount: number;
}

const EXE_IDB_NAME = 'dnevnik-dz-exe-cache';
const EXE_IDB_VERSION = 1;
const EXE_IDB_FILES_STORE = 'exeFiles';
const EXE_IDB_META_STORE = 'exeMeta';

const completedExeCache = new Map<ExeVariant, CachedExeFile>();
const pendingHydrations = new Map<ExeVariant, Promise<CachedExeFile | null>>();

function createSafeObjectUrl(blob: Blob): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  try {
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function revokeSafeObjectUrl(objectUrl: string | null | undefined): void {
  if (!objectUrl) return;
  if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  try {
    URL.revokeObjectURL(objectUrl);
  } catch {
    // Ignore environments where revokeObjectURL is unavailable.
  }
}

function ensureCachedExeObjectUrl(entry: CachedExeFile): string | null {
  if (entry.objectUrl) return entry.objectUrl;
  const created = createSafeObjectUrl(entry.blob);
  entry.objectUrl = created;
  return created;
}

function getIndexedDbFactory(): IDBFactory | null {
  if (typeof indexedDB === 'undefined') return null;
  return indexedDB;
}

function openExeCacheDb(): Promise<IDBDatabase | null> {
  const factory = getIndexedDbFactory();
  if (!factory) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = factory.open(EXE_IDB_NAME, EXE_IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(EXE_IDB_FILES_STORE)) {
          db.createObjectStore(EXE_IDB_FILES_STORE, { keyPath: 'variant' });
        }
        if (!db.objectStoreNames.contains(EXE_IDB_META_STORE)) {
          db.createObjectStore(EXE_IDB_META_STORE, { keyPath: 'variant' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveCachedExeToIdb(entry: CachedExeFile): Promise<boolean> {
  const db = await openExeCacheDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([EXE_IDB_FILES_STORE, EXE_IDB_META_STORE], 'readwrite');
      const filesStore = tx.objectStore(EXE_IDB_FILES_STORE);
      const metaStore = tx.objectStore(EXE_IDB_META_STORE);

      const record: StoredExeRecord = {
        variant: entry.variant,
        fileName: entry.fileName,
        size: entry.size,
        sha256: entry.sha256,
        totalChunks: entry.totalChunks,
        saveCount: entry.saveCount,
        blob: entry.blob,
      };
      const meta: StoredExeMeta = {
        variant: entry.variant,
        saveCount: entry.saveCount,
      };

      filesStore.put(record);
      metaStore.put(meta);

      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(false);
    }
  });
}

async function updateCachedExeSaveCountInIdb(
  variant: ExeVariant,
  saveCount: number
): Promise<void> {
  const db = await openExeCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(EXE_IDB_META_STORE, 'readwrite');
      const meta: StoredExeMeta = { variant, saveCount };
      tx.objectStore(EXE_IDB_META_STORE).put(meta);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

async function loadCachedExeFromIdb(variant: ExeVariant): Promise<StoredExeRecord | null> {
  const db = await openExeCacheDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([EXE_IDB_FILES_STORE, EXE_IDB_META_STORE], 'readonly');
      const fileReq = tx.objectStore(EXE_IDB_FILES_STORE).get(variant);
      const metaReq = tx.objectStore(EXE_IDB_META_STORE).get(variant);

      let fileRecord: StoredExeRecord | undefined;
      let metaRecord: StoredExeMeta | undefined;

      fileReq.onsuccess = () => {
        fileRecord = fileReq.result as StoredExeRecord | undefined;
      };
      metaReq.onsuccess = () => {
        metaRecord = metaReq.result as StoredExeMeta | undefined;
      };

      tx.oncomplete = () => {
        db.close();
        if (
          !fileRecord ||
          typeof fileRecord.fileName !== 'string' ||
          !(fileRecord.blob instanceof Blob) ||
          fileRecord.blob.size <= 0
        ) {
          resolve(null);
          return;
        }
        const saveCount =
          typeof metaRecord?.saveCount === 'number' && metaRecord.saveCount > 0
            ? metaRecord.saveCount
            : Math.max(1, Number(fileRecord.saveCount) || 1);
        resolve({
          ...fileRecord,
          size: typeof fileRecord.size === 'number' && fileRecord.size > 0
            ? fileRecord.size
            : fileRecord.blob.size,
          totalChunks: Math.max(1, Number(fileRecord.totalChunks) || 1),
          sha256: typeof fileRecord.sha256 === 'string' ? fileRecord.sha256 : '',
          saveCount,
        });
      };
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
      tx.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(null);
    }
  });
}

async function clearCachedExeFromIdb(variant: ExeVariant): Promise<void> {
  const db = await openExeCacheDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([EXE_IDB_FILES_STORE, EXE_IDB_META_STORE], 'readwrite');
      tx.objectStore(EXE_IDB_FILES_STORE).delete(variant);
      tx.objectStore(EXE_IDB_META_STORE).delete(variant);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

export function setCachedExeEntry(
  entry: Omit<CachedExeFile, 'objectUrl' | 'persisted'> & {
    objectUrl?: string | null;
    persisted?: boolean;
  },
  options?: { persistToIdb?: boolean; onPersisted?: (persisted: boolean) => void }
): CachedExeFile {
  const existing = completedExeCache.get(entry.variant);
  let objectUrl: string | null;
  if (existing && existing.blob === entry.blob && existing.objectUrl) {
    objectUrl = existing.objectUrl;
  } else {
    if (existing?.objectUrl && existing.objectUrl !== entry.objectUrl) {
      revokeSafeObjectUrl(existing.objectUrl);
    }
    objectUrl = entry.objectUrl ?? createSafeObjectUrl(entry.blob);
  }

  const stored: CachedExeFile = {
    variant: entry.variant,
    fileName: entry.fileName,
    size: entry.size,
    sha256: entry.sha256,
    totalChunks: Math.max(1, entry.totalChunks),
    blob: entry.blob,
    saveCount: Math.max(0, entry.saveCount),
    objectUrl,
    persisted: entry.persisted ?? false,
  };
  completedExeCache.set(entry.variant, stored);

  if (options?.persistToIdb) {
    void saveCachedExeToIdb(stored).then((ok) => {
      const current = completedExeCache.get(entry.variant);
      if (current && current.blob === stored.blob) {
        current.persisted = ok;
        options.onPersisted?.(ok);
      }
    });
  }

  return stored;
}

export function getCachedExeFile(variant: ExeVariant): CachedExeFile | null {
  const entry = completedExeCache.get(variant) ?? null;
  if (!entry) return null;
  ensureCachedExeObjectUrl(entry);
  return entry;
}

export function getCachedExeObjectUrl(variant: ExeVariant): string | null {
  const entry = completedExeCache.get(variant);
  if (!entry) return null;
  return ensureCachedExeObjectUrl(entry);
}

export function recordCachedExeSave(variant: ExeVariant): CachedExeFile | null {
  const entry = completedExeCache.get(variant);
  if (!entry) return null;
  entry.saveCount += 1;
  ensureCachedExeObjectUrl(entry);
  if (entry.persisted) {
    void updateCachedExeSaveCountInIdb(variant, entry.saveCount);
  }
  return entry;
}

export function hydrateCachedExeFile(variant: ExeVariant): Promise<CachedExeFile | null> {
  const existing = getCachedExeFile(variant);
  if (existing) {
    return Promise.resolve(existing);
  }
  const inFlight = pendingHydrations.get(variant);
  if (inFlight) {
    return inFlight;
  }

  const promise = loadCachedExeFromIdb(variant)
    .then((record) => {
      if (!record) return null;
      // Do not overwrite a newer download that completed while IndexedDB was loading.
      const current = getCachedExeFile(variant);
      if (current) return current;
      return setCachedExeEntry(
        {
          variant: record.variant,
          fileName: record.fileName,
          size: record.size,
          sha256: record.sha256,
          totalChunks: record.totalChunks,
          blob: record.blob,
          saveCount: record.saveCount,
          persisted: true,
        },
        { persistToIdb: false }
      );
    })
    .finally(() => {
      pendingHydrations.delete(variant);
    });

  pendingHydrations.set(variant, promise);
  return promise;
}

export function clearCachedExeFile(variant: ExeVariant): void {
  const existing = completedExeCache.get(variant);
  if (existing?.objectUrl) {
    revokeSafeObjectUrl(existing.objectUrl);
  }
  completedExeCache.delete(variant);
  void clearCachedExeFromIdb(variant);
}

export function triggerBlobSave(
  blob: Blob,
  fileName: string,
  persistentObjectUrl?: string | null
): void {
  const objectUrl = persistentObjectUrl ?? createSafeObjectUrl(blob);
  if (!objectUrl) return;
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (!persistentObjectUrl) {
    window.setTimeout(() => {
      revokeSafeObjectUrl(objectUrl);
    }, 10 * 60_000);
  }
}

export interface ChunkedDownloaderSession {
  readonly variant: ExeVariant;
  startOrResume: (forceRedownload?: boolean) => Promise<void>;
  saveAgain: () => boolean;
  pause: () => void;
  cancel: () => void;
  isActive: () => boolean;
}

interface CreateChunkedDownloaderOptions {
  variant: ExeVariant;
  fallbackFileName: string;
  concurrency?: number;
  maxRetries?: number;
  onProgress: (progress: ChunkDownloadProgress) => void;
}

export function createChunkedExeDownloader(
  options: CreateChunkedDownloaderOptions
): ChunkedDownloaderSession {
  const {
    variant,
    fallbackFileName,
    concurrency = 2,
    maxRetries = 5,
    onProgress,
  } = options;

  let info: ExeFileInfo | null = null;
  let ranges: ChunkRange[] = [];
  let chunks: Array<ArrayBuffer | null> = [];
  let activeController: AbortController | null = null;
  let status: ChunkDownloadStatus = 'idle';
  let pausedByUser = false;
  let canceledByUser = false;
  let errorMessage: string | undefined;
  let startedAtMs = 0;
  let bytesAtStart = 0;
  let saveCount = 0;
  let fromCache = false;
  let cachedBlob: Blob | null = completedExeCache.get(variant)?.blob ?? null;

  const existingCache = completedExeCache.get(variant);
  if (existingCache) {
    info = {
      fileName: existingCache.fileName,
      size: existingCache.size,
      chunkSize: Math.ceil(existingCache.size / Math.max(1, existingCache.totalChunks)),
      sha256: existingCache.sha256,
    };
    saveCount = existingCache.saveCount;
    status = 'done';
    fromCache = true;
  }

  const getReceivedBytes = (): number => {
    if (status === 'done' && info) return info.size;
    let sum = 0;
    for (const c of chunks) {
      if (c) sum += c.byteLength;
    }
    return sum;
  };

  const getCompletedChunks = (): number => {
    if (status === 'done') {
      return ranges.length || completedExeCache.get(variant)?.totalChunks || 0;
    }
    let count = 0;
    for (const c of chunks) {
      if (c) count += 1;
    }
    return count;
  };

  const emit = (extraInFlightBytes = 0): void => {
    const totalBytes = info?.size ?? 0;
    const receivedBytes = Math.min(totalBytes || Infinity, getReceivedBytes() + extraInFlightBytes);
    const percent =
      status === 'done'
        ? 100
        : totalBytes > 0
          ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100))
          : 0;
    const elapsedSec = Math.max(0.25, (Date.now() - startedAtMs) / 1000);
    const speedBytesPerSec =
      status === 'downloading'
        ? Math.max(0, (receivedBytes - bytesAtStart) / elapsedSec)
        : 0;

    const cachedEntry = completedExeCache.get(variant);
    if (status === 'done' && cachedEntry) {
      saveCount = cachedEntry.saveCount;
    }

    onProgress({
      variant,
      fileName: info?.fileName ?? fallbackFileName,
      status,
      receivedBytes,
      totalBytes,
      percent,
      speedBytesPerSec,
      completedChunks: getCompletedChunks(),
      totalChunks: ranges.length || cachedEntry?.totalChunks || 0,
      saveCount,
      fromCache,
      persisted: cachedEntry?.persisted ?? false,
      errorMessage,
    });
  };

  const fetchJsonInfo = async (signal: AbortSignal): Promise<ExeFileInfo> => {
    const apiBase = getApiBaseUrl();
    const res = await fetch(`${apiBase}/api/download-exe/${variant}/info`, {
      method: 'GET',
      credentials: apiBase ? 'omit' : 'same-origin',
      cache: 'no-store',
      signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      if (contentType.includes('application/json')) {
        try {
          const errData = (await res.json()) as { error?: string };
          if (errData?.error) {
            throw new Error(errData.error);
          }
        } catch (inner) {
          if (inner instanceof Error && inner.message) throw inner;
        }
      }
      throw new Error(
        `Сервер вернул неожиданный ответ (${res.status}). Попробуйте обновить страницу.`
      );
    }
    if (!contentType.includes('application/json')) {
      throw new Error(
        `Сервер вернул неожиданный ответ (${res.status}). Откройте приложение в отдельной вкладке браузера.`
      );
    }
    const data = (await res.json()) as Partial<ExeFileInfo>;
    if (
      typeof data.fileName !== 'string' ||
      typeof data.size !== 'number' ||
      typeof data.chunkSize !== 'number' ||
      data.size <= 0 ||
      data.chunkSize <= 0
    ) {
      throw new Error('Некорректные данные о файле.');
    }
    return {
      fileName: data.fileName,
      size: data.size,
      chunkSize: data.chunkSize,
      sha256: typeof data.sha256 === 'string' ? data.sha256 : '',
    };
  };

  const fetchSingleChunk = async (
    range: ChunkRange,
    signal: AbortSignal,
    onInFlightDelta: (bytes: number) => void
  ): Promise<ArrayBuffer> => {
    const expectedLen = range.end - range.start + 1;
    const apiBase = getApiBaseUrl();
    const url = `${apiBase}/api/download-exe/${variant}/chunk?start=${range.start}&end=${range.end}`;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < maxRetries; attempt += 1) {
      if (signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      let reported = 0;
      try {
        const res = await fetch(url, {
          method: 'GET',
          credentials: apiBase ? 'omit' : 'same-origin',
          cache: 'no-store',
          signal,
        });
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error(`Ошибка загрузки фрагмента ${range.index + 1} (HTTP ${res.status}).`);
        }

        let buffer: ArrayBuffer;
        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader();
          const parts: Uint8Array[] = [];
          let totalRead = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              parts.push(value);
              totalRead += value.byteLength;
              reported += value.byteLength;
              onInFlightDelta(value.byteLength);
            }
          }
          const combined = new Uint8Array(totalRead);
          let offset = 0;
          for (const part of parts) {
            combined.set(part, offset);
            offset += part.byteLength;
          }
          buffer = combined.buffer;
        } else {
          buffer = await res.arrayBuffer();
          reported = buffer.byteLength;
          onInFlightDelta(buffer.byteLength);
        }

        if (buffer.byteLength !== expectedLen) {
          throw new Error(
            `Неполный фрагмент ${range.index + 1}: получено ${buffer.byteLength} из ${expectedLen} байт.`
          );
        }
        onInFlightDelta(-reported);
        return buffer;
      } catch (err) {
        if (reported > 0) {
          onInFlightDelta(-reported);
          reported = 0;
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        lastError = err;
        if (attempt < maxRetries - 1) {
          const backoffMs = Math.min(6000, 500 * Math.pow(2, attempt));
          await sleepWithSignal(backoffMs, signal);
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('Не удалось загрузить фрагмент файла.');
  };

  const triggerSave = (blob: Blob, fileName: string, persistentObjectUrl?: string | null): void => {
    triggerBlobSave(blob, fileName, persistentObjectUrl);
  };

  const saveAgain = (): boolean => {
    let entry = recordCachedExeSave(variant);
    if (!entry && cachedBlob) {
      entry = setCachedExeEntry(
        {
          variant,
          fileName: info?.fileName ?? fallbackFileName,
          size: info?.size ?? cachedBlob.size,
          sha256: info?.sha256 ?? '',
          totalChunks: ranges.length || 1,
          blob: cachedBlob,
          saveCount: saveCount + 1,
        },
        { persistToIdb: false }
      );
    }
    if (!entry) return false;
    saveCount = entry.saveCount;
    fromCache = true;
    status = 'done';
    cachedBlob = entry.blob;
    triggerSave(entry.blob, entry.fileName, entry.objectUrl);
    emit(0);
    return true;
  };

  const startOrResume = async (forceRedownload = false): Promise<void> => {
    if (status === 'downloading' || status === 'assembling') return;

    // If the verified file is already in memory and caller didn't explicitly ask to redownload,
    // save it immediately with zero network traffic!
    if (!forceRedownload && status === 'done' && saveAgain()) {
      return;
    }

    if (forceRedownload) {
      info = null;
      ranges = [];
      chunks = [];
      cachedBlob = null;
      saveCount = 0;
      fromCache = false;
      clearCachedExeFile(variant);
    }

    pausedByUser = false;
    canceledByUser = false;
    errorMessage = undefined;
    fromCache = false;
    status = 'downloading';

    const controller = new AbortController();
    activeController = controller;
    startedAtMs = Date.now();
    bytesAtStart = getReceivedBytes();
    let inFlightBytes = 0;
    let lastEmitMs = 0;

    const emitThrottled = (force = false): void => {
      const now = Date.now();
      if (force || now - lastEmitMs >= 120) {
        lastEmitMs = now;
        emit(inFlightBytes);
      }
    };

    try {
      emit(0);
      if (!info) {
        info = await fetchJsonInfo(controller.signal);
        ranges = buildChunkRanges(info.size, info.chunkSize);
        chunks = new Array<ArrayBuffer | null>(ranges.length).fill(null);
        emit(0);
      }

      const pending = ranges.filter((r) => chunks[r.index] === null);
      let cursor = 0;
      let workerError: unknown = null;

      const worker = async (): Promise<void> => {
        while (true) {
          if (workerError || controller.signal.aborted) return;
          const idx = cursor;
          cursor += 1;
          if (idx >= pending.length) return;
          const range = pending[idx];
          try {
            const buf = await fetchSingleChunk(range, controller.signal, (delta) => {
              inFlightBytes = Math.max(0, inFlightBytes + delta);
              emitThrottled(false);
            });
            chunks[range.index] = buf;
            emitThrottled(true);
          } catch (err) {
            if (!workerError) {
              workerError = err;
              controller.abort();
            }
            return;
          }
        }
      };

      const workerCount = Math.max(1, Math.min(concurrency, pending.length || 1));
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      if (workerError) throw workerError;
      if (controller.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      status = 'assembling';
      emit(0);

      const finalParts = chunks.filter((c): c is ArrayBuffer => c !== null);
      const blob = new Blob(finalParts, { type: 'application/octet-stream' });
      if (blob.size !== info.size) {
        throw new Error(`Размер файла не совпал (${blob.size} из ${info.size} байт).`);
      }

      if (info.sha256 && window.crypto?.subtle) {
        const merged = await blob.arrayBuffer();
        const digest = await window.crypto.subtle.digest('SHA-256', merged);
        const actualHash = hexFromArrayBuffer(digest);
        if (actualHash !== info.sha256) {
          // Reset chunks so retry starts fresh
          chunks = new Array<ArrayBuffer | null>(ranges.length).fill(null);
          throw new Error('Контрольная сумма файла не совпала. Попробуйте скачать заново.');
        }
      }

      cachedBlob = blob;
      // Release raw chunk buffers now that assembled Blob is safely cached
      chunks = [];
      saveCount = 1;
      fromCache = false;
      const stored = setCachedExeEntry(
        {
          variant,
          fileName: info.fileName,
          size: info.size,
          sha256: info.sha256,
          totalChunks: ranges.length,
          blob,
          saveCount,
        },
        {
          persistToIdb: true,
          onPersisted: () => {
            if (status === 'done') {
              emit(0);
            }
          },
        }
      );
      triggerSave(blob, info.fileName, stored.objectUrl);
      status = 'done';
      emit(0);
    } catch (err) {
      if (pausedByUser) {
        status = 'paused';
        emit(0);
        return;
      }
      if (canceledByUser) {
        info = null;
        ranges = [];
        chunks = [];
        status = 'idle';
        emit(0);
        return;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        status = 'paused';
        emit(0);
        return;
      }
      status = 'error';
      errorMessage =
        err instanceof Error
          ? err.message
          : 'Не удалось скачать файл. Проверьте соединение и попробуйте снова.';
      emit(0);
    } finally {
      if (activeController === controller) {
        activeController = null;
      }
    }
  };

  const pause = (): void => {
    if (status !== 'downloading') return;
    pausedByUser = true;
    activeController?.abort();
  };

  const cancel = (): void => {
    canceledByUser = true;
    pausedByUser = false;
    if (activeController) {
      activeController.abort();
    } else {
      info = null;
      ranges = [];
      chunks = [];
      cachedBlob = null;
      saveCount = 0;
      fromCache = false;
      errorMessage = undefined;
      status = 'idle';
      emit(0);
    }
  };

  return {
    variant,
    startOrResume,
    saveAgain,
    pause,
    cancel,
    isActive: () => status === 'downloading' || status === 'assembling',
  };
}
