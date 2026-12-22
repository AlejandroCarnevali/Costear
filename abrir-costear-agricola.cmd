@echo off
chcp 65001 >nul
setlocal
rem Abre Costear Agricola y arranca el API local de tasas si Node esta disponible.
set "AQUI=%~dp0"
set "NODE_EXE=C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe"
if exist "%NODE_EXE%" goto lanzar_api
for %%I in (node.exe) do set "NODE_EXE=%%~$PATH:I"
if defined NODE_EXE goto lanzar_api
echo No se encontro Node.js. Se abrira la app; las tasas pueden actualizarse con las fuentes publicas si hay internet.
goto abrir_app

:lanzar_api
start "Costear - API de tasas" /min "%NODE_EXE%" "%AQUI%api-tasas\servidor.mjs"

:abrir_app
start "" "%~dp0costear-agricola.html"
