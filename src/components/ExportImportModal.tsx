import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Download, FileUp, Share2, X } from 'lucide-react';
import type { HomeworkItem } from '../types/homework';
import type {
  AccentPaletteId,
  CustomTabLabels,
  CustomThemeColors,
  DayOverride,
  InstitutionProfile,
  NotificationSettings,
  ScheduleWeekMeta,
  ThemeMode,
  WeekSchedule,
} from '../types/schedule';
import {
  type ExportBlockContext,
  type ExportDataInput,
  type ExportDayContext,
  type ExportFormat,
  type ExportLectureContext,
  type ExportLessonContext,
  type ExportScope,
  type ExportTabContext,
  type ParsedImportResult,
  buildExportBundle,
  buildExportCsvText,
  buildReadableExportText,
  getExportContextSummaryLabel,
  parseImportBundleText,
} from '../utils/exportLogic';
import { formatDateRu, getTaskCategory, getTaskCategoryLabel } from '../utils/homeworkLogic';

interface ExportImportModalProps {
  isOpen: boolean;
  initialScope?: ExportScope;
  initialSelectedTaskIds?: string[];
  dayContext?: ExportDayContext;
  lessonContext?: ExportLessonContext;
  tabContext?: ExportTabContext;
  blockContext?: ExportBlockContext;
  lectureContext?: ExportLectureContext;
  homeworkItems: HomeworkItem[];
  weekSchedule: WeekSchedule;
  weekMeta: ScheduleWeekMeta;
  overrides: Record<string, DayOverride>;
  groupName: string;
  institutionProfile: InstitutionProfile;
  settingsPayload: {
    themeMode: ThemeMode;
    accentPalette: AccentPaletteId;
    customAccentHex: string;
    customThemeColors: CustomThemeColors;
    uiScale: number;
    commuteMinutes: number;
    customTabLabels: CustomTabLabels;
    notificationSettings: NotificationSettings;
  };
  onClose: () => void;
  onApplyImport: (data: ParsedImportResult, mode: 'merge' | 'replace') => void;
}

export function ExportImportModal({
  isOpen,
  initialScope = 'homework_all',
  initialSelectedTaskIds = [],
  dayContext,
  lessonContext,
  tabContext,
  blockContext,
  lectureContext,
  homeworkItems,
  weekSchedule,
  weekMeta,
  overrides,
  groupName,
  institutionProfile,
  settingsPayload,
  onClose,
  onApplyImport,
}: ExportImportModalProps) {
  const [scope, setScope] = useState<ExportScope>(initialScope);
  const [format, setFormat] = useState<ExportFormat>('txt');
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedTaskIds);
  const [copied, setCopied] = useState(false);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setScope(initialScope);
    setSelectedIds(
      initialSelectedTaskIds.length > 0
        ? initialSelectedTaskIds
        : homeworkItems[0]
          ? [homeworkItems[0].id]
          : []
    );
    setImportStatus(null);
    setCopied(false);
  }, [isOpen, initialScope, initialSelectedTaskIds, homeworkItems]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const exportInput: ExportDataInput = useMemo(
    () => ({
      scope,
      selectedTaskIds: selectedIds,
      homeworkItems,
      weekSchedule,
      weekMeta,
      overrides,
      groupName,
      institutionProfile,
      settingsPayload,
      dayContext,
      lessonContext,
      tabContext,
      blockContext,
      lectureContext,
    }),
    [
      scope,
      selectedIds,
      homeworkItems,
      weekSchedule,
      weekMeta,
      overrides,
      groupName,
      institutionProfile,
      settingsPayload,
      dayContext,
      lessonContext,
      tabContext,
      blockContext,
      lectureContext,
    ]
  );

  const contextualScope: ExportScope | null =
    initialScope === 'day_schedule' ||
    initialScope === 'single_lesson' ||
    initialScope === 'tab_snapshot' ||
    initialScope === 'block_snapshot' ||
    initialScope === 'single_lecture'
      ? initialScope
      : null;

  const contextualLabel = useMemo(() => {
    if (!contextualScope) return null;
    return getExportContextSummaryLabel({
      ...exportInput,
      scope: contextualScope,
    });
  }, [contextualScope, exportInput]);

  const previewText = useMemo(() => {
    if (format === 'txt') return buildReadableExportText(exportInput);
    if (format === 'json') return JSON.stringify(buildExportBundle(exportInput), null, 2);
    return buildExportCsvText(exportInput);
  }, [format, exportInput]);

  function toggleTaskSelection(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function handleDownloadFile() {
    const ext = format;
    const mime =
      format === 'json'
        ? 'application/json;charset=utf-8;'
        : format === 'csv'
          ? 'text/csv;charset=utf-8;'
          : 'text/plain;charset=utf-8;';
    const scopeSlugMap: Record<ExportScope, string> = {
      single_or_selected: 'selected-tasks',
      homework_all: 'all-tasks',
      schedule_only: 'week-schedule',
      day_schedule: 'day-schedule',
      single_lesson: 'lesson',
      tab_snapshot: 'tab',
      block_snapshot: 'block',
      single_lecture: 'lecture',
      everything: 'full-backup',
    };
    const fileName = `dnevnik-${scopeSlugMap[scope]}-${new Date().toISOString().slice(0, 10)}.${ext}`;
    const blob = new Blob([previewText], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleCopyText() {
    const readable = buildReadableExportText(exportInput);
    try {
      await navigator.clipboard?.writeText(readable);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handleShareNative() {
    const readable = buildReadableExportText(exportInput);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Дневник ДЗ · ${groupName}`,
          text: readable,
        });
        return;
      } catch {
        // fallback to download
      }
    }
    handleDownloadFile();
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseImportBundleText(raw);
      if (!parsed.ok) {
        setImportStatus({ type: 'err', text: parsed.error });
        return;
      }
      onApplyImport(parsed, importMode);
      setImportStatus({
        type: 'ok',
        text: `Импортировано (${parsed.summary}) в режиме «${importMode === 'merge' ? 'Добавить к текущим' : 'Заменить'}».`,
      });
    } catch {
      setImportStatus({ type: 'err', text: 'Не удалось прочитать файл.' });
    } finally {
      e.target.value = '';
    }
  }

  const baseScopes: Array<{ id: ExportScope; label: string }> = [
    { id: 'single_or_selected', label: 'Выбранные ДЗ / долги' },
    { id: 'homework_all', label: 'Все ДЗ, долги и дела' },
    { id: 'schedule_only', label: 'Вся неделя расписания' },
    { id: 'everything', label: 'Всё вместе (резерв/перенос)' },
  ];

  const allScopes =
    contextualScope && contextualLabel
      ? [{ id: contextualScope, label: contextualLabel }, ...baseScopes]
      : baseScopes;

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="export-import-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      data-testid="export-import-modal"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
      >
        <div className="flex items-center justify-between px-5 py-4">
          <div>
            <h2
              id="export-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Экспорт, пересылка другому человеку и импорт
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Выгружайте вкладку, блок, отдельное задание, урок, день, неделю, лекцию или всё приложение целиком.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="close-export-modal-btn"
            aria-label="Закрыть окно экспорта"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Scope Picker */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              1. Что выгрузить
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {allScopes.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`export-scope-${opt.id}`}
                  onClick={() => setScope(opt.id)}
                  className={`rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    scope === opt.id
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {scope === 'single_or_selected' && (
            <div className="space-y-2 rounded-xl bg-slate-50/70 p-3 dark:bg-slate-950/60">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Выберите 1 или несколько заданий / задолженностей ({selectedIds.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.length === homeworkItems.length
                        ? []
                        : homeworkItems.map((h) => h.id)
                    )
                  }
                  className="text-blue-700 hover:underline dark:text-blue-400"
                >
                  {selectedIds.length === homeworkItems.length ? 'Снять все' : 'Выбрать все'}
                </button>
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                {homeworkItems.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTaskSelection(item.id)}
                      />
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-slate-800">
                        {getTaskCategoryLabel(getTaskCategory(item), true)}
                      </span>
                      <span className="font-semibold">{item.subject}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-400">
                        — {item.description}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatDateRu(item.dueDate)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Format Picker */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              2. Формат файла (читаемый текст встроен в каждый экспорт)
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'txt', label: 'Читаемый текст (.txt)' },
                  { id: 'json', label: 'Для переноса + текст (.json)' },
                  { id: 'csv', label: 'Таблица Excel (.csv)' },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  data-testid={`export-format-${fmt.id}`}
                  onClick={() => setFormat(fmt.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    format === fmt.id
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                      : 'bg-white text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Readable Live Preview */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Предпросмотр содержимого файла
            </div>
            <pre
              data-testid="export-preview-box"
              className="max-h-48 overflow-auto rounded-xl bg-slate-50 p-3 font-mono text-[11px] whitespace-pre-wrap text-slate-800 dark:bg-slate-950 dark:text-slate-200"
            >
              {previewText}
            </pre>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadFile}
              data-testid="export-download-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Скачать .{format}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              data-testid="export-copy-text-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Текст скопирован' : 'Скопировать текст'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareNative()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Отправить</span>
            </button>
          </div>

          {/* Import Section */}
          <div className="space-y-2.5 pt-4">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Импортировать данные от другого пользователя (.json)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  importMode === 'merge'
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70'
                }`}
              >
                Добавить к моим
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                  importMode === 'replace'
                    ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-800/70'
                }`}
              >
                Заменить текущие
              </button>
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-blue-50 px-3.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300">
                <FileUp className="h-3.5 w-3.5" />
                <span>Загрузить .json файл</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleImportFile(e)}
                  className="sr-only"
                />
              </label>
            </div>
            {importStatus && (
              <div
                className={`rounded-lg px-3 py-2 text-xs font-medium ${
                  importStatus.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {importStatus.text}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
