@echo off
title Totem Fotografico - Tela Verde
cd /d "%~dp0app"
taskkill /f /im node.exe >nul 2>nul
start http://localhost:3001
node server.js
pause
