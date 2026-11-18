@echo off
setlocal
cd /d "%~dp0"
title Galaa Square Digital Twin

set "GALAA_NODE="
for /f "delims=" %%N in ('where node.exe 2^>nul') do if not defined GALAA_NODE set "GALAA_NODE=%%N"
if not defined GALAA_NODE if exist "%ProgramFiles%\nodejs\node.exe" set "GALAA_NODE=%ProgramFiles%\nodejs\node.exe"
if not defined GALAA_NODE for /d %%D in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime.*") do if exist "%%D\dependencies\node\bin\node.exe" set "GALAA_NODE=%%D\dependencies\node\bin\node.exe"

if not defined GALAA_NODE (
  echo Node.js was not found. Install Node.js 24 from https://nodejs.org/
  pause
  exit /b 1
)

"%GALAA_NODE%" scripts\start.mjs %*
if errorlevel 1 pause
