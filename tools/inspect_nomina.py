"""Inspección del libro Nomina.xlsx para diseñar el módulo de nómina."""
import sys

from openpyxl import load_workbook

RUTA = r"C:\Users\aleja\Desktop\REA\Nomina.xlsx"

wb = load_workbook(RUTA, data_only=False)
print("HOJAS:", wb.sheetnames)
for hoja in wb.worksheets:
    print("\n" + "=" * 78)
    print(f"HOJA: {hoja.title}  dimensiones={hoja.dimensions} "
          f"filas={hoja.max_row} columnas={hoja.max_column}")
    if hoja.merged_cells.ranges:
        print("  combinadas:", ", ".join(str(r) for r in list(hoja.merged_cells.ranges)[:12]))
    limite_filas = min(hoja.max_row, 45)
    limite_cols = min(hoja.max_column, 14)
    for f in range(1, limite_filas + 1):
        valores = []
        for c in range(1, limite_cols + 1):
            v = hoja.cell(row=f, column=c).value
            if v is None:
                continue
            texto = str(v)
            if len(texto) > 34:
                texto = texto[:31] + "..."
            valores.append(f"{hoja.cell(row=f, column=c).coordinate}={texto}")
        if valores:
            print("   ", " | ".join(valores))
    if hoja.max_row > limite_filas:
        print(f"    ... {hoja.max_row - limite_filas} filas más")
sys.stdout.flush()
