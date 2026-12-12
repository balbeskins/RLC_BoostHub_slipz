@echo off
rem RLC BoostHub: install with one double-click. Finds RL Career Hub by itself, waits until it is closed, installs
rem everything, starts BoostHub and closes after a short countdown. It stays open only when something went wrong.
rem Arguments go on to installer\install.js: --dev, --root, --hub, --import, --reimport, --no-shortcuts, --no-start.
rem No labels or goto: works with LF line ends too.
setlocal EnableExtensions DisableDelayedExpansion
set "BH_FILES=1"
if not exist "%~dp0installer\run.cmd" set "BH_FILES="
if not exist "%~dp0installer\install.js" set "BH_FILES="
if not exist "%~dp0installer\find-hub.ps1" set "BH_FILES="
if not exist "%~dp0core\boot\main.js" set "BH_FILES="
rem all there: run.cmd takes over (a batch file started without "call" does not come back here)
if defined BH_FILES "%~dp0installer\run.cmd" %*

rem files are missing: most likely Install.bat was started from inside the ZIP file (a ZIP viewer unpacks only it)
title RLC BoostHub
set "BH_LANG=en"
for /f %%L in ('powershell.exe -NoProfile -NonInteractive -Command "(Get-UICulture).TwoLetterISOLanguageName" 2^>nul') do set "BH_LANG=%%L"
set "BH_ZIP="
echo "%~dp0" | findstr /i /c:".zip" /c:"Temp1_" /c:"7zO" /c:"Rar$EX" >nul && set "BH_ZIP=1"
echo.
if /i "%BH_LANG%"=="de" (
  if defined BH_ZIP echo Install.bat wurde direkt in der ZIP-Datei gestartet.
  if not defined BH_ZIP echo Neben Install.bat fehlen die Ordner "installer" und "core".
  echo Bitte zuerst die ganze ZIP-Datei entpacken:
  echo   Rechtsklick auf die ZIP-Datei, "Alle extrahieren...", dann im entpackten Ordner Install.bat doppelklicken.
) else (
  if defined BH_ZIP echo Install.bat was started from inside the ZIP file.
  if not defined BH_ZIP echo The folders "installer" and "core" next to Install.bat are missing.
  echo Please unpack the whole ZIP file first:
  echo   right-click the ZIP file, "Extract All...", then double-click Install.bat in the extracted folder.
)
echo.
pause
exit /b 1
