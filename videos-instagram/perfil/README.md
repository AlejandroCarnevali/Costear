# Costear · foto de perfil para Instagram

Imagen cuadrada 1080 × 1080, pensada para el recorte circular de Instagram.
La versión recomendada es la **principal**: usa el monograma de Costear (C
blanca y barras doradas) sobre el verde de marca.

| Archivo | Uso |
|---|---|
| `perfil-instagram-principal.png` | **Recomendada**. Lista para subir. |
| `perfil-instagram-principal.svg` | Fuente vectorial editable de la recomendada. |
| `perfil-instagram-alternativa.png` | Alternativa: logotipo oficial en azul oscuro. |
| `perfil-instagram-alternativa.svg` | Fuente vectorial de la alternativa. |
| `perfil-instagram-comparativa.png` | Comparación con recorte circular y vista a 96 px. |
| `crear-preview.py` | Genera la hoja de comparación. |

## Cómo subirla

1. En Instagram, entra al perfil y elige **Editar perfil**.
2. Pulsa la foto de perfil y selecciona el archivo
   `perfil-instagram-principal.png`.
3. Ajusta el encuadre si Instagram lo pide; el diseño ya deja margen para el
   recorte circular. No lleva texto, por lo que se lee bien en tamaños pequeños.

La alternativa (`perfil-instagram-alternativa.png`) conserva el icono oficial
con su marco redondeado; puede usarse si se prefiere el logotipo literal de la
aplicación sobre fondo oscuro, como en la cabecera de los reels.

## Regenerar

Los SVG son la fuente. Los PNG se obtuvieron con Chrome headless, por ejemplo:

```powershell
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$dir = 'C:\Users\aleja\Desktop\REA\costear\videos-instagram\perfil'
$perfil = Join-Path $env:TEMP ('costear-perfil-' + [guid]::NewGuid().ToString('N'))
$out = Join-Path $dir 'perfil-instagram-principal.png'
$url = 'file:///' + ($dir + '\perfil-instagram-principal.svg').Replace('\','/')
$args = @('--headless=new','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1',
  '--no-first-run','--no-default-browser-check','--disable-extensions',
  "--user-data-dir=$perfil",'--window-size=1080,1080',"--screenshot=$out",$url)
& $chrome @args
Remove-Item -LiteralPath $perfil -Recurse -Force -ErrorAction SilentlyContinue
```

Después, si se quiere regenerar la comparativa:

```powershell
& 'C:\Users\aleja\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' crear-preview.py
```

No se modificó el producto Costear para crear estas imágenes.
