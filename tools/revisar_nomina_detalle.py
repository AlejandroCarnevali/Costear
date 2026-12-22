"""Relectura detallada del libro Nomina.xlsx: hojas, columnas y resumen."""
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

RUTA = r"C:\Users\aleja\Desktop\REA\Nomina.xlsx"
wb = load_workbook(RUTA, data_only=False)

print("HOJAS:", wb.sheetnames)
for h in wb.worksheets:
    print(f"  · {h.title:22} filas={h.max_row:3} columnas={h.max_column:3}")

print("\n== Nomina: encabezados por columna (filas 10 y 11) ==")
hoja = wb["Nomina"]
for col in range(3, 55):
    letra = get_column_letter(col)
    f10 = hoja.cell(row=10, column=col).value
    f11 = hoja.cell(row=11, column=col).value
    if f10 is None and f11 is None:
        continue
    print(f"  {letra:>2}: fila10={f10!r:38} fila11={f11!r}")

print("\n== Resumen Total Pagos (D..H, filas 4..22) ==")
res = wb["Resumen Total Pagos"]
for fila in range(4, 23):
    partes = []
    for col in range(4, 9):
        v = res.cell(row=fila, column=col).value
        if v is not None:
            partes.append(f"{res.cell(row=fila, column=col).coordinate}={v!r}")
    if partes:
        print("  " + " | ".join(partes))

print("\n== Datos de entrada (D..G) ==")
ent = wb["Datos de entrada"]
for fila in range(5, 28):
    etiqueta = ent.cell(row=fila, column=4).value
    valor = ent.cell(row=fila, column=7).value
    if etiqueta is not None:
        print(f"  {etiqueta!r:55} = {valor!r}")
