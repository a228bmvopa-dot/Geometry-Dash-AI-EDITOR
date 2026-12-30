import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  FolderCheck,
  Loader2,
  Monitor,
  Pause,
  Play,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import {
  clearCachedExeFile,
  createChunkedExeDownloader,
  formatBytesRu,
  getCachedExeFile,
  getCachedExeObjectUrl,
  hydrateCachedExeFile,
  recordCachedExeSave,
  triggerBlobSave,
  type ChunkDownloadProgress,
  type ChunkedDownloaderSession,
  type ExeVariant,
} from '../utils/chunkedDownload';
import { getApiBaseUrl, isDesktopApp } from '../utils/desktopBridge';
import {
  APP_CHANGELOG,
  APP_RELEASE_DATE,
  APP_VERSION,
  APP_VERSION_TAG,
} from '../utils/storageMigration';

interface RemoteVersionInfo {
  version: string;
  tag: string;
  releaseDate: string;
  changelog: string[];
  downloads: {
    setup: { fileName: string; size: number; sha256: string } | null;
    apk: { fileName: string; size: number } | null;
    extension?: { fileName: string; size: number } | null;
  };
}

function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((x) => Number.parseInt(x, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

function isRunningInsideAndroidApk(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname === 'appassets.androidplatform.net';
}

function isRunningInsideExtension(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'chrome-extension:' ||
    window.location.protocol === 'moz-extension:'
  );
}

function isRunningInsideApk(): boolean {
  return isRunningInsideAndroidApk() || isDesktopApp() || isRunningInsideExtension();
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || isRunningInsideApk() || (!isInstallable && !isIOS)) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      {isInstallable && (
        <button
          type="button"
          onClick={() => void install()}
          data-testid="pwa-install-btn"
          className="hidden h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap sm:inline-flex dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <span>На экран</span>
        </button>
      )}

      {!isInstallable && isIOS && (
        <>
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            data-testid="pwa-ios-install-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Smartphone className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <span>На экран</span>
          </button>

          {showIOSGuide && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
 <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Установка на iPhone / iPad
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  1. Нажмите кнопку <strong>Поделиться</strong> в панели Safari.
                  <br />
                  2. Прокрутите вниз и выберите{' '}
                  <strong>На экран «Домой»</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-4 w-full rounded-lg bg-slate-100 py-2 text-sm font-medium text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  Закрыть
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function PWAAndApkSection() {
  const { isInstalled } = usePWAInstall();
  const insideAndroidApk = isRunningInsideAndroidApk();
  const insideExtension = isRunningInsideExtension();
  const onDesktop = isDesktopApp();

  const sessionRef = useRef<ChunkedDownloaderSession | null>(null);
  const [downloadState, setDownloadState] = useState<ChunkDownloadProgress | null>(() => {
    const cached = getCachedExeFile('setup');
    if (!cached) return null;
    return {
      variant: 'setup',
      fileName: cached.fileName,
      status: 'done',
      receivedBytes: cached.size,
      totalBytes: cached.size,
      percent: 100,
      speedBytesPerSec: 0,
      completedChunks: cached.totalChunks,
      totalChunks: cached.totalChunks,
      saveCount: cached.saveCount,
      fromCache: true,
      persisted: cached.persisted,
    };
  });
  const [panelHidden, setPanelHidden] = useState(false);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<RemoteVersionInfo | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const updateInfoRef = useRef<RemoteVersionInfo | null>(null);
  updateInfoRef.current = updateInfo;

  const isCachedSetupMatching = (info: RemoteVersionInfo | null): boolean => {
    const cached = getCachedExeFile('setup');
    if (!cached) return false;
    const remoteSetup = info?.downloads?.setup;
    if (remoteSetup) {
      if (remoteSetup.sha256 && cached.sha256 && remoteSetup.sha256 !== cached.sha256) {
        return false;
      }
      if (remoteSetup.fileName && cached.fileName !== remoteSetup.fileName) {
        return false;
      }
    } else if (info?.tag && !cached.fileName.includes(info.tag)) {
      return false;
    }
    return true;
  };

  useEffect(() => {
    let cancelled = false;
    if (!getCachedExeFile('setup')) {
      void hydrateCachedExeFile('setup').then((cached) => {
        if (cancelled || !cached || sessionRef.current?.isActive()) return;
        if (updateInfoRef.current && !isCachedSetupMatching(updateInfoRef.current)) {
          clearCachedExeFile('setup');
          return;
        }
        setDownloadState((prev) => {
          if (prev && (prev.status === 'downloading' || prev.status === 'assembling')) {
            return prev;
          }
          return {
            variant: 'setup',
            fileName: cached.fileName,
            status: 'done',
            receivedBytes: cached.size,
            totalBytes: cached.size,
            percent: 100,
            speedBytesPerSec: 0,
            completedChunks: cached.totalChunks,
            totalChunks: cached.totalChunks,
            saveCount: cached.saveCount,
            fromCache: true,
            persisted: cached.persisted,
          };
        });
      });
    }

    if (!insideExtension) {
      const apiBase = getApiBaseUrl();
      void fetch(`${apiBase}/api/app-version`, {
        cache: 'no-store',
        credentials: apiBase ? 'omit' : 'same-origin',
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: RemoteVersionInfo | null) => {
          if (!cancelled && data && typeof data.version === 'string') {
            setUpdateInfo(data);
          }
        })
        .catch(() => {
          // Silent background check; user can still click «Проверить обновления».
        });
    }

    return () => {
      cancelled = true;
      // Abort only an in-flight download on unmount; keep any completed Blob in memory
      // and IndexedDB so the user can re-save immediately after switching tabs.
      if (sessionRef.current?.isActive()) {
        sessionRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    if (!updateInfo) return;
    if (!isCachedSetupMatching(updateInfo)) {
      const cached = getCachedExeFile('setup');
      if (cached) {
        clearCachedExeFile('setup');
        setDownloadState((prev) => (prev?.status === 'done' ? null : prev));
      }
    }
  }, [updateInfo]);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/api/app-version`, {
        cache: 'no-store',
        credentials: apiBase ? 'omit' : 'same-origin',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as RemoteVersionInfo;
      setUpdateInfo(data);
    } catch {
      setUpdateError('Не удалось проверить обновления. Проверьте подключение к интернету.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const saveCachedExeNow = (variant: ExeVariant): boolean => {
    const cached = getCachedExeFile(variant);
    if (!cached) return false;
    if (sessionRef.current && sessionRef.current.variant === variant) {
      const saved = sessionRef.current.saveAgain();
      if (saved) {
        setPanelHidden(false);
        return true;
      }
    }
    const updated = recordCachedExeSave(variant);
    if (!updated) return false;
    triggerBlobSave(updated.blob, updated.fileName, updated.objectUrl);
    setDownloadState({
      variant,
      fileName: updated.fileName,
      status: 'done',
      receivedBytes: updated.size,
      totalBytes: updated.size,
      percent: 100,
      speedBytesPerSec: 0,
      completedChunks: updated.totalChunks,
      totalChunks: updated.totalChunks,
      saveCount: updated.saveCount,
      fromCache: true,
      persisted: updated.persisted,
    });
    setPanelHidden(false);
    return true;
  };

  const handleNativeCachedSaveClick = () => {
    const updated = recordCachedExeSave('setup');
    if (!updated) return;
    setDownloadState({
      variant: 'setup',
      fileName: updated.fileName,
      status: 'done',
      receivedBytes: updated.size,
      totalBytes: updated.size,
      percent: 100,
      speedBytesPerSec: 0,
      completedChunks: updated.totalChunks,
      totalChunks: updated.totalChunks,
      saveCount: updated.saveCount,
      fromCache: true,
      persisted: updated.persisted,
    });
    setPanelHidden(false);
  };

  const handleStartExeDownload = (variant: ExeVariant, forceRedownload = false) => {
    setPanelHidden(false);
    const versionTag = updateInfo?.tag || APP_VERSION_TAG;
    const fallbackFileName = `DnevnikDZ-Setup-${versionTag}.exe`;

    if (!forceRedownload) {
      if (isCachedSetupMatching(updateInfo) && saveCachedExeNow(variant)) {
        return;
      }
      if (sessionRef.current && sessionRef.current.variant === variant && downloadState) {
        if (downloadState.status === 'paused' || downloadState.status === 'error') {
          void sessionRef.current.startOrResume(false);
          return;
        }
        if (downloadState.status === 'downloading' || downloadState.status === 'assembling') {
          return;
        }
      }
    } else {
      clearCachedExeFile(variant);
      sessionRef.current?.cancel();
    }

    const session = createChunkedExeDownloader({
      variant,
      fallbackFileName,
      concurrency: 2,
      maxRetries: 5,
      onProgress: (progress) => {
        setDownloadState(progress.status === 'idle' ? null : progress);
      },
    });
    sessionRef.current = session;
    void session.startOrResume(forceRedownload);
  };

  const cachedSetupFile = getCachedExeFile('setup');
  const hasValidCachedSetup =
    (downloadState?.status === 'done' && Boolean(cachedSetupFile)) ||
    isCachedSetupMatching(updateInfo);
  const cachedSetupObjectUrl = hasValidCachedSetup ? getCachedExeObjectUrl('setup') : null;
  const cachedSetupFileName =
    cachedSetupFile?.fileName || downloadState?.fileName || `DnevnikDZ-Setup-${updateInfo?.tag || APP_VERSION_TAG}.exe`;

  const isBusy =
    downloadState?.status === 'downloading' || downloadState?.status === 'assembling';
  const hasNewerVersion =
    updateInfo !== null && compareVersions(updateInfo.version, APP_VERSION) > 0;
  const displayVersionTag = updateInfo?.tag || APP_VERSION_TAG;
  const displayChangelog = updateInfo?.changelog?.length ? updateInfo.changelog : APP_CHANGELOG;

  return (
    <section
      className="space-y-3"
      data-testid="settings-pwa-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Monitor className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {onDesktop
                ? 'Обновления для Windows (EXE)'
                : insideAndroidApk
                  ? 'Версия и обновления для Android (APK)'
                  : insideExtension
                    ? 'Версия расширения для браузера'
                    : 'Обновления и установка (Windows EXE, Android APK, расширение)'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Текущая версия: <strong className="font-mono">{APP_VERSION_TAG}</strong> · релиз от {APP_RELEASE_DATE}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCheckUpdates()}
            disabled={checkingUpdate}
            data-testid="check-updates-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>Проверить обновления</span>
          </button>

          {(isInstalled || insideAndroidApk || insideExtension || onDesktop) && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              <span>
                {onDesktop
                  ? `Windows ${APP_VERSION_TAG}`
                  : insideAndroidApk
                    ? `Android APK ${APP_VERSION_TAG}`
                    : insideExtension
                      ? `Расширение ${APP_VERSION_TAG}`
                      : `Установлено ${APP_VERSION_TAG}`}
              </span>
            </span>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
      {/* Update check result */}
      {(updateInfo || updateError) && (
        <div
          data-testid="update-check-result"
          className={`mt-4 rounded-lg p-3.5 text-xs ${
            updateError
              ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-200'
              : hasNewerVersion
                ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/30 dark:text-blue-100'
                : 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100'
          }`}
        >
          {updateError || !updateInfo ? (
            <span>{updateError}</span>
          ) : (
            <>
              <div className="font-semibold">
                {hasNewerVersion
                  ? `Доступно обновление ${updateInfo.tag} (у вас ${APP_VERSION_TAG})`
                  : `Установлена актуальная версия ${updateInfo.tag}`}
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 opacity-90">
                {displayChangelog.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {!insideAndroidApk && (
        <div className="rounded-lg bg-slate-50 p-4 lg:col-span-2 dark:bg-slate-950/70">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Monitor className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>Файлы и обновления для Windows (.exe)</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Установщик на русском языке создаёт ярлыки на рабочем столе и в меню «Пуск» без прав администратора. Файл качается надёжно по частям (по 4 МБ) с проверкой контрольной суммы и кнопкой паузы.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            {hasValidCachedSetup && cachedSetupObjectUrl && !isBusy ? (
              <a
                href={cachedSetupObjectUrl}
                download={cachedSetupFileName}
                onClick={handleNativeCachedSaveClick}
                data-testid="download-exe-setup-btn"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Сохранить ещё раз Setup-{displayVersionTag}.exe</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => handleStartExeDownload('setup')}
                disabled={isBusy}
                data-testid="download-exe-setup-btn"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {downloadState?.variant === 'setup' && isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {hasValidCachedSetup
                    ? `Сохранить ещё раз Setup-${displayVersionTag}.exe`
                    : hasNewerVersion
                      ? `Скачать обновление Setup-${displayVersionTag}.exe`
                      : `Скачать Setup-${displayVersionTag}.exe`}
                </span>
              </button>
            )}
            {!insideExtension && (
              <>
                <a
                  href={`${getApiBaseUrl()}/api/download-build-rust`}
                  download="build-rust.bat"
                  data-testid="download-build-rust-btn"
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>build-rust.bat</span>
                </a>
                <a
                  href={`${getApiBaseUrl()}/api/download-prompt`}
                  download="APP_ARCHITECTURE_PROMPT.txt"
                  data-testid="download-prompt-btn"
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>APP_ARCHITECTURE_PROMPT.txt</span>
                </a>
              </>
            )}
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {hasValidCachedSetup
                ? downloadState?.persisted || cachedSetupFile?.persisted
                  ? 'в кэше браузера — без повторной загрузки'
                  : 'готово в памяти — без повторной загрузки'
                : `exe/ · ${displayVersionTag} · Windows 10/11 x64`}
            </span>
          </div>

          {!insideExtension && (
            <div
              data-testid="windows-rust-guide"
              className="mt-3 space-y-1.5 rounded-lg bg-white p-3.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-900 dark:text-slate-300"
            >
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Короткий гайд: что это за файлы и где Rust?
              </div>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong className="text-slate-800 dark:text-slate-100">Setup-{displayVersionTag}.exe (синяя кнопка)</strong> — уже готовый установщик, его можно скачивать и ставить сразу. Он собран на <strong className="text-slate-800 dark:text-slate-100">Electron</strong>, а не на Rust.
                </li>
                <li>
                  <strong className="text-slate-800 dark:text-slate-100">build-rust.bat</strong> — сам код Rust/Tauri v2 (<span className="font-mono">src-tauri/</span>) уже готов, но здесь (в Linux-песочнице) он не компилируется. Чтобы получить настоящий Rust <span className="font-mono">.exe</span>: скачай всю папку проекта на Windows-ПК и запусти <span className="font-mono">build-rust.bat</span> двойным кликом — он сам проверит/поставит Node.js, Rust и C++ Build Tools, соберёт <span className="font-mono">exe\DnevnikDZ-Setup-{displayVersionTag}-Rust.exe</span> и откроет папку.
                </li>
                <li>
                  <strong className="text-slate-800 dark:text-slate-100">APP_ARCHITECTURE_PROMPT.txt</strong> — полное описание устройства приложения, установщика («Обновить» / «Переустановить»), кэша и сборок.
                </li>
              </ul>
            </div>
          )}

          {downloadState && !panelHidden && (
            <div
              data-testid="exe-download-progress"
              className="mt-3 rounded-lg bg-white p-3 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                  {downloadState.status === 'done' && (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {downloadState.status === 'downloading' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700 dark:text-blue-400" />
                  )}
                  <span>{downloadState.fileName}</span>
                </div>
                <div className="font-mono text-slate-600 dark:text-slate-300">
                  {downloadState.totalBytes > 0
                    ? `${formatBytesRu(downloadState.receivedBytes)} / ${formatBytesRu(downloadState.totalBytes)} (${downloadState.percent}%)`
                    : 'Подготовка...'}
                  {downloadState.status === 'downloading' &&
                    downloadState.speedBytesPerSec > 0 && (
                      <span className="ml-2 text-slate-400">
                        · {formatBytesRu(downloadState.speedBytesPerSec)}/с
                      </span>
                    )}
                </div>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    downloadState.status === 'done'
                      ? 'bg-emerald-600'
                      : downloadState.status === 'error'
                        ? 'bg-rose-600'
                        : downloadState.status === 'paused'
                          ? 'bg-amber-500'
                          : 'bg-blue-700 dark:bg-blue-500'
                  }`}
                  style={{ width: `${downloadState.percent}%` }}
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {downloadState.status === 'downloading' &&
                    `Загрузка частей: ${downloadState.completedChunks} из ${downloadState.totalChunks || '…'}`}
                  {downloadState.status === 'assembling' &&
                    'Проверка контрольной суммы и сохранение файла...'}
                  {downloadState.status === 'paused' &&
                    'Загрузка на паузе — можно продолжить с этого места.'}
                  {downloadState.status === 'done' && (
                    <span data-testid="exe-cached-status">
                      {downloadState.persisted || cachedSetupFile?.persisted
                        ? `Файл проверен · в кэше браузера (сохранений: ${downloadState.saveCount ?? 1}).`
                        : `Файл проверен · в памяти вкладки (сохранений: ${downloadState.saveCount ?? 1}).`}
                    </span>
                  )}
                  {downloadState.status === 'error' && (
                    <span className="text-rose-600 dark:text-rose-400">
                      {downloadState.errorMessage || 'Ошибка загрузки.'}
                    </span>
                  )}
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  {downloadState.status === 'downloading' && (
                    <button
                      type="button"
                      onClick={() => sessionRef.current?.pause()}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Pause className="h-3 w-3" />
                      <span>Пауза</span>
                    </button>
                  )}
                  {downloadState.status === 'paused' && (
                    <button
                      type="button"
                      onClick={() => void sessionRef.current?.startOrResume(false)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-700 px-2.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                    >
                      <Play className="h-3 w-3" />
                      <span>Продолжить</span>
                    </button>
                  )}
                  {downloadState.status === 'error' && (
                    <button
                      type="button"
                      onClick={() => void sessionRef.current?.startOrResume(false)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-700 px-2.5 text-xs font-medium text-white hover:bg-blue-800 dark:bg-blue-600"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Продолжить</span>
                    </button>
                  )}
                  {downloadState.status === 'done' && (
                    <>
                      {cachedSetupObjectUrl ? (
                        <a
                          href={cachedSetupObjectUrl}
                          download={cachedSetupFileName}
                          data-testid="exe-save-again-btn"
                          onClick={handleNativeCachedSaveClick}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Download className="h-3 w-3" />
                          <span>Сохранить ещё раз</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          data-testid="exe-save-again-btn"
                          onClick={() => handleStartExeDownload('setup', false)}
                          className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-xs font-medium text-white hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Download className="h-3 w-3" />
                          <span>Сохранить ещё раз</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="exe-redownload-btn"
                        onClick={() => handleStartExeDownload('setup', true)}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Скачать заново</span>
                      </button>
                    </>
                  )}
                  {downloadState.status !== 'assembling' && (
                    <button
                      type="button"
                      data-testid="exe-hide-or-cancel-btn"
                      onClick={() => {
                        if (downloadState.status === 'done') {
                          setPanelHidden(true);
                        } else {
                          sessionRef.current?.cancel();
                        }
                      }}
                      aria-label={
                        downloadState.status === 'done'
                          ? 'Скрыть панель скачивания'
                          : 'Отменить загрузку'
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-50 px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <X className="h-3 w-3" />
                      <span>{downloadState.status === 'done' ? 'Скрыть' : 'Отмена'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
        )}

        {!onDesktop && (
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-950/70">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <FolderCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>Готовый файл для Android (.apk)</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Автономное приложение для Android 7.0+: работает офлайн, хранит расписание, задания, пропуски и лекции в памяти телефона.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!insideAndroidApk ? (
              <a
                href={`${getApiBaseUrl()}/api/download-apk`}
                download={`dnevnik-dz-${displayVersionTag}.apk`}
                data-testid="download-apk-btn"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Скачать dnevnik-dz-{displayVersionTag}.apk</span>
              </a>
            ) : (
              <span className="inline-flex items-center rounded-md bg-white px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                апк/dnevnik-dz-{displayVersionTag}.apk
              </span>
            )}
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Android 7+
            </span>
          </div>
        </div>
        )}

        {!onDesktop && !insideAndroidApk && (
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-950/70">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Puzzle className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            <span>Расширение для браузера (.zip)</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Локальная страница прямо в браузере (Chrome, Edge, Brave, Яндекс, Opera). Распакуйте архив → chrome://extensions → «Режим разработчика» → «Загрузить распакованное».
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!insideExtension ? (
              <a
                href={`${getApiBaseUrl()}/api/download-extension`}
                download={`dnevnik-dz-extension-${displayVersionTag}.zip`}
                data-testid="download-extension-btn"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Скачать расширение {displayVersionTag} (.zip)</span>
              </a>
            ) : (
              <span className="inline-flex items-center rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                Открыто из расширения {APP_VERSION_TAG}
              </span>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Manifest V3 · офлайн
            </span>
          </div>
        </div>
        )}
      </div>
      </div>
    </section>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      data-testid="offline-indicator"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Офлайн-режим — используются сохранённые данные</span>
    </div>
  );
}
