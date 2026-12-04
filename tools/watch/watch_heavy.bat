@echo off
rem Same view with 1.5 times the demand (heavy traffic).
cd /d "%~dp0"
if "%SUMO_HOME%"=="" set "SUMO_HOME=C:\Program Files (x86)\SUMO"
if not exist out\watch_heavy.sumocfg python make_watch.py
"%SUMO_HOME%\bin\sumo-gui.exe" -c out\watch_heavy.sumocfg --start
