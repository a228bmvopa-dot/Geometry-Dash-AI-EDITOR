@echo off
chcp 65001 >nul
setlocal EnableExtensions

cd /d "%~dp0"
title Dnevnik DZ - Сборка Rust (Tauri v2) EXE

if not exist "logs" mkdir "logs"
set "BUILD_LOG=%CD%\logs\rust-build-latest.log"
set "BUILD_ERR=0"
set "START_TS=%DATE% %TIME%"

> "%BUILD_LOG%" (
  echo ========================================================
  echo   Dnevnik DZ - Лог сборки Rust / Tauri v2
  echo   Начало: %START_TS%
  echo   Папка:  %CD%
  echo ========================================================
  echo.
)

echo ========================================================
echo   Dnevnik DZ - Автоматическая сборка Rust / Tauri v2
echo ========================================================
echo [i] Полный лог пишется в: logs\rust-build-latest.log
echo [i] По завершении лог АВТОМАТИЧЕСКИ скопируется в буфер обмена ^(Ctrl+V^).
echo.

REM --- Добавляем стандартный путь Rustup/Cargo в PATH текущей сессии ---
if exist "%USERPROFILE%\.cargo\bin" (
  set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
)

REM --- 1. Проверка Node.js ---
where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js не найден.>> "%BUILD_LOG%"
  echo [!] Node.js не найден.
  where winget >nul 2>nul
  if not errorlevel 1 (
    echo Устанавливаю Node.js LTS через winget...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements >> "%BUILD_LOG%" 2>&1
    if errorlevel 1 goto :fail_node
    if exist "%ProgramFiles%\nodejs" set "PATH=%ProgramFiles%\nodejs;%PATH%"
  ) else (
    goto :fail_node
  )
)

REM --- 2. Проверка Rust (cargo / rustup) ---
where cargo >nul 2>nul
if errorlevel 1 (
  echo [!] Rust ^(cargo^) не найден.>> "%BUILD_LOG%"
  echo [!] Rust ^(cargo^) не найден.
  where winget >nul 2>nul
  if not errorlevel 1 (
    echo Устанавливаю Rustup через winget...
    winget install -e --id Rustlang.Rustup --accept-package-agreements --accept-source-agreements >> "%BUILD_LOG%" 2>&1
    if errorlevel 1 goto :fail_rust
    if exist "%USERPROFILE%\.cargo\bin" set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
  ) else (
    goto :fail_rust
  )
)

where rustup >nul 2>nul
if not errorlevel 1 (
  rustup show active-toolchain >nul 2>nul
  if errorlevel 1 (
    echo Настраиваю Rust stable toolchain...
    rustup default stable >> "%BUILD_LOG%" 2>&1
    if errorlevel 1 goto :fail_rust
  )
)

REM --- 3. Проверка Visual Studio C++ Build Tools (линковщик MSVC) ---
set "HAS_MSVC=0"
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" (
  for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do (
    if not "%%i"=="" set "HAS_MSVC=1"
  )
)
where link.exe >nul 2>nul
if not errorlevel 1 set "HAS_MSVC=1"

if "%HAS_MSVC%"=="0" (
  echo [!] Не найдены Visual Studio C++ Build Tools.>> "%BUILD_LOG%"
  echo [!] Не найдены Visual Studio C++ Build Tools ^(нужны Rust для сборки .exe под Windows^).
  where winget >nul 2>nul
  if not errorlevel 1 (
    echo Пробую установить Build Tools ^(откроется окно с полосой прогресса, 5-15 мин, один раз; подтвердите UAC при запросе^)...
    winget install -e --id Microsoft.VisualStudio.2022.BuildTools --accept-package-agreements --accept-source-agreements --override "--passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended" >> "%BUILD_LOG%" 2>&1
    if errorlevel 1 goto :fail_msvc
  ) else (
    goto :fail_msvc
  )
)

REM --- Записываем версии инструментов в лог ---
echo --- ВЕРСИИ ИНСТРУМЕНТОВ --->> "%BUILD_LOG%"
node -v >> "%BUILD_LOG%" 2>&1
call npm -v >> "%BUILD_LOG%" 2>&1
rustc --version >> "%BUILD_LOG%" 2>&1
cargo --version >> "%BUILD_LOG%" 2>&1
echo HAS_MSVC=%HAS_MSVC%>> "%BUILD_LOG%"
echo.>> "%BUILD_LOG%"

REM --- Читаем актуальную версию из src/utils/storageMigration.ts ---
set "APP_VER=2.0.0"
for /f "usebackq tokens=*" %%v in (`node -e "const fs=require('fs');const s=fs.readFileSync('src/utils/storageMigration.ts','utf8');const m=s.match(/APP_VERSION\s*=\s*'([^']+)'/);console.log(m?m[1]:'2.0.0');"`) do (
  set "APP_VER=%%v"
)
echo [i] Версия сборки: v%APP_VER%
echo [i] Версия сборки: v%APP_VER%>> "%BUILD_LOG%"
echo.

REM --- 4. Установка зависимостей интерфейса ---
if not exist "node_modules\.bin\vite.cmd" (
  echo [1/5] Устанавливаю зависимости npm...
  echo === [1/5] npm install --legacy-peer-deps ===>> "%BUILD_LOG%"
  call npm install --legacy-peer-deps >> "%BUILD_LOG%" 2>&1
  if errorlevel 1 goto :fail_build
) else (
  echo [1/5] Зависимости node_modules уже установлены ^(быстрый режим^).
  echo === [1/5] node_modules cache hit ===>> "%BUILD_LOG%"
)

REM --- 5. Сборка чистого веб-бандла (dist-tauri) ---
echo [2/5] Собираю веб-интерфейс ^(Vite^)...
echo === [2/5] npm run build ===>> "%BUILD_LOG%"
call npm run build >> "%BUILD_LOG%" 2>&1
if errorlevel 1 goto :fail_build

echo [3/5] Готовлю облегчённую папку dist-tauri ^(без APK, EXE и старых вложений^)...
echo === [3/5] prepare dist-tauri ===>> "%BUILD_LOG%"
if exist "dist-tauri" rmdir /s /q "dist-tauri"
robocopy "dist" "dist-tauri" /E /XD "aistudio" "downloads" /XF "*.apk" "*.exe" /NFL /NDL /NJH /NJS /NC /NS /NP >> "%BUILD_LOG%" 2>&1
if errorlevel 8 goto :fail_build

REM --- 6. Автотесты Rust ---
echo [4/5] Запускаю встроенные тесты Rust...
echo === [4/5] cargo test --lib ===>> "%BUILD_LOG%"
cargo test --manifest-path "src-tauri\Cargo.toml" --lib >> "%BUILD_LOG%" 2>&1
if errorlevel 1 (
  echo.
  echo [!] Если выше ошибка про link.exe - откройте "Visual Studio Installer" -^> "Изменить" -^> отметьте "Разработка классических приложений на C++" и нажмите "Изменить".
  goto :fail_build
)

REM --- 7. Сборка релизного установщика Tauri v2 (.exe) ---
echo [5/5] Собираю Rust / Tauri v2 установщик ^(.exe^)... ^(повторная сборка обычно 1-3 мин, т.к. кэш Rust уже готов^)
echo === [5/5] tauri build --bundles nsis ===>> "%BUILD_LOG%"
call npx --yes @tauri-apps/cli@2 build --bundles nsis >> "%BUILD_LOG%" 2>&1
if errorlevel 1 goto :fail_build

REM --- 8. Копирование готового EXE в папку exe\ ---
if not exist "exe" mkdir "exe"
set "FOUND_EXE="
for /f "usebackq delims=" %%f in (`dir /b /a-d /o-d "src-tauri\target\release\bundle\nsis\*.exe" 2^>nul`) do (
  if not defined FOUND_EXE set "FOUND_EXE=src-tauri\target\release\bundle\nsis\%%f"
)
if not defined FOUND_EXE (
  echo [!] Не удалось найти готовый установщик в src-tauri\target\release\bundle\nsis\.>> "%BUILD_LOG%"
  echo [!] Не удалось найти готовый установщик в src-tauri\target\release\bundle\nsis\.
  goto :fail_build
)

set "OUT_EXE=exe\DnevnikDZ-Setup-v%APP_VER%-Rust.exe"
copy /y "%FOUND_EXE%" "%OUT_EXE%" >nul
if errorlevel 1 goto :fail_build

>> "%BUILD_LOG%" (
  echo.
  echo === ГОТОВО ^(EXIT 0^) ===
  echo Завершено: %DATE% %TIME%
  echo EXE: %CD%\%OUT_EXE%
  for %%A in ("%OUT_EXE%") do echo Размер байт: %%~zA
)

call :copy_log_to_clipboard

echo.
echo ========================================================
echo   ГОТОВО! Настоящий Rust / Tauri v2 установщик собран:
echo   %CD%\%OUT_EXE%
echo.
echo   ПОЛНЫЙ ЛОГ СБОРКИ сохранён в:
echo   %BUILD_LOG%
echo   и УЖЕ СКОПИРОВАН в буфер обмена — просто нажми Ctrl+V в чате!
echo ========================================================
echo.
explorer.exe /select,"%CD%\%OUT_EXE%"
pause
exit /b 0

:copy_log_to_clipboard
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=$env:BUILD_LOG; if(Test-Path -LiteralPath $p){ $t=Get-Content -LiteralPath $p -Raw -Encoding UTF8; if($t.Length -gt 60000){ $t='... [начало обрезано, полный файл: '+$p+'] ...'+[Environment]::NewLine+$t.Substring($t.Length-60000) }; Set-Clipboard -Value $t }" >nul 2>&1
exit /b 0

:fail_node
echo [ОШИБКА] Установи Node.js LTS с https://nodejs.org и снова запусти build-rust.bat.>> "%BUILD_LOG%"
echo.
echo [ОШИБКА] Установи Node.js LTS с https://nodejs.org и снова запусти build-rust.bat.
goto :finish_fail

:fail_rust
echo [ОШИБКА] Установи Rust с https://rustup.rs ^(rustup-init.exe^) и снова запусти build-rust.bat.>> "%BUILD_LOG%"
echo.
echo [ОШИБКА] Установи Rust с https://rustup.rs ^(rustup-init.exe^) и снова запусти build-rust.bat.
goto :finish_fail

:fail_msvc
echo [ОШИБКА] Установи Visual Studio Build Tools с галочкой "Разработка классических приложений на C++" и снова запусти build-rust.bat.>> "%BUILD_LOG%"
echo.
echo [ОШИБКА] Установи Visual Studio Build Tools с галочкой "Разработка классических приложений на C++" и снова запусти build-rust.bat.
goto :finish_fail

:fail_build
echo.
echo [ОШИБКА] Сборка завершилась с ошибкой. Последние строки лога:
echo --------------------------------------------------------
powershell -NoProfile -ExecutionPolicy Bypass -Command "if(Test-Path -LiteralPath $env:BUILD_LOG){ Get-Content -LiteralPath $env:BUILD_LOG -Tail 40 -Encoding UTF8 }"
echo --------------------------------------------------------
goto :finish_fail

:finish_fail
>> "%BUILD_LOG%" (
  echo.
  echo === ЗАВЕРШЕНО С ОШИБКОЙ ===
  echo Время: %DATE% %TIME%
)
call :copy_log_to_clipboard
echo.
echo [i] ПОЛНЫЙ ЛОГ сохранён в: %BUILD_LOG%
echo [i] И УЖЕ СКОПИРОВАН в буфер обмена — просто нажми Ctrl+V в чате!
echo.
explorer.exe /select,"%BUILD_LOG%"
pause
exit /b 1
