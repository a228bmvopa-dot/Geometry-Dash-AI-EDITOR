import type { LectureRecord } from '../types/schedule';

const DB_NAME = 'dnevnik_dz_lectures_v1';
const DB_VERSION = 1;
const STORE_LECTURES = 'lectures';
const STORE_BLOBS = 'blobs';

interface StoredBlobEntry {
  id: string;
  lectureId: string;
  blob: Blob;
}

// Graceful in-memory fallback if IndexedDB is blocked or unavailable
const memoryLectures = new Map<string, LectureRecord>();
const memoryBlobs = new Map<string, StoredBlobEntry>();

function openLecturesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_LECTURES)) {
          db.createObjectStore(STORE_LECTURES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          const blobStore = db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
          blobStore.createIndex('lectureId', 'lectureId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadAllLectures(): Promise<LectureRecord[]> {
  const db = await openLecturesDb();
  if (!db) {
    return Array.from(memoryLectures.values());
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LECTURES, 'readonly');
      const store = tx.objectStore(STORE_LECTURES);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as LectureRecord[]) ?? []);
      req.onerror = () => resolve(Array.from(memoryLectures.values()));
    } catch {
      resolve(Array.from(memoryLectures.values()));
    }
  });
}

export async function saveLectureRecord(lecture: LectureRecord): Promise<void> {
  memoryLectures.set(lecture.id, lecture);
  const db = await openLecturesDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_LECTURES, 'readwrite');
      tx.objectStore(STORE_LECTURES).put(lecture);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteLectureRecord(lectureId: string): Promise<void> {
  memoryLectures.delete(lectureId);
  for (const [blobId, entry] of memoryBlobs.entries()) {
    if (entry.lectureId === lectureId) {
      memoryBlobs.delete(blobId);
    }
  }
  const db = await openLecturesDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_LECTURES, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_LECTURES).delete(lectureId);
      const blobStore = tx.objectStore(STORE_BLOBS);
      const index = blobStore.index('lectureId');
      const cursorReq = index.openCursor(IDBKeyRange.only(lectureId));
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveAttachmentBlob(
  id: string,
  lectureId: string,
  blob: Blob
): Promise<void> {
  memoryBlobs.set(id, { id, lectureId, blob });
  const db = await openLecturesDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BLOBS, 'readwrite');
      tx.objectStore(STORE_BLOBS).put({ id, lectureId, blob });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAttachmentBlob(id: string): Promise<Blob | null> {
  const mem = memoryBlobs.get(id);
  if (mem) return mem.blob;
  const db = await openLecturesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(id);
      req.onsuccess = () => {
        const res = req.result as StoredBlobEntry | undefined;
        resolve(res?.blob ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteAttachmentBlob(id: string): Promise<void> {
  memoryBlobs.delete(id);
  const db = await openLecturesDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_BLOBS, 'readwrite');
      tx.objectStore(STORE_BLOBS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
