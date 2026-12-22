@echo off
rem Abre la pagina de prueba de Costear: instancia en blanco para alimentar con datos.
rem Se abre prueba.html, que redirige a costear.html#/prueba (Windows no acepta bien
rem la almohadilla dentro de la ruta al abrir el archivo).
start "" "%~dp0prueba.html"
