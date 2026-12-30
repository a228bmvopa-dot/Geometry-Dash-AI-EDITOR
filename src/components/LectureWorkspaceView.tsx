import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Share2,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  LectureAttachmentKind,
  LectureAttachmentMeta,
  LectureRecord,
  OpenLectureTab,
} from '../types/schedule';
import { formatDateRu } from '../utils/homeworkLogic';
import {
  classifyAttachmentKind,
  formatFileSize,
} from '../utils/lectureLogic';
import { getAttachmentBlob } from '../utils/lectureStorage';
import { formatCountdown } from '../utils/scheduleLogic';
import { NumberBox } from './NumberBox';

interface LectureWorkspaceViewProps {
  tab: OpenLectureTab;
  lecture: LectureRecord;
  sameDayNumber: number | null;
  onUpdateNotes: (lectureId: string, notes: string) => void;
  onAddFiles: (
    tab: OpenLectureTab,
    files: File[],
    forcedKind?: LectureAttachmentKind
  ) => Promise<void>;
  onDeleteAttachment: (lectureId: string, attachmentId: string) => Promise<void>;
  onCloseTab: (lectureId: string) => void;
  onGoToAllLectures: () => void;
  exportModeEnabled?: boolean;
  onExportLecture?: (lecture: LectureRecord, sameDayNumber: number | null) => void;
}

export function LectureWorkspaceView({
  tab,
  lecture,
  sameDayNumber,
  onUpdateNotes,
  onAddFiles,
  onDeleteAttachment,
  onCloseTab,
  onGoToAllLectures,
  exportModeEnabled = false,
  onExportLecture,
}: LectureWorkspaceViewProps) {
  const [notesDraft, setNotesDraft] = useState(lecture.notes);
  const [isDragging, setIsDragging] = useState(false);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; name: string } | null>(null);
  const [expandedTextIds, setExpandedTextIds] = useState<Record<string, boolean>>({});
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNotesDraft(lecture.notes);
  }, [lecture.id, lecture.notes]);

  // Load Object URLs for attachments from IndexedDB
  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    async function loadUrls() {
      const next: Record<string, string> = {};
      for (const att of lecture.attachments) {
        const blob = await getAttachmentBlob(att.id);
        if (blob && !cancelled) {
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          next[att.id] = url;
        }
      }
      if (!cancelled) {
        setBlobUrls(next);
      } else {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
      }
    }

    loadUrls();
    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [lecture.id, lecture.attachments]);

  // Cleanup recorder on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  async function handleStartRecording() {
    setRecordingError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecordingError(
        'Запись с микрофона недоступна в этом браузере. Загрузите готовый аудиофайл через кнопку «Голосовое / аудио».'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
        const stamp = new Date().toTimeString().slice(0, 5).replace(':', '-');
        const file = new File([blob], `Голосовая_заметка_${stamp}.${ext}`, {
          type: mimeType,
        });
        await onAddFiles(tab, [file], 'audio');
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsRecording(false);
        setRecordingSec(0);
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setRecordingError(
        'Не удалось получить доступ к микрофону. Проверьте разрешения браузера или загрузите аудиофайл.'
      );
    }
  }

  function handleStopRecording() {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  async function handleFileInput(
    e: React.ChangeEvent<HTMLInputElement>,
    forcedKind?: LectureAttachmentKind
  ) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    await onAddFiles(tab, files, forcedKind);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;
    await onAddFiles(tab, files);
  }

  function renderAttachmentDownload(att: LectureAttachmentMeta) {
    const url = blobUrls[att.id];
    if (!url) return null;
    return (
      <a
        href={url}
        download={att.name}
        aria-label={`Скачать ${att.name}`}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Скачать</span>
      </a>
    );
  }

  const photos = lecture.attachments.filter((a) => a.kind === 'photo');
  const texts = lecture.attachments.filter((a) => a.kind === 'text' || a.kind === 'file');
  const audios = lecture.attachments.filter((a) => a.kind === 'audio');
  const videos = lecture.attachments.filter((a) => a.kind === 'video');

  return (
    <div className="space-y-3" data-testid={`lecture-workspace-${lecture.id}`}>
      {/* Header Card */}
 <div className="rounded-xl bg-white p-5 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-bold text-blue-700 tabular-nums dark:text-blue-400">
                {tab.pairNumber} пара
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatDateRu(tab.dateIso)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {tab.startTime}–{tab.endTime}
              </span>
              {sameDayNumber !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                    Лекция № {sameDayNumber} за этот день
                  </span>
                </>
              )}
            </div>

            <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {tab.subject}
              {sameDayNumber !== null ? ` · № ${sameDayNumber}` : ''}
            </h2>
            {tab.teacher && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Преподаватель: {tab.teacher}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {exportModeEnabled && onExportLecture && (
              <button
                type="button"
                onClick={() => onExportLecture(lecture, sameDayNumber)}
                data-testid="export-active-lecture-btn"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-50/70 px-3 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap dark:bg-blue-950/50 dark:text-blue-300"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Экспорт лекции</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToAllLectures}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Все лекции</span>
            </button>
            <button
              type="button"
              onClick={() => onCloseTab(tab.lectureId)}
              data-testid="close-active-lecture-tab"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              <span>Закрыть вкладку</span>
            </button>
          </div>
        </div>
      </div>

      {/* Text Notes */}
 <section className="rounded-xl bg-white p-5 dark:bg-slate-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <label
            htmlFor="lecture-notes-textarea"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Конспект и текстовые заметки
          </label>
          <span className="text-xs text-emerald-700 dark:text-emerald-400">
            Автосохранение включено
          </span>
        </div>
        <textarea
          id="lecture-notes-textarea"
          value={notesDraft}
          onChange={(e) => {
            const val = e.target.value;
            setNotesDraft(val);
            onUpdateNotes(lecture.id, val);
          }}
          rows={5}
          placeholder="Запишите основные тезисы лекции, формулы или ссылки..."
          className="w-full rounded-lg bg-slate-50/70 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none dark:bg-slate-800/80 dark:text-slate-100 dark:focus:bg-slate-950"
        />
      </section>

      {/* Media & File Upload Toolbar + Drag & Drop */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 p-5 transition-colors ${
          isDragging
            ? 'bg-blue-50/70 dark:bg-blue-950/30'
            : 'bg-white dark:bg-slate-900'
        }`}
      >
        <div className="flex flex-col gap-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Добавить материалы к лекции
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Перетащите файлы сюда или выберите нужный тип: фото, текст, голосовое или видео.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              data-testid="lecture-input-photo"
              onChange={(e) => handleFileInput(e, 'photo')}
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ImageIcon className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
              <span>Фото</span>
            </button>

            <input
              ref={textInputRef}
              type="file"
              accept=".txt,.md,.pdf,.doc,.docx,.rtf,.csv,.ppt,.pptx,.xlsx,text/*,application/pdf"
              multiple
              className="hidden"
              data-testid="lecture-input-text"
              onChange={(e) => handleFileInput(e, 'text')}
            />
            <button
              type="button"
              onClick={() => textInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Текстовый файл</span>
            </button>

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              data-testid="lecture-input-audio"
              onChange={(e) => handleFileInput(e, 'audio')}
            />
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Mic className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
              <span>Голосовое / аудио</span>
            </button>

            {!isRecording ? (
              <button
                type="button"
                onClick={handleStartRecording}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap dark:bg-amber-950/40 dark:text-amber-300"
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Записать голос</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Стоп ({formatCountdown(recordingSec)})</span>
              </button>
            )}

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              data-testid="lecture-input-video"
              onChange={(e) => handleFileInput(e, 'video')}
            />
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Video className="h-3.5 w-3.5 text-violet-700 dark:text-violet-400" />
              <span>Видео</span>
            </button>
          </div>
        </div>

        {recordingError && (
          <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {recordingError}
          </div>
        )}
      </section>

      {/* Attachments Grid / Sections */}
      {lecture.attachments.length === 0 ? (
 <div className="rounded-xl bg-white px-6 py-10 text-center dark:bg-slate-900">
          <Upload className="mx-auto h-6 w-6 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            Прикреплённых материалов пока нет
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Добавьте фотографии доски, текстовые файлы, голосовые заметки или видеозапись пары.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Photos */}
          {photos.length > 0 && (
 <section className="rounded-xl bg-white p-5 dark:bg-slate-900">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <ImageIcon className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                <span>Фотографии</span>
                <NumberBox tone="accent" size="xs">
                  {photos.length}
                </NumberBox>
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {photos.map((att) => {
                  const url = blobUrls[att.id];
                  return (
                    <div
                      key={att.id}
                      data-testid={`lecture-attachment-${att.id}`}
                      className="overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-950"
                    >
                      {url ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto({ url, name: att.name })}
                          className="block w-full overflow-hidden bg-slate-100 dark:bg-slate-900"
                        >
                          <img
                            src={url}
                            alt={att.name}
                            className="h-44 w-full object-cover transition-transform hover:scale-[1.02]"
                          />
                        </button>
                      ) : (
                        <div className="flex h-44 items-center justify-center text-xs text-slate-400">
                          Загрузка фото...
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            {att.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {formatFileSize(att.size)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {renderAttachmentDownload(att)}
                          <button
                            type="button"
                            onClick={() => onDeleteAttachment(lecture.id, att.id)}
                            aria-label={`Удалить ${att.name}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Audio / Voice */}
          {audios.length > 0 && (
 <section className="rounded-xl bg-white p-5 dark:bg-slate-900">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Mic className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                <span>Голосовые и аудио</span>
                <NumberBox tone="neutral" size="xs">
                  {audios.length}
                </NumberBox>
              </h3>
              <div className="space-y-3">
                {audios.map((att) => {
                  const url = blobUrls[att.id];
                  return (
                    <div
                      key={att.id}
                      data-testid={`lecture-attachment-${att.id}`}
                      className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:bg-slate-950"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {att.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            {formatFileSize(att.size)}
                          </span>
                        </div>
                        {url ? (
                          <audio controls src={url} className="w-full" />
                        ) : (
                          <div className="text-xs text-slate-400">Загрузка аудио...</div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {renderAttachmentDownload(att)}
                        <button
                          type="button"
                          onClick={() => onDeleteAttachment(lecture.id, att.id)}
                          aria-label={`Удалить ${att.name}`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Video */}
          {videos.length > 0 && (
 <section className="rounded-xl bg-white p-5 dark:bg-slate-900">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Video className="h-4 w-4 text-violet-700 dark:text-violet-400" />
                <span>Видео</span>
                <NumberBox tone="neutral" size="xs">
                  {videos.length}
                </NumberBox>
              </h3>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {videos.map((att) => {
                  const url = blobUrls[att.id];
                  return (
                    <div
                      key={att.id}
                      data-testid={`lecture-attachment-${att.id}`}
                      className="overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-950"
                    >
                      {url ? (
                        <video
                          controls
                          src={url}
                          className="max-h-72 w-full bg-black object-contain"
                        />
                      ) : (
                        <div className="flex h-48 items-center justify-center text-xs text-slate-400">
                          Загрузка видео...
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            {att.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {formatFileSize(att.size)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {renderAttachmentDownload(att)}
                          <button
                            type="button"
                            onClick={() => onDeleteAttachment(lecture.id, att.id)}
                            aria-label={`Удалить ${att.name}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Text & Documents */}
          {texts.length > 0 && (
 <section className="rounded-xl bg-white p-5 dark:bg-slate-900">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Paperclip className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span>Текстовые файлы и документы</span>
                <NumberBox tone="success" size="xs">
                  {texts.length}
                </NumberBox>
              </h3>
              <div className="space-y-2.5">
                {texts.map((att) => {
                  const isExpanded = Boolean(expandedTextIds[att.id]);
                  const kindLabel =
                    classifyAttachmentKind(att.name, att.mimeType) === 'text'
                      ? 'Текст / документ'
                      : 'Файл';
                  return (
                    <div
                      key={att.id}
                      data-testid={`lecture-attachment-${att.id}`}
                      className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FileText className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {att.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {kindLabel} · {formatFileSize(att.size)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {att.textPreview && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTextIds((prev) => ({
                                  ...prev,
                                  [att.id]: !prev[att.id],
                                }))
                              }
                              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
                            >
                              {isExpanded ? 'Скрыть текст' : 'Читать'}
                            </button>
                          )}
                          {renderAttachmentDownload(att)}
                          <button
                            type="button"
                            onClick={() => onDeleteAttachment(lecture.id, att.id)}
                            aria-label={`Удалить ${att.name}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {att.textPreview && isExpanded && (
                        <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-white p-3 font-mono text-xs whitespace-pre-wrap text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                          {att.textPreview}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Photo Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewPhoto.name}
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl bg-white p-2 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              aria-label="Закрыть просмотр фото"
              className="absolute top-3 right-3 rounded-lg bg-slate-900/70 p-1.5 text-white hover:bg-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.name}
              className="max-h-[82vh] w-auto rounded-lg object-contain"
            />
            <div className="px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              {previewPhoto.name}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
