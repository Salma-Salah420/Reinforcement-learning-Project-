@echo off
rem Same view with about 1800 cars in 900 s (heavy traffic).
cd /d "%~dp0"
if "%SUMO_HOME%"=="" set "SUMO_HOME=C:\Program Files (x86)\SUMO"
if not exist out\watch_1800.sumocfg python make_watch.py
"%SUMO_HOME%\bin\sumo-gui.exe" -c out\watch_1800.sumocfg --start
