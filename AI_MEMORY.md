# AI_MEMORY — Карта и паспорт проекта «Дневник ДЗ»

> Компактная справка (формат `AGENTS.md`, цель — до 100 строк). **Без копии правил и без старой истории.**
> Общие правила: `PROJECT_RULES.md`. Правила проекта: `DNEVNIK_DZ_RULES.md`. Задачи: `AI_TASKS.md`. История (3 последних релиза): `AI_DIFF_LOG.md`.

## Паспорт
- **Проект:** «Дневник ДЗ»
- **Версия:** `v2.1.0` (`MINOR`, Android `versionCode 11`) · **Обновлено:** `2026-12-26`
- **Стек:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide, Express (`server.ts`), Rust/Tauri v2 + Electron (Windows `.exe`), Android WebView (`.apk`), браузерное расширение Manifest V3 (`.zip`).
- **Сборки на диске:** Rust EXE `exe\DnevnikDZ-Setup-v2.0.0-Rust.exe` (`1.88 МБ`, собран на ПК — нужна пересборка под `v2.1.0`), Electron EXE `exe/DnevnikDZ-Setup-v2.0.0.exe` (`129M`), расширение `расширение/dnevnik-dz-extension.zip` (`891K`, MV3 `v2.0.0`), APK `апк/dnevnik-dz.apk` (`1004K`, пока `v1.9.0` — в контейнере нет JDK/Android SDK/Gradle).

## Команды проверки и сборки
- **Тесты:** `timeout 60 npx --yes tsx --test src/utils/*.test.ts` (`132/132`)
- **Типы (lint):** `npm run lint` (`tsc --noEmit`)
- **Сборка клиента:** `npm run build` (`vite build`)
- **Сборка APK (R8, ~31 с):** `timeout 360 bash scripts/build-apk.sh`
- **Сборка EXE (Electron, ~50 с):** `timeout 420 bash scripts/build-exe.sh`
- **Сборка расширения (MV3, ~15 с):** `timeout 120 bash scripts/build-extension.sh`
- **Сборка Rust EXE (на Windows-ПК):** двойной клик по `build-rust.bat`
- **Проверка Electron-скриптов:** `node --check electron/main.cjs && node --check electron/preload.cjs`

## Карта файлов (`Файл → Что делает`)
| Файл | Назначение |
| --- | --- |
| `src/App.tsx` | Корневой экран, вкладки, `LiveLessonBanner`, история `Назад`/`Вперёд`, закрепление окна ПК и мост к редактору. |
| `src/index.css` | Tailwind v4, шрифт `Plus Jakarta Sans`, 3 размера (`14/16/20 px`), темы, скрытые полосы прокрутки и выключение анимаций в режиме правки. |
| `src/components/Sidebar.tsx` | Боковое меню навигации, счётчики и скрытый пункт «Тестовое окно». |
| `src/components/SidebarAiChatHistory.tsx` | История чатов ИИ (иконка булавки для закреплённых, переименование, переключение). |
| `src/components/LiveLessonBanner.tsx` | Верхняя полоса текущей/ближайшей пары и плавающая стрелка раскрытия. |
| `src/components/VisualEditorOverlay.tsx` | Режим редактирования блоков: `Линейка`, `Магнит`, `Текст`, `Блоки`, точный сброс на `(0, 0)` и стрелки `Назад`/`Вперёд`. |
| `src/components/BlockEditWrapper.tsx` | Обёртка редактируемого блока с ручкой перетаскивания и красной кнопкой `Удалить`. |
| `src/components/CustomBlockCard.tsx` | Пользовательский блок с авто-ростом и изменением высоты. |
| `src/components/EditorWishesModal.tsx` | Окно «Пожелания» (`K1, K2…`, заметки, сохранение в `AI_EDITOR_CHANGES.md`). |
| `src/components/AiActionBridgeModal.tsx` | Окно моста команд ИИ (вставка ответов, разбор `dnevnik-action`, `json` и голого JSON). |
| `src/components/DesignLabShowcaseView.tsx` | Скрытое «Тестовое окно» (3 вкладки: правила, анимации, журнал). |
| `src/components/AdminChangelogSection.tsx` | Карточка входа по паролю в «Настройках» и встроенный журнал в «Тестовом окне». |
| `src/components/SettingsView.tsx` | Настройки темы, шрифта, дороги (первый блок редактируемый, второй не трогать), нейросетей и сборок. |
| `src/components/FooterSocialIcons.tsx` | Нижняя карточка версии с магнитными иконками Discord и Telegram. |
| `src/utils/storageMigration.ts` | Единый источник `APP_VERSION`, `APP_RELEASE_DATE`, `APP_CHANGELOG` и безопасная миграция `localStorage`. |
| `src/utils/changelogLogic.ts` | Записи релизов SemVer, проверка SHA-256 пароля, события и токен сессии админа. |
| `src/utils/institutionLogic.ts` | Названия вкладок по умолчанию (`Расписание`, `Приоритеты`, `Пары`/`Уроки`, `Задания`, `Лекции`) и пресеты учебных заведений. |
| `src/utils/aiActionBridge.ts` | Парсер команд ИИ (`dnevnik-action`, ```` ```json ````, голый JSON) и промпт. |
| `src/utils/editorSnapshotLogic.ts` | Карточки изменений редактора, подписи, скрытые элементы и сборка `AI_EDITOR_CHANGES.md`. |
| `src/utils/magneticLogic.ts` | Расчёт магнитного притяжения, отскока и обмена слотами. |
| `src/components/ActionToast.tsx` | Нижнее мини-уведомление (5.5 с) с кнопкой «Открыть» (открытие папки через `pcOpenPath`) и закрытием `×`. |
| `src/utils/actionToastLogic.ts` | Логика уведомлений, форматирование живых часов `DD.MM.YYYY · HH:MM:SS` и извлечение папки из пути файла. |
| `src/utils/desktopBridge.ts` | Безопасная прослойка вызова Electron API и Tauri v2 (`window.__TAURI__`) — закрепление окна, виджеты, окна ИИ, файлы ПК, локальные ИИ. |
| `src-tauri/Cargo.toml` | Конфигурация Rust/Tauri v2 оболочки (версия синхронизируется с `APP_VERSION`). |
| `src-tauri/tauri.conf.json` | Конфигурация окна, иконок, `withGlobalTauri` и NSIS-сборки Tauri v2 (`frontendDist: ../dist-tauri`). |
| `src-tauri/src/lib.rs` | Бэкенд Rust/Tauri v2 (рядом с Electron): общая WebView2-сессия ИИ, фильтр навигации, история чатов, буфер обмена, выход, окно Google, автозапуск Windows, трей, виджеты, файлы ПК и локальные ИИ. |
| `src-tauri/capabilities/default.json` | Права окон и событий Tauri v2 (`main`, `widget-lesson`, `widget-tasks`). |
| `.github/workflows/build-tauri-windows.yml` | Нативная сборка Tauri v2 Windows `.exe` в облаке на `windows-latest`. |
| `scripts/build-tauri-exe.sh` | Локальный скрипт сборки Tauri v2 `.exe` (не для Linux gVisor). |
| `server.ts` | Express-сервер (порт 3000): раздача версии/APK/EXE (читает `storageMigration.ts`), транспорт СПб/OSM, парсинг расписаний, дозапись `AI_EDITOR_CHANGES.md`. |
| `vite.config.ts` | Сборка Vite, inline мелких иконок ИИ (`assetsInlineLimit: 16384`), исключение `assets/aistudio/**` и `downloads/**` из `sw.js`. |
| `electron/main.cjs` | Главное окно ПК (`mainAlwaysOnTop`), окна `DeepSeek`/`Gemini`/`Claude`/`ChatGPT` (таймаут 12 с, экран восстановления, `shell.openExternal`), общая сессия `persist:ai-shared`, виджеты, трей, локальные ИИ. |
| `electron/preload.cjs` | `contextBridge` API (`window.dnevnikDesktop`) для фронтенда без `nodeIntegration`. |
| `electron/installer.nsi` | Русский NSIS-установщик Windows (`1. Обновить`, `2. Переустановить` с сохранением `persist:ai-shared` в `%APPDATA%`). |
| `electron-builder.yml` | Конфигурация сборки `win-unpacked` и синхронизируемая версия Electron. |
| `android/app/build.gradle` | Конфигурация Android APK (`versionCode`, `versionName`, `minifyEnabled true`, `shrinkResources true`). |
| `android/app/proguard-rules.pro` | Правила R8 (`-keep` для `ru.tm425.dnevnikdz.**`). |
| `scripts/build-apk.sh` | Однопоточная сборка подписанного APK (без `assets/aistudio`) и копирование в `апк/` и `public/downloads/`. |
| `scripts/build-exe.sh` | Сборка `win-unpacked` + `7zz -mx=1 -mmt=1` + `makensis` в `exe/DnevnikDZ-Setup-vX.Y.Z.exe`. |
| `build-rust.bat` | Запуск в один клик на Windows-ПК для сборки настоящего Rust/Tauri v2 `.exe` (`winget` + `cargo test` + NSIS). |
| `extension/*` | Шаблон офлайн-расширения Manifest V3 (`popup.html`, `popup.css`, `popup.js`, `УСТАНОВКА.txt`). |
| `src/utils/extensionManifestLogic.ts` | Генератор `manifest.json` MV3 и вынос inline-скрипта темы для строгой CSP. |
| `scripts/build-extension.sh` | Сборка архива `расширение/dnevnik-dz-extension.zip` (без `aistudio`/`downloads`/APK/EXE). |
| `APP_ARCHITECTURE_PROMPT.txt` | Полный текстовый мастер-промпт со всеми тонкостями архитектуры, установщика, обновлений и сборок. |

## Границы (не ломать)
- **Сессии нейросетей:** не удалять `persist:ai-shared` в `%APPDATA%` при обновлении/переустановке/удалении.
- **Секреты:** открытый пароль журнала нигде не хранить и не выводить (только SHA-256).
- **Android R8:** сохранять `-keep class ru.tm425.dnevnikdz.** { *; }` в `android/app/proguard-rules.pro`.
- **PWA-кэш (`sw.js`):** сохранять `assets/aistudio/**` и `downloads/**` в `globIgnores` (`vite.config.ts`).
- **Версии:** всегда синхронизировать в `storageMigration.ts`, `changelogLogic.ts`, `android/app/build.gradle`, `electron-builder.yml`, `electron/installer.nsi`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`.
- **Rust / Tauri в gVisor:** не запускать `cargo` / `cargo fetch` / `cargo xwin` внутри Linux gVisor (откат контейнера); сборка через GitHub Actions `windows-latest` или локальный ПК.
- **Защищённый список:** перед любыми правками проверять `## Не трогать` в `AI_TASKS.md`.

## Файлы памяти и правил
- `PROJECT_RULES.md` — общие правила работы (читать всегда).
- `DNEVNIK_DZ_RULES.md` — правила оформления, SemVer и сборок «Дневника ДЗ» (читать всегда).
- `AI_TASKS.md` — приоритетная очередь задач и список «Не трогать» (читать всегда).
- `AI_DIFF_LOG.md` — 3 последние версии и дельты.
- `AI_DIFF_LOG_ARCHIVE.md` — архив старых версий (читать **только по необходимости**).
- `AI_EDITOR_CHANGES.md` — необработанные правки из редактора блоков (очищается после выполнения и проверки).
