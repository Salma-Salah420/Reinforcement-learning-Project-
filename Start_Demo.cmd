@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_ez.ps1" -SubmissionDemo %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
