# Genera MANUAL-DE-USO.pdf a partir del HTML, con maquetación A4 y Pillow.
from lxml import html as LH
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, re, math

BASE = os.path.dirname(os.path.abspath(__file__))
HTML = os.path.join(BASE, 'manual.html')
PDF = os.path.join(BASE, 'Costear-Agricola-2.0-Manual-de-uso-y-bondades.pdf')
W, H = 1240, 1754
MARGEN_X, MARGEN_Y = 88, 78
CONTENIDO = W - 2 * MARGEN_X
FUENTE = r'C:\Windows\Fonts\segoeui.ttf'
FUENTE_B = r'C:\Windows\Fonts\segoeuib.ttf'
FUENTE_SB = r'C:\Windows\Fonts\seguisb.ttf'
FUENTE_MONO = r'C:\Windows\Fonts\consola.ttf'
VERDE = (14, 107, 89)
VERDE2 = (45, 212, 171)
TINTA = (11, 32, 41)
TINTA2 = (54, 84, 90)
TENUE = (111, 137, 141)
LINEA = (215, 230, 224)
FONDO_NOTA = (239, 250, 245)
FONDO_PELIGRO = (255, 245, 244)
AMBAR = (154, 106, 20)
ROJO = (168, 59, 59)

def f(size, bold=False, semibold=False, mono=False):
    ruta = FUENTE_MONO if mono else (FUENTE_B if bold else (FUENTE_SB if semibold else FUENTE))
    return ImageFont.truetype(ruta, size)

def limpiar(t):
    if not t: return ''
    return re.sub(r'\s+', ' ', t.replace('\u00a0', ' ')).strip()

def runs_de(el):
    runs = []
    if el.text: runs.append([el.text, False, False])
    for ch in el:
        if ch.tag in ('script','style'): continue
        txt = ch.text or ''
        bold = ch.tag in ('strong','b')
        mono = ch.tag == 'code'
        if txt: runs.append([txt, bold, mono])
        if ch.tail: runs.append([ch.tail, False, False])
    # Unir y normalizar
    salida = []
    for txt, bold, mono in runs:
        txt = re.sub(r'\s+', ' ', txt)
        if not txt: continue
        salida.append([txt, bold, mono])
    return salida

def tokens_de(el):
    toks = []
    for txt, bold, mono in runs_de(el):
        partes = re.split(r'(\s+)', txt)
        for p in partes:
            if p == '': continue
            if p.isspace(): toks.append([' ', bold, mono])
            else: toks.append([p, bold, mono])
    return toks

def ancho_texto(d, txt, fuente):
    return d.textlength(txt, font=fuente)

def tokens_texto(txt, bold=False):
    toks = []
    for p in re.split(r'(\s+)', txt):
        if p == '': continue
        toks.append([' ', bold, False] if p.isspace() else [p, bold, False])
    return toks

def envolver(d, toks, size, ancho, bold=False, mono=False):
    lineas, actual, usado = [], [], 0.0
    for tok, b, m in toks:
        fuente = f(size, bold=(bold or b), mono=(mono or m))
        if tok == ' ':
            if actual:
                actual.append([tok, fuente])
                usado += ancho_texto(d, ' ', fuente)
            continue
        w = ancho_texto(d, tok, fuente)
        if actual and usado + w > ancho:
            while actual and actual[-1][0] == ' ':
                actual.pop()
            lineas.append(actual)
            actual, usado = [], 0.0
        if not actual and tok == ' ':
            continue
        actual.append([tok, fuente])
        usado += w
    if actual:
        while actual and actual[-1][0] == ' ':
            actual.pop()
        lineas.append(actual)
    return lineas or [[]]

def dibujar_linea(d, x, y, linea):
    for tok, fuente in linea:
        d.text((x, y), tok, font=fuente, fill=TINTA)
        x += ancho_texto(d, tok, fuente)

class Doc:
    def __init__(self):
        self.paginas = []
        self.inicio_capitulos = []
        self.nueva()

    def nueva(self):
        self.img = Image.new('RGB', (W, H), 'white')
        self.d = ImageDraw.Draw(self.img)
        self.y = MARGEN_Y
        self.paginas.append(self.img)

    def salto(self):
        self.nueva()

    def espacio(self, n):
        self.y += n

    def asegurar(self, alto):
        if self.y + alto > H - MARGEN_Y - 18:
            self.nueva()

    def pie(self, numero, total=None):
        # El pie definitivo se dibuja al final, cuando se conoce el total.
        pass

    def cabecera(self, seccion=''):
        d = self.d
        d.rectangle((0, 0, W, 10), fill=VERDE2)
        d.text((MARGEN_X, 30), 'COSTEAR', font=f(13, bold=True), fill=VERDE)
        if seccion:
            ancho = ancho_texto(d, seccion, f(12))
            d.text((W - MARGEN_X - ancho, 30), seccion, font=f(12), fill=TENUE)

    def parrafo(self, el, size=20, color=TINTA2, espacio=9, sangria=0):
        toks = tokens_de(el)
        lineas = envolver(self.d, toks, size, CONTENIDO - sangria)
        alto = len(lineas) * int(size * 1.48)
        self.asegurar(alto)
        for linea in lineas:
            x = MARGEN_X + sangria
            for tok, fuente in linea:
                self.d.text((x, self.y), tok, font=fuente, fill=color)
                x += ancho_texto(self.d, tok, fuente)
            self.y += int(size * 1.48)
        self.y += espacio

    def titulo(self, numero, titulo):
        self.nueva()
        self.cabecera(f'Sección {numero:02d}')
        self.d.text((MARGEN_X, self.y + 6), f'SECCIÓN {numero:02d}', font=f(15, bold=True), fill=VERDE2)
        self.y += 32
        lineas = envolver(self.d, tokens_texto(titulo, True), 42, CONTENIDO)
        for linea in lineas:
            x = MARGEN_X
            for tok, fuente in linea:
                self.d.text((x, self.y), tok, font=fuente, fill=TINTA)
                x += ancho_texto(self.d, tok, fuente)
            self.y += 48
        self.y += 6
        self.d.line((MARGEN_X, self.y, W - MARGEN_X, self.y), fill=LINEA, width=2)
        self.y += 20

    def subtitulo(self, texto):
        self.asegurar(70)
        self.y += 8
        self.d.text((MARGEN_X, self.y), texto, font=f(25, bold=True), fill=VERDE)
        self.y += 38

    def vineta(self, el, numero=None):
        toks = tokens_de(el)
        lineas = envolver(self.d, toks, 19, CONTENIDO - 34)
        alto = len(lineas) * 28
        self.asegurar(alto + 4)
        if numero is None:
            self.d.ellipse((MARGEN_X + 4, self.y + 9, MARGEN_X + 12, self.y + 17), fill=VERDE2)
        else:
            self.d.text((MARGEN_X + 2, self.y), f'{numero}.', font=f(18, bold=True), fill=VERDE)
        x0 = MARGEN_X + 30
        for linea in lineas:
            x = x0
            for tok, fuente in linea:
                self.d.text((x, self.y), tok, font=fuente, fill=TINTA2)
                x += ancho_texto(self.d, tok, fuente)
            self.y += 28
        self.y += 2

    def lista(self, el):
        orden = el.tag == 'ol'
        for i, li in enumerate(el.xpath('./li'), 1):
            self.vineta(li, i if orden else None)
        self.y += 6

    def caja(self, texto_el, tipo='nota'):
        toks = tokens_de(texto_el)
        lineas = envolver(self.d, toks, 18, CONTENIDO - 46)
        alto = len(lineas) * 27 + 26
        self.asegurar(alto + 8)
        fondo = FONDO_PELIGRO if tipo == 'peligro' else FONDO_NOTA
        borde = (240, 211, 207) if tipo == 'peligro' else (207, 234, 222)
        acento = ROJO if tipo == 'peligro' else VERDE2
        self.d.rounded_rectangle((MARGEN_X, self.y, W - MARGEN_X, self.y + alto), radius=10,
                                 fill=fondo, outline=borde, width=1)
        self.d.rectangle((MARGEN_X, self.y, MARGEN_X + 5, self.y + alto), fill=acento)
        y = self.y + 13
        for linea in lineas:
            x = MARGEN_X + 20
            for tok, fuente in linea:
                self.d.text((x, y), tok, font=fuente, fill=(90, 55, 48) if tipo == 'peligro' else (37, 90, 78))
                x += ancho_texto(self.d, tok, fuente)
            y += 27
        self.y += alto + 12

    def pasos(self, el):
        items = el.xpath('./ol/li')
        # Medir alto aproximado
        lineas_total = 0
        medidas = []
        for li in items:
            ls = envolver(self.d, tokens_de(li), 18, CONTENIDO - 90)
            medidas.append(ls)
            lineas_total += len(ls)
        alto = lineas_total * 27 + 30 + len(items) * 4
        self.asegurar(alto + 8)
        self.d.rounded_rectangle((MARGEN_X, self.y, W - MARGEN_X, self.y + alto), radius=10,
                                 fill=(247, 251, 249), outline=LINEA, width=1)
        y = self.y + 14
        for i, lineas in enumerate(medidas, 1):
            self.d.ellipse((MARGEN_X + 16, y + 2, MARGEN_X + 34, y + 20), fill=VERDE)
            self.d.text((MARGEN_X + 21, y), str(i), font=f(13, bold=True), fill='white')
            x = MARGEN_X + 46
            for linea in lineas:
                xx = x
                for tok, fuente in linea:
                    self.d.text((xx, y), tok, font=fuente, fill=TINTA2)
                    xx += ancho_texto(self.d, tok, fuente)
                y += 27
        self.y += alto + 12

    def kpis(self, el):
        tarjetas = el.xpath('./div[contains(@class,"kpi")]')
        if not tarjetas: return
        ancho = (CONTENIDO - 20) / max(1, len(tarjetas))
        alto = 90
        self.asegurar(alto + 10)
        for i, t in enumerate(tarjetas):
            x = MARGEN_X + i * (ancho + 10)
            self.d.rounded_rectangle((x, self.y, x + ancho, self.y + alto), radius=10,
                                     fill=(248, 252, 250), outline=LINEA, width=1)
            span = t.xpath('./span')
            b = t.xpath('./b')
            if span:
                self.d.text((x + 12, self.y + 12), limpiar(span[0].text_content()).upper(), font=f(11, bold=True), fill=TENUE)
            if b:
                self.d.text((x + 12, self.y + 38), limpiar(b[0].text_content()), font=f(27, bold=True), fill=VERDE)
        self.y += alto + 14

    def tabla(self, el):
        filas = el.xpath('./thead/tr|./tbody/tr')
        if not filas: return
        matriz = []
        for tr in filas:
            celdas = []
            for c in tr.xpath('./th|./td'):
                celdas.append((limpiar(c.text_content()), c.tag == 'th'))
            matriz.append(celdas)
        ncol = max(len(f) for f in matriz)
        # Anchos por contenido
        pesos = []
        for c in range(ncol):
            maxw = 1
            for fila in matriz:
                if c < len(fila):
                    maxw = max(maxw, ancho_texto(self.d, fila[c][0], f(17)))
            pesos.append(min(maxw, 300))
        total = sum(pesos) or 1
        anchos = [max(85, CONTENIDO * p / total) for p in pesos]
        factor = CONTENIDO / sum(anchos)
        anchos = [a * factor for a in anchos]

        def alto_fila(fila):
            alto = 20
            for c, (txt, th) in enumerate(fila):
                lineas = envolver(self.d, tokens_texto(txt, th), 17, anchos[c] - 12)
                alto = max(alto, len(lineas) * 24 + 10)
            return alto

        self.asegurar(60)
        for idx_fila, fila in enumerate(matriz):
            alto = alto_fila(fila)
            if self.y + alto > H - MARGEN_Y - 16:
                self.nueva()
                self.cabecera('')
            x = MARGEN_X
            for c in range(ncol):
                txt, th = fila[c] if c < len(fila) else ('', False)
                if idx_fila == 0 and th:
                    self.d.rectangle((x, self.y, x + anchos[c], self.y + alto), fill=(234, 245, 240), outline=LINEA, width=1)
                else:
                    self.d.rectangle((x, self.y, x + anchos[c], self.y + alto), fill=(250, 253, 252) if idx_fila % 2 else 'white', outline=LINEA, width=1)
                lineas = envolver(self.d, tokens_texto(txt, th), 17, anchos[c] - 12)
                yy = self.y + 6
                for linea in lineas:
                    xx = x + 6
                    for tok, fuente in linea:
                        self.d.text((xx, yy), tok, font=fuente, fill=(20, 75, 64) if th else TINTA2)
                        xx += ancho_texto(self.d, tok, fuente)
                    yy += 24
                x += anchos[c]
            self.y += alto
        self.y += 12

    def figura(self, el):
        img_el = el.xpath('./img')
        cap = el.xpath('./figcaption')
        if not img_el: return
        ruta = os.path.join(BASE, img_el[0].get('src', ''))
        if not os.path.exists(ruta): return
        im = Image.open(ruta).convert('RGB')
        ancho = CONTENIDO
        alto = int(im.height * ancho / im.width)
        max_alto = 540
        if alto > max_alto:
            alto = max_alto
            ancho = int(im.width * alto / im.height)
        caption = limpiar(cap[0].text_content()) if cap else ''
        cap_lineas = envolver(self.d, tokens_texto(caption), 14, CONTENIDO) if caption else []
        total = alto + 14 + len(cap_lineas) * 20
        self.asegurar(total + 8)
        x = MARGEN_X + (CONTENIDO - ancho) / 2
        self.img.paste(im.resize((ancho, alto), Image.LANCZOS), (int(x), self.y))
        self.d.rectangle((int(x), self.y, int(x + ancho), self.y + alto), outline=LINEA, width=1)
        self.y += alto + 6
        for linea in cap_lineas:
            xx = MARGEN_X
            for tok, fuente in linea:
                self.d.text((xx, self.y), tok, font=fuente, fill=TENUE)
                xx += ancho_texto(self.d, tok, fuente)
            self.y += 20
        self.y += 10

    def bloque(self, el, numero):
        tag = el.tag
        cls = el.get('class', '')
        if tag == 'h3':
            self.subtitulo(limpiar(el.text_content()))
        elif tag == 'p':
            self.parrafo(el)
        elif tag == 'ul' or tag == 'ol':
            self.lista(el)
        elif tag == 'table':
            self.tabla(el)
        elif tag == 'figure':
            self.figura(el)
        elif tag == 'div' and 'figura' in cls:
            self.figura(el)
        elif tag == 'div' and 'nota' in cls:
            self.caja(el, 'nota')
        elif tag == 'div' and 'peligro' in cls:
            self.caja(el, 'peligro')
        elif tag == 'div' and 'pasos' in cls:
            self.pasos(el)
        elif tag == 'div' and 'kpi-rejilla' in cls:
            self.kpis(el)

    def capitulo(self, seccion, numero):
        h2 = seccion.xpath('./h2')
        titulo = limpiar(h2[0].text_content()) if h2 else ''
        self.inicio_capitulos.append((numero, len(self.paginas) + 1))
        self.titulo(numero, titulo)
        for el in seccion:
            if el.tag in ('h2','div') and el.get('class') == 'capitulo__numero':
                continue
            if el.tag == 'h2': continue
            self.bloque(el, numero)
        self.pie(len(self.paginas))


doc = Doc()
# Portada Costear Agrícola 2.0
d = doc.d
for y in range(H):
    k = y / H
    c = (int(7 * (1 - k) + 10 * k), int(35 * (1 - k) + 52 * k), int(31 * (1 - k) + 40 * k))
    d.line((0, y, W, y), fill=c)
d.ellipse((W - 430, -180, W + 220, 420), fill=(20, 78, 65))
d.ellipse((-160, H - 380, 300, H + 180), fill=(13, 62, 52))
d.rounded_rectangle((MARGEN_X, 92, MARGEN_X + 92, 184), radius=22, fill=VERDE2)
d.text((MARGEN_X + 18, 113), 'CA', font=f(36, bold=True), fill=(6, 45, 40))
d.text((MARGEN_X + 112, 100), 'Costear Agrícola', font=f(40, bold=True), fill='white')
d.text((MARGEN_X + 114, 150), 'GESTIÓN AGROPECUARIA · VERSIÓN 2.0', font=f(13, bold=True), fill=(159, 211, 197))
d.rounded_rectangle((MARGEN_X, 292, MARGEN_X + 470, 334), radius=14, fill=(15, 68, 57), outline=(47, 107, 93))
d.text((MARGEN_X + 16, 303), 'MANUAL DE USO Y BONDADES · DICIEMBRE 2026', font=f(13, bold=True), fill=(143, 232, 212))
d.text((MARGEN_X, 360), 'De la finca,', font=f(72, bold=True), fill='white')
d.text((MARGEN_X, 448), 'al resultado.', font=f(72, bold=True), fill=VERDE2)
d.text((MARGEN_X, 566), 'Tablero, multifinca, siembra, engorde, ordeño, fichas de animales,', font=f(20), fill=(195, 221, 213))
d.text((MARGEN_X, 600), 'cosecha y beneficio, inventario con recetas, nómina, centros de costo', font=f(20), fill=(195, 221, 213))
d.text((MARGEN_X, 634), 'y NIC 41, informes Excel/PDF y respaldo. Todo en un solo archivo.', font=f(20), fill=(195, 221, 213))
ruta_captura = os.path.join(BASE, 'capturas', 'tablero.png')
y_img = 700
if os.path.exists(ruta_captura):
    im = Image.open(ruta_captura).convert('RGB')
    ancho_img = CONTENIDO
    alto_img = int(im.height * ancho_img / im.width)
    im = im.resize((ancho_img, alto_img), Image.LANCZOS)
    mascara = Image.new('L', (ancho_img, alto_img), 0)
    ImageDraw.Draw(mascara).rounded_rectangle((0, 0, ancho_img - 1, alto_img - 1), radius=22, fill=255)
    d.rounded_rectangle((MARGEN_X - 8, y_img - 8, MARGEN_X + ancho_img + 8, y_img + alto_img + 8), radius=28, fill=(5, 25, 22))
    doc.img.paste(im, (MARGEN_X, y_img), mascara)
    d.rounded_rectangle((MARGEN_X, y_img, MARGEN_X + ancho_img, y_img + alto_img), radius=22, outline=(42, 126, 105), width=2)
    y_final = y_img + alto_img + 46
else:
    y_final = 1000
pills = ['Tablero y avisos', 'Fichas por arete', 'Inventario y recetas', 'NIC 41', 'Excel + PDF']
x = MARGEN_X
for p in pills:
    tw = ancho_texto(d, p, f(13, bold=True))
    d.rounded_rectangle((x, y_final, x + tw + 26, y_final + 38), radius=12, fill=(15, 68, 57), outline=(47, 107, 93))
    d.text((x + 13, y_final + 10), p, font=f(13, bold=True), fill=(185, 228, 216))
    x += tw + 38
d.text((MARGEN_X, H - 100), 'Alejandro Carnevali · © 2026 · Todos los derechos reservados', font=f(14), fill=(121, 179, 164))

# Créditos y capítulos
cred = LH.fromstring(open(HTML, encoding='utf-8').read()).xpath('//section[contains(@class,"creditos")]')[0]
doc.nueva(); doc.cabecera('Antes de empezar')
for el in cred:
    if el.tag == 'h2':
        doc.subtitulo(limpiar(el.text_content()))
    elif el.tag == 'p':
        doc.parrafo(el, size=19)
    elif el.tag == 'hr':
        doc.y += 8; doc.d.line((MARGEN_X, doc.y, W-MARGEN_X, doc.y), fill=LINEA); doc.y += 14
    elif el.tag == 'div' and 'aviso-legal' in el.get('class',''):
        doc.caja(el, 'nota')
    elif el.tag == 'div' and 'kpi-rejilla' in el.get('class',''):
        doc.kpis(el)
    elif el.tag == 'div' and 'nota' in el.get('class',''):
        doc.caja(el, 'nota')
    elif el.tag == 'h3':
        doc.subtitulo(limpiar(el.text_content()))
    elif el.tag == 'table':
        doc.tabla(el)
doc.pie(len(doc.paginas))

# Índice
indice = LH.fromstring(open(HTML, encoding='utf-8').read()).xpath('//nav[contains(@class,"indice")]')[0]
doc.nueva(); doc.cabecera('Contenido')
doc.subtitulo('Contenido')
doc.parrafo(indice.xpath('./p')[0], size=18)
items = indice.xpath('./ol/li')
col_w = (CONTENIDO - 30)//2
mitad = (len(items) + 1) // 2
for i, li in enumerate(items):
    col = 0 if i < mitad else 1
    fila = i if i < mitad else i - mitad
    x = MARGEN_X + col*(col_w+30)
    y = doc.y + fila*44
    num = li.xpath('./a/b')
    span = li.xpath('./a/span')
    if num: doc.d.text((x, y), limpiar(num[0].text_content()), font=f(15, bold=True), fill=VERDE2)
    if span:
        txt = limpiar(span[0].text_content())
        doc.d.text((x+38, y-2), txt[:58], font=f(15, semibold=True), fill=TINTA2)
    doc.d.line((x, y+30, x+col_w, y+30), fill=LINEA)
doc.y += max(1, mitad) * 44 + 30
doc.pie(len(doc.paginas))

# Capítulos
raiz = LH.fromstring(open(HTML, encoding='utf-8').read())
for i, sec in enumerate(raiz.xpath('//section[contains(@class,"capitulo")]'), 1):
    doc.capitulo(sec, i)

# Rehacer el índice con números de página.
mapa_paginas = {n: p for n, p in doc.inicio_capitulos}
toc = Image.new('RGB', (W, H), 'white')
td = ImageDraw.Draw(toc)
td.rectangle((0, 0, W, 10), fill=VERDE2)
td.text((MARGEN_X, 30), 'COSTEAR', font=f(13, bold=True), fill=VERDE)
td.text((W - MARGEN_X - ancho_texto(td, 'Contenido', f(12)), 30), 'Contenido', font=f(12), fill=TENUE)
td.text((MARGEN_X, 78), 'Contenido', font=f(25, bold=True), fill=VERDE)
td.text((MARGEN_X, 124), f'{len(items)} capítulos · uso paso a paso, bondades y checklist.', font=f(18), fill=TINTA2)
base_y = 190
mitad = (len(items) + 1) // 2
for i, li in enumerate(items):
    col = 0 if i < mitad else 1
    fila = i if i < mitad else i - mitad
    x = MARGEN_X + col*(col_w+30)
    y = base_y + fila*44
    num = li.xpath('./a/b')
    span = li.xpath('./a/span')
    if num: td.text((x, y), limpiar(num[0].text_content()), font=f(15, bold=True), fill=VERDE2)
    if span:
        txt = limpiar(span[0].text_content())
        td.text((x+38, y-2), txt[:58], font=f(15, semibold=True), fill=TINTA2)
    pagina = mapa_paginas.get(i+1, '')
    if pagina:
        ancho = ancho_texto(td, str(pagina), f(14, bold=True))
        td.text((x+col_w-ancho-4, y), str(pagina), font=f(14, bold=True), fill=VERDE)
    td.line((x, y+30, x+col_w-34, y+30), fill=LINEA)
# Bloque de orientación al pie del índice.
by = base_y + max(1, mitad) * 44 + 34
td.rounded_rectangle((MARGEN_X, by, W-MARGEN_X, by+170), radius=12, fill=(248, 252, 250), outline=LINEA, width=1)
td.text((MARGEN_X+18, by+14), 'Ruta recomendada', font=f(16, bold=True), fill=VERDE)
td.text((MARGEN_X+18, by+45), '1. Cree su finca y cargue lotes, corrales o hatos.', font=f(15), fill=TINTA2)
td.text((MARGEN_X+18, by+72), '2. Cargue inventario, trabajadores y recetas.', font=f(15), fill=TINTA2)
td.text((MARGEN_X+18, by+99), '3. Registre una labor, un ordeño o un evento animal.', font=f(15), fill=TINTA2)
td.text((MARGEN_X+18, by+126), '4. Revise el tablero y descargue informes y respaldo.', font=f(15), fill=TINTA2)
doc.paginas[2] = toc

# Pie con total
total = len(doc.paginas)
for n, pag in enumerate(doc.paginas):
    if n == 0: continue
    d2 = ImageDraw.Draw(pag)
    d2.line((MARGEN_X, H-58, W-MARGEN_X, H-58), fill=LINEA, width=1)
    d2.text((MARGEN_X, H-46), 'Costear Agrícola 2.0 · Manual de uso y bondades', font=f(14), fill=TENUE)
    txt = f'Página {n+1} de {total}'
    ancho = ancho_texto(d2, txt, f(14))
    d2.text((W-MARGEN_X-ancho, H-46), txt, font=f(14), fill=TENUE)

doc.paginas[0].save(PDF, 'PDF', resolution=150.0, save_all=True,
                    append_images=doc.paginas[1:], quality=86, optimize=True,
                    title='Costear Agrícola 2.0 · Manual de uso y bondades', author='Alejandro Carnevali',
                    subject='Manual de uso y bondades de Costear Agrícola 2.0')
preview = os.path.join(BASE, 'preview')
os.makedirs(preview, exist_ok=True)
for i, pagina in enumerate(doc.paginas, 1):
    pagina.save(os.path.join(preview, f'pagina-{i:02d}.jpg'), 'JPEG', quality=80)
print('PDF:', PDF, os.path.getsize(PDF), 'bytes ·', total, 'páginas')
