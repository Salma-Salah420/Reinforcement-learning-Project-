@echo off
setlocal
where python.exe >nul 2>nul && (
    python -B "%~dp0demo.py" --gui
    if errorlevel 1 pause
    exit /b
)
where py.exe >nul 2>nul && (
    py -3 -B "%~dp0demo.py" --gui
    if errorlevel 1 pause
    exit /b
)
echo Install Python 3.9 or later.
pause
