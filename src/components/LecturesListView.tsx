import { useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  Image as ImageIcon,
  Mic,
  Search,
  Share2,
  Trash2,
  Video,
} from 'lucide-react';
import type { LectureRecord } from '../types/schedule';
import { formatDateRu } from '../utils/homeworkLogic';
import { sortAndNumberLectures } from '../utils/lectureLogic';
import { getWeekdayKeyFromIsoDate } from '../utils/scheduleLogic';
import { WEEKDAY_LABELS } from '../data/initialSchedule';
import { ConfirmDialog } from './ConfirmDialog';
import { NumberBox } from './NumberBox';

interface LecturesListViewProps {
  lectures: LectureRecord[];
  exportModeEnabled?: boolean;
  onExportLecture?: (lecture: LectureRecord, sameDayNumber: number | null) => void;
  onOpenLecture: (lecture: LectureRecord) => void;
  onDeleteLecture: (lectureId: string) => void;
}

export function LecturesListView({
  lectures,
  exportModeEnabled = false,
  onExportLecture,
  onOpenLecture,
  onDeleteLecture,
}: LecturesListViewProps) {
  const [search, setSearch] = useState('');
  const [pendingDelete, setPendingDelete] = useState<LectureRecord | null>(null);

  const formattedLectures = useMemo(
    () => sortAndNumberLectures(lectures),
    [lectures]
  );

  const filteredLectures = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return formattedLectures;
    return formattedLectures.filter(
      ({ lecture }) =>
        lecture.subject.toLowerCase().includes(q) ||
        lecture.notes.toLowerCase().includes(q) ||
        formatDateRu(lecture.dateIso).includes(q) ||
        lecture.attachments.some((a) => a.name.toLowerCase().includes(q))
    );
  }, [formattedLectures, search]);

  return (
    <div className="space-y-3" data-testid="lectures-list-view">
      {/* Toolbar */}
 <div className="flex flex-col justify-between gap-3 rounded-xl bg-white p-4 sm:flex-row sm:items-center dark:bg-slate-900">
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Все сохранённые лекции
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Отсортированы от новой к старой · Всего записей:</span>
            <NumberBox tone="neutral" size="xs">
              {formattedLectures.length}
            </NumberBox>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <label htmlFor="search-lectures" className="sr-only">
            Поиск по лекциям
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="search-lectures"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по предмету, дате или заметкам..."
            className="h-9 w-full rounded-lg bg-slate-100 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Empty or List */}
      {filteredLectures.length === 0 ? (
 <div className="rounded-xl bg-white px-6 py-14 text-center dark:bg-slate-900">
          <BookOpen className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            {formattedLectures.length === 0
              ? 'Лекций пока нет'
              : 'Ничего не найдено'}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {formattedLectures.length === 0
              ? 'Откройте любую пару во вкладке «Сегодня и пары» и нажмите кнопку «Лекция», чтобы добавить фото, текст, голос или видео.'
              : 'Попробуйте изменить запрос поиска.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="lectures-cards-list">
          {filteredLectures.map(({ lecture, sameDayNumber }) => {
            const weekday = WEEKDAY_LABELS[getWeekdayKeyFromIsoDate(lecture.dateIso)];
            const photoCount = lecture.attachments.filter((a) => a.kind === 'photo').length;
            const textCount = lecture.attachments.filter(
              (a) => a.kind === 'text' || a.kind === 'file'
            ).length;
            const audioCount = lecture.attachments.filter((a) => a.kind === 'audio').length;
            const videoCount = lecture.attachments.filter((a) => a.kind === 'video').length;

            return (
              <article
                key={lecture.id}
                data-testid={`lecture-list-card-${lecture.id}`}
 className="rounded-xl bg-white p-4 transition-colors sm:p-5 dark:bg-slate-900"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                        {formatDateRu(lecture.dateIso)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{weekday}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {lecture.pairNumber} пара ({lecture.startTime}–{lecture.endTime})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {lecture.subject}
                        {sameDayNumber !== null ? ` · № ${sameDayNumber}` : ''}
                      </h3>
                      {lecture.teacher && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {lecture.teacher}
                        </span>
                      )}
                    </div>

                    {lecture.notes.trim().length > 0 && (
                      <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                        {lecture.notes}
                      </p>
                    )}

                    {lecture.attachments.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {photoCount > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <ImageIcon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            <span>Фото:</span>
                            <NumberBox tone="accent" size="xs">
                              {photoCount}
                            </NumberBox>
                          </span>
                        )}
                        {textCount > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Файлы:</span>
                            <NumberBox tone="success" size="xs">
                              {textCount}
                            </NumberBox>
                          </span>
                        )}
                        {audioCount > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <Mic className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Голос:</span>
                            <NumberBox tone="neutral" size="xs">
                              {audioCount}
                            </NumberBox>
                          </span>
                        )}
                        {videoCount > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            <Video className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                            <span>Видео:</span>
                            <NumberBox tone="neutral" size="xs">
                              {videoCount}
                            </NumberBox>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {exportModeEnabled && onExportLecture && (
                      <button
                        type="button"
                        onClick={() => onExportLecture(lecture, sameDayNumber)}
                        data-testid={`export-lecture-card-${lecture.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Экспорт</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenLecture(lecture)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Открыть лекцию</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(lecture)}
                      aria-label={`Удалить лекцию ${lecture.subject} от ${formatDateRu(lecture.dateIso)}`}
                      className="inline-flex h-9 items-center justify-center rounded-lg px-2.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 bg-slate-100/80 dark:bg-slate-800/70"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        title="Удалить лекцию?"
        description={
          pendingDelete
            ? `Вы уверены, что хотите удалить лекцию «${pendingDelete.subject}» от ${formatDateRu(pendingDelete.dateIso)} и все прикреплённые к ней файлы?`
            : ''
        }
        confirmLabel="Да"
        cancelLabel="Нет"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteLecture(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
      />
    </div>
  );
}
