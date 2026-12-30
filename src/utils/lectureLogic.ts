import type {
  LectureAttachmentKind,
  LectureRecord,
} from '../types/schedule';
import { timeToMinutes } from './scheduleLogic';

export function makeLectureId(dateIso: string, lessonId: string): string {
  return `${dateIso}::${lessonId}`;
}

export function classifyAttachmentKind(
  fileName: string,
  mimeType: string
): LectureAttachmentKind {
  const mime = mimeType.toLowerCase().trim();
  const extMatch = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  const ext = extMatch ? extMatch[1].toLowerCase() : '';

  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'heic', 'avif'].includes(ext)
  ) {
    return 'photo';
  }

  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(ext)
  ) {
    return 'audio';
  }

  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'mkv', 'avi', 'm4v'].includes(ext)
  ) {
    return 'video';
  }

  if (ext === 'webm') {
    const lowerName = fileName.toLowerCase();
    if (lowerName.includes('voice') || lowerName.includes('audio') || lowerName.includes('голос')) {
      return 'audio';
    }
    return 'video';
  }

  if (
    mime.startsWith('text/') ||
    mime === 'application/pdf' ||
    mime.includes('word') ||
    mime.includes('document') ||
    ['txt', 'md', 'csv', 'json', 'log', 'pdf', 'doc', 'docx', 'rtf', 'odt', 'ppt', 'pptx', 'xlsx'].includes(
      ext
    )
  ) {
    return 'text';
  }

  return 'file';
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function hasLectureContent(lecture: Pick<LectureRecord, 'notes' | 'attachments'>): boolean {
  return lecture.notes.trim().length > 0 || lecture.attachments.length > 0;
}

export interface FormattedLectureItem {
  lecture: LectureRecord;
  /** 1-based number when there are 2+ lectures of the same subject on the same day, else null */
  sameDayNumber: number | null;
  sameDayTotal: number;
}

/**
 * Groups lectures by (dateIso + normalized subject) to assign 1..N numbering from first to last
 * when there are 2+ pairs of that subject on the same day, and sorts all lectures by date
 * newest -> oldest (with earliest pair first within the same day).
 */
export function sortAndNumberLectures(
  lectures: LectureRecord[]
): FormattedLectureItem[] {
  const nonEmpty = lectures.filter(hasLectureContent);
  if (nonEmpty.length === 0) return [];

  const groups = new Map<string, LectureRecord[]>();
  for (const lec of nonEmpty) {
    const key = `${lec.dateIso}::${lec.subject.trim().toLowerCase()}`;
    const list = groups.get(key) ?? [];
    list.push(lec);
    groups.set(key, list);
  }

  const numberingMap = new Map<string, { sameDayNumber: number | null; sameDayTotal: number }>();

  for (const list of groups.values()) {
    const chronological = [...list].sort((a, b) => {
      const timeDiff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
      if (timeDiff !== 0) return timeDiff;
      if (a.pairNumber !== b.pairNumber) return a.pairNumber - b.pairNumber;
      return a.createdAt.localeCompare(b.createdAt);
    });

    const total = chronological.length;
    chronological.forEach((lec, idx) => {
      numberingMap.set(lec.id, {
        sameDayNumber: total >= 2 ? idx + 1 : null,
        sameDayTotal: total,
      });
    });
  }

  const sorted = [...nonEmpty].sort((a, b) => {
    const dateDiff = b.dateIso.localeCompare(a.dateIso);
    if (dateDiff !== 0) return dateDiff;
    const timeDiff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    if (timeDiff !== 0) return timeDiff;
    return a.pairNumber - b.pairNumber;
  });

  return sorted.map((lecture) => {
    const info = numberingMap.get(lecture.id) ?? { sameDayNumber: null, sameDayTotal: 1 };
    return {
      lecture,
      sameDayNumber: info.sameDayNumber,
      sameDayTotal: info.sameDayTotal,
    };
  });
}

export function formatRussianHours(hours: number): string {
  const abs = Math.abs(hours) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return `${hours} часов`;
  if (last === 1) return `${hours} час`;
  if (last >= 2 && last <= 4) return `${hours} часа`;
  return `${hours} часов`;
}
