@echo off
chcp 65001 >nul
setlocal
set "AQUI=%~dp0"
set "NODE_EXE=C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node"

echo.
echo   Costear - Demo guiada
echo   ---------------------------------------------
echo   Abriendo http://127.0.0.1:4175/
echo   Cuenta: demo@costear.test / demo1234
echo.
echo   Se abrira una ventana minimizada con el servidor.
echo   Cierrela para detener la demo.
echo.

start "Costear demo" /min "%NODE_EXE%" "%AQUI%demo\servidor.mjs"
timeout /t 2 >nul
start "" "http://127.0.0.1:4175/"
