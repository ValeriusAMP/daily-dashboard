@echo off
setlocal
cd /d "%~dp0Application"
if exist "C:\pinokio\bin\miniforge\node.exe" set "PATH=C:\pinokio\bin\miniforge;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run the preview.
  pause
  exit /b 1
)
echo Editor preview: http://127.0.0.1:5173
echo If the preview is already running, open that address in your browser.
echo This opens the browser preview only. Desktop files are not rebuilt.
node node_modules\vite\bin\vite.js --host 127.0.0.1
if errorlevel 1 pause
