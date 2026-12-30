import { useState } from 'react';
import {
  Check,
  ExternalLink,
  FolderOpen,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AI_PROVIDERS, type AiProviderId } from '../utils/aiProviders';
import {
  formatAiStatusBadgeText,
  sanitizeAccountLabel,
  type AiAccountStatusMap,
  type GoogleAccountState,
} from '../utils/aiAccountLogic';
import {
  getDesktopBridge,
  isDesktopApp,
  logoutGoogleDesktop,
  openGoogleDesktopLogin,
} from '../utils/desktopBridge';
import { AiProviderIcon } from './AiProviderIcon';

interface GoogleAndAiSettingsSectionProps {
  googleAccount: GoogleAccountState;
  aiAccountStatuses: AiAccountStatusMap;
  aiManualAccounts: AiAccountStatusMap;
  pcWorkspaceDir: string;
  onChangeGoogleAccount: (next: GoogleAccountState) => void;
  onChangeAiManualAccount: (
    providerId: AiProviderId,
    patch: { signedIn?: boolean; accountLabel?: string }
  ) => void;
  onRefreshAiStatuses: () => Promise<void> | void;
  onSelectAiProvider: (providerId: AiProviderId) => void;
  onOpenAiBridge: () => void;
  onChangePcWorkspaceDir: (dir: string) => void;
}

export function GoogleAndAiSettingsSection({
  googleAccount,
  aiAccountStatuses,
  aiManualAccounts,
  pcWorkspaceDir,
  onChangeGoogleAccount,
  onChangeAiManualAccount,
  onRefreshAiStatuses,
  onSelectAiProvider,
  onOpenAiBridge,
  onChangePcWorkspaceDir,
}: GoogleAndAiSettingsSectionProps) {
  const desktop = isDesktopApp();
  const [googleEmailDraft, setGoogleEmailDraft] = useState(googleAccount.email);
  const [googleSavedToast, setGoogleSavedToast] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleSaveGoogleEmail = async () => {
    const clean = sanitizeAccountLabel(googleEmailDraft);
    const bridge = getDesktopBridge();
    if (desktop && bridge?.setGoogleAccountEmail) {
      const updated = await bridge.setGoogleAccountEmail(clean);
      onChangeGoogleAccount({
        signedIn: Boolean(updated?.signedIn || clean),
        email: updated?.email ?? clean,
        displayName: googleAccount.displayName,
        source: updated?.signedIn ? 'desktop_session' : clean ? 'manual' : 'none',
        sharedSessionActive: Boolean(updated?.sharedSessionActive),
        updatedAt: new Date().toISOString(),
      });
    } else {
      onChangeGoogleAccount({
        signedIn: clean.length > 0,
        email: clean,
        displayName: googleAccount.displayName,
        source: clean.length > 0 ? 'manual' : 'none',
        sharedSessionActive: clean.length > 0,
        updatedAt: new Date().toISOString(),
      });
    }
    setGoogleSavedToast(true);
    setTimeout(() => setGoogleSavedToast(false), 2000);
  };

  const handleGoogleLoginDesktop = async () => {
    await openGoogleDesktopLogin();
    await onRefreshAiStatuses();
  };

  const handleGoogleLogoutDesktop = async () => {
    const res = await logoutGoogleDesktop();
    setGoogleEmailDraft('');
    onChangeGoogleAccount({
      signedIn: false,
      email: '',
      displayName: '',
      source: 'none',
      sharedSessionActive: Boolean(res?.sharedSessionActive),
      updatedAt: new Date().toISOString(),
    });
    await onRefreshAiStatuses();
  };

  const handleUnlinkGoogleWeb = () => {
    setGoogleEmailDraft('');
    onChangeGoogleAccount({
      signedIn: false,
      email: '',
      displayName: '',
      source: 'none',
      sharedSessionActive: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshAiStatuses();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSelectPcFolder = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pcSelectFolder) return;
    const res = await bridge.pcSelectFolder();
    if (res?.ok && res.folder) {
      onChangePcWorkspaceDir(res.folder);
    }
  };

  const handleClearPcFolder = async () => {
    const bridge = getDesktopBridge();
    if (!bridge?.pcClearFolder) return;
    await bridge.pcClearFolder();
    onChangePcWorkspaceDir('');
  };

  return (
    <section
      className="space-y-3"
      data-testid="settings-google-ai-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Аккаунт Google, нейросети и мост ПК
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Статусы входа в DeepSeek, Gemini, Claude и ChatGPT и передача команд обратно в дневник.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {desktop && (
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Обновить статусы</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAiBridge}
            data-testid="open-ai-bridge-btn"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Открыть мост команд ИИ</span>
          </button>
        </div>
      </div>

      <div className="space-y-4 rounded-2xl bg-white p-5 sm:p-6 dark:bg-slate-900">
      {/* Google account card */}
      <div className="rounded-xl bg-slate-50/70 p-4 dark:bg-slate-950/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Аккаунт Google
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="google-account-status-badge"
                className={`inline-flex items-center rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold ${
                  googleAccount.signedIn
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                {formatAiStatusBadgeText(googleAccount.signedIn)}
              </span>
              {googleAccount.email && (
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {googleAccount.email}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {desktop && (
              <>
                <button
                  type="button"
                  onClick={() => void handleGoogleLoginDesktop()}
                  data-testid="google-desktop-login-btn"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Войти через Google</span>
                </button>
                {googleAccount.signedIn && (
                  <button
                    type="button"
                    onClick={() => void handleGoogleLogoutDesktop()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Выйти</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSaveGoogleEmail();
          }}
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={googleEmailDraft}
            onChange={(e) => setGoogleEmailDraft(e.target.value)}
            placeholder="Почта Google, например name@gmail.com"
            data-testid="google-account-email-input"
            className="h-9 min-w-[200px] flex-1 rounded-lg bg-slate-100 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-800/80 dark:text-slate-100"
          />
          <button
            type="submit"
            data-testid="google-account-save-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            {googleSavedToast ? <Check className="h-3.5 w-3.5" /> : null}
            <span>{googleSavedToast ? 'Сохранено' : 'Привязать почту'}</span>
          </button>
          {!desktop && googleAccount.signedIn && (
            <button
              type="button"
              onClick={handleUnlinkGoogleWeb}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-white px-3 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300"
            >
              Отвязать
            </button>
          )}
        </form>

        <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {desktop
            ? 'На ПК все окна нейросетей используют общую сессию Google: Gemini сразу подхватывает вход, а в DeepSeek, Claude и ChatGPT достаточно один раз нажать «Continue with Google». Скрытый автологин на сторонние сайты без вашего подтверждения браузеры запрещают.'
            : 'В веб-версии нельзя автоматически передавать вход в сторонние сайты (DeepSeek, Claude, ChatGPT). Указанная почта отображается рядом с нейросетью и подставляется для Gemini; общая сессия Google работает в приложении для Windows (.exe).'}
        </p>
      </div>

      {/* AI providers list */}
      <div className="mt-4 space-y-2.5">
        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Нейросети и подписи аккаунтов
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {AI_PROVIDERS.map((provider) => {
            const effective = aiAccountStatuses[provider.id];
            const manual = aiManualAccounts[provider.id];
            const managedByDesktop = effective.source === 'desktop_session';
            return (
              <div
                key={provider.id}
                data-testid={`settings-ai-card-${provider.id}`}
                className="flex flex-col gap-2.5 rounded-xl bg-white p-3.5 dark:bg-slate-950/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AiProviderIcon
                      providerId={provider.id}
                      size="lg"
                      className="shadow-sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {provider.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-[4px] px-1 py-0.5 text-[9px] font-semibold leading-none ${
                            effective.signedIn
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                          }`}
                        >
                          {formatAiStatusBadgeText(effective.signedIn)}
                        </span>
                        {effective.accountLabel && (
                          <span className="max-w-[140px] truncate text-[10px] text-slate-600 dark:text-slate-300">
                            {effective.accountLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectAiProvider(provider.id)}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>Открыть</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={manual.accountLabel}
                    onChange={(e) =>
                      onChangeAiManualAccount(provider.id, {
                        accountLabel: e.target.value,
                      })
                    }
                    placeholder="Почта или телефон для подписи"
                    aria-label={`Аккаунт для ${provider.name}`}
                    data-testid={`settings-ai-label-${provider.id}`}
                    className="h-8 min-w-0 flex-1 rounded-lg bg-white px-2.5 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-slate-900 dark:text-slate-100"
                  />
                  {!managedByDesktop && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeAiManualAccount(provider.id, {
                          signedIn: !manual.signedIn,
                        })
                      }
                      className={`inline-flex h-8 shrink-0 items-center rounded-lg px-2 text-[11px] font-medium transition-colors ${
                        manual.signedIn
                          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {manual.signedIn ? 'Вошёл' : 'Отметить'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop safe workspace quick row */}
      {desktop && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50/70 px-4 py-3 dark:bg-slate-950/50">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Безопасная рабочая папка ПК
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {pcWorkspaceDir || 'Не выбрана (доступ к файлам ПК отключён)'}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSelectPcFolder()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Выбрать папку</span>
            </button>
            {pcWorkspaceDir && (
              <button
                type="button"
                onClick={() => void handleClearPcFolder()}
                aria-label="Очистить рабочую папку ПК"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Очистить</span>
              </button>
            )}
          </div>
        </div>
      )}
      </div>
    </section>
  );
}
