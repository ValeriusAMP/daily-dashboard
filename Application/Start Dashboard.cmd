@echo off
cd /d "%~dp0"
set "PATH=C:\pinokio\bin\miniforge;%PATH%"
if not exist node_modules\electron\dist\electron.exe (
  echo Install dependencies first. See README.md.
  pause
  exit /b 1
)
node scripts\start.cjs
