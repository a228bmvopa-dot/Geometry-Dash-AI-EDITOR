export interface BrowserExtensionManifest {
  manifest_version: 3;
  name: string;
  short_name: string;
  version: string;
  description: string;
  default_locale?: string;
  action: {
    default_title: string;
    default_popup: string;
    default_icon: Record<string, string>;
  };
  icons: Record<string, string>;
  permissions: string[];
  content_security_policy: {
    extension_pages: string;
  };
  web_accessible_resources: Array<{
    resources: string[];
    matches: string[];
  }>;
}

export function normalizeExtensionVersion(rawVersion: string): string {
  const cleaned = String(rawVersion || '')
    .trim()
    .replace(/^v/i, '');
  const parts = cleaned
    .split('.')
    .map((p) => Number.parseInt(p, 10))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 65535);
  if (parts.length === 0) return '1.0.0';
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 4).join('.');
}

export function buildExtensionZipFileName(rawVersion: string): string {
  const version = normalizeExtensionVersion(rawVersion);
  return `dnevnik-dz-extension-v${version}.zip`;
}

export function buildExtensionManifest(rawVersion: string): BrowserExtensionManifest {
  const version = normalizeExtensionVersion(rawVersion);
  const icons: Record<string, string> = {
    '32': 'icons/32.png',
    '128': 'icons/128.png',
    '192': 'icons/192.png',
    '512': 'icons/512.png',
  };

  return {
    manifest_version: 3,
    name: 'Дневник ДЗ — Расписание и долги',
    short_name: 'Дневник ДЗ',
    version,
    description:
      'Локальное расширение «Дневник ДЗ»: открывает расписание, задания, лекции и приоритеты прямо в браузере и работает офлайн.',
    action: {
      default_title: 'Открыть Дневник ДЗ',
      default_popup: 'popup.html',
      default_icon: {
        '32': icons['32'],
        '128': icons['128'],
      },
    },
    icons,
    permissions: ['storage'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'",
    },
    web_accessible_resources: [
      {
        resources: ['app/*'],
        matches: ['<all_urls>'],
      },
    ],
  };
}

export function rewriteHtmlForExtensionCsp(html: string): {
  html: string;
  bootScript: string | null;
} {
  let bootScript: string | null = null;
  let updated = html;

  // Extract the first classic inline <script>...</script> (theme bootstrap) to comply with MV3 CSP.
  updated = updated.replace(
    /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i,
    (_fullMatch, code: string) => {
      bootScript = String(code || '').trim();
      return '<script src="./theme-boot.js"></script>';
    }
  );

  // Remove service worker registration script tags that are not appropriate inside chrome-extension://.
  updated = updated.replace(
    /\s*<script[^>]*src=["']\/?registerSW\.js["'][^>]*><\/script>\s*/gi,
    '\n    '
  );
  updated = updated.replace(
    /\s*<link[^>]*rel=["']manifest["'][^>]*>\s*/gi,
    '\n    '
  );

  // Convert root-relative asset paths to relative ./ paths so chrome-extension://<id>/app/ resolves properly.
  updated = updated.replace(
    /(href|src)=["']\/(assets|src\/assets|icon\.svg|apple-touch-icon\.png|pwa-[^"']+)(\/[^"']*)?["']/gi,
    (_m, attr: string, head: string, rest?: string) => `${attr}="./${head}${rest || ''}"`
  );

  return { html: updated, bootScript };
}
