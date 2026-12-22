param(
  [string]$Json = (Join-Path $PSScriptRoot 'narracion.json'),
  [string]$OutDir = (Join-Path $PSScriptRoot 'audio'),
  [int]$Rate = 0
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$sintetizador = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $instaladas = @($sintetizador.GetInstalledVoices())
  $elegida = $instaladas | Where-Object { $_.VoiceInfo.Name -like '*Sabina*' } | Select-Object -First 1
  if (-not $elegida) {
    $elegida = $instaladas | Where-Object { $_.VoiceInfo.Name -like '*Helena*' } | Select-Object -First 1
  }
  if (-not $elegida) {
    $elegida = $instaladas | Where-Object { $_.VoiceInfo.Culture.Name -like 'es*' } | Select-Object -First 1
  }
  if ($elegida) {
    $sintetizador.SelectVoice($elegida.VoiceInfo.Name)
    Write-Output ("Voz: " + $elegida.VoiceInfo.Name)
  }
  $sintetizador.Rate = $Rate
  $sintetizador.Volume = 100
  $formato = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
    44100,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
  )
  if (-not (Test-Path -LiteralPath $OutDir)) { New-Item -ItemType Directory -Force -Path $OutDir | Out-Null }
  $guion = Get-Content -LiteralPath $Json -Raw -Encoding UTF8 | ConvertFrom-Json
  foreach ($parte in $guion) {
    $ruta = Join-Path $OutDir ($parte.id + '.wav')
    $sintetizador.SetOutputToWaveFile($ruta, $formato)
    $sintetizador.Speak([string]$parte.texto)
    $sintetizador.SetOutputToNull()
    Write-Output ("Audio: " + $parte.id)
  }
} finally {
  $sintetizador.Dispose()
}
