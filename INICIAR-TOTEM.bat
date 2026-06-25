@echo off
title Totem Fotografico Navegador
cd /d "%~dp0app"
start http://localhost:3001
taskkill /f /im node.exe >nul 2>nul
node server.js
pause
