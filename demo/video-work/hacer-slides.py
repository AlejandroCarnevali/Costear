from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os

W, H = 1280, 720
BASE = r'C:\Users\aleja\Desktop\REA\costear\demo\video-work'
SHOTS = os.path.join(BASE, 'shots')
OUT = os.path.join(BASE, 'slides')
os.makedirs(OUT, exist_ok=True)

FONT = r'C:\Windows\Fonts\segoeui.ttf'
FONT_B = r'C:\Windows\Fonts\segoeuib.ttf'
FONT_SB = r'C:\Windows\Fonts\seguisb.ttf'

def f(size, bold=False, semibold=False):
    return ImageFont.truetype(FONT_B if bold else (FONT_SB if semibold else FONT), size)

def wrap(draw, texto, fuente, ancho):
    palabras = texto.split()
    lineas, actual = [], ''
    for p in palabras:
        prueba = (actual + ' ' + p).strip()
        if draw.textlength(prueba, font=fuente) <= ancho:
            actual = prueba
        else:
            if actual:
                lineas.append(actual)
            actual = p
    if actual:
        lineas.append(actual)
    return lineas

def gradiente(w, h, arriba, abajo):
    img = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        k = y / max(1, h - 1)
        c = tuple(int(arriba[i] * (1 - k) + abajo[i] * k) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    return img

def overlay_sombra(img, caja, radio=18, sombra=22):
    capa = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.rounded_rectangle((caja[0] + sombra // 2, caja[1] + sombra // 2, caja[2] + sombra // 2, caja[3] + sombra // 2),
                        radius=radio, fill=(0, 0, 0, 105))
    capa = capa.filter(ImageFilter.GaussianBlur(sombra / 2))
    img.alpha_composite(capa)

def slide_foto(origen, titulo, bullets, numero, total=10, recortar=True):
    # Panel izquierdo editorial + captura enmarcada a la derecha.
    base = gradiente(W, H, (7, 42, 38), (4, 19, 26)).convert('RGBA')
    panel = Image.new('RGBA', (300, H), (6, 34, 32, 255))
    base.alpha_composite(panel, (0, 0))
    d = ImageDraw.Draw(base)

    # Marca.
    d.rounded_rectangle((34, 30, 82, 78), radius=12, fill=(45, 212, 171, 255))
    d.text((48, 40), 'C', font=f(24, bold=True), fill=(6, 45, 40, 255))
    d.text((94, 32), 'Costear', font=f(25, bold=True), fill=(255, 255, 255, 255))
    d.text((96, 64), 'DEMO GUIADA', font=f(10, bold=True), fill=(150, 215, 195, 255))

    # Paso y título.
    d.text((36, 170), f'{numero:02d} / {total:02d}', font=f(12, bold=True), fill=(45, 212, 171, 255))
    d.rectangle((36, 192, 78, 196), fill=(45, 212, 171, 255))
    fuente_t = f(29, bold=True)
    lineas = wrap(d, titulo, fuente_t, 232)
    y = 220
    for linea in lineas:
        d.text((36, y), linea, font=fuente_t, fill=(255, 255, 255, 255))
        y += 36
    y += 18
    for b in bullets:
        d.ellipse((38, y + 7, 46, y + 15), fill=(45, 212, 171, 255))
        for linea in wrap(d, b, f(14), 214):
            d.text((58, y), linea, font=f(14), fill=(210, 235, 226, 255))
            y += 19
        y += 12

    d.text((36, 658), 'Costear · Demo', font=f(11, bold=True), fill=(110, 170, 155, 255))

    # Captura.
    foto = Image.open(origen).convert('RGB')
    if recortar:
        foto = foto.crop((240, 0, 1280, 720))
    ancho, alto = (900, 623) if recortar else (900, 506)
    foto = foto.resize((ancho, alto), Image.LANCZOS).convert('RGBA')
    x, y0 = 330, 64 if recortar else 107

    sombra = Image.new('RGBA', (ancho + 28, alto + 28), (0, 0, 0, 0))
    ds = ImageDraw.Draw(sombra)
    ds.rounded_rectangle((14, 14, ancho + 14, alto + 14), radius=14, fill=(0, 0, 0, 120))
    sombra = sombra.filter(ImageFilter.GaussianBlur(12))
    base.alpha_composite(sombra, (x - 14, y0 - 14))

    mascara = Image.new('L', (ancho, alto), 0)
    ImageDraw.Draw(mascara).rounded_rectangle((0, 0, ancho, alto), radius=12, fill=255)
    base.paste(foto, (x, y0), mascara)
    d.rounded_rectangle((x, y0, x + ancho, y0 + alto), radius=12, outline=(80, 170, 150, 180), width=1)
    d.rectangle((x, y0 + alto + 10, x + ancho, y0 + alto + 14), fill=(45, 212, 171, 255))
    return base.convert('RGB')

def slide_titulo():
    base = gradiente(W, H, (7, 42, 38), (4, 19, 26)).convert('RGBA')
    d = ImageDraw.Draw(base)
    # Círculos decorativos.
    for (x, y, r, a) in [(1040, 90, 260, 26), (1140, 610, 220, 20), (170, 610, 150, 18)]:
        capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        dc = ImageDraw.Draw(capa)
        dc.ellipse((x - r, y - r, x + r, y + r), fill=(45, 212, 171, a))
        base.alpha_composite(capa)
    d.rounded_rectangle((64, 58, 126, 120), radius=18, fill=(45, 212, 171, 255))
    d.text((83, 70), 'C', font=f(36, bold=True), fill=(6, 45, 40, 255))
    d.text((144, 66), 'Costear', font=f(34, bold=True), fill=(255, 255, 255, 255))
    d.text((146, 104), 'COSTOS Y GESTIÓN', font=f(12, bold=True), fill=(150, 215, 195, 255))

    d.text((64, 220), 'Demo guiada', font=f(20, bold=True), fill=(45, 212, 171, 255))
    d.text((64, 254), 'Prueba todo el sistema', font=f(62, bold=True), fill=(255, 255, 255, 255))
    d.text((64, 326), 'con datos ya conectados', font=f(62, bold=True), fill=(45, 212, 171, 255))
    d.text((64, 424), 'Compras · Inventarios · Costos · Producción · Ventas · Nómina · Contabilidad',
           font=f(19), fill=(205, 230, 222, 255))

    pills = ['25 módulos activos', '83 facturas', '145 asientos', 'Nómina por generar']
    x = 64
    for p in pills:
        tw = d.textlength(p, font=f(14, bold=True))
        d.rounded_rectangle((x, 486, x + tw + 34, 524), radius=19, fill=(17, 62, 54, 255),
                            outline=(70, 170, 145, 255), width=1)
        d.text((x + 17, 496), p, font=f(14, bold=True), fill=(225, 248, 240, 255))
        x += tw + 48

    d.text((64, 650), 'abrir-demo.cmd  ·  demo@costear.test  ·  demo1234',
           font=f(15, semibold=True), fill=(150, 205, 190, 255))
    d.rectangle((0, H - 6, W, H), fill=(45, 212, 171, 255))
    return base.convert('RGB')

def slide_cierre():
    base = gradiente(W, H, (7, 42, 38), (4, 19, 26)).convert('RGBA')
    d = ImageDraw.Draw(base)
    capa = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    dc = ImageDraw.Draw(capa)
    dc.ellipse((860, -180, 1480, 440), fill=(45, 212, 171, 36))
    base.alpha_composite(capa)
    d.rounded_rectangle((64, 58, 126, 120), radius=18, fill=(45, 212, 171, 255))
    d.text((83, 70), 'C', font=f(36, bold=True), fill=(6, 45, 40, 255))
    d.text((144, 66), 'Costear', font=f(34, bold=True), fill=(255, 255, 255, 255))
    d.text((146, 104), 'COSTOS Y GESTIÓN', font=f(12, bold=True), fill=(150, 215, 195, 255))

    d.text((64, 220), 'Todo conectado', font=f(66, bold=True), fill=(255, 255, 255, 255))
    d.text((64, 300), 'Una sola operación, de la compra al balance.',
           font=f(26), fill=(200, 230, 220, 255))
    lineas = [
        'Requisición → compra → inventario → producción → venta',
        'Gastos, nómina y depreciación → CIF → costo del producto',
        'Ventas, cobros, CxP y conciliación → contabilidad',
    ]
    y = 390
    for l in lineas:
        d.ellipse((66, y + 10, 78, y + 22), fill=(45, 212, 171, 255))
        d.text((92, y), l, font=f(20, semibold=True), fill=(225, 245, 238, 255))
        y += 44

    d.rounded_rectangle((64, 566, 520, 616), radius=14, fill=(45, 212, 171, 255))
    d.text((86, 579), 'Abrir demo:  abrir-demo.cmd', font=f(17, bold=True), fill=(6, 45, 40, 255))
    d.text((64, 650), 'Guía de 24 comprobaciones  ·  reinicia los datos cuando quieras',
           font=f(14), fill=(150, 205, 190, 255))
    d.rectangle((0, H - 6, W, H), fill=(45, 212, 171, 255))
    return base.convert('RGB')

fotos = [
    ('01-demo.png', 'Abre la demo', ['Ejecuta abrir-demo.cmd', 'Credenciales demo@costear.test / demo1234']),
    ('02-panel.png', 'Centro de control', ['Dinero, cartera, ventas y cobros del mes', 'Chip Demo y 25 módulos activos']),
    ('03-requisiciones.png', 'Requisiciones', ['Solicitud → aprobación → orden de compra', 'Convertir no mueve stock ni CxP']),
    ('04-compras.png', 'Compras e inventarios', ['Compra mixta: mercancía + insumo', 'Kardex y costo actualizado']),
    ('05-costos.png', 'Costos y CIF', ['Gastos + nómina + depreciación', 'Prorrateo al costo por hora']),
    ('06-produccion.png', 'Producción y calidad', ['Consume la receta y descuenta insumos', 'Lote terminado con control de calidad']),
    ('07-ventas.png', 'Ventas y factura electrónica', ['Contado, crédito y límite de crédito', 'FE-FACT-0082 con PDF']),
    ('08-contabilidad.png', 'Contabilidad gerencial', ['Asientos automáticos que cuadran', 'Activo = pasivo + patrimonio']),
]

# Orden de las capturas reales.
origenes = [
    os.path.join(SHOTS, '014-97261.png'),
    os.path.join(SHOTS, '051-208054.png'),
    os.path.join(SHOTS, '009-155404.png'),
    os.path.join(SHOTS, '047-192629.png'),
    os.path.join(SHOTS, '008-184661.png'),
    os.path.join(SHOTS, '011-187291.png'),
    os.path.join(SHOTS, '007-135407.png'),
    os.path.join(SHOTS, '029-158717.png'),
]

slide_titulo().save(os.path.join(OUT, '00-intro.png'))
for i, ((nombre, titulo, bullets), origen) in enumerate(zip(fotos, origenes), start=1):
    slide_foto(origen, titulo, bullets, i, recortar=(i != 1)).save(os.path.join(OUT, nombre))
slide_cierre().save(os.path.join(OUT, '09-cierre.png'))
print('slides listos')
