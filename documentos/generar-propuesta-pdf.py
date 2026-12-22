from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

BASE = Path(r"C:\Users\aleja\Desktop\REA\costear")
DOCX = BASE / "documentos" / "propuesta-modulos-empresas-comerciales.docx"
LOGO = BASE / "logo-costear-verde.png"
PDF = BASE / "documentos" / "propuesta-modulos-empresas-comerciales.pdf"

W, H = 1240, 1754
MARGEN_X, MARGEN_Y = 88, 78
CONTENT = W - 2 * MARGEN_X
NAVY = (30, 58, 95)
TEAL = (15, 118, 110)
TEAL_LIGHT = (45, 212, 191)
INK = (31, 43, 55)
MUTED = (86, 102, 117)
LINE = (217, 228, 236)
PALE = (239, 247, 249)
PALE_GREEN = (232, 246, 242)
WHITE = (255, 255, 255)
FONT = r"C:\Windows\Fonts\segoeui.ttf"
FONT_B = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_SB = r"C:\Windows\Fonts\seguisb.ttf"


def font(size, bold=False, semibold=False):
    return ImageFont.truetype(FONT_B if bold else FONT_SB if semibold else FONT, size)


def text_value(value):
    return re.sub(r"\s+", " ", str(value or "").replace("\u00a0", " ")).strip()


def wrap(draw, text, fnt, max_width):
    text = text_value(text)
    if not text:
        return [""]
    words = text.split(" ")
    lines, current = [], ""
    for word in words:
        trial = word if not current else current + " " + word
        if draw.textlength(trial, font=fnt) <= max_width:
            current = trial
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines or [""]


def draw_lines(draw, lines, x, y, fnt, fill, line_height):
    for line in lines:
        draw.text((x, y), line, font=fnt, fill=fill)
        y += line_height
    return y


def draw_paragraph(draw, text, x, y, width, fnt, fill, line_height=27):
    return draw_lines(draw, wrap(draw, text, fnt, width), x, y, fnt, fill, line_height)


class PDFBuilder:
    def __init__(self):
        self.pages = []
        self.y = MARGEN_Y
        self.new_page()

    def new_page(self):
        self.img = Image.new("RGB", (W, H), WHITE)
        self.draw = ImageDraw.Draw(self.img)
        self.y = MARGEN_Y
        self.pages.append(self.img)

    def header(self, chapter=""):
        self.draw.rectangle((0, 0, W, 9), fill=NAVY)
        self.draw.text((MARGEN_X, 30), "COSTEAR", font=font(13, bold=True), fill=NAVY)
        if chapter:
            label = chapter.upper()
            tw = self.draw.textlength(label, font=font(11))
            self.draw.text((W - MARGEN_X - tw, 32), label, font=font(11), fill=MUTED)

    def ensure(self, height):
        if self.y + height > H - MARGEN_Y - 10:
            self.new_page()
            self.header("")

    def chapter_title(self, title):
        self.new_page()
        self.header("Propuesta de módulos")
        self.draw.text((MARGEN_X, self.y + 8), "SECCIÓN", font=font(14, bold=True), fill=TEAL_LIGHT)
        self.y += 34
        self.y = draw_paragraph(self.draw, title, MARGEN_X, self.y, CONTENT, font(34, bold=True), NAVY, 44)
        self.y += 12
        self.draw.line((MARGEN_X, self.y, W - MARGEN_X, self.y), fill=LINE, width=2)
        self.y += 22

    def subtitle(self, text):
        self.ensure(64)
        self.y += 4
        self.draw.text((MARGEN_X, self.y), text_value(text), font=font(23, bold=True), fill=TEAL)
        self.y += 36

    def paragraph(self, text, size=18, color=INK):
        fnt = font(size)
        lines = wrap(self.draw, text, fnt, CONTENT)
        height = len(lines) * int(size * 1.48)
        self.ensure(height + 10)
        self.y = draw_lines(self.draw, lines, MARGEN_X, self.y, fnt, color, int(size * 1.48))
        self.y += 9

    def bullets(self, items):
        for item in items:
            fnt = font(17)
            lines = wrap(self.draw, item, fnt, CONTENT - 34)
            height = len(lines) * 25
            self.ensure(height + 5)
            self.draw.ellipse((MARGEN_X + 4, self.y + 8, MARGEN_X + 12, self.y + 16), fill=TEAL_LIGHT)
            draw_lines(self.draw, lines, MARGEN_X + 30, self.y, fnt, INK, 25)
            self.y += height + 2
        self.y += 7

    def numbers(self, items):
        for i, item in enumerate(items, 1):
            fnt = font(17)
            lines = wrap(self.draw, item, fnt, CONTENT - 44)
            height = len(lines) * 25
            self.ensure(height + 5)
            self.draw.text((MARGEN_X + 2, self.y), str(i) + ".", font=font(17, bold=True), fill=NAVY)
            draw_lines(self.draw, lines, MARGEN_X + 36, self.y, fnt, INK, 25)
            self.y += height + 2
        self.y += 7

    def note(self, text):
        fnt = font(17)
        lines = wrap(self.draw, text, fnt, CONTENT - 44)
        height = len(lines) * 25 + 24
        self.ensure(height + 10)
        self.draw.rounded_rectangle((MARGEN_X, self.y, W - MARGEN_X, self.y + height), radius=9,
                                    fill=PALE_GREEN, outline=(192, 224, 218), width=1)
        self.draw.rectangle((MARGEN_X, self.y, MARGEN_X + 5, self.y + height), fill=TEAL_LIGHT)
        draw_lines(self.draw, lines, MARGEN_X + 20, self.y + 12, fnt, (33, 78, 72), 25)
        self.y += height + 12

    def table(self, rows, font_size=15):
        if not rows:
            return
        ncol = max(len(row) for row in rows)
        fnt = font(font_size)
        fnt_b = font(font_size, bold=True)
        weights = []
        for c in range(ncol):
            max_width = 1
            for row in rows:
                if c < len(row):
                    max_width = max(max_width, self.draw.textlength(text_value(row[c]), font=fnt))
            weights.append(min(max_width, 340))
        total = sum(weights) or 1
        widths = [max(80, CONTENT * w / total) for w in weights]
        factor = CONTENT / sum(widths)
        widths = [w * factor for w in widths]

        def row_height(row):
            height = 20
            for c, value in enumerate(row):
                lines = wrap(self.draw, value, fnt, widths[c] - 12)
                height = max(height, len(lines) * 23 + 12)
            return height

        def draw_row(row, is_header=False):
            height = row_height(row)
            x = MARGEN_X
            for c in range(ncol):
                value = row[c] if c < len(row) else ""
                if is_header:
                    self.draw.rectangle((x, self.y, x + widths[c], self.y + height),
                                        fill=NAVY, outline=LINE, width=1)
                else:
                    self.draw.rectangle((x, self.y, x + widths[c], self.y + height),
                                        fill=WHITE, outline=LINE, width=1)
                lines = wrap(self.draw, value, fnt_b if is_header else fnt, widths[c] - 12)
                yy = self.y + 6
                draw_lines(self.draw, lines, x + 6, yy, fnt_b if is_header else fnt,
                           WHITE if is_header else INK, 23)
                x += widths[c]
            self.y += height

        self.ensure(row_height(rows[0]) + 30)
        draw_row(rows[0], True)
        for row in rows[1:]:
            height = row_height(row)
            if self.y + height > H - MARGEN_Y - 10:
                self.new_page()
                self.header("")
                draw_row(rows[0], True)
            draw_row(row, False)
        self.y += 12

    def block(self, block):
        kind = block["type"]
        if kind == "h3":
            self.subtitle(block["text"])
        elif kind == "p":
            self.paragraph(block["text"])
        elif kind == "bullets":
            self.bullets(block["items"])
        elif kind == "numbers":
            self.numbers(block["items"])
        elif kind == "note":
            self.note(block["text"])
        elif kind == "table":
            self.table(block["rows"], block.get("font_size", 15))


def read_docx_blocks():
    document = Document(str(DOCX))
    chapters = []
    current = None
    list_kind = None
    list_items = []

    def flush_list():
        nonlocal list_kind, list_items
        if current is not None and list_kind and list_items:
            current["blocks"].append({"type": list_kind, "items": list_items[:]})
        list_kind = None
        list_items = []

    for child in document.element.body.iterchildren():
        if child.tag == qn("w:p"):
            p = Paragraph(child, document)
            text = text_value(p.text)
            if not text:
                continue
            is_chapter = (
                p.style.name == "Normal"
                and p.runs
                and p.runs[0].font.size
                and abs(p.runs[0].font.size.pt - 15) < 0.1
            ) or (
                p.style.name.startswith("Heading")
                and (text.startswith("8.") or text.startswith("Anexo"))
            )
            if is_chapter:
                if current is None and not text.startswith("1 Resumen ejecutivo"):
                    continue
                flush_list()
                current = {"title": text, "blocks": []}
                chapters.append(current)
                continue
            if current is None:
                continue
            if p.style.name.startswith("Heading"):
                flush_list()
                current["blocks"].append({"type": "h3", "text": text})
            elif p.style.name == "List Bullet":
                if list_kind and list_kind != "bullets":
                    flush_list()
                list_kind = "bullets"
                list_items.append(text)
            elif p.style.name == "List Number":
                if list_kind and list_kind != "numbers":
                    flush_list()
                list_kind = "numbers"
                list_items.append(text)
            else:
                flush_list()
                current["blocks"].append({"type": "p", "text": text})
        elif child.tag == qn("w:tbl"):
            if current is None:
                continue
            flush_list()
            table = Table(child, document)
            rows = []
            for row in table.rows:
                rows.append([text_value(cell.text) for cell in row.cells])
            if len(rows) == 1 and len(rows[0]) == 1:
                current["blocks"].append({"type": "note", "text": rows[0][0]})
            else:
                current["blocks"].append({"type": "table", "rows": rows})
    flush_list()
    return chapters


def draw_cover(builder):
    d = builder.draw
    d.rectangle((0, 0, W, 12), fill=NAVY)
    if LOGO.exists():
        logo = Image.open(LOGO).convert("RGBA").resize((150, 150), Image.LANCZOS)
        builder.img.paste(logo, (MARGEN_X, 165), logo)
    d.text((MARGEN_X, 348), "COSTEAR", font=font(17, bold=True), fill=NAVY)
    d.text((MARGEN_X, 380), "GESTIÓN COMERCIAL · INVENTARIO · FINANZAS", font=font(10), fill=MUTED)
    d.line((MARGEN_X, 520, W - MARGEN_X, 520), fill=TEAL_LIGHT, width=4)
    d.text((MARGEN_X, 585), "Bosquejo de arquitectura funcional", font=font(44, bold=True), fill=NAVY)
    d.text((MARGEN_X, 675), "Empresas comerciales que compran y venden, sin fabricar", font=font(22), fill=TEAL)
    d.text((MARGEN_X, 805), "Tres perfiles para estructurar Costear", font=font(22, bold=True), fill=NAVY)
    y = 865
    for line in [
        "A. Comercial básica de mostrador: compra y vende en el punto de venta.",
        "B. Distribución con venta de contado: almacena, vende, despacha y cobra al momento.",
        "C. Distribución con venta a crédito y de contado: cartera, vendedores, cobranza y metas.",
    ]:
        d.text((MARGEN_X + 20, y), "•", font=font(18, bold=True), fill=TEAL_LIGHT)
        y = draw_paragraph(d, line, MARGEN_X + 48, y, CONTENT - 48, font(18), INK, 27)
        y += 10
    d.text((MARGEN_X, H - 170), "Documento de trabajo · Diciembre 2026", font=font(15, bold=True), fill=NAVY)
    d.text((MARGEN_X, H - 140), "Propuesta funcional y catálogo de módulos", font=font(12), fill=MUTED)
    d.text((MARGEN_X, H - 90), "Uso interno · no incluye precios ni condiciones comerciales", font=font(10), fill=MUTED)


def build_toc(chapters, chapter_pages, current_page):
    builder = PDFBuilder()
    builder.header("Contenido")
    builder.y += 12
    builder.draw.text((MARGEN_X, builder.y), "Contenido", font=font(30, bold=True), fill=NAVY)
    builder.y += 58
    builder.draw.text((MARGEN_X, builder.y), "Propuesta de estructura y módulos por perfil de empresa", font=font(16), fill=MUTED)
    builder.y += 44
    for i, chapter in enumerate(chapters):
        title = chapter["title"]
        page = chapter_pages.get(i)
        builder.ensure(36)
        builder.draw.text((MARGEN_X, builder.y), f"{i + 1:02d}", font=font(14, bold=True), fill=TEAL_LIGHT)
        lines = wrap(builder.draw, title, font(15, semibold=True), CONTENT - 100)
        y2 = builder.y
        for line in lines:
            builder.draw.text((MARGEN_X + 48, y2), line, font=font(15, semibold=True), fill=INK)
            y2 += 23
        if page:
            label = str(page)
            tw = builder.draw.textlength(label, font=font(14, bold=True))
            builder.draw.text((W - MARGEN_X - tw, builder.y), label, font=font(14, bold=True), fill=TEAL)
        builder.draw.line((MARGEN_X, builder.y + 23, W - MARGEN_X, builder.y + 23), fill=LINE)
        builder.y = y2 + 14
    return builder.pages[0]


# Extract content from the DOCX (the cover in the DOCX is skipped intentionally).
chapters = read_docx_blocks()

# Build the PDF: cover, placeholder TOC, chapters.
cover = PDFBuilder()
draw_cover(cover)
toc_placeholder = Image.new("RGB", (W, H), WHITE)
pdf = PDFBuilder()
pdf.pages = [cover.pages[0], toc_placeholder]
chapter_pages = {}
for i, chapter in enumerate(chapters):
    chapter_pages[i] = len(pdf.pages) + 1
    pdf.chapter_title(chapter["title"])
    for block in chapter["blocks"]:
        pdf.block(block)

# Build and replace the TOC placeholder.
toc_image = build_toc(chapters, chapter_pages, len(pdf.pages))
pdf.pages[1] = toc_image

# Footer on all pages except the cover.
total = len(pdf.pages)
for index, page in enumerate(pdf.pages):
    if index == 0:
        continue
    d = ImageDraw.Draw(page)
    d.line((MARGEN_X, H - 58, W - MARGEN_X, H - 58), fill=LINE, width=1)
    d.text((MARGEN_X, H - 46), "Costear · Propuesta de arquitectura funcional · Diciembre 2026",
           font=font(11), fill=MUTED)
    label = f"Página {index + 1} de {total}"
    tw = d.textlength(label, font=font(11))
    d.text((W - MARGEN_X - tw, H - 46), label, font=font(11), fill=MUTED)

pdf.pages[0].save(
    PDF, "PDF", resolution=150.0, save_all=True, append_images=pdf.pages[1:],
    quality=88, optimize=True, title="Costear · Propuesta de arquitectura funcional",
    author="Costear", subject="Módulos sugeridos para empresas comerciales",
)
print(PDF, PDF.stat().st_size, "bytes", len(pdf.pages), "páginas")
