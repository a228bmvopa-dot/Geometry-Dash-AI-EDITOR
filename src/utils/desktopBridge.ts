import type { AiProviderId } from './aiProviders';

export interface DesktopSettings {
  launchAtLogin: boolean;
  startInBackground: boolean;
  closeToTray: boolean;
  deepSeekAlwaysOnTop?: boolean;
  mainAlwaysOnTop?: boolean;
  widgetsAlwaysOnTop?: boolean;
}

export interface DesktopWidgetState {
  lessonOpen: boolean;
  tasksOpen: boolean;
  widgetsAlwaysOnTop: boolean;
  deepSeekAlwaysOnTop: boolean;
  deepSeekOpen: boolean;
}

export interface DesktopWidgetPayload {
  lessonWidget: unknown;
  tasksWidget: unknown;
  darkMode?: boolean;
  updatedAt: string;
}

export interface DesktopDiagnostics {
  appVersion: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  platform: string;
  arch: string;
  uptimeSec: number;
  processMemory: {
    rssMB: number;
    heapUsedMB: number;
    heapTotalMB: number;
    externalMB: number;
  };
  systemMemory: {
    totalMB: number;
    freeMB: number;
    usedPercent: number;
  };
}

export interface DeepSeekDesktopStatus {
  available: boolean;
  embeddedSupported?: boolean;
  signedIn: boolean;
  windowOpen: boolean;
  embeddedOpen?: boolean;
}

export interface DeepSeekEmbedBounds {
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DnevnikDesktopBridge {
  isDesktop: true;
  platform: string;
  getDesktopSettings?: () => Promise<DesktopSettings>;
  updateDesktopSettings?: (patch: Partial<DesktopSettings>) => Promise<DesktopSettings>;
  getDiagnostics?: () => Promise<DesktopDiagnostics>;
  quitApp?: () => Promise<void>;
  getDesktopLog?: () => Promise<{ ok: boolean; log: string; path: string }>;
  saveTextFile?: (
    filename: string,
    content: string
  ) => Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
  openDeepSeek?: () => Promise<{ ok: boolean; error?: string }>;
  closeDeepSeek?: () => Promise<{ ok: boolean }>;
  openAiWindow?: (provider: AiProviderId, url?: string) => Promise<{ ok: boolean; error?: string }>;
  hideAiWindow?: (provider: AiProviderId) => Promise<{ ok: boolean }>;
  toggleAiWindow?: (provider: AiProviderId) => Promise<{ ok: boolean; visible: boolean; error?: string }>;
  closeAiWindow?: (provider: AiProviderId) => Promise<{ ok: boolean }>;
  syncDeepSeekEmbed?: (bounds: DeepSeekEmbedBounds) => Promise<{ ok: boolean; attached: boolean }>;
  moveDeepSeekEmbed?: (bounds: DeepSeekEmbedBounds) => void;
  reloadDeepSeekEmbed?: () => Promise<{ ok: boolean }>;
  getDeepSeekStatus?: () => Promise<DeepSeekDesktopStatus>;
  sendToDeepSeek?: (text: string) => Promise<{ ok: boolean; copied: boolean }>;
  logoutDeepSeek?: () => Promise<{ ok: boolean }>;
  onDeepSeekStatusChanged?: (callback: (status: DeepSeekDesktopStatus) => void) => () => void;
  onAiChatVisited?: (
    callback: (payload: {
      providerId: AiProviderId;
      url: string;
      title: string;
      updatedAt: string;
    }) => void
  ) => () => void;
  setDesktopWidgetOpen?: (type: 'lesson' | 'tasks', open: boolean) => Promise<DesktopWidgetState>;
  getDesktopWidgetState?: () => Promise<DesktopWidgetState>;
  setWidgetsAlwaysOnTop?: (enabled: boolean) => Promise<DesktopWidgetState>;
  resetDesktopWidgetPositions?: () => Promise<DesktopWidgetState>;
  syncDesktopWidgetData?: (payload: DesktopWidgetPayload) => void;
  getDesktopWidgetData?: () => Promise<DesktopWidgetPayload | null>;
  onDesktopWidgetData?: (callback: (payload: DesktopWidgetPayload) => void) => () => void;
  onDesktopWidgetState?: (callback: (state: DesktopWidgetState) => void) => () => void;
  focusMainTab?: (tab: string) => Promise<{ ok: boolean }>;
  onNavigateTab?: (callback: (tab: string) => void) => () => void;
  getAiStatuses?: () => Promise<Record<AiProviderId, { signedIn: boolean; accountLabel: string; source: 'none' | 'desktop_session'; windowOpen: boolean; updatedAt?: string }> | null>;
  setMainAlwaysOnTop?: (enabled: boolean) => Promise<{ ok: boolean; alwaysOnTop: boolean }>;
  getMainAlwaysOnTop?: () => Promise<{ alwaysOnTop: boolean }>;
  openExternalUrl?: (url: string) => Promise<{ ok: boolean }>;
  renameAiChatInProvider?: (provider: AiProviderId, url: string, title: string) => Promise<{ ok: boolean; reason?: string }>;
  sendContextToAiWindow?: (provider: AiProviderId, text: string) => Promise<{ ok: boolean; copied: boolean }>;
  getGoogleStatus?: () => Promise<{ available: boolean; signedIn: boolean; email: string; sharedSessionActive: boolean }>;
  loginGoogle?: () => Promise<{ ok: boolean }>;
  setGoogleAccountEmail?: (email: string) => Promise<{ available: boolean; signedIn: boolean; email: string; sharedSessionActive: boolean }>;
  logoutGoogle?: () => Promise<{ available: boolean; signedIn: boolean; email: string; sharedSessionActive: boolean }>;
  onGoogleStatusChanged?: (callback: (status: { available: boolean; signedIn: boolean; email: string; sharedSessionActive: boolean }) => void) => () => void;
  pcGetFolder?: () => Promise<{ folder: string }>;
  pcSelectFolder?: () => Promise<{ ok: boolean; folder: string }>;
  pcClearFolder?: () => Promise<{ ok: boolean; folder: string }>;
  pcListFiles?: (relPath?: string) => Promise<{ ok: boolean; items?: Array<{ name: string; isDirectory: boolean }>; path?: string; error?: string }>;
  pcReadFile?: (relPath: string) => Promise<{ ok: boolean; content?: string; relativePath?: string; error?: string }>;
  pcWriteFile?: (relPath: string, content: string) => Promise<{ ok: boolean; relativePath?: string; error?: string }>;
  pcOpenPath?: (relPath: string) => Promise<{ ok: boolean; error?: string }>;
  pcCopyClipboard?: (text: string) => Promise<{ ok: boolean }>;
  localAiGetHardwareInfo?: () => Promise<{
    cpuModel: string;
    cpuCores: number;
    totalRamGb: number;
    freeRamGb: number;
    gpus: string[];
    platform: string;
  }>;
  localAiPickFolder?: () => Promise<{
    ok: boolean;
    canceled?: boolean;
    folderPath?: string;
    folderName?: string;
    fileNames?: string[];
    contextFiles?: Array<{ name: string; size: number; excerpt: string }>;
    error?: string;
  }>;
  localAiProbe?: (
    baseUrl: string,
    protocol: 'ollama' | 'openai'
  ) => Promise<{ ok: boolean; models: string[]; error?: string }>;
  localAiChat?: (payload: {
    baseUrl: string;
    protocol: 'ollama' | 'openai';
    model: string;
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    temperature: number;
    maxTokens: number;
  }) => Promise<{ ok: boolean; content?: string; error?: string }>;
}

export const DEFAULT_DESKTOP_SETTINGS: DesktopSettings = {
  launchAtLogin: false,
  startInBackground: false,
  closeToTray: false,
  deepSeekAlwaysOnTop: false,
  widgetsAlwaysOnTop: true,
};

export const REMOTE_APP_ORIGIN =
  'https://ais-pre-rkukto4cxqebevf6gops6q-935444509066.asia-northeast1.run.app';

interface TauriGlobalApi {
  core?: {
    invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  event?: {
    listen: <T = unknown>(
      event: string,
      handler: (payload: { payload: T }) => void
    ) => Promise<() => void>;
  };
}

let cachedTauriBridge: DnevnikDesktopBridge | null = null;

function createTauriBridge(tauri: TauriGlobalApi): DnevnikDesktopBridge | null {
  const invoke = tauri.core?.invoke;
  if (!invoke) return null;
  const listen = tauri.event?.listen;

  const subscribe = <T,>(eventName: string, callback: (payload: T) => void): (() => void) => {
    if (!listen || typeof callback !== 'function') return () => {};
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listen<T>(eventName, (evt) => {
      if (!disposed) callback(evt.payload);
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
  };

  return {
    isDesktop: true,
    platform: 'win32',
    getDesktopSettings: () => invoke<DesktopSettings>('get_desktop_settings'),
    updateDesktopSettings: (patch) =>
      invoke<DesktopSettings>('update_desktop_settings', { patch }),
    getDiagnostics: () => invoke<DesktopDiagnostics>('get_diagnostics'),
    quitApp: () => invoke<void>('quit_app'),
    getDesktopLog: () =>
      invoke<{ ok: boolean; log: string; path: string }>('get_desktop_log'),
    saveTextFile: (filename, content) =>
      invoke<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>(
        'save_text_file',
        { filename, content }
      ),
    openDeepSeek: () =>
      invoke<{ ok: boolean; error?: string }>('open_ai_window', { provider: 'deepseek' }),
    closeDeepSeek: () => invoke<{ ok: boolean }>('close_ai_window', { provider: 'deepseek' }),
    openAiWindow: (provider, url) =>
      invoke<{ ok: boolean; error?: string }>('open_ai_window', {
        provider,
        targetUrl: url ?? null,
      }),
    hideAiWindow: (provider) => invoke<{ ok: boolean }>('hide_ai_window', { provider }),
    toggleAiWindow: (provider) =>
      invoke<{ ok: boolean; visible: boolean; error?: string }>('toggle_ai_window', { provider }),
    closeAiWindow: (provider) => invoke<{ ok: boolean }>('close_ai_window', { provider }),
    getDeepSeekStatus: () => invoke<DeepSeekDesktopStatus>('get_deepseek_status'),
    sendToDeepSeek: (text) =>
      invoke<{ ok: boolean; copied: boolean }>('deepseek_send', { text }),
    logoutDeepSeek: () => invoke<{ ok: boolean }>('deepseek_logout'),
    onDeepSeekStatusChanged: (callback) =>
      subscribe<DeepSeekDesktopStatus>('dnevnik:deepseek-status-changed', callback),
    onAiChatVisited: (callback) =>
      subscribe('dnevnik:ai-chat-visited', callback),
    onDesktopWidgetData: (callback) => subscribe<DesktopWidgetPayload>('dnevnik:desktop-widget-data', callback),
    onDesktopWidgetState: (callback) => subscribe<DesktopWidgetState>('dnevnik:desktop-widget-state', callback),
    setDesktopWidgetOpen: (type, open) =>
      invoke<DesktopWidgetState>('set_desktop_widget_open', { widgetType: type, open }),
    getDesktopWidgetState: () => invoke<DesktopWidgetState>('get_desktop_widget_state'),
    setWidgetsAlwaysOnTop: (enabled) =>
      invoke<DesktopWidgetState>('set_widgets_always_on_top', { enabled }),
    resetDesktopWidgetPositions: () =>
      invoke<DesktopWidgetState>('reset_desktop_widget_positions'),
    syncDesktopWidgetData: (payload) => {
      void invoke('sync_desktop_widget_data', { payload }).catch(() => {});
    },
    getDesktopWidgetData: () => invoke<DesktopWidgetPayload | null>('get_desktop_widget_data'),
    focusMainTab: (tab) => invoke<{ ok: boolean }>('focus_main_tab', { tab }),
    onNavigateTab: (callback) => subscribe<string>('dnevnik:navigate-tab', callback),
    getAiStatuses: () => invoke('get_ai_statuses'),
    sendContextToAiWindow: (provider, text) =>
      invoke<{ ok: boolean; copied: boolean }>('ai_send_context', { provider, text }),
    setMainAlwaysOnTop: (enabled) =>
      invoke<{ ok: boolean; alwaysOnTop: boolean }>('set_main_always_on_top', { enabled }),
    getMainAlwaysOnTop: () => invoke<{ alwaysOnTop: boolean }>('get_main_always_on_top'),
    openExternalUrl: (url) => invoke<{ ok: boolean }>('open_external_url', { url }),
    renameAiChatInProvider: (provider, url, title) =>
      invoke<{ ok: boolean; reason?: string }>('rename_ai_chat_in_provider', {
        provider,
        url,
        title,
      }),
    getGoogleStatus: () => invoke('get_google_status'),
    loginGoogle: () => invoke<{ ok: boolean }>('login_google'),
    setGoogleAccountEmail: (email) => invoke('set_google_account_email', { email }),
    logoutGoogle: () => invoke('logout_google'),
    onGoogleStatusChanged: (callback) => subscribe('dnevnik:google-status-changed', callback),
    pcGetFolder: () => invoke<{ folder: string }>('pc_get_folder'),
    pcSelectFolder: () => invoke<{ ok: boolean; folder: string }>('pc_select_folder'),
    pcClearFolder: () => invoke<{ ok: boolean; folder: string }>('pc_clear_folder'),
    pcListFiles: (relPath) => invoke('pc_list_files', { relPath: relPath ?? '' }),
    pcReadFile: (relPath) => invoke('pc_read_file', { relPath }),
    pcWriteFile: (relPath, content) => invoke('pc_write_file', { relPath, content }),
    pcOpenPath: (relPath) => invoke('pc_open_path', { relPath }),
    pcCopyClipboard: async (text) => {
      try {
        const res = await invoke<{ ok: boolean }>('pc_copy_clipboard', { text });
        if (res?.ok) return res;
      } catch {
        // fall through to Web Clipboard API
      }
      try {
        await navigator.clipboard.writeText(text);
        return { ok: true };
      } catch {
        return { ok: false };
      }
    },
    localAiGetHardwareInfo: () => invoke('local_ai_get_hardware_info'),
    localAiPickFolder: () => invoke('local_ai_pick_folder'),
    localAiProbe: (baseUrl, protocol) => invoke('local_ai_probe', { baseUrl, protocol }),
    localAiChat: (payload) => invoke('local_ai_chat', { payload }),
  };
}

export function getDesktopBridge(): DnevnikDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    dnevnikDesktop?: DnevnikDesktopBridge;
    __TAURI__?: TauriGlobalApi;
  };
  if (win.dnevnikDesktop?.isDesktop) {
    return win.dnevnikDesktop;
  }
  if (win.__TAURI__?.core?.invoke) {
    if (!cachedTauriBridge) {
      cachedTauriBridge = createTauriBridge(win.__TAURI__);
    }
    return cachedTauriBridge;
  }
  return null;
}

export function isTauriOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'tauri:' ||
    window.location.hostname === 'tauri.localhost'
  );
}

export function isDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(getDesktopBridge()) ||
    window.location.protocol === 'app:' ||
    window.location.protocol === 'file:' ||
    isTauriOrigin()
  );
}

export function isAndroidApkApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { AndroidBridge?: unknown };
  return (
    Boolean(win.AndroidBridge) ||
    window.location.hostname === 'appassets.androidplatform.net'
  );
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  if (
    window.location.protocol === 'app:' ||
    window.location.protocol === 'file:' ||
    isTauriOrigin()
  ) {
    return REMOTE_APP_ORIGIN;
  }
  return '';
}

export async function fetchDesktopSettings(): Promise<DesktopSettings | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.getDesktopSettings) return null;
  try {
    return await bridge.getDesktopSettings();
  } catch {
    return null;
  }
}

export async function saveDesktopSettings(
  patch: Partial<DesktopSettings>
): Promise<DesktopSettings | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.updateDesktopSettings) return null;
  try {
    return await bridge.updateDesktopSettings(patch);
  } catch {
    return null;
  }
}

export async function fetchDesktopDiagnostics(): Promise<DesktopDiagnostics | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.getDiagnostics) return null;
  try {
    return await bridge.getDiagnostics();
  } catch {
    return null;
  }
}

export async function fetchDesktopNativeLog(): Promise<{
  ok: boolean;
  log: string;
  path: string;
} | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.getDesktopLog) return null;
  try {
    return await bridge.getDesktopLog();
  } catch {
    return null;
  }
}

export async function saveTextFileDesktop(
  filename: string,
  content: string
): Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string } | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.saveTextFile) return null;
  try {
    return await bridge.saveTextFile(filename, content);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function openDeepSeekDesktopWindow(): Promise<boolean> {
  return openAiDesktopWindow('deepseek');
}

export async function openAiDesktopWindow(
  provider: AiProviderId,
  targetUrl?: string
): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (bridge?.openAiWindow) {
    try {
      const res = await bridge.openAiWindow(provider, targetUrl);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }
  if (provider === 'deepseek' && bridge?.openDeepSeek) {
    try {
      const res = await bridge.openDeepSeek();
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }
  return false;
}

export async function hideAiDesktopWindow(provider: AiProviderId): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.hideAiWindow) return false;
  try {
    const res = await bridge.hideAiWindow(provider);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function toggleAiDesktopWindow(
  provider: AiProviderId
): Promise<{ ok: boolean; visible: boolean }> {
  const bridge = getDesktopBridge();
  if (bridge?.toggleAiWindow) {
    try {
      const res = await bridge.toggleAiWindow(provider);
      return { ok: Boolean(res?.ok), visible: Boolean(res?.visible) };
    } catch {
      return { ok: false, visible: false };
    }
  }
  const ok = await openAiDesktopWindow(provider);
  return { ok, visible: ok };
}

export async function closeAiDesktopWindow(provider: AiProviderId): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.closeAiWindow) return false;
  try {
    const res = await bridge.closeAiWindow(provider);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function fetchDeepSeekDesktopStatus(): Promise<DeepSeekDesktopStatus> {
  const bridge = getDesktopBridge();
  if (!bridge?.getDeepSeekStatus) {
    return { available: false, signedIn: false, windowOpen: false };
  }
  try {
    return await bridge.getDeepSeekStatus();
  } catch {
    return { available: false, signedIn: false, windowOpen: false };
  }
}

export async function sendPromptToDeepSeekDesktop(
  text: string
): Promise<{ ok: boolean; copied: boolean }> {
  const bridge = getDesktopBridge();
  if (!bridge?.sendToDeepSeek) return { ok: false, copied: false };
  try {
    return await bridge.sendToDeepSeek(text);
  } catch {
    return { ok: false, copied: false };
  }
}

export async function logoutDeepSeekDesktop(): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.logoutDeepSeek) return false;
  try {
    const res = await bridge.logoutDeepSeek();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function supportsEmbeddedDeepSeek(): boolean {
  return Boolean(getDesktopBridge()?.syncDeepSeekEmbed);
}

export async function syncDeepSeekDesktopEmbed(bounds: DeepSeekEmbedBounds): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.syncDeepSeekEmbed) return false;
  try {
    const res = await bridge.syncDeepSeekEmbed(bounds);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function moveDeepSeekDesktopEmbed(bounds: DeepSeekEmbedBounds): void {
  const bridge = getDesktopBridge();
  if (bridge?.moveDeepSeekEmbed) {
    bridge.moveDeepSeekEmbed(bounds);
    return;
  }
  if (bridge?.syncDeepSeekEmbed) {
    void bridge.syncDeepSeekEmbed(bounds).catch(() => {});
  }
}

export async function reloadDeepSeekDesktopEmbed(): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.reloadDeepSeekEmbed) return false;
  try {
    const res = await bridge.reloadDeepSeekEmbed();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function subscribeDeepSeekDesktopStatus(
  callback: (status: DeepSeekDesktopStatus) => void
): () => void {
  const bridge = getDesktopBridge();
  if (!bridge?.onDeepSeekStatusChanged) return () => {};
  return bridge.onDeepSeekStatusChanged(callback);
}

export const DEFAULT_DESKTOP_WIDGET_STATE: DesktopWidgetState = {
  lessonOpen: false,
  tasksOpen: false,
  widgetsAlwaysOnTop: true,
  deepSeekAlwaysOnTop: false,
  deepSeekOpen: false,
};

export async function fetchDesktopWidgetState(): Promise<DesktopWidgetState> {
  const bridge = getDesktopBridge();
  if (!bridge?.getDesktopWidgetState) return { ...DEFAULT_DESKTOP_WIDGET_STATE };
  try {
    return await bridge.getDesktopWidgetState();
  } catch {
    return { ...DEFAULT_DESKTOP_WIDGET_STATE };
  }
}

export async function setDesktopWidgetOpen(
  type: 'lesson' | 'tasks',
  open: boolean
): Promise<DesktopWidgetState | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.setDesktopWidgetOpen) return null;
  try {
    return await bridge.setDesktopWidgetOpen(type, open);
  } catch {
    return null;
  }
}

export async function setDesktopWidgetsAlwaysOnTop(
  enabled: boolean
): Promise<DesktopWidgetState | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.setWidgetsAlwaysOnTop) return null;
  try {
    return await bridge.setWidgetsAlwaysOnTop(enabled);
  } catch {
    return null;
  }
}

export async function resetDesktopWidgetPositions(): Promise<DesktopWidgetState | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.resetDesktopWidgetPositions) return null;
  try {
    return await bridge.resetDesktopWidgetPositions();
  } catch {
    return null;
  }
}

export function syncDesktopWidgetPayload(payload: DesktopWidgetPayload): void {
  const bridge = getDesktopBridge();
  if (!bridge?.syncDesktopWidgetData) return;
  try {
    bridge.syncDesktopWidgetData(payload);
  } catch {
    // ignore
  }
}

export async function fetchDesktopWidgetPayload(): Promise<DesktopWidgetPayload | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.getDesktopWidgetData) return null;
  try {
    return await bridge.getDesktopWidgetData();
  } catch {
    return null;
  }
}

export function subscribeDesktopWidgetPayload(
  callback: (payload: DesktopWidgetPayload) => void
): () => void {
  const bridge = getDesktopBridge();
  if (!bridge?.onDesktopWidgetData) return () => {};
  return bridge.onDesktopWidgetData(callback);
}

export function subscribeDesktopWidgetState(
  callback: (state: DesktopWidgetState) => void
): () => void {
  const bridge = getDesktopBridge();
  if (!bridge?.onDesktopWidgetState) return () => {};
  return bridge.onDesktopWidgetState(callback);
}

export async function focusMainAppTab(tab: string): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.focusMainTab) return false;
  try {
    const res = await bridge.focusMainTab(tab);
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function subscribeMainAppNavigateTab(
  callback: (tab: string) => void
): () => void {
  const bridge = getDesktopBridge();
  if (!bridge?.onNavigateTab) return () => {};
  return bridge.onNavigateTab(callback);
}

export async function fetchAllAiDesktopStatuses() {
  const bridge = getDesktopBridge();
  if (!bridge?.getAiStatuses) return null;
  try {
    return await bridge.getAiStatuses();
  } catch {
    return null;
  }
}

export async function fetchGoogleDesktopStatus() {
  const bridge = getDesktopBridge();
  if (!bridge?.getGoogleStatus) return null;
  try {
    return await bridge.getGoogleStatus();
  } catch {
    return null;
  }
}

export async function openGoogleDesktopLogin(): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.loginGoogle) return false;
  try {
    const res = await bridge.loginGoogle();
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function logoutGoogleDesktop() {
  const bridge = getDesktopBridge();
  if (!bridge?.logoutGoogle) return null;
  try {
    return await bridge.logoutGoogle();
  } catch {
    return null;
  }
}

export async function sendContextToAiDesktop(provider: AiProviderId, text: string) {
  const bridge = getDesktopBridge();
  if (!bridge?.sendContextToAiWindow) return { ok: false, copied: false };
  try {
    return await bridge.sendContextToAiWindow(provider, text);
  } catch {
    return { ok: false, copied: false };
  }
}

export async function setMainWindowAlwaysOnTop(enabled: boolean): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.setMainAlwaysOnTop) return false;
  try {
    const res = await bridge.setMainAlwaysOnTop(enabled);
    return Boolean(res?.alwaysOnTop);
  } catch {
    return false;
  }
}

export async function fetchMainWindowAlwaysOnTop(): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (!bridge?.getMainAlwaysOnTop) return false;
  try {
    const res = await bridge.getMainAlwaysOnTop();
    return Boolean(res?.alwaysOnTop);
  } catch {
    return false;
  }
}

export async function openExternalUrlInBrowser(url: string): Promise<boolean> {
  const bridge = getDesktopBridge();
  if (bridge?.openExternalUrl) {
    try {
      const res = await bridge.openExternalUrl(url);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }
  return false;
}

export async function syncRenameAiChatInProvider(
  provider: AiProviderId,
  url: string,
  title: string
): Promise<{ ok: boolean; reason?: string }> {
  const bridge = getDesktopBridge();
  if (!bridge?.renameAiChatInProvider) return { ok: false };
  try {
    return await bridge.renameAiChatInProvider(provider, url, title);
  } catch {
    return { ok: false };
  }
}

export interface AiChatVisitedPayload {
  providerId: AiProviderId;
  url: string;
  title: string;
  updatedAt: string;
}

export function subscribeAiChatVisited(
  callback: (payload: AiChatVisitedPayload) => void
): () => void {
  const bridge = getDesktopBridge();
  if (!bridge?.onAiChatVisited) return () => {};
  return bridge.onAiChatVisited(callback);
}

export interface LocalAiHardwareInfo {
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  gpus: string[];
  platform: string;
}

export async function fetchLocalAiHardwareInfo(): Promise<LocalAiHardwareInfo | null> {
  const bridge = getDesktopBridge();
  if (!bridge?.localAiGetHardwareInfo) return null;
  try {
    return await bridge.localAiGetHardwareInfo();
  } catch {
    return null;
  }
}

export async function pickLocalAiFolderDesktop() {
  const bridge = getDesktopBridge();
  if (!bridge?.localAiPickFolder) return null;
  try {
    return await bridge.localAiPickFolder();
  } catch {
    return null;
  }
}

export async function probeLocalAiEndpoint(
  baseUrl: string,
  protocol: 'ollama' | 'openai'
): Promise<{ ok: boolean; models: string[]; error?: string }> {
  const bridge = getDesktopBridge();
  if (bridge?.localAiProbe) {
    try {
      return await bridge.localAiProbe(baseUrl, protocol);
    } catch {
      return { ok: false, models: [], error: 'Ошибка вызова локального моста.' };
    }
  }
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const pathSuffix = protocol === 'ollama' ? '/api/tags' : '/v1/models';
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`${cleanBase}${pathSuffix}`, { signal: controller.signal });
    if (!resp.ok) {
      return { ok: false, models: [], error: `Сервис ответил кодом ${resp.status}.` };
    }
    const data = (await resp.json().catch(() => ({}))) as {
      models?: Array<{ name?: string }>;
      data?: Array<{ id?: string }>;
    };
    const models =
      protocol === 'ollama'
        ? (data.models ?? []).map((m) => m.name || '').filter(Boolean)
        : (data.data ?? []).map((m) => m.id || '').filter(Boolean);
    return { ok: true, models };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      models: [],
      error: aborted
        ? 'Таймаут подключения. Проверьте, запущен ли сервис на ПК.'
        : 'Браузер не смог достучаться до localhost (возможен блок CORS или HTTPS). В приложении для Windows подключение работает напрямую.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function sendLocalAiChatMessage(payload: {
  baseUrl: string;
  protocol: 'ollama' | 'openai';
  model: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  temperature: number;
  maxTokens: number;
}): Promise<{ ok: boolean; content?: string; error?: string }> {
  const bridge = getDesktopBridge();
  if (bridge?.localAiChat) {
    try {
      return await bridge.localAiChat(payload);
    } catch {
      return { ok: false, error: 'Ошибка вызова локального моста.' };
    }
  }
  const cleanBase = payload.baseUrl.trim().replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 120_000);
  try {
    if (payload.protocol === 'ollama') {
      const resp = await fetch(`${cleanBase}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: payload.model,
          messages: payload.messages,
          stream: false,
          options: {
            temperature: payload.temperature,
            num_predict: payload.maxTokens,
          },
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        return { ok: false, error: `Ollama вернула код ${resp.status}.` };
      }
      const data = (await resp.json().catch(() => ({}))) as { message?: { content?: string } };
      const content = data.message?.content ?? '';
      return content ? { ok: true, content } : { ok: false, error: 'Пустой ответ от модели.' };
    }
    const resp = await fetch(`${cleanBase}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: payload.model || undefined,
        messages: payload.messages,
        temperature: payload.temperature,
        max_tokens: payload.maxTokens,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { ok: false, error: `Сервис вернул код ${resp.status}.` };
    }
    const data = (await resp.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? '';
    return content ? { ok: true, content } : { ok: false, error: 'Пустой ответ от модели.' };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: aborted
        ? 'Превышено время ожидания ответа от локальной модели.'
        : 'Нет связи с локальным сервером. Запустите Ollama / LM Studio / llama.cpp или откройте версию для Windows.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

