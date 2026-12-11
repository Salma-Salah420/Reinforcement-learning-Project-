@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_ez.ps1" -Headless %*
set "result=%errorlevel%"
if "%~1"=="" (pause) else if not "%result%"=="0" pause
exit /b %result%
