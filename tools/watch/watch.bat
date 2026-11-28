@echo off
rem Opens SUMO-GUI on data\final\network\galaa.net.xml with about 600 cars in 900 s, plus Galal (red) and Samiha (blue).
cd /d "%~dp0"
if "%SUMO_HOME%"=="" set "SUMO_HOME=C:\Program Files (x86)\SUMO"
if not exist out\watch_600.sumocfg python make_watch.py
"%SUMO_HOME%\bin\sumo-gui.exe" -c out\watch_600.sumocfg --start
