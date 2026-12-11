@echo off
rem SoraMate Motion Viewer
rem Usage: start.bat [--anim-dir "C:\path\to\animation\folder"] [--port 8770]
node "%~dp0server.mjs" %*
pause
