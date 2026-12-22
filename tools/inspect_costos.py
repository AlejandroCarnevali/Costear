"""Inspección del libro costos.xlsx."""
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

RUTA = r"C:\Users\aleja\Desktop\REA\costos.xlsx"

wb = load_workbook(RUTA, data_only=False)
print("HOJAS:", wb.sheetnames)
for hoja in wb.worksheets:
    print("\n" + "=" * 78)
    print(f"HOJA: {hoja.title}  dim={hoja.dimensions} filas={hoja.max_row} cols={hoja.max_column}")
    if hoja.merged_cells.ranges:
        print("  combinadas:", ", ".join(str(r) for r in list(hoja.merged_cells.ranges)[:10]))
    limite_filas = min(hoja.max_row, 30)
    limite_cols = min(hoja.max_column, 16)
    for f in range(1, limite_filas + 1):
        partes = []
        for c in range(1, limite_cols + 1):
            v = hoja.cell(row=f, column=c).value
            if v is None:
                continue
            t = str(v)
            if len(t) > 30:
                t = t[:27] + "..."
            partes.append(f"{get_column_letter(c)}{f}={t}")
        if partes:
            print("   ", " | ".join(partes))
    if hoja.max_row > limite_filas:
        print(f"    ... {hoja.max_row - limite_filas} filas más")
