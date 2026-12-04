@echo off
rem Opens SUMO-GUI on data\final\network\galaa.net.xml with the scenario demand (444 cars), plus Galal (red) and Samiha (blue).
cd /d "%~dp0"
if "%SUMO_HOME%"=="" set "SUMO_HOME=C:\Program Files (x86)\SUMO"
if not exist out\watch_normal.sumocfg python make_watch.py
"%SUMO_HOME%\bin\sumo-gui.exe" -c out\watch_normal.sumocfg --start
