@echo off
setlocal
cd /d "%~dp0"
echo Open http://127.0.0.1:8831 in your browser. Press Ctrl+C here to stop SUMO.
python -m src.live.server --port 8831
if errorlevel 1 pause
