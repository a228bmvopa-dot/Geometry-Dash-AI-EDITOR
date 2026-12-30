import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  RU_MONTH_NAMES,
  RU_WEEKDAY_SHORT_MON_FIRST,
  buildMonthCalendarGrid,
  commitSegmentValue,
  pad2,
  pad4,
  parseIsoDateParts,
  stepSegmentValue,
  type DateSegmentKey,
} from '../utils/dateInputLogic';

interface SegmentedDateInputProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (nextIso: string) => void;
  todayIso?: string;
  ariaLabel?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  testId?: string;
  className?: string;
}

function CalendarGridIcon({ className }: { className?: string }) {
  const rawId = useId();
  const maskId = `cal-icon-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <mask id={maskId}>
          <rect width="24" height="24" fill="white" />
          {/* Cutouts around top rings */}
          <circle cx="8" cy="7.1" r="1.45" fill="black" />
          <circle cx="16" cy="7.1" r="1.45" fill="black" />
          {/* Inner calendar body cutout */}
          <rect x="4.7" y="9.2" width="14.6" height="10.4" rx="1.2" fill="black" />
        </mask>
      </defs>

      {/* Outer calendar shell & header */}
      <g mask={`url(#${maskId})`} fill="currentColor">
        <rect x="3" y="4.8" width="18" height="16.5" rx="3.4" />
      </g>

      {/* Top binding rings */}
      <rect x="7.1" y="2.2" width="1.8" height="4.8" rx="0.9" fill="currentColor" />
      <rect x="15.1" y="2.2" width="1.8" height="4.8" rx="0.9" fill="currentColor" />

      {/* 4x3 grid (11 rounded day squares matching user's calendar icon) */}
      <g fill="currentColor">
        <rect x="6.2" y="10.7" width="2.1" height="2.1" rx="0.45" />
        <rect x="9.3" y="10.7" width="2.1" height="2.1" rx="0.45" />
        <rect x="12.4" y="10.7" width="2.1" height="2.1" rx="0.45" />
        <rect x="15.5" y="10.7" width="2.1" height="2.1" rx="0.45" />

        <rect x="6.2" y="13.6" width="2.1" height="2.1" rx="0.45" />
        <rect x="9.3" y="13.6" width="2.1" height="2.1" rx="0.45" />
        <rect x="12.4" y="13.6" width="2.1" height="2.1" rx="0.45" />
        <rect x="15.5" y="13.6" width="2.1" height="2.1" rx="0.45" />

        <rect x="6.2" y="16.5" width="2.1" height="2.1" rx="0.45" />
        <rect x="9.3" y="16.5" width="2.1" height="2.1" rx="0.45" />
        <rect x="12.4" y="16.5" width="2.1" height="2.1" rx="0.45" />
      </g>
    </svg>
  );
}

function SegmentUnderline() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-[2px] left-0.5 right-0.5 h-[2px] rounded-full bg-slate-800 dark:bg-slate-100"
    />
  );
}

export function SegmentedDateInput({
  id,
  value,
  onChange,
  todayIso = '2026-12-06',
  ariaLabel = 'Выбрать дату',
  disabled = false,
  fullWidth = false,
  testId = 'segmented-date-input',
  className = '',
}: SegmentedDateInputProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dayRef = useRef<HTMLInputElement | null>(null);
  const monthRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);
  const justAutoAdvancedAtRef = useRef<number>(0);

  const [activeSegment, setActiveSegment] = useState<DateSegmentKey | null>(null);
  const [draft, setDraft] = useState<string>('');
  const [calendarOpen, setCalendarOpen] = useState(false);

  const parsed = parseIsoDateParts(value);
  const fallbackParsed = parseIsoDateParts(todayIso) ?? { year: 2026, month: 12, day: 6 };

  const [viewYear, setViewYear] = useState((parsed ?? fallbackParsed).year);
  const [viewMonth, setViewMonth] = useState((parsed ?? fallbackParsed).month);

  useEffect(() => {
    const target = parseIsoDateParts(value);
    if (target) {
      setViewYear(target.year);
      setViewMonth(target.month);
    }
  }, [value]);

  useEffect(() => {
    if (!calendarOpen && !activeSegment) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setCalendarOpen(false);
        setActiveSegment(null);
        setDraft('');
      }
    }
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') {
        setCalendarOpen(false);
      }
    }
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [calendarOpen, activeSegment]);

  function focusSegment(seg: DateSegmentKey, isAutoAdvance = false) {
    setActiveSegment(seg);
    setDraft('');
    if (isAutoAdvance) {
      justAutoAdvancedAtRef.current = Date.now();
    }
    const ref = seg === 'day' ? dayRef : seg === 'month' ? monthRef : yearRef;
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // ignore
      }
    });
  }

  function flushDraftIfAny(seg: DateSegmentKey) {
    if (!draft) return;
    const nextIso = commitSegmentValue(value, todayIso, seg, draft);
    if (nextIso && nextIso !== value) {
      onChange(nextIso);
    }
    setDraft('');
  }

  function handleSegmentKeyDown(seg: DateSegmentKey, e: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    const key = e.key;

    if (key === 'Tab') {
      flushDraftIfAny(seg);
      return;
    }

    if (key === 'ArrowLeft') {
      e.preventDefault();
      flushDraftIfAny(seg);
      if (seg === 'month') focusSegment('day');
      else if (seg === 'year') focusSegment('month');
      return;
    }

    if (key === 'ArrowRight') {
      e.preventDefault();
      flushDraftIfAny(seg);
      if (seg === 'day') focusSegment('month');
      else if (seg === 'month') focusSegment('year');
      return;
    }

    if (key === 'ArrowUp' || key === 'ArrowDown') {
      e.preventDefault();
      const delta = key === 'ArrowUp' ? 1 : -1;
      const baseIso = draft ? (commitSegmentValue(value, todayIso, seg, draft) ?? value) : value;
      setDraft('');
      onChange(stepSegmentValue(baseIso, todayIso, seg, delta));
      return;
    }

    if (key === '.' || key === ',' || key === '/' || key === '-') {
      e.preventDefault();
      // If user just typed 2 digits and auto-advanced (e.g. typed "09."), absorb the trailing dot cleanly
      if (!draft && Date.now() - justAutoAdvancedAtRef.current < 450) {
        justAutoAdvancedAtRef.current = 0;
        return;
      }
      flushDraftIfAny(seg);
      if (seg === 'day') focusSegment('month');
      else if (seg === 'month') focusSegment('year');
      return;
    }

    if (key === 'Enter') {
      e.preventDefault();
      flushDraftIfAny(seg);
      setActiveSegment(null);
      (e.currentTarget as HTMLInputElement).blur();
      return;
    }

    if (key === 'Backspace') {
      e.preventDefault();
      if (draft.length > 0) {
        setDraft(draft.slice(0, -1));
      } else {
        const currentStr =
          seg === 'day'
            ? parsed ? pad2(parsed.day) : ''
            : seg === 'month'
              ? parsed ? pad2(parsed.month) : ''
              : parsed ? pad4(parsed.year) : '';
        setDraft(currentStr.slice(0, -1));
      }
      return;
    }

    if (/^\d$/.test(key)) {
      e.preventDefault();
      const maxLen = seg === 'year' ? 4 : 2;
      const nextDraft = (draft + key).slice(0, maxLen);
      setDraft(nextDraft);

      const shouldCommitNow =
        seg === 'year'
          ? nextDraft.length === 4
          : nextDraft.length === 2 || (nextDraft.length === 1 && nextDraft !== '0');

      if (shouldCommitNow) {
        const nextIso = commitSegmentValue(value, todayIso, seg, nextDraft);
        if (nextIso) {
          onChange(nextIso);
        }
      }

      if (nextDraft.length >= maxLen) {
        setDraft('');
        if (seg === 'day') {
          focusSegment('month', true);
        } else if (seg === 'month') {
          focusSegment('year', true);
        }
      }
      return;
    }
  }

  const dayDisplay =
    activeSegment === 'day' && draft !== ''
      ? draft
      : parsed
        ? pad2(parsed.day)
        : 'дд';
  const monthDisplay =
    activeSegment === 'month' && draft !== ''
      ? draft
      : parsed
        ? pad2(parsed.month)
        : 'мм';
  const yearDisplay =
    activeSegment === 'year' && draft !== ''
      ? draft
      : parsed
        ? pad4(parsed.year)
        : 'гггг';

  const calendarCells = calendarOpen ? buildMonthCalendarGrid(viewYear, viewMonth) : [];

  function shiftCalendarMonth(delta: -1 | 1) {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    setViewYear(nextY);
    setViewMonth(nextM);
  }

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'} ${className}`}
    >
      <div
        className={`flex h-9 items-center justify-between gap-2 rounded-lg px-2.5 font-mono text-xs transition-colors ${
          disabled
            ? 'cursor-not-allowed bg-slate-100 text-slate-400 dark:bg-slate-800/70 dark:text-slate-500'
            : 'bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100'
        } ${fullWidth ? 'w-full' : ''}`}
        aria-label={ariaLabel}
      >
        {/* Left: Segmented dd.mm.yyyy */}
        <div className="flex items-center select-none">
          <div className="relative flex flex-col items-center">
            <input
              id={id}
              ref={dayRef}
              type="text"
              inputMode="numeric"
              disabled={disabled}
              value={dayDisplay}
              readOnly={false}
              onChange={() => {}}
              onFocus={() => {
                if (disabled) return;
                setActiveSegment('day');
                setDraft('');
              }}
              onClick={() => {
                if (disabled) return;
                setActiveSegment('day');
                setDraft('');
              }}
              onBlur={() => {
                flushDraftIfAny('day');
                setActiveSegment((prev) => (prev === 'day' ? null : prev));
              }}
              onKeyDown={(e) => handleSegmentKeyDown('day', e)}
              aria-label="День (две цифры)"
              data-testid={`${testId}-day`}
              className="w-[2.2ch] cursor-pointer border-0 bg-transparent p-0 text-center font-mono text-xs font-semibold tabular-nums caret-transparent selection:bg-transparent focus:outline-none focus:ring-0"
            />
            {activeSegment === 'day' && !disabled && <SegmentUnderline />}
          </div>

          <span aria-hidden="true" className="px-[1px] font-mono opacity-60">
            .
          </span>

          <div className="relative flex flex-col items-center">
            <input
              ref={monthRef}
              type="text"
              inputMode="numeric"
              disabled={disabled}
              value={monthDisplay}
              readOnly={false}
              onChange={() => {}}
              onFocus={() => {
                if (disabled) return;
                setActiveSegment('month');
                setDraft('');
              }}
              onClick={() => {
                if (disabled) return;
                setActiveSegment('month');
                setDraft('');
              }}
              onBlur={() => {
                flushDraftIfAny('month');
                setActiveSegment((prev) => (prev === 'month' ? null : prev));
              }}
              onKeyDown={(e) => handleSegmentKeyDown('month', e)}
              aria-label="Месяц (две цифры)"
              data-testid={`${testId}-month`}
              className="w-[2.2ch] cursor-pointer border-0 bg-transparent p-0 text-center font-mono text-xs font-semibold tabular-nums caret-transparent selection:bg-transparent focus:outline-none focus:ring-0"
            />
            {activeSegment === 'month' && !disabled && <SegmentUnderline />}
          </div>

          <span aria-hidden="true" className="px-[1px] font-mono opacity-60">
            .
          </span>

          <div className="relative flex flex-col items-center">
            <input
              ref={yearRef}
              type="text"
              inputMode="numeric"
              disabled={disabled}
              value={yearDisplay}
              readOnly={false}
              onChange={() => {}}
              onFocus={() => {
                if (disabled) return;
                setActiveSegment('year');
                setDraft('');
              }}
              onClick={() => {
                if (disabled) return;
                setActiveSegment('year');
                setDraft('');
              }}
              onBlur={() => {
                flushDraftIfAny('year');
                setActiveSegment((prev) => (prev === 'year' ? null : prev));
              }}
              onKeyDown={(e) => handleSegmentKeyDown('year', e)}
              aria-label="Год (четыре цифры)"
              data-testid={`${testId}-year`}
              className="w-[4.2ch] cursor-pointer border-0 bg-transparent p-0 text-center font-mono text-xs font-semibold tabular-nums caret-transparent selection:bg-transparent focus:outline-none focus:ring-0"
            />
            {activeSegment === 'year' && !disabled && <SegmentUnderline />}
          </div>
        </div>

        {/* Right: Adapted Calendar Icon inside the same box */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            setCalendarOpen((prev) => !prev);
          }}
          aria-expanded={calendarOpen}
          aria-label="Открыть календарь"
          title="Выбрать дату в календаре"
          data-testid={`${testId}-calendar-btn`}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <CalendarGridIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Custom Calendar Popover */}
      {calendarOpen && !disabled && (
        <div
          role="dialog"
          aria-label="Календарь выбора даты"
          data-testid={`${testId}-popover`}
          className="absolute top-full left-0 z-50 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-white p-3 shadow-xl dark:bg-slate-900"
        >
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => shiftCalendarMonth(-1)}
              aria-label="Предыдущий месяц"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {RU_MONTH_NAMES[viewMonth - 1]} {viewYear}
            </div>
            <button
              type="button"
              onClick={() => shiftCalendarMonth(1)}
              aria-label="Следующий месяц"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400 dark:text-slate-500">
            {RU_WEEKDAY_SHORT_MON_FIRST.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center font-mono text-xs tabular-nums">
            {calendarCells.map((cell) => {
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso);
                    setCalendarOpen(false);
                  }}
                  className={`flex h-7 w-full items-center justify-center rounded-md transition-colors ${
                    isSelected
                      ? 'bg-blue-700 font-bold text-white dark:bg-blue-600'
                      : isToday
                        ? 'font-semibold text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/50'
                        : cell.inCurrentMonth
                          ? 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          : 'text-slate-400 hover:bg-slate-100 dark:text-slate-600 dark:hover:bg-slate-800'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(todayIso);
                setCalendarOpen(false);
              }}
              className="text-[11px] font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              Сегодня
            </button>
            <button
              type="button"
              onClick={() => setCalendarOpen(false)}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
