# DNEVNIK_DZ_RULES — Правила проекта «Дневник ДЗ»

> Это **только правила конкретного проекта «Дневник ДЗ»**.
> Все общие правила работы (`/start`, `/sovet`, опросы, безопасность, очередь, SemVer, сборки, `AI_MEMORY.md`, `AI_DIFF_LOG.md`) находятся в **`PROJECT_RULES.md`** — здесь они не дублируются.

---

## 1. Дизайн, типографика и чистота интерфейса

1. **Одна современная гарнитура** — `Plus Jakarta Sans` (резерв `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`); запрещены вторые шрифты, `Arial` и `Times New Roman`. Цифры — тем же шрифтом с `tabular-nums`.
2. **Строго три размера шрифта** (`src/index.css`):
   - Заголовок: `20 px` × масштаб (`--font-size-heading`)
   - Подзаголовок: `16 px` × масштаб (`--font-size-subheading`)
   - Основной: `14 px` × масштаб (`--font-size-body`)
3. **Без поясняющей воды** — оставлять только названия элементов, значения и короткие пустые состояния.
4. **Без рамок и видимых полос прокрутки** — карточки, кнопки, поля и модальные окна без `border` и разделительных линий; разделение фоном и зазором `12 px` (`gap-3` / `space-y-3`); скругления `rounded-2xl` / `rounded-xl` / `rounded-lg` / `rounded-full`. Видимая полоса прокрутки скрыта во всём приложении (прокрутка колесом/пальцем работает).
5. **Анимации** — только лёгкие (`transform`, `opacity`), без мыльного `blur` на тексте и подложках модалок; уважать `prefers-reduced-motion` и ползунок скорости; **выключать анимации интерфейса и стрелочки во время режима редактирования блоков**.
6. **Плавающая стрелка полосы пар** — отдельный скруглённый блок без тени и рамки, зазор `12 px`; в закрытом состоянии смотрит **вниз**, в открытом — **вверх**.
7. **Цвет 60-30-10 и темы** — светлая, серая, OLED-чёрная темы; счётчики в тёмной теме — белые цифры без рамок.
8. **Адаптивность** — ПК (`1440×900`) и телефон (`390×844`) без горизонтальной прокрутки.

---

## 2. Данные, сессии и особая команда проекта

1. **Защищённые данные «Дневника ДЗ»** — никогда не удалять и не сбрасывать расписания, задачи, лекции, настройки и общую сессию нейросетей (**`persist:ai-shared`** в `%APPDATA%`) при обновлении, переустановке или удалении программы.
2. **Команда `/check`** — прочитать `AI_EDITOR_CHANGES.md` и показать необработанные правки из визуального редактора блоков (после выполнения и проверки всех правок очищать файл).
3. **Папки для карты файлов (`AI_MEMORY.md`)** — отслеживать ключевые файлы в `src/`, `server.ts`, `electron/`, `src-tauri/`, `android/`, `scripts/` и `.github/workflows/`.

---

## 3. Синхронизация версий и сборки «Дневника ДЗ»

1. **Файлы версии (держать синхронно):** `src/utils/storageMigration.ts`, `src/utils/changelogLogic.ts`, `android/app/build.gradle` (`versionCode` + `versionName`), `electron-builder.yml`, `electron/installer.nsi`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`.
2. **Команды проверки и пересборки:**
   - Автотесты: `timeout 60 npx --yes tsx --test src/utils/*.test.ts`
   - Сборка и типы: `compile_applet` + `lint_applet`
   - **Android APK (R8):** `timeout 360 bash scripts/build-apk.sh` (сохранять `-keep class ru.tm425.dnevnikdz.** { *; }` в `android/app/proguard-rules.pro` и `globIgnores` для `assets/aistudio/**` и `downloads/**` в `vite.config.ts`)
   - **Windows EXE (Electron, основной рабочий):** `timeout 420 bash scripts/build-exe.sh`
   - **Windows EXE (Rust/Tauri v2):** **НЕ запускать `cargo` / `cargo fetch` / `cargo xwin` внутри Linux gVisor** (зависает и откатывает контейнер). Собирать только через GitHub Actions (`.github/workflows/build-tauri-windows.yml`, `windows-latest`) или локально на ПК через `scripts/build-tauri-exe.sh`.
