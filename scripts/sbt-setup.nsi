; S.B.T per-user Windows installer (NSIS 3.x / MUI2)
; Built by scripts\build-release.ps1 with:
;   /DVERSION=x.y.z /DPAYLOAD=<staged-sbt-low-end-win64-dir> /DICON=<icon.ico> /DOUTFILE=<S.B.T-Setup.exe>
;
; S.B.T is an independent GPL-3.0-or-later fork of Vodka (see CREDITS.md in
; the payload). It is not an official product of any government, game
; developer or publisher, and it is not endorsed by Vodka or larp.
; Installs into %LOCALAPPDATA%\S.B.T (no admin / UAC required) so the
; built-in self-updater can update the launcher and core in place. The
; payload still carries the legacy executable names so the pre-rename
; in-launcher updater accepts this release; a manual install renames them to
; sbt.exe / SBT-Launcher.exe below, and the launcher migrates itself after an
; in-launcher update. No game files are included, and
; neither install nor uninstall deletes or modifies game files.

Unicode True

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

!ifndef VERSION
  !error "VERSION must be defined (/DVERSION=x.y.z)"
!endif
!ifndef PAYLOAD
  !error "PAYLOAD must be defined (/DPAYLOAD=path)"
!endif
!ifndef ICON
  !error "ICON must be defined (/DICON=path)"
!endif
!ifndef OUTFILE
  !error "OUTFILE must be defined (/DOUTFILE=path)"
!endif

!define APP_NAME "S.B.T"
!define PUBLISHER "S.B.T project"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
!define APP_KEY "Software\${APP_NAME}"

Name "${APP_NAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\${APP_NAME}"
InstallDirRegKey HKCU "${APP_KEY}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUnInstDetails show

; Modern UI configuration
!define MUI_ABORTWARNING
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!define MUI_WELCOMEPAGE_TITLE "Install ${APP_NAME} ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "This wizard installs ${APP_NAME} and its launcher into your user folder (no administrator rights needed).$\r$\n$\r$\n${APP_NAME} is an independent community fork distributed under GPL-3.0-or-later; it includes no game files and does not modify your game files.$\r$\n$\r$\nAfter installation, launch ${APP_NAME} from your Desktop or Start Menu shortcut to set up your files and start playing."
!define MUI_FINISHPAGE_RUN "$INSTDIR\SBT-Launcher.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${APP_NAME}"
!define MUI_FINISHPAGE_NOAUTOCLOSE

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "English"

; The in-launcher updater downloads this installer, verifies its SHA-256,
; then runs it with /S /SBTEXTRACT=1 /D=<staging> to extract only the payload.
; Extract-only mode must not write registry entries, shortcuts or an
; uninstaller; the launcher journal applies allowlisted files itself.
Var ExtractOnly

Function .onInit
  StrCpy $ExtractOnly "0"
  ${GetOptions} $CMDLINE "/SBTEXTRACT=" $0
  ${If} $0 == "1"
    StrCpy $ExtractOnly "1"
    SetSilent silent
  ${EndIf}
FunctionEnd

Section "Install" SecInstall
  SetOutPath "$INSTDIR"

  ; Copy only the release payload; never delete user-downloaded runtimes
  ; (dlss, fsr, streamline, D3D12, xess, mfg, mods, bindings.ini), settings,
  ; saves or game files on upgrade.
  File /r "${PAYLOAD}\*.*"

  ${If} $ExtractOnly == "1"
    Return
  ${EndIf}

  ; Manual install: move the transitional payload names to the S.B.T names.
  ; If a copy is running the rename fails and the launcher migrates itself
  ; on its next start instead.
  Delete "$INSTDIR\sbt.exe"
  Rename "$INSTDIR\vodka.exe" "$INSTDIR\sbt.exe"
  Delete "$INSTDIR\SBT-Launcher.exe"
  Rename "$INSTDIR\vodka-launcher.exe" "$INSTDIR\SBT-Launcher.exe"
  Delete "$INSTDIR\VODKA-VIDEO-AUDIT.md"

  ; Save install dir for future upgrades
  WriteRegStr HKCU "${APP_KEY}" "InstallDir" "$INSTDIR"

  ; Write uninstaller and HKCU Add/Remove Programs metadata
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; Size of the files this installer ships, in KB. Measuring $INSTDIR instead
  ; would walk every runtime, mod and cache the user keeps there, which takes
  ; minutes on an upgrade and delays the shortcuts and registry entries below.
  SectionGetSize ${SecInstall} $0

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\SBT-Launcher.exe,0"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "EstimatedSize" $0

  ; Start Menu and Desktop shortcuts (WorkingDirectory = $INSTDIR)
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\SBT-Launcher.exe" "" "$INSTDIR\SBT-Launcher.exe" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\SBT-Launcher.exe" "" "$INSTDIR\SBT-Launcher.exe" 0
SectionEnd

Section "Uninstall"
  ; Remove shortcuts
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"

  ; Remove only files/folders installed by S.B.T (the generated list from
  ; the release payload). RMDir without /r keeps any folder that still
  ; holds user files, runtimes, saves or game files.
  !include "${UNINSTALL_FILES}"
  ; Both the S.B.T names and any pre-rename leftovers.
  Delete "$INSTDIR\sbt.exe"
  Delete "$INSTDIR\SBT-Launcher.exe"
  Delete "$INSTDIR\SBT-Launcher.exe.old"
  Delete "$INSTDIR\vodka.exe"
  Delete "$INSTDIR\vodka-launcher.exe"
  Delete "$INSTDIR\vodka-launcher.exe.old"
  Delete "$INSTDIR\.sbt-install.lock"
  Delete "$INSTDIR\.vodka-install.lock"
  Delete "$INSTDIR\sbt-portable.txt"
  Delete "$INSTDIR\vodka-portable.txt"
  Delete "$INSTDIR\VODKA-VIDEO-AUDIT.md"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR\shader-replace"
  RMDir "$INSTDIR\scripts"
  RMDir "$INSTDIR\linux"
  RMDir "$INSTDIR\licenses"
  RMDir "$INSTDIR"

  ; Clean registry entries
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "${APP_KEY}"
SectionEnd
