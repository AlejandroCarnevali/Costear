# Genera las diapositivas 1600x900 del video explicativo de Costear Agrícola 2.0.
from __future__ import annotations
import json
import math
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

BASE = os.path.dirname(os.path.abspath(__file__))
CAPTURAS = os.path.abspath(os.path.join(BASE, '..', 'capturas'))
SALIDA = os.path.join(BASE, 'slides')
W, H = 1600, 900

VERDE = (45, 212, 171)
VERDE_CLARO = (143, 232, 212)
TEXTO = (246, 252, 249)
TENUE = (168, 204, 192)
TENUE2 = (113, 153, 142)
CREMA = (255, 226, 160)
TINTA = (11, 32, 41)
BLANCO_CARTA = (249, 252, 250)
FONDO_1 = (4, 24, 21)
FONDO_2 = (9, 58, 50)

TIMELINE = os.path.join(BASE, 'timeline.json')
try:
    _total = json.load(open(TIMELINE, encoding='utf-8'))['total']
    _min, _seg = divmod(int(round(_total)), 60)
    DURACION = f'{_min}:{_seg:02d}'
except Exception:
    DURACION = ''

F = r'C:\Windows\Fonts'
FUENTE = {
    'regular': os.path.join(F, 'segoeui.ttf'),
    'light': os.path.join(F, 'segoeuil.ttf'),
    'semibold': os.path.join(F, 'seguisb.ttf'),
    'bold': os.path.join(F, 'segoeuib.ttf'),
    'italic': os.path.join(F, 'segoeuii.ttf'),
}


def f(tipo, tamano):
    return ImageFont.truetype(FUENTE[tipo], tamano)


def envolver(d, texto, fuente, ancho):
    palabras = texto.split()
    lineas, actual = [], ''
    for palabra in palabras:
        prueba = (actual + ' ' + palabra).strip()
        if not actual or d.textlength(prueba, font=fuente) <= ancho:
            actual = prueba
        else:
            lineas.append(actual)
            actual = palabra
    if actual:
        lineas.append(actual)
    return lineas or ['']


def parrafo(d, x, y, texto, fuente, color, ancho, interlinea=None):
    if interlinea is None:
        interlinea = int(fuente.size * 1.35)
    for linea in envolver(d, texto, fuente, ancho):
        d.text((x, y), linea, font=fuente, fill=color)
        y += interlinea
    return y


def fondo(numero=None):
    base = Image.new('RGB', (W, H), FONDO_1)
    d = ImageDraw.Draw(base)
    for y in range(H):
        k = y / H
        c = tuple(int(a * (1 - k) + b * k) for a, b in zip(FONDO_1, FONDO_2))
        d.line((0, y, W, y), fill=c)
    base = base.convert('RGBA')
    capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cd = ImageDraw.Draw(capa)
    cd.ellipse((1180, -360, 1940, 430), fill=(45, 212, 171, 23))
    cd.ellipse((-420, 610, 330, 1320), fill=(45, 212, 171, 14))
    cd.ellipse((1320, 600, 1740, 1020), fill=(255, 226, 160, 12))
    # pequeños puntos decorativos
    for i in range(7):
        for j in range(4):
            cd.ellipse((1430 + i * 15, 690 + j * 15, 1434 + i * 15, 694 + j * 15), fill=(190, 238, 222, 55))
    base = Image.alpha_composite(base, capa)
    return base


def icono_marca(im, x, y, tamano=50, texto='CA'):
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((x, y, x + tamano, y + tamano), radius=int(tamano * 0.28), fill=VERDE)
    letra = f('bold', int(tamano * 0.46))
    caja = d.textbbox((0, 0), texto, font=letra)
    d.text((x + (tamano - (caja[2] - caja[0])) / 2 - caja[0], y + (tamano - (caja[3] - caja[1])) / 2 - caja[1]), texto, font=letra, fill=(6, 45, 40))
    return d


def marca(im, numero):
    d = ImageDraw.Draw(im)
    icono_marca(im, 80, 34, 48, 'CA')
    d.text((138, 46), 'Costear Agrícola 2.0', font=f('bold', 22), fill=TEXTO)
    d.text((139, 72), 'GESTIÓN AGROPECUARIA', font=f('semibold', 11), fill=TENUE2)
    etiqueta = f'{numero:02d} / 09'
    fe = f('semibold', 18)
    d.text((W - 80 - d.textlength(etiqueta, font=fe), 48), etiqueta, font=fe, fill=TENUE)
    # línea superior
    d.line((80, 104, W - 80, 104), fill=(255, 255, 255, 24), width=1)
    return d


def pie(im, texto_izq='Costear Agrícola 2.0 · Un archivo, toda la finca.', texto_der='Video explicativo'):
    d = ImageDraw.Draw(im)
    d.line((80, 842, W - 80, 842), fill=(255, 255, 255, 20), width=1)
    fp = f('regular', 15)
    d.text((80, 854), texto_izq, font=fp, fill=TENUE2)
    d.text((W - 80 - d.textlength(texto_der, font=fp), 854), texto_der, font=fp, fill=TENUE2)


def seccion(im, etiqueta, titulo, subtitulo):
    d = ImageDraw.Draw(im)
    ft = f('bold', 26)
    d.rounded_rectangle((80, 121, 96, 137), radius=3, fill=VERDE)
    d.text((108, 114), etiqueta.upper(), font=ft, fill=VERDE)
    d.text((80, 148), titulo, font=f('bold', 54), fill=TEXTO)
    parrafo(d, 80, 222, subtitulo, f('light', 27), VERDE_CLARO, 1280, 36)
    return d


def sombra_y_tarjeta(im, ruta, x, y, w, h, radio=20, etiqueta=None):
    # Sombra suave
    sombra = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sombra)
    sd.rounded_rectangle((x + 10, y + 16, x + w + 10, y + h + 16), radius=radio + 10, fill=(0, 0, 0, 125))
    sombra = sombra.filter(ImageFilter.GaussianBlur(18))
    im.alpha_composite(sombra)
    d = ImageDraw.Draw(im)
    # Marco claro
    d.rounded_rectangle((x - 10, y - 10, x + w + 10, y + h + 10), radius=radio + 8, fill=BLANCO_CARTA)
    d.rounded_rectangle((x - 6, y - 6, x + w + 6, y + h + 6), radius=radio + 4, outline=(190, 222, 211), width=2)
    # Captura
    cap = Image.open(ruta).convert('RGB')
    cap = cap.resize((w, h), Image.LANCZOS)
    mascara = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mascara).rounded_rectangle((0, 0, w - 1, h - 1), radius=radio, fill=255)
    im.paste(cap, (x, y), mascara)
    d = ImageDraw.Draw(im)
    if etiqueta:
        fe = f('semibold', 17)
        ancho = d.textlength(etiqueta, font=fe)
        d.rounded_rectangle((x, y - 40, x + ancho + 28, y - 8), radius=12, fill=(15, 68, 57), outline=(47, 107, 93), width=1)
        d.text((x + 14, y - 32), etiqueta, font=fe, fill=VERDE_CLARO)
    return d


def viñetas(d, x, y, ancho, items):
    nf = f('bold', 26)
    bt = f('regular', 20)
    for i, (titulo, cuerpo) in enumerate(items, 1):
        d.ellipse((x, y + 2, x + 34, y + 36), fill=VERDE)
        ftn = f('bold', 18)
        tw = d.textlength(str(i), font=ftn)
        d.text((x + 17 - tw / 2, y + 6), str(i), font=ftn, fill=(6, 45, 40))
        d.text((x + 50, y - 2), titulo, font=nf, fill=TEXTO)
        yy = y + 40
        yy = parrafo(d, x + 50, yy, cuerpo, bt, TENUE, ancho - 50, 27)
        y = yy + 26


def chips(d, x, y, items, tamano=18):
    fchip = f('semibold', tamano)
    for item in items:
        ancho = d.textlength(item, font=fchip)
        d.rounded_rectangle((x, y, x + ancho + 34, y + 46), radius=23, fill=(15, 68, 57), outline=(47, 107, 93), width=1)
        d.text((x + 17, y + 11), item, font=fchip, fill=VERDE_CLARO)
        x += ancho + 50
    return y + 46


def slide_simple(indice, etiqueta, titulo, subtitulo, captura, viñetas_items, caption, archivo=None):
    im = fondo()
    d = marca(im, indice + 1)
    seccion(im, etiqueta, titulo, subtitulo)
    ruta = os.path.join(CAPTURAS, captura)
    sombra_y_tarjeta(im, ruta, 650, 270, 870, 489)
    d = ImageDraw.Draw(im)
    viñetas(d, 80, 302, 540, viñetas_items)
    d = ImageDraw.Draw(im)
    d.text((650, 778), caption + ' · Datos de demostración', font=f('regular', 15), fill=TENUE2)
    pie(im)
    if archivo is None:
        archivo = f'{indice:02d}-{captura.replace(".png", "")}.png'
    im.convert('RGB').save(os.path.join(SALIDA, archivo), 'PNG')
    return im.convert('RGB')


def slide_doble(indice, etiqueta, titulo, subtitulo, izq, der, pills, caption_izq, caption_der, archivo):
    im = fondo()
    marca(im, indice + 1)
    seccion(im, etiqueta, titulo, subtitulo)
    y = 308
    sombra_y_tarjeta(im, os.path.join(CAPTURAS, izq[0]), 80, y, 700, 394, 18, etiqueta=izq[1])
    sombra_y_tarjeta(im, os.path.join(CAPTURAS, der[0]), 820, y, 700, 394, 18, etiqueta=der[1])
    d = ImageDraw.Draw(im)
    d.text((80, 716), caption_izq + ' · Datos de demostración', font=f('regular', 15), fill=TENUE2)
    d.text((820, 716), caption_der + ' · Datos de demostración', font=f('regular', 15), fill=TENUE2)
    chips(d, 80, 770, pills, 17)
    pie(im)
    im.convert('RGB').save(os.path.join(SALIDA, archivo), 'PNG')
    return im.convert('RGB')


def slide_portada():
    im = fondo()
    d = marca(im, 1)
    # Bloque de marca más grande, al estilo de la portada del manual
    d.rounded_rectangle((80, 148, 130, 198), radius=14, fill=VERDE)
    d.text((93, 157), 'CA', font=f('bold', 22), fill=(6, 45, 40))
    d.text((146, 148), 'Costear Agrícola', font=f('bold', 44), fill=TEXTO)
    d.text((147, 198), 'GESTIÓN AGROPECUARIA · VERSIÓN 2.0', font=f('semibold', 13), fill=TENUE2)
    d = ImageDraw.Draw(im)
    ft = f('semibold', 16)
    etiqueta = 'VIDEO EXPLICATIVO'
    ancho = d.textlength(etiqueta, font=ft)
    d.rounded_rectangle((80, 280, 80 + ancho + 30, 318), radius=19, fill=(15, 68, 57), outline=(47, 107, 93), width=1)
    d.text((95, 290), etiqueta, font=ft, fill=VERDE_CLARO)
    d.text((80, 344), 'De la finca,', font=f('bold', 78), fill=TEXTO)
    d.text((80, 430), 'al resultado.', font=f('bold', 78), fill=VERDE)
    parrafo(d, 80, 550, 'La gestión de su finca, de la producción al resultado, en un solo archivo.', f('light', 27), VERDE_CLARO, 660, 37)
    chips(d, 80, 665, ['Tablero y avisos', 'Fichas por arete', 'Excel + PDF'], 17)
    # Captura a la derecha
    sombra_y_tarjeta(im, os.path.join(CAPTURAS, 'tablero.png'), 800, 258, 720, 405, 18)
    d = ImageDraw.Draw(im)
    d.text((800, 678), 'Vista real del tablero · Datos de demostración', font=f('regular', 15), fill=TENUE2)
    pie(im, 'Costear Agrícola 2.0 · Gestión agropecuaria', 'Video explicativo' + (f' · {DURACION}' if DURACION else ''))
    im.convert('RGB').save(os.path.join(SALIDA, '00-portada.png'), 'PNG')
    return im.convert('RGB')


def slide_cierre():
    im = fondo()
    marca(im, 9)
    d = seccion(im, '09 · Cierre', 'Menos hojas de cálculo.', 'Mejores decisiones.')
    # El mensaje principal se dibuja más grande que el título estándar
    # (se sobrescribe solo la zona izquierda para dar fuerza al cierre)
    d.rounded_rectangle((80, 286, 780, 470), radius=20, fill=(4, 24, 21, 190))
    d = ImageDraw.Draw(im)
    d.text((108, 304), 'Un archivo.', font=f('bold', 62), fill=TEXTO)
    d.text((108, 378), 'Toda la finca.', font=f('bold', 62), fill=VERDE)
    parrafo(d, 80, 520, 'Funciona sin internet, cuida sus datos en el equipo y le permite descargar un respaldo JSON validado.', f('light', 27), VERDE_CLARO, 700, 37)
    chips(d, 80, 646, ['Sin internet', 'Datos en su equipo', 'Respaldo JSON', 'Excel + PDF'], 17)
    sombra_y_tarjeta(im, os.path.join(CAPTURAS, 'inicio.png'), 850, 272, 670, 377, 18)
    d = ImageDraw.Draw(im)
    d.text((850, 661), 'Costear Agrícola 2.0 · Datos de demostración', font=f('regular', 15), fill=TENUE2)
    pie(im, 'Costear Agrícola 2.0 · Gestión agropecuaria', 'Gracias por acompañarnos')
    im.convert('RGB').save(os.path.join(SALIDA, '08-cierre.png'), 'PNG')
    return im.convert('RGB')


def main():
    os.makedirs(SALIDA, exist_ok=True)
    imagenes = []
    imagenes.append(slide_portada())
    imagenes.append(slide_simple(
        1, '02 · Tablero', 'Todo en un solo vistazo',
        'Ingresos, costos, resultado, caja, cartera y avisos de la finca, con el período y la finca que usted elija.',
        'tablero.png',
        [
            ('Indicadores del período', 'Resultado, margen, caja, por cobrar, por pagar e inventario valorizado.'),
            ('Avisos con acción', 'Stock bajo, mantenimiento, cobros vencidos y producción real pendiente.'),
            ('Operación diaria', 'Acciones rápidas que abren el formulario que necesita registrar.'),
        ],
        'Módulo Tablero'
    ))
    imagenes.append(slide_simple(
        2, '03 · Siembra', 'Cada lote, con su costo real',
        'Del insumo al costo por hectárea y por kilo, con estructura por rubro y producción real frente a la proyectada.',
        'siembra.png',
        [
            ('Costo por lote', 'Mano de obra, insumos, maquinaria, riego y servicios, con costo por hectárea y por kilo.'),
            ('Etapas biológicas', 'Presiembra, siembra, mantenimiento y cosecha para leer los centros de costo.'),
            ('Producción real', 'La cosecha registrada reemplaza la proyección y muestra el costo real por kilo.'),
        ],
        'Módulo Siembra y cultivos'
    ))
    imagenes.append(slide_doble(
        3, '04 · Ganadería', 'Engorde y ordeño, con números claros',
        'Dos actividades, dos costos que debe conocer para decidir: ganancia media diaria y costo por litro.',
        ('engorde.png', 'ENGORDE'),
        ('ordeno.png', 'ORDEÑO'),
        ['Ganancia media diaria', 'Margen por corral', 'Costo por litro', 'Litros por vaca'],
        'Engorde y semovientes', 'Ordeño y lechería', '03-ganaderia.png'
    ))
    imagenes.append(slide_simple(
        4, '05 · Fichas de animales', 'Cada animal cuenta',
        'Trazabilidad individual por arete: pesajes, sanidad, reproducción, alimentación y salidas.',
        'animales.png',
        [
            ('Ficha completa', 'Raza, sexo, categoría, peso, estado e historial del animal.'),
            ('Eventos con costo', 'Los costos de sanidad o alimentación se cargan automáticamente al corral.'),
            ('Sincronía con el corral', 'Cabezas, peso promedio y estado se actualizan al registrar cada evento.'),
        ],
        'Módulo Fichas de animales',
        archivo='04-fichas.png'
    ))
    imagenes.append(slide_simple(
        5, '06 · Inventario y recetas', 'La bodega, bajo control',
        'Existencias a costo promedio, movimientos en kardex y recetas que descuentan insumos sin permitir stock negativo.',
        'inventario.png',
        [
            ('Costo promedio y kardex', 'Entradas, salidas y ajustes por conteo físico con saldo histórico.'),
            ('Recetas de aplicación', 'Una mezcla reutilizable que descuenta varios insumos y carga el costo al lote.'),
            ('Alertas de mínimo', 'Stock bajo o agotado para reponer a tiempo y evitar paradas.'),
        ],
        'Módulo Inventario y bodega'
    ))
    imagenes.append(slide_doble(
        6, '07 · Personal y costos', 'Nómina y centros de costo',
        'Personal, adelantos, gastos por etapa y la lectura gerencial NIC 41 en una misma operación.',
        ('nomina.png', 'PERSONAL Y NÓMINA'),
        ('costos.png', 'CENTROS DE COSTO · NIC 41'),
        ['Planillas', 'Adelantos', 'UAB (450 kg)', 'Valor razonable'],
        'Personal y nómina', 'Centros de costo', '06-nomina-costos.png'
    ))
    imagenes.append(slide_doble(
        7, '08 · Ventas e informes', 'Información que se convierte en decisiones',
        'Compras, gastos y ventas alimentan inventario y cartera. Los informes salen en Excel o PDF.',
        ('ventas.png', 'VENTAS'),
        ('reportes.png', 'INFORMES'),
        ['Excel', 'PDF', 'Libro de 19 hojas', 'Respaldo'],
        'Ventas e ingresos', 'Informes y exportación', '07-informes.png'
    ))
    imagenes.append(slide_cierre())
    # Miniaturas de control
    contact = Image.new('RGB', (3 * 520 + 40, 3 * 300 + 40), (230, 236, 233))
    cd = ImageDraw.Draw(contact)
    for i, im in enumerate(imagenes):
        thumb = im.resize((520, 293), Image.LANCZOS)
        x = 10 + (i % 3) * 530
        y = 10 + (i // 3) * 305
        contact.paste(thumb, (x, y))
    contact.save(os.path.join(BASE, 'contacto-slides.jpg'), 'JPEG', quality=85)
    print('Diapositivas:', len(imagenes))
    for archivo in sorted(os.listdir(SALIDA)):
        if archivo.endswith('.png'):
            print(archivo, os.path.getsize(os.path.join(SALIDA, archivo)), 'bytes')


if __name__ == '__main__':
    main()
