from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


BASE = Path(r"C:\Users\aleja\Desktop\REA\costear")
OUT = BASE / "documentos"
LOGO = BASE / "logo-costear.png"
DOCX = OUT / "propuesta-modulos-empresas-comerciales.docx"

NAVY = "1E3A5F"
TEAL = "0F766E"
LIGHT = "EDF4F7"
PALE_TEAL = "E7F4F1"
GRAY = "5B6770"
WHITE = "FFFFFF"


def rgb(hex_value):
    return RGBColor(int(hex_value[0:2], 16), int(hex_value[2:4], 16), int(hex_value[4:6], 16))


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def cell_margins(cell, top=70, bottom=70, left=90, right=90):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for side, value in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = tc_mar.find(qn("w:" + side))
        if node is None:
            node = OxmlElement("w:" + side)
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_cell(cell, text, bold=False, color=None, size=8.5, align=None):
    cell.text = ""
    p = cell.paragraphs[0]
    if align is not None:
        p.alignment = align
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(str(text))
    run.bold = bold
    run.font.name = "Segoe UI"
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = rgb(color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    cell_margins(cell)


def add_table(doc, headers, rows, widths, font_size=8.5, header_fill=NAVY, zebra=True):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.autofit = False
    hdr = table.rows[0]
    set_repeat_header(hdr)
    for i, header in enumerate(headers):
        cell = hdr.cells[i]
        cell.width = Inches(widths[i])
        shade(cell, header_fill)
        set_cell(cell, header, bold=True, color=WHITE, size=font_size, align=WD_ALIGN_PARAGRAPH.CENTER if i else WD_ALIGN_PARAGRAPH.LEFT)
    for r_idx, row in enumerate(rows):
        cells = table.add_row().cells
        for i, value in enumerate(row):
            cells[i].width = Inches(widths[i])
            if zebra and r_idx % 2 == 1:
                shade(cells[i], "F5F8FA")
            set_cell(cells[i], value, size=font_size)
    return table


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.08
        run = p.add_run(item)
        run.font.name = "Segoe UI"
        run.font.size = Pt(9.5)


def add_callout(doc, title, text, fill=PALE_TEAL):
    table = doc.add_table(rows=1, cols=1)
    table.autofit = False
    cell = table.rows[0].cells[0]
    cell.width = Inches(6.9)
    shade(cell, fill)
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.08
    r1 = p.add_run(title + ": ")
    r1.bold = True
    r1.font.name = "Segoe UI"
    r1.font.size = Pt(9.2)
    r1.font.color.rgb = rgb(NAVY)
    r2 = p.add_run(text)
    r2.font.name = "Segoe UI"
    r2.font.size = Pt(9.2)
    r2.font.color.rgb = rgb(NAVY)
    cell_margins(cell, 110, 110, 130, 130)


def add_section_title(doc, number, title, subtitle=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(1)
    run = p.add_run(f"{number}  {title}")
    run.bold = True
    run.font.name = "Segoe UI"
    run.font.size = Pt(15)
    run.font.color.rgb = rgb(NAVY)
    if subtitle:
        p2 = doc.add_paragraph()
        p2.paragraph_format.space_after = Pt(8)
        r = p2.add_run(subtitle)
        r.font.name = "Segoe UI"
        r.font.size = Pt(9.5)
        r.font.color.rgb = rgb(GRAY)


def add_page_field(paragraph):
    run = paragraph.add_run()
    field_char = OxmlElement("w:fldChar")
    field_char.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    field_end = OxmlElement("w:fldChar")
    field_end.set(qn("w:fldCharType"), "end")
    run._r.append(field_char)
    run._r.append(instr)
    run._r.append(field_end)


doc = Document()
section = doc.sections[0]
section.top_margin = Inches(0.7)
section.bottom_margin = Inches(0.65)
section.left_margin = Inches(0.75)
section.right_margin = Inches(0.75)
section.header_distance = Inches(0.25)
section.footer_distance = Inches(0.3)

styles = doc.styles
normal = styles["Normal"]
normal.font.name = "Segoe UI"
normal.font.size = Pt(9.5)
normal.paragraph_format.space_after = Pt(4)
normal.paragraph_format.line_spacing = 1.1
for style_name in ("Heading 1", "Heading 2", "Heading 3"):
    st = styles[style_name]
    st.font.name = "Segoe UI"
    st.font.color.rgb = rgb(NAVY)
    st.font.bold = True

# Footer
footer_p = section.footer.paragraphs[0]
footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
fr = footer_p.add_run("Costear · Propuesta de arquitectura funcional · Diciembre 2026        ")
fr.font.name = "Segoe UI"
fr.font.size = Pt(7.5)
fr.font.color.rgb = rgb(GRAY)
add_page_field(footer_p)

# ---------------------------------------------------------------- cover
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.LEFT
p.paragraph_format.space_after = Pt(6)
p.add_run("COSTEAR").bold = True
for r in p.runs:
    r.font.name = "Segoe UI"
    r.font.size = Pt(15)
    r.font.color.rgb = rgb(NAVY)

p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(22)
r = p.add_run("GESTIÓN COMERCIAL · INVENTARIO · FINANZAS")
r.font.name = "Segoe UI"
r.font.size = Pt(8)
r.font.color.rgb = rgb(GRAY)

if LOGO.exists():
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_after = Pt(20)
    p.add_run().add_picture(str(LOGO), width=Inches(1.15))

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(20)
p.paragraph_format.space_after = Pt(2)
r = p.add_run("Bosquejo de arquitectura funcional")
r.bold = True
r.font.name = "Segoe UI"
r.font.size = Pt(30)
r.font.color.rgb = rgb(NAVY)

p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(18)
r = p.add_run("Empresas comerciales que compran y venden, sin fabricar")
r.font.name = "Segoe UI"
r.font.size = Pt(16)
r.font.color.rgb = rgb(TEAL)

# Accent line
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(18)
pPr = p._p.get_or_add_pPr()
pBdr = OxmlElement("w:pBdr")
bottom = OxmlElement("w:bottom")
bottom.set(qn("w:val"), "single")
bottom.set(qn("w:sz"), "18")
bottom.set(qn("w:space"), "1")
bottom.set(qn("w:color"), "0F766E")
pBdr.append(bottom)
pPr.append(pBdr)

p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(6)
r = p.add_run("Tres configuraciones sugeridas")
r.bold = True
r.font.name = "Segoe UI"
r.font.size = Pt(13)
r.font.color.rgb = rgb(NAVY)

add_bullets(doc, [
    "A. Comercial básica de mostrador: compra y vende en el punto de venta.",
    "B. Distribución con venta de contado: almacena, vende, despacha y cobra al momento.",
    "C. Distribución con venta a crédito y de contado: cartera, vendedores, cobranza y metas.",
])

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(28)
p.paragraph_format.space_after = Pt(0)
r = p.add_run("Documento de trabajo · Diciembre 2026\nPropuesta funcional y catálogo de módulos")
r.font.name = "Segoe UI"
r.font.size = Pt(9.5)
r.font.color.rgb = rgb(GRAY)

doc.add_page_break()

# ---------------------------------------------------------------- executive summary
add_section_title(doc, "1", "Resumen ejecutivo", "Qué debe tener cada empresa y por qué no necesita fabricación.")
p = doc.add_paragraph(
    "Este documento propone cómo estructurar Costear para tres empresas comerciales que compran y venden, "
    "pero no fabrican. El motor de inventario, compras, ventas, tesorería e impuestos es común; lo que cambia "
    "es el alcance de la operación: atención de mostrador, distribución con cobro inmediato o distribución con "
    "cartera y venta a crédito."
)
p.paragraph_format.space_after = Pt(8)
add_callout(doc, "Decisión de alcance",
            "Una empresa que solo revende no necesita recetas, insumos, producción, calidad ni inventarios de "
            "productos terminados. El módulo Costos y activos solo debe evaluarse si se requiere control de "
            "activos fijos; no se recomienda para producción.")
add_bullets(doc, [
    "El núcleo base lo comparten los tres perfiles: Centro de control, Módulos, Suscripción y Ajustes.",
    "El perfil A concentra la operación en el punto de venta y las compras; no requiere despacho ni cartera.",
    "El perfil B incorpora pedidos, almacén, despacho y entrega, pero cobra de contado.",
    "El perfil C agrega cartera, vendedores con metas, cobranza, llamadas, promesas y seguimiento crediticio.",
    "Los portales de vendedores y clientes son una capacidad de apoyo; no son un módulo independiente.",
])
doc.add_paragraph()
add_table(doc, ["Perfil", "Modelo de negocio", "Diferencia operativa clave", "Licencia sugerida"], [
    ["A. Comercial de mostrador",
     "Compra y vende al detal en el punto de venta; no distribuye ni fabrica.",
     "POS, compras, inventario, devoluciones y cierre de caja. Sin despacho ni cartera.",
     "Basic o modular"],
    ["B. Distribución de contado",
     "Compra al mayor, almacena, vende y entrega; cobra de contado.",
     "Pedidos, órdenes de despacho, inventario y flota opcional. Sin cobranza si todo es contado.",
     "Modular"],
    ["C. Distribución con crédito y contado",
     "Distribuye sin fabricar; combina venta de contado y venta a crédito.",
     "Cartera, vendedores y metas, cobranza, antigüedad de saldos y portales.",
     "Modular"],
], [1.45, 2.1, 2.55, 0.8], font_size=8.5)

doc.add_paragraph()
p = doc.add_paragraph()
p.paragraph_format.space_after = Pt(0)
r = p.add_run("Alcance del documento: definición funcional y módulos; no incluye precios, condiciones comerciales ni "
              "parametrización fiscal específica de cada país.")
r.font.name = "Segoe UI"
r.font.size = Pt(8)
r.font.color.rgb = rgb(GRAY)

doc.add_page_break()

# ---------------------------------------------------------------- architecture
add_section_title(doc, "2", "Criterios de arquitectura", "Un núcleo común, tres formas de operar y una sola verdad de inventario.")
doc.add_heading("2.1 Principios", level=1)
add_bullets(doc, [
    "Una sola base de datos: clientes, proveedores, productos, precios, depósitos, facturas, pagos y movimientos de inventario.",
    "La existencia física manda: ninguna venta debe dejar el inventario en negativo; las salidas se trazan por documento.",
    "Separación de funciones: quien registra una compra no debería ser quien la aprueba o paga; quien vende no debería modificar precios.",
    "Venta de contado y venta a crédito se distinguen desde el pedido: cambia el flujo de cobro, la cartera y los reportes.",
    "El impuesto se calcula por línea y se conserva en el documento; los libros y reportes deben poder explicarlo.",
    "Los módulos apagados no borran datos; permiten crecer de perfil sin reinstalar el sistema.",
])
doc.add_heading("2.2 Capas funcionales sugeridas", level=1)
add_table(doc, ["Capa", "Módulos principales", "Qué controla"], [
    ["Gobierno y seguridad", "Centro de control, Módulos, Suscripción, Ajustes, usuarios y roles, portales.",
     "Licencia, permisos, usuarios, sesiones, respaldo y configuración de la empresa."],
    ["Datos maestros", "Clientes, Proveedores, Inventario, tarifas, depósitos y unidades.",
     "Quién compra, quién provee, qué se vende, a qué precio y en qué depósito."],
    ["Compras y abastecimiento", "Compras, Proveedores, Cuentas por pagar, Devoluciones.",
     "Orden de compra, recepción, costo, impuesto, saldo y devolución al proveedor."],
    ["Venta y entrega", "Caja y punto de venta, Ventas y pedidos, Órdenes y despacho, Vendedores y metas.",
     "Cotización, pedido, factura, cobro, picking, despacho y entrega."],
    ["Tesorería y cartera", "Caja y punto de venta, Finanzas, Gastos, Cobranza, Cuentas por pagar.",
     "Turnos de caja, bancos, pagos, cobros verificados, gastos y saldos por cobrar."],
    ["Impuestos y contabilidad", "Libros de IVA e ISLR, Finanzas.",
     "IVA trasladado y crédito fiscal, retenciones, asientos, balance y resultados."],
    ["Análisis y gerencia", "Reportes, Relaciones y kardex, Gerencia.",
     "Ventas, margen, cartera, inventario, objetivos, punto de equilibrio y KPIs."],
    ["Administración", "Carga masiva, Tareas, Mensajes, Nómina.",
     "Migración, seguimiento de pendientes, avisos y nómina si no se gestiona fuera."],
], [1.35, 2.65, 2.9], font_size=8.2)

doc.add_heading("2.3 Regla sobre fabricación", level=1)
add_callout(doc, "No fabrican", "Para los tres perfiles se excluyen Insumos, Recetas, Producción, Calidad, "
            "Inventarios de producción, Productos terminados y Costos de producción. Si en el futuro se fabrica, se "
            "agrega Costos y activos y los módulos de producción; no se recomienda activarlos ahora.")
doc.add_heading("2.4 Dependencias que conviene respetar", level=1)
add_bullets(doc, [
    "Inventario antes de vender, comprar o emitir pedidos: sin stock no hay venta prometida.",
    "Clientes antes de pedidos, cartera o cobranza; proveedores antes de compras.",
    "Ventas y pedidos antes de Órdenes y despacho; Caja y punto de venta para cobro de mostrador.",
    "Cobranza solo cuando existe venta a crédito o cartera; no tiene sentido en un negocio 100% contado.",
    "Reportes y Relaciones después de tener ventas, compras y cartera; alimentan el análisis gerencial.",
])

doc.add_page_break()

# ---------------------------------------------------------------- Profile A
add_section_title(doc, "3", "Perfil A · Comercial básica de mostrador", "Compra, almacena poco y vende en el mostrador. Sin reparto y sin fabricación.")
p = doc.add_paragraph(
    "Es una empresa de retail o abasto con uno o pocos puntos de venta. El cliente llega al mostrador, "
    "el cajero cobra y entrega; las compras son reposición. No hay una cartera comercial relevante ni una "
    "flota de reparto. La prioridad es rapidez en caja, control de existencia y cierre diario."
)
doc.add_heading("3.1 Módulos sugeridos", level=1)
add_table(doc, ["Módulo", "Uso recomendado", "Prioridad"], [
    ["Centro de control, Módulos, Suscripción, Ajustes", "Núcleo base no apagable: licencia, usuarios y configuración.", "Base"],
    ["Clientes", "Ficha, tarifa, historial y datos de contacto; permite ventas identificadas y facturas.", "Esencial"],
    ["Inventario", "Existencias por depósito, mínimos, ajustes, kardex y valor a costo.", "Esencial"],
    ["Proveedores", "Datos fiscales y comerciales para compras y cuentas por pagar.", "Esencial"],
    ["Compras", "Orden, recepción, costo, impuesto y documento del proveedor.", "Esencial"],
    ["Ventas y pedidos", "Pedido; complementa el POS cuando la venta no sale por caja.", "Recomendado"],
    ["Caja y punto de venta", "Mostrador, turnos, medios de pago, descuentos y cierre de caja.", "Esencial"],
    ["Devoluciones", "Devolución de venta y de compra con reposición de stock y ajuste financiero.", "Esencial"],
    ["Finanzas", "Bancos, movimientos, conciliación, asientos, balance y resultados.", "Esencial"],
    ["Gastos", "Registro, aprobación, pago y presupuesto por categoría.", "Esencial"],
    ["Cuentas por pagar", "Compras y gastos a crédito, vencimientos y pagos.", "Opcional"],
    ["Libros de IVA e ISLR", "Libro de ventas, compras, retenciones y reporte de impuestos.", "Esencial"],
    ["Reportes", "Ventas, margen, productos, clientes y exportación Excel/PDF.", "Esencial"],
    ["Relaciones y kardex", "Kardex, stock y relación de inventario; la cartera solo si hay crédito.", "Opcional"],
    ["Carga masiva, Tareas, Mensajes", "Migración, seguimiento interno y avisos.", "Opcional"],
    ["Nómina", "Solo si la nómina no se gestiona en un sistema externo; Basic no la incluye.", "Opcional"],
    ["Órdenes y despacho", "No hay reparto ni picking; no se requiere.", "No aplica"],
    ["Vendedores y metas", "No hay fuerza de ventas por cartera.", "No aplica"],
    ["Cobranza", "No hay cartera si toda la venta es de contado.", "No aplica"],
    ["Flota y transporte", "No hay reparto propio.", "No aplica"],
    ["Costos y activos", "No fabrica. Solo evaluar activos fijos si necesita depreciación.", "No aplica"],
], [2.25, 3.35, 1.1], font_size=8.2)
doc.add_heading("3.2 Flujo operativo", level=1)
for text in [
    "Compra al proveedor → recepción y factura → entrada de stock.",
    "Venta en mostrador → cobro en caja/POS → emisión de comprobante → descuento de stock.",
    "Cierre de turno → diferencia de caja → banco y asientos.",
    "Devolución → reposición de stock → nota de crédito o devolución de dinero.",
    "Cierre del día → ingresos, gastos, impuestos y reportes.",
]:
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(3)
    p.add_run(text)
doc.add_heading("3.3 Roles y control", level=1)
add_table(doc, ["Rol", "Puede hacer", "No debería hacer"], [
    ["Administrador", "Licencia, usuarios, permisos, aprobaciones y configuración.", "Operar la caja sin control."],
    ["Administración", "Catálogo, compras, finanzas, impuestos y reportes.", "Cambiar la licencia o los usuarios."],
    ["Cajero", "Abrir turno, cobrar, emitir venta, cerrar caja.", "Modificar precios, aprobar compras o gastos."],
    ["Almacén", "Recibir, contar, ajustar inventario y despachar mostrador.", "Fijar precios o administrar bancos."],
], [1.25, 3.65, 1.9], font_size=8.4)
doc.add_heading("3.4 Licencia sugerida", level=1)
p = doc.add_paragraph(
    "Costear Basic es la opción más cercana si no se requiere nómina ni activos fijos: incluye la operación "
    "comercial, caja, compras, inventario, gastos y reportes, y deja fuera Costos, Flota y Vendedores. Si la "
    "empresa va a vender a crédito o necesita nómina, conviene una licencia modular a medida. En todos los casos "
    "dejar apagados los módulos de producción y despacho que no use."
)
doc.add_heading("3.5 KPIs del perfil", level=1)
add_bullets(doc, [
    "Ventas del día y del mes, ticket promedio y cantidad de ventas.",
    "Margen bruto y margen por categoría.",
    "Rotación de inventario, productos bajo mínimo y agotados.",
    "Diferencia de cierre de caja y medios de pago.",
    "Devoluciones sobre ventas y productos con mayor devolución.",
])

doc.add_page_break()

# ---------------------------------------------------------------- Profile B
add_section_title(doc, "4", "Perfil B · Distribución con venta de contado", "Compra al mayor, almacena, vende y entrega; cobra al momento y no fabrica.")
p = doc.add_paragraph(
    "Es una distribuidora que compra volumen, mantiene depósito y abastece un mostrador o una ruta de clientes. "
    "La venta se cobra de contado —efectivo, transferencia, punto o tarjeta— aunque puede haber una venta "
    "ocasional a crédito. El reto no es la cartera: es el despacho, la entrega, el control de depósito y la "
    "conciliación entre lo vendido, lo entregado y lo cobrado."
)
doc.add_heading("4.1 Módulos sugeridos", level=1)
add_table(doc, ["Módulo", "Uso recomendado", "Prioridad"], [
    ["Centro de control, Módulos, Suscripción, Ajustes", "Núcleo base no apagable.", "Base"],
    ["Clientes", "Clientes, direcciones de entrega, tarifas y condiciones.", "Esencial"],
    ["Ventas y pedidos", "Pedido, factura y control del documento de venta.", "Esencial"],
    ["Órdenes y despacho", "Preparación, picking, entrega y estado logístico.", "Esencial"],
    ["Inventario", "Stock por depósito, mínimos, kardex y costo.", "Esencial"],
    ["Compras", "Compra, recepción y costo de reposición.", "Esencial"],
    ["Proveedores", "Datos fiscales y cuentas por pagar.", "Esencial"],
    ["Caja y punto de venta", "Cobro de contado en mostrador o ruta y cierre de turno.", "Esencial"],
    ["Devoluciones", "Reposición de stock y ajuste de la venta.", "Esencial"],
    ["Finanzas", "Bancos, movimientos, conciliación y estados financieros.", "Esencial"],
    ["Gastos", "Gastos operativos, aprobación y presupuesto.", "Esencial"],
    ["Cuentas por pagar", "Compras y gastos a crédito con vencimientos.", "Esencial"],
    ["Libros de IVA e ISLR", "Obligaciones fiscales y libros.", "Esencial"],
    ["Reportes", "Ventas, margen, inventario, clientes y exportación.", "Esencial"],
    ["Vendedores y metas", "Si hay fuerza de ventas o rutas con vendedor responsable.", "Opcional"],
    ["Flota y transporte", "Si la entrega se hace con vehículos propios; si es tercerizada, no es obligatoria.", "Opcional"],
    ["Relaciones y kardex", "Kardex y control de stock; útil para depósito y relación con clientes.", "Recomendado"],
    ["Carga masiva, Tareas, Mensajes", "Migración, seguimiento y avisos operativos.", "Opcional"],
    ["Nómina", "Solo si no se gestiona fuera; no es necesaria para la operación.", "Opcional"],
    ["Cobranza", "No se requiere si toda la venta es de contado; activar solo si aparece cartera.", "No aplica"],
    ["Costos y activos", "No fabrica. Solo evaluar activos fijos por separado; no activar producción.", "No aplica"],
], [2.25, 3.35, 1.1], font_size=8.2)
doc.add_heading("4.2 Flujo operativo", level=1)
for text in [
    "Compra → recepción → entrada a depósito → costo promedio.",
    "Pedido de cliente → validación de stock → preparación y despacho.",
    "Entrega → cobro de contado → caja, banco o punto.",
    "Devolución → reposición y ajuste financiero.",
    "Cierre de día → conciliación de caja, entregas y reportes.",
]:
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(3)
    p.add_run(text)
doc.add_heading("4.3 Roles y control", level=1)
add_table(doc, ["Rol", "Puede hacer", "No debería hacer"], [
    ["Administrador", "Licencia, usuarios, aprobaciones y configuración.", "Operar caja sin control."],
    ["Administración", "Compras, finanzas, precios, impuestos y reportes.", "Cambiar licencia o usuarios."],
    ["Cajero", "Cobrar de contado, abrir/cerrar caja y registrar medios de pago.", "Aprobar compras o modificar inventario."],
    ["Almacén / Despacho", "Recibir, preparar, despachar y ajustar inventario.", "Fijar precios, cobrar o aprobar pagos."],
    ["Vendedor", "Tomar pedidos de su cartera y consultar stock; portal.", "Ver costos, aprobar o modificar la caja."],
], [1.35, 3.55, 1.9], font_size=8.4)
doc.add_heading("4.4 Licencia sugerida", level=1)
p = doc.add_paragraph(
    "La licencia debe ser modular. El paquete Distribución incluye Cobranza y Costos, que este perfil no necesita "
    "si vende todo de contado y no fabrica; el paquete puede servir como punto de partida, pero conviene apagar "
    "lo que no se use o contratar una selección a medida. Si la empresa no tiene flota propia, Flota y transporte "
    "puede quedar inactivo. Si no hay vendedores con cartera, Vendedores y metas es opcional."
)
doc.add_heading("4.5 KPIs del perfil", level=1)
add_bullets(doc, [
    "Nivel de servicio: pedidos despachados completos y a tiempo.",
    "Tiempo de ciclo de pedido y entregas por ruta o vendedor.",
    "Rotación de inventario, agotados y backorders.",
    "Ventas de contado por medio de pago y cierre de caja.",
    "Devoluciones por cliente, producto o ruta.",
])

doc.add_page_break()

# ---------------------------------------------------------------- Profile C
add_section_title(doc, "5", "Perfil C · Distribución con crédito y contado", "Distribuye sin fabricar; vende a crédito y de contado, con cartera y vendedores.")
p = doc.add_paragraph(
    "Es una distribuidora con cartera comercial. Compra al mayor, mantiene inventario, vende a crédito y de contado, "
    "despacha y entrega, y necesita saber quién debe, cuánto, desde cuándo y quién es el responsable de cobrar. "
    "El control de crédito y la cobranza son parte del núcleo operativo, no un accesorio."
)
doc.add_heading("5.1 Módulos sugeridos", level=1)
add_table(doc, ["Módulo", "Uso recomendado", "Prioridad"], [
    ["Centro de control, Módulos, Suscripción, Ajustes", "Núcleo base no apagable.", "Base"],
    ["Clientes", "Cartera, cupo de crédito, tarifas, responsable de cobranza y contacto.", "Esencial"],
    ["Ventas y pedidos", "Pedido, factura, condición de contado o crédito y vencimiento.", "Esencial"],
    ["Órdenes y despacho", "Preparación, entrega y seguimiento del pedido.", "Esencial"],
    ["Vendedores y metas", "Cartera por vendedor, metas, cumplimiento y portal.", "Esencial"],
    ["Cobranza", "Llamadas, promesas, seguimiento, historial y reporte por responsable.", "Esencial"],
    ["Inventario", "Stock, mínimos, kardex y costo.", "Esencial"],
    ["Compras", "Compra, recepción y costo de reposición.", "Esencial"],
    ["Proveedores", "Datos fiscales y cuentas por pagar.", "Esencial"],
    ["Caja y punto de venta", "Cobro de contado, turnos y medios de pago.", "Esencial"],
    ["Devoluciones", "Reposición de stock y ajuste financiero.", "Esencial"],
    ["Finanzas", "Bancos, movimientos, conciliación y estados financieros.", "Esencial"],
    ["Gastos", "Gastos operativos, aprobación y presupuesto.", "Esencial"],
    ["Cuentas por pagar", "Compras y gastos a crédito con vencimientos.", "Esencial"],
    ["Libros de IVA e ISLR", "Obligaciones fiscales y libros.", "Esencial"],
    ["Reportes", "Ventas, margen, cartera, inventario y exportaciones.", "Esencial"],
    ["Relaciones y kardex", "Antigüedad de cartera, vencimientos y relación con clientes.", "Esencial"],
    ["Flota y transporte", "Si entrega con vehículos propios; tercerizada puede no ser necesaria.", "Opcional"],
    ["Carga masiva, Tareas, Mensajes", "Migración, seguimiento y avisos.", "Opcional"],
    ["Nómina", "Si no se gestiona fuera; no es necesaria para vender a crédito.", "Opcional"],
    ["Costos y activos", "No fabrica. Solo evaluar activos fijos por separado; no activar producción.", "No aplica"],
], [2.25, 3.35, 1.1], font_size=8.2)
doc.add_heading("5.2 Flujo operativo", level=1)
for text in [
    "Compra → recepción → entrada de stock → costo.",
    "Pedido con condición contado o crédito → validación de cupo → despacho y entrega.",
    "Factura → contado: cobro inmediato; crédito: apertura de CxC y vencimiento.",
    "Cobranza → llamada, promesa, seguimiento y verificación del pago.",
    "Cierre → antigüedad de cartera, cumplimiento de vendedores, impuestos y reportes gerenciales.",
]:
    p = doc.add_paragraph(style="List Number")
    p.paragraph_format.space_after = Pt(3)
    p.add_run(text)
doc.add_heading("5.3 Roles y control", level=1)
add_table(doc, ["Rol", "Puede hacer", "No debería hacer"], [
    ["Administrador", "Licencia, usuarios, permisos, aprobaciones y configuración.", "Cobrar sin registrar el pago."],
    ["Administración", "Catálogo, compras, finanzas, cartera, impuestos y reportes.", "Cambiar la licencia o los usuarios."],
    ["Vendedor", "Clientes asignados, pedidos, portal, metas y seguimiento de su cartera.", "Ver costos, aprobar crédito o modificar pagos."],
    ["Cobranza", "Llamadas, promesas, seguimiento, clasificación de cartera y verificación.", "Operar la caja o modificar precios."],
    ["Despacho / Almacén", "Preparar, entregar, recibir y ajustar inventario.", "Cobrar, aprobar crédito o fijar precios."],
    ["Cajero", "Cobrar de contado o registrar Abonos, con cierre de turno.", "Aprobar crédito o modificar la cartera."],
], [1.35, 3.55, 1.9], font_size=8.4)
doc.add_heading("5.4 Licencia sugerida", level=1)
p = doc.add_paragraph(
    "Licencia modular con el paquete Distribución como referencia, pero revisando su contenido: incluye Costos "
    "(producción) y Cobranza; para una empresa que no fabrica, no conviene activar los componentes de producción. "
    "La selección debe incluir Clientes, Ventas y pedidos, Órdenes y despacho, Inventario, Compras, Proveedores, "
    "Caja y punto de venta, Cobranza, Vendedores y metas, Finanzas, Gastos, Cuentas por pagar, Libros, Reportes y "
    "Relaciones. Flota y transporte solo si la entrega es propia."
)
doc.add_heading("5.5 KPIs del perfil", level=1)
add_bullets(doc, [
    "Días de cartera (DSO), antigüedad por tramos y porcentaje vencido.",
    "Efectividad de cobranza, promesas cumplidas y monto prometido.",
    "Cumplimiento de la meta por vendedor y participación en ventas.",
    "Mezcla de venta de contado versus crédito y margen por condición.",
    "Rotación de inventario, nivel de servicio y devoluciones.",
])

doc.add_page_break()

# ---------------------------------------------------------------- Matrix
add_section_title(doc, "6", "Matriz comparativa de módulos", "E = esencial · O = opcional/recomendado según operación · — = no aplica.")
add_table(doc, ["Módulo", "A", "B", "C", "Comentario"], [
    ["Centro de control", "E", "E", "E", "Núcleo base no apagable."],
    ["Módulos", "E", "E", "E", "Activa la licencia por módulo."],
    ["Suscripción", "E", "E", "E", "Estado de la licencia."],
    ["Ajustes", "E", "E", "E", "Configuración de empresa."],
    ["Ventas y pedidos", "E", "E", "E", "A lo usa como pedido complementario al POS."],
    ["Órdenes y despacho", "—", "E", "E", "Picking, entrega y estado logístico."],
    ["Clientes", "E", "E", "E", "Maestro comercial y financiero."],
    ["Vendedores y metas", "—", "O", "E", "Necesario para cartera, metas y portal del vendedor."],
    ["Cobranza", "—", "—", "E", "Solo si hay venta a crédito; en B, no aplica si todo es contado."],
    ["Caja y punto de venta", "E", "E", "E", "Cobro de mostrador y cierre de turno."],
    ["Devoluciones", "E", "E", "E", "Ventas y compras; repone o ajusta inventario."],
    ["Finanzas", "E", "E", "E", "Tesorería, conciliación y estados financieros."],
    ["Gastos", "E", "E", "E", "Registro, aprobación y presupuesto."],
    ["Cuentas por pagar", "O", "E", "E", "Obligatorio si compra a crédito."],
    ["Inventario", "E", "E", "E", "Existencias, mínimos, ajustes y costo."],
    ["Compras", "E", "E", "E", "Orden, recepción y factura del proveedor."],
    ["Proveedores", "E", "E", "E", "Maestro de abastecimiento."],
    ["Flota y transporte", "—", "O", "O", "Solo si la entrega es propia."],
    ["Costos y activos", "—", "—", "—", "No fabrican. Solo activos fijos si se requiere, sin producción."],
    ["Libros de IVA e ISLR", "E", "E", "E", "Libros y obligaciones fiscales."],
    ["Reportes", "E", "E", "E", "Informes y exportaciones."],
    ["Relaciones y kardex", "O", "O", "E", "Kardex y relaciones; cartera solo en C."],
    ["Nómina", "O", "O", "O", "Solo si no se gestiona externamente."],
    ["Carga masiva", "O", "O", "O", "Migración de datos."],
    ["Tareas", "O", "O", "O", "Seguimiento interno."],
    ["Mensajes", "O", "O", "O", "Avisos y comunicación."],
    ["Portal de vendedores/clientes", "—", "O", "E", "Capacidad con credenciales; no es un módulo separado."],
], [1.7, 0.35, 0.35, 0.35, 4.15], font_size=7.9)
p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(4)
r = p.add_run("Las letras se interpretan como prioridad funcional, no como obligación contractual. La licencia "
              "puede activar o desactivar módulos sin borrar datos.")
r.font.name = "Segoe UI"
r.font.size = Pt(7.8)
r.font.color.rgb = rgb(GRAY)

doc.add_page_break()

# ---------------------------------------------------------------- roles/controls/roadmap
add_section_title(doc, "7", "Roles, controles y ruta de implementación", "El sistema debe proteger el inventario, la caja y la cartera, no solo registrar ventas.")
doc.add_heading("7.1 Matriz de roles sugerida", level=1)
add_table(doc, ["Rol", "Responsabilidad principal", "Qué no debe controlar"], [
    ["Administrador", "Licencia, usuarios, permisos, aprobaciones, datos maestros y reportes.", "No debe operar caja sin trazabilidad."],
    ["Administración", "Catálogo, compras, finanzas, cartera, impuestos y reportes.", "No debe cambiar la licencia ni usuarios."],
    ["Cajero", "POS, cobros de contado, apertura y cierre de turno.", "No debe aprobar compras, gastos ni crédito."],
    ["Almacén / Despacho", "Recepción, inventario, picking, despacho y devoluciones de stock.", "No debe fijar precios ni administrar bancos."],
    ["Vendedor", "Cartera, pedidos, portal, metas y seguimiento de sus clientes.", "No debe ver costos ni aprobar crédito."],
    ["Cobranza", "Llamadas, promesas, seguimiento, clasificación de cartera y verificación de pagos.", "No debe operar caja ni modificar precios."],
    ["Transporte", "Entrega, estado de ruta y evidencia de entrega.", "No debe cobrar ni modificar la venta."],
], [1.45, 3.4, 1.95], font_size=8.2)
doc.add_heading("7.2 Controles mínimos", level=1)
add_bullets(doc, [
    "Stock no negativo: toda salida debe estar respaldada por venta, despacho, devolución o ajuste autorizado.",
    "Separación de funciones: registrar, aprobar, pagar y conciliar no deben recaer en la misma persona.",
    "Cierre de caja: fondo, arqueo, medios de pago y diferencia explicada.",
    "Pagos y abonos: verificación antes de impactar el saldo; nunca dar por pagado un reporte sin confirmar.",
    "Crédito: cupo, vencimiento, cliente responsable y autorización cuando se exceda.",
    "Precios: tarifas y descuentos controlados por rol; el vendedor no debe editar el precio de lista.",
    "Respaldos y bitácora: exportación periódica y trazabilidad de cambios relevantes.",
    "Inventario: conteos periódicos, mínimo, agotados y productos de baja rotación.",
])
doc.add_heading("7.3 Ruta de implementación sugerida", level=1)
add_table(doc, ["Fase", "Alcance", "Resultado esperado"], [
    ["0. Configuración", "Empresa, moneda, impuestos, depósitos, tarifas, usuarios y permisos.", "Sistema listo para recibir datos."],
    ["1. Maestros", "Clientes, proveedores, productos, precios y stock de apertura.", "Catálogo confiable."],
    ["2. Compras e inventario", "Primera compra, recepción, costo, devolución y ajuste.", "Stock y costo validados."],
    ["3. Ventas y caja", "Mostrador/POS, factura, pedido, cobro de contado y cierre.", "Ciclo de venta completo."],
    ["4. Despacho / cartera", "Picking, entrega, CxC, llamadas, promesas y verificación.", "Operación logística y financiera."],
    ["5. Finanzas e impuestos", "Bancos, gastos, CxP, conciliación, libros y reportes.", "Cierre administrativo y fiscal."],
    ["6. Gerencia y salida a producción", "Metas, KPIs, punto de equilibrio, carga real y respaldo.", "Operación estable y medible."],
], [1.55, 3.45, 1.9], font_size=8.2)

doc.add_heading("7.4 KPIs gerenciales útiles para los tres perfiles", level=1)
add_table(doc, ["Bloque", "Indicadores"], [
    ["Comercial", "Ventas por mes, ticket promedio, margen bruto, productos y categorías líderes, cumplimiento de metas."],
    ["Inventario", "Rotación, días de cobertura, productos bajo mínimo, agotados, quiebres y backorders."],
    ["Cartera (solo C)", "DSO, antigüedad por tramos, % vencido, promesas cumplidas, efectividad de cobranza."],
    ["Logística (B y C)", "Nivel de servicio, tiempo de despacho, entregas a tiempo y devoluciones."],
    ["Finanzas", "Flujo de caja, gastos contra presupuesto, cuentas por pagar, punto de equilibrio y utilidad."],
], [1.55, 5.35], font_size=8.2)

doc.add_heading("7.5 Decisiones que deben tomarse antes de configurar", level=1)
add_bullets(doc, [
    "¿La empresa vende exclusivamente de contado o necesita cartera?",
    "¿La entrega es con flota propia, tercerizada o el cliente retira?",
    "¿La nómina se procesa en Costear o en un sistema externo?",
    "¿Posee activos fijos que requieran depreciación o control de activos?",
    "¿Cuántos depósitos, cajas, vendedores y usuarios tendrá al inicio?",
    "¿Qué reportes necesita gerencia semanalmente y cuáles solo al cierre mensual?",
])

doc.add_heading("8. Recomendación de licencia por perfil", level=1)
add_table(doc, ["Perfil", "Selección recomendada", "Módulos que no conviene activar"], [
    ["A · Mostrador", "Basic si no necesita nómina ni activos fijos; si necesita crédito, modular.", "Producción, insumos, recetas, Costos y activos, Flota, Cobranza (si no hay crédito)."],
    ["B · Distribución de contado", "Modular: núcleo + clientes + ventas/pedidos + despacho + inventario + compras + proveedores + caja + devoluciones + finanzas + gastos + CxP + libros + reportes.", "Cobranza (si no hay crédito), Costos y activos, producción, insumos y recetas."],
    ["C · Distribución con crédito y contado", "Modular: B + vendedores y metas + cobranza + relaciones + portal; flota si es propia.", "Producción, insumos, recetas, Costos y activos (salvo activos fijos por separado)."],
], [1.45, 2.8, 2.65], font_size=8.0)

p = doc.add_paragraph()
p.paragraph_format.space_before = Pt(14)
r = p.add_run("Recomendación final")
r.bold = True
r.font.name = "Segoe UI"
r.font.size = Pt(11)
r.font.color.rgb = rgb(NAVY)
p = doc.add_paragraph(
    "Separar la licencia por perfil y mantener un solo núcleo de datos. La empresa puede empezar con un perfil "
    "básico y activar despacho, vendedores o cobranza cuando cambie su operación. No conviene contratar producción "
    "si no se fabrica; sí conviene invertir desde el inicio en inventario, caja, compras, cartera (cuando aplique) "
    "y reportes gerenciales."
)
p.paragraph_format.space_after = Pt(10)

doc.add_heading("Anexo · Glosario breve", level=1)
add_table(doc, ["Término", "Significado en este documento"], [
    ["Mostrador", "Venta presencial en el punto de venta, normalmente de contado."],
    ["Distribución", "Compra al mayor, almacenamiento, venta y entrega a clientes."],
    ["Cartera", "Saldos pendientes de cobro de clientes."],
    ["CxP", "Cuentas por pagar a proveedores."],
    ["CxC", "Cuentas por cobrar a clientes."],
    ["Punto de equilibrio", "Nivel de ventas en el que ingresos cubren costos fijos y variables."],
    ["KPI", "Indicador clave de desempeño para evaluar el negocio."],
], [1.35, 5.55], font_size=8.4)

doc.add_paragraph()
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run("Costear · Documento de trabajo · Diciembre 2026")
r.font.name = "Segoe UI"
r.font.size = Pt(8)
r.font.color.rgb = rgb(GRAY)

doc.save(str(DOCX))
print(DOCX)
