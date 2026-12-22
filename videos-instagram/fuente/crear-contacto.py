# Genera una hoja de contacto con las ocho portadas de los reels.
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BASE = Path(__file__).resolve().parent
PORTADAS = BASE.parent / 'portadas'
SALIDA = PORTADAS / 'contacto-portadas.png'
ANCHO, ALTO = 1600, 1360
FONDO = (5, 17, 25)
FONDO2 = (14, 43, 52)

def fuente(nombre, tam):
    for ruta in [
        Path(r'C:\Windows\Fonts') / nombre,
        Path(r'C:\Windows\Fonts') / 'segoeui.ttf',
    ]:
        if ruta.exists():
            return ImageFont.truetype(str(ruta), tam)
    return ImageFont.load_default()

def fondo():
    im = Image.new('RGB', (ANCHO, ALTO), FONDO)
    d = ImageDraw.Draw(im)
    for y in range(ALTO):
        t = y / max(1, ALTO - 1)
        c = tuple(int(FONDO[i] * (1 - t) + FONDO2[i] * t) for i in range(3))
        d.line([(0, y), (ANCHO, y)], fill=c)
    # Resplandor suave superior derecho.
    brillo = Image.new('RGB', (ANCHO, ALTO), (0, 0, 0))
    db = ImageDraw.Draw(brillo)
    db.ellipse([900, -340, 1900, 660], fill=(22, 95, 80))
    brillo = brillo.filter(ImageFilter.GaussianBlur(150))
    im = Image.blend(im, Image.composite(brillo, im, brillo.convert('L')), 0.55)
    return im

def main():
    datos = [
        ('01', 'reel-01-costo-margen.png', 'Costo y margen'),
        ('02', 'reel-02-productos-base.png', 'Productos base'),
        ('03', 'reel-03-inventario-unico.png', 'Inventario único'),
        ('04', 'reel-04-cif-sin-misterio.png', 'Ficha CIF'),
        ('05', 'reel-05-todo-en-una-pantalla.png', 'Todo en una pantalla'),
        ('06', 'reel-06-menu-4d.png', 'Menú 4D'),
        ('07', 'reel-07-a-tu-medida.png', 'A tu medida'),
        ('08', 'reel-08-costear-agricola.png', 'Costear Agrícola 2.0'),
    ]
    im = fondo()
    d = ImageDraw.Draw(im)
    d.text((56, 38), 'Costear · 8 reels para Instagram', font=fuente('segoeuib.ttf', 48), fill=(245, 251, 255))
    d.text((58, 102), 'Costos, ventas y gestión para pymes  ·  1080 × 1920  ·  30 fps  ·  ~20 s', font=fuente('segoeui.ttf', 23), fill=(150, 188, 199))
    cw, ch, gap = 280, 498, 28
    x0 = (ANCHO - (4 * cw + 3 * gap)) // 2
    top = 165
    for i, (num, archivo, titulo) in enumerate(datos):
        p = PORTADAS / archivo
        if not p.exists():
            raise SystemExit('Falta ' + str(p))
        cover = Image.open(p).convert('RGB').resize((cw, ch), Image.LANCZOS)
        x = x0 + (i % 4) * (cw + gap)
        fila = i // 4
        y = top + fila * (ch + 82)
        # Sombra.
        sombra = Image.new('RGB', (cw + 28, ch + 28), (0, 0, 0))
        sombra = sombra.filter(ImageFilter.GaussianBlur(10))
        im.paste(sombra, (x - 14, y - 14))
        im.paste(cover, (x, y))
        d.rectangle([x - 1, y - 1, x + cw, y + ch], outline=(85, 127, 142), width=1)
        d.text((x, y + ch + 18), num + ' · ' + titulo, font=fuente('segoeuib.ttf', 20), fill=(235, 248, 255))
    d.text((56, ALTO - 52), 'Material completo: reel-01…reel-08.mp4 + portadas + PUBLICACION.md', font=fuente('segoeui.ttf', 21), fill=(123, 161, 174))
    im.save(SALIDA, optimize=True)
    print(SALIDA, im.size)

if __name__ == '__main__':
    main()
