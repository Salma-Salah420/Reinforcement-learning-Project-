@echo off
cd /d "%~dp0"
if exist "node_modules\vite\bin\vite.js" (
  node node_modules\vite\bin\vite.js --host 127.0.0.1 --port 5173
) else (
  node scripts\serve-dist.mjs
)
pause
