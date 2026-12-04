@echo off
setlocal
set "cfg=%~dp0Circle.sumocfg"
if defined SUMO_HOME if exist "%SUMO_HOME%\bin\sumo-gui.exe" (
    start "" "%SUMO_HOME%\bin\sumo-gui.exe" -c "%cfg%" --start
    exit /b
)
where sumo-gui.exe >nul 2>nul && (
    start "" sumo-gui.exe -c "%cfg%" --start
    exit /b
)
for %%G in ("%ProgramFiles%\SUMO\bin\sumo-gui.exe" "%ProgramFiles(x86)%\SUMO\bin\sumo-gui.exe" "%USERPROFILE%\.sumo128\Lib\site-packages\sumo\bin\sumo-gui.exe") do (
    if exist "%%~G" (
        start "" "%%~G" -c "%cfg%" --start
        exit /b
    )
)
echo Install Eclipse SUMO or set SUMO_HOME to its installation folder.
pause
