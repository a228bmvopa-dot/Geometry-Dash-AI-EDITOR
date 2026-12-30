Unicode true
RequestExecutionLevel user

!ifdef PLUGIN_DIR
  !addplugindir /x86-unicode "${PLUGIN_DIR}"
!endif

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "WinMessages.nsh"

!ifndef APP_NAME
  !define APP_NAME "Дневник ДЗ"
!endif
!ifndef APP_EXE_NAME
  !define APP_EXE_NAME "Dnevnik DZ.exe"
!endif
!ifndef APP_VERSION
  !define APP_VERSION "2.1.0"
!endif
!ifndef APP_PUBLISHER
  !define APP_PUBLISHER "Дневник ДЗ"
!endif
!ifndef APP_UNINST_KEY
  !define APP_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DnevnikDZ"
!endif
!ifndef PAYLOAD_ARCHIVE
  !define PAYLOAD_ARCHIVE "..\release-win\app-payload.7z"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "..\exe\DnevnikDZ-Setup.exe"
!endif
!ifndef ICON_FILE
  !define ICON_FILE "icon.ico"
!endif

Name "${APP_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\DnevnikDZ"
InstallDirRegKey HKCU "${APP_UNINST_KEY}" "InstallLocation"
BrandingText "${APP_NAME}"

SetCompress off

Var AlreadyInstalled
Var PrevInstDir
Var PrevVersion
Var InstallMode
Var ExistingDialog
Var ChkReinstall
Var ChkCleanInstall
Var BoldFont

!define MUI_ABORTWARNING
!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE_NAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить ${APP_NAME}"

!insertmacro MUI_PAGE_WELCOME
Page custom ExistingInstallPageCreate ExistingInstallPageLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Russian"

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=1049 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=1049 "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey /LANG=1049 "LegalCopyright" "Copyright © 2026 ${APP_PUBLISHER}"
VIAddVersionKey /LANG=1049 "FileDescription" "Установщик ${APP_NAME}"
VIAddVersionKey /LANG=1049 "FileVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=1049 "ProductVersion" "${APP_VERSION}"

!macro StopRunningAppMacro UN
Function ${UN}StopRunningApp
  DetailPrint "Закрытие запущенного приложения ${APP_NAME}..."
  ; Try graceful close first, then force-kill the entire process tree (handles tray process & AI child windows)
  nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /IM "${APP_EXE_NAME}"'
  Pop $0
  Pop $1
  Sleep 400
  nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXE_NAME}"'
  Pop $0
  Pop $1
  Sleep 500
FunctionEnd
!macroend

!insertmacro StopRunningAppMacro ""
!insertmacro StopRunningAppMacro "un."

!macro ClearAppCaches
  DetailPrint "Очистка кэша интерфейса..."
  RMDir /r "$APPDATA\dnevnik-dz\Cache"
  RMDir /r "$APPDATA\dnevnik-dz\Code Cache"
  RMDir /r "$APPDATA\dnevnik-dz\GPUCache"
  RMDir /r "$APPDATA\dnevnik-dz\Service Worker"
  RMDir /r "$APPDATA\Dnevnik DZ\Cache"
  RMDir /r "$APPDATA\Dnevnik DZ\Code Cache"
  RMDir /r "$APPDATA\Dnevnik DZ\GPUCache"
  RMDir /r "$APPDATA\Dnevnik DZ\Service Worker"
!macroend

!macro EnsureDirRemovedMacro UN
Function ${UN}EnsureDirRemoved
  Exch $R0 ; target directory
  Push $R1
  Push $R2

  ${If} $R0 == ""
    Goto done
  ${EndIf}

  retry_prompt:
    StrCpy $R1 0
    retry_loop:
      RMDir /r "$R0"
      ${IfNot} ${FileExists} "$R0\${APP_EXE_NAME}"
      ${AndIfNot} ${FileExists} "$R0\resources\app.asar"
        Goto done
      ${EndIf}

      IntOp $R1 $R1 + 1
      ${If} $R1 <= 5
        DetailPrint "Ожидание освобождения файлов (попытка $R1 из 5)..."
        nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXE_NAME}"'
        Pop $R2
        Pop $R2
        Sleep 600
        Goto retry_loop
      ${EndIf}

    MessageBox MB_ICONEXCLAMATION|MB_RETRYCANCEL "Не удалось удалить старые файлы «${APP_NAME}» в папке:$\r$\n$R0$\r$\n$\r$\nЗакройте приложение вручную (в области уведомлений рядом с часами или в Диспетчере задач) и нажмите «Повторить»." IDRETRY retry_prompt
    Abort

  done:
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd
!macroend

!insertmacro EnsureDirRemovedMacro ""
!insertmacro EnsureDirRemovedMacro "un."

Function EnsureAppFilesRemoved
  Push $R0
  Push $R1
  Push $R2
  StrCpy $R0 "$INSTDIR"

  retry_files_prompt:
    StrCpy $R1 0
    retry_files_loop:
      Delete "$R0\${APP_EXE_NAME}"
      RMDir /r "$R0\resources"
      RMDir /r "$R0\locales"
      ${IfNot} ${FileExists} "$R0\${APP_EXE_NAME}"
      ${AndIfNot} ${FileExists} "$R0\resources\app.asar"
        Goto files_done
      ${EndIf}

      IntOp $R1 $R1 + 1
      ${If} $R1 <= 5
        DetailPrint "Ожидание закрытия ${APP_NAME} (попытка $R1 из 5)..."
        nsExec::ExecToStack '"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXE_NAME}"'
        Pop $R2
        Pop $R2
        Sleep 600
        Goto retry_files_loop
      ${EndIf}

    MessageBox MB_ICONEXCLAMATION|MB_RETRYCANCEL "Не удалось заменить файлы «${APP_NAME}» в папке:$\r$\n$R0$\r$\n$\r$\nЗакройте приложение вручную (в трее рядом с часами или в Диспетчере задач) и нажмите «Повторить»." IDRETRY retry_files_prompt
    Abort

  files_done:
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd

Function .onInit
  StrCpy $AlreadyInstalled "0"
  StrCpy $PrevInstDir ""
  StrCpy $PrevVersion ""
  StrCpy $InstallMode "fresh"

  ReadRegStr $PrevInstDir HKCU "${APP_UNINST_KEY}" "InstallLocation"
  ReadRegStr $PrevVersion HKCU "${APP_UNINST_KEY}" "DisplayVersion"

  ${If} $PrevInstDir != ""
    ${If} ${FileExists} "$PrevInstDir\${APP_EXE_NAME}"
    ${OrIf} ${FileExists} "$PrevInstDir\Uninstall.exe"
      StrCpy $AlreadyInstalled "1"
    ${Else}
      StrCpy $PrevInstDir ""
      StrCpy $PrevVersion ""
    ${EndIf}
  ${EndIf}

  ${If} $AlreadyInstalled != "1"
    ${If} ${FileExists} "$LOCALAPPDATA\Programs\DnevnikDZ\${APP_EXE_NAME}"
      StrCpy $PrevInstDir "$LOCALAPPDATA\Programs\DnevnikDZ"
      StrCpy $AlreadyInstalled "1"
    ${EndIf}
  ${EndIf}

  ${If} $AlreadyInstalled == "1"
    StrCpy $INSTDIR "$PrevInstDir"
    StrCpy $InstallMode "reinstall"
  ${EndIf}
FunctionEnd

Function OnChkReinstallClick
  Pop $0
  ${NSD_SetState} $ChkReinstall ${BST_CHECKED}
  ${NSD_SetState} $ChkCleanInstall ${BST_UNCHECKED}
  StrCpy $InstallMode "reinstall"
FunctionEnd

Function OnChkCleanInstallClick
  Pop $0
  ${NSD_SetState} $ChkCleanInstall ${BST_CHECKED}
  ${NSD_SetState} $ChkReinstall ${BST_UNCHECKED}
  StrCpy $InstallMode "clean"
FunctionEnd

Function ExistingInstallPageCreate
  ${If} $AlreadyInstalled != "1"
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Приложение уже установлено" "Выберите способ установки ${APP_NAME}."

  nsDialogs::Create 1018
  Pop $ExistingDialog
  ${If} $ExistingDialog == error
    Abort
  ${EndIf}

  CreateFont $BoldFont "$(^Font)" 10 700

  ${If} $PrevVersion != ""
    ${NSD_CreateLabel} 0 0 100% 24u "На этом компьютере уже установлена версия $PrevVersion:$\r$\n$PrevInstDir"
  ${Else}
    ${NSD_CreateLabel} 0 0 100% 24u "На этом компьютере уже найдена установленная копия ${APP_NAME}:$\r$\n$PrevInstDir"
  ${EndIf}
  Pop $0

  ${NSD_CreateRadioButton} 0 34u 100% 14u "1. Обновить"
  Pop $ChkReinstall
  SendMessage $ChkReinstall ${WM_SETFONT} $BoldFont 0
  ${NSD_OnClick} $ChkReinstall OnChkReinstallClick

  ${NSD_CreateLabel} 16u 49u 94% 26u "Закроет «Дневник ДЗ», обновит файлы программы поверх текущей установки и очистит кэш интерфейса. Данные, настройки и сессии нейросетей сохранятся."
  Pop $0

  ${NSD_CreateRadioButton} 0 82u 100% 14u "2. Переустановить"
  Pop $ChkCleanInstall
  SendMessage $ChkCleanInstall ${WM_SETFONT} $BoldFont 0
  ${NSD_OnClick} $ChkCleanInstall OnChkCleanInstallClick

  ${NSD_CreateLabel} 16u 97u 94% 26u "Закроет «Дневник ДЗ», полностью удалит прошлую версию программы и установит новую. Данные и сессии нейросетей в %APPDATA% сохранятся."
  Pop $0

  ${If} $InstallMode == "clean"
    ${NSD_SetState} $ChkReinstall ${BST_UNCHECKED}
    ${NSD_SetState} $ChkCleanInstall ${BST_CHECKED}
  ${Else}
    ${NSD_SetState} $ChkReinstall ${BST_CHECKED}
    ${NSD_SetState} $ChkCleanInstall ${BST_UNCHECKED}
    StrCpy $InstallMode "reinstall"
  ${EndIf}

  nsDialogs::Show
FunctionEnd

Function ExistingInstallPageLeave
  ${NSD_GetState} $ChkReinstall $0
  ${NSD_GetState} $ChkCleanInstall $1

  ${If} $0 != ${BST_CHECKED}
  ${AndIf} $1 != ${BST_CHECKED}
    MessageBox MB_ICONINFORMATION|MB_OK "Выберите один из вариантов: «Обновить» или «Переустановить»."
    Abort
  ${EndIf}

  ${If} $1 == ${BST_CHECKED}
    StrCpy $InstallMode "clean"
  ${Else}
    StrCpy $InstallMode "reinstall"
  ${EndIf}
FunctionEnd

Section "Install" SecMain
  SectionIn RO

  ; Always close running Dnevnik DZ before modifying files (handles tray mode & child AI windows)
  Call StopRunningApp

  ${If} $InstallMode == "clean"
    DetailPrint "Полное удаление предыдущей версии..."
    Delete "$DESKTOP\${APP_NAME}.lnk"
    RMDir /r "$SMPROGRAMS\${APP_NAME}"

    ${If} $PrevInstDir != ""
      Push "$PrevInstDir"
      Call EnsureDirRemoved
    ${EndIf}

    DeleteRegKey HKCU "${APP_UNINST_KEY}"

    ${If} $INSTDIR != $PrevInstDir
      Call EnsureAppFilesRemoved
    ${EndIf}

    !insertmacro ClearAppCaches
  ${Else}
    DetailPrint "Очистка старых файлов приложения перед обновлением..."
    Call EnsureAppFilesRemoved
    !insertmacro ClearAppCaches
  ${EndIf}

  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=app-payload.7z "${PAYLOAD_ARCHIVE}"

  SetOutPath "$INSTDIR"
  DetailPrint "Распаковка файлов приложения..."
  Nsis7z::ExtractWithDetails "$PLUGINSDIR\app-payload.7z" "Распаковка: %s"
  Delete "$PLUGINSDIR\app-payload.7z"

  ; Write native uninstaller
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Start Menu shortcuts
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\Удалить ${APP_NAME}.lnk"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE_NAME}" "" "$INSTDIR\${APP_EXE_NAME}" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\Удалить ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\Uninstall.exe" 0

  ; Desktop shortcut
  Delete "$DESKTOP\${APP_NAME}.lnk"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE_NAME}" "" "$INSTDIR\${APP_EXE_NAME}" 0

  ; Windows Apps & Features registration (per-user, no admin needed)
  WriteRegStr HKCU "${APP_UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE_NAME},0"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  WriteRegDWORD HKCU "${APP_UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APP_UNINST_KEY}" "NoRepair" 1

  ; Refresh Windows shell icon cache
  System::Call 'Shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd

Section "Uninstall"
  ; Always close running Dnevnik DZ before deleting its files
  Call un.StopRunningApp

  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"

  Push "$INSTDIR"
  Call un.EnsureDirRemoved

  DeleteRegKey HKCU "${APP_UNINST_KEY}"
  System::Call 'Shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd
