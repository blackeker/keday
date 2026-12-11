Unicode true
!include "MUI2.nsh"

!define APP_NAME "SoraMate"
!define APP_VERSION "4.1.0"
!define APP_PUBLISHER "SoraMate Studio"
!define APP_EXE "SoraMate.exe"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "SoraMateSetup.exe"
InstallDir "$LOCALAPPDATA\${APP_NAME}"
InstallDirRegKey HKCU "Software\${APP_NAME}" "Install_Dir"

RequestExecutionLevel user
SetCompressor /SOLID lzma

# Icon & Branding
!define MUI_ICON "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_LANGDLL_ALLLANGUAGES

# Installer Pages
!define MUI_WELCOMEPAGE_TITLE "$(WELCOME_TITLE)"
!define MUI_WELCOMEPAGE_TEXT "$(WELCOME_TEXT)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "LICENSE"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "$(FINISH_TITLE)"
!define MUI_FINISHPAGE_TEXT "$(FINISH_TEXT)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "$(FINISH_RUN)"
!insertmacro MUI_PAGE_FINISH

# Uninstaller Pages
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

# Languages (must be inserted BEFORE LangString definitions!)
!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "English"

# Localized Installer Strings (Turkish & English)
LangString WELCOME_TITLE ${LANG_TURKISH} "SoraMate v${APP_VERSION} Kurulumuna HoÅŸ Geldiniz"
LangString WELCOME_TITLE ${LANG_ENGLISH} "Welcome to SoraMate v${APP_VERSION} Setup"

LangString WELCOME_TEXT ${LANG_TURKISH} "Bu sihirbaz, 3D etkileÅŸimli masaÃ¼stÃ¼ arkadaÅŸÄ±nÄ±z SoraMate'i bilgisayarÄ±nÄ±za kuracaktÄ±r.$\r$\n$\r$\nâ€¢ 148 adet 3D VRM karakter, CanlÄ± 3D Ã–nizleme ve 20 Idle Animasyonu$\r$\nâ€¢ Ecchi / FlÃ¶rtÃ¶z Anime Modu, Pomodoro, CanlÄ± Hava ve 80 K.O. Arena$\r$\nâ€¢ Mevcut verileriniz ilk aÃ§Ä±lÄ±ÅŸta otomatik ve kayÄ±psÄ±z aktarÄ±lÄ±r.$\r$\n$\r$\nDevam etmek iÃ§in Ä°leri'ye tÄ±klayÄ±n."
LangString WELCOME_TEXT ${LANG_ENGLISH} "This wizard will install SoraMate, your interactive 3D desktop companion.$\r$\n$\r$\nâ€¢ 148 3D VRM companions, Live 3D Preview & 20 Idle Animations$\r$\nâ€¢ Ecchi / Flirty Anime Mode, Pomodoro, Live Weather & 80 K.O. Arena$\r$\nâ€¢ Any existing progress is migrated automatically on first launch.$\r$\n$\r$\nClick Next to continue."

LangString FINISH_TITLE ${LANG_TURKISH} "SoraMate Kurulumu TamamlandÄ±"
LangString FINISH_TITLE ${LANG_ENGLISH} "SoraMate Setup Complete"

LangString FINISH_TEXT ${LANG_TURKISH} "SoraMate baÅŸarÄ±yla bilgisayarÄ±nÄ±za kuruldu.$\r$\n$\r$\nHÄ±zlÄ± KÄ±sayollar:$\r$\nâ€¢ Ctrl+Alt+H : Karakteri Gizle / GÃ¶ster$\r$\nâ€¢ Ctrl+Alt+P : Pomodoro BaÅŸlat / Duraklat$\r$\nâ€¢ Ctrl+Alt+T : TÄ±klama GeÃ§irgenliÄŸi"
LangString FINISH_TEXT ${LANG_ENGLISH} "SoraMate has been successfully installed on your computer.$\r$\n$\r$\nQuick Hotkeys:$\r$\nâ€¢ Ctrl+Alt+H : Hide / Show Companion$\r$\nâ€¢ Ctrl+Alt+P : Start / Pause Pomodoro$\r$\nâ€¢ Ctrl+Alt+T : Toggle Click-Through"

LangString FINISH_RUN ${LANG_TURKISH} "SoraMate'i ÅŸimdi baÅŸlat"
LangString FINISH_RUN ${LANG_ENGLISH} "Launch SoraMate now"

LangString UNINST_NAME ${LANG_TURKISH} "SoraMate'i KaldÄ±r"
LangString UNINST_NAME ${LANG_ENGLISH} "Uninstall SoraMate"

Function .onInit
  !insertmacro MUI_LANGDLL_DISPLAY
  # Close any running instance cleanly before overwriting binary
  nsExec::ExecToLog 'taskkill /F /IM "${APP_EXE}" /T'
  nsExec::ExecToLog 'taskkill /F /IM "Keday.exe" /T'
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"

  File "${APP_EXE}"
  File "WebView2Loader.dll"

  SetOutPath "$INSTDIR\assets"
  File /r "assets\*.*"

  # Registry & Add/Remove Programs
  WriteRegStr HKCU "Software\${APP_NAME}" "Install_Dir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayIcon" "$INSTDIR\assets\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayVersion" "${APP_VERSION}"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "NoRepair" 1

  WriteUninstaller "$INSTDIR\uninstall.exe"

  # Start Menu & Desktop Shortcuts
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\assets\icon.ico"
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\$(UNINST_NAME).lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\assets\icon.ico"
  CreateShortcut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\assets\icon.ico"
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog 'taskkill /F /IM "${APP_EXE}" /T'

  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\stage_debug.log"
  Delete "$INSTDIR\uninstall.exe"

  RMDir /r "$INSTDIR\assets"
  RMDir /r "$INSTDIR\WebView2"
  RMDir /r "$INSTDIR\WebView2Stage"
  RMDir "$INSTDIR"

  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
  DeleteRegKey HKCU "Software\${APP_NAME}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_NAME}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Keday"
SectionEnd
