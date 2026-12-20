@echo off
rem BoostHub: installs, repairs and updates with one double-click and asks nothing.
rem Started by Install.bat and by "Repair or update RLC BoostHub.bat" in the install folder; the arguments go on
rem to install.js (--dev, --root, --hub, --import, --reimport, --no-shortcuts, --no-start).
rem   1. find-hub.ps1 finds RL Career Hub and the display language (German Windows: German, else English),
rem   2. install.js runs with the hub's own runtime (ELECTRON_RUN_AS_NODE: no Node.js needed), waits until the hub
rem      is closed, installs and starts BoostHub (--relaunch),
rem   3. all went well: the window closes by itself after a countdown; on an error it stays open.
rem No labels or goto: works with LF line ends too (a GitHub "Download ZIP" of a checkout without CRLF).
setlocal EnableExtensions DisableDelayedExpansion
title RLC BoostHub
set "BH_HERE=%~dp0"
set "BH_ARGS=%*"
set "BH_LANG=en"
set "BH_HUB="
set "BH_PS="
set "BH_CP="
set "BH_ADMIN_FIXED="
set "BH_ADMIN_ALL="
rem UTF-8 for the folder names PowerShell hands back (umlauts, other alphabets); restored at the end
for /f "tokens=2 delims=:." %%C in ('chcp') do set "BH_CP=%%C"
chcp 65001 >nul
for /f "usebackq tokens=1* delims==" %%A in (`powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "& ([ScriptBlock]::Create([IO.File]::ReadAllText($env:BH_HERE + 'find-hub.ps1')))"`) do (
  if "%%A"=="LANG" set "BH_LANG=%%B"
  if "%%A"=="HUB" set "BH_HUB=%%B"
  if "%%A"=="OK" set "BH_PS=1"
  if "%%A"=="ADMIN" if "%%B"=="fixed" set "BH_ADMIN_FIXED=1"
  if "%%A"=="ADMIN" if "%%B"=="all" set "BH_ADMIN_ALL=1"
)
rem "Run as administrator" on RL Career Hub: an elevated start loses ELECTRON_RUN_AS_NODE, so the plain game would
rem open instead of the installer. find-hub.ps1 took the current user's flag off; one for all users needs an admin.
if defined BH_ADMIN_FIXED if not defined BH_ADMIN_ALL (
  if /i "%BH_LANG%"=="de" (echo RL Career Hub war auf "Als Administrator ausfuehren" gestellt: das ist jetzt aus, sonst startet die Installation nicht.) else (echo RL Career Hub was set to "Run as administrator": that is off now, or the installation could not start.)
)
if defined BH_HUB if defined BH_ADMIN_ALL (
  if defined BH_CP chcp %BH_CP% >nul
  echo.
  if /i "%BH_LANG%"=="de" (
    echo RL Career Hub ist fuer alle Benutzer auf "Als Administrator ausfuehren" gestellt.
    echo So kann die Installation nicht starten. So schaltest du es ab:
    echo   1. Rechtsklick auf das Symbol "RL Career Hub", dann "Eigenschaften".
    echo   2. Reiter "Kompatibilitaet", unten "Einstellungen fuer alle Benutzer aendern".
    echo   3. Den Haken bei "Programm als Administrator ausfuehren" wegnehmen, dann zweimal OK.
    echo Danach Install.bat noch einmal starten.
  ) else (
    echo RL Career Hub is set to "Run as administrator" for all users.
    echo The installation cannot start like that. To turn it off:
    echo   1. Right-click the "RL Career Hub" icon, then "Properties".
    echo   2. The "Compatibility" tab, at the bottom "Change settings for all users".
    echo   3. Untick "Run this program as an administrator", then OK twice.
    echo Then start Install.bat again.
  )
  echo.
  pause
  exit /b 1
)
rem no PowerShell: the usual folders
if not defined BH_PS for %%D in ("%LOCALAPPDATA%\Programs\RL Career Hub" "%LOCALAPPDATA%\Programs\rl-career-hub" "%ProgramFiles%\RL Career Hub") do if not defined BH_HUB if exist "%%~D\RL Career Hub.exe" set "BH_HUB=%%~D"
if defined BH_HUB if not exist "%BH_HUB%\RL Career Hub.exe" set "BH_HUB="

if not defined BH_HUB (
  if defined BH_CP chcp %BH_CP% >nul
  echo.
  if /i "%BH_LANG%"=="de" (
    echo RL Career Hub wurde auf diesem PC nicht gefunden.
    echo Installiere zuerst RL Career Hub: https://github.com/Elekid123/RLCareerHub-releases
    echo Danach Install.bat noch einmal starten.
    echo Liegt RL Career Hub in einem besonderen Ordner, gib ihn an:
    echo   Install.bat --hub "D:\Ordner\RL Career Hub"
  ) else (
    echo RL Career Hub was not found on this PC.
    echo Install RL Career Hub first: https://github.com/Elekid123/RLCareerHub-releases
    echo Then start Install.bat again.
    echo If RL Career Hub is in a special folder, name it:
    echo   Install.bat --hub "D:\Folder\RL Career Hub"
  )
  if not defined BH_PS if /i "%BH_LANG%"=="de" (echo PowerShell liess sich nicht starten, deshalb wurden nur die bekannten Ordner durchsucht.) else (echo PowerShell could not run, so only the usual folders were searched.)
  echo.
  pause
  exit /b 1
)

set "ELECTRON_RUN_AS_NODE=1"
set "BOOSTHUB_LANG=%BH_LANG%"
"%BH_HUB%\RL Career Hub.exe" "%BH_HERE%install.js" --relaunch %*
set "BH_RC=%errorlevel%"
set "ELECTRON_RUN_AS_NODE="
set "BOOSTHUB_LANG="
if defined BH_CP chcp %BH_CP% >nul

if "%BH_RC%"=="0" (
  echo.
  "%SystemRoot%\System32\timeout.exe" /t 15
  exit /b 0
)
echo.
if /i "%BH_LANG%"=="de" (echo Die Installation wurde nicht abgeschlossen: siehe Meldung oben.) else (echo The installation did not finish: see the message above.)
pause
exit /b %BH_RC%
