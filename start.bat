@echo off
cd /d "%~dp0"
title PromptCraft Studio - Live Preview
set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\APP\Node.js\node.exe" set "NODE_EXE=C:\APP\Node.js\node.exe"
)
"%NODE_EXE%" scripts\dev-preview.mjs
if errorlevel 1 (
  echo.
  echo [ERROR] Preview server failed to start.
  pause
)
