"""Detalle de las columnas de cálculo de la hoja Nomina."""
from openpyxl import load_workbook

RUTA = r"C:\Users\aleja\Desktop\REA\Nomina.xlsx"
wb = load_workbook(RUTA, data_only=False)
hoja = wb["Nomina"]

print("== FILAS 7 a 12, columnas O..BB ==")
for f in range(7, 13):
    partes = []
    for c in range(15, 55):
        celda = hoja.cell(row=f, column=c)
        if celda.value is not None:
            partes.append(f"{celda.coordinate}={celda.value}")
    if partes:
        print(f"  fila {f}: " + " | ".join(partes))

print("\n== FILA 26 (posible fila de totales) ==")
partes = []
for c in range(1, 55):
    celda = hoja.cell(row=26, column=c)
    if celda.value is not None:
        partes.append(f"{celda.coordinate}={celda.value}")
print("  " + " | ".join(partes))

print("\n== ÚLTIMAS FILAS CON DATOS ==")
for f in range(88, 94):
    partes = []
    for c in range(1, 16):
        celda = hoja.cell(row=f, column=c)
        if celda.value is not None:
            partes.append(f"{celda.coordinate}={celda.value}")
    if partes:
        print(f"  fila {f}: " + " | ".join(partes))

print("\n== VALORES CALCULADOS (data_only=True) fila 12 ==")
wb2 = load_workbook(RUTA, data_only=True)
h2 = wb2["Nomina"]
partes = []
for c in range(15, 55):
    celda = h2.cell(row=12, column=c)
    if celda.value is not None:
        valor = celda.value
        if isinstance(valor, float):
            valor = round(valor, 4)
        partes.append(f"{celda.coordinate}={valor}")
print("  " + " | ".join(partes))
