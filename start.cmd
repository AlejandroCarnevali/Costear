@echo off
chcp 65001 >nul
setlocal
set "AQUI=%~dp0"
set "NODE_EXE=C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node"

echo.
echo   Costear - Costos y gestion para pymes
echo   ---------------------------------------------
echo   Abra http://127.0.0.1:4173 en su navegador
echo   Usuario: admin@costear.local
echo   Clave:   demo1234
echo.
echo   Ctrl+C para detener el servidor.
echo.

"%NODE_EXE%" --no-warnings "%AQUI%src\server.js"
pause
