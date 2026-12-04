@echo off
rem Records media\galaa_traffic.mp4 and media\galaa_traffic.gif from SUMO-GUI (needs ffmpeg on PATH).
cd /d "%~dp0"
if "%SUMO_HOME%"=="" set "SUMO_HOME=C:\Program Files (x86)\SUMO"
python make_media.py
