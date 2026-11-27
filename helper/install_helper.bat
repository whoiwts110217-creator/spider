@echo off
rem Double-click this file once to set up the Spider helper for Edge and Chrome.
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 "%~dp0spider_helper.py" install %*
  goto end
)
where python >nul 2>nul
if not errorlevel 1 (
  python "%~dp0spider_helper.py" install %*
  goto end
)
echo.
echo Python was not found on this PC.
echo Install it from https://www.python.org/downloads/  (tick "Add python.exe to PATH"),
echo then double-click this file again.
:end
echo.
pause
