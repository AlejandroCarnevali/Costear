# Hoja de comparación de las dos fotos de perfil, con recorte circular.
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BASE = Path(__file__).resolve().parent
SALIDA = BASE / 'perfil-instagram-comparativa.png'
FONDO = (236, 242, 244)

def fuente(nombre, tam):
    for ruta in [Path(r'C:\Windows\Fonts') / nombre, Path(r'C:\Windows\Fonts') / 'segoeui.ttf']:
        if ruta.exists():
            return ImageFont.truetype(str(ruta), tam)
    return ImageFont.load_default()

def circulo(ruta, lado):
    im = Image.open(ruta).convert('RGB').resize((lado, lado), Image.LANCZOS)
    mascara = Image.new('L', (lado, lado), 0)
    ImageDraw.Draw(mascara).ellipse((0, 0, lado - 1, lado - 1), fill=255)
    recorte = Image.new('RGB', (lado, lado), FONDO)
    recorte.paste(im, mask=mascara)
    return recorte

def main():
    ancho, alto = 1280, 850
    hoja = Image.new('RGB', (ancho, alto), FONDO)
    d = ImageDraw.Draw(hoja)
    d.text((64, 42), 'Costear · foto de perfil para Instagram', font=fuente('segoeuib.ttf', 38), fill=(17, 40, 49))
    d.text((66, 92), 'Versión principal (izquierda) y alternativa oscura (derecha). Así se verán con el recorte circular de Instagram.', font=fuente('segoeui.ttf', 20), fill=(80, 107, 118))

    opciones = [
        ('perfil-instagram-principal.png', 'Principal · monograma verde', 250),
        ('perfil-instagram-alternativa.png', 'Alternativa · icono sobre oscuro', 750),
    ]
    for archivo, etiqueta, centro in opciones:
        lado = 430
        c = circulo(BASE / archivo, lado)
        hoja.paste(c, (centro - lado // 2, 160))
        d.ellipse((centro - lado // 2, 160, centro + lado // 2, 160 + lado), outline=(255, 255, 255), width=7)
        d.ellipse((centro - lado // 2, 160, centro + lado // 2, 160 + lado), outline=(182, 208, 214), width=1)
        # Muestra a tamaño pequeño, como se ve en la barra de perfil.
        chico = circulo(BASE / archivo, 96)
        hoja.paste(chico, (centro - 48, 640))
        d.ellipse((centro - 48, 640, centro + 48, 736), outline=(182, 208, 214), width=1)
        d.text((centro, 756), etiqueta, font=fuente('segoeuib.ttf', 22), fill=(17, 40, 49), anchor='ma')
        d.text((centro, 790), '1080 × 1080 px · vista 96 px', font=fuente('segoeui.ttf', 17), fill=(100, 123, 132), anchor='ma')
    hoja.save(SALIDA, optimize=True)
    print(SALIDA, hoja.size)

if __name__ == '__main__':
    main()
