import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileUp, Loader2, Plus, Trash2, X } from 'lucide-react';
import type { DayOverride, LessonEntry, ScheduleWeekMeta, WeekSchedule } from '../types/schedule';
import {
  KNOWN_CAMPUS_OPTIONS,
  applyDayCampusOverride,
  applyOverrideToBaseDay,
  getEffectiveDaySchedule,
  normalizeBuildingTag,
} from '../utils/scheduleLogic';
import {
  extractSpreadsheetAsTableText,
  isExcelFile,
} from '../utils/excelParser';
import { getApiBaseUrl } from '../utils/desktopBridge';
import { SegmentedDateInput } from './SegmentedDateInput';

interface ScheduleUploadModalProps {
  isOpen: boolean;
  initialMode: 'full' | 'override';
  initialDate: string;
  groupName: string;
  weekSchedule: WeekSchedule;
  weekMeta?: ScheduleWeekMeta;
  overrides: Record<string, DayOverride>;
  onClose: () => void;
  onChangeGroupName: (groupName: string) => void;
  onApplyFullSchedule: (
    schedule: WeekSchedule,
    meta?: { weekStart?: string; weekEnd?: string }
  ) => void;
  onApplyDayOverride: (override: DayOverride) => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result ?? '');
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });
}

export function ScheduleUploadModal({
  isOpen,
  initialMode,
  initialDate,
  groupName,
  weekSchedule,
  weekMeta,
  overrides,
  onClose,
  onChangeGroupName,
  onApplyFullSchedule,
  onApplyDayOverride,
}: ScheduleUploadModalProps) {
  const [mode, setMode] = useState<'full' | 'override'>(initialMode);
  const [targetDate, setTargetDate] = useState(initialDate);
  const [localGroupName, setLocalGroupName] = useState(groupName);
  const [extraNotes, setExtraNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Manual override editor state
  const [manualLabel, setManualLabel] = useState('Сокращённые пары');
  const [dayCampus, setDayCampus] = useState('');
  const [appliedCampusSnapshot, setAppliedCampusSnapshot] = useState('');
  const [manualLessons, setManualLessons] = useState<LessonEntry[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setTargetDate(initialDate);
    setLocalGroupName(groupName);
    setSelectedFile(null);
    setExtraNotes('');
    setDayCampus('');
    setAppliedCampusSnapshot('');
    setError('');
    setLoading(false);

    const eff = getEffectiveDaySchedule(initialDate, weekSchedule, overrides, weekMeta);
    setManualLabel(eff.override?.label ?? 'Изменение расписания');
    setManualLessons(
      eff.lessons.map((l) => ({
        id: l.id,
        startTime: l.startTime,
        endTime: l.endTime,
        subject: l.subject,
        rawRoom: l.rawRoom,
        teacher: l.teacher,
      }))
    );
  }, [isOpen, initialMode, initialDate, groupName, weekSchedule, weekMeta, overrides]);

  useEffect(() => {
    if (!isOpen) return;
    setDayCampus('');
    setAppliedCampusSnapshot('');
    const eff = getEffectiveDaySchedule(targetDate, weekSchedule, overrides, weekMeta);
    setManualLabel(eff.override?.label ?? 'Изменение расписания');
    setManualLessons(
      eff.lessons.map((l) => ({
        id: l.id,
        startTime: l.startTime,
        endTime: l.endTime,
        subject: l.subject,
        rawRoom: l.rawRoom,
        teacher: l.teacher,
      }))
    );
  }, [targetDate, isOpen, weekSchedule, weekMeta, overrides]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setError('');
  }

  async function handleAiParseSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError('Выберите фото (PNG/JPG), PDF, Excel (.xlsx/.xls) или текстовый файл с расписанием.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      let base64Data = '';
      let mimeType = selectedFile.type || '';
      if (isExcelFile(selectedFile.name, selectedFile.type)) {
        const buffer = await selectedFile.arrayBuffer();
        const tableText = extractSpreadsheetAsTableText(buffer);
        const utf8Bytes = new TextEncoder().encode(tableText);
        let binary = '';
        for (let i = 0; i < utf8Bytes.length; i += 1) {
          binary += String.fromCharCode(utf8Bytes[i]);
        }
        base64Data = btoa(binary);
        mimeType = 'text/plain';
      } else {
        base64Data = await fileToBase64(selectedFile);
        mimeType =
          selectedFile.type ||
          (selectedFile.name.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : 'text/plain');
      }

      const combinedNotes = [
        extraNotes.trim(),
        mode === 'override' && dayCampus.trim()
          ? `Корпус дня: ${dayCampus.trim()}`
          : '',
      ]
        .filter(Boolean)
        .join('. ');

      const apiBase = getApiBaseUrl();

      const response = await fetch(`${apiBase}/api/schedule/parse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          targetDate: mode === 'override' ? targetDate : undefined,
          groupName: localGroupName.trim() || groupName,
          fileName: selectedFile.name,
          mimeType,
          base64Data,
          extraNotes: combinedNotes || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Не удалось распознать расписание.');
        setLoading(false);
        return;
      }

      if (mode === 'full' && data.schedule) {
        if (localGroupName.trim()) {
          onChangeGroupName(localGroupName.trim());
        }
        onApplyFullSchedule(data.schedule as WeekSchedule, {
          weekStart: typeof data.weekStart === 'string' ? data.weekStart : undefined,
          weekEnd: typeof data.weekEnd === 'string' ? data.weekEnd : undefined,
        });
        onClose();
      } else if (mode === 'override' && Array.isArray(data.lessons)) {
        const base = getEffectiveDaySchedule(targetDate, weekSchedule, {}, weekMeta).lessons;
        const merged = applyOverrideToBaseDay(
          base,
          data.lessons,
          Boolean(data.bellTimesOnly)
        );
        const withCampus =
          dayCampus.trim().length > 0
            ? applyDayCampusOverride(merged, dayCampus)
            : merged;
        onApplyDayOverride({
          date: targetDate,
          label: data.label || 'Изменённое расписание',
          lessons: withCampus,
        });
        onClose();
      } else {
        setError('Сервер вернул неожиданный формат расписания.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ошибка сети при загрузке расписания.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleManualSave(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      setError('Выберите корректную дату.');
      return;
    }
    const clean = manualLessons.filter((l) => l.subject.trim().length > 0);
    const trimmedCampus = dayCampus.trim();
    const finalLessons =
      trimmedCampus && trimmedCampus !== appliedCampusSnapshot
        ? applyDayCampusOverride(clean, trimmedCampus)
        : clean;
    onApplyDayOverride({
      date: targetDate,
      label: manualLabel.trim() || 'Изменение на день',
      lessons: finalLessons,
    });
    onClose();
  }

  function handleApplyCampusToLessons() {
    const trimmed = dayCampus.trim();
    if (!trimmed) return;
    setManualLessons((prev) => applyDayCampusOverride(prev, trimmed));
    setAppliedCampusSnapshot(trimmed);
  }

  function applyShortenedPreset() {
    const slots = [
      ['09:00', '10:00'],
      ['10:10', '11:10'],
      ['11:30', '12:30'],
      ['12:40', '13:40'],
      ['13:50', '14:50'],
    ];
    setManualLabel('Сокращённые пары');
    setManualLessons((prev) =>
      prev.map((lesson, idx) => ({
        ...lesson,
        startTime: slots[idx]?.[0] ?? lesson.startTime,
        endTime: slots[idx]?.[1] ?? lesson.endTime,
      }))
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
    <motion.div
      key="schedule-upload-modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-upload-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900"
      >
        <div className="flex items-center justify-between pb-4">
          <h2
            id="schedule-upload-title"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            Загрузка и корректировка расписания
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно расписания"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setMode('full')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'full'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Основное расписание (фото / PDF)
          </button>
          <button
            type="button"
            onClick={() => setMode('override')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'override'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Замена / сокращённые пары на дату
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleAiParseSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="schedule-group-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Учебная группа
              </label>
              <input
                id="schedule-group-input"
                type="text"
                value={localGroupName}
                onChange={(e) => setLocalGroupName(e.target.value)}
                placeholder="ТМ 425"
                className="mt-1.5 h-10 w-full rounded-lg bg-slate-100 px-3 font-mono text-sm text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
              />
            </div>

            {mode === 'override' && (
              <div>
                <label
                  htmlFor="override-date-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Дата, на которую меняем расписание
                </label>
                <SegmentedDateInput
                  id="override-date-input"
                  value={targetDate}
                  onChange={setTargetDate}
                  ariaLabel="Дата, на которую меняем расписание"
                  fullWidth
                  testId="override-date-input"
                  className="mt-1.5"
                />
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="schedule-file-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {mode === 'full'
                ? 'Фото (PNG/JPG), PDF или Excel (.xlsx / .xls) с расписанием'
                : 'Фото / PDF / Excel с новым временем или заменой на выбранный день'}
            </label>
            <label
              htmlFor="schedule-file-input"
              className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl bg-slate-50 px-4 py-6 text-center transition-colors hover:bg-blue-50/40 dark:bg-slate-950"
            >
              <FileUp className="h-6 w-6 text-slate-400" aria-hidden="true" />
              <span className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                {selectedFile
                  ? selectedFile.name
                  : 'Нажмите, чтобы выбрать Excel (.xlsx/.xls), PDF, фото (PNG/JPG) или текст'}
              </span>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Поддерживаются любые таблицы школы, гимназии, колледжа и вуза — время, предметы, кабинеты и преподаватели
              </span>
              <input
                id="schedule-file-input"
                type="file"
                accept="image/*,.pdf,.xlsx,.xls,.xlsm,.ods,.txt,.csv"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label
              htmlFor="schedule-extra-notes"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Уточнение (необязательно)
            </label>
            <input
              id="schedule-extra-notes"
              type="text"
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder={
                mode === 'override'
                  ? 'Например: завтра пары сокращённые по 60 минут'
                  : 'Например: группа 21, числитель / знаменатель'
              }
              className="mt-1.5 h-10 w-full rounded-lg bg-slate-100 px-3 text-sm text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {loading
                  ? 'Распознаём файл...'
                  : mode === 'full'
                    ? 'Распознать и применить расписание'
                    : 'Распознать и обновить выбранный день'}
              </span>
            </button>
          </div>
        </form>

        {mode === 'override' && (
          <form
            onSubmit={handleManualSave}
            className="mt-6 space-y-3 pt-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Или скорректировать время и пары вручную на {targetDate}
              </div>
              <button
                type="button"
                onClick={applyShortenedPreset}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
              >
                Сокращённые звонки (по 60 мин)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="manual-override-label"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Причина / пометка дня
                </label>
                <input
                  id="manual-override-label"
                  type="text"
                  value={manualLabel}
                  onChange={(e) => setManualLabel(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg bg-slate-100 px-3 text-sm text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="override-campus-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Корпус / площадка дня (например: фбфо, у7а)
                </label>
                <div className="mt-1 flex items-center gap-1.5">
                  <input
                    id="override-campus-input"
                    data-testid="override-campus-input"
                    type="text"
                    value={dayCampus}
                    onChange={(e) => setDayCampus(e.target.value)}
                    placeholder="Напр.: фбфо или у7а"
                    className="h-9 min-w-0 flex-1 rounded-lg bg-slate-100 px-3 font-mono text-sm text-slate-900 placeholder:font-sans dark:bg-slate-800/80 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    data-testid="apply-campus-to-lessons-btn"
                    onClick={handleApplyCampusToLessons}
                    disabled={!dayCampus.trim()}
                    className="h-9 shrink-0 rounded-lg px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 dark:text-slate-300 dark:hover:bg-slate-800 bg-slate-100/80 dark:bg-slate-800/70"
                  >
                    К парам
                  </button>
                </div>
                {dayCampus.trim() && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Обновит корпус дня: {normalizeBuildingTag(dayCampus) ?? dayCampus.trim()}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {KNOWN_CAMPUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      data-testid={`modal-quick-campus-${opt.code}`}
                      onClick={() => {
                        setDayCampus(opt.code);
                        setManualLessons((prev) => applyDayCampusOverride(prev, opt.code));
                        setAppliedCampusSnapshot(opt.code);
                      }}
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                        normalizeBuildingTag(dayCampus) === opt.code
                          ? 'bg-blue-700 text-white dark:bg-blue-600'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {manualLessons.map((lesson, idx) => (
                <div
                  key={lesson.id}
                  className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-2.5 sm:grid-cols-12 dark:bg-slate-950"
                >
                  <input
                    type="time"
                    aria-label={`Начало пары ${idx + 1}`}
                    value={lesson.startTime}
                    onChange={(e) =>
                      setManualLessons((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, startTime: e.target.value } : l
                        )
                      )
                    }
                    className="h-9 rounded-md bg-white px-2 font-mono text-xs sm:col-span-2 dark:bg-slate-900"
                  />
                  <input
                    type="time"
                    aria-label={`Конец пары ${idx + 1}`}
                    value={lesson.endTime}
                    onChange={(e) =>
                      setManualLessons((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, endTime: e.target.value } : l
                        )
                      )
                    }
                    className="h-9 rounded-md bg-white px-2 font-mono text-xs sm:col-span-2 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    aria-label={`Предмет пары ${idx + 1}`}
                    value={lesson.subject}
                    onChange={(e) =>
                      setManualLessons((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, subject: e.target.value } : l
                        )
                      )
                    }
                    placeholder="Предмет"
                    className="h-9 rounded-md bg-white px-2.5 text-xs sm:col-span-5 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    aria-label={`Кабинет пары ${idx + 1}`}
                    value={lesson.rawRoom}
                    onChange={(e) =>
                      setManualLessons((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, rawRoom: e.target.value } : l
                        )
                      )
                    }
                    placeholder="ф204 / у7а"
                    className="h-9 rounded-md bg-white px-2.5 font-mono text-xs sm:col-span-2 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    aria-label={`Удалить пару ${idx + 1}`}
                    onClick={() =>
                      setManualLessons((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="inline-flex h-9 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 sm:col-span-1"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  setManualLessons((prev) => [
                    ...prev,
                    {
                      id: `manual-${Date.now()}`,
                      startTime: '14:00',
                      endTime: '15:00',
                      subject: 'Новый предмет',
                      rawRoom: 'ф204',
                    },
                  ])
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Добавить пару</span>
              </button>

              <button
                type="submit"
                className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Сохранить изменения на {targetDate}
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );
}
