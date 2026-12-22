# Costear · Videos cortos para Instagram

Esta carpeta contiene ocho reels verticales de Costear, sus portadas y el
material de publicación. Los videos están listos para subir a Instagram.

## Entregables

| Archivo | Duración | Tamaño | Contenido |
|---|---:|---:|---|
| `reel-01-costo-margen.mp4` | 20,73 s | 12,2 MB | Costo real, margen y precio sugerido. |
| `reel-02-productos-base.mp4` | 20,41 s | 11,6 MB | Productos base como materia prima y su consumo. |
| `reel-03-inventario-unico.mp4` | 20,03 s | 11,2 MB | Inventario único, productos base y kardex. |
| `reel-04-cif-sin-misterio.mp4` | 20,43 s | 11,4 MB | Ficha CIF, CIF por producto y configuración. |
| `reel-05-todo-en-una-pantalla.mp4` | 20,66 s | 12,6 MB | Compras, inventario, costos y contabilidad conectados. |
| `reel-06-menu-4d.mp4` | 20,62 s | 12,7 MB | Menú 4D: áreas con color, relieve y menús desplegables. |
| `reel-07-a-tu-medida.mp4` | 20,63 s | 11,8 MB | Módulos y áreas internas activables; lenguaje de «pedido». |
| `reel-08-costear-agricola.mp4` | 20,66 s | 10,4 MB | Costear Agrícola 2.0: del surco al margen y menú 4D. |
| `portadas/reel-*.png` | — | — | Portadas 1080 × 1920 de cada video. |
| `portadas/contacto-portadas.png` | — | — | Hoja de contacto con las ocho portadas. |
| `perfil/` | — | — | Foto de perfil 1080 × 1080 (principal, alternativa y comparación circular). |
| `PUBLICACION.md` | — | — | Captions, hashtags, orden sugerido y notas para publicar. |
| `fuente/` | — | — | Capturas, textos, audio, renderizador y scripts de regeneración. |

Todos los videos:

- Son **1080 × 1920** (9:16), **30 fps**, MP4 estándar con **H.264 + AAC**.
- Tienen música instrumental propia, sin locución; el mensaje está en pantalla.
- Duran **entre 20 y 21 segundos** (ninguno baja de 15 s).
- Se grabaron desde la aplicación real con datos de demostración. Las capturas
  fueron limpiadas de banners y del botón flotante del asistente para que el
  video se vea limpio.

Las capturas usan datos de ejemplo de Costear. No se modificó el código del
producto para esta entrega.

## Cómo ver y publicar

1. Abre `PUBLICACION.md` para copiar los textos y elegir el orden.
2. Sube cada MP4 como Reel y asocia la portada de `portadas/`.
3. La foto de perfil está en `perfil/`; la recomendada es
   `perfil-instagram-principal.png` (monograma verde, 1080 × 1080).
4. Los archivos ya incluyen el audio; no hace falta añadir música.
5. El CTA de los videos dice «Escríbenos para una demo». Cámbialo si tienes un
   enlace o usuario de Instagram específico.

## Fuente y regeneración

La carpeta `fuente/` conserva el flujo completo:

- `capturar.mjs`: abre Costear en Chrome, crea los datos de demostración
  (recetas, productos base, producción, nómina y precios) y toma las capturas.
- `capturas/`: capturas originales a 1600 × 1200 CSS (3200 × 2400 px).
- `assets/`: recortes ya preparados que usa el renderizador.
- `reels.json`: guion de los ocho reels, duraciones, textos, imágenes y audio.
- `reels.html`: renderizador sobre canvas de 1080 × 1920.
- `audio/`: pistas ambientales propias, una por reel.
- `servidor.mjs`: servidor local que sirve el renderizador y guarda los MP4.
- `grabar-todo.mjs`: graba los ocho reels con Chrome headless, genera las
  portadas y las guarda en la carpeta padre. Después remuxea cada MP4.
- `arreglar-mp4.py`: reempaqueta el MP4 fragmentado que produce Chrome en un
  MP4 estándar, sin recodificar, con duración correcta y `moov` antes de `mdat`.
- `preview.mjs`: genera fotogramas de control de cada escena.
- `verificar-videos.mjs`: exige MP4 estándar, duración de al menos 15 s, audio
  decodificable, reproducción real que llegue a 15 s y un fotograma de cada MP4.
- `generar-audios.py`: recorta y normaliza la música para cada reel.
- `crear-contacto.py`: arma la hoja de contacto de las ocho portadas.
- `perfil/`: fuentes SVG, PNG 1080 × 1080, alternativa y comparación circular de
  la foto de perfil; su propio README explica cómo regenerarla.
- `inspeccionar-mp4.py` y `analizar-fragmentos.py`: diagnóstico de cajas y
  fragmentos MP4.

### Requisitos

- Windows con Chrome en `C:\Program Files\Google\Chrome\Application\chrome.exe`.
- Node.js 24 (en este equipo:
  `C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe`).
- Python con `numpy` (y `Pillow` para las portadas):
  `C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`.
  El remux usa solo la biblioteca estándar de Python.
- No se necesita `ffmpeg`: Chrome graba, Python reempaqueta el MP4 y Chrome
  verifica la reproducción.

### Regenerar

```powershell
cd C:\Users\aleja\Desktop\REA\costear\videos-instagram\fuente
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' capturar.mjs
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' generar-audios.py
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' preview.mjs
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' grabar-todo.mjs
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' verificar-videos.mjs
```

Para grabar solo un reel:

```powershell
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' grabar-todo.mjs --solo=3
```

Para ver los reels en una ventana mientras se graban (en vez de Chrome
headless):

```powershell
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' grabar-todo.mjs --con-ventana
```

Si se cambia el nombre del usuario, los datos de la demo o los precios, hay que
volver a ejecutar `capturar.mjs` y `generar-audios.py`, revisar las capturas y
repetir la grabación.

## Detalles técnicos de la grabación

- El renderizador dibuja cada cuadro en un canvas de 1080 × 1920 y usa
  `canvas.captureStream(30)` con audio de Web Audio.
- Chrome graba MP4 fragmentado con `mvhd`/`mdhd` de duración cero. Varios
  reproductores e Instagram solo leen el primer fragmento y cortaban el reel a
  ~3 segundos. Por eso `grabar-todo.mjs` ejecuta `arreglar-mp4.py` al terminar
  cada toma: conserva los mismos cuadros y audio, pero arma un MP4 estándar con
  tablas `stbl`, duración real y `moov` antes de `mdat`. No hay recodificación.
- En este equipo el primer `MediaRecorder` de 1080 × 1920 puede tardar varios
  segundos en inicializar el codificador; por eso se hace una **grabación de
  calentamiento animada** de 6,5 s que se descarta antes de la toma real. Sin
  ese calentamiento, los primeros cuadros podían quedar estirados o con un hueco.
- El audio de cada reel se genera desde la música ambiental del proyecto
  (`../demo/video-work/audio/musica.wav`), con fundidos y nivel ajustado.
- La verificación exige que el MP4 sea estándar (sin `moof`), que su duración
  sea de al menos 15 s, que reproduzca de verdad más de 15 s (a 2×), que el
  audio se decodifique y que la búsqueda a 16 s devuelva un cuadro válido.

## Comprobación de los MP4

`verificar-videos.mjs` usa el decodificador real de Chrome y reporta, por reel:
duración, ancho, alto, bytes, audio decodificado y la ruta del fotograma de
control. También genera un fotograma en reproducción real y otro por búsqueda.
Los archivos finales se pueden volver a revisar en cualquier momento con:

```powershell
cd C:\Users\aleja\Desktop\REA\costear\videos-instagram\fuente
& 'C:\Users\aleja\.dsh\runtimes\node-24.22.3\node.exe' verificar-videos.mjs
```

Si se necesita revisar el empaquetado del MP4 (duración, pistas y fragmentos),
los dos scripts de Python de la carpeta `fuente/` imprimen la estructura de
cajas sin depender de `ffmpeg`.

Resultado de la entrega: **8/8 reels verificados**, 1080×1920, 30 fps,
H.264/AAC, MP4 estándar, entre 20,03 y 20,73 s, reproducción real más allá de
15 s, audio estéreo decodificable a 44,1 kHz y fotogramas de control sin
errores. Los cinco reels anteriores se remuxearon sin recodificar y se añadieron
tres con las actualizaciones: menú 4D, módulos/áreas activables y Costear
Agrícola 2.0. No fue necesario tocar el producto.
La foto de perfil se generó a 1080×1080 y se comprobó que el monograma queda
dentro del recorte circular; los archivos están en `perfil/`.
