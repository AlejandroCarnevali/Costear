# Costear Agrícola 2.0 · Material de uso

Esta carpeta reúne los materiales que explican cómo se usa **Costear Agrícola 2.0**
y qué bondades ofrece. Los dos archivos principales se abren directamente y no
dependen de los archivos fuente:

| Archivo | Descripción |
|---|---|
| `Costear-Agricola-2.0-Manual-de-uso-y-bondades.pdf` | Guía de 19 páginas, tamaño A4: uso paso a paso, capturas reales y beneficios. |
| `Costear-Agricola-2.0-Video-explicativo.mp4` | Video de 1:32, 1600 × 900, H.264 + AAC, con narración en español. |
| `manual.html` | La misma guía en versión navegable. Enlaza al video, al PDF y a la aplicación. |

Las capturas usan los **datos de ejemplo** de la aplicación. No contienen datos
reales de una finca. La aplicación sigue siendo
[`../../costear-agricola.html`](../../costear-agricola.html) y se audita con
`auditoria/auditar-costear-agricola.mjs` (30/30). Las tasas BCV y USDT tienen ahora
API local propia en [`../../api-tasas/`](../../api-tasas/README.md), con respaldo
directo en fuentes públicas. Se inicia con
[`abrir-costear-agricola.cmd`](../../abrir-costear-agricola.cmd) o con
[`abrir-tasas-api.cmd`](../../abrir-tasas-api.cmd); la API queda en
`http://127.0.0.1:4178/api/tasas`.

## Estructura

- `capturas/`: capturas 1600 × 900 de los módulos.
- `manual-cuerpo.html`: contenido de la guía (fuente).
- `manual.html`: guía completa con estilos.
- `generar-manual-html.py`: ensambla `manual.html` usando el estilo del manual
  general de Costear.
- `generar-manual-pdf.py`: convierte `manual.html` en el PDF maquetado con Pillow.
- `preview/`: vista previa JPG de las páginas del PDF.
- `video/`: fuentes y generadores del video.
  - `narracion.json`: guion de la narración.
  - `audio/`: audio por pantalla y `narracion.wav` maestra.
  - `slides/`: nueve diapositivas 1600 × 900.
  - `timeline.json`: duración, imágenes y guion por pantalla.
  - `generar-audio.ps1`: síntesis de voz con Windows Speech.
  - `generar-timeline.py`: arma la narración maestra y la línea de tiempo.
  - `generar-slides.py`: dibuja las diapositivas del video.
  - `video.html`: graba el video real con canvas + MediaRecorder.
  - `servidor-video.mjs`: servidor local que sirve los recursos y guarda el MP4.
  - `verificar.html`: comprueba metadatos, duración y audio del MP4.

## Regenerar el manual

Requisitos: Python con Pillow y lxml, y los estilos de
`costear/manual/MANUAL-DE-USO.html`.

```powershell
cd C:\Users\aleja\Desktop\REA\costear\documentos\agricola-2.0
python generar-manual-html.py
python generar-manual-pdf.py
```

Si cambian las capturas, reemplácelas en `capturas/` y vuelva a ejecutar ambos
scripts. Si cambia el número de capítulos, el índice del PDF se recalcula solo.

## Regenerar el video

Requisitos: Windows con la voz española **Microsoft Sabina Desktop**, Python con
Pillow, Node.js y Chrome/Edge con MediaRecorder MP4 (probado con Chrome 159).

```powershell
cd C:\Users\aleja\Desktop\REA\costear\documentos\agricola-2.0\video
powershell -NoProfile -ExecutionPolicy Bypass -File .\generar-audio.ps1 -Rate 1
python .\generar-timeline.py
python .\generar-slides.py
```

Después:

1. Inicie el servidor: `node servidor-video.mjs`
2. Abra `http://127.0.0.1:4192/video.html`
3. Pulse **Generar video** y espere. La grabación dura lo mismo que la narración
   (1:32) y el archivo se guarda en la carpeta padre como
   `Costear-Agricola-2.0-Video-explicativo.mp4`.
4. Para comprobar el resultado, abra
   `http://127.0.0.1:4192/verificar.html?video=Costear-Agricola-2.0-Video-explicativo.mp4`.

El texto del video se dibuja sobre un canvas de 1600 × 900 y se graba con audio
real; no es una captura de pantalla comprimida. La duración que aparece en la
portada de las diapositivas se toma de `timeline.json`; si cambia la narración,
vuelva a ejecutar `generar-slides.py` antes de grabar.

## Verificación hecha

- PDF: 19 páginas, 4.1 MB; portada, créditos, índice de 16 capítulos, 14 figuras y
  cierres por capítulo revisados en vista previa.
- Video: MP4 reproducible en Chrome, 25.6 MB, 1600 × 900, 92.18 s; audio estéreo
  44.1 kHz, 92.16 s, pico 0.7601; sin fotogramas negros al muestrear el minuto 0:45.
- Aplicación: `30/30` en la auditoría agrícola y `6/6` en la del API de tasas;
  `auditar-todo.mjs` terminó en verde con 12 comprobaciones (maestro y 3D 244/244).
