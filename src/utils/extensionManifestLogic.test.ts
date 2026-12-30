import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExtensionManifest,
  buildExtensionZipFileName,
  normalizeExtensionVersion,
  rewriteHtmlForExtensionCsp,
} from './extensionManifestLogic';

test('normalizeExtensionVersion strips leading v and ensures valid Chromium version', () => {
  assert.equal(normalizeExtensionVersion('v2.0.0'), '2.0.0');
  assert.equal(normalizeExtensionVersion('2.1'), '2.1.0');
  assert.equal(normalizeExtensionVersion(''), '1.0.0');
  assert.equal(normalizeExtensionVersion('1.2.3.4.5'), '1.2.3.4');
});

test('buildExtensionZipFileName produces versioned archive name', () => {
  assert.equal(buildExtensionZipFileName('2.0.0'), 'dnevnik-dz-extension-v2.0.0.zip');
  assert.equal(buildExtensionZipFileName('v2.1.3'), 'dnevnik-dz-extension-v2.1.3.zip');
});

test('buildExtensionManifest generates valid MV3 config with strict CSP and offline popup', () => {
  const manifest = buildExtensionManifest('v2.0.0');
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '2.0.0');
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.equal(manifest.icons['128'], 'icons/128.png');
  assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self'; object-src 'self'");
  assert.deepEqual(manifest.permissions, ['storage']);
});

test('rewriteHtmlForExtensionCsp extracts inline theme script, strips registerSW, and rewrites root paths', () => {
  const sample = `<!doctype html>
<html>
  <head>
    <script>window.__BOOT__ = 1;</script>
    <link rel="icon" href="/icon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <script type="module" src="/assets/index-abc.js"></script>
    <script id="vite-plugin-pwa:register-sw" src="/registerSW.js"></script>
  </head>
</html>`;

  const result = rewriteHtmlForExtensionCsp(sample);
  assert.equal(result.bootScript, 'window.__BOOT__ = 1;');
  assert.ok(result.html.includes('<script src="./theme-boot.js"></script>'));
  assert.ok(result.html.includes('href="./icon.svg"'));
  assert.ok(result.html.includes('href="./apple-touch-icon.png"'));
  assert.ok(result.html.includes('src="./assets/index-abc.js"'));
  assert.ok(!result.html.includes('registerSW.js'));
  assert.ok(!result.html.includes('manifest.webmanifest'));
});
