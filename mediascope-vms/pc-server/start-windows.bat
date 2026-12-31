@echo off
title MediaScope VMS Server
echo ============================================
echo   MediaScope VMS - Local PC Companion Server
echo ============================================

cd /d "%~dp0"

if not exist ".env" (
  echo [Setup] Creating .env from .env.example...
  copy ".env.example" ".env" >nul
  echo Please edit pc-server\.env with your DATABASE_URL, then re-run this script.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [Setup] Installing server dependencies...
  call npm install
)

if exist "go2rtc.exe" (
  echo [Start] Launching go2rtc streaming gateway...
  start "go2rtc Gateway" /min go2rtc.exe -config go2rtc.yaml
) else (
  echo [Info] go2rtc.exe not found in pc-server\. Put go2rtc.exe here to enable live RTSP streams.
)

echo [Start] Launching MediaScope API server on http://127.0.0.1:8080 ...
npm start
pause
