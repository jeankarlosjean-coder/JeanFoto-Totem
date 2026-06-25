@echo off
title Instalar Totem Fotografico Navegador
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Instale o Node.js LTS primeiro: https://nodejs.org/
  pause
  exit /b
)
cd /d "%~dp0app"
npm install
echo Instalado. Use INICIAR-TOTEM.bat
pause
