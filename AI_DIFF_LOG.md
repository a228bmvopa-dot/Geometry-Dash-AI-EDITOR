# AI_DIFF_LOG — Компактный журнал изменений и дельт кода

> Формат: от новых версий к старым. Для каждой новой правки кода добавлять: версию, дату, тип SemVer, краткую суть, списки новых/удалённых/изменённых файлов с сутью изменений (1-строчная причина, только если не очевидна) и результат проверок/сборок.
> Пароли, ключи и токены записывать **запрещено**. В этом файле хранить только **3 последние версии** — старые переносить в `AI_DIFF_LOG_ARCHIVE.md`.

---

## v2.1.0 · 2026-12-26 · `MINOR`
**Суть:** Пакет 1 из Приоритета 1 — устранено дрожание стрелочки при наведении в `LiveLessonBanner.tsx`, добавлены живые дата и время с секундами в заголовок, «Настройки» перенесены в компактную шестерёнку рядом с «Дневник ДЗ / Академия» (и в мобильную шапку), вкладки «Задания» + «Приоритеты» + «Лекции» объединены в единую вкладку «Задания» с внутренним переключателем, добавлено глобальное нижнее уведомление (5.5 с) с кнопкой «Открыть» для папки файла.

**Новые файлы:**
- `src/utils/actionToastLogic.ts`, `src/utils/actionToastLogic.test.ts` — константы и события уведомлений, `formatLiveDateTimeRu`, `extractParentFolder`, `normalizeActionToast`, `emitActionToast` + 3 юнит-теста.
- `src/components/ActionToast.tsx` — нижний плавающий toast (`5.5 с`, кнопка «Открыть», `×`, без рамки и `blur`, отключение анимаций в режиме правки).

**Изменённые файлы (пакет `v2.1.0`):**
- `src/components/LiveLessonBanner.tsx` — статическая обёртка центрирования (`-translate-x-1/2`) вокруг `<motion.button>`, убраны конфликтующие `transition-transform hover:scale-105` (устранено дрожание при наведении).
- `src/utils/sidebarLayoutLogic.ts`, `src/utils/sidebarLayoutLogic.test.ts` — `DEFAULT_SIDEBAR_NAV_ORDER` сокращён до `['today', 'schedule', 'homework', 'summary']`.
- `src/components/Sidebar.tsx` — фильтрация устаревших `'settings'`, `'todayTasks'`, `'lectures'` из `visibleNavOrder`; добавлена кнопка-шестерёнка `sidebar-settings-gear-btn` рядом с «Дневник ДЗ / Академия».
- `src/components/SettingsView.tsx` — уведомления `emitActionToast` при сохранении логов (с кнопкой «Открыть» для родительской папки), резервном сохранении и копировании в буфер.
- `src/components/OnboardingTutorial.tsx` — обновлён текст шага 1 под новое меню (`Пары`, `Расписание`, `Задания`, `Сводка`, шестерёнка «Настройки»).
- `src/App.tsx` — живые часы `formatLiveDateTimeRu(now)` (`tabular-nums`, на `390px` аккуратной второй строкой без перекрытий и строго в шкале `14/16/20px`), `unifiedTasksSection` (`Задания` / `Приоритеты` / `Лекции`) с бесшовным перенаправлением старых вкладок, `mobile-settings-gear-btn`, `window.scrollTo({ top: 0 })` при смене вкладок, глобальный слушатель `ACTION_TOAST_EVENT_NAME` + `ActionToast` + вызовы `emitActionToast` (`pc_copy_clipboard`, `pc_write_file`, `handleSaveTask`).
- `src/utils/storageMigration.ts`, `src/utils/changelogLogic.ts`, `src/utils/changelogLogic.test.ts` — версия `2.1.0` (`APP_RELEASE_DATE = '2026-12-26'`), тестовый номер `2.1.1`.
- `android/app/build.gradle` — `versionCode 11`, `versionName "2.1.0"`.
- `electron-builder.yml`, `electron/installer.nsi`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` — синхронизирована версия `2.1.0`.
- `AI_TASKS.md`, `AI_MEMORY.md`, `AI_DIFF_LOG.md`, `AI_DIFF_LOG_ARCHIVE.md` — закрыты 5 выполненных задач Пакета 1, актуализирован паспорт проекта, `v1.8.1` перенесён в архив.

**Проверка и сборки:** автотесты `132/132 pass`, `compile_applet` pass, `lint_applet` (`tsc --noEmit`) pass. Playwright (`390×844` и `1440×900`): живые часы тикают и не перекрываются на телефоне (`scrollWidth: 390 == innerWidth: 390`), боковые вкладки `Пары / Расписание / Задания / Сводка`, шестерёнка «Настройки» активна и прокручивает вверх, стрелочка `LiveLessonBanner` не сдвигается при наведении (`x:822, y:192, w:64, h:24`), переключатель внутри «Заданий» работает, нижний `ActionToast` с кнопкой «Открыть» отображается ровно, ошибок и предупреждений консоли `0`.
- **Сборки на диске:** Rust EXE (`v2.0.0`, `1.88 МБ`) требует пересборки на ПК через `build-rust.bat` (подхватит `v2.1.0` и фикс `on_new_window`); Electron EXE и расширение MV3 пока `v2.0.0`; Android APK пока `v1.9.0` (в контейнере нет JDK/Gradle).

---

## v2.0.0 · 2026-12-25 · `MAJOR`
**Суть:** переход версии приложения на `2.0.0` (перенос оболочки Windows на Rust/Tauri v2 + WebView2, готово к сборке на GitHub Actions `windows-latest`), удаление карточки «Быстрая установка через браузер (PWA)» рядом с Android APK (идея браузерного расширения отложена в `AI_TASKS.md` → `Потом`), фоновая проверка `/api/app-version` при открытии настроек для автоматической очистки устаревшего кэша EXE в IndexedDB. Android APK оставлен на нативной R8-сборке (~1 МБ) вместо тяжёлого Android NDK + Rust.

**Изменённые файлы (пакет `v2.0.0`):**
- `src/components/PWAInstallControls.tsx` — удалена карточка «Быстрая установка через браузер (PWA)», карточка Android APK расширена на всю ширину (`lg:col-span-2`), заголовок обновлён на `(Windows EXE, Android APK)`, добавлен тихий `fetch('/api/app-version', { cache: 'no-store' })` при монтировании для авто-инвалидации старого кэша EXE в IndexedDB.
- `src/utils/storageMigration.ts`, `src/utils/changelogLogic.ts`, `src/utils/changelogLogic.test.ts` — версия `2.0.0` (`APP_RELEASE_DATE = '2026-12-25'`), тестовый номер `2.0.1`.
- `android/app/build.gradle` — `versionCode 10`, `versionName "2.0.0"`.
- `electron-builder.yml`, `electron/installer.nsi` — синхронизирована версия `2.0.0`.
- `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` — версия `2.0.0`.
- `AI_TASKS.md` — обновлена задача Rust/Tauri v2 до `v2.0.0`, добавлена отложенная задача браузерного расширения (`Потом`).
- `build-rust.bat` — добавлен скрипт запуска в один двойной клик для локальной сборки настоящего Rust/Tauri v2 `.exe` на Windows-ПК (автопроверка Node.js, Rustup, Visual Studio C++ Build Tools в видимом режиме `--passive`, `npm install --legacy-peer-deps` с проверкой `vite.cmd`, сборка `dist-tauri`, `cargo test --lib`, NSIS `.exe`).
- `PROJECT_RULES.md` — кнопка **`Старт`** добавлена и в опросы с выбором вариантов (`Вар 1` / `Вар 2`, теперь **7 кнопок**), а также в упоминания опросов в разделах 1 и 4.

**Проверка и сборки:** автотесты `125/125 pass`, `compile_applet` pass, `lint_applet` (`tsc --noEmit`) pass (исправлен пропущенный `insideNative` → `insideAndroidApk || onDesktop` в `PWAInstallControls.tsx`). `/api/app-version` возвращает `version: "2.0.0"`, `tag: "v2.0.0"`. Playwright (`1440×900`): `v2.0.0` отображается, карточка «Быстрая установка через браузер (PWA)» отсутствует, карточка Android APK растянута на всю ширину (`dnevnik-dz-v2.0.0.apk`), ошибок/предупреждений консоли `0`.
- **Android APK (`v2.0.0`, `versionCode 10`):** в текущем контейнере отсутствуют `/opt/android-sdk`, `/opt/gradle/gradle-8.9` и `/usr/lib/jvm`, поэтому сборка `scripts/build-apk.sh` обновила `dist/` и `android/app/src/main/assets/`, но остановилась на `gradle: command not found`; бинарник `апк/dnevnik-dz.apk` (`1004K`) пока остаётся версией `v1.9.0`.
- **Windows EXE (`v2.0.0`, Electron — НЕ Rust!):** `exe/DnevnikDZ-Setup-v2.0.0.exe` — **`129M`** (`134 520 845` байт), собран за **`50 с`** (`scripts/build-exe.sh`), SHA-256 `7dcd74d3a30b8d4e81432aab720a621cf5d0be345653bfc98c2c7c3b30723163`. Rust/Tauri v2 (`src-tauri/`) здесь скомпилировать нельзя (`rustc`, `cargo`, `rustup`, `clang`, `lld`, `mingw` отсутствуют; прошлые попытки `rustup`/`cargo` в gVisor зависали на >15 мин и откатывали контейнер) — он остаётся готов для GitHub Actions `windows-latest` или локального Windows ПК (`build-rust.bat`).

**Браузерное расширение Manifest V3 (замена PWA, `v2.0.0`, 2026-12-25):**
- Новые файлы: `src/utils/extensionManifestLogic.ts`, `src/utils/extensionManifestLogic.test.ts` (генератор `manifest.json` + вынос inline-скрипта темы для строгого CSP MV3), `extension/{popup.html,popup.css,popup.js,УСТАНОВКА.txt}`, `scripts/build-extension.sh`.
- `server.ts` — добавлен маршрут `GET /api/download-extension` и поле `downloads.extension` в `/api/app-version`.
- `src/components/PWAInstallControls.tsx` — добавлена карточка «Расширение для браузера (.zip)» рядом с Android APK (ровная сетка 2 колонки), защита `isRunningInsideExtension()`.
- **Проверка и архив:** автотесты `129/129 pass`, `compile_applet` pass, `lint_applet` pass, `HTTP 200` на `/api/download-extension`, Playwright (`1440×900`): обе нижние карточки стоят ровно в один ряд, ошибок консоли `0`. **`расширение/dnevnik-dz-extension.zip`** — **`891K`** (`912 109` байт, 23 файла, MV3 `v2.0.0`, `inlineScripts: 0`, `badRootRefs: []`, без `.apk`/`.exe`/`aistudio`), SHA-256 `e6c81c31d1e16461a930e6bf24311a86285c0556047302f902aef59c1711a389`.
- **Документация и кнопки скачивания:** создан `APP_ARCHITECTURE_PROMPT.txt` (полный текстовый мастер-промпт со всеми тонкостями архитектуры, установщика NSIS `Обновить`/`Переустановить`/`Uninstall`, сохранения `persist:ai-shared`, кэша IndexedDB, Rust/Tauri v2, Android R8 и расширения MV3); в `server.ts` добавлены `GET /api/download-build-rust` и `GET /api/download-prompt`, а в `PWAInstallControls.tsx` кнопки `build-rust.bat` и `APP_ARCHITECTURE_PROMPT.txt` размещены прямо рядом с `Скачать Setup-v2.0.0.exe`, плюс добавлен встроенный короткий гайд (`windows-rust-guide`), честно объясняющий разницу между готовым Electron `Setup-v2.0.0.exe` и компиляцией Rust через `build-rust.bat` (`compile_applet` + `lint_applet` pass, Playwright `1440×900` проверен, ошибок консоли `0`). Паспорт и карта файлов в `AI_MEMORY.md` синхронизированы с `v2.0.0`.
- **Фикс Rust/Tauri v2 по видео и логам пользователя (`v2.0.0`, 2026-12-26):**
  - `src-tauri/src/lib.rs` — устранены зависание/белый экран `DeepSeek — Нейросети`, неработающий крестик `×` и неоткрытие `Gemini`: команды создания/управления окнами (`open_ai_window`, `toggle_ai_window`, `hide_ai_window`, `close_ai_window`, `deepseek_send`, `ai_send_context`, `login_google`, `set_desktop_widget_open`, `quit_app`, `pc_select_folder`, `local_ai_pick_folder`, `local_ai_probe`, `local_ai_chat`, `save_text_file`) переведены в `async fn -> Result<..., String>` (в Tauri v2 на Windows синхронный `WebviewWindowBuilder::build()` блокирует цикл сообщений WebView2); добавлен `is_allowed_ai_navigation` (разрешены `about:blank`/`data:`/`blob:`, Cloudflare Turnstile и OAuth-хосты Google/Microsoft/OpenAI); `ai-webview-shared` перенесён в `app_local_data_dir()`; в `update_desktop_settings` вызовы `set_always_on_top` и `reg.exe` вынесены за пределы `Mutex`; в `CloseRequested` отправка событий вынесена в `tauri::async_runtime::spawn`; добавлен `shutdown_app_cleanly` (уничтожает дочерние окна `ai-*`/`widget-*` перед `app.exit(0)` при выходе из трея/крестика `main`, чтобы не оставалось висящего окна «не отвечает»); добавлены `desktop.log` (`get_desktop_log`) и нативный диалог сохранения `save_text_file` (`rfd::FileDialog`).
  - `src/utils/desktopBridge.ts`, `src/components/ScheduleUploadModal.tsx` — обновлён устаревший `REMOTE_APP_ORIGIN` на актуальный `https://ais-pre-rkukto4cxqebevf6gops6q-935444509066.asia-northeast1.run.app`, в `ScheduleUploadModal.tsx` переведено на `getApiBaseUrl()`.
  - `src/components/SettingsView.tsx` — кнопка «Скачать логи сессии (.txt)» в Tauri использует нативный диалог сохранения `save_text_file` с уведомлением пути, а выгрузка и «Скопировать» автоматически дописывают нативный `desktop.log` из Rust.
  - `build-rust.bat` — полная запись stdout+stderr всех шагов в `logs\rust-build-latest.log` + автокопирование лога в буфер обмена (`Set-Clipboard`) и открытие папки с логом как при успехе, так и при ошибке (убран `EnableDelayedExpansion`, чистый CRLF `LF-only: 0`).
  - **Проверка и реальная сборка Rust EXE (на ПК пользователя, 2026-12-26):** **`exe\DnevnikDZ-Setup-v2.0.0-Rust.exe`** — **`1.88 МБ`** (`1 971 543` байт, в 68 раз меньше Electron `129M`), **`6/6` Rust-тестов pass** (`0.00s`), сборка с нуля за `4 мин 27 с` (`npm` `31s`, `cargo test` `1m 20s`, `release` `2m 17s`). Автотесты JS `129/129 pass`, `compile_applet` + `lint_applet` pass. Фикс `build-rust.bat`: `npm -v` заменён на `call npm -v` (убрано преждевременное закрытие CMD через 2 сек). Android APK остаётся `v1.9.0` (`gradle` отсутствует в контейнере).
  - **Фикс входа через Google с первого раза (`v2.0.0`, 2026-12-26):** в `src-tauri/src/lib.rs` добавлен `.on_new_window(...)` (`NewWindowResponse::Allow` для доверенных AI/OAuth-доменов и `Deny` + системный браузер для внешних ссылок) с записью решений в `desktop.log`, добавлен `google.ru`, а окно входа Google переведено на `https://accounts.google.com/ServiceLogin?hl=ru`. Нужна быстрая пересборка на ПК (заменить только `src-tauri/src/lib.rs` и запустить `build-rust.bat`).

---

## v1.9.0 · 2026-12-24 · `MINOR`
**Суть:** короткие названия вкладок по умолчанию (`Расписание`, `Приоритеты`, `Пары`/`Уроки`, `Задания`, `Лекции`), глобально скрытая полоса прокрутки при работающем скролле, выключение анимаций интерфейса и стрелочки в режиме редактирования, доработка редактора блоков (точный магнит `(0, 0)`, блокировка лишних кликов в режиме `Текст`, редактирование в «Тестовом окне», сброс `Сохранить` до `0`, дозапись в `AI_EDITOR_CHANGES.md`, убрана кнопка «Скопировать промпт»), удаление `backdrop-blur` со всех модалок против мигания, поддержка ```` ```json ```` и голых JSON-массивов/объектов в мосте команд ИИ, закрепление главного окна поверх всех окон на ПК, убрана подпись «Закреплённые» в списке чатов (оставлена булавка) + попытка синхронного переименования, экраны восстановления с таймаутом 12 с и кнопками «Повторить» / «Открыть в браузере» для всех окон нейросетей, переименование режимов установщика Windows в `Обновить` и `Переустановить` с сохранением сессий `persist:ai-shared`, чистка 19 МБ старых вложений и `DeepSeekSettingsModal.tsx`, исключение `assets/aistudio/**` и `downloads/**` из `sw.js`, включение R8 (`minifyEnabled true`, `shrinkResources true`) в APK.

**Удалённые файлы:**
- `src/components/DeepSeekSettingsModal.tsx` (не использовался в проекте)
- `public/assets/aistudio/*` (104 неиспользуемых файла старых вложений, **19 МБ**)

**Изменённые файлы (пакет `v1.9.0`):**
- `src/utils/institutionLogic.ts`, `src/utils/institutionLogic.test.ts` — короткие названия вкладок по умолчанию (`Расписание`, `Приоритеты`, `Пары`/`Уроки`, `Задания`, `Лекции`).
- `src/index.css`, `src/components/LiveLessonBanner.tsx` — глобально скрытые полосы прокрутки и выключение анимаций/вращения стрелочки при `html[data-edit-mode="1"]`.
- `src/components/VisualEditorOverlay.tsx`, `src/utils/editorSnapshotLogic.ts`, `src/components/EditorWishesModal.tsx`, `server.ts`, `src/App.tsx` — блокировка лишних кликов в режиме `Текст`, точный магнит `(0, 0)`, редактирование в «Тестовом окне», сброс счётчика `Сохранить` до `0` через сохранённые подписи, дозапись в единый `AI_EDITOR_CHANGES.md` (до 1 МБ), удаление кнопки «Скопировать промпт», кнопка закрепления окна поверх всех окон (`Pin`/`PinOff`) и вызов синхронного переименования чата.
- `src/utils/aiActionBridge.ts`, `src/utils/aiActionBridge.test.ts`, `src/components/AiActionBridgeModal.tsx` — поддержка ```` ```json ```` и голых JSON-массивов/объектов с `"type"`.
- `ExportImportModal.tsx`, `ConfirmDialog.tsx`, `ScheduleUploadModal.tsx`, `Sidebar.tsx`, `TaskModal.tsx`, `AddCustomAiModal.tsx`, `CustomAiWorkspace.tsx`, `AiActionBridgeModal.tsx` — убрано размытие `backdrop-blur` против мигания.
- `src/components/SidebarAiChatHistory.tsx` — убрана подпись «Закреплённые» (только иконка булавки).
- `electron/main.cjs`, `electron/preload.cjs`, `src/utils/desktopBridge.ts` — таймаут 12 с и экран восстановления для `DeepSeek`, `Gemini`, `Claude`, `ChatGPT`, закрепление главного окна, попытка синхронного переименования чата; **правка аудита:** кнопка «Открыть в браузере» на `data:`-странице восстановления теперь направляется напрямую в `shell.openExternal`, а «Повторить» заново запускает таймер 12 с через `will-navigate`.
- `electron/installer.nsi`, `electron-builder.yml` — режимы `1. Обновить` и `2. Переустановить` с сохранением сессий `persist:ai-shared` в `%APPDATA%`, версия `1.9.0`.
- `vite.config.ts` — `globIgnores: ['**/*.apk', '**/*.exe', 'assets/aistudio/**', 'downloads/**']` (в `dist/sw.js` осталось 19 записей, 0 совпадений по `aistudio`/`downloads`).
- `android/app/build.gradle`, `android/app/proguard-rules.pro` — `versionCode 9`, `versionName "1.9.0"`, `minifyEnabled true`, `shrinkResources true`, сохранён `-keep class ru.tm425.dnevnikdz.** { *; }`.
- `src/utils/storageMigration.ts`, `src/utils/changelogLogic.ts`, `src/utils/changelogLogic.test.ts` — версия `1.9.0`, тестовый номер `1.9.1`.
- `PROJECT_RULES.md`, `AI_MEMORY.md`, `AI_TASKS.md`, `AI_EDITOR_CHANGES.md` — обновлены правила (`/start`, интерактивный опрос без «или», `На своё усмотрение`, метки `[ПАМЯТЬ]`/`[КОД]`, строка про APK/EXE), закрыты `K1–K5` и очищен `AI_EDITOR_CHANGES.md`.

**Проверка и сборки:**
- Автотесты `npx --yes tsx --test src/utils/*.test.ts`: **`123/123 pass`**; `node --check electron/main.cjs` и `electron/preload.cjs`: pass; `compile_applet` pass; `lint_applet` (`tsc --noEmit`) pass.
- Аудит безопасности: секреты/ключи в коде, `dangerouslySetInnerHTML`, `innerHTML =` и `eval(` не найдены; `server.ts` и `electron/main.cjs` проверяют границы путей и протоколы URL.
- **Android APK (`v1.9.0`, `versionCode 9`, R8 + `shrinkResources`):** `апк/dnevnik-dz.apk` и `public/downloads/dnevnik-dz.apk` — **`1004K`** (`0.98 МБ`, было `1.8 МБ`), собран за **`31 с`**, подпись проверена `apksigner`, SHA-256 `4da34406c3779c4075af7a59920f1a237e2525eb1f8413ecc9c3d71f8b26f759`.
- **Windows EXE (`v1.9.0`):** `exe/DnevnikDZ-Setup-v1.9.0.exe` — **`129M`** (`134 518 346` байт), собран за **`1m 2s`**, SHA-256 `e35ed9daa3e8ceaf63fb4d96d6032afa762d5d713475d704fde77e7895ff4e76`.

**Доработка веб-загрузчика (`PATCH` в рамках `v1.9.0`, 2026-12-25):**
- `src/utils/chunkedDownload.ts` — постоянный `objectUrl` на каждый `Blob` (отзыв только при замене/очистке), кэш в IndexedDB (`dnevnik-dz-exe-cache`: хранилища `exeFiles` + `exeMeta`, чтобы счётчик сохранений не перезаписывал 129 МБ), плавный откат в память вкладки при ошибке квоты; `triggerBlobSave` без `rel="noopener"` и преждевременного отзыва.
- `src/components/PWAInstallControls.tsx` — обе кнопки `Сохранить ещё раз` переведены на настоящие ссылки `<a href={cachedObjectUrl} download={fileName}>`, добавлена подгрузка кэша из IndexedDB при открытии страницы и короткий статус (`в кэше браузера` / `в памяти вкладки`).
- `src/utils/chunkedDownload.test.ts` — добавлены тесты жизненного цикла `objectUrl`, `recordCachedExeSave` и безопасного отсутствия IndexedDB в Node.
- **Проверка:** автотесты `125/125 pass`, `compile_applet` pass, `lint_applet` (`tsc --noEmit`) pass, Playwright (`1440×900`): обе кнопки — `<a>` с одним постоянным `blob:` URL, реальное событие `download` (`DnevnikDZ-Setup-v1.9.0.exe`), счётчик сохранений сохраняется в IndexedDB после перезагрузки, ошибок консоли `0`. APK/EXE не пересобирались (правка только в веб-загрузчике; `v1.9.0` актуален).

**Доработка Rust/Tauri v2 (этап 3 паритета с Electron, 2026-12-25):**
- `src-tauri/src/lib.rs` — добавлены `pc_copy_clipboard`, `rename_ai_chat_in_provider`, определение GPU Windows, сохранение открытых виджетов и их координат (`widgets_open`, `widget_bounds`), запуск скрытым только с флагом `--hidden`, скрытый запуск утилит (`CREATE_NO_WINDOW`), защита от SSRF в `is_allowed_local_host_url`, лимиты размеров `pc_read_file`/`pc_write_file`/`pc_list_files`, `https`-фильтр для `open_external_url`, безопасный `deepseek_logout` при открытых окнах ИИ, рекурсивный обход в `local_ai_pick_folder`, ограничение параметров и коды ошибок в `local_ai_chat`, `#[cfg(test)] mod tests`.
- `src-tauri/tauri.conf.json` — заголовок `Дневник ДЗ — Расписание и долги`, компактный минимум `420×560`.
- `src-tauri/icons/{32x32,128x128,128x128@2x}.png` — пересозданы в точных размерах `RGBA` (вместо копий `512×512`).
- `src/utils/desktopBridge.ts` — подключены `rename_ai_chat_in_provider` и `pc_copy_clipboard` (с откатом на Web Clipboard API).
- `.github/workflows/build-tauri-windows.yml`, `scripts/build-tauri-exe.sh` — сохранены пересозданные иконки и добавлен шаг `cargo test --lib` перед сборкой NSIS `.exe`.
- **Проверка:** скобки/JSON/`generate_handler!` в `src-tauri/` проверены без ошибок, `npx --yes tsx --test src/utils/*.test.ts` `125/125 pass`, `compile_applet` pass, `lint_applet` pass. Сборка `cargo` в контейнере gVisor не запускалась (выполняется в GitHub Actions `windows-latest`); Electron `DnevnikDZ-Setup-v1.9.0.exe` не тронут.

---

> Более старые версии (`v1.8.1` и раньше) перенесены в `AI_DIFF_LOG_ARCHIVE.md`.

---

## Шаблон для будущих записей

```markdown
## vX.Y.Z · YYYY-MM-DD · `PATCH|MINOR|MAJOR`
**Суть:** ...

**Новые/удалённые файлы:** (если есть)
- `путь/к/файлу` — краткая причина

**Изменённые файлы:**
- `путь/к/файлу.tsx` — суть правки (*причина*, только если не очевидна)

**Проверка и сборки:** тесты / типы / сборка / ПК и телефон / APK / EXE.
```
