# AI_DIFF_LOG_ARCHIVE — Архив старых релизов

> Здесь хранятся старые записи журнала (`v1.8.1` и раньше), чтобы не перегружать основной `AI_DIFF_LOG.md` (в нём остаются только 3 последние версии).
> Читать этот файл только при необходимости разобраться со старой историей.

---

## v1.8.1 · 2026-12-24 · `PATCH`
**Суть:** исправлено редактирование блоков и магнитов (изоляция внутренних элементов от перетаскивания целого блока, ручка перетаскивания блока, порог сдвига 5 px, строгое отключение правки текста при выключенной кнопке «Текст», удаление пустых правок при возврате на место), добавлены стрелки «Назад» / «Вперёд» по эскизу пользователя (Ctrl+Z / Ctrl+Y), перенесены кнопки `−` / поле минут / `+` в первый блок «Дорога до учебного заведения» (второй блок оставлен нетронутым), усилено правило полного накопительного списка в `PROJECT_RULES.md`.

**Изменённые файлы:**
- `src/components/BlockEditWrapper.tsx` — снят внешний HTML5 `draggable` с обёртки блока; добавлена явная ручка `data-block-drag-handle="true"` на заголовок блока.
- `src/components/VisualEditorOverlay.tsx` — добавлены симметричные SVG-стрелки разворота `UndoUArrowIcon` / `RedoUArrowIcon` и горячие клавиши `Ctrl+Z` / `Ctrl+Y`; захвату целого блока через магнит теперь подчиняется только ручка или сам внешний контейнер (`editable.hasAttribute('data-page-block-id')`); правка текста ограничена строго включённым режимом `Текст`; добавлен порог `5 px` перед свободным сдвигом; сброс на `(0, 0)` (28 px с магнитом / 4 px без) удаляет пустую запись; рамка выделения синхронизируется после `Назад` / `Вперёд`.
- `src/utils/visualEditorLogic.ts` — `normalizeVisualElementTransform` отбрасывает пустые и совпадающие с исходным текстом `textOverride`.
- `src/App.tsx` — добавлен стек истории `Назад` / `Вперёд` (до 60 шагов для `visualLayoutByTab`, `sidebarLayout`, `layoutConfigByTab`, `customBlocks`); `handleUpdateVisualElementTransform` всегда нормализует правки и не пишет пустые изменения.
- `src/components/SettingsView.tsx` — в первый блок «Дорога до учебного заведения» рядом с «В пути:» перенесены `−`, редактируемое поле минут и `+`; второй блок не удалён.
- `src/utils/storageMigration.ts`, `src/utils/changelogLogic.ts`, `src/utils/changelogLogic.test.ts` — версия `1.8.1`, тестовый номер `1.8.2`.
- `PROJECT_RULES.md`, `AI_MEMORY.md` — усилено правило полного накопительного списка требований без сжатия; зафиксирована полная очередь из 12 отложенных задач.

**Проверка:** автотесты `122/122 pass`, `compile_applet` pass, `lint_applet` (`tsc --noEmit`) pass. Пересборка APK/EXE намеренно отложена до проверки редактора блоков и выполнения пунктов очереди установщика.

---

## v1.7.0 · 2026-12-23 · `MINOR`
**Суть:** прямое редактирование текста по второму клику, постоянная красная кнопка мягкого удаления с возвратом в списке «Скрытые», кнопка «Сохранить» под паролем журнала (серая при 0 правок), окно «Пожелания» с именованными карточками `K1, K2…` и комментарием под каждой, безопасное сохранение `AI_EDITOR_CHANGES.md` через сервер.

**Новые файлы:**
- `src/utils/editorSnapshotLogic.ts`
- `src/utils/editorSnapshotLogic.test.ts`
- `src/components/EditorWishesModal.tsx`

**Изменённые файлы и дельты:**
- `src/utils/visualEditorLogic.ts` — расширен `VisualElementTransform` полями `textOverride`, `originalText`, `hidden`, `elementLabel` и нормализация.
- `src/components/VisualEditorOverlay.tsx`
  ```diff
  + // 2nd click on selected editable text enters contentEditable (Backspace, plain-text paste, empty -> soft-hide)
  + if (elKey === selectedKeyRef.current && canInlineEditElement(editable)) { startInlineEdit(editable, elKey); return; }
  ```
  Добавлены красная кнопка `Удалить`, поповер `Скрытые (N)` с возвратом и кнопка `Сохранить` (видна только при `adminUnlocked`, серая/disabled при `0` правок).
- `src/components/BlockEditWrapper.tsx`
  ```diff
  - <EyeOff className="h-3 w-3" /><span>Скрыть</span>
  + <Trash2 className="h-3.5 w-3.5" /><span>Удалить</span>
  ```
- `server.ts` — добавлены `POST /api/editor-snapshot/auth` (SHA-256 `timingSafeEqual`, rate limit, Bearer-токен в памяти на 12 ч) и `POST /api/editor-snapshot` (валидация размера/списка, фиксированный путь `AI_EDITOR_CHANGES.md` с проверкой границы).
- `src/components/AdminChangelogSection.tsx` — запрос Bearer-токена при разблокировке и сброс при блокировке.
- `src/utils/changelogLogic.ts` — хелперы `setAdminApiToken`, `getAdminApiToken`, `requestAdminApiToken`; релиз `1.7.0`.
- `src/App.tsx` — подключение `EditorWishesModal`, `editorChangeCards`, `hiddenVisualElements`, `allHiddenBlocks` и обработчиков возврата.
- `src/utils/storageMigration.ts`, `src/utils/changelogLogic.test.ts`, `.env.example` — версия `1.7.0`, тестовый номер `1.7.1`, `ADMIN_PASSCODE_SHA256=""`.

**Проверка:** автотесты `119/119 pass`, `vite build` pass, `tsc --noEmit` pass, API-защита `401/403/400`, Playwright (`1440×900` и `390×844`): на главной и в окне «Пожелания» строго `["14px", "16px", "20px"]` и `["Plus Jakarta Sans"]`, прокрутки по горизонтали нет, ошибок/предупреждений консоли `0`, 2-й клик редактирует текст, `Удалить`/`Скрытые`/`Сохранить`/карточки `K1` проверены.

---

## v1.6.1 · 2026-12-23 · `PATCH`
**Суть:** строго 3 размера шрифта (`14 / 16 / 20 px`), удаление `Arial` из `system`-стека, вырезание поясняющих подзаголовков и описаний, ужесточение правила старта в `PROJECT_RULES.md`.

**Изменённые файлы и дельты:**
- `src/index.css`
  ```diff
  -  --text-xs: calc(0.75rem * var(--text-scale, 1));
  -  --text-sm: calc(0.875rem * var(--text-scale, 1));
  -  --text-base: calc(1rem * var(--text-scale, 1));
  -  --text-lg: calc(1.125rem * var(--text-scale, 1));
  -  --text-xl: calc(1.25rem * var(--text-scale, 1));
  -  --text-2xl: calc(1.5rem * var(--text-scale, 1));
  -  --text-3xl: calc(1.875rem * var(--text-scale, 1));
  +  --font-size-body: calc(0.875rem * var(--text-scale, 1));
  +  --font-size-subheading: calc(1rem * var(--text-scale, 1));
  +  --font-size-heading: calc(1.25rem * var(--text-scale, 1));
  +  --text-xs: var(--font-size-body); ... --text-3xl: var(--font-size-heading);
  ```
  ```diff
  -  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
  +  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  ```
  Плюс все произвольные классы `text-[9px]`..`text-[19px]` и `h1`–`h4` сведены строго к 3 размерам.
- `src/utils/fontConfig.ts` — удалён `Arial` из `system.cssFamily`.
- `src/App.tsx` — очищены поясняющие `subtitle` в `buildTabHeader` и `adminLab`; `<p>` выводится только при непустом `subtitle`.
- `src/components/DesignLabShowcaseView.tsx`, `DesignLabComparison.tsx`, `DesignLabAnimations.tsx` — вырезаны поясняющие абзацы под заголовками и карточками.
- `PROJECT_RULES.md` — убрано исключение из правила **`Приступай к работе #`**, зафиксирована шкала 14 / 16 / 20 px.
- `src/components/LiveLessonBanner.tsx` — заменено `sm:text-[15px]` на `sm:text-base` (убрана утечка четвёртого размера `15 px`).
- `src/utils/changelogLogic.ts`, `src/utils/storageMigration.ts`, `src/utils/changelogLogic.test.ts` — версия поднята до `1.6.1`, тестовый номер сдвинут на `1.6.2`.

**Проверка:** автотесты `117/117 pass`, `vite build` pass, `tsc --noEmit` pass, Playwright (`1440×900` и `390×844`): на главной и в «Тестовом окне» строго `["14px", "16px", "20px"]` и `["Plus Jakarta Sans"]`, прокрутки по горизонтали нет, ошибок/предупреждений консоли `0`.

---

## v1.6.0 · 2026-12-22 · `MINOR`
**Суть:** скрытая вкладка «Тестовое окно» (по паролю журнала), живое сравнение «Антислоп vs Без инструкций», шаблон новой вкладки, сводка правил, песочница анимаций.

**Новые файлы:**
- `src/components/DesignLabShowcaseView.tsx`
- `src/components/DesignLabComparison.tsx`
- `src/components/DesignLabAnimations.tsx`

**Изменённые файлы и зафиксированные дельты:**
- `src/App.tsx` — подключение `DesignLabShowcaseView`, обработка `ADMIN_UNLOCK_EVENT` и `OPEN_ADMIN_LAB_EVENT`, сохранение высоты полосы пар при открытом «Тестовом окне».
  ```diff
  -  }, [activeTab, activeLectureId, openLectureTabs.length]);
  +  }, [activeTab, activeLectureId, openLectureTabs.length, adminLabOpen]);
     const ARROW_COLLAPSED_SLOT_PX = 36;
  -  const effectiveLiveBannerSpacer = isPageScrollable
  -    ? 0
  -    : liveBannerCollapsed
  -      ? ARROW_COLLAPSED_SLOT_PX
  -      : liveBannerSlotHeight;
  +  const effectiveLiveBannerSpacer =
  +    !adminLabOpen && isPageScrollable
  +      ? 0
  +      : liveBannerCollapsed
  +        ? ARROW_COLLAPSED_SLOT_PX
  +        : liveBannerSlotHeight;
  ```
  *Причина:* на прокручиваемых вкладках `LiveLessonBanner` перекрывал вводную карточку «Тестового окна».
- `src/components/DesignLabShowcaseView.tsx` — снят лишний `pt-7`, мобильная обёртка заголовка перестроена на полную ширину над кнопкой «Назад к настройкам».
  ```diff
  -      className="mx-auto w-full max-w-[1280px] space-y-3 pt-7"
  +      className="mx-auto w-full max-w-[1280px] space-y-3"
  ```
  ```diff
  -      <div className="flex-1 min-w-0">
  +      <div className="w-full min-w-0 sm:w-auto sm:flex-1">
  ```
- `src/components/DesignLabComparison.tsx` — кнопка «Добавить экзамен» / «Запустить цикл» теперь добавляет новый предмет из `EXTRA_EXAMS` вместо сброса; добавлена кнопка «Сбросить».
  ```diff
  -  onClick={() => { setShowEmpty(false); setFilter('all'); setExams(INITIAL_EXAMS); }}
  +  onClick={addDemoExam}
  ```
- `src/components/Sidebar.tsx` — пункт «Тестовое окно» (`nav-tab-admin-lab`) показывается только при `adminLabUnlocked`; в проверке активности обычных вкладок добавлено `&& !isAdminLabOpen`.
  *Причина:* одновременно подсвечивались и «Настройки», и «Тестовое окно».
- `src/components/AdminChangelogSection.tsx` — привязка к `isAdminSessionUnlocked()` / `setAdminSessionUnlocked()`, кнопка «Тестовое окно» (`admin-changelog-open-lab-btn`).
- `src/utils/changelogLogic.ts` — экспорт `SESSION_KEY_ADMIN_UNLOCKED`, `ADMIN_UNLOCK_EVENT`, `OPEN_ADMIN_LAB_EVENT`, хелперов сессии; добавлен релиз `1.6.0`.
- `src/utils/storageMigration.ts` — обновление `APP_VERSION` / `APP_NUMERIC_VERSION` до `'1.6.0'`, добавлена строка в `APP_CHANGELOG`.
- `src/utils/changelogLogic.test.ts` — обновлён тестовый номер версии с `'1.5.12'` на `'1.6.1'`.

**Проверка:** автотесты `117/117 pass`, `vite build` pass, `tsc --noEmit` pass, Playwright `390×844` и `1440×900` — `0` ошибок/предупреждений консоли.

---

## v1.5.11 · 2026-12-22 · `PATCH`
> Исторические строки до включения `AI_DIFF_LOG.md` восстановлены по `src/utils/changelogLogic.ts` и проверенному состоянию файлов (полный git-diff предыдущих ходов недоступен).

**Файлы:**
- `src/components/FooterSocialIcons.tsx` — добавлен `pointer capture` и обработка касаний/удержания для Discord и Telegram; короткий клик отделён от перетягивания.
- `src/components/LiveLessonBanner.tsx` — удалена непрозрачная чёрная подложка за раскрытой панелью «Сегодня пар по расписанию нет».
- `src/components/AiProviderIcon.tsx` — уникальные SVG-ID градиентов для звезды Gemini через `useId()`.
- `vite.config.ts` — добавлено `build: { assetsInlineLimit: 16384 }` для встраивания `chatgpt.png` и `claude.png` в сборку.

**Проверка:** автотесты `117/117 pass`, `vite build` pass, `tsc --noEmit` pass, Playwright `0` ошибок.

---

## v1.5.10 · 2026-12-22 · `PATCH`
> Историческая запись из `src/utils/changelogLogic.ts` (до включения журнала дельт).

**Суть:** магнитное притяжение иконок Discord и Telegram к курсору и упругий возврат с отскоком (`src/utils/magneticLogic.ts`, `src/components/FooterSocialIcons.tsx`).

---

## v1.5.9 · 2026-12-22 · `PATCH`
> Историческая запись из `src/utils/changelogLogic.ts` (до включения журнала дельт).

**Суть:** расширена нижняя карточка версии и прав; добавлены интерактивные иконки Discord (чистая белая часть) и Telegram.

---

## v1.8.0 · 2026-12-23 · `MINOR`
**Суть:** перенос «Журнала изменений» в «Тестовое окно» (в «Настройках» оставлена компактная карточка пароля), сокращение «Тестового окна» до 3 вкладок (`Правила оформления`, `Анимации и функции`, `Журнал изменений`), удаление упоминаний «антислоп» в `PROJECT_RULES.md`, переработка интерфейса редактора блоков без рамок/теней/размытия, раздельные кнопки `Линейка` / `Магнит` / `Текст`, меню `Блоки` (`Удалённые` / `Создать`) с новыми авто-растущими блоками и упругий магнит с отрывом и обменом слотов.

**Новые файлы:**
- `src/components/CustomBlockCard.tsx`

**Удалённые файлы:**
- `src/components/DesignLabComparison.tsx`

**Изменённые файлы и дельты:**
- `src/components/DesignLabShowcaseView.tsx` — оставлены 3 вкладки (`rules` по умолчанию, `animations`, `changelog` с `<AdminChangelogSection embedded />`); удалены `compare`, `template` и карточка с упоминанием антислопа.
- `src/components/AdminChangelogSection.tsx`, `src/components/SettingsView.tsx` — режимы `compactAuthOnly` (компактная карточка пароля в «Настройках») и `embedded` (встроенный журнал без замка).
- `src/components/BlockEditWrapper.tsx` — переработан без рамок, пунктиров и теней (`12 px`, `14/16/20px`, постоянная красная `Удалить`, `data-page-block-id`).
- `src/components/VisualEditorOverlay.tsx` — раздельные `Линейка`, `Магнит`, `Текст` (1-й клик сразу правит и блокирует drag/resize), меню `Блоки` (`Удалённые` / `Создать`), убрана кнопка `Вкладки и меню`, упругий магнит с отрывом и обменом слотов (`computeMagneticSlotPull` + `buildElasticReboundKeyframes`), убраны рамки/тени/blur/`10-11px`/`font-mono` в палитре и нижней панели.
- `src/utils/magneticLogic.ts`, `src/utils/magneticLogic.test.ts` — добавлена `computeMagneticSlotPull` и 3 теста.
- `src/utils/editorSnapshotLogic.ts` — добавлены `CustomPageBlock`, `create: 'Создан'` и секция пользовательских блоков в `buildEditorChangeCards`.
- `src/App.tsx` — хранение `customBlocks` в `localStorage`, рендер `CustomBlockCard`, `handleSwapSidebarNav`, `handleSwapSidebarSummary`, `handleSwapPageBlocks` (обмен по индексам), подключение новых пропсов к `VisualEditorOverlay`.
- `PROJECT_RULES.md` — убрано слово «антислоп» (правила чистоты сохранены).
- `src/utils/changelogLogic.ts`, `src/utils/storageMigration.ts`, `src/utils/changelogLogic.test.ts` — версия `1.8.0`, тестовый номер `1.8.1`.

- `server.ts` — убран хардкод `SERVER_APP_VERSION = '1.4'`; версия, дата и последние записи журнала читаются напрямую из `src/utils/storageMigration.ts` (имя скачиваемого APK автоматически стало `dnevnik-dz-v1.8.0.apk`).
- `electron-builder.yml`, `electron/installer.nsi`, `android/app/build.gradle` — синхронизирована версия `1.8.0` (`versionCode 8`).
- `scripts/build-exe.sh` — исправлена сборка `APP_NUMERIC_VER` (раньше добавлялся `.0` к `X.Y.Z`, что ломало проверку и откатывало версию к `1.4.0`).
- `android/gradle.properties`, `scripts/build-apk.sh` — устранено зависание Gradle в `mergeExtDexRelease` под gVisor (8 виртуальных ядер, 4 ГБ ОЗУ): `org.gradle.workers.max=1`, `org.gradle.parallel=false`, `-XX:+UseG1GC`, `android.dexOptions.incremental=false`, `-x lintVitalRelease -x lintVitalAnalyzeRelease`; из APK исключён каталог вложений `assets/aistudio` (размер снижен с `20 МБ` до `1.8 МБ`); `head` заменён на `sed -n` (убран выход `141` SIGPIPE при `pipefail`).
- `scripts/build-exe.sh` — устранено зависание `7zz` под gVisor (`-mx=5 -mmt=on` → `-mx=1 -mmt=1`), добавлены `timeout`-ограничения на `electron-builder`, `7zz` и `makensis`, `head -n 1` заменён на `sed -n '1p'`.
- `AI_MEMORY.md` — добавлена обязательная проверка синхронизации версий `server.ts`, APK и EXE и рабочие параметры сборки под gVisor.

**Проверка:** автотесты `122/122 pass`, `vite build` pass, `tsc --noEmit` pass, Playwright (`1440×900` и `390×844`): строго `["14px", "16px", "20px"]` и `["Plus Jakarta Sans"]`, прокрутки по горизонтали нет, ошибок/предупреждений консоли `0`; проверены компактная карточка пароля в «Настройках», 3 вкладки «Тестового окна», кнопки редактора (`Линейка`, `Магнит`, `Текст`, `Блоки`), создание/рост/удаление/возврат своего блока, 1-й клик правки в режиме `Текст`, магнитный обмен `today` ↔ `todayTasks` и возврат домой при сбросе мимо слота.
- **Android APK (`v1.8.0`, `versionCode 8`):** `апк/dnevnik-dz.apk` и `public/downloads/dnevnik-dz.apk` — **`1.8M`**, собран за **`2m 2s`**, без `assets/aistudio`, подпись проверена `apksigner`, SHA-256 `70890aeda1403fea6266536a77d4a2d67a82fb733228d1fce6f96f77a21f5e2c`.
- **Windows EXE (`v1.8.0`):** `exe/DnevnikDZ-Setup-v1.8.0.exe` — **`129M`** (`134 515 129` байт), собран за **`1m 9s`**, SHA-256 `8873b1a5d9c3bfbb658f3f1a1c2f1ba19b42f2a039c8e889973b087908d4e96a`.
