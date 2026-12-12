@echo off
rem Builds BoostHub's BakkesMod plugin (bakkesmod\ -> RLCareerCore.dll), runs its self test and copies the
rem DLL to core\plugins\car-presets\bakkesmod\, where the core installs it from.
rem
rem Needs: Visual Studio 2022 (or Build Tools) with "Desktop development with C++", CMake (or the one in Visual
rem Studio), and BakkesMod installed (its SDK is in %APPDATA%\bakkesmod\bakkesmod\bakkesmodsdk).
rem   scripts\build-bakkesmod.cmd            build Release
rem   scripts\build-bakkesmod.cmd clean      build from scratch
setlocal EnableExtensions
set "ROOT=%~dp0.."
set "SRC=%ROOT%\bakkesmod"
set "OUT=%SRC%\build"
set "DEST=%ROOT%\core\plugins\car-presets\bakkesmod"

if /i "%~1"=="clean" if exist "%OUT%" rmdir /s /q "%OUT%"

rem ---- Visual Studio
set "VSDIR="
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" (
  for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSDIR=%%i"
)
if not defined VSDIR if exist "%ProgramFiles%\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" set "VSDIR=%ProgramFiles%\Microsoft Visual Studio\2022\Community"
if not defined VSDIR (
  echo Visual Studio with C++ was not found. Install "Desktop development with C++".
  exit /b 1
)
set "PATH=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer;%PATH%"
call "%VSDIR%\VC\Auxiliary\Build\vcvars64.bat" >nul || (echo vcvars64.bat failed & exit /b 1)

rem ---- CMake and Ninja (Visual Studio brings both)
set "CMAKE=cmake"
where cmake >nul 2>nul || set "CMAKE=%ProgramFiles%\CMake\bin\cmake.exe"
if not exist "%CMAKE%" if not "%CMAKE%"=="cmake" set "CMAKE=%VSDIR%\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe"
set "GEN=NMake Makefiles"
where ninja >nul 2>nul && set "GEN=Ninja"
if "%GEN%"=="NMake Makefiles" if exist "%VSDIR%\Common7\IDE\CommonExtensions\Microsoft\CMake\Ninja\ninja.exe" (
  set "PATH=%VSDIR%\Common7\IDE\CommonExtensions\Microsoft\CMake\Ninja;%PATH%"
  set "GEN=Ninja"
)

echo Building RLCareerCore.dll (%GEN%) ...
"%CMAKE%" -S "%SRC%" -B "%OUT%" -G "%GEN%" -DCMAKE_BUILD_TYPE=Release || exit /b 1
"%CMAKE%" --build "%OUT%" --config Release || exit /b 1

echo Self test ...
"%OUT%\rlcc_selftest.exe" || (echo The self test failed: the DLL is not copied. & exit /b 1)

if not exist "%DEST%" mkdir "%DEST%"
copy /y "%OUT%\RLCareerCore.dll" "%DEST%\RLCareerCore.dll" >nul || exit /b 1
echo Done: %DEST%\RLCareerCore.dll
exit /b 0
