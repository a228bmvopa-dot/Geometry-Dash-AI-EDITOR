import type { AiProviderId } from './aiProviders';

export interface AiProviderAccountInfo {
  signedIn: boolean;
  accountLabel: string; // email or phone (empty if unknown)
  source: 'none' | 'desktop_session' | 'google_link' | 'manual';
  windowOpen?: boolean;
  updatedAt?: string;
}

export type AiAccountStatusMap = Record<AiProviderId, AiProviderAccountInfo>;

export interface GoogleAccountState {
  signedIn: boolean;
  email: string;
  displayName: string;
  source: 'none' | 'desktop_session' | 'manual';
  sharedSessionActive: boolean;
  updatedAt?: string;
}

export const STORAGE_KEY_GOOGLE_ACCOUNT = 'dnevnik_dz_google_account_v1';
export const STORAGE_KEY_AI_ACCOUNTS = 'dnevnik_dz_ai_accounts_v1';

export const DEFAULT_GOOGLE_ACCOUNT: GoogleAccountState = {
  signedIn: false,
  email: '',
  displayName: '',
  source: 'none',
  sharedSessionActive: false,
};

export function createEmptyAiAccountMap(): AiAccountStatusMap {
  return {
    deepseek: { signedIn: false, accountLabel: '', source: 'none' },
    gemini: { signedIn: false, accountLabel: '', source: 'none' },
    claude: { signedIn: false, accountLabel: '', source: 'none' },
    chatgpt: { signedIn: false, accountLabel: '', source: 'none' },
  };
}

export function sanitizeAccountLabel(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 120);
}

export function normalizeGoogleAccountState(raw: unknown): GoogleAccountState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_GOOGLE_ACCOUNT };
  }
  const obj = raw as Record<string, unknown>;
  const email = sanitizeAccountLabel(obj.email);
  const displayName = sanitizeAccountLabel(obj.displayName);
  const source =
    obj.source === 'desktop_session' || obj.source === 'manual' ? obj.source : 'none';
  const signedIn = Boolean(obj.signedIn) || (source === 'manual' && email.length > 0);
  return {
    signedIn,
    email,
    displayName,
    source: signedIn ? (source === 'none' ? 'manual' : source) : 'none',
    sharedSessionActive: Boolean(obj.sharedSessionActive),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };
}

export function normalizeAiAccountStatusMap(raw: unknown): AiAccountStatusMap {
  const base = createEmptyAiAccountMap();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;
  const ids: AiProviderId[] = ['deepseek', 'gemini', 'claude', 'chatgpt'];
  for (const id of ids) {
    const entry = obj[id];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const e = entry as Record<string, unknown>;
    const accountLabel = sanitizeAccountLabel(e.accountLabel);
    const source =
      e.source === 'desktop_session' || e.source === 'google_link' || e.source === 'manual'
        ? e.source
        : 'none';
    base[id] = {
      signedIn: Boolean(e.signedIn),
      accountLabel,
      source: Boolean(e.signedIn) || accountLabel ? source : 'none',
      windowOpen: Boolean(e.windowOpen),
      updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : undefined,
    };
  }
  return base;
}

/**
 * Merges live Electron session statuses, linked Google account, and local manual labels.
 * Desktop session auth state always wins for signedIn; Google email fills in empty labels
 * when linked and Gemini inherits Google sign-in automatically inside the shared session.
 */
export function resolveEffectiveAiStatuses(
  manualMap: AiAccountStatusMap,
  desktopMap: Partial<AiAccountStatusMap> | null,
  googleAccount: GoogleAccountState
): AiAccountStatusMap {
  const out = createEmptyAiAccountMap();
  const ids: AiProviderId[] = ['deepseek', 'gemini', 'claude', 'chatgpt'];
  const googleEmail = googleAccount.signedIn ? googleAccount.email : '';

  for (const id of ids) {
    const manual = manualMap[id];
    const desk = desktopMap?.[id];
    const isGeminiViaGoogle = id === 'gemini' && googleAccount.signedIn && googleAccount.sharedSessionActive;

    const signedIn = Boolean(desk?.signedIn || isGeminiViaGoogle || manual?.signedIn);
    let accountLabel = desk?.accountLabel || manual?.accountLabel || '';
    let source: AiProviderAccountInfo['source'] = 'none';

    if (desk?.signedIn) {
      source = 'desktop_session';
      if (!accountLabel && googleEmail) {
        accountLabel = googleEmail;
      }
    } else if (isGeminiViaGoogle) {
      source = 'google_link';
      if (!accountLabel && googleEmail) {
        accountLabel = googleEmail;
      }
    } else if (manual?.signedIn) {
      source = manual.source === 'none' ? 'manual' : manual.source;
      if (!accountLabel && googleEmail) {
        accountLabel = googleEmail;
      }
    } else if (!accountLabel && googleEmail && id === 'gemini') {
      accountLabel = googleEmail;
      source = 'google_link';
    }

    out[id] = {
      signedIn,
      accountLabel,
      source,
      windowOpen: Boolean(desk?.windowOpen),
      updatedAt: desk?.updatedAt || manual?.updatedAt,
    };
  }

  return out;
}

export function formatAiStatusBadgeText(signedIn: boolean): string {
  return signedIn ? 'Вход выполнен' : 'Не выполнен';
}
