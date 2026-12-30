const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dnevnikDesktop', {
  isDesktop: true,
  platform: process.platform,
  getDesktopSettings: () => ipcRenderer.invoke('dnevnik:get-desktop-settings'),
  updateDesktopSettings: (patch) =>
    ipcRenderer.invoke('dnevnik:update-desktop-settings', patch),
  getDiagnostics: () => ipcRenderer.invoke('dnevnik:get-diagnostics'),
  quitApp: () => ipcRenderer.invoke('dnevnik:quit-app'),
  openDeepSeek: () => ipcRenderer.invoke('dnevnik:deepseek-open'),
  closeDeepSeek: () => ipcRenderer.invoke('dnevnik:deepseek-close'),
  openAiWindow: (provider, url) => ipcRenderer.invoke('dnevnik:ai-open', provider, url),
  hideAiWindow: (provider) => ipcRenderer.invoke('dnevnik:ai-hide', provider),
  toggleAiWindow: (provider) => ipcRenderer.invoke('dnevnik:ai-toggle', provider),
  closeAiWindow: (provider) => ipcRenderer.invoke('dnevnik:ai-close', provider),
  syncDeepSeekEmbed: (bounds) => ipcRenderer.invoke('dnevnik:deepseek-embed-sync', bounds),
  moveDeepSeekEmbed: (bounds) => ipcRenderer.send('dnevnik:deepseek-embed-move', bounds),
  reloadDeepSeekEmbed: () => ipcRenderer.invoke('dnevnik:deepseek-reload'),
  getDeepSeekStatus: () => ipcRenderer.invoke('dnevnik:deepseek-status'),
  sendToDeepSeek: (text) => ipcRenderer.invoke('dnevnik:deepseek-send', text),
  logoutDeepSeek: () => ipcRenderer.invoke('dnevnik:deepseek-logout'),
  onDeepSeekStatusChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('dnevnik:deepseek-status-changed', handler);
    return () => ipcRenderer.removeListener('dnevnik:deepseek-status-changed', handler);
  },
  onAiChatVisited: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('dnevnik:ai-chat-visited', handler);
    return () => ipcRenderer.removeListener('dnevnik:ai-chat-visited', handler);
  },
  setDesktopWidgetOpen: (type, open) =>
    ipcRenderer.invoke('dnevnik:desktop-widget-set-open', type, open),
  getDesktopWidgetState: () => ipcRenderer.invoke('dnevnik:desktop-widget-get-state'),
  setWidgetsAlwaysOnTop: (enabled) =>
    ipcRenderer.invoke('dnevnik:desktop-widget-set-top', enabled),
  resetDesktopWidgetPositions: () => ipcRenderer.invoke('dnevnik:desktop-widget-reset'),
  syncDesktopWidgetData: (payload) => ipcRenderer.send('dnevnik:desktop-widget-sync', payload),
  getDesktopWidgetData: () => ipcRenderer.invoke('dnevnik:desktop-widget-get-data'),
  onDesktopWidgetData: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('dnevnik:desktop-widget-data', handler);
    return () => ipcRenderer.removeListener('dnevnik:desktop-widget-data', handler);
  },
  onDesktopWidgetState: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('dnevnik:desktop-widget-state', handler);
    return () => ipcRenderer.removeListener('dnevnik:desktop-widget-state', handler);
  },
  focusMainTab: (tab) => ipcRenderer.invoke('dnevnik:focus-main-tab', tab),
  onNavigateTab: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, tab) => callback(tab);
    ipcRenderer.on('dnevnik:navigate-tab', handler);
    return () => ipcRenderer.removeListener('dnevnik:navigate-tab', handler);
  },
  getAiStatuses: () => ipcRenderer.invoke('dnevnik:ai-statuses'),
  setMainAlwaysOnTop: (enabled) => ipcRenderer.invoke('dnevnik:main-set-top', enabled),
  getMainAlwaysOnTop: () => ipcRenderer.invoke('dnevnik:main-get-top'),
  openExternalUrl: (url) => ipcRenderer.invoke('dnevnik:open-external-url', url),
  renameAiChatInProvider: (provider, url, title) =>
    ipcRenderer.invoke('dnevnik:ai-rename-chat', provider, url, title),
  sendContextToAiWindow: (provider, text) =>
    ipcRenderer.invoke('dnevnik:ai-send-context', provider, text),
  getGoogleStatus: () => ipcRenderer.invoke('dnevnik:google-status'),
  loginGoogle: () => ipcRenderer.invoke('dnevnik:google-login'),
  setGoogleAccountEmail: (email) => ipcRenderer.invoke('dnevnik:google-set-email', email),
  logoutGoogle: () => ipcRenderer.invoke('dnevnik:google-logout'),
  onGoogleStatusChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('dnevnik:google-status-changed', handler);
    return () => ipcRenderer.removeListener('dnevnik:google-status-changed', handler);
  },
  pcGetFolder: () => ipcRenderer.invoke('dnevnik:pc-get-folder'),
  pcSelectFolder: () => ipcRenderer.invoke('dnevnik:pc-select-folder'),
  pcClearFolder: () => ipcRenderer.invoke('dnevnik:pc-clear-folder'),
  pcListFiles: (relPath) => ipcRenderer.invoke('dnevnik:pc-list-files', relPath),
  pcReadFile: (relPath) => ipcRenderer.invoke('dnevnik:pc-read-file', relPath),
  pcWriteFile: (relPath, content) => ipcRenderer.invoke('dnevnik:pc-write-file', relPath, content),
  pcOpenPath: (relPath) => ipcRenderer.invoke('dnevnik:pc-open-path', relPath),
  pcCopyClipboard: (text) => ipcRenderer.invoke('dnevnik:pc-copy-clipboard', text),
  localAiGetHardwareInfo: () => ipcRenderer.invoke('dnevnik:local-ai-hardware'),
  localAiPickFolder: () => ipcRenderer.invoke('dnevnik:local-ai-pick-folder'),
  localAiProbe: (baseUrl, protocol) => ipcRenderer.invoke('dnevnik:local-ai-probe', baseUrl, protocol),
  localAiChat: (payload) => ipcRenderer.invoke('dnevnik:local-ai-chat', payload),
});
