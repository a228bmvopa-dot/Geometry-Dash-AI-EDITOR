import { APP_VERSION_TAG } from './storageMigration';
import { fetchDesktopDiagnostics, type DesktopDiagnostics } from './desktopBridge';

export type SessionLogLevel =
  | 'lifecycle'
  | 'nav'
  | 'action'
  | 'network'
  | 'console'
  | 'metrics'
  | 'error';

export interface SessionLogEntry {
  id: string;
  timestamp: string;
  level: SessionLogLevel;
  category: string;
  message: string;
  details?: unknown;
}

export interface SessionMeta {
  sessionId: string;
  startedAt: string;
  userAgent: string;
  viewport: string;
  url: string;
}

export interface SessionDiagnostics {
  appVersion: string;
  collectedAt: string;
  memory: {
    jsHeapUsedMB: number | null;
    jsHeapTotalMB: number | null;
    jsHeapLimitMB: number | null;
    jsHeapUsedPercent: number | null;
    deviceMemoryGB: number | null;
  };
  desktop: DesktopDiagnostics | null;
  storage: {
    localStorageKeys: number;
    localStorageKB: number;
    sessionStorageKB: number;
    estimateUsageMB: number | null;
    estimateQuotaMB: number | null;
  };
  environment: {
    cpuCores: number | null;
    viewport: string;
    devicePixelRatio: number;
    online: boolean;
    language: string;
    domNodes: number;
    navLoadTimeMs: number | null;
  };
}

export interface SessionExportPayload {
  meta: SessionMeta;
  exportedAt: string;
  diagnostics?: SessionDiagnostics;
  stateSnapshot: Record<string, unknown>;
  entries: SessionLogEntry[];
}

export const SESSION_LOGS_STORAGE_KEY = 'dnevnik_dz_session_logs_v1';
export const SESSION_META_STORAGE_KEY = 'dnevnik_dz_session_meta_v1';
export const MAX_SESSION_LOG_ENTRIES = 2000;

export function sanitizeLogDetails(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>()
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.length > 500) {
      return `${value.slice(0, 500)}… [truncated ${value.length - 500} chars]`;
    }
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack ? value.stack.slice(0, 1000) : undefined,
    };
  }
  if (typeof value !== 'object') {
    return String(value);
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  if (depth >= 4) {
    return '[MaxDepth]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeLogDetails(item, depth + 1, seen));
  }

  const out: Record<string, unknown> = {};
  const entries = Object.entries(value as Record<string, unknown>).slice(0, 30);
  for (const [key, val] of entries) {
    if (/base64|password|token|secret|apikey/i.test(key) && typeof val === 'string') {
      out[key] = `[redacted:${val.length} chars]`;
    } else {
      out[key] = sanitizeLogDetails(val, depth + 1, seen);
    }
  }
  return out;
}

export function appendLogEntry(
  entries: SessionLogEntry[],
  entry: SessionLogEntry,
  maxEntries = MAX_SESSION_LOG_ENTRIES
): SessionLogEntry[] {
  const next = [...entries, entry];
  if (next.length > maxEntries) {
    return next.slice(next.length - maxEntries);
  }
  return next;
}

export function formatSessionLogText(payload: SessionExportPayload): string {
  const { meta, exportedAt, stateSnapshot, entries } = payload;

  const countsByLevel: Record<SessionLogLevel, number> = {
    lifecycle: 0,
    nav: 0,
    action: 0,
    network: 0,
    console: 0,
    metrics: 0,
    error: 0,
  };
  for (const e of entries) {
    countsByLevel[e.level] = (countsByLevel[e.level] ?? 0) + 1;
  }

  const lines: string[] = [
    '====================================================================',
    `ДНЕВНИК ДЗ — ЛОГ СЕССИИ (${APP_VERSION_TAG})`,
    '====================================================================',
    `Версия:           ${payload.diagnostics?.appVersion ?? APP_VERSION_TAG}`,
    `ID сессии:        ${meta.sessionId}`,
    `Начало сессии:    ${meta.startedAt}`,
    `Время выгрузки:   ${exportedAt}`,
    `URL:              ${meta.url}`,
    `Экран:            ${meta.viewport}`,
    `Устройство:       ${meta.userAgent}`,
    `Всего записей:    ${entries.length} (действия: ${countsByLevel.action}, навигация: ${countsByLevel.nav}, память/метрики: ${countsByLevel.metrics}, сеть: ${countsByLevel.network}, консоль: ${countsByLevel.console}, ошибки: ${countsByLevel.error}, жизн. цикл: ${countsByLevel.lifecycle})`,
  ];

  if (payload.diagnostics) {
    lines.push(
      '',
      '--- ПАМЯТЬ (RAM), ХРАНИЛИЩЕ И ДИАГНОСТИКА ---',
      JSON.stringify(sanitizeLogDetails(payload.diagnostics), null, 2)
    );
  }

  lines.push(
    '',
    '--- СОСТОЯНИЕ СЕССИИ НА МОМЕНТ ВЫГРУЗКИ ---',
    JSON.stringify(sanitizeLogDetails(stateSnapshot), null, 2),
    '',
    '--- ХРОНОЛОГИЯ СОБЫТИЙ СЕССИИ ---'
  );

  if (entries.length === 0) {
    lines.push('(Записей пока нет)');
  } else {
    for (const entry of entries) {
      const base = `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.category}] ${entry.message}`;
      if (entry.details !== undefined) {
        let detailsStr = '';
        try {
          detailsStr = JSON.stringify(entry.details);
        } catch {
          detailsStr = String(entry.details);
        }
        lines.push(`${base} | ${detailsStr}`);
      } else {
        lines.push(base);
      }
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function makeSessionLogFilename(exportedAtIso: string): string {
  const safe = exportedAtIso
    .replace('T', '_')
    .replace(/:/g, '-')
    .replace(/\..+$/, '');
  return `dnevnik-dz-session-${APP_VERSION_TAG}-${safe}.txt`;
}

function measureStorageBytes(storage: Storage | undefined): number {
  if (!storage) return 0;
  let total = 0;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k !== null) {
        const v = storage.getItem(k) ?? '';
        total += (k.length + v.length) * 2;
      }
    }
  } catch {
    return 0;
  }
  return total;
}

export async function collectSystemDiagnostics(): Promise<SessionDiagnostics> {
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const toMB = (bytes: number) => round1(bytes / (1024 * 1024));

  const perfWithMem = (typeof performance !== 'undefined' ? performance : undefined) as
    | (Performance & {
        memory?: {
          usedJSHeapSize: number;
          totalJSHeapSize: number;
          jsHeapSizeLimit: number;
        };
      })
    | undefined;

  const mem = perfWithMem?.memory;
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const navWithDeviceMem = nav as (Navigator & { deviceMemory?: number }) | undefined;

  let estimateUsageMB: number | null = null;
  let estimateQuotaMB: number | null = null;
  if (nav?.storage?.estimate) {
    try {
      const est = await nav.storage.estimate();
      if (typeof est.usage === 'number') estimateUsageMB = toMB(est.usage);
      if (typeof est.quota === 'number') estimateQuotaMB = toMB(est.quota);
    } catch {
      // ignore storage estimate errors
    }
  }

  let navLoadTimeMs: number | null = null;
  if (typeof performance !== 'undefined' && performance.getEntriesByType) {
    try {
      const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      if (navEntries[0] && navEntries[0].loadEventEnd > 0) {
        navLoadTimeMs = Math.round(navEntries[0].loadEventEnd);
      }
    } catch {
      // ignore
    }
  }

  const desktop = await fetchDesktopDiagnostics();

  const localBytes =
    typeof window !== 'undefined' ? measureStorageBytes(window.localStorage) : 0;
  const sessionBytes =
    typeof window !== 'undefined' ? measureStorageBytes(window.sessionStorage) : 0;

  return {
    appVersion: APP_VERSION_TAG,
    collectedAt: new Date().toISOString(),
    memory: {
      jsHeapUsedMB: mem ? toMB(mem.usedJSHeapSize) : null,
      jsHeapTotalMB: mem ? toMB(mem.totalJSHeapSize) : null,
      jsHeapLimitMB: mem ? toMB(mem.jsHeapSizeLimit) : null,
      jsHeapUsedPercent:
        mem && mem.jsHeapSizeLimit > 0
          ? Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100)
          : null,
      deviceMemoryGB:
        typeof navWithDeviceMem?.deviceMemory === 'number'
          ? navWithDeviceMem.deviceMemory
          : null,
    },
    desktop,
    storage: {
      localStorageKeys:
        typeof window !== 'undefined' ? window.localStorage.length : 0,
      localStorageKB: round1(localBytes / 1024),
      sessionStorageKB: round1(sessionBytes / 1024),
      estimateUsageMB,
      estimateQuotaMB,
    },
    environment: {
      cpuCores: typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
      viewport:
        typeof window !== 'undefined'
          ? `${window.innerWidth}x${window.innerHeight}`
          : '0x0',
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      online: typeof nav?.onLine === 'boolean' ? nav.onLine : true,
      language: nav?.language || 'ru',
      domNodes:
        typeof document !== 'undefined' ? document.getElementsByTagName('*').length : 0,
      navLoadTimeMs,
    },
  };
}

// Runtime singleton state
type LogListener = () => void;

let initialized = false;
let entriesCache: SessionLogEntry[] = [];
let metaCache: SessionMeta | null = null;
const listeners = new Set<LogListener>();

function emitChange() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

function readStorageEntries(): SessionLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(SESSION_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SessionLogEntry[]) : [];
  } catch {
    return [];
  }
}

function writeStorageEntries(entries: SessionLogEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_LOGS_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore quota errors
  }
}

function ensureMeta(): SessionMeta {
  if (metaCache) return metaCache;
  if (typeof window === 'undefined') {
    metaCache = {
      sessionId: 'ssr',
      startedAt: new Date().toISOString(),
      userAgent: 'node',
      viewport: '0x0',
      url: '',
    };
    return metaCache;
  }

  try {
    const raw = window.sessionStorage.getItem(SESSION_META_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SessionMeta;
      if (parsed && typeof parsed.sessionId === 'string') {
        metaCache = {
          ...parsed,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          url: window.location.href,
        };
        return metaCache;
      }
    }
  } catch {
    // ignore
  }

  const created: SessionMeta = {
    sessionId: `ses-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    startedAt: new Date().toISOString(),
    userAgent: window.navigator.userAgent,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    url: window.location.href,
  };
  metaCache = created;
  try {
    window.sessionStorage.setItem(SESSION_META_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // ignore
  }
  return created;
}

export function logSessionEvent(
  level: SessionLogLevel,
  category: string,
  message: string,
  details?: unknown
): void {
  if (typeof window === 'undefined') return;
  ensureMeta();
  if (entriesCache.length === 0) {
    entriesCache = readStorageEntries();
  }

  const entry: SessionLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    category,
    message,
    details: details !== undefined ? sanitizeLogDetails(details) : undefined,
  };

  entriesCache = appendLogEntry(entriesCache, entry);
  writeStorageEntries(entriesCache);
  emitChange();
}

export function getSessionLogs(): SessionLogEntry[] {
  if (entriesCache.length === 0 && typeof window !== 'undefined') {
    entriesCache = readStorageEntries();
  }
  return entriesCache;
}

export function getSessionMeta(): SessionMeta {
  const meta = ensureMeta();
  if (typeof window !== 'undefined') {
    return {
      ...meta,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      url: window.location.href,
    };
  }
  return meta;
}

export function clearSessionLogs(): void {
  entriesCache = [];
  writeStorageEntries(entriesCache);
  logSessionEvent('lifecycle', 'logs', 'Журнал текущей сессии очищен пользователем');
}

export function subscribeSessionLogs(listener: LogListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function installSafeFetchInterceptor(
  target: object,
  createWrapper: (originalFetch: typeof fetch) => typeof fetch
): boolean {
  const host = target as { fetch?: typeof fetch };
  if (typeof host.fetch !== 'function') return false;

  try {
    const originalFetch = host.fetch.bind(target);
    const wrappedFetch = createWrapper(originalFetch);
    const ownDesc = Object.getOwnPropertyDescriptor(target, 'fetch');

    if (ownDesc) {
      if (ownDesc.writable && !ownDesc.get && !ownDesc.set) {
        host.fetch = wrappedFetch;
        return true;
      }
      if (!ownDesc.configurable) {
        return false;
      }
    }

    Object.defineProperty(target, 'fetch', {
      value: wrappedFetch,
      configurable: true,
      writable: true,
      enumerable: true,
    });
    return true;
  } catch {
    return false;
  }
}

export function initSessionLogger(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const isResume = Boolean(window.sessionStorage.getItem(SESSION_META_STORAGE_KEY));
  ensureMeta();
  entriesCache = readStorageEntries();

  logSessionEvent(
    'lifecycle',
    'session',
    isResume ? 'Страница перезагружена в рамках текущей сессии' : 'Сессия приложения запущена',
    {
      url: window.location.href,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    }
  );

  // Intercept console methods without altering console behavior
  const consoleMethods: Array<{
    method: 'log' | 'info' | 'warn' | 'error';
    level: SessionLogLevel;
  }> = [
    { method: 'info', level: 'console' },
    { method: 'warn', level: 'console' },
    { method: 'error', level: 'error' },
  ];

  for (const { method, level } of consoleMethods) {
    try {
      const original = console[method].bind(console);
      console[method] = (...args: unknown[]) => {
        try {
          const text = args
            .map((arg) => {
              if (typeof arg === 'string') return arg;
              if (arg instanceof Error) return `${arg.name}: ${arg.message}`;
              try {
                return JSON.stringify(sanitizeLogDetails(arg));
              } catch {
                return String(arg);
              }
            })
            .join(' ');
          // Skip noisy React DevTools banner
          if (!text.includes('Download the React DevTools')) {
            logSessionEvent(level, `console.${method}`, text.slice(0, 500));
          }
        } catch {
          // never break original console call
        }
        original(...args);
      };
    } catch {
      // Ignore read-only console methods
    }
  }

  window.addEventListener('error', (event) => {
    logSessionEvent('error', 'window.error', event.message || 'Необработанная ошибка', {
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
      error: event.error instanceof Error ? event.error : undefined,
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    logSessionEvent(
      'error',
      'unhandledrejection',
      event.reason instanceof Error
        ? event.reason.message
        : String(event.reason ?? 'Unhandled rejection'),
      { reason: event.reason }
    );
  });

  installSafeFetchInterceptor(window, (originalFetch) => {
    return async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const started = performance.now();
      try {
        const response = await originalFetch(input, init);
        const durationMs = Math.round(performance.now() - started);
        logSessionEvent(
          response.ok ? 'network' : 'error',
          'fetch',
          `${method} ${url} -> ${response.status}`,
          { durationMs, ok: response.ok }
        );
        return response;
      } catch (err) {
        const durationMs = Math.round(performance.now() - started);
        logSessionEvent('error', 'fetch', `${method} ${url} -> NETWORK ERROR`, {
          durationMs,
          error: err,
        });
        throw err;
      }
    };
  });

  document.addEventListener('visibilitychange', () => {
    logSessionEvent(
      'lifecycle',
      'visibility',
      document.visibilityState === 'hidden'
        ? 'Вкладка/приложение свёрнуто'
        : 'Вкладка/приложение активно'
    );
  });

  // Record periodic RAM & diagnostics snapshots for performance tuning
  const recordMemorySnapshot = (reason: string) => {
    void collectSystemDiagnostics().then((diag) => {
      logSessionEvent('metrics', 'memory', `Снимок памяти и системы (${reason})`, {
        appVersion: diag.appVersion,
        jsHeapUsedMB: diag.memory.jsHeapUsedMB,
        jsHeapTotalMB: diag.memory.jsHeapTotalMB,
        deviceMemoryGB: diag.memory.deviceMemoryGB,
        desktopRssMB: diag.desktop?.processMemory.rssMB ?? null,
        systemRamUsedPercent: diag.desktop?.systemMemory.usedPercent ?? null,
        localStorageKB: diag.storage.localStorageKB,
        domNodes: diag.environment.domNodes,
      });
    });
  };

  window.setTimeout(() => recordMemorySnapshot('запуск'), 2500);
  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      recordMemorySnapshot('интервал 60с');
    }
  }, 60_000);
}
