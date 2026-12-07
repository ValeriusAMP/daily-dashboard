@echo off
setlocal
cd /d "%~dp0Application"
set "DASHBOARD_DEV=0"
if exist "C:\pinokio\bin\miniforge\node.exe" set "PATH=C:\pinokio\bin\miniforge;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required for this source-project launcher.
  pause
  exit /b 1
)
node scripts\prepare-local-run.cjs
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "%~dp0Application\node_modules\electron\dist\electron.exe"
