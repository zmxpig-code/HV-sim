@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 未检测到 Node.js，请先安装 Node.js 16 或更高版本后再启动。
  pause
  exit /b 1
)
node "%~dp0server.js" --root "%~dp0" --port 8080
