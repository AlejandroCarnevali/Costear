@echo off
chcp 65001 >nul
setlocal
rem Inicia solo el API local de tasas (BCV y USDT) de Costear Agricola.
set "AQUI=%~dp0"
set "NODE_EXE=C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe"
if exist "%NODE_EXE%" goto ejecutar
for %%I in (node.exe) do set "NODE_EXE=%%~$PATH:I"
if defined NODE_EXE goto ejecutar
echo No se encontro Node.js. Instalelo o use la app con las fuentes publicas directas.
pause
exit /b 1

:ejecutar
title Costear - API de tasas
"%NODE_EXE%" "%AQUI%api-tasas\servidor.mjs"
