const { app, BrowserWindow, WebContentsView, dialog, protocol, shell, session, Menu, Tray, ipcMain, nativeImage, clipboard, screen } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'dnevnik-dz';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const DEFAULT_DESKTOP_SETTINGS = {
  launchAtLogin: false,
  startInBackground: false,
  closeToTray: false,
  deepSeekAlwaysOnTop: false,
  mainAlwaysOnTop: false,
  deepSeekWindowBounds: null,
  aiWindowBounds: {
    deepseek: null,
    gemini: null,
    claude: null,
    chatgpt: null,
  },
  pcWorkspaceDir: '',
  googleAccountEmail: '',
  widgetsAlwaysOnTop: true,
  widgetsOpen: {
    lesson: false,
    tasks: false,
  },
  widgetBounds: {
    lesson: null,
    tasks: null,
  },
};

let desktopSettings = {
  ...DEFAULT_DESKTOP_SETTINGS,
  aiWindowBounds: { deepseek: null, gemini: null, claude: null, chatgpt: null },
  widgetsOpen: { lesson: false, tasks: false },
  widgetBounds: { lesson: null, tasks: null },
};
let mainWindow = null;
let deepSeekWindow = null;
let deepSeekView = null;
let deepSeekViewAttached = false;
let lastDeepSeekBounds = null;
let deepSeekStatusTimer = null;
let deepSeekBoundsTimer = null;
const desktopWidgetWindows = { lesson: null, tasks: null };
const desktopWidgetBoundsTimers = { lesson: null, tasks: null };
let latestDesktopWidgetPayload = null;
let tray = null;
let isQuitting = false;

const SHARED_AI_PARTITION = 'persist:ai-shared';
const DEEPSEEK_PARTITION = SHARED_AI_PARTITION;
const DEEPSEEK_URL = 'https://chat.deepseek.com/';
const DEEPSEEK_SIGN_IN_URL = 'https://chat.deepseek.com/sign_in';
const GOOGLE_SIGN_IN_URL = 'https://accounts.google.com/ServiceLogin?hl=ru';
let googleLoginWindow = null;

function getDeepSeekSession() {
  return session.fromPartition(SHARED_AI_PARTITION, { cache: true });
}

function isAllowedDeepSeekPopupUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const AI_PROVIDERS = {
  deepseek: {
    id: 'deepseek',
    title: 'DeepSeek — Нейросети',
    url: 'https://chat.deepseek.com/',
    partition: SHARED_AI_PARTITION,
  },
  gemini: {
    id: 'gemini',
    title: 'Gemini — Нейросети',
    url: 'https://gemini.google.com/',
    partition: SHARED_AI_PARTITION,
  },
  claude: {
    id: 'claude',
    title: 'Claude — Нейросети',
    url: 'https://claude.ai/',
    partition: SHARED_AI_PARTITION,
  },
  chatgpt: {
    id: 'chatgpt',
    title: 'ChatGPT — Нейросети',
    url: 'https://chatgpt.com/',
    partition: SHARED_AI_PARTITION,
  },
};
const aiWindows = { deepseek: null, gemini: null, claude: null, chatgpt: null };
const aiBoundsTimers = { deepseek: null, gemini: null, claude: null, chatgpt: null };

function isAuthAllowedHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'deepseek.com' ||
    host.endsWith('.deepseek.com') ||
    host === 'google.com' ||
    host.endsWith('.google.com') ||
    host.endsWith('.gstatic.com') ||
    host.endsWith('.googleusercontent.com') ||
    host === 'claude.ai' ||
    host.endsWith('.claude.ai') ||
    host === 'anthropic.com' ||
    host.endsWith('.anthropic.com') ||
    host === 'chatgpt.com' ||
    host.endsWith('.chatgpt.com') ||
    host === 'openai.com' ||
    host.endsWith('.openai.com') ||
    host === 'auth0.com' ||
    host.endsWith('.auth0.com') ||
    host === 'apple.com' ||
    host.endsWith('.apple.com') ||
    host === 'microsoftonline.com' ||
    host.endsWith('.microsoftonline.com')
  );
}

function attachDeepSeekWebGuards(wc, partitionName = DEEPSEEK_PARTITION) {
  wc.setWindowOpenHandler(({ url }) => {
    if (!isAllowedDeepSeekPopupUrl(url)) return { action: 'deny' };
    try {
      const currentUrl = wc.getURL() || '';
      if (currentUrl.startsWith('data:')) {
        shell.openExternal(url).catch(() => {});
        return { action: 'deny' };
      }
      const host = new URL(url).hostname;
      if (isAuthAllowedHost(host)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 560,
            height: 680,
            autoHideMenuBar: true,
            webPreferences: {
              partition: partitionName,
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
            },
          },
        };
      }
    } catch {
      return { action: 'deny' };
    }
    shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  wc.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedDeepSeekPopupUrl(targetUrl)) {
      event.preventDefault();
    }
  });
}

function schedulePushDeepSeekStatus() {
  if (deepSeekStatusTimer) clearTimeout(deepSeekStatusTimer);
  deepSeekStatusTimer = setTimeout(async () => {
    deepSeekStatusTimer = null;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      const st = await getDeepSeekSessionStatus();
      mainWindow.webContents.send('dnevnik:deepseek-status-changed', st);
    } catch {
      // ignore if window closing
    }
  }, 180);
}

const AI_ALLOWED_HOSTS = {
  deepseek: ['chat.deepseek.com'],
  gemini: ['gemini.google.com'],
  claude: ['claude.ai'],
  chatgpt: ['chatgpt.com', 'chat.openai.com'],
};

function sanitizeAiTargetUrl(providerId, rawUrl) {
  if (typeof rawUrl !== 'string' || !Object.prototype.hasOwnProperty.call(AI_ALLOWED_HOSTS, providerId)) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (!AI_ALLOWED_HOSTS[providerId].includes(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isSpecificAiChatUrl(providerId, rawUrl) {
  const safeUrl = sanitizeAiTargetUrl(providerId, rawUrl);
  if (!safeUrl) return false;
  try {
    const parsed = new URL(safeUrl);
    const p = parsed.pathname;
    if (/\/(sign_in|sign_up|login|logout|auth|accounts|settings|privacy|terms)\b/i.test(p)) {
      return false;
    }
    if (providerId === 'deepseek') return /^\/a\/chat\/s\/[^/]+/i.test(p);
    if (providerId === 'gemini') return /^\/(?:u\/\d+\/)?(?:app|share)\/[^/]+/i.test(p);
    if (providerId === 'claude') return /^\/chat\/[^/]+/i.test(p);
    if (providerId === 'chatgpt') return /^\/(?:g\/[^/]+\/)?c\/[^/]+/i.test(p);
    return false;
  } catch {
    return false;
  }
}

function buildAiRecoveryHtml(title, message, targetUrl) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const safeTitle = esc(title);
  const safeMsg = esc(message);
  const safeUrl = esc(targetUrl);
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  html,body{margin:0;height:100%;background:#0f172a;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex;align-items:center;justify-content:center}
  .card{max-width:440px;width:calc(100% - 32px);background:#1e293b;border-radius:16px;padding:24px;text-align:center}
  h1{font-size:18px;margin:0 0 8px;font-weight:700}
  p{font-size:14px;line-height:1.45;color:#cbd5e1;margin:0 0 18px}
  .row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
  a.btn{display:inline-flex;align-items:center;justify-content:center;height:38px;padding:0 16px;border-radius:10px;text-decoration:none;font-size:14px;font-weight:600}
  a.primary{background:#2563eb;color:#fff}
  a.secondary{background:#334155;color:#f1f5f9}
</style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>${safeMsg}</p>
    <div class="row">
      <a class="btn primary" href="${safeUrl}">Повторить</a>
      <a class="btn secondary" href="${safeUrl}" target="_blank" rel="noopener noreferrer">Открыть в браузере</a>
    </div>
  </div>
</body>
</html>`)}`;
}

function attachAiWindowLoadingAndRecovery(win, providerId, getTargetUrl) {
  let loadTimer = null;
  let showingRecovery = false;
  const cfg = AI_PROVIDERS[providerId];
  const label = cfg ? cfg.title : 'Нейросеть';

  const clearTimer = () => {
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = null;
    }
  };

  const showRecovery = (message) => {
    if (!win || win.isDestroyed() || showingRecovery) return;
    showingRecovery = true;
    clearTimer();
    const targetUrl = sanitizeAiTargetUrl(providerId, getTargetUrl()) || (cfg ? cfg.url : 'https://chat.deepseek.com/');
    win.loadURL(buildAiRecoveryHtml(label, message, targetUrl)).catch(() => {});
  };

  const armTimer = () => {
    clearTimer();
    loadTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      if (win.webContents.isLoading()) {
        showRecovery('Сайт загружается слишком долго. Проверьте сеть, VPN или откройте в обычном браузере.');
      }
    }, 12000);
  };

  win.webContents.on('will-navigate', (_event, targetUrl) => {
    if (typeof targetUrl === 'string' && targetUrl.startsWith('https://')) {
      showingRecovery = false;
      armTimer();
    }
  });

  win.webContents.on('did-start-loading', () => {
    const cur = win.webContents.getURL() || '';
    if (cur.startsWith('data:')) return;
    showingRecovery = false;
    armTimer();
  });

  win.webContents.on('did-finish-load', () => {
    const cur = win.webContents.getURL() || '';
    if (!cur.startsWith('data:')) {
      showingRecovery = false;
      clearTimer();
    }
  });

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    if (errorCode === -3) return; // ERR_ABORTED during rapid switch
    if (validatedURL && validatedURL.startsWith('data:')) return;
    showRecovery(`Не удалось загрузить страницу (${errorDescription || `код ${errorCode}`}).`);
  });

  win.on('closed', () => clearTimer());
}

async function tryRenameChatInProviderWindow(providerId, chatUrl, newTitle) {
  const win = getAiWindowInstance(providerId);
  if (!win || win.isDestroyed()) {
    return { ok: false, reason: 'Окно нейросети закрыто — название обновлено в списке дневника.' };
  }
  const cleanTitle = String(newTitle || '').trim().slice(0, 100);
  if (!cleanTitle) return { ok: false, reason: 'Пустое название.' };

  const currentUrl = win.webContents.getURL() || '';
  const targetSafe = sanitizeAiTargetUrl(providerId, chatUrl);
  if (targetSafe && !currentUrl.startsWith(targetSafe.split('?')[0])) {
    return {
      ok: false,
      reason: 'Этот чат сейчас не открыт в окне нейросети — название обновлено в списке дневника.',
    };
  }

  try {
    const res = await win.webContents.executeJavaScript(
      `(function(nextTitle) {
        try {
          if (document && document.title) {
            // Update tab title immediately for visual sync
            document.title = nextTitle;
          }
          // Best-effort inline rename input if user already has rename field open
          const renameInput = document.querySelector('input[type="text"]:focus, input[aria-label*="name" i], input[aria-label*="назван" i]');
          if (renameInput) {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
            setter.call(renameInput, nextTitle);
            renameInput.dispatchEvent(new Event('input', { bubbles: true }));
            renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            return { ok: true, synced: true };
          }
          return { ok: false, synced: false };
        } catch (e) {
          return { ok: false, synced: false };
        }
      })(${JSON.stringify(cleanTitle)})`,
      true
    );
    if (res && res.synced) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: 'Сайт нейросети защищает переименование от скриптов; название сохранено в дневнике.',
    };
  } catch {
    return { ok: false, reason: 'Не удалось обратиться к окну нейросети.' };
  }
}

const aiChatEmitTimers = {};
const aiChatLastSnapshot = {};

function schedulePushAiChatVisited(providerId, wc) {
  if (!wc || wc.isDestroyed()) return;
  if (aiChatEmitTimers[providerId]) clearTimeout(aiChatEmitTimers[providerId]);
  aiChatEmitTimers[providerId] = setTimeout(() => {
    aiChatEmitTimers[providerId] = null;
    if (!wc || wc.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return;
    try {
      const currentUrl = wc.getURL() || '';
      if (!isSpecificAiChatUrl(providerId, currentUrl)) return;
      const title = typeof wc.getTitle === 'function' ? String(wc.getTitle() || '').trim() : '';
      const key = `${currentUrl}||${title}`;
      if (aiChatLastSnapshot[providerId] === key) return;
      aiChatLastSnapshot[providerId] = key;
      mainWindow.webContents.send('dnevnik:ai-chat-visited', {
        providerId,
        url: currentUrl,
        title,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // ignore if closing
    }
  }, 320);
}

function attachAiChatTracker(providerId, wc) {
  if (!wc || wc.isDestroyed()) return;
  const trigger = () => schedulePushAiChatVisited(providerId, wc);
  wc.on('did-navigate', trigger);
  wc.on('did-navigate-in-page', trigger);
  wc.on('page-title-updated', trigger);
  wc.on('did-finish-load', trigger);
}

function ensureDeepSeekView() {
  if (deepSeekView && !deepSeekView.webContents.isDestroyed()) {
    return deepSeekView;
  }

  const view = new WebContentsView({
    webPreferences: {
      partition: DEEPSEEK_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  view.setBackgroundColor('#141416');
  attachDeepSeekWebGuards(view.webContents);

  view.webContents.on('did-navigate', () => schedulePushDeepSeekStatus());
  view.webContents.on('did-navigate-in-page', () => schedulePushDeepSeekStatus());
  view.webContents.on('did-finish-load', () => schedulePushDeepSeekStatus());
  attachAiChatTracker('deepseek', view.webContents);

  try {
    const dsSession = getDeepSeekSession();
    if (!dsSession.__dnevnikCookieWatched) {
      dsSession.__dnevnikCookieWatched = true;
      dsSession.cookies.on('changed', (_event, cookie) => {
        if (cookie && typeof cookie.domain === 'string' && cookie.domain.includes('deepseek.com')) {
          schedulePushDeepSeekStatus();
        }
      });
    }
  } catch {
    // ignore listener errors
  }

  view.webContents.loadURL(DEEPSEEK_URL).catch(() => {});
  deepSeekView = view;
  deepSeekViewAttached = false;
  return view;
}

function syncEmbeddedDeepSeekView(boundsPatch) {
  if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, attached: false };
  const visible = Boolean(boundsPatch && boundsPatch.visible);
  if (!visible) {
    if (deepSeekView && deepSeekViewAttached) {
      try {
        mainWindow.contentView.removeChildView(deepSeekView);
      } catch {
        // ignore
      }
      deepSeekViewAttached = false;
      lastDeepSeekBounds = null;
    }
    return { ok: true, attached: false };
  }

  const content = mainWindow.getContentBounds();
  const maxW = Math.max(100, content.width);
  const maxH = Math.max(100, content.height);
  const rawX = Number(boundsPatch.x);
  const rawY = Number(boundsPatch.y);
  const rawW = Number(boundsPatch.width);
  const rawH = Number(boundsPatch.height);
  if (![rawX, rawY, rawW, rawH].every((n) => Number.isFinite(n))) {
    return { ok: false, attached: deepSeekViewAttached };
  }

  const left = Math.round(rawX);
  const top = Math.round(rawY);
  const right = Math.round(rawX + rawW);
  const bottom = Math.round(rawY + rawH);
  const x = Math.max(0, Math.min(maxW - 1, left));
  const y = Math.max(0, Math.min(maxH - 1, top));
  const width = Math.max(1, Math.min(maxW, right) - x);
  const height = Math.max(1, Math.min(maxH, bottom) - y);

  const view = ensureDeepSeekView();
  if (!deepSeekViewAttached) {
    try {
      mainWindow.contentView.addChildView(view);
      deepSeekViewAttached = true;
      lastDeepSeekBounds = null;
    } catch {
      return { ok: false, attached: false };
    }
  }
  if (
    !lastDeepSeekBounds ||
    lastDeepSeekBounds.x !== x ||
    lastDeepSeekBounds.y !== y ||
    lastDeepSeekBounds.width !== width ||
    lastDeepSeekBounds.height !== height
  ) {
    view.setBounds({ x, y, width, height });
    lastDeepSeekBounds = { x, y, width, height };
  }
  return { ok: true, attached: true };
}

function normalizeBounds(raw, minWidth, minHeight) {
  if (!raw || typeof raw !== 'object') return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  const width = Number(raw.width);
  const height = Number(raw.height);
  if (![x, y, width, height].every((n) => Number.isFinite(n))) return null;
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(minWidth, Math.round(width)),
    height: Math.max(minHeight, Math.round(height)),
  };
}

function clampBoundsToVisibleDisplays(bounds, fallback) {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const fallbackArea = primary ? primary.workArea : { x: 0, y: 0, width: 1280, height: 720 };
  if (!bounds) {
    return {
      x: Math.round(fallbackArea.x + fallback.offsetX),
      y: Math.round(fallbackArea.y + fallback.offsetY),
      width: fallback.width,
      height: fallback.height,
    };
  }
  const visible = displays.some((d) => {
    const a = d.workArea;
    return (
      bounds.x < a.x + a.width - 80 &&
      bounds.x + bounds.width > a.x + 80 &&
      bounds.y < a.y + a.height - 60 &&
      bounds.y + bounds.height > a.y + 40
    );
  });
  if (!visible) {
    return {
      x: Math.round(fallbackArea.x + fallback.offsetX),
      y: Math.round(fallbackArea.y + fallback.offsetY),
      width: Math.min(bounds.width, fallbackArea.width - 40),
      height: Math.min(bounds.height, fallbackArea.height - 40),
    };
  }
  return bounds;
}

function getDefaultWidgetFallback(type) {
  const primary = screen.getPrimaryDisplay();
  const area = primary ? primary.workArea : { x: 0, y: 0, width: 1280, height: 720 };
  if (type === 'lesson') {
    const width = 360;
    const height = 210;
    return {
      width,
      height,
      offsetX: Math.max(16, area.width - width - 24),
      offsetY: 24,
    };
  }
  const width = 370;
  const height = 350;
  return {
    width,
    height,
    offsetX: Math.max(16, area.width - width - 24),
    offsetY: 252,
  };
}

function getIconFile() {
  const ico = path.join(__dirname, 'icon.ico');
  const png = path.join(__dirname, 'icon.png');
  if (process.platform === 'win32' && fs.existsSync(ico)) return ico;
  if (fs.existsSync(png)) return png;
  return undefined;
}

function scheduleSaveDeepSeekBounds(win) {
  if (deepSeekBoundsTimer) clearTimeout(deepSeekBoundsTimer);
  deepSeekBoundsTimer = setTimeout(() => {
    deepSeekBoundsTimer = null;
    if (!win || win.isDestroyed() || win.isMinimized() || win.isMaximized()) return;
    const b = win.getBounds();
    desktopSettings = {
      ...desktopSettings,
      deepSeekWindowBounds: normalizeBounds(b, 480, 520),
    };
    saveDesktopSettings();
  }, 250);
}

function openDeepSeekWindow(targetUrl) {
  const safeTargetUrl = sanitizeAiTargetUrl('deepseek', targetUrl);
  if (deepSeekWindow && !deepSeekWindow.isDestroyed()) {
    if (deepSeekWindow.isMinimized()) deepSeekWindow.restore();
    deepSeekWindow.setAlwaysOnTop(Boolean(desktopSettings.deepSeekAlwaysOnTop));
    if (safeTargetUrl && deepSeekWindow.webContents.getURL() !== safeTargetUrl) {
      deepSeekWindow.loadURL(safeTargetUrl).catch(() => {});
    }
    deepSeekWindow.show();
    deepSeekWindow.focus();
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
    return deepSeekWindow;
  }

  const primary = screen.getPrimaryDisplay();
  const area = primary ? primary.workArea : { x: 0, y: 0, width: 1280, height: 800 };
  const initialBounds = clampBoundsToVisibleDisplays(
    normalizeBounds(desktopSettings.deepSeekWindowBounds, 480, 520),
    {
      width: Math.min(1040, Math.max(640, area.width - 120)),
      height: Math.min(760, Math.max(560, area.height - 90)),
      offsetX: 80,
      offsetY: 40,
    }
  );

  const dsWin = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: 480,
    minHeight: 520,
    title: 'DeepSeek — Дневник ДЗ',
    backgroundColor: '#141416',
    icon: getIconFile(),
    autoHideMenuBar: true,
    alwaysOnTop: Boolean(desktopSettings.deepSeekAlwaysOnTop),
    webPreferences: {
      partition: DEEPSEEK_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  dsWin.setMenuBarVisibility(false);
  attachDeepSeekWebGuards(dsWin.webContents);

  dsWin.webContents.on('did-navigate', () => schedulePushDeepSeekStatus());
  dsWin.webContents.on('did-navigate-in-page', () => schedulePushDeepSeekStatus());
  dsWin.webContents.on('did-finish-load', () => schedulePushDeepSeekStatus());
  attachAiWindowLoadingAndRecovery(dsWin, 'deepseek', () => safeTargetUrl || DEEPSEEK_URL);
  attachAiChatTracker('deepseek', dsWin.webContents);

  try {
    const dsSession = getDeepSeekSession();
    if (!dsSession.__dnevnikCookieWatched) {
      dsSession.__dnevnikCookieWatched = true;
      dsSession.cookies.on('changed', (_event, cookie) => {
        if (cookie && typeof cookie.domain === 'string' && cookie.domain.includes('deepseek.com')) {
          schedulePushDeepSeekStatus();
        }
      });
    }
  } catch {
    // ignore listener errors
  }

  dsWin.on('move', () => scheduleSaveDeepSeekBounds(dsWin));
  dsWin.on('resize', () => scheduleSaveDeepSeekBounds(dsWin));
  dsWin.on('show', () => {
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
  });
  dsWin.on('hide', () => {
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
  });
  dsWin.on('minimize', () => schedulePushDeepSeekStatus());
  dsWin.on('restore', () => schedulePushDeepSeekStatus());

  dsWin.on('closed', () => {
    deepSeekWindow = null;
    aiWindows.deepseek = null;
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
  });

  dsWin.loadURL(safeTargetUrl || DEEPSEEK_URL).catch(() => {});
  deepSeekWindow = dsWin;
  aiWindows.deepseek = dsWin;
  schedulePushDeepSeekStatus();
  refreshTrayMenu();
  return dsWin;
}

function getDesktopWidgetState() {
  return {
    lessonOpen: Boolean(desktopWidgetWindows.lesson && !desktopWidgetWindows.lesson.isDestroyed()),
    tasksOpen: Boolean(desktopWidgetWindows.tasks && !desktopWidgetWindows.tasks.isDestroyed()),
    widgetsAlwaysOnTop: Boolean(desktopSettings.widgetsAlwaysOnTop),
    deepSeekAlwaysOnTop: Boolean(desktopSettings.deepSeekAlwaysOnTop),
    deepSeekOpen: Boolean(deepSeekWindow && !deepSeekWindow.isDestroyed()),
  };
}

function broadcastDesktopWidgetState() {
  const state = getDesktopWidgetState();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('dnevnik:desktop-widget-state', state);
  }
  for (const type of ['lesson', 'tasks']) {
    const win = desktopWidgetWindows[type];
    if (win && !win.isDestroyed()) {
      win.webContents.send('dnevnik:desktop-widget-state', state);
    }
  }
}

function broadcastDesktopWidgetData() {
  if (!latestDesktopWidgetPayload) return;
  for (const type of ['lesson', 'tasks']) {
    const win = desktopWidgetWindows[type];
    if (win && !win.isDestroyed()) {
      win.webContents.send('dnevnik:desktop-widget-data', latestDesktopWidgetPayload);
    }
  }
}

function scheduleSaveWidgetBounds(type, win) {
  if (desktopWidgetBoundsTimers[type]) clearTimeout(desktopWidgetBoundsTimers[type]);
  desktopWidgetBoundsTimers[type] = setTimeout(() => {
    desktopWidgetBoundsTimers[type] = null;
    if (!win || win.isDestroyed()) return;
    const minW = 280;
    const minH = type === 'lesson' ? 150 : 210;
    desktopSettings = {
      ...desktopSettings,
      widgetBounds: {
        ...desktopSettings.widgetBounds,
        [type]: normalizeBounds(win.getBounds(), minW, minH),
      },
    };
    saveDesktopSettings();
  }, 250);
}

function openDesktopWidget(type, persistOpen = true) {
  if (type !== 'lesson' && type !== 'tasks') return false;
  const existing = desktopWidgetWindows[type];
  if (existing && !existing.isDestroyed()) {
    existing.setAlwaysOnTop(Boolean(desktopSettings.widgetsAlwaysOnTop));
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    if (persistOpen) {
      desktopSettings = {
        ...desktopSettings,
        widgetsOpen: { ...desktopSettings.widgetsOpen, [type]: true },
      };
      saveDesktopSettings();
    }
    refreshTrayMenu();
    broadcastDesktopWidgetState();
    return true;
  }

  const minW = 280;
  const minH = type === 'lesson' ? 150 : 210;
  const initialBounds = clampBoundsToVisibleDisplays(
    normalizeBounds(desktopSettings.widgetBounds?.[type], minW, minH),
    getDefaultWidgetFallback(type)
  );

  const wWin = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: minW,
    minHeight: minH,
    frame: false,
    resizable: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: true,
    backgroundColor: '#0f172a',
    title: type === 'lesson' ? 'Виджет — Текущая пара' : 'Виджет — Что сделать',
    icon: getIconFile(),
    alwaysOnTop: Boolean(desktopSettings.widgetsAlwaysOnTop),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  wWin.once('ready-to-show', () => {
    if (!wWin.isDestroyed()) {
      wWin.showInactive();
      broadcastDesktopWidgetData();
      broadcastDesktopWidgetState();
    }
  });

  wWin.on('move', () => scheduleSaveWidgetBounds(type, wWin));
  wWin.on('resize', () => scheduleSaveWidgetBounds(type, wWin));

  wWin.on('closed', () => {
    desktopWidgetWindows[type] = null;
    if (!isQuitting) {
      desktopSettings = {
        ...desktopSettings,
        widgetsOpen: { ...desktopSettings.widgetsOpen, [type]: false },
      };
      saveDesktopSettings();
    }
    refreshTrayMenu();
    broadcastDesktopWidgetState();
  });

  wWin.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  wWin.loadURL(`${APP_ORIGIN}/?widget=${type}&desktopWidget=1`).catch(() => {});
  desktopWidgetWindows[type] = wWin;

  if (persistOpen) {
    desktopSettings = {
      ...desktopSettings,
      widgetsOpen: { ...desktopSettings.widgetsOpen, [type]: true },
    };
    saveDesktopSettings();
  }
  refreshTrayMenu();
  broadcastDesktopWidgetState();
  return true;
}

function closeDesktopWidget(type, persistClosed = true) {
  if (type !== 'lesson' && type !== 'tasks') return false;
  const win = desktopWidgetWindows[type];
  if (persistClosed) {
    desktopSettings = {
      ...desktopSettings,
      widgetsOpen: { ...desktopSettings.widgetsOpen, [type]: false },
    };
    saveDesktopSettings();
  }
  if (win && !win.isDestroyed()) {
    win.close();
  } else {
    refreshTrayMenu();
    broadcastDesktopWidgetState();
  }
  return true;
}

function setWidgetsAlwaysOnTop(enabled) {
  const next = Boolean(enabled);
  desktopSettings = { ...desktopSettings, widgetsAlwaysOnTop: next };
  saveDesktopSettings();
  for (const type of ['lesson', 'tasks']) {
    const win = desktopWidgetWindows[type];
    if (win && !win.isDestroyed()) {
      win.setAlwaysOnTop(next);
    }
  }
  refreshTrayMenu();
  broadcastDesktopWidgetState();
  return getDesktopWidgetState();
}

function resetDesktopWidgetPositions() {
  desktopSettings = {
    ...desktopSettings,
    widgetBounds: { lesson: null, tasks: null },
  };
  saveDesktopSettings();
  for (const type of ['lesson', 'tasks']) {
    const win = desktopWidgetWindows[type];
    if (win && !win.isDestroyed()) {
      const bounds = clampBoundsToVisibleDisplays(null, getDefaultWidgetFallback(type));
      win.setBounds(bounds);
    }
  }
  return getDesktopWidgetState();
}

function scheduleSaveAiWindowBounds(providerId, win) {
  if (providerId === 'deepseek') {
    scheduleSaveDeepSeekBounds(win);
    return;
  }
  if (aiBoundsTimers[providerId]) clearTimeout(aiBoundsTimers[providerId]);
  aiBoundsTimers[providerId] = setTimeout(() => {
    aiBoundsTimers[providerId] = null;
    if (!win || win.isDestroyed() || win.isMinimized() || win.isMaximized()) return;
    const b = win.getBounds();
    const prevMap =
      desktopSettings.aiWindowBounds && typeof desktopSettings.aiWindowBounds === 'object'
        ? desktopSettings.aiWindowBounds
        : {};
    desktopSettings = {
      ...desktopSettings,
      aiWindowBounds: {
        ...prevMap,
        [providerId]: normalizeBounds(b, 480, 520),
      },
    };
    saveDesktopSettings();
  }, 250);
}

function getAiWindowInstance(providerId) {
  if (providerId === 'deepseek') {
    return deepSeekWindow && !deepSeekWindow.isDestroyed() ? deepSeekWindow : null;
  }
  const win = aiWindows[providerId];
  return win && !win.isDestroyed() ? win : null;
}

function isAiWindowVisible(providerId) {
  const win = getAiWindowInstance(providerId);
  return Boolean(win && win.isVisible() && !win.isMinimized());
}

function openAiWindow(providerId, targetUrl) {
  const cfg = AI_PROVIDERS[providerId];
  if (!cfg) return null;
  if (providerId === 'deepseek') {
    const win = openDeepSeekWindow(targetUrl);
    aiWindows.deepseek = win;
    return win;
  }

  const safeTargetUrl = sanitizeAiTargetUrl(providerId, targetUrl);
  const existing = aiWindows[providerId];
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.setAlwaysOnTop(Boolean(desktopSettings.deepSeekAlwaysOnTop));
    if (safeTargetUrl && existing.webContents.getURL() !== safeTargetUrl) {
      existing.loadURL(safeTargetUrl).catch(() => {});
    }
    existing.show();
    existing.focus();
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
    return existing;
  }

  const primary = screen.getPrimaryDisplay();
  const area = primary ? primary.workArea : { x: 0, y: 0, width: 1280, height: 800 };
  const offsets = {
    gemini: { x: 100, y: 50 },
    claude: { x: 125, y: 65 },
    chatgpt: { x: 150, y: 80 },
  };
  const off = offsets[providerId] || { x: 90, y: 45 };
  const savedBounds = desktopSettings.aiWindowBounds?.[providerId] || null;
  const initialBounds = clampBoundsToVisibleDisplays(
    normalizeBounds(savedBounds, 480, 520),
    {
      width: Math.min(1040, Math.max(640, area.width - 120)),
      height: Math.min(760, Math.max(560, area.height - 90)),
      offsetX: off.x,
      offsetY: off.y,
    }
  );

  const aiWin = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    minWidth: 480,
    minHeight: 520,
    title: cfg.title,
    backgroundColor: '#141416',
    icon: getIconFile(),
    autoHideMenuBar: true,
    alwaysOnTop: Boolean(desktopSettings.deepSeekAlwaysOnTop),
    webPreferences: {
      partition: cfg.partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  aiWin.setMenuBarVisibility(false);
  attachDeepSeekWebGuards(aiWin.webContents, cfg.partition);

  aiWin.webContents.on('did-navigate', () => schedulePushDeepSeekStatus());
  aiWin.webContents.on('did-navigate-in-page', () => schedulePushDeepSeekStatus());
  aiWin.webContents.on('did-finish-load', () => schedulePushDeepSeekStatus());
  attachAiWindowLoadingAndRecovery(aiWin, providerId, () => safeTargetUrl || cfg.url);
  attachAiChatTracker(providerId, aiWin.webContents);

  aiWin.on('move', () => scheduleSaveAiWindowBounds(providerId, aiWin));
  aiWin.on('resize', () => scheduleSaveAiWindowBounds(providerId, aiWin));
  aiWin.on('show', () => {
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
  });
  aiWin.on('hide', () => {
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
  });
  aiWin.on('minimize', () => schedulePushDeepSeekStatus());
  aiWin.on('restore', () => schedulePushDeepSeekStatus());

  aiWin.on('closed', () => {
    aiWindows[providerId] = null;
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
  });

  aiWin.loadURL(safeTargetUrl || cfg.url).catch(() => {});
  aiWindows[providerId] = aiWin;
  schedulePushDeepSeekStatus();
  refreshTrayMenu();
  return aiWin;
}

function hideAiWindow(providerId) {
  const win = getAiWindowInstance(providerId);
  if (win) {
    win.hide();
    schedulePushDeepSeekStatus();
    refreshTrayMenu();
    return true;
  }
  return false;
}

function toggleAiWindow(providerId) {
  const cfg = AI_PROVIDERS[providerId];
  if (!cfg) return { ok: false, visible: false };
  if (isAiWindowVisible(providerId)) {
    hideAiWindow(providerId);
    return { ok: true, visible: false };
  }
  openAiWindow(providerId);
  return { ok: true, visible: true };
}

function closeAiWindow(providerId) {
  if (providerId === 'deepseek') {
    if (deepSeekWindow && !deepSeekWindow.isDestroyed()) deepSeekWindow.close();
    return true;
  }
  const win = aiWindows[providerId];
  if (win && !win.isDestroyed()) {
    win.close();
  }
  return true;
}

function setDeepSeekAlwaysOnTop(enabled) {
  const next = Boolean(enabled);
  desktopSettings = { ...desktopSettings, deepSeekAlwaysOnTop: next };
  saveDesktopSettings();
  if (deepSeekWindow && !deepSeekWindow.isDestroyed()) {
    deepSeekWindow.setAlwaysOnTop(next);
  }
  for (const key of Object.keys(aiWindows)) {
    const w = aiWindows[key];
    if (w && !w.isDestroyed()) w.setAlwaysOnTop(next);
  }
  refreshTrayMenu();
  broadcastDesktopWidgetState();
  return next;
}

async function getDeepSeekSessionStatus() {
  try {
    const cookies = await getDeepSeekSession().cookies.get({ domain: 'deepseek.com' });
    const hasAuthCookie = cookies.some(
      (c) => c.value && c.value.length > 0 && /token|session|auth|user|ds_/i.test(c.name)
    );
    let currentUrl = '';
    if (deepSeekWindow && !deepSeekWindow.isDestroyed()) {
      currentUrl = deepSeekWindow.webContents.getURL() || '';
    } else if (deepSeekView && !deepSeekView.webContents.isDestroyed()) {
      currentUrl = deepSeekView.webContents.getURL() || '';
    }
    const onSignInPage = /\/sign_in|\/login|\/sign_up/i.test(currentUrl);
    const onChatHome = /^https:\/\/chat\.deepseek\.com\/(?!sign_in|login|sign_up)/i.test(currentUrl);
    const signedIn = !onSignInPage && (hasAuthCookie || (onChatHome && cookies.length > 1));
    return {
      available: true,
      embeddedSupported: false,
      signedIn,
      windowOpen: Boolean(deepSeekWindow && !deepSeekWindow.isDestroyed()),
      embeddedOpen: deepSeekViewAttached,
    };
  } catch {
    return {
      available: true,
      embeddedSupported: true,
      signedIn: false,
      windowOpen: Boolean(deepSeekWindow && !deepSeekWindow.isDestroyed()),
      embeddedOpen: deepSeekViewAttached,
    };
  }
}

function getSettingsFilePath() {
  return path.join(app.getPath('userData'), 'desktop-settings.json');
}

function resolveConfinedWorkspacePath(relativePath) {
  const baseDir = desktopSettings.pcWorkspaceDir;
  if (!baseDir || typeof baseDir !== 'string') return null;
  const resolvedBase = path.resolve(baseDir);
  if (!fs.existsSync(resolvedBase)) return null;
  const rawRel = typeof relativePath === 'string' ? relativePath.trim() : '.';
  if (rawRel.includes('\0')) return null;
  if (rawRel !== '.' && (path.isAbsolute(rawRel) || /^[a-zA-Z]:/.test(rawRel))) {
    return null;
  }
  const target = rawRel === '.' ? resolvedBase : path.resolve(resolvedBase, rawRel);
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return { baseDir: resolvedBase, target };
}

async function getGoogleSessionStatus() {
  try {
    const shared = getDeepSeekSession();
    const cookies = await shared.cookies.get({ domain: 'google.com' });
    const hasAuth = cookies.some(
      (c) =>
        c.value &&
        c.value.length > 0 &&
        /^(SID|__Secure-1PSID|__Secure-3PSID|SAPISID|HSID)$/i.test(c.name)
    );
    return {
      available: true,
      signedIn: hasAuth,
      email: desktopSettings.googleAccountEmail || '',
      sharedSessionActive: true,
    };
  } catch {
    return {
      available: true,
      signedIn: false,
      email: desktopSettings.googleAccountEmail || '',
      sharedSessionActive: true,
    };
  }
}

async function getAllAiStatuses() {
  try {
    const shared = getDeepSeekSession();
    const [dsCookies, gCookies, clCookies, oaiCookies, gptCookies] = await Promise.all([
      shared.cookies.get({ domain: 'deepseek.com' }),
      shared.cookies.get({ domain: 'google.com' }),
      shared.cookies.get({ domain: 'claude.ai' }),
      shared.cookies.get({ domain: 'openai.com' }),
      shared.cookies.get({ domain: 'chatgpt.com' }),
    ]);

    const hasCookie = (arr, re) =>
      arr.some((c) => c.value && c.value.length > 0 && re.test(c.name));

    const dsSignedIn = hasCookie(dsCookies, /token|session|auth|user|ds_/i);
    const gSignedIn = hasCookie(
      gCookies,
      /^(SID|__Secure-1PSID|__Secure-3PSID|SAPISID|HSID)$/i
    );
    const clSignedIn = hasCookie(clCookies, /session|auth|lastActiveOrg|routingHint/i);
    const gptSignedIn =
      hasCookie(gptCookies, /session|auth|puid|oai-did/i) ||
      hasCookie(oaiCookies, /session|auth|did|token/i);

    const nowIso = new Date().toISOString();
    return {
      deepseek: {
        signedIn: dsSignedIn,
        accountLabel: '',
        source: dsSignedIn ? 'desktop_session' : 'none',
        windowOpen: isAiWindowVisible('deepseek'),
        updatedAt: nowIso,
      },
      gemini: {
        signedIn: gSignedIn,
        accountLabel: gSignedIn ? desktopSettings.googleAccountEmail || '' : '',
        source: gSignedIn ? 'desktop_session' : 'none',
        windowOpen: isAiWindowVisible('gemini'),
        updatedAt: nowIso,
      },
      claude: {
        signedIn: clSignedIn,
        accountLabel: '',
        source: clSignedIn ? 'desktop_session' : 'none',
        windowOpen: isAiWindowVisible('claude'),
        updatedAt: nowIso,
      },
      chatgpt: {
        signedIn: gptSignedIn,
        accountLabel: '',
        source: gptSignedIn ? 'desktop_session' : 'none',
        windowOpen: isAiWindowVisible('chatgpt'),
        updatedAt: nowIso,
      },
    };
  } catch {
    return null;
  }
}

function openGoogleLoginWindow() {
  if (googleLoginWindow && !googleLoginWindow.isDestroyed()) {
    if (googleLoginWindow.isMinimized()) googleLoginWindow.restore();
    googleLoginWindow.show();
    googleLoginWindow.focus();
    return googleLoginWindow;
  }
  const win = new BrowserWindow({
    width: 540,
    height: 680,
    title: 'Вход в Google — Дневник ДЗ',
    backgroundColor: '#141416',
    icon: getIconFile(),
    autoHideMenuBar: true,
    webPreferences: {
      partition: SHARED_AI_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
  attachDeepSeekWebGuards(win.webContents, SHARED_AI_PARTITION);
  const pushUpdate = () => {
    schedulePushDeepSeekStatus();
    if (mainWindow && !mainWindow.isDestroyed()) {
      void getGoogleSessionStatus().then((st) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('dnevnik:google-status-changed', st);
        }
      });
    }
  };
  win.webContents.on('did-navigate', pushUpdate);
  win.webContents.on('did-finish-load', pushUpdate);
  win.on('closed', () => {
    googleLoginWindow = null;
    pushUpdate();
  });
  win.loadURL(GOOGLE_SIGN_IN_URL).catch(() => {});
  googleLoginWindow = win;
  return win;
}

function normalizeDesktopSettings(raw) {
  return {
    launchAtLogin: Boolean(raw?.launchAtLogin),
    startInBackground: Boolean(raw?.startInBackground),
    closeToTray: Boolean(raw?.closeToTray),
    deepSeekAlwaysOnTop: Boolean(raw?.deepSeekAlwaysOnTop),
    mainAlwaysOnTop: Boolean(raw?.mainAlwaysOnTop),
    deepSeekWindowBounds: normalizeBounds(raw?.deepSeekWindowBounds, 480, 520),
    aiWindowBounds: {
      deepseek: normalizeBounds(raw?.aiWindowBounds?.deepseek, 480, 520),
      gemini: normalizeBounds(raw?.aiWindowBounds?.gemini, 480, 520),
      claude: normalizeBounds(raw?.aiWindowBounds?.claude, 480, 520),
      chatgpt: normalizeBounds(raw?.aiWindowBounds?.chatgpt, 480, 520),
    },
    pcWorkspaceDir: typeof raw?.pcWorkspaceDir === 'string' ? raw.pcWorkspaceDir : '',
    googleAccountEmail:
      typeof raw?.googleAccountEmail === 'string'
        ? raw.googleAccountEmail.trim().slice(0, 120)
        : '',
    widgetsAlwaysOnTop:
      typeof raw?.widgetsAlwaysOnTop === 'boolean' ? raw.widgetsAlwaysOnTop : true,
    widgetsOpen: {
      lesson: Boolean(raw?.widgetsOpen?.lesson),
      tasks: Boolean(raw?.widgetsOpen?.tasks),
    },
    widgetBounds: {
      lesson: normalizeBounds(raw?.widgetBounds?.lesson, 280, 150),
      tasks: normalizeBounds(raw?.widgetBounds?.tasks, 280, 210),
    },
  };
}

function loadDesktopSettings() {
  try {
    const file = getSettingsFilePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      desktopSettings = normalizeDesktopSettings(parsed);
    }
  } catch {
    desktopSettings = { ...DEFAULT_DESKTOP_SETTINGS };
  }
  return desktopSettings;
}

function saveDesktopSettings() {
  try {
    fs.writeFileSync(
      getSettingsFilePath(),
      JSON.stringify(desktopSettings, null, 2),
      'utf8'
    );
  } catch {
    // ignore write failures
  }
}

function applyLoginItemSettings() {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  try {
    app.setLoginItemSettings({
      openAtLogin: desktopSettings.launchAtLogin,
      path: process.execPath,
      args: desktopSettings.startInBackground ? ['--hidden'] : [],
    });
  } catch {
    // ignore on unsupported environments
  }
}

function refreshTrayMenu() {
  if (!tray) return;
  const widgetState = getDesktopWidgetState();
  const menu = Menu.buildFromTemplate([
    {
      label: 'Открыть Дневник ДЗ',
      click: () => {
        showMainWindow();
      },
    },
    {
      label: 'Нейросети',
      submenu: [
        {
          label: 'DeepSeek',
          click: () => {
            openAiWindow('deepseek');
          },
        },
        {
          label: 'Gemini',
          click: () => {
            openAiWindow('gemini');
          },
        },
        {
          label: 'Claude',
          click: () => {
            openAiWindow('claude');
          },
        },
        {
          label: 'ChatGPT',
          click: () => {
            openAiWindow('chatgpt');
          },
        },
        { type: 'separator' },
        {
          label: 'Поверх всех окон',
          type: 'checkbox',
          checked: widgetState.deepSeekAlwaysOnTop,
          click: (item) => {
            setDeepSeekAlwaysOnTop(item.checked);
          },
        },
      ],
    },
    { type: 'separator' },
    {
      label: 'Виджет: Текущая пара',
      type: 'checkbox',
      checked: widgetState.lessonOpen,
      click: (item) => {
        if (item.checked) openDesktopWidget('lesson');
        else closeDesktopWidget('lesson');
      },
    },
    {
      label: 'Виджет: Что сделать',
      type: 'checkbox',
      checked: widgetState.tasksOpen,
      click: (item) => {
        if (item.checked) openDesktopWidget('tasks');
        else closeDesktopWidget('tasks');
      },
    },
    {
      label: 'Виджеты поверх всех окон',
      type: 'checkbox',
      checked: widgetState.widgetsAlwaysOnTop,
      click: (item) => {
        setWidgetsAlwaysOnTop(item.checked);
      },
    },
    {
      label: 'Сбросить позиции виджетов',
      click: () => {
        resetDesktopWidgetPositions();
      },
    },
    { type: 'separator' },
    {
      label: 'Запускать с Windows',
      type: 'checkbox',
      checked: desktopSettings.launchAtLogin,
      click: (item) => {
        desktopSettings = { ...desktopSettings, launchAtLogin: item.checked };
        saveDesktopSettings();
        applyLoginItemSettings();
        refreshTrayMenu();
      },
    },
    {
      label: 'Фоновый режим (в трее)',
      type: 'checkbox',
      checked: desktopSettings.closeToTray,
      click: (item) => {
        desktopSettings = { ...desktopSettings, closeToTray: item.checked };
        saveDesktopSettings();
        refreshTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Выход',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function ensureTray() {
  if (tray) return tray;
  const iconPng = path.join(__dirname, 'icon.png');
  const iconIco = path.join(__dirname, 'icon.ico');
  const chosen =
    process.platform === 'win32' && fs.existsSync(iconIco)
      ? iconIco
      : fs.existsSync(iconPng)
        ? iconPng
        : null;
  if (!chosen) return null;

  try {
    const img = nativeImage.createFromPath(chosen);
    tray = new Tray(img.isEmpty() ? chosen : img.resize({ width: 16, height: 16 }));
    tray.setToolTip('Дневник ДЗ');
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
    refreshTrayMenu();
  } catch {
    tray = null;
  }
  return tray;
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow(false);
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function collectDesktopDiagnostics() {
  const mem = process.memoryUsage();
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const toMB = (bytes) => Math.round((bytes / (1024 * 1024)) * 10) / 10;
  return {
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron || '',
    chromeVersion: process.versions.chrome || '',
    nodeVersion: process.versions.node || '',
    platform: process.platform,
    arch: process.arch,
    uptimeSec: Math.round(process.uptime()),
    processMemory: {
      rssMB: toMB(mem.rss),
      heapUsedMB: toMB(mem.heapUsed),
      heapTotalMB: toMB(mem.heapTotal),
      externalMB: toMB(mem.external),
    },
    systemMemory: {
      totalMB: toMB(totalBytes),
      freeMB: toMB(freeBytes),
      usedPercent:
        totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100) : 0,
    },
  };
}

// Must be called before app 'ready'
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function resolveDistFile(requestUrl) {
  let url;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }

  if (url.protocol !== `${APP_SCHEME}:` || url.hostname !== APP_HOST) {
    return null;
  }

  let pathname = '/';
  try {
    pathname = decodeURIComponent(url.pathname || '/');
  } catch {
    pathname = '/';
  }

  const relative = pathname.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, relative || 'index.html');

  // Strict containment check to prevent path traversal
  if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
    return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  // SPA fallback for extensionless routes
  if (!path.extname(relative)) {
    const indexPath = path.join(DIST_DIR, 'index.html');
    if (fs.existsSync(indexPath) && fs.statSync(indexPath).isFile()) {
      return indexPath;
    }
  }

  return null;
}

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, async (request) => {
    try {
      const reqUrl = new URL(request.url);
      if (
        reqUrl.protocol === `${APP_SCHEME}:` &&
        reqUrl.hostname === APP_HOST &&
        (reqUrl.pathname === '/registerSW.js' || reqUrl.pathname === '/sw.js')
      ) {
        const unregisterJs =
          reqUrl.pathname === '/registerSW.js'
            ? "if ('serviceWorker' in navigator) { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {}); }"
            : "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', () => self.registration.unregister());";
        return new Response(unregisterJs, {
          status: 200,
          headers: {
            'content-type': 'text/javascript; charset=utf-8',
            'cache-control': 'no-store',
          },
        });
      }
    } catch {
      // ignore invalid URLs and fall through to standard handler
    }

    const targetFile = resolveDistFile(request.url);
    if (!targetFile) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }

    try {
      const data = await fs.promises.readFile(targetFile);
      return new Response(data, {
        status: 200,
        headers: {
          'content-type': getMimeType(targetFile),
          'cache-control': 'no-cache',
        },
      });
    } catch (err) {
      console.error('Failed to read dist asset:', targetFile, err);
      return new Response('Internal Server Error', {
        status: 500,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('dnevnik:get-desktop-settings', () => ({ ...desktopSettings }));
  ipcMain.handle('dnevnik:update-desktop-settings', (_event, patch) => {
    if (patch && typeof patch === 'object') {
      desktopSettings = normalizeDesktopSettings({
        ...desktopSettings,
        launchAtLogin:
          typeof patch.launchAtLogin === 'boolean'
            ? patch.launchAtLogin
            : desktopSettings.launchAtLogin,
        startInBackground:
          typeof patch.startInBackground === 'boolean'
            ? patch.startInBackground
            : desktopSettings.startInBackground,
        closeToTray:
          typeof patch.closeToTray === 'boolean'
            ? patch.closeToTray
            : desktopSettings.closeToTray,
        deepSeekAlwaysOnTop:
          typeof patch.deepSeekAlwaysOnTop === 'boolean'
            ? patch.deepSeekAlwaysOnTop
            : desktopSettings.deepSeekAlwaysOnTop,
        widgetsAlwaysOnTop:
          typeof patch.widgetsAlwaysOnTop === 'boolean'
            ? patch.widgetsAlwaysOnTop
            : desktopSettings.widgetsAlwaysOnTop,
      });
      saveDesktopSettings();
      applyLoginItemSettings();
      if (deepSeekWindow && !deepSeekWindow.isDestroyed()) {
        deepSeekWindow.setAlwaysOnTop(Boolean(desktopSettings.deepSeekAlwaysOnTop));
      }
      for (const type of ['lesson', 'tasks']) {
        const win = desktopWidgetWindows[type];
        if (win && !win.isDestroyed()) {
          win.setAlwaysOnTop(Boolean(desktopSettings.widgetsAlwaysOnTop));
        }
      }
      if (desktopSettings.closeToTray || desktopSettings.startInBackground) {
        ensureTray();
      }
      refreshTrayMenu();
      broadcastDesktopWidgetState();
    }
    return { ...desktopSettings };
  });
  ipcMain.handle('dnevnik:get-diagnostics', () => collectDesktopDiagnostics());
  ipcMain.handle('dnevnik:quit-app', () => {
    isQuitting = true;
    app.quit();
  });
  ipcMain.handle('dnevnik:deepseek-open', () => {
    openDeepSeekWindow();
    return { ok: true };
  });
  ipcMain.handle('dnevnik:deepseek-close', () => {
    if (deepSeekWindow && !deepSeekWindow.isDestroyed()) {
      deepSeekWindow.close();
    }
    return { ok: true };
  });
  ipcMain.handle('dnevnik:ai-open', (_event, providerId, targetUrl) => {
    if (typeof providerId !== 'string' || !Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
      return { ok: false };
    }
    const safeUrl = sanitizeAiTargetUrl(providerId, targetUrl);
    openAiWindow(providerId, safeUrl || undefined);
    return { ok: true };
  });
  ipcMain.handle('dnevnik:ai-hide', (_event, providerId) => {
    if (typeof providerId !== 'string' || !Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
      return { ok: false };
    }
    return { ok: hideAiWindow(providerId) };
  });
  ipcMain.handle('dnevnik:ai-toggle', (_event, providerId) => {
    if (typeof providerId !== 'string' || !Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
      return { ok: false, visible: false };
    }
    return toggleAiWindow(providerId);
  });
  ipcMain.handle('dnevnik:ai-close', (_event, providerId) => {
    if (typeof providerId !== 'string' || !Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
      return { ok: false };
    }
    closeAiWindow(providerId);
    return { ok: true };
  });
  ipcMain.handle('dnevnik:main-set-top', (_event, enabled) => {
    const next = Boolean(enabled);
    desktopSettings = { ...desktopSettings, mainAlwaysOnTop: next };
    saveDesktopSettings();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(next);
    }
    return { ok: true, alwaysOnTop: next };
  });
  ipcMain.handle('dnevnik:main-get-top', () => ({
    alwaysOnTop: Boolean(mainWindow && !mainWindow.isDestroyed() ? mainWindow.isAlwaysOnTop() : desktopSettings.mainAlwaysOnTop),
  }));
  ipcMain.handle('dnevnik:open-external-url', (_event, rawUrl) => {
    if (typeof rawUrl !== 'string') return { ok: false };
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'https:') return { ok: false };
      shell.openExternal(parsed.toString()).catch(() => {});
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });
  ipcMain.handle('dnevnik:ai-rename-chat', async (_event, providerId, chatUrl, newTitle) => {
    if (typeof providerId !== 'string' || !Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
      return { ok: false, reason: 'Неизвестная нейросеть.' };
    }
    return tryRenameChatInProviderWindow(providerId, chatUrl, newTitle);
  });
  ipcMain.handle('dnevnik:desktop-widget-set-open', (_event, type, open) => {
    if (type !== 'lesson' && type !== 'tasks') return getDesktopWidgetState();
    if (open) openDesktopWidget(type, true);
    else closeDesktopWidget(type, true);
    return getDesktopWidgetState();
  });
  ipcMain.handle('dnevnik:desktop-widget-get-state', () => getDesktopWidgetState());
  ipcMain.handle('dnevnik:desktop-widget-set-top', (_event, enabled) =>
    setWidgetsAlwaysOnTop(enabled)
  );
  ipcMain.handle('dnevnik:desktop-widget-reset', () => resetDesktopWidgetPositions());
  ipcMain.on('dnevnik:desktop-widget-sync', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    latestDesktopWidgetPayload = payload;
    broadcastDesktopWidgetData();
  });
  ipcMain.handle('dnevnik:desktop-widget-get-data', () => latestDesktopWidgetPayload);
  ipcMain.handle('dnevnik:focus-main-tab', (_event, tab) => {
    showMainWindow();
    if (
      mainWindow &&
      !mainWindow.isDestroyed() &&
      typeof tab === 'string' &&
      ['today', 'todayTasks', 'schedule', 'lectures', 'homework', 'settings'].includes(tab)
    ) {
      mainWindow.webContents.send('dnevnik:navigate-tab', tab);
    }
    return { ok: true };
  });
  ipcMain.handle('dnevnik:deepseek-embed-sync', (_event, boundsPatch) =>
    syncEmbeddedDeepSeekView(boundsPatch)
  );
  ipcMain.on('dnevnik:deepseek-embed-move', (_event, boundsPatch) => {
    syncEmbeddedDeepSeekView(boundsPatch);
  });
  ipcMain.handle('dnevnik:deepseek-reload', () => {
    if (deepSeekView && !deepSeekView.webContents.isDestroyed()) {
      deepSeekView.webContents.reload();
      return { ok: true };
    }
    return { ok: false };
  });
  ipcMain.handle('dnevnik:deepseek-open-signin', () => {
    const view = ensureDeepSeekView();
    view.webContents.loadURL(DEEPSEEK_SIGN_IN_URL).catch(() => {});
    return { ok: true };
  });
  ipcMain.handle('dnevnik:deepseek-status', () => getDeepSeekSessionStatus());
  ipcMain.handle('dnevnik:deepseek-send', (_event, text) => {
    let copied = false;
    if (typeof text === 'string' && text.trim()) {
      clipboard.writeText(text.slice(0, 100_000));
      copied = true;
    }
    if (!deepSeekViewAttached) {
      openDeepSeekWindow();
    }
    return { ok: true, copied };
  });
  ipcMain.handle('dnevnik:deepseek-logout', async () => {
    try {
      if (deepSeekWindow && !deepSeekWindow.isDestroyed()) {
        deepSeekWindow.close();
        deepSeekWindow = null;
      }
      const dsSession = getDeepSeekSession();
      await dsSession.clearStorageData();
      await dsSession.clearCache();
      if (deepSeekView && !deepSeekView.webContents.isDestroyed()) {
        deepSeekView.webContents.loadURL(DEEPSEEK_SIGN_IN_URL).catch(() => {});
      }
      schedulePushDeepSeekStatus();
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });
  ipcMain.handle('dnevnik:ai-statuses', () => getAllAiStatuses());
  ipcMain.handle('dnevnik:ai-send-context', (_event, providerId, text) => {
    let copied = false;
    if (typeof text === 'string' && text.trim()) {
      clipboard.writeText(text.slice(0, 100_000));
      copied = true;
    }
    if (typeof providerId === 'string' && Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
      openAiWindow(providerId);
    }
    return { ok: true, copied };
  });
  ipcMain.handle('dnevnik:google-status', () => getGoogleSessionStatus());
  ipcMain.handle('dnevnik:google-login', () => {
    openGoogleLoginWindow();
    return { ok: true };
  });
  ipcMain.handle('dnevnik:google-set-email', (_event, email) => {
    desktopSettings = {
      ...desktopSettings,
      googleAccountEmail: typeof email === 'string' ? email.trim().slice(0, 120) : '',
    };
    saveDesktopSettings();
    return getGoogleSessionStatus();
  });
  ipcMain.handle('dnevnik:google-logout', async () => {
    try {
      const shared = getDeepSeekSession();
      const domains = ['google.com', 'accounts.google.com', 'gemini.google.com'];
      for (const domain of domains) {
        const list = await shared.cookies.get({ domain });
        for (const c of list) {
          const scheme = c.secure ? 'https' : 'http';
          const cleanDomain = (c.domain || domain).replace(/^\./, '');
          await shared.cookies.remove(`${scheme}://${cleanDomain}${c.path || '/'}`, c.name).catch(() => {});
        }
      }
      desktopSettings = { ...desktopSettings, googleAccountEmail: '' };
      saveDesktopSettings();
      return await getGoogleSessionStatus();
    } catch {
      return { available: true, signedIn: false, email: '', sharedSessionActive: true };
    }
  });
  ipcMain.handle('dnevnik:pc-get-folder', () => ({ folder: desktopSettings.pcWorkspaceDir || '' }));
  ipcMain.handle('dnevnik:pc-select-folder', async () => {
    try {
      const res = await dialog.showOpenDialog(mainWindow || undefined, {
        title: 'Выберите учебную папку для работы с нейросетями',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (res.canceled || !res.filePaths || !res.filePaths[0]) {
        return { ok: false, folder: desktopSettings.pcWorkspaceDir || '' };
      }
      desktopSettings = { ...desktopSettings, pcWorkspaceDir: path.resolve(res.filePaths[0]) };
      saveDesktopSettings();
      return { ok: true, folder: desktopSettings.pcWorkspaceDir };
    } catch {
      return { ok: false, folder: desktopSettings.pcWorkspaceDir || '' };
    }
  });
  ipcMain.handle('dnevnik:pc-clear-folder', () => {
    desktopSettings = { ...desktopSettings, pcWorkspaceDir: '' };
    saveDesktopSettings();
    return { ok: true, folder: '' };
  });
  ipcMain.handle('dnevnik:pc-list-files', async (_event, relativePath) => {
    const resolved = resolveConfinedWorkspacePath(relativePath);
    if (!resolved) return { ok: false, error: 'Папка не выбрана или путь вне рабочей папки.' };
    try {
      const entries = await fs.promises.readdir(resolved.target, { withFileTypes: true });
      const items = entries.slice(0, 120).map((e) => ({
        name: e.name,
        isDirectory: e.isDirectory(),
      }));
      return { ok: true, items, path: relativePath || '.' };
    } catch {
      return { ok: false, error: 'Не удалось прочитать список файлов.' };
    }
  });
  ipcMain.handle('dnevnik:pc-read-file', async (_event, relativePath) => {
    const resolved = resolveConfinedWorkspacePath(relativePath);
    if (!resolved) return { ok: false, error: 'Путь вне рабочей папки или папка не выбрана.' };
    try {
      const stat = await fs.promises.stat(resolved.target);
      if (!stat.isFile() || stat.size > 256 * 1024) {
        return { ok: false, error: 'Можно читать только текстовые файлы до 256 КБ.' };
      }
      const content = await fs.promises.readFile(resolved.target, 'utf8');
      return { ok: true, content: content.slice(0, 100_000), relativePath };
    } catch {
      return { ok: false, error: 'Не удалось прочитать файл.' };
    }
  });
  ipcMain.handle('dnevnik:pc-write-file', async (_event, relativePath, content) => {
    const resolved = resolveConfinedWorkspacePath(relativePath);
    if (!resolved || resolved.target === resolved.baseDir) {
      return { ok: false, error: 'Укажите корректное имя файла внутри рабочей папки.' };
    }
    try {
      const safeContent = typeof content === 'string' ? content.slice(0, 100_000) : '';
      await fs.promises.mkdir(path.dirname(resolved.target), { recursive: true });
      await fs.promises.writeFile(resolved.target, safeContent, 'utf8');
      return { ok: true, relativePath };
    } catch {
      return { ok: false, error: 'Не удалось записать файл.' };
    }
  });
  ipcMain.handle('dnevnik:pc-open-path', async (_event, relativePath) => {
    const resolved = resolveConfinedWorkspacePath(relativePath);
    if (!resolved) return { ok: false, error: 'Путь вне рабочей папки.' };
    try {
      const errMsg = await shell.openPath(resolved.target);
      return errMsg ? { ok: false, error: errMsg } : { ok: true };
    } catch {
      return { ok: false, error: 'Не удалось открыть путь.' };
    }
  });
  ipcMain.handle('dnevnik:pc-copy-clipboard', (_event, text) => {
    if (typeof text !== 'string' || !text.trim()) return { ok: false };
    clipboard.writeText(text.slice(0, 50_000));
    return { ok: true };
  });

  // ---- Local AI (Ollama, LM Studio, llama.cpp, vLLM, local folder) ----
  function isAllowedLocalHostUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password) return null;
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host === '[::1]' || host === '::1' || host.endsWith('.local')) {
        return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
      }
      const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
      if (!m) return null;
      const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
      if ([a, b, c, d].some((n) => n < 0 || n > 255)) return null;
      const isPrivate =
        a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
      if (!isPrivate) return null;
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    } catch {
      return null;
    }
  }

  ipcMain.handle('dnevnik:local-ai-hardware', async () => {
    const os = require('os');
    const cpus = os.cpus() || [];
    const totalRamGb = Math.round((os.totalmem() / 1024 / 1024 / 1024) * 10) / 10;
    const freeRamGb = Math.round((os.freemem() / 1024 / 1024 / 1024) * 10) / 10;
    let gpus = [];
    try {
      const info = await app.getGPUInfo('basic');
      if (info && Array.isArray(info.gpuDevice)) {
        gpus = info.gpuDevice
          .map((d) => d && (d.description || d.deviceString || (d.vendorId ? `GPU ${d.vendorId}:${d.deviceId}` : '')))
          .filter(Boolean)
          .slice(0, 4);
      }
    } catch {
      // ignore GPU query failure
    }
    return {
      cpuModel: cpus[0]?.model ? String(cpus[0].model).trim() : '',
      cpuCores: cpus.length,
      totalRamGb,
      freeRamGb,
      gpus,
      platform: process.platform,
    };
  });

  ipcMain.handle('dnevnik:local-ai-pick-folder', async () => {
    try {
      const res = await dialog.showOpenDialog(mainWindow || undefined, {
        title: 'Выберите папку с локальной нейросетью или агентом',
        properties: ['openDirectory'],
      });
      if (res.canceled || !res.filePaths || !res.filePaths[0]) {
        return { ok: false, canceled: true };
      }
      const rootDir = res.filePaths[0];
      const fileNames = [];
      const contextFiles = [];
      const SKIP_DIRS = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv', 'dist']);

      async function walk(dir, relPrefix, depth) {
        if (depth > 2 || fileNames.length >= 200) return;
        let entries = [];
        try {
          entries = await fs.promises.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }
        for (const ent of entries) {
          if (fileNames.length >= 200) break;
          if (SKIP_DIRS.has(ent.name)) continue;
          const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
          const full = path.join(dir, ent.name);
          if (ent.isDirectory()) {
            await walk(full, rel, depth + 1);
          } else if (ent.isFile()) {
            fileNames.push(rel);
            const lower = ent.name.toLowerCase();
            const isReadableText =
              lower === 'modelfile' ||
              lower.startsWith('modelfile.') ||
              lower === 'config.json' ||
              lower === 'requirements.txt' ||
              /\.(md|txt|prompt|system)$/i.test(lower);
            if (isReadableText && contextFiles.length < 8) {
              try {
                const stat = await fs.promises.stat(full);
                if (stat.size <= 256 * 1024) {
                  const content = await fs.promises.readFile(full, 'utf8');
                  contextFiles.push({
                    name: rel,
                    size: stat.size,
                    excerpt: content.slice(0, 8000),
                  });
                }
              } catch {
                // ignore unreadable file
              }
            }
          }
        }
      }

      await walk(rootDir, '', 0);
      return {
        ok: true,
        folderPath: rootDir,
        folderName: path.basename(rootDir),
        fileNames,
        contextFiles,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Ошибка выбора папки' };
    }
  });

  ipcMain.handle('dnevnik:local-ai-probe', async (_event, baseUrl, protocol) => {
    const safeBase = isAllowedLocalHostUrl(baseUrl);
    if (!safeBase) {
      return { ok: false, models: [], error: 'Разрешены только локальные адреса (localhost / 127.0.0.1 / локальная сеть).' };
    }
    const targetPath = protocol === 'ollama' ? '/api/tags' : '/v1/models';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(`${safeBase}${targetPath}`, { signal: controller.signal });
      if (!resp.ok) {
        return { ok: false, models: [], error: `Сервис ответил кодом ${resp.status}.` };
      }
      const data = await resp.json().catch(() => ({}));
      let models = [];
      if (protocol === 'ollama' && Array.isArray(data.models)) {
        models = data.models.map((m) => (m && typeof m.name === 'string' ? m.name : '')).filter(Boolean);
      } else if (Array.isArray(data.data)) {
        models = data.data.map((m) => (m && typeof m.id === 'string' ? m.id : '')).filter(Boolean);
      }
      return { ok: true, models };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        models: [],
        error: aborted ? 'Таймаут подключения. Проверьте, что сервис запущен.' : 'Не удалось подключиться к локальному сервису.',
      };
    } finally {
      clearTimeout(timer);
    }
  });

  ipcMain.handle('dnevnik:local-ai-chat', async (_event, payload) => {
    const safeBase = isAllowedLocalHostUrl(payload?.baseUrl);
    if (!safeBase) {
      return { ok: false, error: 'Разрешены только локальные адреса (localhost / 127.0.0.1 / локальная сеть).' };
    }
    const protocol = payload?.protocol === 'ollama' ? 'ollama' : 'openai';
    const model = typeof payload?.model === 'string' ? payload.model.trim() : '';
    const messages = Array.isArray(payload?.messages)
      ? payload.messages
          .filter((m) => m && typeof m.content === 'string' && (m.role === 'system' || m.role === 'user' || m.role === 'assistant'))
          .slice(-40)
          .map((m) => ({ role: m.role, content: m.content.slice(0, 32_000) }))
      : [];
    if (!messages.length) return { ok: false, error: 'Пустой запрос.' };
    const temperature =
      typeof payload?.temperature === 'number' && Number.isFinite(payload.temperature)
        ? Math.max(0, Math.min(1.5, payload.temperature))
        : 0.7;
    const maxTokens =
      typeof payload?.maxTokens === 'number' && Number.isFinite(payload.maxTokens)
        ? Math.max(256, Math.min(8192, Math.round(payload.maxTokens)))
        : 2048;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    try {
      if (protocol === 'ollama') {
        const resp = await fetch(`${safeBase}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages,
            stream: false,
            options: { temperature, num_predict: maxTokens },
          }),
          signal: controller.signal,
        });
        if (!resp.ok) {
          const txt = await resp.text().catch(() => '');
          return { ok: false, error: `Ollama вернула ${resp.status}: ${txt.slice(0, 200)}` };
        }
        const data = await resp.json().catch(() => ({}));
        const content = data?.message?.content ? String(data.message.content) : '';
        return content ? { ok: true, content } : { ok: false, error: 'Пустой ответ от модели.' };
      }

      const resp = await fetch(`${safeBase}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model || undefined,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: false,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        return { ok: false, error: `Локальный сервер вернул ${resp.status}: ${txt.slice(0, 200)}` };
      }
      const data = await resp.json().catch(() => ({}));
      const content = data?.choices?.[0]?.message?.content
        ? String(data.choices[0].message.content)
        : '';
      return content ? { ok: true, content } : { ok: false, error: 'Пустой ответ от модели.' };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        error: aborted ? 'Превышено время ожидания ответа от локальной модели.' : 'Не удалось связаться с локальным сервером нейросети.',
      };
    } finally {
      clearTimeout(timer);
    }
  });
}

function createMainWindow(startHidden = false) {
  const iconFile =
    process.platform === 'win32'
      ? path.join(__dirname, 'icon.ico')
      : path.join(__dirname, 'icon.png');

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 560,
    show: false,
    backgroundColor: '#0f172a',
    title: 'Дневник ДЗ — Расписание и долги',
    icon: fs.existsSync(iconFile) ? iconFile : undefined,
    autoHideMenuBar: true,
    alwaysOnTop: Boolean(desktopSettings.mainAlwaysOnTop),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  Menu.setApplicationMenu(null);

  win.once('ready-to-show', () => {
    if (!startHidden) {
      win.show();
    }
  });

  win.on('close', (event) => {
    if (!isQuitting && desktopSettings.closeToTray) {
      event.preventDefault();
      syncEmbeddedDeepSeekView({ visible: false });
      ensureTray();
      win.hide();
    }
  });

  win.on('closed', () => {
    deepSeekViewAttached = false;
    lastDeepSeekBounds = null;
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    if (url.startsWith(APP_ORIGIN)) {
      return { action: 'allow' };
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(APP_ORIGIN)) {
      event.preventDefault();
      if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
        shell.openExternal(targetUrl).catch(() => {});
      }
    }
  });

  win.loadURL(`${APP_ORIGIN}/`);
  return win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('ru.tm425.dnevnikdz');
    loadDesktopSettings();
    applyLoginItemSettings();
    registerIpcHandlers();

    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      if (permission === 'notifications' || permission === 'geolocation') {
        callback(true);
        return;
      }
      callback(false);
    });

    // Clear any stale Service Worker / CacheStorage left over from older versions (keeps user data intact)
    session.defaultSession
      .clearStorageData({ storages: ['serviceworkers', 'cachestorage'] })
      .catch(() => {});

    registerAppProtocol();
    ensureTray();
    const launchedHidden = process.argv.includes('--hidden');
    mainWindow = createMainWindow(launchedHidden && desktopSettings.startInBackground);
    if (desktopSettings.widgetsOpen?.lesson) {
      openDesktopWidget('lesson', false);
    }
    if (desktopSettings.widgetsOpen?.tasks) {
      openDesktopWidget('tasks', false);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow(false);
      } else {
        showMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (desktopSettings.closeToTray && !isQuitting) {
      return;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
