# Costear — programa el reporte diario por Telegram a las 7:00 pm.
# Abre Costear en el navegador predeterminado con la pestaña del reporte;
# la app envía sola si el token y el chat ID están configurados.
$ErrorActionPreference = 'Stop'

$app = (Resolve-Path (Join-Path $PSScriptRoot '..\costear.html')).Path
$url = 'file:///' + ($app -replace '\\', '/') + '#/relaciones?tab=diario&auto=1'
$argumento = '/c start "" "' + $url + '"'

$accion = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument $argumento
$disparo = New-ScheduledTaskTrigger -Daily -At '19:00'
$ajustes = New-ScheduledTaskSettingsSet -StartWhenAvailable `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" `
  -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName 'Costear - Reporte diario' `
  -Action $accion -Trigger $disparo -Settings $ajustes -Principal $principal `
  -Description 'Abre Costear a las 19:00 y envía el reporte diario por Telegram.' -Force | Out-Null

Write-Host ''
Write-Host 'Tarea creada: Costear - Reporte diario'
Write-Host 'Se ejecuta todos los días a las 19:00 (hora local).'
Write-Host 'Para quitarla: schtasks /Delete /TN "Costear - Reporte diario" /F'
Write-Host ''
